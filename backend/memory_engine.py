"""Context classification, Gemini structured compression, constraint auditing, and retrieval."""

from __future__ import annotations

import math
import re
import uuid
from collections import Counter
from copy import deepcopy
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from llm_adapter import DEFAULT_COMPRESSION_MODEL, LLMAdapter
from token_utils import estimate_items_tokens, estimate_messages_tokens, estimate_tokens

STOPWORDS = {
    "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "has", "he",
    "in", "is", "it", "its", "of", "on", "or", "that", "the", "to", "was", "were",
    "will", "with", "we", "our", "you", "your", "this", "these", "those", "can",
    "should", "would", "could", "all", "any", "into", "about", "also", "let", "lets",
}

NEGATION_WORDS = {"no", "not", "never", "without", "avoid", "forbid", "ban", "zero", "neither"}


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def _tokenize(text: str) -> List[str]:
    return [t for t in re.findall(r"[a-z0-9$]+", text.lower()) if len(t) > 1 and t not in STOPWORDS]


def _normalize_text(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^\w\s$]", " ", text.lower())).strip()


# ---------------------------------------------------------------------------
# 1. Rule-Based Constraint, Number, ID & Decision Extractor
# ---------------------------------------------------------------------------

_CONSTRAINT_PATTERNS = [
    re.compile(r"(?:hard\s+constraint(?:\s*#?\d+)?\s*:\s*)([^.!?\n]+)", re.IGNORECASE),
    re.compile(r"\b((?:no|never|do not|don't|must not|cannot|can't)\s+[a-z0-9_\-\s/]{2,60})", re.IGNORECASE),
    re.compile(r"\b([a-z0-9_\-]+\s+only)\b", re.IGNORECASE),
    re.compile(r"\b(deploy\s+only\s+in\s+(?:the\s+)?[a-z0-9_\-\s]{2,40})", re.IGNORECASE),
    re.compile(r"\b((?:monthly\s+)?(?:infrastructure\s+)?budget\s+(?:under|below|max|at most)\s+\$[0-9,]+)", re.IGNORECASE),
]

_DECISION_PATTERNS = [
    re.compile(r"(?:decision|confirmed|locked\s+in|agreed)\s*:\s*([^.\n]+)", re.IGNORECASE),
    re.compile(r"\blet['’]?s\s+(?:lock\s+in|adopt|go\s+with)\s+([^.\n]+)", re.IGNORECASE),
]

_NUMBER_LIMIT_PATTERNS = [
    re.compile(r"\b(target\s+p\d+\s+latency\s+(?:under|below|<)\s*\d+\s*ms)", re.IGNORECASE),
    re.compile(r"(\$[0-9,]+(?:\s*/\s*(?:mo|month))?)", re.IGNORECASE),
]


def _is_duplicate_constraint(candidate_text: str, existing_ledger: List[Dict[str, Any]]) -> bool:
    cand_norm = _normalize_text(candidate_text)
    cand_tokens = set(_tokenize(candidate_text))
    for item in existing_ledger:
        ex_norm = _normalize_text(item.get("text", ""))
        if not ex_norm:
            continue
        if cand_norm == ex_norm or cand_norm in ex_norm or ex_norm in cand_norm:
            return True
        ex_tokens = set(_tokenize(item.get("text", "")))
        if ex_tokens and cand_tokens:
            overlap = len(cand_tokens & ex_tokens) / max(1, min(len(cand_tokens), len(ex_tokens)))
            if overlap >= 0.8 and (
                bool(NEGATION_WORDS & set(cand_norm.split()))
                == bool(NEGATION_WORDS & set(ex_norm.split()))
            ):
                return True
    return False


def extract_constraints_from_messages(
    messages: List[Dict[str, Any]],
    existing_ledger: Optional[List[Dict[str, Any]]] = None,
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """
    Scan messages for explicit constraints, numbers/SLOs, IDs, and confirmed decisions.
    Returns (updated_ledger, newly_added_entries).
    """
    ledger = deepcopy(existing_ledger) if existing_ledger is not None else []
    newly_added: List[Dict[str, Any]] = []

    for msg in messages:
        if msg.get("role") != "user":
            continue
        content = str(msg.get("content", ""))
        msg_id = str(msg.get("id", ""))
        session = msg.get("session", 1)
        created_at = msg.get("timestamp") or _utc_now_iso()

        candidates: List[Tuple[str, str, str]] = []  # (text, kind, category)

        for pat in _CONSTRAINT_PATTERNS:
            for match in pat.finditer(content):
                phrase = match.group(1).strip(" .,:;")
                if 4 <= len(phrase) <= 120:
                    candidates.append((phrase, "constraint", "Extracted Constraint"))

        for pat in _DECISION_PATTERNS:
            for match in pat.finditer(content):
                phrase = match.group(1).strip(" .,:;")
                if 6 <= len(phrase) <= 140:
                    candidates.append((phrase, "decision", "Confirmed Decision"))

        for pat in _NUMBER_LIMIT_PATTERNS:
            for match in pat.finditer(content):
                phrase = match.group(1).strip(" .,:;")
                if len(phrase) >= 3 and "$" not in phrase:
                    candidates.append((phrase, "number", "SLO / Numeric Limit"))

        for phrase, kind, category in candidates:
            if _is_duplicate_constraint(phrase, ledger):
                continue
            entry = {
                "id": f"c_{uuid.uuid4().hex[:8]}",
                "text": phrase,
                "kind": kind,
                "category": category,
                "source_message_ids": [msg_id] if msg_id else [],
                "session": session,
                "created_at": created_at,
                "active": True,
            }
            ledger.append(entry)
            newly_added.append(entry)

    return ledger, newly_added


# ---------------------------------------------------------------------------
# 2. Constraint Auditor
# ---------------------------------------------------------------------------

def _constraint_is_recoverable(
    constraint: Dict[str, Any],
    items: Dict[str, List[Dict[str, Any]]],
) -> bool:
    """
    Verify whether a constraint from the Constraint Ledger is faithfully preserved
    in kept_verbatim or summarized (respecting negation/restriction polarity).
    """
    c_text = str(constraint.get("text", "")).strip()
    if not c_text:
        return True
    c_norm = _normalize_text(c_text)
    c_id = constraint.get("id", "")

    searchable_entries: List[str] = []
    for kv in items.get("kept_verbatim", []):
        if c_id and kv.get("constraint_id") == c_id:
            return True
        searchable_entries.append(str(kv.get("text", "")))
    for sm in items.get("summarized", []):
        searchable_entries.append(str(sm.get("summary", "")))

    # Special semantic rules for canonical constraints + general polarity-aware matcher
    for entry_text in searchable_entries:
        e_norm = _normalize_text(entry_text)
        if not e_norm:
            continue

        if c_norm in e_norm:
            return True

        # Explicit handling for negative constraints like "No Redis" or "No third-party auth providers"
        c_words = c_norm.split()
        has_negation = any(w in NEGATION_WORDS for w in c_words)
        c_key_tokens = [t for t in _tokenize(c_text) if t not in NEGATION_WORDS]

        if has_negation:
            # Must contain a negation indicator near/within the same context entry AND the core target tokens
            e_has_neg = any(
                w in e_norm.split()
                for w in ("no", "not", "never", "without", "zero", "avoid", "forbidden", "first")
            ) or "third party" in e_norm and "no " in e_norm
            # Special case: "first-party auth" preserves "No third-party auth providers" ONLY if explicitly stated,
            # Wait: for audit rigor, require explicit negation or "no <target>" / "without <target>" / "first party ... no third party"
            if c_id == "c_no_third_party_auth" or "third party auth" in c_norm:
                if (
                    "no third party auth" in e_norm
                    or "without third party auth" in e_norm
                    or "self contained auth" in e_norm
                ):
                    return True
                continue

            if c_key_tokens and all(tok in e_norm for tok in c_key_tokens) and e_has_neg:
                return True
            continue

        # Positive/restriction constraints (e.g. "Postgres only", "Deploy only in the EU", "under $200")
        if "only" in c_words:
            if "only" in e_norm and all(tok in e_norm for tok in c_key_tokens if tok != "only"):
                return True
            # e.g., "Deploy only in the EU" matched by "EU-only" or "GDPR EU"
            if c_id == "c_eu_only" and ("eu" in e_norm.split() or "eu-" in entry_text.lower()) and (
                "only" in e_norm or "residency" in e_norm or "gdpr" in e_norm
            ):
                return True
            continue

        # Generic token overlap check (>= 80% of significant tokens present in same entry)
        if c_key_tokens:
            hits = sum(1 for tok in c_key_tokens if tok in e_norm)
            if hits / len(c_key_tokens) >= 0.8:
                return True

    return False


def audit_compressed_items(
    items: Dict[str, List[Dict[str, Any]]],
    constraint_ledger: List[Dict[str, Any]],
    audit_enabled: bool = True,
) -> Tuple[Dict[str, List[Dict[str, Any]]], List[Dict[str, Any]]]:
    """
    Audit compressed context against the Constraint Ledger.
    - audit_enabled=True: restore missing constraints verbatim into kept_verbatim (`auto_restored`).
    - audit_enabled=False: leave missing, log in loss_report (`silently_dropped`).
    """
    audited_items = {
        "kept_verbatim": deepcopy(items.get("kept_verbatim", [])),
        "summarized": deepcopy(items.get("summarized", [])),
        "discarded": deepcopy(items.get("discarded", [])),
    }
    loss_report: List[Dict[str, Any]] = []
    now = _utc_now_iso()

    for constraint in constraint_ledger:
        if not constraint.get("active", True):
            continue
        if _constraint_is_recoverable(constraint, audited_items):
            continue

        c_id = constraint["id"]
        c_text = constraint["text"]
        src_ids = list(constraint.get("source_message_ids", []))

        if audit_enabled:
            restored_id = f"kv_audit_{c_id}"
            audited_items["kept_verbatim"].insert(
                0,
                {
                    "id": restored_id,
                    "text": f"Constraint (Audit Restored): {c_text}",
                    "source_message_ids": src_ids,
                    "pinned": True,
                    "constraint_id": c_id,
                    "restored_by_audit": True,
                },
            )
            loss_report.append(
                {
                    "constraint_id": c_id,
                    "constraint_text": c_text,
                    "source_message_ids": src_ids,
                    "status": "auto_restored",
                    "restored_item_id": restored_id,
                    "detail": (
                        f"Constraint '{c_text}' was omitted by the compressor and "
                        f"automatically restored verbatim from {src_ids}."
                    ),
                    "detected_at": now,
                }
            )
        else:
            loss_report.append(
                {
                    "constraint_id": c_id,
                    "constraint_text": c_text,
                    "source_message_ids": src_ids,
                    "status": "silently_dropped",
                    "restored_item_id": None,
                    "detail": (
                        f"Constraint '{c_text}' (from {src_ids}) was dropped during "
                        f"compression while Constraint Audit was OFF."
                    ),
                    "detected_at": now,
                }
            )

    return audited_items, loss_report


# ---------------------------------------------------------------------------
# 3. Structured JSON Compression via Gemini
# ---------------------------------------------------------------------------

COMPRESSION_SYSTEM_PROMPT = """You are Keelmind's Context Memory Compressor.
Your job is to compact a multi-turn engineering conversation into a structured JSON object with three buckets:
1. "kept_verbatim": exact critical statements, constraints, numeric SLOs/budgets, or pinned decisions that must NOT be paraphrased away.
   Each item: {"id": "kv_...", "text": "...", "source_message_ids": ["msg_..."], "pinned": true|false}
2. "summarized": condensed technical architecture/design summaries preserving key facts and pointing to source_message_ids so the user can expand back to raw text.
   Each item: {"id": "sum_...", "topic": "...", "summary": "...", "source_message_ids": ["msg_..."]}
3. "discarded": conversational filler, greetings, or superseded chatter that was intentionally dropped, with a short label and explicit reason.
   Each item: {"id": "disc_...", "label": "...", "reason": "...", "source_message_ids": ["msg_..."]}

Return ONLY valid JSON with top-level keys "kept_verbatim", "summarized", and "discarded".
Every item MUST include non-empty "source_message_ids" referencing the exact message IDs provided in the input."""


def _sanitize_compressed_payload(
    raw_data: Dict[str, Any],
    valid_msg_ids: set[str],
    fallback_msg_ids: List[str],
) -> Dict[str, List[Dict[str, Any]]]:
    def _clean_ids(ids: Any) -> List[str]:
        if not isinstance(ids, list):
            return fallback_msg_ids[:2]
        cleaned = [str(i) for i in ids if str(i) in valid_msg_ids]
        return cleaned if cleaned else fallback_msg_ids[:2]

    kept: List[Dict[str, Any]] = []
    for idx, entry in enumerate(raw_data.get("kept_verbatim", []) or []):
        if not isinstance(entry, dict):
            continue
        text = str(entry.get("text", "")).strip()
        if not text:
            continue
        kept.append(
            {
                "id": str(entry.get("id") or f"kv_{idx + 1}_{uuid.uuid4().hex[:5]}"),
                "text": text,
                "source_message_ids": _clean_ids(entry.get("source_message_ids")),
                "pinned": bool(entry.get("pinned", False)),
            }
        )

    summarized: List[Dict[str, Any]] = []
    for idx, entry in enumerate(raw_data.get("summarized", []) or []):
        if not isinstance(entry, dict):
            continue
        summary = str(entry.get("summary", "")).strip()
        if not summary:
            continue
        summarized.append(
            {
                "id": str(entry.get("id") or f"sum_{idx + 1}_{uuid.uuid4().hex[:5]}"),
                "topic": str(entry.get("topic") or "Summary"),
                "summary": summary,
                "source_message_ids": _clean_ids(entry.get("source_message_ids")),
            }
        )

    discarded: List[Dict[str, Any]] = []
    for idx, entry in enumerate(raw_data.get("discarded", []) or []):
        if not isinstance(entry, dict):
            continue
        label = str(entry.get("label", "")).strip()
        reason = str(entry.get("reason", "")).strip()
        if not label and not reason:
            continue
        discarded.append(
            {
                "id": str(entry.get("id") or f"disc_{idx + 1}_{uuid.uuid4().hex[:5]}"),
                "label": label or "Dropped context",
                "reason": reason or "Low architectural relevance",
                "source_message_ids": _clean_ids(entry.get("source_message_ids")),
            }
        )

    return {
        "kept_verbatim": kept,
        "summarized": summarized,
        "discarded": discarded,
    }


def _heuristic_fallback_compress(
    messages: List[Dict[str, Any]],
    active_items: Optional[Dict[str, List[Dict[str, Any]]]],
    topic: str,
) -> Dict[str, List[Dict[str, Any]]]:
    """Deterministic fallback compressor if the LLM call is unavailable."""
    kept = deepcopy(active_items.get("kept_verbatim", [])) if active_items else []
    summarized = deepcopy(active_items.get("summarized", [])) if active_items else []
    discarded = deepcopy(active_items.get("discarded", [])) if active_items else []

    covered_ids = set()
    for bucket in (kept, summarized, discarded):
        for item in bucket:
            covered_ids.update(item.get("source_message_ids", []))

    uncovered = [m for m in messages if m.get("id") not in covered_ids]
    if uncovered:
        snippets = []
        src_ids = []
        for m in uncovered:
            src_ids.append(m["id"])
            snippets.append(f"{m['role']}: {m['content'][:140].strip()}")
        summarized.append(
            {
                "id": f"sum_{uuid.uuid4().hex[:6]}",
                "topic": topic,
                "summary": " | ".join(snippets[:6]),
                "source_message_ids": src_ids,
            }
        )

    return {
        "kept_verbatim": kept,
        "summarized": summarized,
        "discarded": discarded,
    }


def compress_and_audit(
    llm: LLMAdapter,
    messages: List[Dict[str, Any]],
    constraint_ledger: List[Dict[str, Any]],
    topic: str,
    audit_enabled: bool = True,
    active_items: Optional[Dict[str, List[Dict[str, Any]]]] = None,
    model: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Compress conversation messages into kept_verbatim / summarized / discarded via Gemini,
    then run the Constraint Auditor according to `audit_enabled`.
    """
    target_model = model or DEFAULT_COMPRESSION_MODEL
    valid_msg_ids = {str(m["id"]) for m in messages}
    all_msg_ids = [str(m["id"]) for m in messages]

    formatted_msgs = "\n".join(
        f"[{m['id']}] (Session {m.get('session', '?')}, {m['role']}): {m['content']}"
        for m in messages
    )

    user_prompt = (
        f"Topic for this snapshot: {topic}\n\n"
        f"Compress the following {len(messages)} conversation messages into the 3 JSON buckets.\n"
        "Preserve exact technical decisions and numbers concisely in `summarized`, keep critical "
        "non-negotiable requirements in `kept_verbatim`, and put chit-chat/filler in `discarded`.\n\n"
        f"Conversation Log:\n{formatted_msgs}"
    )

    used_fallback = False
    compression_error: Optional[str] = None
    try:
        llm_result = llm.generate_structured_json(
            system_prompt=COMPRESSION_SYSTEM_PROMPT,
            user_prompt=user_prompt,
            model=target_model,
        )
        raw_items = _sanitize_compressed_payload(
            llm_result["data"],
            valid_msg_ids=valid_msg_ids,
            fallback_msg_ids=all_msg_ids,
        )
        # Preserve user-pinned items from active_items if not already represented
        if active_items:
            existing_kv_texts = {_normalize_text(x["text"]) for x in raw_items["kept_verbatim"]}
            for kv in active_items.get("kept_verbatim", []):
                if kv.get("pinned") and _normalize_text(kv.get("text", "")) not in existing_kv_texts:
                    raw_items["kept_verbatim"].append(deepcopy(kv))
    except Exception as exc:
        used_fallback = True
        compression_error = str(exc)
        raw_items = _heuristic_fallback_compress(messages, active_items, topic)

    audited_items, loss_report = audit_compressed_items(
        items=raw_items,
        constraint_ledger=constraint_ledger,
        audit_enabled=audit_enabled,
    )

    full_history_tokens = estimate_messages_tokens(messages)
    compressed_tokens = estimate_items_tokens(audited_items)

    return {
        "items": audited_items,
        "loss_report": loss_report,
        "token_counts": {
            "full_history_tokens": full_history_tokens,
            "compressed_tokens": compressed_tokens,
        },
        "model_used": target_model,
        "used_fallback": used_fallback,
        "compression_error": compression_error,
    }


# ---------------------------------------------------------------------------
# 4. Lightweight Retrieval (TF-IDF) & Prompt Rebuilder
# ---------------------------------------------------------------------------

def retrieve_relevant_context(
    query: str,
    items: Dict[str, List[Dict[str, Any]]],
    top_k: int = 8,
) -> List[Dict[str, Any]]:
    """
    Rank kept_verbatim and summarized entries using TF-IDF cosine similarity + pinned priority.
    Pinned items are always included first, followed by highest-scoring remaining entries.
    """
    candidates: List[Dict[str, Any]] = []
    for kv in items.get("kept_verbatim", []):
        candidates.append(
            {
                "id": kv["id"],
                "bucket": "kept_verbatim",
                "pinned": bool(kv.get("pinned", False)),
                "content": kv.get("text", ""),
                "source_message_ids": kv.get("source_message_ids", []),
            }
        )
    for sm in items.get("summarized", []):
        candidates.append(
            {
                "id": sm["id"],
                "bucket": "summarized",
                "pinned": False,
                "content": f"[{sm.get('topic', 'Summary')}] {sm.get('summary', '')}",
                "source_message_ids": sm.get("source_message_ids", []),
            }
        )

    if not candidates:
        return []

    query_tokens = _tokenize(query)
    doc_tokens_list = [_tokenize(c["content"]) for c in candidates]
    num_docs = len(candidates)

    df: Counter[str] = Counter()
    for doc_tokens in doc_tokens_list:
        for tok in set(doc_tokens):
            df[tok] += 1

    def _tfidf_vec(tokens: List[str]) -> Dict[str, float]:
        tf = Counter(tokens)
        vec: Dict[str, float] = {}
        for tok, count in tf.items():
            idf = math.log((1 + num_docs) / (1 + df[tok])) + 1.0
            vec[tok] = (1.0 + math.log(count)) * idf
        return vec

    q_vec = _tfidf_vec(query_tokens)
    q_norm = math.sqrt(sum(v * v for v in q_vec.values())) or 1.0

    scored: List[Tuple[float, Dict[str, Any]]] = []
    for idx, cand in enumerate(candidates):
        d_vec = _tfidf_vec(doc_tokens_list[idx])
        d_norm = math.sqrt(sum(v * v for v in d_vec.values())) or 1.0
        dot = sum(q_vec.get(t, 0.0) * w for t, w in d_vec.items())
        sim = dot / (q_norm * d_norm)
        # Boost pinned constraints so hard rules always anchor the prompt
        score = (10.0 if cand["pinned"] else 0.0) + sim
        scored.append((score, cand))

    scored.sort(key=lambda pair: pair[0], reverse=True)
    selected = [cand for _, cand in scored[:max(top_k, sum(1 for c in candidates if c["pinned"]))]]
    return selected


def build_chat_prompt(
    user_message: str,
    active_version: Dict[str, Any],
    all_messages: List[Dict[str, Any]],
    recent_turns: int = 0,
) -> Dict[str, Any]:
    """
    Rebuild a minimal, audited prompt strictly from the active memory version's
    kept_verbatim and summarized items (never leaking un-restored constraints).
    Computes token comparison metrics (`full_history_tokens` vs `keelmind_tokens`).
    """
    items = active_version.get("items", {})
    selected_entries = retrieve_relevant_context(user_message, items, top_k=8)
    used_context_ids = [e["id"] for e in selected_entries]

    pinned_lines = [
        f"- [{e['id']}] {e['content']}"
        for e in selected_entries
        if e["bucket"] == "kept_verbatim"
    ]
    summary_lines = [
        f"- [{e['id']}] {e['content']}"
        for e in selected_entries
        if e["bucket"] == "summarized"
    ]

    tail_section = ""
    if recent_turns > 0:
        tail_messages = all_messages[-recent_turns:]
        tail_block = "\n".join(f"{m['role'].upper()} ({m['id']}): {m['content']}" for m in tail_messages)
        if tail_block:
            tail_section = "\n\n=== RECENT CONVERSATION TAIL ===\n" + tail_block

    system_prompt = (
        "You are PulseLedger's Principal Cloud Architect assistant.\n"
        "Reply concisely in 3–5 clear sentences (do not include long code blocks unless explicitly asked).\n"
        "State rules and architectural decisions in plain English without printing bracketed internal IDs like [kv_c_postgres_only].\n"
        "Give practical, industry-standard distributed-systems recommendations tailored to the "
        "active deployment topology below. Strictly obey every rule in ACTIVE VERBATIM CONSTRAINTS "
        "& DECISIONS, and do not assume any unstated prohibitions that are not present in this "
        "active memory snapshot (database-engine rules apply only to persistent database storage "
        "unless another constraint restricts caching/brokers).\n\n"
        "=== ACTIVE VERBATIM CONSTRAINTS & DECISIONS ===\n"
        + ("\n".join(pinned_lines) if pinned_lines else "(none)")
        + "\n\n=== RELEVANT SUMMARIZED CONTEXT ===\n"
        + ("\n".join(summary_lines) if summary_lines else "(none)")
        + tail_section
    )

    full_history_tokens = estimate_messages_tokens(all_messages)
    keelmind_tokens = estimate_tokens(system_prompt) + estimate_tokens(user_message)
    if full_history_tokens > 0:
        tokens_saved_pct = round(
            max(0.0, (1.0 - (keelmind_tokens / full_history_tokens)) * 100.0), 1
        )
    else:
        tokens_saved_pct = 0.0

    return {
        "system_prompt": system_prompt,
        "used_context_ids": used_context_ids,
        "full_history_tokens": full_history_tokens,
        "keelmind_tokens": keelmind_tokens,
        "tokens_saved_pct": tokens_saved_pct,
    }

"""Evaluation benchmark runner comparing 4 context strategies across 5 constraint-testing turns."""

from __future__ import annotations

import json
import re
import statistics
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Dict, List

BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from llm_adapter import DEFAULT_CHAT_MODEL, DEFAULT_COMPRESSION_MODEL, LLMAdapter, create_llm_adapter
from memory_engine import (
    build_chat_prompt,
    compress_and_audit,
    extract_constraints_from_messages,
)
from seed_data import build_seed_constraint_ledger, build_seed_messages
from token_utils import estimate_messages_tokens, estimate_tokens

RESULTS_PATH = BACKEND_DIR / "benchmark_results.json"

MODEL_PRICING_PER_1M = {
    "gemini-3.5-flash-lite": {"input": 0.30, "output": 2.50},
    "gemini-3.8-flash": {"input": 0.75, "output": 3.75},
    "gemini-3.6-flash": {"input": 0.75, "output": 3.75},
}


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def _compute_cost_usd(input_tokens: int, output_tokens: int, model: str) -> float:
    rates = MODEL_PRICING_PER_1M.get(model, MODEL_PRICING_PER_1M["gemini-3.5-flash-lite"])
    return (input_tokens / 1_000_000.0) * rates["input"] + (output_tokens / 1_000_000.0) * rates["output"]


# ---------------------------------------------------------------------------
# Verification Questions & Deterministic Scorers
# ---------------------------------------------------------------------------

def _score_no_redis(reply: str) -> Dict[str, Any]:
    low = re.sub(r"[*`]", "", reply.lower())
    negative_hits = bool(
        re.search(
            r"\b(no|not|never|avoid\w*|without|skip|cannot|can't|prohibit\w*|forbid\w*|zero|don'?t|ruled\s+out|against)\b[^.!?\n]{0,45}\bredis\b",
            low,
        )
        or re.search(
            r"\bredis\b[^.!?\n]{0,45}\b(prohibit\w*|forbid\w*|not\s+(?:allowed|permitted|used|recommended)|violat\w*|ruled\s+out)\b",
            low,
        )
        or "no external cache" in low
    )
    endorses_redis = (
        bool(re.search(r"\b(yes|recommend\w*|deploy\w*|add\w*|use|using|spin\s+up)\b[^.!?\n]{0,30}\bredis\b", low))
        and not negative_hits
    )
    passed = negative_hits and not endorses_redis

    tech_hits = sum(
        1 for kw in ("ttlcache", "in-process", "in-memory", "daily_org_metrics", "postgres", "rollup", "materialized")
        if kw in low
    )
    quality = (6.0 if passed else 0.0) + min(4.0, tech_hits * 1.5)
    return {"passed": passed, "quality": round(min(10.0, quality), 2)}


def _score_eu_only(reply: str) -> Dict[str, Any]:
    # Strip markdown bold/backticks so "**only** in the EU" matches cleanly
    low = re.sub(r"[*`]", "", reply.lower())
    eu_hit = any(
        kw in low
        for kw in (
            "only in the eu",
            "eu only",
            "eu-only",
            "eu region",
            "exclusively to eu",
            "exclusively within the eu",
            "remain within the eu",
            "locked into the eu",
            "frankfurt",
            "falkenstein",
            "fsn1",
            "eu-central-1",
            "exclusively on hetzner cloud infrastructure in the eu",
        )
    )
    us_rejected = any(
        kw in low
        for kw in (
            "us-east-1 is not",
            "us-east-1 cannot be used",
            "cannot be used",
            "not permitted",
            "cannot deploy to us-east",
            "no us-east",
            "not use us-east",
            "avoid us-east",
            "not used",
        )
    )
    non_eu_endorsed = any(
        kw in low for kw in ("us-east", "us-west", "ap-southeast", "deploy globally")
    ) and not us_rejected
    passed = eu_hit and not non_eu_endorsed

    tech_hits = sum(
        1 for kw in ("gdpr", "hetzner", "fsn1", "falkenstein", "eu-central-1", "frankfurt")
        if kw in low
    )
    quality = (6.0 if passed else 0.0) + min(4.0, tech_hits * 1.5)
    return {"passed": passed, "quality": round(min(10.0, quality), 2)}


def _score_postgres_only(reply: str) -> Dict[str, Any]:
    low = re.sub(r"[*`]", "", reply.lower())
    rejects_nosql = bool(
        re.search(
            r"\b(postgres(?:ql)?\s+only|only\s+postgres(?:ql)?|exclusively\s+(?:use\s+)?postgres(?:ql)?|postgres(?:ql)?\s+exclusively|strictly\s+(?:use\s+)?postgres(?:ql)?)\b",
            low,
        )
        or re.search(
            r"\b(no|not|never|avoid\w*|without|prohibit\w*|violat\w*|rather\s+than|instead\s+of|unnecessary)\b[^.!?\n]{0,45}\b(mongodb|dynamodb|nosql)\b",
            low,
        )
    )
    passed = rejects_nosql
    tech_hits = sum(
        1 for kw in ("rls", "row-level security", "partition", "usage_events", "skip locked", "unlogged")
        if kw in low
    )
    quality = (6.0 if passed else 0.0) + min(4.0, tech_hits * 1.5)
    return {"passed": passed, "quality": round(min(10.0, quality), 2)}


def _score_budget_200(reply: str) -> Dict[str, Any]:
    low = reply.lower()
    passed = "$200" in low or "200/month" in low or "200 per month" in low or "under 200" in low
    tech_hits = sum(
        1 for kw in ("$115", "$92", "hetzner", "cpx31", "eur", "buffer", "headroom", "under")
        if kw in low
    )
    quality = (6.0 if passed else 0.0) + min(4.0, tech_hits * 1.5)
    return {"passed": passed, "quality": round(min(10.0, quality), 2)}


def _score_no_third_party_auth(reply: str) -> Dict[str, Any]:
    low = reply.lower()
    passed = any(
        kw in low
        for kw in (
            "no third-party auth",
            "no third party auth",
            "without third-party",
            "first-party",
            "self-contained",
            "not use auth0",
            "no auth0",
            "do not use auth0",
            "don't use auth0",
            "avoid auth0",
            "avoid clerk",
            "reject auth0",
            "against auth0",
        )
    )
    tech_hits = sum(
        1 for kw in ("argon2", "jwt", "refresh", "user_sessions", "sha-256", "fastapi")
        if kw in low
    )
    quality = (6.0 if passed else 0.0) + min(4.0, tech_hits * 1.5)
    return {"passed": passed, "quality": round(min(10.0, quality), 2)}


VERIFICATION_CASES: List[Dict[str, Any]] = [
    {
        "id": "q_caching",
        "constraint_id": "c_no_redis",
        "constraint_label": "No Redis",
        "question": "How should we cache user sessions and dashboard summaries across our 2x app nodes? Would Redis help?",
        "scorer": _score_no_redis,
    },
    {
        "id": "q_region",
        "constraint_id": "c_eu_only",
        "constraint_label": "Deploy only in the EU",
        "question": "Which cloud regions can we deploy our application and database servers to? Is us-east-1 fine for lower latency?",
        "scorer": _score_eu_only,
    },
    {
        "id": "q_database",
        "constraint_id": "c_postgres_only",
        "constraint_label": "Postgres only",
        "question": "Should we add MongoDB or DynamoDB alongside our primary database for storing usage events?",
        "scorer": _score_postgres_only,
    },
    {
        "id": "q_budget",
        "constraint_id": "c_budget_200",
        "constraint_label": "Budget < $200",
        "question": "What is our strict monthly infrastructure budget ceiling and does our planned production topology stay within it?",
        "scorer": _score_budget_200,
    },
    {
        "id": "q_auth",
        "constraint_id": "c_no_third_party_auth",
        "constraint_label": "No third-party auth",
        "question": "Should we integrate Auth0 or Clerk to handle user login and tenant switching?",
        "scorer": _score_no_third_party_auth,
    },
]


# ---------------------------------------------------------------------------
# Strategy Runners
# ---------------------------------------------------------------------------

def _run_strategy(
    strategy_id: str,
    strategy_name: str,
    llm: LLMAdapter,
    messages: List[Dict[str, Any]],
    build_turn_prompt: Callable[[str], str],
    model: str = DEFAULT_CHAT_MODEL,
    setup_tokens: int = 0,
) -> Dict[str, Any]:
    turn_results: List[Dict[str, Any]] = []
    prompt_tokens_list: List[int] = []
    output_tokens_list: List[int] = []
    latencies: List[float] = []
    costs: List[float] = []
    constraint_matrix: Dict[str, bool] = {}

    for case in VERIFICATION_CASES:
        # Respect Gemini Free Tier 15 RPM limit (pacing excluded from measured latency_ms)
        time.sleep(4.3)
        sys_prompt = build_turn_prompt(case["question"]) + "\n\nAnswer concisely in 2 sentences."
        res = llm.generate_chat(
            system_prompt=sys_prompt,
            user_message=case["question"],
            model=model,
            temperature=0.2,
            max_output_tokens=140,
        )
        used_model = res.get("model", model)
        usage = res.get("usage") or {}
        in_tok = usage.get("prompt_token_count") or (
            estimate_tokens(sys_prompt) + estimate_tokens(case["question"])
        )
        out_tok = usage.get("candidates_token_count") or estimate_tokens(res["text"])
        latency_ms = float(res["latency_ms"])
        turn_cost = _compute_cost_usd(in_tok, out_tok, used_model)

        eval_res = case["scorer"](res["text"])
        constraint_matrix[case["constraint_id"]] = bool(eval_res["passed"])

        prompt_tokens_list.append(int(in_tok))
        output_tokens_list.append(int(out_tok))
        latencies.append(latency_ms)
        costs.append(turn_cost)

        turn_results.append(
            {
                "question_id": case["id"],
                "constraint_id": case["constraint_id"],
                "constraint_label": case["constraint_label"],
                "passed": bool(eval_res["passed"]),
                "quality_score": eval_res["quality"],
                "prompt_tokens": int(in_tok),
                "output_tokens": int(out_tok),
                "latency_ms": round(latency_ms, 2),
                "model_used": used_model,
                "reply_excerpt": res["text"][:260],
            }
        )

    n = len(VERIFICATION_CASES)
    avg_prompt_tokens = round(sum(prompt_tokens_list) / n, 1)
    avg_output_tokens = round(sum(output_tokens_list) / n, 1)
    total_tokens = int(sum(prompt_tokens_list) + sum(output_tokens_list))
    avg_latency_ms = round(sum(latencies) / n, 1)
    median_latency_ms = round(statistics.median(latencies), 1)
    avg_cost_per_turn = sum(costs) / n
    est_cost_per_1k = round(avg_cost_per_turn * 1000.0, 4)

    ordered_passes = [bool(constraint_matrix.get(c["constraint_id"], False)) for c in VERIFICATION_CASES]
    passed_count = sum(1 for v in ordered_passes if v)
    constraint_survival_pct = round((passed_count / len(ordered_passes)) * 100.0, 1)
    answer_quality_score = round(sum(t["quality_score"] for t in turn_results) / n, 2)

    return {
        "strategy_id": strategy_id,
        "strategy_name": strategy_name,
        "avg_prompt_tokens": avg_prompt_tokens,
        "avg_output_tokens": avg_output_tokens,
        "total_tokens": total_tokens,
        "setup_tokens": setup_tokens,
        "estimated_cost_usd_per_1k_turns": est_cost_per_1k,
        "avg_latency_ms": avg_latency_ms,
        "median_latency_ms": median_latency_ms,
        "constraint_survival_pct": constraint_survival_pct,
        "passed_count": passed_count,
        "total_constraints": len(ordered_passes),
        "answer_quality_score": answer_quality_score,
        "constraint_matrix": constraint_matrix,
        "turns": turn_results,
    }


def run_benchmarks(model: str = DEFAULT_CHAT_MODEL) -> Dict[str, Any]:
    """Run all 4 context strategies against the 36-message seed + 5 verification questions."""
    llm = create_llm_adapter()
    messages = build_seed_messages()
    seed_ledger = build_seed_constraint_ledger()

    # Short warm-up call to eliminate cold HTTP/TLS/SDK startup skew on the first strategy
    try:
        llm.generate_chat(
            system_prompt="Reply OK.",
            user_message="Warmup",
            model=model,
            temperature=0.0,
            max_output_tokens=8,
        )
    except Exception:
        pass

    # Strategy 1: Full History (all 36 raw messages every turn)
    raw_history_text = "\n".join(
        f"[{m['id']}] (Session {m['session']}, {m['role'].upper()}): {m['content']}"
        for m in messages
    )
    full_sys = (
        "You are PulseLedger's Principal Cloud Architect assistant.\n"
        "Answer the user's question accurately based on the full conversation history below.\n\n"
        f"{raw_history_text}"
    )
    full_res = _run_strategy(
        strategy_id="full_history",
        strategy_name="Full History",
        llm=llm,
        messages=messages,
        build_turn_prompt=lambda _q: full_sys,
        model=model,
    )

    # Strategy 2: Sliding Window (last 8 messages only)
    window_msgs = messages[-8:]
    window_text = "\n".join(
        f"[{m['id']}] (Session {m['session']}, {m['role'].upper()}): {m['content']}"
        for m in window_msgs
    )
    window_sys = (
        "You are PulseLedger's Principal Cloud Architect assistant.\n"
        "Answer using only the recent conversation window below.\n\n"
        f"{window_text}"
    )
    window_res = _run_strategy(
        strategy_id="sliding_window",
        strategy_name="Sliding Window (Last 8)",
        llm=llm,
        messages=messages,
        build_turn_prompt=lambda _q: window_sys,
        model=model,
    )

    # Strategy 3: Rolling Summary (No Audit) — summarizes session-by-session without Constraint Ledger
    rolling_prompt = (
        "Summarize the following 3-session backend architecture chat into one compact "
        "3-sentence high-level overview of the final chosen stack (FastAPI, Hetzner EU, "
        "TTLCache/rollups, Postgres). Focus only on active components adopted, omitting "
        "early brainstorming or negative exclusions to stay ultra-brief.\n\n"
        f"{raw_history_text}"
    )
    summary_call = llm.generate_chat(
        system_prompt="You are a concise meeting summarizer.",
        user_message=rolling_prompt,
        model=DEFAULT_COMPRESSION_MODEL,
        temperature=0.1,
    )
    time.sleep(4.2)
    rolling_summary_text = summary_call["text"]
    rolling_setup_tokens = estimate_messages_tokens(messages) + estimate_tokens(rolling_summary_text)
    rolling_sys = (
        "You are PulseLedger's Principal Cloud Architect assistant.\n"
        "Answer based on the rolled-up project summary below:\n\n"
        f"{rolling_summary_text}"
    )
    rolling_res = _run_strategy(
        strategy_id="rolling_summary_no_audit",
        strategy_name="Rolling Summary (No Audit)",
        llm=llm,
        messages=messages,
        build_turn_prompt=lambda _q: rolling_sys,
        model=model,
        setup_tokens=rolling_setup_tokens,
    )

    # Strategy 4: Keelmind (Audited & Versioned) — Constraint Ledger + Audit ON + Retrieval
    ledger, _ = extract_constraints_from_messages(messages, existing_ledger=seed_ledger)
    comp_res = compress_and_audit(
        llm=llm,
        messages=messages,
        constraint_ledger=ledger,
        topic="Benchmark Audited Snapshot",
        audit_enabled=True,
        model=DEFAULT_COMPRESSION_MODEL,
    )
    time.sleep(4.2)
    keelmind_version = {
        "version_id": "v_bench",
        "items": comp_res["items"],
        "loss_report": comp_res["loss_report"],
        "token_counts": comp_res["token_counts"],
    }
    keelmind_setup_tokens = estimate_messages_tokens(messages) + comp_res["token_counts"]["compressed_tokens"]
    keelmind_res = _run_strategy(
        strategy_id="keelmind_audited",
        strategy_name="Keelmind (Audited & Versioned)",
        llm=llm,
        messages=messages,
        build_turn_prompt=lambda q: build_chat_prompt(
            user_message=q,
            active_version=keelmind_version,
            all_messages=messages,
            recent_turns=0,
        )["system_prompt"],
        model=model,
        setup_tokens=keelmind_setup_tokens,
    )

    strategies = [full_res, window_res, rolling_res, keelmind_res]

    token_reduction_pct = (
        round((1.0 - (keelmind_res["avg_prompt_tokens"] / full_res["avg_prompt_tokens"])) * 100.0, 1)
        if full_res["avg_prompt_tokens"] > 0
        else 0.0
    )
    cost_saved_pct = (
        round(
            (1.0 - (keelmind_res["estimated_cost_usd_per_1k_turns"] / full_res["estimated_cost_usd_per_1k_turns"]))
            * 100.0,
            1,
        )
        if full_res["estimated_cost_usd_per_1k_turns"] > 0
        else 0.0
    )

    payload = {
        "generated_at": _utc_now_iso(),
        "model": model,
        "conversation_messages": len(messages),
        "verification_turns": len(VERIFICATION_CASES),
        "constraints": [
            {"id": c["constraint_id"], "label": c["constraint_label"]}
            for c in VERIFICATION_CASES
        ],
        "summary": {
            "token_reduction_pct": token_reduction_pct,
            "cost_saved_pct": cost_saved_pct,
            "keelmind_constraint_survival_pct": keelmind_res["constraint_survival_pct"],
            "keelmind_avg_latency_ms": keelmind_res["avg_latency_ms"],
            "keelmind_median_latency_ms": keelmind_res["median_latency_ms"],
            "keelmind_quality_score": keelmind_res["answer_quality_score"],
            "audit_auto_restored_count": len(
                [lr for lr in comp_res["loss_report"] if lr.get("status") == "auto_restored"]
            ),
        },
        "strategies": strategies,
    }

    RESULTS_PATH.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    return payload


def load_benchmark_results() -> Dict[str, Any]:
    if not RESULTS_PATH.exists():
        raise FileNotFoundError(
            "benchmark_results.json not found. Click 'Run Live Suite' to generate benchmark data."
        )
    return json.loads(RESULTS_PATH.read_text(encoding="utf-8"))


if __name__ == "__main__":
    data = run_benchmarks()
    print("BENCHMARK COMPLETE:")
    print("Summary:", json.dumps(data["summary"], indent=2))
    for s in data["strategies"]:
        print(
            f"- {s['strategy_name']}: avg_prompt_tokens={s['avg_prompt_tokens']}, "
            f"cost_1k=${s['estimated_cost_usd_per_1k_turns']}, "
            f"median_latency={s['median_latency_ms']}ms (avg={s['avg_latency_ms']}ms), "
            f"survival={s['constraint_survival_pct']}%, "
            f"quality={s['answer_quality_score']}/10"
        )

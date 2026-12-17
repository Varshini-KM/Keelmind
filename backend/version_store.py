"""Versioned context chain store with Git-style rollback, branch, merge, and manual edits."""

from __future__ import annotations

import json
import threading
import uuid
from copy import deepcopy
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from seed_data import build_initial_state
from token_utils import estimate_items_tokens, estimate_messages_tokens

DEFAULT_STORE_PATH = Path(__file__).resolve().parent / "data" / "keelmind_state.json"


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


class VersionStore:
    """Thread-safe JSON-backed store for Keelmind's append-only log, ledger, and version DAG."""

    def __init__(self, store_path: Optional[Path] = None) -> None:
        self.store_path = store_path or DEFAULT_STORE_PATH
        self._lock = threading.RLock()
        self._state: Dict[str, Any] = {}
        self._load_or_init()

    def _load_or_init(self) -> None:
        with self._lock:
            if self.store_path.exists():
                try:
                    raw = self.store_path.read_text(encoding="utf-8")
                    loaded = json.loads(raw)
                    if isinstance(loaded, dict) and "versions" in loaded and "messages" in loaded:
                        self._state = loaded
                        return
                except (OSError, json.JSONDecodeError):
                    pass
            self._state = build_initial_state()
            self._persist()

    def _persist(self) -> None:
        self.store_path.parent.mkdir(parents=True, exist_ok=True)
        tmp_path = self.store_path.with_suffix(".tmp")
        tmp_path.write_text(json.dumps(self._state, indent=2), encoding="utf-8")
        tmp_path.replace(self.store_path)

    # ------------------------------------------------------------------
    # State & Queries
    # ------------------------------------------------------------------

    def reset(self) -> Dict[str, Any]:
        with self._lock:
            self._state = build_initial_state()
            self._persist()
            return self.get_state()

    def get_state(self) -> Dict[str, Any]:
        with self._lock:
            versions_dict: Dict[str, Dict[str, Any]] = self._state["versions"]
            versions_list = sorted(
                deepcopy(list(versions_dict.values())),
                key=lambda v: (
                    int(v["version_id"][1:]) if v["version_id"][1:].isdigit() else 999999,
                    v.get("created_at", ""),
                ),
            )
            edges = []
            for v in versions_list:
                if v.get("parent_id"):
                    edges.append({"from": v["parent_id"], "to": v["version_id"], "type": "parent"})
                if v.get("second_parent_id"):
                    edges.append({"from": v["second_parent_id"], "to": v["version_id"], "type": "merge"})

            active_id = self._state["active_version_id"]
            return {
                "active_version_id": active_id,
                "active_branch": self._state["active_branch"],
                "branches": deepcopy(self._state["branches"]),
                "active_version": deepcopy(versions_dict[active_id]),
                "versions": versions_list,
                "version_tree": {
                    "nodes": versions_list,
                    "edges": edges,
                },
                "messages": deepcopy(self._state["messages"]),
                "constraint_ledger": deepcopy(self._state["constraint_ledger"]),
            }

    def get_active_version(self) -> Dict[str, Any]:
        with self._lock:
            return deepcopy(self._state["versions"][self._state["active_version_id"]])

    def get_messages(self) -> List[Dict[str, Any]]:
        with self._lock:
            return deepcopy(self._state["messages"])

    def get_constraint_ledger(self) -> List[Dict[str, Any]]:
        with self._lock:
            return deepcopy(self._state["constraint_ledger"])

    # ------------------------------------------------------------------
    # Append-only Log & Ledger Mutations
    # ------------------------------------------------------------------

    def append_message(
        self,
        role: str,
        content: str,
        session: Optional[int] = None,
        provider: Optional[str] = None,
        model_used: Optional[str] = None,
    ) -> Dict[str, Any]:
        with self._lock:
            messages = self._state["messages"]
            next_num = len(messages) + 1
            last_session = messages[-1].get("session", 3) if messages else 1
            target_session = session if session is not None else last_session
            msg: Dict[str, Any] = {
                "id": f"msg_{next_num:02d}",
                "session": target_session,
                "session_label": f"Session {target_session}: Live Interactive Continuation",
                "role": role,
                "content": content,
                "timestamp": _utc_now_iso(),
            }
            if provider:
                msg["provider"] = provider
            if model_used:
                msg["model_used"] = model_used
            messages.append(msg)

            # Update full_history_tokens on the active version to reflect new raw log size
            active_ver = self._state["versions"][self._state["active_version_id"]]
            active_ver["token_counts"]["full_history_tokens"] = estimate_messages_tokens(messages)
            self._persist()
            return deepcopy(msg)

    def set_constraint_ledger(self, ledger: List[Dict[str, Any]]) -> None:
        with self._lock:
            self._state["constraint_ledger"] = deepcopy(ledger)
            self._persist()

    # ------------------------------------------------------------------
    # Version Creation, Rollback, Branch, Merge
    # ------------------------------------------------------------------

    def create_version(
        self,
        topic: str,
        audit_enabled: bool,
        items: Dict[str, List[Dict[str, Any]]],
        loss_report: List[Dict[str, Any]],
        token_counts: Dict[str, int],
        second_parent_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        with self._lock:
            num = int(self._state.get("next_version_num", len(self._state["versions"]) + 1))
            version_id = f"v{num}"
            self._state["next_version_num"] = num + 1

            branch = self._state["active_branch"]
            parent_id = self._state["active_version_id"]

            snapshot = {
                "version_id": version_id,
                "parent_id": parent_id,
                "second_parent_id": second_parent_id,
                "branch_name": branch,
                "topic": topic,
                "created_at": _utc_now_iso(),
                "audit_enabled": audit_enabled,
                "items": deepcopy(items),
                "loss_report": deepcopy(loss_report),
                "token_counts": deepcopy(token_counts),
            }
            self._state["versions"][version_id] = snapshot
            self._state["branches"][branch] = version_id
            self._state["active_version_id"] = version_id
            self._persist()
            return deepcopy(snapshot)

    def rollback(self, version_id: str) -> Dict[str, Any]:
        with self._lock:
            versions = self._state["versions"]
            if version_id not in versions:
                raise KeyError(f"Version '{version_id}' not found.")

            target = versions[version_id]
            target_branch = target["branch_name"]
            self._state["active_version_id"] = version_id
            self._state["active_branch"] = target_branch
            self._state["branches"][target_branch] = version_id
            self._persist()
            return {
                "active_version_id": version_id,
                "active_branch": target_branch,
                "version": deepcopy(target),
            }

    def branch(self, version_id: str, branch_name: str) -> Dict[str, Any]:
        with self._lock:
            clean_name = branch_name.strip()
            if not clean_name:
                raise ValueError("branch_name must not be empty.")
            if version_id not in self._state["versions"]:
                raise KeyError(f"Version '{version_id}' not found.")
            if clean_name in self._state["branches"]:
                raise ValueError(f"Branch '{clean_name}' already exists.")

            base = self._state["versions"][version_id]
            num = int(self._state.get("next_version_num", len(self._state["versions"]) + 1))
            fork_id = f"v{num}"
            self._state["next_version_num"] = num + 1

            fork_snapshot = {
                "version_id": fork_id,
                "parent_id": version_id,
                "second_parent_id": None,
                "branch_name": clean_name,
                "topic": f"Branch '{clean_name}' (from {version_id})",
                "created_at": _utc_now_iso(),
                "audit_enabled": bool(base.get("audit_enabled", True)),
                "items": deepcopy(base["items"]),
                "loss_report": deepcopy(base.get("loss_report", [])),
                "token_counts": deepcopy(base["token_counts"]),
            }

            self._state["versions"][fork_id] = fork_snapshot
            self._state["branches"][clean_name] = fork_id
            self._state["active_branch"] = clean_name
            self._state["active_version_id"] = fork_id
            self._persist()
            return {
                "branch_name": clean_name,
                "active_version_id": fork_id,
                "forked_from": version_id,
                "version": deepcopy(fork_snapshot),
                "branches": deepcopy(self._state["branches"]),
            }

    def _ancestors(self, version_id: Optional[str]) -> Dict[str, int]:
        """BFS returning {ancestor_id: distance}."""
        versions = self._state["versions"]
        distances: Dict[str, int] = {}
        queue: List[Tuple[str, int]] = [(version_id, 0)] if version_id else []
        while queue:
            vid, dist = queue.pop(0)
            if vid in distances or vid not in versions:
                continue
            distances[vid] = dist
            ver = versions[vid]
            if ver.get("parent_id"):
                queue.append((ver["parent_id"], dist + 1))
            if ver.get("second_parent_id"):
                queue.append((ver["second_parent_id"], dist + 1))
        return distances

    def _find_lca(self, ver_a: str, ver_b: str) -> Optional[str]:
        anc_a = self._ancestors(ver_a)
        anc_b = self._ancestors(ver_b)
        common = set(anc_a.keys()) & set(anc_b.keys())
        if not common:
            return None
        return min(common, key=lambda vid: anc_a[vid] + anc_b[vid])

    def merge(self, source_branch: str, target_branch: Optional[str] = None) -> Dict[str, Any]:
        with self._lock:
            branches = self._state["branches"]
            if source_branch not in branches:
                raise KeyError(f"Source branch '{source_branch}' not found.")
            resolved_target = target_branch or self._state["active_branch"]
            if resolved_target not in branches:
                raise KeyError(f"Target branch '{resolved_target}' not found.")
            if source_branch == resolved_target:
                raise ValueError("Cannot merge a branch into itself.")

            source_head_id = branches[source_branch]
            target_head_id = branches[resolved_target]
            lca_id = self._find_lca(source_head_id, target_head_id)

            versions = self._state["versions"]
            base_ver = versions[lca_id] if lca_id else {"items": {"kept_verbatim": [], "summarized": [], "discarded": []}}
            source_ver = versions[source_head_id]
            target_ver = versions[target_head_id]

            merged_items, conflicts = _three_way_merge_items(
                base_items=base_ver["items"],
                target_items=target_ver["items"],
                source_items=source_ver["items"],
                source_branch=source_branch,
                target_branch=resolved_target,
            )

            # Combine loss reports without losing unresolved flags
            merged_loss: List[Dict[str, Any]] = []
            seen_cids = set()
            for entry in target_ver.get("loss_report", []) + source_ver.get("loss_report", []):
                cid = entry.get("constraint_id")
                if cid and cid not in seen_cids:
                    seen_cids.add(cid)
                    merged_loss.append(deepcopy(entry))

            # Remove from loss_report if the constraint is now present in kept_verbatim
            kept_cids = {kv.get("constraint_id") for kv in merged_items["kept_verbatim"] if kv.get("constraint_id")}
            final_loss = [
                lr for lr in merged_loss
                if lr.get("constraint_id") not in kept_cids or lr.get("status") in ("auto_restored", "manually_restored")
            ]

            token_counts = {
                "full_history_tokens": estimate_messages_tokens(self._state["messages"]),
                "compressed_tokens": estimate_items_tokens(merged_items),
            }

            num = int(self._state.get("next_version_num", len(versions) + 1))
            merged_id = f"v{num}"
            self._state["next_version_num"] = num + 1

            merged_snapshot = {
                "version_id": merged_id,
                "parent_id": target_head_id,
                "second_parent_id": source_head_id,
                "branch_name": resolved_target,
                "topic": f"Merge '{source_branch}' into '{resolved_target}'",
                "created_at": _utc_now_iso(),
                "audit_enabled": bool(target_ver.get("audit_enabled", True)),
                "items": merged_items,
                "loss_report": final_loss,
                "token_counts": token_counts,
                "merge_conflicts": conflicts,
            }

            versions[merged_id] = merged_snapshot
            branches[resolved_target] = merged_id
            self._state["active_branch"] = resolved_target
            self._state["active_version_id"] = merged_id
            self._persist()

            return {
                "merged_version": deepcopy(merged_snapshot),
                "conflicts": conflicts,
                "active_version_id": merged_id,
                "active_branch": resolved_target,
            }

    # ------------------------------------------------------------------
    # Manual Context Edits: pin, trim, expand, restore_constraint
    # ------------------------------------------------------------------

    def _has_children(self, version_id: str) -> bool:
        for v in self._state["versions"].values():
            if v.get("parent_id") == version_id or v.get("second_parent_id") == version_id:
                return True
        return False

    def edit_context(
        self,
        action: str,
        item_id: str,
        reason: Optional[str] = None,
    ) -> Dict[str, Any]:
        with self._lock:
            active_id = self._state["active_version_id"]
            if self._has_children(active_id):
                # Copy-on-write so historical ancestor versions remain immutable
                base = self._state["versions"][active_id]
                new_ver = self.create_version(
                    topic=f"{base['topic']} (edited)",
                    audit_enabled=bool(base.get("audit_enabled", True)),
                    items=base["items"],
                    loss_report=base.get("loss_report", []),
                    token_counts=base["token_counts"],
                )
                active_id = new_ver["version_id"]

            version = self._state["versions"][active_id]
            items = version["items"]
            messages_by_id = {m["id"]: m for m in self._state["messages"]}

            if action == "pin":
                self._handle_pin(items, item_id)
            elif action == "trim":
                self._handle_trim(items, item_id, reason or "Manually trimmed by user")
            elif action == "expand":
                self._handle_expand(items, item_id, messages_by_id)
            elif action == "restore_constraint":
                self._handle_restore_constraint(version, item_id, messages_by_id)
            else:
                raise ValueError(f"Unsupported context edit action: '{action}'")

            version["token_counts"]["compressed_tokens"] = estimate_items_tokens(items)
            version["token_counts"]["full_history_tokens"] = estimate_messages_tokens(self._state["messages"])
            self._persist()
            return deepcopy(version)

    def _handle_pin(self, items: Dict[str, List[Dict[str, Any]]], item_id: str) -> None:
        for kv in items["kept_verbatim"]:
            if kv["id"] == item_id:
                kv["pinned"] = not bool(kv.get("pinned", False))
                return
        for idx, sm in enumerate(items["summarized"]):
            if sm["id"] == item_id:
                removed = items["summarized"].pop(idx)
                items["kept_verbatim"].append(
                    {
                        "id": f"kv_pin_{removed['id']}",
                        "text": f"[{removed.get('topic', 'Pinned')}] {removed.get('summary', '')}",
                        "source_message_ids": removed.get("source_message_ids", []),
                        "pinned": True,
                    }
                )
                return
        raise KeyError(f"Item '{item_id}' not found in kept_verbatim or summarized.")

    def _handle_trim(
        self,
        items: Dict[str, List[Dict[str, Any]]],
        item_id: str,
        reason: str,
    ) -> None:
        for idx, kv in enumerate(items["kept_verbatim"]):
            if kv["id"] == item_id:
                removed = items["kept_verbatim"].pop(idx)
                items["discarded"].append(
                    {
                        "id": f"disc_trim_{removed['id']}",
                        "label": removed.get("text", "")[:72],
                        "reason": reason,
                        "source_message_ids": removed.get("source_message_ids", []),
                    }
                )
                return
        for idx, sm in enumerate(items["summarized"]):
            if sm["id"] == item_id:
                removed = items["summarized"].pop(idx)
                items["discarded"].append(
                    {
                        "id": f"disc_trim_{removed['id']}",
                        "label": removed.get("topic") or removed.get("summary", "")[:72],
                        "reason": reason,
                        "source_message_ids": removed.get("source_message_ids", []),
                    }
                )
                return
        raise KeyError(f"Item '{item_id}' not found in kept_verbatim or summarized.")

    def _handle_expand(
        self,
        items: Dict[str, List[Dict[str, Any]]],
        item_id: str,
        messages_by_id: Dict[str, Dict[str, Any]],
    ) -> None:
        for idx, sm in enumerate(items["summarized"]):
            if sm["id"] == item_id:
                removed = items["summarized"].pop(idx)
                src_ids = removed.get("source_message_ids", [])
                raw_lines = []
                for mid in src_ids:
                    msg = messages_by_id.get(mid)
                    if msg:
                        raw_lines.append(f"[{mid} | {msg['role']}] {msg['content']}")
                expanded_text = (
                    "\n".join(raw_lines)
                    if raw_lines
                    else removed.get("summary", "")
                )
                items["kept_verbatim"].append(
                    {
                        "id": f"kv_exp_{removed['id']}",
                        "text": expanded_text,
                        "source_message_ids": src_ids,
                        "pinned": True,
                        "expanded_from": removed["id"],
                    }
                )
                return
        raise KeyError(f"Summarized item '{item_id}' not found.")

    def _handle_restore_constraint(
        self,
        version: Dict[str, Any],
        item_id: str,
        messages_by_id: Dict[str, Dict[str, Any]],
    ) -> None:
        ledger = self._state["constraint_ledger"]
        target_constraint = None

        # 1. Direct match by constraint_id
        for c in ledger:
            if c["id"] == item_id:
                target_constraint = c
                break

        # 2. Match via discarded item ID (e.g. disc_v3_no_redis_dropped) using source_message_ids
        if target_constraint is None:
            for d in version["items"]["discarded"]:
                if d["id"] == item_id:
                    d_srcs = set(d.get("source_message_ids", []))
                    for c in ledger:
                        if d_srcs & set(c.get("source_message_ids", [])):
                            # Prefer constraint mentioned in loss_report if multiple share source messages
                            for lr in version.get("loss_report", []):
                                if lr.get("constraint_id") == c["id"]:
                                    target_constraint = c
                                    break
                            if target_constraint is None:
                                target_constraint = c
                            break

        # 3. Match via loss_report constraint_id or restored_item_id
        if target_constraint is None:
            for lr in version.get("loss_report", []):
                if item_id in (lr.get("constraint_id"), lr.get("restored_item_id")):
                    for c in ledger:
                        if c["id"] == lr.get("constraint_id"):
                            target_constraint = c
                            break

        if target_constraint is None:
            raise KeyError(f"Constraint or dropped item '{item_id}' not found.")

        cid = target_constraint["id"]
        src_ids = list(target_constraint.get("source_message_ids", []))
        source_quote = ""
        for mid in src_ids:
            msg = messages_by_id.get(mid)
            if msg and msg.get("role") == "user":
                source_quote = f" (Source {mid}: \"{msg['content']}\")"
                break

        items = version["items"]
        already_present = any(kv.get("constraint_id") == cid for kv in items["kept_verbatim"])
        if not already_present:
            items["kept_verbatim"].insert(
                0,
                {
                    "id": f"kv_restored_{cid}",
                    "text": f"Constraint (Restored): {target_constraint['text']}{source_quote}",
                    "source_message_ids": src_ids,
                    "pinned": True,
                    "constraint_id": cid,
                    "restored_by_user": True,
                },
            )

        # Clean matching dropped item from discarded if it belonged solely to this restoration
        items["discarded"] = [
            d for d in items["discarded"]
            if d.get("id") != item_id and cid not in d.get("id", "")
        ]

        # Update loss_report status
        now = _utc_now_iso()
        updated_lr = False
        for lr in version.get("loss_report", []):
            if lr.get("constraint_id") == cid:
                lr["status"] = "manually_restored"
                lr["restored_item_id"] = f"kv_restored_{cid}"
                lr["detail"] = (
                    f"Constraint '{target_constraint['text']}' traced back to {src_ids} "
                    f"and restored verbatim by user."
                )
                lr["resolved_at"] = now
                updated_lr = True

        if not updated_lr:
            version.setdefault("loss_report", []).append(
                {
                    "constraint_id": cid,
                    "constraint_text": target_constraint["text"],
                    "source_message_ids": src_ids,
                    "status": "manually_restored",
                    "restored_item_id": f"kv_restored_{cid}",
                    "detail": f"Constraint '{target_constraint['text']}' restored verbatim from {src_ids}.",
                    "detected_at": now,
                    "resolved_at": now,
                }
            )


# ------------------------------------------------------------------
# Three-Way Merge Helper (Conflict-Detecting)
# ------------------------------------------------------------------

def _index_items(items: Dict[str, List[Dict[str, Any]]]) -> Dict[str, Tuple[str, Dict[str, Any]]]:
    """Map item_id -> (bucket_name, item_dict)."""
    indexed: Dict[str, Tuple[str, Dict[str, Any]]] = {}
    for bucket in ("kept_verbatim", "summarized", "discarded"):
        for entry in items.get(bucket, []):
            indexed[entry["id"]] = (bucket, deepcopy(entry))
    return indexed


def _items_equal(a: Tuple[str, Dict[str, Any]], b: Tuple[str, Dict[str, Any]]) -> bool:
    return a[0] == b[0] and json.dumps(a[1], sort_keys=True) == json.dumps(b[1], sort_keys=True)


def _three_way_merge_items(
    base_items: Dict[str, List[Dict[str, Any]]],
    target_items: Dict[str, List[Dict[str, Any]]],
    source_items: Dict[str, List[Dict[str, Any]]],
    source_branch: str,
    target_branch: str,
) -> Tuple[Dict[str, List[Dict[str, Any]]], List[Dict[str, Any]]]:
    base_idx = _index_items(base_items)
    target_idx = _index_items(target_items)
    source_idx = _index_items(source_items)

    all_ids = list(dict.fromkeys(list(target_idx.keys()) + list(source_idx.keys()) + list(base_idx.keys())))
    merged: Dict[str, List[Dict[str, Any]]] = {
        "kept_verbatim": [],
        "summarized": [],
        "discarded": [],
    }
    conflicts: List[Dict[str, Any]] = []

    for item_id in all_ids:
        in_base = base_idx.get(item_id)
        in_target = target_idx.get(item_id)
        in_source = source_idx.get(item_id)

        if in_target and in_source:
            if _items_equal(in_target, in_source):
                merged[in_target[0]].append(in_target[1])
            elif in_base and _items_equal(in_base, in_target):
                # Only source changed it
                merged[in_source[0]].append(in_source[1])
            elif in_base and _items_equal(in_base, in_source):
                # Only target changed it
                merged[in_target[0]].append(in_target[1])
            else:
                # Both branches diverged on the same item -> flag conflict!
                conflicts.append(
                    {
                        "conflict_id": f"conf_{uuid.uuid4().hex[:6]}",
                        "item_id": item_id,
                        "type": "divergent_item_edit",
                        "reason": (
                            f"Item '{item_id}' was modified differently in '{target_branch}' "
                            f"and '{source_branch}'."
                        ),
                        "target_version": {"bucket": in_target[0], "item": in_target[1]},
                        "source_version": {"bucket": in_source[0], "item": in_source[1]},
                        "resolution": f"Kept '{target_branch}' version and preserved '{source_branch}' copy for review.",
                    }
                )
                merged[in_target[0]].append(in_target[1])
                source_copy = deepcopy(in_source[1])
                source_copy["id"] = f"{item_id}__from_{source_branch}"
                source_copy["merge_conflict_from"] = source_branch
                merged[in_source[0]].append(source_copy)
        elif in_target and not in_source:
            if in_base is None:
                # Added on target
                merged[in_target[0]].append(in_target[1])
            elif _items_equal(in_base, in_target):
                # Unchanged on target, removed/moved on source -> accept removal
                pass
            else:
                # Modified on target, removed on source -> conflict!
                conflicts.append(
                    {
                        "conflict_id": f"conf_{uuid.uuid4().hex[:6]}",
                        "item_id": item_id,
                        "type": "modify_delete_conflict",
                        "reason": (
                            f"Item '{item_id}' was modified in '{target_branch}' "
                            f"but removed/moved in '{source_branch}'."
                        ),
                        "target_version": {"bucket": in_target[0], "item": in_target[1]},
                        "source_version": None,
                        "resolution": f"Retained '{target_branch}' modified item.",
                    }
                )
                merged[in_target[0]].append(in_target[1])
        elif in_source and not in_target:
            if in_base is None:
                # Added on source
                merged[in_source[0]].append(in_source[1])
            elif _items_equal(in_base, in_source):
                # Unchanged on source, removed/moved on target -> keep target removal
                pass
            else:
                # Modified on source, removed on target -> conflict!
                conflicts.append(
                    {
                        "conflict_id": f"conf_{uuid.uuid4().hex[:6]}",
                        "item_id": item_id,
                        "type": "delete_modify_conflict",
                        "reason": (
                            f"Item '{item_id}' was removed/moved in '{target_branch}' "
                            f"but modified in '{source_branch}'."
                        ),
                        "target_version": None,
                        "source_version": {"bucket": in_source[0], "item": in_source[1]},
                        "resolution": f"Restored '{source_branch}' modified item for review.",
                    }
                )
                merged[in_source[0]].append(in_source[1])

    # Cross-item semantic overlap check: e.g. same source_message_ids or constraint_id in kept vs discarded
    kept_constraints = {
        kv["constraint_id"]: kv
        for kv in merged["kept_verbatim"]
        if kv.get("constraint_id")
    }
    for disc in merged["discarded"]:
        disc_id = disc.get("id", "")
        for cid, kv in kept_constraints.items():
            if cid in disc_id or (
                set(disc.get("source_message_ids", [])) & set(kv.get("source_message_ids", []))
                and "trim" in disc_id
            ):
                conflicts.append(
                    {
                        "conflict_id": f"conf_{uuid.uuid4().hex[:6]}",
                        "item_id": kv["id"],
                        "type": "keep_vs_discard_conflict",
                        "reason": (
                            f"Constraint '{cid}' is kept verbatim in one branch while trimmed/discarded "
                            f"('{disc_id}') in the other."
                        ),
                        "target_version": {"bucket": "kept_verbatim", "item": kv},
                        "source_version": {"bucket": "discarded", "item": disc},
                        "resolution": "Kept verbatim constraint active and flagged conflict.",
                    }
                )

    return merged, conflicts

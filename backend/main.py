"""FastAPI application entrypoint for Keelmind backend."""

from __future__ import annotations

import os
import sys
from pathlib import Path
from typing import Any, Dict, List, Literal, Optional

# Ensure backend/ directory is on sys.path whether run from project root or backend/
BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

load_dotenv(BACKEND_DIR.parent / ".env")

from benchmark import load_benchmark_results, run_benchmarks
from llm_adapter import DEFAULT_CHAT_MODEL, DEFAULT_COMPRESSION_MODEL, create_llm_adapter
from memory_engine import (
    build_chat_prompt,
    compress_and_audit,
    extract_constraints_from_messages,
)
from version_store import VersionStore

app = FastAPI(
    title="Keelmind Backend",
    description="Audited, versioned context memory system for long-running AI agents.",
    version="1.0.0",
)

_raw_origins = os.getenv("ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
_allowed_origins = [origin.strip() for origin in _raw_origins.split(",") if origin.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

store = VersionStore()
llm = create_llm_adapter()


# ---------------------------------------------------------------------------
# Request Schemas
# ---------------------------------------------------------------------------

class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1)
    model: Optional[str] = DEFAULT_CHAT_MODEL
    audit_enabled: bool = True


class CompactRequest(BaseModel):
    topic: str = "Session Compaction"
    model: Optional[str] = DEFAULT_COMPRESSION_MODEL
    audit_enabled: bool = True


class RollbackRequest(BaseModel):
    version_id: str = Field(..., min_length=1)


class BranchRequest(BaseModel):
    version_id: str = Field(..., min_length=1)
    branch_name: str = Field(..., min_length=1)


class MergeRequest(BaseModel):
    source_branch: str = Field(..., min_length=1)
    target_branch: Optional[str] = None


class ContextEditRequest(BaseModel):
    action: Literal["pin", "trim", "expand", "restore_constraint"]
    item_id: str = Field(..., min_length=1)
    reason: Optional[str] = None


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@app.get("/health")
def health() -> Dict[str, str]:
    return {"status": "ok", "service": "keelmind-backend"}


@app.get("/api/state")
def get_state() -> Dict[str, Any]:
    """Return full version tree, active version_id, branches, raw log, and constraint ledger."""
    return store.get_state()


@app.post("/api/chat")
def chat(req: ChatRequest) -> Dict[str, Any]:
    """Append user message, rebuild audited prompt from active version, call Gemini, append reply."""
    active_version = store.get_active_version()
    user_msg = store.append_message(role="user", content=req.message)

    # Run rule-based extractor on the new user message to keep Constraint Ledger up to date
    existing_ledger = store.get_constraint_ledger()
    updated_ledger, newly_detected = extract_constraints_from_messages(
        [user_msg], existing_ledger=existing_ledger
    )
    if newly_detected:
        store.set_constraint_ledger(updated_ledger)

    all_messages = store.get_messages()
    prompt_bundle = build_chat_prompt(
        user_message=req.message,
        active_version=active_version,
        all_messages=all_messages[:-1],  # exclude just-appended user message from tail duplicate
    )

    try:
        llm_res = llm.generate_chat(
            system_prompt=prompt_bundle["system_prompt"],
            user_message=req.message,
            model=req.model or DEFAULT_CHAT_MODEL,
            max_output_tokens=220,
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"LLM generation failed: {exc}") from exc

    assistant_msg = store.append_message(
        role="assistant",
        content=llm_res["text"],
        provider=llm_res.get("provider"),
        model_used=llm_res.get("model_used") or llm_res.get("model"),
    )

    audit_warnings: List[Dict[str, Any]] = []
    if req.audit_enabled:
        audit_warnings = [
            lr for lr in active_version.get("loss_report", [])
            if lr.get("status") == "silently_dropped"
        ]

    used_model = llm_res.get("model_used") or llm_res.get("model")
    return {
        "reply": llm_res["text"],
        "provider": llm_res.get("provider", "gemini"),
        "model": used_model,
        "model_used": used_model,
        "full_history_tokens": prompt_bundle["full_history_tokens"],
        "keelmind_tokens": prompt_bundle["keelmind_tokens"],
        "tokens_saved_pct": prompt_bundle["tokens_saved_pct"],
        "latency_ms": llm_res["latency_ms"],
        "used_context_ids": prompt_bundle["used_context_ids"],
        "user_message": user_msg,
        "assistant_message": assistant_msg,
        "newly_detected_constraints": newly_detected,
        "audit_warnings": audit_warnings,
    }


@app.post("/api/compact")
def compact(req: CompactRequest) -> Dict[str, Any]:
    """Run structured Gemini compression + Constraint Audit to create a new snapshot version."""
    messages = store.get_messages()
    existing_ledger = store.get_constraint_ledger()
    updated_ledger, newly_detected = extract_constraints_from_messages(
        messages, existing_ledger=existing_ledger
    )
    if newly_detected:
        store.set_constraint_ledger(updated_ledger)

    active_version = store.get_active_version()
    result = compress_and_audit(
        llm=llm,
        messages=messages,
        constraint_ledger=updated_ledger,
        topic=req.topic,
        audit_enabled=req.audit_enabled,
        active_items=active_version.get("items"),
        model=req.model or DEFAULT_COMPRESSION_MODEL,
    )

    new_version = store.create_version(
        topic=req.topic,
        audit_enabled=req.audit_enabled,
        items=result["items"],
        loss_report=result["loss_report"],
        token_counts=result["token_counts"],
    )

    return {
        "version": new_version,
        "model_used": result["model_used"],
        "used_fallback": result["used_fallback"],
        "compression_error": result["compression_error"],
        "newly_detected_constraints": newly_detected,
        "state": store.get_state(),
    }


@app.post("/api/version/rollback")
def rollback_version(req: RollbackRequest) -> Dict[str, Any]:
    """Switch active version pointer to any earlier snapshot."""
    try:
        res = store.rollback(req.version_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return {**res, "state": store.get_state()}


@app.post("/api/version/branch")
def branch_version(req: BranchRequest) -> Dict[str, Any]:
    """Fork a new named branch from a chosen version_id."""
    try:
        res = store.branch(req.version_id, req.branch_name)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {**res, "state": store.get_state()}


@app.post("/api/version/merge")
def merge_branches(req: MergeRequest) -> Dict[str, Any]:
    """Merge source_branch into target_branch (or active branch), flagging conflicts."""
    try:
        res = store.merge(req.source_branch, req.target_branch)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {**res, "state": store.get_state()}


@app.post("/api/context/edit")
def edit_context(req: ContextEditRequest) -> Dict[str, Any]:
    """Apply manual context edit (pin, trim, expand, restore_constraint) on active version."""
    try:
        updated_version = store.edit_context(
            action=req.action,
            item_id=req.item_id,
            reason=req.reason,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {
        "action": req.action,
        "item_id": req.item_id,
        "version": updated_version,
        "state": store.get_state(),
    }


class BenchmarkRunRequest(BaseModel):
    model: Optional[str] = DEFAULT_CHAT_MODEL


@app.post("/api/reset")
def reset_state() -> Dict[str, Any]:
    """Cleanly reset store back to the initial preloaded demo state."""
    state = store.reset()
    return {"status": "reset", "active_version_id": state["active_version_id"], "state": state}


@app.get("/api/benchmarks")
def get_benchmarks() -> Dict[str, Any]:
    """Return latest evaluation benchmark results comparing all 4 context strategies."""
    try:
        return load_benchmark_results()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load benchmarks: {exc}") from exc


@app.post("/api/benchmarks/run")
def trigger_benchmarks(req: Optional[BenchmarkRunRequest] = None) -> Dict[str, Any]:
    """Re-run live Gemini evaluation benchmarks across all 4 strategies."""
    target_model = (req.model if req and req.model else DEFAULT_CHAT_MODEL)
    try:
        return run_benchmarks(model=target_model)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Benchmark run failed: {exc}") from exc

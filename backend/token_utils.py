"""Deterministic token estimation utilities for Keelmind."""

from __future__ import annotations

import math
import re
from typing import Any, Dict, Iterable, List


def estimate_tokens(text: str) -> int:
    """Estimate LLM token count using a fast word/punctuation heuristic."""
    if not text:
        return 0
    chunks = re.findall(r"\w+|[^\w\s]", text)
    # ~1.25 tokens per word/symbol approximates BPE subword tokenization well
    return max(1, math.ceil(len(chunks) * 1.25))


def estimate_messages_tokens(messages: Iterable[Dict[str, Any]]) -> int:
    """Estimate total tokens across a sequence of chat messages."""
    total = 0
    for msg in messages:
        # Add ~4 tokens per message for role/framing overhead
        total += 4 + estimate_tokens(str(msg.get("content", "")))
    return total


def estimate_items_tokens(items: Dict[str, List[Dict[str, Any]]]) -> int:
    """Estimate compressed context tokens from kept_verbatim + summarized items."""
    total = 0
    for item in items.get("kept_verbatim", []):
        total += 4 + estimate_tokens(str(item.get("text", "")))
    for item in items.get("summarized", []):
        total += 4 + estimate_tokens(str(item.get("summary", "")))
    return total

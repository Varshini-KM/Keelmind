"""Model-agnostic LLM adapter supporting Google Gemini and Groq OpenAI-compatible APIs."""

from __future__ import annotations

import json
import os
import re
import time
from abc import ABC, abstractmethod
from pathlib import Path
from typing import Any, Dict, List, Optional

import httpx
from dotenv import load_dotenv
from google import genai
from google.genai import types

# Load .env from the project root (parent of backend/)
PROJECT_ROOT = Path(__file__).resolve().parent.parent
load_dotenv(PROJECT_ROOT / ".env")

DEFAULT_COMPRESSION_MODEL = "gemini-3.5-flash-lite"
DEFAULT_CHAT_MODEL = "gemini-3.5-flash-lite"
FALLBACK_MODELS = ["gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-3.6-flash"]

GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions"
GROQ_MODELS = {
    "openai/gpt-oss-20b": "GPT-OSS 20B (Groq)",
    "openai/gpt-oss-120b": "GPT-OSS 120B (Groq)",
}

SUPPORTED_MODELS = [
    {"id": "gemini-3.5-flash-lite", "label": "gemini-3.5-flash-lite (Fast)", "provider": "gemini"},
    {"id": "gemini-3.8-flash", "label": "gemini-3.8-flash", "provider": "gemini"},
    {"id": "gemini-4-hydrogen", "label": "gemini-4-hydrogen", "provider": "gemini"},
    {"id": "gemini-3.5-flash", "label": "gemini-3.5-flash", "provider": "gemini"},
    {"id": "gemini-4-carbon", "label": "gemini-4-carbon", "provider": "gemini"},
    {"id": "gemini-2.5-pro", "label": "gemini-2.5-pro", "provider": "gemini"},
    {"id": "openai/gpt-oss-20b", "label": "GPT-OSS 20B (Groq)", "provider": "groq"},
    {"id": "openai/gpt-oss-120b", "label": "GPT-OSS 120B (Groq)", "provider": "groq"},
]


def _build_model_chain(primary_model: str) -> List[str]:
    chain = [primary_model]
    for candidate in FALLBACK_MODELS:
        if candidate not in chain:
            chain.append(candidate)
    return chain


def _is_transient_capacity_error(exc: Exception) -> bool:
    code = getattr(exc, "code", None) or getattr(exc, "status_code", None)
    if code in (429, 503):
        return True
    msg = str(exc).upper()
    return (
        "503" in msg
        or "429" in msg
        or "UNAVAILABLE" in msg
        or "RESOURCE_EXHAUSTED" in msg
        or "HIGH DEMAND" in msg
        or "DISCONNECTED" in msg
        or "REMOTEPROTOCOLERROR" in type(exc).__name__.upper()
    )


def _is_groq_model(model: Optional[str]) -> bool:
    if not model:
        return False
    m = model.strip().lower()
    return m in GROQ_MODELS or m.startswith("openai/gpt-oss-")


class LLMAdapter(ABC):
    """Abstract base interface so LLM providers/models can be swapped cleanly."""

    @abstractmethod
    def generate_chat(
        self,
        system_prompt: str,
        user_message: str,
        history: Optional[List[Dict[str, str]]] = None,
        model: Optional[str] = None,
        temperature: float = 0.3,
        max_output_tokens: Optional[int] = None,
    ) -> Dict[str, Any]:
        """Generate an assistant reply and return text + timing/usage metadata."""

    @abstractmethod
    def generate_structured_json(
        self,
        system_prompt: str,
        user_prompt: str,
        model: Optional[str] = None,
        temperature: float = 0.1,
    ) -> Dict[str, Any]:
        """Generate a structured JSON object from the model."""


class GeminiAdapter(LLMAdapter):
    """Google Gemini implementation using the official `google-genai` SDK."""

    def __init__(
        self,
        api_key: Optional[str] = None,
        default_chat_model: str = DEFAULT_CHAT_MODEL,
        default_compression_model: str = DEFAULT_COMPRESSION_MODEL,
    ) -> None:
        self.api_key = api_key or os.getenv("GEMINI_API_KEY", "").strip()
        self.default_chat_model = default_chat_model
        self.default_compression_model = default_compression_model
        self._client: Optional[genai.Client] = None

    @property
    def client(self) -> genai.Client:
        if self._client is None:
            if not self.api_key:
                raise RuntimeError(
                    "GEMINI_API_KEY is not configured. Set it in the project root .env file."
                )
            self._client = genai.Client(api_key=self.api_key)
        return self._client

    def generate_chat(
        self,
        system_prompt: str,
        user_message: str,
        history: Optional[List[Dict[str, str]]] = None,
        model: Optional[str] = None,
        temperature: float = 0.3,
        max_output_tokens: Optional[int] = None,
    ) -> Dict[str, Any]:
        target_model = (model or self.default_chat_model).strip()

        contents: List[types.Content] = []
        if history:
            for turn in history:
                role = "model" if turn.get("role") == "assistant" else "user"
                contents.append(
                    types.Content(
                        role=role,
                        parts=[types.Part.from_text(text=turn.get("content", ""))],
                    )
                )
        contents.append(
            types.Content(
                role="user",
                parts=[types.Part.from_text(text=user_message)],
            )
        )

        config_kwargs: Dict[str, Any] = {
            "system_instruction": system_prompt,
            "temperature": temperature,
        }
        if max_output_tokens is not None:
            config_kwargs["max_output_tokens"] = max_output_tokens

        config = types.GenerateContentConfig(**config_kwargs)

        last_exc: Optional[Exception] = None
        response = None
        used_model = target_model
        latency_ms = 0.0
        for candidate_model in _build_model_chain(target_model):
            attempt_start = time.perf_counter()
            try:
                response = self.client.models.generate_content(
                    model=candidate_model,
                    contents=contents,
                    config=config,
                )
                latency_ms = round((time.perf_counter() - attempt_start) * 1000, 2)
                used_model = candidate_model
                break
            except Exception as exc:
                last_exc = exc
                if _is_transient_capacity_error(exc):
                    print(f"[Keelmind LLMAdapter] {candidate_model} unavailable ({exc}); falling back...")
                    continue
                raise

        if response is None:
            raise last_exc or RuntimeError("All Gemini models failed.")

        reply_text = (response.text or "").strip()

        usage = {}
        if getattr(response, "usage_metadata", None):
            um = response.usage_metadata
            usage = {
                "prompt_token_count": getattr(um, "prompt_token_count", None),
                "candidates_token_count": getattr(um, "candidates_token_count", None),
                "total_token_count": getattr(um, "total_token_count", None),
            }

        return {
            "text": reply_text,
            "provider": "gemini",
            "model": used_model,
            "model_used": used_model,
            "requested_model": target_model,
            "latency_ms": latency_ms,
            "usage": usage,
        }

    def generate_structured_json(
        self,
        system_prompt: str,
        user_prompt: str,
        model: Optional[str] = None,
        temperature: float = 0.1,
    ) -> Dict[str, Any]:
        target_model = (model or self.default_compression_model).strip()

        config = types.GenerateContentConfig(
            system_instruction=system_prompt,
            temperature=temperature,
            response_mime_type="application/json",
        )

        last_exc: Optional[Exception] = None
        response = None
        used_model = target_model
        latency_ms = 0.0
        for candidate_model in _build_model_chain(target_model):
            attempt_start = time.perf_counter()
            try:
                response = self.client.models.generate_content(
                    model=candidate_model,
                    contents=user_prompt,
                    config=config,
                )
                latency_ms = round((time.perf_counter() - attempt_start) * 1000, 2)
                used_model = candidate_model
                break
            except Exception as exc:
                last_exc = exc
                if _is_transient_capacity_error(exc):
                    print(f"[Keelmind LLMAdapter] {candidate_model} unavailable ({exc}); falling back...")
                    continue
                raise

        if response is None:
            raise last_exc or RuntimeError("All Gemini models failed.")

        raw_text = (response.text or "").strip()
        parsed = _parse_json_payload(raw_text)

        return {
            "data": parsed,
            "provider": "gemini",
            "model": used_model,
            "model_used": used_model,
            "requested_model": target_model,
            "latency_ms": latency_ms,
        }


class GroqAdapter(LLMAdapter):
    """Groq OpenAI-compatible chat completions adapter using httpx."""

    def __init__(
        self,
        api_key: Optional[str] = None,
        default_model: str = "openai/gpt-oss-20b",
        timeout_seconds: float = 45.0,
    ) -> None:
        self.api_key = api_key or os.getenv("GROQ_API_KEY", "").strip()
        self.default_model = default_model
        self.timeout_seconds = timeout_seconds

    def _require_api_key(self) -> str:
        key = self.api_key or os.getenv("GROQ_API_KEY", "").strip()
        if not key:
            raise RuntimeError(
                "GROQ_API_KEY is not configured. Set it in the project root .env file."
            )
        return key

    def _post_completion(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        api_key = self._require_api_key()
        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }
        attempt_start = time.perf_counter()
        try:
            with httpx.Client(timeout=self.timeout_seconds) as client:
                resp = client.post(GROQ_API_URL, headers=headers, json=payload)
        except httpx.HTTPError as exc:
            raise RuntimeError(f"Groq network error: {exc}") from exc

        latency_ms = round((time.perf_counter() - attempt_start) * 1000, 2)

        if resp.status_code >= 400:
            detail = resp.text[:300]
            try:
                err_json = resp.json()
                if isinstance(err_json, dict) and isinstance(err_json.get("error"), dict):
                    detail = err_json["error"].get("message") or detail
            except ValueError:
                pass
            raise RuntimeError(f"Groq API error ({resp.status_code}): {detail}")

        try:
            data = resp.json()
        except ValueError as exc:
            raise RuntimeError(f"Groq returned invalid JSON response: {resp.text[:200]}") from exc

        return {"data": data, "latency_ms": latency_ms}

    def generate_chat(
        self,
        system_prompt: str,
        user_message: str,
        history: Optional[List[Dict[str, str]]] = None,
        model: Optional[str] = None,
        temperature: float = 0.3,
        max_output_tokens: Optional[int] = None,
    ) -> Dict[str, Any]:
        target_model = (model or self.default_model).strip()
        messages: List[Dict[str, str]] = [{"role": "system", "content": system_prompt}]
        if history:
            for turn in history:
                role = "assistant" if turn.get("role") == "assistant" else "user"
                messages.append({"role": role, "content": str(turn.get("content", ""))})
        messages.append({"role": "user", "content": user_message})

        payload: Dict[str, Any] = {
            "model": target_model,
            "messages": messages,
            "temperature": temperature,
        }

        if target_model.lower().startswith("openai/gpt-oss-"):
            # Keep replies crisp and avoid unsupported sampling params on gpt-oss models
            payload["max_completion_tokens"] = max(450, int(max_output_tokens)) if max_output_tokens else 450
            payload["reasoning_effort"] = "low"
        elif max_output_tokens is not None:
            payload["max_completion_tokens"] = int(max_output_tokens)

        result = self._post_completion(payload)
        data = result["data"]
        choices = data.get("choices") or []
        if not choices:
            raise RuntimeError("Groq returned no completion choices.")

        message_obj = choices[0].get("message") or {}
        reply_text = (message_obj.get("content") or "").strip()
        if not reply_text:
            raise RuntimeError("Groq returned an empty message content.")

        raw_usage = data.get("usage") or {}
        usage = {
            "prompt_token_count": raw_usage.get("prompt_tokens"),
            "candidates_token_count": raw_usage.get("completion_tokens"),
            "total_token_count": raw_usage.get("total_tokens"),
        }
        actual_model = data.get("model") or target_model

        return {
            "text": reply_text,
            "provider": "groq",
            "model": actual_model,
            "model_used": actual_model,
            "requested_model": target_model,
            "latency_ms": result["latency_ms"],
            "usage": usage,
        }

    def generate_structured_json(
        self,
        system_prompt: str,
        user_prompt: str,
        model: Optional[str] = None,
        temperature: float = 0.1,
    ) -> Dict[str, Any]:
        target_model = (model or self.default_model).strip()
        payload: Dict[str, Any] = {
            "model": target_model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "temperature": temperature,
            "response_format": {"type": "json_object"},
        }
        if target_model.lower().startswith("openai/gpt-oss-"):
            payload["max_completion_tokens"] = 1200
            payload["reasoning_effort"] = "low"

        result = self._post_completion(payload)
        data = result["data"]
        choices = data.get("choices") or []
        if not choices:
            raise RuntimeError("Groq returned no completion choices.")
        raw_text = ((choices[0].get("message") or {}).get("content") or "").strip()
        parsed = _parse_json_payload(raw_text)
        actual_model = data.get("model") or target_model

        return {
            "data": parsed,
            "provider": "groq",
            "model": actual_model,
            "model_used": actual_model,
            "requested_model": target_model,
            "latency_ms": result["latency_ms"],
        }


class MultiProviderAdapter(LLMAdapter):
    """Routes requests across Gemini and Groq adapters based on selected model."""

    def __init__(
        self,
        gemini_adapter: Optional[GeminiAdapter] = None,
        groq_adapter: Optional[GroqAdapter] = None,
    ) -> None:
        self.gemini = gemini_adapter or GeminiAdapter()
        self.groq = groq_adapter or GroqAdapter()

    @property
    def client(self) -> genai.Client:
        """Preserve direct `.client` access for Gemini model listing/utilities."""
        return self.gemini.client

    def _select_adapter(self, model: Optional[str]) -> LLMAdapter:
        if _is_groq_model(model):
            return self.groq
        return self.gemini

    def generate_chat(
        self,
        system_prompt: str,
        user_message: str,
        history: Optional[List[Dict[str, str]]] = None,
        model: Optional[str] = None,
        temperature: float = 0.3,
        max_output_tokens: Optional[int] = None,
    ) -> Dict[str, Any]:
        adapter = self._select_adapter(model)
        return adapter.generate_chat(
            system_prompt=system_prompt,
            user_message=user_message,
            history=history,
            model=model,
            temperature=temperature,
            max_output_tokens=max_output_tokens,
        )

    def generate_structured_json(
        self,
        system_prompt: str,
        user_prompt: str,
        model: Optional[str] = None,
        temperature: float = 0.1,
    ) -> Dict[str, Any]:
        adapter = self._select_adapter(model)
        return adapter.generate_structured_json(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            model=model,
            temperature=temperature,
        )


def _parse_json_payload(raw_text: str) -> Dict[str, Any]:
    """Parse JSON safely even if wrapped in markdown code fences."""
    cleaned = raw_text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    try:
        loaded = json.loads(cleaned)
        if isinstance(loaded, dict):
            return loaded
    except json.JSONDecodeError:
        pass

    match = re.search(r"\{.*\}", cleaned, re.DOTALL)
    if match:
        loaded = json.loads(match.group(0))
        if isinstance(loaded, dict):
            return loaded

    raise ValueError(f"Model did not return valid JSON object: {raw_text[:200]}")


def create_llm_adapter() -> LLMAdapter:
    """Factory returning the configured multi-provider LLM adapter."""
    return MultiProviderAdapter()

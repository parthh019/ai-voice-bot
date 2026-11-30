from __future__ import annotations

import os
import time
from typing import Any
import httpx

OLLAMA_BASE_URL = os.environ.get("OLLAMA_BASE_URL", "http://127.0.0.1:11434")


async def get_ollama_status() -> dict[str, Any]:
    try:
        async with httpx.AsyncClient(timeout=2.0) as client:
            resp = await client.get(f"{OLLAMA_BASE_URL}/api/tags")
            if resp.status_code == 200:
                data = resp.json()
                models = [m.get("name", "") for m in data.get("models", []) if m.get("name")]
                return {"available": True, "url": OLLAMA_BASE_URL, "models": models}
    except Exception:
        pass
    return {"available": False, "url": OLLAMA_BASE_URL, "models": []}


async def get_ollama_embedding(text: str, model: str = "nomic-embed-text") -> list[float] | None:
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.post(
                f"{OLLAMA_BASE_URL}/api/embeddings",
                json={"model": model, "prompt": text},
            )
            if resp.status_code == 200:
                emb = resp.json().get("embedding")
                if isinstance(emb, list) and emb:
                    return emb
    except Exception:
        pass
    return None


def _local_offline_synthesis(
    bot_name: str,
    user_message: str,
    rag_chunks: list[dict[str, Any]],
    memories: list[dict[str, Any]],
    variables: dict[str, Any],
    node_prompt: str = "",
) -> str:
    msg_lower = user_message.lower().strip()

    if any(g in msg_lower for g in ("hello", "hi", "hey", "good morning", "good evening")):
        name = variables.get("user_name") or ""
        name_part = f" {name}" if name else ""
        return (
            f"Hello{name_part}! I'm {bot_name}, running locally in offline mode. "
            "Ask me anything from my knowledge base, test my workflow branches, or connect Ollama for full local LLM responses."
        )

    if any(b in msg_lower for b in ("bye", "goodbye", "see you", "exit", "stop")):
        return f"Goodbye! Feel free to come back anytime — your conversation history and memories are safely saved locally."

    if rag_chunks:
        best = rag_chunks[0]["content"].strip()
        snippet = best[:360] + ("..." if len(best) > 360 else "")
        source = rag_chunks[0].get("filename", "Knowledge Base")
        return f"Based on {source}: {snippet}"

    if "remember" in msg_lower or "my name" in msg_lower or "who am i" in msg_lower:
        if memories:
            facts = "; ".join(m["fact"] for m in memories[:4])
            return f"Here is what I remember about you: {facts}."
        return "I don't have any saved facts about you yet. Tell me your name or preferences and I will remember them!"

    if "book" in msg_lower or "appointment" in msg_lower or "schedule" in msg_lower:
        missing = [k for k in ("name", "email", "date") if not variables.get(k)]
        if missing:
            return f"I'd be happy to help schedule that! Could you share your {', '.join(missing)}?"
        return (
            f"All set! I have your booking details: Name {variables.get('name')}, "
            f"Email {variables.get('email')}, Date {variables.get('date')}."
        )

    hint = f" ({node_prompt[:90]})" if node_prompt else ""
    return (
        f"[{bot_name} · Local Offline Mode] I heard: \"{user_message}\".{hint} "
        "No matching knowledge-base snippet or override rule was triggered. "
        "Tip: Install Ollama and run `ollama pull qwen2.5:3b` for full open-ended local AI answers, "
        "or upload documents in Knowledge Base / add rules in Overrides."
    )


async def generate_llm_response(
    *,
    bot: dict[str, Any],
    system_prompt: str,
    history: list[dict[str, str]],
    user_message: str,
    rag_chunks: list[dict[str, Any]],
    memories: list[dict[str, Any]],
    variables: dict[str, Any],
    node_prompt: str = "",
) -> dict[str, Any]:
    started = time.perf_counter()
    provider = bot.get("llm_provider", "ollama")
    model = bot.get("llm_model", "qwen2.5:3b")
    temperature = float(bot.get("temperature", 0.6))
    max_tokens = int(bot.get("max_tokens", 320))

    if provider == "ollama":
        status = await get_ollama_status()
        if status["available"]:
            chosen_model = model
            installed = status["models"]
            if installed and model not in installed:
                # Try matching prefix (e.g. qwen2.5:3b vs qwen2.5:3b-instruct)
                match = next((m for m in installed if m.startswith(model.split(":")[0])), None)
                chosen_model = match or installed[0]

            messages: list[dict[str, str]] = [{"role": "system", "content": system_prompt}]
            for ex in bot.get("few_shot", []):
                if ex.get("user") and ex.get("assistant"):
                    messages.append({"role": "user", "content": ex["user"]})
                    messages.append({"role": "assistant", "content": ex["assistant"]})
            for turn in history[-10:]:
                messages.append({"role": turn["role"], "content": turn["content"]})
            messages.append({"role": "user", "content": user_message})

            try:
                async with httpx.AsyncClient(timeout=60.0) as client:
                    resp = await client.post(
                        f"{OLLAMA_BASE_URL}/api/chat",
                        json={
                            "model": chosen_model,
                            "messages": messages,
                            "stream": False,
                            "options": {
                                "temperature": temperature,
                                "num_predict": max_tokens,
                            },
                        },
                    )
                    if resp.status_code == 200:
                        data = resp.json()
                        text = (data.get("message", {}).get("content") or "").strip()
                        if text:
                            return {
                                "text": text,
                                "engine": f"ollama:{chosen_model}",
                                "latency_ms": round((time.perf_counter() - started) * 1000, 1),
                            }
            except Exception:
                pass

    text = _local_offline_synthesis(
        bot_name=bot.get("name", "Assistant"),
        user_message=user_message,
        rag_chunks=rag_chunks,
        memories=memories,
        variables=variables,
        node_prompt=node_prompt,
    )
    return {
        "text": text,
        "engine": "local_offline_fallback",
        "latency_ms": round((time.perf_counter() - started) * 1000, 1),
    }

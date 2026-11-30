from __future__ import annotations

import json
import time
import uuid
from datetime import datetime
from typing import Any

from app.database import db_session, parse_json_field, utc_now
from app.services.guardrails_service import apply_pronunciation_rules, check_response_overrides
from app.services.llm_service import generate_llm_response
from app.services.memory_service import extract_and_save_memories, get_memories
from app.services.rag_service import search_knowledge
from app.services.voice_service import synthesize_server_tts
from app.services.workflow_engine import execute_workflow, render_template_text


def _load_bot(bot_id: str) -> dict[str, Any] | None:
    with db_session() as conn:
        row = conn.execute("SELECT * FROM bots WHERE id = ?", (bot_id,)).fetchone()
        if not row:
            return None
        bot = dict(row)
        bot["few_shot"] = parse_json_field(bot.pop("few_shot_json", "[]"), [])
        bot["voice_config"] = parse_json_field(bot.pop("voice_config_json", "{}"), {})
        bot["stt_config"] = parse_json_field(bot.pop("stt_config_json", "{}"), {})
        return bot


def _load_active_workflow(bot_id: str, active_workflow_id: str | None) -> dict[str, Any] | None:
    with db_session() as conn:
        row = None
        if active_workflow_id:
            row = conn.execute(
                "SELECT * FROM workflows WHERE id = ? AND bot_id = ?",
                (active_workflow_id, bot_id),
            ).fetchone()
        if not row:
            row = conn.execute(
                "SELECT * FROM workflows WHERE bot_id = ? AND is_active = 1 ORDER BY updated_at DESC LIMIT 1",
                (bot_id,),
            ).fetchone()
        if not row:
            return None
        wf = dict(row)
        wf["graph"] = parse_json_field(wf.pop("graph_json", "{}"), {})
        return wf


async def run_chat_turn(
    *,
    bot_id: str,
    user_message: str,
    conversation_id: str | None = None,
    user_key: str = "default-user",
    use_workflow: bool = True,
    use_rag: bool = True,
    use_memory: bool = True,
) -> dict[str, Any]:
    t_start = time.perf_counter()
    bot = _load_bot(bot_id)
    if not bot:
        raise ValueError("Bot not found")

    now = utc_now()
    state: dict[str, Any] = {"variables": {}}
    history: list[dict[str, str]] = []

    with db_session() as conn:
        if conversation_id:
            conv_row = conn.execute(
                "SELECT * FROM conversations WHERE id = ? AND bot_id = ?",
                (conversation_id, bot_id),
            ).fetchone()
            if conv_row:
                state = parse_json_field(conv_row["state_json"], {"variables": {}})
                msg_rows = conn.execute(
                    "SELECT role, content FROM messages WHERE conversation_id = ? ORDER BY created_at ASC",
                    (conversation_id,),
                ).fetchall()
                history = [{"role": r["role"], "content": r["content"]} for r in msg_rows]
            else:
                conversation_id = None

        if not conversation_id:
            conversation_id = str(uuid.uuid4())
            title = user_message.strip()[:56] or "New Conversation"
            conn.execute(
                """
                INSERT INTO conversations (id, bot_id, user_key, title, state_json, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (conversation_id, bot_id, user_key, title, json.dumps(state), now, now),
            )

        user_msg_id = str(uuid.uuid4())
        conn.execute(
            """
            INSERT INTO messages (id, conversation_id, role, content, spoken_text, created_at)
            VALUES (?, ?, 'user', ?, ?, ?)
            """,
            (user_msg_id, conversation_id, user_message, user_message, now),
        )

    # 1. Extract & fetch memories
    t_mem = time.perf_counter()
    new_memories: list[dict[str, Any]] = []
    memories: list[dict[str, Any]] = []
    if use_memory:
        new_memories = extract_and_save_memories(bot_id, user_key, user_message)
        memories = get_memories(bot_id, user_key)
    memory_ms = round((time.perf_counter() - t_mem) * 1000, 1)

    # 2. Check deterministic overrides & guardrails first
    override_hit = check_response_overrides(bot_id, user_message)
    workflow_trace: list[dict[str, Any]] = []
    active_node_id: str | None = None
    rag_chunks: list[dict[str, Any]] = []
    rag_ms = 0.0
    llm_ms = 0.0
    engine_used = "override"

    if override_hit:
        assistant_text = override_hit["response_text"]
        engine_used = f"override:{override_hit['rule_type']}"
    else:
        # 3. Execute visual workflow graph (if enabled and active)
        t_wf = time.perf_counter()
        node_prompt = ""
        static_response: str | None = None
        if use_workflow:
            wf = _load_active_workflow(bot_id, bot.get("active_workflow_id"))
            if wf and wf.get("graph"):
                wf_result = await execute_workflow(
                    bot_id=bot_id,
                    graph=wf["graph"],
                    user_message=user_message,
                    state=state,
                    use_rag=use_rag,
                )
                workflow_trace = wf_result["trace"]
                active_node_id = wf_result["active_node_id"]
                node_prompt = wf_result["node_prompt"]
                static_response = wf_result["static_response"]
                rag_chunks = wf_result["rag_chunks"]
                state = wf_result["state"]

        # 4. Run RAG search if enabled and workflow didn't already retrieve chunks
        if use_rag and not rag_chunks and not static_response:
            rag_chunks = await search_knowledge(bot_id, user_message, top_k=4)
        rag_ms = round((time.perf_counter() - t_wf) * 1000, 1)

        if static_response:
            assistant_text = static_response
            engine_used = "workflow:static_speak"
        else:
            # 5. Compile final Jinja2 system prompt
            rag_text = "\n\n".join(
                f"[Source: {c['filename']} | Score: {c['score']}]\n{c['content']}"
                for c in rag_chunks
            )
            memory_text = "\n".join(f"- ({m['category']}) {m['fact']}" for m in memories)
            template_ctx = {
                "bot_name": bot["name"],
                "current_date": datetime.now().strftime("%Y-%m-%d"),
                "current_time": datetime.now().strftime("%H:%M"),
                "memory_facts": memory_text or "None yet.",
                "rag_context": rag_text or "No relevant documents found.",
                **(state.get("variables") or {}),
            }
            compiled_system = render_template_text(bot.get("system_prompt") or "", template_ctx)
            if node_prompt:
                compiled_system += f"\n\n[Active Workflow Node Instructions]\n{node_prompt}"
            if memory_text and "{{memory_facts}}" not in (bot.get("system_prompt") or ""):
                compiled_system += f"\n\n[Known User Memories]\n{memory_text}"
            if rag_text and "{{rag_context}}" not in (bot.get("system_prompt") or ""):
                compiled_system += f"\n\n[Retrieved Knowledge Base Context]\n{rag_text}"

            llm_result = await generate_llm_response(
                bot=bot,
                system_prompt=compiled_system,
                history=history,
                user_message=user_message,
                rag_chunks=rag_chunks,
                memories=memories,
                variables=state.get("variables") or {},
                node_prompt=node_prompt,
            )
            assistant_text = llm_result["text"]
            llm_ms = llm_result["latency_ms"]
            engine_used = llm_result["engine"]

    # 6. Apply pronunciation lexicon for TTS spoken text
    spoken_text = apply_pronunciation_rules(bot_id, assistant_text)

    # 7. Optional server-side TTS synthesis (Kokoro)
    t_tts = time.perf_counter()
    vcfg = bot.get("voice_config") or {}
    tts_payload = synthesize_server_tts(
        text=spoken_text,
        tts_engine=vcfg.get("tts_engine", "browser_webspeech"),
        voice_id=vcfg.get("voice_id", "default"),
        speed=float(vcfg.get("speed", 1.0)),
    )
    tts_ms = round((time.perf_counter() - t_tts) * 1000, 1)
    total_ms = round((time.perf_counter() - t_start) * 1000, 1)

    latency = {
        "memory_ms": memory_ms,
        "workflow_rag_ms": rag_ms,
        "llm_ms": llm_ms,
        "tts_ms": tts_ms,
        "total_ms": total_ms,
        "engine": engine_used,
    }

    assistant_msg_id = str(uuid.uuid4())
    reply_now = utc_now()
    with db_session() as conn:
        conn.execute(
            """
            INSERT INTO messages (id, conversation_id, role, content, spoken_text, workflow_node_id, rag_chunks_json, latency_json, created_at)
            VALUES (?, ?, 'assistant', ?, ?, ?, ?, ?, ?)
            """,
            (
                assistant_msg_id,
                conversation_id,
                assistant_text,
                spoken_text,
                active_node_id,
                json.dumps(rag_chunks),
                json.dumps(latency),
                reply_now,
            ),
        )
        conn.execute(
            "UPDATE conversations SET state_json = ?, updated_at = ? WHERE id = ?",
            (json.dumps(state), reply_now, conversation_id),
        )

    return {
        "conversation_id": conversation_id,
        "message_id": assistant_msg_id,
        "reply": assistant_text,
        "spoken_text": spoken_text,
        "override_hit": override_hit,
        "workflow_trace": workflow_trace,
        "active_node_id": active_node_id,
        "variables": state.get("variables") or {},
        "rag_chunks": rag_chunks,
        "new_memories": new_memories,
        "memories": memories,
        "latency": latency,
        "tts": tts_payload,
    }

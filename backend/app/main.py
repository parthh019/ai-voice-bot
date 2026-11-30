from __future__ import annotations

import json
import uuid
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, File, Form, HTTPException, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from app.database import db_session, init_db, parse_json_field, utc_now
from app.schemas import (
    BotCreate,
    BotUpdate,
    ChatTurnRequest,
    KnowledgeSearchRequest,
    KnowledgeTextCreate,
    MemoryCreate,
    OverrideCreate,
    PronunciationCreate,
    TTSPreviewRequest,
    WorkflowCreate,
    WorkflowUpdate,
)
from app.seed import seed_initial_data
from app.services.guardrails_service import apply_pronunciation_rules
from app.services.llm_service import get_ollama_status
from app.services.memory_service import add_memory, get_memories
from app.services.orchestrator import run_chat_turn
from app.services.rag_service import extract_text_from_file, ingest_document, search_knowledge
from app.services.voice_service import get_voice_capabilities, synthesize_server_tts


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    seed_initial_data()
    yield


app = FastAPI(
    title="Local Open-Source AI Voice Bot Platform",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _serialize_bot(row: Any) -> dict[str, Any]:
    bot = dict(row)
    bot["few_shot"] = parse_json_field(bot.pop("few_shot_json", "[]"), [])
    bot["voice_config"] = parse_json_field(bot.pop("voice_config_json", "{}"), {})
    bot["stt_config"] = parse_json_field(bot.pop("stt_config_json", "{}"), {})
    return bot


# ---------------- System Status ----------------

@app.get("/api/system/status")
async def system_status():
    ollama = await get_ollama_status()
    voice_caps = get_voice_capabilities()
    with db_session() as conn:
        bots_count = conn.execute("SELECT COUNT(*) FROM bots").fetchone()[0]
        docs_count = conn.execute("SELECT COUNT(*) FROM knowledge_docs").fetchone()[0]
        convs_count = conn.execute("SELECT COUNT(*) FROM conversations").fetchone()[0]
        mems_count = conn.execute("SELECT COUNT(*) FROM user_memories").fetchone()[0]
    return {
        "status": "ok",
        "ollama": ollama,
        "voice": voice_caps,
        "stats": {
            "bots": bots_count,
            "documents": docs_count,
            "conversations": convs_count,
            "memories": mems_count,
        },
    }


# ---------------- Bots & Prompt Versions ----------------

@app.get("/api/bots")
def list_bots():
    with db_session() as conn:
        rows = conn.execute("SELECT * FROM bots ORDER BY created_at ASC").fetchall()
    return [_serialize_bot(r) for r in rows]


@app.post("/api/bots")
def create_bot(payload: BotCreate):
    bot_id = str(uuid.uuid4())
    wf_id = str(uuid.uuid4())
    now = utc_now()
    starter_graph = {
        "nodes": [
            {"id": "start-1", "type": "studioNode", "position": {"x": 100, "y": 140}, "data": {"nodeType": "start", "label": "Start Turn"}},
            {"id": "rag-1", "type": "studioNode", "position": {"x": 360, "y": 140}, "data": {"nodeType": "rag", "label": "Knowledge Lookup", "topK": 4}},
            {"id": "conv-1", "type": "studioNode", "position": {"x": 640, "y": 140}, "data": {"nodeType": "conversation", "label": "AI Voice Reply", "prompt": "Respond naturally and concisely."}},
        ],
        "edges": [
            {"id": "e1", "source": "start-1", "target": "rag-1", "data": {"conditionType": "always"}},
            {"id": "e2", "source": "rag-1", "target": "conv-1", "data": {"conditionType": "always"}},
        ],
    }

    with db_session() as conn:
        conn.execute(
            """
            INSERT INTO bots (
                id, name, description, avatar_color, llm_provider, llm_model,
                temperature, max_tokens, system_prompt, greeting_message,
                few_shot_json, voice_config_json, stt_config_json, active_workflow_id,
                created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                bot_id,
                payload.name,
                payload.description,
                payload.avatar_color,
                payload.llm_provider,
                payload.llm_model,
                payload.temperature,
                payload.max_tokens,
                payload.system_prompt,
                payload.greeting_message,
                json.dumps([ex.model_dump() for ex in payload.few_shot]),
                json.dumps(payload.voice_config.model_dump()),
                json.dumps(payload.stt_config.model_dump()),
                wf_id,
                now,
                now,
            ),
        )
        conn.execute(
            "INSERT INTO prompt_versions (id, bot_id, version, system_prompt, note, created_at) VALUES (?, ?, 1, ?, 'Initial version', ?)",
            (str(uuid.uuid4()), bot_id, payload.system_prompt, now),
        )
        conn.execute(
            "INSERT INTO workflows (id, bot_id, name, description, graph_json, is_active, version, updated_at) VALUES (?, ?, ?, ?, ?, 1, 1, ?)",
            (wf_id, bot_id, "Default Voice Flow", "Starter RAG + Conversation pipeline", json.dumps(starter_graph), now),
        )
        row = conn.execute("SELECT * FROM bots WHERE id = ?", (bot_id,)).fetchone()
    return _serialize_bot(row)


@app.get("/api/bots/{bot_id}")
def get_bot(bot_id: str):
    with db_session() as conn:
        row = conn.execute("SELECT * FROM bots WHERE id = ?", (bot_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Bot not found")
    return _serialize_bot(row)


@app.patch("/api/bots/{bot_id}")
def update_bot(bot_id: str, payload: BotUpdate):
    with db_session() as conn:
        existing = conn.execute("SELECT * FROM bots WHERE id = ?", (bot_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Bot not found")

        updates: dict[str, Any] = {}
        data = payload.model_dump(exclude_unset=True)
        prompt_note = data.pop("prompt_note", "") or "Updated prompt"

        for field in (
            "name", "description", "avatar_color", "llm_provider", "llm_model",
            "temperature", "max_tokens", "system_prompt", "greeting_message", "active_workflow_id",
        ):
            if field in data:
                updates[field] = data[field]

        if "few_shot" in data and data["few_shot"] is not None:
            updates["few_shot_json"] = json.dumps(data["few_shot"])
        if "voice_config" in data and data["voice_config"] is not None:
            updates["voice_config_json"] = json.dumps(data["voice_config"])
        if "stt_config" in data and data["stt_config"] is not None:
            updates["stt_config_json"] = json.dumps(data["stt_config"])

        now = utc_now()
        updates["updated_at"] = now

        set_clause = ", ".join(f"{k} = ?" for k in updates.keys())
        conn.execute(f"UPDATE bots SET {set_clause} WHERE id = ?", (*updates.values(), bot_id))

        if "system_prompt" in updates and updates["system_prompt"] != existing["system_prompt"]:
            last_ver = conn.execute(
                "SELECT COALESCE(MAX(version), 0) FROM prompt_versions WHERE bot_id = ?",
                (bot_id,),
            ).fetchone()[0]
            conn.execute(
                "INSERT INTO prompt_versions (id, bot_id, version, system_prompt, note, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                (str(uuid.uuid4()), bot_id, last_ver + 1, updates["system_prompt"], prompt_note, now),
            )

        row = conn.execute("SELECT * FROM bots WHERE id = ?", (bot_id,)).fetchone()
    return _serialize_bot(row)


@app.post("/api/bots/{bot_id}/clone")
def clone_bot(bot_id: str):
    with db_session() as conn:
        src = conn.execute("SELECT * FROM bots WHERE id = ?", (bot_id,)).fetchone()
        if not src:
            raise HTTPException(status_code=404, detail="Bot not found")
        new_id = str(uuid.uuid4())
        now = utc_now()
        conn.execute(
            """
            INSERT INTO bots (
                id, name, description, avatar_color, llm_provider, llm_model,
                temperature, max_tokens, system_prompt, greeting_message,
                few_shot_json, voice_config_json, stt_config_json, active_workflow_id,
                created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
            """,
            (
                new_id,
                f"{src['name']} (Copy)",
                src["description"],
                src["avatar_color"],
                src["llm_provider"],
                src["llm_model"],
                src["temperature"],
                src["max_tokens"],
                src["system_prompt"],
                src["greeting_message"],
                src["few_shot_json"],
                src["voice_config_json"],
                src["stt_config_json"],
                now,
                now,
            ),
        )
        # Clone workflows
        wfs = conn.execute("SELECT * FROM workflows WHERE bot_id = ?", (bot_id,)).fetchall()
        active_new_wf = None
        for wf in wfs:
            new_wf_id = str(uuid.uuid4())
            conn.execute(
                "INSERT INTO workflows (id, bot_id, name, description, graph_json, is_active, version, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (new_wf_id, new_id, wf["name"], wf["description"], wf["graph_json"], wf["is_active"], 1, now),
            )
            if wf["is_active"]:
                active_new_wf = new_wf_id
        if active_new_wf:
            conn.execute("UPDATE bots SET active_workflow_id = ? WHERE id = ?", (active_new_wf, new_id))
        row = conn.execute("SELECT * FROM bots WHERE id = ?", (new_id,)).fetchone()
    return _serialize_bot(row)


@app.delete("/api/bots/{bot_id}")
def delete_bot(bot_id: str):
    with db_session() as conn:
        cur = conn.execute("DELETE FROM bots WHERE id = ?", (bot_id,))
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Bot not found")
    return {"deleted": True}


@app.get("/api/bots/{bot_id}/prompt-versions")
def list_prompt_versions(bot_id: str):
    with db_session() as conn:
        rows = conn.execute(
            "SELECT * FROM prompt_versions WHERE bot_id = ? ORDER BY version DESC",
            (bot_id,),
        ).fetchall()
    return [dict(r) for r in rows]


# ---------------- Response Overrides & Pronunciation ----------------

@app.get("/api/bots/{bot_id}/overrides")
def list_overrides(bot_id: str):
    with db_session() as conn:
        rows = conn.execute(
            "SELECT * FROM response_overrides WHERE bot_id = ? ORDER BY priority ASC, created_at DESC",
            (bot_id,),
        ).fetchall()
    return [dict(r) for r in rows]


@app.post("/api/bots/{bot_id}/overrides")
def create_override(bot_id: str, payload: OverrideCreate):
    oid = str(uuid.uuid4())
    now = utc_now()
    with db_session() as conn:
        conn.execute(
            """
            INSERT INTO response_overrides (id, bot_id, rule_type, pattern, response_text, priority, enabled, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (oid, bot_id, payload.rule_type, payload.pattern, payload.response_text, payload.priority, int(payload.enabled), now),
        )
        row = conn.execute("SELECT * FROM response_overrides WHERE id = ?", (oid,)).fetchone()
    return dict(row)


@app.delete("/api/overrides/{override_id}")
def delete_override(override_id: str):
    with db_session() as conn:
        conn.execute("DELETE FROM response_overrides WHERE id = ?", (override_id,))
    return {"deleted": True}


@app.get("/api/bots/{bot_id}/pronunciations")
def list_pronunciations(bot_id: str):
    with db_session() as conn:
        rows = conn.execute("SELECT * FROM pronunciation_rules WHERE bot_id = ?", (bot_id,)).fetchall()
    return [dict(r) for r in rows]


@app.post("/api/bots/{bot_id}/pronunciations")
def create_pronunciation(bot_id: str, payload: PronunciationCreate):
    pid = str(uuid.uuid4())
    with db_session() as conn:
        conn.execute(
            "INSERT INTO pronunciation_rules (id, bot_id, term, phonetic, enabled) VALUES (?, ?, ?, ?, ?)",
            (pid, bot_id, payload.term, payload.phonetic, int(payload.enabled)),
        )
        row = conn.execute("SELECT * FROM pronunciation_rules WHERE id = ?", (pid,)).fetchone()
    return dict(row)


@app.delete("/api/pronunciations/{rule_id}")
def delete_pronunciation(rule_id: str):
    with db_session() as conn:
        conn.execute("DELETE FROM pronunciation_rules WHERE id = ?", (rule_id,))
    return {"deleted": True}


# ---------------- Knowledge Base (RAG) ----------------

@app.get("/api/bots/{bot_id}/knowledge")
def list_knowledge_docs(bot_id: str):
    with db_session() as conn:
        rows = conn.execute(
            "SELECT * FROM knowledge_docs WHERE bot_id = ? ORDER BY created_at DESC",
            (bot_id,),
        ).fetchall()
    return [dict(r) for r in rows]


@app.get("/api/knowledge/{doc_id}/chunks")
def list_doc_chunks(doc_id: str):
    with db_session() as conn:
        rows = conn.execute(
            "SELECT id, doc_id, chunk_index, content FROM knowledge_chunks WHERE doc_id = ? ORDER BY chunk_index ASC",
            (doc_id,),
        ).fetchall()
    return [dict(r) for r in rows]


@app.post("/api/bots/{bot_id}/knowledge/upload")
async def upload_knowledge_file(
    bot_id: str,
    file: UploadFile = File(...),
    chunk_size: int = Form(450),
    chunk_overlap: int = Form(60),
):
    raw = await file.read()
    filename = file.filename or "uploaded.txt"
    try:
        text = extract_text_from_file(filename, raw)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if not text.strip():
        raise HTTPException(status_code=400, detail="No readable text found in uploaded file.")
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "txt"
    return await ingest_document(
        bot_id=bot_id,
        filename=filename,
        file_type=ext,
        content=text,
        chunk_size=chunk_size,
        chunk_overlap=chunk_overlap,
    )


@app.post("/api/bots/{bot_id}/knowledge/text")
async def add_knowledge_text(bot_id: str, payload: KnowledgeTextCreate):
    return await ingest_document(
        bot_id=bot_id,
        filename=payload.title if "." in payload.title else f"{payload.title}.md",
        file_type="md",
        content=payload.content,
        chunk_size=payload.chunk_size,
        chunk_overlap=payload.chunk_overlap,
    )


@app.post("/api/bots/{bot_id}/knowledge/search")
async def test_knowledge_search(bot_id: str, payload: KnowledgeSearchRequest):
    results = await search_knowledge(bot_id, payload.query, top_k=payload.top_k)
    return {"query": payload.query, "results": results}


@app.delete("/api/knowledge/{doc_id}")
def delete_knowledge_doc(doc_id: str):
    with db_session() as conn:
        conn.execute("DELETE FROM knowledge_docs WHERE id = ?", (doc_id,))
    return {"deleted": True}


# ---------------- Visual Workflows ----------------

@app.get("/api/bots/{bot_id}/workflows")
def list_workflows(bot_id: str):
    with db_session() as conn:
        rows = conn.execute(
            "SELECT * FROM workflows WHERE bot_id = ? ORDER BY updated_at DESC",
            (bot_id,),
        ).fetchall()
    out = []
    for r in rows:
        item = dict(r)
        item["graph"] = parse_json_field(item.pop("graph_json", "{}"), {})
        item["is_active"] = bool(item["is_active"])
        out.append(item)
    return out


@app.post("/api/bots/{bot_id}/workflows")
def create_workflow(bot_id: str, payload: WorkflowCreate):
    wf_id = str(uuid.uuid4())
    now = utc_now()
    with db_session() as conn:
        if payload.is_active:
            conn.execute("UPDATE workflows SET is_active = 0 WHERE bot_id = ?", (bot_id,))
            conn.execute("UPDATE bots SET active_workflow_id = ? WHERE id = ?", (wf_id, bot_id))
        conn.execute(
            "INSERT INTO workflows (id, bot_id, name, description, graph_json, is_active, version, updated_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)",
            (wf_id, bot_id, payload.name, payload.description, json.dumps(payload.graph), int(payload.is_active), now),
        )
        row = conn.execute("SELECT * FROM workflows WHERE id = ?", (wf_id,)).fetchone()
    item = dict(row)
    item["graph"] = parse_json_field(item.pop("graph_json", "{}"), {})
    item["is_active"] = bool(item["is_active"])
    return item


@app.put("/api/workflows/{workflow_id}")
def update_workflow(workflow_id: str, payload: WorkflowUpdate):
    now = utc_now()
    with db_session() as conn:
        existing = conn.execute("SELECT * FROM workflows WHERE id = ?", (workflow_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Workflow not found")
        bot_id = existing["bot_id"]
        name = payload.name if payload.name is not None else existing["name"]
        desc = payload.description if payload.description is not None else existing["description"]
        graph_json = json.dumps(payload.graph) if payload.graph is not None else existing["graph_json"]
        is_active = int(payload.is_active) if payload.is_active is not None else existing["is_active"]
        if payload.is_active:
            conn.execute("UPDATE workflows SET is_active = 0 WHERE bot_id = ?", (bot_id,))
            conn.execute("UPDATE bots SET active_workflow_id = ? WHERE id = ?", (workflow_id, bot_id))
        conn.execute(
            "UPDATE workflows SET name = ?, description = ?, graph_json = ?, is_active = ?, version = version + 1, updated_at = ? WHERE id = ?",
            (name, desc, graph_json, is_active, now, workflow_id),
        )
        row = conn.execute("SELECT * FROM workflows WHERE id = ?", (workflow_id,)).fetchone()
    item = dict(row)
    item["graph"] = parse_json_field(item.pop("graph_json", "{}"), {})
    item["is_active"] = bool(item["is_active"])
    return item


@app.delete("/api/workflows/{workflow_id}")
def delete_workflow(workflow_id: str):
    with db_session() as conn:
        conn.execute("DELETE FROM workflows WHERE id = ?", (workflow_id,))
    return {"deleted": True}


# ---------------- History & Memory ----------------

@app.get("/api/bots/{bot_id}/conversations")
def list_conversations(bot_id: str):
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT c.*, (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) AS message_count
            FROM conversations c
            WHERE c.bot_id = ?
            ORDER BY c.updated_at DESC
            LIMIT 50
            """,
            (bot_id,),
        ).fetchall()
    out = []
    for r in rows:
        item = dict(r)
        item["state"] = parse_json_field(item.pop("state_json", "{}"), {})
        out.append(item)
    return out


@app.get("/api/conversations/{conversation_id}/messages")
def list_messages(conversation_id: str):
    with db_session() as conn:
        rows = conn.execute(
            "SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC",
            (conversation_id,),
        ).fetchall()
    out = []
    for r in rows:
        item = dict(r)
        item["rag_chunks"] = parse_json_field(item.pop("rag_chunks_json", "[]"), [])
        item["latency"] = parse_json_field(item.pop("latency_json", "{}"), {})
        out.append(item)
    return out


@app.delete("/api/conversations/{conversation_id}")
def delete_conversation(conversation_id: str):
    with db_session() as conn:
        conn.execute("DELETE FROM conversations WHERE id = ?", (conversation_id,))
    return {"deleted": True}


@app.get("/api/bots/{bot_id}/memories")
def list_memories(bot_id: str, user_key: str = "default-user"):
    return get_memories(bot_id, user_key=user_key, limit=100)


@app.post("/api/bots/{bot_id}/memories")
def create_memory_endpoint(bot_id: str, payload: MemoryCreate):
    return add_memory(
        bot_id=bot_id,
        user_key=payload.user_key,
        category=payload.category,
        fact=payload.fact,
        confidence=payload.confidence,
    )


@app.delete("/api/memories/{memory_id}")
def delete_memory(memory_id: str):
    with db_session() as conn:
        conn.execute("DELETE FROM user_memories WHERE id = ?", (memory_id,))
    return {"deleted": True}


# ---------------- Live Chat, Voice Preview & WebSocket ----------------

@app.post("/api/chat/turn")
async def chat_turn(payload: ChatTurnRequest):
    try:
        return await run_chat_turn(
            bot_id=payload.bot_id,
            user_message=payload.message,
            conversation_id=payload.conversation_id,
            user_key=payload.user_key,
            use_workflow=payload.use_workflow,
            use_rag=payload.use_rag,
            use_memory=payload.use_memory,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/voice/preview")
def voice_preview(payload: TTSPreviewRequest):
    spoken = apply_pronunciation_rules(payload.bot_id, payload.text) if payload.bot_id else payload.text
    tts = synthesize_server_tts(
        text=spoken,
        tts_engine=payload.tts_engine,
        voice_id=payload.voice_id,
        speed=payload.speed,
    )
    return {"spoken_text": spoken, "tts": tts}


@app.websocket("/ws/chat/{bot_id}")
async def websocket_chat(websocket: WebSocket, bot_id: str):
    await websocket.accept()
    try:
        while True:
            raw = await websocket.receive_json()
            msg = (raw.get("message") or "").strip()
            if not msg:
                continue
            result = await run_chat_turn(
                bot_id=bot_id,
                user_message=msg,
                conversation_id=raw.get("conversation_id"),
                user_key=raw.get("user_key") or "default-user",
                use_workflow=bool(raw.get("use_workflow", True)),
                use_rag=bool(raw.get("use_rag", True)),
                use_memory=bool(raw.get("use_memory", True)),
            )
            await websocket.send_json({"type": "turn_complete", "data": result})
    except WebSocketDisconnect:
        return

from __future__ import annotations

import json
import uuid

from app.database import db_session, utc_now


def seed_initial_data() -> None:
    """Seeds two ready-to-use bots, visual workflows, overrides, pronunciation rules,
    and a starter knowledge document on first boot."""
    with db_session() as conn:
        count = conn.execute("SELECT COUNT(*) FROM bots").fetchone()[0]
        if count > 0:
            return

        now = utc_now()

        # --- Bot 1: Aria (General Voice Assistant) ---
        aria_id = "bot-aria-default"
        aria_wf_id = "wf-aria-default"
        aria_prompt = (
            "You are {{bot_name}}, a warm, concise, and intelligent local AI voice assistant. "
            "Today is {{current_date}}. Speak naturally in 2-3 sentences so your replies sound great out loud. "
            "Use retrieved knowledge base facts when relevant and remember user preferences."
        )
        aria_graph = {
            "nodes": [
                {
                    "id": "start-1",
                    "type": "studioNode",
                    "position": {"x": 80, "y": 170},
                    "data": {"nodeType": "start", "label": "Start Turn"},
                },
                {
                    "id": "cond-1",
                    "type": "studioNode",
                    "position": {"x": 310, "y": 170},
                    "data": {"nodeType": "condition", "label": "Intent Router"},
                },
                {
                    "id": "rag-1",
                    "type": "studioNode",
                    "position": {"x": 570, "y": 40},
                    "data": {"nodeType": "rag", "label": "Knowledge Lookup", "topK": 4},
                },
                {
                    "id": "conv-rag",
                    "type": "studioNode",
                    "position": {"x": 830, "y": 40},
                    "data": {
                        "nodeType": "conversation",
                        "label": "Grounded Answer",
                        "prompt": "Answer strictly using the retrieved knowledge context. Cite the document name naturally.",
                    },
                },
                {
                    "id": "conv-gen",
                    "type": "studioNode",
                    "position": {"x": 570, "y": 200},
                    "data": {
                        "nodeType": "conversation",
                        "label": "General Voice Chat",
                        "prompt": "Have a natural, helpful spoken conversation.",
                    },
                },
                {
                    "id": "end-1",
                    "type": "studioNode",
                    "position": {"x": 570, "y": 350},
                    "data": {
                        "nodeType": "end",
                        "label": "Friendly Farewell",
                        "template": "It was great talking with you! Reach out anytime — everything stays saved locally.",
                    },
                },
            ],
            "edges": [
                {"id": "e1", "source": "start-1", "target": "cond-1", "data": {"conditionType": "always"}},
                {
                    "id": "e2",
                    "source": "cond-1",
                    "target": "rag-1",
                    "label": "Docs / FAQ",
                    "data": {"conditionType": "contains", "conditionValue": "pricing,hours,policy,guide,platform,voice,ollama,rag,help"},
                },
                {
                    "id": "e3",
                    "source": "cond-1",
                    "target": "end-1",
                    "label": "Goodbye",
                    "data": {"conditionType": "contains", "conditionValue": "goodbye,bye,exit,see you"},
                },
                {"id": "e4", "source": "cond-1", "target": "conv-gen", "label": "Default", "data": {"conditionType": "default"}},
                {"id": "e5", "source": "rag-1", "target": "conv-rag", "data": {"conditionType": "always"}},
            ],
        }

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
                aria_id,
                "Aria · Personal Voice Assistant",
                "Friendly all-purpose local voice assistant with RAG knowledge lookup and memory.",
                "#6366f1",
                "ollama",
                "qwen2.5:3b",
                0.6,
                280,
                aria_prompt,
                "Hi! I'm Aria, your local open-source AI voice assistant. How can I help you today?",
                json.dumps([
                    {"user": "What can you do?", "assistant": "I can answer questions from your uploaded documents, remember your preferences, and follow custom visual workflows — all running locally at zero cost."}
                ]),
                json.dumps({
                    "tts_engine": "browser_webspeech",
                    "voice_id": "default",
                    "voice_name": "System Default",
                    "speed": 1.0,
                    "pitch": 1.0,
                    "volume": 1.0,
                    "auto_speak": True,
                    "barge_in_enabled": True,
                }),
                json.dumps({
                    "stt_engine": "browser_webspeech",
                    "language": "en-US",
                    "whisper_model": "base",
                    "vad_silence_ms": 700,
                    "custom_vocabulary": "Ollama, Kokoro, Piper, FastAPI, RAG",
                    "continuous_mode": False,
                }),
                aria_wf_id,
                now,
                now,
            ),
        )

        conn.execute(
            """
            INSERT INTO prompt_versions (id, bot_id, version, system_prompt, note, created_at)
            VALUES (?, ?, 1, ?, 'Initial starter prompt', ?)
            """,
            (str(uuid.uuid4()), aria_id, aria_prompt, now),
        )

        conn.execute(
            """
            INSERT INTO workflows (id, bot_id, name, description, graph_json, is_active, version, updated_at)
            VALUES (?, ?, ?, ?, ?, 1, 1, ?)
            """,
            (
                aria_wf_id,
                aria_id,
                "Smart Intent & Knowledge Pipeline",
                "Routes document questions to RAG, farewells to a deterministic goodbye, and everything else to general voice chat.",
                json.dumps(aria_graph),
                now,
            ),
        )

        conn.execute(
            """
            INSERT INTO response_overrides (id, bot_id, rule_type, pattern, response_text, priority, enabled, created_at)
            VALUES (?, ?, 'contains', 'what is your cost', 'This entire AI Voice Bot Platform runs 100% locally using free and open-source software — zero subscription or API fees!', 5, 1, ?)
            """,
            (str(uuid.uuid4()), aria_id, now),
        )

        for term, phonetic in [("API", "A P I"), ("SQL", "sequel"), ("RAG", "rag"), ("TTS", "T T S")]:
            conn.execute(
                "INSERT INTO pronunciation_rules (id, bot_id, term, phonetic, enabled) VALUES (?, ?, ?, ?, 1)",
                (str(uuid.uuid4()), aria_id, term, phonetic),
            )

        # Starter Knowledge Document for Aria
        doc_id = str(uuid.uuid4())
        chunks = [
            "Platform Guide: This AI Voice Bot Platform is 100% free and open source. You can create multiple bots, customize voices, edit system prompts, upload PDF/DOCX/TXT knowledge files, and design visual workflows without modifying code.",
            "Voice & AI Engines: By default, the platform works immediately using Browser Web Speech for zero-download voice I/O. Install Ollama locally and run 'ollama pull qwen2.5:3b' for full offline LLM intelligence, and optionally install Kokoro-82M, Piper TTS, or faster-whisper for server-side neural speech.",
            "Support Hours & Policy: Local self-hosted bots run 24/7 on your own machine with complete privacy. All conversation logs, user memories, and uploaded documents are stored locally in SQLite inside backend/data/voicebot.db.",
        ]
        conn.execute(
            """
            INSERT INTO knowledge_docs (id, bot_id, filename, file_type, chunk_count, status, created_at)
            VALUES (?, ?, 'Platform_Quick_Guide.md', 'md', ?, 'ready', ?)
            """,
            (doc_id, aria_id, len(chunks), now),
        )
        for idx, ch in enumerate(chunks):
            conn.execute(
                """
                INSERT INTO knowledge_chunks (id, doc_id, bot_id, chunk_index, content, embedding_json)
                VALUES (?, ?, ?, ?, ?, NULL)
                """,
                (str(uuid.uuid4()), doc_id, aria_id, idx, ch),
            )

        # --- Bot 2: Nova (Support & Booking Agent) ---
        nova_id = "bot-nova-booking"
        nova_wf_id = "wf-nova-booking"
        nova_prompt = (
            "You are {{bot_name}}, a polite and efficient appointment scheduling and customer support agent. "
            "Collect the caller's name, email, and preferred date clearly, and confirm details concisely."
        )
        nova_graph = {
            "nodes": [
                {"id": "n-start", "type": "studioNode", "position": {"x": 60, "y": 150}, "data": {"nodeType": "start", "label": "Incoming Call"}},
                {"id": "n-ext-email", "type": "studioNode", "position": {"x": 280, "y": 150}, "data": {"nodeType": "extract", "label": "Extract Email", "variableName": "email"}},
                {"id": "n-ext-date", "type": "studioNode", "position": {"x": 500, "y": 150}, "data": {"nodeType": "extract", "label": "Extract Date", "variableName": "date"}},
                {"id": "n-cond", "type": "studioNode", "position": {"x": 720, "y": 150}, "data": {"nodeType": "condition", "label": "Has Email?"}},
                {
                    "id": "n-confirm",
                    "type": "studioNode",
                    "position": {"x": 960, "y": 60},
                    "data": {
                        "nodeType": "static_speak",
                        "label": "Confirm Booking",
                        "template": "Awesome! I have recorded your booking request for {{date or 'your requested slot'}} and will send confirmation to {{email}}.",
                    },
                },
                {
                    "id": "n-ask",
                    "type": "studioNode",
                    "position": {"x": 960, "y": 240},
                    "data": {
                        "nodeType": "conversation",
                        "label": "Collect Details",
                        "prompt": "Politely ask for the user's email address and preferred appointment day.",
                    },
                },
            ],
            "edges": [
                {"id": "ne1", "source": "n-start", "target": "n-ext-email", "data": {"conditionType": "always"}},
                {"id": "ne2", "source": "n-ext-email", "target": "n-ext-date", "data": {"conditionType": "always"}},
                {"id": "ne3", "source": "n-ext-date", "target": "n-cond", "data": {"conditionType": "always"}},
                {"id": "ne4", "source": "n-cond", "target": "n-confirm", "label": "Email Found", "data": {"conditionType": "var_exists", "conditionValue": "email"}},
                {"id": "ne5", "source": "n-cond", "target": "n-ask", "label": "Need Info", "data": {"conditionType": "default"}},
            ],
        }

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
                nova_id,
                "Nova · Support & Booking Agent",
                "Structured slot-extraction voice bot that captures email & date via visual workflow.",
                "#10b981",
                "ollama",
                "qwen2.5:3b",
                0.4,
                240,
                nova_prompt,
                "Hello! Welcome to Nova Booking Desk. Tell me your preferred day and email address to schedule an appointment.",
                json.dumps([]),
                json.dumps({
                    "tts_engine": "browser_webspeech",
                    "voice_id": "default",
                    "voice_name": "System Default",
                    "speed": 1.05,
                    "pitch": 1.0,
                    "volume": 1.0,
                    "auto_speak": True,
                    "barge_in_enabled": True,
                }),
                json.dumps({
                    "stt_engine": "browser_webspeech",
                    "language": "en-US",
                    "whisper_model": "base",
                    "vad_silence_ms": 650,
                    "custom_vocabulary": "appointment, booking, reschedule",
                    "continuous_mode": False,
                }),
                nova_wf_id,
                now,
                now,
            ),
        )

        conn.execute(
            """
            INSERT INTO prompt_versions (id, bot_id, version, system_prompt, note, created_at)
            VALUES (?, ?, 1, ?, 'Initial booking agent prompt', ?)
            """,
            (str(uuid.uuid4()), nova_id, nova_prompt, now),
        )

        conn.execute(
            """
            INSERT INTO workflows (id, bot_id, name, description, graph_json, is_active, version, updated_at)
            VALUES (?, ?, ?, ?, ?, 1, 1, ?)
            """,
            (
                nova_wf_id,
                nova_id,
                "Appointment Slot Extraction Flow",
                "Extracts email & date from speech, then confirms automatically or asks follow-up questions.",
                json.dumps(nova_graph),
                now,
            ),
        )

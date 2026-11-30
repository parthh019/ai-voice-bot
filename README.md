# VoiceForge Local · 100% Free & Open-Source AI Voice Bot Platform

A self-hosted, zero-subscription AI Voice Bot Platform that runs completely locally on your own machine — no paid APIs, no cloud lock-in, and no Docker required.

## Features Included

- **Multi-Bot Studio:** Create, clone, customize, and export unlimited bots with independent personas, LLM settings, voices, knowledge bases, and workflows.
- **Prompt Management & No-Code Response Overrides:** Versioned Jinja2 system prompts (`{{bot_name}}`, `{{current_date}}`, `{{memory_facts}}`, `{{rag_context}}`), few-shot training examples, and priority deterministic overrides (`exact`, `contains`, `regex`, `blocked_topic`).
- **Voice, STT & TTS Configuration Panel:** Switch between instant **Browser Web Speech**, **Kokoro-82M** (Apache 2.0), and **Piper TTS** (MIT); tune speed, pitch, volume, barge-in interruption, VAD silence threshold, custom vocabulary, and a **Pronunciation Lexicon** (`API` -> `A P I`, `SQL` -> `sequel`).
- **Local Knowledge Base (RAG):** Upload `.pdf`, `.docx`, `.txt`, `.md`, `.csv`, or paste text directly. Hybrid local retrieval (Ollama `nomic-embed-text` dense vectors + built-in offline lexical scoring) with chunk inspector and live search tester.
- **Visual Workflow Builder (`@xyflow/react`):** Drag-and-drop control-flow editor (`Start`, `Condition Router`, `RAG Lookup`, `Extract Variable`, `Action / Webhook`, `AI Conversation`, `Static Speak`, `End`) executed deterministically by the Python backend.
- **Conversation History & Long-Term Memory:** Persistent SQLite storage of every turn, latency waterfall, retrieved RAG chunks, and automatically extracted user facts.
- **Live Voice & Text Playground:** Talk via microphone (with barge-in interrupt) or type text while inspecting live workflow execution traces, RAG chunks, latency breakdowns, and one-click response overrides.

## Quick Start (Windows PowerShell)

```powershell
# 1. Start both Backend (port 8000) and Frontend (port 5173)
.\start.ps1
```

Then open **http://127.0.0.1:5173** in Chrome or Edge.

### Manual Startup

**Backend (FastAPI + SQLite):**
```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

**Frontend (React + Vite):**
```powershell
cd frontend
npm run dev
```

## Optional: Upgrade to Full Offline Local LLM & Neural Speech (Still \$0)

The platform works **immediately** out of the box using Browser Web Speech + local RAG/Workflows/Overrides. Whenever you want full open-ended local LLM intelligence:

1. Install **[Ollama](https://ollama.com/download)** (free & open source).
2. Pull a fast CPU-friendly or GPU model:
   ```powershell
   ollama pull qwen2.5:3b
   ollama pull nomic-embed-text
   ```
3. Refresh the studio UI — the sidebar badge automatically switches to **Ollama Online** and lists all your installed models.
4. *(Optional)* Install local Python neural TTS/STT (`faster-whisper`, `kokoro`, `piper-tts`):
   ```powershell
   backend\.venv\Scripts\pip.exe install -r backend\requirements-local-ai.txt
   ```

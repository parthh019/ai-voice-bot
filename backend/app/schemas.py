from __future__ import annotations

from typing import Any, Literal
from pydantic import BaseModel, Field


class FewShotExample(BaseModel):
    user: str
    assistant: str


class VoiceConfig(BaseModel):
    tts_engine: Literal["browser_webspeech", "kokoro", "piper"] = "browser_webspeech"
    voice_id: str = "default"
    voice_name: str = "System Default"
    speed: float = Field(default=1.0, ge=0.5, le=2.0)
    pitch: float = Field(default=1.0, ge=0.5, le=2.0)
    volume: float = Field(default=1.0, ge=0.1, le=1.0)
    auto_speak: bool = True
    barge_in_enabled: bool = True


class STTConfig(BaseModel):
    stt_engine: Literal["browser_webspeech", "faster_whisper"] = "browser_webspeech"
    language: str = "en-US"
    whisper_model: str = "base"
    vad_silence_ms: int = Field(default=700, ge=250, le=3000)
    custom_vocabulary: str = ""
    continuous_mode: bool = False


class BotCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    description: str = ""
    avatar_color: str = "#6366f1"
    llm_provider: Literal["ollama", "local_fallback"] = "ollama"
    llm_model: str = "qwen2.5:3b"
    temperature: float = Field(default=0.6, ge=0.0, le=2.0)
    max_tokens: int = Field(default=320, ge=32, le=4096)
    system_prompt: str = (
        "You are {{bot_name}}, a concise, friendly, and helpful AI voice assistant. "
        "Keep responses clear and natural for spoken conversation."
    )
    greeting_message: str = "Hi! I'm your local AI voice assistant. How can I help you today?"
    few_shot: list[FewShotExample] = Field(default_factory=list)
    voice_config: VoiceConfig = Field(default_factory=VoiceConfig)
    stt_config: STTConfig = Field(default_factory=STTConfig)


class BotUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    avatar_color: str | None = None
    llm_provider: Literal["ollama", "local_fallback"] | None = None
    llm_model: str | None = None
    temperature: float | None = Field(default=None, ge=0.0, le=2.0)
    max_tokens: int | None = Field(default=None, ge=32, le=4096)
    system_prompt: str | None = None
    prompt_note: str | None = None
    greeting_message: str | None = None
    few_shot: list[FewShotExample] | None = None
    voice_config: VoiceConfig | None = None
    stt_config: STTConfig | None = None
    active_workflow_id: str | None = None


class OverrideCreate(BaseModel):
    rule_type: Literal["exact", "contains", "regex", "blocked_topic"] = "contains"
    pattern: str = Field(..., min_length=1)
    response_text: str = Field(..., min_length=1)
    priority: int = 10
    enabled: bool = True


class PronunciationCreate(BaseModel):
    term: str = Field(..., min_length=1)
    phonetic: str = Field(..., min_length=1)
    enabled: bool = True


class KnowledgeTextCreate(BaseModel):
    title: str = Field(..., min_length=1)
    content: str = Field(..., min_length=1)
    chunk_size: int = Field(default=450, ge=100, le=2000)
    chunk_overlap: int = Field(default=60, ge=0, le=400)


class KnowledgeSearchRequest(BaseModel):
    query: str = Field(..., min_length=1)
    top_k: int = Field(default=4, ge=1, le=12)


class WorkflowCreate(BaseModel):
    name: str = Field(..., min_length=1)
    description: str = ""
    graph: dict[str, Any] = Field(default_factory=dict)
    is_active: bool = True


class WorkflowUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    graph: dict[str, Any] | None = None
    is_active: bool | None = None


class MemoryCreate(BaseModel):
    user_key: str = "default-user"
    category: str = "general"
    fact: str = Field(..., min_length=1)
    confidence: float = Field(default=1.0, ge=0.0, le=1.0)


class ChatTurnRequest(BaseModel):
    bot_id: str
    conversation_id: str | None = None
    user_key: str = "default-user"
    message: str = Field(..., min_length=1)
    use_workflow: bool = True
    use_rag: bool = True
    use_memory: bool = True


class TTSPreviewRequest(BaseModel):
    bot_id: str | None = None
    text: str = Field(..., min_length=1, max_length=600)
    tts_engine: Literal["browser_webspeech", "kokoro", "piper"] = "browser_webspeech"
    voice_id: str = "default"
    speed: float = 1.0

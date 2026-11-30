export interface FewShotExample {
  user: string;
  assistant: string;
}

export interface VoiceConfig {
  tts_engine: "browser_webspeech" | "kokoro" | "piper";
  voice_id: string;
  voice_name: string;
  speed: number;
  pitch: number;
  volume: number;
  auto_speak: boolean;
  barge_in_enabled: boolean;
}

export interface STTConfig {
  stt_engine: "browser_webspeech" | "faster_whisper";
  language: string;
  whisper_model: string;
  vad_silence_ms: number;
  custom_vocabulary: string;
  continuous_mode: boolean;
}

export interface Bot {
  id: string;
  name: string;
  description: string;
  avatar_color: string;
  llm_provider: "ollama" | "local_fallback";
  llm_model: string;
  temperature: number;
  max_tokens: number;
  system_prompt: string;
  greeting_message: string;
  few_shot: FewShotExample[];
  voice_config: VoiceConfig;
  stt_config: STTConfig;
  active_workflow_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface PromptVersion {
  id: string;
  bot_id: string;
  version: number;
  system_prompt: string;
  note: string;
  created_at: string;
}

export interface ResponseOverride {
  id: string;
  bot_id: string;
  rule_type: "exact" | "contains" | "regex" | "blocked_topic";
  pattern: string;
  response_text: string;
  priority: number;
  enabled: number | boolean;
  created_at: string;
}

export interface PronunciationRule {
  id: string;
  bot_id: string;
  term: string;
  phonetic: string;
  enabled: number | boolean;
}

export interface KnowledgeDoc {
  id: string;
  bot_id: string;
  filename: string;
  file_type: string;
  chunk_count: number;
  status: string;
  created_at: string;
}

export interface KnowledgeChunk {
  id?: string;
  chunk_id?: string;
  doc_id: string;
  filename?: string;
  chunk_index: number;
  content: string;
  score?: number;
}

export interface WorkflowItem {
  id: string;
  bot_id: string;
  name: string;
  description: string;
  graph: {
    nodes: any[];
    edges: any[];
  };
  is_active: boolean;
  version: number;
  updated_at: string;
}

export interface ConversationItem {
  id: string;
  bot_id: string;
  user_key: string;
  title: string;
  state: Record<string, any>;
  message_count?: number;
  created_at: string;
  updated_at: string;
}

export interface ChatMessage {
  id: string;
  conversation_id?: string;
  role: "user" | "assistant" | "system";
  content: string;
  spoken_text?: string;
  workflow_node_id?: string | null;
  rag_chunks?: KnowledgeChunk[];
  latency?: Record<string, any>;
  created_at?: string;
}

export interface UserMemory {
  id: string;
  bot_id: string;
  user_key: string;
  category: string;
  fact: string;
  confidence: number;
  created_at: string;
}

export interface SystemStatus {
  status: string;
  ollama: {
    available: boolean;
    url: string;
    models: string[];
  };
  voice: {
    tts_engines: Record<string, { available: boolean; label: string }>;
    stt_engines: Record<string, { available: boolean; label: string }>;
    server_voices: Array<{ id: string; name: string; engine: string }>;
  };
  stats: {
    bots: number;
    documents: number;
    conversations: number;
    memories: number;
  };
}

export interface TurnResponse {
  conversation_id: string;
  message_id: string;
  reply: string;
  spoken_text: string;
  override_hit: Record<string, any> | null;
  workflow_trace: Array<{ node_id: string; node_type: string; label: string }>;
  active_node_id: string | null;
  variables: Record<string, any>;
  rag_chunks: KnowledgeChunk[];
  new_memories: UserMemory[];
  memories: UserMemory[];
  latency: {
    memory_ms: number;
    workflow_rag_ms: number;
    llm_ms: number;
    tts_ms: number;
    total_ms: number;
    engine: string;
  };
  tts: {
    mode: string;
    engine: string;
    audio_base64?: string | null;
    mime_type?: string;
  };
}

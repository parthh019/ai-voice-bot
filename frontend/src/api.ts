import type {
  Bot,
  ChatMessage,
  ConversationItem,
  KnowledgeChunk,
  KnowledgeDoc,
  PromptVersion,
  PronunciationRule,
  ResponseOverride,
  SystemStatus,
  TurnResponse,
  UserMemory,
  WorkflowItem,
} from "./types";

async function req<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers: options?.body instanceof FormData ? undefined : { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getStatus: () => req<SystemStatus>("/api/system/status"),

  // Bots
  listBots: () => req<Bot[]>("/api/bots"),
  createBot: (data: Partial<Bot>) => req<Bot>("/api/bots", { method: "POST", body: JSON.stringify(data) }),
  updateBot: (botId: string, data: Record<string, any>) =>
    req<Bot>(`/api/bots/${botId}`, { method: "PATCH", body: JSON.stringify(data) }),
  cloneBot: (botId: string) => req<Bot>(`/api/bots/${botId}/clone`, { method: "POST" }),
  deleteBot: (botId: string) => req<{ deleted: boolean }>(`/api/bots/${botId}`, { method: "DELETE" }),
  listPromptVersions: (botId: string) => req<PromptVersion[]>(`/api/bots/${botId}/prompt-versions`),

  // Overrides & Pronunciation
  listOverrides: (botId: string) => req<ResponseOverride[]>(`/api/bots/${botId}/overrides`),
  createOverride: (botId: string, data: Partial<ResponseOverride>) =>
    req<ResponseOverride>(`/api/bots/${botId}/overrides`, { method: "POST", body: JSON.stringify(data) }),
  deleteOverride: (id: string) => req<{ deleted: boolean }>(`/api/overrides/${id}`, { method: "DELETE" }),

  listPronunciations: (botId: string) => req<PronunciationRule[]>(`/api/bots/${botId}/pronunciations`),
  createPronunciation: (botId: string, data: { term: string; phonetic: string }) =>
    req<PronunciationRule>(`/api/bots/${botId}/pronunciations`, { method: "POST", body: JSON.stringify(data) }),
  deletePronunciation: (id: string) => req<{ deleted: boolean }>(`/api/pronunciations/${id}`, { method: "DELETE" }),

  // Knowledge Base
  listKnowledge: (botId: string) => req<KnowledgeDoc[]>(`/api/bots/${botId}/knowledge`),
  listChunks: (docId: string) => req<KnowledgeChunk[]>(`/api/knowledge/${docId}/chunks`),
  uploadKnowledgeFile: (botId: string, file: File, chunkSize = 450, chunkOverlap = 60) => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("chunk_size", String(chunkSize));
    fd.append("chunk_overlap", String(chunkOverlap));
    return req<KnowledgeDoc>(`/api/bots/${botId}/knowledge/upload`, { method: "POST", body: fd });
  },
  addKnowledgeText: (botId: string, title: string, content: string) =>
    req<KnowledgeDoc>(`/api/bots/${botId}/knowledge/text`, {
      method: "POST",
      body: JSON.stringify({ title, content }),
    }),
  searchKnowledge: (botId: string, query: string, top_k = 4) =>
    req<{ query: string; results: KnowledgeChunk[] }>(`/api/bots/${botId}/knowledge/search`, {
      method: "POST",
      body: JSON.stringify({ query, top_k }),
    }),
  deleteKnowledge: (docId: string) => req<{ deleted: boolean }>(`/api/knowledge/${docId}`, { method: "DELETE" }),

  // Workflows
  listWorkflows: (botId: string) => req<WorkflowItem[]>(`/api/bots/${botId}/workflows`),
  createWorkflow: (botId: string, data: Partial<WorkflowItem>) =>
    req<WorkflowItem>(`/api/bots/${botId}/workflows`, { method: "POST", body: JSON.stringify(data) }),
  updateWorkflow: (workflowId: string, data: Partial<WorkflowItem>) =>
    req<WorkflowItem>(`/api/workflows/${workflowId}`, { method: "PUT", body: JSON.stringify(data) }),
  deleteWorkflow: (workflowId: string) => req<{ deleted: boolean }>(`/api/workflows/${workflowId}`, { method: "DELETE" }),

  // History & Memory
  listConversations: (botId: string) => req<ConversationItem[]>(`/api/bots/${botId}/conversations`),
  listMessages: (convId: string) => req<ChatMessage[]>(`/api/conversations/${convId}/messages`),
  deleteConversation: (convId: string) => req<{ deleted: boolean }>(`/api/conversations/${convId}`, { method: "DELETE" }),

  listMemories: (botId: string, userKey = "default-user") =>
    req<UserMemory[]>(`/api/bots/${botId}/memories?user_key=${encodeURIComponent(userKey)}`),
  createMemory: (botId: string, data: { user_key?: string; category: string; fact: string }) =>
    req<UserMemory>(`/api/bots/${botId}/memories`, { method: "POST", body: JSON.stringify(data) }),
  deleteMemory: (id: string) => req<{ deleted: boolean }>(`/api/memories/${id}`, { method: "DELETE" }),

  // Live Chat & Voice Preview
  sendChatTurn: (payload: {
    bot_id: string;
    conversation_id?: string | null;
    user_key?: string;
    message: string;
    use_workflow?: boolean;
    use_rag?: boolean;
    use_memory?: boolean;
  }) => req<TurnResponse>("/api/chat/turn", { method: "POST", body: JSON.stringify(payload) }),

  previewVoice: (payload: {
    bot_id?: string;
    text: string;
    tts_engine: string;
    voice_id: string;
    speed: number;
  }) =>
    req<{ spoken_text: string; tts: TurnResponse["tts"] }>("/api/voice/preview", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};

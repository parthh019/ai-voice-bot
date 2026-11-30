import React, { useEffect, useState } from "react";
import { Brain, Clock, MessageSquare, Plus, Trash2 } from "lucide-react";
import { api } from "../api";
import type { Bot, ChatMessage, ConversationItem, UserMemory } from "../types";

interface Props {
  bot: Bot;
}

export const HistoryMemoryPage: React.FC<Props> = ({ bot }) => {
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [memories, setMemories] = useState<UserMemory[]>([]);

  const [category, setCategory] = useState("preference");
  const [fact, setFact] = useState("");

  const loadAll = () => {
    api.listConversations(bot.id).then(setConversations).catch(() => {});
    api.listMemories(bot.id).then(setMemories).catch(() => {});
  };

  useEffect(() => {
    loadAll();
    setSelectedConvId(null);
    setMessages([]);
  }, [bot.id]);

  const handleSelectConv = async (convId: string) => {
    setSelectedConvId(convId);
    const msgs = await api.listMessages(convId);
    setMessages(msgs);
  };

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fact.trim()) return;
    const created = await api.createMemory(bot.id, { category, fact: fact.trim() });
    setMemories((prev) => [created, ...prev]);
    setFact("");
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <Brain className="w-6 h-6 text-indigo-400" />
          Conversation History & Long-Term Memory
        </h1>
        <p className="text-sm text-slate-400">
          Review past voice/text sessions with latency & RAG telemetry, and inspect or edit persistent facts remembered by this bot.
        </p>
      </div>

      {/* Long-Term Memory Panel */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
          Persistent User Memories ({memories.length})
        </h2>
        <form onSubmit={handleAddMemory} className="flex flex-wrap gap-2.5">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
          >
            <option value="identity">Identity</option>
            <option value="preference">Preference</option>
            <option value="contact">Contact</option>
            <option value="location">Location</option>
            <option value="general">General</option>
          </select>
          <input
            placeholder="Add a persistent fact (e.g. 'User prefers brief answers under 2 sentences')..."
            value={fact}
            onChange={(e) => setFact(e.target.value)}
            className="flex-1 min-w-64 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Save Memory
          </button>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {memories.map((m) => (
            <div
              key={m.id}
              className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-xs"
            >
              <div>
                <span className="px-2 py-0.5 rounded bg-indigo-950 text-indigo-300 font-mono uppercase text-[10px] mr-2">
                  {m.category}
                </span>
                <span className="text-slate-200">{m.fact}</span>
              </div>
              <button
                onClick={async () => {
                  await api.deleteMemory(m.id);
                  setMemories((prev) => prev.filter((item) => item.id !== m.id));
                }}
                className="text-slate-500 hover:text-rose-400 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
          {memories.length === 0 && (
            <p className="text-xs text-slate-500">
              No saved facts yet. Mention your name, email, or preferences in the Playground and they will be extracted automatically!
            </p>
          )}
        </div>
      </div>

      {/* Conversation History Explorer */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-emerald-400" /> Sessions ({conversations.length})
          </h2>
          <div className="space-y-2 max-h-[28rem] overflow-y-auto">
            {conversations.map((c) => (
              <div
                key={c.id}
                onClick={() => handleSelectConv(c.id)}
                className={`p-3 rounded-lg border cursor-pointer flex items-center justify-between gap-2 ${
                  selectedConvId === c.id
                    ? "bg-indigo-950/60 border-indigo-500"
                    : "bg-slate-950 border-slate-800 hover:border-slate-700"
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-white truncate">{c.title}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {c.message_count ?? 0} messages · {new Date(c.updated_at).toLocaleString()}
                  </p>
                </div>
                <button
                  onClick={async (e) => {
                    e.stopPropagation();
                    await api.deleteConversation(c.id);
                    if (selectedConvId === c.id) {
                      setSelectedConvId(null);
                      setMessages([]);
                    }
                    loadAll();
                  }}
                  className="text-slate-500 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            {conversations.length === 0 && <p className="text-xs text-slate-500">No conversations recorded yet.</p>}
          </div>
        </div>

        <div className="lg:col-span-2 bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
            <MessageSquare className="w-4 h-4 text-indigo-400" /> Transcript Inspector
          </h2>
          <div className="space-y-3 max-h-[28rem] overflow-y-auto pr-1">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                  m.role === "user"
                    ? "bg-slate-950 border-slate-800"
                    : "bg-indigo-950/30 border-indigo-900/60"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className={`font-semibold uppercase ${m.role === "user" ? "text-slate-300" : "text-indigo-300"}`}>
                    {m.role}
                  </span>
                  {m.latency?.total_ms !== undefined && (
                    <span className="font-mono text-[11px] text-slate-400">
                      {m.latency.engine} · {m.latency.total_ms} ms
                    </span>
                  )}
                </div>
                <p className="text-slate-100 whitespace-pre-wrap leading-relaxed">{m.content}</p>
                {m.rag_chunks && m.rag_chunks.length > 0 && (
                  <p className="text-[11px] text-emerald-400">
                    Used {m.rag_chunks.length} RAG chunk(s): {m.rag_chunks.map((c) => c.filename).join(", ")}
                  </p>
                )}
              </div>
            ))}
            {messages.length === 0 && (
              <p className="text-xs text-slate-500">Select a session on the left to inspect its messages and metrics.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

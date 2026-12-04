import React, { useEffect, useMemo, useState } from "react";
import { Brain, Clock, MessageSquare, Plus, Trash2 } from "lucide-react";
import { api } from "../api";
import type { Bot, ChatMessage, ConversationItem, UserMemory } from "../types";

interface Props {
  bot: Bot;
}

export const HistoryMemoryPage: React.FC<Props> = ({ bot }) => {
  const [activeView, setActiveView] = useState<"transcripts" | "memories">("transcripts");
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [memories, setMemories] = useState<UserMemory[]>([]);

  const [category, setCategory] = useState("preference");
  const [fact, setFact] = useState("");
  const [toast, setToast] = useState("");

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
    setToast("Memory saved.");
    setTimeout(() => setToast(""), 2500);
  };

  const totalMessages = useMemo(
    () => conversations.reduce((sum, c) => sum + (c.message_count ?? 0), 0),
    [conversations]
  );

  const avgLatencyMs = useMemo(() => {
    const vals = messages
      .map((m) => m.latency?.total_ms)
      .filter((v): v is number => typeof v === "number" && !Number.isNaN(v));
    if (vals.length === 0) return null;
    return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
  }, [messages]);

  return (
    <div className="space-y-5">
      {/* Real Telemetry KPI Strip (Inspired by AgentOS Pre-launch Report) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="vitoz-card p-4">
          <div className="vitoz-mono text-[10.5px] uppercase tracking-wider" style={{ color: "var(--text-subtle)" }}>
            Recorded Sessions
          </div>
          <div className="vitoz-display text-[32px] mt-1">{conversations.length}</div>
          <div className="vitoz-helper mt-0.5">Saved for {bot.name}</div>
        </div>
        <div className="vitoz-card p-4">
          <div className="vitoz-mono text-[10.5px] uppercase tracking-wider" style={{ color: "var(--text-subtle)" }}>
            Total Turns Logged
          </div>
          <div className="vitoz-display text-[32px] mt-1">{totalMessages}</div>
          <div className="vitoz-helper mt-0.5">User &amp; assistant messages</div>
        </div>
        <div className="vitoz-card p-4">
          <div className="vitoz-mono text-[10.5px] uppercase tracking-wider" style={{ color: "var(--text-subtle)" }}>
            Selected Avg Latency
          </div>
          <div className="vitoz-display text-[32px] mt-1">
            {avgLatencyMs !== null ? `${avgLatencyMs}ms` : "—"}
          </div>
          <div className="vitoz-helper mt-0.5">
            {avgLatencyMs !== null ? "Across selected session" : "Select a session below"}
          </div>
        </div>
        <div className="vitoz-card p-4">
          <div className="vitoz-mono text-[10.5px] uppercase tracking-wider" style={{ color: "var(--text-subtle)" }}>
            Remembered Facts
          </div>
          <div className="vitoz-display text-[32px] mt-1">{memories.length}</div>
          <div className="vitoz-helper mt-0.5">Persistent user memory</div>
        </div>
      </div>

      {/* Clean View Switcher */}
      <div role="tablist" aria-label="History and Memory views" className="vitoz-segmented">
        <button
          type="button"
          role="tab"
          aria-selected={activeView === "transcripts"}
          onClick={() => setActiveView("transcripts")}
          className="vitoz-seg-btn"
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>01 · Session Transcripts</span>
          <span className="vitoz-pill vitoz-pill-neutral">{conversations.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeView === "memories"}
          onClick={() => setActiveView("memories")}
          className="vitoz-seg-btn"
        >
          <Brain className="w-3.5 h-3.5" />
          <span>02 · Persistent User Memory</span>
          <span className="vitoz-pill vitoz-pill-violet">{memories.length}</span>
        </button>
      </div>

      {toast && (
        <div className="vitoz-alert vitoz-alert-success" role="status">
          <span>{toast}</span>
        </div>
      )}

      {/* VIEW 01: Conversation History Explorer */}
      {activeView === "transcripts" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 vitoz-animate-in">
          <section className="vitoz-card flex flex-col">
            <div className="vitoz-card-header">
              <h2 className="vitoz-card-title flex items-center gap-1.5">
                <Clock className="w-4 h-4" style={{ color: "var(--primary)" }} />
                Sessions
              </h2>
              <span className="vitoz-pill vitoz-pill-neutral">{conversations.length}</span>
            </div>
            <div className="vitoz-card-body space-y-2 max-h-[30rem] overflow-y-auto">
              {conversations.map((c) => {
                const active = selectedConvId === c.id;
                return (
                  <div
                    key={c.id}
                    onClick={() => handleSelectConv(c.id)}
                    className="p-3 cursor-pointer flex items-center justify-between gap-2 transition"
                    style={{
                      borderRadius: "var(--radius-sm)",
                      backgroundColor: active ? "var(--primary-soft)" : "var(--surface-muted)",
                      border: `1px solid ${active ? "var(--primary-border)" : "var(--border)"}`,
                    }}
                  >
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium truncate m-0" style={{ color: "var(--heading)" }}>
                        {c.title}
                      </p>
                      <p className="vitoz-helper mt-0.5 m-0">
                        {c.message_count ?? 0} messages · {new Date(c.updated_at).toLocaleString()}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async (e) => {
                        e.stopPropagation();
                        await api.deleteConversation(c.id);
                        if (selectedConvId === c.id) {
                          setSelectedConvId(null);
                          setMessages([]);
                        }
                        loadAll();
                      }}
                      aria-label={`Delete conversation ${c.title}`}
                      className="vitoz-btn vitoz-btn-danger vitoz-btn-sm shrink-0"
                      style={{ height: 28, padding: "0 8px" }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
              {conversations.length === 0 && (
                <div className="vitoz-empty">No conversations recorded yet. Start a session in Voice Playground.</div>
              )}
            </div>
          </section>

          <section className="lg:col-span-2 vitoz-card flex flex-col">
            <div className="vitoz-card-header">
              <h2 className="vitoz-card-title flex items-center gap-1.5">
                <MessageSquare className="w-4 h-4" style={{ color: "var(--primary)" }} />
                Transcript Inspector
              </h2>
              {messages.length > 0 && <span className="vitoz-pill vitoz-pill-violet">{messages.length} turns</span>}
            </div>
            <div className="vitoz-card-body space-y-3 max-h-[30rem] overflow-y-auto">
              {messages.map((m) => {
                const isAssistant = m.role === "assistant";
                return (
                  <div
                    key={m.id}
                    className="p-3.5 text-[13px] space-y-1.5"
                    style={{
                      borderRadius: "var(--radius-sm)",
                      backgroundColor: isAssistant ? "var(--primary-soft)" : "var(--surface-muted)",
                      border: `1px solid ${isAssistant ? "var(--primary-border)" : "var(--border)"}`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`vitoz-pill uppercase vitoz-mono text-[10px] ${
                          isAssistant ? "vitoz-pill-violet" : "vitoz-pill-neutral"
                        }`}
                      >
                        {m.role}
                      </span>
                      {m.latency?.total_ms !== undefined && (
                        <span className="vitoz-mono text-[11px]" style={{ color: "var(--text-subtle)" }}>
                          {m.latency.engine} · {m.latency.total_ms} ms
                        </span>
                      )}
                    </div>
                    <p className="whitespace-pre-wrap leading-relaxed m-0" style={{ color: "var(--heading)" }}>
                      {m.content}
                    </p>
                    {m.rag_chunks && m.rag_chunks.length > 0 && (
                      <p className="text-[11.5px] font-medium m-0" style={{ color: "var(--success)" }}>
                        Used {m.rag_chunks.length} RAG chunk(s): {m.rag_chunks.map((c) => c.filename).join(", ")}
                      </p>
                    )}
                  </div>
                );
              })}
              {messages.length === 0 && (
                <div className="vitoz-empty">Select a session on the left to inspect its transcript and latency telemetry.</div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* VIEW 02: Long-Term Memory Panel */}
      {activeView === "memories" && (
        <section className="vitoz-card vitoz-animate-in">
          <div className="vitoz-card-header">
            <div>
              <h2 className="vitoz-card-title">Persistent User Memories</h2>
              <p className="vitoz-card-subtitle">
                Facts automatically extracted during conversations or added manually for this bot.
              </p>
            </div>
            <span className="vitoz-pill vitoz-pill-violet">{memories.length} facts</span>
          </div>

          <div className="vitoz-card-body space-y-4">
            <form onSubmit={handleAddMemory} className="vitoz-surface-muted p-4 flex flex-wrap gap-3 items-end">
              <div className="w-40">
                <label htmlFor="memory-category" className="vitoz-label">
                  Category
                </label>
                <select
                  id="memory-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="vitoz-select"
                >
                  <option value="identity">Identity</option>
                  <option value="preference">Preference</option>
                  <option value="contact">Contact</option>
                  <option value="location">Location</option>
                  <option value="general">General</option>
                </select>
              </div>
              <div className="flex-1 min-w-60">
                <label htmlFor="memory-fact" className="vitoz-label">
                  Fact
                </label>
                <input
                  id="memory-fact"
                  placeholder="e.g. User prefers brief answers under 2 sentences..."
                  value={fact}
                  onChange={(e) => setFact(e.target.value)}
                  className="vitoz-input"
                />
              </div>
              <button
                type="submit"
                disabled={!fact.trim()}
                className="vitoz-btn vitoz-btn-primary"
                style={{ height: 38 }}
              >
                <Plus className="w-3.5 h-3.5" /> Save Memory
              </button>
            </form>

            {memories.length === 0 ? (
              <div className="vitoz-empty">
                No saved facts yet. Mention your name, email, or preferences in the Playground and they will be extracted automatically.
              </div>
            ) : (
              <div className="vitoz-table-wrap">
                <table className="vitoz-table">
                  <thead>
                    <tr>
                      <th>Category</th>
                      <th>Remembered Fact</th>
                      <th className="text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {memories.map((m) => (
                      <tr key={m.id}>
                        <td>
                          <span className="vitoz-pill vitoz-pill-violet vitoz-mono uppercase">{m.category}</span>
                        </td>
                        <td style={{ color: "var(--heading)" }}>{m.fact}</td>
                        <td className="text-right">
                          <button
                            type="button"
                            onClick={async () => {
                              await api.deleteMemory(m.id);
                              setMemories((prev) => prev.filter((item) => item.id !== m.id));
                            }}
                            aria-label={`Delete memory: ${m.fact}`}
                            className="vitoz-btn vitoz-btn-danger vitoz-btn-sm"
                            style={{ height: 28, padding: "0 8px" }}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
};

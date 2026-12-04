import React, { useEffect, useRef, useState } from "react";
import {
  Activity,
  BookOpen,
  Brain,
  CheckCircle2,
  GitBranch,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Shield,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import { api } from "../api";
import type { Bot, TurnResponse } from "../types";
import {
  createSpeechRecognizer,
  isSpeechRecognitionSupported,
  speakText,
  stopSpeaking,
} from "../utils/speech";
import { Modal } from "../components/Modal";

interface LocalMsg {
  id: string;
  role: "user" | "assistant";
  content: string;
  spoken_text?: string;
  userPrompt?: string;
  turn?: TurnResponse;
}

interface Props {
  bot: Bot;
}

export const PlaygroundPage: React.FC<Props> = ({ bot }) => {
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<LocalMsg[]>([]);
  const [input, setInput] = useState("");
  const [interimText, setInterimText] = useState("");
  const [sending, setSending] = useState(false);

  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [muted, setMuted] = useState(false);

  // Pipeline toggles
  const [useWorkflow, setUseWorkflow] = useState(true);
  const [useRag, setUseRag] = useState(true);
  const [useMemory, setUseMemory] = useState(true);

  // Right inspector state
  const [inspectorTab, setInspectorTab] = useState<"trace" | "rag" | "latency" | "memory">("trace");
  const [lastTurn, setLastTurn] = useState<TurnResponse | null>(null);
  const [quickToast, setQuickToast] = useState("");

  // Override Modal state
  const [overrideTarget, setOverrideTarget] = useState<LocalMsg | null>(null);
  const [overrideReply, setOverrideReply] = useState("");
  const [savingOverride, setSavingOverride] = useState(false);

  const recognizerRef = useRef<any>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    stopSpeaking();
    recognizerRef.current?.stop?.();
    setListening(false);
    setSpeaking(false);
    setConversationId(null);
    setLastTurn(null);
    setMessages([
      {
        id: "greeting",
        role: "assistant",
        content: bot.greeting_message,
        spoken_text: bot.greeting_message,
      },
    ]);
  }, [bot.id]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, interimText]);

  const sendMessage = async (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || sending) return;

    stopSpeaking();
    setSpeaking(false);
    setInput("");
    setInterimText("");
    setSending(true);

    const userMsg: LocalMsg = { id: `u-${Date.now()}`, role: "user", content: clean };
    setMessages((prev) => [...prev, userMsg]);

    try {
      const res = await api.sendChatTurn({
        bot_id: bot.id,
        conversation_id: conversationId,
        message: clean,
        use_workflow: useWorkflow,
        use_rag: useRag,
        use_memory: useMemory,
      });

      setConversationId(res.conversation_id);
      setLastTurn(res);
      setMessages((prev) => [
        ...prev,
        {
          id: res.message_id,
          role: "assistant",
          content: res.reply,
          spoken_text: res.spoken_text,
          userPrompt: clean,
          turn: res,
        },
      ]);

      if (!muted && bot.voice_config.auto_speak) {
        speakText(
          res.spoken_text || res.reply,
          bot.voice_config,
          res.tts,
          () => setSpeaking(true),
          () => setSpeaking(false)
        );
      }
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        { id: `err-${Date.now()}`, role: "assistant", content: `Error: ${err.message}` },
      ]);
    } finally {
      setSending(false);
    }
  };

  const toggleMic = () => {
    if (!isSpeechRecognitionSupported()) {
      setQuickToast("Your browser doesn't support Web Speech Recognition. Try Chrome/Edge or use text input.");
      setTimeout(() => setQuickToast(""), 3500);
      return;
    }

    if (listening) {
      recognizerRef.current?.stop?.();
      setListening(false);
      return;
    }

    if (bot.voice_config.barge_in_enabled) {
      stopSpeaking();
      setSpeaking(false);
    }

    const rec = createSpeechRecognizer({
      language: bot.stt_config.language || "en-US",
      continuous: bot.stt_config.continuous_mode,
      onInterim: (txt) => {
        if (bot.voice_config.barge_in_enabled) stopSpeaking();
        setInterimText(txt);
      },
      onFinal: (finalTxt) => {
        setInterimText("");
        sendMessage(finalTxt);
      },
      onEnd: () => setListening(false),
      onError: () => setListening(false),
    });
    recognizerRef.current = rec;
    rec.start();
    setListening(true);
  };

  const openQuickOverride = (msg: LocalMsg) => {
    if (!msg.userPrompt) return;
    setOverrideTarget(msg);
    setOverrideReply(msg.content);
  };

  const handleSaveQuickOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!overrideTarget?.userPrompt || !overrideReply.trim() || savingOverride) return;
    setSavingOverride(true);
    try {
      await api.createOverride(bot.id, {
        rule_type: "contains",
        pattern: overrideTarget.userPrompt,
        response_text: overrideReply.trim(),
        priority: 5,
      });
      setOverrideTarget(null);
      setQuickToast("Override saved! Future turns matching this phrase will use your exact response.");
      setTimeout(() => setQuickToast(""), 3500);
    } finally {
      setSavingOverride(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch" style={{ minHeight: "calc(100vh - 138px)" }}>
      {/* Main Voice & Chat Studio */}
      <section
        className="lg:col-span-8 vitoz-card flex flex-col overflow-hidden"
        style={{ height: "calc(100vh - 138px)", minHeight: "540px" }}
      >
        {/* Studio Header */}
        <div
          className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
          style={{
            borderBottom: "1px solid var(--border)",
            background: "var(--bg-hero)",
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-9 h-9 shrink-0 flex items-center justify-center text-white font-bold text-[12px]"
              style={{
                backgroundColor: bot.avatar_color || "var(--primary)",
                borderRadius: "8px",
                boxShadow: "var(--shadow-xs)",
              }}
            >
              {bot.name.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[14.5px] font-semibold truncate" style={{ color: "var(--heading)" }}>
                  {bot.name}
                </span>
                {listening && (
                  <span className="vitoz-pill vitoz-pill-danger">
                    <span className="flex items-center gap-0.5 h-3">
                      <span className="vitoz-wave-bar h-2" style={{ animationDelay: "0ms" }} />
                      <span className="vitoz-wave-bar h-3" style={{ animationDelay: "150ms" }} />
                      <span className="vitoz-wave-bar h-2" style={{ animationDelay: "300ms" }} />
                    </span>
                    Listening
                  </span>
                )}
                {speaking && !listening && (
                  <span className="vitoz-pill vitoz-pill-violet">
                    <span className="flex items-center gap-0.5 h-3">
                      <span className="vitoz-wave-bar h-2" style={{ animationDelay: "0ms" }} />
                      <span className="vitoz-wave-bar h-3" style={{ animationDelay: "150ms" }} />
                      <span className="vitoz-wave-bar h-2" style={{ animationDelay: "300ms" }} />
                    </span>
                    Speaking
                  </span>
                )}
              </div>
              <div className="vitoz-mono text-[11px] truncate" style={{ color: "var(--text-subtle)" }}>
                {bot.llm_model} · {bot.voice_config.voice_name} ({bot.voice_config.speed}x)
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[12px]">
            {[
              { label: "Workflow", checked: useWorkflow, set: setUseWorkflow },
              { label: "RAG", checked: useRag, set: setUseRag },
              { label: "Memory", checked: useMemory, set: setUseMemory },
            ].map((toggle) => (
              <label
                key={toggle.label}
                className="flex items-center gap-1.5 px-2.5 py-1.5 cursor-pointer transition"
                style={{
                  backgroundColor: "var(--surface)",
                  border: `1px solid ${toggle.checked ? "var(--primary-border)" : "var(--border)"}`,
                  borderRadius: "var(--radius-sm)",
                  color: "var(--heading)",
                }}
              >
                <input
                  type="checkbox"
                  checked={toggle.checked}
                  onChange={(e) => toggle.set(e.target.checked)}
                  className="vitoz-checkbox"
                />
                {toggle.label}
              </label>
            ))}

            <button
              type="button"
              onClick={() => {
                setMuted((m) => !m);
                if (!muted) stopSpeaking();
              }}
              className="vitoz-icon-btn"
              style={{ width: 32, height: 32 }}
              title={muted ? "Unmute TTS" : "Mute TTS"}
              aria-label={muted ? "Unmute TTS" : "Mute TTS"}
            >
              {muted ? (
                <VolumeX className="w-4 h-4" style={{ color: "var(--danger)" }} />
              ) : (
                <Volume2 className="w-4 h-4" style={{ color: "var(--success)" }} />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                stopSpeaking();
                setConversationId(null);
                setLastTurn(null);
                setMessages([{ id: "greeting", role: "assistant", content: bot.greeting_message }]);
              }}
              className="vitoz-btn vitoz-btn-secondary vitoz-btn-sm"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>
          </div>
        </div>

        {quickToast && (
          <div className="mx-5 mt-3 vitoz-alert vitoz-alert-success text-[12.5px]" role="status">
            <span>{quickToast}</span>
          </div>
        )}

        {/* Messages Stream */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((m) => {
            const isUser = m.role === "user";
            return (
              <div key={m.id} className={`flex flex-col ${isUser ? "items-end" : "items-start"} vitoz-animate-in`}>
                <div
                  className="max-w-[85%] px-4 py-3 text-[13.5px] leading-relaxed"
                  style={{
                    borderRadius: isUser ? "12px 12px 3px 12px" : "12px 12px 12px 3px",
                    backgroundColor: isUser ? "var(--cta-bg)" : "var(--surface-muted)",
                    color: isUser ? "var(--cta-text)" : "var(--heading)",
                    border: isUser ? "1px solid transparent" : "1px solid var(--border)",
                    boxShadow: "var(--shadow-xs)",
                  }}
                >
                  <p className="whitespace-pre-wrap m-0">{m.content}</p>
                  {!isUser && (
                    <div
                      className="flex flex-wrap items-center gap-3.5 mt-2.5 pt-2 text-[11.5px]"
                      style={{
                        borderTop: "1px solid var(--border)",
                        color: "var(--text-subtle)",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          speakText(
                            m.spoken_text || m.content,
                            bot.voice_config,
                            m.turn?.tts,
                            () => setSpeaking(true),
                            () => setSpeaking(false)
                          )
                        }
                        className="flex items-center gap-1 font-medium cursor-pointer hover:underline"
                        style={{ color: "var(--primary)", background: "none", border: "none", padding: 0 }}
                      >
                        <Volume2 className="w-3.5 h-3.5" /> Replay Voice
                      </button>
                      {m.userPrompt && (
                        <button
                          type="button"
                          onClick={() => openQuickOverride(m)}
                          className="flex items-center gap-1 font-medium cursor-pointer hover:underline"
                          style={{ color: "var(--heading)", background: "none", border: "none", padding: 0 }}
                        >
                          <Shield className="w-3.5 h-3.5" /> Override Reply
                        </button>
                      )}
                      {m.turn?.latency && (
                        <span className="ml-auto vitoz-mono text-[10.5px]" style={{ color: "var(--text-subtle)" }}>
                          {m.turn.latency.engine} · {m.turn.latency.total_ms}ms
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {sending && (
            <div className="flex justify-start">
              <div
                className="px-4 py-2.5 text-[12.5px] flex items-center gap-2"
                style={{
                  borderRadius: "10px",
                  backgroundColor: "var(--primary-soft)",
                  border: "1px solid var(--primary-border)",
                  color: "var(--primary)",
                }}
              >
                <span className="flex items-center gap-0.5 h-3">
                  <span className="vitoz-wave-bar h-2" style={{ animationDelay: "0ms" }} />
                  <span className="vitoz-wave-bar h-3" style={{ animationDelay: "120ms" }} />
                  <span className="vitoz-wave-bar h-2" style={{ animationDelay: "240ms" }} />
                </span>
                Thinking &amp; running workflow...
              </div>
            </div>
          )}

          {interimText && (
            <div className="flex justify-end">
              <div
                className="px-3.5 py-2 text-[12.5px] italic"
                style={{
                  borderRadius: "var(--radius-sm)",
                  backgroundColor: "var(--primary-soft)",
                  border: "1px solid var(--primary-border)",
                  color: "var(--heading)",
                }}
              >
                Listening: "{interimText}"...
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Voice & Text Composer */}
        <div
          className="p-4 space-y-2.5"
          style={{
            borderTop: "1px solid var(--border)",
            backgroundColor: "var(--surface-muted)",
          }}
        >
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleMic}
              aria-label={listening ? "Stop listening" : "Speak to bot"}
              title={listening ? "Stop Listening" : "Speak to Bot"}
              className={`vitoz-btn shrink-0 ${listening ? "" : "vitoz-btn-violet"}`}
              style={{
                width: 42,
                height: 42,
                padding: 0,
                borderRadius: "8px",
                ...(listening
                  ? {
                      backgroundColor: "var(--danger)",
                      borderColor: "var(--danger)",
                      color: "#ffffff",
                    }
                  : {}),
              }}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage(input);
              }}
              className="flex-1 flex items-center gap-2"
            >
              <input
                aria-label="Message input"
                placeholder={listening ? "Listening to your microphone..." : "Type a message or click the microphone to talk..."}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={sending}
                className="vitoz-input flex-1"
                style={{ height: 42 }}
              />
              {speaking && (
                <button
                  type="button"
                  onClick={() => {
                    stopSpeaking();
                    setSpeaking(false);
                  }}
                  className="vitoz-btn vitoz-btn-danger"
                  style={{ height: 42 }}
                >
                  <Square className="w-3.5 h-3.5" /> Interrupt
                </button>
              )}
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="vitoz-btn vitoz-btn-primary"
                style={{ height: 42 }}
              >
                <Send className="w-4 h-4" /> Send
              </button>
            </form>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
            <span className="vitoz-mono text-[10px] uppercase tracking-wider mr-1" style={{ color: "var(--text-subtle)" }}>
              Try:
            </span>
            {[
              "What is your cost?",
              "Tell me about the platform guide",
              "Book an appointment for tomorrow, alex@example.com",
            ].map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => sendMessage(sample)}
                className="px-2.5 py-1 text-[11.5px] cursor-pointer transition hover:border-[var(--primary-border)]"
                style={{
                  backgroundColor: "var(--surface)",
                  border: "1px solid var(--border)",
                  borderRadius: "999px",
                  color: "var(--text)",
                }}
              >
                {sample}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Right-Hand Orchestration & Telemetry Inspector */}
      <aside
        className="lg:col-span-4 vitoz-card flex flex-col overflow-hidden"
        style={{ height: "calc(100vh - 138px)", minHeight: "540px" }}
      >
        <div
          className="px-4 py-3 flex items-center justify-between"
          style={{ borderBottom: "1px solid var(--border)" }}
        >
          <span className="vitoz-mono text-[11px] uppercase tracking-wider font-semibold" style={{ color: "var(--heading)" }}>
            Live Turn Inspector
          </span>
          {lastTurn && (
            <span className="vitoz-pill vitoz-pill-success vitoz-mono text-[10.5px]">
              {lastTurn.latency.total_ms} ms
            </span>
          )}
        </div>

        <div
          role="tablist"
          aria-label="Turn inspector"
          className="grid grid-cols-4"
          style={{ borderBottom: "1px solid var(--border)" }}
        >
          {[
            { id: "trace", label: "Trace", icon: GitBranch },
            { id: "rag", label: "RAG", icon: BookOpen },
            { id: "latency", label: "Latency", icon: Activity },
            { id: "memory", label: "Memory", icon: Brain },
          ].map((tab) => {
            const Icon = tab.icon;
            const selected = inspectorTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setInspectorTab(tab.id as any)}
                className="vitoz-tab-btn flex-col py-2.5 text-[11px]"
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div role="tabpanel" className="flex-1 overflow-y-auto p-4 text-[12.5px] space-y-3.5">
          {!lastTurn ? (
            <div className="vitoz-empty mt-4">
              Send a voice or text turn to inspect the live workflow execution path, retrieved knowledge chunks, latency waterfall, and extracted user memories.
            </div>
          ) : (
            <>
              {inspectorTab === "trace" && (
                <div className="space-y-4">
                  {lastTurn.override_hit && (
                    <div className="vitoz-alert vitoz-alert-violet flex-col items-start gap-1">
                      <span className="font-semibold text-[12px]">Deterministic Override Matched</span>
                      <span className="vitoz-mono text-[11px]">
                        [{lastTurn.override_hit.rule_type}] "{lastTurn.override_hit.pattern}"
                      </span>
                    </div>
                  )}

                  {/* Vertical Execution Timeline (Inspired by AgentOS Active Workflow) */}
                  <div>
                    <p
                      className="vitoz-mono uppercase font-medium text-[10.5px] tracking-wider mb-2.5"
                      style={{ color: "var(--text-subtle)" }}
                    >
                      Execution Timeline
                    </p>
                    {lastTurn.workflow_trace.length === 0 ? (
                      <div className="vitoz-empty">No workflow nodes executed on this turn.</div>
                    ) : (
                      <div className="space-y-2 relative">
                        {lastTurn.workflow_trace.map((step, i) => {
                          const isActive = step.node_id === lastTurn.active_node_id;
                          return (
                            <div
                              key={`${step.node_id}-${i}`}
                              className="p-2.5 flex items-center justify-between gap-2 transition"
                              style={{
                                borderRadius: "var(--radius-sm)",
                                backgroundColor: isActive ? "var(--primary-soft)" : "var(--surface-muted)",
                                border: `1px solid ${isActive ? "var(--primary-border)" : "var(--border)"}`,
                              }}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <CheckCircle2
                                  className="w-3.5 h-3.5 shrink-0"
                                  style={{ color: isActive ? "var(--primary)" : "var(--success)" }}
                                />
                                <span className="font-medium truncate" style={{ color: "var(--heading)" }}>
                                  {step.label}
                                </span>
                              </div>
                              <span className="vitoz-pill vitoz-pill-violet vitoz-mono uppercase text-[10px]">
                                {step.node_type}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div>
                    <p
                      className="vitoz-mono uppercase font-medium text-[10.5px] tracking-wider mb-1.5"
                      style={{ color: "var(--text-subtle)" }}
                    >
                      Session Variables
                    </p>
                    <pre
                      className="p-3 text-[11px] vitoz-mono overflow-x-auto m-0"
                      style={{
                        borderRadius: "var(--radius-sm)",
                        backgroundColor: "var(--surface-muted)",
                        border: "1px solid var(--border)",
                        color: "var(--heading)",
                      }}
                    >
                      {JSON.stringify(lastTurn.variables, null, 2)}
                    </pre>
                  </div>
                </div>
              )}

              {inspectorTab === "rag" && (
                <div className="space-y-2.5">
                  {lastTurn.rag_chunks.map((c, idx) => (
                    <div key={idx} className="vitoz-surface-muted p-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold truncate" style={{ color: "var(--heading)" }}>
                          {c.filename}
                        </span>
                        <span className="vitoz-pill vitoz-pill-success vitoz-mono">{c.score}</span>
                      </div>
                      <p className="leading-relaxed m-0" style={{ color: "var(--text)" }}>
                        {c.content}
                      </p>
                    </div>
                  ))}
                  {lastTurn.rag_chunks.length === 0 && (
                    <div className="vitoz-empty">No knowledge base chunks matched this turn.</div>
                  )}
                </div>
              )}

              {inspectorTab === "latency" && (
                <div className="space-y-2.5">
                  {[
                    { label: "Memory Lookup & Extract", val: lastTurn.latency.memory_ms, color: "var(--success)" },
                    { label: "Workflow & RAG Retrieval", val: lastTurn.latency.workflow_rag_ms, color: "var(--info)" },
                    { label: "LLM Generation", val: lastTurn.latency.llm_ms, color: "var(--primary)" },
                    { label: "TTS Synthesis Prep", val: lastTurn.latency.tts_ms, color: "var(--layer-voice)" },
                  ].map((row) => (
                    <div key={row.label} className="vitoz-surface-muted p-3 space-y-1.5">
                      <div className="flex justify-between">
                        <span style={{ color: "var(--text)" }}>{row.label}</span>
                        <span className="vitoz-mono font-semibold" style={{ color: "var(--heading)" }}>
                          {row.val} ms
                        </span>
                      </div>
                      <div
                        className="h-1.5 overflow-hidden rounded-full"
                        style={{ backgroundColor: "var(--border)" }}
                      >
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            backgroundColor: row.color,
                            width: `${Math.min(100, Math.max(4, (row.val / Math.max(lastTurn.latency.total_ms, 1)) * 100))}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                  <div
                    className="p-3.5 flex justify-between font-semibold"
                    style={{
                      borderRadius: "var(--radius-sm)",
                      backgroundColor: "var(--primary-soft)",
                      border: "1px solid var(--primary-border)",
                      color: "var(--heading)",
                    }}
                  >
                    <span>Total Backend Latency</span>
                    <span className="vitoz-mono">{lastTurn.latency.total_ms} ms</span>
                  </div>
                  <p className="vitoz-helper m-0">
                    Active Engine: <span className="vitoz-mono font-semibold">{lastTurn.latency.engine}</span>
                  </p>
                </div>
              )}

              {inspectorTab === "memory" && (
                <div className="space-y-2.5">
                  {lastTurn.new_memories.length > 0 && (
                    <div className="vitoz-alert vitoz-alert-success text-[12px]">
                      Extracted {lastTurn.new_memories.length} new fact(s) from your last message.
                    </div>
                  )}
                  {lastTurn.memories.map((m) => (
                    <div key={m.id} className="vitoz-surface-muted p-3 space-y-1">
                      <span className="vitoz-pill vitoz-pill-violet vitoz-mono uppercase text-[10px]">
                        {m.category}
                      </span>
                      <p className="m-0" style={{ color: "var(--heading)" }}>
                        {m.fact}
                      </p>
                    </div>
                  ))}
                  {lastTurn.memories.length === 0 && (
                    <div className="vitoz-empty">No user memories saved yet.</div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </aside>

      {/* Quick Response Override Modal */}
      <Modal
        open={Boolean(overrideTarget)}
        onClose={() => setOverrideTarget(null)}
        title="Create Deterministic Response Override"
        description={
          overrideTarget?.userPrompt
            ? `Triggers whenever a user message contains "${overrideTarget.userPrompt}".`
            : undefined
        }
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setOverrideTarget(null)}
              className="vitoz-btn vitoz-btn-secondary vitoz-btn-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="quick-override-form"
              disabled={savingOverride || !overrideReply.trim()}
              className="vitoz-btn vitoz-btn-primary vitoz-btn-sm"
            >
              {savingOverride ? "Saving..." : "Save Override"}
            </button>
          </>
        }
      >
        <form id="quick-override-form" onSubmit={handleSaveQuickOverride} className="space-y-3">
          <div>
            <label htmlFor="override-reply-input" className="vitoz-label">
              Exact Bot Response
            </label>
            <textarea
              id="override-reply-input"
              rows={4}
              value={overrideReply}
              onChange={(e) => setOverrideReply(e.target.value)}
              className="vitoz-textarea"
              required
            />
          </div>
        </form>
      </Modal>
    </div>
  );
};

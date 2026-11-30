import React, { useEffect, useRef, useState } from "react";
import {
  Activity,
  BookOpen,
  Brain,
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

    // Barge-in: immediately interrupt bot speech when user activates mic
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

  const handleQuickOverride = async (msg: LocalMsg) => {
    if (!msg.userPrompt) return;
    const customReply = window.prompt(
      `Create an instant no-code override whenever someone says:\n"${msg.userPrompt}"\n\nEnter the exact response the bot should give:`,
      msg.content
    );
    if (!customReply || !customReply.trim()) return;
    await api.createOverride(bot.id, {
      rule_type: "contains",
      pattern: msg.userPrompt,
      response_text: customReply.trim(),
      priority: 5,
    });
    setQuickToast("Override saved! Future turns matching this phrase will use your exact response.");
    setTimeout(() => setQuickToast(""), 3500);
  };

  return (
    <div className="h-[calc(100vh-1rem)] p-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Main Voice & Chat Area */}
      <div className="lg:col-span-8 flex flex-col bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden">
        {/* Top Bar */}
        <div className="px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center text-white font-bold text-sm"
              style={{ backgroundColor: bot.avatar_color }}
            >
              {bot.name.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <h1 className="text-sm font-bold text-white">{bot.name}</h1>
              <p className="text-[11px] text-slate-400">
                {bot.llm_model} · {bot.voice_config.voice_name} ({bot.voice_config.speed}x)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 cursor-pointer">
              <input type="checkbox" checked={useWorkflow} onChange={(e) => setUseWorkflow(e.target.checked)} className="accent-indigo-500" />
              Workflow
            </label>
            <label className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 cursor-pointer">
              <input type="checkbox" checked={useRag} onChange={(e) => setUseRag(e.target.checked)} className="accent-sky-500" />
              RAG
            </label>
            <label className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 cursor-pointer">
              <input type="checkbox" checked={useMemory} onChange={(e) => setUseMemory(e.target.checked)} className="accent-emerald-500" />
              Memory
            </label>
            <button
              onClick={() => {
                setMuted((m) => !m);
                if (!muted) stopSpeaking();
              }}
              className="p-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 hover:text-white cursor-pointer"
              title={muted ? "Unmute TTS" : "Mute TTS"}
            >
              {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
            </button>
            <button
              onClick={() => {
                stopSpeaking();
                setConversationId(null);
                setLastTurn(null);
                setMessages([{ id: "greeting", role: "assistant", content: bot.greeting_message }]);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> New Chat
            </button>
          </div>
        </div>

        {quickToast && (
          <div className="mx-4 mt-3 px-3.5 py-2 rounded-lg bg-emerald-950/90 border border-emerald-700/60 text-emerald-200 text-xs">
            {quickToast}
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((m) => (
            <div key={m.id} className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}>
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                  m.role === "user"
                    ? "bg-indigo-600 text-white rounded-br-sm"
                    : "bg-slate-950 border border-slate-800 text-slate-100 rounded-bl-sm"
                }`}
              >
                <p className="whitespace-pre-wrap">{m.content}</p>
                {m.role === "assistant" && (
                  <div className="flex flex-wrap items-center gap-3 mt-2 pt-2 border-t border-slate-800/80 text-[11px] text-slate-400">
                    <button
                      onClick={() =>
                        speakText(
                          m.spoken_text || m.content,
                          bot.voice_config,
                          m.turn?.tts,
                          () => setSpeaking(true),
                          () => setSpeaking(false)
                        )
                      }
                      className="hover:text-indigo-300 flex items-center gap-1 cursor-pointer"
                    >
                      <Volume2 className="w-3 h-3" /> Replay Voice
                    </button>
                    {m.userPrompt && (
                      <button
                        onClick={() => handleQuickOverride(m)}
                        className="hover:text-emerald-300 flex items-center gap-1 cursor-pointer"
                      >
                        <Shield className="w-3 h-3" /> Override Response
                      </button>
                    )}
                    {m.turn?.latency && (
                      <span className="ml-auto font-mono text-slate-500">
                        {m.turn.latency.engine} · {m.turn.latency.total_ms}ms
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}

          {interimText && (
            <div className="flex justify-end">
              <div className="px-4 py-2 rounded-2xl bg-indigo-950/60 border border-indigo-700/60 text-indigo-200 text-xs italic">
                Listening: "{interimText}"...
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Voice Orb & Input Bar */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/70 space-y-3">
          <div className="flex items-center gap-3">
            <button
              onClick={toggleMic}
              className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 transition shadow-lg cursor-pointer ${
                listening
                  ? "bg-rose-600 hover:bg-rose-500 animate-pulse shadow-rose-900/70"
                  : "bg-indigo-600 hover:bg-indigo-500 shadow-indigo-950/70"
              }`}
              title={listening ? "Stop Listening" : "Speak to Bot"}
            >
              {listening ? <MicOff className="w-5 h-5 text-white" /> : <Mic className="w-5 h-5 text-white" />}
            </button>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage(input);
              }}
              className="flex-1 flex gap-2"
            >
              <input
                placeholder={listening ? "Listening to your microphone..." : "Type a message or click the mic to speak..."}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={sending}
                className="flex-1 px-4 py-3 rounded-xl bg-slate-900 border border-slate-800 text-sm text-white focus:outline-none focus:border-indigo-500"
              />
              {speaking && (
                <button
                  type="button"
                  onClick={() => {
                    stopSpeaking();
                    setSpeaking(false);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-rose-950 border border-rose-700 text-rose-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" /> Interrupt
                </button>
              )}
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-4 h-4" /> Send
              </button>
            </form>
          </div>
          <div className="flex flex-wrap gap-2 text-[11px] text-slate-400">
            <span>Try asking:</span>
            {[
              "What is your cost?",
              "Tell me about the platform guide",
              "My name is Alex and I prefer concise replies",
              "Book an appointment for tomorrow, alex@example.com",
            ].map((sample) => (
              <button
                key={sample}
                onClick={() => sendMessage(sample)}
                className="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 cursor-pointer"
              >
                "{sample}"
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Live Inspector Drawer */}
      <div className="lg:col-span-4 flex flex-col bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="grid grid-cols-4 border-b border-slate-800 text-[11px] font-semibold">
          {[
            { id: "trace", label: "Workflow", icon: GitBranch },
            { id: "rag", label: "RAG", icon: BookOpen },
            { id: "latency", label: "Latency", icon: Activity },
            { id: "memory", label: "Memory", icon: Brain },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setInspectorTab(tab.id as any)}
                className={`py-3 flex flex-col items-center gap-1 border-b-2 transition cursor-pointer ${
                  inspectorTab === tab.id
                    ? "border-indigo-500 text-indigo-300 bg-slate-950/60"
                    : "border-transparent text-slate-400 hover:text-slate-200"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-4 text-xs space-y-3">
          {!lastTurn ? (
            <p className="text-slate-500 leading-relaxed">
              Send a voice or text message to inspect the live workflow node path, retrieved RAG chunks, turn latency breakdown, and extracted user memories.
            </p>
          ) : (
            <>
              {inspectorTab === "trace" && (
                <div className="space-y-3">
                  {lastTurn.override_hit && (
                    <div className="p-3 rounded-lg bg-amber-950/60 border border-amber-700/60 text-amber-200">
                      <p className="font-semibold">Deterministic Override Triggered</p>
                      <p className="mt-1 font-mono text-[11px]">
                        [{lastTurn.override_hit.rule_type}] "{lastTurn.override_hit.pattern}"
                      </p>
                    </div>
                  )}
                  <div>
                    <p className="text-slate-400 uppercase font-semibold text-[10px] mb-2">Execution Path</p>
                    <div className="space-y-2">
                      {lastTurn.workflow_trace.map((step, i) => (
                        <div
                          key={`${step.node_id}-${i}`}
                          className={`p-2.5 rounded-lg border flex items-center justify-between ${
                            step.node_id === lastTurn.active_node_id
                              ? "bg-indigo-950/70 border-indigo-500 text-white"
                              : "bg-slate-950 border-slate-800 text-slate-300"
                          }`}
                        >
                          <span className="font-medium">{step.label}</span>
                          <span className="font-mono text-[10px] uppercase text-indigo-300">{step.node_type}</span>
                        </div>
                      ))}
                      {lastTurn.workflow_trace.length === 0 && (
                        <p className="text-slate-500">No workflow nodes executed on this turn.</p>
                      )}
                    </div>
                  </div>
                  <div>
                    <p className="text-slate-400 uppercase font-semibold text-[10px] mb-1.5">Session Variables</p>
                    <pre className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-emerald-300 overflow-x-auto">
                      {JSON.stringify(lastTurn.variables, null, 2)}
                    </pre>
                  </div>
                </div>
              )}

              {inspectorTab === "rag" && (
                <div className="space-y-2.5">
                  {lastTurn.rag_chunks.map((c, idx) => (
                    <div key={idx} className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
                      <div className="flex justify-between">
                        <span className="font-semibold text-sky-300">{c.filename}</span>
                        <span className="font-mono text-emerald-300">{c.score}</span>
                      </div>
                      <p className="text-slate-300 leading-relaxed">{c.content}</p>
                    </div>
                  ))}
                  {lastTurn.rag_chunks.length === 0 && (
                    <p className="text-slate-500">No knowledge base chunks matched this turn.</p>
                  )}
                </div>
              )}

              {inspectorTab === "latency" && (
                <div className="space-y-2.5">
                  {[
                    { label: "Memory Lookup & Extract", val: lastTurn.latency.memory_ms, color: "bg-emerald-500" },
                    { label: "Workflow & RAG Retrieval", val: lastTurn.latency.workflow_rag_ms, color: "bg-sky-500" },
                    { label: "LLM Generation", val: lastTurn.latency.llm_ms, color: "bg-indigo-500" },
                    { label: "TTS Synthesis Prep", val: lastTurn.latency.tts_ms, color: "bg-amber-500" },
                  ].map((row) => (
                    <div key={row.label} className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-1.5">
                      <div className="flex justify-between">
                        <span className="text-slate-300">{row.label}</span>
                        <span className="font-mono text-white">{row.val} ms</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full ${row.color}`}
                          style={{
                            width: `${Math.min(100, Math.max(4, (row.val / Math.max(lastTurn.latency.total_ms, 1)) * 100))}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                  <div className="p-3 rounded-lg bg-indigo-950/60 border border-indigo-700/60 flex justify-between font-semibold text-white">
                    <span>Total Backend Latency</span>
                    <span className="font-mono">{lastTurn.latency.total_ms} ms</span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Active Engine: <span className="font-mono text-indigo-300">{lastTurn.latency.engine}</span>
                  </p>
                </div>
              )}

              {inspectorTab === "memory" && (
                <div className="space-y-2.5">
                  {lastTurn.new_memories.length > 0 && (
                    <div className="p-2.5 rounded-lg bg-emerald-950/60 border border-emerald-700/60 text-emerald-200">
                      Extracted {lastTurn.new_memories.length} new fact(s) from your last message!
                    </div>
                  )}
                  {lastTurn.memories.map((m) => (
                    <div key={m.id} className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                      <span className="text-[10px] font-mono uppercase text-indigo-300">{m.category}</span>
                      <p className="text-slate-200 mt-0.5">{m.fact}</p>
                    </div>
                  ))}
                  {lastTurn.memories.length === 0 && (
                    <p className="text-slate-500">No user memories saved yet.</p>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

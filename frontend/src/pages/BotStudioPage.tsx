import React, { useEffect, useState } from "react";
import { Copy, Download, History, Plus, RotateCcw, Save, Shield, Sparkles, Trash2 } from "lucide-react";
import { api } from "../api";
import type { Bot, FewShotExample, PromptVersion, ResponseOverride, SystemStatus } from "../types";

interface Props {
  bot: Bot;
  status: SystemStatus | null;
  onBotUpdated: (bot: Bot) => void;
  onBotCloned: (bot: Bot) => void;
  onBotDeleted: (botId: string) => void;
}

export const BotStudioPage: React.FC<Props> = ({
  bot,
  status,
  onBotUpdated,
  onBotCloned,
  onBotDeleted,
}) => {
  const [name, setName] = useState(bot.name);
  const [description, setDescription] = useState(bot.description);
  const [avatarColor, setAvatarColor] = useState(bot.avatar_color);
  const [llmProvider, setLlmProvider] = useState(bot.llm_provider);
  const [llmModel, setLlmModel] = useState(bot.llm_model);
  const [temperature, setTemperature] = useState(bot.temperature);
  const [maxTokens, setMaxTokens] = useState(bot.max_tokens);
  const [systemPrompt, setSystemPrompt] = useState(bot.system_prompt);
  const [greeting, setGreeting] = useState(bot.greeting_message);
  const [promptNote, setPromptNote] = useState("");
  const [fewShot, setFewShot] = useState<FewShotExample[]>(bot.few_shot || []);

  const [versions, setVersions] = useState<PromptVersion[]>([]);
  const [overrides, setOverrides] = useState<ResponseOverride[]>([]);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");

  // New override form
  const [ruleType, setRuleType] = useState<ResponseOverride["rule_type"]>("contains");
  const [pattern, setPattern] = useState("");
  const [overrideText, setOverrideText] = useState("");
  const [priority, setPriority] = useState(10);

  useEffect(() => {
    setName(bot.name);
    setDescription(bot.description);
    setAvatarColor(bot.avatar_color);
    setLlmProvider(bot.llm_provider);
    setLlmModel(bot.llm_model);
    setTemperature(bot.temperature);
    setMaxTokens(bot.max_tokens);
    setSystemPrompt(bot.system_prompt);
    setGreeting(bot.greeting_message);
    setFewShot(bot.few_shot || []);
    setPromptNote("");
    api.listPromptVersions(bot.id).then(setVersions).catch(() => {});
    api.listOverrides(bot.id).then(setOverrides).catch(() => {});
  }, [bot.id]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2600);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated = await api.updateBot(bot.id, {
        name,
        description,
        avatar_color: avatarColor,
        llm_provider: llmProvider,
        llm_model: llmModel,
        temperature,
        max_tokens: maxTokens,
        system_prompt: systemPrompt,
        prompt_note: promptNote || "Updated via Bot Studio",
        greeting_message: greeting,
        few_shot: fewShot.filter((ex) => ex.user.trim() && ex.assistant.trim()),
      });
      onBotUpdated(updated);
      setPromptNote("");
      const vers = await api.listPromptVersions(bot.id);
      setVersions(vers);
      showToast("Bot configuration & prompt saved.");
    } finally {
      setSaving(false);
    }
  };

  const handleAddOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pattern.trim() || !overrideText.trim()) return;
    const created = await api.createOverride(bot.id, {
      rule_type: ruleType,
      pattern: pattern.trim(),
      response_text: overrideText.trim(),
      priority,
    });
    setOverrides((prev) => [created, ...prev]);
    setPattern("");
    setOverrideText("");
    showToast("Response override rule added.");
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify({ bot, overrides }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${bot.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const ollamaModels = status?.ollama.models || [];
  const modelOptions = Array.from(new Set([llmModel, "qwen2.5:3b", "qwen2.5:7b", "llama3.2:3b", "gemma3:4b", ...ollamaModels]));

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-indigo-400" />
            Bot Studio & Prompt Engineering
          </h1>
          <p className="text-sm text-slate-400">
            Customize personality, local LLM parameters, versioned prompts, few-shot examples, and no-code response overrides.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={async () => {
              const cloned = await api.cloneBot(bot.id);
              onBotCloned(cloned);
              showToast("Bot cloned!");
            }}
            className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5 border border-slate-700 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" /> Clone
          </button>
          <button
            onClick={handleExport}
            className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5 border border-slate-700 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export JSON
          </button>
          <button
            onClick={async () => {
              if (window.confirm(`Delete "${bot.name}" and all its workflows/knowledge?`)) {
                await api.deleteBot(bot.id);
                onBotDeleted(bot.id);
              }
            }}
            className="px-3 py-2 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 text-rose-300 text-xs font-medium flex items-center gap-1.5 border border-rose-800/60 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" /> Delete
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold flex items-center gap-2 shadow-lg shadow-indigo-950/60 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" /> {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </div>

      {toast && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-950/80 border border-emerald-700/60 text-emerald-200 text-sm">
          {toast}
        </div>
      )}

      {/* Identity + Local LLM Settings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">Bot Identity</h2>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="sm:col-span-3">
              <label className="block text-xs text-slate-400 mb-1">Bot Name</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Accent</label>
              <input
                type="color"
                value={avatarColor}
                onChange={(e) => setAvatarColor(e.target.value)}
                className="w-full h-9 rounded-lg bg-slate-950 border border-slate-800 cursor-pointer"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Description</label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Greeting Message (Spoken on Call Start)</label>
            <input
              value={greeting}
              onChange={(e) => setGreeting(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">Local LLM Engine</h2>
            <span
              className={`text-xs px-2.5 py-0.5 rounded-full border ${
                status?.ollama.available
                  ? "bg-emerald-950/70 text-emerald-300 border-emerald-700/60"
                  : "bg-amber-950/70 text-amber-300 border-amber-700/60"
              }`}
            >
              {status?.ollama.available ? `Ollama Connected (${ollamaModels.length} models)` : "Ollama Not Running · Fallback Ready"}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Provider</label>
              <select
                value={llmProvider}
                onChange={(e) => setLlmProvider(e.target.value as Bot["llm_provider"])}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white"
              >
                <option value="ollama">Ollama (Local Open-Source LLM)</option>
                <option value="local_fallback">Offline Rule/RAG Fallback Only</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Model Name</label>
              <select
                value={llmModel}
                onChange={(e) => setLlmModel(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white"
              >
                {modelOptions.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="flex justify-between text-xs text-slate-400 mb-1">
                <span>Temperature</span>
                <span className="text-indigo-300 font-mono">{temperature.toFixed(2)}</span>
              </label>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={temperature}
                onChange={(e) => setTemperature(parseFloat(e.target.value))}
                className="w-full accent-indigo-500"
              />
            </div>
            <div>
              <label className="flex justify-between text-xs text-slate-400 mb-1">
                <span>Max Output Tokens</span>
                <span className="text-indigo-300 font-mono">{maxTokens}</span>
              </label>
              <input
                type="range"
                min={64}
                max={1024}
                step={32}
                value={maxTokens}
                onChange={(e) => setMaxTokens(parseInt(e.target.value, 10))}
                className="w-full accent-indigo-500"
              />
            </div>
          </div>
          <p className="text-xs text-slate-500">
            Tip: Lower max tokens (200–320) keeps spoken replies concise and fast on CPU-only machines.
          </p>
        </div>
      </div>

      {/* System Prompt + Version History */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">System Prompt & Persona Instructions</h2>
            <div className="flex flex-wrap gap-1.5">
              {["{{bot_name}}", "{{current_date}}", "{{memory_facts}}", "{{rag_context}}"].map((token) => (
                <button
                  key={token}
                  type="button"
                  onClick={() => setSystemPrompt((p) => `${p} ${token}`)}
                  className="text-[11px] font-mono px-2 py-0.5 rounded bg-indigo-950/70 text-indigo-300 border border-indigo-800/60 hover:bg-indigo-900/70 cursor-pointer"
                >
                  + {token}
                </button>
              ))}
            </div>
          </div>
          <textarea
            rows={7}
            value={systemPrompt}
            onChange={(e) => setSystemPrompt(e.target.value)}
            className="w-full p-3 rounded-lg bg-slate-950 border border-slate-800 text-sm font-mono text-slate-100 focus:outline-none focus:border-indigo-500"
          />
          <input
            placeholder="Optional version note (e.g. 'Made tone warmer and shorter')..."
            value={promptNote}
            onChange={(e) => setPromptNote(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
          />

          {/* Few-shot examples */}
          <div className="pt-3 border-t border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Few-Shot Training Examples</span>
              <button
                type="button"
                onClick={() => setFewShot((prev) => [...prev, { user: "", assistant: "" }])}
                className="text-xs text-indigo-400 hover:text-indigo-300 flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Example
              </button>
            </div>
            {fewShot.map((ex, idx) => (
              <div key={idx} className="grid grid-cols-1 md:grid-cols-2 gap-2 bg-slate-950/70 p-2.5 rounded-lg border border-slate-800">
                <input
                  placeholder="User says..."
                  value={ex.user}
                  onChange={(e) =>
                    setFewShot((prev) => prev.map((item, i) => (i === idx ? { ...item, user: e.target.value } : item)))
                  }
                  className="px-2.5 py-1.5 rounded bg-slate-900 border border-slate-800 text-xs text-white"
                />
                <div className="flex gap-2">
                  <input
                    placeholder="Ideal bot response..."
                    value={ex.assistant}
                    onChange={(e) =>
                      setFewShot((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, assistant: e.target.value } : item))
                      )
                    }
                    className="flex-1 px-2.5 py-1.5 rounded bg-slate-900 border border-slate-800 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setFewShot((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1.5 text-slate-500 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Version History */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 flex flex-col">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5 mb-3">
            <History className="w-4 h-4 text-indigo-400" /> Prompt Version History
          </h2>
          <div className="space-y-2.5 overflow-y-auto max-h-96 pr-1">
            {versions.map((v) => (
              <div key={v.id} className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-indigo-300">v{v.version}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSystemPrompt(v.system_prompt);
                      setPromptNote(`Restored from v${v.version}`);
                    }}
                    className="text-[11px] text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" /> Load
                  </button>
                </div>
                <p className="text-xs text-slate-400">{v.note || "Saved version"}</p>
                <p className="text-[11px] text-slate-500 line-clamp-2 font-mono">{v.system_prompt}</p>
              </div>
            ))}
            {versions.length === 0 && <p className="text-xs text-slate-500">No saved versions yet.</p>}
          </div>
        </div>
      </div>

      {/* Response Overrides & Guardrails */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
            <Shield className="w-4 h-4 text-emerald-400" /> No-Code Response Overrides & Guardrails
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Intercept specific questions, FAQs, or blocked topics deterministically without modifying code or waiting for an LLM.
          </p>
        </div>

        <form onSubmit={handleAddOverride} className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <select
            value={ruleType}
            onChange={(e) => setRuleType(e.target.value as ResponseOverride["rule_type"])}
            className="md:col-span-2 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
          >
            <option value="contains">Contains</option>
            <option value="exact">Exact Match</option>
            <option value="regex">Regex</option>
            <option value="blocked_topic">Blocked Topic</option>
          </select>
          <input
            placeholder="Trigger phrase / regex..."
            value={pattern}
            onChange={(e) => setPattern(e.target.value)}
            className="md:col-span-3 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
          />
          <input
            placeholder="Exact response the bot should speak..."
            value={overrideText}
            onChange={(e) => setOverrideText(e.target.value)}
            className="md:col-span-5 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
          />
          <input
            type="number"
            value={priority}
            onChange={(e) => setPriority(parseInt(e.target.value, 10) || 10)}
            title="Priority (lower runs first)"
            className="md:col-span-1 px-2 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
          />
          <button
            type="submit"
            className="md:col-span-1 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
          >
            Add
          </button>
        </form>

        <div className="space-y-2">
          {overrides.map((o) => (
            <div
              key={o.id}
              className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-800"
            >
              <div className="flex items-center gap-2.5 text-xs">
                <span className="px-2 py-0.5 rounded bg-slate-800 text-indigo-300 font-mono uppercase">{o.rule_type}</span>
                <span className="font-mono text-amber-300">"{o.pattern}"</span>
                <span className="text-slate-500">→</span>
                <span className="text-slate-200">{o.response_text}</span>
              </div>
              <button
                onClick={async () => {
                  await api.deleteOverride(o.id);
                  setOverrides((prev) => prev.filter((item) => item.id !== o.id));
                }}
                className="text-slate-500 hover:text-rose-400 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
          {overrides.length === 0 && <p className="text-xs text-slate-500">No override rules defined yet.</p>}
        </div>
      </div>
    </div>
  );
};

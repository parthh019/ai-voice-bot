import React, { useEffect, useState } from "react";
import {
  Copy,
  Download,
  History,
  MessageSquarePlus,
  Plus,
  RotateCcw,
  Save,
  Shield,
  Sliders,
  Trash2,
} from "lucide-react";
import { api } from "../api";
import type { Bot, FewShotExample, PromptVersion, ResponseOverride, SystemStatus } from "../types";
import { Modal } from "../components/Modal";

interface Props {
  bot: Bot;
  status: SystemStatus | null;
  onBotUpdated: (bot: Bot) => void;
  onBotCloned: (bot: Bot) => void;
  onBotDeleted: (botId: string) => void;
}

type StudioSection = "persona" | "fewshot" | "guardrails";

export const BotStudioPage: React.FC<Props> = ({
  bot,
  status,
  onBotUpdated,
  onBotCloned,
  onBotDeleted,
}) => {
  const [section, setSection] = useState<StudioSection>("persona");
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
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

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
    setTimeout(() => setToast(""), 2800);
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
    showToast("Guardrail override rule added.");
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

  const handleConfirmDelete = async () => {
    await api.deleteBot(bot.id);
    setDeleteModalOpen(false);
    onBotDeleted(bot.id);
  };

  const ollamaModels = status?.ollama.models || [];
  const modelOptions = Array.from(new Set([llmModel, "qwen2.5:3b", "qwen2.5:7b", "llama3.2:3b", "gemma3:4b", ...ollamaModels]));

  return (
    <div className="space-y-5">
      {/* Compact Bot Header & Actions Bar */}
      <div
        className="vitoz-card px-5 py-4 flex flex-wrap items-center justify-between gap-4"
        style={{ background: "var(--bg-hero)" }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-10 h-10 shrink-0 flex items-center justify-center text-white text-[13px] font-bold"
            style={{ backgroundColor: avatarColor, borderRadius: "8px" }}
          >
            {name.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="text-[16px] font-semibold truncate" style={{ color: "var(--heading)" }}>
              {bot.name}
            </div>
            <div className="vitoz-mono text-[11px] flex flex-wrap items-center gap-2" style={{ color: "var(--text-subtle)" }}>
              <span>{llmModel}</span>
              <span>·</span>
              <span>{versions.length} prompt version(s)</span>
              <span>·</span>
              <span>{overrides.length} guardrail(s)</span>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              const cloned = await api.cloneBot(bot.id);
              onBotCloned(cloned);
              showToast("Bot cloned!");
            }}
            className="vitoz-btn vitoz-btn-secondary vitoz-btn-sm"
          >
            <Copy className="w-3.5 h-3.5" /> Clone
          </button>
          <button type="button" onClick={handleExport} className="vitoz-btn vitoz-btn-secondary vitoz-btn-sm">
            <Download className="w-3.5 h-3.5" /> Export
          </button>
          <button
            type="button"
            onClick={() => setDeleteModalOpen(true)}
            className="vitoz-btn vitoz-btn-danger vitoz-btn-sm"
          >
            <Trash2 className="w-3.5 h-3.5" /> Delete
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || !name.trim()}
            className="vitoz-btn vitoz-btn-primary vitoz-btn-sm"
          >
            <Save className="w-3.5 h-3.5" /> {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </div>

      {/* Clean Beginner-Friendly Section Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Bot Studio sections" className="vitoz-segmented">
          <button
            type="button"
            role="tab"
            aria-selected={section === "persona"}
            onClick={() => setSection("persona")}
            className="vitoz-seg-btn"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>01 · Persona &amp; Prompt</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={section === "fewshot"}
            onClick={() => setSection("fewshot")}
            className="vitoz-seg-btn"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <span>02 · Few-Shot Training</span>
            <span className="vitoz-pill vitoz-pill-neutral">{fewShot.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={section === "guardrails"}
            onClick={() => setSection("guardrails")}
            className="vitoz-seg-btn"
          >
            <Shield className="w-3.5 h-3.5" />
            <span>03 · Guardrails &amp; Overrides</span>
            <span className="vitoz-pill vitoz-pill-violet">{overrides.length}</span>
          </button>
        </div>
      </div>

      {toast && (
        <div className="vitoz-alert vitoz-alert-success" role="status">
          <span>{toast}</span>
        </div>
      )}

      {/* SECTION 01: Persona, Local LLM & System Prompt */}
      {section === "persona" && (
        <div className="space-y-5 vitoz-animate-in">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="vitoz-card">
              <div className="vitoz-card-header">
                <div>
                  <h2 className="vitoz-card-title">Agent Identity</h2>
                  <p className="vitoz-card-subtitle">Name, summary, and spoken opening greeting.</p>
                </div>
              </div>
              <div className="vitoz-card-body space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="sm:col-span-3">
                    <label htmlFor="bot-name-input" className="vitoz-label">
                      Bot Name
                    </label>
                    <input
                      id="bot-name-input"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="vitoz-input"
                    />
                  </div>
                  <div>
                    <label htmlFor="bot-color-input" className="vitoz-label">
                      Color
                    </label>
                    <input
                      id="bot-color-input"
                      type="color"
                      value={avatarColor}
                      onChange={(e) => setAvatarColor(e.target.value)}
                      className="vitoz-input p-1 cursor-pointer"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="bot-desc-input" className="vitoz-label">
                    Description
                  </label>
                  <input
                    id="bot-desc-input"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="vitoz-input"
                  />
                </div>
                <div>
                  <label htmlFor="bot-greeting-input" className="vitoz-label">
                    Greeting Message (Spoken on Call Start)
                  </label>
                  <input
                    id="bot-greeting-input"
                    value={greeting}
                    onChange={(e) => setGreeting(e.target.value)}
                    className="vitoz-input"
                  />
                </div>
              </div>
            </section>

            <section className="vitoz-card">
              <div className="vitoz-card-header">
                <div>
                  <h2 className="vitoz-card-title">Local LLM Engine</h2>
                  <p className="vitoz-card-subtitle">Model selection and generation parameters.</p>
                </div>
                <span className={status?.ollama.available ? "vitoz-pill vitoz-pill-success" : "vitoz-pill vitoz-pill-violet"}>
                  {status?.ollama.available
                    ? `Ollama Live (${ollamaModels.length} models)`
                    : "Fallback Ready"}
                </span>
              </div>
              <div className="vitoz-card-body space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="llm-provider-select" className="vitoz-label">
                      Provider
                    </label>
                    <select
                      id="llm-provider-select"
                      value={llmProvider}
                      onChange={(e) => setLlmProvider(e.target.value as Bot["llm_provider"])}
                      className="vitoz-select"
                    >
                      <option value="ollama">Ollama (Local Open-Source LLM)</option>
                      <option value="local_fallback">Offline Rule/RAG Fallback Only</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="llm-model-select" className="vitoz-label">
                      Model Name
                    </label>
                    <select
                      id="llm-model-select"
                      value={llmModel}
                      onChange={(e) => setLlmModel(e.target.value)}
                      className="vitoz-select"
                    >
                      {modelOptions.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                  <div>
                    <label htmlFor="llm-temp-range" className="vitoz-label flex justify-between">
                      <span>Temperature</span>
                      <span className="vitoz-mono" style={{ color: "var(--primary)" }}>
                        {temperature.toFixed(2)}
                      </span>
                    </label>
                    <input
                      id="llm-temp-range"
                      type="range"
                      min={0}
                      max={1.5}
                      step={0.05}
                      value={temperature}
                      onChange={(e) => setTemperature(parseFloat(e.target.value))}
                      className="vitoz-range"
                    />
                  </div>
                  <div>
                    <label htmlFor="llm-tokens-range" className="vitoz-label flex justify-between">
                      <span>Max Output Tokens</span>
                      <span className="vitoz-mono" style={{ color: "var(--primary)" }}>
                        {maxTokens}
                      </span>
                    </label>
                    <input
                      id="llm-tokens-range"
                      type="range"
                      min={64}
                      max={1024}
                      step={32}
                      value={maxTokens}
                      onChange={(e) => setMaxTokens(parseInt(e.target.value, 10))}
                      className="vitoz-range"
                    />
                  </div>
                </div>
                <p className="vitoz-helper m-0">
                  Tip: Keeping max tokens around 200–320 produces crisp, fast spoken voice responses.
                </p>
              </div>
            </section>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <section className="lg:col-span-2 vitoz-card">
              <div className="vitoz-card-header">
                <div>
                  <h2 className="vitoz-card-title">System Prompt &amp; Persona Instructions</h2>
                  <p className="vitoz-card-subtitle">Click any dynamic variable pill to insert it at the end of your prompt.</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {["{{bot_name}}", "{{current_date}}", "{{memory_facts}}", "{{rag_context}}"].map((token) => (
                    <button
                      key={token}
                      type="button"
                      onClick={() => setSystemPrompt((p) => `${p} ${token}`)}
                      className="vitoz-pill vitoz-pill-violet vitoz-mono cursor-pointer hover:opacity-85"
                    >
                      + {token}
                    </button>
                  ))}
                </div>
              </div>
              <div className="vitoz-card-body space-y-3.5">
                <textarea
                  aria-label="System prompt"
                  rows={8}
                  value={systemPrompt}
                  onChange={(e) => setSystemPrompt(e.target.value)}
                  className="vitoz-textarea vitoz-mono text-[13px]"
                />
                <div>
                  <label htmlFor="prompt-version-note" className="vitoz-label">
                    Version Note (Optional)
                  </label>
                  <input
                    id="prompt-version-note"
                    placeholder="e.g. Made spoken replies warmer and more concise"
                    value={promptNote}
                    onChange={(e) => setPromptNote(e.target.value)}
                    className="vitoz-input"
                  />
                </div>
              </div>
            </section>

            <section className="vitoz-card flex flex-col">
              <div className="vitoz-card-header">
                <h2 className="vitoz-card-title flex items-center gap-1.5">
                  <History className="w-4 h-4" style={{ color: "var(--primary)" }} />
                  Prompt Versions
                </h2>
                <span className="vitoz-pill vitoz-pill-neutral">{versions.length}</span>
              </div>
              <div className="vitoz-card-body space-y-2.5 overflow-y-auto max-h-[24rem]">
                {versions.map((v) => (
                  <div key={v.id} className="vitoz-surface-muted p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="vitoz-pill vitoz-pill-violet vitoz-mono">v{v.version}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setSystemPrompt(v.system_prompt);
                          setPromptNote(`Restored from v${v.version}`);
                        }}
                        className="vitoz-btn vitoz-btn-secondary vitoz-btn-sm"
                        style={{ height: 26, padding: "0 8px", fontSize: 11.5 }}
                      >
                        <RotateCcw className="w-3 h-3" /> Load
                      </button>
                    </div>
                    <p className="text-[12.5px] font-medium m-0" style={{ color: "var(--heading)" }}>
                      {v.note || "Saved version"}
                    </p>
                    <p className="text-[11px] line-clamp-2 vitoz-mono m-0" style={{ color: "var(--text-subtle)" }}>
                      {v.system_prompt}
                    </p>
                  </div>
                ))}
                {versions.length === 0 && <div className="vitoz-empty">No saved prompt versions yet.</div>}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* SECTION 02: Few-Shot Training */}
      {section === "fewshot" && (
        <section className="vitoz-card vitoz-animate-in">
          <div className="vitoz-card-header">
            <div>
              <h2 className="vitoz-card-title">Few-Shot Conversation Examples</h2>
              <p className="vitoz-card-subtitle">
                Teach your bot how to phrase responses by providing ideal user/assistant pairs. Remember to click Save Changes above after editing.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setFewShot((prev) => [...prev, { user: "", assistant: "" }])}
              className="vitoz-btn vitoz-btn-primary vitoz-btn-sm"
            >
              <Plus className="w-3.5 h-3.5" /> Add Example
            </button>
          </div>
          <div className="vitoz-card-body space-y-3">
            {fewShot.length === 0 ? (
              <div className="vitoz-empty space-y-2.5">
                <p className="m-0 font-medium" style={{ color: "var(--heading)" }}>
                  No few-shot examples configured yet.
                </p>
                <p className="m-0 text-[12px]">Add 2–3 short Q&amp;A examples to steer your voice bot's tone and length.</p>
              </div>
            ) : (
              fewShot.map((ex, idx) => (
                <div key={idx} className="vitoz-surface-muted p-3.5 grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="vitoz-label">User Says (#{idx + 1})</label>
                    <input
                      placeholder="e.g. What are your support hours?"
                      value={ex.user}
                      onChange={(e) =>
                        setFewShot((prev) => prev.map((item, i) => (i === idx ? { ...item, user: e.target.value } : item)))
                      }
                      className="vitoz-input"
                    />
                  </div>
                  <div>
                    <label className="vitoz-label">Ideal Bot Reply</label>
                    <div className="flex gap-2">
                      <input
                        placeholder="e.g. We're available Monday through Friday, 9 AM to 6 PM."
                        value={ex.assistant}
                        onChange={(e) =>
                          setFewShot((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, assistant: e.target.value } : item))
                          )
                        }
                        className="vitoz-input flex-1"
                      />
                      <button
                        type="button"
                        onClick={() => setFewShot((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label={`Remove example ${idx + 1}`}
                        className="vitoz-btn vitoz-btn-danger shrink-0"
                        style={{ height: 38, padding: "0 10px" }}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* SECTION 03: Guardrails & Deterministic Overrides */}
      {section === "guardrails" && (
        <section className="vitoz-card vitoz-animate-in">
          <div className="vitoz-card-header">
            <div>
              <h2 className="vitoz-card-title flex items-center gap-2">
                <Shield className="w-4 h-4" style={{ color: "var(--primary)" }} />
                Guardrails &amp; Deterministic Response Overrides
              </h2>
              <p className="vitoz-card-subtitle">
                Intercept specific phrases, compliance boundaries, or FAQs deterministically before calling the LLM.
              </p>
            </div>
            <span className="vitoz-pill vitoz-pill-violet">{overrides.length} active rules</span>
          </div>

          <div className="vitoz-card-body space-y-4">
            <form onSubmit={handleAddOverride} className="vitoz-surface-muted p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-2">
                <label htmlFor="override-rule-type" className="vitoz-label">
                  Rule Type
                </label>
                <select
                  id="override-rule-type"
                  value={ruleType}
                  onChange={(e) => setRuleType(e.target.value as ResponseOverride["rule_type"])}
                  className="vitoz-select"
                >
                  <option value="contains">Contains</option>
                  <option value="exact">Exact Match</option>
                  <option value="regex">Regex</option>
                  <option value="blocked_topic">Blocked Topic</option>
                </select>
              </div>
              <div className="md:col-span-3">
                <label htmlFor="override-pattern" className="vitoz-label">
                  Trigger Pattern
                </label>
                <input
                  id="override-pattern"
                  placeholder="Phrase or regex..."
                  value={pattern}
                  onChange={(e) => setPattern(e.target.value)}
                  className="vitoz-input"
                />
              </div>
              <div className="md:col-span-5">
                <label htmlFor="override-response" className="vitoz-label">
                  Spoken Response
                </label>
                <input
                  id="override-response"
                  placeholder="Exact response the bot should give..."
                  value={overrideText}
                  onChange={(e) => setOverrideText(e.target.value)}
                  className="vitoz-input"
                />
              </div>
              <div className="md:col-span-1">
                <label htmlFor="override-priority" className="vitoz-label">
                  Priority
                </label>
                <input
                  id="override-priority"
                  type="number"
                  value={priority}
                  onChange={(e) => setPriority(parseInt(e.target.value, 10) || 10)}
                  title="Lower numbers run first"
                  className="vitoz-input"
                />
              </div>
              <div className="md:col-span-1">
                <button
                  type="submit"
                  disabled={!pattern.trim() || !overrideText.trim()}
                  className="vitoz-btn vitoz-btn-primary w-full"
                  style={{ height: 38 }}
                >
                  Add
                </button>
              </div>
            </form>

            {overrides.length === 0 ? (
              <div className="vitoz-empty">No guardrail rules defined yet. Add your first rule above.</div>
            ) : (
              <div className="vitoz-table-wrap">
                <table className="vitoz-table">
                  <thead>
                    <tr>
                      <th>Rule Type</th>
                      <th>Trigger Pattern</th>
                      <th>Spoken Response</th>
                      <th>Priority</th>
                      <th className="text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overrides.map((o) => (
                      <tr key={o.id}>
                        <td>
                          <span
                            className={`vitoz-pill vitoz-mono uppercase ${
                              o.rule_type === "blocked_topic" ? "vitoz-pill-danger" : "vitoz-pill-violet"
                            }`}
                          >
                            {o.rule_type}
                          </span>
                        </td>
                        <td className="vitoz-mono text-[12px] font-medium" style={{ color: "var(--heading)" }}>
                          "{o.pattern}"
                        </td>
                        <td>{o.response_text}</td>
                        <td className="vitoz-mono text-[12px]">{o.priority}</td>
                        <td className="text-right">
                          <button
                            type="button"
                            onClick={async () => {
                              await api.deleteOverride(o.id);
                              setOverrides((prev) => prev.filter((item) => item.id !== o.id));
                            }}
                            aria-label={`Delete override ${o.pattern}`}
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

      {/* Delete Bot Confirmation Modal */}
      <Modal
        open={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        title="Delete Voice Bot"
        description="This permanently removes the bot along with its workflows, knowledge documents, overrides, and history."
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setDeleteModalOpen(false)}
              className="vitoz-btn vitoz-btn-secondary vitoz-btn-sm"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmDelete}
              className="vitoz-btn vitoz-btn-sm"
              style={{
                backgroundColor: "var(--danger)",
                borderColor: "var(--danger)",
                color: "#ffffff",
              }}
            >
              Delete Permanently
            </button>
          </>
        }
      >
        <p className="text-[13px] m-0" style={{ color: "var(--text)" }}>
          Are you sure you want to delete <strong style={{ color: "var(--heading)" }}>{bot.name}</strong>? This action cannot be undone.
        </p>
      </Modal>
    </div>
  );
};

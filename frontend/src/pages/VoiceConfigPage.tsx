import React, { useEffect, useState } from "react";
import { Check, Mic, Play, Plus, Save, Square, Trash2, Volume2 } from "lucide-react";
import { api } from "../api";
import type { Bot, PronunciationRule, STTConfig, SystemStatus, VoiceConfig } from "../types";
import { getBrowserVoices, speakText, stopSpeaking } from "../utils/speech";

interface Props {
  bot: Bot;
  status: SystemStatus | null;
  onBotUpdated: (bot: Bot) => void;
}

export const VoiceConfigPage: React.FC<Props> = ({ bot, status, onBotUpdated }) => {
  const [voiceCfg, setVoiceCfg] = useState<VoiceConfig>(bot.voice_config);
  const [sttCfg, setSttCfg] = useState<STTConfig>(bot.stt_config);
  const [browserVoices, setBrowserVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [pronunciations, setPronunciations] = useState<PronunciationRule[]>([]);
  const [previewText, setPreviewText] = useState(
    "Hello! This is a live preview of my customized AI voice using SQL, API, and RAG pronunciation rules."
  );
  const [speaking, setSpeaking] = useState(false);
  const [term, setTerm] = useState("");
  const [phonetic, setPhonetic] = useState("");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");

  useEffect(() => {
    setVoiceCfg(bot.voice_config);
    setSttCfg(bot.stt_config);
    api.listPronunciations(bot.id).then(setPronunciations).catch(() => {});
  }, [bot.id]);

  useEffect(() => {
    const loadVoices = () => setBrowserVoices(getBrowserVoices());
    loadVoices();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
    return () => stopSpeaking();
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2600);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated = await api.updateBot(bot.id, {
        voice_config: voiceCfg,
        stt_config: sttCfg,
      });
      onBotUpdated(updated);
      showToast("Voice & STT settings saved.");
    } finally {
      setSaving(false);
    }
  };

  const handlePreview = async () => {
    const res = await api.previewVoice({
      bot_id: bot.id,
      text: previewText,
      tts_engine: voiceCfg.tts_engine,
      voice_id: voiceCfg.voice_id,
      speed: voiceCfg.speed,
    });
    speakText(
      res.spoken_text,
      voiceCfg,
      res.tts,
      () => setSpeaking(true),
      () => setSpeaking(false)
    );
  };

  const handleAddPronunciation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!term.trim() || !phonetic.trim()) return;
    const created = await api.createPronunciation(bot.id, {
      term: term.trim(),
      phonetic: phonetic.trim(),
    });
    setPronunciations((prev) => [...prev, created]);
    setTerm("");
    setPhonetic("");
    showToast(`Added pronunciation rule for "${created.term}".`);
  };

  const serverVoices = (status?.voice.server_voices || []).filter((v) => v.engine === voiceCfg.tts_engine);

  const ttsProviders: Array<{
    id: VoiceConfig["tts_engine"];
    name: string;
    detail: string;
    ready: boolean;
  }> = [
    {
      id: "browser_webspeech",
      name: "Browser Web Speech",
      detail: "Instant · Zero download",
      ready: true,
    },
    {
      id: "kokoro",
      name: "Kokoro-82M Neural",
      detail: "Apache 2.0 · High-fidelity WAV",
      ready: Boolean(status?.voice.tts_engines.kokoro?.available),
    },
    {
      id: "piper",
      name: "Piper CPU Neural",
      detail: "MIT · Ultra-fast local TTS",
      ready: Boolean(status?.voice.tts_engines.piper?.available),
    },
  ];

  const sttProviders: Array<{
    id: STTConfig["stt_engine"];
    name: string;
    detail: string;
    ready: boolean;
  }> = [
    {
      id: "browser_webspeech",
      name: "Browser Speech Recognition",
      detail: "Real-time streaming in Chrome / Edge",
      ready: true,
    },
    {
      id: "faster_whisper",
      name: "faster-whisper Local",
      detail: "Offline Python neural transcription",
      ready: Boolean(status?.voice.stt_engines.faster_whisper?.available),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header Summary Bar */}
      <div
        className="vitoz-card px-5 py-4 flex flex-wrap items-center justify-between gap-3"
        style={{ background: "var(--bg-hero)" }}
      >
        <div className="flex items-center gap-3">
          <div
            className="w-9 h-9 flex items-center justify-center rounded-lg"
            style={{ backgroundColor: "var(--layer-voice-soft)", color: "var(--layer-voice)", border: "1px solid var(--layer-voice-border)" }}
          >
            <Volume2 className="w-4 h-4" />
          </div>
          <div>
            <div className="text-[15px] font-semibold" style={{ color: "var(--heading)" }}>
              Voice Profile — {bot.name}
            </div>
            <div className="vitoz-mono text-[11px]" style={{ color: "var(--text-subtle)" }}>
              TTS: {voiceCfg.tts_engine} · STT: {sttCfg.stt_engine} ({sttCfg.language})
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="vitoz-btn vitoz-btn-primary vitoz-btn-sm"
        >
          <Save className="w-3.5 h-3.5" /> {saving ? "Saving..." : "Save Voice Profile"}
        </button>
      </div>

      {toast && (
        <div className="vitoz-alert vitoz-alert-success" role="status">
          <span>{toast}</span>
        </div>
      )}

      {/* BYO Voice & Speech Stack Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* TTS Engine Stack */}
        <section className="vitoz-card">
          <div className="vitoz-card-header">
            <div>
              <h2 className="vitoz-card-title flex items-center gap-2">
                <Volume2 className="w-4 h-4" style={{ color: "var(--primary)" }} />
                Text-to-Speech (TTS) Provider
              </h2>
              <p className="vitoz-card-subtitle">Choose how your bot speaks responses out loud.</p>
            </div>
          </div>
          <div className="vitoz-card-body space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {ttsProviders.map((prov) => {
                const selected = voiceCfg.tts_engine === prov.id;
                return (
                  <button
                    key={prov.id}
                    type="button"
                    onClick={() =>
                      setVoiceCfg({
                        ...voiceCfg,
                        tts_engine: prov.id,
                        voice_id: prov.id === "kokoro" ? "af_heart" : "default",
                      })
                    }
                    className="p-3 text-left transition cursor-pointer"
                    style={{
                      borderRadius: "var(--radius-sm)",
                      backgroundColor: selected ? "var(--primary-soft)" : "var(--surface-muted)",
                      border: `1.5px solid ${selected ? "var(--primary)" : "var(--border)"}`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: prov.ready ? "var(--success)" : "var(--text-faint)" }}
                      />
                      {selected && <Check className="w-3.5 h-3.5" style={{ color: "var(--primary)" }} />}
                    </div>
                    <div className="text-[12.5px] font-semibold mt-2" style={{ color: "var(--heading)" }}>
                      {prov.name}
                    </div>
                    <div className="text-[11px] mt-0.5 leading-snug" style={{ color: "var(--text-subtle)" }}>
                      {prov.detail}
                    </div>
                    <div className="mt-2">
                      <span className={prov.ready ? "vitoz-pill vitoz-pill-success text-[10px]" : "vitoz-pill vitoz-pill-neutral text-[10px]"}>
                        {prov.ready ? "Ready" : "Optional pip"}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div>
              <label htmlFor="tts-voice-select" className="vitoz-label">
                Select Voice
              </label>
              {voiceCfg.tts_engine === "browser_webspeech" ? (
                <select
                  id="tts-voice-select"
                  value={voiceCfg.voice_id}
                  onChange={(e) => {
                    const chosen = browserVoices.find((v) => v.voiceURI === e.target.value);
                    setVoiceCfg({
                      ...voiceCfg,
                      voice_id: e.target.value,
                      voice_name: chosen?.name || "System Default",
                    });
                  }}
                  className="vitoz-select"
                >
                  <option value="default">System Default Voice</option>
                  {browserVoices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  id="tts-voice-select"
                  value={voiceCfg.voice_id}
                  onChange={(e) => {
                    const chosen = serverVoices.find((v) => v.id === e.target.value);
                    setVoiceCfg({
                      ...voiceCfg,
                      voice_id: e.target.value,
                      voice_name: chosen?.name || e.target.value,
                    });
                  }}
                  className="vitoz-select"
                >
                  {serverVoices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
              <div>
                <label htmlFor="tts-speed" className="vitoz-label flex justify-between">
                  <span>Speed</span>
                  <span className="vitoz-mono" style={{ color: "var(--primary)" }}>
                    {voiceCfg.speed.toFixed(2)}x
                  </span>
                </label>
                <input
                  id="tts-speed"
                  type="range"
                  min={0.6}
                  max={1.8}
                  step={0.05}
                  value={voiceCfg.speed}
                  onChange={(e) => setVoiceCfg({ ...voiceCfg, speed: parseFloat(e.target.value) })}
                  className="vitoz-range"
                />
              </div>

              <div>
                <label htmlFor="tts-pitch" className="vitoz-label flex justify-between">
                  <span>Pitch</span>
                  <span className="vitoz-mono" style={{ color: "var(--primary)" }}>
                    {voiceCfg.pitch.toFixed(2)}
                  </span>
                </label>
                <input
                  id="tts-pitch"
                  type="range"
                  min={0.6}
                  max={1.6}
                  step={0.05}
                  value={voiceCfg.pitch}
                  onChange={(e) => setVoiceCfg({ ...voiceCfg, pitch: parseFloat(e.target.value) })}
                  className="vitoz-range"
                />
              </div>

              <div>
                <label htmlFor="tts-volume" className="vitoz-label flex justify-between">
                  <span>Volume</span>
                  <span className="vitoz-mono" style={{ color: "var(--primary)" }}>
                    {Math.round(voiceCfg.volume * 100)}%
                  </span>
                </label>
                <input
                  id="tts-volume"
                  type="range"
                  min={0.1}
                  max={1.0}
                  step={0.05}
                  value={voiceCfg.volume}
                  onChange={(e) => setVoiceCfg({ ...voiceCfg, volume: parseFloat(e.target.value) })}
                  className="vitoz-range"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-5 pt-2" style={{ borderTop: "1px solid var(--border)" }}>
              <label className="flex items-center gap-2 text-[12.5px] cursor-pointer" style={{ color: "var(--heading)" }}>
                <input
                  type="checkbox"
                  checked={voiceCfg.auto_speak}
                  onChange={(e) => setVoiceCfg({ ...voiceCfg, auto_speak: e.target.checked })}
                  className="vitoz-checkbox"
                />
                Auto-speak bot replies
              </label>
              <label className="flex items-center gap-2 text-[12.5px] cursor-pointer" style={{ color: "var(--heading)" }}>
                <input
                  type="checkbox"
                  checked={voiceCfg.barge_in_enabled}
                  onChange={(e) => setVoiceCfg({ ...voiceCfg, barge_in_enabled: e.target.checked })}
                  className="vitoz-checkbox"
                />
                Enable Barge-In (Interrupt bot when speaking)
              </label>
            </div>
          </div>
        </section>

        {/* STT Engine Stack */}
        <section className="vitoz-card">
          <div className="vitoz-card-header">
            <div>
              <h2 className="vitoz-card-title flex items-center gap-2">
                <Mic className="w-4 h-4" style={{ color: "var(--layer-voice)" }} />
                Speech-to-Text (STT) &amp; Turn Detection
              </h2>
              <p className="vitoz-card-subtitle">Configure microphone transcription and silence detection.</p>
            </div>
          </div>
          <div className="vitoz-card-body space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {sttProviders.map((prov) => {
                const selected = sttCfg.stt_engine === prov.id;
                return (
                  <button
                    key={prov.id}
                    type="button"
                    onClick={() => setSttCfg({ ...sttCfg, stt_engine: prov.id })}
                    className="p-3 text-left transition cursor-pointer"
                    style={{
                      borderRadius: "var(--radius-sm)",
                      backgroundColor: selected ? "var(--primary-soft)" : "var(--surface-muted)",
                      border: `1.5px solid ${selected ? "var(--primary)" : "var(--border)"}`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: prov.ready ? "var(--success)" : "var(--text-faint)" }}
                      />
                      {selected && <Check className="w-3.5 h-3.5" style={{ color: "var(--primary)" }} />}
                    </div>
                    <div className="text-[12.5px] font-semibold mt-2" style={{ color: "var(--heading)" }}>
                      {prov.name}
                    </div>
                    <div className="text-[11px] mt-0.5 leading-snug" style={{ color: "var(--text-subtle)" }}>
                      {prov.detail}
                    </div>
                    <div className="mt-2">
                      <span className={prov.ready ? "vitoz-pill vitoz-pill-success text-[10px]" : "vitoz-pill vitoz-pill-neutral text-[10px]"}>
                        {prov.ready ? "Ready" : "Optional pip"}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="stt-lang-select" className="vitoz-label">
                  Recognition Language
                </label>
                <select
                  id="stt-lang-select"
                  value={sttCfg.language}
                  onChange={(e) => setSttCfg({ ...sttCfg, language: e.target.value })}
                  className="vitoz-select"
                >
                  <option value="en-US">English (US)</option>
                  <option value="en-GB">English (UK)</option>
                  <option value="en-IN">English (India)</option>
                  <option value="es-ES">Spanish</option>
                  <option value="fr-FR">French</option>
                  <option value="de-DE">German</option>
                  <option value="hi-IN">Hindi</option>
                </select>
              </div>
              <div>
                <label htmlFor="stt-whisper-select" className="vitoz-label">
                  Whisper Model Size
                </label>
                <select
                  id="stt-whisper-select"
                  value={sttCfg.whisper_model}
                  onChange={(e) => setSttCfg({ ...sttCfg, whisper_model: e.target.value })}
                  className="vitoz-select"
                >
                  <option value="tiny">tiny (Fastest CPU)</option>
                  <option value="base">base (Balanced CPU)</option>
                  <option value="small">small (High Accuracy)</option>
                  <option value="large-v3-turbo">large-v3-turbo (GPU Best)</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="stt-vad-range" className="vitoz-label flex justify-between">
                <span>End-of-Speech Silence Threshold (VAD)</span>
                <span className="vitoz-mono" style={{ color: "var(--primary)" }}>
                  {sttCfg.vad_silence_ms} ms
                </span>
              </label>
              <input
                id="stt-vad-range"
                type="range"
                min={300}
                max={2000}
                step={50}
                value={sttCfg.vad_silence_ms}
                onChange={(e) => setSttCfg({ ...sttCfg, vad_silence_ms: parseInt(e.target.value, 10) })}
                className="vitoz-range"
              />
            </div>

            <div>
              <label htmlFor="stt-vocab-input" className="vitoz-label">
                Custom Vocabulary / Jargon Boost
              </label>
              <input
                id="stt-vocab-input"
                placeholder="Comma-separated names, acronyms, brand terms..."
                value={sttCfg.custom_vocabulary}
                onChange={(e) => setSttCfg({ ...sttCfg, custom_vocabulary: e.target.value })}
                className="vitoz-input"
              />
            </div>

            <label className="flex items-center gap-2 text-[12.5px] cursor-pointer pt-1" style={{ color: "var(--heading)" }}>
              <input
                type="checkbox"
                checked={sttCfg.continuous_mode}
                onChange={(e) => setSttCfg({ ...sttCfg, continuous_mode: e.target.checked })}
                className="vitoz-checkbox"
              />
              Continuous hands-free listening mode by default
            </label>
          </div>
        </section>
      </div>

      {/* Live Voice Preview */}
      <section className="vitoz-card">
        <div className="vitoz-card-header">
          <div>
            <h2 className="vitoz-card-title">Live Voice Preview</h2>
            <p className="vitoz-card-subtitle">Test your active voice settings and pronunciation lexicon instantly.</p>
          </div>
          {speaking && (
            <span className="vitoz-pill vitoz-pill-violet">
              <span className="flex items-center gap-0.5 h-3">
                <span className="vitoz-wave-bar h-2" style={{ animationDelay: "0ms" }} />
                <span className="vitoz-wave-bar h-3" style={{ animationDelay: "150ms" }} />
                <span className="vitoz-wave-bar h-2" style={{ animationDelay: "300ms" }} />
              </span>
              Playing Audio
            </span>
          )}
        </div>
        <div className="vitoz-card-body">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              aria-label="Preview text"
              value={previewText}
              onChange={(e) => setPreviewText(e.target.value)}
              className="vitoz-input flex-1"
            />
            {speaking ? (
              <button
                type="button"
                onClick={() => {
                  stopSpeaking();
                  setSpeaking(false);
                }}
                className="vitoz-btn vitoz-btn-danger"
                style={{ height: 38 }}
              >
                <Square className="w-3.5 h-3.5" /> Stop
              </button>
            ) : (
              <button
                type="button"
                onClick={handlePreview}
                disabled={!previewText.trim()}
                className="vitoz-btn vitoz-btn-violet"
                style={{ height: 38 }}
              >
                <Play className="w-3.5 h-3.5" /> Speak Preview
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Pronunciation Lexicon */}
      <section className="vitoz-card">
        <div className="vitoz-card-header">
          <div>
            <h2 className="vitoz-card-title">Pronunciation Lexicon</h2>
            <p className="vitoz-card-subtitle">
              Automatically convert acronyms or brand terms into phonetic spellings before speech synthesis.
            </p>
          </div>
          <span className="vitoz-pill vitoz-pill-neutral">{pronunciations.length} rules</span>
        </div>
        <div className="vitoz-card-body space-y-4">
          <form onSubmit={handleAddPronunciation} className="vitoz-surface-muted p-4 flex flex-wrap gap-3 items-end">
            <div className="flex-1 min-w-44">
              <label htmlFor="pron-term" className="vitoz-label">
                Written Term
              </label>
              <input
                id="pron-term"
                placeholder="e.g. API, SQL, Kubernetes"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                className="vitoz-input"
              />
            </div>
            <div className="flex-1 min-w-44">
              <label htmlFor="pron-phonetic" className="vitoz-label">
                Spoken Phonetic
              </label>
              <input
                id="pron-phonetic"
                placeholder="e.g. A P I, sequel"
                value={phonetic}
                onChange={(e) => setPhonetic(e.target.value)}
                className="vitoz-input"
              />
            </div>
            <button
              type="submit"
              disabled={!term.trim() || !phonetic.trim()}
              className="vitoz-btn vitoz-btn-primary"
              style={{ height: 38 }}
            >
              <Plus className="w-3.5 h-3.5" /> Add Rule
            </button>
          </form>

          {pronunciations.length === 0 ? (
            <div className="vitoz-empty">No pronunciation rules added yet.</div>
          ) : (
            <div className="vitoz-table-wrap">
              <table className="vitoz-table">
                <thead>
                  <tr>
                    <th>Written Term</th>
                    <th>Spoken Phonetic</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {pronunciations.map((p) => (
                    <tr key={p.id}>
                      <td className="vitoz-mono font-semibold" style={{ color: "var(--primary)" }}>
                        {p.term}
                      </td>
                      <td style={{ color: "var(--heading)" }}>{p.phonetic}</td>
                      <td className="text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            await api.deletePronunciation(p.id);
                            setPronunciations((prev) => prev.filter((item) => item.id !== p.id));
                          }}
                          aria-label={`Delete pronunciation rule for ${p.term}`}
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
    </div>
  );
};

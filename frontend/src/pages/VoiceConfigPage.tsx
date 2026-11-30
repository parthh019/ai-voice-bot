import React, { useEffect, useState } from "react";
import { Mic, Play, Plus, Save, Square, Trash2, Volume2 } from "lucide-react";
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
    setTimeout(() => setToast(""), 2500);
  };

  const handleSave = async () => {
    const updated = await api.updateBot(bot.id, {
      voice_config: voiceCfg,
      stt_config: sttCfg,
    });
    onBotUpdated(updated);
    showToast("Voice & STT settings saved.");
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
  };

  const serverVoices = (status?.voice.server_voices || []).filter((v) => v.engine === voiceCfg.tts_engine);

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Volume2 className="w-6 h-6 text-indigo-400" />
            Voice, STT & TTS Configuration
          </h1>
          <p className="text-sm text-slate-400">
            Select AI voices, tune speed/pitch/barge-in, configure Speech-to-Text, and customize pronunciations.
          </p>
        </div>
        <button
          onClick={handleSave}
          className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold flex items-center gap-2 cursor-pointer"
        >
          <Save className="w-4 h-4" /> Save Voice Profile
        </button>
      </div>

      {toast && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-950/80 border border-emerald-700/60 text-emerald-200 text-sm">
          {toast}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* TTS Configuration */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">Text-to-Speech (TTS) Engine</h2>

          <div>
            <label className="block text-xs text-slate-400 mb-1">Engine</label>
            <select
              value={voiceCfg.tts_engine}
              onChange={(e) =>
                setVoiceCfg({
                  ...voiceCfg,
                  tts_engine: e.target.value as VoiceConfig["tts_engine"],
                  voice_id: e.target.value === "kokoro" ? "af_heart" : "default",
                })
              }
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white"
            >
              <option value="browser_webspeech">Browser Web Speech (Instant · Zero Download)</option>
              <option value="kokoro">
                Kokoro-82M (Apache 2.0 Neural TTS{" "}
                {status?.voice.tts_engines.kokoro?.available ? "· Installed" : "· Optional pip install"})
              </option>
              <option value="piper">
                Piper TTS (MIT CPU Neural TTS{" "}
                {status?.voice.tts_engines.piper?.available ? "· Installed" : "· Optional pip install"})
              </option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">Select Voice</label>
            {voiceCfg.tts_engine === "browser_webspeech" ? (
              <select
                value={voiceCfg.voice_id}
                onChange={(e) => {
                  const chosen = browserVoices.find((v) => v.voiceURI === e.target.value);
                  setVoiceCfg({
                    ...voiceCfg,
                    voice_id: e.target.value,
                    voice_name: chosen?.name || "System Default",
                  });
                }}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white"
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
                value={voiceCfg.voice_id}
                onChange={(e) => {
                  const chosen = serverVoices.find((v) => v.id === e.target.value);
                  setVoiceCfg({
                    ...voiceCfg,
                    voice_id: e.target.value,
                    voice_name: chosen?.name || e.target.value,
                  });
                }}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white"
              >
                {serverVoices.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="space-y-3 pt-1">
            <div>
              <label className="flex justify-between text-xs text-slate-400 mb-1">
                <span>Speaking Speed</span>
                <span className="font-mono text-indigo-300">{voiceCfg.speed.toFixed(2)}x</span>
              </label>
              <input
                type="range"
                min={0.6}
                max={1.8}
                step={0.05}
                value={voiceCfg.speed}
                onChange={(e) => setVoiceCfg({ ...voiceCfg, speed: parseFloat(e.target.value) })}
                className="w-full accent-indigo-500"
              />
            </div>

            <div>
              <label className="flex justify-between text-xs text-slate-400 mb-1">
                <span>Voice Pitch</span>
                <span className="font-mono text-indigo-300">{voiceCfg.pitch.toFixed(2)}</span>
              </label>
              <input
                type="range"
                min={0.6}
                max={1.6}
                step={0.05}
                value={voiceCfg.pitch}
                onChange={(e) => setVoiceCfg({ ...voiceCfg, pitch: parseFloat(e.target.value) })}
                className="w-full accent-indigo-500"
              />
            </div>

            <div>
              <label className="flex justify-between text-xs text-slate-400 mb-1">
                <span>Output Volume</span>
                <span className="font-mono text-indigo-300">{Math.round(voiceCfg.volume * 100)}%</span>
              </label>
              <input
                type="range"
                min={0.1}
                max={1.0}
                step={0.05}
                value={voiceCfg.volume}
                onChange={(e) => setVoiceCfg({ ...voiceCfg, volume: parseFloat(e.target.value) })}
                className="w-full accent-indigo-500"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-5 pt-2">
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={voiceCfg.auto_speak}
                onChange={(e) => setVoiceCfg({ ...voiceCfg, auto_speak: e.target.checked })}
                className="accent-indigo-500"
              />
              Auto-speak bot replies
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={voiceCfg.barge_in_enabled}
                onChange={(e) => setVoiceCfg({ ...voiceCfg, barge_in_enabled: e.target.checked })}
                className="accent-indigo-500"
              />
              Enable Barge-In (Interrupt bot when talking)
            </label>
          </div>
        </div>

        {/* STT Configuration */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
            <Mic className="w-4 h-4 text-emerald-400" /> Speech-to-Text (STT) & Turn Detection
          </h2>

          <div>
            <label className="block text-xs text-slate-400 mb-1">STT Engine</label>
            <select
              value={sttCfg.stt_engine}
              onChange={(e) => setSttCfg({ ...sttCfg, stt_engine: e.target.value as STTConfig["stt_engine"] })}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white"
            >
              <option value="browser_webspeech">Browser Speech Recognition (Real-Time Streaming)</option>
              <option value="faster_whisper">
                faster-whisper Local STT ({status?.voice.stt_engines.faster_whisper?.available ? "Installed" : "Optional pip install"})
              </option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Recognition Language</label>
              <select
                value={sttCfg.language}
                onChange={(e) => setSttCfg({ ...sttCfg, language: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white"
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
              <label className="block text-xs text-slate-400 mb-1">Whisper Model Size</label>
              <select
                value={sttCfg.whisper_model}
                onChange={(e) => setSttCfg({ ...sttCfg, whisper_model: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white"
              >
                <option value="tiny">tiny (Fastest CPU)</option>
                <option value="base">base (Balanced CPU)</option>
                <option value="small">small (High Accuracy)</option>
                <option value="large-v3-turbo">large-v3-turbo (GPU Best)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="flex justify-between text-xs text-slate-400 mb-1">
              <span>End-of-Speech Silence Threshold (VAD)</span>
              <span className="font-mono text-emerald-300">{sttCfg.vad_silence_ms} ms</span>
            </label>
            <input
              type="range"
              min={300}
              max={2000}
              step={50}
              value={sttCfg.vad_silence_ms}
              onChange={(e) => setSttCfg({ ...sttCfg, vad_silence_ms: parseInt(e.target.value, 10) })}
              className="w-full accent-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">Custom Vocabulary / Jargon Boost</label>
            <input
              placeholder="Comma-separated names, acronyms, brand terms..."
              value={sttCfg.custom_vocabulary}
              onChange={(e) => setSttCfg({ ...sttCfg, custom_vocabulary: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={sttCfg.continuous_mode}
              onChange={(e) => setSttCfg({ ...sttCfg, continuous_mode: e.target.checked })}
              className="accent-emerald-500"
            />
            Continuous hands-free listening mode by default
          </label>
        </div>
      </div>

      {/* Live Voice Preview */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">Live Voice Preview</h2>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            value={previewText}
            onChange={(e) => setPreviewText(e.target.value)}
            className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white"
          />
          {speaking ? (
            <button
              onClick={() => {
                stopSpeaking();
                setSpeaking(false);
              }}
              className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Square className="w-4 h-4" /> Stop
            </button>
          ) : (
            <button
              onClick={handlePreview}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4" /> Speak Preview
            </button>
          )}
        </div>
      </div>

      {/* Pronunciation Lexicon */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">Pronunciation Lexicon</h2>
          <p className="text-xs text-slate-400">
            Automatically replace acronyms or brand names with phonetic spellings right before speech synthesis.
          </p>
        </div>
        <form onSubmit={handleAddPronunciation} className="flex flex-wrap gap-2.5">
          <input
            placeholder="Written term (e.g. API, SQL, Kubernetes)"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            className="flex-1 min-w-44 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
          />
          <input
            placeholder="Spoken phonetic (e.g. A P I, sequel)"
            value={phonetic}
            onChange={(e) => setPhonetic(e.target.value)}
            className="flex-1 min-w-44 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Rule
          </button>
        </form>
        <div className="flex flex-wrap gap-2">
          {pronunciations.map((p) => (
            <div
              key={p.id}
              className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-950 border border-slate-800 text-xs"
            >
              <span className="font-mono text-indigo-300">{p.term}</span>
              <span className="text-slate-500">→</span>
              <span className="text-emerald-300">{p.phonetic}</span>
              <button
                onClick={async () => {
                  await api.deletePronunciation(p.id);
                  setPronunciations((prev) => prev.filter((item) => item.id !== p.id));
                }}
                className="text-slate-500 hover:text-rose-400 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

import type { VoiceConfig } from "../types";

let activeAudioEl: HTMLAudioElement | null = null;

export function stopSpeaking(): void {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
  if (activeAudioEl) {
    activeAudioEl.pause();
    activeAudioEl.currentTime = 0;
    activeAudioEl = null;
  }
}

export function getBrowserVoices(): SpeechSynthesisVoice[] {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];
  return window.speechSynthesis.getVoices();
}

export function speakText(
  text: string,
  config: VoiceConfig,
  serverAudio?: { audio_base64?: string | null; mime_type?: string },
  onStart?: () => void,
  onEnd?: () => void
): void {
  stopSpeaking();

  if (serverAudio?.audio_base64) {
    const src = `data:${serverAudio.mime_type || "audio/wav"};base64,${serverAudio.audio_base64}`;
    const audio = new Audio(src);
    audio.volume = config.volume ?? 1;
    audio.onplay = () => onStart?.();
    audio.onended = () => {
      activeAudioEl = null;
      onEnd?.();
    };
    audio.onerror = () => {
      activeAudioEl = null;
      onEnd?.();
    };
    activeAudioEl = audio;
    audio.play().catch(() => onEnd?.());
    return;
  }

  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    onEnd?.();
    return;
  }

  const utter = new SpeechSynthesisUtterance(text);
  utter.rate = config.speed ?? 1.0;
  utter.pitch = config.pitch ?? 1.0;
  utter.volume = config.volume ?? 1.0;

  const voices = window.speechSynthesis.getVoices();
  if (config.voice_id && config.voice_id !== "default") {
    const chosen =
      voices.find((v) => v.voiceURI === config.voice_id || v.name === config.voice_name) ||
      voices.find((v) => v.name.toLowerCase().includes(config.voice_id.toLowerCase()));
    if (chosen) utter.voice = chosen;
  }

  utter.onstart = () => onStart?.();
  utter.onend = () => onEnd?.();
  utter.onerror = () => onEnd?.();

  window.speechSynthesis.speak(utter);
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
}

export function createSpeechRecognizer(options: {
  language: string;
  continuous: boolean;
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onEnd: () => void;
  onError: (err: string) => void;
}): any {
  const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  if (!SR) return null;
  const rec = new SR();
  rec.lang = options.language || "en-US";
  rec.interimResults = true;
  rec.continuous = options.continuous;

  rec.onresult = (event: any) => {
    let interim = "";
    let finalText = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const t = event.results[i][0].transcript;
      if (event.results[i].isFinal) {
        finalText += t;
      } else {
        interim += t;
      }
    }
    if (interim) options.onInterim(interim);
    if (finalText.trim()) options.onFinal(finalText.trim());
  };

  rec.onerror = (event: any) => {
    options.onError(event.error || "speech_error");
  };

  rec.onend = () => {
    options.onEnd();
  };

  return rec;
}

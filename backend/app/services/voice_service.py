from __future__ import annotations

import base64
import importlib.util
import io
from typing import Any


def _module_available(name: str) -> bool:
    return importlib.util.find_spec(name) is not None


def get_voice_capabilities() -> dict[str, Any]:
    has_kokoro = _module_available("kokoro") and _module_available("soundfile")
    has_piper = _module_available("piper")
    has_whisper = _module_available("faster_whisper")

    kokoro_voices = [
        {"id": "af_heart", "name": "Kokoro · Heart (US Female)", "engine": "kokoro"},
        {"id": "af_bella", "name": "Kokoro · Bella (US Female)", "engine": "kokoro"},
        {"id": "am_michael", "name": "Kokoro · Michael (US Male)", "engine": "kokoro"},
        {"id": "bf_emma", "name": "Kokoro · Emma (UK Female)", "engine": "kokoro"},
        {"id": "bm_george", "name": "Kokoro · George (UK Male)", "engine": "kokoro"},
    ]

    piper_voices = [
        {"id": "en_US-lessac-medium", "name": "Piper · Lessac (US Medium)", "engine": "piper"},
        {"id": "en_US-amy-medium", "name": "Piper · Amy (US Female)", "engine": "piper"},
        {"id": "en_GB-alan-medium", "name": "Piper · Alan (UK Male)", "engine": "piper"},
    ]

    return {
        "tts_engines": {
            "browser_webspeech": {"available": True, "label": "Browser Web Speech (Instant / Zero-Download)"},
            "kokoro": {"available": has_kokoro, "label": "Kokoro-82M (Apache 2.0 Local Neural TTS)"},
            "piper": {"available": has_piper, "label": "Piper TTS (MIT Ultra-Fast CPU Neural TTS)"},
        },
        "stt_engines": {
            "browser_webspeech": {"available": True, "label": "Browser Speech Recognition (Instant)"},
            "faster_whisper": {"available": has_whisper, "label": "faster-whisper (MIT Offline Local STT)"},
        },
        "server_voices": kokoro_voices + piper_voices,
    }


def synthesize_server_tts(
    *,
    text: str,
    tts_engine: str,
    voice_id: str,
    speed: float = 1.0,
) -> dict[str, Any]:
    """Synthesizes WAV audio on the backend when Kokoro is installed; otherwise
    signals the frontend to use Browser Web Speech cleanly."""
    if tts_engine == "kokoro" and _module_available("kokoro") and _module_available("soundfile"):
        try:
            import numpy as np
            import soundfile as sf
            from kokoro import KPipeline

            lang_code = "b" if voice_id.startswith("b") else "a"
            pipeline = KPipeline(lang_code=lang_code)
            audio_parts = []
            for _, _, audio in pipeline(text, voice=voice_id or "af_heart", speed=speed):
                audio_parts.append(audio)
            if audio_parts:
                full_audio = np.concatenate(audio_parts)
                buf = io.BytesIO()
                sf.write(buf, full_audio, 24000, format="WAV")
                b64 = base64.b64encode(buf.getvalue()).decode("ascii")
                return {
                    "mode": "server_audio",
                    "engine": "kokoro",
                    "mime_type": "audio/wav",
                    "audio_base64": b64,
                }
        except Exception as exc:
            return {
                "mode": "browser_fallback",
                "engine": "browser_webspeech",
                "warning": f"Kokoro synthesis fallback: {exc}",
            }

    return {
        "mode": "browser_webspeech",
        "engine": "browser_webspeech",
        "audio_base64": None,
    }

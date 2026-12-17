"""Local speech-to-text with faster-whisper (no API, no cost).

Usage: python -I transcribe_local.py <audio> <out.json> [--language it|en] [--prompt "course words"]

Prints one JSON line per segment to stdout as it goes ({"progress": seconds, "duration": total}),
so the caller can show progress, and writes the full transcript JSON at the end in the same
shape the pipeline uses for AssemblyAI (text, utterances in ms, audio_duration in seconds).
"""

import argparse
import json
import os
import sys

from faster_whisper import WhisperModel

MODEL = os.environ.get("LODE_WHISPER_MODEL", "mobiuslabsgmbh/faster-whisper-large-v3-turbo")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("audio")
    ap.add_argument("out")
    ap.add_argument("--language", default=None)
    ap.add_argument("--prompt", default=None)
    a = ap.parse_args()

    threads = int(os.environ.get("LODE_WHISPER_THREADS", os.cpu_count() or 4))
    model = WhisperModel(MODEL, device="cpu", compute_type="int8", cpu_threads=threads)
    segments, info = model.transcribe(
        a.audio,
        language=a.language,
        vad_filter=True,
        beam_size=1,
        initial_prompt=a.prompt,
    )
    duration = float(info.duration)
    utterances = []
    for s in segments:
        text = s.text.strip()
        if not text:
            continue
        utterances.append({"speaker": "A", "text": text, "start": int(s.start * 1000), "end": int(s.end * 1000)})
        print(json.dumps({"progress": round(s.end, 1), "duration": round(duration, 1)}), flush=True)

    transcript = {
        "id": "local",
        "text": " ".join(u["text"] for u in utterances),
        "utterances": utterances,
        "language_code": info.language,
        "audio_duration": duration,
        "speech_model_used": MODEL,
    }
    with open(a.out, "w", encoding="utf-8") as f:
        json.dump(transcript, f, ensure_ascii=False, indent=1)
    print(json.dumps({"done": True, "segments": len(utterances)}), flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())

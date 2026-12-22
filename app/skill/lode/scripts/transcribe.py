# /// script
# requires-python = ">=3.9"
# dependencies = ["faster-whisper>=1.1"]
# ///
"""Transcribes a lecture recording on this computer and sends only the text to Lode.

    uv run transcribe.py <recording> [--language it|en] [--send <upload link from Lode>]

The transcript is kept next to the recording as <recording>.lode.txt. While it is being made it is
<recording>.lode.part, so running the same command again carries on from there.
"""

import argparse
import json
import os
import re
import sys
import urllib.error
import urllib.request

MODEL = os.environ.get("LODE_WHISPER_MODEL", "large-v3-turbo")


def clock(seconds):
    s = int(seconds)
    h, m, s = s // 3600, s // 60 % 60, s % 60
    return (f"{h:02d}:" if h else "") + f"{m:02d}:{s:02d}"


def load():
    from faster_whisper import WhisperModel

    try:
        import ctranslate2

        if ctranslate2.get_cuda_device_count():
            return WhisperModel(MODEL, device="cuda", compute_type="int8_float16")
    except Exception as e:  # a graphics card without its libraries: the processor always works
        print(f"No graphics card used ({e}).", flush=True)
    return WhisperModel(MODEL, device="cpu", compute_type="int8", cpu_threads=os.cpu_count() or 4)


def transcribe(audio, language, part):
    done = []
    if os.path.exists(part):
        with open(part, encoding="utf-8") as f:
            for line in f:
                try:
                    done.append(json.loads(line))
                except ValueError:
                    break  # the last line was cut off
    start = done[-1]["end"] if done else 0.0
    if start:
        print(f"Carrying on from {clock(start)}.", flush=True)
    segments, info = load().transcribe(audio, language=language, vad_filter=not start, beam_size=1, clip_timestamps=[start] if start else "0")
    last = 0
    with open(part, "w", encoding="utf-8") as f:
        for d in done:
            f.write(json.dumps(d, ensure_ascii=False) + "\n")
        for s in segments:
            text = s.text.strip()
            if not text:
                continue
            d = {"start": s.start, "end": s.end, "text": text}
            done.append(d)
            f.write(json.dumps(d, ensure_ascii=False) + "\n")
            f.flush()
            percent = int(100 * s.end / max(info.duration, 1))
            if percent >= last + 5:
                last = percent
                print(f"{percent}% ({clock(s.end)} of {clock(info.duration)})", flush=True)
    return "\n".join(f"{clock(d['start'])} {d['text']}" for d in done) + "\n"


def send(url, text):
    if not re.match(r"^(https://|http://(localhost|127\.0\.0\.1)(:\d+)?/)", url):
        raise SystemExit("The upload link must start with https://. Copy it exactly as Lode gave it.")
    req = urllib.request.Request(url, data=text.encode("utf-8"), method="PUT", headers={"content-type": "text/plain; charset=utf-8", "user-agent": "lode-skill"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.load(r)["lecture_id"]
    except urllib.error.HTTPError as e:
        try:
            why = json.load(e)["error"]
        except Exception:
            why = f"error {e.code}"
        raise SystemExit(f"Lode didn't take the transcript: {why}")
    except urllib.error.URLError as e:
        raise SystemExit(f"Couldn't reach Lode ({e.reason}). The transcript is saved: run the same command again.")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("recording")
    ap.add_argument("--language", choices=["it", "en"], default=None)
    ap.add_argument("--send", metavar="LINK", default=None)
    a = ap.parse_args()
    if not os.path.isfile(a.recording):
        raise SystemExit(f"There is no file {a.recording}")
    out, part = a.recording + ".lode.txt", a.recording + ".lode.part"
    if not os.path.exists(out):
        text = transcribe(a.recording, a.language, part)
        with open(out, "w", encoding="utf-8") as f:
            f.write(text)
        os.remove(part)
    print(f"Transcript saved: {out}", flush=True)
    if a.send:
        with open(out, encoding="utf-8") as f:
            print(f"In Lode, as lecture {send(a.send, f.read())}.", flush=True)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()

// Step 1: pull a small speech-quality MP3 out of any recording (as the original
// workflow's convert_to_mp3.bat did: no video, mono, 16 kHz, 64 kbps).

import { spawn } from "node:child_process";

function run(cmd: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    let out = "";
    let err = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", (e) =>
      reject(new Error(`Could not start ${cmd}. Is FFmpeg installed and on PATH? (${e.message})`)),
    );
    child.on("close", (code) =>
      code === 0 ? resolve(out) : reject(new Error(`${cmd} exited with ${code}: ${err.trim().slice(-800)}`)),
    );
  });
}

/** Length of a media file in seconds. */
export async function durationSeconds(file: string): Promise<number> {
  const out = await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]);
  const s = Number.parseFloat(out.trim());
  if (!Number.isFinite(s)) throw new Error(`ffprobe gave no duration for ${file}`);
  return s;
}

export async function extractSpeechAudio(input: string, outputMp3: string): Promise<void> {
  await run("ffmpeg", [
    "-hide_banner", "-loglevel", "error", "-y",
    "-i", input,
    "-vn", "-ac", "1", "-ar", "16000", "-b:a", "64k",
    outputMp3,
  ]);
}

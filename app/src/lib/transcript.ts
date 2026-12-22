// A transcript file as plain text: subtitle files lose their numbering and markup, and keep one
// short time per line, like the transcripts Lode makes.
export function plainTranscript(raw: string): string {
  const text = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  if (!/^(?:\d+:)?\d{1,2}:\d{2}[.,]\d{3}\s*-->/m.test(text)) return text.trim();
  const out: string[] = [];
  for (const cue of text.split(/\n\s*\n/)) {
    const lines = cue.split("\n"), at = lines.findIndex((l) => l.includes("-->"));
    if (at < 0) continue; // WEBVTT, NOTE, STYLE
    const time = /(?:(\d+):)?(\d{1,2}):(\d{2})[.,]\d{3}/.exec(lines[at]);
    const said = lines.slice(at + 1).join(" ").replace(/<v ([^>]+)>/g, "$1: ").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
    if (!said || !time) continue;
    const h = Number(time[1] ?? 0);
    out.push(`${h ? `${String(h).padStart(2, "0")}:` : ""}${time[2].padStart(2, "0")}:${time[3]} ${said}`);
  }
  return out.join("\n");
}

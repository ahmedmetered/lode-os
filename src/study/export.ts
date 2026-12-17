// Things made from the notes without AI: flashcards for Anki, a formula sheet, the deadlines
// as a calendar file, and the study plan as a checklist.

import type { NoteCard } from "./cards.ts";
import type { FoundDeadline } from "./deadlines.ts";
import type { Formula } from "./formulas.ts";
import type { PlannedTask } from "./planner.ts";

/** Anki imports this as "Basic" notes: front, back, tags. HTML is allowed in the fields. */
export function cardsCsv(cards: NoteCard[]): string {
  const cell = (s: string) => `"${s.replace(/"/g, '""').replace(/\r?\n/g, "<br>")}"`;
  return ["#separator:Comma", "#html:true", "#columns:Front,Back,Tags",
    ...cards.map((c) => [cell(c.front), cell(c.back), cell(c.ref.replace(/\s+/g, "_"))].join(","))].join("\n") + "\n";
}

export function formulasMarkdown(title: string, groups: { ref: string; formulas: Formula[] }[]): string {
  const out = [`# Formula sheet: ${title}`, ""];
  for (const g of groups) {
    if (!g.formulas.length) continue;
    out.push(`## ${g.ref}`, "");
    for (const f of g.formulas) out.push(f.label ? `**${f.label}**` : "", "", `$$${f.tex}$$`, "");
  }
  return out.join("\n");
}

const icsEscape = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
/** Lines longer than 75 octets continue on the next line after a space (RFC 5545). */
function fold(line: string): string {
  const bytes = Buffer.from(line, "utf8");
  if (bytes.length <= 75) return line;
  const parts: string[] = [];
  let start = 0;
  while (start < bytes.length) {
    let end = Math.min(bytes.length, start + (parts.length ? 74 : 75));
    while (end < bytes.length && (bytes[end] & 0xc0) === 0x80) end--; // don't split a character
    parts.push(bytes.subarray(start, end).toString("utf8"));
    start = end;
  }
  return parts.join("\r\n ");
}

export function deadlinesIcs(code: string, items: (FoundDeadline & { ref: string })[], now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//lode-os//deadlines//EN", "CALSCALE:GREGORIAN"];
  for (const d of items) {
    const day = d.date.replace(/-/g, "");
    const uid = `${code}-${day}-${d.title.replace(/[^\w]+/g, "-").slice(0, 40)}@lode-os`;
    lines.push("BEGIN:VEVENT", `UID:${uid}`, `DTSTAMP:${stamp}`);
    if (d.time) {
      const t = d.time.replace(":", "");
      lines.push(`DTSTART:${day}T${t}00`, `DURATION:PT1H`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${day}`);
    }
    lines.push(`SUMMARY:${icsEscape(`${code}: ${d.title}`)}`, `DESCRIPTION:${icsEscape(`${d.source}\n(${d.ref})`)}`,
      "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-P1D", `DESCRIPTION:${icsEscape(d.title)}`, "END:VALARM", "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

const KIND = { first_pass: "Study", second_pass: "Review", tips: "Exam tips sheet", mock: "Timed mock exam" } as const;

export function planMarkdown(tasks: (PlannedTask & { course: string })[], overloaded: string[]): string {
  const out = ["# Study plan"];
  let day = "";
  for (const t of tasks) {
    if (t.date !== day) {
      day = t.date;
      const total = tasks.filter((x) => x.date === day).reduce((a, x) => a + x.minutes, 0);
      out.push("", `## ${day} (${Math.round(total / 6) / 10} h)${overloaded.includes(day) ? " · over your daily time" : ""}`, "");
    }
    out.push(`- [ ] ${t.course} · ${KIND[t.kind]}: ${t.title} (${t.minutes} min)`);
  }
  return out.join("\n") + "\n";
}

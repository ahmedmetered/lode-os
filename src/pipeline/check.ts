// The checks merge_lectures.py --strict relies on, made strict enough that a file
// passing here is never skipped or rejected by the merge.

import {
  type LectureTag,
  HEADER_RE,
  SECTION_HEADINGS,
  STRICT_HEADER_RE,
  headerLine,
  sentinelLine,
} from "./lecture.ts";

export interface CheckResult {
  ok: boolean;
  /** Problems that would break the merge or the course log. */
  errors: string[];
  /** Things worth a look that don't break anything. */
  warnings: string[];
}

/** A real 90-minute lecture gives far more than this in section 6. */
const MIN_DEEP_DIVE_CHARS = 1500;

export function normalizeNewlines(text: string): string {
  return text.replace(/\r\n?/g, "\n");
}

export function checkLecture(markdown: string, expected?: LectureTag): CheckResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const text = normalizeNewlines(markdown).replace(/^﻿/, "");
  const lines = text.split("\n");

  // Line 1
  const first = lines[0] ?? "";
  if (expected) {
    if (first !== headerLine(expected)) {
      errors.push(`Line 1 must be exactly "${headerLine(expected)}", found "${first}".`);
    }
  } else if (!STRICT_HEADER_RE.test(first)) {
    errors.push(`Line 1 must look like "# === week#W,L DD/MM/YYYY ===", found "${first}".`);
  }

  const headers = [...text.matchAll(HEADER_RE)];
  if (headers.length > 1) {
    errors.push(`The file holds ${headers.length} lecture headers; it must hold only this lecture.`);
  }

  // The six sections, once each, in order, each with content
  const positions = SECTION_HEADINGS.map((h) => lines.findIndex((l) => l.trimEnd() === h));
  SECTION_HEADINGS.forEach((h, i) => {
    const count = lines.filter((l) => l.trimEnd() === h).length;
    if (count === 0) errors.push(`Missing section heading "${h}".`);
    else if (count > 1) errors.push(`Section heading "${h}" appears ${count} times.`);
  });
  const found = positions.filter((p) => p >= 0);
  if (found.some((p, i) => i > 0 && p < found[i - 1])) {
    errors.push("The six section headings are out of order.");
  }

  const lastContentLine = (() => {
    for (let i = lines.length - 1; i >= 0; i--) if (lines[i].trim()) return i;
    return -1;
  })();

  positions.forEach((start, i) => {
    if (start < 0) return;
    const next = positions.slice(i + 1).find((p) => p > start);
    const end = next ?? lastContentLine - 1; // stop before the closing rule + sentinel
    const body = lines.slice(start + 1, end).join("\n").replace(/\n---\s*$/, "").trim();
    if (!body) errors.push(`Section "${SECTION_HEADINGS[i]}" is empty.`);
    if (i === 5 && body && body.length < MIN_DEEP_DIVE_CHARS) {
      warnings.push(
        `Section 6 is short (${body.length} characters); check the transcript was complete.`,
      );
    }
  });

  // Closing rule + sentinel as the last two non-empty lines
  const content = lines.filter((l) => l.trim());
  const last = content.at(-1) ?? "";
  const beforeLast = content.at(-2) ?? "";
  if (!last.includes("[CONTEXTUALIZATION COMPLETE]")) {
    errors.push("The file does not end with the [CONTEXTUALIZATION COMPLETE] line; it may be cut off.");
  } else {
    if (expected && last.trim() !== sentinelLine(expected)) {
      errors.push(`The completion line must be exactly: ${sentinelLine(expected)}`);
    }
    if (beforeLast.trim() !== "---") {
      errors.push('The completion line must come right after a "---" line.');
    }
  }

  if (/^```/m.test(text)) {
    warnings.push("The file contains code fences; fine for code, odd around the whole document.");
  }

  return { ok: errors.length === 0, errors, warnings };
}

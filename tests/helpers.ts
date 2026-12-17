import { type LectureTag, headerLine, sentinelLine } from "../src/pipeline/lecture.ts";

/** A small, valid lecture file in the CONTEXT_RULES.md template. */
export function lecture(t: LectureTag, deepDive = "SECRET-DEEP-DIVE " + "x".repeat(1600)): string {
  return [
    headerLine(t),
    "",
    "**Course:** TEST — Test course",
    "",
    "## 1. Title of Topic(s) Discussed",
    "- Batteries",
    "",
    "## 2. Slides / Materials Covered",
    "- **Deck(s) & Slide Ranges Explained:** `L01.pdf`: Slides 1–10 of 20",
    "",
    "## 3. Nature of Lecture / Session",
    "- Theoretical lecture.",
    "",
    "## 4. Administrative News & Discussions",
    "- Exam moved to 20/01/2027 (was 13/01/2027).",
    "",
    "## 5. Exam & Project Tips",
    "- Know the OCV curve.",
    "",
    "## 6. Actual Lecture (Technical & Scientific Deep-Dive)",
    deepDive,
    "",
    "---",
    sentinelLine(t),
    "",
  ].join("\n");
}

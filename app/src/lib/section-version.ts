import type { Section } from "./writing.ts";

/** Changes when what the student sees of a section changes. Apart from writing.ts, so the editor's page stays light. */
export function sectionVersion(s: Pick<Section, "heading" | "body" | "notes">): string {
  const text = JSON.stringify([s.heading, s.body, s.notes]);
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return `${text.length}-${h}`;
}

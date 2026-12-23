"use client";
import { useState } from "react";
import { addPastPaper } from "@/lib/feature-actions";
import { MAX_PDF_BYTES } from "@/lib/limits";
import { MESSAGES, type Locale } from "@/lib/messages";
import Problem from "@/components/Problem";

/** Uploads a past exam paper (PDF) into the file store, then records it for the course. */
export default function PastPaperUpload({ courseId, locale }: { courseId: number; locale: Locale }) {
  const t = MESSAGES[locale];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_PDF_BYTES) return setError(t.upload.errPdfBig(MAX_PDF_BYTES / 1024 ** 2));
    setBusy(true);
    setError("");
    try {
      const r = await fetch(`/api/upload?name=${encodeURIComponent(file.name)}`, { method: "PUT", body: file });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? t.upload.errFailed(r.status));
      const f = new FormData();
      f.set("course", String(courseId));
      f.set("key", j.path);
      f.set("name", file.name.replace(/\.pdf$/i, ""));
      const added = await addPastPaper(f);
      if (added.error) throw new Error(added.error);
      e.target.value = "";
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <label className="btn btn-small cursor-pointer" aria-busy={busy || undefined}>
        {t.practice.addPaper}
        <input type="file" accept="application/pdf" className="sr-only" onChange={onChange} disabled={busy} />
      </label>
      <Problem text={error} />
    </div>
  );
}

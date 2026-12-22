"use client";
// Adding a lecture. A recording is turned into text here, in the student's browser (lib/listen.ts):
// everything else is checked first, because that can take a quarter of an hour.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { queueLecture } from "@/lib/actions";
import { MAX_PDF_BYTES } from "@/lib/limits";
import { cannotListen, clock, forget, forgetOld, kept, keyOf, listen, type Lang } from "@/lib/listen";
import { plainTranscript } from "@/lib/transcript";
import { MESSAGES, type Locale } from "@/lib/messages";
import type { QueueInput } from "@/lib/queue";

type Material = { name: string; folder: string; path: string };
type DayLecture = { id: number; date: string; label: string };
type Work = { step: "model" | "text"; done: number | null; note: string } | { step: "slides"; done: number; note: string };

export default function UploadLecture({ courseId, defaultDate, locale, spoken, materials = [], lectures = [] }: { courseId: number; defaultDate: string; locale: Locale; spoken: Lang; materials?: Material[]; lectures?: DayLecture[] }) {
  const t = MESSAGES[locale], o = t.ownClaude, li = t.hear;
  const router = useRouter();
  const [mode, setMode] = useState<"file" | "transcript" | "slides">("file");
  const [said, setSaid] = useState("");
  const [date, setDate] = useState(defaultDate);
  const [sameDay, setSameDay] = useState<"add" | number>("add");
  const [picked, setPicked] = useState<string[]>([]);
  const [recording, setRecording] = useState<File | null>(null);
  const [lang, setLang] = useState<Lang>(spoken);
  const [cannot, setCannot] = useState<"gpu" | "phone" | null>(null);
  const [work, setWork] = useState<Work | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [resume, setResume] = useState(0);
  const running = useRef<AbortController | null>(null);
  const taken = lectures.filter((l) => l.date === date);

  useEffect(() => { setCannot(cannotListen()); forgetOld(); return () => running.current?.abort(); }, []);
  useEffect(() => { setResume(recording ? kept(keyOf(recording, lang))?.at ?? 0 : 0); }, [recording, lang, busy]);
  useEffect(() => {
    if (!busy) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", ask);
    return () => removeEventListener("beforeunload", ask);
  }, [busy]);

  function put(file: File, onProgress: (done: number) => void): Promise<string> {
    // XMLHttpRequest, because fetch has no upload progress.
    return new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open("PUT", `/api/upload?name=${encodeURIComponent(file.name)}`);
      x.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded);
      x.onload = () => {
        let body: { path?: string; error?: string } = {};
        try { body = JSON.parse(x.responseText); } catch { /* a proxy's error page */ }
        if (x.status >= 200 && x.status < 300 && body.path) resolve(body.path);
        else reject(new Error(body.error ?? t.upload.errFailed(x.status)));
      };
      x.onerror = () => reject(new Error(t.upload.errConnection));
      x.send(file);
    });
  }

  /** The recording's text, or null after showing why there is none. */
  async function hear(file: File): Promise<string | null> {
    const stop = (running.current = new AbortController());
    setWork({ step: "text", done: null, note: "" });
    let at = 0;
    try {
      const text = await listen(file, lang, {
        model: (done) => setWork({ step: "model", done, note: `${Math.round(done * 100)}%` }),
        text: (now, total) => { at = now; setWork({ step: "text", done: total ? Math.min(1, now / total) : null, note: li.at(clock(now), clock(total)) }); },
      }, stop.signal);
      if (text.trim().length >= 200) return text;
      forget(keyOf(file, lang));
      setError(li.errors.empty);
    } catch (e) {
      const code = (e as Error).message;
      setError(code === "stopped" ? li.stopped(clock(at || (kept(keyOf(file, lang))?.at ?? 0))) : li.errors[code] ?? li.errors.failed);
    }
    return null;
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const f = new FormData(e.currentTarget);
    const slides = (f.getAll("slides") as File[]).filter((s) => s.size > 0), chosen = f.getAll("material").map(String);
    if (mode === "file" && !recording) return setError(t.upload.errNoFile);
    if (mode === "slides" && !slides.length && !chosen.length) return setError(t.slidesOnly.errNone);
    if (mode === "transcript" && said.trim().length < 200) return setError(o.errTranscript);
    if (slides.length + chosen.length > 10 || slides.some((s) => !/\.pdf$/i.test(s.name))) return setError(t.upload.errSlides);
    if (slides.some((s) => s.size > MAX_PDF_BYTES)) return setError(t.upload.errPdfBig(MAX_PDF_BYTES / 1024 ** 2));
    setBusy(true);
    try {
      const base: QueueInput = { courseId, date, slides: chosen, sameDay: taken.length ? sameDay : undefined, slidesOnly: mode === "slides" || undefined };
      const ok = await queueLecture({ ...base, check: true });
      if ("error" in ok) throw new Error(ok.error);
      let transcript = mode === "transcript" ? said : undefined;
      if (mode === "file") {
        const text = await hear(recording!);
        if (text === null) return;
        transcript = text;
      }
      const total = slides.reduce((a, x) => a + x.size, 0) || 1, paths: string[] = [];
      let before = 0;
      for (const file of slides) {
        paths.push(await put(file, (done) => setWork({ step: "slides", done: (before + done) / total, note: t.upload.uploading(Math.round(((before + done) / total) * 100)) })));
        before += file.size;
      }
      const r = await queueLecture({ ...base, transcript, source: mode === "file" ? "recording" : "transcript", slides: [...chosen, ...paths] });
      if ("error" in r) throw new Error(r.error);
      if (mode === "file") forget(keyOf(recording!, lang));
      router.push(`/courses/${courseId}/lectures/${r.id}`);
      return;
    } catch (err) {
      setError((err as Error).message);
    } finally {
      running.current = null;
      setBusy(false);
      setWork(null);
    }
  }

  const label = work && (work.step === "model" ? li.model : work.step === "text" ? li.text : t.upload.busy);
  return (
    <form onSubmit={submit} className="panel p-5" aria-labelledby="add-lecture">
      <h2 id="add-lecture" className="t-title">{t.upload.title}</h2>
      <p className="muted mt-1 mb-5 text-[0.92rem]">{t.upload.hint}</p>

      <fieldset disabled={busy} className="flex min-w-0 flex-col gap-5">
        <label className="field">{t.upload.date}
          <input className="input max-w-[13rem]" type="date" name="date" value={date} onChange={(e) => { setDate(e.target.value); setSameDay("add"); }} required />
        </label>
        {taken.length > 0 && (
          <fieldset className="callout callout-warn p-4">
            <legend className="float-left mb-1 w-full font-bold">{t.sameDay.legend}</legend>
            <div className="clear-both">
              {[{ id: "add" as const, label: t.sameDay.add }, ...taken.map((l) => ({ id: l.id, label: t.sameDay.replace(l.label) }))].map((x) => (
                <label key={x.id} className="flex min-h-11 cursor-pointer items-center gap-3 py-1 text-[0.92rem]">
                  <input type="radio" name="same-day" checked={sameDay === x.id} onChange={() => setSameDay(x.id)} className="h-5 w-5 shrink-0" />
                  <span className="min-w-0 break-words">{x.label}</span>
                </label>
              ))}
              {sameDay !== "add" && <p className="text-[0.92rem] font-semibold">{t.sameDay.warn}</p>}
            </div>
          </fieldset>
        )}
        <fieldset className="field min-w-0">
          <legend className="mb-2">{t.upload.source}</legend>
          <div className="mb-2 grid grid-cols-3 gap-1">
            {(["file", "transcript", "slides"] as const).map((m) => (
              <label key={m} className={`btn btn-small px-1 text-center ${mode === m ? "btn-primary" : ""}`}>
                <input type="radio" name="source" value={m} checked={mode === m} onChange={() => setMode(m)} className="sr-only" />
                {m === "file" ? t.upload.recording : m === "transcript" ? o.transcriptMode : t.slidesOnly.mode}
              </label>
            ))}
          </div>
          {mode === "slides" ? (
            <p className="text-[0.92rem] font-normal">{t.slidesOnly.hint}</p>
          ) : mode === "transcript" ? (
            <>
              <p className="text-[0.92rem] font-normal">{o.transcriptHint}</p>
              <input className="input" type="file" accept=".txt,.vtt,.srt,text/plain" aria-label={o.transcriptFile}
                onChange={async (e) => { const f = e.target.files?.[0]; if (f && f.size < 3_000_000) setSaid(plainTranscript(await f.text())); else if (f) setError(o.errTranscript); }} />
              <textarea className="input mt-1 min-h-32 py-2 font-normal" aria-label={o.transcriptLabel} value={said} onChange={(e) => setSaid(e.target.value)} maxLength={300_000} />
            </>
          ) : cannot ? (
            <p role="note" className="callout callout-warn text-[0.92rem]">{cannot === "phone" ? li.phone : li.noGpu}</p>
          ) : (
            <>
              <input className="input" type="file" accept="audio/*,video/*,.mkv" aria-label={t.upload.recordingFile} aria-describedby="listen-hint"
                onChange={(e) => setRecording(e.target.files?.[0] ?? null)} />
              <label className="field mt-2">{li.language}
                <select className="input" value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
                  <option value="it">{li.it}</option><option value="en">{li.en}</option>
                </select>
              </label>
              <p id="listen-hint" className="mt-1 text-[0.92rem] font-normal">{li.hint} {li.time}</p>
              {resume > 0 && !busy && <p role="status" className="text-[0.92rem] font-semibold">{li.resume(clock(resume))}</p>}
            </>
          )}
        </fieldset>
        <label className="field">{t.upload.slides}
          <input className="input" type="file" name="slides" accept="application/pdf" multiple />
        </label>
        {materials.length > 0 && (
          <details>
            <summary className="cursor-pointer py-2.5 font-bold">{t.materials.pick}</summary>
            <div className="max-h-72 overflow-y-auto border-y border-[var(--rule)]">
              {materials.map((m) => (
                <label key={m.path} className="flex min-h-11 cursor-pointer items-center gap-3 py-1 text-[0.92rem]">
                  <input type="checkbox" name="material" value={m.path} checked={picked.includes(m.path)}
                    onChange={(e) => setPicked(e.target.checked ? [...picked, m.path] : picked.filter((p) => p !== m.path))} className="h-5 w-5 shrink-0" />
                  <span className="min-w-0 break-words">{m.name}<span className="t-meta block">{m.folder}</span></span>
                </label>
              ))}
            </div>
          </details>
        )}
      </fieldset>

      {work && (
        <div className="mt-5">
          <p role="status" className="mb-2 font-bold">{label}</p>
          <div className={`bar ${work.done === null ? "bar-indeterminate" : ""}`} role="progressbar" aria-label={label!} aria-valuenow={work.done === null ? undefined : Math.round(work.done * 100)} aria-valuemin={0} aria-valuemax={100}>
            <span style={work.done === null ? undefined : { width: `${Math.round(work.done * 100)}%` }} />
          </div>
          <p className="t-meta num mt-1">{work.note}</p>
          {work.step !== "slides" && (
            <>
              <p className="muted mt-2 text-[0.92rem]">{li.stay}</p>
              <button type="button" className="btn btn-small mt-3" onClick={() => running.current?.abort()}>{li.stop}</button>
            </>
          )}
        </div>
      )}
      {error && <p role="alert" className="callout callout-bad mt-4 text-[0.92rem] font-semibold">{error}</p>}
      <button className="btn btn-primary mt-5 w-full" disabled={busy || (mode === "file" && cannot !== null)} aria-busy={busy || undefined}>{busy ? t.upload.busy : t.upload.submit}</button>
    </form>
  );
}

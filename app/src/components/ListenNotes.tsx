"use client";
// Reads a lecture's notes aloud with the device's own voice (free, no AI). The text comes ready
// from the server (speech.ts): short sentences, formulas already in words.
import { useEffect, useRef, useState } from "react";
import { MESSAGES, type Locale } from "@/lib/messages";

export interface SpokenSection { name: string; lines: string[] }
const SPEEDS = [0.8, 1, 1.25, 1.5];
type Lock = { release(): Promise<void> };

export default function ListenNotes({ sections, language, locale }: { sections: SpokenSection[]; language: "it" | "en"; locale: Locale }) {
  const t = MESSAGES[locale].listen;
  const [state, setState] = useState<"off" | "on" | "paused">("off");
  const [at, setAt] = useState({ s: 0, i: 0 });
  const [rate, setRate] = useState(1);
  const [problem, setProblem] = useState("");
  // Every start has a number: an utterance cancelled by a later start must not carry on.
  const run = useRef(0), here = useRef({ s: 0, i: 0 }), speed = useRef(1), lock = useRef<Lock | null>(null);

  async function awake(on: boolean) {
    if (!on) { await lock.current?.release().catch(() => {}); lock.current = null; return; }
    const w = (navigator as unknown as { wakeLock?: { request(k: "screen"): Promise<Lock> } }).wakeLock;
    if (w && !lock.current) lock.current = await w.request("screen").catch(() => null);
  }
  const go = (s: number, i: number) => { here.current = { s, i }; setAt({ s, i }); };

  function halt() {
    run.current++;
    window.speechSynthesis?.cancel();
  }
  function say(s: number, i: number) {
    halt();
    const mine = run.current, synth = window.speechSynthesis;
    if (i >= sections[s].lines.length) { s++; i = 0; }
    if (s >= sections.length) { go(0, 0); setState("off"); void awake(false); return; }
    go(s, i);
    const u = new SpeechSynthesisUtterance(i === 0 ? `${sections[s].name}. ${sections[s].lines[0]}` : sections[s].lines[i]);
    const voice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith(language));
    if (voice) u.voice = voice;
    u.lang = voice?.lang ?? (language === "it" ? "it-IT" : "en-GB");
    u.rate = speed.current;
    u.onend = () => { if (run.current === mine) say(here.current.s, here.current.i + 1); };
    u.onerror = (e) => {
      if (run.current !== mine || e.error === "interrupted" || e.error === "canceled") return;
      setState("paused");
      setProblem(e.error === "language-unavailable" || e.error === "voice-unavailable" ? t.noVoice : t.none);
      void awake(false);
    };
    synth.speak(u);
  }
  function play(s = here.current.s, i = here.current.i) {
    if (!("speechSynthesis" in window)) return setProblem(t.none);
    setProblem("");
    setState("on");
    void awake(true);
    say(s, i);
  }
  // Pausing stops, and resuming says the sentence again: the browsers' own pause doesn't work on Android.
  function pause() { halt(); setState("paused"); void awake(false); }
  function jump(s: number) {
    const to = Math.max(0, Math.min(sections.length - 1, s));
    if (state === "on") play(to, 0); else go(to, 0);
  }

  useEffect(() => {
    window.speechSynthesis?.getVoices(); // some browsers load the voices only when asked
    // The screen lock is lost when the page is hidden.
    const seen = () => { if (document.visibilityState === "visible" && lock.current) { lock.current = null; void awake(true); } };
    document.addEventListener("visibilitychange", seen);
    return () => { document.removeEventListener("visibilitychange", seen); run.current++; window.speechSynthesis?.cancel(); void lock.current?.release().catch(() => {}); };
  }, []);

  if (!sections.length) return null;
  const now = sections[at.s];
  return (
    <section aria-label={t.title} className="no-print panel mb-8 max-w-[72ch] p-4">
      <div className="flex flex-wrap items-center gap-2">
        {state === "on"
          ? <button type="button" className="btn btn-primary" onClick={pause}>{t.pause}</button>
          : <button type="button" className="btn btn-primary" onClick={() => play()}>{state === "paused" ? t.resume : t.play}</button>}
        {state !== "off" && (
          <>
            <button type="button" className="btn" onClick={() => jump(at.s - 1)} disabled={at.s === 0}>{t.prev}</button>
            <button type="button" className="btn" onClick={() => jump(at.s + 1)} disabled={at.s === sections.length - 1}>{t.next}</button>
          </>
        )}
        <label className="field ml-auto !flex-row items-center gap-2">{t.speed}
          <select className="input w-auto" value={rate} onChange={(e) => { const r = Number(e.target.value); setRate(r); speed.current = r; if (state === "on") say(here.current.s, here.current.i); }}>
            {SPEEDS.map((x) => <option key={x} value={x}>{x}×</option>)}
          </select>
        </label>
      </div>
      {state !== "off" && (
        <div className="mt-3">
          <p className="t-meta num font-bold">{now.name} · {Math.min(at.i + 1, now.lines.length)}/{now.lines.length}</p>
          <p className="mt-1" lang={language}>{now.lines[at.i]}</p>
        </div>
      )}
      <p className="t-meta mt-2">{t.hint}</p>
      {problem && <p role="alert" className="mt-2 font-semibold">{problem}</p>}
    </section>
  );
}

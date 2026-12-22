import SubmitButton from "@/components/SubmitButton";
import Link from "next/link";
import { notFound } from "next/navigation";
import { course as getCourse, lecture as getLecture, lectures } from "@/lib/data";
import { cap, longDate } from "@/lib/dates";
import { lectureTitle, readNotes } from "@/lib/notes";
import { deleteLecture, editNotesSection, restoreNotes } from "@/lib/actions";
import AskClaude from "@/components/AskClaude";
import { claudeConnected } from "@/lib/claude-auth";
import { askClaudeAgain } from "@/lib/claude-actions";
import DeleteZone from "@/components/DeleteZone";
import { getT } from "@/lib/i18n";
import { MESSAGES } from "@/lib/messages";
import LiveRefresh from "@/components/LiveRefresh";
import ListenNotes from "@/components/ListenNotes";
import { sayNotes } from "@/lib/speech";
import PrintButton from "@/components/PrintButton";
import { LineBadge, Markdown, Progress, StateTag, isWorking } from "@/components/ui";
import { Alert, ArrowLeft, ArrowRight } from "@/components/icons";

export default async function LecturePage({
  params, searchParams,
}: { params: Promise<{ id: string; lid: string }>; searchParams: Promise<{ view?: string; edit?: string; error?: string; busy?: string }> }) {
  const { t, locale } = await getT();
  const { id, lid } = await params;
  const { view, edit, error: editError, busy } = await searchParams;
  const c = await getCourse(Number(id));
  const l = await getLecture(Number(lid));
  if (!c || !l || l.course_id !== c.id) notFound();
  const own = l.writer === "own", o = t.ownClaude;
  const waitingOwn = own && (l.state === "waiting_for_notes" || (l.state === "ready" && l.rewrite));
  const n = l.state === "ready" ? readNotes(l.notes_md) : null;
  const connected = own ? Boolean(await claudeConnected(l.user_id)) : false;
  const all = await lectures(c.id);
  const i = all.findIndex((x) => x.id === l.id);
  const prev = all[i - 1], next = all[i + 1];
  const hasTranscript = Boolean(l.transcript);
  const transcript = view === "transcript" ? l.transcript : null;
  const errors = (l.errors as string[]);
  const working = isWorking(l.state);
  const ed = t.lecture.edit;
  const original = n && l.notes_original ? readNotes(l.notes_original) : null;
  const editing = Number(edit);
  // The lecture itself first, then what the professor said about the exam. The voice follows the notes' language.
  const spoken = /ital/i.test(c.language) ? "it" as const : "en" as const;
  const aloud = n && !editing ? ([1, 6, 5] as const).map((k) => ({ name: MESSAGES[spoken].lecture.sections[k - 1], lines: sayNotes(n.sections[k], spoken) })).filter((x) => x.lines.length) : [];

  return (
    <div style={{ ["--line" as string]: c.color }}>
      <LiveRefresh active={working || waitingOwn} every={working ? 3000 : 10_000} />
      <div className="mb-6 h-3 rounded-full" style={{ background: c.color }} aria-hidden />
      <nav aria-label="Breadcrumb" className="no-print mb-4 flex items-center gap-3">
        <LineBadge code={c.code} color={c.color} href={`/courses/${c.id}`} />
        <Link href={`/courses/${c.id}`} className="hit font-semibold hover:underline">{c.title}</Link>
      </nav>
      <header className="mb-8 border-b-4 border-[var(--rule-strong)] pb-5">
        <p className="num font-bold text-[var(--ink-2)]">{t.weekLecture(l.week, l.ord)} · {cap(longDate(l.date, t.intl))}</p>
        <h1 className="mt-2 max-w-[28ch] font-[family-name:var(--font-display)] text-[clamp(1.55rem,1.1rem+1.7vw,2.5rem)] font-extrabold leading-[1.08] tracking-[-0.035em] text-balance">{lectureTitle(n) || t.lecture.fallbackTitle}</h1>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <StateTag state={l.state} t={t} />
          {own && l.notes_md && <span className="t-meta font-semibold">{o.writtenBy(l.written_by)}</span>}
          {l.source === "transcript" && <span className="t-meta font-semibold">{o.transcriptTag}</span>}
          {l.source === "slides" && <span className="t-meta num font-semibold">{t.slidesOnly.tag}{l.pages ? ` · ${t.slidesOnly.pages(l.pages)}` : ""}</span>}
          {hasTranscript && (
            <Link className="btn btn-small ml-auto" href={view === "transcript" ? "?" : "?view=transcript"}>
              {view === "transcript" ? t.lecture.showNotes : t.lecture.showTranscript}
            </Link>
          )}
          {n && <span className={hasTranscript ? "" : "ml-auto"}><PrintButton label={t.export.pdf} /></span>}
        </div>
      </header>

      {working && (
        <div className="panel mb-8 max-w-xl p-5">
          <p className="t-title">{t.state[l.state]}</p>
          <div className="mt-4"><Progress value={l.progress} label={t.state[l.state]} /></div>
          {l.progress != null && <p className="t-meta num mt-1.5">{Math.round(l.progress * 100)}%</p>}
          <p className="muted mt-3">{t.lecture.canClose}</p>
        </div>
      )}

      {own && l.state === "ready" && l.message && !waitingOwn && <p role="status" className="callout callout-warn mb-8 max-w-2xl">{l.message}</p>}
      {waitingOwn && (
        <div className="no-print mb-10 flex max-w-3xl flex-col gap-4">
          {l.message && <p role="status" className="callout callout-warn">{l.message}</p>}
          {l.notes_md && <p role="status" className="font-semibold">{o.waitAgain}</p>}
          <AskClaude say={o.say.lecture(`${c.code} W${l.week} L${l.ord}`, l.id)} connected={connected} t={t} title={o.waitTitle} hint={o.waitBody} />
          <div className="flex flex-wrap items-start gap-3">
            {l.notes_md && <form action={askClaudeAgain}><input type="hidden" name="id" value={l.id} /><input type="hidden" name="undo" value="1" /><SubmitButton className="btn btn-small">{o.keep}</SubmitButton></form>}
          </div>
        </div>
      )}

      {(l.state === "needs_review" || l.state === "failed") && (
        <div className="callout callout-bad mb-8 max-w-2xl p-5">
          <p className="flex items-center gap-2 font-extrabold"><Alert size={20} /> {l.state === "failed" ? t.lecture.failed : t.lecture.badFormat}</p>
          {l.message && <p className="mt-2 break-words text-[0.92rem]">{l.message}</p>}
          {errors.length > 0 && <ul className="mt-2 list-[square] pl-5 text-[0.92rem]">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
        </div>
      )}

      {transcript != null ? (
        <article className="max-w-[72ch] whitespace-pre-wrap text-[1rem] leading-[1.75]">{transcript}</article>
      ) : n ? (
        <div className="grid gap-12 xl:grid-cols-[minmax(0,1fr)_14rem]">
          <article className="min-w-0">
            {original && (
              <div className="no-print mb-8 flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-[var(--panel)] px-4 py-3">
                <p className="font-semibold">{ed.banner}</p>
                <details className="text-[0.92rem]">
                  <summary className="btn btn-small cursor-pointer list-none">{ed.restore}</summary>
                  <form action={restoreNotes} className="mt-3 max-w-[40ch]">
                    <input type="hidden" name="lecture" value={l.id} />
                    <p className="mb-3">{ed.restoreBody}</p>
                    <SubmitButton className="btn btn-small">{ed.restoreGo}</SubmitButton>
                  </form>
                </details>
              </div>
            )}
            {aloud.length > 0 && <ListenNotes sections={aloud} language={spoken} locale={locale} />}
            {l.source === "slides" && <p role="note" className="callout callout-warn mb-8 max-w-[72ch]">{t.slidesOnly.note}</p>}
            {n.preamble && <div className="t-meta mb-6"><Markdown compact>{n.preamble}</Markdown></div>}
            {([1, 2, 3, 4, 5, 6] as const).map((k) => (
              <section
                key={k}
                id={`s${k}`}
                aria-labelledby={`h${k}`}
                className={`scroll-mt-24 ${k === 5 ? "callout callout-warn my-10 p-5 [&_.prose-notes]:text-[var(--warn-ink)]" : "mb-10"}`}
              >
                <h2 id={`h${k}`} className="t-head mb-3 flex items-center gap-3 border-b border-[var(--rule)] pb-2" style={k === 5 ? { borderColor: "currentColor" } : undefined}>
                  <span className="h-3 w-3 rounded-full border-[3px]" style={{ borderColor: k === 5 ? "currentColor" : c.color }} aria-hidden />
                  {t.lecture.sections[k - 1]}
                  {original && original.sections[k] !== n.sections[k] && <span className="t-meta rounded-full border-2 border-current px-2 py-0.5 text-[0.8rem] font-bold">{ed.edited}</span>}
                  {editing !== k && (
                    <Link href={`?edit=${k}#s${k}`} aria-label={ed.label(t.lecture.sections[k - 1])} className="hit no-print ml-auto text-[0.86rem] font-bold underline-offset-4 hover:underline">{ed.edit}</Link>
                  )}
                </h2>
                {editing === k ? (
                  <form action={editNotesSection} className="no-print flex flex-col gap-3">
                    <input type="hidden" name="lecture" value={l.id} />
                    <input type="hidden" name="section" value={k} />
                    {editError && <p role="alert" className="callout callout-bad font-semibold">{ed.errors[editError] ?? ed.errors.heading}</p>}
                    <label className="field">
                      <span className="sr-only">{ed.label(t.lecture.sections[k - 1])}</span>
                      <textarea name="body" defaultValue={n.sections[k]} rows={Math.min(30, Math.max(6, n.sections[k].split("\n").reduce((a, line) => a + Math.max(1, Math.ceil(line.length / 80)), 2)))} autoFocus className="input font-mono md:text-[0.88rem] leading-relaxed text-[var(--ink)]" />
                    </label>
                    <p className="t-meta">{ed.hint}</p>
                    <div className="flex gap-3">
                      <SubmitButton className="btn btn-pop">{ed.save}</SubmitButton>
                      <Link href={`?#s${k}`} className="btn">{ed.cancel}</Link>
                    </div>
                  </form>
                ) : (
                  <Markdown>{n.sections[k] || t.lecture.nothing}</Markdown>
                )}
              </section>
            ))}

          </article>
          <nav aria-label={t.lecture.inThis} className="no-print hidden xl:block">
            <div className="sticky top-8">
              <h2 className="t-head mb-3 border-b border-[var(--rule)] pb-2">{t.lecture.inThis}</h2>
              <ol className="relative flex flex-col gap-0.5 border-l border-[var(--rule)] pl-4">
                {t.lecture.sections.map((s, k) => (
                  <li key={s}><a href={`#s${k + 1}`} className="block py-1 text-[0.92rem] font-semibold text-[var(--ink-2)] hover:text-[var(--ink)] hover:underline">{s}</a></li>
                ))}
              </ol>
              <div className="mt-8 flex flex-col gap-2">
                {prev && (
                  <Link className="btn btn-small justify-start" href={`/courses/${c.id}/lectures/${prev.id}`}>
                    <ArrowLeft size={16} /> {t.weekLectureShort(prev.week, prev.ord)}
                  </Link>
                )}
                {next && (
                  <Link className="btn btn-small justify-start" href={`/courses/${c.id}/lectures/${next.id}`}>
                    {t.weekLectureShort(next.week, next.ord)} <ArrowRight size={16} />
                  </Link>
                )}
              </div>
            </div>
          </nav>
        </div>
      ) : null}

      {l.state === "ready" && !waitingOwn && (Boolean(l.transcript) || (l.slides as string[]).length > 0) && (
        <form action={askClaudeAgain} className="no-print mt-10">
          <input type="hidden" name="id" value={l.id} />
          <SubmitButton className="btn btn-small">{o.again}</SubmitButton>
          <p className="t-meta mt-1.5">{o.againHint}</p>
        </form>
      )}

      {(prev || next) && (
        <nav aria-label={t.lecture.inThis} className="no-print mt-10 flex justify-between gap-3 border-t-4 border-[var(--rule-strong)] pt-5 xl:hidden">
          {prev ? <Link className="btn" href={`/courses/${c.id}/lectures/${prev.id}`}><ArrowLeft size={16} /> {t.weekLectureShort(prev.week, prev.ord)}</Link> : <span />}
          {next && <Link className="btn" href={`/courses/${c.id}/lectures/${next.id}`}>{t.weekLectureShort(next.week, next.ord)} <ArrowRight size={16} /></Link>}
        </nav>
      )}
      <DeleteZone action={deleteLecture} name="lecture" value={l.id} {...t.lecture.del} busy={busy ? t.lecture.del.busy : undefined} />
    </div>
  );
}

import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import { courses, profile } from "@/lib/data";
import { database } from "@/lib/db";
import { addLibretto, removeLibretto } from "@/lib/feature-actions";
import { saveSettings } from "@/lib/actions";
import { arithmeticAverage, baseMark, weightedAverage } from "@/lib/grading";
import { cap, shortDate, todayISO } from "@/lib/dates";
import { getT } from "@/lib/i18n";
import { Empty, PageTitle, SectionHead } from "@/components/ui";

export async function generateMetadata() {
  return { title: (await getT()).t.libretto.title };
}

export default async function Libretto() {
  const { t } = await getT();
  const { data: rows } = await database().from("libretto").select("*").order("passed_on", { ascending: false, nullsFirst: false });
  const list = rows ?? [];
  const p = await profile();
  const scale = p?.graduation_scale ?? 110;
  const exams = list.map((r) => ({ cfu: Number(r.cfu), grade: r.grade }));
  const weighted = weightedAverage(exams);
  const arithmetic = arithmeticAverage(exams);
  const cfu = exams.reduce((a, e) => a + e.cfu, 0);
  const fmt = (n: number | null, d = 2) => (n === null ? "–" : n.toLocaleString(t.intl, { minimumFractionDigits: d, maximumFractionDigits: d }));
  const cs = await courses();

  return (
    <>
      <PageTitle title={t.libretto.title} />
      <p className="muted mb-8 max-w-[62ch] text-[1.02rem]">{t.libretto.intro}</p>

      <dl className="mb-12 grid max-w-4xl grid-cols-2 border-t-[6px] border-[var(--ink)] sm:grid-cols-4">
        {[
          [t.libretto.average, fmt(weighted)],
          [t.libretto.base(scale), fmt(weighted === null ? null : baseMark(weighted, scale), 1)],
          [t.libretto.arithmetic, fmt(arithmetic)],
          [t.libretto.credits, fmt(cfu, cfu % 1 ? 1 : 0)],
        ].map(([k, v]) => (
          <div key={k} className="border-b border-[var(--rule)] py-4 pr-4">
            <dt className="t-meta">{k}</dt>
            <dd className="num text-[2rem] font-extrabold leading-tight">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="-mt-10 mb-12 flex flex-wrap items-center gap-x-6 gap-y-2">
        <p className="t-meta">{t.libretto.lodeValue}</p>
        <form action={saveSettings} className="flex flex-wrap items-center gap-2">
          <label className="t-meta" htmlFor="scale">{t.libretto.scale}</label>
          <select id="scale" className="input num !w-auto py-0" name="graduation_scale" defaultValue={scale}>
            <option value={110}>110</option><option value={100}>100</option>
          </select>
          <SubmitButton className="btn btn-small">{t.settings.save}</SubmitButton>
        </form>
      </div>

      <div className="grid gap-12 lg:grid-cols-[1fr_22rem]">
        <section aria-labelledby="exams">
          <SectionHead id="exams">{t.libretto.passed}</SectionHead>
          {!list.length && <Empty title={t.libretto.none}>{t.libretto.noneHint}</Empty>}
          <table className="w-full text-left">
            {list.length > 0 && (
              <thead className="t-meta">
                <tr><th className="py-2 font-semibold">{t.libretto.name}</th><th className="py-2 font-semibold">{t.libretto.cfu}</th>
                  <th className="py-2 font-semibold">{t.libretto.grade}</th><th className="py-2"><span className="sr-only">{t.libretto.remove}</span></th></tr>
              </thead>
            )}
            <tbody>
              {list.map((r) => (
                <tr key={r.id} className="border-t border-[var(--rule)]">
                  <td className="py-3 pr-3 [overflow-wrap:anywhere]">
                    <span className="font-bold">{r.name}</span>
                    {r.passed_on && <span className="t-meta block">{cap(shortDate(r.passed_on, t.intl))}</span>}
                  </td>
                  <td className="num py-3 pr-3">{Number(r.cfu).toLocaleString(t.intl)}</td>
                  <td className="num py-3 pr-3 font-extrabold">{r.grade === null ? t.libretto.passFail : `${r.grade}${r.lode ? ` ${t.libretto.lode}` : ""}`}</td>
                  <td className="py-3 text-right">
                    <form action={removeLibretto}>
                      <input type="hidden" name="id" value={r.id} />
                      <SubmitButton className="link hit t-meta" aria-label={`${t.libretto.remove}: ${r.name}`}>{t.libretto.remove}</SubmitButton>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section aria-labelledby="add">
          <SectionHead id="add">{t.libretto.add}</SectionHead>
          <ActionForm action={addLibretto} clear className="flex flex-col gap-4">
            <label className="field">{t.libretto.name}<input className="input" name="name" required maxLength={120} /></label>
            <div className="grid grid-cols-2 gap-4">
              <label className="field">{t.libretto.cfu}<input className="input num" name="cfu" type="number" min={0.5} max={60} step={0.5} required /></label>
              <label className="field">{t.libretto.grade}<input className="input num" name="grade" type="number" min={18} max={30} /></label>
            </div>
            <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="lode" className="h-5 w-5 accent-[var(--ink)]" />{t.libretto.lode}</label>
            <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="pass_fail" className="h-5 w-5 accent-[var(--ink)]" />{t.libretto.passFail}</label>
            <label className="field">{t.libretto.date}<input className="input num" name="passed_on" type="date" max={todayISO()} /></label>
            {cs.length > 0 && (
              <label className="field">{t.libretto.course}
                <select className="input" name="course" defaultValue="">
                  <option value="">–</option>
                  {cs.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.title}</option>)}
                </select>
              </label>
            )}
            <SubmitButton className="btn btn-primary self-start">{t.libretto.add}</SubmitButton>
          </ActionForm>
        </section>
      </div>
    </>
  );
}

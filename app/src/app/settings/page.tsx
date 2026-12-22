import SubmitButton from "@/components/SubmitButton";
import { profile } from "@/lib/data";
import { saveSettings, setLocale } from "@/lib/actions";
import { getTheme } from "@/lib/theme";
import { ThemeButtons } from "@/components/ThemeChoice";
import { TIMEZONE, cap, dayName } from "@/lib/dates";
import { getT } from "@/lib/i18n";
import { MESSAGES, type Locale } from "@/lib/messages";
import { PageTitle, SectionHead } from "@/components/ui";
import IcsImport from "@/components/IcsImport";
import CopyField from "@/components/CopyField";
import { courses } from "@/lib/data";
import { newCalendarToken } from "@/lib/feature-actions";
import ClaudeSettings from "@/components/ClaudeSettings";
import { claudeConnected, connectorUrl } from "@/lib/claude-auth";
import ExtensionCode from "@/components/ExtensionCode";
import { headers } from "next/headers";

export async function generateMetadata() {
  return { title: (await getT()).t.settings.title };
}

export default async function Settings() {
  const { t, locale } = await getT();
  const theme = await getTheme();
  const p = (await profile())!;
  const days = p.study_days.split(",").map(Number);
  const h = await headers();
  const lastUsed = await claudeConnected(p.id);
  const site = process.env.SITE_URL ?? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  return (
    <>
      <PageTitle title={t.settings.title} />
      <div className="flex max-w-2xl flex-col gap-12">
        <section aria-labelledby="lang">
          <SectionHead id="lang">{t.settings.language}</SectionHead>
          <form action={setLocale} className="flex gap-2">
            {(["it", "en"] as Locale[]).map((l) => (
              <SubmitButton key={l} name="locale" value={l} lang={l} aria-pressed={l === locale} className={`btn ${l === locale ? "btn-primary" : ""}`}>
                {MESSAGES[l].langName}
              </SubmitButton>
            ))}
          </form>
        </section>

        <section aria-labelledby="theme">
          <SectionHead id="theme">{t.settings.theme}</SectionHead>
          <ThemeButtons theme={theme} locale={locale} />
        </section>

        <form action={saveSettings} className="flex flex-col gap-12">
          <section aria-labelledby="study">
            <SectionHead id="study">{t.settings.study}</SectionHead>
            <label className="field max-w-xs">{t.settings.dailyMinutes}
              <input className="input num" type="number" name="daily_minutes" min={30} max={600} step={15} defaultValue={p.daily_minutes} />
            </label>
            <fieldset className="mt-6">
              <legend className="field mb-3">{t.settings.studyDays}</legend>
              <div className="flex flex-wrap gap-2">
                {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                  <label key={d} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border-2 border-[var(--rule)] px-4 font-semibold has-[:checked]:border-[var(--ink)] has-[:checked]:bg-[var(--panel)]">
                    <input type="checkbox" name="study_days" value={d} defaultChecked={days.includes(d)} /> {cap(dayName(d, t.intl))}
                  </label>
                ))}
              </div>
            </fieldset>
          </section>

          <SubmitButton className="btn btn-primary self-start">{t.settings.save}</SubmitButton>
        </form>

        <section aria-labelledby="ics">
          <SectionHead id="ics">{t.ics.title}</SectionHead>
          <h3 className="t-head mb-1">{t.ics.importTitle}</h3>
          <p className="muted mb-4 max-w-[62ch] text-[0.95rem]">{t.ics.importHint}</p>
          <IcsImport courses={(await courses()).map(({ id, code, title }) => ({ id, code, title }))} locale={locale}
            days={[1, 2, 3, 4, 5, 6, 7].map((d) => cap(dayName(d, t.intl)))} />
          <h3 className="t-head mt-10 mb-1">{t.ics.exportTitle}</h3>
          <p className="muted mb-4 max-w-[62ch] text-[0.95rem]">{t.ics.exportHint}</p>
          <CopyField value={`${site}/api/calendar/${p.calendar_token}.ics`} label={t.ics.exportTitle} copy={t.ics.copy} copied={t.ics.copied} />
          <form action={newCalendarToken} className="mt-3">
            <SubmitButton className="link hit inline-block min-h-6 py-1 text-[0.92rem]">{t.ics.newLink}</SubmitButton>
            <span className="t-meta ml-2">{t.ics.newLinkHint}</span>
          </form>
        </section>

        <ClaudeSettings t={t} address={connectorUrl(site.replace(/\/+$/, ""))}
          lastUsed={lastUsed && new Intl.DateTimeFormat(t.intl, { dateStyle: "medium", timeStyle: "short", timeZone: TIMEZONE }).format(new Date(lastUsed))} />

        <section aria-labelledby="extension">
          <SectionHead id="extension">{t.extension.title}</SectionHead>
          <p className="muted mb-4 max-w-[62ch] text-[0.95rem]">{t.extension.intro}</p>
          <h3 className="t-head mb-1">{t.extension.token}</h3>
          <p className="muted mb-4 max-w-[62ch] text-[0.95rem]">{t.extension.tokenHint}</p>
          <ExtensionCode locale={locale} connected={Boolean(p.extension_token_hash)} />
          <p className="t-meta mt-4 max-w-[62ch]">{t.extension.install}</p>
        </section>
      </div>
    </>
  );
}

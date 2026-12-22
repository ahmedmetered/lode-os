"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { APP_NAME, MESSAGES, type Locale } from "@/lib/messages";
import { setLocale } from "@/lib/actions";
import { onLine } from "@/lib/lines";
import { Logo } from "@/components/Mark";
import { Plus } from "./icons";

export interface NavCourse {
  id: number;
  code: string;
  title: string;
  color: string;
}

function Directory({ courses, locale, onGo }: { courses: NavCourse[]; locale: Locale; onGo?: () => void }) {
  const t = MESSAGES[locale];
  const path = usePathname();
  const current = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));
  const main = [
    { href: "/", label: t.nav.today },
    { href: "/study", label: t.session.title },
    { href: "/search", label: t.nav2.search },
    { href: "/planner", label: t.nav.plan },
    { href: "/flashcards", label: t.nav2.flashcards },
    { href: "/calendar", label: t.nav.calendar },
    { href: "/exams", label: t.nav.exams },
    { href: "/missed", label: t.nav2.missed },
    { href: "/research", label: t.nav2.research },
    { href: "/write", label: t.nav2.write },
    { href: "/libretto", label: t.nav2.libretto },
  ];
  return (
    <nav aria-label={t.nav.main} className="flex flex-col">
      <ul className="flex flex-col gap-0.5">
        {main.map((l) => (
          <li key={l.href}>
            <Link href={l.href} onClick={onGo} className="dir-link" aria-current={current(l.href) ? "page" : undefined}>
              {l.label}
            </Link>
          </li>
        ))}
      </ul>

      <h2 className="t-head mt-8 mb-2 border-b border-[var(--rule)] px-3 pb-2">{t.nav.courses}</h2>
      <ul className="flex flex-col gap-0.5">
        {courses.map((c) => (
          <li key={c.id}>
            <Link
              href={`/courses/${c.id}`}
              onClick={onGo}
              className="dir-link"
              aria-current={current(`/courses/${c.id}`) ? "page" : undefined}
            >
              <span className="badge" style={{ background: c.color, color: onLine(c.color) }}>{c.code}</span>
              <span className="min-w-0 truncate text-[0.92rem] font-semibold">{c.title}</span>
            </Link>
          </li>
        ))}
        <li>
          <Link href="/courses" onClick={onGo} className="dir-link text-[0.92rem]" aria-current={path === "/courses" ? "page" : undefined}>
            <span className="grid h-7 w-[2.6rem] place-items-center rounded-[8px] border-2 border-dashed border-[var(--ink-3)]"><Plus size={14} /></span>
            {t.nav.addCourse}
          </Link>
        </li>
      </ul>

      <div className="mt-8 flex flex-col gap-0.5 border-t border-[var(--rule)] pt-3">
        <Link href="/settings" onClick={onGo} className="dir-link text-[0.92rem]" aria-current={current("/settings") ? "page" : undefined}>
          {t.nav.settings}
        </Link>
        <form action={setLocale} className="mt-2 px-3">
          <div role="group" aria-label={t.nav.language} className="flex gap-1">
          {(["it", "en"] as Locale[]).map((l) => (
            <button
              key={l}
              name="locale"
              value={l}
              lang={l}
              aria-pressed={l === locale}
              className={`btn btn-small min-w-[3rem] ${l === locale ? "btn-primary" : ""}`}
              title={MESSAGES[l].langName}
            >
              {l.toUpperCase()}
            </button>
          ))}
          </div>
        </form>
      </div>
    </nav>
  );
}

function Brand({ locale }: { locale: Locale }) {
  return (
    <Link href="/" className="flex min-h-11 w-fit items-center rounded-[10px] px-3">
      <Logo locale={locale} size="sm" />
    </Link>
  );
}

export function Sidebar({ courses, locale }: { courses: NavCourse[]; locale: Locale }) {
  return (
    <aside aria-label={APP_NAME[locale]} className="no-print sticky top-0 hidden h-dvh w-[17rem] flex-none overflow-y-auto border-r border-[var(--rule)] px-3 py-6 lg:block">
      <Brand locale={locale} />
      <div className="mt-8">
        <Directory courses={courses} locale={locale} />
      </div>
    </aside>
  );
}

export function TopBar({ courses, locale }: { courses: NavCourse[]; locale: Locale }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const t = MESSAGES[locale];
  return (
    <div onKeyDown={(e) => { if (open && e.key === "Escape") { setOpen(false); button.current?.focus(); } }} className="no-print sticky top-0 z-30 border-b border-[var(--rule)] bg-[var(--ground)] lg:hidden">
      <div className="flex h-16 items-center justify-between pr-4">
        <Brand locale={locale} />
        <button ref={button} className="btn btn-small" aria-expanded={open} aria-controls="mobile-nav" onClick={() => setOpen(!open)}>
          {open ? t.nav.close : t.nav.menu}
        </button>
      </div>
      {open && (
        <div id="mobile-nav" className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-[var(--rule)] px-2 pb-5 pt-3">
          <Directory courses={courses} locale={locale} onGo={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}

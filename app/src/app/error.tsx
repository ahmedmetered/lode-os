"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { MESSAGES, isLocale, type Locale } from "@/lib/messages";
import { Alert } from "@/components/icons";

/** Shown when a server action or page fails: says so plainly and keeps the way back. */
export default function ErrorScreen({ reset }: { error: Error; reset: () => void }) {
  const [locale, setLocale] = useState<Locale>("en");
  useEffect(() => {
    const l = document.documentElement.lang;
    if (isLocale(l)) setLocale(l);
  }, []);
  const t = MESSAGES[locale].error;
  return (
    <div role="alert" className="max-w-xl border-t-4 border-[var(--stop-ink)] pt-6">
      <h1 className="t-title flex items-center gap-3"><Alert size={24} /> {t.title}</h1>
      <p className="muted mt-3 text-[1.02rem]">{t.body}</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" className="btn btn-primary" onClick={reset}>{t.retry}</button>
        <Link className="btn" href="/">{t.home}</Link>
      </div>
    </div>
  );
}

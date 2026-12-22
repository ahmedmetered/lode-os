"use client";
// Makes the extension's connection code and shows it once, with a copy button.
import { useState, useTransition } from "react";
import { newExtensionCode } from "@/lib/feature-actions";
import { MESSAGES, type Locale } from "@/lib/messages";
import CopyField from "@/components/CopyField";

export default function ExtensionCode({ locale, connected }: { locale: Locale; connected: boolean }) {
  const t = MESSAGES[locale];
  const [code, setCode] = useState("");
  const [pending, start] = useTransition();
  return (
    <div>
      {code ? (
        <>
          <p role="status" className="mb-2 font-semibold">{t.extension.shown}</p>
          <CopyField value={code} label={t.extension.token} copy={t.ics.copy} copied={t.ics.copied} />
        </>
      ) : (
        <button type="button" className="btn" disabled={pending} aria-busy={pending || undefined}
          onClick={() => start(async () => setCode((await newExtensionCode()).code))}>
          {connected ? t.extension.remake : t.extension.make}
        </button>
      )}
    </div>
  );
}

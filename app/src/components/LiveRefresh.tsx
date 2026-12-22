"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * While lectures are being processed, refresh the page's data every few seconds: when a lecture
 * moved on, or every time with `always` (for work that isn't a lecture).
 */
export default function LiveRefresh({ active, every = 4000, always = false }: { active: boolean; every?: number; always?: boolean }) {
  const router = useRouter();
  const last = useRef("");
  useEffect(() => {
    if (!active) return;
    const t = setInterval(async () => {
      if (document.hidden) return;
      if (always) return router.refresh();
      const res = await fetch("/api/lectures", { cache: "no-store" }).catch(() => null);
      const sig = res ? await res.text() : "";
      if (sig !== last.current) {
        last.current = sig;
        router.refresh();
      }
    }, every);
    return () => clearInterval(t);
  }, [active, every, always, router]);
  return null;
}

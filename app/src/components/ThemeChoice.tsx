"use client";
// The light/dark choice. With no saved choice the page follows the device, so the filled
// button does too.
import { useEffect, useState } from "react";
import { setTheme } from "@/lib/actions";
import { Moon, Sun } from "@/components/icons";
import type { Theme } from "@/lib/theme";
import { MESSAGES, type Locale } from "@/lib/messages";

function useEffective(theme: Theme | null): Theme {
  const [device, setDevice] = useState<Theme>("light");
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const read = () => setDevice(mq.matches ? "dark" : "light");
    read();
    mq.addEventListener("change", read);
    return () => mq.removeEventListener("change", read);
  }, []);
  return theme ?? device;
}

/** Two buttons for Settings: Light and Dark, the current one filled. */
export function ThemeButtons({ theme, locale }: { theme: Theme | null; locale: Locale }) {
  const labels = MESSAGES[locale].settings;
  const now = useEffective(theme);
  return (
    <form action={setTheme} className="flex flex-wrap gap-2">
      {([["light", Sun], ["dark", Moon]] as const).map(([v, Icon]) => (
        <button key={v} name="theme" value={v} aria-pressed={v === now} className={`btn ${v === now ? "btn-primary" : ""}`}>
          <Icon size={18} /> {labels[v]}
        </button>
      ))}
    </form>
  );
}

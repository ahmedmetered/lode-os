// Light or dark, saved in the "theme" cookie. Until someone picks one,
// the page follows the device's setting.
import { cookies } from "next/headers";

export type Theme = "light" | "dark";
export const isTheme = (v: unknown): v is Theme => v === "light" || v === "dark";

/** The chosen theme, or null if none was chosen yet. */
export async function getTheme(): Promise<Theme | null> {
  const v = (await cookies()).get("theme")?.value;
  return isTheme(v) ? v : null;
}

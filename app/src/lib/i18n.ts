// The interface language: the "lang" cookie if the student picked one, otherwise the browser's language.

import { cookies, headers } from "next/headers";
import { isLocale, MESSAGES, type Locale } from "./messages.ts";

export async function getLocale(): Promise<Locale> {
  const picked = (await cookies()).get("lang")?.value;
  if (isLocale(picked)) return picked;
  const accept = (await headers()).get("accept-language") ?? "";
  return /^\s*it\b/i.test(accept) ? "it" : "en";
}

export async function getT() {
  const locale = await getLocale();
  return { locale, t: MESSAGES[locale] };
}

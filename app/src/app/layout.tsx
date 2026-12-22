import type { Metadata, Viewport } from "next";
import { Archivo, Unbounded } from "next/font/google";
import "katex/dist/katex.min.css";
import "./globals.css";
import { Sidebar, TopBar } from "@/components/Nav";
import { courses } from "@/lib/data";
import { getT } from "@/lib/i18n";
import { APP_NAME } from "@/lib/messages";
import ServiceWorker from "@/components/ServiceWorker";
import { getTheme } from "@/lib/theme";

const grotesk = Archivo({ subsets: ["latin"], variable: "--font-grotesk", axes: ["wdth"], display: "swap" });
const unbounded = Unbounded({ subsets: ["latin"], variable: "--font-unbounded", display: "swap" });
const fonts = `${grotesk.variable} ${unbounded.variable}`;

export async function generateMetadata(): Promise<Metadata> {
  const { locale, t } = await getT();
  return { title: { default: APP_NAME[locale], template: `%s · ${APP_NAME[locale]}` }, description: t.tagline,
    // iPhones would turn times and numbers into links, which changes the page under React.
    formatDetection: { telephone: false, date: false, address: false, email: false, url: false } };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fff9f0" },
    { media: "(prefers-color-scheme: dark)", color: "#17131e" },
  ],
};

export const dynamic = "force-dynamic";

// suppressHydrationWarning: browser add-ons (Grammarly, ColorZilla) write their own attributes on <html> and <body>.
export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { locale, t } = await getT();
  const theme = await getTheme();
  const dataTheme = theme ?? undefined;
  const nav = (await courses()).map(({ id, code, title, color }) => ({ id, code, title, color }));
  return (
    <html lang={locale} className={fonts} data-theme={dataTheme} suppressHydrationWarning>
      <body className="min-h-dvh" suppressHydrationWarning>
        <a href="#main" className="skip-link">{t.skip}</a>
        <ServiceWorker />
        <TopBar courses={nav} locale={locale} />
        <div className="flex">
          <Sidebar courses={nav} locale={locale} />
          <main id="main" className="min-w-0 flex-1 px-4 py-7 sm:px-8 lg:px-12 lg:py-10">
            <div className="mx-auto max-w-[76rem]">{children}</div>
          </main>
        </div>
      </body>
    </html>
  );
}

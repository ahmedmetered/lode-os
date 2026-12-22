import { getT } from "@/lib/i18n";

export async function generateMetadata() {
  return { title: (await getT()).t.pwa.offline };
}

/** Shown by the service worker when a page isn't saved and there is no connection. */
export default async function Offline() {
  const { t } = await getT();
  return (
    <div className="max-w-xl py-10">
      <h1 className="t-display">{t.pwa.offline}</h1>
      <p className="muted mt-4 text-[1.05rem]">{t.pwa.offlineBody}</p>
    </div>
  );
}

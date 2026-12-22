// Runs inside the lecture page (and inside players embedded in it, once the student allows their
// site): lists the recordings there. It only looks at what the page already shows this student.
"use strict";

async function findMedia() {
  const file = /\.(mp4|m4v|mov|webm|mkv|mp3|m4a|aac|wav|ogg|opus)(\?|#|$)/i;
  const playlist = /\.(m3u8|mpd)(\?|#|$)/i;
  const media = [];
  let blocked = false, total = 0;

  // A Webex recording page: Webex says whether the professor allows downloads, and names the recording.
  const webex = location.hostname.endsWith(".webex.com") && /\/recording\/(?:playback\/)?([0-9a-f]{32})/.exec(location.pathname);
  if (webex) {
    const site = /\/sites\/([^/]+)/.exec(location.pathname)?.[1] || location.hostname.split(".")[0];
    const j = await fetch(`/webappng/api/v1/recordings/${webex[1]}/stream?siteurl=${site}`).then((r) => r.json()).catch(() => null);
    if (j?.preventDownload || j?.enforcePreventDownload) blocked = true;
    else if (j?.downloadRecordingInfo) media.push({ kind: "webex", key: webex[1], url: location.href, text: j.recordName || document.title, date: (j.createTime || "").slice(0, 10), minutes: Math.ceil((j.duration || 0) / 60000) });
  }

  // PoliMi's recordings archive (RecMan): one row per recording, each leading to its Webex page.
  for (const a of document.querySelectorAll('a[href*="evn_preview_link"][href*="transfer_id="]')) {
    const cells = [...(a.closest("tr")?.cells || [])].map((c) => c.innerText.trim().replace(/\s+/g, " "));
    const day = /^(\d\d)\/(\d\d)\/(\d{4})/.exec(cells.find((c) => /^\d\d\/\d\d\/\d{4}/.test(c)) || "");
    const minutes = Number(/^(\d+) min$/.exec(cells.find((c) => /^\d+ min$/.test(c)) || "")?.[1] || 0);
    media.push({ kind: "archive", key: new URL(a.href).searchParams.get("transfer_id"), url: a.href, text: cells[4] || cells[3] || "", detail: cells[3] || "", date: day ? `${day[3]}-${day[2]}-${day[1]}` : "", minutes });
    total ||= Number(/total\w*:\s*(\d+)/i.exec(document.body.innerText)?.[1] || 0);
  }

  let streamed = false, hidden = false; // hidden: a player whose source the page keeps to itself (blob:)
  const heading = () => (document.querySelector("h1")?.textContent || document.title || "").trim();
  for (const el of document.querySelectorAll("video, audio")) {
    const urls = new Set([el.currentSrc, el.src, ...[...el.querySelectorAll("source")].map((s) => s.src)].filter(Boolean));
    for (const url of urls) {
      if (!/^https?:/.test(url) || playlist.test(url)) { streamed = true; hidden ||= url.startsWith("blob:"); } // sent in pieces: no file to fetch
      else media.push({ url, text: heading() });
    }
  }
  for (const a of document.querySelectorAll("a[href]")) {
    if (!/^https?:/.test(a.href)) continue;
    const text = (a.textContent || "").trim().replace(/\s+/g, " ");
    // Moodle (WeBeep) links to a file through its own page; the icon says it is a video or audio.
    const icon = a.closest("li, .activity-item")?.querySelector("img")?.src || "";
    const moodle = /\/mod\/resource\/view\.php\?/.test(a.href) && /\/f\/(video|audio|mpeg|mp4|mp3|avi|quicktime|wav)/i.test(icon);
    if (file.test(a.href) || file.test(a.getAttribute("download") || "")) media.push({ url: a.href, text });
    else if (moodle) {
      const u = new URL(a.href);
      u.searchParams.set("redirect", "1");
      media.push({ url: u.href, text });
    }
  }
  const frames = [...document.querySelectorAll("iframe[src]")].map((f) => f.src).filter((s) => /^https:/.test(s) && new URL(s).origin !== location.origin);
  if (webex && (blocked || media.length)) streamed = false; // Webex offers its own download, or has it switched off

  // For the message about streams: the kind, and whether the page offers its own download. No addresses, they can hold access keys.
  let kind = "";
  if (streamed) {
    const loaded = performance.getEntriesByType("resource").map((e) => e.name);
    kind = loaded.some((u) => /\.m3u8(\?|#|$)/i.test(u)) ? "HLS" : loaded.some((u) => /\.mpd(\?|#|$)/i.test(u)) ? "DASH" : hidden ? "blob" : "?";
  }
  const download = [...document.querySelectorAll("a, button, [role=button], [role=menuitem]")].some((e) =>
    /download|scarica/i.test(`${e.textContent.length < 60 ? e.textContent : ""} ${e.title} ${e.getAttribute("aria-label") || ""}`));
  return { media, streamed, frames, kind, download, blocked, total, host: location.host };
}

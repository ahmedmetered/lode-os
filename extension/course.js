// Two readers that run inside the student's own page and look only at what it shows them.
// findCourse: a Moodle course (WeBeep): files, announcements, due dates. readAgenda: PoliMi's agenda.
// Both are injected as they are, so each must be complete in itself.
"use strict";

/** The course page the student is on or, with `other`, another of their courses on the same site. */
async function findCourse(known = [], other = "") {
  const id = other || /(?:^| )course-(\d+)(?: |$)/.exec(document.body?.className || "")?.[1];
  if (!other && (!id || id === "1") || !other && !document.querySelector('a[href*="/course/view.php?id="]')) return null;
  const have = new Set(known);
  const get = async (url) => {
    const r = await fetch(url, { credentials: "same-origin" });
    if (!r.ok) throw new Error(`${r.status}`);
    const type = r.headers.get("content-type") || "";
    if (!type.includes("html")) { r.body?.cancel(); return { url: r.url, doc: null }; }
    return { url: r.url, doc: new DOMParser().parseFromString(await r.text(), "text/html") };
  };
  /** A few at a time, to be gentle with the site; one page that fails doesn't stop the rest. */
  let missed = 0;
  const each = async (list, fn) => {
    const out = [], queue = [...list.entries()];
    await Promise.all(Array.from({ length: 5 }, async () => {
      for (let next; (next = queue.shift());) out[next[0]] = await fn(next[1]).catch(() => { missed++; return null; });
    }));
    return out.filter(Boolean);
  };
  const clean = (s) => (s || "").replace(/\s+/g, " ").trim();
  /** Text with its line breaks, and the address of links whose text doesn't show it. */
  const text = (el) => {
    const c = el.cloneNode(true);
    c.querySelectorAll("script, style, .accesshide, .sr-only").forEach((x) => x.remove());
    c.querySelectorAll("a[href^=http]").forEach((a) => { if (!a.textContent.includes(a.getAttribute("href"))) a.append(` (${a.getAttribute("href")})`); });
    c.querySelectorAll("br").forEach((x) => x.replaceWith("\n"));
    c.querySelectorAll("p, div, li, tr, h1, h2, h3, h4, h5").forEach((x) => x.append("\n"));
    return c.textContent.replace(/[ \t\u00a0]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  };

  const home = await get(`/course/view.php?id=${id}`);
  if (!home.doc || !new URL(home.url).pathname.endsWith("/course/view.php")) return null; // signed out, or no longer enrolled
  const label = clean(home.doc.querySelector("h1")?.textContent) || clean(home.doc.title).replace(/^(Course|Corso):\s*/i, "").split(" | ")[0];
  const m = /^(?:\w+ - )?(.+?)(?:\s*\(([^()]+)\))?(?:\s*\[[^\]]*\])?$/.exec(label) || [];

  // Some courses put every section on its own page.
  const sections = [...new Set([...home.doc.querySelectorAll('a[href*="/course/section.php?id="]')].map((a) => a.href.split("#")[0]))];
  const pages = [home, ...(await each(sections, get))];
  const acts = new Map();
  for (const p of pages) for (const li of p.doc.querySelectorAll("li.activity")) {
    const a = li.querySelector('a[href*="/mod/"][href*="view.php?id="]');
    const kind = [...li.classList].find((c) => c.startsWith("modtype_"))?.slice(8);
    if (a && kind) acts.set(a.href, { kind, url: a.href, name: clean(li.querySelector("[data-activityname]")?.dataset.activityname || li.querySelector(".instancename")?.textContent || a.textContent) });
  }
  const list = [...acts.values()], of = (kind) => list.filter((a) => a.kind === kind);

  // Files: the revision number in the address changes on every edit, so it isn't part of the key.
  const files = new Map(), others = {};
  const addFile = (href, folder) => {
    const u = new URL(href, location.href);
    let path = u.pathname;
    try { path = decodeURIComponent(path); } catch { /* keep it encoded */ }
    const name = path.split("/").pop(), ext = (/\.(\w{1,5})$/.exec(name)?.[1] || "?").toLowerCase();
    if (ext !== "pdf") { others[ext] = (others[ext] || 0) + 1; return; }
    const key = `${location.hostname}${path.replace(/\/content\/\d+\//, "/content/")}`;
    const sub = path.split("/content/")[1]?.split("/").slice(1, -1).join(" / ");
    if (!files.has(key)) files.set(key, { key, url: `${u.origin}${u.pathname}`, name, folder: [folder, sub].filter(Boolean).join(" / "), isNew: !have.has(key) });
  };
  await each(of("folder"), async (a) => {
    const { doc } = await get(a.url);
    doc?.querySelectorAll('a[href*="pluginfile.php"][href*="/mod_folder/"]').forEach((x) => addFile(x.href, a.name));
    return true;
  });
  await each(of("resource"), async (a) => {
    const { url, doc } = await get(a.url);
    const file = url.includes("pluginfile.php") ? url : doc?.querySelector('[href*="/mod_resource/"], object[data*="/mod_resource/"], iframe[src*="/mod_resource/"]');
    if (file) addFile(typeof file === "string" ? file : file.getAttribute("href") || file.getAttribute("data") || file.getAttribute("src"), "");
    return true;
  });

  // Announcements: the notice board, first message of each discussion.
  const forums = of("forum"), board = forums.filter((f) => /announc|annunci|avvis|news|notice|bacheca/i.test(f.name));
  const threads = new Map();
  await each(board, async (f) => {
    const { doc } = await get(f.url);
    doc.querySelectorAll('a[href*="/mod/forum/discuss.php?d="]').forEach((a) => { const u = new URL(a.href); threads.set(u.searchParams.get("d"), `${u.origin}${u.pathname}?d=${u.searchParams.get("d")}`); });
    return true;
  });
  const unread = [...threads].map(([d, url]) => ({ url, key: `${location.hostname}/forum/${d}` })).filter((x) => !have.has(x.key)).slice(0, 60);
  const announcements = await each(unread, async ({ url, key }) => {
    const { doc } = await get(url);
    const post = doc.querySelector("article"), body = post?.querySelector(".post-content-container");
    const title = clean(post?.querySelector('[data-region-content="forum-post-core-subject"]')?.textContent), posted = post?.querySelector("time")?.getAttribute("datetime");
    return title && posted ? { key, url, title, posted, body: body ? text(body).slice(0, 8000) : "" } : null;
  });

  // Due dates, from Moodle's own calendar. The page's session key stays in the page.
  let deadlines = [];
  const session = /sesskey=(\w+)/.exec(document.querySelector('a[href*="sesskey="]')?.href || "")?.[1] || document.querySelector("input[name=sesskey]")?.value;
  if (session) {
    const method = "core_calendar_get_action_events_by_course", pad = (n) => String(n).padStart(2, "0");
    const r = await fetch(`/lib/ajax/service.php?sesskey=${session}&info=${method}`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify([{ index: 0, methodname: method, args: { courseid: Number(id), timesortfrom: Math.floor(Date.now() / 1000), limitnum: 50 } }]),
    }).then((x) => x.json()).catch(() => null);
    deadlines = (r?.[0]?.data?.events || []).map((e) => {
      const d = new Date(e.timesort * 1000);
      return { key: `${location.hostname}/event/${e.id}`, title: clean(e.activityname || e.name).slice(0, 140), date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
    });
  }

  return {
    source: `${location.hostname}/${id}`, title: clean(m[1] || label), professor: clean(m[2]),
    files: [...files.values()], others, announcements, seen: threads.size, deadlines, missed,
    archive: of("url").find((a) => /recording|registrazion/i.test(a.name))?.url || "",
  };
}

/** PoliMi's agenda, as a list, this month and the three after it. The student's view is put back afterwards. */
async function readAgenda() {
  if (!/(^|\.)polimi\.it$/.test(location.hostname) && !location.hostname.endsWith(".test")) return null;
  if (!location.pathname.startsWith("/agenda/app")) return null;
  if (!document.querySelector(".fc-view")) return { closed: true };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (ok, ms) => { for (const end = Date.now() + ms; Date.now() < end;) { if (ok()) return true; await wait(100); } return false; };
  const dropdown = () => document.querySelector(".fc-view")?.closest("body").querySelector(".p-dropdown");
  const pick = async (name) => {
    dropdown()?.click();
    const option = () => [...document.querySelectorAll("li[role=option], .p-dropdown-item")].find((x) => name.test(x.textContent.trim()));
    if (!(await until(option, 2000))) return false;
    option().click();
    return true;
  };
  const press = (name) => document.querySelector(`button[aria-label="${name}"]`)?.click();
  /** "8:15 - 12:15" with the site in Italian, "8:15am - 12:15pm" in English. */
  const times = (s) => [...s.matchAll(/(\d{1,2})(?::(\d\d))?\s*([ap])?\.?(?:m\b)?/gi)].map(([, h, m = "00", half]) =>
    `${String(half ? (h % 12) + (/p/i.test(half) ? 12 : 0) : Number(h)).padStart(2, "0")}:${m}`);
  const shown = () => {
    let day = "";
    return [...document.querySelectorAll(".fc-list-day, .fc-list-event")].flatMap((r) => {
      if (r.dataset.date) { day = r.dataset.date; return []; }
      const [start, end] = times(r.querySelector(".fc-list-event-time")?.textContent || "");
      const title = r.querySelector(".pj-event-title")?.textContent.trim();
      return end && title ? [{ date: day, start, end, title, detail: r.querySelector(".pj-event-description")?.textContent.trim() || "" }] : [];
    });
  };
  /**
   * The month's events load after the month changes: wait until they stay the same for a second.
   * No events, or still the last month's, may mean a slow connection: those get four seconds.
   */
  let month = "";
  const settled = async () => {
    let last = "", since = Date.now(), rows = "";
    await wait(400);
    for (const end = Date.now() + 10000; Date.now() < end; await wait(150)) {
      const now = document.querySelector(".fc-view")?.textContent || "";
      rows = JSON.stringify(shown());
      if (now !== last) { last = now; since = Date.now(); } else if (Date.now() - since > (rows === "[]" || rows === month ? 4000 : 1000)) break;
    }
    month = rows;
  };
  const before = dropdown()?.querySelector(".p-dropdown-label")?.textContent.trim() || "";
  if (!document.querySelector(".fc-list") && !((await pick(/^(elenco|list)/i)) && (await until(() => document.querySelector(".fc-list"), 3000)))) return { failed: true };
  const today = () => { press("Oggi"); press("Today"); };
  today();
  const events = new Map();
  for (let i = 0; i < 4; i++) {
    if (i) press("Next");
    await settled();
    for (const e of shown()) events.set(`${e.date}|${e.start}|${e.title}|${e.detail}`, e);
  }
  today();
  if (before && !/^(elenco|list)/i.test(before)) await pick(new RegExp(`^${before.replace(/[^\p{L}\p{N} ]/gu, ".")}$`, "u"));
  return { events: [...events.values()] };
}

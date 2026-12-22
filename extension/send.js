// Lode's side panel. Finds the recordings on the lecture page, reads each one here in the
// browser, where the student is already signed in, turns it into text on this computer
// (transcribe/, built from app/src/transcribe) and sends only the text to Lode.
"use strict";
let t = TEXT[navigator.language.startsWith("it") ? "it" : "en"];
const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };
let sourceTab = 0; // the page the student pressed the icon on
const rows = []; // { url, kind, key, name, minutes, item, check, date, note, extra, state: "" | "sent" }
let courses = [], busy = false, timers = [];

function label() {
  document.documentElement.lang = t === TEXT.it ? "it" : "en";
  for (const el of document.querySelectorAll("[data-t]")) el.textContent = t[el.dataset.t];
  count();
}
function say(text, kind = "") { $("status").className = kind; $("status").textContent = text; }

// ------------------------------------------------------------------ Lode's API

async function api(path, init = {}) {
  const { site, code } = await chrome.storage.local.get(["site", "code"]);
  let r;
  try {
    r = await fetch(new URL(path, site), { cache: "no-store", ...init, headers: { authorization: `Bearer ${code}`, ...(init.headers || {}) } });
  } catch { throw new Error(t.offline); }
  const body = await r.json().catch(() => ({}));
  if (r.status === 401) throw Object.assign(new Error(t.badCode), { stop: true });
  if (!r.ok) throw new Error(body.error || `${t.failed} (${r.status})`);
  return body;
}

function upload(blob, name, site, code, onProgress) {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("PUT", new URL(`/api/extension/upload?name=${encodeURIComponent(name)}`, site));
    x.setRequestHeader("authorization", `Bearer ${code}`);
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    x.onload = () => {
      let body = {};
      try { body = JSON.parse(x.responseText); } catch { /* not JSON */ }
      if (x.status < 300) resolve(body);
      else reject(Object.assign(new Error(x.status === 401 ? t.badCode : body.error || `${t.failed} (${x.status})`), { stop: x.status === 401 || x.status === 429 }));
    };
    x.onerror = () => reject(new Error(t.offline));
    x.send(blob);
  });
}

// ------------------------------------------------------------------ reading a recording

const KNOWN = /\.(mp4|m4v|mov|webm|mkv|mp3|m4a|aac|wav|ogg|opus)$/i;
const BY_TYPE = { "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov", "video/x-matroska": "mkv", "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/x-m4a": "m4a", "audio/aac": "aac", "audio/wav": "wav", "audio/x-wav": "wav", "audio/ogg": "ogg", "video/ogg": "ogg" };

const lastPart = (url) => { try { return decodeURIComponent(new URL(url).pathname.split("/").pop() || ""); } catch { return ""; } };

/** Where the file is. A Webex recording is asked for the way its own Download button does, and only if the professor allows it. */
async function locate(row) {
  if (!row.kind) return { url: row.url };
  let page = row.url;
  if (row.kind === "archive") {
    const r = await fetch(row.url, { credentials: "include" }).catch(() => { throw new Error(t.siteFailed); });
    page = r.url;
    r.body?.cancel();
  }
  const at = new URL(page), id = /\/recording\/(?:playback\/)?([0-9a-f]{32})/.exec(at.pathname)?.[1];
  if (!at.hostname.endsWith(".webex.com") || !id) throw new Error(t.signIn);
  const site = /\/sites\/([^/]+)/.exec(at.pathname)?.[1] || at.hostname.split(".")[0];
  const j = await fetch(`${at.origin}/webappng/api/v1/recordings/${id}/stream?siteurl=${site}`, { credentials: "include" }).then((r) => r.json()).catch(() => null);
  if (!j) throw new Error(t.signIn);
  if (j.preventDownload || j.enforcePreventDownload) throw new Error(t.blocked);
  const files = j.downloadRecordingInfo?.downloadInfo || {};
  const url = files.audioURL || files.mp4URL; // the sound is all Lode needs, and a fraction of the size
  if (!url || !new URL(url).hostname.endsWith(".webex.com")) throw new Error(t.signIn);
  return { url, ext: files.audioURL ? "mp3" : "mp4" };
}

/** The recording. Chrome keeps large files on disk, not in memory. */
async function read(row, onProgress) {
  let r;
  const { url, ext } = await locate(row);
  try { r = await fetch(url, { credentials: "include" }); } catch { throw new Error(t.siteFailed); }
  if (!r.ok || !r.body) throw new Error(`${t.siteFailed} (${r.status})`);
  const type = (r.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  const fromUrl = ext ? "" : [lastPart(r.url), lastPart(url)].find((n) => KNOWN.test(n));
  // A sign-in page or an error page answers 200 as well: never send that as a lecture.
  if (/^text\/|json|xml/.test(type) || !(ext || fromUrl || BY_TYPE[type])) { r.body.cancel(); throw new Error(t.notFile); }
  const total = Number(r.headers.get("content-length")) || 0;
  let got = 0;
  const counted = r.body.pipeThrough(new TransformStream({ transform(chunk, c) { got += chunk.length; onProgress(total ? got / total : null); c.enqueue(chunk); } }));
  const blob = await new Response(counted).blob().catch(() => { throw new Error(t.siteFailed); });
  return blob;
}

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Turns the recording into text here. What is done stays on the row, so trying again carries on from there. */
function hear(row, language, show) {
  if (row.language !== language) Object.assign(row, { language, text: "", at: 0, heard: false });
  if (row.heard) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const w = new Worker("/transcribe/worker.js", { type: "module" });
    const fail = (code) => { w.terminate(); reject(new Error(t.hearErrors[code] || t.hearErrors.failed)); };
    w.onerror = () => fail("failed");
    w.onmessage = ({ data: m }) => {
      if (m.type === "model") show(`${t.model}: ${Math.round(m.done * 100)}%`, m.done);
      else if (m.type === "text") {
        if (m.line) row.text += (row.text ? "\n" : "") + m.line;
        row.at = m.at;
        show(t.hearing(clock(m.at), clock(m.total)), m.total ? Math.min(1, m.at / m.total) : null);
      } else if (m.type === "error") fail(m.code);
      else if (row.text.length < 200) { row.language = ""; fail("empty"); }
      else { row.heard = true; w.terminate(); resolve(); }
    };
    show(t.model);
    w.postMessage({ file: row.blob, language, from: row.at });
  });
}

/** A date written in the recording's name: 2026-12-16, 20261216, 16/12/2026, 16-12-26. */
function dateIn(text) {
  const ymd = /(?<!\d)(20\d\d)[-_./ ]?(0[1-9]|1[0-2])[-_./ ]?(0[1-9]|[12]\d|3[01])(?!\d)/.exec(text);
  const dmy = /(?<!\d)(0?[1-9]|[12]\d|3[01])[-_./](0?[1-9]|1[0-2])[-_./](20\d\d|\d\d)(?!\d)/.exec(text);
  const [y, m, d] = ymd ? ymd.slice(1) : dmy ? [dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3], dmy[2], dmy[1]] : [];
  if (!y) return "";
  const iso = `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  const real = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(real.getTime()) && real.toISOString().startsWith(iso) && iso <= today() ? iso : "";
}
function today() { const n = new Date(); return new Date(n.getTime() - n.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }

// ------------------------------------------------------------------ the list

const chosen = () => rows.filter((r) => r.check.checked && r.state !== "sent");
function count() {
  const n = chosen().length;
  $("go").textContent = busy ? t.sending : t.send(n); $("go").disabled = busy || !n;
  const open = rows.filter((r) => r.state !== "sent");
  $("all").checked = open.length > 0 && n === open.length;
  $("all").disabled = busy || !open.length;
  $("allField").hidden = rows.length < 2;
}

function addRow({ url, text, kind = "", key = url, date: day = "", detail = "", minutes = 0 }) {
  if (rows.some((r) => r.key === key)) return;
  const file = kind ? "" : lastPart(url), name = text || file || url;
  const id = `r${rows.length}`;
  const check = make("input", { type: "checkbox", id, onchange: () => { validate(false); count(); } });
  const date = make("input", { type: "date", max: today(), value: (day <= today() && day) || dateIn(`${name} ${file}`), onchange: () => validate(false) });
  date.setAttribute("aria-label", `${t.date}: ${name}`);
  const note = make("p", { className: "note", id: `${id}n` }), extra = make("div", { className: "extra" });
  date.setAttribute("aria-describedby", note.id);
  const title = make("label", { htmlFor: id }, name);
  if (file && file !== name && KNOWN.test(file)) title.append(make("small", {}, file));
  const about = [detail !== name && detail, minutes && `${minutes} min`].filter(Boolean).join(" · ");
  if (about) title.append(make("small", {}, about));
  const slides = make("div", { className: "slides" });
  const item = make("li", {}, check, title, date, note, extra, slides);
  rows.push({ slides, url, kind, key, name, minutes, item, check, date, note, extra, state: "" });
  $("list").append(item);
  offerSlides(rows.at(-1));
}
function note(row, text, kind = "") { row.note.className = `note ${kind}`; row.note.textContent = text; }

/** A day that already has a lecture: ask whether this one joins it or replaces it. */
function validate(strict) {
  let ok = true;
  const before = courses.find((c) => c.id === Number($("course").value))?.lectures || [];
  const seen = new Set();
  for (const row of rows) {
    if (row.state === "sent") { seen.add(row.date.value); continue; }
    if (!row.check.checked) { row.extra.replaceChildren(); note(row, ""); continue; }
    let problem = "", hint = "";
    const taken = before.filter((l) => l.date === row.date.value), choice = `${$("course").value} ${row.date.value} ${taken.map((l) => l.id)}`;
    if (!row.date.value || row.date.value > today()) problem = strict ? t.needDate : "";
    else if (taken.length) hint = t.taken;
    else if (seen.has(row.date.value)) hint = t.sameDate;
    if (!row.date.value && strict) ok = false;
    row.second = seen.has(row.date.value);
    if (!taken.length) row.extra.replaceChildren();
    else if (row.choice !== choice || !row.extra.firstChild) {
      const pick = make("select", {}, new Option(t.addSecond, "add"), ...taken.map((l) => new Option(t.replace(l.name), l.id)));
      pick.setAttribute("aria-label", t.taken);
      row.extra.replaceChildren(pick);
    }
    row.choice = choice;
    if (problem) ok = false;
    if (row.date.value) seen.add(row.date.value);
    note(row, problem || hint, problem ? "error" : "");
  }
  return ok;
}

/** Looks at the page. A quiet look, made on a timer, changes nothing unless it finds something new. */
async function scan(quiet = false) {
  if (busy) return;
  let results;
  try {
    results = await chrome.scripting.executeScript({ target: { tabId: sourceTab, allFrames: true }, func: findMedia });
  } catch { return quiet ? undefined : say(t.pressIcon); }
  if (busy) return;
  const pages = results.map((r) => r.result).filter(Boolean);
  const before = rows.length;
  pages.flatMap((p) => p.media).forEach(addRow);
  if (rows.length === 1) rows[0].check.checked = true;

  // Players from another site stay closed to the extension until the student allows that site.
  const hosts = [...new Set(pages.flatMap((p) => p.frames).map((s) => new URL(s).origin))];
  const closed = [];
  for (const o of hosts) if (!(await chrome.permissions.contains({ origins: [`${o}/*`] }))) closed.push(o);
  if (busy) return;
  const asked = closed.join(" ");
  if (quiet && rows.length === before && asked === $("players").dataset.asked) return;
  $("players").dataset.asked = asked;
  $("players").replaceChildren(...closed.map((o) => make("p", { className: "player" }, t.player(new URL(o).host), make("button", {
    type: "button", className: "link", textContent: t.look,
    onclick: async () => { if (await chrome.permissions.request({ origins: [`${o}/*`] }).catch(() => false)) scan(); else say(t.noPermission, "error"); },
  }))));

  $("found").hidden = !rows.length;
  const total = Math.max(0, ...pages.map((p) => p.total));
  $("more").textContent = total > pages.reduce((a, p) => a + p.media.filter((m) => m.kind === "archive").length, 0) ? t.more(total) : "";
  if (pages.some((p) => p.blocked)) say(t.blocked, "error");
  else if (pages.some((p) => p.streamed) && rows.length === before) {
    const p = pages.find((x) => x.streamed);
    say(`${t.streamed} ${pages.some((x) => x.download) ? t.hasDownload : t.noDownload}`, "error");
    $("status").append(make("small", {}, `${p.host} · ${p.kind}`));
  }
  else if (!rows.length && !closed.length && !page && $("every").hidden) say(t.none, "error");
  else if (rows.length > before || !page?.parts || page.parts.length) say("");
  validate(false);
  count();
}

/** The language of the chosen course, unless the student picks another. */
function spoken() { $("lang").value = courses.find((c) => c.id === Number($("course").value))?.spoken || "it"; }

async function showSend(me) {
  t = TEXT[me.locale] || t;
  courses = me.courses;
  $("connect").hidden = true;
  $("send").hidden = $("disconnect").hidden = $("again").hidden = false;
  $("found").hidden = true;
  label();
  listCourses();
  await look();
}

/** A press on the icon: look at that page, adding what it has to the list. */
async function look() {
  const { look: asked } = await chrome.storage.session.get("look");
  if (!asked) return say(t.pressIcon);
  sourceTab = asked.tab;
  const title = ((await chrome.tabs.get(sourceTab).catch(() => null))?.title || "").toLowerCase();
  const guess = courses.find((c) => title.includes(c.code.toLowerCase()) || title.includes(c.title.toLowerCase()));
  if (guess && !rows.length) $("course").value = guess.id;
  spoken();
  const tabRead = sourceTab;
  await readPage();
  if (tabRead !== sourceTab) return;
  if (page?.events || page?.every) return;
  if (!courses.length && !page) return say(t.noCourses, "error");
  await scan();
  timers.forEach(clearTimeout);
  timers = [1500, 4000, 8000].map((ms) => setTimeout(() => scan(true), ms)); // players often load after the page
}

// ------------------------------------------------------------------ sending

async function sendRow(row, courseId) {
  const bar = make("progress", { max: 1 });
  const show = (text, part) => { note(row, text); if (part == null) bar.removeAttribute("value"); else bar.value = part; row.note.append(bar); };
  const pick = row.extra.querySelector("select")?.value;
  const sameDay = pick && pick !== "add" ? Number(pick) : pick || (row.second ? "add" : undefined);
  const lecture = { courseId, date: row.date.value, sameDay, slides: [...row.slides.querySelectorAll("input:checked")].map((x) => x.value) };
  const queue = (more) => api("/api/extension/queue", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...lecture, ...more }) });
  await queue({ check: true }); // a quarter of an hour of work comes next: everything else must be right first
  if (!row.heard) {
    show(t.downloading);
    row.blob ||= await read(row, (p) => show(t.downloading, p));
    await hear(row, $("lang").value, show);
  }
  show(t.uploading);
  const queued = await queue({ transcript: row.text });
  row.blob = null;
  row.state = "sent";
  row.check.checked = false;
  row.check.disabled = row.date.disabled = true;
  row.extra.replaceChildren();
  note(row, `${t.done} `, "ok");
  row.note.append(make("a", { href: queued.url, target: "_blank", textContent: t.open }));
}

$("send").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (busy) return;
  if (!Number($("course").value)) return say(t.bringFirst, "error");
  if (!validate(true)) { document.querySelector(".note.error")?.closest("li").querySelector("input[type=date]").focus(); return; }
  const todo = chosen().sort((a, b) => a.date.value.localeCompare(b.date.value)); // oldest first: notes build on earlier lectures
  // Ask for the recordings' sites first, while the click still counts as the student's own.
  const origins = [...new Set(todo.flatMap((r) => [...(r.kind === "webex" ? [] : [`${new URL(r.url).origin}/*`]), ...(r.kind ? ["https://*.webex.com/*"] : [])]))];
  if (!(await chrome.permissions.request({ origins }).catch(() => false))) return say(t.noPermission, "error");
  busy = true;
  const locked = [$("course"), $("lang"), $("bring"), $("disconnect"), $("again"), $("clear"), ...rows.flatMap((r) => [r.check, r.date])].filter((x) => !x.disabled);
  locked.forEach((x) => (x.disabled = true));
  say("");
  todo.forEach((r) => note(r, t.waiting));
  count();
  const { site } = await chrome.storage.local.get("site");
  const courseId = Number($("course").value);
  let ok = 0;
  for (const row of todo) {
    try { await sendRow(row, courseId); ok++; }
    catch (err) { note(row, err.message, "error"); }
  }
  busy = false;
  locked.forEach((x) => (x.disabled = false));
  rows.filter((r) => r.state === "sent").forEach((r) => (r.check.disabled = r.date.disabled = true));
  count();
  say(t.summary(ok, todo.length), ok === todo.length ? "ok" : "error");
  const me = await api("/api/extension/me").catch(() => null);
  if (me) refresh(me);
});
$("course").addEventListener("change", () => { spoken(); rows.forEach(offerSlides); showNew(); validate(false); });
$("again").addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (tab && tab.id !== own) sourceTab = tab.id;
  await readPage();
  if (!page?.events) scan();
});
$("all").addEventListener("change", (e) => { for (const r of rows) if (r.state !== "sent") r.check.checked = e.target.checked; validate(false); count(); });
$("clear").addEventListener("click", () => { rows.length = 0; $("list").replaceChildren(); $("found").hidden = true; say(t.pressIcon); });

// The panel stays while the student moves around; it reads a new page only when they press the icon.
let own = 0;
const moved = (id) => {
  timers.forEach(clearTimeout);
  if (!busy && id !== own && !$("send").hidden) say(t.pressIcon);
};
chrome.tabs.getCurrent().then((tab) => (own = tab?.id ?? 0));
chrome.tabs.onActivated.addListener(({ tabId }) => { if (tabId !== sourceTab) moved(tabId); });
chrome.tabs.onUpdated.addListener((id, change) => { if (id === sourceTab && change.status === "loading") moved(id); });
chrome.storage.session.onChanged.addListener((c) => { if (c.look && !busy && !$("send").hidden) look(); });
addEventListener("beforeunload", (e) => { if (busy) e.preventDefault(); });

// ------------------------------------------------------------------ connecting

$("connect").addEventListener("submit", async (e) => {
  e.preventDefault();
  const site = $("site").value.replace(/\/+$/, ""), code = $("code").value.trim();
  if (new URL(site).hostname !== "localhost") {
    const ok = await chrome.permissions.request({ origins: [`${new URL(site).origin}/*`] }).catch(() => false);
    if (!ok) return say(t.noPermission, "error");
  }
  await chrome.storage.local.set({ site, code });
  say("");
  try { await showSend(await api("/api/extension/me")); } catch (err) { say(err.message, "error"); }
});
$("disconnect").addEventListener("click", async () => {
  await chrome.storage.local.remove("code");
  $("send").hidden = $("disconnect").hidden = $("again").hidden = true;
  $("connect").hidden = false;
  say("");
});

addEventListener("DOMContentLoaded", async () => { // once page.js is loaded too
  $("found").hidden = true;
  label();
  const { site, code } = await chrome.storage.local.get(["site", "code"]);
  if (site) $("site").value = site;
  if (!code) { $("connect").hidden = false; return; }
  try { await showSend(await api("/api/extension/me")); }
  catch (err) { $("connect").hidden = false; say(err.message, "error"); }
});

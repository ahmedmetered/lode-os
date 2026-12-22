// The panel's part for whole pages: a course's material and announcements, and the student's agenda.
// Shares t, courses, busy, sourceTab, $, say, make, api and upload with send.js.
"use strict";

let page = null; // what readCourse or readAgenda found on the page last read
const PDF_MAX = 24 * 1024 * 1024;
const PAPERS = /(?<!\p{L})(exams?|examinations?|esam[ei]|appell[oi]|written tests?|past papers?|temi d['’]esame|tde|prov[ae] scritt[ae])(?!\p{L})/iu;
const SMALL = /^(and|of|the|for|in|on|to|with|a|an|e|ed|di|del|della|dei|delle|degli|dell|per|con|la|il|le|i|gli)$/;

const words = (s) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
const titled = (s) => { const w = s.toLowerCase().split(" "); return w.map((x, i) => (i && i < w.length - 1 && SMALL.test(x) ? x : x.replace(/\p{L}/u, (c) => c.toUpperCase()))).join(" "); };
const acronym = (s) => words(s).filter((w, i, all) => i === all.length - 1 || !SMALL.test(w)).map((w) => (/^\d+$/.test(w) ? w : w[0])).join("").normalize("NFD").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
/** The Monday lessons usually start: mid-September or late February. Only a first guess. */
function semesterStart() {
  const n = new Date(), spring = n.getMonth() >= 1 && n.getMonth() <= 6;
  const d = spring ? new Date(n.getFullYear(), 1, 18) : new Date(n.getFullYear() - (n.getMonth() < 1 ? 1 : 0), 8, 10);
  while (d.getDay() !== 1) d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
/** The Lode course a university title means: the same words, or all of one title inside the other. */
function sameCourse(title) {
  const a = words(title);
  return courses.find((c) => words(c.title).join(" ") === a.join(" ")) || courses.find((c) => {
    const b = words(c.title), [short, long] = b.length < a.length ? [b, a] : [a, b];
    return short.length > 1 && short.every((w) => long.includes(w));
  });
}

function listCourses(pick) {
  const keep = pick ?? $("course").value;
  $("course").replaceChildren(...courses.map((c) => new Option(`${c.code} · ${c.title}`, c.id)));
  if (page?.source && !courses.some((c) => c.source === page.source)) $("course").append(new Option(t.newCourse, "new"));
  if ([...$("course").options].some((o) => o.value === String(keep))) $("course").value = keep;
  $("courseField").hidden = !$("course").options.length || Boolean(page?.events || page?.every);
}
function showNew() { $("newCourse").hidden = $("course").value !== "new" || Boolean(page?.events || page?.every); }
function refresh(me) {
  courses = me.courses;
  listCourses();
  rows.forEach(offerSlides);
  validate(false);
}
/** Lode's courses that came from this site. */
const linked = (host) => courses.filter((c) => host && c.source?.startsWith(`${host}/`));
const run = async (func, args = []) => (await chrome.scripting.executeScript({ target: { tabId: sourceTab }, func, args }).catch(() => null))?.[0]?.result ?? null;

/** Reads the page under the panel. Anything that isn't a course or the agenda leaves `page` empty. */
async function readPage() {
  if (busy) return;
  page = null;
  $("material").hidden = $("agenda").hidden = $("newCourse").hidden = $("every").hidden = true;
  say(t.reading);
  const tab = sourceTab, known = courses.flatMap((c) => c.have);
  let found = await run(readAgenda);
  if (found?.closed) { // another page of the agenda app: open the calendar itself
    say(t.openAgenda);
    const at = new URL((await chrome.tabs.get(tab)).url);
    timers.forEach(clearTimeout);
    await chrome.tabs.update(tab, { url: `${at.origin}/agenda/app/agenda` });
    for (let i = 0; i < 15 && (!found || found.closed); i++) { await new Promise((r) => setTimeout(r, 1000)); found = await run(readAgenda); }
  }
  if (!found) found = await run(findCourse, [known]);
  if (tab !== sourceTab) return;
  say("");
  if (found?.closed || found?.failed) { page = { events: [] }; return say(t.agendaFailed, "error"); }
  page = found;
  if (page?.events) return showAgenda();
  if (page) showMaterial();
  else listCourses();
  const host = await run(() => location.hostname), all = linked(host).length;
  if (tab !== sourceTab || all < (page ? 2 : 1)) return;
  $("every").hidden = false;
  $("checkAll").textContent = t.checkAll(all);
}

// ------------------------------------------------------------------ a course

const tick = (id, label, detail, more = []) => {
  const check = make("input", { type: "checkbox", id, checked: true });
  const name = make("label", { htmlFor: id }, label);
  if (detail) name.append(make("small", {}, detail));
  return { check, item: make("li", {}, check, name, ...more) };
};

function showMaterial() {
  const match = courses.find((c) => c.source === page.source) || sameCourse(page.title);
  listCourses(match?.id ?? "new");
  $("newTitle").value = titled(page.title);
  $("newCode").value = acronym(page.title);
  $("newStart").value = semesterStart();
  showNew();
  page.parts = partsOf(page);
  $("parts").replaceChildren(...page.parts.map((p) => p.item));
  $("legend").textContent = t.material;
  const kinds = Object.entries(page.others).map(([ext, n]) => `${n} ${ext}`).join(", ");
  $("others").textContent = `${kinds ? t.others(kinds) : ""}${page.missed ? t.missed(page.missed) : ""}`.trim();
  $("archive").hidden = !page.archive;
  $("material").hidden = false;
  countParts();
  if (!page.parts.length) say(t.upToDate, "ok");
}
/** Files go together by their top folder, except past exams kept in a folder inside it. */
function groupOf(folder) {
  const path = folder.split(" / "), exams = path.findIndex((x) => PAPERS.test(x));
  return path.slice(0, exams + 1 || 1).join(" / ");
}
/** What is new in a course, as lines to tick. */
function partsOf(found, id = "") {
  const list = [];
  const add = (part) => { part.check.addEventListener("change", countParts); list.push(part); };
  const groups = new Map();
  for (const f of found.files.filter((x) => x.isNew)) { const g = groupOf(f.folder); groups.set(g, [...(groups.get(g) || []), f]); }
  for (const [name, files] of groups) {
    const kind = make("select", {}, new Option(t.asSlides, "slides"), new Option(t.asPapers, "paper"));
    kind.value = PAPERS.test(name) ? "paper" : "slides";
    kind.setAttribute("aria-label", t.goesTo(name || t.loose));
    add({ ...tick(`p${id}-${list.length}`, name || t.loose, t.files(files.length), [kind]), files, kind });
  }
  if (found.announcements.length) add({ ...tick(`news${id}`, t.news(found.announcements.length), t.newsHint), announcements: found.announcements });
  const known = new Set(courses.flatMap((c) => c.have));
  const due = found.deadlines.filter((d) => !known.has(`${d.key} ${d.date} ${d.time}`)); // a due date that moved comes up again
  if (due.length) add({ ...tick(`due${id}`, t.due(due.length), due.slice(0, 3).map((d) => `${d.title} · ${day(d.date)}`).join("\n")), deadlines: due });
  return list;
}
const day = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString(document.documentElement.lang, { day: "numeric", month: "short", year: "numeric" });
const isNew = () => !page?.every && $("course").value === "new";
function countParts() {
  $("bring").textContent = t.bring;
  $("bring").hidden = !page?.parts?.length && !isNew();
  $("bring").disabled = busy || (!page?.parts?.some((p) => p.check.checked) && !isNew());
}

// ------------------------------------------------------------------ every course at once

$("checkAll").addEventListener("click", async () => {
  if (busy) return;
  const tab = sourceTab, todo = linked(await run(() => location.hostname)), every = [], failed = [];
  busy = true;
  timers.forEach(clearTimeout);
  const locked = [...document.querySelectorAll("#send input, #send select, #send button, #again, #disconnect")].filter((x) => !x.disabled);
  locked.forEach((x) => (x.disabled = true));
  say("");
  for (const [i, c] of todo.entries()) {
    $("checkAll").textContent = t.checking(i + 1, todo.length, c.code);
    const found = await run(findCourse, [c.have, c.source.split("/").pop()]);
    if (found) every.push({ found, courseId: c.id }); else failed.push(c.code);
  }
  busy = false;
  locked.forEach((x) => (x.disabled = false));
  $("checkAll").textContent = t.checkAll(todo.length);
  if (tab !== sourceTab) return;
  page = { every, failed };
  $("found").hidden = true;
  showEvery();
});

function showEvery() {
  listCourses();
  showNew();
  page.parts = [];
  const items = [];
  for (const job of page.every) {
    job.parts = partsOf(job.found, `c${job.courseId}`);
    if (!job.parts.length) continue;
    items.push(make("li", { className: "group" }, make("strong", {}, courses.find((c) => c.id === job.courseId)?.title || job.found.title)), ...job.parts.map((p) => p.item));
    page.parts.push(...job.parts);
  }
  $("legend").textContent = t.fromAll;
  $("parts").replaceChildren(...items);
  const missed = page.every.reduce((a, j) => a + j.found.missed, 0);
  $("others").textContent = `${page.failed.length ? t.notRead(page.failed.join(", ")) : ""}${missed ? t.missed(missed) : ""}`.trim();
  $("archive").hidden = true;
  $("material").hidden = !page.parts.length && !$("others").textContent;
  countParts();
  if (!page.parts.length && page.every.length) say(t.allUpToDate(page.every.length), "ok");
}

// ------------------------------------------------------------------ bringing

async function bringFile(f, kind, courseId, site, code) {
  const r = await fetch(f.url, { credentials: "include" });
  const blob = r.ok ? await r.blob() : null;
  // A sign-in page answers 200 as well: only a real PDF goes to Lode.
  if (!blob || blob.size > PDF_MAX || !(await blob.slice(0, 1024).text()).includes("%PDF")) throw new Error(t.notPdf);
  const { path } = await upload(blob, f.name, site, code, () => {});
  await post("/api/extension/import", { courseId, files: [{ key: f.key, name: f.name, folder: f.folder, kind, path }] });
  f.isNew = false;
}
const post = (path, body) => api(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

$("bring").addEventListener("click", async () => {
  if (busy || !page?.parts) return;
  const now = page, ticked = (parts) => parts.filter((p) => p.check.checked);
  const jobs = now.every ? now.every.map((j) => ({ ...j, parts: ticked(j.parts) })).filter((j) => j.parts.length)
    : [{ found: now, courseId: Number($("course").value), parts: ticked(now.parts) }];
  for (const j of jobs) j.files = j.parts.flatMap((p) => (p.files || []).map((f) => ({ f, kind: p.kind.value })));
  const files = jobs.flatMap((j) => j.files);
  // Ask for the course site first, while the click still counts as the student's own.
  if (files.length && !(await chrome.permissions.request({ origins: [...new Set(files.map(({ f }) => `${new URL(f.url).origin}/*`))] }).catch(() => false))) return say(t.noPermission, "error");
  busy = true;
  const locked = [...document.querySelectorAll("#send input, #send select, #send button, #again, #disconnect")].filter((x) => !x.disabled);
  locked.forEach((x) => (x.disabled = true));
  let failed = 0, stopped = "", done = 0;
  const { site, code } = await chrome.storage.local.get(["site", "code"]);
  const progress = () => { $("bring").textContent = t.bringing(done, files.length); };
  progress();
  say("");
  for (const job of jobs) {
    if (stopped) break;
    try {
      const { found, parts } = job;
      if (!job.courseId) job.courseId = (await post("/api/extension/course", { title: $("newTitle").value, code: $("newCode").value, start: $("newStart").value, professor: titled(found.professor), source: found.source })).id;
      await post("/api/extension/import", { courseId: job.courseId, source: found.source, announcements: parts.flatMap((p) => p.announcements || []), deadlines: parts.flatMap((p) => p.deadlines || []) });
      // Past exams one by one, oldest first: practice questions follow the latest ones added.
      const age = ({ f }) => dateIn(f.name) || /20\d\d/.exec(f.folder)?.[0] || "";
      const lanes = [job.files.filter((x) => x.kind === "paper").sort((a, b) => age(a).localeCompare(age(b)))];
      const slides = job.files.filter((x) => x.kind !== "paper");
      for (let i = 0; i < 3; i++) lanes.push(slides.filter((_, n) => n % 3 === i));
      await Promise.all(lanes.map(async (lane) => {
        for (const { f, kind } of lane) {
          if (stopped) return;
          try { await bringFile(f, kind, job.courseId, site, code); } catch (e) { failed++; if (e.stop) stopped = e.message; }
          done++;
          progress();
        }
      }));
    } catch (e) { stopped = e.message; }
  }
  busy = false;
  locked.forEach((x) => (x.disabled = false));
  const me = await api("/api/extension/me").catch(() => null);
  if (me) refresh(me);
  if (page !== now) return;
  // Show only what is still to bring.
  for (const { found, courseId } of now.every || jobs) {
    const have = new Set(courses.find((c) => c.id === courseId)?.have);
    found.files.forEach((f) => { if (have.has(f.key)) f.isNew = false; });
    found.announcements = found.announcements.filter((a) => !have.has(a.key));
  }
  const courseId = jobs[0]?.courseId;
  if (now.every) showEvery();
  else if (courses.some((c) => c.id === courseId)) {
    listCourses(courseId);
    showMaterial();
    $("course").value = courseId;
    showNew();
    countParts();
  }
  if (stopped) return say(stopped, "error");
  say(failed ? t.someFailed(failed) : now.every ? t.broughtAll(jobs.length) : `${t.brought} `, failed ? "error" : "ok");
  if (!failed) $("status").append(make("a", { href: now.every ? `${site}/courses` : `${site}/courses/${courseId}`, target: "_blank", textContent: t.open }));
});
$("archive").addEventListener("click", () => { if (page?.archive) chrome.tabs.update(sourceTab, { url: page.archive }); });
$("course").addEventListener("change", () => { if (page?.parts) countParts(); });

// ------------------------------------------------------------------ the agenda

const enrolled = (e) => !/^(non|not)/i.test(e.detail);
const examOf = (e) => ({ courseId: e.c.id, title: `${t.exam} ${e.c.title}`, date: e.date, time: e.start, enrolled: enrolled(e) });
function showAgenda() {
  listCourses();
  const lessons = new Map(), exams = [], changed = [], missing = new Set();
  for (const e of page.events) {
    const c = sameCourse(e.title), exam = /iscritt|enrol|registered/i.test(e.detail);
    if (!c) { missing.add(titled(e.title)); continue; }
    if (exam) {
      if (e.date < today()) continue;
      if (!c.exams.includes(e.date)) exams.push({ ...e, c });
      else if (c.enrolled?.[e.date] !== enrolled(e)) changed.push({ ...e, c });
      continue;
    }
    const weekday = ((new Date(`${e.date}T12:00:00`).getDay() + 6) % 7) + 1, key = `${c.id}|${weekday}|${e.start}`;
    const had = lessons.get(key);
    if (!c.slots.includes(`${weekday}|${e.start}`)) lessons.set(key, { courseId: c.id, weekday, start: e.start, end: e.end, room: e.detail, c, count: (had?.count || 0) + 1 });
  }
  page.parts = [];
  const list = [], perCourse = new Map();
  // A lesson that appears once is a one-off, not part of the weekly timetable.
  for (const l of lessons.values()) if (l.count > 1) perCourse.set(l.c, [...(perCourse.get(l.c) || []), l]);
  const add = (part) => { page.parts.push(part); part.check.addEventListener("change", countDates); list.push(part.item); };
  const weekdayName = (n) => new Date(2024, 0, n).toLocaleDateString(document.documentElement.lang, { weekday: "short" });
  for (const [c, ls] of perCourse) add({ ...tick(`l${c.id}`, c.title, `${t.lessons(ls.length)}: ${ls.sort((a, b) => a.weekday - b.weekday).map((l) => `${weekdayName(l.weekday)} ${l.start} ${l.room}`).join(", ")}`), lessons: ls.map(({ c: _, count: __, ...l }) => l) });
  const first = new Set(courses.filter((c) => c.exams.some((d) => d >= today())).map((c) => c.id));
  if (changed.length) add({ ...tick("enrolment", t.enrolment(changed.length), changed.map((e) => `${e.c.title}, ${day(e.date)} · ${enrolled(e) ? t.enrolled : t.notEnrolled}`).join("\n")), exam: changed.map(examOf) });
  exams.sort((a, b) => a.date.localeCompare(b.date)).forEach((e, i) => {
    const part = { ...tick(`e${i}`, `${t.exam} · ${e.c.title}`, `${day(e.date)}, ${e.start} · ${enrolled(e) ? t.enrolled : t.notEnrolled}`), exam: examOf(e) };
    // One date per course: the one they are enrolled in, or else the first.
    part.check.checked = !first.has(e.c.id) && (enrolled(e) || !exams.some((x) => x.c === e.c && enrolled(x)));
    if (part.check.checked) first.add(e.c.id);
    add(part);
  });
  $("dates").replaceChildren(...list);
  $("sittings").hidden = !exams.length;
  $("missing").textContent = missing.size ? t.missing([...missing].join(", ")) : "";
  $("agenda").hidden = false;
  $("found").hidden = true;
  countDates();
  if (!page.events.length) return say(t.agendaEmpty, "error");
  if (!list.length) say(t.agendaNone, "ok");
}
function countDates() {
  $("add").textContent = t.add;
  $("add").hidden = !page?.parts?.length;
  $("add").disabled = busy || !page?.parts?.some((p) => p.check.checked);
}
$("add").addEventListener("click", async () => {
  if (busy || !page?.events) return;
  const parts = page.parts.filter((p) => p.check.checked);
  busy = true;
  countDates();
  try {
    const r = await post("/api/extension/import", { lessons: parts.flatMap((p) => p.lessons || []), exams: parts.flatMap((p) => p.exam || []) });
    busy = false;
    refresh(await api("/api/extension/me"));
    showAgenda();
    say(t.agendaDone(r.slots, r.exams, r.enrolment || 0), "ok");
  } catch (e) { busy = false; countDates(); say(e.message, "error"); }
});

// ------------------------------------------------------------------ slides for a recording

/** The course's PDFs, those whose name is closest to the recording's topic first. Nothing is ticked for the student. */
function offerSlides(row) {
  const files = courses.find((c) => c.id === Number($("course").value))?.materials || [];
  if (row.state === "sent" || !files.length) return row.slides.replaceChildren();
  const topic = new Set(words(row.name).filter((w) => w.length > 3));
  const near = (f) => words(f.name).filter((w) => topic.has(w)).length;
  const title = make("summary", {}, t.slidesFor(0));
  const box = make("div", { className: "choices" }, ...[...files].sort((a, b) => near(b) - near(a) || a.folder.localeCompare(b.folder) || a.name.localeCompare(b.name)).map((f) => make("label", {}, make("input", { type: "checkbox", value: f.path }), f.name.replace(/\.pdf$/i, ""))));
  box.addEventListener("change", (e) => {
    const n = box.querySelectorAll("input:checked").length;
    if (n > 10) { e.target.checked = false; return; }
    title.textContent = t.slidesFor(n);
  });
  row.slides.replaceChildren(make("details", {}, title, box));
}

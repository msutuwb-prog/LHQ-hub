// LHQ Hub server, part: lists (split from netlify/functions/hub.mjs; see that file for the storage notes)
/* eslint-disable */
import { getStore } from "@netlify/blobs";
import crypto from "node:crypto";
import webpush from "web-push";
import * as A from "../auth.mjs";
import { pgStore, moveFromBlobs as copyBlobs, copyToBlobs } from "../pgstore.mjs";
import { one, q, tx, newId } from "../db.mjs";
import vm from "node:vm";
import zlib from "node:zlib";
import fs from "node:fs";
import path from "node:path";
import { AsyncLocalStorage } from "node:async_hooks";
import { fileURLToPath } from "node:url";
import { can, dbMode, envGet, fail, inSbx, isDirector, json, staff, store } from "./core.mjs";
import { act, dayL, mwToday } from "./people.mjs";
import { idsOfStaff, peopleWhere, pushSafe } from "./push.mjs";
import { isTutor, nk, writeKv } from "./data.mjs";

/* ===== Today lists: jobs people add for themselves, and jobs the Director or an admin gives someone (lhq_jobs, endpoint only) =====
   A job: {id, what, by, byN, to, toN, d (first day), tm (by a time, optional), rep: '' | day | wkday | week | month, done: {date: at} for repeats, doneAt/doneD for one-offs, del} */
export const JOB_REP = ["", "day", "wkday", "week", "month"];
export const jobDue = (j, d) => {   // does a job fall on day d? (one-offs: their day or any later day until done)
  if (!j || j.del || !j.d || d < j.d) return false;
  if (!j.rep) return !j.doneD || j.doneD === d;
  const [y, m, dd] = d.split("-").map(Number), wd = new Date(Date.UTC(y, m - 1, dd)).getUTCDay();
  if (j.rep === "day") return true;
  if (j.rep === "wkday") return wd >= 1 && wd <= 5;
  if (j.rep === "week") { const [y0, m0, d0] = j.d.split("-").map(Number); return new Date(Date.UTC(y0, m0 - 1, d0)).getUTCDay() === wd; }
  if (j.rep === "month") return +j.d.slice(8) === dd || (+j.d.slice(8) > 28 && dd === new Date(Date.UTC(y, m, 0)).getUTCDate() && +j.d.slice(8) > dd);
  return false;
};
export const jobDone = (j, d) => j.rep ? !!(j.done || {})[d] : !!j.doneD;
export const mayGive = p => staff(p);
export async function jobsGet(req, me) {
  const d = mwToday(), J = (((await store().get("kv/lhq_jobs", { type: "json" })) || {}).items) || {};
  const all = Object.values(J).filter(j => j && !j.del);
  const mine = all.filter(j => j.to === me.id), gave = all.filter(j => j.by === me.id && j.to !== me.id && (jobDue(j, d) || (j.doneD && j.doneD >= addDaysIso(d, -1))));
  const out = { d, mine, gave };
  if (staff(me)) {   // Team today: each person's own and given jobs for today, counted (what a person's own jobs say stays theirs)
    const P = await peopleWhere(p => staff(p) || isTutor(p));
    out.team = P.filter(p => p.id !== me.id).map(p => { const L = all.filter(j => j.to === p.id && jobDue(j, d));
      return { id: p.id, name: p.name, role: p.role, tutor: !!p.tutor, perms: p.perms || [], n: L.length, done: L.filter(j => jobDone(j, d)).length, late: L.filter(j => !j.rep && j.d < d && !j.doneD).length }; });
    out.people = P.map(p => ({ id: p.id, name: p.name, role: p.role, tutor: !!p.tutor }));
  }
  return json(out);
}
export async function jobsPost(req, me) {
  const b = await req.json().catch(() => ({})), now = Date.now(), d = mwToday();
  if (b.action === "add" || b.action === "edit") {
    if (me.role === "parent") return fail("Parents see LHQ's jobs only.", 403);
    const what = String(b.what || "").trim().slice(0, 140); if (!what) return fail("Say what the job is.");
    const day = /^\d{4}-\d{2}-\d{2}$/.test(b.d || "") ? b.d : d, rep = JOB_REP.includes(b.rep) ? b.rep : "", tm = /^\d{2}:\d{2}$/.test(b.tm || "") ? b.tm : "";
    let to = me;
    if (b.to && b.to !== me.id) { if (!mayGive(me)) return fail("Only the Director and admins can give jobs to others.", 403);
      to = (await peopleWhere(p => p.id === b.to && (staff(p) || isTutor(p))))[0]; if (!to) return fail("That person isn't on LHQ's staff or tutors."); }
    let id = b.id, prev = null;
    const v = await writeKv("lhq_jobs", old => { const o = Object.assign({ items: {} }, old); o.items = Object.assign({}, o.items);
      if (b.action === "edit") { prev = o.items[id]; if (!prev || prev.del || (prev.by !== me.id && !isDirector(me))) { prev = null; return o; }
        o.items[id] = Object.assign({}, prev, { what, d: day, rep, tm, to: to.id, toN: to.name, upd: now }); }
      else { id = "j" + crypto.randomBytes(6).toString("hex"); o.items[id] = { id, what, by: me.id, byN: me.name, to: to.id, toN: to.name, d: day, rep, tm, at: now, done: {} }; }
      return o; });
    if (b.action === "edit" && !prev) return fail("You can only change jobs you added.", 403);
    if (to.id !== me.id && b.action === "add") { await pushSafe([to.id], "job", { title: `New job from ${me.name.split(" ")[0]}`, body: what + (day > d ? ` · ${dayL(day)}` : ""), url: isTutor(to) && !staff(to) ? "/#teach" : "/#home" });
      await act(me, "people", "job.give", `${me.name} gave ${to.name} a job: ${what}`, "job", id); }
    return json({ ok: true, id, item: v.items[id] });
  }
  if (b.action === "tick" || b.action === "untick" || b.action === "del") {
    let j = null, bad = "";
    await writeKv("lhq_jobs", old => { const o = Object.assign({ items: {} }, old); o.items = Object.assign({}, o.items); const x = o.items[b.id];
      if (!x || x.del) { bad = "That job isn't there any more."; return o; }
      if (b.action === "del" ? (x.by !== me.id && !isDirector(me)) : (x.to !== me.id)) { bad = b.action === "del" ? "Only the person who added it can remove it." : "Only the person it's for can tick it."; return o; }
      const day = /^\d{4}-\d{2}-\d{2}$/.test(b.d || "") ? b.d : d;
      j = Object.assign({}, x);
      if (b.action === "del") j.del = now;
      else if (j.rep) { j.done = Object.assign({}, j.done); if (b.action === "tick") j.done[day] = now; else delete j.done[day]; }
      else if (b.action === "tick") { j.doneD = day; j.doneAt = now; } else { delete j.doneD; delete j.doneAt; }
      o.items[b.id] = j; return o; });
    if (bad) return fail(bad, 403);
    if (b.action === "tick" && j.by !== me.id) await pushSafe([j.by], "job", { title: `${me.name.split(" ")[0]} ticked a job`, body: j.what, url: "/#team" });
    return json({ ok: true, item: j });
  }
  return fail("Unknown action.");
}
export const addDaysIso = (s, n) => { const [y, m, dd] = s.split("-").map(Number); const t = new Date(Date.UTC(y, m - 1, dd + n)); return t.toISOString().slice(0, 10); };

/* ===== Calendar entries (lhq_cal, endpoint only): meetings, leave, work, personal, reminders =====
   {id, by, byN, role, kind, t, d, d2, all, s, e, vis: me | lhq | inv, inv: [ids], na, leave: {st: wait | ok | no, by, at, note}, at}
   The owner and invited people see an entry in full; the Director and admins see LHQ entries in full and the rest as "Busy". Leave always shows to LHQ. */
export const CAL_KINDS = ["meet", "leave", "work", "personal", "rem"];
export const calSees = (me, x) => x.by === me.id || (x.inv || []).includes(me.id) || (staff(me) && (x.vis === "lhq" || x.kind === "leave"));
export const calBusy = x => ({ id: x.id, by: x.by, byN: x.byN, role: x.role, busy: true, d: x.d, d2: x.d2 || x.d, all: !!x.all, s: x.s || "", e: x.e || "", na: !!x.na });
export async function calGet(req, me) {
  const u = new URL(req.url).searchParams, from = u.get("from") || addDaysIso(mwToday(), -40), to = u.get("to") || addDaysIso(mwToday(), 80), all = u.get("all") === "1" && staff(me);
  const C = (((await store().get("kv/lhq_cal", { type: "json" })) || {}).items) || {};
  const L = Object.values(C).filter(x => x && !x.del && x.d <= to && (x.d2 || x.d) >= from && (x.rep ? true : true));
  const items = L.filter(x => calSees(me, x) || (all)).map(x => calSees(me, x) ? x : calBusy(x)).filter(x => all || x.by === me.id || !x.busy);
  const out = { items, d: mwToday() };
  if (staff(me) || isTutor(me) || me.role === "student") out.people = (await peopleWhere(p => staff(p) || isTutor(p))).map(p => ({ id: p.id, name: p.name, role: p.role, tutor: !!p.tutor }));
  return json(out);
}
export async function calPost(req, me) {
  const b = await req.json().catch(() => ({})), now = Date.now();
  if (b.action === "add" || b.action === "edit") {
    const kind = CAL_KINDS.includes(b.kind) ? b.kind : "meet", t = String(b.t || "").trim().slice(0, 120) || { meet: "Meeting", leave: "Away", work: "Work", personal: "Personal", rem: "Reminder" }[kind];
    const d = /^\d{4}-\d{2}-\d{2}$/.test(b.d || "") ? b.d : mwToday(), d2 = /^\d{4}-\d{2}-\d{2}$/.test(b.d2 || "") && b.d2 >= d ? b.d2 : d;
    const allDay = !!b.all || kind === "leave", s = allDay ? "" : (/^\d{2}:\d{2}$/.test(b.s || "") ? b.s : "09:00"), e = allDay ? "" : (/^\d{2}:\d{2}$/.test(b.e || "") && b.e > s ? b.e : s);
    const family = me.role === "student" || me.role === "parent";
    let vis = ["me", "lhq", "inv"].includes(b.vis) ? b.vis : "lhq"; if (family && vis === "inv") vis = "lhq"; if (kind === "leave") vis = "lhq";
    const ids = new Set((await peopleWhere(p => staff(p) || isTutor(p))).map(p => p.id));
    const inv = vis === "inv" ? [...new Set((Array.isArray(b.inv) ? b.inv : []).filter(i => ids.has(i) && i !== me.id))].slice(0, 40) : [];
    const na = kind === "leave" ? true : !!b.na;
    let id = b.id, prev = null, isNew = b.action === "add";
    await writeKv("lhq_cal", old => { const o = Object.assign({ items: {} }, old); o.items = Object.assign({}, o.items);
      if (!isNew) { prev = o.items[id]; if (!prev || prev.del || prev.by !== me.id) { prev = null; return o; } }
      else id = "c" + crypto.randomBytes(6).toString("hex");
      const leave = kind === "leave" ? (isDirector(me) ? { st: "ok", by: me.name, at: now } : (prev && prev.leave && prev.d === d && prev.d2 === d2 ? prev.leave : { st: "wait" })) : undefined;
      o.items[id] = Object.assign({}, prev || { id, by: me.id, byN: me.name, role: me.role, at: now }, { kind, t, d, d2, all: allDay, s, e, vis, inv, na, leave, upd: now });
      return o; });
    if (!isNew && !prev) return fail("You can only change your own entries.", 403);
    if (inv.length && isNew) await pushSafe(inv, "cal", { title: `${me.name.split(" ")[0]} invited you`, body: `${t} · ${dayL(d)}${allDay ? "" : " " + s}`, url: "/#calendar" });
    if (kind === "leave" && !isDirector(me) && (isNew || (prev && (prev.d !== d || prev.d2 !== d2)))) {
      await pushSafe(await idsOfStaff("director"), "cal", { title: `Leave to approve · ${me.name}`, body: `${dayL(d)}${d2 !== d ? " – " + dayL(d2) : ""}${t && t !== "Away" ? " · " + t : ""}`, url: "/#home" });
      await act(me, "people", "leave.ask", `${me.name} asked for leave ${d}${d2 !== d ? " to " + d2 : ""}`, "cal", id); }
    return json({ ok: true, id });
  }
  if (b.action === "del") {
    let bad = false;
    await writeKv("lhq_cal", old => { const o = Object.assign({ items: {} }, old); o.items = Object.assign({}, o.items); const x = o.items[b.id];
      if (!x || x.by !== me.id) { bad = true; return o; } o.items[b.id] = Object.assign({}, x, { del: now }); return o; });
    return bad ? fail("You can only remove your own entries.", 403) : json({ ok: true });
  }
  if (b.action === "leave") {
    if (!isDirector(me)) return fail("Only the Director approves leave.", 403);
    const ok = !!b.ok, note = String(b.note || "").trim().slice(0, 200); let x = null;
    await writeKv("lhq_cal", old => { const o = Object.assign({ items: {} }, old); o.items = Object.assign({}, o.items); const c = o.items[b.id];
      if (!c || c.del || c.kind !== "leave") return o; x = Object.assign({}, c, { leave: { st: ok ? "ok" : "no", by: me.name, at: now, note } }); o.items[b.id] = x; return o; });
    if (!x) return fail("That leave isn't there any more.", 404);
    await pushSafe([x.by], "cal", { title: `Leave ${ok ? "approved" : "not approved"}`, body: `${dayL(x.d)}${x.d2 !== x.d ? " – " + dayL(x.d2) : ""}${note ? " · " + note : ""}`, url: "/#calendar" });
    await act(me, "people", ok ? "leave.ok" : "leave.no", `${x.byN}'s leave ${x.d}${x.d2 !== x.d ? " to " + x.d2 : ""} ${ok ? "approved" : "not approved"}${note ? ": " + note : ""}`, "cal", x.id);
    return json({ ok: true });
  }
  return fail("Unknown action.");
}
/* a person's "not available" times on a day (leave that isn't declined, and entries marked not available), for make-ups and clashes */
export async function naFor(personId, d) {
  const C = (((await store().get("kv/lhq_cal", { type: "json" })) || {}).items) || {};
  return Object.values(C).filter(x => x && !x.del && x.by === personId && x.na && x.d <= d && (x.d2 || x.d) >= d && !(x.leave && x.leave.st === "no")).map(x => ({ all: !!x.all, s: x.s, e: x.e, t: x.t, kind: x.kind }));
}

/* What tutors see in a student's profile (Director's setting, agreed 22 Nov): one switch per part, and a change for one student only.
   Applied here, so a part that's off never reaches a tutor's phone. Parent's name and phone, and date of birth, are off unless the Director turns them on. */
export const TSEE_DEF = { about: true, learn: true, health: true, emerg: true, collect: true, parent: false, dob: false, school: true };
export const tutorSees = (set, st, f) => { const o = (((set || {}).tseesBy) || {})[st] || {}; if (f in o) return !!o[f]; const g = Object.assign({}, TSEE_DEF, (set || {}).tsees || {}); return !!g[f]; };
export const ageOf = dob => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dob || "")); if (!m) return null; const t = mwToday(); let a = +t.slice(0, 4) - +m[1]; if (t.slice(5) < m[2] + "-" + m[3]) a--; return a >= 0 && a < 120 ? a : null; };

/* ===== App feedback (Mockup 13): from the daily reports and More › Report a problem. The sender only ever sees "Received ✓". ===== */
export const FB_TY = ["broke", "looks", "slow", "idea"], FB_ST = ["new", "look", "fixed", "wont"];
export async function fbPost(req, me) {
  const b = await req.json().catch(() => ({})), now = Date.now();
  if (b.action === "add") {
    const ty = FB_TY.includes(b.ty) ? b.ty : "broke", note = String(b.note || "").trim().slice(0, 1000); if (!note) return fail("Say what happened.");
    const id = "f" + crypto.randomBytes(6).toString("hex");
    const v = { id, by: me.id, byN: me.name, role: me.tutor && !staff(me) ? "tutor" : me.role, ty, note, where: String(b.where || "").slice(0, 60), way: ["little", "lot", "cant"].includes(b.way) ? b.way : "", from: b.from === "report" ? "report" : b.from === "feat" ? "feat" : "more", feat: /^[a-z]{2,12}$/.test(String(b.feat || "")) ? String(b.feat) : "",
      dev: String(b.dev || "").slice(0, 120), ver: String(b.ver || "").slice(0, 20), page: String(b.page || "").slice(0, 80), at: now, st: "new" };
    await writeKv("lhq_fb", old => Object.assign({}, old, { [id]: v }));
    if (v.way === "cant") await pushSafe(await idsOfStaff("director"), "fb", { title: `Can't use the Hub · ${me.name}`, body: note.slice(0, 100), url: "/#feedback" });
    return json({ ok: true });
  }
  if (b.action === "st") {
    if (!isDirector(me)) return fail("Only the Director looks after app feedback.", 403);
    const st = FB_ST.includes(b.st) ? b.st : "new", note = String(b.note || "").trim().slice(0, 500); let x = null;
    await writeKv("lhq_fb", old => { const o = Object.assign({}, old); if (o[b.id]) { x = Object.assign({}, o[b.id], { st, lhq: note, stAt: now }); o[b.id] = x; } return o; });
    return x ? json({ ok: true }) : fail("That report isn't there any more.", 404);
  }
  return fail("Unknown action.");
}
export async function fbGet(req, me) {
  if (!isDirector(me)) return fail("Only the Director looks after app feedback.", 403);
  return json({ items: Object.values((await store().get("kv/lhq_fb", { type: "json" })) || {}).sort((a, b) => b.at - a.at) });
}

/* ===== Announcements (Mockup 13): Normal goes to the bell; Important shows a strip on every page until "Got it". ===== */
export const mayAnnounce = p => staff(p) || (p && (p.perms || []).includes("ann"));
export async function famKeysOf(p) {
  if (!dbMode() || !p) return [];
  const rows = p.role === "student" ? await q("SELECT name FROM students WHERE person_id = $1 AND NOT del", [p.id])
    : p.role === "parent" ? await q("SELECT s.name FROM guardians g JOIN students s ON s.id = g.student_id WHERE g.parent_id = $1 AND NOT g.del AND NOT s.del", [p.id]) : [];
  return rows.map(r => nk(r.name));
}
export async function annFor(a, p) {
  const A = a.aud || "all";
  if (A === "all") return true;
  if (A === "staff") return staff(p);
  if (A === "tutors") return isTutor(p);
  if (A === "students") return p.role === "student";
  if (A === "parents") return p.role === "parent";
  if (A === "fams") { const K = await famKeysOf(p); return K.some(k => (a.fams || []).includes(k)); }
  return false;
}
export async function annGet(req, me) {
  const u = new URL(req.url).searchParams, d = mwToday(), A = Object.values((await store().get("kv/lhq_ann", { type: "json" })) || {}).filter(a => a && !a.del);
  const mine = []; for (const a of A) if ((!a.until || a.until >= d) && (a.by === me.id || await annFor(a, me))) mine.push({ id: a.id, t: a.t, body: a.body, imp: !!a.imp, byN: a.byN, at: a.at, until: a.until || "", got: a.by === me.id || !!(a.got || {})[me.id], seen: a.by === me.id || !!(a.seen || {})[me.id] });
  const out = { items: mine.sort((x, y) => y.at - x.at) };
  if (u.get("all") === "1" && mayAnnounce(me)) {
    const P = await peopleWhere(() => true);
    out.all = [];
    for (const a of A.sort((x, y) => y.at - x.at).slice(0, 60)) { const to = []; for (const p of P) if (p.id !== a.by && await annFor(a, p)) to.push(p);
      out.all.push(Object.assign({}, a, { n: to.length, seenN: to.filter(p => (a.seen || {})[p.id]).length, gotN: to.filter(p => (a.got || {})[p.id]).length, notSeen: to.filter(p => !(a.seen || {})[p.id]).map(p => ({ name: p.name, role: p.role })) })); }
  }
  return json(out);
}
export async function annPost(req, me) {
  const b = await req.json().catch(() => ({})), now = Date.now();
  if (b.action === "seen" || b.action === "got") {
    const ids = (Array.isArray(b.ids) ? b.ids : [b.id]).filter(Boolean).slice(0, 50);
    await writeKv("lhq_ann", old => { const o = Object.assign({}, old); ids.forEach(id => { if (!o[id]) return; const a = Object.assign({}, o[id]); a.seen = Object.assign({}, a.seen, { [me.id]: (a.seen || {})[me.id] || now }); if (b.action === "got") a.got = Object.assign({}, a.got, { [me.id]: now }); o[id] = a; }); return o; });
    return json({ ok: true });
  }
  if (!mayAnnounce(me)) return fail("You can't post announcements.", 403);
  if (b.action === "add") {
    const t = String(b.t || "").trim().slice(0, 120), body = String(b.body || "").trim().slice(0, 2000); if (!t) return fail("Give it a title.");
    const aud = ["all", "staff", "tutors", "students", "parents", "fams"].includes(b.aud) ? b.aud : "all", fams = aud === "fams" ? (Array.isArray(b.fams) ? b.fams : []).map(nk).filter(Boolean).slice(0, 200) : [];
    if (aud === "fams" && !fams.length) return fail("Choose the families.");
    const until = /^\d{4}-\d{2}-\d{2}$/.test(b.until || "") ? b.until : "", id = "a" + crypto.randomBytes(6).toString("hex");
    const a = { id, by: me.id, byN: me.name, t, body, imp: !!b.imp, aud, fams, until, at: now, seen: {}, got: {} };
    const P = await peopleWhere(p => p.id !== me.id), to = []; for (const p of P) if (await annFor(a, p)) to.push(p);
    if (b.email) { const withE = to.filter(p => p.email); a.email = { n: 0, of: to.length, reach: withE.length };
      try { const sent = await mailMany(withE.map(p => p.email), `LHQ · ${t}`, `${body || t}\n\n${me.name}, LHQ Learning Solutions`); a.email.n = sent; } catch (e) { a.email.err = String(e.message || e).slice(0, 120); } }
    await writeKv("lhq_ann", old => Object.assign({}, old, { [id]: a }));
    await pushSafe(to.map(p => p.id), "ann", { title: (a.imp ? "Important · " : "") + t, body: body.slice(0, 120), url: "/" });
    await act(me, "people", "ann.add", `Announcement to ${aud === "fams" ? fams.length + " families" : aud}: ${t}`, "ann", id);
    return json({ ok: true, id, n: to.length, email: a.email || null });
  }
  if (b.action === "del") {
    let bad = false; await writeKv("lhq_ann", old => { const o = Object.assign({}, old); if (!o[b.id] || (o[b.id].by !== me.id && !isDirector(me))) { bad = true; return o; } o[b.id] = Object.assign({}, o[b.id], { del: now }); return o; });
    return bad ? fail("Only the person who posted it can take it down.", 403) : json({ ok: true });
  }
  return fail("Unknown action.");
}
/* email through LHQ's Gmail when it's set up (GMAIL_USER, GMAIL_APP_PASSWORD); one message with everyone in Bcc */
export async function mailMany(list, subject, text) {
  if (inSbx()) return 0;   // the Sandbox never sends
  const user = envGet("GMAIL_USER"), pass = envGet("GMAIL_APP_PASSWORD"); if (!list.length) return 0;
  if (!user || !pass) throw new Error("Email isn't set up on this Hub");
  const nm = (await import("nodemailer")).default, tr = nm.createTransport({ service: "gmail", auth: { user, pass } });
  for (let i = 0; i < list.length; i += 80) await tr.sendMail({ from: `"${envGet("FROM_NAME") || "LHQ Learning Solutions"}" <${user}>`, to: user, bcc: list.slice(i, i + 80), subject, text });
  return list.length;
}

/* ===== Staff reports (Mockup 14): admin's daily report; the Director's weekly report (internal, never in the board report) ===== */
export async function repsGet(req, me) {
  if (!staff(me)) return fail("This part is for LHQ admin.", 403);
  const u = new URL(req.url).searchParams, from = u.get("from") || addDaysIso(mwToday(), -35);
  const A = Object.values((await store().get("kv/lhq_areps", { type: "json" })) || {}).filter(r => r && r.d >= from && (isDirector(me) || r.by === me.id));
  const out = { areps: A.sort((a, b) => b.d.localeCompare(a.d) || a.byN.localeCompare(b.byN)) };
  if (isDirector(me)) out.dreps = Object.values((await store().get("kv/lhq_dreps", { type: "json" })) || {}).sort((a, b) => b.wk.localeCompare(a.wk)).slice(0, 12);
  return json(out);
}
export async function repsPost(req, me) {
  const b = await req.json().catch(() => ({})), now = Date.now(), S = (v, n = 1000) => String(v || "").trim().slice(0, n);
  if (b.kind === "a") {
    if (!staff(me)) return fail("This part is for LHQ admin.", 403);
    const d = mwToday(), id = me.id + "|" + d, hubF = b.hub && typeof b.hub === "object" ? JSON.parse(JSON.stringify(b.hub).slice(0, 8000)) : {};
    let was = null;
    await writeKv("lhq_areps", old => { const o = Object.assign({}, old); was = o[id] || null;
      o[id] = { id, by: me.id, byN: me.name, d, hub: hubF, enq: Math.max(0, Math.min(999, +b.enq || 0)), visits: Math.max(0, Math.min(999, +b.visits || 0)), issues: S(b.issues), supplies: S(b.supplies), needs: S(b.needs), jobs: b.jobs && typeof b.jobs === "object" ? { done: +b.jobs.done || 0, total: +b.jobs.total || 0, moved: +b.jobs.moved || 0, open: (Array.isArray(b.jobs.open) ? b.jobs.open : []).slice(0, 20).map(x => S(x, 140)) } : null, at: was ? was.at : now, upd: was ? now : 0 };
      return o; });
    if (S(b.needs)) await pushSafe(await idsOfStaff("director"), "rep", { title: `Needs you · ${me.name.split(" ")[0]}'s report`, body: S(b.needs, 120), url: "/#reports/admin" });
    return json({ ok: true, id });
  }
  if (b.kind === "b") {
    if (!(isBdo(me) || isDirector(me))) return fail("This report is the BDO's.", 403);
    const d = mwToday(), dt = new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8))), wk = new Date(dt - ((dt.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10), id = me.id + "|wk" + wk;
    await writeKv("lhq_areps", old => { const o = Object.assign({}, old), w = o[id]; o[id] = { id, by: me.id, byN: me.name, d, wk, bdo: true, hub: b.hub && typeof b.hub === "object" ? JSON.parse(JSON.stringify(b.hub).slice(0, 6000)) : {}, meet: S(b.meet), close: S(b.close), needs: S(b.needs), at: w ? w.at : now, upd: w ? now : 0 }; return o; });
    if (S(b.needs)) await pushSafe(await idsOfStaff("director"), "rep", { title: `Needs you · ${me.name.split(" ")[0]}'s weekly report`, body: S(b.needs, 120), url: "/#sreps" });
    return json({ ok: true });
  }
  if (b.kind === "d") {
    if (!isDirector(me)) return fail("Only the Director writes this report.", 403);
    const wk = /^\d{4}-\d{2}-\d{2}$/.test(b.wk || "") ? b.wk : mwToday(), up = {};
    Object.entries(b.up || {}).slice(0, 60).forEach(([k, v]) => { if (v && ["dec", "open"].includes(v.st)) up[String(k).slice(0, 80)] = { st: v.st, note: S(v.note, 300) }; });
    await writeKv("lhq_dreps", old => { const o = Object.assign({}, old), w = o[wk];
      o[wk] = { wk, by: me.id, byN: me.name, hub: b.hub && typeof b.hub === "object" ? JSON.parse(JSON.stringify(b.hub).slice(0, 8000)) : {}, plan: S(b.plan, 2000), dec: S(b.dec, 2000), rel: S(b.rel, 2000), qual: S(b.qual, 2000), risks: S(b.risks, 2000), up, at: w ? w.at : now, upd: w ? now : 0 };
      return o; });
    return json({ ok: true });
  }
  return fail("Unknown report.");
}

/* ===== Business › Plan (Mockups 17, 17b, 17c), partners, children in activities, enquiries, the board report =====
   Endpoint-only keys, each {items: {id: record}}: lhq_bplan (conf, streams s:, costs c:, targets t:, planner items i:, who sees), lhq_partners, lhq_kids, lhq_enq, lhq_board.
   Who sees the plan: the Director, and anyone the Director adds (conf.vis[personId] = {pp, planner, streams, costs, edit}). */
export const PLAN_KEYS = ["lhq_bplan", "lhq_partners", "lhq_kids", "lhq_enq", "lhq_board"];
export const isBdo = p => can(p, "bdo");
export const isAdv = p => !!p && p.role !== "director" && (p.perms || []).includes("advisor");
export const planVis = (P, me) => isDirector(me) ? { pp: 1, planner: 1, streams: 1, costs: 1, edit: 1 } : isAdv(me) ? { pp: 1, planner: 1, streams: 1, costs: 1, edit: 0 } : ((((P.items || {}).conf || {}).vis || {})[me.id] || {});
export async function planGet(req, me) {
  if (!staff(me)) return fail("This part is for LHQ admin.", 403);
  const [P, PA, K, E, B] = await Promise.all(PLAN_KEYS.map(k => store().get("kv/" + k, { type: "json" }))), v = planVis(P || {}, me), out = { vis: v };
  const pi = (P && P.items) || {};
  if (v.streams || v.costs) out.plan = Object.fromEntries(Object.entries(pi).filter(([k]) => v.costs || !/^c:/.test(k)).map(([k, x]) => [k, k === "conf" && !isDirector(me) ? Object.assign({}, x, { vis: undefined }) : x]));
  else out.plan = Object.fromEntries(Object.entries(pi).filter(([k, x]) => /^i:/.test(k) && (v.planner || x.owner === me.id || (x.steps || []).some(s => s.who === me.id))));
  if (v.pp || isBdo(me) || can(me, "students")) { out.partners = (PA && PA.items) || {}; out.kids = (K && K.items) || {}; }
  out.enq = (E && E.items) || {};
  if (isDirector(me)) out.board = (B && B.items) || {};
  else if (isAdv(me)) out.board = Object.fromEntries(Object.entries((B && B.items) || {}).filter(([, x]) => x && x.st === "sent"));
  out.people = (await peopleWhere(p => staff(p) || isTutor(p))).map(p => ({ id: p.id, name: p.name, role: p.role, perms: p.perms || [], tutor: !!p.tutor }));
  return json(out);
}
export async function planPost(req, me) {
  if (!staff(me)) return fail("This part is for LHQ admin.", 403);
  const b = await req.json().catch(() => ({})), key = String(b.key || ""), id = String(b.id || "").slice(0, 60), now = Date.now();
  if (!PLAN_KEYS.includes(key) || !/^[\w:.-]{1,60}$/.test(id)) return fail("Unknown record.");
  const rec = b.rec && typeof b.rec === "object" ? JSON.parse(JSON.stringify(b.rec).slice(0, /^bud:/.test(id) ? 400000 : 40000)) : null;
  if (b.action !== "del" && !rec) return fail("Nothing to save.");
  const cur = (await store().get("kv/" + key, { type: "json" })) || {}, old = (cur.items || {})[id] || null, P = key === "lhq_bplan" ? cur : ((await store().get("kv/lhq_bplan", { type: "json" })) || {}), v = planVis(P, me);
  let ok = false;
  if (key === "lhq_bplan") ok = isDirector(me) || (id !== "conf" && !/^bud:/.test(id) && v.edit) || (/^i:/.test(id) && old && (old.owner === me.id || (old.steps || []).some(s => s.who === me.id)) && b.action !== "del");
  if (key === "lhq_partners") ok = isDirector(me) || isBdo(me);
  if (key === "lhq_kids") ok = isDirector(me) || isBdo(me) || can(me, "students");
  if (key === "lhq_board") ok = isDirector(me);
  if (key === "lhq_enq") {
    ok = b.action === "del" ? isDirector(me) : true;
    if (rec && old && old.lock && (rec.src !== old.src || rec.srcOwner !== old.srcOwner) && !isDirector(me)) return fail("The source is locked. Only the Director can change it, with a reason.", 403);
    if (rec && old && old.lock && (rec.src !== old.src || rec.srcOwner !== old.srcOwner) && !String(b.why || "").trim()) return fail("Say why the source changes.");
    if (rec && rec.lock && !(old && old.lock) && !(isDirector(me) || (me.role === "admin" && !isBdo(me)))) rec.lock = false;   // admin confirms the source; the BDO can't lock their own
  }
  if (!ok) return fail("You can't change this part of the plan.", 403);
  // someone who may only tick their steps changes nothing else
  if (key === "lhq_bplan" && /^i:/.test(id) && old && !(isDirector(me) || v.edit)) { const st = (rec.steps || []); rec.steps = (old.steps || []).map((s, i) => s.who === me.id && st[i] ? Object.assign({}, s, { done: st[i].done || 0 }) : s); Object.keys(old).forEach(k => { if (k !== "steps") rec[k] = old[k]; }); }
  await writeKv(key, o => { const n = Object.assign({ items: {} }, o); n.items = Object.assign({}, n.items);
    if (b.action === "del") delete n.items[id]; else n.items[id] = Object.assign(rec, { id, upd: now, updBy: me.name, at: (old && old.at) || now, by: (old && old.by) || me.id }); return n; });
  if (key === "lhq_enq" && rec && old && old.lock && (rec.src !== old.src || rec.srcOwner !== old.srcOwner)) await act(me, "people", "enq.source", `Enquiry source changed for ${rec.who || id}: ${old.src} → ${rec.src} · ${String(b.why).slice(0, 120)}`, "enq", id);
  if (key === "lhq_board" && rec && rec.st === "ok" && !(old && old.st === "ok")) await act(me, "money", "board.ok", `Board report ${id} approved`, "board", id);
  if (key === "lhq_bplan" && /^i:/.test(id) && rec && old && JSON.stringify(old.steps || []) !== JSON.stringify(rec.steps || []) && !isDirector(me)) await pushSafe(await idsOfStaff("director"), "job", { title: `${me.name.split(" ")[0]} ticked a plan step`, body: rec.name || "", url: "/#plan/item/" + id });
  return json({ ok: true });
}

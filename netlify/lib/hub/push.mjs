// LHQ Hub server, part: push (split from netlify/functions/hub.mjs; see that file for the storage notes)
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
import { TZ_MS, can, dbMode, envGet, fail, getPeople, inSbx, isDirector, json, readAll, setSite, setStoreOnDb, siteName, staff, store, usesDbStore } from "./core.mjs";
import { fxDaily, isTutor, nk, tutorData, writeKv } from "./data.mjs";
import { boardAuto } from "./features.mjs";
import { mara2Lib, maraSettle, maraState } from "./team.mjs";
import { act, blockOn, familyOf, mwToday, schedSet } from "./people.mjs";
import { sraSetup } from "./tutors.mjs";
import { txt0 } from "./tc.mjs";


/* ---------- Phone notifications (Web Push) ----------
   Keys: LHQ_VAPID_PUBLIC and LHQ_VAPID_PRIVATE in Netlify's environment variables (never in the code).
   kv lhq_push: {personId: {subs: [{endpoint, keys, ua, at}], prefs: {off: {kind: true}, quiet: [from, to], summary}, q: [held messages]}}
   kv lhq_pushlog: {"date|person|what": 1} so a timed reminder goes once. Nothing is sent for what someone did themselves. */
export const PUSH_KINDS = {
  tutor: [["ann", "Announcements"], ["job", "Jobs given to you"], ["cal", "Calendar invites and leave"], ["notice", "Absent or late"], ["decided", "Make-ups and requisitions decided"], ["dispute", "Not right on a session"], ["report", "Daily report"]],
  staff: [["ann", "Announcements"], ["fb", "App problems"], ["rep", "Reports that need you"], ["job", "Jobs given and ticked"], ["cal", "Calendar invites and leave"], ["notice", "Absent or late today"], ["settle", "To settle"], ["confirm", "Make-ups to confirm"], ["req", "Requisitions to approve"]],
  family: [["reviews", "Reviews"], ["sessions", "Sessions"], ["lhq", "From LHQ"], ["progs", "LHQ programmes"]],   // 3 kinds (Mockup 47), and programmes (Mockup 44); the senders' own kinds map onto them (FAMK)
};
export const URGENT = new Set(["notice", "change", "dispute", "settle"]);
/* families: the kind each message counts as; and at most a few a day (cap, 3 to start); session messages always come */
export const FAMK = { sra: "reviews", reviews: "reviews", change: "sessions", sessions: "sessions", sreport: "sessions", ann: "lhq", answer: "lhq", lhq: "lhq", pgm: "progs", progs: "progs" };
const capFree = k => URGENT.has(k) || FAMK[k] === "sessions";   // these come at once even with the morning summary
export let pushSender = null;
export const _setPushSender = f => { pushSender = f; };
export const vapidKeys = () => ({ pub: envGet("LHQ_VAPID_PUBLIC") || "", priv: envGet("LHQ_VAPID_PRIVATE") || "" });
export const kindsFor = p => (staff(p) ? PUSH_KINDS.staff : []).concat(isTutor(p) ? PUSH_KINDS.tutor.filter(k => !(staff(p) && ["notice", "job", "cal", "ann"].includes(k[0]))) : []).concat(p.role === "student" || p.role === "parent" ? PUSH_KINDS.family : []);
export const mwHM = () => { const d = new Date(Date.now() + TZ_MS); return String(d.getUTCHours()).padStart(2, "0") + ":" + String(d.getUTCMinutes()).padStart(2, "0"); };
export const inQuiet = (q, t = mwHM()) => { const [a, b] = q || ["21:00", "07:00"]; return a <= b ? t >= a && t < b : t >= a || t < b; };
export async function sendPush(sub, payload) {
  if (pushSender) return pushSender(sub, payload);
  const k = vapidKeys(); if (!k.pub || !k.priv) return { skipped: true };
  webpush.setVapidDetails("mailto:learnhqes@gmail.com", k.pub, k.priv);
  return webpush.sendNotification(sub, JSON.stringify(payload), { TTL: 12 * 3600 });
}
/* send to these people (ids), for this kind; held for later in quiet hours, or for the morning summary when not urgent */
export async function pushTo(ids, kind, msg, opts = {}) {
  if (inSbx()) return 0;
  ids = [...new Set((ids || []).filter(Boolean))]; if (!ids.length) return 0;
  const all = (await store().get("kv/lhq_push", { type: "json" })) || {}, gone = {}, hold = {}, cnt = {}; let n = 0;
  /* a line the person put off (Later, handed on, Not needed) sends no phone reminder meanwhile (Mockup 59, 16 Dec) */
  const nk0 = x => String(x || "").replace(/\d[\d,]*/g, "#").trim().toLowerCase(), now = Date.now();
  const PP = msg && (msg.url || msg.title) ? new Map((await getPeople()).filter(p => ids.includes(p.id)).map(p => [p.id, ((p.cards || {}).nl || []).filter(e => e && e.k !== "_clr" && ((e.u && e.u > now) || e.h || e.n != null))])) : new Map();
  const putOff = id => (PP.get(id) || []).some(e => (e.href && msg.url && String(msg.url).replace(/^\//, "") === e.href && e.href !== "#home") || (e.t && msg.title && nk0(e.t) === nk0(msg.title)));
  for (const id of ids) {
    const P = all[id]; if (!P || !(P.subs || []).length) continue;
    if (putOff(id)) continue;
    const pr = P.prefs || {}, fk = FAMK[kind]; if ((pr.off || {})[kind] || (fk && P.fam && (pr.off || {})[fk])) continue;
    const day = new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10), sent = P.sent && P.sent.d === day ? P.sent.n : 0, cap = P.fam && fk && !capFree(kind) && sent >= (+pr.cap > 0 ? +pr.cap : 3);
    if (!opts.now && (inQuiet(pr.quiet) || (pr.summary && !URGENT.has(kind)) || cap)) { (hold[id] = hold[id] || []).push(Object.assign({ kind, at: Date.now() }, msg)); continue; }
    if (P.fam && fk) (cnt[id] = { d: day, n: sent + 1 });
    for (const sub of P.subs) {
      try { await sendPush({ endpoint: sub.endpoint, keys: sub.keys }, Object.assign({ tag: kind }, msg)); n++; }
      catch (e) { if (e && (e.statusCode === 404 || e.statusCode === 410)) (gone[id] = gone[id] || []).push(sub.endpoint); else console.error("push", e && e.statusCode, e && e.body); }
    }
  }
  if (Object.keys(gone).length || Object.keys(hold).length || Object.keys(cnt).length) await writeKv("lhq_push", old => { const o = Object.assign({}, old);
    Object.entries(cnt).forEach(([id, c]) => { if (o[id]) o[id] = Object.assign({}, o[id], { sent: c }); });
    Object.entries(gone).forEach(([id, L]) => { if (o[id]) o[id] = Object.assign({}, o[id], { subs: (o[id].subs || []).filter(s => !L.includes(s.endpoint)) }); });
    Object.entries(hold).forEach(([id, L]) => { if (o[id]) o[id] = Object.assign({}, o[id], { q: (o[id].q || []).concat(L).slice(-30) }); });
    return o; });
  return n;
}
export const pushSafe = (...a) => pushTo(...a).catch(e => console.error("push failed", e));
/* who to tell */
export async function peopleWhere(f) { return (await getPeople()).filter(p => p && p.active !== false && f(p)); }
export const idsOfTutor = async name => (await peopleWhere(p => isTutor(p) && nk(p.name) === nk(name))).map(p => p.id);
export const idsOfStaff = async perm => (await peopleWhere(p => staff(p) && (perm === "director" ? isDirector(p) : can(p, perm || "tutors")))).map(p => p.id);
export async function covering(me) { return isDirector(me) && (await peopleWhere(p => staff(p) && !isDirector(p) && (p.perms || []).includes("acct"))).length ? " · Director covering" : ""; }
export async function moneyIds() { return [...new Set([...(await peopleWhere(p => staff(p) && !isDirector(p) && (p.perms || []).includes("acct"))).map(p => p.id), ...(await idsOfStaff("director"))])]; }
export async function idsOfFamily(stKey, who = "both") {
  if (!dbMode()) return [];
  const rows = await q("SELECT id, name, person_id FROM students WHERE NOT del", []), st = rows.filter(r => nk(r.name) === stKey);
  const out = []; for (const r of st) { if (who !== "parent" && r.person_id) out.push(r.person_id);
    if (who !== "student") (await q("SELECT parent_id FROM guardians WHERE student_id = $1 AND NOT del", [r.id])).forEach(g => out.push(g.parent_id)); }
  return out;
}
export async function pushRoute(req, me) {
  if (req.method === "GET") {
    const P = ((await store().get("kv/lhq_push", { type: "json" })) || {})[me.id] || {};
    return json({ key: vapidKeys().pub || null, kinds: kindsFor(me), prefs: Object.assign({ off: {}, quiet: ["21:00", "07:00"], summary: false }, P.prefs || {}), devices: (P.subs || []).map(s => ({ endpoint: s.endpoint, ua: s.ua || "", at: s.at || 0 })) });
  }
  const b = await req.json().catch(() => ({}));
  if (b.action === "subscribe") {
    const sub = b.sub || {}; if (!/^https:\/\//.test(String(sub.endpoint || "")) || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) return fail("That device couldn't be added.");
    await writeKv("lhq_push", old => { const o = Object.assign({}, old), P = Object.assign({ subs: [] }, o[me.id], { fam: me.role === "student" || me.role === "parent" });
      P.subs = (P.subs || []).filter(s => s.endpoint !== sub.endpoint).concat([{ endpoint: sub.endpoint, keys: { p256dh: String(sub.keys.p256dh), auth: String(sub.keys.auth) }, ua: String(b.ua || "").slice(0, 120), at: Date.now() }]).slice(-8);
      o[me.id] = P; return o; });
    return json({ ok: true });
  }
  if (b.action === "unsubscribe") {
    await writeKv("lhq_push", old => { const o = Object.assign({}, old); if (o[me.id]) o[me.id] = Object.assign({}, o[me.id], { subs: (o[me.id].subs || []).filter(s => s.endpoint !== String(b.endpoint || "")) }); return o; });
    return json({ ok: true });
  }
  if (b.action === "prefs") {
    const mine = new Set(kindsFor(me).map(k => k[0])), off = {}; Object.entries(b.off || {}).forEach(([k, v]) => { if (mine.has(k) && v) off[k] = true; });
    const hm = v => /^\d{2}:\d{2}$/.test(String(v || "")) ? v : null, qt = Array.isArray(b.quiet) && hm(b.quiet[0]) && hm(b.quiet[1]) ? [b.quiet[0], b.quiet[1]] : ["21:00", "07:00"];
    const cap = [2, 3, 4, 5].includes(+b.cap) ? +b.cap : 3;
    await writeKv("lhq_push", old => { const o = Object.assign({}, old); o[me.id] = Object.assign({ subs: [] }, o[me.id], { fam: me.role === "student" || me.role === "parent", prefs: Object.assign({}, (o[me.id] || {}).prefs, { off, quiet: qt, summary: !!b.summary, cap }) }); return o; });
    return json({ ok: true });
  }
  if (b.action === "rem") {   // a student's reminder hours: SRA days (always on; the hour can change), study blocks (can be off)
    const sra = Math.round(+b.sra), rem = { sra: sra >= 5 && sra <= 21 ? sra : 7, block: b.block === "off" ? "off" : 1 };
    await writeKv("lhq_push", old => { const o = Object.assign({}, old), P = Object.assign({ subs: [] }, o[me.id]); P.prefs = Object.assign({}, P.prefs, { rem }); o[me.id] = P; return o; });
    return json({ ok: true, rem });
  }
  if (b.action === "test") { const n = await pushTo([me.id], "test", { title: "LHQ Hub", body: "Notifications are on for this device.", url: "/" }, { now: true }); return json({ ok: true, sent: n }); }
  return fail("Unknown action.");
}
/* every 15 minutes (scheduled function): the morning summary and held messages at 07:00, SRAs and take-home sheets at 07:00,
   tutors' daily report at 16:00, a student's report the hour after their last session */
export async function pushTick(context, at = Date.now()) {
  await boardAuto().catch(e => console.error("board auto", e));
  try { const { M } = await mara2Lib(); await maraSettle(await maraState(), M); } catch (e) { console.error("mara settle", e); }   // live changes past their reply deadline are applied on time, not on the next visit
  setSite((context && context.deploy && context.deploy.context) || "production", context && context.site ? context.site.name || siteName : undefined);
  setStoreOnDb(await usesDbStore());
  { const mw0 = new Date(at + TZ_MS); if (mw0.getUTCMinutes() < 15 && [6, 9, 12, 15].includes(mw0.getUTCHours())) await fxDaily(false).catch(() => null); }   // the bank rate, early, with retries
  const k = vapidKeys(); if ((!k.pub || !k.priv) && !pushSender) return { skipped: "no keys" };
  const mw = new Date(at + TZ_MS), h = mw.getUTCHours(), t = mw.toISOString().slice(0, 10), sent = [], nowM = h * 60 + mw.getUTCMinutes(), top = mw.getUTCMinutes() < 15;   // runs every 15 minutes: the first run of each hour is the top
  const log = (await store().get("kv/lhq_pushlog", { type: "json" })) || {}, mark = {};
  const once = async (key, fn) => { if (log[key] || mark[key]) return; mark[key] = 1; await fn(); sent.push(key); };
  const all = (await store().get("kv/lhq_push", { type: "json" })) || {}, ppl = await getPeople();
  if (top && h === 7) {
    for (const [id, P] of Object.entries(all)) {
      const Qd = (P.q || []); if (!Qd.length) continue;
      await once(`${t}|${id}|summary`, async () => {
        if ((P.prefs || {}).summary || Qd.length > 3) await pushTo([id], "summary", { title: `${Qd.length} update${Qd.length === 1 ? "" : "s"}`, body: Qd.slice(-3).map(m => m.title).join(" · "), url: Qd[Qd.length - 1].url || "/" }, { now: true });
        else for (const m of Qd) await pushTo([id], m.kind, m, { now: true });
      });
    }
    await writeKv("lhq_push", old => { const o = Object.assign({}, old); Object.keys(o).forEach(id => { if ((o[id].q || []).length) o[id] = Object.assign({}, o[id], { q: [] }); }); return o; });
  }
  /* the cards are read only on the runs that need them (on the hour, when something is due): reading every document every 15 minutes was the heaviest thing the Hub did */
  let _cards = null; const getCards = async () => _cards || (_cards = (await readAll("doc/")).filter(d => d && !d.del && d.type === "card"));
  await import("../../../site/schedule.js"); await schedSet(); const S = globalThis.SCHED;
  const students = dbMode() ? await q("SELECT name, person_id FROM students WHERE NOT del AND person_id IS NOT NULL", []) : [];
  /* the weekly summary (Mockup 48): Friday 18:00 by default (Settings › Weekly summary); one From LHQ notification per parent per child; the page is written by the Hub */
  { const ws = (((await store().get("kv/lhq_settings", { type: "json" })) || {}).wsum) || {}, wd = [0, 1, 2, 3, 4, 5, 6].includes(+ws.dow) ? +ws.dow : 5, wh = +ws.h >= 6 && +ws.h <= 21 ? +ws.h : 18;
    if (top && ws.off !== true && mw.getUTCDay() === wd && h === wh && dbMode()) {
      const R = await q("SELECT s.name AS st, g.parent_id AS pid FROM guardians g JOIN students s ON s.id = g.student_id WHERE NOT g.del AND NOT s.del", []);
      for (const r of R) await once(`${t}|${r.pid}|wsum|${nk(r.st)}`, () => pushTo([r.pid], "lhq", { title: `${String(r.st).split(" ")[0]}'s week`, body: "Sessions, reviews, streak and next week · tap to see it", url: "/#me/week-sum" }));
    } }
  /* LHQ Programmes (Mockup 44): one notification per run to parents when booking opens */
  if (top && h === 9) await (await import("./pgm.mjs")).noticeRun(once, pushTo, S, t, getCards).catch(e => console.error("pgm notice", e));
  /* each student's reminder hours (Settings › Reminders): SRA days default 07:00; "off" only where LHQ allows it */
  const remH = (pid, kind, dflt) => { const v = (((all[pid] || {}).prefs || {}).rem || {})[kind]; return v === undefined || v === "" ? dflt : v === "off" ? -1 : +v; };
  const sraNow = students.filter(r => remH(r.person_id, "sra", 7) === h);
  if (top && sraNow.length) {
    await import("../../../site/sra.js"); const SR = await sraSetup(globalThis.SRA);
    const logs = (await store().get("kv/lhq_logs", { type: "json" })) || {}, E = Object.values(logs.e || {}).filter(e => e && !e.x), done = (await store().get("kv/lhq_sradone", { type: "json" })) || {};
    const ALL = SR.build(S.items(await getCards(), t, 45).map(it => ({ k: it.k, days: it.days, a: it.pa, b: it.b, st: it.st, sub: it.sub, periods: it.periods, x: it.x })), E, t), PG = await import("./progress.mjs");
    const L = ALL
      .filter(x => x.doOn === t && !done[[x.k, x.topic, x.stage].join("|")] && (x.pack ? x.pack.on < t : x.given && x.status !== "in"));
    for (const r of sraNow) { const mine = L.filter(x => nk(x.st) === nk(r.name)); if (!mine.length) continue;
      await once(`${t}|${r.person_id}|sra`, () => pushTo([r.person_id], "sra", { title: mine.length === 1 ? `${mine[0].topic} · ${mine[0].label || "Review " + (mine[0].stage + 1)} today` : `${mine.length} reviews today`, body: [...new Set(mine.map(x => x.sub))].join(", ") + ((sk => sk.run >= 3 ? ` · keep your 🔥 ${sk.run} going` : "")(PG.streaks(ALL.filter(x => nk(x.st) === nk(r.name)), t))), url: mine.some(x => x.pack) ? "/#me/practice/pack" : "/#me/practice" })); }
    /* follow-ups: the day before and the day itself, until a result closes them (retest mark, or the next SRA on the topic) */
    const FU = Object.values((await store().get("kv/lhq_fu", { type: "json" })) || {}).filter(f => f && !f.x && (f.by === t || f.by === S.addDays(t, 1)) && !(f.act === "retest" ? f.res : E.some(e => e.ty === "r" && e.k === f.k && nk(e.tk) === nk(f.tk) && e.d > f.set && e.h !== "m" && e.sc !== "" && e.sc != null)));
    const FUN = { retest: "Retest", reteach: "Reteach", take: "Reviews at home", recall: "Recall practice", qs: "Practice questions", extra: "Extra review" };   // a tutor's own intervention carries its name in lab
    for (const r of sraNow) for (const f of FU.filter(f => f.k.split("|")[0] === nk(r.name)))
      await once(`${t}|${r.person_id}|fu|${f.id}`, () => pushTo([r.person_id], "sra", { title: `${f.lab || FUN[f.act] || "Practice"} ${f.by === t ? "today" : "tomorrow"}: ${f.tk}`, body: `${f.sub}${f.foc ? " · focus: " + f.foc : ""}`, url: "/#me/practice" }));
  }
  if (top && h === 16) {
    const reps = (await store().get("kv/lhq_treps", { type: "json" })) || {}, sentBy = new Set(Object.values(reps.e || {}).filter(r => r && r.d === t).map(r => nk(r.tutor)));
    const teaching = new Set(S.sessions(await getCards(), t, t).map(e => nk(e.tutor)).filter(Boolean));
    for (const p of ppl.filter(p => p.active !== false && isTutor(p) && teaching.has(nk(p.name)) && !sentBy.has(nk(p.name))))
      await once(`${t}|${p.id}|report`, () => pushTo([p.id], "report", { title: "Daily report", body: "Before you leave", url: "/#teach/report" }));
  }
  if (students.length) {   // study blocks and activities: each reminder the student chose (at the start, or 5–60 min before), and snoozes
    const plan = (await store().get("kv/lhq_plan", { type: "json" })) || {};
    for (const r of students.filter(r => remH(r.person_id, "block", 1) !== -1)) {
      for (const x of Object.values(plan[nk(r.name)] || {}).filter(x => x && !x.all && blockOn(x, t) && S.mins(x.s) != null)) {
        const st = S.mins(x.s), msg = m => ({ title: `${x.name || "Study"} · ${m ? x.s + " in " + m + " min" : x.s + "–" + x.e}`, body: x.sub || "Your plan", url: "/#me/day/" + t,
          actions: [{ title: x.type === "study" || x.type === "rev" ? "Start now" : "Open", url: x.type === "study" || x.type === "rev" ? "/#me/focus/blk:" + x.id : "/#me/day/" + t }, { title: "Snooze 10", url: "/#me/snooze/" + x.id + "/10" }] });
        for (const m of (x.rem && x.rem.length ? x.rem : [0])) { const due = st - m; if (nowM > due - 15 && nowM <= due) await once(`${t}|${r.person_id}|blk|${x.id}|${m}`, () => pushTo([r.person_id], "block", msg(st - nowM <= 2 ? 0 : Math.round((st - nowM) / 5) * 5))); }   // whole 5 minutes; a run a minute or two late still reads cleanly   // the run before it's due: a little early, never late
        if (x.snz && x.snz.d === t && nowM >= x.snz.m && nowM < x.snz.m + 15) await once(`${t}|${r.person_id}|snz|${x.id}|${x.snz.m}`, () => pushTo([r.person_id], "block", msg(0)));
      }
    }
  }
  if (false && top && h >= 8 && h <= 19 && students.length) {   // the student's daily report is replaced by session confirmation (Mockup 47)
    const sr = (await store().get("kv/lhq_sreports", { type: "json" })) || {}, now = h * 60 + mw.getUTCMinutes();
    for (const r of students) {
      const L = S.sessions(await getCards(), t, t, { student: r.name }).filter(e => e.e); if (!L.length || ((sr[nk(r.name)] || {})[t])) continue;
      const last = Math.max(...L.map(e => S.mins(e.e))); if (!(last <= now && now - last < 60)) continue;
      await once(`${t}|${r.person_id}|sreport`, () => pushTo([r.person_id], "sreport", { title: "Today's report · 2 min", body: [...new Set(L.map(e => e.sub))].join(", "), url: "/#me/report" }));
    }
  }
  if (sent.length) await writeKv("lhq_pushlog", old => { const o = {}; Object.entries(old || {}).forEach(([k, v]) => { if (k.slice(0, 10) >= new Date(at - 7 * 864e5).toISOString().slice(0, 10)) o[k] = v; }); sent.forEach(k => o[k] = 1); return o; });
  return { hour: h, sent };
}


/* ================= profiles and birthdays =================
   lhq_prof  {"s:<student key>": {about, learn, exams, avail, collect, health, photo, emerg, family, bday},
              "p:<person name>": {det, subs, avail, place, quals, about, weak, bday}}   each section {…, at, by}
   lhq_wish  {"<date>|<id>": [{by, role, t, at}]}   (server only: read through /bdays)
   A student's date of birth is on their student record (lhq_students .dob); a person's on their profile (det.dob). */
export const PROF_SEC = {
  student: { about: ["goals", "interests", "note"], learn: ["best", "hard", "note"], exams: ["note"], avail: ["times", "note"], bday: ["off"] },
  parent: { collect: ["mode", "who", "note"], health: ["t"], photo: ["v"], emerg: ["n", "p"], family: ["g2", "g2p", "g2e", "pays", "reports"], avail: ["times", "note"] },
  self: { det: ["dob", "phone", "email", "area", "en", "ep"], about: ["bio"], quals: ["L"], weak: ["L"], avail: ["term", "hol", "max", "how", "areas"], bday: ["off"] } };
export function profClean(sec, fields, x) {
  const o = {}; (fields || []).forEach(f => { const v = (x || {})[f];
    if (Array.isArray(v)) o[f] = v.slice(0, 80).map(y => typeof y === "object" && y ? { t: txt0(y.t, 120), ok: y.ok ? 1 : 0 } : txt0(y, 120)).filter(y => typeof y === "object" ? y.t : y);
    else if (typeof v === "number" || typeof v === "boolean") o[f] = typeof v === "boolean" ? (v ? 1 : 0) : Math.max(0, Math.min(999, Math.round(v)));
    else if (v != null) o[f] = txt0(v, 600); });
  if (o.dob && !/^\d{4}-\d{2}-\d{2}$/.test(o.dob)) delete o.dob;
  return o;
}
/* profile pictures: small JPEGs (the phone shrinks them first), kept apart from the profiles so lists stay light.
   Who: "p:<name>" a person (themselves, or LHQ), "s:<student>" a student (the student, their parent, or LHQ). */
export const PIC_MAX = 60000;
export async function picMay(me, id, write) {
  const [kind, key] = [id.slice(0, 2), nk(id.slice(2))]; if (!key || !["p:", "s:"].includes(kind)) return false;
  if (kind === "p:" && key === nk(me.name)) return true;
  if (isDirector(me)) return true;
  if (kind === "s:") {
    if (can(me, "students")) return true;
    if (me.role === "student" || me.role === "parent") return (await familyOf(me)).some(k => k.key === key);
    if (!write && isTutor(me)) { const d = await tutorData(me).catch(() => null); return !!(d && [...d.keys].some(k => k.split("|")[0] === key)); }
    return false;
  }
  if (write) return can(me, "tutors");
  const p = (await getPeople()).find(x => nk(x.name) === key);   // staff and tutors' pictures are seen by everyone signed in; anyone else's only by LHQ
  return !!p && (staff(p) || isTutor(p) || can(me, "tutors"));
}
export async function picPost(req, me) {
  const b = await req.json().catch(() => ({})), id = String(b.id || ""), d = String(b.d || "");
  if (!(await picMay(me, id, true))) return fail("You can't change that picture.", 403);
  if (d && (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(d) || d.length > PIC_MAX)) return fail("That picture is too large. Try another one.");
  const at = Date.now();
  if (d) await store().setJSON("pic/" + id, { d, at, by: me.name }); else await store().delete("pic/" + id).catch(() => {});
  await writeKv("lhq_prof", old => { const o = Object.assign({}, old), P = Object.assign({}, o[id]); P.pic = d ? { at, by: me.name } : null; o[id] = P; return o; });
  return json({ ok: true, at: d ? at : 0 });
}
export async function picsGet(req, me) {
  const ids = String(new URL(req.url).searchParams.get("ids") || "").split(",").map(x => x.trim()).filter(Boolean).slice(0, 40), out = {};
  for (const id of ids) { if (!(await picMay(me, id, false))) continue; const r = await store().get("pic/" + id, { type: "json" }).catch(() => null); if (r && r.d) out[id] = { d: r.d, at: r.at }; }
  return json({ pics: out });
}
export async function profPost(req, me) {
  const b = await req.json().catch(() => ({})), now = Date.now(), sec = String(b.sec || "");
  let id, F;
  if (sec === "me") { F = ["pref"]; id = "p:" + nk(me.name); }   // the name someone goes by: their own view only, any role
  else if (me.role === "student" || me.role === "parent") {
    const kids = await familyOf(me), kid = kids.find(k => k.key === nk(b.k)) || (kids.length === 1 ? kids[0] : null);
    if (!kid) return fail("Which student?", 403);
    F = PROF_SEC[me.role][sec]; id = "s:" + kid.key;
    if (!F) return fail(me.role === "student" ? "Your parent or LHQ fills that in." : "Tiwonge or LHQ fills that in.".replace("Tiwonge", kid.name.split(" ")[0]), 403);
  } else {
    F = PROF_SEC.self[sec]; id = "p:" + nk(me.name);
    if (!F) return fail("LHQ sets that part.", 403);
  }
  const clean = profClean(sec, F, b.x); let x = null;
  await writeKv("lhq_prof", old => { const o = Object.assign({}, old), P = Object.assign({}, o[id]), was = P[sec] || {};
    /* a section is updated, not replaced: fields not sent stay; a qualification LHQ has checked stays checked (a tutor can't tick their own) */
    if (sec === "quals" && Array.isArray(clean.L)) clean.L = clean.L.map(q => ({ t: q.t || q, ok: (was.L || []).some(w => w && w.ok && nk(w.t) === nk(q.t || q)) ? 1 : 0 }));
    x = Object.assign({}, was, clean, { at: now, by: me.name }); P[sec] = x; o[id] = P; return o; });
  return json({ ok: true, x });
}
export const ageOn = (dob, d) => { const a = +d.slice(0, 4) - +dob.slice(0, 4); return d.slice(5) < dob.slice(5) ? a - 1 : a; };
/* the day a birthday falls on in a year (29 Feb on 28 Feb when it isn't a leap year) */
export const bdayIn = (dob, y) => { let md = dob.slice(5); if (md === "02-29" && !(y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0))) md = "02-28"; return y + "-" + md; };
export async function bdayList(me) {
  const set = (await store().get("kv/lhq_settings", { type: "json" })) || {}, opt = Object.assign({ strip: 1, wish: 1, stu: 0 }, set.bday || {});
  const PR = (await store().get("kv/lhq_prof", { type: "json" })) || {}, SR = (await store().get("kv/lhq_students", { type: "json" })) || {};
  const ppl = (await getPeople()).filter(p => p.active !== false), role = me.role;
  const all = [];
  Object.entries(SR).forEach(([key, r]) => { if (!r || r.del || !/^\d{4}-\d{2}-\d{2}$/.test(r.dob || "")) return; const P = PR["s:" + key] || {};
    if (!(P.bday && P.bday.off)) all.push({ id: "s:" + key, key, name: r.name || key, kind: "student", dob: r.dob }); });
  ppl.filter(p => ["director", "admin", "tutor"].includes(p.role) || p.tutor).forEach(p => { const P = PR["p:" + nk(p.name)] || {}, dob = (P.det || {}).dob || "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(dob) && !(P.bday && P.bday.off)) all.push({ id: "p:" + p.id, key: nk(p.name), name: p.name, kind: p.role === "tutor" || (p.tutor && p.role !== "director") ? "tutor" : "staff", dob }); });
  let see = () => false, ages = () => false, rel = () => "", mineId = "";
  if (role === "director" || role === "admin") { see = () => true; ages = () => true; mineId = "p:" + me.id; }
  else if (isTutor(me)) {
    const d = await tutorData(me), stus = new Set([...d.keys].map(k => k.split("|")[0]));
    see = x => x.kind !== "student" || stus.has(x.key); ages = x => x.kind === "student"; rel = x => x.kind === "student" ? "your student" : ""; mineId = "p:" + me.id;
  } else if (role === "student") {
    const kids = await familyOf(me), kk = kids[0] ? kids[0].key : "", cards = (await readAll("doc/")).filter(c => c && !c.del && c.type === "card" && nk(c.student) === kk);
    const tut = new Set(cards.flatMap(c => (c.subjects || []).map(x => nk(x.tutor)).filter(Boolean)));
    see = x => x.kind === "staff" || (x.kind === "tutor" && tut.has(x.key)) || (x.kind === "student" && (x.key === kk || opt.stu)); rel = x => x.kind === "tutor" && tut.has(x.key) ? "your tutor" : ""; mineId = kk ? "s:" + kk : "";
  }
  const t = mwToday(), y = +t.slice(0, 4), W = (await store().get("kv/lhq_wish", { type: "json" })) || {};
  const week = [];
  all.filter(x => see(x) || x.id === mineId).forEach(x => { for (const yy of [y, y + 1]) { const on = bdayIn(x.dob, yy), dd = Math.round((Date.parse(on) - Date.parse(t)) / 864e5);
    if (dd >= 0 && dd <= 7) { week.push({ id: x.id, name: x.name, kind: x.kind, on, in: dd, rel: rel(x), age: ages(x) ? ageOn(x.dob, on) : null, wishes: (W[on + "|" + x.id] || []).length, me: x.id === mineId }); break; } } });
  week.sort((a, b) => a.in - b.in || a.name.localeCompare(b.name));
  const mine = mineId && week.find(x => x.me && x.in === 0) ? (W[t + "|" + mineId] || []).map(w => ({ by: w.by, role: w.role, t: w.t, at: w.at })) : null;
  return { today: t, opt, week: role === "parent" ? [] : week.filter(x => !x.me || x.in === 0), mine, canWish: !!opt.wish && (staff(me) || isTutor(me)) };
}
export async function bdaysGet(me) { return json(Object.assign({ ok: true }, await bdayList(me))); }
/* a student a tutor flagged in a daily report: LHQ marks it dealt with (or opens it again), with a note */
export async function flagDone(req, me) {
  if (!(isDirector(me) || can(me, "students") || can(me, "tutors"))) return fail("Only LHQ can deal with flags.", 403);
  const b = await req.json().catch(() => ({})), rid = String(b.id || "");
  let found = false;
  await writeKv("lhq_treps", old => { const o = Object.assign({ e: {} }, old), r = (o.e || {})[rid]; if (!r || !r.flag) return o;
    found = true; r.flag = Object.assign({}, r.flag, b.open ? { done: null } : { done: { by: me.name, at: Date.now(), note: txt0(b.note, 300) } }); r.at = Date.now(); o.e[rid] = r; return o; });
  if (!found) return fail("That flag isn't here any more.", 404);
  await act(me, "teaching", b.open ? "flag.open" : "flag.done", b.open ? "Opened a flag again" : "Dealt with a flag", "treps", rid, {});
  return json({ ok: true });
}
export async function wishPost(req, me) {
  if (!(staff(me) || isTutor(me))) return fail("Only LHQ staff and tutors send wishes.", 403);
  const b = await req.json().catch(() => ({})), L = await bdayList(me);
  if (!L.opt.wish) return fail("Wishes are switched off.", 403);
  const x = L.week.find(w => w.id === String(b.id || "") && w.in === 0); if (!x) return fail("It isn't their birthday today.");
  const t = txt0(b.t, 200); if (!t) return fail("Write a wish.");
  const role = staff(me) ? (me.role === "director" ? "Director" : "LHQ") : "tutor";
  await writeKv("lhq_wish", old => { const o = Object.assign({}, old), k = L.today + "|" + x.id, A = (o[k] || []).filter(w => w.by !== me.name); A.push({ by: me.name, role, t, at: Date.now() }); o[k] = A.slice(-60);
    Object.keys(o).forEach(kk => { if (kk.slice(0, 10) < new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10)) delete o[kk]; }); return o; });
  return json({ ok: true });
}

// LHQ Hub server, part: tc (split from netlify/functions/hub.mjs; see that file for the storage notes)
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
import { TZ_MS, can, dbMode, fail, getPeople, isDirector, json, mergeLogs, pub, readAll, secret, setSite, staff, store, whichSite, whoIs } from "./core.mjs";
import { NOT_ON, act, addrMap, blockOn, dayL, familyData, firstName, gOn, mwToday, schedSet, ttKv, tutorClashes } from "./people.mjs";
import { isTutor, nk, tutorData, writeKv } from "./data.mjs";
import { idsOfFamily, idsOfStaff, idsOfTutor, peopleWhere, pushSafe } from "./push.mjs";
import { examPack, sraSetup } from "./tutors.mjs";
import { ageOf, naFor, tutorSees } from "./lists.mjs";

/* ---------- The Tuition Coordinator (Mockup 31): placements by tutors, complaints from families ---------- */
export const TC_JOBS = ["intake", "mu", "disp", "tt", "trep", "hol", "cmp", "renew", "mchg"];
/* who owns a job (Settings › Who does what): the ids to tell. Until a Tuition Coordinator exists, everything stays with admin. */
export async function jobIds(job) {
  const set = (await store().get("kv/lhq_settings", { type: "json" })) || {}, who = set.who || {}, P = (await getPeople()).filter(p => p && p.active !== false);
  const tc0 = P.filter(p => (p.perms || []).includes("tcoord")), tc = []; for (const p of tc0) if (await gOn("tcoord", p)) tc.push(p); const owner = (tc.length ? who[job] || "tc" : "admin");
  const dir = P.filter(p => p.role === "director").map(p => p.id), copy = who.copy !== false;
  /* given to a person (Mockup 70): they are told, until the job's end date */
  const g = (set.jobs || {})[job], t = new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10);
  if (g && g.to && !(g.until && g.until < t) && P.some(p => p.id === g.to)) return [...new Set([g.to].concat(copy ? dir : []))];
  const ids = owner === "tc" ? tc.map(p => p.id) : owner === "director" ? dir : P.filter(p => p.role === "admin" && !(p.perms || []).includes("tcoord") && ((p.perms || []).includes("students") || (p.perms || []).includes("tutors"))).map(p => p.id);
  return [...new Set(ids.concat(copy || owner === "director" ? dir : []))];
}
export async function placeGet(me) {
  if (!isTutor(me)) return fail("This part is for tutors.", 403);
  if (!(await gOn("tcoord", me))) return NOT_ON();
  const I = ((await store().get("kv/lhq_intake", { type: "json" })) || {}).items || {};
  const items = Object.values(I).filter(x => x && !x.del && nk(x.placer) === nk(me.name) && ["place"].includes(x.st));
  return json({ items: (await gOn("gsf", me)) ? await (await import("./gs.mjs")).forPlace(items) : items });
}
/* the workplan the tutor sends with a placement (Getting started, Mockup 65b): weeks, and topics in order with their kind and sessions */
const WPK = ["learn", "again", "rev"];
export function wpOf(w) {
  if (!w || typeof w !== "object" || !Array.isArray(w.rows)) return null;
  const rows = w.rows.slice(0, 80).map(r => ({ t: String((r || {}).t || "").trim().slice(0, 120), k: WPK.includes((r || {}).k) ? r.k : "learn", n: Math.max(1, Math.min(20, Math.round(+(r || {}).n || 1))) })).filter(r => r.t);
  return rows.length ? { wk: Math.max(1, Math.min(52, Math.round(+w.wk || 1))), rows } : null;
}
export async function placePost(req, me) {
  if (!(await gOn("tcoord", me))) return NOT_ON();
  const b = await req.json().catch(() => ({})), txt = (v, n = 200) => String(v || "").trim().slice(0, n), now = Date.now();
  if (staff(me)) { /* the Coordinator (or whoever owns intake): add a student to intake and/or ask a tutor to place them */
    if (!(isDirector(me) || can(me, "tcoord") || can(me, "students") || can(me, "tutors"))) return fail("You don't have permission to do that.", 403);
    const id = txt(b.id, 40); if (!/^in[a-z0-9]+$/.test(id)) return fail("Bad id.");
    const cur = (((await store().get("kv/lhq_intake", { type: "json" })) || {}).items || {})[id], placer = txt(b.placer, 80), due = /^\d{4}-\d{2}-\d{2}$/.test(b.due || "") ? b.due : "";
    if (!cur && !txt(b.student, 80)) return fail("Name the student.");
    const add = cur ? {} : { id, student: txt(b.student, 80), year: txt(b.year, 30), subs: (Array.isArray(b.subs) ? b.subs : []).slice(0, 8).map(x => txt(x, 60)).filter(Boolean), by: me.name, at: now };
    await writeKv("lhq_intake", old => { const o = Object.assign({ items: {} }, old); o.items = Object.assign({}, o.items); o.items[id] = Object.assign({}, o.items[id], add, { placer, due, st: placer ? "place" : (cur ? cur.st : "ready"), upd: now, updBy: me.name }); return o; });
    if (placer) { const st = (cur || add).student; await pushSafe(await idsOfTutor(placer), "change", { title: `Place ${st}`, body: `Asked by ${me.name.split(" ")[0]} · due ${due || "soon"}`, url: "/#teach/place/" + id }); }
    return json({ ok: true, id });
  }
  if (!isTutor(me)) return fail("This part is for tutors.", 403);
  const I = ((await store().get("kv/lhq_intake", { type: "json" })) || {}).items || {}, x = I[txt(b.id, 40)];
  if (!x || x.del || nk(x.placer) !== nk(me.name)) return fail("That placement isn't yours.", 404);
  const subs = (Array.isArray(b.subs) ? b.subs : []).slice(0, 8).map(y => ({ sub: txt(y.sub, 60), pct: y.pct === "" || y.pct == null ? null : Math.max(0, Math.min(100, +y.pct || 0)), grade: txt(y.grade, 10), pred: txt(y.pred, 10), weak: txt(y.weak, 300), n: Math.max(1, Math.min(10, +y.n || 1)), len: Math.max(30, Math.min(180, +y.len || 60)), target: txt(y.target, 10), wp: wpOf(y.wp) })).filter(y => y.sub).map(y => { if (!y.wp) delete y.wp; return y; });
  if (!subs.length) return fail("Add at least one subject.");
  const place = { yr: txt(b.yr, 20), school: txt(b.school, 80), exam: txt(b.exam, 60), prog: txt(b.prog, 30), subs, note: txt(b.note, 800), by: me.name, at: now };
  await writeKv("lhq_intake", old => { const o = Object.assign({ items: {} }, old); o.items = Object.assign({}, o.items); o.items[x.id] = Object.assign({}, o.items[x.id], { place, st: "approve" }); return o; });
  const ids = await jobIds("intake"); if (ids.length) await pushSafe(ids, "change", { title: `${me.name} placed ${x.student}`, body: subs.map(y => `${y.sub} ${y.n} a week`).join(" · ") + " · approve the plan", url: "/#tc/intake" });
  return json({ ok: true });
}
/* families: a complaint about tutoring goes to the Tuition Coordinator first (Settings › Who does what) */
export async function cmpPost(req, me) {
  if (staff(me)) { /* the Coordinator (or whoever owns complaints) replies: saved, and the family gets a notification */
    if (!(isDirector(me) || can(me, "tcoord") || can(me, "tutors"))) return fail("You don't have permission to do that.", 403);
    const b = await req.json().catch(() => ({})), C = (await store().get("kv/lhq_cmp", { type: "json" })) || {}, x = C[String(b.id || "")];
    if (!x) return fail("Not found.", 404);
    const reply = String(b.reply || "").trim().slice(0, 1500), how = ["talk", "change", "no"].includes(b.how) ? b.how : (x.how || ""), close = !!b.close, now = Date.now();
    await writeKv("lhq_cmp", old => { const o = Object.assign({}, old); o[x.id] = Object.assign({}, o[x.id], { how, state: close ? "closed" : "handling", by: me.name }, reply ? { reply, repAt: now } : {}, close ? { closedAt: now } : {}); return o; });
    if (reply && x.fromId) await pushSafe([x.fromId], "change", { title: "LHQ replied to your concern", body: reply.slice(0, 120), url: "/#me/concern" });
    return json({ ok: true });
  }
  if (!["student", "parent"].includes(me.role)) return fail("This part is for families.", 403);
  if (!(await gOn("tcoord", me))) return NOT_ON();
  const b = await req.json().catch(() => ({})), txt = (v, n = 200) => String(v || "").trim().slice(0, n), now = Date.now(), note = txt(b.note, 1500);
  if (note.length < 5) return fail("Say what happened.");
  const id = "cp" + crypto.randomBytes(5).toString("hex"), kid = txt(b.st, 80);
  const rec = { id, from: me.name, fromId: me.id, role: me.role, st: kid, sub: txt(b.sub, 60), tutor: txt(b.tutor, 80), kind: ["tutoring", "timing", "money", "other"].includes(b.kind) ? b.kind : "tutoring", note, at: now, state: "new" };
  await writeKv("lhq_cmp", old => Object.assign({}, old, { [id]: rec }));
  const ids = rec.kind === "money" ? await idsOfStaff("quotes") : await jobIds("cmp"); if (ids.length) await pushSafe(ids, "change", { title: `Complaint · ${kid || me.name}`, body: `${rec.sub ? rec.sub + " · " : ""}${note.slice(0, 90)}`, url: "/#tc/cmp" });
  return json({ ok: true, text: "Received ✓ · LHQ will reply within 2 days" });
}
export async function cmpMine(me) { const C = Object.values((await store().get("kv/lhq_cmp", { type: "json" })) || {}).filter(x => x && x.fromId === me.id); return json({ items: C.map(x => ({ id: x.id, st: x.st, sub: x.sub, note: x.note, at: x.at, state: x.state, reply: x.reply || "", repAt: x.repAt || 0 })) }); }
export async function tutorGet(me) {
  if (!isTutor(me)) return fail("This part is for tutors.", 403);
  const d = await tutorData(me), x = await tutorExtras(me, d);
  return json(Object.assign({ me: pub(me), cards: d.cards, entries: d.entries, classes: d.classes, reports: d.reports, now: Date.now() }, x));
}
/* A private calendar link per person (for Google Calendar or an iPhone), from two weeks ago to twelve weeks ahead, rebuilt
   every time the phone asks. The link carries a signature instead of a sign-in; "New link" changes it (the old one stops).
   Tutors: their sessions, make-ups, SRA days and assessments they set. Students: sessions, make-ups, and what they choose
   (SRA days, assessments, their own blocks and dates). Parents: their children's sessions, assessments and payment dates. */
export const calSig = (id, v) => crypto.createHmac("sha256", secret()).update("cal:" + id + (v ? ":" + v : "")).digest("hex").slice(0, 24);
export const calPath = (id, v) => `/api/hub/cal/${id}.${calSig(id, v)}.ics`;
export const CAL_DEF = { sra: 1, as: 1, blk: 0, dt: 1, pay: 1 };
export async function calFeed(path) {
  const m = /^cal\/([\w-]{3,40})\.([a-f0-9]{24})\.ics$/.exec(path);
  const opt = m ? (((await store().get("kv/lhq_calopt", { type: "json" })) || {})[m[1]] || {}) : {};
  if (!m || !crypto.timingSafeEqual(Buffer.from(m[2]), Buffer.from(calSig(m[1], opt.v)))) return new Response("Not found", { status: 404 });
  const p = (await getPeople()).find(x => x.id === m[1] && x.active !== false);
  if (!p) return new Response("Not found", { status: 404 });
  await import("../../../site/schedule.js"); await schedSet(); const S = globalThis.SCHED, inc = Object.assign({}, CAL_DEF, opt.inc || {});
  const cards = (await readAll("doc/")).filter(d => d.type === "card");
  const t0 = new Date(Date.now() - 14 * 864e5), t1 = new Date(Date.now() + 84 * 864e5), day = d => d.toISOString().slice(0, 10), A = day(t0), Z = day(t1);
  const esc = v => String(v || "").replace(/[\\;,]/g, x => "\\" + x).replace(/\n/g, "\\n");
  const utc = (date, mins) => { const [y, mo, d] = date.split("-").map(Number); const t = new Date(Date.UTC(y, mo - 1, d, 0, mins) - TZ_MS);   // Malawi is UTC+2 all year
    return t.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""); };
  const now = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""), ev = [], uid = s => String(s).replace(/[^a-z0-9-]/gi, "").slice(0, 80);
  const timed = (id, date, a, b, sum, loc, desc) => ev.push(["BEGIN:VEVENT", `UID:${uid(id)}@lhq-hub`, `DTSTAMP:${now}`, `DTSTART:${utc(date, a)}`, `DTEND:${utc(date, b)}`, `SUMMARY:${esc(sum)}`, loc ? `LOCATION:${esc(loc)}` : "", desc ? `DESCRIPTION:${esc(desc)}` : "", "END:VEVENT"].filter(Boolean).join("\r\n"));
  const allday = (id, date, sum, desc, to) => { const nx = new Date(Date.parse((to || date) + "T00:00:00Z") + 864e5).toISOString().slice(0, 10).replace(/-/g, "");
    ev.push(["BEGIN:VEVENT", `UID:${uid(id)}@lhq-hub`, `DTSTAMP:${now}`, `DTSTART;VALUE=DATE:${date.replace(/-/g, "")}`, `DTEND;VALUE=DATE:${nx}`, `SUMMARY:${esc(sum)}`, desc ? `DESCRIPTION:${esc(desc)}` : "", "TRANSP:TRANSPARENT", "END:VEVENT"].filter(Boolean).join("\r\n")); };
  const ses = (L, label) => L.filter(e => e.a != null && e.b != null).forEach(e => timed(`${e.card}-${e.k}-${e.date}`, e.date, e.a, e.b, label(e), e.where || "LHQ", "LHQ tuition · " + (e.number || "") + "\nCheck LHQ Hub for any change made today."));
  if (isTutor(p) && !["student", "parent"].includes(p.role)) {
    ses(S.sessions(cards, A, Z, { tutor: p.name }), e => e.student + " · " + e.sub);
    Object.values(((await store().get("kv/lhq_makeups", { type: "json" })) || {})).filter(x => x && nk(x.tutor) === nk(p.name) && x.status !== "no" && x.d >= A && x.d <= Z && S.mins(x.s) != null)
      .forEach(x => timed("mu-" + x.id, x.d, S.mins(x.s), S.mins(x.e), `Make-up · ${x.st} · ${x.sub}${x.status === "ok" ? "" : " (waiting for LHQ)"}`, "LHQ"));
    const logs = (await store().get("kv/lhq_logs", { type: "json" })) || {}, E = Object.values(logs.e || {}).filter(e => e && !e.x && nk(e.tutor || "") === nk(p.name));
    E.filter(e => e.ty === "a" && e.d >= A && e.d <= Z).forEach(e => allday("as-" + e.id, e.d, `Assessment · ${e.st} · ${e.sub}`, (e.tp || []).join(", ")));
    await import("../../../site/sra.js"); const SR = await sraSetup(globalThis.SRA), items = S.items(cards.filter(c => (c.subjects || []).some(x => nk(x.tutor) === nk(p.name))), mwToday(), 45).filter(it => nk(it.tutor) === nk(p.name));
    const L = SR.build(items.map(it => ({ k: it.k, days: it.days, a: it.pa, b: it.b, st: it.st, sub: it.sub, periods: it.periods, x: it.x })), Object.values(logs.e || {}).filter(e => e && !e.x), mwToday()), by = {};
    L.filter(x => x.giveOn && x.giveOn >= mwToday() && x.giveOn <= Z && !x.pack).forEach(x => { (by[x.giveOn] = by[x.giveOn] || []).push(x); });
    Object.entries(by).forEach(([d, X]) => allday("sra-" + nk(p.name) + "-" + d, d, `SRAs to give · ${X.length}`, X.map(x => `${x.st} · ${x.topic} ${x.stage ? "R" + x.stage : "LD"}`).join("\n")));
    /* follow-ups still open, on their date */
    if (inc.sra) { const AE = Object.values(logs.e || {}).filter(e => e && !e.x && e.ty === "r" && e.h !== "m" && e.sc !== "" && e.sc != null), FUN = { retest: "Retest", reteach: "Reteach", take: "Take-home check" };
      Object.values((await store().get("kv/lhq_fu", { type: "json" })) || {}).filter(f => f && !f.x && nk(f.tutor) === nk(p.name) && f.by >= A && f.by <= Z && !(f.act === "retest" ? f.res : AE.some(e => e.k === f.k && nk(e.tk) === nk(f.tk) && e.d > f.set)))
        .forEach(f => allday("fu-" + f.id, f.by, `${FUN[f.act]} · ${f.st} · ${f.tk}`, `${f.sub} · was ${f.before}%${f.foc ? " · focus: " + f.foc : ""}`)); }
  } else if (p.role === "student" || p.role === "parent") {
    const fd = await familyData(p), K = fd.kids || [], AM = await addrMap(), plan = p.role === "student" ? ((await store().get("kv/lhq_plan", { type: "json" })) || {}) : {};
    for (const k of K) {
      const who = p.role === "parent" ? firstName(k.name) + " · " : "";
      ses(S.sessions(cards, A, Z, { student: k.name }), e => who + e.sub + (e.tutor ? " · " + (AM.get(nk(e.tutor)) || e.tutor) : ""));
      (k.makeups || []).filter(x => x.d >= A && x.d <= Z && S.mins(x.s) != null).forEach(x => timed("mu-" + (x.id || x.d + x.s), x.d, S.mins(x.s), S.mins(x.e), `${who}Make-up · ${x.sub}`, "LHQ"));
      if (inc.sra && p.role === "student") { const by = {}; (k.sras || []).filter(x => x.doOn >= mwToday() && x.doOn <= Z).forEach(x => { (by[x.doOn] = by[x.doOn] || []).push(x); });
        Object.entries(by).forEach(([d, X]) => allday("sra-" + nk(k.name) + "-" + d, d, `SRAs · ${X.length}`, X.map(x => `${x.sub} · ${x.topic} ${x.stage ? "R" + x.stage : "LD"} · ARS + SRA`).join("\n"))); }
      if (p.role === "student" ? inc.sra : inc.as) (((k.sx || {}).fu) || []).filter(f => f.by >= A && f.by <= Z && !(f.act === "retest" ? f.res : ((k.marks || {}).r || []).some(x => !x.self && nk(x.sub) === nk(f.sub) && nk(x.tk) === nk(f.tk) && x.d > f.set)))
        .forEach(f => allday("fu-" + f.id, f.by, `${who}${{ retest: "Retest", reteach: "Reteach", take: "Take-home sheets" }[f.act]} · ${f.tk}`, `${f.sub}${f.foc ? " · focus: " + f.foc : ""}`));
      if (inc.as) (k.coming || []).filter(a => a.d >= A && a.d <= Z).forEach(a => allday(`as-${nk(k.name)}-${a.d}-${nk(a.sub)}`, a.d, `${who}Assessment · ${a.sub}`, (a.tp || []).join(", ")));
      if (p.role === "student") { const P = Object.values(plan[nk(k.name)] || {});
        if (inc.dt) P.filter(b => b.all && (b.to || b.from) >= A).forEach(b => allday("dt-" + b.id, b.from, b.name, "", b.to || ""));
        if (inc.blk) for (let d = mwToday(); d <= S.addDays(mwToday(), 28); d = S.addDays(d, 1)) P.filter(b => !b.all && blockOn(b, d)).forEach(b => timed(`blk-${b.id}-${d}`, d, S.mins(b.s), S.mins(b.e), b.name || "Study", "", b.sub || "")); }
      if (inc.pay && p.role === "parent") (k.pay || []).filter(x => x.type === "invoice" && x.balance > 0.5 && (x.due || x.dueDate)).forEach(x => allday("pay-" + x.id, x.due || x.dueDate, `Payment due · ${x.number} · MWK ${Math.round(x.balance).toLocaleString("en-US")}`, "LHQ Learning Solutions"));
    }
  }
  const body = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//LHQ Learning Solutions//LHQ Hub//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${esc("LHQ · " + p.name)}`, "X-WR-TIMEZONE:Africa/Blantyre", "REFRESH-INTERVAL;VALUE=DURATION:PT6H", ...ev, "END:VCALENDAR"].join("\r\n") + "\r\n";
  return new Response(body, { status: 200, headers: { "content-type": "text/calendar; charset=utf-8", "cache-control": "no-store" } });
}


/* a tutor's own unavailable times, what they've acknowledged, and cards they've been taken off (to be told once) */
/* a student's own time, for their tutors: dates they share (with that subject's tutor or all), busy times they chose to tell
   (no names), and, when the Director allows it and the student doesn't hide them, weekly focus time and planned study (totals) */
export async function studentTime(stKeys, mySubs, tsee) {
  const [focus, plan, sxp] = await Promise.all(["lhq_focus", "lhq_plan", "lhq_sxp"].map(k => store().get("kv/" + k, { type: "json" })));
  await import("../../../site/schedule.js"); await schedSet(); const S = globalThis.SCHED, t = mwToday(), mon = S.addDays(t, -((new Date(t + "T00:00:00Z").getUTCDay() + 6) % 7)), out = {};
  /* which features each student uses (Lean with some added, or Full), so "0" never stands for "not using" */
  const ppl = await getPeople(), byPid = new Map(ppl.map(p => [p.id, p])), rows = dbMode() ? await q("SELECT name, person_id FROM students WHERE NOT del AND person_id IS NOT NULL", []) : [];
  const use = {}; rows.forEach(r => { const p = byPid.get(r.person_id); if (p) use[nk(r.name)] = p.view === "full" ? { full: 1 } : (p.feat || {}); });
  for (const st of stKeys) {
    const P = Object.values((plan || {})[st] || {}).filter(b => b && b.from), F = ((focus || {})[st] || []), hide = !!(((sxp || {})[st] || {}).hide), o = {};
    o.dates = P.filter(b => b.all && (b.sh === "all" || (b.sh === "sub" && mySubs.has(st + "|" + nk(b.sub)))) && (b.to || b.from) >= S.addDays(t, -7)).map(b => ({ name: b.name, type: b.type, from: b.from, to: b.to || "", busy: b.busy ? 1 : 0, sub: b.sub || "" }));
    o.busy = []; for (let i = -1; i < 28; i++) { const d = S.addDays(t, i); P.filter(b => !b.all && b.busy && b.sh === "busy" && blockOn(b, d)).forEach(b => o.busy.push({ d, s: b.s, e: b.e })); }
    if (tsee && !hide) {
      o.w = []; for (let i = 4; i >= 0; i--) { const a = S.addDays(mon, -7 * i), z = S.addDays(a, 6); let pl = 0;
        for (let j = 0; j < 7; j++) { const d = S.addDays(a, j); P.filter(b => !b.all && (b.type === "study" || b.type === "rev") && blockOn(b, d)).forEach(b => { pl += Math.max(0, (S.mins(b.e) || 0) - (S.mins(b.s) || 0)); }); }
        const L = F.filter(x => x.d >= a && x.d <= z); o.w.push({ mon: a, f: L.reduce((s2, x) => s2 + (x.m || 0), 0), p: pl, bySub: L.reduce((m, x) => { m[x.sub || ""] = (m[x.sub || ""] || 0) + (x.m || 0); return m; }, {}), rounds: i === 0 ? L.map(x => [x.d, x.sub || "", x.m]) : undefined }); }
    } else o.hidden = tsee ? "student" : "lhq";
    const u = use[st]; o.uses = u ? { focus: !!(u.full || u.focus), plan: !!(u.full || u.plan) } : null;
    out[st] = o;
  }
  return out;
}
/* school results: one row per student, term, mid-term or end of term, and subject; the school's own grade and a % if given */
export function schoolRow(x, me, ok) {
  x = x || {}; const sub = String(x.sub || "").trim().slice(0, 60), term = String(x.term || "").trim().slice(0, 40), kind = x.kind === "end" ? "end" : "mid";
  if (!sub || !term) return { error: "Choose the term and subject." };
  const gr = String(x.gr || "").trim().slice(0, 12), pc = x.pc === "" || x.pc == null ? null : Math.max(0, Math.min(100, Math.round(Number(x.pc))));
  if (!gr && pc == null) return { error: "Add the grade or the %." }; if (pc != null && isNaN(pc)) return { error: "The % should be a number." };
  const id = "s" + crypto.createHash("sha1").update([term, kind, nk(sub)].join("|")).digest("hex").slice(0, 10);
  return { id, term, kind, sub, gr, pc, by: me.name, role: me.role, at: Date.now(), ok: ok ? { by: me.name, at: Date.now() } : null, out: x.out ? 1 : 0 };
}
export async function schoolPost(req, me) {
  if (!(isDirector(me) || can(me, "students"))) return fail("You don't have permission.", 403);
  const b = await req.json().catch(() => ({})), st = nk(b.st || ""); if (!st) return fail("Which student?");
  if (b.action === "ok" || b.action === "del") {
    const cur = ((((await store().get("kv/lhq_school", { type: "json" })) || {})[st]) || {})[b.id]; if (!cur) return fail("Not found.", 404);
    await writeKv("lhq_school", old => { const o = Object.assign({}, old), M = Object.assign({}, o[st]); if (b.action === "del") delete M[b.id]; else M[b.id] = Object.assign({}, M[b.id], { ok: { by: me.name, at: Date.now() } }); o[st] = M; return o; });
    await act(me, "students", "school." + b.action, `${b.action === "ok" ? "Checked" : "Removed"} a school result · ${b.st} · ${cur.sub} ${cur.gr || ""}${cur.pc != null ? " · " + cur.pc + "%" : ""}`, "student", st);
    return json({ ok: true });
  }
  const r = schoolRow(b.row, me, true); if (r.error) return fail(r.error);
  await writeKv("lhq_school", old => { const o = Object.assign({}, old), M = Object.assign({}, o[st]); M[r.id] = r; o[st] = M; return o; });
  await act(me, "students", "school.add", `School result · ${b.st} · ${r.sub} ${r.gr}${r.pc != null ? " · " + r.pc + "%" : ""} · ${r.term} ${r.kind === "end" ? "end of term" : "mid-term"}`, "student", st);
  return json({ ok: true, id: r.id });
}
/* LHQ marks a tutor's request to move a session as handled (moved, or kept), with an optional note to the tutor */
export const txt0 = (v, n) => String(v || "").trim().slice(0, n), hm0 = v => /^\d{1,2}:\d{2}$/.test(String(v || "")) ? v : "";
export async function asksPost(req, me) {
  if (!(isDirector(me) || can(me, "tutors"))) return fail("You don't have permission.", 403);
  const b = await req.json().catch(() => ({})), cur = ((await store().get("kv/lhq_asks", { type: "json" })) || {})[b.id];
  if (!cur) return fail("Not found.", 404);
  const how = b.how === "kept" ? "kept" : "moved", note = txt0(b.note, 160);
  await writeKv("lhq_asks", old => Object.assign({}, old, { [b.id]: Object.assign({}, cur, { done: Date.now(), how, note, by: me.name }) }));
  await act(me, "sessions", "session.askdone", `${how === "moved" ? "Moved" : "Kept"} ${cur.st}'s ${cur.sub} on ${dayL(cur.d)} (asked by ${cur.tutor})${note ? " · " + note : ""}`, "logs", b.id);
  pushSafe(await idsOfTutor(cur.tutor), "decided", { title: `${cur.st} · ${how === "moved" ? "session moved" : "session stays"}`, body: `${cur.sub} · ${dayL(cur.d)}${note ? " · " + note : ""}`, url: "/#teach/cal" });
  return json({ ok: true });
}
export async function tutorExtras(me, d) {
  const mk = nk(me.name);
  let [av, ack] = await Promise.all(["lhq_avail", "lhq_cardack"].map(k => store().get("kv/" + k, { type: "json" })));
  /* cards saved before acknowledgements started count as already acknowledged, so nobody is told about every student at once */
  if (!ack || !ack._from) ack = await writeKv("lhq_cardack", old => Object.assign({}, old || {}, { _from: (old && old._from) || Date.now() }));
  const acks = {}, gone = [], mine = new Set(d.cards.map(c => c.id));
  Object.entries(ack || {}).forEach(([k, v]) => { const [cid, t] = k.split("|"); if (t !== mk || !v || typeof v !== "object") return; acks[cid] = v; if (!mine.has(cid) && v.s !== "gone") gone.push(Object.assign({ card: cid }, v)); });
  const [mu, rq] = await Promise.all(["lhq_makeups", "lhq_reqs"].map(k => store().get("kv/" + k, { type: "json" })));
  const makeups = Object.values(mu || {}).filter(x => x && nk(x.tutor) === mk);
  const reqs = {}; Object.entries(rq || {}).forEach(([k, v]) => { if (v && nk(v.tutor) === mk) reqs[k] = v; });
  const sd = (await store().get("kv/lhq_sradone", { type: "json" })) || {}, sradone = {};
  Object.keys(sd).forEach(k => { if (d.keys.has(k.split("|").slice(0, 2).join("|"))) sradone[k] = sd[k]; });
  /* what students say: this tutor's averages beside LHQ's, over the last 4 weeks, only once reports are 4 weeks old and with 5+ answers */
  await import("../../../site/sreport.js"); const SP = globalThis.SREP;
  const R = (await store().get("kv/lhq_sreports", { type: "json" })) || {}, tday = mwToday(), opens = SP.opensOn(R);
  let says = { opens: opens || null };
  if (opens && opens <= tday) { const B = SP.byTutor(R, tday), mine = Object.entries(B.tutors).find(([k]) => nk(k) === mk); says = mine && mine[1].n >= 5 ? { mine: mine[1], lhq: B.all, from: B.from } : { few: true }; }
  const nt = (await store().get("kv/lhq_notices", { type: "json" })) || {}, nfrom = new Date(Date.now() - 21 * 864e5).toISOString().slice(0, 10);
  const notices = Object.values(nt).filter(n => n && n.d >= nfrom && d.keys.has(n.k));
  await import("../../../site/schedule.js");
  const exam = await examPack(d.keys, new Set([...d.keys].map(k => k.split("|")[0])), globalThis.SCHED.items(d.cards, mwToday()), d.entries, await store().get("kv/lhq_settings", { type: "json" }));
  const kset = (await store().get("kv/lhq_settings", { type: "json" })) || {};
  const sx = await studentTime([...new Set([...d.keys].map(k => k.split("|")[0]))], new Set(d.cards.flatMap(c => (c.subjects || []).filter(x => nk(x.tutor) === mk).map(x => nk(c.student) + "|" + nk(x.name)))), !!kset.tsee);
  const fuAll = (await store().get("kv/lhq_fu", { type: "json" })) || {};
  const PR = (await store().get("kv/lhq_prof", { type: "json" })) || {}, SR = (await store().get("kv/lhq_students", { type: "json" })) || {}, sprof = {};
  [...new Set([...d.keys].map(k => k.split("|")[0]))].forEach(st => { const P = PR["s:" + st] || {}, R = SR[st] || {};
    const on = f => tutorSees(kset, st, f), age = R.dob ? ageOf(R.dob) : null;
    sprof[st] = { age, dob: on("dob") ? R.dob || "" : "", phone: on("parent") ? R.phone || "" : "", parent: on("parent") ? R.parent || "" : "", school: on("school") ? R.school || "" : "",
      health: on("health") ? P.health || null : null, learn: on("learn") ? P.learn || null : null, about: on("about") && P.about ? { goals: P.about.goals || "" } : null, collect: on("collect") ? P.collect || null : null, emerg: on("emerg") ? P.emerg || null : null };
    Object.keys(sprof[st]).forEach(k => { if (k !== "age" && (sprof[st][k] === "" || sprof[st][k] == null || !on({ phone: "parent" }[k] || k))) delete sprof[st][k]; }); });
  const prof = PR["p:" + mk] || {};
  const TTA = await ttKv(), ttMine = { e: Object.fromEntries(Object.entries(TTA.e || {}).filter(([, x]) => x && (d.keys.has(x.k) || nk(x.tutor) === mk))) };
  const syl = (await store().get("kv/lhq_syl", { type: "json" })) || {};
  return { tt: ttMine, syl, prof, sprof, obj: { def: (kset.obj || {}).def, by: (kset.obj || {}).by || null, L: (await store().get("kv/lhq_obj", { type: "json" })) || {} }, fu: Object.values(fuAll).filter(f => f && !f.x && d.keys.has(f.k)), sx, tsee: !!kset.tsee, asks: Object.values(((await store().get("kv/lhq_asks", { type: "json" })) || {})).filter(a => a && nk(a.tutor) === mk && !a.done), avail: (av || {})[mk] || [], acks, gone, ackFrom: ack._from, calLink: calPath(me.id, (((await store().get("kv/lhq_calopt", { type: "json" })) || {})[me.id] || {}).v), makeups, reqs, clashes: await tutorClashes(me), sradone, says, notices, exam, kpiOn: !!((kset.kpi || {}).tutors) };
}
export async function tutorPost(req, me) {
  if (!isTutor(me)) return fail("This part is for tutors.", 403);
  const b = await req.json().catch(() => ({}));
  const d = await tutorData(me), now = Date.now();
  if (b.action === "obj") {   // a topic's objectives for the ARS, kept for every student of that subject
    const sub = txt0(b.sub, 60), tk = txt0(b.tk, 120), L0 = (Array.isArray(b.l) ? b.l : []).slice(0, 30), keep = L0.map((x, i) => !!txt0(x, 120));
    const l = L0.map(x => txt0(x, 120)).filter(Boolean), F0 = Array.isArray(b.f) ? b.f : [], M0 = Array.isArray(b.m) ? b.m : [];
    const f = L0.map((x, i) => txt0(F0[i], 400)).filter((x, i) => keep[i]), m = L0.map((x, i) => { const v = parseInt(M0[i], 10); return v > 0 && v <= 50 ? v : null; }).filter((x, i) => keep[i]);   // full objective and its marks in the ARS marking guide, one per question
    if (!sub || !tk) return fail("Which topic?");
    if (!d.cards.some(c => (c.subjects || []).some(x => nk(x.tutor) === nk(me.name) && nk(x.name) === nk(sub)))) return fail("That subject isn't on your cards.", 403);
    const key = nk(sub) + "|" + nk(tk);
    await writeKv("lhq_obj", old => { const o = Object.assign({}, old); if (l.length) o[key] = Object.assign({ sub, tk, l, by: me.name, at: now }, f.some(Boolean) ? { f } : {}, m.some(x => x) ? { m } : {}); else delete o[key]; return o; });
    await act(me, "teaching", "obj.set", `${l.length ? "Set" : "Cleared"} the objectives for ${sub} · ${tk}${l.length ? " · " + l.length : ""}`, "logs", key);
    return json({ ok: true });
  }
  if (b.action === "fu") {   // a follow-up on a weak topic: reteach next session, retest, or take-home sheets; earlier SRA marks never change
    const all = (await store().get("kv/lhq_fu", { type: "json" })) || {}, ACT = { reteach: "Reteach next session", retest: "Retest", take: "Take-home", recall: "Recall practice", qs: "Practice questions", extra: "Extra review" };
    if (b.op === "add") {
      const k = String(b.k || ""); if (!d.keys.has(k)) return fail("That student isn't on your cards.", 403);
      const lab = txt0(b.lab, 60); if (!ACT[b.act] && !(/^c[a-z0-9]{2,12}$/.test(String(b.act || "")) && lab)) return fail("Which follow-up?"); if (!ACT[b.act]) ACT[b.act] = lab;
      const by = /^\d{4}-\d{2}-\d{2}$/.test(String(b.by || "")) ? b.by : ""; if (!by) return fail("By when?");
      const id = "f" + now.toString(36), f = { id, k, st: txt0(b.st, 80), sub: txt0(b.sub, 60), tk: txt0(b.tk, 120), act: b.act, tutor: me.name, set: mwToday(), by, foc: txt0(b.foc, 120), before: Math.max(0, Math.min(100, Math.round(Number(b.before) || 0))), at: now, ...(lab && !["reteach", "retest", "take", "recall", "qs", "extra"].includes(b.act) ? { lab } : {}), ...(b.from ? { from: txt0(b.from, 60) } : {}) };
      await writeKv("lhq_fu", old => Object.assign({}, old, { [id]: f }));
      await act(me, "teaching", "fu.add", `Follow-up · ${ACT[f.act]} · ${f.st} · ${f.sub} · ${f.tk} · by ${dayL(by)}`, "logs", id);
      return json({ ok: true, id, f });
    }
    const cur = all[b.id]; if (!cur || cur.x || !d.keys.has(cur.k)) return fail("That follow-up isn't here any more.", 404);
    if (b.op === "res") {   // the retest mark, or the take-home sheets' own mark
      /* a retest can cover the ARS, the SRA or both (10 Dec); the review's own score never changes */
      const num = v => v === null || v === undefined || v === "" ? null : Math.round(Number(v)), pc = num(b.pc), apc = cur.act === "take" ? null : num(b.apc);
      if (!((pc != null && pc >= 0 && pc <= 100) || (apc != null && apc >= 0 && apc <= 100))) return fail("Check the mark.");
      if ((pc != null && !(pc >= 0 && pc <= 100)) || (apc != null && !(apc >= 0 && apc <= 100))) return fail("Check the mark.");
      const what = pc != null && apc != null ? "both" : apc != null ? "ars" : "sra";
      const dd = /^\d{4}-\d{2}-\d{2}$/.test(String(b.d || "")) ? b.d : mwToday(), f = Object.assign({}, cur, cur.act === "take" ? { th: { pc, d: dd } } : { res: Object.assign({ d: dd, at: now, what }, pc != null ? { pc } : {}, apc != null ? { apc } : {}) });
      await writeKv("lhq_fu", old => Object.assign({}, old, { [cur.id]: f }));
      await act(me, "teaching", "fu.res", `${cur.act === "take" ? "Take-home sheets" : "Retest"} · ${cur.st} · ${cur.tk} · ${pc != null ? "SRA " + pc + "%" : ""}${pc != null && apc != null ? " · " : ""}${apc != null ? "ARS " + apc + "%" : ""} (was ${cur.before}%)`, "logs", cur.id);
      return json({ ok: true, f });
    }
    if (b.op === "del") {
      await writeKv("lhq_fu", old => Object.assign({}, old, { [cur.id]: Object.assign({}, cur, { x: now }) }));
      await act(me, "teaching", "fu.del", `Removed a follow-up · ${cur.st} · ${cur.tk}`, "logs", cur.id);
      return json({ ok: true });
    }
    return fail("Unknown follow-up action.");
  }
  if (b.action === "askmove") {
    const k = String(b.k || ""); if (!d.keys.has(k)) return fail("That student isn't on your cards.", 403);
    const id = "q" + now.toString(36), st = txt0(b.st, 80), sub = txt0(b.sub, 60), dd = /^\d{4}-\d{2}-\d{2}$/.test(String(b.d || "")) ? b.d : "", why = txt0(b.why, 120);
    if (!dd) return fail("Which day?");
    const to = b.to && /^\d{4}-\d{2}-\d{2}$/.test(String(b.to.d || "")) && hm0(b.to.s) ? { d: b.to.d, s: hm0(b.to.s) } : null;   // the tutor's suggestion (Mockup 25)
    await writeKv("lhq_asks", old => Object.assign({}, old, { [id]: { id, k, st, sub, d: dd, s: hm0(b.s) || "", why, to, scope: b.scope === "from" ? "from" : "week", tutor: me.name, at: now } }));
    await act(me, "sessions", "session.askmove", `Asked LHQ to move ${st}'s ${sub} on ${dayL(dd)}${why ? " · " + why : ""}`, "logs", id);
    pushSafe((await getPeople()).filter(p => p.active !== false && (isDirector(p) || can(p, "tutors"))).map(p => p.id), "dispute", { title: `${st} · move a session?`, body: `${sub} · ${dayL(dd)}${why ? " · " + why : ""} · ${me.name}`, url: "/#home" });
    return json({ ok: true, id });
  }
  if (b.action === "entries") {
    const list = (Array.isArray(b.entries) ? b.entries : []).slice(0, 200);
    for (const e of list) {
      if (!e || typeof e !== "object" || !/^[\w-]{4,40}$/.test(String(e.id || ""))) return fail("An entry couldn't be read.");
      if (!d.keys.has(e.k)) return fail("That student isn't on your tuition cards.", 403);
      if (JSON.stringify(e).length > 4000) return fail("An entry is too long.");
    }
    const prev = {}; d.entries.forEach(e => prev[e.id] = e);
    // a session that is confirmed (by the student, or by itself after 48 hours) or settled can't be changed by the tutor
    const locked = e => e && e.ty === "s" && !e.x && e.a !== "absent" && e.a !== "cancelled" && ((e.cf && e.cf.s) || now - (e.c || e.at || 0) >= 48 * 3600e3);
    const same = (p, e) => ["a", "t1", "t2", "d", "k", "x"].every(f => String(p[f] ?? "") === String(e[f] ?? ""));
    const stuck = list.find(e => locked(prev[e.id]) && !same(prev[e.id], e));
    if (stuck) return fail(`${stuck.st || "That"} session on ${dayL(prev[stuck.id].d)} is confirmed, so its times and attendance can't change. Ask LHQ if something is wrong.`, 409);
    const add = {}; list.forEach(e => { if (prev[e.id] && nk(prev[e.id].tutor) && nk(prev[e.id].tutor) !== nk(me.name)) return; add[e.id] = Object.assign({}, e, { tutor: me.name, at: now, via: "hub" }); });
    const before = await store().get("kv/lhq_logs", { type: "json" });
    await writeKv("lhq_logs", old => mergeLogs(old, { e: add }));
    const fresh = Object.values(add).filter(e => !((before && before.e) || {})[e.id]), edits = Object.keys(add).length - fresh.length;
    /* in words, one line per kind: sessions logged, cancellations (who cancelled), SRAs given and marked (with the ARS), assessments marked and scheduled, take-home packs */
    const nm = L => { const u = [...new Set(L.map(e => e.st).filter(Boolean))]; return u.slice(0, 4).join(", ") + (u.length > 4 ? ` +${u.length - 4}` : ""); };
    const AKL = k => ({ t: "Weekly", w: "Weekly", m: "Monthly", k: "Past paper", p: "Past paper" })[k] || "Weekly";
    const pc = e => Number(e.mx) > 0 && e.sc != null && e.sc !== "" && !isNaN(Number(e.sc)) ? Number(e.sc) / Number(e.mx) * 100 : null;
    const of = t => fresh.filter(e => e.ty === t && !e.x);
    const sess = of("s"), first = sess[0] || fresh[0];
    if (sess.length) await act(me, "teaching", "log.add", `Logged ${sess.length === 1 ? "a session" : sess.length + " sessions"} · ${nm(sess)}${sess.length === 1 ? " · " + sess[0].sub + " · " + dayL(sess[0].d) : ""}`, "logs", sess[0].id, { n: sess.length });
    const canc = Object.values(add).filter(e => e.ty === "s" && !e.x && e.a === "cancelled" && e.cb && (!prev[e.id] || prev[e.id].a !== "cancelled" || prev[e.id].cb !== e.cb));
    for (const e of canc.slice(0, 10)) await act(me, "sessions", "session.cancel", `Cancelled by ${({ tutor: me.name, lhq: "LHQ", student: "the student" })[e.cb] || "?"} · ${e.st} · ${e.sub} · ${dayL(e.d)} · make-up owed`, "logs", e.id, { cb: e.cb });
    /* session confirmation (Mockup 47): one notification per student who was there (or the parent, if the parent confirms), with any new topic and its next review.
       Absent, cancelled or LHQ-only entries send nothing; no session logged, no prompt. */
    const here = sess.filter(e => ["attended", "late", "present"].includes(e.a));
    if (here.length) { const cfm = (await store().get("kv/lhq_confirmer", { type: "json" })) || {}, nx = d0 => { const x = new Date(d0 + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10); };
      for (const e of here.slice(0, 60)) { const stKey = String(e.k || "").split("|")[0], who = cfm[stKey] === "parent" ? "parent" : "student", fin = (e.fin || []).filter(Boolean);
        const ids = await idsOfFamily(stKey, who).catch(() => []); if (!ids.length) continue;
        await pushSafe(ids, "sessions", { title: `${e.sub} ${e.d === mwToday() ? "today" : dayL(e.d)} · confirm it happened`, body: fin.length ? `New topic: ${fin.slice(0, 2).join(", ")} · Review 2 on ${dayL(nx(e.d))}` : `${e.t1 || ""}${e.t2 ? "–" + e.t2 : ""} · ${me.name}`, url: "/#me" }); } }
    const gv = of("g"); if (gv.length) await act(me, "teaching", "sra.give", `Gave ${gv.length} SRA${gv.length === 1 ? "" : "s"} · ${nm(gv)}`, "logs", gv[0].id, { n: gv.length });
    const mk = Object.values(add).filter(e => e.ty === "r" && !e.x && (!prev[e.id] || prev[e.id].sc !== e.sc || prev[e.id].ars !== e.ars || prev[e.id].na !== e.na));
    if (mk.length) { const wa = mk.filter(e => !e.na && e.ars != null && e.ars !== "").length;
      await act(me, "teaching", "sra.mark", `Marked ${mk.length} SRA${mk.length === 1 ? "" : "s"} · ${wa} with the ARS · ${nm(mk)}`, "logs", mk[0].id, { n: mk.length, ars: wa, ids: mk.slice(0, 40).map(e => e.id) }); }
    const wm = {}; Object.values(add).filter(e => e.ty === "w" && !e.x && pc(e) != null && (!prev[e.id] || prev[e.id].sc !== e.sc)).forEach(e => { const k = [e.ag || e.ak, e.sub, e.d].join("|"); (wm[k] = wm[k] || []).push(e); });
    for (const L of Object.values(wm)) { const av = Math.round(L.reduce((a, e) => a + pc(e), 0) / L.length);
      await act(me, "teaching", "assess.mark", `Marked ${AKL(L[0].ak)} · ${L[0].sub} · ${dayL(L[0].d)} · ${L.length === 1 ? L[0].st + " · " + av + "%" : L.length + " students · average " + av + "%"}`, "logs", L[0].id, { n: L.length, av, ids: L.slice(0, 40).map(e => e.id) }); }
    const sc = {}; of("a").forEach(e => { const k = e.ag || e.id; (sc[k] = sc[k] || []).push(e); });
    for (const L of Object.values(sc)) await act(me, "teaching", "assess.add", `Scheduled ${AKL(L[0].ak)} · ${L[0].sub} · ${dayL(L[0].d)}${L[0].s ? " " + L[0].s : ""} · ${nm(L)}`, "logs", L[0].id, { n: L.length });
    const outs = of("p");
    if (outs.length) await act(me, "teaching", "pack.out", `Handed over ${outs.length === 1 ? "a take-home pack" : outs.length + " take-home packs"} · ${[...new Set(outs.map(e => e.st + " · " + e.sub))].slice(0, 4).join(", ")}`, "logs", outs[0].id);
    if (edits) await act(me, "teaching", "log.edit", `Changed ${edits} logged line${edits === 1 ? "" : "s"}`, "logs", null);
    return json({ ok: true, saved: Object.values(add) });
  }
  if (b.action === "report") {   // the tutor's daily report: one per tutor per day, sent again replaces it
    const r = b.report || {}, d0 = String(r.d || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d0)) return fail("The report needs a date.");
    const stuKeys = new Set([...d.keys].map(k => k.split("|")[0]));
    const txt = (v, n) => String(v || "").trim().slice(0, n);
    const req = (Array.isArray(r.req) ? r.req : []).slice(0, 20).map(q => ({ item: txt(q.item, 200), qty: txt(q.qty, 10), by: /^\d{4}-\d{2}-\d{2}$/.test(q.by || "") ? q.by : "", for: stuKeys.has(nk(q.for)) ? nk(q.for) : "" })).filter(q => q.item);
    const f = r.flag || {}, flag = stuKeys.has(nk(f.st)) ? { st: nk(f.st), why: (Array.isArray(f.why) ? f.why : []).map(w => txt(w, 30)).slice(0, 6), text: txt(f.text, 500) } : null;
    const rep = { id: "r" + nk(me.name).replace(/[^a-z0-9]/g, "") + d0.replace(/-/g, ""), d: d0, tutor: me.name, req, flag, comment: txt(r.comment, 1500), rate: [1, 2, 3, 4, 5].includes(+r.rate) ? +r.rate : 0, gaps: Math.max(0, Math.min(99, +r.gaps || 0)), hours: Math.max(0, Math.min(24, +r.hours || 0)), sent: now, at: now };
    rep.id = rep.id.slice(0, 40);
    const prevRep = (((await store().get("kv/lhq_treps", { type: "json" })) || {}).e || {})[rep.id];
    if (rep.flag && prevRep && prevRep.flag && prevRep.flag.done && prevRep.flag.st === rep.flag.st) rep.flag.done = prevRep.flag.done;   // a report sent again keeps LHQ's "dealt with"
    await writeKv("lhq_treps", old => mergeLogs(old, { e: { [rep.id]: rep } }));
    if (rep.req.length && !(prevRep && (prevRep.req || []).length)) await pushSafe([...new Set([...(await peopleWhere(p => staff(p) && !isDirector(p) && (p.perms || []).includes("acct"))).map(p => p.id), ...(await idsOfStaff("director"))])], "req", { title: `Requisition · ${me.name} · to price`, body: rep.req.map(x => x.item).join(", ").slice(0, 100), url: "/#reqs" });
    await act(me, "teaching", "report.send", `Sent the daily report for ${dayL(d0)}${rep.req.length ? " · asked for " + rep.req.map(x => x.item).join(", ") : ""}${rep.flag ? " · flagged a student" : ""}`, "tutor_reports", rep.id);
    return json({ ok: true, report: rep });
  }
  if (b.action === "avail") {   // the times this tutor can't teach: [{d, s, e, note}]
    const ok = t => /^\d{2}:\d{2}$/.test(String(t || ""));
    const L = (Array.isArray(b.blocks) ? b.blocks : []).slice(0, 40).filter(x => x && ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].includes(x.d) && ok(x.s) && ok(x.e) && x.s < x.e)
      .map(x => ({ d: x.d, s: x.s, e: x.e, note: String(x.note || "").trim().slice(0, 80) }));
    await writeKv("lhq_avail", old => Object.assign({}, old || {}, { [nk(me.name)]: L }));
    await act(me, "teaching", "avail.save", L.length ? `Set the times they can't teach: ${L.map(x => `${x.d} ${x.s}–${x.e}`).join(", ")}` : "Cleared the times they can't teach", "avail", nk(me.name));
    return json({ ok: true, avail: L });
  }
  if (b.action === "ack") {   // "Got it", "Can't make this time", or "seen" for a card they were taken off
    const cid = String(b.card || ""), s0 = ["ok", "cant", "gone"].includes(b.s) ? b.s : "", key = cid + "|" + nk(me.name);
    const card = d.cards.find(c => c.id === cid), prev = ((await store().get("kv/lhq_cardack", { type: "json" })) || {})[key];
    if (!s0 || (!card && !(s0 === "gone" && prev))) return fail("That card isn't on your list.", 404);
    if (s0 === "cant" && !String(b.note || "").trim()) return fail("Say which times don't work for you.");
    const v = { s: s0, sig: String(b.sig || "").slice(0, 2000), at: now, note: String(b.note || "").trim().slice(0, 500), st: card ? card.student : (prev || {}).st, subs: card ? card.subjects.map(x => x.name) : (prev || {}).subs || [], number: card ? card.number : (prev || {}).number };
    await writeKv("lhq_cardack", old => Object.assign({}, old || {}, { [key]: v }));
    if (s0 === "cant") await act(me, "teaching", "card.cant", `Can't make the times on ${v.number || "a tuition card"} · ${v.st}: "${v.note}"`, "documents", cid);
    if (s0 === "ok") await act(me, "teaching", "card.ok", `Acknowledged ${v.number || "a tuition card"} · ${v.st}`, "documents", cid);
    return json({ ok: true, ack: v });
  }
  if (b.action === "answer") {   // a student (or parent) said a session wasn't right: Accept, or Keep mine with a note
    const cur = await store().get("kv/lhq_logs", { type: "json" }), e0 = cur && cur.e && cur.e[String(b.id || "")];
    if (!e0 || e0.x || e0.ty !== "s" || nk(e0.tutor) !== nk(me.name)) return fail("That session isn't yours.", 404);
    if (!(e0.cf && e0.cf.s === "disputed" && e0.cf.step === "tutor")) return fail("Nothing to answer here.", 409);
    const now = Date.now(), c0 = e0.cf, note = String(b.note || "").trim().slice(0, 300);
    let patch;
    if (b.accept) {
      patch = { cf: Object.assign({}, c0, { s: "confirmed", agreed: true, step: null, by: me.name, at: now, was: { t1: e0.t1 || "", t2: e0.t2 || "", a: e0.a || "" } }) };
      if (c0.kind === "late" || c0.kind === "early") { if (c0.t1) patch.t1 = c0.t1; if (c0.t2) patch.t2 = c0.t2; }
      if (c0.kind === "none") patch.a = "cancelled";
    } else {
      if (!note) return fail("Add a note for the student.");
      patch = { cf: Object.assign({}, c0, { step: "student", tutorNote: note, tutorAt: now }) };
    }
    const next = await writeKv("lhq_logs", old => { const o = old || { e: {} }, e = Object.assign({}, o.e); e[e0.id] = Object.assign({}, e[e0.id], patch, { at: now }); return Object.assign({}, o, { e }); });
    await pushSafe((await idsOfFamily(String(e0.k || "").split("|")[0])).filter(x => x !== me.id), "answer", { title: `${(await addrMap()).get(nk(me.name)) || firstName(me.name)} ${b.accept ? "accepted" : "answered"}`, body: `${e0.sub} · ${dayL(e0.d)}${b.accept ? "" : " · “" + note.slice(0, 60) + "”"}`, url: "/#me" });
    await act(me, "sessions", b.accept ? "session.accept" : "session.keep", `${b.accept ? "Accepted" : "Kept their times on"} ${e0.st}'s ${e0.sub} · ${dayL(e0.d)}${b.accept ? "" : `: "${note}"`}`, "logs", e0.id);
    return json({ ok: true, entry: next.e[e0.id] });
  }
  if (b.action === "makeup") {   // book a make-up for one of their students, or take back one LHQ hasn't decided yet
    const hmOk = t => /^\d{2}:\d{2}$/.test(String(t || "")), id = /^[\w-]{4,40}$/.test(String(b.id || "")) ? b.id : "mu" + crypto.randomBytes(5).toString("hex");
    const cur = ((await store().get("kv/lhq_makeups", { type: "json" })) || {})[id];
    if (cur && nk(cur.tutor) !== nk(me.name)) return fail("That make-up belongs to another tutor.", 403);
    if (b.cancel) {
      if (!cur) return fail("That make-up isn't booked.", 404);
      if (cur.status === "ok") return fail("LHQ already confirmed it: ask LHQ to move or cancel it.", 409);
      await writeKv("lhq_makeups", old => { const o = Object.assign({}, old); delete o[id]; return o; });
      await act(me, "teaching", "makeup.cancel", `Took back the make-up request · ${cur.st} · ${cur.sub} · ${dayL(cur.d)}`, "makeups", id);
      return json({ ok: true });
    }
    if (!d.keys.has(String(b.k || ""))) return fail("That student isn't on your tuition cards.", 403);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(b.d || "")) || b.d < new Date(Date.now() - 864e5).toISOString().slice(0, 10)) return fail("Choose a day from today on.");
    if (!hmOk(b.s) || !hmOk(b.e) || b.s >= b.e) return fail("Check the start and end times.");
    if (cur && cur.status === "ok") return fail("LHQ already confirmed it: ask LHQ to move it.", 409);
    const [st, sub] = String(b.k).split("|"), card = d.cards.find(c => nk(c.student) === st && c.subjects.some(x => nk(x.name) === sub));
    {   // never two make-ups at once for the same student or the same tutor
      const all = Object.values((await store().get("kv/lhq_makeups", { type: "json" })) || {}).filter(m => m && m.id !== id && m.status !== "no" && m.d === b.d && m.s < b.e && b.s < m.e);
      const hit = all.find(m => nk(m.st) === st) || all.find(m => nk(m.tutor) === nk(me.name));
      if (hit) return fail(`That clashes with ${nk(hit.st) === st ? "another make-up for " + hit.st : "your make-up with " + hit.st} at ${hit.s}.`, 409);
    }
    {   // not when the tutor marked themselves not available (leave, or an entry marked "I'm not available")
      const na = (await naFor(me.id, b.d)).find(x => x.all || (x.s < b.e && b.s < x.e));
      if (na) return fail(`You marked yourself not available then (${na.kind === "leave" ? "leave" : na.t}). Choose another time.`, 409);
    }
    const v = { id, k: b.k, st: card ? card.student : st, sub: card ? card.subjects.find(x => nk(x.name) === sub).name : sub, tutor: me.name, d: b.d, s: b.s, e: b.e, why: String(b.why || "").trim().slice(0, 200), status: "asked", at: now, by: me.name };
    await writeKv("lhq_makeups", old => Object.assign({}, old || {}, { [id]: v }));
    await pushSafe(await idsOfStaff("tutors"), "confirm", { title: "Make-up to confirm", body: `${v.tutor || me.name} · ${v.st} · ${dayL(v.d)} ${v.s}`, url: "/#calendar/decide" });
    await act(me, "teaching", "makeup.book", `Asked for a make-up · ${v.st} · ${v.sub} · ${dayL(v.d)} ${v.s}–${v.e}${v.why ? " · " + v.why : ""}`, "makeups", id);
    return json({ ok: true, makeup: v });
  }
  if (b.action === "class") {
    const c = b.cls || {}, id = /^[\w-]{4,40}$/.test(String(c.id || "")) ? c.id : "cl" + crypto.randomBytes(5).toString("hex");
    const stuKeys = new Set([...d.keys].map(k => k.split("|")[0]));
    const stu = [...new Set((Array.isArray(c.stu) ? c.stu : []).map(nk).filter(k => stuKeys.has(k)))];
    const cur = (await store().get("kv/lhq_classes", { type: "json" })) || {};
    if (cur[id] && nk(cur[id].tutor) !== nk(me.name)) return fail("That class belongs to another tutor.", 403);
    if (!c.del && !String(c.name || "").trim()) return fail("Give the class a name.");
    if (!c.del && stu.length < 2) return fail("A class needs at least two of your students.");
    const cls = c.del ? Object.assign({}, cur[id] || {}, { id, del: true, at: now }) : { id, name: String(c.name).trim().slice(0, 60), sub: String(c.sub || "").trim().slice(0, 60), mode: c.mode === "online" ? "online" : "in person", stu, tutor: me.name, at: now };
    /* a new class, or a change to who is in it, waits for the Tuition Coordinator (Mockup 47); until then the tutor logs the students one by one */
    if (!c.del) { const was = cur[id], same = was && !was.pend && nk(was.sub) === nk(cls.sub) && [...(was.stu || [])].sort().join() === [...stu].sort().join(); if (same) cls.ok = was.ok || null; else cls.pend = true; }
    await writeKv("lhq_classes", old => Object.assign({}, old || {}, { [id]: Object.assign({}, cls, { by: (old && old[id] && old[id].by) || me.name }) }));
    if (cls.pend && !c.del) { const tcs = await idsOfStaff("tcoord").catch(() => []); if (tcs.length) await pushSafe(tcs, "rep", { title: "A class to confirm", body: `${me.name} · ${cls.name} · ${cls.sub} · ${stu.length} students`, url: "/#tc/cls" }); }
    await act(me, "teaching", c.del ? "class.remove" : "class.save", `${c.del ? "Removed" : cur[id] ? "Changed" : "Made"} the class ${cls.name || (cur[id] || {}).name || ""}`, "classes", id);
    return json({ ok: true, cls });
  }
  return fail("Unknown action.");
}

/* for the shared records (api/v2): whoever is signed in, any role. Until sign-in moves to the database (step 2),
   the people list in Blobs stays the source of who can sign in. */
export async function personFrom(req, context) {
  setSite((context && context.deploy && context.deploy.context) || "production", whichSite(req, context));
  if (!secret()) return null;
  return await whoIs(req);
}

/* for the email and WhatsApp functions: only someone signed in to LHQ Hub as Director or admin may send */
export async function staffFrom(req, context) {
  setSite((context && context.deploy && context.deploy.context) || "production", whichSite(req, context));
  if (!secret()) return null;
  const me = await whoIs(req);
  return me && staff(me) ? me : null;
}

/* big replies (the Director's first download is about 2 MB) go gzipped when the phone accepts it: about a tenth of the data.
   Not on Cloudflare: it compresses replies itself, and a reply already gzipped here got gzipped twice, so phones couldn't read
   anything over 8 KB (documents, money, sessions: only the small people list loaded; fixed 11 Dec) */
export const onCloudflare = () => typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";
export async function squeeze(req, r) {
  try {
    if (onCloudflare()) return r;
    if (!r || r.headers.get("content-encoding") || !/\bgzip\b/.test(req.headers.get("accept-encoding") || "") || !/json/.test(r.headers.get("content-type") || "")) return r;
    const buf = Buffer.from(await r.clone().arrayBuffer()); if (buf.length < 8192) return r;
    const h = new Headers(r.headers); h.set("content-encoding", "gzip"); h.append("vary", "Accept-Encoding"); h.delete("content-length");
    return new Response(zlib.gzipSync(buf), { status: r.status, headers: h });
  } catch { return r; }
}

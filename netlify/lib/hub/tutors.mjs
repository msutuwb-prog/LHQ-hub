// LHQ Hub server, part: tutors (split from netlify/functions/hub.mjs; see that file for the storage notes)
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
import { blobs, can, dbMode, fail, getPeople, isDirector, isPreview, json, people, putPeople, readAll, rev, setDbFlags, staff, store, storeOnDb } from "./core.mjs";
import { NOT_ON, act, dayL, familyOf, gOn, monthL, mwToday, schedSet } from "./people.mjs";
import { isTutor, nk, tutorData, writeKv } from "./data.mjs";
import { covering, idsOfStaff, idsOfTutor, moneyIds, pushSafe } from "./push.mjs";


/* ---------- Tutor KPIs (rules in site/kpi.js) ----------
   kv lhq_kpi: {obs: {id: {tutor, d, st, sub, md, c: {criterion: 1–5}, n, by, at}}, rev: {"tutor|YYYY-MM": {note, focus, until, by, at, seen}},
   left: {"student|subject|periodEnd": {why, by, at}}}. The Director writes; a tutor marks their own review seen.
   A tutor gets their own figures (Week and Month) only when the Director switches it on. */
/* SRAs on the server: the late reasons and Secure mark from Settings, and each subject's first paper for the run-up */
export async function sraSetup(SR, set) {
  set = set || (await store().get("kv/lhq_settings", { type: "json" })) || {}; SR.setConf(set.sraLate || {});
  await import("../../../site/examdata.js"); await import("../../../site/exams.js"); const EX = globalThis.EXAMS, TG = (await store().get("kv/lhq_targets", { type: "json" })) || {}, t = mwToday(), memo = new Map();
  SR.useExams(it => { if (memo.has(it.k)) return memo.get(it.k); let v = null; try { const c = EX.choice(it.k, TG, it.x); if (c && c.code) { const p = EX.firstPaper(c, set, t); v = p ? p.a : null; } } catch (e) {} memo.set(it.k, v); return v; });
  return SR;
}
export async function kpiLib() { await import("../../../site/schedule.js"); await schedSet(); await import("../../../site/sra.js"); await import("../../../site/examdata.js"); await import("../../../site/exams.js"); await sraSetup(globalThis.SRA); await import("../../../site/sreport.js"); await import("../../../site/sread.js"); globalThis.SREAD.setConf(((await store().get("kv/lhq_settings", { type: "json" })) || {}).sraRead || {}); await import("../../../site/kpi.js"); return globalThis.KPI; }
export async function kpiCtx() {
  const [logs, reps, mus, sr, tg, kp, set, fu] = await Promise.all(["lhq_logs", "lhq_treps", "lhq_makeups", "lhq_sreports", "lhq_targets", "lhq_kpi", "lhq_settings", "lhq_fu"].map(k => store().get("kv/" + k, { type: "json" })));
  const cards = (await readAll("doc/")).filter(d => d.type === "card" && !d.del);
  return { cards, entries: Object.values((logs && logs.e) || {}), treps: Object.values((reps && reps.e) || {}), makeups: Object.values(mus || {}), sreports: sr || {}, targets: tg || {}, kpi: kp || {}, set: set || {}, fu: Object.values(fu || {}), t: mwToday() };
}
export async function kpiGet(req, me) {
  if (!isTutor(me)) return fail("This part is for tutors.", 403);
  if (!(await gOn("kpi", me))) return NOT_ON();
  const K = await kpiLib(), ctx = await kpiCtx(), c = K.conf(ctx.set);
  if (!c.tutors) return json({ off: true });
  const u = new URL(req.url), type = u.searchParams.get("per") === "month" ? "month" : "week", off = Math.max(0, Math.min(52, +u.searchParams.get("off") || 0));
  let r = K.range(type, ctx.t); for (let i = 0; i < off; i++) r = K.shift(r, -1);
  const F = K.figures(ctx, me.name, r), L = K.lhq(ctx, r), st = K.status(ctx, me.name);
  K.FEEDBACK.forEach(id => { F[id] = F[id].n >= 5 ? { id, n: F[id].n, val: F[id].val, rows: [] } : { id, n: F[id].n, val: "–", few: true, rows: [] }; });   // never single answers
  F.obs.rows = F.obs.rows.map(x => Object.assign({}, x, { obs: undefined }));
  const m = ctx.t.slice(0, 7), rev = (ctx.kpi.rev || {})[nk(me.name) + "|" + m] || null;
  /* KPI bonuses: the tutor sees their progress this month (or term), live */
  let bonus = null; if (c.bonus && c.bonus.on && await gOn("kpipay", me)) { const T = (ctx.set.terms || []).find(x => x[1] <= ctx.t && x[2] >= ctx.t), br = c.bonus.every === "term" && T ? { type: "term", a: T[1], b: T[2], name: T[0] } : K.range("month", ctx.t); const B = K.bonus(ctx, me.name, br, 0); bonus = { lines: B.lines.map(l => ({ label: l.label, sub: l.sub, amt: l.amt })), total: B.total, ok: B.ok, ses: B.ses, min: B.min, cap: B.cap, every: c.bonus.every, pct: (c.bonus.rules || []).some(x => x.unit === "pct") }; }
  return json({ name: me.name, r, label: K.rangeL(r), F, L, st, c: { tg: c.tg, run: c.run, many: c.many }, rev, m, bonus, act: K.active(ctx.set) });
}
/* ---------- tutor pay (site/tpay.js): the payslip is worked out here when it's confirmed, and frozen ---------- */
export async function payLib() { await import("../../../site/schedule.js"); await schedSet(); await import("../../../site/loss.js"); await import("../../../site/marathon.js"); await import("../../../site/tpay.js"); return globalThis.TPAY; }
export async function payCtx() {
  const [logs, cls, pay, set, settle, nts, mara, mbk] = await Promise.all(["lhq_logs", "lhq_classes", "lhq_pay", "lhq_settings", "lhq_settle", "lhq_notices", "lhq_mara", "lhq_mbk"].map(k => store().get("kv/" + k, { type: "json" })));
  const docs = (await readAll("doc/")).filter(d => d && !d.del), cards = docs.filter(d => d.type === "card");
  return { cards, docs, entries: Object.values((logs && logs.e) || {}), classes: Array.isArray(cls) ? cls : Object.values(cls || {}), pay: pay || {}, set: set || {}, settle: settle || {}, notices: nts || {}, mara: mara || {}, mbk: mbk || {}, t: mwToday() };
}
export async function payGet(req, me) {
  if (!isTutor(me)) return fail("This part is for tutors.", 403);
  if (!(await gOn("pay", me))) return NOT_ON();
  const P = await payLib(), ctx = await payCtx(), tn = P.nk(me.name), m = ctx.t.slice(0, 7);
  const slips = Object.entries(ctx.pay.slips || {}).filter(([k, v]) => k.startsWith(tn + "|") && v.st !== "prepared").map(([k, v]) => Object.assign({ m: k.split("|")[1] }, v)).sort((a, b) => b.m.localeCompare(a.m));
  const cur = P.month(ctx, me.name, m);
  return json({ name: me.name, m, now: { m, paid: cur.paid, notPaid: cur.notPaid, held: cur.held, label: cur.label }, slips, place: P.placeNow(ctx.pay, me.name, ctx.t) });
}
export async function payPost(req, me) {
  const b = await req.json().catch(() => ({})), now = Date.now(), P = await payLib(), tutor = String(b.tutor || "").trim().slice(0, 80), m = String(b.m || "");
  const okM = /^\d{4}-\d{2}$/.test(m), key = P.nk(tutor) + "|" + m;
  /* KPI bonuses: the Director approves a tutor's lines for a month (Mockup 27) */
  if (b.action === "kpib") {
    if (!isDirector(me)) return fail("Only the Director approves bonuses.", 403);
    if (!(await gOn("kpipay", me))) return NOT_ON();
    if (!okM || !tutor) return fail("Which tutor and month?");
    const slip = (((await payCtx()).pay.slips) || {})[key]; if (slip && slip.st !== "prepared") return fail("That payslip is already approved. Undo it first.", 409);
    const lines = (Array.isArray(b.lines) ? b.lines : []).slice(0, 20).map(l => ({ label: String(l.label || "KPI bonus").slice(0, 80), sub: String(l.sub || "").slice(0, 120), amt: Math.max(0, Math.min(5000000, Math.round(+l.amt || 0))) })).filter(l => l.amt > 0);
    await writeKv("lhq_pay", old => { const o = Object.assign({}, old), kb = Object.assign({}, o.kpib || {}); if (b.ok && lines.length) kb[key] = { ok: true, lines, by: me.name, at: now }; else delete kb[key]; return Object.assign(o, { kpib: kb }); });
    await act(me, "pay", "pay.kpib", `${b.ok ? "Approved" : "Undid"} KPI bonus for ${tutor} · ${m}${b.ok ? " · MWK " + lines.reduce((x, l) => x + l.amt, 0).toLocaleString("en-US") : ""}`, "people", tutor);
    return json({ ok: true });
  }
  if (b.action === "sign" || b.action === "query") {
    if (!isTutor(me)) return fail("Only the tutor can do this.", 403);
    const k2 = P.nk(me.name) + "|" + m, cur = await store().get("kv/lhq_pay", { type: "json" }), sl = cur && cur.slips && cur.slips[k2];
    if (!sl || sl.st === "prepared") return fail("That payslip isn't approved yet.", 409);
    if (b.action === "sign") { if (sl.st === "signed") return json({ ok: true });
      await writeKv("lhq_pay", old => { const o = Object.assign({}, old); o.slips = Object.assign({}, o.slips); o.slips[k2] = Object.assign({}, o.slips[k2], { st: "signed", sAt: now }); return o; });
      await act(me, "pay", "payslip.sign", `${me.name} · ${monthL(m)} payslip received`, "pay", k2); return json({ ok: true }); }
    const note = String(b.note || "").trim().slice(0, 500); if (!note) return fail("Say what's wrong.");
    await writeKv("lhq_pay", old => { const o = Object.assign({}, old); o.slips = Object.assign({}, o.slips); o.slips[k2] = Object.assign({}, o.slips[k2], { q: { note, at: now } }); return o; });
    await act(me, "pay", "payslip.query", `${me.name} · ${monthL(m)} payslip queried: "${note}"`, "pay", k2);
    await pushSafe(await moneyIds(), "pay", { title: `Payslip query · ${me.name}`, body: note.slice(0, 100), url: "/#tpay" }); return json({ ok: true });
  }
  if (!(isDirector(me) || can(me, "tpay"))) return fail("You don't have permission for tutor pay.", 403);
  if (b.action === "rules" || b.action === "place" || b.action === "approve") { if (!isDirector(me)) return fail("Only the Director can do this.", 403); }
  if (b.action === "rules") {
    const R = {}; Object.keys(P.DEF).forEach(k => { if (k === "progs" || k === "trBy" || k === "paye") return; if (k === "after") { if (/^\d{2}:\d{2}$/.test(String(b.rules?.after || ""))) R.after = b.rules.after; return; }
      const v = +(b.rules || {})[k]; if (Number.isFinite(v) && v >= 0 && v <= 10000000) R[k] = v; });
    R.trBy = {}; Object.entries(b.rules?.trBy || {}).slice(0, 200).forEach(([k, v]) => { const n = +v; if (k && Number.isFinite(n) && n >= 0 && n <= 1000000) R.trBy[nk(k).slice(0, 80)] = n; });
    { const pe = b.rules?.paye || {}; R.paye = { how: ["none", "pct", "fixed"].includes(pe.how) ? pe.how : "none", v: Math.max(0, Math.min(10000000, +pe.v || 0)) }; }
    R.progs = (Array.isArray(b.rules?.progs) ? b.rules.progs : []).map(x => ({ name: String(x.name || "").trim().slice(0, 60), rate: Math.max(0, Math.min(1000000, +x.rate || 0)) })).filter(x => x.name && x.rate);
    const was = P.rules(((await payCtx()).pay) || {}), PL = { inp: "In person 1-to-1", onl: "Online 1-to-1", ginp: "In person group", gonl: "Online group", bankW: "Weekend hours use within (weeks)", cap: "Monthly cap", after: "After hours from", salary: "Salary", transport: "Transport (default a day)", lunch: "Food (weekend day)", lunchH: "Food from (hours)", overtime: "Overtime", lenTerm: "Session (term)", lenHol: "Session (holiday)", grace: "Grace (min)" };
    const ch = Object.keys(PL).filter(k => R[k] != null && String(R[k]) !== String(was[k])).map(k => `${PL[k]} ${typeof R[k] === "number" && R[k] >= 1000 ? R[k].toLocaleString("en-US") : R[k]} (was ${typeof was[k] === "number" && was[k] >= 1000 ? was[k].toLocaleString("en-US") : was[k]})`);
    await writeKv("lhq_pay", old => Object.assign({}, old, { rules: R }));
    await act(me, "pay", "pay.rules", ch.length ? "Tutor pay: " + ch.slice(0, 3).join(" · ") + (ch.length > 3 ? ` +${ch.length - 3}` : "") : "Tutor pay settings saved", "pay", null); return json({ ok: true });
  }
  if (b.action === "place") {
    if (!tutor || !["full", "part"].includes(b.p) || !/^\d{4}-\d{2}-\d{2}$/.test(String(b.from || ""))) return fail("Choose full-time or part-time and a date.");
    await writeKv("lhq_pay", old => { const o = Object.assign({}, old); o.place = Object.assign({}, o.place); const L = (o.place[P.nk(tutor)] || []).filter(x => x.from !== b.from); L.push({ p: b.p, from: b.from }); o.place[P.nk(tutor)] = L.sort((x, y) => x.from.localeCompare(y.from)); return o; });
    await act(me, "pay", "pay.place", `${tutor}: ${b.p === "full" ? "full-time" : "part-time"} from ${b.from}`, "pay", tutor); return json({ ok: true });
  }
  if (!tutor || !okM) return fail("Which tutor and month?");
  const ctx = await payCtx(), slip = (ctx.pay.slips || {})[key];
  if (b.action === "item" || b.action === "unitem") {
    if (slip) return fail("That payslip is already confirmed.", 409);
    if (b.action === "unitem") { await writeKv("lhq_pay", old => { const o = Object.assign({}, old); o.items = Object.assign({}, o.items); delete o.items[String(b.id)]; return o; }); return json({ ok: true }); }
    const kind = ["allowance", "bonus", "deduction", "advance"].includes(b.kind) ? b.kind : null, amt = Math.round(+b.amt || 0);
    if (!kind || !(amt > 0)) return fail("Choose what it is and the amount.");
    if (kind === "bonus" && !isDirector(me)) return fail("Only the Director gives bonuses.", 403);
    const id = "pi" + now.toString(36), it = { id, tutor, m, kind, amt, label: String(b.label || "").trim().slice(0, 80), note: String(b.note || "").trim().slice(0, 200), d: /^\d{4}-\d{2}-\d{2}$/.test(String(b.d || "")) ? b.d : "", by: me.name, at: now };
    await writeKv("lhq_pay", old => { const o = Object.assign({}, old); o.items = Object.assign({}, o.items, { [id]: it }); return o; });
    await act(me, "pay", "pay.item", `${kind[0].toUpperCase() + kind.slice(1)} · MWK ${amt.toLocaleString("en-US")} · ${tutor} · ${monthL(m)} payslip${it.label && it.label.toLowerCase() !== kind ? " · " + it.label : ""}`, "pay", tutor); return json({ ok: true, id });
  }
  /* payslips (agreed 21 Nov): the accountant prepares → the Director approves → the tutor ticks Received; the Director's "confirm" does both steps */
  if (b.action === "confirm" || b.action === "prepare") {
    if (slip && !(slip.st === "prepared" && isDirector(me))) return fail(slip.st === "prepared" ? "Already prepared · waiting for the Director." : "Already approved.", 409);
    if (slip) b.action = "approve";
    else {
      const x = P.month(ctx, tutor, m), snap = { tutor: x.tutor, m: x.m, label: x.label, place: x.place, lines: x.lines, total: x.total, paid: x.paid, notPaid: x.notPaid, held: x.held };
      const own = P.nk(tutor) === P.nk(me.name), dir = isDirector(me) && !own;
      await writeKv("lhq_pay", old => { const o = Object.assign({}, old); o.slips = Object.assign({}, o.slips, { [key]: Object.assign({ st: dir ? "confirmed" : "prepared", snap, by: me.name, at: now, pBy: me.name, pAt: now }, own ? { own: true } : {}, dir ? { aBy: me.name, aAt: now } : {}) }); return o; });
      if (dir) {
        await act(me, "pay", "payslip.confirm", `${tutor} · ${monthL(m)} payslip prepared and approved · MWK ${x.total.toLocaleString("en-US")}${await covering(me)}`, "pay", key);
        await pushSafe(await idsOfTutor(tutor), "pay", { title: `Payslip · ${x.label}`, body: `MWK ${x.total.toLocaleString("en-US")} · check it and tick Received`, url: "/#teach/pay" });
      } else {
        await act(me, "pay", "payslip.prepare", `${tutor} · ${monthL(m)} payslip prepared · MWK ${x.total.toLocaleString("en-US")}${own ? " · own payslip" : ""}`, "pay", key);
        await pushSafe(await idsOfStaff("director"), "pay", { title: `Payslip to approve · ${tutor}`, body: `${x.label} · MWK ${x.total.toLocaleString("en-US")}${own ? " · own payslip, check carefully" : ""}`, url: "/#tpay" });
      }
      return json({ ok: true, total: x.total, st: dir ? "confirmed" : "prepared" });
    }
  }
  if (b.action === "approve") {
    if (!slip || slip.st !== "prepared") return fail("There's nothing to approve.", 409);
    await writeKv("lhq_pay", old => { const o = Object.assign({}, old); o.slips = Object.assign({}, o.slips); o.slips[key] = Object.assign({}, o.slips[key], { st: "confirmed", aBy: me.name, aAt: now }); return o; });
    await act(me, "pay", "payslip.approve", `${tutor} · ${monthL(m)} payslip approved · MWK ${(+slip.snap.total || 0).toLocaleString("en-US")}`, "pay", key);
    await pushSafe(await idsOfTutor(tutor), "pay", { title: `Payslip · ${slip.snap.label}`, body: `MWK ${(+slip.snap.total || 0).toLocaleString("en-US")} · check it and tick Received`, url: "/#teach/pay" });
    return json({ ok: true });
  }
  if (b.action === "answer") {
    if (!slip || !slip.q) return fail("There's no query on that payslip.", 409);
    const note = String(b.note || "").trim().slice(0, 500); if (!note) return fail("Write the answer.");
    await writeKv("lhq_pay", old => { const o = Object.assign({}, old); o.slips = Object.assign({}, o.slips); o.slips[key] = Object.assign({}, o.slips[key], { q: Object.assign({}, o.slips[key].q, { ans: { note, by: me.name, at: now } }) }); return o; });
    await act(me, "pay", "payslip.answer", `${tutor} · ${monthL(m)} payslip query answered`, "pay", key);
    await pushSafe(await idsOfTutor(tutor), "pay", { title: `Payslip · your query`, body: note.slice(0, 100), url: "/#teach/pay" });
    return json({ ok: true });
  }
  if (b.action === "unconfirm") {
    if (!slip) return json({ ok: true }); if (slip.st === "signed") return fail("Received payslips stay as they are.", 409);
    if (!isDirector(me) && slip.st !== "prepared") return fail("Only the Director can reopen an approved payslip.", 403);
    await writeKv("lhq_pay", old => { const o = Object.assign({}, old); o.slips = Object.assign({}, o.slips); delete o.slips[key]; return o; });
    await act(me, "pay", "payslip.unconfirm", `${tutor} · ${monthL(m)} payslip reopened`, "pay", key); return json({ ok: true });
  }
  return fail("Unknown action.");
}
export async function kpiPost(req, me) {
  const b = await req.json().catch(() => ({})), now = Date.now(), K = await kpiLib();
  /* scores the Director enters for KPIs that aren't from Hub data */
  if (b.action === "man") {
    if (!isDirector(me)) return fail("Only the Director enters scores.", 403);
    const L = (Array.isArray(b.sc) ? b.sc : []).slice(0, 500).filter(x => /^x[a-z0-9]+$/.test(String(x.id || "")) && /^\d{4}-\d{2}$/.test(String(x.m || "")) && x.tk);
    await writeKv("lhq_kpi", old => { const o = Object.assign({}, old), man = Object.assign({}, o.man || {}); L.forEach(x => { const k = nk(x.tk).slice(0, 80) + "|" + x.m; man[x.id] = Object.assign({}, man[x.id] || {}); if (x.v == null || x.v === "") delete man[x.id][k]; else man[x.id][k] = Math.max(0, Math.min(100, +x.v || 0)); }); return Object.assign(o, { man }); });
    return json({ ok: true });
  }
  if (b.action === "seen") {
    if (!isTutor(me)) return fail("Only the tutor can mark this seen.", 403);
    const key = nk(me.name) + "|" + String(b.m || "");
    await writeKv("lhq_kpi", old => { const o = Object.assign({ rev: {} }, old); o.rev = Object.assign({}, o.rev); if (o.rev[key]) o.rev[key] = Object.assign({}, o.rev[key], { seen: now }); return o; });
    return json({ ok: true });
  }
  if (!isDirector(me) && !(b.action === "obs" && can(me, "tcoord"))) return fail("Only the Director can change tutor KPIs.", 403);
  const tutor = String(b.tutor || "").trim().slice(0, 80);
  if (b.action === "obs") {
    if (!tutor || !/^\d{4}-\d{2}-\d{2}$/.test(String(b.d || ""))) return fail("Choose the session.");
    const c = {}, setK = ((await store().get("kv/lhq_settings", { type: "json" })) || {}).kpi || {}; ((Array.isArray(setK.crit) && setK.crit.length) ? setK.crit : K.CRIT).forEach(x => { const v = +((b.c || {})[x]); if (v >= 1 && v <= 5) c[x] = v; });
    if (!Object.keys(c).length) return fail("Score at least one part.");
    const id = "ob" + now.toString(36);
    await writeKv("lhq_kpi", old => { const o = Object.assign({}, old); o.obs = Object.assign({}, o.obs, { [id]: { id, tutor, d: b.d, st: String(b.st || "").slice(0, 80), sub: String(b.sub || "").slice(0, 60), md: b.md === "online" ? "online" : "in person", c, n: String(b.n || "").trim().slice(0, 500), prog: b.prog === "mara" ? "mara" : "", by: me.name, at: now } }); return o; });
    await act(me, "tutors", "kpi", `Observation: ${tutor} · ${b.st || ""}`, "tutors", tutor);
    return json({ ok: true, id });
  }
  if (b.action === "unobs") { await writeKv("lhq_kpi", old => { const o = Object.assign({}, old); o.obs = Object.assign({}, o.obs); delete o.obs[String(b.id)]; return o; }); return json({ ok: true }); }
  if (b.action === "rev") {
    const m = String(b.m || ""); if (!tutor || !/^\d{4}-\d{2}$/.test(m)) return fail("Which month?");
    const focus = (Array.isArray(b.focus) ? b.focus : []).filter(x => K.CORE.some(c => c[0] === x)).slice(0, 2), key = nk(tutor) + "|" + m;
    await writeKv("lhq_kpi", old => { const o = Object.assign({}, old); o.rev = Object.assign({}, o.rev); const prev = o.rev[key] || {};
      o.rev[key] = { tutor, note: String(b.note || "").trim().slice(0, 1000), focus, until: /^\d{4}-\d{2}-\d{2}$/.test(String(b.until || "")) ? b.until : "", by: me.name, at: now, seen: prev.note === String(b.note || "").trim() ? prev.seen || 0 : 0 }; return o; });
    await act(me, "tutors", "kpi", `${m} review for ${tutor}`, "tutors", tutor);
    return json({ ok: true });
  }
  if (b.action === "left") {
    const key = String(b.key || "").slice(0, 200), why = ["Finished exams", "Moved", "Other"].includes(b.why) ? b.why : "";
    await writeKv("lhq_kpi", old => { const o = Object.assign({}, old); o.left = Object.assign({}, o.left); if (why) o.left[key] = { why, by: me.name, at: now }; else delete o.left[key]; return o; });
    return json({ ok: true });
  }
  return fail("Unknown action.");
}

/* ---------- Targets and exams (shared rules in site/exams.js; timetables in site/examdata.js) ----------
   kv lhq_targets: {"student|subject": {g, ex, code, as, by, role, at}} · kv lhq_myexams: {student: [{code, ex, as}]} (subjects a
   student sits outside LHQ). Targets: LHQ (Director, or admin with tutors or students), the subject's tutor, or the student.
   Parents see them. My exams: the student, or LHQ for them. */
export let TOPICS_CTX = null;
export function topicsCtx() {   // the topic lists and card rules, as the browser has them, to read a card's syllabus code and topic count
  if (TOPICS_CTX) return TOPICS_CTX;
  if (globalThis.LHQ_TOPICS_CTX) return TOPICS_CTX = globalThis.LHQ_TOPICS_CTX;   // Cloudflare: made at build time (cf/build.mjs)
  const ctx = { console }; ctx.window = ctx; vm.createContext(ctx);
  const here = path.dirname(fileURLToPath(import.meta.url));
  for (const f of ["topics.js", "card.js"]) for (const dir of [path.join(here, "../../../site"), path.join(here, "../../site"), path.join(process.cwd(), "site")]) {
    try { vm.runInContext(fs.readFileSync(path.join(dir, f), "utf8"), ctx); break; } catch (e) { /* try the next place */ }
  }
  return TOPICS_CTX = ctx;
}
export async function examLib() { await import("../../../site/examdata.js"); await import("../../../site/exams.js"); return globalThis.EXAMS; }
export const topicCount = x => { try { const c = topicsCtx(); return c.cardTopicNames ? c.cardTopicNames(JSON.parse(JSON.stringify(x))).length : 0; } catch (e) { return 0; } };
/* what the browser needs to work out targets, exams and pace for some subjects */
export async function examPack(keys, stKeys, items, ent, set) {
  const E = await examLib(), [tg, my] = await Promise.all(["lhq_targets", "lhq_myexams"].map(k => store().get("kv/" + k, { type: "json" })));
  const targets = {}, myexams = {}, T = topicsCtx().TOPICS;
  Object.entries(tg || {}).forEach(([k, v]) => { if (keys.has(k)) targets[k] = v; });
  Object.entries(my || {}).forEach(([k, v]) => { if (stKeys.has(k)) myexams[k] = v; });
  const subs = {};
  (items || []).forEach(it => { if (!keys.has(it.k)) return;
    const fin = new Set(); (ent || []).forEach(e => { if (e.k === it.k && e.ty === "s" && !e.x) (e.fin || []).forEach(f => fin.add(f)); });
    subs[it.k] = { card: E.fromCard(it.x, T), topics: topicCount(it.x), done: fin.size, from: ((it.periods || [])[0] || {}).a || it.pa || "" }; });
  return { targets, myexams, subs, set: { bands: (set || {}).bands || {}, examFix: (set || {}).examFix || {}, topicals: ((set || {}).topicals || []).filter(x => x && x.d >= mwToday()) } };
}
export async function examsPost(req, me) {
  const b = await req.json().catch(() => ({})), now = Date.now(), E = await examLib();
  const okEx = c => c && E.EXL[c.ex] && /^\d{4}$/.test(String(c.code || ""));
  const staff = isDirector(me) || can(me, "tutors") || can(me, "students");
  let kids = [];
  if (["student", "parent"].includes(me.role)) kids = await familyOf(me);
  if (b.action === "target") {
    const k = String(b.k || ""), st = k.split("|")[0];
    let who = staff ? "lhq" : null;
    if (!who && isTutor(me)) { const d = await tutorData(me); if (d.keys.has(k)) who = "tutor"; }
    if (!who && me.role === "student" && kids.some(x => x.key === st)) who = "student";
    if (!who) return fail("You can't set this target.", 403);
    const g = String(b.g || ""), ex = String(b.ex || ""), code = String(b.code || "");
    if (ex && !E.EXL[ex]) return fail("Choose the exam.");
    if (g && ex && !E.GRADES[E.scale(ex, code)].includes(g)) return fail("Choose a grade.");
    if (code && !/^\d{4}$/.test(code)) return fail("Check the syllabus code.");
    await writeKv("lhq_targets", old => { const o = Object.assign({}, old); if (!g && !ex) delete o[k]; else o[k] = { g, ex, code, as: ex === "A" ? (b.as ? 1 : 0) : 0, by: me.name, role: who, at: now }; return o; });
    await act(me, "students", "target", `Target for ${b.name || st} · ${b.sub || k.split("|")[1]}: ${g || "none"}${ex ? " · " + E.EXS[ex] + (code ? " " + code : "") : ""}`, "students", st);
    return json({ ok: true });
  }
  if (b.action === "myexams") {
    const st = String(b.st || "");
    if (!(staff || (me.role === "student" && kids.some(x => x.key === st)))) return fail("You can't change these exams.", 403);
    const list = (Array.isArray(b.list) ? b.list : []).slice(0, 30).filter(okEx).map(c => ({ code: String(c.code), ex: c.ex, as: c.ex === "A" && c.as ? 1 : 0 }));
    await writeKv("lhq_myexams", old => { const o = Object.assign({}, old); if (list.length) o[st] = list; else delete o[st]; return o; });
    return json({ ok: true });
  }
  return fail("Unknown action.");
}

/* Confirming a logged session. A session a tutor logged counts (for reports and pay) once it is confirmed: by the student
   or a parent (stage 2), by LHQ on their behalf (saying how), or on its own 48 hours after it was logged with no reply.
   A dispute holds it until LHQ settles it: the tutor's times stand, or the minutes lost are taken off. */
export const CONFIRM_HOURS = 48;
export async function confirmSession(req, me) {
  if (!can(me, "tutors")) return fail("You don't have permission to settle sessions.", 403);
  const b = await req.json().catch(() => ({})), id = String(b.id || ""), now = Date.now();
  if ((b.action === "confirm" || b.action === "dispute") && !(me.role === "student" || me.role === "parent")) return fail("Students confirm their own sessions. Until they have accounts, sessions confirm themselves 48 hours after the tutor logs them.", 403);

  const txt = (v, n) => String(v || "").trim().slice(0, n), hm = v => /^\d{1,2}:\d{2}$/.test(String(v || "")) ? v : "";
  const cur = await store().get("kv/lhq_logs", { type: "json" }), e0 = cur && cur.e && cur.e[id];
  if (!e0 || e0.x || e0.ty !== "s") return fail("That session isn't in the logs.", 404);
  if (e0.a === "absent" || e0.a === "cancelled") return fail("A missed session has nothing to confirm.");
  const was = e0.cf && e0.cf.s;
  let cf;
  // LHQ oversees: it settles disputes. Confirming and disputing is the student's (or, where LHQ allows it, a parent's) from Stage 2;
  // until then a session confirms itself 48 hours after it was logged.
  if (b.action === "confirm") {
    if (was === "disputed") return fail("This session is disputed: settle it instead.", 409);
    if (!txt(b.how, 200)) return fail("Say how it was confirmed, e.g. by phone with the parent.");
    cf = { s: "confirmed", by: me.name, at: now, how: txt(b.how, 200), onBehalf: true };
  } else if (b.action === "dispute") {
    if (was === "settled") return fail("This session was already settled.", 409);
    if (!txt(b.note, 500)) return fail("Say what was different.");
    cf = { s: "disputed", by: me.name, at: now, onBehalf: true, from: txt(b.from, 60) || "the student", note: txt(b.note, 500), t1: hm(b.t1), t2: hm(b.t2), lost: Math.max(0, Math.min(600, Math.round(+b.lost || 0))) };
  } else if (b.action === "settle") {
    if (was !== "disputed") return fail("Only a disputed session can be settled.", 409);
    const lost = b.out === "keep" ? 0 : Math.max(0, Math.min(600, Math.round(+b.lost || 0)));
    cf = Object.assign({}, e0.cf, { s: "settled", by: me.name, at: now, out: b.out === "keep" ? "keep" : "lost", lost, note2: txt(b.note, 500), disputedBy: e0.cf.by, disputedAt: e0.cf.at });
  } else return fail("Unknown action.");
  const next = await writeKv("lhq_logs", old => { const o = old || { e: {} }, e = Object.assign({}, o.e); e[id] = Object.assign({}, e[id], { cf, at: now }); return Object.assign({}, o, { e }); });
  const what = `${e0.st} · ${e0.sub} · ${dayL(e0.d)}${e0.tutor ? " with " + e0.tutor : ""}`;
  await act(me, "sessions", "session." + b.action, b.action === "confirm" ? `Confirmed ${what} for the family (${cf.how})` : b.action === "dispute" ? `Recorded a dispute: ${what} · ${cf.from}: "${cf.note}"`
    : `Settled ${what}: ${cf.out === "keep" ? "the tutor's times stand" : cf.lost + " min taken off"}`, "logs", id);
  return json({ ok: true, entry: next.e[id] });
}

/* Moving the Hub into the database (Director only): see where things are, copy, check, then switch (and back, if ever needed) */
/* Full backup (Director): everything the Hub keeps, in one file — documents, lists, money, logs, pay, balances, profiles and pictures,
   people without their passwords, and the activity record. Enough to rebuild the Hub on another service. */
export async function fullBackup(me) {
  if (!isDirector(me)) return fail("Only the Director can make a full backup.", 403);
  const s = store(), keys = (await s.list()).blobs.map(b => b.key).filter(k => !/^(lock|tmp|bak)\//.test(k)), data = {};
  for (let i = 0; i < keys.length; i += 25) await Promise.all(keys.slice(i, i + 25).map(async k => { const v = await s.get(k, { type: "json" }).catch(() => null); data[k] = v != null ? v : await s.get(k).catch(() => null); }));
  const people = (await getPeople()).map(p => { const o = {}; Object.keys(p).forEach(k => { if (!/salt|hash|pin|token|secret|code|^pv$|fails|locked/i.test(k)) o[k] = p[k]; }); return o; });
  let activity = [];
  if (dbMode()) { try { activity = await q("SELECT * FROM activity ORDER BY created_at"); } catch (e) { activity = []; } }
  const at = Date.now();
  await writeKv("lhq_bk", old => Object.assign({}, old, { at, by: me.name, n: keys.length }));
  await act(me, "settings", "backup.full", `Full backup downloaded · ${keys.length} records`, "backup", null);
  return json({ app: "LHQ Hub", kind: "full", version: 3, exportedAt: new Date(at).toISOString(), by: me.name, counts: { records: keys.length, people: people.length, activity: activity.length }, store: data, people, activity });
}
export async function countKeys(s) {
  const L = (await s.list()).blobs.map(b => b.key), c = p => L.filter(k => k.startsWith(p)).length;
  return { all: L.length, docs: c("doc/"), history: c("hist/"), deleted: c("trash/"), lists: c("kv/"), index: L.includes("index") };
}
export async function docTotals(s) {
  const docs = s.getAll ? await s.getAll("doc/") : await Promise.all((await s.list({ prefix: "doc/" })).blobs.map(b => s.get(b.key, { type: "json" })));
  const t = {}; docs.filter(Boolean).forEach(d => { const k = d.type || "quote"; t[k] = t[k] || { n: 0, amount: 0 }; t[k].n++; t[k].amount += Number(d.total || d.receivedAmt || 0) || 0; });
  return t;
}
export async function hubStore(req, me) {
  if (!isDirector(me)) return fail("Only the Director can move the Hub's storage.", 403);
  if (!dbMode()) return fail("The database isn't switched on for this site.", 410);
  const b = await req.json().catch(() => ({}));
  const status = async () => {
    const [onBlobs, onDb] = await Promise.all([countKeys(blobs()), countKeys(pgStore)]);
    const [tb, td] = await Promise.all([docTotals(blobs()), docTotals(pgStore)]);
    const same = JSON.stringify(Object.keys(tb).sort().map(k => [k, tb[k].n, Math.round(tb[k].amount)])) === JSON.stringify(Object.keys(td).sort().map(k => [k, (td[k] || {}).n, Math.round((td[k] || {}).amount || 0)]));
    return { using: storeOnDb ? "db" : "blobs", blobs: onBlobs, db: onDb, totals: { blobs: tb, db: td }, match: same && onBlobs.all === onDb.all };
  };
  if (b.action === "move") {
    if (storeOnDb && !b.replace) return fail("The Hub already uses the database. Moving again would overwrite newer work.", 409);
    const r = await copyBlobs(blobs(), { replace: !!b.replace, from: Math.max(0, +b.from || 0) });
    return json(r.more ? { moved: r, more: true, next: r.next } : Object.assign({ moved: r }, await status()));
  }
  if (!isPreview() && storeOnDb && b.unlock !== "SWITCH BACK" && (b.action === "back" || (b.action === "use" && b.to !== "db") || (b.action === "move" && b.replace))) return fail("The live Hub stays on the database. This switch is locked.", 423);
  if (b.action === "back") {   // before switching back: copy the database into the old storage, so nothing saved since is lost
    const r = await copyToBlobs(blobs(), { from: Math.max(0, +b.from || 0) });
    return json(r.more ? { back: r, more: true, next: r.next } : Object.assign({ back: r }, await status()));
  }
  if (b.action === "use") {
    const to = b.to === "db" ? "db" : "blobs";
    if (to === "db" && !(await pgStore.get("index"))) return fail("Copy the Hub into the database first.", 409);
    await q("INSERT INTO settings (id, key, scope, value) VALUES ('set_hub_store', 'hub_store', 'staff', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, del = false", [JSON.stringify(to)]);
    setDbFlags(to === "db");
    return json(await status());
  }
  return json(await status());
}

/* Preview only: replace everything with demo data, or empty it. Never on the live site. */
/* the database's own tables (students, families, sessions, money…) are emptied too, on a preview only (19 Dec: "Remove demo data" left them) */
const WIPE_TABLES = ["activity", "assessments", "attendance", "classes", "doc_history", "doc_trash", "documents", "events", "feedback", "group_students", "groups", "guardians", "hub_rows", "logs", "makeups", "marks", "money", "ops", "pay_items", "pay_profiles", "payslips", "periods", "reports", "requisitions", "sessions", "slots", "sras", "students", "tutor_reports"];
export async function wipe(keepPeople) {
  const s = store();
  if (dbMode() && isPreview()) {
    const have = new Set((await q("SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema()")).map(r => r.table_name));
    const T = WIPE_TABLES.filter(t => have.has(t)); if (T.length) await q(`TRUNCATE TABLE ${T.map(t => '"' + t + '"').join(", ")} CASCADE`);
  }
  /* the feature switches survive emptying and demo data (20 Dec: Card sets kept turning itself off) */
  const gate = ((await s.get("kv/lhq_settings", { type: "json" }).catch(() => null)) || {}).gate;
  for (const prefix of ["doc/", "hist/", "trash/", "kv/", "fails/"]) { if (s.clear) { await s.clear(prefix); continue; } const { blobs } = await s.list({ prefix }); for (const b of blobs) await s.delete(b.key); }
  if (gate) await s.setJSON("kv/lhq_settings", { gate });
  await s.delete("index");
  const list = (await getPeople()).filter(p => keepPeople(p));
  await putPeople(list);
  return list;
}

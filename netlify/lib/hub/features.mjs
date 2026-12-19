// LHQ Hub server, part: features (split from netlify/functions/hub.mjs; see that file for the storage notes)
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
import { idsOfFamily, idsOfStaff, idsOfTutor, peopleWhere, pushSafe } from "./push.mjs";
import { addDaysIso, isAdv } from "./lists.mjs";
import { can, fail, getPeople, isDirector, json, mergeBal, people, readAll, rev, staff, store } from "./core.mjs";
import { isTutor, nk, writeKv } from "./data.mjs";
import { act, dayL, money, mwToday } from "./people.mjs";
import { kidsOf } from "./team.mjs";


/* ===== The Business Advisor (Mockups 33–33c): comments on figures, actions, and the board report sent on the 1st or the 3rd =====
   lhq_adv {c: {id: {fig, label, ym, text, by, byId, at, parent, st: open|answered}}, a: {id: {t, owner, ownerId, due, from, st: open|done, at, by, doneAt}}} */
export async function advIds() { return (await peopleWhere(p => isAdv(p))).map(p => p.id); }

/* ---------- bank statements (Mockup 34, approved 5 Dec 2026) ----------
   The page reads the PDF and the Director or the Accountant reviews it; this adds the result in one go:
   money out → lhq_spend, money in → lhq_income (family payments as "Fees (from bank)"), month-end balances → lhq_bal (never over a
   figure someone entered), the import, rules and known payers → lhq_bank {imp: {id: {...}}, rules: [...], payers: {payer: student}}.
   Entries carry src "bank" and imp <id>, so an import can be undone. Rows already in (same id) are skipped, so a statement that
   overlaps an earlier one adds nothing twice. */
export const BANK_IN = { "Family payment": "Fees (from bank)", "Sublet income (ended)": "Rent from tenant", "Owner money in": "Owner investment", "Loan received": "Loan received", "Other income": "Other income" };
export async function bankPost(req, me) {
  if (!(isDirector(me) || can(me, "acct"))) return fail("For the Director and the Accountant.", 403);
  const b = await req.json().catch(() => ({})), now = Date.now(), txt = (v, n = 200) => String(v == null ? "" : v).trim().slice(0, n);
  const book = (await store().get("kv/lhq_bank", { type: "json" })) || {};
  const cleanRules = L => (Array.isArray(L) ? L : []).slice(0, 200).map(x => ({ id: txt(x.id, 30), w: txt(x.w, 200), c: txt(x.c, 60), kind: x.kind === "in" ? "in" : "out", on: ["type", "key"].includes(x.on) ? x.on : "note", x: txt(x.x, 80) })).filter(x => x.id && x.w && x.c);
  const cleanPay = o => Object.fromEntries(Object.entries(o && typeof o === "object" ? o : {}).slice(0, 2000).map(([k, v]) => [txt(k, 80).toLowerCase(), txt(v, 80)]).filter(([k, v]) => k && v));
  if (b.action === "book") {
    await writeKv("lhq_bank", o => Object.assign({}, o, b.rules ? { rules: cleanRules(b.rules) } : {}, b.payers ? { payers: cleanPay(b.payers) } : {}));
    return json({ ok: true });
  }
  if (b.action === "add") {
    const I = b.imp || {}, id = "im" + crypto.randomBytes(4).toString("hex"), rows = (Array.isArray(b.rows) ? b.rows : []).slice(0, 6000), acct = txt(b.acct, 40);
    if (!rows.length) return fail("Nothing to add.");
    if (rows.some(r => !r || !/^\d{4}-\d{2}-\d{2}$/.test(r.d || "") || !isFinite(+r.amt) || !r.cat || !r.id)) return fail("Some lines have no date, amount or category.");
    const spend = {}, inc = {}; let nS = 0, nI = 0, skip = 0, tIn = 0, tOut = 0;
    const [oldS, oldI] = await Promise.all(["lhq_spend", "lhq_income"].map(k => store().get("kv/" + k, { type: "json" }).then(v => v || {})));
    for (const r of rows) {
      const eid = txt(r.id, 60), amt = Math.round(Math.abs(+r.amt) * 100) / 100;
      if (r.cat === "Not LHQ money" || r.match) { skip++; continue; }
      if ((oldS[eid] && !oldS[eid].del) || (oldI[eid] && !oldI[eid].del)) { skip++; continue; }
      const e = { id: eid, date: r.d, amount: amt, what: txt(r.n, 160), method: "Bank transfer", acct, src: "bank", imp: id, by: me.name, at: now };
      if (+r.amt > 0) { const cat = BANK_IN[r.cat]; if (!cat) { skip++; continue; } inc[eid] = Object.assign(e, { cat, student: txt(r.stu, 80), from: txt(r.payer, 80) }); nI++; tIn += amt; }
      else { spend[eid] = Object.assign(e, { cat: txt(r.cat, 60), to: txt(r.who, 80) }); nS++; tOut += amt; }
    }
    if (nS) await writeKv("lhq_spend", o => Object.assign({}, o, spend));
    if (nI) await writeKv("lhq_income", o => Object.assign({}, o, inc));
    let nB = 0;
    if (acct && b.ends && typeof b.ends === "object") await writeKv("lhq_bal", o => { const n = mergeBal(o, {}); Object.values(b.ends).slice(0, 120).forEach(x => { if (!x || !/^\d{4}-\d{2}-\d{2}$/.test(x.d || "") || !isFinite(+x.v)) return; const day = n.d[x.d] = Object.assign({}, n.d[x.d]); if (!day[acct] || day[acct].v == null) { day[acct] = { v: +x.v, by: me.name + " (bank statement)", at: now }; nB++; } }); return n; });
    const rec = { id, from: txt(I.from, 10), to: txt(I.to, 10), open: +I.open || 0, close: +I.close || 0, lines: +I.lines || 0, rev: +I.rev || 0, chgN: +I.chgN || 0, file: txt(I.file, 120), bank: txt(I.bank, 40) || "NBM", acct, nS, nI, nB, skip, tIn, tOut, at: now, by: me.name };
    await writeKv("lhq_bank", o => Object.assign({}, o, { imp: Object.assign({}, (o || {}).imp, { [id]: rec }) }, b.rules ? { rules: cleanRules(b.rules) } : {}, b.payers ? { payers: Object.assign({}, (o || {}).payers, cleanPay(b.payers)) } : {}));
    await act(me, "money", "bank.import", `Added a bank statement · ${rec.from} to ${rec.to} · ${nI} in (${money(tIn)}), ${nS} out (${money(tOut)})${skip ? " · " + skip + " already in" : ""}`, "money", id);
    return json({ ok: true, id, nS, nI, nB, skip });
  }
  if (b.action === "undo") {
    const rec = ((book.imp || {})[b.id]);
    if (!rec || rec.undone) return fail("Not found.");
    if (now - rec.at > 30 * 864e5) return fail("Imports can be undone for 30 days.");
    const gone = o => { const n = Object.assign({}, o); Object.entries(n).forEach(([k, e]) => { if (e && e.imp === b.id && !e.del) n[k] = Object.assign({}, e, { del: true, at: now }); }); return n; };
    await writeKv("lhq_spend", gone); await writeKv("lhq_income", gone);
    await writeKv("lhq_bal", o => { const n = mergeBal(o, {}); Object.keys(n.d || {}).forEach(d => { Object.entries(n.d[d] || {}).forEach(([a, x]) => { if (x && x.v != null && x.at === rec.at && /bank statement/.test(x.by || "")) { n.d[d] = Object.assign({}, n.d[d], { [a]: { v: null, by: me.name + " (undone)", at: now } }); } }); }); return n; });
    await writeKv("lhq_bank", o => { const n = Object.assign({}, o); n.imp = Object.assign({}, n.imp, { [b.id]: Object.assign({}, rec, { undone: now, undoneBy: me.name }) }); return n; });
    await act(me, "money", "bank.undo", `Undid the bank statement ${rec.from} to ${rec.to}`, "money", b.id);
    return json({ ok: true });
  }
  return fail("Unknown action.");
}

/* ---------- trackers to print (Mockup 36, approved 5 Dec 2026) ----------
   lhq_trk {id: {id, st, key (student, if they have an account), acct, sub, tutor, src: "tutor"|"marathon", bk, gap, cap, off, self, late,
   startBy, topics: [{t, d, s, pg, done: {n: {on, ars, arsOf, sra, sraOf, self, by, at}}, mv: {n: date}}], by, at}}. Tutors, the L&S
   Coordinator and staff make them; families see their own and, when self-marking is on, record their marks. */
/* ---------- Help (Mockup 37d): Welcome to LHQ, the tour, Getting started, page help, questions and words ----------
   lhq_help: the Director's edits (they replace LHQ's text section by section); lhq_helpme: each person's ticks
   (Welcome version accepted or seen, Getting started steps, tour); lhq_helpsg: suggestions from the coordinators. Server-only. */
export async function helpLib() { await import("../../../site/help.js"); return globalThis.HELP; }
export const helpEd = me => isDirector(me), helpSug = me => !isDirector(me) && (can(me, "lsc") || can(me, "tcoord"));
export async function helpGet(req, me) {
  const H = await helpLib(), u = new URL(req.url), c = (await store().get("kv/lhq_help", { type: "json" })) || {}, M = (await store().get("kv/lhq_helpme", { type: "json" })) || {};
  const out = { c, me: M[me.id] || {}, kind: H.kindOf(me) };
  if (helpEd(me) || helpSug(me)) { const S = (await store().get("kv/lhq_helpsg", { type: "json" })) || {}; out.sg = Object.values(S).filter(x => x && (x.st === "wait" || x.at > Date.now() - 30 * 864e5)).filter(x => helpEd(me) || x.byId === me.id).sort((a, b) => b.at - a.at).slice(0, 60); }
  if (u.searchParams.get("person") && isDirector(me)) out.person = M[u.searchParams.get("person")] || {};
  if (u.searchParams.get("prog") && (isDirector(me) || can(me, "tutors") || can(me, "lsc") || can(me, "tcoord"))) {
    const C = H.content(c), since = Date.now() - 30 * 864e5, all = u.searchParams.get("prog") === "all";
    out.prog = (await getPeople()).filter(p => p && p.active !== false && p.role !== "director" && (all || (p.added || 0) >= since) && (isDirector(me) || can(me, "tutors") || ["student", "parent"].includes(p.role))).map(p => {
      const k = H.kindOf(p), m = M[p.id] || {}, st = H.stepsFor(C, k).filter(x => H.isOn(C, k, "steps") || x.k === "welcome"), done = st.filter(x => (m.gs || {})[x.k] || (x.k === "welcome" && m.ack));
      const hw = H.howFor ? H.howFor(C, k) : [], hr = m.how || {}, howN = hw.filter(c0 => hr[c0.id]).length, howUp = hw.filter(c0 => hr[c0.id] && hr[c0.id] !== H.hashOf(c0)).length;
      return { id: p.id, name: p.name, role: p.role, kind: k, added: p.added || 0, seen: p.seen || 0, status: p.status || "", steps: st.length, done: done.length, ack: m.ack || null, v: H.version(C, k), acc: H.ACCEPT.includes(k), how: hw.length ? { n: hw.length, read: howN, up: howUp } : null }; }).sort((a, b) => b.added - a.added);
  }
  return json(out);
}
export async function helpPost(req, me) {
  const H = await helpLib(), b = await req.json().catch(() => ({})), now = Date.now(), txt = (v, n) => String(v == null ? "" : v).slice(0, n);
  const viewing = !!req.headers.get("x-lhq-as");
  const meWrite = async change => { if (viewing) return; await writeKv("lhq_helpme", o => { const n = Object.assign({}, o), m = Object.assign({ gs: {} }, n[me.id]); change(m); n[me.id] = m; return n; }); };
  if (b.action === "ack") {   // Welcome to LHQ: students and parents tick "I understand my part"; staff are shown it
    const c = (await store().get("kv/lhq_help", { type: "json" })) || {}, k = H.kindOf(me), v = H.version(H.content(c), k);
    await meWrite(m => { m.ack = { v, at: now, by: H.ACCEPT.includes(k) ? "tick" : "seen" }; m.gs = Object.assign({}, m.gs, { welcome: now }); });
    return json({ ok: true, ack: { v, at: now } });
  }
  if (b.action === "later") { const c = (await store().get("kv/lhq_help", { type: "json" })) || {}, v = H.version(H.content(c), H.kindOf(me)); await meWrite(m => { m.later = { v, at: now }; }); return json({ ok: true }); }
  if (b.action === "howread") {   // How LHQ works (D4): the cards read, each with its fingerprint (a changed card shows Updated)
    const h = {}; Object.entries(b.h || {}).slice(0, 40).forEach(([k, v]) => { h[txt(k, 20)] = txt(v, 20); });
    await meWrite(m => { m.how = Object.assign({}, m.how, h); if (b.all) { m.gs = Object.assign({}, m.gs); if (!m.gs.howlhq) m.gs.howlhq = now; } });
    return json({ ok: true });
  }
  if (b.action === "gs") {   // a Getting started step done (or the card hidden)
    const k = txt(b.k, 20); if (!(k in H.STEP) && k !== "hide") return fail("Which step?");
    await meWrite(m => { m.gs = Object.assign({}, m.gs); if (!m.gs[k]) m.gs[k] = now; });
    return json({ ok: true });
  }
  /* page tips (Mockup 40): seen, on or off, see again; the Director can switch them off for a person, or start their Getting started again */
  if (b.action === "tip") { const k = txt(b.k, 60); if (!k) return fail("Which page?"); await meWrite(m => { m.tips = Object.assign({}, m.tips, { [k]: now }); }); return json({ ok: true }); }
  if (b.action === "tips") { await meWrite(m => { m.tipsOff = !b.on; }); return json({ ok: true }); }
  if (b.action === "tipsreset") { await meWrite(m => { m.tips = {}; }); return json({ ok: true }); }
  if (b.action === "tipsfor" || b.action === "gsreset") {
    if (!isDirector(me)) return fail("Only the Director changes this.", 403);
    const id = txt(b.id, 60), who = (await getPeople()).find(p => p && p.id === id); if (!who) return fail("Who?", 404);
    await writeKv("lhq_helpme", o => { const n = Object.assign({}, o), m = Object.assign({ gs: {} }, n[id]);
      if (b.action === "tipsfor") m.dirOff = !!b.off; else m.gs = {}; n[id] = m; return n; });
    await act(me, "settings", b.action === "tipsfor" ? "help.tips" : "help.gsreset", b.action === "tipsfor" ? `Page tips ${b.off ? "off" : "their choice"} · ${who.name}` : `Getting started from the start · ${who.name}`, "person", id);
    return json({ ok: true });
  }
  const sec = txt(b.sec, 10), key = txt(b.key, 80);
  const clean = v => v == null ? null : JSON.parse(JSON.stringify(v, (kk, x) => typeof x === "string" ? x.slice(0, 2000) : x));
  if (b.action === "save" || b.action === "suggest") {
    if (!H.SECS.includes(sec)) return fail("Which part?");
    if (b.action === "save" && !helpEd(me)) return fail("Only the Director edits help. Suggest a change instead.", 403);
    if (b.action === "suggest" && !(helpEd(me) || helpSug(me))) return fail("Not available.", 403);
    const val = clean(b.val); if (JSON.stringify(val || "").length > 60000) return fail("Too long.");
    if (b.action === "save") {
      await writeKv("lhq_help", o => H.applyTo(o, sec, key, val, { ver: !!b.ver, del: !!b.del, order: Array.isArray(b.order) ? b.order.map(x => txt(x, 80)) : null }));
      await act(me, "settings", "help.edit", `Help edited · ${sec}${key ? " · " + key : ""}${b.ver ? " · new version" : ""}`, "settings", sec);
      return json({ ok: true });
    }
    const c = (await store().get("kv/lhq_help", { type: "json" })) || {}, was = H.valueAt(H.content(c), sec, key);
    const r = { id: "hs" + crypto.randomBytes(4).toString("hex"), sec, key, val, was: clean(was), del: !!b.del, why: txt(b.why, 300), label: txt(b.label, 120), by: me.name, byId: me.id, at: now, st: "wait" };
    await writeKv("lhq_helpsg", o => Object.assign({}, o, { [r.id]: r }));
    const dir = (await getPeople()).filter(p => p && p.role === "director").map(p => p.id);
    pushSafe(dir, "decide", { title: "Help change suggested", body: `${me.name} · ${r.label || sec}`, url: "/#set/helped" });
    await act(me, "settings", "help.suggest", `Help change suggested · ${r.label || sec}`, "settings", r.id);
    return json({ ok: true, sg: r });
  }
  if (b.action === "decide") {
    if (!helpEd(me)) return fail("The Director decides.", 403);
    const S = (await store().get("kv/lhq_helpsg", { type: "json" })) || {}, r = S[txt(b.id, 40)];
    if (!r || r.st !== "wait") return fail("That suggestion isn't waiting.", 404);
    const ok = !!b.ok, val = b.val !== undefined ? clean(b.val) : r.val, note = txt(b.note, 300);
    if (!ok && !note) return fail("Say why not.");
    if (ok) await writeKv("lhq_help", o => H.applyTo(o, r.sec, r.key, val, { del: r.del, ver: !!b.ver }));
    await writeKv("lhq_helpsg", o => Object.assign({}, o, { [r.id]: Object.assign({}, r, { st: ok ? "ok" : "no", dec: { by: me.name, at: now, note, changed: b.val !== undefined } }) }));
    pushSafe([r.byId], "decide", { title: ok ? "Help change approved" : "Help change declined", body: `${r.label || r.sec}${ok ? "" : " · " + note}`, url: "/#set/helped" });
    await act(me, "settings", ok ? "help.approve" : "help.decline", `Help change ${ok ? "approved" : "declined"} · ${r.label || r.sec}`, "settings", r.id);
    return json({ ok: true });
  }
  return fail("Unknown action.");
}
export async function trkLib() { await import("../../../site/trk.js"); return globalThis.TRK; }
export const trkMay = me => staff(me) && (isDirector(me) || can(me, "lsc") || can(me, "tutors") || can(me, "students") || can(me, "tcoord"));
export function trkSees(T, me, kids) { if (!T || T.del) return false; if (["student", "parent"].includes(me.role)) return !!T.key && kids.includes(T.key); if (trkMay(me)) return true; return isTutor(me) && (nk(T.tutor) === nk(me.name) || T.by === me.name); }
/* an approved spacing: the LHQ default and programmes in Settings; a student's in lhq_trkset (their trackers follow, marked to
   reprint); a tracker's on the tracker itself. Marks already in keep their review. */
export async function trkApply(r, me, set) {
  if (r.level === "lhq" || r.level === "prog") {
    await writeKv("lhq_settings", o => { const n2 = Object.assign({}, o), t = Object.assign({}, n2.trk); if (r.level === "lhq") t.rev = r.rev; else t.prog = Object.assign({}, t.prog, { [r.target]: r.rev }); n2.trk = t; return n2; });
    return;
  }
  if (r.level === "stu") await writeKv("lhq_trkset", o => { const n2 = Object.assign({ stu: {}, req: {} }, o); n2.stu = Object.assign({}, n2.stu, { [r.target]: { rev: r.rev, by: me.name, at: Date.now() } }); return n2; });
  await writeKv("lhq_trk", o => { const n2 = Object.assign({}, o);
    Object.values(n2).forEach(T => { if (!T || T.del) return; if ((r.level === "trk" && T.id === r.target) || (r.level === "stu" && T.key === r.target)) n2[T.id] = Object.assign({}, T, { rev: r.rev, rp: Date.now() }); });
    return n2; });
}
export async function trkGet(req, me) {
  const A = (await store().get("kv/lhq_trk", { type: "json" })) || {}, kids = kidsOf(me).map(nk);
  const S = (await store().get("kv/lhq_trkset", { type: "json" })) || {}, set = ((await store().get("kv/lhq_settings", { type: "json" })) || {}).trk || {};
  const fam = ["student", "parent"].includes(me.role), R = Object.values(S.req || {});
  const reqs = fam ? [] : R.filter(r => r.byId === me.id || (r.st === "wait" && trkDecider(r, set) === "dir" && isDirector(me)) || (r.st === "wait" && trkDecider(r, set) === "tc" && (can(me, "tcoord") || isDirector(me))) || isDirector(me)).sort((a, b) => b.at - a.at).slice(0, 100);
  return json({ trk: Object.values(A).filter(T => trkSees(T, me, kids)), reqs, stu: fam ? {} : (S.stu || {}), conf: { rev: TRKDEF(set), prog: set.prog || {}, dirOK: set.dirOK !== false, copyMe: set.copyMe !== false } });
}
/* spacing (Mockup 36c, agreed 6 Dec): LHQ default and programme spacing belong to the Director; a student's or a tracker's is the
   Tuition Coordinator's call, unless "Director approves" is on (the default until the TC takes the role fully) or the TC is
   proposing for their own student. The L&S Coordinator and tutors suggest. */
export const TRKDEF = set => Array.isArray(set.rev) && set.rev.length >= 2 ? set.rev : [0, 1, 3, 7, 14, 30, 60];
export function trkDecider(r, set) { if (r.level === "lhq" || r.level === "prog") return "dir"; if (set.dirOK !== false || r.own) return "dir"; return "tc"; }
export async function trkPost(req, me) {
  const b = await req.json().catch(() => ({})), now = Date.now(), txt = (v, n = 120) => String(v == null ? "" : v).trim().slice(0, n), TR = await trkLib(), t = mwToday(), kids = kidsOf(me).map(nk);
  const A = (await store().get("kv/lhq_trk", { type: "json" })) || {}, T0 = A[txt(b.id, 40)];
  const D = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? String(v) : "";
  const set = ((await store().get("kv/lhq_settings", { type: "json" })) || {}).trk || {};
  if (b.action === "save") {
    if (!(trkMay(me) || isTutor(me))) return fail("For tutors and LHQ.", 403);
    if (T0 && !trkSees(T0, me, kids)) return fail("Not yours.", 403);
    const st = txt(b.st, 80); if (!st) return fail("Whose tracker?");
    const topics = (Array.isArray(b.topics) ? b.topics : []).map(x => ({ t: txt(x.t, 100), s: D(x.s), pg: txt(x.pg, 80) })).filter(x => x.t).slice(0, 80);
    if (!topics.length) return fail("Add the topics.");
    const people = await getPeople(), acct = people.find(p => p && p.role === "student" && nk(p.name) === nk(st));
    const TS = (await store().get("kv/lhq_trkset", { type: "json" })) || {}, prog = txt(b.prog, 60);
    const rev = T0 && TR.okRev(T0.rev) ? T0.rev : T0 ? TR.OLD : (((TS.stu || {})[nk(st)] || {}).rev || (prog && (set.prog || {})[prog]) || TRKDEF(set));
    const T = { id: T0 ? T0.id : "tk" + crypto.randomBytes(4).toString("hex"), st, key: nk(st), acct: acct ? 1 : 0, rev, prog: prog || (T0 || {}).prog || "", capMode: b.capMode === "custom" ? "custom" : "auto", sub: txt(b.sub, 60), tutor: txt(b.tutor, 80) || (isTutor(me) && !staff(me) ? me.name : ""), src: b.src === "marathon" ? "marathon" : "tutor", bk: txt(b.bk, 40),
      gap: Math.max(1, Math.min(7, +b.gap || 2)), cap: Math.max(1, Math.min(8, +b.cap || (b.src === "marathon" ? +set.capM || 4 : +set.cap || 3))), off: (Array.isArray(b.off) ? b.off : []).map(Number).filter(n => n >= 0 && n <= 6), self: b.self ? 1 : 0, late: Math.max(2, Math.min(7, +set.late || 3)), startBy: Math.max(1, Math.min(10, +set.startBy || 4)), first: D(b.first) || t, by: T0 ? T0.by : me.name, at: now };
    /* the student's other trackers count towards the daily limit */
    const busy = TR.loadOf(Object.values(A).filter(x => x && !x.del && x.id !== T.id && x.key === T.key), t);
    const fixed = T.src === "marathon" || topics.every(x => x.s), tin = fixed ? topics.map(x => ({ t: x.t, earliest: x.s || T.first })) : topics.map(x => ({ t: x.t }));
    const popt = fixed ? { startBy: T.startBy, busy, rev: T.rev } : { gap: T.gap, off: T.off, busy, from: T.first, rev: T.rev };
    if (T.capMode === "auto") { const ac = TR.autoCap(tin, Object.assign({ fixed }, popt)); T.cap = ac.pick; }
    const P = fixed ? TR.placeSoon(tin, Object.assign({ cap: T.cap }, popt)) : TR.place(tin, Object.assign({ cap: T.cap }, popt));
    const old = new Map(((T0 || {}).topics || []).map(x => [nk(x.t), x]));
    T.topics = P.out.map((o, i) => { const was = old.get(nk(o.t)); return Object.assign({ t: o.t, d: was && Object.keys(was.done || {}).length ? was.d : o.d, s: topics[i].s || "", pg: topics[i].pg || "" }, was ? { done: was.done || {}, mv: was.mv || {} } : { done: {}, mv: {} }); });
    T.max = P.max; T.end = P.end; T.over = !!P.over;
    await writeKv("lhq_trk", o => Object.assign({}, o, { [T.id]: T }));
    if (!T0) await act(me, "teaching", "trk.new", `New tracker · ${T.st}${T.sub ? " · " + T.sub : ""} · ${T.topics.length} topics`, "teaching", T.id);
    return json({ ok: true, trk: T });
  }
  /* spacing: suggest a change (anyone who makes trackers), or decide one (the Director; the TC when it's theirs to decide) */
  if (b.action === "suggest") {
    if (!(trkMay(me) || isTutor(me))) return fail("For tutors and LHQ.", 403);
    const level = ["trk", "stu", "prog", "lhq"].includes(b.level) ? b.level : "trk";
    const rev = [0].concat((Array.isArray(b.rev) ? b.rev : []).map(Number).filter(n => Number.isInteger(n) && n > 0 && n <= 365)).filter((x, i, a) => a.indexOf(x) === i).sort((x, y) => x - y);
    if (!TR.okRev(rev) || rev.length < 3) return fail("Give at least two review days after the Learning Day, each later than the one before.");
    let target = "", label = "";
    if (level === "trk") { if (!T0 || !trkSees(T0, me, kids)) return fail("Which tracker?", 404); target = T0.id; label = T0.st + (T0.sub ? " · " + T0.sub : ""); }
    if (level === "stu") { target = nk(b.target || (T0 || {}).st); label = txt(b.target || (T0 || {}).st, 80); if (!target) return fail("Which student?"); }
    if (level === "prog") { target = txt(b.target, 60); label = target; if (!target) return fail("Which programme?"); }
    if (level === "lhq") label = "LHQ default";
    const why = txt(b.why, 300);
    const people = await getPeople(), cards = (await readAll("doc/")).filter(d => d && !d.del && d.type === "card");
    const own = can(me, "tcoord") && !isDirector(me) && (level === "stu" || level === "trk") && cards.some(c => nk(c.student) === nk(level === "trk" ? T0.st : label) && (c.subjects || []).some(x => nk(x.tutor) === nk(me.name)));
    const r = { id: "sp" + crypto.randomBytes(4).toString("hex"), level, target, label, rev, from: level === "trk" ? TR.revOf(T0) : level === "lhq" ? TRKDEF(set) : level === "prog" ? ((set.prog || {})[target] || TRKDEF(set)) : null, why, by: me.name, byId: me.id, at: now, st: "wait", own: own ? 1 : 0 };
    const who = trkDecider(r, set), now2 = isDirector(me) || (who === "tc" && can(me, "tcoord"));
    if (now2) { r.st = "ok"; r.dec = { by: me.name, at: now, note: "" }; }
    await writeKv("lhq_trkset", o => { const n2 = Object.assign({ stu: {}, req: {} }, o); n2.req = Object.assign({}, n2.req, { [r.id]: r }); return n2; });
    if (now2) await trkApply(r, me, set);
    else { const dir = people.filter(p => p && p.role === "director").map(p => p.id), tc = people.filter(p => p && staff(p) && (p.perms || []).includes("tcoord")).map(p => p.id);
      pushSafe(who === "dir" ? dir : tc, "decide", { title: "Spacing change to decide", body: `${me.name} · ${label}: ${rev.slice(1).join(", ")} days`, url: "/#trk/ok" }); }
    await act(me, "teaching", now2 ? "trk.spacing" : "trk.suggest", `${now2 ? "Spacing set" : "Spacing suggested"} · ${label}: ${rev.slice(1).join(", ")}`, "teaching", r.id);
    return json({ ok: true, req: r, applied: now2 });
  }
  if (b.action === "decide") {
    const S = (await store().get("kv/lhq_trkset", { type: "json" })) || {}, r = (S.req || {})[txt(b.rid, 40)];
    if (!r || r.st !== "wait") return fail("That change isn't waiting.", 404);
    const who = trkDecider(r, set);
    if (!(isDirector(me) || (who === "tc" && can(me, "tcoord") && r.byId !== me.id))) return fail(who === "dir" ? "The Director decides this one." : "The Tuition Coordinator decides this one.", 403);
    const ok = !!b.ok, dec = { by: me.name, at: now, note: txt(b.note, 300) };
    if (!ok && !dec.note) return fail("Say why not.");
    await writeKv("lhq_trkset", o => { const n2 = Object.assign({ stu: {}, req: {} }, o); n2.req = Object.assign({}, n2.req, { [r.id]: Object.assign({}, r, { st: ok ? "ok" : "no", dec }) }); return n2; });
    if (ok) await trkApply(r, me, set);
    pushSafe([r.byId], "decide", { title: ok ? "Spacing change approved" : "Spacing change declined", body: `${r.label}${ok ? "" : " · " + dec.note}`, url: "/#trk" });
    if (set.copyMe !== false && !isDirector(me)) { const dir = (await getPeople()).filter(p => p && p.role === "director").map(p => p.id); pushSafe(dir, "decide", { title: `${me.name} ${ok ? "approved" : "declined"} a spacing change`, body: `${r.label}: ${r.rev.slice(1).join(", ")} days`, url: "/#trk/ok" }); }
    await act(me, "teaching", ok ? "trk.approve" : "trk.decline", `Spacing ${ok ? "approved" : "declined"} · ${r.label}: ${r.rev.slice(1).join(", ")}`, "teaching", r.id);
    return json({ ok: true });
  }
  if (!T0 || !trkSees(T0, me, kids)) return fail("Not found.", 404);
  const fam = ["student", "parent"].includes(me.role);
  if (b.action === "mark") {   /* a tutor's marks, or the student's own when self-marking is on */
    if (fam && (!T0.self || me.role !== "student")) return fail(T0.self ? "Only the student records marks." : "Your tutor marks these.", 403);
    const i = +b.i, n = +b.n; if (!(T0.topics || [])[i] || !(n >= 0 && n < TR.revOf(T0).length)) return fail("Which review?");
    const num = v => v == null || v === "" ? null : Math.max(0, Math.min(1000, +v || 0));
    const rec = b.clear ? null : { on: D(b.on) || t, ars: num(b.ars), arsOf: num(b.arsOf), sra: num(b.sra), sraOf: num(b.sraOf), self: fam ? 1 : 0, by: me.name, at: now };
    await writeKv("lhq_trk", o => { const n2 = Object.assign({}, o), T = JSON.parse(JSON.stringify(n2[T0.id])); T.topics[i].done = Object.assign({}, T.topics[i].done); if (rec) T.topics[i].done[n] = rec; else delete T.topics[i].done[n]; n2[T0.id] = T; return n2; });
    return json({ ok: true });
  }
  if (b.action === "move") {   /* the student or the tutor moves one review */
    if (fam && me.role !== "student") return fail("Only the student moves a review.", 403);
    const R0 = TR.revOf(T0), i = +b.i, n = +b.n, to = D(b.to); if (!(T0.topics || [])[i] || !(n >= 0 && n < R0.length) || !to || to < t) return fail("Pick a day from today.");
    await writeKv("lhq_trk", o => { const n2 = Object.assign({}, o), T = JSON.parse(JSON.stringify(n2[T0.id])); const x = T.topics[i], Dd = TR.dueDates(x, T); x.mv = Object.assign({}, x.mv, { [n]: to });
      if (TR.gap(Dd[n], to) >= (T.late || 3)) for (let m = n + 1; m < R0.length; m++) if (!(x.done || {})[m]) x.mv[m] = TR.add(to, R0[m] - R0[n]);
      n2[T0.id] = T; return n2; });
    return json({ ok: true });
  }
  if (fam) return fail("Not allowed.", 403);
  if (b.action === "reprint") {
    const R = TR.reprint(T0, t);
    if (b.apply) await writeKv("lhq_trk", o => { const n2 = Object.assign({}, o); n2[T0.id] = Object.assign({}, n2[T0.id], { topics: R.topics, hist: ((n2[T0.id] || {}).hist || []).concat([{ at: now, by: me.name, n: R.changes.length }]).slice(-20) }); return n2; });
    return json({ ok: true, changes: R.changes, topics: R.topics });
  }
  if (b.action === "printed") { if (T0.rp) await writeKv("lhq_trk", o => { const n2 = Object.assign({}, o); n2[T0.id] = Object.assign({}, n2[T0.id]); delete n2[T0.id].rp; return n2; }); return json({ ok: true }); }
  if (b.action === "del") { await writeKv("lhq_trk", o => { const n2 = Object.assign({}, o); n2[T0.id] = Object.assign({}, n2[T0.id], { del: now, delBy: me.name }); return n2; }); return json({ ok: true }); }
  return fail("Unknown action.");
}
/* ---------- Learning & Study Coordinator (Mockup 35, approved 5 Dec 2026) ----------
   GET lsc: what the Coordinator can't read from the shared records: study plans and focus time, as weekly totals only (never
   block names, times or topics), for the last 9 weeks. POST lscx action note: a line to a student's family (their app shows it). */
export async function lscGet(req, me) {
  if (!(isDirector(me) || can(me, "lsc"))) return fail("For the Learning & Study Coordinator.", 403);
  const [plan, focus] = await Promise.all(["lhq_plan", "lhq_focus"].map(k => store().get("kv/" + k, { type: "json" }))), t = mwToday();
  const mon = d => { const x = new Date(d + "T12:00:00Z"), w = (x.getUTCDay() + 6) % 7; x.setUTCDate(x.getUTCDate() - w); return x.toISOString().slice(0, 10); };
  const W = []; for (let i = 8; i >= 0; i--) W.push(addDaysIso(mon(t), -7 * i));
  const out = {};
  Object.entries(plan || {}).forEach(([k, M]) => { const o = out[k] = out[k] || { plan: {}, focus: {} };
    W.forEach(w => { const we = addDaysIso(w, 6); o.plan[w] = Object.values(M || {}).some(x => x && !x.all && ["study", "revision"].includes(x.type) && x.from <= we && (x.rep === "once" ? x.from >= w : (!x.until || x.until >= w))) ? 1 : 0; }); });
  Object.entries(focus || {}).forEach(([k, L]) => { const o = out[k] = out[k] || { plan: {}, focus: {} }; (L || []).forEach(r => { if (!r || !r.d) return; const w = mon(r.d); if (W.includes(w)) o.focus[w] = (o.focus[w] || 0) + (+r.m || 0); }); });
  const X = (await store().get("kv/lhq_lss", { type: "json" })) || {}, J = (((await store().get("kv/lhq_jobs", { type: "json" })) || {}).items) || {};
  const HM = (await store().get("kv/lhq_helpme", { type: "json" })) || {}, acks = {};
  (await peopleWhere(p => p.role === "student")).forEach(p => { const a = (HM[p.id] || {}).ack; if (a) acks[nk(p.name)] = a; });
  const steps = Object.values(X.steps || {}).filter(x => x && !x.del && (!x.done || x.done.at > Date.now() - 90 * 864e5) && x.at > Date.now() - 365 * 864e5)
    .map(x => { const j = x.job ? J[x.job] : null; return j && j.doneD ? Object.assign({}, x, { done: { at: j.doneAt, by: j.toN } }) : x; });
  const CM = (await store().get("kv/lhq_commit", { type: "json" })) || {}, NT = Object.values((await store().get("kv/lhq_notices", { type: "json" })) || {}).filter(n => n && !n.x && n.d >= addDaysIso(t, -45)).map(n => ({ st: n.st, d: n.d, kind: n.kind, k: n.k }));
  return json({ cm: CM, nt: NT, weeks: W, st: out, steps, bys: X.bys || {}, acks, sg: Object.values(X.sg || {}).filter(x => x && (x.st === "wait" || x.at > Date.now() - 30 * 864e5)) });
}
/* Mockup 38: an L&S session's next steps (lhq_lss, server-only). Steps for the student or parent show in their app and they tick
   them there; steps for a tutor or the coordinator are Today jobs (lhq_jobs) so they tick on their own list. */
export const LSS_WHO = ["student", "parent", "me"];
export async function lssGive(me, to, what, due) {
  const now = Date.now(), d = mwToday(); let id = "j" + crypto.randomBytes(6).toString("hex");
  await writeKv("lhq_jobs", old => { const o = Object.assign({ items: {} }, old); o.items = Object.assign({}, o.items, { [id]: { id, what, by: me.id, byN: me.name, to: to.id, toN: to.name, d, due, src: "lsc", rep: "", tm: "", at: now, done: {} } }); return o; });
  if (to.id !== me.id) await pushSafe([to.id], "job", { title: `Next step from ${me.name.split(" ")[0]} (L&S)`, body: what + (due ? " · by " + dayL(due) : ""), url: isTutor(to) && !staff(to) ? "/#teach" : "/#home" });
  return id;
}
export async function lscPost(req, me) {
  if (!(isDirector(me) || can(me, "lsc") || can(me, "tcoord"))) return fail("For the Learning & Study Coordinator.", 403);
  const b = await req.json().catch(() => ({})), now = Date.now(), st = nk(b.st), text = String(b.text || "").trim().slice(0, 400);
  if (b.action === "tutor") {   /* a check-in copied to the student's tutor */
    const tut = String(b.tutor || "").trim().slice(0, 80); if (!tut || text.length < 3) return fail("Which tutor?");
    const ids = await idsOfTutor(tut).catch(() => []); if (ids.length) await pushSafe(ids, "change", { title: `Learn & Study · ${b.st}`, body: text.slice(0, 140), url: "/#teach" });
    return json({ ok: true, sent: ids.length });
  }
  /* the commitment track in the terms (19 Dec): concern → improvement plan → final warning → stop, or back on track. lhq_commit, server-only. */
  if (b.action === "commit") {
    const STEP = { concern: "Concern raised", plan: "Improvement plan", final: "Final warning", stopped: "Tuition stopped", ok: "Back on track" }, step = String(b.step || "");
    if (!st || !STEP[step]) return fail("Which student and step?");
    if (step === "stopped" && !isDirector(me)) return fail("Only the Director stops tuition.", 403);
    const tx = (v, n) => String(v == null ? "" : v).trim().slice(0, n), to = /^\d{4}-\d{2}-\d{2}$/.test(String(b.to || "")) ? b.to : "";
    if (step === "plan" && (!to || tx(b.tg, 600).length < 3)) return fail("Set the end date and the targets.");
    const rec = tx(b.rec, 400), name = tx(b.name, 90) || b.st;
    await writeKv("lhq_commit", o => { const c = Object.assign({}, o), cur = Object.assign({ st: name, log: [] }, c[st]);
      cur.step = step; cur.log = (cur.log || []).concat({ step, at: now, by: me.name, rec, note: text, to, tg: tx(b.tg, 600) }).slice(-30);
      if (step === "plan") cur.plan = { to, tg: tx(b.tg, 600) }; if (step === "ok") cur.plan = null;
      c[st] = cur; return c; });
    await act(me, "lsc", "commit." + step, `${STEP[step]} · ${name}`, "student", st);
    const fam = await idsOfFamily(st, "both").catch(() => []), first = name.split(" ")[0];
    const body = { concern: `LHQ is concerned about ${first}'s commitment: ${rec}. The Learning & Study Coordinator will be in touch about a plan.`,
      plan: `An improvement plan for ${first} until ${dayL(to)}: ${tx(b.tg, 200)}`,
      final: `A final warning for ${first}: ${rec || "the plan's targets weren't met"}. If nothing changes, LHQ will stop tuition, as our terms say.`,
      stopped: `LHQ has stopped ${first}'s tuition, as our terms say. Unused paid sessions are refunded by bank transfer within 30 days.`,
      ok: `${first} is back on track. Thank you.` }[step];
    if (fam.length) await pushSafe(fam, "change", { title: `${STEP[step]} · ${first}`, body: body.slice(0, 300), url: "/#me" });
    if (step === "final" || step === "stopped") { const D = ((await getPeople()) || []).filter(p => p && p.active !== false && p.role === "director").map(p => p.id).filter(id => id !== me.id);
      if (D.length) await pushSafe(D, "change", { title: `${STEP[step]} · ${name}`, body: step === "stopped" ? "Refund unused paid sessions within 30 days." : rec.slice(0, 140), url: "/#lsc/commit" }); }
    return json({ ok: true });
  }
  if (b.action === "steps") {   /* a logged session's next steps; tell the family; copy the tutor */
    if (!st) return fail("Which student?");
    const txt = (v, n) => String(v == null ? "" : v).trim().slice(0, n), iso = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? v : "";
    const L = (Array.isArray(b.list) ? b.list : []).map(x => ({ t: txt(x.t, 200), who: txt(x.who, 90), d: iso(x.d) })).filter(x => x.t).slice(0, 12);
    const recs = [];
    for (const x of L) {
      const id = "ls" + crypto.randomBytes(5).toString("hex"), r = { id, st, stN: txt(b.st, 80), t: x.t, who: x.who, d: x.d, by: me.name, byId: me.id, at: now, ses: txt(b.ses, 40) };
      if (x.who === "me") r.job = await lssGive(me, me, `${x.t} · ${r.stN}`, x.d);
      else if (x.who.startsWith("tutor:")) { const tn = x.who.slice(6), tp = (await peopleWhere(p => isTutor(p) && nk(p.name) === nk(tn)))[0]; if (!tp) return fail(`${tn} isn't a tutor here.`); r.tutor = tp.name; r.job = await lssGive(me, tp, `${x.t} · ${r.stN}`, x.d); }
      else if (!LSS_WHO.includes(x.who)) return fail("Who is the step for?");
      recs.push(r);
    }
    if (recs.length) await writeKv("lhq_lss", o => { const n = Object.assign({}, o); n.steps = Object.assign({}, n.steps); recs.forEach(r => { n.steps[r.id] = r; }); return n; });
    if (b.tell) for (const who of ["student", "parent"]) { const R = recs.filter(r => r.who === who); if (!R.length) continue; const ids = await idsOfFamily(st, who).catch(() => []);
      if (ids.length) await pushSafe(ids, "change", { title: "Next steps from LHQ", body: R.map(r => r.t).join(" · ").slice(0, 140), url: "/#me" }); }
    const cmt = txt(b.comment, 600);
    if (b.copy && cmt) for (const tn of (Array.isArray(b.tutors) ? b.tutors : []).slice(0, 6)) { const ids = await idsOfTutor(String(tn)).catch(() => []); if (ids.length) await pushSafe(ids, "change", { title: `Learn & Study · ${b.st}`, body: cmt.slice(0, 140), url: "/#teach" }); }
    await act(me, "students", "lsc.session", `L&S session with ${b.st}${recs.length ? ` · ${recs.length} next step${recs.length === 1 ? "" : "s"}` : ""}`, "students", st);
    return json({ ok: true, steps: recs });
  }
  if (b.action === "stepdel" || b.action === "stepdone") {   /* the coordinator removes a step, or ticks one for the family */
    const X = (await store().get("kv/lhq_lss", { type: "json" })) || {}, r = (X.steps || {})[String(b.id || "")]; if (!r || r.del) return fail("That step isn't there.", 404);
    await writeKv("lhq_lss", o => { const n = Object.assign({}, o); n.steps = Object.assign({}, n.steps); n.steps[r.id] = b.action === "stepdel" ? Object.assign({}, r, { del: now }) : Object.assign({}, r, { done: b.on === false ? null : { at: now, by: me.name } }); return n; });
    if (b.action === "stepdel" && r.job) await writeKv("lhq_jobs", old => { const o = Object.assign({ items: {} }, old); if (o.items[r.job]) { o.items = Object.assign({}, o.items, { [r.job]: Object.assign({}, o.items[r.job], { del: now }) }); } return o; });
    return json({ ok: true });
  }
  if (b.action === "sug" || b.action === "sugdec") {   /* Before you start, the session checklist and kinds: the Director edits; coordinators suggest */
    const WHAT = ["bys", "ck", "kinds"];
    if (b.action === "sug") { if (!(can(me, "lsc") || can(me, "tcoord"))) return fail("Not available.", 403);
      const what = String(b.what || ""); if (!WHAT.includes(what) || !Array.isArray(b.val)) return fail("Which list?");
      const id = "lg" + crypto.randomBytes(4).toString("hex"), r = { id, what, val: JSON.parse(JSON.stringify(b.val).slice(0, 20000)), label: String(b.label || "").slice(0, 120), why: String(b.why || "").slice(0, 300), by: me.name, byId: me.id, at: now, st: "wait" };
      await writeKv("lhq_lss", o => { const n = Object.assign({}, o); n.sg = Object.assign({}, n.sg, { [id]: r }); return n; });
      pushSafe(await idsOfStaff("director"), "decide", { title: "Learn & Study change suggested", body: `${me.name} · ${r.label}`, url: "/#set/lsset" });
      return json({ ok: true, sg: r }); }
    if (!isDirector(me)) return fail("The Director decides.", 403);
    const X = (await store().get("kv/lhq_lss", { type: "json" })) || {}, r = (X.sg || {})[String(b.id || "")]; if (!r || r.st !== "wait") return fail("That suggestion isn't waiting.", 404);
    const ok = !!b.ok, note = String(b.note || "").slice(0, 300); if (!ok && !note) return fail("Say why not.");
    if (ok) await writeKv("lhq_settings", o => { const n = Object.assign({}, o); n.lsc = Object.assign({}, n.lsc, { [r.what]: r.val }); return n; });
    await writeKv("lhq_lss", o => { const n = Object.assign({}, o); n.sg = Object.assign({}, n.sg, { [r.id]: Object.assign({}, r, { st: ok ? "ok" : "no", dec: { by: me.name, at: now, note } }) }); return n; });
    pushSafe([r.byId], "decide", { title: ok ? "Learn & Study change approved" : "Learn & Study change declined", body: r.label + (ok ? "" : " · " + note), url: "/#set/lsset" });
    return json({ ok: true });
  }
  if (b.action === "note") {
    if (!st || text.length < 3) return fail("Write the note.");
    const id = "ln" + crypto.randomBytes(4).toString("hex");
    await writeKv("lhq_lsc", o => { const n = Object.assign({}, o); n.notes = Object.assign({}, n.notes, { [id]: { id, st, text, by: me.name, at: now, kind: b.kind === "habits" ? "habits" : "note" } }); return n; });
    const ids = await idsOfFamily(st, "both").catch(() => []);
    if (ids.length) await pushSafe(ids, "change", { title: b.kind === "habits" ? "Learning & Study · this month" : "A note from LHQ", body: text.slice(0, 120), url: "/#me" });
    await act(me, "students", "lsc.note", `Note to ${b.st}'s family`, "students", st);
    return json({ ok: true, id });
  }
  return fail("Unknown action.");
}
export async function advPost(req, me) {
  if (!(isAdv(me) || isDirector(me) || can(me, "acct"))) return fail("For the Director and the Advisor.", 403);
  const b = await req.json().catch(() => ({})), txt = (v, n = 1500) => String(v || "").trim().slice(0, n), now = Date.now(), A = (await store().get("kv/lhq_adv", { type: "json" })) || {};
  if (b.action === "c") { const text = txt(b.text); if (text.length < 2) return fail("Write the comment.");
    const id = "ac" + crypto.randomBytes(5).toString("hex"), par = b.parent && (A.c || {})[b.parent] ? b.parent : "";
    const rec = { id, fig: txt(b.fig, 80), label: txt(b.label, 160), ym: txt(b.ym, 7), text, by: me.name, byId: me.id, adv: isAdv(me), at: now, parent: par, st: "open" };
    await writeKv("lhq_adv", o => { const n = Object.assign({}, o); n.c = Object.assign({}, n.c, { [id]: rec }); if (par && !isAdv(me)) n.c[par] = Object.assign({}, n.c[par], { st: "answered", ansAt: now }); return n; });
    const to = isAdv(me) ? await idsOfStaff("director") : (par ? [(A.c || {})[par].byId] : await advIds());
    if (to.length) await pushSafe(to, "change", { title: isAdv(me) ? `Advisor · ${rec.label || "a figure"}` : `Reply · ${rec.label || "your comment"}`, body: text.slice(0, 120), url: isAdv(me) ? "/#adv/comments" : "/#adv" });
    return json({ ok: true, id }); }
  if (isAdv(me)) return fail("Advisor view: read only.", 403);
  if (b.action === "act") { const t = txt(b.t, 200); if (!t) return fail("Say what's to be done."); const id = "aa" + crypto.randomBytes(5).toString("hex"), owner = (await getPeople()).find(p => p.id === b.owner);
    await writeKv("lhq_adv", o => { const n = Object.assign({}, o); n.a = Object.assign({}, n.a, { [id]: { id, t, owner: owner ? owner.name : me.name, ownerId: owner ? owner.id : me.id, due: /^\d{4}-\d{2}-\d{2}$/.test(b.due || "") ? b.due : "", from: txt(b.from, 40), st: "open", at: now, by: me.name } }); if (b.from && (n.c || {})[b.from]) n.c[b.from] = Object.assign({}, n.c[b.from], { act: id }); return n; });
    if (owner && owner.id !== me.id) await pushSafe([owner.id], "job", { title: "New action", body: t, url: "/#adv/actions" });
    return json({ ok: true, id }); }
  if (b.action === "done") { await writeKv("lhq_adv", o => { const n = Object.assign({}, o); if ((n.a || {})[b.id]) n.a = Object.assign({}, n.a, { [b.id]: Object.assign({}, n.a[b.id], { st: n.a[b.id].st === "done" ? "open" : "done", doneAt: now }) }); return n; }); return json({ ok: true }); }
  if (b.action === "send") { if (!isDirector(me)) return fail("The Director sends the board report.", 403); const ym = txt(b.ym, 7); if (!/^\d{4}-\d{2}$/.test(ym)) return fail("Which month?");
    await boardSend(ym, me.name, !!b.noNote); return json({ ok: true }); }
  return fail("Unknown action.");
}
export async function boardSend(ym, by, noNote) {
  await writeKv("lhq_board", o => { const n = Object.assign({ items: {} }, o); n.items = Object.assign({}, n.items); const r = Object.assign({ id: "b" + ym }, n.items["b" + ym]); if (noNote) r.sum = r.sum || ""; r.st = "sent"; r.sentAt = Date.now(); r.sentBy = by; n.items["b" + ym] = r; return n; });
  const ids = await advIds(); const mon = new Date(ym + "-15T12:00:00Z").toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  if (ids.length) await pushSafe(ids, "change", { title: `Board report · ${mon}`, body: "Ready to read and download", url: "/#adv/reports" });
}
/* on the 1st or the 3rd (Settings › Advisor): last month's report goes to the Advisor */
export async function boardAuto() {
  const set = ((await store().get("kv/lhq_settings", { type: "json" })) || {}).adv || {}, t = mwToday(), d = +t.slice(8), ym = addDaysIso(t.slice(0, 8) + "01", -1).slice(0, 7);
  if (!(await advIds()).length) return; const B = (((await store().get("kv/lhq_board", { type: "json" })) || {}).items || {})["b" + ym] || {};
  if (B.st === "sent") return; const day = +set.day === 1 ? 1 : 3;
  if (day === 1 && d >= 1 && d < 3 && set.on1 !== "without" && !String(B.sum || "").trim()) return;   /* "with my note": waits for the note, never past the 3rd */
  if (d >= day) await boardSend(ym, "the Hub", !String(B.sum || "").trim());
}

/* My own tracker (Mockup 47): a student's spaced reviews for topics learnt at school. One tracker per subject (src "own"),
   self-marked, never a result. LHQ's reviews come first: they count towards the daily limit before any own review is placed.
   An extra the student switches on; it works whether or not LHQ's printed trackers are switched on. */
const OWN_REV = { lhq: [0, 1, 3, 7, 14, 30, 60], short: [0, 1, 2, 4, 7, 14, 30] };   // LHQ's: the day it was finished (Review 1), then +1, +3, +7, +14, +30, +60 (11 Dec)
async function lhqLoad(stName, t) {   // LHQ reviews per day for this student, from today
  await import("../../../site/schedule.js"); await import("../../../site/sra.js"); const { sraSetup } = await import("./tutors.mjs"); const SR = await sraSetup(globalThis.SRA), S = globalThis.SCHED;
  const cards = (await readAll("doc/")).filter(d => d && !d.del && d.type === "card"), logs = (await store().get("kv/lhq_logs", { type: "json" })) || {};
  const its = S.items(cards, t, 45).filter(it => nk(it.st) === nk(stName)).map(it => ({ k: it.k, days: it.days, a: it.pa, b: it.b, st: it.st, sub: it.sub, periods: it.periods, x: it.x }));
  const c = {}; SR.build(its, Object.values(logs.e || {}).filter(e => e && !e.x), t).forEach(x => { if (x.doOn >= t && x.status !== "in") c[x.doOn] = (c[x.doOn] || 0) + 1; }); return c;
}
export async function ownTrkPost(req, me) {
  if (me.role !== "student") return fail("Students keep their own tracker.", 403);
  const b = await req.clone().json().catch(() => ({})), now = Date.now(), t = mwToday(), TR = await trkLib(), txt = (v, n = 100) => String(v == null ? "" : v).trim().slice(0, n);
  const A = (await store().get("kv/lhq_trk", { type: "json" })) || {}, key = nk(me.name), mine = Object.values(A).filter(T => T && !T.del && T.key === key && T.src === "own");
  const D = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? String(v) : "";
  if (b.action === "mark" || b.action === "move") { const T0 = A[txt(b.id, 40)]; if (!T0 || T0.src !== "own" || T0.key !== key) return fail("Not your tracker.", 403); return trkPost(req, me); }
  /* spread own reviews under the daily limit: LHQ's reviews and other trackers count first; an own review over the limit moves
     to the next day with room (x.mv), never earlier than its date */
  const spread = async (Ts, cap) => { const load = Object.assign({}, await lhqLoad(me.name, t)), add1 = (d, n) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
    Object.entries(TR.loadOf(Object.values(A).filter(x => x && !x.del && x.key === key && x.src !== "own"), t)).forEach(([d, n]) => load[d] = (load[d] || 0) + n);
    const R = []; Ts.forEach(T => T.topics.forEach(x => { x.mv = Object.assign({}, x.rep || {}); TR.topicDates(x.d, x.done, T.late, T.rev).forEach((d0, n) => { const d = (x.rep || {})[n] && x.rep[n] > d0 ? x.rep[n] : d0; if (!(x.done || {})[n] && d >= t) R.push({ x, n, d }); }); }));   // rep: Hard brings a review back tomorrow; logged late, Review 1 is due today
    R.sort((p, q) => p.d.localeCompare(q.d)).forEach(r => { let d = r.d; while ((load[d] || 0) >= cap) d = add1(d, 1); if (d !== r.d) r.x.mv[r.n] = d; load[d] = (load[d] || 0) + 1; });
    Ts.forEach(T => { T.cap = cap; }); return Ts; };
  if (b.action === "add") {
    const sub = txt(b.sub, 60), tp = txt(b.t), s = D(b.s) || t; if (!sub || !tp) return fail("Which subject and topic?"); if (s > t) return fail("Pick the day you learnt it.");
    const rev = Array.isArray(b.rev) ? [0].concat(b.rev.map(Number).filter(n => Number.isInteger(n) && n > 0 && n <= 365)).filter((x, i, a) => a.indexOf(x) === i).sort((x, y) => x - y) : OWN_REV[b.rev] || OWN_REV.lhq;
    if (!TR.okRev(rev) || rev.length < 3) return fail("Give at least two review days after the day you learnt it.");
    let T = mine.find(x => nk(x.sub) === nk(sub)); const cap = Math.max(1, Math.min(8, +b.cap || (T && T.cap) || 4));
    if (T && T.topics.some(x => nk(x.t) === nk(tp))) return fail("That topic is already in your tracker.");
    T = T ? JSON.parse(JSON.stringify(T)) : { id: "tk" + crypto.randomBytes(4).toString("hex"), st: me.name, key, acct: 1, src: "own", self: 1, sub, rev, cap, capMode: "custom", late: 3, by: me.name, at: now, topics: [] };
    /* the day it was finished is Review 1, due that day (11 Dec: not ticked for them); logged late, it's due today and the rest still count from that day */
    if (!T.topics.length) T.rev = rev; T.topics.push({ t: tp, s, d: s, done: {}, mv: {}, rep: s < t ? { 0: t } : {} });
    /* a topic learnt at school keeps its day; only reviews from today on are spread under the limit */
    T.at = now; const all = await spread(mine.filter(x => x.id !== T.id).map(x => JSON.parse(JSON.stringify(x))).concat([T]), cap);
    await writeKv("lhq_trk", o => Object.assign({}, o, Object.fromEntries(all.map(x => [x.id, x])))); return json({ ok: true, trk: T });
  }
  /* a Recall review (Mockup 49): Easy, OK or Hard, and questions right if they want. Hard keeps the review and brings it back tomorrow */
  if (b.action === "recall") { const T0 = A[txt(b.id, 40)]; if (!T0 || T0.src !== "own" || T0.key !== key) return fail("Not your tracker.", 403);
    const T = JSON.parse(JSON.stringify(T0)), x = T.topics[Number(b.i)], n = Number(b.n); if (!x || !(n >= 0 && n < (T.rev || []).length)) return fail("Which review?");
    const rate = ["easy", "ok", "hard"].includes(b.rate) ? b.rate : ""; if (!rate) return fail("Say how it went.");
    const q = b.q === "" || b.q == null ? null : Number(b.q), qOf = b.qOf === "" || b.qOf == null ? null : Number(b.qOf);
    if ((q != null || qOf != null) && !(q >= 0 && qOf > 0 && q <= qOf)) return fail("Check the questions right.");
    const tmr = (() => { const d = new Date(t + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); })();
    x.rl = (x.rl || []).concat([{ n, on: t, rate, q, qOf, at: now }]).slice(-40); x.rep = x.rep || {}; x.done = x.done || {};
    if (rate === "hard") { x.hard = Object.assign({}, x.hard, { [n]: ((x.hard || {})[n] || 0) + 1 }); x.rep[n] = tmr; }
    else { x.done[n] = { on: t, at: now, rate, q, qOf, rc: 1 }; delete x.rep[n]; if (x.hard) delete x.hard[n]; }
    const all = await spread(mine.filter(y => y.id !== T.id).map(y => JSON.parse(JSON.stringify(y))).concat([T]), T.cap || 4);
    await writeKv("lhq_trk", o => Object.assign({}, o, Object.fromEntries(all.map(y => [y.id, y]))));
    return json({ ok: true, again: rate === "hard" ? tmr : "", twice: rate === "hard" && x.hard[n] >= 2 }); }
  if (b.action === "cap") { const cap = Math.max(1, Math.min(8, +b.cap || 4)), all = await spread(mine.map(x => JSON.parse(JSON.stringify(x))), cap); await writeKv("lhq_trk", o => Object.assign({}, o, Object.fromEntries(all.map(x => [x.id, x])))); return json({ ok: true, cap }); }
  if (b.action === "remove") { const T0 = A[txt(b.id, 40)]; if (!T0 || T0.src !== "own" || T0.key !== key) return fail("Not your tracker.", 403);
    const i = Number(b.i); const T = JSON.parse(JSON.stringify(T0)); if (i >= 0 && T.topics[i]) T.topics.splice(i, 1); if (!T.topics.length) T.del = now;
    await writeKv("lhq_trk", o => Object.assign({}, o, { [T.id]: T })); return json({ ok: true }); }
  return fail("Unknown action.");
}

/* Classes to confirm (Mockup 47): the Tuition Coordinator (or the Director) confirms a class a tutor made, or sends it back with a note */
export async function clsPost(req, me) {
  if (!(isDirector(me) || can(me, "tcoord"))) return fail("For the Tuition Coordinator.", 403);
  const b = await req.json().catch(() => ({})), now = Date.now(), id = String(b.id || ""), cur = ((await store().get("kv/lhq_classes", { type: "json" })) || {})[id];
  if (!cur || cur.del) return fail("That class isn't there.", 404);
  const note = String(b.note || "").trim().slice(0, 300); if (!b.ok && !note) return fail("Say what needs changing.");
  await writeKv("lhq_classes", old => Object.assign({}, old || {}, { [id]: Object.assign({}, (old || {})[id], b.ok ? { pend: false, ok: { by: me.name, at: now }, back: null } : { pend: true, back: { by: me.name, at: now, note } }) }));
  await act(me, "teaching", b.ok ? "class.confirm" : "class.back", `${b.ok ? "Confirmed" : "Sent back"} the class ${cur.name} · ${cur.tutor}${note ? " · " + note : ""}`, "classes", id);
  await pushSafe(await idsOfTutor(cur.tutor), "decided", { title: b.ok ? `Class confirmed · ${cur.name}` : `Class to change · ${cur.name}`, body: b.ok ? "You can log it as a class now." : note, url: "/#teach/classes" });
  return json({ ok: true });
}

/* Payments to check (Mockup 48): the accountant opens a proof photo, or says a payment wasn't found (the parent is told) */
export async function paidGet(req, me) {
  if (!(isDirector(me) || can(me, "acct") || can(me, "receipts"))) return fail("For the accountant.", 403);
  const id = new URL(req.url).searchParams.get("pf") || ""; const P = (await store().get("kv/lhq_paidpf", { type: "json" })) || {};
  return json({ ok: true, proof: P[id] || "" });
}
export async function paidPost(req, me) {
  if (!(isDirector(me) || can(me, "acct") || can(me, "receipts"))) return fail("For the accountant.", 403);
  const b = await req.json().catch(() => ({})), now = Date.now(), c = ((await store().get("kv/lhq_paid", { type: "json" })) || {})[String(b.id || "")];
  if (!c) return fail("That payment isn't there.", 404);
  if (b.action === "notfound") { const note = String(b.note || "").trim().slice(0, 300) || "We couldn't find this payment yet.";
    await writeKv("lhq_paid", old => Object.assign({}, old || {}, { [c.id]: Object.assign({}, c, { state: "notfound", note, chk: { by: me.name, at: now } }) }));
    await act(me, "money", "paid.notfound", `Couldn't find ${c.by}'s payment for ${c.num} · ${note}`, "paid", c.id);
    await pushSafe([c.byId], "lhq", { title: `Payment for ${c.num} · not found yet`, body: note, url: "/#me/payments" }); return json({ ok: true }); }
  if (b.action === "done") {   // after the receipt is saved: the parent gets it
    await writeKv("lhq_paid", old => Object.assign({}, old || {}, { [c.id]: Object.assign({}, c, { state: "done", chk: { by: me.name, at: now } }) }));
    await pushSafe([c.byId], "lhq", { title: `Receipt for ${c.num}`, body: `MWK ${Number(c.amt).toLocaleString("en")} received · thank you`, url: "/#me/payments" }); return json({ ok: true }); }
  return fail("Unknown action.");
}

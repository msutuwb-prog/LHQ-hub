// LHQ Hub server, part: data (split from netlify/functions/hub.mjs; see that file for the storage notes)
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
import { ADMIN_DEFAULT, KV_KEYS, PERMS, SBX, TRASH_DAYS, can, jobPerms, canon, dbMode, fail, fmtNum, getIndex, getPeople, hashPin, inSbx, isDirector, isPreview, json, newToken, parseNum, people, pinOk, pub, putPeople, readAll, staff, store, writeDocs } from "./core.mjs";
import { NOT_ON, act, docName, gOn, mwToday, sched } from "./people.mjs";
import { wipe } from "./tutors.mjs";

/* ---------- moving pilot data between the live Hub and the test site (Director only; the browser locks the file with a passphrase) ----------
   live-to-test: the pilot group (chosen students), their tuition cards and documents, their tutors, their accounts with their passwords,
     LHQ's settings, and the lines of the teaching lists that mention them. Made on the live Hub, added on the test site.
   test-to-live: everything the pilot made: accounts (with passwords), students' links to accounts and parents, and the teaching lists
     (session logs, SRA and ARS marks, follow-ups, objectives, school results, plans, focus, reports...). Documents and money stay with the live Hub.
   Adding never deletes: an item in both keeps the newer copy (the file's when it has no date). Phone notifications and calendar links can't move:
   they are tied to each site's own keys. */
export const MOVE_TEACH = ["lhq_tt", "lhq_groups", "lhq_schcal", "lhq_logs", "lhq_classes", "lhq_treps", "lhq_avail", "lhq_cardack", "lhq_makeups", "lhq_clashes", "lhq_moves", "lhq_confirmer", "lhq_sradone", "lhq_sreports", "lhq_notices",
  "lhq_targets", "lhq_myexams", "lhq_kpi", "lhq_asks", "lhq_school", "lhq_fu", "lhq_obj", "lhq_focus", "lhq_plan", "lhq_sxp"];
export const MOVE_IN = MOVE_TEACH.concat(["lhq_students"]), MOVE_WHOLE = ["lhq_settings", "lhq_templates"];
export const PCOLS = ["id", "name", "role", "username", "email", "phone", "perms", "status", "pw_salt", "pw_hash", "pin_salt", "pin_hash", "pv", "also_tutor", "prefs"];
export const isRec = v => v && typeof v === "object" && !Array.isArray(v);
export const stamp = v => isRec(v) ? +(v.at || v.savedAt || v.updatedAt || v.c || 0) : 0;
export function moveMerge(cur, inc, depth = 0) {
  if (inc === undefined) return cur;
  if (cur === undefined || cur === null) return inc;
  if (Array.isArray(cur) && Array.isArray(inc)) { const seen = new Set(cur.map(x => canon(x))); return cur.concat(inc.filter(x => !seen.has(canon(x)))); }
  if (isRec(cur) && isRec(inc)) {
    if (depth > 0 && (inc.id != null || stamp(inc))) return stamp(cur) > stamp(inc) ? cur : inc;   // one record: the newer copy
    const o = Object.assign({}, cur); Object.keys(inc).forEach(k => { o[k] = moveMerge(cur[k], inc[k], depth + 1); }); return o;
  }
  return inc;
}
/* ---------- MK / $: the Reserve Bank of Malawi rate (MWK per USD), fetched once a day; the Director or a money admin can correct today's ----------
   Free sources that follow the official rate; the first that answers wins. kv lhq_fx = {days: {date: rate}, fix: {date: rate}, src, at} */
export const FX_SRC = [["open.er-api.com", "https://open.er-api.com/v6/latest/USD", j => j && j.rates && j.rates.MWK],
  ["currency-api", "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json", j => j && j.usd && j.usd.mwk]];
export let fxFetcher = null; export const _setFxFetcher = f => { fxFetcher = f; };
export async function fxGet(url) { if (fxFetcher) return fxFetcher(url); const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 8000); try { const r = await fetch(url, { signal: ctl.signal }); return r.ok ? r.json() : null; } finally { clearTimeout(tm); } }
export async function fxDaily(force) {
  const t = mwToday(), cur = (await store().get("kv/lhq_fx", { type: "json" })) || {};
  if (!force && (cur.days || {})[t]) return { ok: true, rate: cur.days[t], cached: true };
  for (const [name, url, pick] of FX_SRC) {
    try { const v = Number(pick(await fxGet(url))); if (v > 100 && v < 100000) {
      await writeKv("lhq_fx", old => { const o = Object.assign({ days: {}, fix: {} }, old); o.days = Object.assign({}, o.days, { [t]: Math.round(v * 100) / 100 }); o.src = name; o.at = Date.now(); return o; });
      return { ok: true, rate: v, src: name }; } } catch (e) {}
  }
  return { ok: false };
}
export async function fxPost(req, me) {
  if (!(isDirector(me) || can(me, "money"))) return fail("Only the Director and admins with money access.", 403);
  const b = await req.json().catch(() => ({}));
  if (b.op === "fetch") { const r = await fxDaily(true); return r.ok ? json(r) : fail("The bank rate couldn't be fetched just now. Type today's rate instead.", 502); }
  if (b.op === "fix") {
    const t = mwToday(), v = b.rate == null ? null : Number(b.rate);
    if (v !== null && !(v > 100 && v < 100000)) return fail("Check the rate.");
    await writeKv("lhq_fx", old => { const o = Object.assign({ days: {}, fix: {} }, old); o.fix = Object.assign({}, o.fix); if (v === null) delete o.fix[t]; else o.fix[t] = Math.round(v * 100) / 100; return o; });
    await act(me, "business", "fx.fix", v === null ? "Bank rate: back to the fetched rate for today" : `Bank rate for today corrected to ${v.toFixed(2)} MWK per USD`, "settings", "fx");
    return json({ ok: true });
  }
  return fail("Unknown rate action.");
}
/* Batch E (launch): the one-off clean-up after the Full backup. Deletes the old copies kept when lists moved to rows (Group B,
   9 Dec: settings marked deleted and hub_kv under bak/) and the old ARS marks (decided 10 Dec: not converted; new ARS marks are
   per question, so a mark without its questions is an old one). SRA marks stay. Director only, typed confirmation. */
export async function cleanupPost(req, me) {
  if (!isDirector(me)) return fail("Only the Director can do this.", 403);
  if (!dbMode()) return fail("This needs the shared records.", 409);
  const b = await req.json().catch(() => ({}));
  const n = async sql => Number(((await one(sql)) || {}).n || 0);
  const counts = { lists: await n("SELECT count(*)::int AS n FROM hub_kv WHERE key LIKE 'bak/%'") + await n("SELECT count(*)::int AS n FROM settings WHERE del AND key LIKE 'hub:lhq_%'"),
    ars: await n("SELECT count(*)::int AS n FROM logs WHERE ty = 'r' AND body ? 'ars' AND NOT body ? 'qm'") };
  if (b.op !== "run") return json({ ok: true, counts });
  if (String(b.confirm || "") !== "CLEAN UP") return fail("Type CLEAN UP to confirm.");
  await tx(async T => {
    await T.q("DELETE FROM hub_kv WHERE key LIKE 'bak/%'");
    await T.q("DELETE FROM settings WHERE del AND key LIKE 'hub:lhq_%'");
    await T.q("UPDATE logs SET body = body - 'ars' - 'ao', rev = nextval('lhq_rev') WHERE ty = 'r' AND body ? 'ars' AND NOT body ? 'qm'");
  });
  await act(me, "settings", "launch.cleanup", `Launch clean-up: ${counts.lists} old list copies and ${counts.ars} old ARS marks removed`, "settings", "cleanup");
  return json({ ok: true, done: counts });
}

export async function demo(req, me) {
  if (!isPreview()) return fail("Demo data only works on a preview, never on the live site.", 403);
  if (!isDirector(me)) return fail("Only the Director can load demo data.", 403);
  const b = await req.json().catch(() => null);
  if (!b || !Array.isArray(b.docs)) return fail("No demo data was sent.");
  const list = await wipe(p => p.id === me.id);
  for (const x of b.people || []) {
    if (list.some(p => p.name.toLowerCase() === String(x.name).toLowerCase())) continue;
    const salt = crypto.randomBytes(16).toString("hex");
    list.push({ id: "p" + crypto.randomBytes(5).toString("hex"), name: String(x.name), role: x.role === "admin" ? "admin" : "tutor", perms: x.role === "admin" ? (Array.isArray(x.perms) ? x.perms.filter(k => PERMS.includes(k)) : ADMIN_DEFAULT.slice()) : [], tutor: true, active: x.active !== false, salt, hash: hashPin(x.pin || "1111", salt), pv: 1, seen: x.seen || 0 });
  }
  await putPeople(list);
  const s = store(), docs = {}, now = Date.now();
  b.docs.forEach(d => { docs[d.id] = { type: d.type || "quote", number: d.number, savedAt: d.savedAt || now, by: d.updatedBy || "" }; });
  if (s.setMany) await s.setMany(b.docs.map(d => ["doc/" + d.id, d]).concat((b.trash || []).map(d => ["trash/" + d.id, d])));
  else { for (let i = 0; i < b.docs.length; i += 20) await Promise.all(b.docs.slice(i, i + 20).map(d => s.setJSON("doc/" + d.id, d))); for (const d of b.trash || []) await s.setJSON("trash/" + d.id, d); }
  const DEMO_NEW = ["lhq_bplan", "lhq_partners", "lhq_kids", "lhq_enq", "lhq_ann", "lhq_cal", "lhq_jobs", "lhq_spay", "lhq_fb", "lhq_areps"];
  const byName = {}; (await getPeople()).forEach(p => { if (p && p.name) byName[p.name] = p.id; });
  const ids = v => JSON.parse(JSON.stringify(v).replace(/"@([^"|]+)(\||")/g, (m, n, end) => byName[n] ? '"' + byName[n] + end : m));   // "@Name" in the demo becomes that person's id
  const keepGate = ((await s.get("kv/lhq_settings", { type: "json" }).catch(() => null)) || {}).gate;   // the switches you set stay as they were
  for (const [k, v] of Object.entries(b.kv || {})) if (KV_KEYS.includes(k) || k === "lhq_focus" || k === "lhq_plan") await s.setJSON("kv/" + k, k === "lhq_settings" && keepGate ? Object.assign({}, v, { gate: Object.assign({}, (v || {}).gate, keepGate) }) : v);
    else if (DEMO_NEW.includes(k)) await s.setJSON("kv/" + k, ids(v));   // students' focus rounds and blocks: endpoint-only, but demo data seeds them
  Object.values(docs).forEach(m => { m.r = now; });
  await s.setJSON("index", { rev: now, docs, at: now, epoch: crypto.randomBytes(6).toString("hex") });
  return json({ ok: true, docs: b.docs.length, people: list.map(pub) });
}
/* the Sandbox's data arrives in parts (500 people and a year of documents is too big for one request) */
export async function sbxPost(req, me) {
  if (!inSbx() || !isDirector(SBX.getStore().dir) || me.id !== SBX.getStore().dir.id) return fail("Only the Director, in the Sandbox.", 403);
  const b = await req.json().catch(() => ({})), s = store(), now = Date.now();
  if (b.action === "clear") { for (const prefix of ["doc/", "trash/", "kv/"]) { if (s.clear) { await s.clear(prefix); continue; } const { blobs: L } = await s.list({ prefix }); for (let i = 0; i < L.length; i += 25) await Promise.all(L.slice(i, i + 25).map(x => s.delete(x.key))); }
    await s.setJSON("index", { rev: now, docs: {}, at: now, epoch: crypto.randomBytes(6).toString("hex") }); return json({ ok: true }); }
  if (b.action === "docs") { const { data: idx } = await getIndex(), docs = Object.assign({}, idx.docs || {});
    const L = Array.isArray(b.docs) ? b.docs.slice(0, 600) : [];
    L.forEach(d => { docs[d.id] = { type: d.type || "quote", number: d.number, savedAt: d.savedAt || now, by: d.updatedBy || "", r: now }; });
    if (s.setMany) await s.setMany(L.map(d => ["doc/" + d.id, d])); else for (let i = 0; i < L.length; i += 25) await Promise.all(L.slice(i, i + 25).map(d => s.setJSON("doc/" + d.id, d)));
    await s.setJSON("index", { rev: now, docs, at: now, epoch: idx.epoch || crypto.randomBytes(6).toString("hex") }); return json({ ok: true, n: Object.keys(docs).length }); }
  if (b.action === "kv") { const byName = {}; (await getPeople()).forEach(p => { if (p && p.name) byName[p.name] = p.id; });
    const ids = v => JSON.parse(JSON.stringify(v).replace(/"@([^"|]+)(\||")/g, (m, n, end) => byName[n] ? '"' + byName[n] + end : m));
    for (const [k, v] of Object.entries(b.kv || {})) if (/^lhq_[a-z0-9_]+$/i.test(k)) await s.setJSON("kv/" + k, ids(v));
    const { data: idx } = await getIndex(); await s.setJSON("index", Object.assign({}, idx, { rev: now, at: now })); return json({ ok: true }); }
  return fail("Unknown Sandbox action.");
}
export async function reset(req, me) {
  if (!isPreview()) return fail("This only works on a preview, never on the live site.", 403);
  if (!isDirector(me)) return fail("Only the Director can empty the preview.", 403);
  const list = await wipe(p => p.id === me.id);
  await store().setJSON("index", { rev: Date.now(), docs: {}, at: Date.now(), epoch: crypto.randomBytes(6).toString("hex") });
  return json({ ok: true, people: list.map(pub) });
}

/* Recently deleted: list (older than 30 days are removed for good) and restore */
export async function trash(req, me) {
  if (!can(me, "restore")) return fail("You don't have permission to restore documents.", 403);
  const s = store(), all = await readAll("trash/"), keep = [];
  for (const d of all) {
    if (Date.now() - (d.deletedAt || 0) > TRASH_DAYS * 864e5) await s.delete("trash/" + d.id);
    else keep.push({ id: d.id, type: d.type || "quote", number: d.number, student: d.student || d.name || "", deletedBy: d.deletedBy || "", deletedAt: d.deletedAt || 0 });
  }
  keep.sort((a, b) => b.deletedAt - a.deletedAt);
  return json({ trash: keep });
}
export async function restore(req, me) {
  if (!can(me, "restore")) return fail("You don't have permission to restore documents.", 403);
  const { id } = await req.json().catch(() => ({}));
  const s = store(), d = await s.get("trash/" + id, { type: "json" });
  if (!d) return fail("That document is no longer in Recently deleted.", 404);
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data: idx, etag } = await getIndex(), docs = idx.docs || {}, type = d.type || "quote", now = Date.now();
    let note = "";
    if (Object.entries(docs).some(([k, x]) => k !== d.id && x.type === type && String(x.number).toUpperCase() === String(d.number).toUpperCase())) {
      let max = 0; Object.values(docs).forEach(x => { const q = parseNum(x.type, x.number); if (q && q.type === type && q.n > max) max = q.n; });
      note = d.number; d.number = fmtNum(type, max + 1);
    }
    delete d.deletedBy; delete d.deletedAt;
    d.savedAt = now; (d.log = d.log || []).push({ a: "restored", by: me.name, at: now, was: note });
    docs[d.id] = { type, number: d.number, savedAt: now, by: me.name, r: (idx.rev || 0) + 1 };
    if (idx.gone) delete idx.gone[d.id];
    idx.docs = docs; idx.rev = (idx.rev || 0) + 1; idx.at = now; if (!idx.epoch) idx.epoch = crypto.randomBytes(6).toString("hex");
    const res = await s.setJSON("index", idx, etag ? { onlyIfMatch: etag } : { onlyIfNew: true });
    if (res && res.modified === false) continue;
    await s.setJSON("doc/" + d.id, d); await s.delete("trash/" + d.id);
    await act(me, "documents", "doc.restore", `Restored ${docName(d)}${note ? " (was " + note + ")" : ""}`, "documents", d.id);
    return json({ ok: true, doc: d, rev: idx.rev, renumbered: note });
  }
  return fail("Too many saves at once. Try again.", 409);
}

export async function managePeople(req, me) {
  const b = await req.json().catch(() => ({}));
  if (dbMode()) {
    if (b.action === "mypin" || b.action === "pin") return fail("PINs are replaced by passwords. Use a setup code instead.", 410);
    if (["add", "code", "unlock", "outall", "email", "username", "off", "on", "students", "link"].includes(b.action)) {
      if (!staff(me)) return fail("Only LHQ admin can manage people.", 403);
      if (b.action === "add") b.perms = Array.isArray(b.perms) ? b.perms.filter(x => PERMS.includes(x)) : null;   // an office role's access (Mockup 58)
      const r = await A.manage(me, b);
      return json(Object.assign({ ok: true }, r, b.action === "students" ? {} : { people: (await A.peopleForStaff(me)).map(pub) }));
    }
    if (b.action === "list") { if (!staff(me)) return fail("Only LHQ admin can manage people.", 403); return json({ people: (await A.peopleForStaff(me)).map(pub) }); }
  }
  const list = await getPeople();
  const find = id => list.find(p => p.id === id);
  if (b.action === "mypin") {
    const p = find(me.id);
    if (hashPin(b.current, p.salt) !== p.hash) return fail("Your current PIN is wrong.", 401);
    if (!pinOk(b.pin)) return fail("Choose a PIN of 4 to 6 digits.");
    p.salt = crypto.randomBytes(16).toString("hex"); p.hash = hashPin(b.pin, p.salt); p.pv = (p.pv || 1) + 1;
    await putPeople(list); return json({ ok: true, token: newToken(p), people: list.map(pub) });
  }
  if (b.action === "view") {   // what each person sees: lean (the default) or full
    const p = find(me.id); p.view = b.view === "full" ? "full" : "lean"; p.feat = {};   // Lean or Full sets every feature at once
    await putPeople(list); return json({ ok: true, me: pub(p) });
  }
  if (b.action === "feat") {   // Lean with features added one at a time (✎ on Home); all on is Full
    const F = ["cards", "focus", "plan", "habits", "review"], p = find(me.id); if (!F.includes(b.k)) return fail("Which feature?");
    const cur = p.view === "full" ? Object.fromEntries(F.map(x => [x, 1])) : Object.assign({}, p.feat || {});
    if (b.on) cur[b.k] = 1; else delete cur[b.k];
    if (F.every(x => cur[x])) { p.view = "full"; p.feat = {}; } else { p.view = "lean"; p.feat = cur; }
    await putPeople(list); return json({ ok: true, me: pub(p) });
  }
  if (b.action === "nav") {   // what each person keeps in the bar and sidebar (after Home): up to 3 places, or null for the default
    const p = find(me.id), OK = ["students", "docs", "business", "reports", "calendar", "tutors", "activity", "teach", "settings"];
    p.nav = Array.isArray(b.nav) ? [...new Set(b.nav.filter(x => OK.includes(x)))].slice(0, 3) : null;
    await putPeople(list); return json({ ok: true, me: pub(p) });
  }
  if (b.action === "home") {   // each person's own Home cards
    const p = find(me.id); p.home = Array.isArray(b.cards) ? b.cards.filter(x => typeof x === "string").slice(0, 6) : null;
    await putPeople(list); return json({ ok: true, me: pub(p) });
  }
  if (b.action === "cards") {   // each person's own cards on Business, Students, a student's page, Tutors
    const page = String(b.page || "");
    if (!/^(biz|bizlay|students|student|tutors|teach|tstudent|money|scols|nl)$/.test(page)) return fail("Unknown page.");
    const ok = x => typeof x === "string" ? x.length <= 40 : x && typeof x === "object" && JSON.stringify(x).length <= 600;
    const chosen = Array.isArray(b.cards) ? b.cards.filter(ok).slice(0, page === "nl" ? 80 : page === "bizlay" ? 40 : 16) : null;   // nl: notifications put off for later, handed on or not needed (Mockup 59)
    const p = find(me.id); p.cards = Object.assign({}, p.cards || {}, { [page]: chosen });
    if (JSON.stringify(p.cards).length > 40000) return fail("Too many cards.");
    await putPeople(list); return json({ ok: true, me: pub(p) });
  }
  if (!staff(me)) return fail("Only LHQ admin can manage people.", 403);
  if (b.action === "list") return json({ people: list.map(pub) });
  const D = isDirector(me);
  // admins with the "tutors" permission look after tutors only; everything else is the Director's
  const mayTouch = p => D ? true : (can(me, "tutors") && p.role === "tutor");
  if (b.action === "add") {
    const role = D && b.role === "admin" ? "admin" : "tutor";
    if (!D && !can(me, "tutors")) return fail("Only the Director can add people.", 403);
    if (!String(b.name || "").trim()) return fail("Add a name.");
    if (!pinOk(b.pin)) return fail("Choose a PIN of 4 to 6 digits.");
    if (list.some(p => p.name.toLowerCase() === String(b.name).trim().toLowerCase())) return fail("Someone with that name already exists.");
    const salt = crypto.randomBytes(16).toString("hex");
    list.push({ id: "p" + crypto.randomBytes(5).toString("hex"), name: String(b.name).trim(), role, perms: role === "admin" ? ADMIN_DEFAULT.slice() : [], tutor: role === "tutor" ? true : !!b.tutor, active: true, salt, hash: hashPin(b.pin, salt), pv: 1 });
  } else {
    const p = find(b.id); if (!p) return fail("Person not found.", 404);
    if (p.id === me.id) return fail("Change your own PIN under My account.");
    if (isDirector(p)) return fail("Nobody can change the Director's account.", 403);
    if (!mayTouch(p)) return fail("Only the Director can change this person.", 403);
    if (b.action === "access") {   // Director: role, teaching, permissions
      if (!D) return fail("Only the Director can change permissions.", 403);
      if (b.role) { if (!["admin", "tutor", "bdo"].includes(b.role) || !["admin", "tutor", "bdo"].includes(p.role)) return fail("Unknown role."); if (b.role !== p.role) p.perms = b.role === "admin" ? ADMIN_DEFAULT.slice() : []; if (p.role === "tutor" && b.role !== "tutor") p.tutor = true; p.role = b.role; }
      if (Array.isArray(b.perms)) { const jp = jobPerms(p), had = p.perms || []; p.perms = p.role === "admin" ? b.perms.filter(x => PERMS.includes(x) && (had.includes(x) || !jp.includes(x))) : []; }   // access a job adds is never stored (Mockup 70)
      if (typeof b.tutor === "boolean") p.tutor = p.role === "tutor" ? true : b.tutor;
      if (b.name && String(b.name).trim()) p.name = String(b.name).trim();
    } else if (b.action === "pin") {
      if (!pinOk(b.pin)) return fail("Choose a PIN of 4 to 6 digits.");
      p.salt = crypto.randomBytes(16).toString("hex"); p.hash = hashPin(b.pin, p.salt); p.pv = (p.pv || 1) + 1;
      await store().delete("fails/" + p.id);
    } else if (b.action === "off") { p.active = false; p.pv = (p.pv || 1) + 1; }
    else if (b.action === "on") { p.active = true; }
    else if (b.action === "remove") {
      if (!D) return fail("Only the Director can remove accounts.", 403);
      list.splice(list.indexOf(p), 1);
    }
    else return fail("Unknown action.");
  }
  await putPeople(list);
  return json({ ok: true, people: list.map(pub) });
}

/* ---------- the tutor area: a tutor sees only their own students' tuition cards and logs ---------- */
export const nk = v => String(v || "").trim().toLowerCase().replace(/\s+/g, " ");
export const isTutor = p => p && (p.role === "tutor" || p.tutor);
export async function tutorData(me) {
  const mine = n => nk(n) === nk(me.name);
  const cards = (await readAll("doc/")).filter(d => d.type === "card" && (d.subjects || []).some(x => mine(x.tutor)))
    .map(c => ({ id: c.id, number: c.number, date: c.date, student: c.student, level: c.level, exam: c.exam, school: c.school, where: c.where,
      periodStart: c.periodStart, periodEnd: c.periodEnd, period: c.period, tt: c.tt, cardNote: c.cardNote, savedAt: c.savedAt, updatedAt: c.updatedAt || c.savedAt, createdAt: ((c.log || [])[0] || {}).at || c.savedAt, subjects: (c.subjects || []).filter(x => mine(x.tutor)) }));
  const keys = new Set(); cards.forEach(c => c.subjects.forEach(x => keys.add(nk(c.student) + "|" + nk(x.name))));
  const [logs, classes, reps] = await Promise.all(["lhq_logs", "lhq_classes", "lhq_treps"].map(k => store().get("kv/" + k, { type: "json" })));
  const entries = Object.values((logs && logs.e) || {}).filter(e => e && (keys.has(e.k) || mine(e.tutor)));
  const cls = Object.values(classes || {}).filter(c => c && !c.del && mine(c.tutor));
  const since = new Date(Date.now() - 100 * 864e5).toISOString().slice(0, 10);
  const reports = Object.values((reps && reps.e) || {}).filter(r => r && mine(r.tutor) && (r.d || "") >= since);
  return { cards, keys, entries, classes: cls, reports };
}
/* write one shared key safely when several tutors save at once, then tell staff devices it changed */
export async function writeKv(k, change) {
  const s = store();
  for (let i = 0; i < 6; i++) {
    const r = await s.getWithMetadata("kv/" + k, { type: "json" });
    const next = change(r ? r.data : null);
    const res = await s.setJSON("kv/" + k, next, r ? { onlyIfMatch: r.etag } : { onlyIfNew: true });
    if (res && res.modified === false) continue;
    for (let j = 0; j < 6; j++) {
      const { data: idx, etag } = await getIndex();
      (idx.kvr = idx.kvr || {})[k] = (idx.rev || 0) + 1; idx.rev = (idx.rev || 0) + 1; idx.at = Date.now(); if (!idx.epoch) idx.epoch = crypto.randomBytes(6).toString("hex");
      const w = await s.setJSON("index", idx, etag ? { onlyIfMatch: etag } : { onlyIfNew: true });
      if (!(w && w.modified === false)) break;
    }
    return next;
  }
  throw new Error("Too many saves at once. Try again.");
}
/* Rename a student or a tutor everywhere (Group B step 2, 8 Dec 2026). Names and name-keys are used as links across the
   Hub (documents, logs, trackers, pay, profiles, timetables…), so a rename rewrites every place at once: a value equal to
   the old name becomes the new name, the old key becomes the new key, and "oldkey|…" and "s:oldkey" keys follow.
   Free text (notes, comments) is left as written. History and the deleted bin keep the old name. */
export function renamer(fromName, toName) {
  const ok = nk(fromName), nk2 = nk(toName);
  const str = v => {
    if (typeof v !== "string") return v;
    if (v === ok) return nk2;
    if (v.length < 120 && !v.includes("\n") && nk(v) === ok) return toName;
    if (v.startsWith(ok + "|")) return nk2 + v.slice(ok.length);
    if (v === "s:" + ok || v === "p:" + ok) return v.slice(0, 2) + nk2;
    if (v.includes("\n") && v.split("\n").some(l => nk(l) === ok)) return v.split("\n").map(l => nk(l) === ok ? toName : l).join("\n");
    return v;
  };
  const walk = v => Array.isArray(v) ? v.map(walk) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [str(k), walk(x)])) : str(v);
  return walk;
}
export async function renameAll(req, me) {
  const b = (await req.json().catch(() => null)) || {}, kind = b.kind === "tutor" ? "tutor" : "student", txt = (v, n) => String(v || "").trim().replace(/\s+/g, " ").slice(0, n);
  if (!(isDirector(me) || can(me, kind === "tutor" ? "tutors" : "students"))) return fail("You can't rename " + kind + "s.", 403);
  if (inSbx()) return fail("Not in the Sandbox.", 403);
  const from = txt(b.from, 80), to = txt(b.to, 80);
  if (!from || !to) return fail("Give the old and the new name.");
  if (nk(from) === nk(to) && from === to) return fail("That's the same name.");
  const s = store(), st = (await s.get("kv/lhq_students", { type: "json" })) || {};
  if (kind === "student") {
    if (!st[nk(from)]) return fail("There's no student called " + from + ".", 404);
    if (nk(from) !== nk(to) && st[nk(to)]) return fail("There's already a student called " + to + ". Add a middle name or initial to tell them apart.", 409);
  } else if (dbMode()) {
    const clash = await one("SELECT id FROM people WHERE lower(name) = lower($1) AND role IN ('tutor', 'admin', 'director') AND NOT del", [to]);
    if (clash && nk(from) !== nk(to)) return fail("Someone on the staff is already called " + to + ".", 409);
  }
  const walk = renamer(from, to), changed = { docs: 0, lists: [] };
  /* the student's row keeps its id (and so its account and parents); only its key and name change */
  if (dbMode() && kind === "student") await q("UPDATE students SET key = $2, name = $3, info = CASE WHEN info ? 'hubKey' THEN jsonb_set(info, '{hubKey}', to_jsonb($2::text)) ELSE info END WHERE key = $1 AND NOT EXISTS (SELECT 1 FROM students s2 WHERE s2.key = $2 AND s2.key <> $1)", [nk(from), nk(to), to]);
  /* every list, written through writeKv so devices pick up the change */
  const keys = (await s.list({ prefix: "kv/" })).blobs.map(x => x.key).filter(k => /^kv\/lhq_/.test(k));
  for (const key of keys) {
    const k = key.slice(3), v = await s.get(key, { type: "json" }); if (v == null) continue;
    if (JSON.stringify(walk(v)) === JSON.stringify(v)) continue;
    await writeKv(k, old => walk(old)); changed.lists.push(k);
  }
  /* documents (quotes, invoices, receipts, cards) */
  const docs = typeof s.getAll === "function" ? await s.getAll("doc/") : [];
  const ups = docs.filter(d => d && !d.del).map(d => ({ d, n: walk(d) })).filter(x => JSON.stringify(x.n) !== JSON.stringify(x.d)).map(x => ({ doc: x.n }));
  for (let i = 0; i < ups.length; i += 40) await writeDocs(Object.assign({}, me, { role: "director" }), ups.slice(i, i + 40));
  changed.docs = ups.length;
  /* the account and the shared records keep the same id, with the new name */
  if (dbMode()) {
    await q("UPDATE people SET name = $2 WHERE lower(name) = lower($1) AND role = $3 AND NOT del", [from, to, kind === "tutor" ? "tutor" : "student"]);
    if (kind === "tutor") await q("UPDATE people SET name = $2 WHERE lower(name) = lower($1) AND role IN ('admin', 'director') AND also_tutor AND NOT del", [from, to]);
  }
  await act(me, kind === "tutor" ? "people" : "teaching", kind + ".rename", `Renamed ${from} to ${to} · ${changed.docs} document${changed.docs === 1 ? "" : "s"}, ${changed.lists.length} list${changed.lists.length === 1 ? "" : "s"}`, kind, nk(to), changed);
  return json({ ok: true, key: nk(to), docs: changed.docs, lists: changed.lists });
}
/* the master timetable for a tutor, read only: every session that week, one box per tutor, subject and time.
   Other tutors' students show as a count unless Settings › Timetables says tutors see names (tt.tnames). */
export async function masterGet(req, me) {
  if (!isTutor(me) && !staff(me)) return fail("This part is for LHQ staff.", 403);
  if (!(await gOn("master", me))) return NOT_ON();
  const S = await sched(), w = Math.max(0, Math.min(3, +new URL(req.url).searchParams.get("w") || 0)), t = mwToday();
  const mon = S.addDays(t, -((S.parse(t).getDay() + 6) % 7) + 7 * w), sun = S.addDays(mon, 6);
  const set = (await store().get("kv/lhq_settings", { type: "json" })) || {}, names = !!(set.tt || {}).tnames || staff(me);
  const cards = (await readAll("doc/")).filter(d => d && d.type === "card" && !d.del), byId = new Map(cards.map(c => [c.id, c]));
  const m = new Map(), mine = n => nk(n) === nk(me.name);
  S.sessions(cards, mon, sun, { cancelled: true }).forEach(x => { const c = byId.get(x.card) || {}, k = [x.date, x.s, x.e, nk(x.tutor), nk(x.sub)].join("|");
    if (!m.has(k)) m.set(k, { date: x.date, s: x.s, e: x.e, a: x.a, b: x.b, tutor: x.tutor, sub: x.sub, prog: c.tt === "fast" ? "ft" : c.tt === "hol" ? "hol" : "term", st: [], cx: 0, mine: mine(x.tutor) ? 1 : 0 });
    const g = m.get(k); g.st.push(x.student); if (x.cx) g.cx = 1; });
  const slots = [...m.values()].map(g => (g.mine || names) ? g : Object.assign(g, { st: g.st.map(() => "A student") }));
  const hol = S.cal().cal.find(h => h.kind === "holiday" && h.from <= sun && h.to >= mon) || null;
  return json({ w, mon, slots, hol, hidden: !names });
}

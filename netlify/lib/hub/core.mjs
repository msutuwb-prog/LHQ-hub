// LHQ Hub server, part: core (split from netlify/functions/hub.mjs; see that file for the storage notes)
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
import { isTutor } from "./data.mjs";
import { isAdv } from "./lists.mjs";
import { syncActivity } from "./people.mjs";


/* With the shared records' database switched on, people and sign-in live there (username or email + password, see
   netlify/lib/auth.mjs); everything below keeps using getPeople/putPeople/whoIs and doesn't notice.
   Without it, the original Blobs list and PINs are used, exactly as before. */
export let testDb = false;
export const _setDbMode = v => { testDb = v; };
export const envGet = k => { try { return (globalThis.Netlify && globalThis.Netlify.env && globalThis.Netlify.env.get(k)) || process.env[k]; } catch { return process.env[k]; } };
/* Lilongwe time (UTC+2, no summer time). One place: LHQ_TZ_HOURS changes it for a centre elsewhere. */
export const TZ_MS = (Number(envGet("LHQ_TZ_HOURS")) || 2) * 3600e3; globalThis.LHQ_TZ_MS = TZ_MS;
export const dbMode = () => testDb || !!envGet("DATABASE_URL");   // Supabase only, never Netlify Database (see netlify/lib/db.mjs)
export let moved = false;

export let testStore = null;
export const _setStore = s => { testStore = s; };
// Deploy previews (and branch deploys) get their own storage, so trying things there never touches LHQ's real documents
export let site = "production";
/* a separate test site (its own Netlify account, e.g. lhqhub-test) sets LHQ_TEST=yes: it then behaves as a test copy (demo data, the gold strip);
   also any site whose Netlify name or address starts "lhqhub-test", in case the variable doesn't reach the functions */
export let siteName = "";
export const whichSite = (req, context) => { try { return (context && context.site && context.site.name) || new URL(req.url).hostname; } catch { return ""; } };
export const testName = n => /^lhqhub-test/i.test(String(n || ""));
export const testSite = () => { try { return testName(siteName) || String((globalThis.Netlify && Netlify.env.get("LHQ_TEST")) || process.env.LHQ_TEST || "").toLowerCase() === "yes"; } catch { return testName(siteName); } };
export const isPreview = () => site !== "production" || testSite();
export const blobs = () => testStore || getStore({ name: isPreview() ? "lhq-hub-preview" : "lhq-hub", consistency: "strong" });
/* One system: once the Director has copied the Hub into the database and switched to it (Settings › Shared records), every
   document, list, money entry and tutor log is read and written there. Until then, and if it is ever switched back,
   Netlify Blobs are used as before. The switch is a setting, so it can be undone without a new deploy. */
export let storeOnDb = false;
/* The Sandbox (release 3a, agreed 22 Nov): the Director's made-up LHQ. Every read and write in a Sandbox request goes under "sbx/",
   so it never touches real documents or lists. People are shared (the real staff and tutors); nothing is sent; no activity is recorded. */
export const SBX = new AsyncLocalStorage(), inSbx = () => !!SBX.getStore(), SBX_P = "sbx/", SBX_PASS = k => k === "people" || k.startsWith("fails/");
export function sbxStore(b) { const K = k => SBX_PASS(k) ? k : SBX_P + k;
  return { get: (k, o) => b.get(K(k), o), getWithMetadata: (k, o) => b.getWithMetadata(K(k), o), setJSON: (k, v, o) => b.setJSON(K(k), v, o), delete: k => b.delete(K(k)),
    list: async (o = {}) => { const r = await b.list({ prefix: SBX_P + (o.prefix || "") }); return { blobs: r.blobs.map(x => Object.assign({}, x, { key: x.key.slice(SBX_P.length) })) }; },
    ...(b.getAll ? { getAll: p => b.getAll(SBX_P + p) } : {}), ...(b.setMany ? { setMany: L => b.setMany(L.map(([k, v]) => [K(k), v])) } : {}) }; }
export const store = () => { const b = storeOnDb ? pgStore : blobs(); return inSbx() ? sbxStore(b) : b; };
export let _udb = { v: null, at: 0 };
/* setters: the split server files change these through here (an imported binding is read-only) */
export const setSite = (s, n) => { site = s; if (n !== undefined) siteName = n; };
export const setStoreOnDb = v => { storeOnDb = v; };
export const setDbFlags = v => { storeOnDb = v; _udb = { v, at: Date.now() }; };
export async function usesDbStore() {
  if (!dbMode()) return false;
  if (_udb.v !== null && Date.now() - _udb.at < 60000 && !testDb) return _udb.v;   // asked once a minute, not on every request (one less trip to the database)
  const v = await usesDbStore0(); if (v === null) return false;   // the database didn't answer: ask again next time, don't remember "no"
  _udb = { v, at: Date.now() }; return v;
}
export async function usesDbStore0() {
  try {
    const r = await one("SELECT value FROM settings WHERE key = 'hub_store' AND NOT del"); if (r) return r.value === "db";
    /* Supabase only (24 Nov): a new Hub with nothing in the old storage keeps everything in the database from the start, and says so once */
    if (await blobs().get("index", { type: "json" }).catch(() => null)) return false;
    await q("INSERT INTO settings (id, key, scope, value) VALUES ($1, 'hub_store', 'staff', $2) ON CONFLICT DO NOTHING", ["se" + crypto.randomBytes(8).toString("hex"), JSON.stringify("db")]);
    return true;
  } catch { return null; }
}

/* compare two values whatever order their keys come in (the database keeps keys in its own order) */
export const canon = v => JSON.stringify(v, (k, x) => x && typeof x === "object" && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, key) => (o[key] = x[key], o), {}) : x);

export const KV_KEYS = ["lhq_gs", "lhq_rreq", "lhq_preq", "lhq_pgrp", "lhq_paid", "lhq_seen", "lhq_sfb", "lhq_syl", "lhq_fam", "lhq_bal", "lhq_settings", "lhq_templates", "lhq_counters", "lhq_repEdits", "lhq_logs", "lhq_tlinks", "lhq_students", "lhq_spend", "lhq_budget", "lhq_income", "lhq_classes", "lhq_treps", "lhq_avail", "lhq_cardack", "lhq_makeups", "lhq_reqs", "lhq_clashes", "lhq_moves", "lhq_confirmer", "lhq_sradone", "lhq_sreports", "lhq_notices", "lhq_targets", "lhq_myexams", "lhq_kpi", "lhq_pay", "lhq_asks", "lhq_school", "lhq_fu", "lhq_obj", "lhq_fx", "lhq_prof", "lhq_bk", "lhq_away", "lhq_tt", "lhq_groups", "lhq_schcal", "lhq_settle", "lhq_content", "lhq_mara", "lhq_mbk", "lhq_intake", "lhq_results", "lhq_cmp", "lhq_trev", "lhq_mask", "lhq_mchg", "lhq_mlog", "lhq_adv", "lhq_fund", "lhq_risk", "lhq_bank", "lhq_trk", "lhq_lsc"];

/* ---------- roles and permissions ---------- */
export const PERMS = ["advisor", "lsc", "acct", "content", "tcoord", "bdo", "ann", "quotes", "receipts", "cards", "delete", "restore", "students", "money", "tpay", "tutors", "msgs", "numbering", "backup", "classes", "moveclass", "spend", "pl"];
export const ADMIN_DEFAULT = ["quotes", "cards", "delete", "restore", "students", "tutors", "msgs", "classes"];
export const TYPE_PERM = { quote: "quotes", invoice: "quotes", receipt: "receipts", card: "cards" };
// settings fields: lists and wording can be given to admins; everything else (bank, contact, payment rules) is the Director's
export const LIST_FIELDS = ["subjects", "levels", "methods", "includes", "tutors", "grades", "gradeBasis", "sessionLengths", "spendCats", "heardFrom", "districts"];
/* Business: who may read each part. Spending goes to whoever records it or sees profit and loss; budgets with profit and loss. */
/* teaching records (session logs, daily reports, reviews ticked, targets, follow-ups, notices, make-ups): not on the phones of
   staff whose work doesn't touch teaching (a BDO-only account, the Business Advisor) — Group B step 3 */
export const TEACH_READ = p => isDirector(p) || ["tutors", "students", "cards", "classes", "tcoord", "lsc", "tpay", "pl", "money", "quotes", "receipts"].some(k => can(p, k)) || isTutor(p);
export const KV_READ = { lhq_rreq: p => isDirector(p) || can(p, "quotes") || can(p, "receipts") || can(p, "acct"), lhq_preq: p => isDirector(p) || can(p, "quotes") || can(p, "receipts") || can(p, "acct") || can(p, "students"), lhq_pgrp: p => isDirector(p) || can(p, "quotes"), lhq_paid: p => isDirector(p) || can(p, "acct") || can(p, "receipts"), lhq_seen: p => staff(p), lhq_sfb: p => isDirector(p) || can(p, "tcoord"), lhq_logs: TEACH_READ, lhq_treps: TEACH_READ, lhq_sradone: TEACH_READ, lhq_targets: TEACH_READ, lhq_fu: TEACH_READ, lhq_notices: TEACH_READ, lhq_makeups: TEACH_READ, lhq_confirmer: TEACH_READ, lhq_obj: TEACH_READ,
  lhq_fam: p => isDirector(p) || can(p, "students") || can(p, "bdo"),   // families: Director, admin with students, the BDO (agreed 22 Nov)
  lhq_bk: p => isDirector(p), lhq_bal: p => isDirector(p) || can(p, "acct") || can(p, "pl"),   // money accounts and their daily balances
  lhq_spend: p => can(p, "spend") || can(p, "pl"), lhq_income: p => can(p, "spend") || can(p, "pl"), lhq_budget: p => can(p, "pl"),
  lhq_sreports: p => isDirector(p) || can(p, "tutors"),
  lhq_prof: p => isDirector(p) || can(p, "students") || can(p, "tutors"),   // profiles hold health notes and pay: LHQ only
  lhq_kpi: p => isDirector(p) || can(p, "tutors") || can(p, "tcoord"),
  lhq_pay: p => isDirector(p) || can(p, "tpay"), lhq_intake: p => isDirector(p) || can(p, "tcoord") || can(p, "students") || can(p, "tutors"), lhq_gs: p => isDirector(p) || can(p, "tcoord") || can(p, "students") || can(p, "tutors"), lhq_results: p => isDirector(p) || can(p, "tcoord") || can(p, "students") || can(p, "tutors"), lhq_cmp: p => isDirector(p) || can(p, "tcoord") || can(p, "tutors") || can(p, "students"), lhq_trev: p => isDirector(p) || can(p, "tcoord") || can(p, "students") || can(p, "quotes"), lhq_adv: p => isDirector(p) || isAdv(p) || can(p, "acct"), lhq_bank: p => isDirector(p) || can(p, "acct"), lhq_trk: p => isDirector(p) || can(p, "lsc") || can(p, "tutors") || can(p, "students") || can(p, "tcoord"), lhq_lsc: p => isDirector(p) || can(p, "lsc"), lhq_fund: p => isDirector(p) || isAdv(p) || can(p, "acct"), lhq_risk: p => isDirector(p) || isAdv(p) || can(p, "acct") || can(p, "tcoord"), lhq_mara: p => staff(p), lhq_mask: p => isDirector(p) || can(p, "tcoord") || can(p, "students") || can(p, "tutors"), lhq_mchg: p => staff(p), lhq_mlog: p => staff(p), lhq_mbk: p => isDirector(p) || can(p, "students") || can(p, "tutors") || can(p, "money"), lhq_content: p => isDirector(p) || can(p, "content") || can(p, "tutors"), lhq_settle: p => isDirector(p) || can(p, "acct") || can(p, "money") || can(p, "tutors"), lhq_asks: p => isDirector(p) || can(p, "tutors"), lhq_school: p => isDirector(p) || can(p, "students") || can(p, "tutors"), lhq_fu: p => isDirector(p) || can(p, "tutors"), lhq_fx: p => isDirector(p) || can(p, "money") || can(p, "money") };   // tutor pay: rules, placements, items, payslips (tutors get their own payslips through /api/hub/pay)   // tutor KPIs: observations, reviews (admin sees them only when the Director switches it on)   // students' daily reports: never tutors (they get averages only)
export const MERGED = ["lhq_spend", "lhq_income"];   // recorded on several devices at once: merged entry by entry
/* Spending is recorded on several devices at once, so entries are merged one by one (newest wins) instead of the whole list being replaced.
   Deleting marks an entry del:true, so a device that hasn't heard about it yet can't bring it back. */
export function mergeSpend(old, v, me) {
  const out = Object.assign({}, old || {});
  Object.entries(v || {}).forEach(([id, e]) => {
    if (!e || typeof e !== "object" || canon(e) === canon(out[id])) return;
    if (out[id] && (e.at || 0) < (out[id].at || 0)) return;
    const was = out[id];
    out[id] = Object.assign({}, e, { by: was ? was.by : me.name }, was ? { editedBy: me.name } : {});
  });
  return out;
}
/* Tutors' logs arrive from tutors' own sign-ins and from LHQ admin importing WhatsApp logs at the same time:
   merged entry by entry (newest "at" wins; a deleted entry stays as {x:1} so it can't come back) */
export function mergeLogs(old, v) {
  const o = old && typeof old === "object" ? old : {}, n = v && typeof v === "object" ? v : {};
  const e = Object.assign({}, o.e || {});
  Object.entries(n.e || {}).forEach(([id, x]) => { if (!x || typeof x !== "object") return;
    if (!e[id] || (x.at || 0) >= (e[id].at || 0)) e[id] = e[id] && e[id].cf && !x.cf ? Object.assign({}, x, { cf: e[id].cf }) : x; });   // a confirmation is only changed through /confirm
  const seen = new Set(), imports = [...(o.imports || []), ...(n.imports || [])].filter(i => { const k = canon(i); if (seen.has(k)) return false; seen.add(k); return true; }).slice(-200);
  return Object.assign({}, o, n, { e, imports });
}
export const TRASH_DAYS = 30;
// the editor's built-in values: a device saving settings for the first time sends these, which is not a change
export const SETTINGS_DEFAULT = { email: "learnhqes@gmail.com", phone: "265 992 525 250", bank: "National Bank of Malawi", accname: "LearnHQ Tutoring and Training",
  branch: "Gateway", accno: "1007401201", popphone: "0992 525 250", mobile: "0992 520 520", rate: "15000", validDays: "30", dueDays: "0", graceDays: "3" };
export const isDirector = p => p && p.role === "director";
/* Any job to anyone (Mockup 70): a job given to a person in Settings › Who does what adds only the access it needs, while they
   hold it (until its end date). The same table is in site/jobs.js. Never stored in the person's own access. */
export const JOB_PERMS = { intake: ["tcoord"], mu: ["classes"], disp: ["classes"], tt: ["classes", "moveclass"], trep: ["tcoord"], hol: ["cards"], cmp: ["tcoord"], renew: ["tcoord"], mchg: ["classes"], print: ["content"], crev: ["content"], enq: ["bdo"], chk: ["lsc"], rcpt: ["receipts"] };
const JC = { at: 0, jobs: {} };
export async function loadJobs(force) { if (!force && Date.now() - JC.at < 10000) return; try { JC.jobs = (((await store().get("kv/lhq_settings", { type: "json" })) || {}).jobs) || {}; } catch { } JC.at = Date.now(); }
export const dropJobs = () => { JC.at = 0; };
export const setJobs = j => { JC.jobs = j || {}; JC.at = Date.now(); };   // tests
const todayMW = () => new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10);   // Lilongwe
export const jobsOf = (pid, jobs) => { const J = jobs || JC.jobs, t = todayMW(); return Object.keys(J).filter(k => JOB_PERMS[k] && J[k] && J[k].to === pid && !(J[k].until && J[k].until < t)); };
export const jobPerms = (p, jobs) => !p || p.role !== "admin" ? [] : [...new Set(jobsOf(p.id, jobs).flatMap(k => JOB_PERMS[k]))];
export const can = (p, k) => isDirector(p) || (p && p.role === "admin" && ((p.perms || []).includes(k) || jobPerms(p).includes(k)));
export const staff = p => p && (p.role === "director" || p.role === "admin");
/* people saved before roles existed: the first admin becomes the Director, other admins get the admin defaults */
export function migrate(list) {
  let changed = false;
  if (!list.some(p => p.role)) {
    let dir = false;
    list.forEach(p => {
      if (p.admin && !dir) { p.role = "director"; dir = true; }
      else if (p.admin) { p.role = "admin"; p.perms = ADMIN_DEFAULT.slice(); }
      else { p.role = "tutor"; p.perms = []; }
      changed = true;   // "admin" is kept so the app before roles still works during the switch-over
    });
  }
  return changed;
}
export const PREFIX = { quote: "Q", invoice: "INV", receipt: "RCT", card: "TC" };
export const TOKEN_DAYS = 120;
export const MAX_FAILS = 5, LOCK_MIN = 15;

export const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
export const fail = (msg, status = 400) => json({ error: msg }, status);
export const b64 = b => Buffer.from(b).toString("base64url");
export const secret = () => process.env.LHQ_SECRET || (testStore ? "test-secret" : "");

export function sign(payload) {
  const body = b64(JSON.stringify(payload));
  return body + "." + crypto.createHmac("sha256", secret()).update(body).digest("base64url");
}
export function unsign(token) {
  const [body, mac] = String(token || "").split(".");
  if (!body || !mac) return null;
  const want = crypto.createHmac("sha256", secret()).update(body).digest("base64url");
  if (mac.length !== want.length || !crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(want))) return null;
  try { return JSON.parse(Buffer.from(body, "base64url").toString()); } catch { return null; }
}
export const hashPin = (pin, salt) => crypto.scryptSync(String(pin), salt, 32).toString("hex");
export const pinOk = pin => /^\d{4,6}$/.test(String(pin || ""));
export const pub = p => Object.assign({ id: p.id, name: p.name, role: p.role, admin: staff(p), tutor: !!p.tutor, perms: isDirector(p) ? PERMS.slice() : [...new Set((p.perms || []).concat(jobPerms(p)))], jperm: isDirector(p) ? [] : jobPerms(p).filter(k => !(p.perms || []).includes(k)), jobs: jobsOf(p.id), active: p.active !== false, home: p.home || null, cards: p.cards || {}, view: p.view === "full" ? "full" : "lean", feat: p.feat && typeof p.feat === "object" ? p.feat : {}, nav: Array.isArray(p.nav) ? p.nav : null, seen: p.seen || 0 },
  p.auth === "password" ? { auth: "password", username: p.username, email: p.email, status: p.status, hasPw: p.hasPw, locked: !!p.locked, codeUntil: p.codeUntil || null, children: p.children || undefined } : { auth: "pin" });

export async function getPeople() {
  if (dbMode()) {
    if (!moved) { await A.moveFromBlobs((await blobs().get("people", { type: "json" }).catch(() => null)) || []); moved = true; }   // the people from before the database (Blobs), once
    return A.listPeople();
  }
  const list = (await store().get("people", { type: "json" })) || [];
  if (migrate(list)) await putPeople(list);
  return list;
}
export async function putPeople(list) { list.forEach(p => { p.admin = p.role === "director" || p.role === "admin"; }); if (dbMode()) return A.savePeople(list); await store().setJSON("people", list); }
export function newToken(p) { return sign({ p: p.id, v: p.pv || 1, exp: Date.now() + TOKEN_DAYS * 864e5 }); }

export async function whoIs(req) {
  if (dbMode()) { if (!moved) await getPeople(); return A.personFromToken((req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "")); }
  const t = unsign((req.headers.get("authorization") || "").replace(/^Bearer\s+/i, ""));
  if (!t || t.exp < Date.now()) return null;
  const list = await getPeople(), p = list.find(x => x.id === t.p);
  if (!p || p.active === false || (p.pv || 1) !== t.v) return null;
  if (!p.seen || Date.now() - p.seen > 10 * 60000) { p.seen = Date.now(); await putPeople(list); }   // "last seen", at most every 10 minutes
  return p;
}

export async function getIndex() {
  const r = await store().getWithMetadata("index", { type: "json" });
  return r ? { data: r.data, etag: r.etag } : { data: { rev: 0, docs: {} }, etag: null };
}
export const parseNum = (type, n) => {
  const m = String(n || "").trim().match(/^(Q|INV|RCT|TC)-?(\d+)$/i);
  if (m) return { type: { Q: "quote", INV: "invoice", RCT: "receipt", TC: "card" }[m[1].toUpperCase()], n: +m[2] };
  const p = parseInt(n, 10); return isNaN(p) ? null : { type: type || "quote", n: p };
};
export const fmtNum = (type, n) => PREFIX[type] + "-" + String(n).padStart(4, "0");

export async function readAll(prefix) {
  const s = store();
  if (s.getAll) return s.getAll(prefix);
  const { blobs } = await s.list({ prefix });
  const out = [];
  for (let i = 0; i < blobs.length; i += 25) {
    const part = await Promise.all(blobs.slice(i, i + 25).map(b => s.get(b.key, { type: "json" })));
    out.push(...part.filter(Boolean));
  }
  return out;
}

/* ---------------- handlers ---------------- */
export async function people(req) {
  if (dbMode()) {
    /* a device still showing the old PIN screen (kept from before the update) gets told to refresh, instead of an empty list */
    if (!new URL(req.url).searchParams.get("v")) return json({ error: "LHQ Hub has been updated to passwords. Refresh this page (or close it and open it again) to sign in." });
    const list = await getPeople(); return json({ setup: list.length === 0, preview: isPreview(), mode: "password" });   // no names: nobody's name is shown before they sign in
  }
  const list = await getPeople();
  return json({ setup: list.length === 0, preview: isPreview(), people: list.filter(p => p.active !== false).map(p => ({ id: p.id, name: p.name, role: p.role, admin: staff(p), tutor: !!p.tutor })) });
}

export async function setup(req) {
  if (dbMode()) { const b = await req.json().catch(() => ({})); return json(await A.firstDirector(Object.assign(b, { ua: req.headers.get("user-agent") || "" }))); }
  const { name, pin, code } = await req.json().catch(() => ({}));
  if ((await getPeople()).length) return fail("LHQ Hub is already set up. Sign in instead.", 409);
  if (String(code || "").trim() !== secret().slice(0, 8)) return fail("That setup code is wrong. It's the first 8 characters of LHQ_SECRET in Netlify.", 403);
  if (!String(name || "").trim()) return fail("Add your name.");
  if (!pinOk(pin)) return fail("Choose a PIN of 4 to 6 digits.");
  const salt = crypto.randomBytes(16).toString("hex");
  const p = { id: "p" + crypto.randomBytes(5).toString("hex"), name: String(name).trim(), role: "director", perms: [], tutor: false, active: true, salt, hash: hashPin(pin, salt), pv: 1 };
  await putPeople([p]);
  return json({ token: newToken(p), me: pub(p) });
}

/* the Director forgot their PIN: the setup code (first 8 characters of LHQ_SECRET) sets a new one */
export async function recover(req) {
  const { code, pin } = await req.json().catch(() => ({}));
  // the setup code can't be guessed by trying many times: 5 wrong tries lock it for 15 minutes
  const s = store(), f = (await s.get("fails/_recover", { type: "json" })) || { n: 0, until: 0 };
  if (f.until > Date.now()) return fail(`Too many wrong setup codes. Try again in ${Math.ceil((f.until - Date.now()) / 60000)} minutes.`, 429);
  const want = Buffer.from(secret().slice(0, 8)), got = Buffer.from(String(code || "").trim());
  if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) {
    f.n = (f.n || 0) + 1; if (f.n >= MAX_FAILS) { f.n = 0; f.until = Date.now() + LOCK_MIN * 60000; }
    await s.setJSON("fails/_recover", f);
    return fail("That setup code is wrong.", 403);
  }
  await s.delete("fails/_recover");
  if (!pinOk(pin)) return fail("Choose a PIN of 4 to 6 digits.");
  const list = await getPeople(), p = list.find(isDirector);
  if (!p) return fail("There is no Director yet.", 404);
  p.salt = crypto.randomBytes(16).toString("hex"); p.hash = hashPin(pin, p.salt); p.pv = (p.pv || 1) + 1; p.active = true;
  await putPeople(list); await store().delete("fails/" + p.id);
  return json({ token: newToken(p), me: pub(p) });
}

export async function login(req) {
  if (dbMode()) return fail("Sign in with your username or email and your password.", 410);
  const { id, pin } = await req.json().catch(() => ({}));
  const s = store(), p = (await getPeople()).find(x => x.id === id && x.active !== false);
  if (!p) return fail("That person can't sign in. Ask LHQ admin.", 403);
  const f = (await s.get("fails/" + id, { type: "json" })) || { n: 0, until: 0 };
  if (f.until > Date.now()) return fail(`Too many wrong PINs. Try again in ${Math.ceil((f.until - Date.now()) / 60000)} minutes.`, 429);
  const a = Buffer.from(hashPin(pin, p.salt)), b = Buffer.from(p.hash);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    f.n = (f.n || 0) + 1;
    if (f.n >= MAX_FAILS) { f.n = 0; f.until = Date.now() + LOCK_MIN * 60000; }
    await s.setJSON("fails/" + id, f);
    return fail(f.until > Date.now() ? `Too many wrong PINs. Try again in ${LOCK_MIN} minutes.` : "Wrong PIN.", 401);
  }
  if (f.n || f.until) await s.delete("fails/" + id);
  return json({ token: newToken(p), me: pub(p) });
}

/* money on documents (D1, 11 Dec): quotes, invoices and receipts reach staff without money access with the amounts taken out,
   so the Tuition Coordinator, the L&S Coordinator, the BDO and the Content Coordinator never receive them (they keep who,
   what, the sessions and the dates). Before, this was hidden only on the screen. */
const MONEY_PERMS = ["quotes", "receipts", "money", "acct", "pl", "spend", "tpay", "advisor"];
export const moneyOK = me => isDirector(me) || MONEY_PERMS.some(k => can(me, k));
const MONEY_FIELDS = ["total", "paid", "received", "prevPaid", "discValue", "discType", "balance", "amount", "fee", "plan", "instalments", "bank", "accNo", "payRef", "pd", "pref", "method"];
export function redactDoc(d, me) { if (!d || !["quote", "invoice", "receipt"].includes(d.type) || moneyOK(me)) return d;
  const x = Object.assign({}, d, { items: (d.items || []).map(i => ({ desc: i.desc, sessions: i.sessions, days: i.days })), redacted: 1 }); MONEY_FIELDS.forEach(f => delete x[f]); return x; }
export async function state(req, me) {
  if (!staff(me)) return fail("Only LHQ admin can open documents.", 403);
  const q = new URL(req.url).searchParams, since = Number(q.get("since"));
  const { data: cur } = await getIndex();
  if (q.has("since") && since >= (cur.floor || 0) && q.get("epoch") === String(cur.epoch || "") && since <= cur.rev) return delta(cur, since, me);
  const [{ data: idx }, docs, kvs] = await Promise.all([getIndex(), readAll("doc/"), Promise.all(KV_KEYS.map(k => store().get("kv/" + k, { type: "json" })))]);
  const kv = {}; KV_KEYS.forEach((k, i) => { if (kvs[i] != null && (!KV_READ[k] || KV_READ[k](me))) kv[k] = kvs[i]; });
  docs.sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
  return json({ rev: idx.rev, epoch: idx.epoch || "", docs: docs.map(d => redactDoc(d, me)), kv, me: pub(me) });
}
/* only what changed after rev `since` */
export async function delta(idx, since, me) {
  const s = store(), ids = Object.entries(idx.docs || {}).filter(([, m]) => (m.r || 0) > since).map(([id]) => id);
  const docs = (await Promise.all(ids.map(id => s.get("doc/" + id, { type: "json" })))).filter(Boolean);
  // a save that has updated the index but not yet written its document: keep the device at `since` so it asks again
  const late = docs.length < ids.length || docs.some(d => (idx.docs[d.id] || {}).savedAt !== d.savedAt);
  const gone = Object.entries(idx.gone || {}).filter(([, r]) => r > since).map(([id]) => id);
  const kv = {}, hide = [];
  for (const k of KV_KEYS) {
    if (KV_READ[k] && !KV_READ[k](me)) { hide.push(k); continue; }
    if (((idx.kvr || {})[k] || 0) > since) { const v = await s.get("kv/" + k, { type: "json" }); if (v != null) kv[k] = v; }
  }
  return json({ delta: true, rev: late ? since : idx.rev, epoch: idx.epoch || "", docs: docs.map(d => redactDoc(d, me)), gone, kv, hide, me: pub(me) });
}

export async function rev(req, me) { const { data } = await getIndex(); return json({ rev: data.rev, epoch: data.epoch || "", me: pub(me) }); }
export const GONE_KEEP = 3000;
export function markGone(idx, id, r) { const g = idx.gone = idx.gone || {}; g[id] = r; const ks = Object.keys(g); if (ks.length > GONE_KEEP) { ks.sort((a, b) => g[a] - g[b]).slice(0, ks.length - GONE_KEEP).forEach(k => { idx.floor = Math.max(idx.floor || 0, g[k]); delete g[k]; }); } }

export const SKIP_DIFF = ["savedAt", "updatedAt", "updatedBy", "createdBy", "total", "receivedAmt", "log"];
export function changedKeys(a, b) {
  const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
  return [...keys].filter(k => !SKIP_DIFF.includes(k) && canon((a || {})[k] ?? "") !== canon((b || {})[k] ?? ""));
}
/* what this save is allowed to do; returns a message for the first thing that isn't */
export async function checkSync(me, upserts, deletes, kv) {
  if (isDirector(me)) return null;
  const s = store();
  for (const u of upserts) {
    const d = u && u.doc; if (!d) continue;
    const need = TYPE_PERM[d.type || "quote"];
    if (can(me, need)) continue;
    // saving a receipt also updates the amount paid on its invoice
    const old = await s.get("doc/" + d.id, { type: "json" });
    if (old && can(me, "receipts") && changedKeys(old, d).every(k => k === "paid")) continue;
    if (old && changedKeys(old, d).every(k => /^(sentAt|sentTo|waSentAt|waSentTo)$/.test(k))) continue;   // recording that it was sent
    return "You don't have permission to save " + (d.type === "card" ? "tuition cards" : d.type + "s") + ".";
  }
  if (deletes.length && !can(me, "delete")) return "You don't have permission to delete documents.";
  for (const [k, v] of kv) {
    const old = (await s.get("kv/" + k, { type: "json" })) || {};
    if (k === "lhq_settings") { dropJobs();
      const ch = changedKeys(Object.assign({}, SETTINGS_DEFAULT, old), Object.assign({}, SETTINGS_DEFAULT, v));
      if (ch.some(f => !LIST_FIELDS.includes(f) && f !== "tutorInfo" && !(f === "tt" && can(me, "tutors")))) return "Only the Director can change bank, contact and payment details.";
      if (ch.includes("tutorInfo") && !(can(me, "tutors") || can(me, "msgs"))) return "You don't have permission to change tutors' contacts.";
      // a new spending category can be added while recording spending; a new district while adding a student
      const quick = ch.every(f => (f === "spendCats" && can(me, "spend")) || (f === "districts" && (can(me, "students") || can(me, "quotes"))) || (f === "tutorInfo" && can(me, "tutors")) || (f === "tutors" && can(me, "tutors")) || (f === "tt" && can(me, "tutors")));   // timetable patterns and options
      if (ch.length && !can(me, "msgs") && !quick) return "You don't have permission to change the lists.";
    } else if (k === "lhq_templates") {
      if (changedKeys(old, v).length && !can(me, "msgs")) return "You don't have permission to change the messages.";
    } else if (k === "lhq_counters") {
      // saving a document moves its series forward; setting numbers by hand needs Numbering
      const down = Object.keys(old).some(t => (v || {})[t] < old[t]);
      if (down && !can(me, "numbering")) return "You don't have permission to change numbering.";
    } else if (MERGED.includes(k)) {
      const ch = Object.keys(v || {}).filter(id => canon(v[id]) !== canon(old[id]) && (!old[id] || (v[id].at || 0) >= (old[id].at || 0)));
      if (ch.length && !can(me, "spend")) return "You don't have permission to record spending.";
      if (ch.some(id => old[id] && old[id].by !== me.name)) return "You can only change spending you recorded. Ask the Director to change the others.";
    } else if (["lhq_makeups", "lhq_reqs", "lhq_treps", "lhq_clashes", "lhq_moves", "lhq_confirmer", "lhq_sradone", "lhq_sreports", "lhq_notices", "lhq_targets", "lhq_myexams", "lhq_kpi", "lhq_pay", "lhq_asks", "lhq_school", "lhq_fu", "lhq_obj", "lhq_fx", "lhq_bk", "lhq_tt", "lhq_content", "lhq_syl", "lhq_sfb", "lhq_paid", "lhq_seen", "lhq_preq", "lhq_pgrp", "lhq_rreq"].includes(k)) {
      if (changedKeys(old, v).length) return "Make-ups, requisitions, clashes, targets and tutors' reports change through their own buttons.";
    } else if (k === "lhq_fam") {
      if (changedKeys(old, v).length && !(me.role === "admin" && (can(me, "students") || can(me, "bdo")))) return "Only the Director, admin and the BDO change families.";
      if (canon((v || {}).ref) !== canon(old.ref) && old.ref) return "Only the Director sets referral discounts.";
    } else if (k === "lhq_away") {
      if (changedKeys(old, v).length && !isDirector(me)) return "Only the Director marks someone away.";
    } else if (k === "lhq_trk") {
      if (changedKeys(old, v).length) return "Trackers are saved through Trackers.";
    } else if (k === "lhq_lsc") {
      if (changedKeys(old, v).length && !(isDirector(me) || can(me, "lsc"))) return "Only the Director or the Learning & Study Coordinator changes this.";
    } else if (k === "lhq_bank") {
      if (changedKeys(old, v).length) return "Bank statements are added through Bank statements.";
    } else if (k === "lhq_adv") {
      if (changedKeys(old, v).length) return "Comments and actions are saved by the Hub.";
    } else if (["lhq_fund", "lhq_risk"].includes(k)) {
      if (changedKeys(old, v).length && !(isDirector(me) || can(me, "acct"))) return "Only the Director or the Accountant changes funding and risks.";
    } else if (k === "lhq_gs") {
      if (changedKeys(old, v).length) return "Getting started is saved by the Hub.";
    } else if (["lhq_mlog", "lhq_mchg"].includes(k)) {
      if (changedKeys(old, v).length) return "These are saved by the Hub.";
    } else if (k === "lhq_mask") {
      if (changedKeys(old, v).length && !(isDirector(me) || can(me, "tcoord") || can(me, "students") || can(me, "tutors"))) return "You don't have permission to change that.";
    } else if (["lhq_intake", "lhq_results", "lhq_cmp", "lhq_trev"].includes(k)) {
      if (changedKeys(old, v).length && !(isDirector(me) || can(me, "tcoord") || can(me, "students") || can(me, "tutors"))) return "You don't have permission to change that.";
    } else if (k === "lhq_mara") {
      const ch = changedKeys(old, v); /* the Content Coordinator approves the topic library (Mockup 32) */
      if (ch.length && !(isDirector(me) || can(me, "tutors") || (can(me, "content") && ch.every(x => x === "lib")))) return "Only the Director or admin with Tutors sets up Marathons.";
    } else if (k === "lhq_mbk") {
      if (changedKeys(old, v).length && !(isDirector(me) || can(me, "students") || can(me, "money"))) return "Only the Director or admin changes Marathon bookings.";
    } else if (k === "lhq_settle") {
      if (changedKeys(old, v).length && !(isDirector(me) || can(me, "acct") || can(me, "money"))) return "Only the Director or the accountant settles a period.";
    } else if (k === "lhq_groups") {
      if (changedKeys(old, v).length && !can(me, "tutors")) return "You don't have permission to change groups.";
    } else if (k === "lhq_schcal") {
      if (changedKeys(old, v).length && !(can(me, "tutors") || can(me, "students") || can(me, "bdo"))) return "You don't have permission to change schools' calendars.";
    } else if (k === "lhq_avail" || k === "lhq_cardack") {
      if (changedKeys(old, v).length && !can(me, "tutors")) return "You don't have permission to change tutors' times.";
    } else if (k === "lhq_budget") {
      if (changedKeys(old, v).length) return "Only the Director can set budgets.";
    } else if (k === "lhq_bal") {
      if (canon(v) !== canon(old) && !(isDirector(me) || can(me, "acct"))) return "Only the accountant or the Director enters balances.";
    } else if (k === "lhq_prof") {
      const ch = Object.keys(v || {}).filter(id => canon(v[id]) !== canon((old || {})[id]));
      if (ch.some(id => id.startsWith("s:")) && !can(me, "students")) return "You don't have permission to change student profiles.";
      if (ch.some(id => !id.startsWith("s:")) && !can(me, "tutors")) return "You don't have permission to change tutor profiles.";
    } else if (k === "lhq_students") {
      const ch = changedKeys(old, v);
      const onlyNew = ch.every(key => !(key in old));
      if (ch.length && !can(me, "students") && !(onlyNew && can(me, "quotes"))) return "You don't have permission to change student details.";
    }
  }
  return null;
}
/* student details from two devices: record by record, the newer edit wins; a record left out is kept (a stale copy can't undo
   someone else's change); {del: 1} removes one (a rename) */
/* profiles (students "s:<key>", tutors and staff "p:<name>"): section by section, the newer edit wins; a profile or section
   left out is kept, so a family's or tutor's own save and LHQ's edit on another device never undo each other */
/* balances: {acc: {list, at}, d: {date: {accountId: {v, by, at}}}, n: {date: {t, by, at}}}; entered on more than one phone,
   so each day's figure for each account is kept separately and the newest wins; the account list as a whole, newest wins */
export function mergeBal(old, v) {
  const o = Object.assign({ acc: null, d: {}, n: {} }, old || {}), x = v || {};
  if (x.acc && (!o.acc || (x.acc.at || 0) >= (o.acc.at || 0))) o.acc = x.acc;
  o.d = Object.assign({}, o.d); Object.entries(x.d || {}).forEach(([day, A]) => { const cur = Object.assign({}, o.d[day]);
    Object.entries(A || {}).forEach(([id, e]) => { if (e && (!cur[id] || (e.at || 0) >= (cur[id].at || 0))) cur[id] = e; }); o.d[day] = cur; });
  o.n = Object.assign({}, o.n); Object.entries(x.n || {}).forEach(([day, e]) => { if (e && (!o.n[day] || (e.at || 0) >= (o.n[day].at || 0))) o.n[day] = e; });
  return o;
}
export function mergeProf(old, v) {
  const out = Object.assign({}, old || {});
  for (const [id, P] of Object.entries(v || {})) {
    if (!P || typeof P !== "object") continue;
    const cur = Object.assign({}, out[id] || {});
    for (const [sec, x] of Object.entries(P)) { if (!x || typeof x !== "object") continue; if (!cur[sec] || (x.at || 0) >= (cur[sec].at || 0)) cur[sec] = x; }
    out[id] = cur;
  }
  return out;
}
export function mergeRecs(old, v) {
  const out = Object.assign({}, old || {});
  for (const [id, r] of Object.entries(v || {})) {
    if (!r || typeof r !== "object") continue;
    if (!out[id] || (r.at || 0) >= (out[id].at || 0)) { if (r.del) delete out[id]; else out[id] = r; }
  }
  return out;
}
export function logEntry(old, d, me, now) {
  const log = (old && old.log) || [];
  const add = e => { const last = log[log.length - 1]; if (last && last.a === e.a && last.by === e.by && e.a === "edited" && now - last.at < 30 * 60000) last.at = now; else log.push(e); };
  if (!old) add({ a: "created", by: me.name, at: now, from: d.from || "" });
  else {
    const ch = changedKeys(old, d);
    if (d.sentAt && d.sentAt !== old.sentAt) add({ a: "emailed", by: me.name, at: now, to: d.sentTo || "" });
    if (d.waSentAt && d.waSentAt !== old.waSentAt) add({ a: "whatsapp", by: me.name, at: now, to: d.waSentTo || "" });
    const real = ch.filter(k => !/^(sentAt|sentTo|waSentAt|waSentTo)$/.test(k));
    if (real.length === 1 && real[0] === "paid") add({ a: "paid", by: me.name, at: now, amount: d.paid });
    else if (real.length) add({ a: "edited", by: me.name, at: now });
  }
  return log.slice(-40);
}

export async function sync(req, me) {
  if (!staff(me)) return fail("Only LHQ admin can save documents.", 403);
  const body = await req.json().catch(() => null);
  if (!body) return fail("Nothing to save.");
  const s = store(), now = Date.now();
  const upserts = Array.isArray(body.upserts) ? body.upserts : [], deletes = Array.isArray(body.deletes) ? body.deletes : [];
  // students' daily reports change only through the student's own Send, never through a save (not even the Director's)
  const kvIn = body.kv && typeof body.kv === "object" ? Object.entries(body.kv).filter(([k]) => KV_KEYS.includes(k) && k !== "lhq_sreports" && k !== "lhq_notices" && k !== "lhq_targets" && k !== "lhq_myexams" && k !== "lhq_kpi") : [];
  const denied = await checkSync(me, upserts, deletes, kvIn);
  if (denied) return json({ error: denied, denied: true }, 403);
  const r = await writeDocs(me, upserts, deletes, kvIn);
  return r.error ? fail(r.error, 409) : json(r);
}
/* save documents (and shared lists) safely, with history and Activity: used by sync and by a tutor moving a session */
export async function writeDocs(me, upserts, deletes = [], kvIn = []) {
  const s = store(), now = Date.now();
  const remap = {}, conflicts = [], saved = []; let kvOld = {};
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data: idx, etag } = await getIndex();
    const docs = idx.docs || {};
    const writes = [];
    for (const u of upserts) {
      const d = u && u.doc; if (!d || !d.id) continue;
      const type = d.type || "quote", prev = docs[d.id];
      // a number already used by another document gets the next free one
      const p = parseNum(type, d.number);
      if (p && p.type === type) {
        const taken = Object.entries(docs).some(([id, x]) => id !== d.id && x.type === type && String(x.number).toUpperCase() === String(d.number).toUpperCase());
        if (taken) {
          let max = 0; Object.values(docs).forEach(x => { const q = parseNum(x.type, x.number); if (q && q.type === type && q.n > max) max = q.n; });
          d.number = fmtNum(type, max + 1); remap[d.id] = d.number;
        }
      }
      if (prev && u.base != null && prev.savedAt !== u.base && prev.savedAt !== d.savedAt) conflicts.push({ id: d.id, number: d.number, by: prev.by || "" });
      d.updatedBy = me.name; d.updatedAt = now;
      if (!prev) d.createdBy = d.createdBy || me.name;
      d.savedAt = d.savedAt || now;
      docs[d.id] = { type, number: d.number, savedAt: d.savedAt, by: me.name, r: (idx.rev || 0) + 1 };
      if (idx.gone) delete idx.gone[d.id];
      writes.push({ d, prev: !!prev });
    }
    for (const x of deletes) { if (x && x.id && docs[x.id]) { delete docs[x.id]; markGone(idx, x.id, (idx.rev || 0) + 1); writes.push({ del: x.id }); } }
    // setting lists are written before the index moves on, so a device that sees the new rev also finds them
    const merged = {}; kvOld = {};
    for (const [k, v] of kvIn) {
      const old = await s.get("kv/" + k, { type: "json" }); kvOld[k] = old;
      if (MERGED.includes(k)) { const m = mergeSpend(old, v, me); merged[k] = m; await s.setJSON("kv/" + k, m); }
      else if (k === "lhq_logs" || k === "lhq_treps") { const m = mergeLogs(old, v); merged[k] = m; await s.setJSON("kv/" + k, m); }
      else if (k === "lhq_classes") { const m = mergeSpend(old, v, me); merged[k] = m; await s.setJSON("kv/" + k, m); }
      else if (k === "lhq_students") { const m = mergeRecs(old, v); merged[k] = m; await s.setJSON("kv/" + k, m); }
      else if (k === "lhq_prof") { const m = mergeProf(old, v); merged[k] = m; await s.setJSON("kv/" + k, m); }
      else if (k === "lhq_bal") { const m = mergeBal(old, v); merged[k] = m; await s.setJSON("kv/" + k, m); }
      else await s.setJSON("kv/" + k, v);
      (idx.kvr = idx.kvr || {})[k] = (idx.rev || 0) + 1;
    }
    idx.docs = docs; idx.rev = (idx.rev || 0) + 1; idx.at = now; if (!idx.epoch) idx.epoch = crypto.randomBytes(6).toString("hex");
    const res = await s.setJSON("index", idx, etag ? { onlyIfMatch: etag } : { onlyIfNew: true });
    if (res && res.modified === false) { Object.keys(remap).forEach(k => delete remap[k]); conflicts.length = 0; continue; }   // someone else saved at the same moment: redo
    for (const w of writes) {
      if (w.del) { const old = await s.get("doc/" + w.del, { type: "json" }); if (old) await s.setJSON("trash/" + w.del, Object.assign(old, { deletedBy: me.name, deletedAt: now })); await s.delete("doc/" + w.del); continue; }
      const old = w.prev ? await s.get("doc/" + w.d.id, { type: "json" }) : null;
      if (old) { if (old.createdBy) w.d.createdBy = old.createdBy; await s.setJSON(`hist/${w.d.id}/${now}`, old); }
      w.d.log = logEntry(old, w.d, me, now);
      await s.setJSON("doc/" + w.d.id, w.d); saved.push(w.d);
    }
    await syncActivity(me, writes, kvIn, kvOld, merged);
    if (writes.some(w => w.d && w.d.preq)) await (await import("./pgm.mjs")).afterDocs(writes.map(w => w.d)).catch(() => null);   // a paid programme place: its class
    return { rev: idx.rev, epoch: idx.epoch, remap, conflicts, saved, kv: merged };
  }
  return { error: "Too many saves at once. Try again." };
}

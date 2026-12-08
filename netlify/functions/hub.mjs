// LHQ Hub: sign-in and shared storage (Netlify Functions + Netlify Blobs).
//
// Needs one environment variable in Netlify: LHQ_SECRET (a long random string, used to sign sign-in tokens).
//
// Storage (store "lhq-hub", strong consistency):
//   people            [{id, name, role, perms, tutor, home, active, salt, hash, pv}]
//                     role: director (one, full access) | admin (only what the Director allows in perms) | tutor
//                     pv = PIN version; changing a PIN signs that person out everywhere
//   fails/<id>        {n, until}                                           (wrong-PIN counter for that person)
//   index             {rev, epoch, docs:{id:{type, number, savedAt, r}}, gone:{id:r}, kvr:{key:r}, floor}
//                     one small file used for numbering and change checks. r = the rev a document (or setting list) last
//                     changed at, so a device that already has rev N is sent only what changed after N (see state()).
//                     epoch changes when the whole store is replaced (demo data, emptying a preview): devices then reload everything.
//   doc/<id>          the saved quote / invoice / receipt / card
//   hist/<id>/<time>  the previous version whenever a document is overwritten
//   trash/<id>        deleted documents (Recently deleted: can be restored for 30 days)
//   kv/<key>          shared settings, message templates, numbering, report edits, tutor logs,
//                     spending (lhq_spend: {id:{date, cat, amount, what, to, method, rep, sid, by, at, del}}), other money in
//                     (lhq_income: same shape, cat = Rent from tenant | Loan | Loan repayment | Owner investment | Grant | Refund received | Other) and budgets (lhq_budget)

import { getStore } from "@netlify/blobs";
import crypto from "node:crypto";
import webpush from "web-push";
import * as A from "../lib/auth.mjs";
import { pgStore, moveFromBlobs as copyBlobs, copyToBlobs } from "../lib/pgstore.mjs";
import { one, q, tx, newId } from "../lib/db.mjs";
import vm from "node:vm";
import zlib from "node:zlib";
import fs from "node:fs";
import path from "node:path";
import { AsyncLocalStorage } from "node:async_hooks";
import { fileURLToPath } from "node:url";

/* With the shared records' database switched on, people and sign-in live there (username or email + password, see
   netlify/lib/auth.mjs); everything below keeps using getPeople/putPeople/whoIs and doesn't notice.
   Without it, the original Blobs list and PINs are used, exactly as before. */
let testDb = false;
export const _setDbMode = v => { testDb = v; };
const envGet = k => { try { return (globalThis.Netlify && globalThis.Netlify.env && globalThis.Netlify.env.get(k)) || process.env[k]; } catch { return process.env[k]; } };
/* Lilongwe time (UTC+2, no summer time). One place: LHQ_TZ_HOURS changes it for a centre elsewhere. */
const TZ_MS = (Number(envGet("LHQ_TZ_HOURS")) || 2) * 3600e3; globalThis.LHQ_TZ_MS = TZ_MS;
const dbMode = () => testDb || !!envGet("DATABASE_URL");   // Supabase only, never Netlify Database (see netlify/lib/db.mjs)
let moved = false;

let testStore = null;
export const _setStore = s => { testStore = s; };
// Deploy previews (and branch deploys) get their own storage, so trying things there never touches LHQ's real documents
let site = "production";
/* a separate test site (its own Netlify account, e.g. lhqhub-test) sets LHQ_TEST=yes: it then behaves as a test copy (demo data, the gold strip);
   also any site whose Netlify name or address starts "lhqhub-test", in case the variable doesn't reach the functions */
let siteName = "";
const whichSite = (req, context) => { try { return (context && context.site && context.site.name) || new URL(req.url).hostname; } catch { return ""; } };
export const testName = n => /^lhqhub-test/i.test(String(n || ""));
const testSite = () => { try { return testName(siteName) || String((globalThis.Netlify && Netlify.env.get("LHQ_TEST")) || process.env.LHQ_TEST || "").toLowerCase() === "yes"; } catch { return testName(siteName); } };
const isPreview = () => site !== "production" || testSite();
const blobs = () => testStore || getStore({ name: isPreview() ? "lhq-hub-preview" : "lhq-hub", consistency: "strong" });
/* One system: once the Director has copied the Hub into the database and switched to it (Settings › Shared records), every
   document, list, money entry and tutor log is read and written there. Until then, and if it is ever switched back,
   Netlify Blobs are used as before. The switch is a setting, so it can be undone without a new deploy. */
let storeOnDb = false;
/* The Sandbox (release 3a, agreed 22 Nov): the Director's made-up LHQ. Every read and write in a Sandbox request goes under "sbx/",
   so it never touches real documents or lists. People are shared (the real staff and tutors); nothing is sent; no activity is recorded. */
const SBX = new AsyncLocalStorage(), inSbx = () => !!SBX.getStore(), SBX_P = "sbx/", SBX_PASS = k => k === "people" || k.startsWith("fails/");
function sbxStore(b) { const K = k => SBX_PASS(k) ? k : SBX_P + k;
  return { get: (k, o) => b.get(K(k), o), getWithMetadata: (k, o) => b.getWithMetadata(K(k), o), setJSON: (k, v, o) => b.setJSON(K(k), v, o), delete: k => b.delete(K(k)),
    list: async (o = {}) => { const r = await b.list({ prefix: SBX_P + (o.prefix || "") }); return { blobs: r.blobs.map(x => Object.assign({}, x, { key: x.key.slice(SBX_P.length) })) }; },
    ...(b.getAll ? { getAll: p => b.getAll(SBX_P + p) } : {}), ...(b.setMany ? { setMany: L => b.setMany(L.map(([k, v]) => [K(k), v])) } : {}) }; }
const store = () => { const b = storeOnDb ? pgStore : blobs(); return inSbx() ? sbxStore(b) : b; };
let _udb = { v: null, at: 0 };
async function usesDbStore() {
  if (!dbMode()) return false;
  if (_udb.v !== null && Date.now() - _udb.at < 60000 && !testDb) return _udb.v;   // asked once a minute, not on every request (one less trip to the database)
  const v = await usesDbStore0(); _udb = { v, at: Date.now() }; return v;
}
async function usesDbStore0() {
  try {
    const r = await one("SELECT value FROM settings WHERE key = 'hub_store' AND NOT del"); if (r) return r.value === "db";
    /* Supabase only (24 Nov): a new Hub with nothing in the old storage keeps everything in the database from the start, and says so once */
    if (await blobs().get("index", { type: "json" }).catch(() => null)) return false;
    await q("INSERT INTO settings (id, key, scope, value) VALUES ($1, 'hub_store', 'staff', $2) ON CONFLICT DO NOTHING", ["se" + crypto.randomBytes(8).toString("hex"), JSON.stringify("db")]);
    return true;
  } catch { return false; }
}

/* compare two values whatever order their keys come in (the database keeps keys in its own order) */
const canon = v => JSON.stringify(v, (k, x) => x && typeof x === "object" && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, key) => (o[key] = x[key], o), {}) : x);

const KV_KEYS = ["lhq_fam", "lhq_bal", "lhq_settings", "lhq_templates", "lhq_counters", "lhq_repEdits", "lhq_logs", "lhq_tlinks", "lhq_students", "lhq_spend", "lhq_budget", "lhq_income", "lhq_classes", "lhq_treps", "lhq_avail", "lhq_cardack", "lhq_makeups", "lhq_reqs", "lhq_clashes", "lhq_moves", "lhq_confirmer", "lhq_sradone", "lhq_sreports", "lhq_notices", "lhq_targets", "lhq_myexams", "lhq_kpi", "lhq_pay", "lhq_asks", "lhq_school", "lhq_fu", "lhq_obj", "lhq_fx", "lhq_prof", "lhq_bk", "lhq_away", "lhq_tt", "lhq_groups", "lhq_schcal", "lhq_settle", "lhq_content", "lhq_mara", "lhq_mbk", "lhq_intake", "lhq_results", "lhq_cmp", "lhq_trev", "lhq_mask", "lhq_mchg", "lhq_mlog", "lhq_adv", "lhq_fund", "lhq_risk", "lhq_bank", "lhq_trk", "lhq_lsc"];

/* ---------- roles and permissions ---------- */
const PERMS = ["advisor", "lsc", "acct", "content", "tcoord", "bdo", "ann", "quotes", "receipts", "cards", "delete", "restore", "students", "money", "tpay", "tutors", "msgs", "numbering", "backup", "classes", "moveclass", "spend", "pl"];
const ADMIN_DEFAULT = ["quotes", "cards", "delete", "restore", "students", "tutors", "msgs", "classes"];
const TYPE_PERM = { quote: "quotes", invoice: "quotes", receipt: "receipts", card: "cards" };
// settings fields: lists and wording can be given to admins; everything else (bank, contact, payment rules) is the Director's
const LIST_FIELDS = ["subjects", "levels", "methods", "includes", "tutors", "grades", "gradeBasis", "sessionLengths", "spendCats", "heardFrom", "districts"];
/* Business: who may read each part. Spending goes to whoever records it or sees profit and loss; budgets with profit and loss. */
/* teaching records (session logs, daily reports, reviews ticked, targets, follow-ups, notices, make-ups): not on the phones of
   staff whose work doesn't touch teaching (a BDO-only account, the Business Advisor) — Group B step 3 */
const TEACH_READ = p => isDirector(p) || ["tutors", "students", "cards", "classes", "tcoord", "lsc", "tpay", "pl", "money", "quotes", "receipts"].some(k => can(p, k)) || isTutor(p);
const KV_READ = { lhq_logs: TEACH_READ, lhq_treps: TEACH_READ, lhq_sradone: TEACH_READ, lhq_targets: TEACH_READ, lhq_fu: TEACH_READ, lhq_notices: TEACH_READ, lhq_makeups: TEACH_READ, lhq_confirmer: TEACH_READ, lhq_obj: TEACH_READ,
  lhq_fam: p => isDirector(p) || can(p, "students") || can(p, "bdo"),   // families: Director, admin with students, the BDO (agreed 22 Nov)
  lhq_bk: p => isDirector(p), lhq_bal: p => isDirector(p) || can(p, "acct") || can(p, "pl"),   // money accounts and their daily balances
  lhq_spend: p => can(p, "spend") || can(p, "pl"), lhq_income: p => can(p, "spend") || can(p, "pl"), lhq_budget: p => can(p, "pl"),
  lhq_sreports: p => isDirector(p) || can(p, "tutors"),
  lhq_prof: p => isDirector(p) || can(p, "students") || can(p, "tutors"),   // profiles hold health notes and pay: LHQ only
  lhq_kpi: p => isDirector(p) || can(p, "tutors") || can(p, "tcoord"),
  lhq_pay: p => isDirector(p) || can(p, "tpay"), lhq_intake: p => isDirector(p) || can(p, "tcoord") || can(p, "students") || can(p, "tutors"), lhq_results: p => isDirector(p) || can(p, "tcoord") || can(p, "students") || can(p, "tutors"), lhq_cmp: p => isDirector(p) || can(p, "tcoord") || can(p, "tutors") || can(p, "students"), lhq_trev: p => isDirector(p) || can(p, "tcoord") || can(p, "students") || can(p, "quotes"), lhq_adv: p => isDirector(p) || isAdv(p) || can(p, "acct"), lhq_bank: p => isDirector(p) || can(p, "acct"), lhq_trk: p => isDirector(p) || can(p, "lsc") || can(p, "tutors") || can(p, "students") || can(p, "tcoord"), lhq_lsc: p => isDirector(p) || can(p, "lsc"), lhq_fund: p => isDirector(p) || isAdv(p) || can(p, "acct"), lhq_risk: p => isDirector(p) || isAdv(p) || can(p, "acct") || can(p, "tcoord"), lhq_mara: p => staff(p), lhq_mask: p => isDirector(p) || can(p, "tcoord") || can(p, "students") || can(p, "tutors"), lhq_mchg: p => staff(p), lhq_mlog: p => staff(p), lhq_mbk: p => isDirector(p) || can(p, "students") || can(p, "tutors") || can(p, "money"), lhq_content: p => isDirector(p) || can(p, "content") || can(p, "tutors"), lhq_settle: p => isDirector(p) || can(p, "acct") || can(p, "money") || can(p, "tutors"), lhq_asks: p => isDirector(p) || can(p, "tutors"), lhq_school: p => isDirector(p) || can(p, "students") || can(p, "tutors"), lhq_fu: p => isDirector(p) || can(p, "tutors"), lhq_fx: p => isDirector(p) || can(p, "money") || can(p, "money") };   // tutor pay: rules, placements, items, payslips (tutors get their own payslips through /api/hub/pay)   // tutor KPIs: observations, reviews (admin sees them only when the Director switches it on)   // students' daily reports: never tutors (they get averages only)
const MERGED = ["lhq_spend", "lhq_income"];   // recorded on several devices at once: merged entry by entry
/* Spending is recorded on several devices at once, so entries are merged one by one (newest wins) instead of the whole list being replaced.
   Deleting marks an entry del:true, so a device that hasn't heard about it yet can't bring it back. */
function mergeSpend(old, v, me) {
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
function mergeLogs(old, v) {
  const o = old && typeof old === "object" ? old : {}, n = v && typeof v === "object" ? v : {};
  const e = Object.assign({}, o.e || {});
  Object.entries(n.e || {}).forEach(([id, x]) => { if (!x || typeof x !== "object") return;
    if (!e[id] || (x.at || 0) >= (e[id].at || 0)) e[id] = e[id] && e[id].cf && !x.cf ? Object.assign({}, x, { cf: e[id].cf }) : x; });   // a confirmation is only changed through /confirm
  const seen = new Set(), imports = [...(o.imports || []), ...(n.imports || [])].filter(i => { const k = canon(i); if (seen.has(k)) return false; seen.add(k); return true; }).slice(-200);
  return Object.assign({}, o, n, { e, imports });
}
const TRASH_DAYS = 30;
// the editor's built-in values: a device saving settings for the first time sends these, which is not a change
const SETTINGS_DEFAULT = { email: "learnhqes@gmail.com", phone: "265 992 525 250", bank: "National Bank of Malawi", accname: "LearnHQ Tutoring and Training",
  branch: "Gateway", accno: "1007401201", popphone: "0992 525 250", mobile: "0992 520 520", rate: "15000", validDays: "30", dueDays: "0", graceDays: "3" };
const isDirector = p => p && p.role === "director";
const can = (p, k) => isDirector(p) || (p && p.role === "admin" && (p.perms || []).includes(k));
const staff = p => p && (p.role === "director" || p.role === "admin");
/* people saved before roles existed: the first admin becomes the Director, other admins get the admin defaults */
function migrate(list) {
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
const PREFIX = { quote: "Q", invoice: "INV", receipt: "RCT", card: "TC" };
const TOKEN_DAYS = 120;
const MAX_FAILS = 5, LOCK_MIN = 15;

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const fail = (msg, status = 400) => json({ error: msg }, status);
const b64 = b => Buffer.from(b).toString("base64url");
const secret = () => process.env.LHQ_SECRET || (testStore ? "test-secret" : "");

function sign(payload) {
  const body = b64(JSON.stringify(payload));
  return body + "." + crypto.createHmac("sha256", secret()).update(body).digest("base64url");
}
function unsign(token) {
  const [body, mac] = String(token || "").split(".");
  if (!body || !mac) return null;
  const want = crypto.createHmac("sha256", secret()).update(body).digest("base64url");
  if (mac.length !== want.length || !crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(want))) return null;
  try { return JSON.parse(Buffer.from(body, "base64url").toString()); } catch { return null; }
}
const hashPin = (pin, salt) => crypto.scryptSync(String(pin), salt, 32).toString("hex");
const pinOk = pin => /^\d{4,6}$/.test(String(pin || ""));
const pub = p => Object.assign({ id: p.id, name: p.name, role: p.role, admin: staff(p), tutor: !!p.tutor, perms: isDirector(p) ? PERMS.slice() : (p.perms || []), active: p.active !== false, home: p.home || null, cards: p.cards || {}, view: p.view === "full" ? "full" : "lean", feat: p.feat && typeof p.feat === "object" ? p.feat : {}, nav: Array.isArray(p.nav) ? p.nav : null, seen: p.seen || 0 },
  p.auth === "password" ? { auth: "password", username: p.username, email: p.email, status: p.status, hasPw: p.hasPw, locked: !!p.locked, codeUntil: p.codeUntil || null, children: p.children || undefined } : { auth: "pin" });

async function getPeople() {
  if (dbMode()) {
    if (!moved) { await A.moveFromBlobs((await blobs().get("people", { type: "json" }).catch(() => null)) || []); moved = true; }   // the people from before the database (Blobs), once
    return A.listPeople();
  }
  const list = (await store().get("people", { type: "json" })) || [];
  if (migrate(list)) await putPeople(list);
  return list;
}
async function putPeople(list) { list.forEach(p => { p.admin = p.role === "director" || p.role === "admin"; }); if (dbMode()) return A.savePeople(list); await store().setJSON("people", list); }
function newToken(p) { return sign({ p: p.id, v: p.pv || 1, exp: Date.now() + TOKEN_DAYS * 864e5 }); }

async function whoIs(req) {
  if (dbMode()) { if (!moved) await getPeople(); return A.personFromToken((req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "")); }
  const t = unsign((req.headers.get("authorization") || "").replace(/^Bearer\s+/i, ""));
  if (!t || t.exp < Date.now()) return null;
  const list = await getPeople(), p = list.find(x => x.id === t.p);
  if (!p || p.active === false || (p.pv || 1) !== t.v) return null;
  if (!p.seen || Date.now() - p.seen > 10 * 60000) { p.seen = Date.now(); await putPeople(list); }   // "last seen", at most every 10 minutes
  return p;
}

async function getIndex() {
  const r = await store().getWithMetadata("index", { type: "json" });
  return r ? { data: r.data, etag: r.etag } : { data: { rev: 0, docs: {} }, etag: null };
}
const parseNum = (type, n) => {
  const m = String(n || "").trim().match(/^(Q|INV|RCT|TC)-?(\d+)$/i);
  if (m) return { type: { Q: "quote", INV: "invoice", RCT: "receipt", TC: "card" }[m[1].toUpperCase()], n: +m[2] };
  const p = parseInt(n, 10); return isNaN(p) ? null : { type: type || "quote", n: p };
};
const fmtNum = (type, n) => PREFIX[type] + "-" + String(n).padStart(4, "0");

async function readAll(prefix) {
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
async function people(req) {
  if (dbMode()) {
    /* a device still showing the old PIN screen (kept from before the update) gets told to refresh, instead of an empty list */
    if (!new URL(req.url).searchParams.get("v")) return json({ error: "LHQ Hub has been updated to passwords. Refresh this page (or close it and open it again) to sign in." });
    const list = await getPeople(); return json({ setup: list.length === 0, preview: isPreview(), mode: "password" });   // no names: nobody's name is shown before they sign in
  }
  const list = await getPeople();
  return json({ setup: list.length === 0, preview: isPreview(), people: list.filter(p => p.active !== false).map(p => ({ id: p.id, name: p.name, role: p.role, admin: staff(p), tutor: !!p.tutor })) });
}

async function setup(req) {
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
async function recover(req) {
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

async function login(req) {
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

async function state(req, me) {
  if (!staff(me)) return fail("Only LHQ admin can open documents.", 403);
  const q = new URL(req.url).searchParams, since = Number(q.get("since"));
  const { data: cur } = await getIndex();
  if (q.has("since") && since >= (cur.floor || 0) && q.get("epoch") === String(cur.epoch || "") && since <= cur.rev) return delta(cur, since, me);
  const [{ data: idx }, docs, kvs] = await Promise.all([getIndex(), readAll("doc/"), Promise.all(KV_KEYS.map(k => store().get("kv/" + k, { type: "json" })))]);
  const kv = {}; KV_KEYS.forEach((k, i) => { if (kvs[i] != null && (!KV_READ[k] || KV_READ[k](me))) kv[k] = kvs[i]; });
  docs.sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
  return json({ rev: idx.rev, epoch: idx.epoch || "", docs, kv, me: pub(me) });
}
/* only what changed after rev `since` */
async function delta(idx, since, me) {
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
  return json({ delta: true, rev: late ? since : idx.rev, epoch: idx.epoch || "", docs, gone, kv, hide, me: pub(me) });
}

async function rev(req, me) { const { data } = await getIndex(); return json({ rev: data.rev, epoch: data.epoch || "", me: pub(me) }); }
const GONE_KEEP = 3000;
function markGone(idx, id, r) { const g = idx.gone = idx.gone || {}; g[id] = r; const ks = Object.keys(g); if (ks.length > GONE_KEEP) { ks.sort((a, b) => g[a] - g[b]).slice(0, ks.length - GONE_KEEP).forEach(k => { idx.floor = Math.max(idx.floor || 0, g[k]); delete g[k]; }); } }

const SKIP_DIFF = ["savedAt", "updatedAt", "updatedBy", "createdBy", "total", "receivedAmt", "log"];
function changedKeys(a, b) {
  const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
  return [...keys].filter(k => !SKIP_DIFF.includes(k) && canon((a || {})[k] ?? "") !== canon((b || {})[k] ?? ""));
}
/* what this save is allowed to do; returns a message for the first thing that isn't */
async function checkSync(me, upserts, deletes, kv) {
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
    if (k === "lhq_settings") {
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
    } else if (["lhq_makeups", "lhq_reqs", "lhq_treps", "lhq_clashes", "lhq_moves", "lhq_confirmer", "lhq_sradone", "lhq_sreports", "lhq_notices", "lhq_targets", "lhq_myexams", "lhq_kpi", "lhq_pay", "lhq_asks", "lhq_school", "lhq_fu", "lhq_obj", "lhq_fx", "lhq_bk", "lhq_tt", "lhq_content"].includes(k)) {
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
function logEntry(old, d, me, now) {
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

async function sync(req, me) {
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
async function writeDocs(me, upserts, deletes = [], kvIn = []) {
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
    return { rev: idx.rev, epoch: idx.epoch, remap, conflicts, saved, kv: merged };
  }
  return { error: "Too many saves at once. Try again." };
}

/* ---------- Activity: one line for everything done in the Hub, by whom (database on). Never stops a save if it fails. ---------- */
const WORDT = { quote: "quote", invoice: "invoice", receipt: "receipt", card: "tuition card" };
const money = n => "MWK " + Math.round(Number(n) || 0).toLocaleString("en-US");
const dayL = d => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || "")); if (!m) return d || ""; const t = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][t.getUTCDay()]} ${+m[3]} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+m[2] - 1]}`; };
const docName = d => `${WORDT[d.type || "quote"] || "document"} ${d.number || ""}`.trim() + (d.student || d.name ? " · " + (d.student || d.name) : "");
const monthL = m => { const [y, n] = String(m || "").split("-"); return n ? ["January","February","March","April","May","June","July","August","September","October","November","December"][+n - 1] + " " + y : String(m || ""); };
async function act(me, area, action, summary, entity, entityId, data) {
  if (!dbMode() || !me || inSbx()) return;
  try { await q("INSERT INTO activity (id, actor_id, action, area, entity, entity_id, summary, data) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
    ["ac" + crypto.randomBytes(8).toString("hex"), me.id && /^p/.test(me.id) ? me.id : null, action, area, entity || null, entityId || null, String(summary).slice(0, 300), JSON.stringify(Object.assign({ who: me.name }, data || {}))]); }
  catch (e) { console.error("activity", e.message); }
}
const AREA_SEE = { documents: () => true, students: () => true, teaching: () => true, sessions: () => true, people: () => true, settings: () => true,
  money: p => can(p, "spend") || can(p, "pl"), budgets: p => can(p, "pl"), pay: p => isDirector(p) || can(p, "tpay") };
async function activityList(req, me) {
  if (!staff(me)) return fail("Only LHQ admin can see activity.", 403);
  if (!dbMode()) return json({ rows: [], off: true });
  const u = new URL(req.url).searchParams, from = u.get("from") || "1970-01-01", area = u.get("area") || "", who = u.get("who") || "", before = u.get("before") || "";
  const areas = Object.keys(AREA_SEE).filter(a => AREA_SEE[a](me) && (!area || area.split(",").includes(a)));
  const rows = await q(`SELECT a.id, a.action, a.area, a.entity, a.entity_id, a.summary, a.created_at, a.data, coalesce(p.name, a.data->>'who', 'LHQ Hub') AS who, p.role
    FROM activity a LEFT JOIN people p ON p.id = a.actor_id
    WHERE NOT a.del AND a.area = ANY($1) AND a.created_at >= $2::timestamptz AND ($3 = '' OR coalesce(p.name, a.data->>'who') = $3) AND ($4 = '' OR a.created_at < $4::timestamptz)
    ORDER BY a.created_at DESC, a.id LIMIT 300`, [areas, from, who, before]);
  const people = (await q(`SELECT DISTINCT coalesce(p.name, a.data->>'who') AS n FROM activity a LEFT JOIN people p ON p.id = a.actor_id WHERE a.area = ANY($1) AND NOT a.del ORDER BY 1`, [areas])).map(r => r.n).filter(Boolean);
  // who did how much in the period (all of them, not only the rows sent), for Who was active
  const counts = (await q(`SELECT coalesce(p.name, a.data->>'who') AS who, p.role, count(*)::int AS n FROM activity a LEFT JOIN people p ON p.id = a.actor_id
    WHERE NOT a.del AND a.area = ANY($1) AND a.created_at >= $2::timestamptz GROUP BY 1, 2 ORDER BY n DESC LIMIT 2000`, [areas, from])).filter(r => r.who);
  return json({ rows, people, areas, counts });
}

/* what a save did, in words: documents, money, students, lists, logs imported */
async function syncActivity(me, writes, kvIn, kvOld, merged) {
  if (!dbMode()) return;
  for (const w of writes) {
    if (w.del) { const t = await store().get("trash/" + w.del, { type: "json" }).catch(() => null); await act(me, "documents", "doc.delete", `Deleted ${t ? docName(t) : w.del}`, "documents", w.del); continue; }
    const d = w.d, l0 = (d.log || [])[(d.log || []).length - 1] || {}, last = l0.at === d.updatedAt ? l0 : { a: w.prev ? "edited" : "created" }, amt = d.type === "receipt" ? d.receivedAmt : d.total;
    const verb = { created: "New", edited: "Edited", emailed: "Emailed", whatsapp: "Sent on WhatsApp", paid: "Recorded a payment on" }[last.a] || "Saved";
    const action = "doc." + (last.a || "save");
    if (last.a === "edited" && await one("SELECT 1 FROM activity WHERE entity_id = $1 AND action = 'doc.edited' AND data->>'who' = $2 AND created_at > now() - interval '30 minutes'", [d.id, me.name]).catch(() => null)) continue;
    await act(me, "documents", action, `${verb} ${docName(d)}${amt ? " · " + money(amt) : ""}${last.to ? " to " + last.to : ""}`, "documents", d.id);
  }
  for (const [k] of kvIn) {
    const old = kvOld[k] || {}, now = merged[k] || (await store().get("kv/" + k, { type: "json" })) || {};
    if (k === "lhq_spend" || k === "lhq_income") {
      const word = k === "lhq_spend" ? "spending" : "money in";
      for (const [id, e] of Object.entries(now)) {
        if (canon(e) === canon(old[id])) continue;
        const v = !old[id] ? "Recorded" : e.del && !old[id].del ? "Deleted" : "Edited";
        await act(me, "money", "money." + v.toLowerCase(), `${v} ${word} · ${e.cat || ""} · ${money(e.amount)}${e.what ? " · " + e.what : ""}${e.date ? " · " + dayL(e.date) : ""}`, "money", id);
      }
    } else if (k === "lhq_students") {
      const ch = Object.keys(now).filter(x => canon(now[x]) !== canon(old[x]));
      for (const x of ch.slice(0, 10)) await act(me, "students", old[x] ? "student.edit" : "student.add", `${old[x] ? "Updated the details of" : "Added student"} ${(now[x] || {}).name || x}`, "students", x);
    } else if (k === "lhq_settings") {
      const ch = Object.keys(Object.assign({}, old, now)).filter(f => canon(old[f]) !== canon(now[f]));
      if (ch.length) await act(me, "settings", "settings.edit", `Changed ${ch.map(f => ({ levels: "Year and level", spendCats: "spending categories", heardFrom: "how families hear about LHQ", methods: "payment methods", tutors: "tutors on cards", tutorInfo: "tutors' contacts", openHours: "opening hours", payDates: "payment dates", terms: "school terms", kpi: "tutor KPI targets", grades: "grade boundaries", exams: "exam dates", payHow: "how to pay" }[f] || String(f).replace(/([A-Z])/g, " $1").toLowerCase())).join(", ")}`, "settings", k);
    } else if (k === "lhq_templates") { if (canon(old) !== canon(now)) await act(me, "settings", "messages.edit", "Changed the message wording", "settings", k); }
    else if (k === "lhq_budget") { if (canon(old) !== canon(now)) await act(me, "budgets", "budget.edit", "Changed the budgets", "settings", k); }
    else if (k === "lhq_logs") {
      const n = Object.keys(now.e || {}).filter(id => !(old.e || {})[id]).length;
      if (n) await act(me, "teaching", "logs.import", `Added ${n} log line${n === 1 ? "" : "s"} for tutors (from WhatsApp)`, "logs", null);
    } else if (k === "lhq_classes") { if (canon(old) !== canon(now)) await act(me, "teaching", "classes.edit", "Changed the classes", "classes", null); }
  }
}

/* LHQ confirms or declines a make-up a tutor booked */
async function decideMakeup(req, me) {
  if (!can(me, "tutors")) return fail("You don't have permission to confirm make-ups.", 403);
  const b = await req.json().catch(() => ({})), id = String(b.id || ""), cur = ((await store().get("kv/lhq_makeups", { type: "json" })) || {})[id];
  if (!cur) return fail("That make-up isn't booked.", 404);
  if (!["ok", "no"].includes(b.decision)) return fail("Confirm or decline.");
  if (b.decision === "no" && !String(b.note || "").trim()) return fail("Say why, so the tutor can book another time.");
  const v = Object.assign({}, cur, { status: b.decision, note: String(b.note || "").trim().slice(0, 300), decidedBy: me.name, decidedAt: Date.now() });
  await writeKv("lhq_makeups", old => Object.assign({}, old || {}, { [id]: v }));
  await pushSafe(await idsOfTutor(cur.tutor), "decided", { title: `Make-up ${b.decision === "ok" ? "confirmed" : "declined"}`, body: `${cur.st} · ${dayL(cur.d)} ${cur.s}${v.note ? " · " + v.note.slice(0, 60) : ""}`, url: "/#teach/makeups", actions: [{ title: "Calendar", url: "/#teach/cal" }] });
  await act(me, "teaching", "makeup." + (b.decision === "ok" ? "confirm" : "decline"), `${b.decision === "ok" ? "Confirmed" : "Declined"} the make-up · ${cur.st} · ${cur.sub} with ${cur.tutor} · ${dayL(cur.d)} ${cur.s}–${cur.e}${v.note ? " · " + v.note : ""}`, "makeups", id);
  return json({ ok: true, makeup: v });
}
/* Requisitions from tutors' daily reports: the Director approves or declines; whoever records spending marks it bought
   with its cost, and the cost goes into Spending */
async function decideReq(req, me) {
  const b = await req.json().catch(() => ({})), key = String(b.key || ""), [rid, i] = key.split("#");
  const rep = (((await store().get("kv/lhq_treps", { type: "json" })) || {}).e || {})[rid], item = rep && (rep.req || [])[+i];
  if (!item) return fail("That requisition isn't in the tutors' reports.", 404);
  const cur = ((await store().get("kv/lhq_reqs", { type: "json" })) || {})[key] || {}, now = Date.now();
  let v;
  /* the accountant prices it first (each, how many, where from); then the Director approves; then the accountant buys it */
  if (b.action === "price") {
    if (!(isDirector(me) || can(me, "acct"))) return fail("Only the accountant or the Director prices requisitions.", 403);
    if (["approved", "bought", "declined"].includes(cur.s)) return fail("It has already been decided.", 409);
    const each = Math.round(+b.each || 0), qty = Math.max(1, Math.round(+b.qty || 1)); if (!(each > 0)) return fail("Enter the price.");
    v = Object.assign({}, cur, { s: "priced", each, qty, total: each * qty, supplier: String(b.supplier || "").trim().slice(0, 80), pricedBy: me.name, pricedAt: now, own: nk(rep.tutor) === nk(me.name) ? 1 : 0 });
  } else if (b.action === "approve" || b.action === "decline") {
    if (!isDirector(me)) return fail("Only the Director approves requisitions.", 403);
    if (b.action === "approve" && cur.s !== "priced" && !(+b.each > 0)) return fail("Price it first (or enter the price here).");
    if (b.action === "approve" && cur.s !== "priced") { const each = Math.round(+b.each), qty = Math.max(1, Math.round(+b.qty || 1)); Object.assign(cur, { each, qty, total: each * qty, pricedBy: me.name, pricedAt: now }); }
    if (cur.s === "bought") return fail("It was already bought.", 409);
    if (b.action === "decline" && !String(b.note || "").trim()) return fail("Say why, so the tutor knows.");
    v = Object.assign({}, cur, { s: b.action === "approve" ? "approved" : "declined", note: String(b.note || "").trim().slice(0, 300), by: me.name, at: now });
  } else if (b.action === "bought") {
    if (!(can(me, "spend") || can(me, "acct"))) return fail("You don't have permission to record payments.", 403);
    if (cur.s !== "approved") return fail("Only an approved requisition can be marked bought.", 409);
    const cost = Math.round(+b.cost || cur.total || 0); if (!(cost > 0)) return fail("Enter what it cost.");
    const sid = "rq" + crypto.randomBytes(5).toString("hex"), day = new Date(now + TZ_MS).toISOString().slice(0, 10);
    const entry = { date: day, cat: String(b.cat || "Stationery").slice(0, 40), amount: cost, what: `${item.item}${item.qty && item.qty !== "1" ? " × " + item.qty : ""} (requisition from ${rep.tutor})`, method: String(b.method || "Cash").slice(0, 30), acct: String(b.acct || "").slice(0, 30), to: String(cur.supplier || "").slice(0, 80), by: me.name, at: now, req: key };
    await writeKv("lhq_spend", old => mergeSpend(old, { [sid]: entry }, me));
    v = Object.assign({}, cur, { s: "bought", cost, spend: sid, boughtBy: me.name, boughtAt: now });
    await act(me, "money", "money.recorded", `Recorded spending · ${entry.cat} · ${money(cost)} · ${entry.what}`, "money", sid);
  } else return fail("Unknown action.");
  v = Object.assign({ tutor: rep.tutor, item: item.item, qty: item.qty, d: rep.d }, v);
  await writeKv("lhq_reqs", old => Object.assign({}, old || {}, { [key]: v }));
  if (b.action === "price") await pushSafe(await idsOfStaff("director"), "req", { title: `To approve · ${item.item}`, body: `${money(v.total)} · priced by ${me.name}${v.own ? " (own request)" : ""}`, url: "/#reqs" });
  if (["approve", "decline"].includes(b.action)) await pushSafe(await idsOfTutor(rep.tutor), "decided", { title: `${item.item}: ${b.action === "approve" ? "approved" : "declined"}`, body: v.note ? String(v.note).slice(0, 80) : "Requisition", url: "/#teach" });
  await act(me, "teaching", "req." + b.action, `${{ price: "Priced", approve: "Approved", decline: "Declined", bought: "Bought" }[b.action]} ${item.item}${item.qty && item.qty !== "1" ? " × " + item.qty : ""} for ${rep.tutor}${v.note ? " · " + v.note : ""}${b.action === "bought" ? " · " + money(v.cost) : ""}${["price", "bought"].includes(b.action) ? await covering(me) : ""}`, "reqs", key);
  return json({ ok: true, req: v });
}

/* Clashes on the tuition cards, week by week. The tutor has the final say: they teach the students together, move one of
   their own sessions to a free time (only if the number of sessions stays the same, because the invoice was based on it),
   or send it to LHQ. Admin and the Director can do the same, and may change the number. A move tells Admin to tell the family. */
/* Features (Mockup 30): which person may use which feature; the same rules as the browser (site/gate.js) */
async function gate() { await import("../../site/gate.js"); globalThis.GATE.useSet((await store().get("kv/lhq_settings", { type: "json" })) || {}); return globalThis.GATE; }
async function gOn(k, me) { return (await gate()).on(k, me); }
const NOT_ON = () => fail("That part of the Hub isn't switched on for your account yet.", 403);
/* only the people a feature is on for get its messages */
async function gIds(ids, k) { const G = await gate(); if (G.stage(k) === "on") return ids; const P = await getPeople(), by = new Map(P.map(p => [p.id, p])); return ids.filter(id => { const p = by.get(id); return p && G.on(k, p); }); }
async function sched() { await import("../../site/schedule.js"); await schedSet(); return globalThis.SCHED; }
/* every schedule question on the server sees the published timetable changes and the LHQ calendar (term-to-term pauses in holidays) */
async function schedSet() { await import("../../site/schedule.js"); globalThis.SCHED.useTT(await ttKv()); globalThis.SCHED.useSet((await store().get("kv/lhq_settings", { type: "json" })) || {}); }
/* ---------- Timetables (Mockup 25, agreed 1-2 Dec) ----------
   kv lhq_tt: {e: {id: one-off change or a record of a "from now on" change}, v: {student key: {n, at, by, hist: [{n, at, by, items, told}]}},
   brk: {student key: [{days, s, e, label}]}}. A timetable is tentative: LHQ edits a draft on its own device and publishes it;
   publishing writes the one-off changes, puts "from now on" changes onto the tuition card, and tells the student, the parent
   (Settings) and each tutor involved once, with only their own lines. */
async function ttKv() { return (await store().get("kv/lhq_tt", { type: "json" })) || {}; }
const ttMay = (me, set) => { const w = ((set || {}).tt || {}).who || "admin"; return isDirector(me) || (w !== "dir" && can(me, "tutors")) || (w === "coord" && (/coord/i.test(me.role || "") || can(me, "tcoord"))); };
/* a term card that runs into a holiday: it ends the day before, or it continues after (its end moves later by the holiday's length).
   Parents don't always renew straight after a holiday, so ending is a real choice, made per card. */
async function ttHolCard(b, me) {
  const S = await sched(), dd = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? String(v) : "", from = dd(b.from), to = dd(b.to);
  if (!from || !to || to < from) return fail("Which holiday?");
  const card = (await readAll("doc/")).find(d => d && d.type === "card" && !d.del && d.id === b.id);
  if (!card) return fail("That card isn't there any more.", 404);
  if (card.tt && card.tt !== "term") return fail("Only term-to-term cards pause for the holiday.");
  if (!(card.periodStart < from && card.periodEnd >= from)) return fail("This card doesn't run into the holiday.");
  const len = Math.round((S.parse(to) - S.parse(from)) / 864e5) + 1, doc = JSON.parse(JSON.stringify(card)), was = card.periodEnd;
  if (b.how === "end") doc.periodEnd = S.addDays(from, -1);
  else if (b.how === "cont") doc.periodEnd = S.addDays(was, len);
  else return fail("End or continue?");
  doc.holDone = { how: b.how, from, to, was, by: me.name, at: Date.now() }; delete doc.log;
  const w = await writeDocs(me, [{ doc }]); if (w && w.error) return fail(w.error, 409);
  const text = b.how === "end" ? `${card.student}'s card ${card.number || ""} ends ${S.short(doc.periodEnd)}, before the holiday` : `${card.student}'s card ${card.number || ""} continues after the holiday · now ends ${S.short(doc.periodEnd)}`;
  const fam = await idsOfFamily(nk(card.student));
  if (fam.length) await pushSafe(fam, "change", { title: "Tuition over the holiday", body: b.how === "end" ? `Term-to-term sessions stop for the holiday on ${S.short(from)}. The current card ends ${S.short(doc.periodEnd)}.` : `Term-to-term sessions pause ${S.short(from)} – ${S.short(to)} and resume after. The card now ends ${S.short(doc.periodEnd)}.`, url: "/#me/tt" });
  await act(me, "teaching", "tt.holcard", text, "students", nk(card.student));
  return json({ ok: true, text: text.replace(/\s+/g, " ") });
}
async function ttPost(req, me) {
  const b = await req.json().catch(() => ({})), now = Date.now(), set = (await store().get("kv/lhq_settings", { type: "json" })) || {};
  if (!staff(me) || !ttMay(me, set)) return fail("Only LHQ changes timetables. Tutors ask LHQ to move a session.", 403);
  if (!(await gOn(b.action === "holcard" ? "master" : "tt", me))) return NOT_ON();
  if (b.action === "holcard") return await ttHolCard(b, me);
  if (b.action !== "publish") return fail("Unknown action.");
  const S = await sched(), stKey = nk(b.st), items = Array.isArray(b.items) ? b.items.slice(0, 60) : [];
  if (!stKey) return fail("Which student?");
  if (!items.length && !Array.isArray(b.brk)) return fail("Nothing to publish.");
  const cards = (await readAll("doc/")).filter(d => d && d.type === "card" && !d.del && nk(d.student) === stKey);
  const txt = (v, n = 200) => String(v || "").trim().slice(0, n), hm = v => /^\d{1,2}:\d{2}$/.test(String(v || "")) ? String(v).padStart(5, "0") : "", dd = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? String(v) : "";
  const ones = [], pats = [], tutors = new Map(), texts = [];
  const tell = (name, text) => { if (!name) return; const k = nk(name); if (!tutors.has(k)) tutors.set(k, { name, L: [] }); tutors.get(k).L.push(text); };
  for (const it of items) {
    const kind = String(it.kind || ""), text = txt(it.text, 240), why = txt(it.why, 200), sub = txt(it.sub, 80), k = stKey + "|" + nk(sub);
    if (!text) return fail("Each change needs a line saying what changed.");
    if (["cancel", "move", "tutor", "add"].includes(kind)) {
      const x = { id: "tt" + crypto.randomBytes(5).toString("hex"), kind, k, sub, stName: txt(b.name, 80) || stKey, d: dd(it.d), s: hm(it.s), tutor: txt(it.tutor, 80), text, why, scope: "week", quiet: it.quiet ? 1 : 0, by: me.name, at: now };
      if (!x.d || (kind !== "add" && !x.s)) return fail("A change is missing its date or time.");
      if (kind === "move") { x.to = { d: dd((it.to || {}).d), s: hm((it.to || {}).s), e: hm((it.to || {}).e) }; if (!x.to.d || !x.to.s || !x.to.e) return fail("Where does it move to?"); }
      if (kind === "add") { x.e = hm(it.e); x.mk = it.mk ? 1 : 0; if (!x.s || !x.e) return fail("A new session needs its times."); }
      const card = cards.find(c => c.periodStart <= x.d && c.periodEnd >= x.d && (c.subjects || []).some(y => nk(y.name) === nk(sub)));
      if (card) x.card = card.id;
      ones.push(x); if (!x.quiet) { texts.push(text); (it.tutors || [x.tutor]).forEach(n => tell(n, text)); }
    } else if (kind === "pattern") {
      const from = dd(it.from), days = Array.isArray(it.days) ? it.days.filter(d => S.DAYC.includes(d)) : null;
      if (!from || !days) return fail("A change from now on needs its start date and days.");
      const times = {}; Object.entries(it.times || {}).forEach(([d, t]) => { if (days.includes(d) && hm(t.s) && hm(t.e)) times[d] = { s: hm(t.s), e: hm(t.e) }; });
      const card = cards.filter(c => c.periodEnd >= from && (c.subjects || []).some(y => nk(y.name) === nk(sub))).sort((p, q) => p.periodStart.localeCompare(q.periodStart))[0];
      if (!card) return fail(`${sub}: no tuition card covers ${from}.`);
      pats.push({ card, sub, from, days, times, tutor: it.tutor != null ? txt(it.tutor, 80) : null, text, why, quiet: it.quiet ? 1 : 0 });
      if (!it.quiet) { texts.push(text); (it.tutors || []).forEach(n => tell(n, text)); }
    } else return fail("Unknown change.");
  }
  /* "from now on": onto the card itself (from its first day), or as a dated change on the line */
  const changed = new Map();
  for (const p of pats) {
    const card = changed.get(p.card.id) || JSON.parse(JSON.stringify(p.card)); changed.set(card.id, card);
    const x = card.subjects.find(y => nk(y.name) === nk(p.sub)); const cur = S.pat(x, p.from);
    const v = { days: p.days, times: p.times, tutor: p.tutor != null ? p.tutor : (cur.tutor || x.tutor || "") };
    if (p.from <= card.periodStart) { x.days = v.days; x.times = v.times; x.tutor = v.tutor; x.chg = (x.chg || []).filter(c => c.from > p.from); }
    else x.chg = (x.chg || []).filter(c => c.from !== p.from).concat([Object.assign({ from: p.from, by: me.name, at: now }, v)]);
    delete card.log;
  }
  if (changed.size) { const w = await writeDocs(me, [...changed.values()].map(doc => ({ doc }))); if (w && w.error) return fail(w.error, 409); }
  let ver = 0;
  await writeKv("lhq_tt", old => { const o = Object.assign({ e: {}, v: {}, brk: {} }, old), e = Object.assign({}, o.e), v = Object.assign({}, o.v), brk = Object.assign({}, o.brk);
    ones.forEach(x => { e[x.id] = x; });
    pats.forEach(p => { const id = "tt" + crypto.randomBytes(5).toString("hex"); e[id] = { id, kind: "pattern", k: stKey + "|" + nk(p.sub), sub: p.sub, from: p.from, text: p.text, why: p.why, scope: "from", quiet: p.quiet, by: me.name, at: now }; });
    if (Array.isArray(b.brk)) { brk[stKey] = b.brk.slice(0, 12).map(x => ({ days: (x.days || []).filter(d => S.DAYC.includes(d)), s: hm(x.s), e: hm(x.e), label: txt(x.label, 30) || "Break" })).filter(x => x.s && x.e && x.days.length); if (b.brkText) texts.push(txt(b.brkText, 200)); }
    const cur = v[stKey] || { n: 0, hist: [] }; ver = (cur.n || 0) + 1;
    v[stKey] = { n: ver, at: now, by: me.name, hist: [{ n: ver, at: now, by: me.name, items: texts.slice(0, 40), told: [] }].concat(cur.hist || []).slice(0, 60) };
    return Object.assign({}, o, { e, v, brk }); });
  /* tell them once each */
  const AM = await addrMap(), told = [];
  const fam = await gIds((set.tt || {}).parents === false ? await idsOfFamily(stKey, "student") : await idsOfFamily(stKey), "tt");
  if (fam.length) { await pushSafe(fam, "change", { title: `${txt(b.name, 60) ? txt(b.name, 60).split(" ")[0] + "'s timetable" : "Your timetable"} changed (${texts.length})`, body: texts.map(x => formaliseText(x, AM)).join(" · ").slice(0, 300), url: "/#me/tt" }); told.push("family"); }
  for (const t of tutors.values()) { const ids = await gIds(await idsOfTutor(t.name), "tt"); if (ids.length) { await pushSafe(ids, "change", { title: `${txt(b.name, 60) || "A student"} · timetable changed`, body: t.L.join(" · ").slice(0, 300), url: "/#teach/cal" }); told.push(t.name); } }
  await writeKv("lhq_tt", old => { const o = Object.assign({}, old), v = Object.assign({}, o.v), cur = v[stKey]; if (cur && cur.hist && cur.hist[0] && cur.hist[0].n === ver) { cur.hist[0] = Object.assign({}, cur.hist[0], { told }); v[stKey] = cur; } return Object.assign(o, { v }); });
  await act(me, "teaching", "tt.publish", `Published ${txt(b.name, 60) || stKey}'s timetable (version ${ver}): ${texts.join("; ").slice(0, 400)}`, "students", stKey);
  return json({ ok: true, ver, told });
}
const mwToday = () => new Date(Date.now() + TZ_MS).toISOString().slice(0, 10);   // Malawi, UTC+2
async function clashState() {
  const S = await sched(), cards = (await readAll("doc/")).filter(d => d && d.type === "card");
  const [res, moves, avail] = await Promise.all(["lhq_clashes", "lhq_moves", "lhq_avail"].map(k => store().get("kv/" + k, { type: "json" })));
  const set = (await store().get("kv/lhq_settings", { type: "json" })) || {};
  return { S, cards, res: res || {}, moves: moves || {}, avail: avail || {}, open: set.openHours || null, list: S.weekClashes(cards, mwToday()) };
}
const involves = (c, name) => c.members.some(m => nk(m.tutor) === nk(name));
function moveOptions(S, st, m) {
  const card = st.cards.find(c => c.id === m.card), x = card && (card.subjects || []).find(y => nk(y.name) === nk(m.sub) && nk(y.tutor) === nk(m.tutor));
  if (!x) return null;
  const n0 = S.planned(card, x), len = m.b - m.a, free = S.freeTimes(card, x.name, st.cards, st.avail, { len, open: st.open });
  const days = free.filter(f => f.day === m.day || !(x.days || []).includes(f.day)).map(f => {
    const nd = f.day === m.day ? x.days : x.days.map(z => z === m.day ? f.day : z);
    return { day: f.day, name: f.name, slots: f.slots.filter(t => !(f.day === m.day && t === m.s)), planned: S.planned(card, x, nd) };
  }).filter(f => f.slots.length);
  return { card, x, n0, len, days };
}
async function clashAction(req, me) {
  const b = await req.json().catch(() => ({})), st = await clashState(), S = st.S, now = Date.now(), isStaff = can(me, "tutors");
  if (b.action === "told") {
    if (!isStaff) return fail("Only LHQ can mark a family told.", 403);
    const mv = st.moves[b.id]; if (!mv) return fail("That move isn't here.", 404);
    await writeKv("lhq_moves", old => Object.assign({}, old, { [b.id]: Object.assign({}, mv, { told: { by: me.name, at: now } }) }));
    await act(me, "teaching", "clash.told", `Told the family: ${mv.st}'s ${mv.sub} moved to ${S.DAYN[mv.to.day]} ${mv.to.s}`, "documents", mv.card);
    return json({ ok: true });
  }
  const c = st.list.find(x => x.key === b.key);
  if (!c) return fail("That clash has already been sorted (or the card changed).", 404);
  if (!isStaff && !involves(c, me.name)) return fail("That clash isn't on your cards.", 403);
  const text = S.clashText(c);
  if (b.action === "together" || b.action === "admin" || b.action === "reopen") {
    if (b.action === "together" && c.kind !== "group") return fail("Only students in the same subject can be taught together.");
    if (b.action === "reopen" && !isStaff) return fail("Only LHQ can reopen a clash.", 403);
    const v = b.action === "reopen" ? null : { s: b.action, by: me.name, at: now, note: String(b.note || "").trim().slice(0, 300) };
    await writeKv("lhq_clashes", old => { const o = Object.assign({}, old); if (v) o[c.key] = v; else delete o[c.key]; return o; });
    await act(me, "teaching", "clash." + b.action, b.action === "together" ? `Teaching them together: ${text}` : b.action === "admin" ? `Sent a clash to LHQ: ${text}${v.note ? " · " + v.note : ""}` : `Reopened a clash: ${text}`, "documents", c.members[0].card);
    return json({ ok: true });
  }
  const m = c.members.find(x => x.k === b.k && x.day === c.day);
  if (!m) return fail("Choose which session to move.");
  if (!isStaff && nk(m.tutor) !== nk(me.name)) return fail("You can only move your own sessions.", 403);
  const o = moveOptions(S, st, m); if (!o) return fail("That session isn't on the card any more.", 404);
  if (b.action === "free") return json({ n0: o.n0, len: o.len, from: { day: m.day, s: m.s, e: m.e }, days: o.days });
  if (b.action !== "move") return fail("Unknown action.");
  const to = b.to || {}, opt = o.days.find(f => f.day === to.day);
  if (!opt || !opt.slots.includes(to.s)) return fail("That time isn't free any more. Choose another.", 409);
  if (opt.planned !== o.n0 && !isStaff) return fail(`That would change ${m.st}'s ${m.sub} from ${o.n0} to ${opt.planned} sessions, and the invoice was based on ${o.n0}. Send it to LHQ instead.`, 409);
  const e = S.hhmm(S.mins(to.s) + o.len), card = JSON.parse(JSON.stringify(o.card)), x = card.subjects.find(y => nk(y.name) === nk(m.sub) && nk(y.tutor) === nk(m.tutor));
  const times = Object.assign({}, x.times || {});
  if (to.day === m.day) times[m.day] = { s: to.s, e };
  else { x.days = x.days.map(z => z === m.day ? to.day : z); delete times[m.day]; times[to.day] = { s: to.s, e }; }
  x.times = times; delete card.log;
  const w = await writeDocs(me, [{ doc: card }]); if (w.error) return fail(w.error, 409);
  if (nk(m.tutor) === nk(me.name)) await writeKv("lhq_cardack", old => Object.assign({}, old, { [`${card.id}|${nk(me.name)}`]: { s: "ok", sig: S.sigFor(card, me.name), at: now, note: "moved it themselves" } }));
  const id = "mv" + crypto.randomBytes(5).toString("hex");
  const mv = { id, card: card.id, number: card.number, st: m.st, sub: m.sub, tutor: m.tutor, from: { day: m.day, s: m.s, e: m.e }, to: { day: to.day, s: to.s, e }, n0: o.n0, n1: opt.planned, by: me.name, at: now, told: null };
  await writeKv("lhq_moves", old => Object.assign({}, old, { [id]: mv }));
  await pushSafe(await idsOfFamily(nk(m.st)), "change", { title: `${m.sub} moved`, body: `${S.DAYN[to.day]} ${to.s} (was ${S.DAYN[m.day]} ${m.s})`, url: "/#me" });
  await act(me, "teaching", "clash.move", `Moved ${m.st}'s ${m.sub} from ${S.DAYN[m.day]} ${m.s}–${m.e} to ${S.DAYN[to.day]} ${to.s}–${e} (${opt.planned} session${opt.planned === 1 ? "" : "s"}) to sort a clash`, "documents", card.id);
  return json({ ok: true, move: mv });
}
/* the clashes a tutor is part of, with any answer */
async function tutorClashes(me) {
  const st = await clashState();
  return st.list.filter(c => involves(c, me.name)).map(c => Object.assign({ text: st.S.clashText(c), res: st.res[c.key] || null }, c));
}

/* ---------- Absence and late notices: a student or parent tells the tutor and LHQ before a session ----------
   Stored in kv lhq_notices: {id: {id, st (student key), name, sub, k, tutor, d, s (start), kind: abs|late, why, mins, note, by, role, at, grp, x (undone)}}.
   Absent: until the session starts. Late: until 15 minutes after. A few days: every session in the dates, one notice each (same grp). */
const NOTICE_WHY = ["Sick", "School event", "Travel", "Other"], LATE_MINS = [10, 15, 30, 45];
const mwNowMin = () => { const d = new Date(Date.now() + TZ_MS); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
async function noticePost(b, me, kids, now) {
  await import("../../site/schedule.js"); await schedSet(); const S = globalThis.SCHED;
  const t = mwToday(), nowM = mwNowMin(), kid = kids.find(k => k.key === String(b.st || "")) || (kids.length === 1 ? kids[0] : null);
  if (!kid) return fail("Choose the student.", 403);
  if (b.action === "unnotice") {
    const cur = (await store().get("kv/lhq_notices", { type: "json" })) || {}, n = cur[String(b.id || "")];
    if (!n || n.st !== kid.key || n.x) return fail("That notice isn't there any more.", 404);
    if (n.d < t || (n.d === t && S.mins(n.s) + (n.kind === "late" ? 15 : 0) <= nowM)) return fail("That session has started.", 409);
    await writeKv("lhq_notices", old => { const o = Object.assign({}, old); o[n.id] = Object.assign({}, o[n.id], { x: now, xBy: me.name }); return o; });
    await act(me, "sessions", "notice.undo", `${kid.name} can come after all · ${n.sub} · ${dayL(n.d)} ${n.s}`, "notices", n.id);
    await pushSafe((await idsOfTutor(n.tutor)).concat(await idsOfStaff("tutors")), "notice", { title: `${kid.name} can come after all`, body: `${n.sub} ${n.d === t ? "today" : dayL(n.d)} ${n.s}`, url: "/" });
    return json({ ok: true });
  }
  const kind = b.kind === "late" ? "late" : "abs", why = kind === "abs" ? String(b.why || "") : "", mins = kind === "late" ? Number(b.mins) : 0;
  if (kind === "abs" && !NOTICE_WHY.includes(why)) return fail("Choose why.");
  if (kind === "late" && !LATE_MINS.includes(mins)) return fail("Choose how late.");
  const iso = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? String(v) : "";
  const from = iso(b.from) || iso(b.d), to = kind === "late" ? from : iso(b.to) || from;
  if (!from || to < from || from < t || to > S.addDays(t, 60) || to > S.addDays(from, 21)) return fail("Check the dates.");
  const cards = (await readAll("doc/")).filter(d => d && !d.del && d.type === "card");
  const mus = Object.values((await store().get("kv/lhq_makeups", { type: "json" })) || {}).filter(m => m && m.status === "ok" && nk(m.st) === kid.key);
  let L = S.sessions(cards, from, to, { student: kid.name }).map(e => ({ d: e.date, s: e.s, sub: e.sub, tutor: e.tutor }))
    .concat(mus.filter(m => m.d >= from && m.d <= to).map(m => ({ d: m.d, s: m.s, sub: m.sub, tutor: m.tutor })));
  if (b.sub) L = L.filter(e => nk(e.sub) === nk(b.sub) && (!b.s || e.s === b.s));
  L = L.filter(e => e.d > t || S.mins(e.s) + (kind === "late" ? 15 : 0) > nowM);
  if (!L.length) return fail(kind === "late" ? "That session has started." : "No sessions to tell LHQ about in those dates.", 409);
  const cur = (await store().get("kv/lhq_notices", { type: "json" })) || {}, grp = "g" + crypto.randomBytes(4).toString("hex"), add = {};
  L.forEach(e => {
    const was = Object.values(cur).find(n => n && !n.x && n.st === kid.key && n.d === e.d && nk(n.sub) === nk(e.sub));
    const id = was ? was.id : "n" + crypto.randomBytes(5).toString("hex");
    add[id] = { id, st: kid.key, name: kid.name, sub: e.sub, k: kid.key + "|" + nk(e.sub), tutor: e.tutor || "", d: e.d, s: e.s, kind, why, mins, note: String(b.note || "").trim().slice(0, 300), by: me.name, role: me.role, at: now, grp };
  });
  await writeKv("lhq_notices", old => Object.assign({}, old, add));
  const one = L[0], what = kind === "late" ? `about ${mins} min late` : `absent · ${why.toLowerCase()}`;
  await act(me, "sessions", "notice", L.length === 1 ? `${kid.name}: ${what} · ${one.sub} · ${dayL(one.d)} ${one.s}` : `${kid.name}: ${what} · ${L.length} sessions, ${dayL(from)} – ${dayL(to)}`, "notices", Object.keys(add)[0]);
  { const title = `${kid.name} · ${what}`, body = L.length === 1 ? `${one.sub} ${one.d === t ? "today" : dayL(one.d)} ${one.s}${b.note ? " · “" + String(b.note).trim().slice(0, 60) + "”" : ""}` : `${L.length} sessions · ${dayL(from)} – ${dayL(to)}`;
    for (const tu of [...new Set(L.map(e => e.tutor).filter(Boolean))]) await pushSafe(await idsOfTutor(tu), "notice", { title, body, url: "/#teach", actions: [{ title: "Open log", url: "/#teach/log/" + encodeURIComponent(kid.key + "|" + nk((L.find(e => e.tutor === tu) || one).sub)) }] });
    await pushSafe(await idsOfStaff("tutors"), "notice", { title, body, url: `/#student/${encodeURIComponent(kid.key)}/sessions` }); }
  return json({ ok: true, n: L.length, notices: Object.values(add) });
}

/* ---------- Students and parents (Stage 2) ----------
   A student sees their own sessions, SRAs and timetable; a parent sees each of their children, and their payments.
   The student confirms their sessions (✓ or ✕); where LHQ switches it on for a child, the parent does instead.
   "Not right" goes to the tutor first (Accept, or Keep mine with a note), back to the student, and only then to LHQ. */
const CF_MS = 48 * 3600e3;
const TITLE = /^(mr|mrs|ms|miss|mx|dr|prof|rev|madam|madame|sir|pastor|fr|sr|hon)\.?$/i;
const firstName = n => { const w = String(n || "").trim().split(/\s+/).filter(Boolean); return !w.length ? "" : TITLE.test(w[0]) && w[1] ? w[0].replace(/\.$/, "") + " " + w[w.length - 1] : w[0]; };   // "Mr Nalivati" stays whole
/* how students and parents address staff (agreed 2 Dec): "Mr Goliati", title + surname, or LHQ's own wording; the full name until a title is set.
   Staff screens keep first names: only what goes to a student or parent is changed, never what's stored. */
const TITLES_OK = ["Mr", "Mrs", "Ms", "Miss", "Dr", "Prof"];
function addrOf(name, PR) {
  const w = ((PR || {})["p:" + nk(name)] || {}).who || {};
  if (w.addr) return String(w.addr).trim();
  const sur = String(w.sur || "").trim() || String(name || "").trim().split(/\s+/).slice(-1)[0] || "";
  return TITLES_OK.includes(w.title) && sur ? w.title + " " + sur : String(name || "");
}
async function addrMap() {
  const PR = (await store().get("kv/lhq_prof", { type: "json" })) || {}, m = new Map();
  (await getPeople()).forEach(p => { if (p && p.name) { const a = addrOf(p.name, PR); if (a && a !== p.name) m.set(nk(p.name), a); } });
  /* tutors on cards without an account: only when LHQ gave the surname or the wording */
  Object.entries(PR).forEach(([k, P]) => { const w = P && P.who; if (k.startsWith("p:") && w && !m.has(k.slice(2)) && (w.addr || (w.sur && TITLES_OK.includes(w.title)))) m.set(k.slice(2), addrOf(k.slice(2), PR)); });
  return m;
}
/* names inside a sentence ("English now with Thandi Zulu (was Peter Mvula)"): the longest names first */
function formaliseText(t, m) { let out = String(t || ""); if (!m || !m.size) return out;
  [...m.keys()].sort((a, b) => b.length - a.length).forEach(k => { out = out.replace(new RegExp("\\b" + k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+") + "\\b", "gi"), m.get(k)); }); return out; }
const ADDR_SKIP = new Set(["name", "st", "student", "key", "k", "id", "sub", "topic", "label"]);
function formalise(v, m, key) {
  if (!m || !m.size || v == null) return v;
  if (typeof v === "string") return !ADDR_SKIP.has(key) && m.has(nk(v)) ? m.get(nk(v)) : v;
  if (Array.isArray(v)) return v.map(x => formalise(x, m, key));
  if (typeof v === "object") { const o = {}; for (const [k, x] of Object.entries(v)) o[k] = formalise(x, m, k); return o; }
  return v;
}
const cfState = (e, now = Date.now()) => !e || e.x || e.ty !== "s" || e.a === "absent" || e.a === "cancelled" ? null : e.cf && e.cf.s ? e.cf.s : now - (e.c || e.at || 0) >= CF_MS ? "auto" : "waiting";
async function familyOf(me) {
  if (!dbMode()) return [];
  const rows = me.role === "student" ? await q("SELECT id, key, name, level FROM students WHERE person_id = $1 AND NOT del", [me.id])
    : me.role === "parent" ? await q("SELECT s.id, s.key, s.name, s.level FROM guardians g JOIN students s ON s.id = g.student_id WHERE g.parent_id = $1 AND NOT g.del AND NOT s.del ORDER BY s.name", [me.id]) : [];
  return rows.map(r => ({ id: r.id, key: nk(r.name), name: r.name, level: r.level || "" }));
}
const lite = e => ({ id: e.id, d: e.d, t1: e.t1 || "", t2: e.t2 || "", a: e.a || "", sub: e.sub, tutor: e.tutor || "", k: e.k, mk: !!e.mk, tp: e.tp || [], st: cfState(e), cf: e.cf ? { s: e.cf.s, step: e.cf.step || null, kind: e.cf.kind || null, t1: e.cf.t1 || "", t2: e.cf.t2 || "", note: e.cf.note || "", tutorNote: e.cf.tutorNote || "", by: e.cf.by || "", out: e.cf.out || null, lost: e.cf.lost || 0, agreed: !!e.cf.agreed } : null, left: Math.max(0, (e.c || e.at || 0) + CF_MS - Date.now()) });
/* a study block on a day: once, every day, weekdays, chosen days (0–6), until an end date */
function blockOn(b, d) {
  if (b && b.all) return !!b.from && d >= b.from && d <= (b.to || b.from);   // an all-day date, from .. to
  if (!b || !b.from || d < b.from || (b.until && d > b.until)) return false;
  const w = new Date(d + "T00:00:00Z").getUTCDay();
  if (b.rep === "once") return d === b.from;
  if (b.rep === "daily") return true;
  if (b.rep === "weekdays") return w >= 1 && w <= 5;
  if (b.rep === "days") return (b.days || []).includes(w);
  return d === b.from;
}
/* a student's figures for staff, the same in Lean or Full: the Director and admins with Students or Tutors see every subject;
   a tutor sees only their own subjects, and focus and study totals only with the Director's switch on and the student not hiding them. The reflection never. */
async function stuView(key, me) {
  key = nk(key); if (!key || !dbMode()) return fail("Which student?", 400);
  const row = (await q("SELECT id, name, level, person_id FROM students WHERE NOT del", [])).find(r => nk(r.name) === key); if (!row) return fail("Not found.", 404);
  let subs = null;
  if (!(isDirector(me) || can(me, "students") || can(me, "tutors"))) {
    if (!isTutor(me)) return fail("Not for this account.", 403);
    const cards = (await readAll("doc/")).filter(d => d && !d.del && d.type === "card" && nk(d.student) === key);
    subs = new Set(cards.flatMap(c => (c.subjects || []).filter(x => nk(x.tutor) === nk(me.name)).map(x => nk(x.name))));
    if (!subs.size) return fail("Not your student.", 403);
  }
  const fd = await familyData({ id: me.id, role: "staff", name: me.name }, { kids: [{ id: row.id, key, name: row.name, level: row.level || "" }], subs });
  const k = (fd.kids || [])[0]; if (!k) return fail("Not found.", 404);
  const sp = (((await store().get("kv/lhq_sxp", { type: "json" })) || {})[key]) || {}, set = (await store().get("kv/lhq_settings", { type: "json" })) || {};
  const per = row.person_id ? (await getPeople()).find(p => p.id === row.person_id) : null;
  k.view = per ? (per.view === "full" ? "full" : "lean") : "lean"; k.feat = per && per.feat ? per.feat : {}; k.account = !!per;
  k.tutorOnly = !!subs; k.own = subs && (!set.tsee || sp.hide) ? (!set.tsee ? "off" : "hidden") : "";
  if (k.sx) { delete k.sx.refl; delete k.sx.plan; if (k.own) { k.sx.focus = []; k.sx.study = 0; } else k.sx.focus = (k.sx.focus || []).map(x => ({ d: x.d, m: x.m })); }
  delete k.pay; delete k.toConfirm; delete k.answers;
  return json({ ok: true, k });
}
async function familyData(me, opt = {}) {
  const kids = opt.kids || await familyOf(me);
  if (!kids.length) return { kids: [] };
  await import("../../site/schedule.js"); await import("../../site/sra.js"); const S = globalThis.SCHED, SR = globalThis.SRA, TTD = await ttKv(); S.useTT(TTD); S.useSet((await store().get("kv/lhq_settings", { type: "json" })) || {}); await sraSetup(SR);
  const t = mwToday(), docs = (await readAll("doc/")).filter(d => d && !d.del), cards = docs.filter(d => d.type === "card"), ttOnF = opt.staff || await gOn("tt", me);
  const [logs, conf, done, moves, mus, sreps, nts, set, focus, plan] = await Promise.all(["lhq_logs", "lhq_confirmer", "lhq_sradone", "lhq_moves", "lhq_makeups", "lhq_sreports", "lhq_notices", "lhq_settings", "lhq_focus", "lhq_plan"].map(k => store().get("kv/" + k, { type: "json" })));
  await import("../../site/sreport.js"); const SP = globalThis.SREP;
  const E = Object.values((logs && logs.e) || {}).filter(e => e && !e.x);
  const items = S.items(cards, t);
  return { kids: await Promise.all(kids.map(async kid => {
    const subOk = sb => !opt.subs || opt.subs.has(nk(sb));
    const mineK = k => String(k || "").split("|")[0] === kid.key && (!opt.subs || opt.subs.has(String(k || "").split("|")[1] || ""));
    const its = items.filter(it => nk(it.st) === kid.key && subOk(it.sub));
    const confirmer = (conf || {})[kid.key] === "parent" ? "parent" : "student";
    const ent = E.filter(e => mineK(e.k));
    const subjects = its.map(it => { const T = S.tally(it, ent, t, e => cfState(e)); return { k: it.k, sub: it.sub, tutor: it.tutor, days: it.days, times: it.days.map(d => Object.assign({ d }, S.timesOf(it.x, d))), pa: it.pa, b: it.b, cap: it.cap,
      planned: T.planned, expected: T.expected, had: T.had, owed: T.owed, remaining: T.remaining, behind: T.behind, confirmed: T.confirmed, waiting: T.waiting, disputed: T.disputed }; });
    const since = S.addDays(t, -60);
    const sessions = ent.filter(e => e.ty === "s" && e.d >= since).sort((a, b) => (b.d + (b.t1 || "")).localeCompare(a.d + (a.t1 || ""))).map(lite);
    const canConfirm = me.role === confirmer;
    const toConfirm = canConfirm ? sessions.filter(e => e.st === "waiting") : [];
    const answers = canConfirm ? sessions.filter(e => e.st === "disputed" && e.cf && e.cf.step === "student") : [];
    /* SRAs given and not yet handed in, and the take-home pack from its hand-over day (the pack's sheets stay listed, done or not, until a week after the last one) */
    const sraIts = S.items(cards, t, 45).filter(it => nk(it.st) === kid.key && subOk(it.sub));
    const allS = SR.build(sraIts.map(it => ({ k: it.k, days: it.days, a: it.pa, b: it.b, st: it.st, sub: it.sub, periods: it.periods, x: it.x })), ent, t);
    const sras = allS.filter(x => x.pack ? x.pack.on <= t && SR.add(x.doOn, 7) >= t : x.given && x.status !== "in").map(x => { const id = [x.k, x.topic, x.stage].join("|"), dn = (done || {})[id];
        return Object.assign({ id, sub: x.sub, topic: x.topic, label: x.label, rl: x.rl, runup: x.runup || false, stage: x.stage, doOn: x.doOn, due: x.due, status: x.status, lateBy: x.lateBy || 0, done: !!dn || x.status === "in", why: (dn && dn.why) || "", wd: SR.lateDefault(x.due) },
          x.pack ? { pack: { on: x.pack.on, out: !!x.pack.out, from: x.from || null }, self: dn && dn.sc != null ? { sc: dn.sc, mx: dn.mx || 10 } : null, score: x.score } : {}); });
    /* absence and late notices: on each session they cover (only live ones: not undone) */
    const told = Object.values(nts || {}).filter(n => n && !n.x && n.st === kid.key && n.d >= S.addDays(t, -14));
    const toldOf = (d, sb) => { const n = told.find(x => x.d === d && nk(x.sub) === nk(sb)); return n ? { id: n.id, kind: n.kind, why: n.why || "", mins: n.mins || 0, by: n.by, at: n.at } : null; };
    /* the timetable (Mockup 25): 4 weeks from this Monday with cancelled and moved sessions marked, the usual week, breaks, the changes */
    const ttMon = S.addDays(t, -((S.parse(t).getDay() + 6) % 7)), tl = x => ({ d: x.date, s: x.s, e: x.e, sub: x.sub, tutor: x.tutor, cx: x.cx ? 1 : 0, was: x.was || null, add: x.add ? 1 : 0, mk: x.mk ? 1 : 0, ch: x.tt ? x.tt.map(c => c.kind) : [] });
    const ttv = ((TTD.v || {})[kid.key]) || null;
    const tt = !ttOnF ? null : { ver: ttv ? ttv.n : 0, at: ttv ? ttv.at : 0, brk: ((TTD.brk || {})[kid.key]) || (cards.filter(c => nk(c.student) === kid.key && (c.brk || []).length).sort((a, b) => b.periodStart.localeCompare(a.periodStart))[0] || {}).brk || [], ses: S.sessions(cards, ttMon, S.addDays(ttMon, 27), { student: kid.name, cancelled: true }).map(tl),
      usual: S.sessions(cards, ttMon, S.addDays(ttMon, 6), { student: kid.name, tt: { e: {} } }).map(tl),
      changes: Object.values(TTD.e || {}).filter(x => x && !x.x && !x.quiet && String(x.k || "").split("|")[0] === kid.key && (x.d || x.from || "") >= S.addDays(ttMon, -14)).sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 40).map(x => ({ kind: x.kind, sub: x.sub || "", text: x.text || "", why: x.why || "", d: x.d || x.from || "", at: x.at, scope: x.scope || "week" })) };
    const week = S.sessions(cards, t, S.addDays(t, 13), { student: kid.name }).map(e => ({ k: kid.key + "|" + nk(e.sub), date: e.date, s: e.s, e: e.e, sub: e.sub, tutor: e.tutor, where: e.where, told: toldOf(e.date, e.sub) }));
    const changes = Object.values(moves || {}).filter(m => m && nk(m.st) === kid.key && Date.now() - m.at < 30 * 864e5).sort((a, b) => b.at - a.at).map(m => ({ sub: m.sub, from: m.from, to: m.to, at: m.at, by: m.by }));
    const makeups = Object.values(mus || {}).filter(m => m && nk(m.st) === kid.key && m.status === "ok" && m.d >= t).map(m => ({ d: m.d, s: m.s, e: m.e, sub: m.sub, tutor: m.tutor }));
    let pay = null;
    if (me.role === "parent") {
      const mine = docs.filter(d => nk(d.student) === kid.key && ["invoice", "receipt", "quote"].includes(d.type || "quote"));
      const num = v => Number(String(v || "").replace(/[^\d.-]/g, "")) || 0;
      await import("../../site/payplan.js"); const PP = globalThis.PAYPLAN;
      /* the same sums as the document page: sessions × cost less the discount; paid from the invoice and its receipts */
      const totOf = d => { if (!Array.isArray(d.items) || !d.items.length) return num(d.total); const sub = d.items.reduce((s, it) => s + num(it.sessions) * num(it.cost), 0);
        const dc = Math.round(Math.min(Math.max(d.discType === "amt" ? num(d.discValue) : sub * num(d.discValue) / 100, 0), sub) * 100) / 100; return sub - dc; };
      const rcOf = n => docs.filter(r => r.type === "receipt" && String(r.ref || "").trim().toUpperCase() === String(n || "").trim().toUpperCase());
      const grace = Math.max(0, Math.round(Number((set && set.graceDays) ?? 3) || 0));
      pay = mine.sort((a, b) => (b.date || "").localeCompare(a.date || "")).slice(0, 30).map(d => { const total = totOf(d);
        const paid = d.type === "invoice" ? Math.max(num(d.paid), ...rcOf(d.number).map(r => num(r.prevPaid) + num(r.received))) : 0, bal = d.type === "invoice" ? Math.max(0, Math.round((total - paid) * 100) / 100) : 0;
        const R = d.type === "invoice" && bal > 0.5 ? PP.rows(d, total, t) : null, nx = R ? PP.mark(R, paid) : null;
        const due = nx ? nx.due : d.dueDate || d.validUntil || "";
        return { id: d.id, type: d.type || "quote", number: d.number, date: d.date, total, received: num(d.received), prevPaid: num(d.prevPaid), paid, balance: bal, due,
          over: d.type === "invoice" && bal > 0.5 && !!due && PP.add(due, R ? grace : 0) < t, ref: d.ref || "", tt: d.tt || "", ps: d.periodStart || "", pe: d.periodEnd || "", method: d.method || "",
          items: (d.items || []).map(it => ({ d: it.desc || it.subject || "Tuition", n: num(it.sessions), c: num(it.cost) })), disc: Array.isArray(d.items) && d.items.length ? Math.round((d.items.reduce((s, it) => s + num(it.sessions) * num(it.cost), 0) - total) * 100) / 100 : 0,
          rows: R ? R.map(x => ({ short: x.short, amt: x.amt, due: x.due, paid: x.paid })) : null, next: nx ? { short: nx.short, left: nx.left, due: nx.due } : null }; });
    }
    /* today's report (students only): today's sessions from the card and confirmed make-ups, what was sent, and this week's question if not yet answered */
    let report = null;
    if (me.role === "student") {
      const ses = week.filter(s => s.date === t).map(s => ({ sub: s.sub, tutor: s.tutor, s: s.s, e: s.e }))
        .concat(makeups.filter(m => m.d === t).map(m => ({ sub: m.sub, tutor: m.tutor, s: m.s, e: m.e })));
      const uniq = []; ses.sort((a, b) => a.s.localeCompare(b.s)).forEach(x => { if (!uniq.some(y => y.sub === x.sub)) uniq.push(x); });
      const mineR = (sreps || {})[kid.key] || {}, mon = SP.monday(t);
      const wkDone = Object.entries(mineR).some(([d, r]) => d >= mon && d !== t && r && r.wk);
      const q = SP.weekQ(t);
      if (uniq.length) report = { date: t, ses: uniq, sent: mineR[t] || null, wk: wkDone ? null : { k: q.k, q: q.q, o: q.o } };
    }
    /* marks: weekly assessments and SRA scores, as percentages, for the charts on Progress */
    const pcOf = e => Number(e.mx) > 0 && e.sc != null && e.sc !== "" && !isNaN(Number(e.sc)) ? Math.max(0, Math.min(100, Math.round(Number(e.sc) / Number(e.mx) * 100))) : null;
    const coming = ent.filter(e => e.ty === "a" && e.d >= t && e.d <= S.addDays(t, 14)).sort((a, b) => (a.d + (a.s || "")).localeCompare(b.d + (b.s || ""))).map(e => ({ d: e.d, s: e.s || "", sub: e.sub, ak: e.ak || "w", tp: e.tp || [] }));
    const marks = { w: ent.filter(e => e.ty === "w" && !e.abs && pcOf(e) != null).map(e => ({ sub: e.sub, d: e.d, p: pcOf(e), ak: e.ak === "t" ? "w" : e.ak === "k" ? "p" : (e.ak || "w") })),
      r: ent.filter(e => e.ty === "r" && e.tk && pcOf(e) != null).map(e => ({ sub: e.sub, tk: e.tk, rv: Number(e.rv) || 0, p: pcOf(e), d: e.d, a: e.na ? -1 : Number(e.ao) > 0 && e.ars != null && e.ars !== "" ? Math.max(0, Math.min(100, Math.round(Number(e.ars) / Number(e.ao) * 100))) : -1 }))
        .concat(sras.filter(x => x.pack && x.status !== "in" && x.self).map(x => ({ sub: x.sub, tk: x.topic, rv: x.stage, p: pcOf(x.self), d: x.doOn, self: 1 })).filter(x => x.p != null)),
      p: sras.filter(x => x.pack && x.status !== "in" && !x.self).map(x => ({ sub: x.sub, tk: x.topic, rv: x.stage, d: x.doOn })) };
    makeups.forEach(m => { m.told = toldOf(m.d, m.sub); m.k = kid.key + "|" + nk(m.sub); });
    const exam = await examPack(new Set(its.map(it => it.k)), new Set([kid.key]), its, ent, set);
    /* parents: what the downloads need (all sessions, SRAs handed in, tutors' comments; terms and payment dates; how to pay) */
    /* student extras: this week's SRAs (done or not), take-home sheets, report days, focus minutes, and (the student only) their own study blocks */
    const mon = S.addDays(t, -((new Date(t + "T00:00:00Z").getUTCDay() + 6) % 7));
    const sx = { wk: allS.filter(x => x.doOn >= mon && x.doOn <= S.addDays(mon, 6) && !x.pack).map(x => { const id = [x.k, x.topic, x.stage].join("|"); return { sub: x.sub, topic: x.topic, stage: x.stage, doOn: x.doOn, status: x.status, done: !!(done || {})[id] || x.status === "in" }; }),
      pk: allS.filter(x => x.pack && x.doOn >= S.addDays(t, -120) && x.doOn <= t).map(x => { const id = [x.k, x.topic, x.stage].join("|"); return { sub: x.sub, topic: x.topic, stage: x.stage, doOn: x.doOn, done: !!(done || {})[id] || x.status === "in" }; }),
      fu: Object.values((await store().get("kv/lhq_fu", { type: "json" })) || {}).filter(f => f && !f.x && mineK(f.k)).map(f => ({ id: f.id, sub: f.sub, tk: f.tk, act: f.act, set: f.set, by: f.by, before: f.before, foc: f.foc, tutor: f.tutor, res: f.res ? { pc: f.res.pc, d: f.res.d } : null, th: f.th || null })),
      rep: Object.keys(((sreps || {})[kid.key]) || {}), focus: (((focus || {})[kid.key]) || []).filter(x => x.d >= S.addDays(t, -120)),
      plan: me.role === "student" ? Object.values(((plan || {})[kid.key]) || {}) : null, tsee: !!(set || {}).tsee, hide: !!((((await store().get("kv/lhq_sxp", { type: "json" })) || {})[kid.key]) || {}).hide, refl: me.role === "student" ? (((((await store().get("kv/lhq_sxp", { type: "json" })) || {})[kid.key]) || {}).refl || {}) : null, school: Object.values((((await store().get("kv/lhq_school", { type: "json" })) || {})[kid.key]) || {}),
      study: (() => { const P = Object.values(((plan || {})[kid.key]) || {}).filter(b => !b.all && (b.type === "study" || b.type === "rev")); let m = 0;   // planned study minutes this week, for parents and tutors
        for (let i = 0; i < 7; i++) { const d = S.addDays(mon, i); P.forEach(b => { if (blockOn(b, d)) m += Math.max(0, (S.mins(b.e) || 0) - (S.mins(b.s) || 0)); }); } return m; })() };
    const extra = me.role !== "parent" ? { sx, hist: { s: ent.filter(e => e.ty === "s").map(e => [e.d, e.sub, e.a || "attended", e.tp || [], e.cb || ""]), r: ent.filter(e => e.ty === "r").map(e => [e.d, e.sub, e.h || "o"]) } } : { sx, hist: { s: ent.filter(e => e.ty === "s").map(e => [e.d, e.sub, e.a || "attended", e.tp || []]), r: ent.filter(e => e.ty === "r").map(e => [e.d, e.sub, e.h || "o"]),
        c: ent.filter(e => e.ty === "c").sort((a, b) => b.d.localeCompare(a.d)).slice(0, 12).map(e => ({ d: e.d, sub: e.sub, cs: e.cs || "", ci: e.ci || "", cn: e.cn || "" })),
        n: ent.filter(e => e.ty === "s" && e.n).sort((a, b) => b.d.localeCompare(a.d)).slice(0, 8).map(e => ({ d: e.d, sub: e.sub, n: e.n })) },
      terms: (set && set.terms) || null, payDates: (set && set.payDates) || {}, payInfo: ["bank", "accname", "branch", "accno", "mobile", "phone", "email"].reduce((o, k) => (o[k] = (set && set[k]) || SETTINGS_DEFAULT[k] || "", o), {}) };
    if (extra.hist && me.role === "parent") extra.hist.s = ent.filter(e => e.ty === "s").map(e => [e.d, e.sub, e.a || "attended", e.tp || [], e.cb || ""]);
    return Object.assign({}, kid, extra, { exam, confirmer, canConfirm, subjects, sessions, toConfirm, answers, sras, secure: SR.topics(allS).filter(o => o.secure).map(o => ({ sub: o.sub, topic: o.topic })), week, tt, changes, makeups, pay, report, marks, coming, lhqPhone: String((set && set.phone) || SETTINGS_DEFAULT.phone).replace(/\D/g, "") });
  })) };
}
async function familyGet(me) {
  if (!["student", "parent"].includes(me.role)) return fail("This part is for students and parents.", 403);
  const co = ((await store().get("kv/lhq_calopt", { type: "json" })) || {})[me.id] || {};
  const AMf = await addrMap(), fd = formalise(await familyData(me), AMf), PR = (await store().get("kv/lhq_prof", { type: "json" })) || {}, SR = (await store().get("kv/lhq_students", { type: "json" })) || {};
  (fd.kids || []).forEach(k => { if (k.tt) k.tt.changes = (k.tt.changes || []).map(x => Object.assign({}, x, { text: formaliseText(x.text, AMf), why: formaliseText(x.why, AMf) })); k.prof = Object.assign({}, PR["s:" + k.key] || {}); k.dob = ((SR[k.key] || {}).dob) || ""; });
  if (await gOn("trk", me).catch(() => false)) { const TK = Object.values((await store().get("kv/lhq_trk", { type: "json" })) || {}).filter(T => T && !T.del && T.key); (fd.kids || []).forEach(k => { k.trk = TK.filter(T => T.key === k.key); }); }
  { const X = (await store().get("kv/lhq_lss", { type: "json" })) || {}, ST = (((await store().get("kv/lhq_settings", { type: "json" })) || {}).lsc || {});
    (fd.kids || []).forEach(k => { k.lss = Object.values(X.steps || {}).filter(x => x && !x.del && x.st === k.key && ["student", "parent"].includes(x.who) && (!x.done || x.done.at > Date.now() - 7 * 864e5)).map(x => ({ id: x.id, t: x.t, who: x.who, d: x.d, by: x.by, done: x.done || null }));
      k.bys = { items: Array.isArray(ST.bys) ? ST.bys : null, got: (X.bys || {})[k.key] || {} }; }); }
  { const LN = Object.values(((await store().get("kv/lhq_lsc", { type: "json" })) || {}).notes || {}).filter(x => x && x.at > Date.now() - 30 * 864e5); (fd.kids || []).forEach(k => { k.lsn = LN.filter(x => x.st === k.key).sort((a, b) => b.at - a.at).slice(0, 3); }); }
  const SL = (((await store().get("kv/lhq_settings", { type: "json" })) || {}).sraLate) || null;
  return json(Object.assign({ me: pub(me), mine: (PR["p:" + nk(me.name)] || {}).me || {}, today: mwToday(), now: Date.now(), sraLate: SL, cal: { link: calPath(me.id, co.v), inc: Object.assign({}, CAL_DEF, co.inc || {}) } }, fd));
}
async function familyPost(req, me) {
  if (!["student", "parent"].includes(me.role)) return fail("This part is for students and parents.", 403);
  const b = await req.json().catch(() => ({})), now = Date.now(), kids = await familyOf(me);
  const txt = (v, n) => String(v || "").trim().slice(0, n), hm = v => /^\d{1,2}:\d{2}$/.test(String(v || "")) ? v : "";
  if (b.action === "done") {   // the student ticks an SRA done (their tutor's Handed in is what counts)
    if (me.role !== "student") return fail("Only the student ticks SRAs done.", 403);
    const id = String(b.id || ""); if (!kids.some(k => id.split("|")[0] === k.key)) return fail("That SRA isn't yours.", 403);
    await writeKv("lhq_sradone", old => { const o = Object.assign({}, old); if (b.done) o[id] = Object.assign({}, o[id], { at: now }); else delete o[id]; return o; });
    return json({ ok: true });
  }
  if (b.action === "why") {   // the student says why a review is late (the tutor sees it when marking, and can change it)
    if (me.role !== "student") return fail("Only the student says why.", 403);
    const id = String(b.id || ""); if (!kids.some(k => id.split("|")[0] === k.key)) return fail("That review isn't yours.", 403);
    const why = txt(b.why, 40), wn = txt(b.wn, 200); if (!why) return fail("Pick a reason.");
    await writeKv("lhq_sradone", old => { const o = Object.assign({}, old); o[id] = Object.assign({}, o[id], { why, wn, whyAt: now }); return o; });
    return json({ ok: true });
  }
  if (b.action === "lsdone") {   /* a next step from the L&S Coordinator, ticked where it landed */
    const X = (await store().get("kv/lhq_lss", { type: "json" })) || {}, r = (X.steps || {})[String(b.id || "")];
    if (!r || r.del || !kids.some(k => k.key === r.st)) return fail("That step isn't yours.", 403);
    if (r.who !== me.role) return fail(r.who === "parent" ? "This one is for the parent." : "This one is for the student.", 403);
    await writeKv("lhq_lss", o => { const n = Object.assign({}, o); n.steps = Object.assign({}, n.steps, { [r.id]: Object.assign({}, r, { done: b.on === false ? null : { at: now, by: me.name } }) }); return n; });
    return json({ ok: true });
  }
  if (b.action === "bys") {   /* Before you start: ticked when bought */
    const key = nk(b.key || (kids[0] || {}).key), k = String(b.k || "").slice(0, 40); if (!kids.some(x => x.key === key) || !k) return fail("Which item?");
    await writeKv("lhq_lss", o => { const n = Object.assign({}, o); n.bys = Object.assign({}, n.bys); const g = Object.assign({}, n.bys[key]); if (b.on === false) delete g[k]; else g[k] = now; n.bys[key] = g; return n; });
    return json({ ok: true });
  }
  if (b.action === "notice" || b.action === "unnotice") return noticePost(b, me, kids, now);
  if (b.action === "focus") {   // a finished focus round: minutes per subject (tutors and parents see the week's total)
    if (me.role !== "student" || !kids[0]) return fail("Only the student records focus time.", 403);
    const m = Math.round(+b.m || 0), d = /^\d{4}-\d{2}-\d{2}$/.test(String(b.d || "")) ? b.d : mwToday(); if (!(m > 0 && m <= 120)) return fail("Check the minutes.");
    const row = { d, m, sub: txt(b.sub, 60), tk: txt(b.tk, 80), at: now };
    await writeKv("lhq_focus", old => { const o = Object.assign({}, old), L = (o[kids[0].key] || []).concat([row]); o[kids[0].key] = L.slice(-600); return o; });
    return json({ ok: true });
  }
  if (b.action === "reflect") {   // the weekly reflection: private to the student (never sent to tutors, parents or LHQ)
    if (me.role !== "student" || !kids[0]) return fail("Only the student.", 403);
    const wk = /^\d{4}-\d{2}-\d{2}$/.test(String(b.wk || "")) ? b.wk : ""; if (!wk) return fail("Which week?");
    await writeKv("lhq_sxp", old => { const o = Object.assign({}, old), M = Object.assign({}, o[kids[0].key]); M.refl = Object.assign({}, M.refl, { [wk]: { a: txt(b.a, 600), b: txt(b.b, 600), at: now } }); o[kids[0].key] = M; return o; });
    return json({ ok: true });
  }
  if (b.action === "school") {   // a school result the student adds: shows "LHQ checks" until LHQ confirms it
    if (me.role !== "student" || !kids[0]) return fail("Only the student or LHQ adds school results.", 403);
    const r = schoolRow(b.row, me, false); if (r.error) return fail(r.error);
    await writeKv("lhq_school", old => { const o = Object.assign({}, old), M = Object.assign({}, o[kids[0].key]); if (M[r.id] && M[r.id].ok) return o; M[r.id] = r; o[kids[0].key] = M; return o; });
    return json({ ok: true, id: r.id });
  }
  if (b.action === "calopt") {   // what goes into this person's calendar link, or a new link (the old one stops working)
    const I = {}; ["sra", "as", "blk", "dt", "pay"].forEach(x => { if (b.inc && x in b.inc) I[x] = b.inc[x] ? 1 : 0; });
    const o = await writeKv("lhq_calopt", old => { const o = Object.assign({}, old), M = Object.assign({}, o[me.id]); if (b.renew) M.v = (M.v || 0) + 1; M.inc = Object.assign({}, M.inc, I); o[me.id] = M; return o; });
    return json({ ok: true, link: calPath(me.id, (o[me.id] || {}).v), inc: Object.assign({}, CAL_DEF, (o[me.id] || {}).inc) });
  }
  if (b.action === "sxp") {   // the student's own sharing choices (hide focus and study totals from tutors)
    if (me.role !== "student" || !kids[0]) return fail("Only the student.", 403);
    await writeKv("lhq_sxp", old => { const o = Object.assign({}, old); o[kids[0].key] = Object.assign({}, o[kids[0].key], { hide: b.hide ? 1 : 0 }); return o; });
    return json({ ok: true });
  }
  if (b.action === "snooze") {   // remind again in 5, 10 or 15 minutes (the next 15-minute run sends it)
    if (me.role !== "student" || !kids[0]) return fail("Only the student.", 403);
    const m = [5, 10, 15].includes(+b.m) ? +b.m : 10, mw = new Date(now + TZ_MS), at = mw.getUTCHours() * 60 + mw.getUTCMinutes() + m;
    await writeKv("lhq_plan", old => { const o = Object.assign({}, old), M = Object.assign({}, o[kids[0].key]); if (M[b.id]) M[b.id] = Object.assign({}, M[b.id], { snz: { d: mwToday(), m: at } }); o[kids[0].key] = M; return o; });
    return json({ ok: true, m });
  }
  if (b.action === "block" || b.action === "unblock") {   // the student's own study blocks: private (others see the week's study total)
    if (me.role !== "student" || !kids[0]) return fail("Only the student plans their own time.", 403);
    if (b.action === "unblock") { await writeKv("lhq_plan", old => { const o = Object.assign({}, old), M = Object.assign({}, o[kids[0].key]); delete M[String(b.id)]; o[kids[0].key] = M; return o; }); return json({ ok: true }); }
    const TY = ["study", "rev", "school", "act", "rest", "other"], DT = ["exam", "season", "school", "hol", "other"], REP = ["once", "daily", "weekdays", "days"], D = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? String(v) : "";
    const x = b.block || {}, all = !!x.all, blk = { id: /^b[a-z0-9]{4,20}$/.test(String(x.id || "")) ? x.id : "b" + now.toString(36), name: txt(x.name, 60), sub: txt(x.sub, 60), at: now,
      from: D(x.from) || mwToday(), busy: x.busy ? 1 : 0, cd: x.cd ? 1 : 0 };
    if (all) Object.assign(blk, { all: 1, type: DT.includes(x.type) ? x.type : "other", to: D(x.to) && D(x.to) >= blk.from ? D(x.to) : "", sh: ["sub", "all", "none"].includes(x.sh) ? x.sh : "none" });
    else Object.assign(blk, { type: TY.includes(x.type) ? x.type : "study", s: hm(x.s), e: hm(x.e), rep: REP.includes(x.rep) ? x.rep : "once", days: (Array.isArray(x.days) ? x.days : []).map(Number).filter(n => n >= 0 && n <= 6),
      until: D(x.until), sh: x.busy && x.sh !== "none" ? "busy" : "none", foc: x.foc ? 1 : 0, rem: [...new Set((Array.isArray(x.rem) ? x.rem : [0]).map(Number).filter(n => [0, 5, 10, 15, 30, 60].includes(n)))].slice(0, 6) });
    if (all && !blk.name) return fail("Give the date a name.");
    if (!all && (!blk.s || !blk.e || blk.e <= blk.s)) return fail("Check the times.");
    await writeKv("lhq_plan", old => { const o = Object.assign({}, old), M = Object.assign({}, o[kids[0].key]); M[blk.id] = blk; o[kids[0].key] = M; return o; });
    return json({ ok: true, id: blk.id });
  }
  if (b.action === "selfmark") {   // a take-home sheet marked by the student with the pack's answer sheet: kept, labelled self-marked, never in averages
    if (me.role !== "student") return fail("Only the student marks their own sheets.", 403);
    const fd = await familyData(me), x = fd.kids.flatMap(k => k.sras).find(y => y.id === String(b.id || ""));
    if (!x || !x.pack) return fail("Only take-home sheets can be self-marked.", 403);
    const mx = Number(b.mx) > 0 && Number(b.mx) <= 200 ? Number(b.mx) : 10, blank = b.sc === "" || b.sc == null, sc = Number(b.sc);
    if (!blank && (!isFinite(sc) || sc < 0 || sc > mx)) return fail(`Give a mark from 0 to ${mx}.`);
    await writeKv("lhq_sradone", old => { const o = Object.assign({}, old), was = o[x.id] || {};
      if (blank) { const { sc: _s, mx: _m, self: _f, ...rest } = was; o[x.id] = Object.assign(rest, { at: rest.at || now }); }
      else o[x.id] = Object.assign({}, was, { at: was.at || now, sc, mx, self: now }); return o; });
    return json({ ok: true });
  }
  if (b.action === "report") {   // the student's daily report: three answers a session, what they got, this week's question, a note for LHQ
    if (me.role !== "student") return fail("Students send their own report.", 403);
    await import("../../site/sreport.js"); const SP = globalThis.SREP;
    const fd = await familyData(me), kid = fd.kids && fd.kids[0], rep = kid && kid.report;
    if (!rep) return fail("You have no sessions today.", 409);
    const ses = {}, a0 = b.ses && typeof b.ses === "object" ? b.ses : {};
    for (const x of rep.ses) {
      const a = a0[x.sub] || {}, rate = Number(a.rate), conf = Number(a.conf);
      if (![1, 2, 3, 4, 5].includes(rate) || ![1, 2, 3, 4, 5].includes(conf) || !SP.PREP.includes(a.prep)) return fail(`Answer the three questions for ${x.sub}.`);
      ses[x.sub] = { tutor: x.tutor || "", rate, prep: a.prep, conf, gb: !!a.gb, na: !!a.na, sra: !!a.sra };
    }
    let wk = rep.sent && rep.sent.wk || null;
    if (rep.wk) { if (!rep.wk.o.includes(b.wk)) return fail("Answer this week's question."); wk = { k: rep.wk.k, a: b.wk }; }
    const row = { at: now, ses, wk, note: txt(b.note, 1000) };
    await writeKv("lhq_sreports", old => { const o = Object.assign({}, old); o[kid.key] = Object.assign({}, o[kid.key], { [rep.date]: row }); return o; });
    await act(me, "sessions", "report.sent", `${kid.name} sent ${rep.sent ? "a change to " : ""}the report for ${dayL(rep.date)}`, "sreports", kid.key);
    return json({ ok: true, sent: row });
  }
  const cur = await store().get("kv/lhq_logs", { type: "json" }), e0 = cur && cur.e && cur.e[String(b.id || "")];
  if (!e0 || e0.x || e0.ty !== "s") return fail("That session isn't in the logs.", 404);
  const kid = kids.find(k => String(e0.k || "").split("|")[0] === k.key);
  if (!kid) return fail("That session isn't yours.", 403);
  const conf = (await store().get("kv/lhq_confirmer", { type: "json" })) || {};
  if (me.role !== ((conf[kid.key] === "parent") ? "parent" : "student")) return fail(me.role === "parent" ? `${firstName(kid.name)} confirms their own sessions.` : "Your parent confirms your sessions.", 403);
  const st = cfState(e0, now); let cf, line;
  const what = `${e0.sub} · ${dayL(e0.d)}${e0.tutor ? " with " + e0.tutor : ""}`;
  if (b.action === "confirm") {
    if (st !== "waiting") return fail(st === "auto" ? "That session has already confirmed itself." : "That session has already been answered.", 409);
    cf = { s: "confirmed", by: me.name, at: now }; line = `Confirmed ${kid.name}'s ${what}`;
  } else if (b.action === "dispute") {
    if (st !== "waiting" && st !== "auto") return fail("That session has already been answered.", 409);
    if (st === "auto" && now - (e0.c || e0.at || 0) > 7 * 864e5) return fail("Sessions older than a week can't be changed here. Ask LHQ.", 409);
    const kind = ["late", "early", "none", "other"].includes(b.kind) ? b.kind : "other";
    if (kind === "other" && !txt(b.note, 300)) return fail("Say what happened.");
    cf = { s: "disputed", step: "tutor", by: me.name, from: me.name, at: now, kind, t1: hm(b.t1), t2: hm(b.t2), note: txt(b.note, 300) };
    line = `Said ${kid.name}'s ${what} wasn't right (${{ late: "started late", early: "ended early", none: "didn't happen", other: "other" }[kind]})`;
  } else if (b.action === "reply") {   // after the tutor kept their times: fine, or still not right (goes to LHQ)
    if (!(e0.cf && e0.cf.s === "disputed" && e0.cf.step === "student")) return fail("Nothing to answer here.", 409);
    cf = b.ok ? Object.assign({}, e0.cf, { s: "confirmed", agreed: true, by: me.name, at: now, step: null }) : Object.assign({}, e0.cf, { step: "lhq", at: now });
    line = b.ok ? `Agreed with the tutor about ${kid.name}'s ${what}` : `Sent ${kid.name}'s ${what} to LHQ to settle`;
  } else return fail("Unknown action.");
  const next = await writeKv("lhq_logs", old => { const o = old || { e: {} }, e = Object.assign({}, o.e); e[e0.id] = Object.assign({}, e[e0.id], { cf, at: now }); return Object.assign({}, o, { e }); });
  await act(me, "sessions", "session." + b.action, line, "logs", e0.id);
  if (b.action === "dispute") await pushSafe(await idsOfTutor(e0.tutor), "dispute", { title: `Not right · ${e0.st}`, body: `${e0.sub} · ${dayL(e0.d)}`, url: "/#teach" });
  if (b.action === "reply" && !b.ok) await pushSafe(await idsOfStaff("tutors"), "settle", { title: `To settle · ${e0.st}`, body: `${e0.sub} · ${dayL(e0.d)} · ${e0.tutor || ""}`, url: "/#sessions" });
  return json({ ok: true, entry: lite(next.e[e0.id]) });
}
/* LHQ chooses who confirms a child's sessions: the student (default) or the parent */
async function setConfirmer(req, me) {
  if (!can(me, "tutors") && !can(me, "students")) return fail("You can't change this.", 403);
  const b = await req.json().catch(() => ({})), key = nk(b.key || ""); if (!key) return fail("Which student?");
  await writeKv("lhq_confirmer", old => { const o = Object.assign({}, old); if (b.who === "parent") o[key] = "parent"; else delete o[key]; return o; });
  await act(me, "students", "confirmer", `${b.who === "parent" ? "The parent" : "The student"} confirms ${b.name || key}'s sessions`, "students", key);
  return json({ ok: true });
}

/* ---------- Tutor KPIs (rules in site/kpi.js) ----------
   kv lhq_kpi: {obs: {id: {tutor, d, st, sub, md, c: {criterion: 1–5}, n, by, at}}, rev: {"tutor|YYYY-MM": {note, focus, until, by, at, seen}},
   left: {"student|subject|periodEnd": {why, by, at}}}. The Director writes; a tutor marks their own review seen.
   A tutor gets their own figures (Week and Month) only when the Director switches it on. */
/* SRAs on the server: the late reasons and Secure mark from Settings, and each subject's first paper for the run-up */
async function sraSetup(SR, set) {
  set = set || (await store().get("kv/lhq_settings", { type: "json" })) || {}; SR.setConf(set.sraLate || {});
  await import("../../site/examdata.js"); await import("../../site/exams.js"); const EX = globalThis.EXAMS, TG = (await store().get("kv/lhq_targets", { type: "json" })) || {}, t = mwToday(), memo = new Map();
  SR.useExams(it => { if (memo.has(it.k)) return memo.get(it.k); let v = null; try { const c = EX.choice(it.k, TG, it.x); if (c && c.code) { const p = EX.firstPaper(c, set, t); v = p ? p.a : null; } } catch (e) {} memo.set(it.k, v); return v; });
  return SR;
}
async function kpiLib() { await import("../../site/schedule.js"); await schedSet(); await import("../../site/sra.js"); await import("../../site/examdata.js"); await import("../../site/exams.js"); await sraSetup(globalThis.SRA); await import("../../site/sreport.js"); await import("../../site/kpi.js"); return globalThis.KPI; }
async function kpiCtx() {
  const [logs, reps, mus, sr, tg, kp, set] = await Promise.all(["lhq_logs", "lhq_treps", "lhq_makeups", "lhq_sreports", "lhq_targets", "lhq_kpi", "lhq_settings"].map(k => store().get("kv/" + k, { type: "json" })));
  const cards = (await readAll("doc/")).filter(d => d.type === "card" && !d.del);
  return { cards, entries: Object.values((logs && logs.e) || {}), treps: Object.values((reps && reps.e) || {}), makeups: Object.values(mus || {}), sreports: sr || {}, targets: tg || {}, kpi: kp || {}, set: set || {}, t: mwToday() };
}
async function kpiGet(req, me) {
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
async function payLib() { await import("../../site/schedule.js"); await schedSet(); await import("../../site/loss.js"); await import("../../site/marathon.js"); await import("../../site/tpay.js"); return globalThis.TPAY; }
async function payCtx() {
  const [logs, cls, pay, set, settle, nts, mara, mbk] = await Promise.all(["lhq_logs", "lhq_classes", "lhq_pay", "lhq_settings", "lhq_settle", "lhq_notices", "lhq_mara", "lhq_mbk"].map(k => store().get("kv/" + k, { type: "json" })));
  const docs = (await readAll("doc/")).filter(d => d && !d.del), cards = docs.filter(d => d.type === "card");
  return { cards, docs, entries: Object.values((logs && logs.e) || {}), classes: Array.isArray(cls) ? cls : Object.values(cls || {}), pay: pay || {}, set: set || {}, settle: settle || {}, notices: nts || {}, mara: mara || {}, mbk: mbk || {}, t: mwToday() };
}
async function payGet(req, me) {
  if (!isTutor(me)) return fail("This part is for tutors.", 403);
  if (!(await gOn("pay", me))) return NOT_ON();
  const P = await payLib(), ctx = await payCtx(), tn = P.nk(me.name), m = ctx.t.slice(0, 7);
  const slips = Object.entries(ctx.pay.slips || {}).filter(([k, v]) => k.startsWith(tn + "|") && v.st !== "prepared").map(([k, v]) => Object.assign({ m: k.split("|")[1] }, v)).sort((a, b) => b.m.localeCompare(a.m));
  const cur = P.month(ctx, me.name, m);
  return json({ name: me.name, m, now: { m, paid: cur.paid, notPaid: cur.notPaid, held: cur.held, label: cur.label }, slips, place: P.placeNow(ctx.pay, me.name, ctx.t) });
}
async function payPost(req, me) {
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
async function kpiPost(req, me) {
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
let TOPICS_CTX = null;
function topicsCtx() {   // the topic lists and card rules, as the browser has them, to read a card's syllabus code and topic count
  if (TOPICS_CTX) return TOPICS_CTX;
  const ctx = { console }; ctx.window = ctx; vm.createContext(ctx);
  const here = path.dirname(fileURLToPath(import.meta.url));
  for (const f of ["topics.js", "card.js"]) for (const dir of [path.join(here, "../../site"), path.join(process.cwd(), "site")]) {
    try { vm.runInContext(fs.readFileSync(path.join(dir, f), "utf8"), ctx); break; } catch (e) { /* try the next place */ }
  }
  return TOPICS_CTX = ctx;
}
async function examLib() { await import("../../site/examdata.js"); await import("../../site/exams.js"); return globalThis.EXAMS; }
const topicCount = x => { try { const c = topicsCtx(); return c.cardTopicNames ? c.cardTopicNames(JSON.parse(JSON.stringify(x))).length : 0; } catch (e) { return 0; } };
/* what the browser needs to work out targets, exams and pace for some subjects */
async function examPack(keys, stKeys, items, ent, set) {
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
async function examsPost(req, me) {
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
const CONFIRM_HOURS = 48;
async function confirmSession(req, me) {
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
async function fullBackup(me) {
  if (!isDirector(me)) return fail("Only the Director can make a full backup.", 403);
  const s = store(), keys = (await s.list()).blobs.map(b => b.key).filter(k => !/^(lock|tmp)\//.test(k)), data = {};
  for (let i = 0; i < keys.length; i += 25) await Promise.all(keys.slice(i, i + 25).map(async k => { const v = await s.get(k, { type: "json" }).catch(() => null); data[k] = v != null ? v : await s.get(k).catch(() => null); }));
  const people = (await getPeople()).map(p => { const o = {}; Object.keys(p).forEach(k => { if (!/salt|hash|pin|token|secret|code|^pv$|fails|locked/i.test(k)) o[k] = p[k]; }); return o; });
  let activity = [];
  if (dbMode()) { try { activity = await q("SELECT * FROM activity ORDER BY created_at"); } catch (e) { activity = []; } }
  const at = Date.now();
  await writeKv("lhq_bk", old => Object.assign({}, old, { at, by: me.name, n: keys.length }));
  await act(me, "settings", "backup.full", `Full backup downloaded · ${keys.length} records`, "backup", null);
  return json({ app: "LHQ Hub", kind: "full", version: 3, exportedAt: new Date(at).toISOString(), by: me.name, counts: { records: keys.length, people: people.length, activity: activity.length }, store: data, people, activity });
}
async function countKeys(s) {
  const L = (await s.list()).blobs.map(b => b.key), c = p => L.filter(k => k.startsWith(p)).length;
  return { all: L.length, docs: c("doc/"), history: c("hist/"), deleted: c("trash/"), lists: c("kv/"), index: L.includes("index") };
}
async function docTotals(s) {
  const docs = s.getAll ? await s.getAll("doc/") : await Promise.all((await s.list({ prefix: "doc/" })).blobs.map(b => s.get(b.key, { type: "json" })));
  const t = {}; docs.filter(Boolean).forEach(d => { const k = d.type || "quote"; t[k] = t[k] || { n: 0, amount: 0 }; t[k].n++; t[k].amount += Number(d.total || d.receivedAmt || 0) || 0; });
  return t;
}
async function hubStore(req, me) {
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
    storeOnDb = to === "db"; _udb = { v: storeOnDb, at: Date.now() };
    return json(await status());
  }
  return json(await status());
}

/* Preview only: replace everything with demo data, or empty it. Never on the live site. */
async function wipe(keepPeople) {
  const s = store();
  for (const prefix of ["doc/", "hist/", "trash/", "kv/", "fails/"]) { if (s.clear) { await s.clear(prefix); continue; } const { blobs } = await s.list({ prefix }); for (const b of blobs) await s.delete(b.key); }
  await s.delete("index");
  const list = (await getPeople()).filter(p => keepPeople(p));
  await putPeople(list);
  return list;
}
/* ---------- moving pilot data between the live Hub and the test site (Director only; the browser locks the file with a passphrase) ----------
   live-to-test: the pilot group (chosen students), their tuition cards and documents, their tutors, their accounts with their passwords,
     LHQ's settings, and the lines of the teaching lists that mention them. Made on the live Hub, added on the test site.
   test-to-live: everything the pilot made: accounts (with passwords), students' links to accounts and parents, and the teaching lists
     (session logs, SRA and ARS marks, follow-ups, objectives, school results, plans, focus, reports...). Documents and money stay with the live Hub.
   Adding never deletes: an item in both keeps the newer copy (the file's when it has no date). Phone notifications and calendar links can't move:
   they are tied to each site's own keys. */
const MOVE_TEACH = ["lhq_tt", "lhq_groups", "lhq_schcal", "lhq_logs", "lhq_classes", "lhq_treps", "lhq_avail", "lhq_cardack", "lhq_makeups", "lhq_clashes", "lhq_moves", "lhq_confirmer", "lhq_sradone", "lhq_sreports", "lhq_notices",
  "lhq_targets", "lhq_myexams", "lhq_kpi", "lhq_asks", "lhq_school", "lhq_fu", "lhq_obj", "lhq_focus", "lhq_plan", "lhq_sxp"];
const MOVE_IN = MOVE_TEACH.concat(["lhq_students"]), MOVE_WHOLE = ["lhq_settings", "lhq_templates"];
const PCOLS = ["id", "name", "role", "username", "email", "phone", "perms", "status", "pw_salt", "pw_hash", "pin_salt", "pin_hash", "pv", "also_tutor", "prefs"];
const isRec = v => v && typeof v === "object" && !Array.isArray(v);
const stamp = v => isRec(v) ? +(v.at || v.savedAt || v.updatedAt || v.c || 0) : 0;
function moveMerge(cur, inc, depth = 0) {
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
const FX_SRC = [["open.er-api.com", "https://open.er-api.com/v6/latest/USD", j => j && j.rates && j.rates.MWK],
  ["currency-api", "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json", j => j && j.usd && j.usd.mwk]];
let fxFetcher = null; export const _setFxFetcher = f => { fxFetcher = f; };
async function fxGet(url) { if (fxFetcher) return fxFetcher(url); const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 8000); try { const r = await fetch(url, { signal: ctl.signal }); return r.ok ? r.json() : null; } finally { clearTimeout(tm); } }
async function fxDaily(force) {
  const t = mwToday(), cur = (await store().get("kv/lhq_fx", { type: "json" })) || {};
  if (!force && (cur.days || {})[t]) return { ok: true, rate: cur.days[t], cached: true };
  for (const [name, url, pick] of FX_SRC) {
    try { const v = Number(pick(await fxGet(url))); if (v > 100 && v < 100000) {
      await writeKv("lhq_fx", old => { const o = Object.assign({ days: {}, fix: {} }, old); o.days = Object.assign({}, o.days, { [t]: Math.round(v * 100) / 100 }); o.src = name; o.at = Date.now(); return o; });
      return { ok: true, rate: v, src: name }; } } catch (e) {}
  }
  return { ok: false };
}
async function fxPost(req, me) {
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
async function movePost(req, me) {
  if (!isDirector(me)) return fail("Only the Director can move data.", 403);
  if (!dbMode()) return fail("Moving data needs the shared records (Settings › Shared records).", 409);
  const b = await req.json().catch(() => ({})), dir = b.dir, test = isPreview();
  if (!["live-to-test", "test-to-live"].includes(dir)) return fail("Which way?");
  const from = dir === "live-to-test" ? !test : test;
  if (b.op === "export") {
    if (!from) return fail(dir === "live-to-test" ? "Make this file on the live Hub." : "Make this file on the test site.", 409);
    let keys = null, tutors = null;
    if (dir === "live-to-test") {
      keys = new Set((Array.isArray(b.students) ? b.students : []).map(nk).filter(Boolean)); if (!keys.size) return fail("Choose the pilot students.");
      const cards = (await readAll("doc/")).filter(d => d && d.type === "card" && keys.has(nk(d.student)));
      tutors = new Set(cards.flatMap(c => (c.subjects || []).map(x => nk(x.tutor)).filter(Boolean)));
    }
    const mention = v => { const t = JSON.stringify(v || "").toLowerCase(); return [...keys].some(k => t.includes(k)) || [...tutors].some(n => t.includes(n)); };
    const stuRows = (await q("SELECT id, person_id, key, name, level, school, exam, info FROM students WHERE NOT del", [])).filter(r => !keys || keys.has(nk(r.name)));
    const stuIds = new Set(stuRows.map(r => r.id));
    const gRows = (await q("SELECT id, parent_id, student_id FROM guardians WHERE NOT del", [])).filter(r => stuIds.has(r.student_id));
    const pids = new Set([...stuRows.map(r => r.person_id).filter(Boolean), ...gRows.map(r => r.parent_id)]);
    const people = (await q(`SELECT ${PCOLS.join(", ")} FROM people WHERE NOT del AND role <> 'director'`, [])).filter(r => !keys || pids.has(r.id) || ((r.role === "tutor" || r.also_tutor) && tutors.has(nk(r.name))));
    const kv = {};
    for (const k of (keys ? MOVE_IN.concat(MOVE_WHOLE) : MOVE_TEACH)) {
      let v = await store().get("kv/" + k, { type: "json" }); if (v == null) continue;
      if (keys && !MOVE_WHOLE.includes(k)) {
        if (isRec(v) && isRec(v.e)) v = Object.assign({}, v, { e: Object.fromEntries(Object.entries(v.e).filter(([, x]) => x && keys.has(String(x.k || "").split("|")[0]))) }), delete v.imports;
        else if (Array.isArray(v)) v = v.filter(mention);
        else if (isRec(v)) v = Object.fromEntries(Object.entries(v).filter(([kk, x]) => keys.has(nk(kk)) || keys.has(nk(kk).split("|")[0]) || tutors.has(nk(kk)) || mention(x)));
      }
      kv[k] = v;
    }
    const docs = keys ? (await readAll("doc/")).filter(d => d && keys.has(nk(d.student || d.name))) : [];
    await act(me, "settings", "move.export", `Made a move file · ${dir === "live-to-test" ? "the pilot group, " + keys.size + " students" : "the pilot, for the live Hub"} · ${people.length} accounts`, "settings", "move");
    return json({ ok: true, dir, at: Date.now(), people, students: stuRows, guardians: gRows, kv, docs });
  }
  if (b.op === "import") {
    if (from) return fail(dir === "live-to-test" ? "Add this file on the test site." : "Add this file on the live Hub.", 409);
    const out = {};
    if (b.part === "people") {
      const idMap = {}; let added = 0, updated = 0;
      await tx(async T => {
        for (const p of (b.people || []).filter(x => x && x.id && x.name && x.role !== "director")) {
          let r = await T.one("SELECT id, pw_hash FROM people WHERE id = $1", [p.id]) || await T.one("SELECT id, pw_hash FROM people WHERE NOT del AND lower(name) = lower($1) AND role = $2", [p.name, p.role]);
          const row = Object.fromEntries(PCOLS.filter(c => c !== "id" && c !== "username" && c !== "email").map(c => [c, ["perms", "prefs"].includes(c) ? JSON.stringify(p[c] || (c === "perms" ? [] : {})) : p[c] ?? null]));
          if (r) { idMap[p.id] = r.id; const k = Object.keys(row).filter(c => !(r.pw_hash && !p.pw_hash && ["pw_salt", "pw_hash", "status"].includes(c)));
            await T.q(`UPDATE people SET ${k.map((c, i) => `${c} = $${i + 2}`).join(", ")}, del = false WHERE id = $1`, [r.id, ...k.map(c => row[c])]); updated++; continue; }
          let u = p.username || nk(p.name).replace(/[^a-z ]/g, "").split(" ").filter(Boolean).join(".") || "user", i = 2; const base = u; while (await T.one("SELECT 1 FROM people WHERE username = $1", [u])) u = base + i++;
          const em = p.email && !(await T.one("SELECT 1 FROM people WHERE lower(email) = lower($1)", [p.email])) ? p.email : null;
          const ins = Object.assign({ id: p.id, username: u, email: em }, row), k = Object.keys(ins);
          await T.q(`INSERT INTO people (${k.join(", ")}) VALUES (${k.map((_, j) => "$" + (j + 1)).join(", ")})`, k.map(c => ins[c])); idMap[p.id] = p.id; added++;
        }
        const sMap = {};
        for (const st of b.students || []) {
          const pid = st.person_id ? (idMap[st.person_id] || ((await T.one("SELECT 1 FROM people WHERE id = $1", [st.person_id])) ? st.person_id : null)) : null;
          const cur = await T.one("SELECT id, person_id, info FROM students WHERE key = $1", [st.key]) || await T.one("SELECT id, person_id, info FROM students WHERE id = $1", [st.id]);
          if (cur) { sMap[st.id] = cur.id; await T.q("UPDATE students SET person_id = coalesce($2, person_id), name = $3, level = coalesce($4, level), school = coalesce($5, school), exam = coalesce($6, exam), info = $7, del = false WHERE id = $1",
              [cur.id, pid && !(await T.one("SELECT 1 FROM students WHERE person_id = $1 AND id <> $2", [pid, cur.id])) ? pid : null, st.name, st.level, st.school, st.exam, JSON.stringify(moveMerge(cur.info || {}, st.info || {}))]); }
          else { await T.q("INSERT INTO students (id, person_id, key, name, level, school, exam, info) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)", [st.id, pid, st.key, st.name, st.level, st.school, st.exam, JSON.stringify(st.info || {})]); sMap[st.id] = st.id; }
        }
        for (const g of b.guardians || []) {
          const pa = idMap[g.parent_id] || g.parent_id, su = sMap[g.student_id] || g.student_id;
          if (!(await T.one("SELECT 1 FROM people WHERE id = $1", [pa])) || !(await T.one("SELECT 1 FROM students WHERE id = $1", [su]))) continue;
          await T.q("INSERT INTO guardians (id, parent_id, student_id) VALUES ($1, $2, $3) ON CONFLICT (parent_id, student_id) DO UPDATE SET del = false", [g.id && !(await T.one("SELECT 1 FROM guardians WHERE id = $1", [g.id])) ? g.id : newId("gu"), pa, su]);
        }
      });
      Object.assign(out, { added, updated });
    } else if (b.part === "kv") {
      const k = String(b.key || ""); if (!MOVE_IN.concat(MOVE_WHOLE).includes(k)) return fail("That list doesn't move.");
      if (dir === "test-to-live" && !MOVE_TEACH.includes(k)) return fail("That list stays with the live Hub.");
      await writeKv(k, old => k === "lhq_settings" ? Object.assign(moveMerge(old || {}, b.value), { pilot: (old || {}).pilot }) : moveMerge(old, b.value));
      out.key = k;
    } else if (b.part === "docs") {
      if (dir !== "live-to-test") return fail("Documents stay with the live Hub.");
      const s = store(), D = (b.docs || []).filter(d => d && d.id).slice(0, 60), wrote = [];
      for (const d of D) { const cur = await s.get("doc/" + d.id, { type: "json" }); if (cur && (cur.savedAt || 0) >= (d.savedAt || 0)) continue; await s.setJSON("doc/" + d.id, d); wrote.push(d); }
      for (let j = 0; j < 6 && wrote.length; j++) {
        const { data: idx, etag } = await getIndex(); idx.docs = idx.docs || {}; const r = (idx.rev || 0) + 1;
        wrote.forEach(d => { idx.docs[d.id] = { type: d.type || "quote", number: d.number, savedAt: d.savedAt || Date.now(), by: d.updatedBy || "", r }; if (idx.gone) delete idx.gone[d.id]; });
        idx.rev = r; idx.at = Date.now(); if (!idx.epoch) idx.epoch = crypto.randomBytes(6).toString("hex");
        const w = await s.setJSON("index", idx, etag ? { onlyIfMatch: etag } : { onlyIfNew: true }); if (!(w && w.modified === false)) break;
      }
      out.docs = wrote.length;
    } else if (b.part === "done") {
      await act(me, "settings", "move.import", `Added a move file · ${dir === "live-to-test" ? "the pilot group, from the live Hub" : "the pilot, from the test site"} · ${b.summary || ""}`, "settings", "move");
    } else return fail("Which part?");
    return json(Object.assign({ ok: true }, out));
  }
  return fail("Unknown move action.");
}
async function demo(req, me) {
  if (!isPreview()) return fail("Demo data only works on a preview, never on the live site.", 403);
  if (!isDirector(me)) return fail("Only the Director can load demo data.", 403);
  if ((((await store().get("kv/lhq_settings", { type: "json" })) || {}).pilot)) return fail("The pilot is on: real people use this test site. Turn the pilot off in Settings › Demo data first.", 423);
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
  for (const [k, v] of Object.entries(b.kv || {})) if (KV_KEYS.includes(k) || k === "lhq_focus" || k === "lhq_plan") await s.setJSON("kv/" + k, v);
    else if (DEMO_NEW.includes(k)) await s.setJSON("kv/" + k, ids(v));   // students' focus rounds and blocks: endpoint-only, but demo data seeds them
  Object.values(docs).forEach(m => { m.r = now; });
  await s.setJSON("index", { rev: now, docs, at: now, epoch: crypto.randomBytes(6).toString("hex") });
  return json({ ok: true, docs: b.docs.length, people: list.map(pub) });
}
/* the Sandbox's data arrives in parts (500 people and a year of documents is too big for one request) */
async function sbxPost(req, me) {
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
async function reset(req, me) {
  if (!isPreview()) return fail("This only works on a preview, never on the live site.", 403);
  if (!isDirector(me)) return fail("Only the Director can empty the preview.", 403);
  if ((((await store().get("kv/lhq_settings", { type: "json" })) || {}).pilot)) return fail("The pilot is on: real people use this test site. Turn the pilot off in Settings › Demo data first.", 423);
  const list = await wipe(p => p.id === me.id);
  await store().setJSON("index", { rev: Date.now(), docs: {}, at: Date.now(), epoch: crypto.randomBytes(6).toString("hex") });
  return json({ ok: true, people: list.map(pub) });
}

/* Recently deleted: list (older than 30 days are removed for good) and restore */
async function trash(req, me) {
  if (!can(me, "restore")) return fail("You don't have permission to restore documents.", 403);
  const s = store(), all = await readAll("trash/"), keep = [];
  for (const d of all) {
    if (Date.now() - (d.deletedAt || 0) > TRASH_DAYS * 864e5) await s.delete("trash/" + d.id);
    else keep.push({ id: d.id, type: d.type || "quote", number: d.number, student: d.student || d.name || "", deletedBy: d.deletedBy || "", deletedAt: d.deletedAt || 0 });
  }
  keep.sort((a, b) => b.deletedAt - a.deletedAt);
  return json({ trash: keep });
}
async function restore(req, me) {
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

async function managePeople(req, me) {
  const b = await req.json().catch(() => ({}));
  if (dbMode()) {
    if (b.action === "mypin" || b.action === "pin") return fail("PINs are replaced by passwords. Use a setup code instead.", 410);
    if (["add", "code", "unlock", "outall", "email", "username", "off", "on", "students", "link"].includes(b.action)) {
      if (!staff(me)) return fail("Only LHQ admin can manage people.", 403);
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
    if (!/^(biz|students|student|tutors|teach|tstudent|money)$/.test(page)) return fail("Unknown page.");
    const ok = x => typeof x === "string" ? x.length <= 40 : x && typeof x === "object" && JSON.stringify(x).length <= 600;
    const chosen = Array.isArray(b.cards) ? b.cards.filter(ok).slice(0, 16) : null;
    const p = find(me.id); p.cards = Object.assign({}, p.cards || {}, { [page]: chosen });
    if (JSON.stringify(p.cards).length > 8000) return fail("Too many cards.");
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
      if (b.role) { if (!["admin", "tutor"].includes(b.role)) return fail("Unknown role."); if (b.role !== p.role) p.perms = b.role === "admin" ? ADMIN_DEFAULT.slice() : []; p.role = b.role; }
      if (Array.isArray(b.perms)) p.perms = p.role === "admin" ? b.perms.filter(x => PERMS.includes(x)) : [];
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
const nk = v => String(v || "").trim().toLowerCase().replace(/\s+/g, " ");
const isTutor = p => p && (p.role === "tutor" || p.tutor);
async function tutorData(me) {
  const mine = n => nk(n) === nk(me.name);
  const cards = (await readAll("doc/")).filter(d => d.type === "card" && (d.subjects || []).some(x => mine(x.tutor)))
    .map(c => ({ id: c.id, number: c.number, date: c.date, student: c.student, level: c.level, exam: c.exam, school: c.school, where: c.where,
      periodStart: c.periodStart, periodEnd: c.periodEnd, period: c.period, cardNote: c.cardNote, savedAt: c.savedAt, updatedAt: c.updatedAt || c.savedAt, createdAt: ((c.log || [])[0] || {}).at || c.savedAt, subjects: (c.subjects || []).filter(x => mine(x.tutor)) }));
  const keys = new Set(); cards.forEach(c => c.subjects.forEach(x => keys.add(nk(c.student) + "|" + nk(x.name))));
  const [logs, classes, reps] = await Promise.all(["lhq_logs", "lhq_classes", "lhq_treps"].map(k => store().get("kv/" + k, { type: "json" })));
  const entries = Object.values((logs && logs.e) || {}).filter(e => e && (keys.has(e.k) || mine(e.tutor)));
  const cls = Object.values(classes || {}).filter(c => c && !c.del && mine(c.tutor));
  const since = new Date(Date.now() - 100 * 864e5).toISOString().slice(0, 10);
  const reports = Object.values((reps && reps.e) || {}).filter(r => r && mine(r.tutor) && (r.d || "") >= since);
  return { cards, keys, entries, classes: cls, reports };
}
/* write one shared key safely when several tutors save at once, then tell staff devices it changed */
async function writeKv(k, change) {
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
function renamer(fromName, toName) {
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
async function renameAll(req, me) {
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
async function masterGet(req, me) {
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
/* ---------- Content (Mockup 24): assign, write, self-check, review ---------- */
async function contentLib() { await import("../../site/topics.js").catch(() => {}); await import("../../site/content.js"); return globalThis.CONTENT; }
const mayCoord = me => isDirector(me) || can(me, "content");
async function contentGet(me) {
  if (!(await gOn("content", me))) return NOT_ON();
  const C = await contentLib(), [kv, set, obj] = await Promise.all(["lhq_content", "lhq_settings", "lhq_obj"].map(k => store().get("kv/" + k, { type: "json" })));
  const P = (kv && kv.p) || {}, conf = C.conf(set || {});
  if (mayCoord(me) || can(me, "tutors")) return json({ p: P, conf, coord: mayCoord(me) });
  if (!isTutor(me)) return fail("This part is for tutors.", 403);
  const mine = Object.fromEntries(Object.entries(P).filter(([, x]) => x && !x.del && nk(x.tutor) === nk(me.name)));
  const O = {}; Object.values(mine).forEach(x => { const sub = String(x.syl || "").split("|")[1] || ""; O[x.id] = C.objOf(obj || {}, sub, x.tk); });
  return json({ p: mine, conf: Object.assign({}, conf, { board: undefined }), obj: O, board: conf.board ? Object.values(P).filter(x => x && !x.del).map(x => ({ tutor: x.tutor, st: x.st, due: x.due, sub: x.sub || [], tries: x.tries || 0, okAt: x.okAt || 0, stars: ((x.rev || []).slice(-1)[0] || {}).stars || 0 })) : null });
}
async function contentPost(req, me) {
  if (!(await gOn("content", me))) return NOT_ON();
  const b = await req.json().catch(() => ({})), now = Date.now(), C = await contentLib(), txt = (v, n = 300) => String(v || "").trim().slice(0, n), dd = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? String(v) : "";
  const kv = (await store().get("kv/lhq_content", { type: "json" })) || {}, P = kv.p || {}, x = P[String(b.id || "")];
  const put = async (fn) => writeKv("lhq_content", old => { const o = Object.assign({ p: {} }, old); o.p = Object.assign({}, o.p); fn(o.p); return o; });
  const coordIds = async () => [...new Set((await idsOfStaff("content")).concat(await idsOfStaff("director")))];
  if (b.action === "assign") {
    if (!mayCoord(me)) return fail("Only the Content Coordinator assigns content.", 403);
    const tutor = txt(b.tutor, 80), syl = txt(b.syl, 120), due = dd(b.due), tks = (Array.isArray(b.tks) ? b.tks : []).slice(0, 80).map(t => txt(t, 120)).filter(Boolean), types = (Array.isArray(b.types) ? b.types : []).slice(0, 12).map(t => txt(t, 20));
    if (!tutor || !syl || !due || !tks.length || !types.length) return fail("Choose the tutor, class, topics, types and due date.");
    const have = new Set(Object.values(P).filter(p => p && !p.del).map(p => p.syl + "|" + nk(p.tk) + "|" + p.type)), add = [];
    tks.forEach(tk => types.forEach(ty => { if (have.has(syl + "|" + nk(tk) + "|" + ty)) return; const id = "c" + crypto.randomBytes(5).toString("hex"); add.push({ id, syl, tk, type: ty, tutor, due, st: "assigned", tries: 0, sub: [], rev: [], by: me.name, at: now }); }));
    if (add.length) { await put(p => add.forEach(y => { p[y.id] = y; })); const ids = await idsOfTutor(tutor); if (ids.length) await pushSafe(ids, "change", { title: `New content to write · ${add.length}`, body: `${syl.split("|")[1] || syl} · due ${due}`, url: "/#teach/content" }); }
    await act(me, "teaching", "content.assign", `Assigned ${add.length} content piece${add.length === 1 ? "" : "s"} to ${tutor} · ${syl} · due ${due}`, "people", tutor);
    return json({ ok: true, n: add.length, skipped: tks.length * types.length - add.length });
  }
  if (!x || x.del) return fail("That piece isn't there any more.", 404);
  const mine = nk(x.tutor) === nk(me.name);
  if (b.action === "start" || b.action === "submit") {
    if (!mine) return fail("Only the tutor writing it can do that.", 403);
    if (b.action === "start") { await put(p => { p[x.id] = Object.assign({}, p[x.id], { st: p[x.id].st === "assigned" ? "started" : p[x.id].st }); }); return json({ ok: true }); }
    const link = txt(b.link, 400); if (!/^https?:\/\//.test(link)) return fail("Add the Google Drive link.");
    const self = { o: (Array.isArray(b.self?.o) ? b.self.o : []).slice(0, 40).map(Boolean), c: Object.fromEntries(Object.entries(b.self?.c || {}).slice(0, 40).map(([k, v]) => [txt(k, 10), !!v])) };
    await put(p => { const y = p[x.id]; p[x.id] = Object.assign({}, y, { st: "submitted", link, note: txt(b.note, 600), self, tries: (y.tries || 0) + 1, sub: (y.sub || []).concat([now]) }); });
    const ids = await coordIds(); if (ids.length) await pushSafe(ids, "change", { title: `${me.name} · content to review`, body: `${x.tk} · ${x.type}${(x.tries || 0) ? " (resubmitted)" : ""}`, url: "/#content/piece/" + x.id });
    await act(me, "teaching", "content.submit", `${me.name} submitted ${x.tk} · ${x.type}`, "people", me.name);
    return json({ ok: true });
  }
  if (!mayCoord(me)) return fail("Only the Content Coordinator does that.", 403);
  if (b.action === "review") {
    if (x.st !== "submitted") return fail("It hasn't been submitted.");
    const r = { at: now, by: me.name, o: (Array.isArray(b.o) ? b.o : []).slice(0, 40).map(v => ["y", "p", "n"].includes(v) ? v : ""), c: Object.fromEntries(Object.entries(b.c || {}).slice(0, 40).map(([k, v]) => [txt(k, 10), !!v])),
      stars: Math.max(1, Math.min(5, Math.round(+b.stars || 0))) || 0, ticks: (Array.isArray(b.ticks) ? b.ticks : []).slice(0, 10).map(t => txt(t, 30)), fb: txt(b.fb, 1200), ok: !!b.ok };
    if (!r.stars) return fail("Give it a rating.");
    if (!r.ok && !r.fb) return fail("Say what needs to change.");
    await put(p => { const y = p[x.id]; p[x.id] = Object.assign({}, y, { st: r.ok ? "approved" : "changes", rev: (y.rev || []).concat([r]), okAt: r.ok ? now : 0 }); });
    const ids = await idsOfTutor(x.tutor); if (ids.length) await pushSafe(ids, "change", { title: r.ok ? `Approved · ${x.tk}` : `Changes needed · ${x.tk}`, body: `From ${me.name} · ${"★".repeat(r.stars)}${r.ticks.length ? " · " + r.ticks.join(", ") : ""}`, url: "/#teach/content/" + x.id });
    await act(me, "teaching", "content.review", `${r.ok ? "Approved" : "Asked for changes on"} ${x.tutor}'s ${x.tk} · ${x.type} (${r.stars}★)`, "people", x.tutor);
    return json({ ok: true });
  }
  if (b.action === "due") { const due = dd(b.due); if (!due) return fail("Which date?"); await put(p => { p[x.id] = Object.assign({}, p[x.id], { due }); }); return json({ ok: true }); }
  if (b.action === "remove") { await put(p => { p[x.id] = Object.assign({}, p[x.id], { del: now, delBy: me.name }); }); return json({ ok: true }); }
  if (b.action === "remind") { const ids = await idsOfTutor(x.tutor); if (ids.length) await pushSafe(ids, "change", { title: `Reminder · ${x.tk}`, body: `${x.type} · due ${x.due}`, url: "/#teach/content/" + x.id }); return json({ ok: true, told: ids.length }); }
  return fail("Unknown action.");
}
/* ---------- The Director's Team page (Mockup 26): key staff, their Today, duties checked by the Hub, figures ---------- */
async function teamData(me, a0, b0) {
  await import("../../site/team.js"); const TD = globalThis.TEAMD, t = mwToday(), now = Date.now();
  const [set, bal, reqs, mus, pay, cont, enq, areps, jobs, cal, intk, cmps, kpiS] = await Promise.all(["lhq_settings", "lhq_bal", "lhq_reqs", "lhq_makeups", "lhq_pay", "lhq_content", "lhq_enq", "lhq_areps", "lhq_jobs", "lhq_cal", "lhq_intake", "lhq_cmp", "lhq_kpi"].map(k => store().get("kv/" + k, { type: "json" })));
  const docs = (await readAll("doc/")).filter(d => d && !d.del), P = (await getPeople()).filter(p => p && p.active !== false && p.role === "admin");
  const J = Object.values(((jobs || {}).items) || {}).filter(j => j && !j.del), C = Object.values(((cal || {}).items) || {}).filter(Boolean), AR = Object.values(areps || {}).filter(Boolean), E = Object.values(enq || {}).filter(x => x && !x.del && x.stage);
  const mins = v => { const m = /^(\d{1,2}):(\d{2})/.exec(String(v || "")); return m ? +m[1] * 60 + +m[2] : 17 * 60; }, nowMin = (() => { const d = new Date(now + TZ_MS); return d.getUTCHours() * 60 + d.getUTCMinutes(); })();
  const dow = d => new Date(d + "T12:00:00Z").getUTCDay(), mon = addDaysIso(t, -((dow(t) + 6) % 7)), WD = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const daysIn = (a, b) => { const L = []; for (let d = a; d <= b; d = addDaysIso(d, 1)) L.push(d); return L; };
  const daily = (has, v) => { const wk = daysIn(mon, addDaysIso(mon, 6)).map((d, i) => ({ l: WD[i], st: dow(d) === 0 ? "no" : d > t ? "no" : has(d) ? "ok" : d === t ? (nowMin < mins(v) ? "wait" : "bad") : "bad" })); return wk; };
  const fmtMk = n => "MWK " + (n >= 1e6 ? (n / 1e6).toFixed(1) + "m" : n >= 1e3 ? Math.round(n / 1e3) + "k" : Math.round(n));
  const range = daysIn(a0 || t, b0 || t);
  /* Settings › Who does what: a job given to the Tuition Coordinator takes its duty with it (make-ups, renewals) */
  let hasTC = false; for (const p of P) if ((p.perms || []).includes("tcoord") && await gOn("tcoord", p)) hasTC = true; const owner = j => hasTC ? (((set || {}).who || {})[j] || "tc") : "admin", MOVED = { mku: "mu", ren: "renew" };
  return P.map(p => {
    const role = TD.roleOf(p), duties = [], figs = [], give = [];
    const L = (role === "admin" ? TD.conf(set || {}, "admin").filter(d => !(MOVED[d.id] && owner(MOVED[d.id]) === "tc")) : role === "tc" ? TD.conf(set || {}, "tc").concat(TD.conf(set || {}, "admin").filter(d => MOVED[d.id] && owner(MOVED[d.id]) === "tc")) : TD.conf(set || {}, role)).filter(d => d.on);
    const lv = C.find(x => x.by === p.id && x.kind === "leave" && x.d <= t && (x.d2 || x.d) >= t && !(x.leave && x.leave.st === "no"));
    const myJ = J.filter(j => j.to === p.id && jobDue(j, t)), today = { n: myJ.length, done: myJ.filter(j => jobDone(j, t)).length, late: myJ.filter(j => !j.rep && j.d < t && !j.doneD).length };
    const counts = { ok: 0, miss: 0 }, put = (d, st, sub, wk, rule, okN, missN) => duties.push({ id: d.id, n: d.n, st, sub, wk, rule, ok: okN != null ? okN : st === "ok" ? 1 : 0, miss: missN != null ? missN : st === "bad" ? 1 : 0 });
    for (const d of L) {
      if (d.id === "bal") { const has = x => Object.keys(((bal || {}).d || {})[x] || {}).length > 0, wk = daily(has, d.v), st = wk.find(x => x.l === WD[(dow(t) + 6) % 7]).st, y = addDaysIso(t, -1), ym = dow(y) !== 0 && !has(y);
        const R = range.filter(x => dow(x) !== 0 && x <= t); put(d, st, `due ${d.v}${ym ? " · missed yesterday too" : ""}`, wk, `by ${d.v}`, R.filter(has).length, R.filter(x => !has(x) && (x < t || nowMin >= mins(d.v))).length); }
      if (d.id === "reqs") { const R = Object.values(reqs || {}).filter(x => x && x.s === "approved"), late = R.filter(x => now - (x.at || now) > (+d.v || 2) * 864e5); put(d, late.length ? "bad" : "ok", late.length ? `${late.length} approved over ${d.v} days ago` : `${R.length} waiting · none late`, null, `within ${d.v} days`); }
      if (d.id === "slips") { const m = t.slice(0, 7), S = Object.entries((pay || {}).slips || {}).filter(([k, v]) => k.endsWith("|" + m) && v && v.st), due = +t.slice(8) >= (+d.v || 28); put(d, S.length ? "ok" : due ? "bad" : "wait", `${S.length} prepared · due the ${d.v}th`, null, `by the ${d.v}th`); }
      if (d.id === "mku") { const R = Object.values(mus || {}).filter(x => x && (!x.status || x.status === "asked")), late = R.filter(x => now - (x.at || now) > (+d.v || 2) * 864e5); put(d, late.length ? "bad" : "ok", late.length ? `${late.length} waiting over ${d.v} days` : `${R.length} to confirm · none late`, null, `within ${d.v} days`); }
      if (d.id === "arep") { const has = x => AR.some(r => r.by === p.id && r.d === x && !r.bdo), wk = daily(has, d.v), st = wk.find(x => x.l === WD[(dow(t) + 6) % 7]).st; const R = range.filter(x => dow(x) !== 0 && x <= t);
        put(d, st, st === "ok" ? "sent today" : `due ${d.v}`, wk, `by ${d.v}`, R.filter(has).length, R.filter(x => !has(x) && (x < t || nowMin >= mins(d.v))).length); }
      if (d.id === "ren") { const soon = docs.filter(c => c.type === "card" && c.periodEnd >= t && c.periodEnd <= addDaysIso(t, +d.v || 7) && (!c.tt || c.tt === "term"));
        const chased = c => docs.some(q => (q.type === "quote" || q.type === "invoice") && nk(q.student || q.name) === nk(c.student) && (q.date || "") >= addDaysIso(c.periodEnd, -30) && q.id !== c.id && (q.date || "") > (c.periodStart || ""));
        const not = soon.filter(c => !chased(c)); put(d, not.length ? "bad" : "ok", not.length ? `${not.length} ending without a quote` : `${soon.length} ending · all quoted`, null, `${d.v} days before`); if (lv) not.forEach(c => give.push(`Renewal quote: ${c.student}`)); }
      if (d.id === "fu") { const late = E.filter(x => !["enrolled", "lost"].includes(x.stage) && ((x.follow && x.follow < addDaysIso(t, -(+d.v || 0))) || (!x.follow && x.stage === "new" && x.d && x.d <= addDaysIso(t, -3)))), dueT = E.filter(x => !["enrolled", "lost"].includes(x.stage) && x.follow === t);
        put(d, late.length ? "bad" : "ok", late.length ? `${late.length} late${dueT.length ? " · " + dueT.length + " due today" : ""}` : `${dueT.length} due today`, null, "on time"); if (lv) late.concat(dueT).forEach(x => give.push(`Follow up: ${x.who || "enquiry"}`)); }
      if (d.id === "wrep") { const sent = AR.some(r => r.by === p.id && r.bdo && r.d >= mon && r.d <= addDaysIso(mon, 6)), dl = dow(t) === 5 ? nowMin >= mins(d.v) : [6, 0].includes(dow(t));
        put(d, sent ? "ok" : dl ? "bad" : "wait", sent ? "sent this week" : `due Friday ${d.v}`, null, `by Friday ${d.v}`); }
      if (d.id === "rev") { const R = Object.values(((cont || {}).p) || {}).filter(x => x && !x.del && x.st === "submitted"), old = R.map(x => (now - ((x.sub || []).slice(-1)[0] || now)) / 864e5), late = old.filter(x => x > (+d.v || 3)).length;
        put(d, late ? "bad" : "ok", R.length ? `${R.length} waiting · oldest ${Math.floor(Math.max(...old))} days` : "none waiting", null, `within ${d.v} days`); }
      if (d.id === "plc") { const I = Object.values(((intk || {}).items) || {}).filter(x => x && !x.del && x.st === "approve"), late = I.filter(x => x.place && now - (x.place.at || now) > (+d.v || 2) * 864e5); put(d, late.length ? "bad" : "ok", late.length ? `${late.length} waiting over ${d.v} days` : `${I.length} to approve · none late`, null, `within ${d.v} days`); }
      if (d.id === "cmp") { const R = Object.values(cmps || {}).filter(x => x && x.state !== "closed" && !x.repAt), late = R.filter(x => now - (x.at || now) > (+d.v || 2) * 864e5); put(d, late.length ? "bad" : "ok", late.length ? `${late.length} without a reply over ${d.v} days` : `${R.length} open · none late`, null, `within ${d.v} days`); }
      if (d.id === "obs") { const tm = t.slice(0, 4) + "-" + (+t.slice(5, 7) <= 4 ? "01" : +t.slice(5, 7) <= 8 ? "05" : "09") + "-01", O = Object.values(((kpiS || {}).obs) || {}).filter(o => o && o.d >= tm), tutN = new Set(docs.filter(c => c.type === "card" && c.periodEnd >= t).flatMap(c => (c.subjects || []).map(x => nk(x.tutor)).filter(Boolean))), seen = new Set(O.map(o => nk(o.tutor)));
        const left = [...tutN].filter(x => !seen.has(x)).length; put(d, left ? "wait" : "ok", `${tutN.size - left} of ${tutN.size} tutors observed this term`, null, `${d.v} a term`); }
      if (d.id === "asg") { const nm = new Date(Date.UTC(+t.slice(0, 4), +t.slice(5, 7), 1)).toISOString().slice(0, 7), has = Object.values(((cont || {}).p) || {}).some(x => x && !x.del && String(x.due || "").startsWith(nm)), dl = +t.slice(8) >= (+d.v || 25);
        put(d, has ? "ok" : dl ? "bad" : "wait", has ? "done" : `due the ${d.v}th`, null, `by the ${d.v}th`); }
    }
    /* figures for the role */
    const sumT = (ty, F) => docs.filter(x => x.type === ty && F(x)), amt = x => +x.amount || +x.paid || +x.total || 0;
    if (role === "acct") { const rin = sumT("receipt", x => x.date === t).reduce((s, x) => s + amt(x), 0); figs.push({ l: "In today", v: fmtMk(rin) }, { l: "Requisitions open", v: String(Object.values(reqs || {}).filter(x => x && ["priced", "approved", "asked"].includes(x.s)).length) }, { l: "Balances today", v: Object.keys(((bal || {}).d || {})[t] || {}).length ? "entered" : "not yet", bad: !Object.keys(((bal || {}).d || {})[t] || {}).length }); }
    if (role === "admin") figs.push({ l: "Quotes today", v: String(sumT("quote", x => x.date === t).length) }, { l: "Make-ups to confirm", v: String(Object.values(mus || {}).filter(x => x && (!x.status || x.status === "asked")).length) }, { l: "Cards ending this week", v: String(docs.filter(c => c.type === "card" && c.periodEnd >= t && c.periodEnd <= addDaysIso(t, 7)).length) });
    if (role === "bdo") { const wk = E.filter(x => (x.d || "") >= mon), fu = E.filter(x => !["enrolled", "lost"].includes(x.stage) && x.follow && x.follow <= t); figs.push({ l: "Enquiries", v: String(wk.length) }, { l: "Enrolled", v: String(E.filter(x => x.stage === "enrolled" && (x.d || "").slice(0, 7) === t.slice(0, 7)).length) }, { l: "Follow-ups", v: String(fu.length), bad: fu.length > 0 }); }
    if (role === "tc") { const I = Object.values(((intk || {}).items) || {}).filter(x => x && !x.del && x.st !== "done"); figs.push({ l: "Intake", v: String(I.length) }, { l: "Plans to approve", v: String(I.filter(x => x.st === "approve").length) }, { l: "Complaints open", v: String(Object.values(cmps || {}).filter(x => x && x.state !== "closed").length), bad: Object.values(cmps || {}).some(x => x && x.state === "new") }); }
    if (role === "content") { const V = Object.values(((cont || {}).p) || {}).filter(x => x && !x.del); figs.push({ l: "To review", v: String(V.filter(x => x.st === "submitted").length) }, { l: "Overdue", v: String(V.filter(x => !["approved", "submitted"].includes(x.st) && x.due < t).length) }, { l: "Open", v: String(V.filter(x => x.st !== "approved").length) }); }
    const jobsL = myJ.map(j => ({ what: j.what, from: j.by === p.id ? "theirs" : "from " + (j.byN || "LHQ"), done: jobDone(j, t), late: !j.rep && j.d < t && !j.doneD }));
    const days = range.map(d => { const L2 = J.filter(j => j.to === p.id && jobDue(j, d)); return { d, n: L2.length, done: L2.filter(j => jobDone(j, d)).length, late: L2.filter(j => !j.rep && j.d < d && !(j.doneD && j.doneD <= d)).length, rep: AR.some(r => r.by === p.id && r.d === d) }; });
    return { id: p.id, name: p.name, sex: p.sex || "", role, seen: p.seen || 0, away: lv ? `on leave until ${lv.d2 || lv.d}` : "", today, duties, figs, give: lv ? give.slice(0, 20) : [], jobs: jobsL, days };
  });
}
async function teamGet(req, me) {
  if (!isDirector(me)) return fail("The Team page is for the Director.", 403);
  const u = new URL(req.url), rep = u.searchParams.get("rep"), t = mwToday();
  if (!rep) return json({ people: await teamData(me) });
  const per = u.searchParams.get("per"), dd = v => /^\d{4}-\d{2}-\d{2}$/.test(v || "") ? v : "";
  const a = per === "today" ? t : per === "week" ? addDaysIso(t, -((new Date(t + "T12:00:00Z").getUTCDay() + 6) % 7)) : per === "month" ? t.slice(0, 8) + "01" : dd(u.searchParams.get("a")) || t, b = per === "dates" ? (dd(u.searchParams.get("b")) || t) : t;
  if (b < a || (Date.parse(b) - Date.parse(a)) / 864e5 > 370) return fail("Choose dates up to a year apart.");
  const L = (await teamData(me, a, b)).filter(p => rep === "all" || p.id === rep);
  return json({ a, b, people: L });
}
async function teamPost(req, me) {
  if (!isDirector(me)) return fail("The Team page is for the Director.", 403);
  const b = await req.json().catch(() => ({}));
  if (b.action === "remind") { const p = (await teamData(me)).find(x => x.id === b.id); if (!p) return fail("Not found.", 404);
    const miss = p.duties.filter(d => d.st === "bad").map(d => d.n); await pushSafe([p.id], "change", { title: "From the Director · duties", body: miss.length ? miss.join(" · ") : "Please check your Today list", url: "/#home" }); return json({ ok: true, told: 1 }); }
  return fail("Unknown action.");
}
/* ---------- Marathon (Mockup 29): the public booking page and the tutors' and families' sessions ---------- */
async function maraLib() { await import("../../site/topics.js").catch(() => {}); await import("../../site/marathon.js"); return globalThis.MARA; }
async function maraOpen() { const G = await gate(); return G.stage("mara") !== "off"; }
/* public: the published runs (one a month), or one run's sessions per mode with places left (no names of who's booked).
   Mockup 32c: in person and online have their own topics; weekends not published yet are listed but empty. */
async function mpubGet(req) {
  if (!(await maraOpen())) return fail("Marathon bookings aren't open.", 404);
  const M = await maraLib(), id = new URL(req.url).searchParams.get("run") || "", [kv, bk, chg, set] = await Promise.all(["lhq_mara", "lhq_mbk", "lhq_mchg", "lhq_settings"].map(k => store().get("kv/" + k, { type: "json" })));
  const R = Object.values(((kv || {}).runs) || {}).filter(r => r && !r.del && r.st === "pub" && (r.sats || []).length && M.addD(r.sats[r.sats.length - 1], 1) >= mwToday()).sort((a, b) => a.sats[0].localeCompare(b.sats[0]));
  const runs = R.map(r => ({ id: r.id, name: r.name, lv: r.lv, from: r.sats[0], to: M.addD(r.sats[r.sats.length - 1], 1), subs: (r.subs || []).map(x => x.sub) }));
  if (!id) return json({ runs });
  const r = R.find(x => x.id === id); if (!r) return fail("That Marathon isn't open for booking.", 404);
  const docs = (await readAll("doc/")).filter(d => d && !d.del), P = M.places(r, Object.values(bk || {}), docs), A = await addrMap(), t = mwToday(), pw = new Set(M.pubW(r));
  const pend = {}; Object.values(chg || {}).filter(c => c && c.run === r.id && c.st === "sent").forEach(c => { pend[c.from] = { to: c.toS, by: M.replyBy(c.d, set) }; });
  const pam = (sub, ch, tk) => (r.pams || []).find(p => nk(p.sub) === nk(sub) && ((ch && nk(p.ch) === nk(ch)) || (p.tks || []).some(x => nk(x) === nk(tk))));
  const ses = M.slots(r).filter(x => x.topic && x.d >= t && pw.has(M.satOf(x.d))).map(x => {
    const pt = M.partOf(kv, r.lv, x.sub, x.topic), ok = pt && pt.st === "ok", ch = (pt && pt.ch) || M.chapterOf(r, x.sub, x.topic) || "", pm = pam(x.sub, ch, x.topic);
    return { id: x.id, k: x.k, mode: x.mode, d: x.d, s: x.s, e: x.e, sub: x.sub, topic: x.topic, tutor: formalise(x.tutor, A, "t"), left: Math.max(0, M.capOf(r, x.mode) - ((P[x.id] || {}).paid || []).length),
      info: { title: ok ? pt.title || "" : "", ch, obj: ok ? pt.obj || [] : [], syl: pt ? pt.syl || [] : [], know: ok ? pt.know || "" : "", bring: ok ? pt.bring || "" : "", pam: pm ? pm.id : "", pages: ok ? pt.pages || "" : "" }, chg: pend[x.id] || null };
  });
  return json({ runs, run: { id: r.id, name: r.name, lv: r.lv, sats: r.sats, pub: r.sats.filter(d => pw.has(d)), price: r.price || M.DEF.price, len: r.len, subs: (r.subs || []).map(x => x.sub),
    pams: (r.pams || []).map(x => ({ id: x.id, name: x.name, kind: x.kind, sub: x.sub, ch: x.ch, tks: x.tks || [], price: +x.price || M.DEF.pamPrice })) }, ses });
}
/* public: a booking makes an invoice straight away; paying holds the places. One session per time slot (all subjects run at once).
   A pamphlet the student already bought isn't charged again. "Ask LHQ to pick for me" goes to whoever owns intake. */
async function mpubPost(req, ip) {
  if (!(await maraOpen())) return fail("Marathon bookings aren't open.", 404);
  const M = await maraLib(), b = await req.json().catch(() => ({})), txt = (v, n = 120) => String(v || "").trim().slice(0, n), now = Date.now();
  if (!["book", "ask"].includes(b.action)) return fail("Unknown action.");
  const rl = (await store().get("kv/lhq_mrl", { type: "json" })) || {}, ipk = crypto.createHash("sha256").update(String(ip || "?")).digest("hex").slice(0, 16), recent = (rl[ipk] || []).filter(x => now - x < 3600e3);
  if (recent.length >= 6) return fail("Too many requests from here in the last hour. Please call LHQ on +265 992 525 250.", 429);
  const kv = (await store().get("kv/lhq_mara", { type: "json" })) || {}, r = (kv.runs || {})[txt(b.run, 40)];
  if (!r || r.del || r.st !== "pub") return fail("That Marathon isn't open for booking.", 404);
  if (b.action === "ask") {
    const name = txt(b.name, 80), phone = txt(b.phone, 40); if (!name || phone.replace(/\D/g, "").length < 7) return fail("Add your name and a phone number.");
    const id = "ma" + crypto.randomBytes(5).toString("hex");
    await writeKv("lhq_mask", old => Object.assign({}, old, { [id]: { id, run: r.id, name, phone, sub: txt(b.sub, 60), chs: (Array.isArray(b.chs) ? b.chs : []).slice(0, 20).map(x => txt(x, 80)), modes: (Array.isArray(b.modes) ? b.modes : []).filter(m => ["ip", "on"].includes(m)), at: now, st: "new" } }));
    await writeKv("lhq_mrl", old => Object.assign({}, old, { [ipk]: recent.concat([now]) }));
    const ids = await jobIds("intake"); if (ids.length) await pushSafe(ids, "change", { title: `Marathon · pick for ${name}`, body: `${txt(b.sub, 60)}${(b.chs || []).length ? " · " + b.chs.slice(0, 3).join(", ") : ""} · ${phone}`, url: "/#mara/" + r.id + "/asks" });
    return json({ ok: true, text: "Thank you. LHQ will pick sessions for you and send a link to pay, usually the same day." });
  }
  const student = txt(b.student, 80), phone = txt(b.phone, 40), email = txt(b.email, 120), par = { name: txt(b.par?.name, 80), phone: txt(b.par?.phone, 40), email: txt(b.par?.email, 120) };
  if (student.split(/\s+/).length < 2) return fail("Write the student's first name and surname.");
  if (!phone && !par.phone) return fail("Add a phone number for the student or the parent.");
  const pw = new Set(M.pubW(r)), S = new Map(M.slots(r).filter(x => x.topic && x.d >= mwToday() && pw.has(M.satOf(x.d))).map(x => [x.id, x]));
  const items = (Array.isArray(b.items) ? b.items : []).slice(0, 80).map(i => ({ k: txt(i.k, 80), mode: i.mode === "on" ? "on" : "ip" })).filter(i => S.has(i.k + "|" + i.mode));
  const seen = new Set(), slot = new Set(), its = [];
  for (const i of items) { const x = S.get(i.k + "|" + i.mode), ts = x.d + " " + x.s; if (seen.has(x.id)) continue; if (slot.has(ts)) return fail(`Two sessions at the same time (${x.d} ${x.s}). Choose one.`); seen.add(x.id); slot.add(ts); its.push(i); }
  const prev = new Set(Object.values((await store().get("kv/lhq_mbk", { type: "json" })) || {}).filter(x => x && !x.del && nk(x.student) === nk(student)).flatMap(x => (x.pams || []).map(id => { const rr = (kv.runs || {})[x.run]; const pp = rr && (rr.pams || []).find(y => y.id === id); return pp ? nk(pp.sub + "|" + pp.ch + "|" + pp.kind) : id; })));
  const pams = (Array.isArray(b.pams) ? b.pams : []).slice(0, 20).map(x => txt(x, 40)).filter(id => { const p = (r.pams || []).find(y => y.id === id); return p && !prev.has(nk(p.sub + "|" + p.ch + "|" + p.kind)); });
  if (!its.length && !pams.length) return fail("Pick at least one session.");
  const docs = (await readAll("doc/")).filter(d => d && !d.del), max = docs.filter(d => d.type === "invoice").reduce((m, d) => Math.max(m, +(String(d.number || "").match(/(\d+)$/) || [0, 0])[1] || 0), 0);
  const d0 = mwToday(), fmt = d => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  const lines = its.sort((a, c) => a.k.localeCompare(c.k)).map(i => { const x = S.get(i.k + "|" + i.mode); return { desc: `Marathon · ${x.sub} · ${x.topic} · ${fmt(x.d)} ${x.s} · ${M.MODE[i.mode]}`, days: "", sessions: "1", cost: String(M.priceOf(r, i.mode)), prog: "Marathon" }; })
    .concat(pams.map(id => { const p = r.pams.find(y => y.id === id); return { desc: `Pamphlet · ${p.name} · ${p.sub} · Chapter: ${p.ch}`, days: "", sessions: "1", cost: String(+p.price || M.DEF.pamPrice), prog: "Marathon" }; }));
  const inv = { id: "d" + crypto.randomBytes(8).toString("hex"), type: "invoice", number: "INV-" + String(max + 1).padStart(4, "0"), date: d0, dueDate: d0, name: par.name || student, student, level: r.lv || "IGCSE", school: txt(b.school, 80),
    phone: par.phone || phone, email: par.email || email, forWhat: r.name, items: lines, discType: "pct", discValue: "", method: "Bank transfer", plan: "Marathon", tt: "mara", maraRun: r.id };
  const sys = { id: "web", name: "Marathon booking page", role: "director", perms: [] };
  const w = await writeDocs(sys, [{ doc: inv }]); if (w && w.error) return fail("Couldn't make the invoice. Please try again.", 409);
  const num = ((w && w.saved && w.saved[0]) || {}).number || inv.number, id = "b" + crypto.randomBytes(6).toString("hex");
  await writeKv("lhq_mbk", old => Object.assign({}, old, { [id]: { id, run: r.id, student, yr: txt(b.yr, 20), school: txt(b.school, 80), phone, email, par, items: its, pams, inv: num, invId: inv.id, at: now, ipk, via: txt(b.via, 40) } }));
  await writeKv("lhq_mrl", old => Object.assign({}, old, { [ipk]: recent.concat([now]) }));
  if (b.via) await writeKv("lhq_mask", old => { const o = Object.assign({}, old); if (o[b.via]) o[b.via] = Object.assign({}, o[b.via], { st: "booked", inv: num }); return o; });
  const tot = lines.reduce((x, l) => x + +l.cost, 0), ids = [...new Set((await idsOfStaff("students")).concat(await idsOfStaff("director")))];
  if (ids.length) await pushSafe(ids, "change", { title: `Marathon booking · ${student}`, body: `${its.length} session${its.length === 1 ? "" : "s"}${pams.length ? " + " + pams.length + " pamphlet" + (pams.length === 1 ? "" : "s") : ""} · MWK ${tot.toLocaleString("en-US")} · ${num}`, url: "/#mara/" + r.id + "/book" });
  return json({ ok: true, inv: num, total: tot, items: its.length, pams: pams.length, skipped: (b.pams || []).length - pams.length, pay: "Pay by bank, Airtel Money or at the centre, quoting " + num + ". Your places are held once it's paid." });
}
/* a tutor's or a family's Marathon sessions (held ones only for families) */
async function maraFor(name, as) {
  const M = await maraLib(), [kv, bk] = await Promise.all(["lhq_mara", "lhq_mbk"].map(k => store().get("kv/" + k, { type: "json" }))), out = [], t = addDaysIso(mwToday(), -1);
  const runs = Object.values(((kv || {}).runs) || {}).filter(r => r && !r.del && r.st === "pub"); if (!runs.length) return out;
  const docs = as === "family" ? (await readAll("doc/")).filter(d => d && !d.del) : [];
  for (const r of runs) {
    const S = new Map(M.sessions(r).map(x => [x.k, x]));
    if (as === "tutor") { const P = M.places(r, Object.values(bk || {}), (await readAll("doc/")).filter(d => d && !d.del)); S.forEach(x => ["ip", "on"].forEach(m => { if (nk(m === "ip" ? x.tip : x.ton) === nk(name) && x.d >= t && x.top[m]) out.push({ id: x.k + "|" + m, k: x.k, d: x.d, s: x.s, e: x.e, sub: x.sub, topic: x.top[m], mode: m, run: r.id, n: ((P[x.k + "|" + m] || {}).paid || []).length, rname: r.name, link: (r.links || {})[x.d + "|" + nk(x.sub)] || "" }); })); }
    else Object.values(bk || {}).filter(b => b && b.run === r.id && nk(b.student) === nk(name)).forEach(b => { const H = M.held(r, b, docs); (b.items || []).forEach(i => { const x = S.get(i.k); if (x && x.d >= t && x.top[i.mode]) out.push({ id: i.k + "|" + i.mode, k: i.k, d: x.d, s: x.s, e: x.e, sub: x.sub, topic: x.top[i.mode], mode: i.mode, bk: b.id, paid: H.has(i.k + "|" + i.mode), inv: b.inv, run: r.id, rname: r.name, link: H.has(i.k + "|" + i.mode) && i.mode === "on" ? (r.links || {})[x.d + "|" + nk(x.sub)] || "" : "" }); }); });
  }
  return out.sort((a, b) => (a.d + a.s).localeCompare(b.d + b.s));
}
/* ---------- Marathon, more than learning (Mockups 32, 32d): logs, day reports, reviews, swaps and changes to a live schedule ---------- */
async function mara2Lib() { const M = await maraLib(); await import("../../site/mara2.js"); return { M, K: globalThis.MARAK }; }
const famIdsOf = async st => [...new Set((await peopleWhere(p => (p.role === "student" && nk(p.name) === nk(st)) || (p.role === "parent" && (p.children || []).some(c => nk(c) === nk(st))))).map(p => p.id).concat(await idsOfFamily(nk(st))))];
const kidsOf = me => me.role === "student" ? [me.name] : (me.children || []);
const mwNow = () => { const d = new Date(Date.now() + TZ_MS); return d.toISOString().slice(0, 16); };
async function maraState() { const [kv, bk, lg, chg, set] = await Promise.all(["lhq_mara", "lhq_mbk", "lhq_mlog", "lhq_mchg", "lhq_settings"].map(k => store().get("kv/" + k, { type: "json" }))); return { kv: kv || {}, bk: bk || {}, lg: lg || {}, chg: chg || {}, set: set || {} }; }
/* a change past its reply deadline: kept if anyone said no, otherwise it's applied */
async function maraSettle(ST, M) {
  const now = mwNow(), due = Object.values(ST.chg).filter(c => c && c.st === "sent" && M.replyBy(c.d, ST.set) <= now);
  for (const c of due) await maraResolve(c.id, M, ST);
}
async function maraResolve(id, M, ST0) {
  const ST = ST0 || await maraState(), c = ST.chg[id]; if (!c || c.st !== "sent") return;
  const conf = M.chgConf(ST.set), R = c.rep || {}, no = (c.who || []).filter(w => ["no", "keep"].includes(R[w.bk]) || (!conf.silent && !R[w.bk] && !(c.clash || []).includes(w.bk)) || ((c.clash || []).includes(w.bk) && !/^take:/.test(R[w.bk] || "")));
  const kept = conf.one ? no.length > 0 : no.length > (c.who || []).length / 2, now = Date.now();
  if (!kept) {
    await writeKv("lhq_mara", old => { const o = JSON.parse(JSON.stringify(old || {})), r = (o.runs || {})[c.run]; if (!r) return o; r.topm = M.topm(r); r.cx = r.cx || {};
      if (c.kind === "move") { r.topm[c.to] = r.topm[c.from]; r.topm[c.from] = ""; }
      else if (c.kind === "swap") { const a = r.topm[c.from], b = r.topm[c.to]; r.topm[c.from] = b; r.topm[c.to] = a; }
      else if (c.kind === "topic") r.topm[c.from] = c.newTopic;
      else if (c.kind === "cancel") r.cx[c.from] = 1; return o; });
    await writeKv("lhq_mbk", old => { const o = Object.assign({}, old); Object.values(o).filter(b => b && b.run === c.run).forEach(b => { const nb = JSON.parse(JSON.stringify(b)); let ch = false;
      nb.items = (nb.items || []).flatMap(i => { const id2 = i.k + "|" + i.mode; if (/^take:/.test(R[b.id] || "") && id2 === c.from) return [i];
        if (c.kind === "move" && id2 === c.from) { ch = true; return [{ k: c.to.split("|").slice(0, 3).join("|"), mode: i.mode }]; }
        if (c.kind === "swap" && id2 === c.from) { ch = true; return [{ k: c.to.split("|").slice(0, 3).join("|"), mode: i.mode }]; }
        if (c.kind === "swap" && id2 === c.to) { ch = true; return [{ k: c.from.split("|").slice(0, 3).join("|"), mode: i.mode }]; }
        if (c.kind === "cancel" && id2 === c.from) { ch = true; nb.cancelled = (nb.cancelled || []).concat([{ id: id2, at: now }]); return []; }
        return [i]; });
      if (ch) { nb.moved = (nb.moved || []).concat([{ chg: c.id, at: now }]); o[b.id] = nb; } }); return o; });
    await maraInvSync((c.who || []).map(w => w.bk), M).catch(e => console.error("inv sync", e));
  }
  await writeKv("lhq_mchg", old => { const o = Object.assign({}, old); if (o[id]) o[id] = Object.assign({}, o[id], { st: kept ? "kept" : "moved", doneAt: now, res: kept ? `${no.length} couldn't make it` : "applied" }); return o; });
  const txt = c.kind === "move" ? `${c.topic} is now at ${c.toS}` : c.kind === "swap" ? `${c.topic} and ${c.topic2} have swapped times` : c.kind === "topic" ? `${c.fromS} is now ${c.newTopic}` : `${c.topic} is cancelled`;
  const ids = [...new Set((await Promise.all((c.who || []).map(w => famIdsOf(w.student)))).flat().concat(await idsOfTutor(c.by)).concat(await jobIds("mchg")))];
  if (ids.length) await pushSafe(ids, "change", { title: kept ? `Not moving · ${c.topic}` : `Marathon change · ${dayL(c.d)}`, body: kept ? `${c.topic} stays at ${c.fromS}. Nothing else changes.` : txt, url: "/#me/mara" });
}

/* a booking's invoice follows its sessions: after a live change or a swap, each session line says the session now booked
   (topic, day, time, mode) at that mode's price, so a swap between in person and online adds or credits the difference.
   Pamphlets and other lines are kept as they are. Cancelled sessions stay on the invoice, marked cancelled. */
async function maraInvSync(bkIds, M) {
  const [kv, bkAll] = await Promise.all(["lhq_mara", "lhq_mbk"].map(k => store().get("kv/" + k, { type: "json" }))), fmt = d => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  for (const id of [...new Set(bkIds)]) {
    const bk = (bkAll || {})[id]; if (!bk || !bk.invId) continue; const r = ((kv || {}).runs || {})[bk.run]; if (!r) continue;
    const doc = await store().get("doc/" + bk.invId, { type: "json" }); if (!doc || doc.del) continue;
    const S = new Map(M.slots(r).map(x => [x.id, x])), keep = (doc.items || []).filter(l => !/^Marathon · /.test(String(l.desc || "")));
    const lines = (bk.items || []).map(i => { const x = S.get(i.k + "|" + i.mode); return x ? { desc: `Marathon · ${x.sub} · ${x.topic} · ${fmt(x.d)} ${x.s} · ${M.MODE[i.mode]}`, days: "", sessions: "1", cost: String(M.priceOf(r, i.mode)), prog: "Marathon" } : null; }).filter(Boolean)
      .concat((bk.cancelled || []).map(c => { const x = S.get(c.id); return x ? { desc: `Marathon · ${x.sub} · ${x.topic} · ${fmt(x.d)} ${x.s} · cancelled by LHQ`, days: "", sessions: "1", cost: String(M.priceOf(r, c.id.split("|")[3])), prog: "Marathon" } : null; }).filter(Boolean));
    const next = Object.assign({}, doc, { items: lines.concat(keep) });
    if (JSON.stringify(next.items) === JSON.stringify(doc.items)) continue;
    await writeDocs({ id: "web", name: "Marathon changes", role: "director", perms: [] }, [{ doc: next }]);
  }
}
/* the tutor's and the family's Marathon page data */
async function maraGet(me) {
  const { M, K } = await mara2Lib(), ST = await maraState(); await maraSettle(ST, M); const S2 = await maraState(), t = mwToday(), now = mwNow(), C = K.conf(S2.set);
  const runs = Object.values(S2.kv.runs || {}).filter(r => r && !r.del && r.st === "pub"), docs = (await readAll("doc/")).filter(d => d && !d.del), A = await addrMap(), BK = Object.values(S2.bk || {}).filter(b => b && !b.del);
  const logs = (S2.lg.logs || {}), out = { ses: [], att: C.att };
  const pend = {}; Object.values(S2.chg).filter(c => c && ["prop", "conf", "sent", "back"].includes(c.st)).forEach(c => { pend[c.from] = c; if (c.to) pend[c.to] = pend[c.to] || c; });
  const objOf = (r, x) => { const p = M.partOf(S2.kv, r.lv, x.sub, x.topic); return p ? { obj: p.obj || [], pages: p.pages || "", ch: p.ch || "" } : { obj: [], pages: "", ch: M.chapterOf(r, x.sub, x.topic) || "" }; };
  if (isTutor(me)) {
    const from = addDaysIso(t, -14);
    for (const r of runs) {
      const P = M.places(r, BK, docs), SL = M.slots(r), mine = SL.filter(x => nk(x.tutor) === nk(me.name) && x.topic && x.d >= from);
      mine.forEach(x => { const roster = BK.filter(b => b.run === r.id && (b.items || []).some(i => i.k + "|" + i.mode === x.id)).map(b => ({ bk: b.id, student: b.student, paid: ((P[x.id] || {}).paid || []).some(y => y.id === b.id) }));
        const c = pend[x.id];
        out.ses.push(Object.assign({ id: x.id, k: x.k, run: r.id, d: x.d, s: x.s, e: x.e, sub: x.sub, mode: x.mode, topic: x.topic, n: ((P[x.id] || {}).paid || []).length, roster, log: logs[x.id] || null, until: M.propUntil(x.d, S2.set), link: x.mode === "on" ? (r.links || {})[x.d + "|" + nk(x.sub)] || "" : "",
          chg: c ? { id: c.id, st: c.st } : null }, objOf(r, x))); });
      /* empty slots a session could move to: same subject, mode and weekend, no topic or cancelled */
      out.free = out.free || {}; mine.filter(x => x.d > t).forEach(x => { out.free[x.id] = SL.filter(y => y.sub === x.sub && y.mode === x.mode && M.satOf(y.d) === M.satOf(x.d) && y.id !== x.id && (!y.topic || (r.cx || {})[y.id])).map(y => ({ id: y.id, d: y.d, s: y.s, topic: "", n: 0 })); });
      out.topics = out.topics || {}; (r.subs || []).forEach(x => { out.topics[x.sub] = [...new Set(M.libOf(S2.kv, r.lv, x.sub).map(p => p.name).concat(M.topicsOf(r, x.sub)))]; });
      /* the Hub's suggestion (from Thursday morning until the cut-off): an empty slot before a booked one, same day, subject and mode */
      out.sugg = out.sugg || []; const sno = (S2.lg.sno || {});
      [...new Set(mine.filter(x => x.d > t).map(x => x.d + "|" + x.sub + "|" + x.mode))].forEach(key => { const [d, sub, md] = key.split("|"), conf = M.chgConf(S2.set), from0 = M.addD(M.satOf(d), +conf.pDay - 0);
        if (now < M.addD(M.satOf(d), -2) + "T" + conf.sugg || now > M.propUntil(d, S2.set)) return;
        const day = SL.filter(y => y.d === d && y.sub === sub && y.mode === md).sort((a, b) => a.s.localeCompare(b.s)), cnt = y => (((P[y.id] || {}).paid || []).length + ((P[y.id] || {}).unpaid || []).length);
        const i = day.findIndex((y, j) => cnt(y) === 0 && day.slice(j + 1).some(z => cnt(z) > 0)); if (i < 0) return; const j = day.findIndex((z, jj) => jj > i && cnt(z) > 0), fr = day[j];
        if (!fr || nk(fr.tutor) !== nk(me.name) || pend[fr.id] || sno[nk(me.name) + "|" + fr.id]) return;
        out.sugg.push({ d, sub, mode: md, empty: day.slice(i, j).map(y => ({ s: y.s, topic: y.topic })), from: { id: fr.id, s: fr.s, n: cnt(fr), topic: fr.topic }, to: day[i].s, toId: day[i].id, cancel: [] }); });
    }
    out.treps = {}; Object.keys(S2.lg.treps || {}).forEach(k => { const [tn, d] = k.split("|"); if (tn === nk(me.name)) out.treps[d] = true; });
    out.chg = Object.values(S2.chg).filter(c => c && c.by === me.name && ["prop", "conf", "sent", "back"].includes(c.st)).map(c => Object.assign({}, c, { by8: M.replyBy(c.d, S2.set) }));
    const ctx = { runs, allRuns: runs, mbk: S2.bk, mlog: S2.lg, kpi: (await store().get("kv/lhq_kpi", { type: "json" })) || {}, set: S2.set, docs, t }; out.kpi = K.kpi(ctx, me.name, M);
  } else {
    const kids = kidsOf(me).map(nk), rv = (C.rev || null), revs = S2.lg.revs || {}, sreps = S2.lg.sreps || {};
    out.revs = []; out.repDue = []; out.asks = [];
    for (const r of runs) {
      const P = M.places(r, BK, docs), SL = new Map(M.slots(r).map(x => [x.id, x]));
      BK.filter(b => b.run === r.id && kids.includes(nk(b.student))).forEach(b => { const H = M.held(r, b, docs);
        (b.items || []).forEach(i => { const id = i.k + "|" + i.mode, x = SL.get(id); if (!x || !x.topic || x.d < addDaysIso(t, -45)) return; const paid = H.has(id), lg = logs[id], here = lg && K.attOn((lg.att || {})[b.id]);
          const wkStart = M.satOf(x.d) + "T00:00", swaps = paid && now < wkStart ? [...SL.values()].filter(y => y.sub === x.sub && nk(y.topic) === nk(x.topic) && y.id !== id && M.satOf(y.d) > M.satOf(x.d) && ((P[y.id] || {}).paid || []).length < M.capOf(r, y.mode)).slice(0, 6).map(y => ({ id: y.id, d: y.d, s: y.s, mode: y.mode, left: M.capOf(r, y.mode) - ((P[y.id] || {}).paid || []).length, diff: M.priceOf(r, y.mode) - M.priceOf(r, i.mode) })) : [];
          out.ses.push(Object.assign({ id, bk: b.id, run: r.id, student: b.student, d: x.d, s: x.s, e: x.e, sub: x.sub, mode: i.mode, topic: x.topic, tutor: formalise(x.tutor, A, "t"), paid, inv: b.inv, logged: !!here, link: paid && i.mode === "on" ? (r.links || {})[x.d + "|" + nk(x.sub)] || "" : "", canSwap: paid && now < wkStart, swapBy: wkStart, swaps }, objOf(r, x)));
          if (here) { const steps = M.revDates(x.d, rv).map((d, n) => ({ d, done: ((revs[nk(b.student) + "|" + id] || {})[n]) || null })), nx = steps.findIndex(s0 => !s0.done), pm = (r.pams || []).find(p => nk(p.sub) === nk(x.sub) && (nk(p.ch) === nk(objOf(r, x).ch) || (p.tks || []).some(y => nk(y) === nk(x.topic))));
            out.revs.push(Object.assign({ sid: id, bk: b.id, stu: b.student, d: x.d, sub: x.sub, topic: x.topic, tutor: formalise(x.tutor, A, "t"), steps, next: nx >= 0 ? { n: nx, d: steps[nx].d } : null, pam: pm ? pm.name : "" }, objOf(r, x))); }
          if (here && !sreps[nk(b.student) + "|" + x.d] && now < M.addD(x.d, 1) + "T12:00" && !out.repDue.includes(x.d)) out.repDue.push(x.d);
          const c = Object.values(S2.chg).find(c0 => c0 && c0.st === "sent" && (c0.from === id || c0.to === id) && (c0.who || []).some(w => w.bk === b.id) && !(c0.rep || {})[b.id]);
          if (c) { const clash = (c.clash || []).includes(b.id) ? (c.clashT || {})[b.id] || "another session" : "";
            out.asks.push({ id: c.id, topic: c.from === id ? c.topic : c.topic2 || c.topic, sub: x.sub, mode: i.mode, d: c.d, fromS: c.from === id ? c.fromS : c.toS, toS: c.from === id ? c.toS : c.fromS, why: c.why, by8: M.replyBy(c.d, S2.set), clash,
              offers: clash ? [...SL.values()].filter(y => y.sub === x.sub && nk(y.topic) === nk(x.topic) && y.id !== id && M.satOf(y.d) > M.satOf(x.d) && ((P[y.id] || {}).paid || []).length < M.capOf(r, y.mode)).slice(0, 4).map(y => ({ id: y.id, d: y.d, s: y.s, mode: y.mode, left: M.capOf(r, y.mode) - ((P[y.id] || {}).paid || []).length, diff: M.priceOf(r, y.mode) - M.priceOf(r, i.mode) })) : [] }); } }); });
    }
    /* start sooner (Mockup 36): a busy weekend's extra topics start on the next free days, at most the Marathon limit a day */
    { const TR = await trkLib(), ts = (S2.set.trk || {}), by = {}; out.revs.forEach(v => (by[nk(v.stu)] = by[nk(v.stu)] || []).push(v));
      Object.values(by).forEach(L => { L.sort((a, c) => (a.d + (a.s || "")).localeCompare(c.d + (c.s || ""))); const P = TR.placeSoon(L.map(v => ({ t: v.sid, earliest: v.d })), { cap: +ts.capM || 4, startBy: +ts.startBy || 4 });
        L.forEach((v, i) => { const st = P.out[i].d; if (st === v.d) return; v.start = st; v.steps = M.revDates(st, rv).map((d, n) => ({ d, done: (v.steps[n] || {}).done || null })); const nx = v.steps.findIndex(s0 => !s0.done); v.next = nx >= 0 ? { n: nx, d: v.steps[nx].d } : null; }); }); }
    out.ses.sort((a, b) => (a.d + a.s).localeCompare(b.d + b.s)); out.revs.sort((a, b) => ((a.next || {}).d || "9").localeCompare((b.next || {}).d || "9"));
  }
  return json(out);
}
async function maraPost(req, me) {
  const { M, K } = await mara2Lib(), b = await req.json().catch(() => ({})), txt = (v, n = 300) => String(v || "").trim().slice(0, n), now = Date.now(), ST = await maraState(), t = mwToday(), nowS = mwNow();
  const runOf = sid => Object.values(ST.kv.runs || {}).find(r => r && !r.del && M.slots(r).some(x => x.id === sid)), slotOf = (r, sid) => M.slots(r).find(x => x.id === sid);
  const BK = Object.values(ST.bk || {}).filter(x => x && !x.del), mineSes = sid => { const r = runOf(sid), x = r && slotOf(r, sid); return x && nk(x.tutor) === nk(me.name) ? { r, x } : null; };
  const mayConf = async () => isDirector(me) || (await jobIds("mchg")).includes(me.id);
  /* disputes (a student says a logged session didn't happen for them) and flags from tutors' day reports: settled by LHQ */
  if (b.action === "disp" || b.action === "flagok") {
    if (!(isDirector(me) || can(me, "tutors") || can(me, "students") || can(me, "tcoord"))) return fail("For LHQ.", 403);
    const key = txt(b.key, 160), res = txt(b.res, 20), note = txt(b.note, 300);
    if (b.action === "disp") { if (!["student", "tutor"].includes(res)) return fail("Whose account stands?"); const [sid, bkId] = key.split("~");
      await writeKv("lhq_mlog", old => { const L = Object.assign({}, old); L.disp = Object.assign({}, L.disp, { [key]: { res, note, by: me.name, at: now } });
        if (res === "student" && sid && bkId && (L.logs || {})[sid]) { L.logs = Object.assign({}, L.logs); L.logs[sid] = Object.assign({}, L.logs[sid], { att: Object.assign({}, L.logs[sid].att, { [bkId]: "absent" }), fixedBy: me.name, fixedAt: now }); } return L; });
      await act(me, "teaching", "mara.disp", `Marathon: ${res === "student" ? "agreed with the student" : "kept the tutor's log"}${note ? " · " + note : ""}`, "teaching", key);
      return json({ ok: true }); }
    await writeKv("lhq_mlog", old => { const L = Object.assign({}, old); L.flagd = Object.assign({}, L.flagd, { [key]: { note, by: me.name, at: now } }); return L; });
    return json({ ok: true });
  }
  if (b.action === "log") { if (!isTutor(me)) return fail("For tutors.", 403); const o = mineSes(txt(b.id, 80)); if (!o) return fail("That isn't your session.", 403); if (o.x.d > t) return fail("Log it on the day.");
    const att = {}; Object.entries(b.att || {}).slice(0, 40).forEach(([k, v]) => { att[txt(k, 40)] = txt(v, 20); });
    await writeKv("lhq_mlog", old => { const L = Object.assign({}, old); L.logs = Object.assign({}, L.logs); L.logs[o.x.id] = { att, cov: ["all", "part", "not"].includes(b.cov) ? b.cov : "", miss: (Array.isArray(b.miss) ? b.miss : []).slice(0, 20).map(v => txt(v, 160)), t1: txt(b.t1, 5), t2: txt(b.t2, 5), by: me.name, at: now }; return L; });
    return json({ ok: true }); }
  if (b.action === "trep") { if (!isTutor(me)) return fail("For tutors.", 403); const d = txt(b.d, 10); const flags = (Array.isArray(b.flags) ? b.flags : []).slice(0, 20).map(f => ({ student: txt(f.student, 80), why: txt(f.why, 200) })).filter(f => f.student);
    const ans = {}; Object.entries(b.ans || {}).slice(0, 30).forEach(([k, v]) => { ans[txt(k, 30)] = Array.isArray(v) ? v.slice(0, 20).map(y => txt(y, 80)) : typeof v === "number" ? v : txt(v, 600); });
    await writeKv("lhq_mlog", old => { const L = Object.assign({}, old); L.treps = Object.assign({}, L.treps); L.treps[nk(me.name) + "|" + d] = { ans, flags, at: now }; return L; });
    if (flags.length) { const ids = [...new Set((await idsOfStaff("bdo")).concat(await jobIds("intake")))]; if (ids.length) await pushSafe(ids, "change", { title: `Marathon · ${flags.length} student${flags.length === 1 ? "" : "s"} flagged by ${me.name.split(" ")[0]}`, body: flags.map(f => `${f.student}: ${f.why}`).join(" · ").slice(0, 160), url: "/#mara" }); }
    return json({ ok: true, text: "Report sent" }); }
  if (b.action === "sno") { await writeKv("lhq_mlog", old => { const L = Object.assign({}, old); L.sno = Object.assign({}, L.sno, { [nk(me.name) + "|" + txt(b.id, 80)]: now }); return L; }); return json({ ok: true, text: "Hidden" }); }
  /* families */
  if (["srep", "rev", "swap", "reply"].includes(b.action)) {
    if (!["student", "parent"].includes(me.role)) return fail("For families.", 403); const kids = kidsOf(me).map(nk);
    if (b.action === "srep") { const d = txt(b.d, 10), kid = BK.find(x => kids.includes(nk(x.student))); if (!kid) return fail("No Marathon bookings.");
      const st = (BK.find(x => kids.includes(nk(x.student)) && (x.items || []).some(i => Object.keys(b.conf || {}).includes(i.k + "|" + i.mode))) || kid).student;
      const conf = {}; Object.entries(b.conf || {}).slice(0, 20).forEach(([k, v]) => { conf[txt(k, 80)] = v === "yes" ? "yes" : "no"; });
      const clean = o => { const a = {}; Object.entries(o || {}).slice(0, 30).forEach(([k, v]) => { a[txt(k, 30)] = Array.isArray(v) ? v.slice(0, 20).map(y => txt(y, 80)) : typeof v === "number" ? v : txt(v, 600); }); return a; };
      const ans = {}; Object.entries(b.ans || {}).slice(0, 20).forEach(([k, v]) => { ans[txt(k, 80)] = clean(v); });
      await writeKv("lhq_mlog", old => { const L = Object.assign({}, old); L.sreps = Object.assign({}, L.sreps); L.sreps[nk(st) + "|" + d] = { conf, ans, day: clean(b.day), at: now, by: me.name }; return L; });
      const lg = (ST.lg.logs || {}), dis = Object.entries(conf).filter(([sid, v]) => v === "no" && Object.entries((lg[sid] || {}).att || {}).some(([bk, a]) => K.attOn(a) && (ST.bk[bk] || {}).student && nk(ST.bk[bk].student) === nk(st)));
      if (dis.length) { const ids = await jobIds("disp"); if (ids.length) await pushSafe(ids, "change", { title: `Marathon · ${st} says they weren't there`, body: `${dis.length} session${dis.length === 1 ? "" : "s"} on ${dayL(d)} the tutor logged as attended`, url: "/#mara" }); }
      return json({ ok: true }); }
    if (b.action === "rev") { const bk = ST.bk[txt(b.bk, 40)]; if (!bk || !kids.includes(nk(bk.student))) return fail("Not yours.", 403); const n = Math.max(0, Math.min(10, +b.n || 0)), num = v => v == null || v === "" ? null : Math.max(0, Math.min(100, +v || 0));
      await writeKv("lhq_mlog", old => { const L = Object.assign({}, old); L.revs = Object.assign({}, L.revs); const k = nk(bk.student) + "|" + txt(b.sid, 80); L.revs[k] = Object.assign({}, L.revs[k], { [n]: { ars: num(b.ars), arsOf: num(b.arsOf), sra: num(b.sra), sraOf: num(b.sraOf), gaps: (Array.isArray(b.gaps) ? b.gaps : []).slice(0, 20).map(g => txt(g, 160)), at: now } }); return L; });
      return json({ ok: true }); }
    const swapBk = async (bkId, from, to, why) => { const bk = ST.bk[bkId], r = (ST.kv.runs || {})[bk.run], x = slotOf(r, from), y = slotOf(r, to); if (!x || !y || nk(x.topic) !== nk(y.topic) || x.sub !== y.sub) return "That isn't the same topic.";
      const docs = (await readAll("doc/")).filter(d => d && !d.del), P = M.places(r, BK, docs); if (((P[to] || {}).paid || []).length >= M.capOf(r, y.mode)) return "That session is full.";
      const diff = M.priceOf(r, y.mode) - M.priceOf(r, from.split("|")[3]);
      await writeKv("lhq_mbk", old => { const o = Object.assign({}, old), nb = JSON.parse(JSON.stringify(o[bkId])); nb.items = nb.items.map(i => i.k + "|" + i.mode === from ? { k: y.k, mode: y.mode } : i); nb.moved = (nb.moved || []).concat([{ from, to, at: now, why }]); if (diff) nb.adj = (+nb.adj || 0) + diff; o[bkId] = nb; return o; });
      await maraInvSync([bkId], M).catch(e => console.error("inv sync", e));
      const ids = [...new Set((await idsOfStaff("students")).concat(await idsOfTutor(x.tutor)).concat(await idsOfTutor(y.tutor)))]; if (ids.length) await pushSafe(ids, "change", { title: `Marathon swap · ${bk.student}`, body: `${x.topic}: ${dayL(x.d)} ${x.s} → ${dayL(y.d)} ${y.s}${diff ? ` · ${diff < 0 ? "credit" : "owes"} MWK ${Math.abs(diff).toLocaleString("en-US")}` : ""}`, url: "/#mara/" + r.id + "/book" });
      return ""; };
    if (b.action === "swap") { const from = txt(b.id, 80), bk = BK.find(x => kids.includes(nk(x.student)) && (x.items || []).some(i => i.k + "|" + i.mode === from)); if (!bk) return fail("Not yours.", 403);
      if (nowS >= M.satOf(from.slice(0, 10)) + "T00:00") return fail("That weekend has started: it can't be swapped now.");
      const err = await swapBk(bk.id, from, txt(b.to, 80), "student"); if (err) return fail(err); return json({ ok: true, text: "Swapped ✓" }); }
    if (b.action === "reply") { const c = ST.chg[txt(b.id, 40)]; if (!c || c.st !== "sent") return fail("That change is closed."); const w = (c.who || []).find(x => kids.includes(nk(x.student))); if (!w) return fail("Not yours.", 403);
      const v = String(b.v || ""); if (!(["ok", "no", "keep"].includes(v) || /^take:/.test(v))) return fail("Bad reply.");
      if (/^take:/.test(v)) { const mine = (ST.bk[w.bk].items || []).map(i => i.k + "|" + i.mode).find(id => id === c.from || id === c.to); const err = await swapBk(w.bk, mine, v.slice(5), "change"); if (err) return fail(err); }
      await writeKv("lhq_mchg", old => { const o = Object.assign({}, old); o[c.id] = Object.assign({}, o[c.id], { rep: Object.assign({}, o[c.id].rep, { [w.bk]: v }) }); return o; });
      if ((v === "no" || v === "keep") && M.chgConf(ST.set).one) { await maraResolve(c.id, M); return json({ ok: true, text: "Noted: it stays where it is" }); }
      return json({ ok: true }); }
  }
  /* changes to a live schedule: tutor proposes (chk first), Coordinator confirms or sends back, tutor sends, families reply */
  const whoOn = (r, ids) => BK.filter(x => x.run === r.id && (x.items || []).some(i => ids.includes(i.k + "|" + i.mode))).map(x => ({ bk: x.id, student: x.student }));
  const clashes = (r, who, targetId, also) => { const tg = slotOf(r, targetId), out = {}; who.forEach(w => { const bk = ST.bk[w.bk]; (bk.items || []).forEach(i => { const id = i.k + "|" + i.mode; if (id === targetId || also.includes(id)) return; const y = slotOf(r, id); if (y && y.d === tg.d && y.s === tg.s) out[w.bk] = `${y.sub} ${y.mode === "ip" ? "in person" : "online"} · ${y.topic} at ${y.s}`; }); }); return out; };
  if (b.action === "chk" || b.action === "prop") {
    if (!isTutor(me)) return fail("For tutors.", 403); const o = mineSes(txt(b.id, 80)); if (!o) return fail("That isn't your session.", 403); const { r, x } = o, kind = ["move", "swap", "topic", "cancel"].includes(b.kind) ? b.kind : "move";
    if (nowS > M.propUntil(x.d, ST.set)) return fail(`Changes for that weekend closed ${dayL(M.propUntil(x.d, ST.set).slice(0, 10))} ${M.propUntil(x.d, ST.set).slice(11)}.`);
    const to = txt(b.to, 80), y = to ? slotOf(r, to) : null; if ((kind === "move" || kind === "swap") && (!y || y.sub !== x.sub || y.mode !== x.mode || M.satOf(y.d) !== M.satOf(x.d))) return fail("Choose a slot in the same subject, mode and weekend.");
    if (kind === "move" && y.topic && !(r.cx || {})[y.id]) return fail("That slot already has a session: swap them instead.");
    const ids = kind === "swap" ? [x.id, y.id] : [x.id], who = whoOn(r, ids), cl = kind === "move" ? clashes(r, whoOn(r, [x.id]), y.id, [x.id]) : kind === "swap" ? Object.assign(clashes(r, whoOn(r, [x.id]), y.id, ids), clashes(r, whoOn(r, [y.id]), x.id, ids)) : {};
    if (b.action === "chk") return json({ who: who.map(w => ({ student: w.student, clash: cl[w.bk] || "" })) });
    if (Object.values(ST.chg).some(c => c && ["prop", "conf", "sent"].includes(c.st) && (c.from === x.id || c.to === x.id || (y && (c.from === y.id || c.to === y.id))))) return fail("There's already a change waiting on that session.");
    const id = "mc" + crypto.randomBytes(5).toString("hex"), direct = M.chgConf(ST.set).direct;
    const rec = { id, run: r.id, kind, from: x.id, to: y ? y.id : "", d: x.d, fromS: x.s, toS: y ? y.s : "", topic: x.topic, topic2: kind === "swap" ? y.topic : "", newTopic: kind === "topic" ? txt(b.topic, 120) : "", sub: x.sub, mode: x.mode, why: txt(b.why, 300), by: me.name, at: now, st: direct ? "conf" : "prop", who, clash: Object.keys(cl), clashT: cl, rep: {} };
    if (kind === "topic" && !rec.newTopic) return fail("Choose the new topic.");
    await writeKv("lhq_mchg", old => Object.assign({}, old, { [id]: rec }));
    if (!direct) { const jid = await jobIds("mchg"); if (jid.length) await pushSafe(jid, "change", { title: `Marathon change to confirm · ${me.name.split(" ")[0]}`, body: `${x.topic} · ${dayL(x.d)} ${x.s}${y ? " → " + y.s : ""}${rec.why ? " · " + rec.why.slice(0, 60) : ""}`, url: "/#mara/" + r.id + "/chg" }); }
    return json({ ok: true, text: direct ? "Ready to send" : "Sent to the Coordinator" });
  }
  const c = ST.chg[txt(b.id, 40)];
  if (["conf", "back"].includes(b.action)) { if (!staff(me) || !(await mayConf())) return fail("Only the Coordinator confirms Marathon changes.", 403); if (!c || c.st !== "prop") return fail("That change isn't waiting.");
    await writeKv("lhq_mchg", old => { const o = Object.assign({}, old); o[c.id] = Object.assign({}, o[c.id], { st: b.action === "conf" ? "conf" : "back", confBy: me.name, confAt: now, note: txt(b.note, 300) }); return o; });
    await pushSafe(await idsOfTutor(c.by), "change", { title: b.action === "conf" ? "Change confirmed: send it" : "Change sent back", body: `${c.topic} · ${dayL(c.d)} ${c.fromS}${c.toS ? " → " + c.toS : ""}${b.note ? " · " + txt(b.note, 80) : ""}`, url: "/#teach/mara" });
    return json({ ok: true, text: b.action === "conf" ? "Confirmed · back to the tutor to send" : "Sent back" }); }
  if (b.action === "send") { if (!c || c.by !== me.name || c.st !== "conf") return fail("Nothing to send."); if (nowS > M.replyBy(c.d, ST.set)) return fail("Too late for replies: talk to the Coordinator.");
    const r = (ST.kv.runs || {})[c.run], ids = c.kind === "swap" ? [c.from, c.to] : [c.from], who = whoOn(r, ids);
    await writeKv("lhq_mchg", old => { const o = Object.assign({}, old); o[c.id] = Object.assign({}, o[c.id], { st: "sent", sentAt: now, who }); return o; });
    if (!who.length) { await maraResolve(c.id, M); return json({ ok: true, text: "Nobody booked: done" }); }
    for (const w of who) { const fam = await famIdsOf(w.student), cl = (c.clash || []).includes(w.bk);
      if (fam.length) await pushSafe(fam, "change", { title: cl ? `${c.topic} is moving, and clashes` : `${c.topic} may move to ${c.toS || c.newTopic || "be cancelled"}`, body: `${dayL(c.d)} · ${c.fromS}${c.toS ? " → " + c.toS : ""}. ${cl ? "Choose a later weekend or keep it." : "Tap to say OK or Can't make it."}`, url: "/#me/mara" }); }
    return json({ ok: true, text: "Sent to students and parents" }); }
  if (b.action === "wd") { if (!c || c.by !== me.name || !["prop", "conf", "sent", "back"].includes(c.st)) return fail("Nothing to withdraw.");
    await writeKv("lhq_mchg", old => { const o = Object.assign({}, old); o[c.id] = Object.assign({}, o[c.id], { st: "wd", wdAt: now }); return o; }); return json({ ok: true, text: "Withdrawn" }); }
  return fail("Unknown action.");
}
/* ---------- The Tuition Coordinator (Mockup 31): placements by tutors, complaints from families ---------- */
const TC_JOBS = ["intake", "mu", "disp", "tt", "trep", "hol", "cmp", "renew", "mchg"];
/* who owns a job (Settings › Who does what): the ids to tell. Until a Tuition Coordinator exists, everything stays with admin. */
async function jobIds(job) {
  const set = (await store().get("kv/lhq_settings", { type: "json" })) || {}, who = set.who || {}, P = (await getPeople()).filter(p => p && p.active !== false);
  const tc0 = P.filter(p => (p.perms || []).includes("tcoord")), tc = []; for (const p of tc0) if (await gOn("tcoord", p)) tc.push(p); const owner = (tc.length ? who[job] || "tc" : "admin");
  const dir = P.filter(p => p.role === "director").map(p => p.id), copy = who.copy !== false;
  const ids = owner === "tc" ? tc.map(p => p.id) : owner === "director" ? dir : P.filter(p => p.role === "admin" && !(p.perms || []).includes("tcoord") && ((p.perms || []).includes("students") || (p.perms || []).includes("tutors"))).map(p => p.id);
  return [...new Set(ids.concat(copy || owner === "director" ? dir : []))];
}
async function placeGet(me) {
  if (!isTutor(me)) return fail("This part is for tutors.", 403);
  if (!(await gOn("tcoord", me))) return NOT_ON();
  const I = ((await store().get("kv/lhq_intake", { type: "json" })) || {}).items || {};
  return json({ items: Object.values(I).filter(x => x && !x.del && nk(x.placer) === nk(me.name) && ["place"].includes(x.st)) });
}
async function placePost(req, me) {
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
  const subs = (Array.isArray(b.subs) ? b.subs : []).slice(0, 8).map(y => ({ sub: txt(y.sub, 60), pct: y.pct === "" || y.pct == null ? null : Math.max(0, Math.min(100, +y.pct || 0)), grade: txt(y.grade, 10), pred: txt(y.pred, 10), weak: txt(y.weak, 300), n: Math.max(1, Math.min(10, +y.n || 1)), len: Math.max(30, Math.min(180, +y.len || 60)), target: txt(y.target, 10) })).filter(y => y.sub);
  if (!subs.length) return fail("Add at least one subject.");
  const place = { yr: txt(b.yr, 20), school: txt(b.school, 80), exam: txt(b.exam, 60), prog: txt(b.prog, 30), subs, note: txt(b.note, 800), by: me.name, at: now };
  await writeKv("lhq_intake", old => { const o = Object.assign({ items: {} }, old); o.items = Object.assign({}, o.items); o.items[x.id] = Object.assign({}, o.items[x.id], { place, st: "approve" }); return o; });
  const ids = await jobIds("intake"); if (ids.length) await pushSafe(ids, "change", { title: `${me.name} placed ${x.student}`, body: subs.map(y => `${y.sub} ${y.n} a week`).join(" · ") + " · approve the plan", url: "/#tc/intake" });
  return json({ ok: true });
}
/* families: a complaint about tutoring goes to the Tuition Coordinator first (Settings › Who does what) */
async function cmpPost(req, me) {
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
async function cmpMine(me) { const C = Object.values((await store().get("kv/lhq_cmp", { type: "json" })) || {}).filter(x => x && x.fromId === me.id); return json({ items: C.map(x => ({ id: x.id, st: x.st, sub: x.sub, note: x.note, at: x.at, state: x.state, reply: x.reply || "", repAt: x.repAt || 0 })) }); }
async function tutorGet(me) {
  if (!isTutor(me)) return fail("This part is for tutors.", 403);
  const d = await tutorData(me), x = await tutorExtras(me, d);
  return json(Object.assign({ me: pub(me), cards: d.cards, entries: d.entries, classes: d.classes, reports: d.reports, now: Date.now() }, x));
}
/* A private calendar link per person (for Google Calendar or an iPhone), from two weeks ago to twelve weeks ahead, rebuilt
   every time the phone asks. The link carries a signature instead of a sign-in; "New link" changes it (the old one stops).
   Tutors: their sessions, make-ups, SRA days and assessments they set. Students: sessions, make-ups, and what they choose
   (SRA days, assessments, their own blocks and dates). Parents: their children's sessions, assessments and payment dates. */
const calSig = (id, v) => crypto.createHmac("sha256", secret()).update("cal:" + id + (v ? ":" + v : "")).digest("hex").slice(0, 24);
const calPath = (id, v) => `/api/hub/cal/${id}.${calSig(id, v)}.ics`;
const CAL_DEF = { sra: 1, as: 1, blk: 0, dt: 1, pay: 1 };
async function calFeed(path) {
  const m = /^cal\/([\w-]{3,40})\.([a-f0-9]{24})\.ics$/.exec(path);
  const opt = m ? (((await store().get("kv/lhq_calopt", { type: "json" })) || {})[m[1]] || {}) : {};
  if (!m || !crypto.timingSafeEqual(Buffer.from(m[2]), Buffer.from(calSig(m[1], opt.v)))) return new Response("Not found", { status: 404 });
  const p = (await getPeople()).find(x => x.id === m[1] && x.active !== false);
  if (!p) return new Response("Not found", { status: 404 });
  await import("../../site/schedule.js"); await schedSet(); const S = globalThis.SCHED, inc = Object.assign({}, CAL_DEF, opt.inc || {});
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
    await import("../../site/sra.js"); const SR = await sraSetup(globalThis.SRA), items = S.items(cards.filter(c => (c.subjects || []).some(x => nk(x.tutor) === nk(p.name))), mwToday(), 45).filter(it => nk(it.tutor) === nk(p.name));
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
        Object.entries(by).forEach(([d, X]) => allday("sra-" + nk(k.name) + "-" + d, d, `SRAs · ${X.length}`, X.map(x => `${x.sub} · ${x.topic} ${x.stage ? "R" + x.stage : "LD"} · ARS then SRA`).join("\n"))); }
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
async function studentTime(stKeys, mySubs, tsee) {
  const [focus, plan, sxp] = await Promise.all(["lhq_focus", "lhq_plan", "lhq_sxp"].map(k => store().get("kv/" + k, { type: "json" })));
  await import("../../site/schedule.js"); await schedSet(); const S = globalThis.SCHED, t = mwToday(), mon = S.addDays(t, -((new Date(t + "T00:00:00Z").getUTCDay() + 6) % 7)), out = {};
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
function schoolRow(x, me, ok) {
  x = x || {}; const sub = String(x.sub || "").trim().slice(0, 60), term = String(x.term || "").trim().slice(0, 40), kind = x.kind === "end" ? "end" : "mid";
  if (!sub || !term) return { error: "Choose the term and subject." };
  const gr = String(x.gr || "").trim().slice(0, 12), pc = x.pc === "" || x.pc == null ? null : Math.max(0, Math.min(100, Math.round(Number(x.pc))));
  if (!gr && pc == null) return { error: "Add the grade or the %." }; if (pc != null && isNaN(pc)) return { error: "The % should be a number." };
  const id = "s" + crypto.createHash("sha1").update([term, kind, nk(sub)].join("|")).digest("hex").slice(0, 10);
  return { id, term, kind, sub, gr, pc, by: me.name, role: me.role, at: Date.now(), ok: ok ? { by: me.name, at: Date.now() } : null, out: x.out ? 1 : 0 };
}
async function schoolPost(req, me) {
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
const txt0 = (v, n) => String(v || "").trim().slice(0, n), hm0 = v => /^\d{1,2}:\d{2}$/.test(String(v || "")) ? v : "";
async function asksPost(req, me) {
  if (!(isDirector(me) || can(me, "tutors"))) return fail("You don't have permission.", 403);
  const b = await req.json().catch(() => ({})), cur = ((await store().get("kv/lhq_asks", { type: "json" })) || {})[b.id];
  if (!cur) return fail("Not found.", 404);
  const how = b.how === "kept" ? "kept" : "moved", note = txt0(b.note, 160);
  await writeKv("lhq_asks", old => Object.assign({}, old, { [b.id]: Object.assign({}, cur, { done: Date.now(), how, note, by: me.name }) }));
  await act(me, "sessions", "session.askdone", `${how === "moved" ? "Moved" : "Kept"} ${cur.st}'s ${cur.sub} on ${dayL(cur.d)} (asked by ${cur.tutor})${note ? " · " + note : ""}`, "logs", b.id);
  pushSafe(await idsOfTutor(cur.tutor), "decided", { title: `${cur.st} · ${how === "moved" ? "session moved" : "session stays"}`, body: `${cur.sub} · ${dayL(cur.d)}${note ? " · " + note : ""}`, url: "/#teach/cal" });
  return json({ ok: true });
}
async function tutorExtras(me, d) {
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
  await import("../../site/sreport.js"); const SP = globalThis.SREP;
  const R = (await store().get("kv/lhq_sreports", { type: "json" })) || {}, tday = mwToday(), opens = SP.opensOn(R);
  let says = { opens: opens || null };
  if (opens && opens <= tday) { const B = SP.byTutor(R, tday), mine = Object.entries(B.tutors).find(([k]) => nk(k) === mk); says = mine && mine[1].n >= 5 ? { mine: mine[1], lhq: B.all, from: B.from } : { few: true }; }
  const nt = (await store().get("kv/lhq_notices", { type: "json" })) || {}, nfrom = new Date(Date.now() - 21 * 864e5).toISOString().slice(0, 10);
  const notices = Object.values(nt).filter(n => n && n.d >= nfrom && d.keys.has(n.k));
  await import("../../site/schedule.js");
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
  return { tt: ttMine, prof, sprof, obj: { on: !!((kset.obj || {}).on), subs: ((kset.obj || {}).subs) || [], L: (await store().get("kv/lhq_obj", { type: "json" })) || {} }, fu: Object.values(fuAll).filter(f => f && !f.x && d.keys.has(f.k)), sx, tsee: !!kset.tsee, asks: Object.values(((await store().get("kv/lhq_asks", { type: "json" })) || {})).filter(a => a && nk(a.tutor) === mk && !a.done), avail: (av || {})[mk] || [], acks, gone, ackFrom: ack._from, calLink: calPath(me.id, (((await store().get("kv/lhq_calopt", { type: "json" })) || {})[me.id] || {}).v), makeups, reqs, clashes: await tutorClashes(me), sradone, says, notices, exam, kpiOn: !!((kset.kpi || {}).tutors) };
}
async function tutorPost(req, me) {
  if (!isTutor(me)) return fail("This part is for tutors.", 403);
  const b = await req.json().catch(() => ({}));
  const d = await tutorData(me), now = Date.now();
  if (b.action === "obj") {   // a topic's objectives for the ARS, kept for every student of that subject
    const sub = txt0(b.sub, 60), tk = txt0(b.tk, 120), l = (Array.isArray(b.l) ? b.l : []).map(x => txt0(x, 120)).filter(Boolean).slice(0, 30);
    if (!sub || !tk) return fail("Which topic?");
    if (!d.cards.some(c => (c.subjects || []).some(x => nk(x.tutor) === nk(me.name) && nk(x.name) === nk(sub)))) return fail("That subject isn't on your cards.", 403);
    const key = nk(sub) + "|" + nk(tk);
    await writeKv("lhq_obj", old => { const o = Object.assign({}, old); if (l.length) o[key] = { sub, tk, l, by: me.name, at: now }; else delete o[key]; return o; });
    await act(me, "teaching", "obj.set", `${l.length ? "Set" : "Cleared"} the objectives for ${sub} · ${tk}${l.length ? " · " + l.length : ""}`, "logs", key);
    return json({ ok: true });
  }
  if (b.action === "fu") {   // a follow-up on a weak topic: reteach next session, retest, or take-home sheets; earlier SRA marks never change
    const all = (await store().get("kv/lhq_fu", { type: "json" })) || {}, ACT = { reteach: "Reteach next session", retest: "Retest", take: "Take-home" };
    if (b.op === "add") {
      const k = String(b.k || ""); if (!d.keys.has(k)) return fail("That student isn't on your cards.", 403);
      if (!ACT[b.act]) return fail("Which follow-up?");
      const by = /^\d{4}-\d{2}-\d{2}$/.test(String(b.by || "")) ? b.by : ""; if (!by) return fail("By when?");
      const id = "f" + now.toString(36), f = { id, k, st: txt0(b.st, 80), sub: txt0(b.sub, 60), tk: txt0(b.tk, 120), act: b.act, tutor: me.name, set: mwToday(), by, foc: txt0(b.foc, 120), before: Math.max(0, Math.min(100, Math.round(Number(b.before) || 0))), at: now };
      await writeKv("lhq_fu", old => Object.assign({}, old, { [id]: f }));
      await act(me, "teaching", "fu.add", `Follow-up · ${ACT[f.act]} · ${f.st} · ${f.sub} · ${f.tk} · by ${dayL(by)}`, "logs", id);
      return json({ ok: true, id, f });
    }
    const cur = all[b.id]; if (!cur || cur.x || !d.keys.has(cur.k)) return fail("That follow-up isn't here any more.", 404);
    if (b.op === "res") {   // the retest mark, or the take-home sheets' own mark
      const pc = Math.round(Number(b.pc)); if (!(pc >= 0 && pc <= 100)) return fail("Check the mark.");
      const dd = /^\d{4}-\d{2}-\d{2}$/.test(String(b.d || "")) ? b.d : mwToday(), f = Object.assign({}, cur, cur.act === "take" ? { th: { pc, d: dd } } : { res: { pc, d: dd, at: now } });
      await writeKv("lhq_fu", old => Object.assign({}, old, { [cur.id]: f }));
      await act(me, "teaching", "fu.res", `${cur.act === "take" ? "Take-home sheets" : "Retest"} · ${cur.st} · ${cur.tk} · ${pc}% (was ${cur.before}%)`, "logs", cur.id);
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
    await pushSafe(await idsOfStaff("tutors"), "confirm", { title: "Make-up to confirm", body: `${v.tutor || me.name} · ${v.st} · ${dayL(v.d)} ${v.s}`, url: "/#bookings" });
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
    await writeKv("lhq_classes", old => Object.assign({}, old || {}, { [id]: Object.assign({}, cls, { by: (old && old[id] && old[id].by) || me.name }) }));
    await act(me, "teaching", c.del ? "class.remove" : "class.save", `${c.del ? "Removed" : cur[id] ? "Changed" : "Made"} the class ${cls.name || (cur[id] || {}).name || ""}`, "classes", id);
    return json({ ok: true, cls });
  }
  return fail("Unknown action.");
}

/* for the shared records (api/v2): whoever is signed in, any role. Until sign-in moves to the database (step 2),
   the people list in Blobs stays the source of who can sign in. */
export async function personFrom(req, context) {
  site = (context && context.deploy && context.deploy.context) || "production"; siteName = whichSite(req, context);
  if (!secret()) return null;
  return await whoIs(req);
}

/* for the email and WhatsApp functions: only someone signed in to LHQ Hub as Director or admin may send */
export async function staffFrom(req, context) {
  site = (context && context.deploy && context.deploy.context) || "production"; siteName = whichSite(req, context);
  if (!secret()) return null;
  const me = await whoIs(req);
  return me && staff(me) ? me : null;
}

/* big replies (the Director's first download is about 2 MB) go gzipped when the phone accepts it: about a tenth of the data */
async function squeeze(req, r) {
  try {
    if (!r || r.headers.get("content-encoding") || !/\bgzip\b/.test(req.headers.get("accept-encoding") || "") || !/json/.test(r.headers.get("content-type") || "")) return r;
    const buf = Buffer.from(await r.clone().arrayBuffer()); if (buf.length < 8192) return r;
    const h = new Headers(r.headers); h.set("content-encoding", "gzip"); h.append("vary", "Accept-Encoding"); h.delete("content-length");
    return new Response(zlib.gzipSync(buf), { status: r.status, headers: h });
  } catch { return r; }
}
/* ===== Today lists: jobs people add for themselves, and jobs the Director or an admin gives someone (lhq_jobs, endpoint only) =====
   A job: {id, what, by, byN, to, toN, d (first day), tm (by a time, optional), rep: '' | day | wkday | week | month, done: {date: at} for repeats, doneAt/doneD for one-offs, del} */
const JOB_REP = ["", "day", "wkday", "week", "month"];
const jobDue = (j, d) => {   // does a job fall on day d? (one-offs: their day or any later day until done)
  if (!j || j.del || !j.d || d < j.d) return false;
  if (!j.rep) return !j.doneD || j.doneD === d;
  const [y, m, dd] = d.split("-").map(Number), wd = new Date(Date.UTC(y, m - 1, dd)).getUTCDay();
  if (j.rep === "day") return true;
  if (j.rep === "wkday") return wd >= 1 && wd <= 5;
  if (j.rep === "week") { const [y0, m0, d0] = j.d.split("-").map(Number); return new Date(Date.UTC(y0, m0 - 1, d0)).getUTCDay() === wd; }
  if (j.rep === "month") return +j.d.slice(8) === dd || (+j.d.slice(8) > 28 && dd === new Date(Date.UTC(y, m, 0)).getUTCDate() && +j.d.slice(8) > dd);
  return false;
};
const jobDone = (j, d) => j.rep ? !!(j.done || {})[d] : !!j.doneD;
const mayGive = p => staff(p);
async function jobsGet(req, me) {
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
async function jobsPost(req, me) {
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
const addDaysIso = (s, n) => { const [y, m, dd] = s.split("-").map(Number); const t = new Date(Date.UTC(y, m - 1, dd + n)); return t.toISOString().slice(0, 10); };

/* ===== Calendar entries (lhq_cal, endpoint only): meetings, leave, work, personal, reminders =====
   {id, by, byN, role, kind, t, d, d2, all, s, e, vis: me | lhq | inv, inv: [ids], na, leave: {st: wait | ok | no, by, at, note}, at}
   The owner and invited people see an entry in full; the Director and admins see LHQ entries in full and the rest as "Busy". Leave always shows to LHQ. */
const CAL_KINDS = ["meet", "leave", "work", "personal", "rem"];
const calSees = (me, x) => x.by === me.id || (x.inv || []).includes(me.id) || (staff(me) && (x.vis === "lhq" || x.kind === "leave"));
const calBusy = x => ({ id: x.id, by: x.by, byN: x.byN, role: x.role, busy: true, d: x.d, d2: x.d2 || x.d, all: !!x.all, s: x.s || "", e: x.e || "", na: !!x.na });
async function calGet(req, me) {
  const u = new URL(req.url).searchParams, from = u.get("from") || addDaysIso(mwToday(), -40), to = u.get("to") || addDaysIso(mwToday(), 80), all = u.get("all") === "1" && staff(me);
  const C = (((await store().get("kv/lhq_cal", { type: "json" })) || {}).items) || {};
  const L = Object.values(C).filter(x => x && !x.del && x.d <= to && (x.d2 || x.d) >= from && (x.rep ? true : true));
  const items = L.filter(x => calSees(me, x) || (all)).map(x => calSees(me, x) ? x : calBusy(x)).filter(x => all || x.by === me.id || !x.busy);
  const out = { items, d: mwToday() };
  if (staff(me) || isTutor(me) || me.role === "student") out.people = (await peopleWhere(p => staff(p) || isTutor(p))).map(p => ({ id: p.id, name: p.name, role: p.role, tutor: !!p.tutor }));
  return json(out);
}
async function calPost(req, me) {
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
async function naFor(personId, d) {
  const C = (((await store().get("kv/lhq_cal", { type: "json" })) || {}).items) || {};
  return Object.values(C).filter(x => x && !x.del && x.by === personId && x.na && x.d <= d && (x.d2 || x.d) >= d && !(x.leave && x.leave.st === "no")).map(x => ({ all: !!x.all, s: x.s, e: x.e, t: x.t, kind: x.kind }));
}

/* What tutors see in a student's profile (Director's setting, agreed 22 Nov): one switch per part, and a change for one student only.
   Applied here, so a part that's off never reaches a tutor's phone. Parent's name and phone, and date of birth, are off unless the Director turns them on. */
const TSEE_DEF = { about: true, learn: true, health: true, emerg: true, collect: true, parent: false, dob: false, school: true };
const tutorSees = (set, st, f) => { const o = (((set || {}).tseesBy) || {})[st] || {}; if (f in o) return !!o[f]; const g = Object.assign({}, TSEE_DEF, (set || {}).tsees || {}); return !!g[f]; };
const ageOf = dob => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dob || "")); if (!m) return null; const t = mwToday(); let a = +t.slice(0, 4) - +m[1]; if (t.slice(5) < m[2] + "-" + m[3]) a--; return a >= 0 && a < 120 ? a : null; };

/* ===== App feedback (Mockup 13): from the daily reports and More › Report a problem. The sender only ever sees "Received ✓". ===== */
const FB_TY = ["broke", "looks", "slow", "idea"], FB_ST = ["new", "look", "fixed", "wont"];
async function fbPost(req, me) {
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
async function fbGet(req, me) {
  if (!isDirector(me)) return fail("Only the Director looks after app feedback.", 403);
  return json({ items: Object.values((await store().get("kv/lhq_fb", { type: "json" })) || {}).sort((a, b) => b.at - a.at) });
}

/* ===== Announcements (Mockup 13): Normal goes to the bell; Important shows a strip on every page until "Got it". ===== */
const mayAnnounce = p => staff(p) || (p && (p.perms || []).includes("ann"));
async function famKeysOf(p) {
  if (!dbMode() || !p) return [];
  const rows = p.role === "student" ? await q("SELECT name FROM students WHERE person_id = $1 AND NOT del", [p.id])
    : p.role === "parent" ? await q("SELECT s.name FROM guardians g JOIN students s ON s.id = g.student_id WHERE g.parent_id = $1 AND NOT g.del AND NOT s.del", [p.id]) : [];
  return rows.map(r => nk(r.name));
}
async function annFor(a, p) {
  const A = a.aud || "all";
  if (A === "all") return true;
  if (A === "staff") return staff(p);
  if (A === "tutors") return isTutor(p);
  if (A === "students") return p.role === "student";
  if (A === "parents") return p.role === "parent";
  if (A === "fams") { const K = await famKeysOf(p); return K.some(k => (a.fams || []).includes(k)); }
  return false;
}
async function annGet(req, me) {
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
async function annPost(req, me) {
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
async function mailMany(list, subject, text) {
  if (inSbx()) return 0;   // the Sandbox never sends
  const user = envGet("GMAIL_USER"), pass = envGet("GMAIL_APP_PASSWORD"); if (!list.length) return 0;
  if (!user || !pass) throw new Error("Email isn't set up on this Hub");
  const nm = (await import("nodemailer")).default, tr = nm.createTransport({ service: "gmail", auth: { user, pass } });
  for (let i = 0; i < list.length; i += 80) await tr.sendMail({ from: `"${envGet("FROM_NAME") || "LHQ Learning Solutions"}" <${user}>`, to: user, bcc: list.slice(i, i + 80), subject, text });
  return list.length;
}

/* ===== Staff reports (Mockup 14): admin's daily report; the Director's weekly report (internal, never in the board report) ===== */
async function repsGet(req, me) {
  if (!staff(me)) return fail("This part is for LHQ admin.", 403);
  const u = new URL(req.url).searchParams, from = u.get("from") || addDaysIso(mwToday(), -35);
  const A = Object.values((await store().get("kv/lhq_areps", { type: "json" })) || {}).filter(r => r && r.d >= from && (isDirector(me) || r.by === me.id));
  const out = { areps: A.sort((a, b) => b.d.localeCompare(a.d) || a.byN.localeCompare(b.byN)) };
  if (isDirector(me)) out.dreps = Object.values((await store().get("kv/lhq_dreps", { type: "json" })) || {}).sort((a, b) => b.wk.localeCompare(a.wk)).slice(0, 12);
  return json(out);
}
async function repsPost(req, me) {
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
const PLAN_KEYS = ["lhq_bplan", "lhq_partners", "lhq_kids", "lhq_enq", "lhq_board"];
const isBdo = p => can(p, "bdo");
const isAdv = p => !!p && p.role !== "director" && (p.perms || []).includes("advisor");
const planVis = (P, me) => isDirector(me) ? { pp: 1, planner: 1, streams: 1, costs: 1, edit: 1 } : isAdv(me) ? { pp: 1, planner: 1, streams: 1, costs: 1, edit: 0 } : ((((P.items || {}).conf || {}).vis || {})[me.id] || {});
async function planGet(req, me) {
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
async function planPost(req, me) {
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

/* ===== The Business Advisor (Mockups 33–33c): comments on figures, actions, and the board report sent on the 1st or the 3rd =====
   lhq_adv {c: {id: {fig, label, ym, text, by, byId, at, parent, st: open|answered}}, a: {id: {t, owner, ownerId, due, from, st: open|done, at, by, doneAt}}} */
async function advIds() { return (await peopleWhere(p => isAdv(p))).map(p => p.id); }

/* ---------- bank statements (Mockup 34, approved 5 Dec 2026) ----------
   The page reads the PDF and the Director or the Accountant reviews it; this adds the result in one go:
   money out → lhq_spend, money in → lhq_income (family payments as "Fees (from bank)"), month-end balances → lhq_bal (never over a
   figure someone entered), the import, rules and known payers → lhq_bank {imp: {id: {...}}, rules: [...], payers: {payer: student}}.
   Entries carry src "bank" and imp <id>, so an import can be undone. Rows already in (same id) are skipped, so a statement that
   overlaps an earlier one adds nothing twice. */
const BANK_IN = { "Family payment": "Fees (from bank)", "Sublet income (ended)": "Rent from tenant", "Owner money in": "Owner investment", "Loan received": "Loan received", "Other income": "Other income" };
async function bankPost(req, me) {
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
async function helpLib() { await import("../../site/help.js"); return globalThis.HELP; }
const helpEd = me => isDirector(me), helpSug = me => !isDirector(me) && (can(me, "lsc") || can(me, "tcoord"));
async function helpGet(req, me) {
  const H = await helpLib(), u = new URL(req.url), c = (await store().get("kv/lhq_help", { type: "json" })) || {}, M = (await store().get("kv/lhq_helpme", { type: "json" })) || {};
  const out = { c, me: M[me.id] || {}, kind: H.kindOf(me) };
  if (helpEd(me) || helpSug(me)) { const S = (await store().get("kv/lhq_helpsg", { type: "json" })) || {}; out.sg = Object.values(S).filter(x => x && (x.st === "wait" || x.at > Date.now() - 30 * 864e5)).filter(x => helpEd(me) || x.byId === me.id).sort((a, b) => b.at - a.at).slice(0, 60); }
  if (u.searchParams.get("prog") && (isDirector(me) || can(me, "tutors") || can(me, "lsc") || can(me, "tcoord"))) {
    const C = H.content(c), since = Date.now() - 30 * 864e5, all = u.searchParams.get("prog") === "all";
    out.prog = (await getPeople()).filter(p => p && p.active !== false && p.role !== "director" && (all || (p.added || 0) >= since) && (isDirector(me) || can(me, "tutors") || ["student", "parent"].includes(p.role))).map(p => {
      const k = H.kindOf(p), m = M[p.id] || {}, st = H.stepsFor(C, k).filter(x => H.isOn(C, k, "steps") || x.k === "welcome"), done = st.filter(x => (m.gs || {})[x.k] || (x.k === "welcome" && m.ack));
      return { id: p.id, name: p.name, role: p.role, kind: k, added: p.added || 0, seen: p.seen || 0, status: p.status || "", steps: st.length, done: done.length, ack: m.ack || null, v: H.version(C, k), acc: H.ACCEPT.includes(k) }; }).sort((a, b) => b.added - a.added);
  }
  return json(out);
}
async function helpPost(req, me) {
  const H = await helpLib(), b = await req.json().catch(() => ({})), now = Date.now(), txt = (v, n) => String(v == null ? "" : v).slice(0, n);
  const viewing = !!req.headers.get("x-lhq-as");
  const meWrite = async change => { if (viewing) return; await writeKv("lhq_helpme", o => { const n = Object.assign({}, o), m = Object.assign({ gs: {} }, n[me.id]); change(m); n[me.id] = m; return n; }); };
  if (b.action === "ack") {   // Welcome to LHQ: students and parents tick "I understand my part"; staff are shown it
    const c = (await store().get("kv/lhq_help", { type: "json" })) || {}, k = H.kindOf(me), v = H.version(H.content(c), k);
    await meWrite(m => { m.ack = { v, at: now, by: H.ACCEPT.includes(k) ? "tick" : "seen" }; m.gs = Object.assign({}, m.gs, { welcome: now }); });
    return json({ ok: true, ack: { v, at: now } });
  }
  if (b.action === "later") { const c = (await store().get("kv/lhq_help", { type: "json" })) || {}, v = H.version(H.content(c), H.kindOf(me)); await meWrite(m => { m.later = { v, at: now }; }); return json({ ok: true }); }
  if (b.action === "gs") {   // a Getting started step done (or the card hidden)
    const k = txt(b.k, 20); if (!(k in H.STEP) && k !== "hide") return fail("Which step?");
    await meWrite(m => { m.gs = Object.assign({}, m.gs); if (!m.gs[k]) m.gs[k] = now; });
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
async function trkLib() { await import("../../site/trk.js"); return globalThis.TRK; }
const trkMay = me => staff(me) && (isDirector(me) || can(me, "lsc") || can(me, "tutors") || can(me, "students") || can(me, "tcoord"));
function trkSees(T, me, kids) { if (!T || T.del) return false; if (["student", "parent"].includes(me.role)) return !!T.key && kids.includes(T.key); if (trkMay(me)) return true; return isTutor(me) && (nk(T.tutor) === nk(me.name) || T.by === me.name); }
/* an approved spacing: the LHQ default and programmes in Settings; a student's in lhq_trkset (their trackers follow, marked to
   reprint); a tracker's on the tracker itself. Marks already in keep their review. */
async function trkApply(r, me, set) {
  if (r.level === "lhq" || r.level === "prog") {
    await writeKv("lhq_settings", o => { const n2 = Object.assign({}, o), t = Object.assign({}, n2.trk); if (r.level === "lhq") t.rev = r.rev; else t.prog = Object.assign({}, t.prog, { [r.target]: r.rev }); n2.trk = t; return n2; });
    return;
  }
  if (r.level === "stu") await writeKv("lhq_trkset", o => { const n2 = Object.assign({ stu: {}, req: {} }, o); n2.stu = Object.assign({}, n2.stu, { [r.target]: { rev: r.rev, by: me.name, at: Date.now() } }); return n2; });
  await writeKv("lhq_trk", o => { const n2 = Object.assign({}, o);
    Object.values(n2).forEach(T => { if (!T || T.del) return; if ((r.level === "trk" && T.id === r.target) || (r.level === "stu" && T.key === r.target)) n2[T.id] = Object.assign({}, T, { rev: r.rev, rp: Date.now() }); });
    return n2; });
}
async function trkGet(req, me) {
  const A = (await store().get("kv/lhq_trk", { type: "json" })) || {}, kids = kidsOf(me).map(nk);
  const S = (await store().get("kv/lhq_trkset", { type: "json" })) || {}, set = ((await store().get("kv/lhq_settings", { type: "json" })) || {}).trk || {};
  const fam = ["student", "parent"].includes(me.role), R = Object.values(S.req || {});
  const reqs = fam ? [] : R.filter(r => r.byId === me.id || (r.st === "wait" && trkDecider(r, set) === "dir" && isDirector(me)) || (r.st === "wait" && trkDecider(r, set) === "tc" && (can(me, "tcoord") || isDirector(me))) || isDirector(me)).sort((a, b) => b.at - a.at).slice(0, 100);
  return json({ trk: Object.values(A).filter(T => trkSees(T, me, kids)), reqs, stu: fam ? {} : (S.stu || {}), conf: { rev: TRKDEF(set), prog: set.prog || {}, dirOK: set.dirOK !== false, copyMe: set.copyMe !== false } });
}
/* spacing (Mockup 36c, agreed 6 Dec): LHQ default and programme spacing belong to the Director; a student's or a tracker's is the
   Tuition Coordinator's call, unless "Director approves" is on (the default until the TC takes the role fully) or the TC is
   proposing for their own student. The L&S Coordinator and tutors suggest. */
const TRKDEF = set => Array.isArray(set.rev) && set.rev.length >= 2 ? set.rev : [0, 1, 3, 7, 14, 30, 60];
function trkDecider(r, set) { if (r.level === "lhq" || r.level === "prog") return "dir"; if (set.dirOK !== false || r.own) return "dir"; return "tc"; }
async function trkPost(req, me) {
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
async function lscGet(req, me) {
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
  return json({ weeks: W, st: out, steps, bys: X.bys || {}, acks, sg: Object.values(X.sg || {}).filter(x => x && (x.st === "wait" || x.at > Date.now() - 30 * 864e5)) });
}
/* Mockup 38: an L&S session's next steps (lhq_lss, server-only). Steps for the student or parent show in their app and they tick
   them there; steps for a tutor or the coordinator are Today jobs (lhq_jobs) so they tick on their own list. */
const LSS_WHO = ["student", "parent", "me"];
async function lssGive(me, to, what, due) {
  const now = Date.now(), d = mwToday(); let id = "j" + crypto.randomBytes(6).toString("hex");
  await writeKv("lhq_jobs", old => { const o = Object.assign({ items: {} }, old); o.items = Object.assign({}, o.items, { [id]: { id, what, by: me.id, byN: me.name, to: to.id, toN: to.name, d, due, src: "lsc", rep: "", tm: "", at: now, done: {} } }); return o; });
  if (to.id !== me.id) await pushSafe([to.id], "job", { title: `Next step from ${me.name.split(" ")[0]} (L&S)`, body: what + (due ? " · by " + dayL(due) : ""), url: isTutor(to) && !staff(to) ? "/#teach" : "/#home" });
  return id;
}
async function lscPost(req, me) {
  if (!(isDirector(me) || can(me, "lsc") || can(me, "tcoord"))) return fail("For the Learning & Study Coordinator.", 403);
  const b = await req.json().catch(() => ({})), now = Date.now(), st = nk(b.st), text = String(b.text || "").trim().slice(0, 400);
  if (b.action === "tutor") {   /* a check-in copied to the student's tutor */
    const tut = String(b.tutor || "").trim().slice(0, 80); if (!tut || text.length < 3) return fail("Which tutor?");
    const ids = await idsOfTutor(tut).catch(() => []); if (ids.length) await pushSafe(ids, "change", { title: `Learn & Study · ${b.st}`, body: text.slice(0, 140), url: "/#teach" });
    return json({ ok: true, sent: ids.length });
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
async function advPost(req, me) {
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
async function boardSend(ym, by, noNote) {
  await writeKv("lhq_board", o => { const n = Object.assign({ items: {} }, o); n.items = Object.assign({}, n.items); const r = Object.assign({ id: "b" + ym }, n.items["b" + ym]); if (noNote) r.sum = r.sum || ""; r.st = "sent"; r.sentAt = Date.now(); r.sentBy = by; n.items["b" + ym] = r; return n; });
  const ids = await advIds(); const mon = new Date(ym + "-15T12:00:00Z").toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  if (ids.length) await pushSafe(ids, "change", { title: `Board report · ${mon}`, body: "Ready to read and download", url: "/#adv/reports" });
}
/* on the 1st or the 3rd (Settings › Advisor): last month's report goes to the Advisor */
async function boardAuto() {
  const set = ((await store().get("kv/lhq_settings", { type: "json" })) || {}).adv || {}, t = mwToday(), d = +t.slice(8), ym = addDaysIso(t.slice(0, 8) + "01", -1).slice(0, 7);
  if (!(await advIds()).length) return; const B = (((await store().get("kv/lhq_board", { type: "json" })) || {}).items || {})["b" + ym] || {};
  if (B.st === "sent") return; const day = +set.day === 1 ? 1 : 3;
  if (day === 1 && d >= 1 && d < 3 && set.on1 !== "without" && !String(B.sum || "").trim()) return;   /* "with my note": waits for the note, never past the 3rd */
  if (d >= day) await boardSend(ym, "the Hub", !String(B.sum || "").trim());
}
/* ===== Staff pay (Mockup 18): salary, allowances, commission and bonus (each switched on by the Director), staff payslips Prepared → Approved → Received =====
   lhq_spay: {cfg: {personId: {salary, allow: [{name, amt}], prob, comm: {on, from, rates: {tuition, prog, kid}, take4}, bonus: {on, from, items: [{k, label, target, amt, on}]}}}, slips: {"pid|YYYY-MM": {st, snap, by, at, aBy, aAt, sAt}}} */
async function spayGet(req, me) {
  const S = (await store().get("kv/lhq_spay", { type: "json" })) || {}, all = isDirector(me) || can(me, "tpay");
  if (all) return json({ cfg: S.cfg || {}, slips: S.slips || {}, people: (await peopleWhere(p => staff(p) && !isDirector(p))).map(p => ({ id: p.id, name: p.name, perms: p.perms || [] })) });
  if (!staff(me)) return fail("Staff payslips are for LHQ staff.", 403);
  return json({ cfg: { [me.id]: (S.cfg || {})[me.id] || null }, slips: Object.fromEntries(Object.entries(S.slips || {}).filter(([k, v]) => k.startsWith(me.id + "|") && v.st !== "prepared")) });
}
async function spayPost(req, me) {
  const b = await req.json().catch(() => ({})), now = Date.now(), pid = String(b.pid || ""), m = String(b.m || ""), key = pid + "|" + m;
  if (b.action === "cfg") {
    if (!isDirector(me)) return fail("Only the Director sets staff pay.", 403);
    const c = b.cfg || {}, N = v => Math.max(0, Math.min(1e9, Math.round(+v || 0))), D8 = v => /^\d{4}-\d{2}-\d{2}$/.test(v || "") ? v : "";
    const v = { salary: N(c.salary), prob: D8(c.prob), allow: (Array.isArray(c.allow) ? c.allow : []).slice(0, 10).map(a => ({ name: String(a.name || "").slice(0, 40), amt: N(a.amt) })).filter(a => a.name),
      comm: { on: !!(c.comm || {}).on, from: D8((c.comm || {}).from), take4: !!(c.comm || {}).take4, rates: { tuition: N(((c.comm || {}).rates || {}).tuition), prog: N(((c.comm || {}).rates || {}).prog), kid: N(((c.comm || {}).rates || {}).kid) } },
      bonus: { on: !!(c.bonus || {}).on, from: D8((c.bonus || {}).from), items: (Array.isArray((c.bonus || {}).items) ? c.bonus.items : []).slice(0, 10).map(x => ({ k: String(x.k || "").slice(0, 20), label: String(x.label || "").slice(0, 60), target: +x.target || 0, amt: N(x.amt), on: !!x.on })) } };
    let was = null; await writeKv("lhq_spay", old => { const o = Object.assign({}, old); o.cfg = Object.assign({}, o.cfg); was = o.cfg[pid] || null; o.cfg[pid] = v; return o; });
    const who = ((await peopleWhere(p => p.id === pid))[0] || {}).name || pid, ch = [];
    if (!was || was.salary !== v.salary) ch.push(`salary ${money(v.salary)}`); if (!was || !!(was.comm || {}).on !== v.comm.on) ch.push(`commission ${v.comm.on ? "on" : "off"}`); if (!was || !!(was.bonus || {}).on !== v.bonus.on) ch.push(`bonus ${v.bonus.on ? "on" : "off"}`);
    if (ch.length) await act(me, "pay", "spay.cfg", `${who}'s pay: ${ch.join(", ")}`, "spay", pid);
    return json({ ok: true });
  }
  if (!/^\d{4}-\d{2}$/.test(m) || !pid) return fail("Which payslip?");
  if (b.action === "sign") {
    if (me.id !== pid) return fail("Only the person it's for can do this.", 403);
    let bad = ""; await writeKv("lhq_spay", old => { const o = Object.assign({}, old); o.slips = Object.assign({}, o.slips); const s = o.slips[key]; if (!s || s.st === "prepared") { bad = "That payslip isn't approved yet."; return o; } o.slips[key] = Object.assign({}, s, { st: "signed", sAt: now }); return o; });
    return bad ? fail(bad, 409) : json({ ok: true });
  }
  if (!(isDirector(me) || can(me, "tpay"))) return fail("You don't have permission for payslips.", 403);
  if (b.action === "prepare") {
    if (pid === me.id && !isDirector(me)) return fail("Someone else prepares your own payslip.", 403);
    const sn = b.snap || {}, lines = (Array.isArray(sn.lines) ? sn.lines : []).slice(0, 40).map(l => ({ t: String(l.t || "").slice(0, 80), s: String(l.s || "").slice(0, 300), amt: Math.round(+l.amt || 0), k: String(l.k || "").slice(0, 20) }));
    const snap = { name: String(sn.name || "").slice(0, 80), m, lines, total: lines.reduce((a, l) => a + l.amt, 0) }, dir = isDirector(me);
    await writeKv("lhq_spay", old => { const o = Object.assign({}, old); o.slips = Object.assign({}, o.slips); o.slips[key] = Object.assign({}, o.slips[key], { st: dir ? "confirmed" : "prepared", snap, by: me.name, at: now }, dir ? { aBy: me.name, aAt: now } : {}); return o; });
    if (!dir) await pushSafe(await idsOfStaff("director"), "pay", { title: `Staff payslip to approve · ${snap.name}`, body: `${monthL(m)} · ${money(snap.total)}`, url: "/#spay" });
    else await pushSafe([pid], "pay", { title: "Your payslip is ready", body: `${monthL(m)} · ${money(snap.total)}`, url: "/#mypay" });
    await act(me, "pay", "spay.prepare", `${snap.name} · ${monthL(m)} payslip ${dir ? "approved" : "prepared"} · ${money(snap.total)}`, "spay", key);
    return json({ ok: true });
  }
  if (b.action === "approve" || b.action === "reopen") {
    if (b.action === "approve" && !isDirector(me)) return fail("Only the Director approves payslips.", 403);
    let x = null; await writeKv("lhq_spay", old => { const o = Object.assign({}, old); o.slips = Object.assign({}, o.slips); const s = o.slips[key]; if (!s) return o;
      if (b.action === "reopen" && !(isDirector(me) || s.st === "prepared")) return o;
      x = b.action === "approve" ? Object.assign({}, s, { st: "confirmed", aBy: me.name, aAt: now }) : null; if (x) o.slips[key] = x; else delete o.slips[key]; return o; });
    if (x) await pushSafe([pid], "pay", { title: "Your payslip is ready", body: `${monthL(m)} · ${money(x.snap.total)}`, url: "/#mypay" });
    return json({ ok: true });
  }
  return fail("Unknown action.");
}

export default async (req, context) => squeeze(req, await handle(req, context));
/* the scheduler's key: worked out from LHQ_SECRET, so there's nothing extra to set up; LHQ_TICK_KEY replaces it if set */
export const tickKey = () => process.env.LHQ_TICK_KEY || crypto.createHash("sha256").update("lhq-tick|" + secret()).digest("base64url").slice(0, 24);
async function handle(req, context) {
  site = (context && context.deploy && context.deploy.context) || "production"; siteName = whichSite(req, context);
  if (!secret()) return fail("LHQ Hub isn't set up yet: add LHQ_SECRET in Netlify's environment variables.", 500);
  /* the live Hub never runs without its Supabase database: a missing address would otherwise start an empty Hub elsewhere */
  if (!dbMode() && !testSite() && !isPreview() && !testStore) return fail("LHQ Hub isn't connected to its database: add DATABASE_URL (Supabase) in Netlify's environment variables.", 503);
  storeOnDb = await usesDbStore();
  const path = new URL(req.url).pathname.replace(/^\/api\/hub\/?/, "").replace(/\/$/, "");
  try {
    if (req.method === "GET" && path === "people") return await people(req);
    if (req.method === "POST" && path === "setup") return await setup(req);
    if (req.method === "POST" && path === "login") return await login(req);
    if (req.method === "POST" && path === "recover") return await recover(req);
    if (req.method === "GET" && /^cal\//.test(path)) return await calFeed(path);
    if (req.method === "GET" && path === "mpub") return await mpubGet(req);
    if (req.method === "POST" && path === "mpub") return await mpubPost(req, req.headers.get("x-nf-client-connection-ip") || req.headers.get("x-forwarded-for") || "");
    /* the timed reminders from an outside scheduler (a preview has no Netlify timer): /api/hub/tick?key=… at 07:00 and 16:00 */
    if (path === "tick") {
      const k = new URL(req.url).searchParams.get("key") || "";
      if (!k || k.length !== tickKey().length || !crypto.timingSafeEqual(Buffer.from(k), Buffer.from(tickKey()))) return fail("Not allowed.", 403);
      const r = await pushTick(null, Date.now()); return json({ ok: true, hour: r && r.hour, sent: r && r.sent ? r.sent.length : 0, skipped: r && r.skipped });
    }
    /* sign-in with a password (database on) */
    const ua = req.headers.get("user-agent") || "", ip = req.headers.get("x-nf-client-connection-ip") || req.headers.get("x-forwarded-for") || "";
    if (req.method === "POST" && ["signin", "code", "dircode", "password"].includes(path)) {
      if (!dbMode()) return fail("Passwords arrive with the shared records' database.", 410);
      const b = await req.json().catch(() => ({}));
      if (path === "signin") return json(await A.signIn(Object.assign({}, b, { ua })));
      if (path === "code") return json(await A.useCode({ code: b.code, ip }));
      if (path === "dircode") return json(await A.directorCode({ code: b.code, ip }));
      return json(await A.choosePassword(Object.assign({}, b, { ua })));
    }
    let me = await whoIs(req);
    if (!me) return fail("Please sign in again.", 401);
    /* the Business Advisor (Mockup 33): reads everything, changes nothing; comments are the one thing they send */
    if (isAdv(me) && req.method !== "GET" && !["advc", "account", "push", "fb", "signout", "help"].includes(path) && !(path === "people" && ((await req.clone().json().catch(() => ({}))).action === "list"))) return fail("Advisor view: read only.", 403);
    /* the Sandbox: the Director only; it can be seen as one of the real staff or tutors */
    if (req.headers.get("x-lhq-sbx") === "1") {
      if (!inSbx()) { if (!isDirector(me)) return fail("The Sandbox is for the Director.", 403); return await SBX.run({ dir: me }, () => handle(req, context)); }
      if (req.method === "POST" && ["people", "account", "move", "store", "demo", "restore", "setup", "password"].includes(path) && !(path === "people" && ((await req.clone().json().catch(() => ({}))).action === "list"))) return fail("Not in the Sandbox: this changes the real Hub.", 409);
      const as = req.headers.get("x-lhq-as");
      if (as && as !== me.id) { const p = (await getPeople()).find(x => x.id === as && x.active !== false && !["student", "parent", "director"].includes(x.role)); if (!p) return fail("That person can't be viewed in the Sandbox.", 404); me = Object.assign({}, p); }
    }
    if (req.method === "POST" && path === "sbx") return await sbxPost(req, me);
    if (req.method === "GET" && path === "state") return await state(req, me);
    if (req.method === "GET" && path === "fullbackup") return await fullBackup(me);
    if (req.method === "GET" && path === "rev") return await rev(req, me);
    if (req.method === "GET" && path === "tutor") return await tutorGet(me);
    if (req.method === "GET" && path === "master") return await masterGet(req, me);
    if (req.method === "GET" && path === "content") return await contentGet(me);
    if (req.method === "GET" && path === "place") return await placeGet(me);
    if (req.method === "POST" && path === "place") return await placePost(req, me);
    if (req.method === "POST" && path === "cmp") return await cmpPost(req, me);
    if (req.method === "GET" && path === "cmp") return await cmpMine(me);
    if (req.method === "GET" && path === "team") return await teamGet(req, me);
    if (req.method === "GET" && path === "mara") { if (!(await gOn("mara", me))) return NOT_ON(); if (isTutor(me) || ["student", "parent"].includes(me.role)) return await maraGet(me); return json({ ses: await maraFor(me.name, "tutor") }); }
    if (req.method === "POST" && path === "advc") return await advPost(req, me);
    if (req.method === "POST" && path === "bank") return await bankPost(req, me);
    if (req.method === "GET" && path === "help") return await helpGet(req, me);
    if (req.method === "POST" && path === "help") return await helpPost(req, me);
    if (req.method === "GET" && path === "trk") { if (!(await gOn("trk", me))) return NOT_ON(); return await trkGet(req, me); }
    if (req.method === "POST" && path === "trk") { if (!(await gOn("trk", me))) return NOT_ON(); return await trkPost(req, me); }
    if (req.method === "GET" && path === "lsc") { if (!(await gOn("lsc", me))) return NOT_ON(); return await lscGet(req, me); }
    if (req.method === "POST" && path === "lscx") { if (!(await gOn("lsc", me))) return NOT_ON(); return await lscPost(req, me); }
    if (req.method === "POST" && path === "mara") { if (!(await gOn("mara", me))) return NOT_ON(); return await maraPost(req, me); }
    if (req.method === "POST" && path === "team") return await teamPost(req, me);
    if (req.method === "GET" && path === "gates") { const G = await gate(); return json({ g: Object.fromEntries(G.F.map(f => [f.k, { on: G.on(f.k, me), st: G.stage(f.k) }])) }); }
    if (req.method === "POST" && path === "content") return await contentPost(req, me);
    if (req.method === "POST" && path === "tutor") return await tutorPost(req, me);
    if (req.method === "POST" && path === "sync") return await sync(req, me);
    if (req.method === "POST" && path === "people") return await managePeople(req, me);
    if (req.method === "POST" && path === "account") { if (!dbMode()) return fail("Not available yet.", 410); return json(await A.account(me, await req.json().catch(() => ({})), ua)); }
    if (req.method === "GET" && path === "trash") return await trash(req, me);
    if (req.method === "POST" && path === "restore") return await restore(req, me);
    if (req.method === "POST" && path === "demo") return await demo(req, me);
    if (req.method === "POST" && path === "move") return await movePost(req, me);
    if (req.method === "POST" && path === "fx") return await fxPost(req, me);
    if (req.method === "POST" && path === "reset") return await reset(req, me);
    if (req.method === "POST" && path === "store") return await hubStore(req, me);
    if (req.method === "POST" && path === "confirm") return await confirmSession(req, me);
    if (req.method === "POST" && path === "makeup") return await decideMakeup(req, me);
    if (req.method === "POST" && path === "req") return await decideReq(req, me);
    if (req.method === "POST" && path === "clash") return await clashAction(req, me);
    if (req.method === "POST" && path === "tt") return await ttPost(req, me);
    if (req.method === "POST" && path === "asks") return await asksPost(req, me);
    if (req.method === "POST" && path === "school") return await schoolPost(req, me);
    if (req.method === "GET" && path === "family") return await familyGet(me);
    if (req.method === "POST" && path === "prof") return await profPost(req, me);
    if (req.method === "POST" && path === "pic") return await picPost(req, me);
    if (req.method === "GET" && path === "pics") return await picsGet(req, me);
    if (req.method === "GET" && path === "bdays") return await bdaysGet(me);
    if (req.method === "POST" && path === "wish") return await wishPost(req, me);
    if (req.method === "POST" && path === "flagdone") return await flagDone(req, me);
    if (req.method === "POST" && path === "rename") return await renameAll(req, me);
    if (req.method === "GET" && path === "stuview") return await stuView(new URL(req.url).searchParams.get("k") || "", me);
    if (req.method === "POST" && path === "family") return await familyPost(req, me);
    if (req.method === "POST" && path === "confirmer") return await setConfirmer(req, me);
    if (req.method === "POST" && path === "exams") return await examsPost(req, me);
    if (req.method === "POST" && path === "kpi") return await kpiPost(req, me);
    if (req.method === "GET" && path === "kpi") return await kpiGet(req, me);
    if (req.method === "POST" && path === "pay") return await payPost(req, me);
    if (req.method === "GET" && path === "pay") return await payGet(req, me);
    if (req.method === "GET" && path === "activity") return await activityList(req, me);
    if (req.method === "GET" && path === "jobs") return await jobsGet(req, me);
    if (req.method === "GET" && path === "spay") return await spayGet(req, me);
    if (req.method === "POST" && path === "spay") return await spayPost(req, me);
    if (req.method === "GET" && path === "plan") return await planGet(req, me);
    if (req.method === "POST" && path === "plan") return await planPost(req, me);
    if (req.method === "GET" && path === "fb") return await fbGet(req, me);
    if (req.method === "POST" && path === "fb") return await fbPost(req, me);
    if (req.method === "GET" && path === "ann") return await annGet(req, me);
    if (req.method === "POST" && path === "ann") return await annPost(req, me);
    if (req.method === "GET" && path === "reps") return await repsGet(req, me);
    if (req.method === "POST" && path === "reps") return await repsPost(req, me);
    if (req.method === "POST" && path === "jobs") return await jobsPost(req, me);
    if (req.method === "GET" && path === "cal") return await calGet(req, me);
    if (req.method === "POST" && path === "cal") return await calPost(req, me);
    if (path === "push") return await pushRoute(req, me);
    return fail("Not found.", 404);
  } catch (e) {
    if (e instanceof A.AuthError) return json(Object.assign({ error: e.message }, e.extra), e.status);
    console.error(e);
    return fail("Something went wrong on the server. Try again.", 500);
  }
}

export const config = { path: "/api/hub/*" };

/* ---------- Phone notifications (Web Push) ----------
   Keys: LHQ_VAPID_PUBLIC and LHQ_VAPID_PRIVATE in Netlify's environment variables (never in the code).
   kv lhq_push: {personId: {subs: [{endpoint, keys, ua, at}], prefs: {off: {kind: true}, quiet: [from, to], summary}, q: [held messages]}}
   kv lhq_pushlog: {"date|person|what": 1} so a timed reminder goes once. Nothing is sent for what someone did themselves. */
const PUSH_KINDS = {
  tutor: [["ann", "Announcements"], ["job", "Jobs given to you"], ["cal", "Calendar invites and leave"], ["notice", "Absent or late"], ["decided", "Make-ups and requisitions decided"], ["dispute", "Not right on a session"], ["report", "Daily report"]],
  staff: [["ann", "Announcements"], ["fb", "App problems"], ["rep", "Reports that need you"], ["job", "Jobs given and ticked"], ["cal", "Calendar invites and leave"], ["notice", "Absent or late today"], ["settle", "To settle"], ["confirm", "Make-ups to confirm"], ["req", "Requisitions to approve"]],
  family: [["ann", "Announcements from LHQ"], ["sreport", "Today's report"], ["sra", "SRAs and take-home sheets"], ["change", "Session changes"], ["answer", "Your tutor answered"]],
};
const URGENT = new Set(["notice", "change", "dispute", "settle"]);   // these come at once even with the morning summary
let pushSender = null;
export const _setPushSender = f => { pushSender = f; };
const vapidKeys = () => ({ pub: envGet("LHQ_VAPID_PUBLIC") || "", priv: envGet("LHQ_VAPID_PRIVATE") || "" });
const kindsFor = p => (staff(p) ? PUSH_KINDS.staff : []).concat(isTutor(p) ? PUSH_KINDS.tutor.filter(k => !(staff(p) && ["notice", "job", "cal", "ann"].includes(k[0]))) : []).concat(p.role === "student" || p.role === "parent" ? PUSH_KINDS.family.filter(k => !(p.role === "parent" && k[0] === "sreport")) : []);
const mwHM = () => { const d = new Date(Date.now() + TZ_MS); return String(d.getUTCHours()).padStart(2, "0") + ":" + String(d.getUTCMinutes()).padStart(2, "0"); };
const inQuiet = (q, t = mwHM()) => { const [a, b] = q || ["21:00", "07:00"]; return a <= b ? t >= a && t < b : t >= a || t < b; };
async function sendPush(sub, payload) {
  if (pushSender) return pushSender(sub, payload);
  const k = vapidKeys(); if (!k.pub || !k.priv) return { skipped: true };
  webpush.setVapidDetails("mailto:learnhqes@gmail.com", k.pub, k.priv);
  return webpush.sendNotification(sub, JSON.stringify(payload), { TTL: 12 * 3600 });
}
/* send to these people (ids), for this kind; held for later in quiet hours, or for the morning summary when not urgent */
async function pushTo(ids, kind, msg, opts = {}) {
  if (inSbx()) return 0;
  ids = [...new Set((ids || []).filter(Boolean))]; if (!ids.length) return 0;
  const all = (await store().get("kv/lhq_push", { type: "json" })) || {}, gone = {}, hold = {}; let n = 0;
  for (const id of ids) {
    const P = all[id]; if (!P || !(P.subs || []).length) continue;
    const pr = P.prefs || {}; if ((pr.off || {})[kind]) continue;
    if (!opts.now && (inQuiet(pr.quiet) || (pr.summary && !URGENT.has(kind)))) { (hold[id] = hold[id] || []).push(Object.assign({ kind, at: Date.now() }, msg)); continue; }
    for (const sub of P.subs) {
      try { await sendPush({ endpoint: sub.endpoint, keys: sub.keys }, Object.assign({ tag: kind }, msg)); n++; }
      catch (e) { if (e && (e.statusCode === 404 || e.statusCode === 410)) (gone[id] = gone[id] || []).push(sub.endpoint); else console.error("push", e && e.statusCode, e && e.body); }
    }
  }
  if (Object.keys(gone).length || Object.keys(hold).length) await writeKv("lhq_push", old => { const o = Object.assign({}, old);
    Object.entries(gone).forEach(([id, L]) => { if (o[id]) o[id] = Object.assign({}, o[id], { subs: (o[id].subs || []).filter(s => !L.includes(s.endpoint)) }); });
    Object.entries(hold).forEach(([id, L]) => { if (o[id]) o[id] = Object.assign({}, o[id], { q: (o[id].q || []).concat(L).slice(-30) }); });
    return o; });
  return n;
}
const pushSafe = (...a) => pushTo(...a).catch(e => console.error("push failed", e));
/* who to tell */
async function peopleWhere(f) { return (await getPeople()).filter(p => p && p.active !== false && f(p)); }
const idsOfTutor = async name => (await peopleWhere(p => isTutor(p) && nk(p.name) === nk(name))).map(p => p.id);
const idsOfStaff = async perm => (await peopleWhere(p => staff(p) && (perm === "director" ? isDirector(p) : can(p, perm || "tutors")))).map(p => p.id);
async function covering(me) { return isDirector(me) && (await peopleWhere(p => staff(p) && !isDirector(p) && (p.perms || []).includes("acct"))).length ? " · Director covering" : ""; }
async function moneyIds() { return [...new Set([...(await peopleWhere(p => staff(p) && !isDirector(p) && (p.perms || []).includes("acct"))).map(p => p.id), ...(await idsOfStaff("director"))])]; }
async function idsOfFamily(stKey, who = "both") {
  if (!dbMode()) return [];
  const rows = await q("SELECT id, name, person_id FROM students WHERE NOT del", []), st = rows.filter(r => nk(r.name) === stKey);
  const out = []; for (const r of st) { if (who !== "parent" && r.person_id) out.push(r.person_id);
    if (who !== "student") (await q("SELECT parent_id FROM guardians WHERE student_id = $1 AND NOT del", [r.id])).forEach(g => out.push(g.parent_id)); }
  return out;
}
async function pushRoute(req, me) {
  if (req.method === "GET") {
    const P = ((await store().get("kv/lhq_push", { type: "json" })) || {})[me.id] || {};
    return json({ key: vapidKeys().pub || null, kinds: kindsFor(me), prefs: Object.assign({ off: {}, quiet: ["21:00", "07:00"], summary: false }, P.prefs || {}), devices: (P.subs || []).map(s => ({ endpoint: s.endpoint, ua: s.ua || "", at: s.at || 0 })) });
  }
  const b = await req.json().catch(() => ({}));
  if (b.action === "subscribe") {
    const sub = b.sub || {}; if (!/^https:\/\//.test(String(sub.endpoint || "")) || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) return fail("That device couldn't be added.");
    await writeKv("lhq_push", old => { const o = Object.assign({}, old), P = Object.assign({ subs: [] }, o[me.id]);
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
    await writeKv("lhq_push", old => { const o = Object.assign({}, old); o[me.id] = Object.assign({ subs: [] }, o[me.id], { prefs: Object.assign({}, (o[me.id] || {}).prefs, { off, quiet: qt, summary: !!b.summary }) }); return o; });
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
  site = (context && context.deploy && context.deploy.context) || "production"; if (context && context.site) siteName = context.site.name || siteName;
  storeOnDb = await usesDbStore();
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
  await import("../../site/schedule.js"); await schedSet(); const S = globalThis.SCHED;
  const students = dbMode() ? await q("SELECT name, person_id FROM students WHERE NOT del AND person_id IS NOT NULL", []) : [];
  /* each student's reminder hours (Settings › Reminders): SRA days default 07:00; "off" only where LHQ allows it */
  const remH = (pid, kind, dflt) => { const v = (((all[pid] || {}).prefs || {}).rem || {})[kind]; return v === undefined || v === "" ? dflt : v === "off" ? -1 : +v; };
  const sraNow = students.filter(r => remH(r.person_id, "sra", 7) === h);
  if (top && sraNow.length) {
    await import("../../site/sra.js"); const SR = await sraSetup(globalThis.SRA);
    const logs = (await store().get("kv/lhq_logs", { type: "json" })) || {}, E = Object.values(logs.e || {}).filter(e => e && !e.x), done = (await store().get("kv/lhq_sradone", { type: "json" })) || {};
    const L = SR.build(S.items(await getCards(), t, 45).map(it => ({ k: it.k, days: it.days, a: it.pa, b: it.b, st: it.st, sub: it.sub, periods: it.periods, x: it.x })), E, t)
      .filter(x => x.doOn === t && !done[[x.k, x.topic, x.stage].join("|")] && (x.pack ? x.pack.on < t : x.given && x.status !== "in"));
    for (const r of sraNow) { const mine = L.filter(x => nk(x.st) === nk(r.name)); if (!mine.length) continue;
      await once(`${t}|${r.person_id}|sra`, () => pushTo([r.person_id], "sra", { title: mine.length === 1 ? `${mine[0].topic} R${mine[0].stage} today` : `${mine.length} SRAs today`, body: [...new Set(mine.map(x => x.sub))].join(", "), url: mine.some(x => x.pack) ? "/#me/practice/pack" : "/#me/practice" })); }
    /* follow-ups: the day before and the day itself, until a result closes them (retest mark, or the next SRA on the topic) */
    const FU = Object.values((await store().get("kv/lhq_fu", { type: "json" })) || {}).filter(f => f && !f.x && (f.by === t || f.by === S.addDays(t, 1)) && !(f.act === "retest" ? f.res : E.some(e => e.ty === "r" && e.k === f.k && nk(e.tk) === nk(f.tk) && e.d > f.set && e.h !== "m" && e.sc !== "" && e.sc != null)));
    const FUN = { retest: "Retest", reteach: "Reteach", take: "Take-home sheets" };
    for (const r of sraNow) for (const f of FU.filter(f => f.k.split("|")[0] === nk(r.name)))
      await once(`${t}|${r.person_id}|fu|${f.id}`, () => pushTo([r.person_id], "sra", { title: `${FUN[f.act] || "Follow-up"} ${f.by === t ? "today" : "tomorrow"}: ${f.tk}`, body: `${f.sub}${f.foc ? " · focus: " + f.foc : ""}`, url: "/#me/practice" }));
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
  if (top && h >= 8 && h <= 19 && students.length) {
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
const PROF_SEC = {
  student: { about: ["goals", "interests", "note"], learn: ["best", "hard", "note"], exams: ["note"], avail: ["times", "note"], bday: ["off"] },
  parent: { collect: ["mode", "who", "note"], health: ["t"], photo: ["v"], emerg: ["n", "p"], family: ["g2", "g2p", "g2e", "pays", "reports"], avail: ["times", "note"] },
  self: { det: ["dob", "phone", "email", "area", "en", "ep"], about: ["bio"], quals: ["L"], weak: ["L"], avail: ["term", "hol", "max", "how", "areas"], bday: ["off"] } };
function profClean(sec, fields, x) {
  const o = {}; (fields || []).forEach(f => { const v = (x || {})[f];
    if (Array.isArray(v)) o[f] = v.slice(0, 80).map(y => typeof y === "object" && y ? { t: txt0(y.t, 120), ok: y.ok ? 1 : 0 } : txt0(y, 120)).filter(y => typeof y === "object" ? y.t : y);
    else if (typeof v === "number" || typeof v === "boolean") o[f] = typeof v === "boolean" ? (v ? 1 : 0) : Math.max(0, Math.min(999, Math.round(v)));
    else if (v != null) o[f] = txt0(v, 600); });
  if (o.dob && !/^\d{4}-\d{2}-\d{2}$/.test(o.dob)) delete o.dob;
  return o;
}
/* profile pictures: small JPEGs (the phone shrinks them first), kept apart from the profiles so lists stay light.
   Who: "p:<name>" a person (themselves, or LHQ), "s:<student>" a student (the student, their parent, or LHQ). */
const PIC_MAX = 60000;
async function picMay(me, id, write) {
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
async function picPost(req, me) {
  const b = await req.json().catch(() => ({})), id = String(b.id || ""), d = String(b.d || "");
  if (!(await picMay(me, id, true))) return fail("You can't change that picture.", 403);
  if (d && (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(d) || d.length > PIC_MAX)) return fail("That picture is too large. Try another one.");
  const at = Date.now();
  if (d) await store().setJSON("pic/" + id, { d, at, by: me.name }); else await store().delete("pic/" + id).catch(() => {});
  await writeKv("lhq_prof", old => { const o = Object.assign({}, old), P = Object.assign({}, o[id]); P.pic = d ? { at, by: me.name } : null; o[id] = P; return o; });
  return json({ ok: true, at: d ? at : 0 });
}
async function picsGet(req, me) {
  const ids = String(new URL(req.url).searchParams.get("ids") || "").split(",").map(x => x.trim()).filter(Boolean).slice(0, 40), out = {};
  for (const id of ids) { if (!(await picMay(me, id, false))) continue; const r = await store().get("pic/" + id, { type: "json" }).catch(() => null); if (r && r.d) out[id] = { d: r.d, at: r.at }; }
  return json({ pics: out });
}
async function profPost(req, me) {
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
const ageOn = (dob, d) => { const a = +d.slice(0, 4) - +dob.slice(0, 4); return d.slice(5) < dob.slice(5) ? a - 1 : a; };
/* the day a birthday falls on in a year (29 Feb on 28 Feb when it isn't a leap year) */
const bdayIn = (dob, y) => { let md = dob.slice(5); if (md === "02-29" && !(y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0))) md = "02-28"; return y + "-" + md; };
async function bdayList(me) {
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
async function bdaysGet(me) { return json(Object.assign({ ok: true }, await bdayList(me))); }
/* a student a tutor flagged in a daily report: LHQ marks it dealt with (or opens it again), with a note */
async function flagDone(req, me) {
  if (!(isDirector(me) || can(me, "students") || can(me, "tutors"))) return fail("Only LHQ can deal with flags.", 403);
  const b = await req.json().catch(() => ({})), rid = String(b.id || "");
  let found = false;
  await writeKv("lhq_treps", old => { const o = Object.assign({ e: {} }, old), r = (o.e || {})[rid]; if (!r || !r.flag) return o;
    found = true; r.flag = Object.assign({}, r.flag, b.open ? { done: null } : { done: { by: me.name, at: Date.now(), note: txt0(b.note, 300) } }); r.at = Date.now(); o.e[rid] = r; return o; });
  if (!found) return fail("That flag isn't here any more.", 404);
  await act(me, "teaching", b.open ? "flag.open" : "flag.done", b.open ? "Opened a flag again" : "Dealt with a flag", "treps", rid, {});
  return json({ ok: true });
}
async function wishPost(req, me) {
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

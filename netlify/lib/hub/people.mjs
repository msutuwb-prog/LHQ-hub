// LHQ Hub server, part: people (split from netlify/functions/hub.mjs; see that file for the storage notes)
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
import { SETTINGS_DEFAULT, TZ_MS, can, canon, dbMode, fail, getPeople, inSbx, isDirector, json, mergeSpend, people, pub, readAll, staff, store, writeDocs } from "./core.mjs";
import { isTutor, nk, writeKv } from "./data.mjs";
import { covering, idsOfFamily, idsOfStaff, idsOfTutor, pushSafe } from "./push.mjs";
import { examPack, sraSetup } from "./tutors.mjs";
import { CAL_DEF, calPath, schoolRow } from "./tc.mjs";


/* ---------- Activity: one line for everything done in the Hub, by whom (database on). Never stops a save if it fails. ---------- */
export const WORDT = { quote: "quote", invoice: "invoice", receipt: "receipt", card: "tuition card" };
export const money = n => "MWK " + Math.round(Number(n) || 0).toLocaleString("en-US");
export const dayL = d => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || "")); if (!m) return d || ""; const t = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][t.getUTCDay()]} ${+m[3]} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+m[2] - 1]}`; };
export const docName = d => `${WORDT[d.type || "quote"] || "document"} ${d.number || ""}`.trim() + (d.student || d.name ? " · " + (d.student || d.name) : "");
export const monthL = m => { const [y, n] = String(m || "").split("-"); return n ? ["January","February","March","April","May","June","July","August","September","October","November","December"][+n - 1] + " " + y : String(m || ""); };
export async function act(me, area, action, summary, entity, entityId, data) {
  if (!dbMode() || !me || inSbx()) return;
  try { await q("INSERT INTO activity (id, actor_id, action, area, entity, entity_id, summary, data) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
    ["ac" + crypto.randomBytes(8).toString("hex"), me.id && /^p/.test(me.id) ? me.id : null, action, area, entity || null, entityId || null, String(summary).slice(0, 300), JSON.stringify(Object.assign({ who: me.name }, me.hat ? { hat: me.hat } : {}, data || {}))]); }
  catch (e) { console.error("activity", e.message); }
}
export const AREA_SEE = { documents: () => true, students: () => true, teaching: () => true, sessions: () => true, people: () => true, settings: () => true,
  money: p => can(p, "spend") || can(p, "pl"), budgets: p => can(p, "pl"), pay: p => isDirector(p) || can(p, "tpay") };
export async function activityList(req, me) {
  if (!staff(me)) return fail("Only LHQ admin can see activity.", 403);
  if (!dbMode()) return json({ rows: [], off: true });
  const u = new URL(req.url).searchParams, from = u.get("from") || "1970-01-01", area = u.get("area") || "", who = u.get("who") || "", before = u.get("before") || "";
  /* D3: History. ent = one record's own changes (a document, a payment, a student: with name, every line that names them); s = search */
  const ent = String(u.get("ent") || "").slice(0, 80), nm = String(u.get("name") || "").trim().slice(0, 80), srch = String(u.get("s") || "").trim().slice(0, 80);
  if (!ent && !isDirector(me) && u.get("page") === "history") return fail("History is the Director's. Each record has its own History.", 403);
  const like = v => "%" + v.replace(/[\\%_]/g, m => "\\" + m) + "%";
  const areas = Object.keys(AREA_SEE).filter(a => AREA_SEE[a](me) && (!area || area.split(",").includes(a)));
  const rows = await q(`SELECT a.id, a.action, a.area, a.entity, a.entity_id, a.summary, a.created_at, a.data, coalesce(p.name, a.data->>'who', 'LHQ Hub') || coalesce(' (as ' || (a.data->>'hat') || ')', '') AS who, p.role
    FROM activity a LEFT JOIN people p ON p.id = a.actor_id
    WHERE NOT a.del AND a.area = ANY($1) AND a.created_at >= $2::timestamptz AND ($3 = '' OR coalesce(p.name, a.data->>'who') = $3) AND ($4 = '' OR a.created_at < $4::timestamptz)
      AND ($5 = '' OR a.entity_id = $5 OR ($6 <> '' AND a.summary ILIKE $6)) AND ($7 = '' OR a.summary ILIKE $7 OR coalesce(p.name, a.data->>'who', '') ILIKE $7)
    ORDER BY a.created_at DESC, a.id LIMIT 300`, [areas, from, who, before, ent, ent && nm ? like(nm) : "", srch ? like(srch) : ""]);
  if (ent) return json({ rows });
  const people = (await q(`SELECT DISTINCT coalesce(p.name, a.data->>'who') AS n FROM activity a LEFT JOIN people p ON p.id = a.actor_id WHERE a.area = ANY($1) AND NOT a.del ORDER BY 1`, [areas])).map(r => r.n).filter(Boolean);
  // who did how much in the period (all of them, not only the rows sent), for Who was active
  const counts = (await q(`SELECT coalesce(p.name, a.data->>'who') AS who, p.role, count(*)::int AS n FROM activity a LEFT JOIN people p ON p.id = a.actor_id
    WHERE NOT a.del AND a.area = ANY($1) AND a.created_at >= $2::timestamptz GROUP BY 1, 2 ORDER BY n DESC LIMIT 2000`, [areas, from])).filter(r => r.who);
  return json({ rows, people, areas, counts });
}

/* what a save did, in words: documents, money, students, lists, logs imported */
export async function syncActivity(me, writes, kvIn, kvOld, merged) {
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
export async function decideMakeup(req, me) {
  if (!can(me, "tutors")) return fail("You don't have permission to confirm make-ups.", 403);
  const b = await req.json().catch(() => ({})), id = String(b.id || ""), cur = ((await store().get("kv/lhq_makeups", { type: "json" })) || {})[id];
  if (b.action === "book") {   // D2: LHQ books a make-up itself (Calendar › By tutor, Sessions owed): confirmed at once, the tutor is told
    const hm = t => /^\d{2}:\d{2}$/.test(String(t || "")), k = String(b.k || "").toLowerCase(), [st, sub] = k.split("|"), tutor = String(b.tutor || "").trim().slice(0, 80);
    if (!st || !sub) return fail("Choose the student and subject.");
    if (!tutor) return fail("That subject has no tutor on its card.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(b.d || "")) || b.d < new Date(Date.now() + 7200000 - 864e5).toISOString().slice(0, 10)) return fail("Choose a day from today on.");
    if (!hm(b.s) || !hm(b.e) || b.s >= b.e) return fail("Check the start and end times.");
    const all = Object.values((await store().get("kv/lhq_makeups", { type: "json" })) || {}).filter(m => m && m.status !== "no" && m.d === b.d && m.s < b.e && b.s < m.e);
    const hit = all.find(m => nk(m.st) === st) || all.find(m => nk(m.tutor) === nk(tutor));
    if (hit) return fail(`That clashes with ${nk(hit.st) === st ? "another make-up for " + hit.st : hit.tutor + "'s make-up with " + hit.st} at ${hit.s}.`, 409);
    const nid = "mu" + crypto.randomBytes(5).toString("hex"), now = Date.now();
    const v = { id: nid, k, st: String(b.st || st).trim().slice(0, 80), sub: String(b.sub || sub).trim().slice(0, 80), tutor, d: b.d, s: b.s, e: b.e, why: String(b.why || "").trim().slice(0, 200), status: "ok", at: now, by: me.name, lhq: true, decidedBy: me.name, decidedAt: now };
    await writeKv("lhq_makeups", old => Object.assign({}, old || {}, { [nid]: v }));
    await pushSafe(await idsOfTutor(tutor), "decided", { title: "Make-up booked", body: `${v.st} · ${v.sub} · ${dayL(v.d)} ${v.s}${v.why ? " · " + v.why.slice(0, 60) : ""}`, url: "/#teach/makeups", actions: [{ title: "Calendar", url: "/#teach/cal" }] });
    await act(me, "teaching", "makeup.book", `Booked a make-up · ${v.st} · ${v.sub} with ${tutor} · ${dayL(v.d)} ${v.s}–${v.e}${v.why ? " · " + v.why : ""}`, "makeups", nid);
    return json({ ok: true, makeup: v });
  }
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
export async function decideReq(req, me) {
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
export async function gate() { await import("../../../site/gate.js"); globalThis.GATE.useSet((await store().get("kv/lhq_settings", { type: "json" })) || {}); return globalThis.GATE; }
export async function gOn(k, me) { return (await gate()).on(k, me); }
export const NOT_ON = () => fail("That part of the Hub isn't switched on for your account yet.", 403);
/* only the people a feature is on for get its messages */
export async function gIds(ids, k) { const G = await gate(); if (G.stage(k) === "on") return ids; const P = await getPeople(), by = new Map(P.map(p => [p.id, p])); return ids.filter(id => { const p = by.get(id); return p && G.on(k, p); }); }
export async function sched() { await import("../../../site/schedule.js"); await schedSet(); return globalThis.SCHED; }
/* every schedule question on the server sees the published timetable changes and the LHQ calendar (term-to-term pauses in holidays) */
export async function schedSet() { await import("../../../site/schedule.js"); globalThis.SCHED.useTT(await ttKv()); globalThis.SCHED.useSet((await store().get("kv/lhq_settings", { type: "json" })) || {}); }
/* ---------- Timetables (Mockup 25, agreed 1-2 Dec) ----------
   kv lhq_tt: {e: {id: one-off change or a record of a "from now on" change}, v: {student key: {n, at, by, hist: [{n, at, by, items, told}]}},
   brk: {student key: [{days, s, e, label}]}}. A timetable is tentative: LHQ edits a draft on its own device and publishes it;
   publishing writes the one-off changes, puts "from now on" changes onto the tuition card, and tells the student, the parent
   (Settings) and each tutor involved once, with only their own lines. */
export async function ttKv() { return (await store().get("kv/lhq_tt", { type: "json" })) || {}; }
export const ttMay = (me, set) => { const w = ((set || {}).tt || {}).who || "admin"; return isDirector(me) || (w !== "dir" && can(me, "tutors")) || (w === "coord" && (/coord/i.test(me.role || "") || can(me, "tcoord"))); };
/* a term card that runs into a holiday: it ends the day before, or it continues after (its end moves later by the holiday's length).
   Parents don't always renew straight after a holiday, so ending is a real choice, made per card. */
export async function ttHolCard(b, me) {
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
export async function ttPost(req, me) {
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
export const mwToday = () => new Date(Date.now() + TZ_MS).toISOString().slice(0, 10);   // Malawi, UTC+2
export async function clashState() {
  const S = await sched(), cards = (await readAll("doc/")).filter(d => d && d.type === "card");
  const [res, moves, avail] = await Promise.all(["lhq_clashes", "lhq_moves", "lhq_avail"].map(k => store().get("kv/" + k, { type: "json" })));
  const set = (await store().get("kv/lhq_settings", { type: "json" })) || {};
  return { S, cards, res: res || {}, moves: moves || {}, avail: avail || {}, open: set.openHours || null, list: S.weekClashes(cards, mwToday()) };
}
export const involves = (c, name) => c.members.some(m => nk(m.tutor) === nk(name));
export function moveOptions(S, st, m) {
  const card = st.cards.find(c => c.id === m.card), x = card && (card.subjects || []).find(y => nk(y.name) === nk(m.sub) && nk(y.tutor) === nk(m.tutor));
  if (!x) return null;
  const n0 = S.planned(card, x), len = m.b - m.a, free = S.freeTimes(card, x.name, st.cards, st.avail, { len, open: st.open });
  const days = free.filter(f => f.day === m.day || !(x.days || []).includes(f.day)).map(f => {
    const nd = f.day === m.day ? x.days : x.days.map(z => z === m.day ? f.day : z);
    return { day: f.day, name: f.name, slots: f.slots.filter(t => !(f.day === m.day && t === m.s)), planned: S.planned(card, x, nd) };
  }).filter(f => f.slots.length);
  return { card, x, n0, len, days };
}
export async function clashAction(req, me) {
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
export async function tutorClashes(me) {
  const st = await clashState();
  return st.list.filter(c => involves(c, me.name)).map(c => Object.assign({ text: st.S.clashText(c), res: st.res[c.key] || null }, c));
}

/* ---------- Absence and late notices: a student or parent tells the tutor and LHQ before a session ----------
   Stored in kv lhq_notices: {id: {id, st (student key), name, sub, k, tutor, d, s (start), kind: abs|late, why, mins, note, by, role, at, grp, x (undone)}}.
   Absent: until the session starts. Late: until 15 minutes after. A few days: every session in the dates, one notice each (same grp). */
export const NOTICE_WHY = ["Sick", "School event", "Travel", "Other"], LATE_MINS = [10, 15, 30, 45];
export const mwNowMin = () => { const d = new Date(Date.now() + TZ_MS); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
export async function noticePost(b, me, kids, now) {
  await import("../../../site/schedule.js"); await schedSet(); const S = globalThis.SCHED;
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
export const CF_MS = 48 * 3600e3;
export const TITLE = /^(mr|mrs|ms|miss|mx|dr|prof|rev|madam|madame|sir|pastor|fr|sr|hon)\.?$/i;
export const firstName = n => { const w = String(n || "").trim().split(/\s+/).filter(Boolean); return !w.length ? "" : TITLE.test(w[0]) && w[1] ? w[0].replace(/\.$/, "") + " " + w[w.length - 1] : w[0]; };   // "Mr Nalivati" stays whole
/* how students and parents address staff (agreed 2 Dec): "Mr Goliati", title + surname, or LHQ's own wording; the full name until a title is set.
   Staff screens keep first names: only what goes to a student or parent is changed, never what's stored. */
export const TITLES_OK = ["Mr", "Mrs", "Ms", "Miss", "Dr", "Prof"];
export function addrOf(name, PR) {
  const w = ((PR || {})["p:" + nk(name)] || {}).who || {};
  if (w.addr) return String(w.addr).trim();
  const sur = String(w.sur || "").trim() || String(name || "").trim().split(/\s+/).slice(-1)[0] || "";
  return TITLES_OK.includes(w.title) && sur ? w.title + " " + sur : String(name || "");
}
export async function addrMap() {
  const SO = store(), PR = (SO.rowsLike ? await SO.rowsLike("kv/lhq_prof", "p:") : await SO.get("kv/lhq_prof", { type: "json" })) || {}, m = new Map();
  (await getPeople()).forEach(p => { if (p && p.name) { const a = addrOf(p.name, PR); if (a && a !== p.name) m.set(nk(p.name), a); } });
  /* tutors on cards without an account: only when LHQ gave the surname or the wording */
  Object.entries(PR).forEach(([k, P]) => { const w = P && P.who; if (k.startsWith("p:") && w && !m.has(k.slice(2)) && (w.addr || (w.sur && TITLES_OK.includes(w.title)))) m.set(k.slice(2), addrOf(k.slice(2), PR)); });
  return m;
}
/* names inside a sentence ("English now with Thandi Zulu (was Peter Mvula)"): the longest names first */
export function formaliseText(t, m) { let out = String(t || ""); if (!m || !m.size) return out;
  [...m.keys()].sort((a, b) => b.length - a.length).forEach(k => { out = out.replace(new RegExp("\\b" + k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+") + "\\b", "gi"), m.get(k)); }); return out; }
export const ADDR_SKIP = new Set(["name", "st", "student", "key", "k", "id", "sub", "topic", "label"]);
export function formalise(v, m, key) {
  if (!m || !m.size || v == null) return v;
  if (typeof v === "string") return !ADDR_SKIP.has(key) && m.has(nk(v)) ? m.get(nk(v)) : v;
  if (Array.isArray(v)) return v.map(x => formalise(x, m, key));
  if (typeof v === "object") { const o = {}; for (const [k, x] of Object.entries(v)) o[k] = formalise(x, m, k); return o; }
  return v;
}
export const cfState = (e, now = Date.now()) => !e || e.x || e.ty !== "s" || e.a === "absent" || e.a === "cancelled" ? null : e.cf && e.cf.s ? e.cf.s : now - (e.c || e.at || 0) >= CF_MS ? "auto" : "waiting";
export async function familyOf(me) {
  if (!dbMode()) return [];
  const rows = me.role === "student" ? await q("SELECT id, key, name, level FROM students WHERE person_id = $1 AND NOT del", [me.id])
    : me.role === "parent" ? await q("SELECT s.id, s.key, s.name, s.level FROM guardians g JOIN students s ON s.id = g.student_id WHERE g.parent_id = $1 AND NOT g.del AND NOT s.del ORDER BY s.name", [me.id]) : [];
  return rows.map(r => ({ id: r.id, key: nk(r.name), name: r.name, level: r.level || "" }));
}
export const lite = e => ({ id: e.id, d: e.d, t1: e.t1 || "", t2: e.t2 || "", a: e.a || "", sub: e.sub, tutor: e.tutor || "", k: e.k, mk: !!e.mk, tp: e.tp || [], st: cfState(e), cf: e.cf ? { s: e.cf.s, step: e.cf.step || null, kind: e.cf.kind || null, t1: e.cf.t1 || "", t2: e.cf.t2 || "", note: e.cf.note || "", tutorNote: e.cf.tutorNote || "", by: e.cf.by || "", out: e.cf.out || null, lost: e.cf.lost || 0, agreed: !!e.cf.agreed } : null, left: Math.max(0, (e.c || e.at || 0) + CF_MS - Date.now()) });
/* a study block on a day: once, every day, weekdays, chosen days (0–6), until an end date */
export function blockOn(b, d) {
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
export async function stuView(key, me) {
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
  delete k.pay; delete k.claims; delete k.toConfirm; delete k.answers;
  return json({ ok: true, k });
}
/* Mockup 39: each topic in plain words (the last 3 reviews), the open intervention, and the tutor's comment when shared */
export async function famTopics(ent, key, set) {
  await import("../../../site/sread.js"); const R = globalThis.SREAD; R.setConf((set || {}).sraRead || {});
  const FU = Object.values((await store().get("kv/lhq_fu", { type: "json" })) || {}).filter(f => f && !f.x && String(f.k || "").split("|")[0] === key);
  return R.topics(ent, key, FU).map(t => { const sh = t.R.map(x => x.e).filter(e => e.sh && (e.cmt || (e.ch || []).length)).pop(), f = t.fu && !t.fu.res && !t.R.some(x => x.e.d > t.fu.set) ? t.fu : null;
    return { sub: t.sub, tk: t.tk, word: t.word, wc: R.famClass(t.word), fu: f ? { l: f.lab || (R.ivOf(f.act) || {}).l || "Follow-up", by: f.by, tutor: f.tutor } : null, cmt: sh ? [...(sh.ch || []), sh.cmt].filter(Boolean).join(" · ") : "", d: t.last.e.d }; });
}
/* parents and review results (18 Dec): unless the Director switches it on (Settings › SRAs and ARS), parents never see ARS or
   SRA scores, review streaks, Secure or Needs work, or the words read from review scores. They still see whether each SRA was
   handed in on time, late or missing, and weekly and monthly assessment marks. Staff viewing as a parent see the same. */
export const parentsSeeReviews = set => !!((set || {}).sraLate || {}).parSee;
function hideReviews(me, set, k) {
  if (me.role !== "parent" || parentsSeeReviews(set)) return k;
  k.sras = (k.sras || []).map(x => { const y = Object.assign({}, x); delete y.self; delete y.obj; delete y.score; return y; });
  k.marks = Object.assign({}, k.marks || {}, { r: [] });
  k.prog = k.prog ? { subs: (k.prog.subs || []).map(s0 => ({ k: s0.k, sub: s0.sub, code: s0.code, tier: s0.tier, total: s0.total, taught: s0.taught, nTaught: s0.nTaught, notStarted: s0.notStarted,
    topics: (s0.topics || []).map(t0 => ({ tk: t0.tk, own: t0.own, st: t0.st === "new" ? "new" : "rev", rv: t0.rv, of: t0.of })) })), own: [] } : k.prog;
  k.secure = []; k.streak = null; k.topics = []; k.hideRev = true;
  return k;
}
export async function familyData(me, opt = {}) {
  const kids = opt.kids || await familyOf(me);
  if (!kids.length) return { kids: [] };
  await import("../../../site/schedule.js"); await import("../../../site/sra.js"); const S = globalThis.SCHED, SR = globalThis.SRA, TTD = await ttKv(); S.useTT(TTD); S.useSet((await store().get("kv/lhq_settings", { type: "json" })) || {}); await sraSetup(SR);
  /* a family's page reads only that family's documents, log lines and rows (Group B step 5); opt.full reads everything, as before */
  const SO = store(), fast = !opt.full && !!SO.docsFor, keys = kids.map(k => k.key);
  const getK = k => !fast ? SO.get("kv/" + k, { type: "json" }) : k === "lhq_logs" ? SO.logsFor(keys) : SO.canTarget("kv/" + k) ? SO.rowsFor("kv/" + k, keys) : SO.get("kv/" + k, { type: "json" });
  const t = mwToday(), docs = (fast ? await SO.docsFor(keys) : await readAll("doc/")).filter(d => d && !d.del), cards = docs.filter(d => d.type === "card"), ttOnF = opt.staff || await gOn("tt", me);
  const [logs, conf, done, moves, mus, sreps, nts, set, focus, plan] = await Promise.all(["lhq_logs", "lhq_confirmer", "lhq_sradone", "lhq_moves", "lhq_makeups", "lhq_sreports", "lhq_notices", "lhq_settings", "lhq_focus", "lhq_plan"].map(getK));
  await import("../../../site/sreport.js"); const SP = globalThis.SREP;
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
    const allS = SR.build(sraIts.map(it => ({ k: it.k, days: it.days, a: it.pa, b: it.b, st: it.st, sub: it.sub, periods: it.periods, x: it.x, ct: it.ct })), ent, t);
    await import("../../../site/sread.js"); const RD = globalThis.SREAD;
    const packS = allS.some(x => x.pack), objL = packS ? ((await store().get("kv/lhq_obj", { type: "json" })) || {}) : {};
    const objOf = x => { if (!RD.objOn((set || {}).obj, x.sub)) return null; const v = objL[nk(x.sub) + "|" + nk(x.topic)]; return v && (v.l || []).length ? { l: v.l, f: v.f || [], m: v.m || [] } : null; };
    const selfOf = dn => dn && (dn.sc != null || dn.ars != null || dn.na) ? Object.assign({ sc: dn.sc, mx: dn.mx || 10 }, dn.ars != null ? { ars: dn.ars, ao: dn.ao } : {}, dn.qm ? { qm: dn.qm, qx: dn.qx } : {}, dn.na ? { na: 1 } : {}) : null;
    const sras = allS.filter(x => x.pack ? x.pack.on <= t && SR.add(x.doOn, 7) >= t : x.given && x.status !== "in").map(x => { const id = [x.k, x.topic, x.stage].join("|"), dn = (done || {})[id];
        return Object.assign({ id, sub: x.sub, topic: x.topic, label: x.label, rl: x.rl, runup: x.runup || false, stage: x.stage, doOn: x.doOn, due: x.due, status: x.status, lateBy: x.lateBy || 0, done: !!dn || x.status === "in", why: (dn && dn.why) || "", wd: SR.lateDefault(x.due) },
          x.pack ? Object.assign({ pack: { on: x.pack.on, out: !!x.pack.out, from: x.from || null }, self: selfOf(dn), score: x.score }, objOf(x) ? { obj: objOf(x) } : {}) : {}); });
    /* absence and late notices: on each session they cover (only live ones: not undone) */
    const told = Object.values(nts || {}).filter(n => n && !n.x && n.st === kid.key && n.d >= S.addDays(t, -14));
    const toldOf = (d, sb) => { const n = told.find(x => x.d === d && nk(x.sub) === nk(sb)); return n ? { id: n.id, kind: n.kind, why: n.why || "", mins: n.mins || 0, by: n.by, at: n.at } : null; };
    /* the timetable (Mockup 25): 4 weeks from this Monday with cancelled and moved sessions marked, the usual week, breaks, the changes */
    const ttMon = S.addDays(t, -((S.parse(t).getDay() + 6) % 7)), tl = x => ({ d: x.date, s: x.s, e: x.e, sub: x.sub, tutor: x.tutor, cx: x.cx ? 1 : 0, was: x.was || null, add: x.add ? 1 : 0, mk: x.mk ? 1 : 0, ch: x.tt ? x.tt.map(c => c.kind) : [] });
    const ttv = ((TTD.v || {})[kid.key]) || null;
    const tt = !ttOnF ? null : { ver: ttv ? ttv.n : 0, at: ttv ? ttv.at : 0, brk: ((TTD.brk || {})[kid.key]) || (cards.filter(c => nk(c.student) === kid.key && (c.brk || []).length).sort((a, b) => b.periodStart.localeCompare(a.periodStart))[0] || {}).brk || [], ses: S.sessions(cards, ttMon, S.addDays(ttMon, 27), { student: kid.name, cancelled: true }).map(tl),
      usual: S.sessions(cards, ttMon, S.addDays(ttMon, 6), { student: kid.name, tt: { e: {} } }).map(tl),
      changes: Object.values(TTD.e || {}).filter(x => x && !x.x && !x.quiet && String(x.k || "").split("|")[0] === kid.key && (x.d || x.from || "") >= S.addDays(ttMon, -14)).sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 40).map(x => ({ kind: x.kind, sub: x.sub || "", text: x.text || "", why: x.why || "", d: x.d || x.from || "", at: x.at, scope: x.scope || "week" })) };
    const week = S.sessions(cards, t, S.addDays(t, 13), { student: kid.name }).map(e => ({ k: kid.key + "|" + nk(e.sub), date: e.date, s: e.s, e: e.e, sub: e.sub, tutor: e.tutor, where: e.where, link: e.link || '', told: toldOf(e.date, e.sub) }));
    const changes = Object.values(moves || {}).filter(m => m && nk(m.st) === kid.key && Date.now() - m.at < 30 * 864e5).sort((a, b) => b.at - a.at).map(m => ({ sub: m.sub, from: m.from, to: m.to, at: m.at, by: m.by }));
    const makeups = Object.values(mus || {}).filter(m => m && nk(m.st) === kid.key && m.status === "ok" && m.d >= t).map(m => ({ d: m.d, s: m.s, e: m.e, sub: m.sub, tutor: m.tutor }));
    let pay = null, claims = null;
    if (me.role === "parent") {
      /* Paid: their claims, waiting, not found, or done once a receipt carries the claim (pid) */
      const CL = (await store().get("kv/lhq_paid", { type: "json" })) || {}, rc = new Set(docs.filter(d => d.type === "receipt" && d.pid && !d.del).map(d => d.pid));
      claims = Object.values(CL).filter(c => c && c.key === kid.key).sort((a, b) => b.at - a.at).slice(0, 10).map(c => ({ id: c.id, num: c.num, amt: c.amt, how: c.how, d: c.d, at: c.at, state: rc.has(c.id) ? "done" : c.state, note: c.note || "" }));
      const mine = docs.filter(d => nk(d.student) === kid.key && ["invoice", "receipt", "quote"].includes(d.type || "quote"));
      const num = v => Number(String(v || "").replace(/[^\d.-]/g, "")) || 0;
      await import("../../../site/payplan.js"); const PP = globalThis.PAYPLAN;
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
    /* My progress (Mockup 46): Taught and Secure against the syllabus, each topic's averages from LHQ marks, own marks apart */
    const { topicsCtx } = await import("./tutors.mjs"), PG = await import("./progress.mjs");
    const fuAll = Object.values((await store().get("kv/lhq_fu", { type: "json" })) || {}), objAll = packS ? objL : ((await store().get("kv/lhq_obj", { type: "json" })) || {});
    let TC = null; try { TC = (await import("./syl.mjs")).withSyl(topicsCtx(), (await store().get("kv/lhq_syl", { type: "json" })) || {}); } catch (e) { TC = null; }
    const prog = { subs: its.map(it => PG.subjectProgress({ it, TC, S: allS, ent, fu: fuAll, obj: objAll, last: SR.seqOf(it).length - 1, t })), own: PG.ownMarks(sras) };
    /* the approved workplan for each subject (Getting started, 65b): the topic path shows when each topic is planned */
    try { const I = Object.values(((await store().get("kv/lhq_intake", { type: "json" })) || {}).items || {}).filter(x => x && !x.del && x.plan && nk(x.student) === kid.key).sort((a, b) => (b.apprAt || 0) - (a.apprAt || 0));
      prog.subs.forEach(ps => { const x = I.find(x0 => (x0.plan.subs || []).some(y => nk(y.sub) === nk(ps.sub) && y.wp)); if (!x) return; const y = x.plan.subs.find(y0 => nk(y0.sub) === nk(ps.sub) && y0.wp);
        ps.wp = { wk: y.wp.wk, rows: y.wp.rows, n: Math.max(1, +y.n || 1), start: new Date((x.apprAt || Date.now()) + 2 * 3600e3).toISOString().slice(0, 10) }; }); } catch (err) {}
    const streak = Object.assign({}, PG.streaks(allS, t), PG.streaks2(ent, t));
    /* the weekly summary (Mockup 48): the last 7 days and the next 7, from what's already logged */
    const wa = S.addDays(t, -6), wnx = S.addDays(t, 7), inW = d => d >= wa && d <= t, here = e => ["attended", "late", "present"].includes(e.a);
    const wS = ent.filter(e => e && !e.x && e.ty === "s" && inW(e.d) && here(e)), wR = allS.filter(x => !x.pack && !x.runup && inW(x.doOn) && (x.status === "in" || (x.due && x.due < t)));
    const wsum = { a: wa, b: t, ses: wS.length, cf: wS.filter(e => cfState(e) === "confirmed").length, rev: wR.length, ok: wR.filter(x => x.status === "in" && x.onTime && !(x.handed && x.handed.na)).length,
      fin: [...new Set(wS.flatMap(e => (e.fin || []).map(tp => `${e.sub} · ${tp}`)))].slice(0, 8),
      next: { rev: allS.filter(x => !x.pack && x.doOn > t && x.doOn <= wnx).length, first: (allS.filter(x => !x.pack && x.doOn > t && x.doOn <= wnx).sort((p, q) => p.doOn.localeCompare(q.doOn))[0] || null) } };
    if (wsum.next.first) wsum.next.first = { tk: wsum.next.first.topic, l: wsum.next.first.label, d: wsum.next.first.doOn, sub: wsum.next.first.sub };
    /* parents: what the downloads need (all sessions, SRAs handed in, tutors' comments; terms and payment dates; how to pay) */
    /* student extras: this week's SRAs (done or not), take-home sheets, report days, focus minutes, and (the student only) their own study blocks */
    const mon = S.addDays(t, -((new Date(t + "T00:00:00Z").getUTCDay() + 6) % 7));
    const sx = { wk: allS.filter(x => x.doOn >= mon && x.doOn <= S.addDays(mon, 6) && !x.pack).map(x => { const id = [x.k, x.topic, x.stage].join("|"); return { sub: x.sub, topic: x.topic, stage: x.stage, label: x.label, doOn: x.doOn, status: x.status, done: !!(done || {})[id] || x.status === "in" }; }),
      pk: allS.filter(x => x.pack && x.doOn >= S.addDays(t, -120) && x.doOn <= t).map(x => { const id = [x.k, x.topic, x.stage].join("|"); return { sub: x.sub, topic: x.topic, stage: x.stage, doOn: x.doOn, done: !!(done || {})[id] || x.status === "in" }; }),
      fu: Object.values((await store().get("kv/lhq_fu", { type: "json" })) || {}).filter(f => f && !f.x && mineK(f.k)).map(f => ({ id: f.id, sub: f.sub, tk: f.tk, act: f.act, set: f.set, by: f.by, before: f.before, foc: f.foc, tutor: f.tutor, res: f.res ? { pc: f.res.pc, d: f.res.d } : null, th: f.th || null })),
      rep: Object.keys(((sreps || {})[kid.key]) || {}), focus: (((focus || {})[kid.key]) || []).filter(x => x.d >= S.addDays(t, -120)),
      plan: me.role === "student" ? Object.values(((plan || {})[kid.key]) || {}) : null, tsee: !!(set || {}).tsee, hide: !!((((await store().get("kv/lhq_sxp", { type: "json" })) || {})[kid.key]) || {}).hide, refl: me.role === "student" ? (((((await store().get("kv/lhq_sxp", { type: "json" })) || {})[kid.key]) || {}).refl || {}) : null, school: Object.values((((await store().get("kv/lhq_school", { type: "json" })) || {})[kid.key]) || {}),
      study: (() => { const P = Object.values(((plan || {})[kid.key]) || {}).filter(b => !b.all && (b.type === "study" || b.type === "rev")); let m = 0;   // planned study minutes this week, for parents and tutors
        for (let i = 0; i < 7; i++) { const d = S.addDays(mon, i); P.forEach(b => { if (blockOn(b, d)) m += Math.max(0, (S.mins(b.e) || 0) - (S.mins(b.s) || 0)); }); } return m; })() };
    const extra = me.role !== "parent" ? { sx, hist: { s: ent.filter(e => e.ty === "s").map(e => [e.d, e.sub, e.a || "attended", e.tp || [], e.cb || ""]), r: ent.filter(e => e.ty === "r").map(e => [e.d, e.sub, e.h || "o"]) } } : { sx, hist: { s: ent.filter(e => e.ty === "s").map(e => [e.d, e.sub, e.a || "attended", e.tp || []]), r: ent.filter(e => e.ty === "r").map(e => [e.d, e.sub, e.h || "o"]),
        c: ent.filter(e => e.ty === "c").sort((a, b) => b.d.localeCompare(a.d)).slice(0, 12).map(e => ({ d: e.d, sub: e.sub, cs: e.cs || "", ci: e.ci || "", cn: e.cn || "" })),
        n: ent.filter(e => e.ty === "s" && e.n).sort((a, b) => b.d.localeCompare(a.d)).slice(0, 8).map(e => ({ d: e.d, sub: e.sub, n: e.n })) },
      terms: (set && set.terms) || null, payDates: (set && set.payDates) || {}, wsumSet: (set && set.wsum) || {}, payInfo: ["bank", "accname", "branch", "accno", "mobile", "mobname", "phone", "email"].reduce((o, k) => (o[k] = (set && set[k]) || SETTINGS_DEFAULT[k] || "", o), {}) };
    if (extra.hist && me.role === "parent") extra.hist.s = ent.filter(e => e.ty === "s").map(e => [e.d, e.sub, e.a || "attended", e.tp || [], e.cb || ""]);
    return hideReviews(me, set, Object.assign({}, kid, extra, { exam, prog, streak, wsum, confirmer, canConfirm, subjects, sessions, toConfirm, answers, sras, secure: SR.topics(allS).filter(o => o.secure).map(o => Object.assign({ sub: o.sub, topic: o.topic }, o.secure === "self" ? { self: true } : {}))
        .concat(sras.filter(x => x.pack && x.stage >= (x.last != null ? x.last : SR.LAST) && !x.runup && x.self && x.status !== "in" && SR.passes(x.self)).map(x => ({ sub: x.sub, topic: x.topic, self: true })))
        .filter((o, i, A) => A.findIndex(y => y.sub === o.sub && y.topic === o.topic) === i), topics: await famTopics(ent, kid.key, set), week, tt, changes, makeups, pay, claims, report, marks, coming, lhqPhone: String((set && set.phone) || SETTINGS_DEFAULT.phone).replace(/\D/g, "") }));
  })) };
}
export async function familyGet(me) {
  if (!["student", "parent"].includes(me.role)) return fail("This part is for students and parents.", 403);
  const co = ((await store().get("kv/lhq_calopt", { type: "json" })) || {})[me.id] || {};
  const AMf = await addrMap(), fd0 = await familyData(me), fd = formalise(fd0, AMf), SO = store(), KK = (fd0.kids || []).map(k => k.key);
  const PR = (SO.rowsFor ? await SO.rowsFor("kv/lhq_prof", KK.map(k => "s:" + k).concat(["p:" + nk(me.name)])) : await SO.get("kv/lhq_prof", { type: "json" })) || {}, SR = (SO.rowsFor ? await SO.rowsFor("kv/lhq_students", KK) : await SO.get("kv/lhq_students", { type: "json" })) || {};
  (fd.kids || []).forEach(k => { if (k.tt) k.tt.changes = (k.tt.changes || []).map(x => Object.assign({}, x, { text: formaliseText(x.text, AMf), why: formaliseText(x.why, AMf) })); k.prof = Object.assign({}, PR["s:" + k.key] || {}); k.dob = ((SR[k.key] || {}).dob) || ""; });
  { const on = await gOn("trk", me).catch(() => false), TK = Object.values((SO.rowsFor ? await SO.rowsFor("kv/lhq_trk", KK) : await SO.get("kv/lhq_trk", { type: "json" })) || {}).filter(T => T && !T.del && T.key && (on || T.src === "own"));
    (fd.kids || []).forEach(k => { k.trk = TK.filter(T => T.key === k.key && T.src !== "own"); k.own = TK.filter(T => T.key === k.key && T.src === "own"); }); }   // own: the student's own tracker (Mockup 47), whether or not LHQ's trackers are on
  { const X = (await store().get("kv/lhq_lss", { type: "json" })) || {}, ST = (((await store().get("kv/lhq_settings", { type: "json" })) || {}).lsc || {});
    (fd.kids || []).forEach(k => { k.lss = Object.values(X.steps || {}).filter(x => x && !x.del && x.st === k.key && ["student", "parent"].includes(x.who) && (!x.done || x.done.at > Date.now() - 7 * 864e5)).map(x => ({ id: x.id, t: x.t, who: x.who, d: x.d, by: x.by, done: x.done || null }));
      k.bys = { items: Array.isArray(ST.bys) ? ST.bys : null, got: (X.bys || {})[k.key] || {} }; }); }
  { const LN = Object.values(((await store().get("kv/lhq_lsc", { type: "json" })) || {}).notes || {}).filter(x => x && x.at > Date.now() - 30 * 864e5); (fd.kids || []).forEach(k => { k.lsn = LN.filter(x => x.st === k.key).sort((a, b) => b.at - a.at).slice(0, 3); }); }
  const SET0 = (await store().get("kv/lhq_settings", { type: "json" })) || {}, SL = SET0.sraLate || null;
  await (await import("./pgm.mjs")).famProgs(fd, SET0).catch(e => console.error("programmes", e));   // LHQ Programmes (C3)
  await (await import("./res.mjs")).famRes(fd, SET0).catch(e => console.error("resources", e));      // resources, How it works, review types (Mockup 49)
  if (await gOn("gsf", me).catch(() => false)) await famPack(fd, SO).catch(e => console.error("pack", e));   // the enrolment pack (Mockup 65b frame 6)
  return json(Object.assign({ me: pub(me), lhq: { phone: String(SET0.phone || SETTINGS_DEFAULT.phone), hours: SET0.openHours || null }, mine: (PR["p:" + nk(me.name)] || {}).me || {}, today: mwToday(), now: Date.now(), sraLate: SL, cal: { link: calPath(me.id, co.v), inc: Object.assign({}, CAL_DEF, co.inc || {}) } }, fd));
}
/* the enrolment pack (Mockup 65b frame 6): once the Coordinator approves the plan, one page for the family until six weeks after
   the student settles in: the workplan and timetable (tentative until the first-week check), targets against Before LHQ, the tutors,
   the first-week check and 4-week review dates. The quote, Your part and the rest come from what the family already has. */
async function famPack(fd, SO) {
  const IT = Object.values(((await SO.get("kv/lhq_intake", { type: "json" })) || {}).items || {}).filter(x => x && !x.del && x.plan && Array.isArray(x.plan.subs) && ["quote", "first", "review", "done"].includes(x.st));
  if (!IT.length) return;
  const RS = (await SO.get("kv/lhq_results", { type: "json" })) || {}, G = await (await import("./gs.mjs")).lib(), KK = (fd.kids || []).map(k => k.key);
  const cards = (SO.docsFor ? await SO.docsFor(KK) : await readAll("doc/")).filter(d => d && !d.del && d.type === "card");
  const add = (d, n) => { const x = new Date(d + "T00:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  (fd.kids || []).forEach(k => { const x = IT.filter(i => nk(i.student) === k.key).sort((a, b) => (b.apprAt || 0) - (a.apprAt || 0))[0];
    if (!x || (x.st === "done" && x.doneAt && Date.now() - x.doneAt > 42 * 864e5)) return;
    const c = cards.filter(d => nk(d.student) === k.key && (d.savedAt || 0) >= (x.apprAt || 0) - 864e5).sort((a, b) => String(b.periodStart || "").localeCompare(String(a.periodStart || "")))[0], start = c && c.periodStart || "";
    const B = (RS[k.key] || {}).before || {};
    k.pack = { st: x.st, prog: x.plan.prog || "", start, firstDue: start ? add(start, 7) : "", firstDone: !!x.firstAt, revDue: x.revDue || (start ? add(start, 28) : ""), revDone: x.st === "done",
      subs: x.plan.subs.map(y => ({ sub: y.sub, tutor: y.tutor || "", n: +y.n || 0, len: +y.len || 60, tt: y.tt || "", target: y.target || "", before: B[y.sub] ? { grade: B[y.sub].grade || "", pct: B[y.sub].pct } : null,
        wk: y.wp && Array.isArray(y.wp.rows) ? G.weeks(y.wp.rows, y.n).map(w => ({ w: w.w, items: w.items.map(i => ({ t: i.t, k: i.k, n: i.n })) })) : [] })) }; });
}
export async function familyPost(req, me) {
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
  /* Paid (Mockup 48): a parent tells LHQ about a payment on one of their invoices; the accountant checks it and records the receipt */
  if (b.action === "interest") { if (me.role !== "student") return fail("For students.", 403); const kid = kids.find(k => k.key === nk(b.key)) || kids[0]; if (!kid) return fail("Which student?"); return await (await import("./join.mjs")).interest(b, me, kid); }
  if (b.action === "rreq" || b.action === "mysubs") { const r = await (await import("./res.mjs")).famPost(b, me, kids, (await store().get("kv/lhq_settings", { type: "json" })) || {}); if (r) return r; }
  if (b.action === "pnot" || b.action === "preq") { const r = await (await import("./pgm.mjs")).famPost(b, me, kids, (await store().get("kv/lhq_settings", { type: "json" })) || {}); if (r) return r; }
  if (b.action === "paid") {
    if (me.role !== "parent") return fail("Parents tell LHQ about payments.", 403);
    const inv = await store().get("doc/" + String(b.inv || "").slice(0, 60), { type: "json" }); if (!inv || inv.del || inv.type !== "invoice" || !kids.some(k => k.key === nk(inv.student))) return fail("Which invoice?", 404);
    const amt = Math.round(Number(String(b.amt || "").replace(/[^\d.]/g, ""))); if (!(amt > 0 && amt < 1e9)) return fail("Check the amount.");
    const how = ["Airtel Money", "NBM transfer", "Cash at LHQ", "Other"].includes(b.how) ? b.how : "Other", d = /^\d{4}-\d{2}-\d{2}$/.test(String(b.d || "")) ? b.d : mwToday();
    const proof = /^data:image\/(jpeg|png|webp);base64,/.test(String(b.proof || "")) && String(b.proof).length < 450000 ? String(b.proof) : "";
    const id = "pd" + crypto.randomBytes(5).toString("hex"), row = { id, inv: inv.id, num: inv.number, st: inv.student, key: nk(inv.student), amt, how, d, tx: txt(b.tx, 60), proof: !!proof, by: me.name, byId: me.id, at: now, state: "wait" };
    await writeKv("lhq_paid", old => Object.assign({}, old || {}, { [id]: row }));
    if (proof) await writeKv("lhq_paidpf", old => Object.assign({}, old || {}, { [id]: proof }));   // the photo apart: fetched when the accountant opens it, never synced
    await act(me, "money", "paid.told", `${me.name} says they paid MWK ${amt.toLocaleString("en")} for ${inv.number} · ${how}`, "paid", id);
    const set0 = (await store().get("kv/lhq_settings", { type: "json" })) || {}, who = set0.paychk === "admin" ? "receipts" : "acct";
    await pushSafe(await idsOfStaff(who).catch(() => []), "rep", { title: `Payment to check · ${inv.student}`, body: `MWK ${amt.toLocaleString("en")} · ${how} · ${inv.number}`, url: "/#paid" });
    return json({ ok: true, claim: row });
  }
  /* read receipts (Mockup 48): a parent opened an invoice, receipt or quote of theirs */
  if (b.action === "seen") {
    if (me.role !== "parent") return json({ ok: true });
    const d0 = await store().get("doc/" + String(b.id || "").slice(0, 60), { type: "json" }); if (!d0 || d0.del || !kids.some(k => k.key === nk(d0.student))) return json({ ok: true });
    await writeKv("lhq_seen", old => { const o = Object.assign({}, old || {}); if ((o[d0.id] || {})[me.id]) return o; o[d0.id] = Object.assign({}, o[d0.id], { [me.id]: { n: me.name, at: now } }); return o; });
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
    /* Self Mark (10 Dec): the SRA and the ARS (per question when the topic has its objectives), from the pack's marking guide and worked solutions */
    const mx = Number(b.mx) > 0 && Number(b.mx) <= 200 ? Number(b.mx) : 10, sc = b.sc === "" || b.sc == null ? null : Number(b.sc), na = !!b.na;
    const qx = Array.isArray(b.qx) ? b.qx.slice(0, 30).map(v => Number(v)) : null, qm = Array.isArray(b.qm) ? b.qm.slice(0, 30).map(v => v === null || v === "" ? null : Number(v)) : null;
    let ars = b.ars === "" || b.ars == null ? null : Number(b.ars), ao = Number(b.ao) > 0 && Number(b.ao) <= 200 ? Number(b.ao) : null;
    if (qm && qx) { if (qm.length !== qx.length || qx.some(v => !(v > 0 && v <= 50)) || qm.some((v, i) => v == null || !(v >= 0 && v <= qx[i]))) return fail("Check the ARS marks."); ars = qm.reduce((a, v) => a + v, 0); ao = qx.reduce((a, v) => a + v, 0); }
    const blank = sc == null && ars == null && !na;
    if (sc != null && (!isFinite(sc) || sc < 0 || sc > mx)) return fail(`Give an SRA mark from 0 to ${mx}.`);
    if (!na && ars != null && (!ao || !isFinite(ars) || ars < 0 || ars > ao)) return fail("Check the ARS marks.");
    await writeKv("lhq_sradone", old => { const o = Object.assign({}, old), was = o[x.id] || {}, { sc: _s, mx: _m, self: _f, ars: _a, ao: _o, qm: _q, qx: _x, na: _n, ...rest } = was;
      o[x.id] = blank ? Object.assign(rest, { at: rest.at || now }) : Object.assign(rest, { at: was.at || now, self: now }, sc != null ? { sc, mx } : {}, na ? { na: 1 } : ars != null ? Object.assign({ ars, ao }, qm && qx ? { qm, qx } : {}) : {});
      return o; });
    return json({ ok: true });
  }
  if (b.action === "report") {   // the student's daily report: three answers a session, what they got, this week's question, a note for LHQ
    if (me.role !== "student") return fail("Students send their own report.", 403);
    await import("../../../site/sreport.js"); const SP = globalThis.SREP;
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
  if (b.action === "feedback") {   // after confirming (Mockup 47): optional, read only by the Tuition Coordinator and the Director
    if (!(e0.cf && e0.cf.s === "confirmed") && st !== "auto") return fail("Confirm the session first.", 409);
    const r = Number(b.r), c = txt(b.c, 500); if (!(r >= 1 && r <= 5) && !c) return fail("Pick a number or write a comment.");
    await writeKv("lhq_sfb", old => Object.assign({}, old || {}, { [e0.id]: { id: e0.id, k: e0.k, st: e0.st, sub: e0.sub, tutor: e0.tutor || "", d: e0.d, r: r >= 1 && r <= 5 ? r : null, c, by: me.name, at: now } }));
    await act(me, "sessions", "session.feedback", `Feedback on ${kid.name}'s ${what}${r >= 1 ? " · " + r + " of 5" : ""}`, "logs", e0.id);
    const tcs = await idsOfStaff("tcoord").catch(() => []); if (c && tcs.length) await pushSafe(tcs, "rep", { title: `Session feedback · ${e0.st}`, body: `${e0.sub} · ${e0.tutor || ""} · ${c.slice(0, 80)}`, url: "/#tc" });
    return json({ ok: true });
  }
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
  if (b.action === "reply" && !b.ok) await pushSafe(await idsOfStaff("tutors"), "settle", { title: `To settle · ${e0.st}`, body: `${e0.sub} · ${dayL(e0.d)} · ${e0.tutor || ""}`, url: "/#calendar/decide" });
  return json({ ok: true, entry: lite(next.e[e0.id]) });
}
/* LHQ chooses who confirms a child's sessions: the student (default) or the parent */
export async function setConfirmer(req, me) {
  if (!can(me, "tutors") && !can(me, "students")) return fail("You can't change this.", 403);
  const b = await req.json().catch(() => ({})), key = nk(b.key || ""); if (!key) return fail("Which student?");
  await writeKv("lhq_confirmer", old => { const o = Object.assign({}, old); if (b.who === "parent") o[key] = "parent"; else delete o[key]; return o; });
  await act(me, "students", "confirmer", `${b.who === "parent" ? "The parent" : "The student"} confirms ${b.name || key}'s sessions`, "students", key);
  return json({ ok: true });
}

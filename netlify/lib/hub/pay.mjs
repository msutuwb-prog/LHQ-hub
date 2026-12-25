// LHQ Hub server, part: pay (split from netlify/functions/hub.mjs; see that file for the storage notes)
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
import { SBX, can, loadJobs, dbMode, fail, getPeople, inSbx, isDirector, isPreview, json, login, newToken, pub, people, recover, rev, secret, setSite, setStoreOnDb, setup, staff, state, store, sync, testSite, testStore, usesDbStore, whichSite, whoIs } from "./core.mjs";
import { bdaysGet, flagDone, idsOfStaff, peopleWhere, picPost, picsGet, profPost, pushRoute, pushSafe, pushTick, wishPost } from "./push.mjs";
import { demo, fxPost, isTutor, managePeople, masterGet, renameAll, reset, restore, sbxPost, trash, writeKv } from "./data.mjs";
import { NOT_ON, act, activityList, clashAction, decideMakeup, decideReq, familyGet, familyPost, gOn, gate, money, monthL, setConfirmer, stuView, ttPost } from "./people.mjs";
import { asksPost, calFeed, cmpMine, cmpPost, placeGet, placePost, schoolPost, squeeze, tutorGet, tutorPost } from "./tc.mjs";
import { contentGet, contentPost, maraFor, maraGet, maraPost, mpubGet, mpubPost, teamGet, teamPost } from "./team.mjs";
import { annGet, annPost, calGet, calPost, fbGet, fbPost, isAdv, jobsGet, jobsPost, planGet, planPost, repsGet, repsPost } from "./lists.mjs";
import { confirmSession, examsPost, fullBackup, hubStore, kpiGet, kpiPost, payGet, payPost } from "./tutors.mjs";
import { advPost, bankPost, helpGet, helpPost, lscGet, lscPost, trkGet, trkPost } from "./features.mjs";

/* ===== Staff pay (Mockup 18): salary, allowances, commission and bonus (each switched on by the Director), staff payslips Prepared → Approved → Received =====
   lhq_spay: {cfg: {personId: {salary, allow: [{name, amt}], prob, comm: {on, from, rates: {tuition, prog, kid}, take4}, bonus: {on, from, items: [{k, label, target, amt, on}]}}}, slips: {"pid|YYYY-MM": {st, snap, by, at, aBy, aAt, sAt}}} */
const HATS = { tc: "TC", lsc: "LSC", cc: "CC" };
export async function spayGet(req, me) {
  const S = (await store().get("kv/lhq_spay", { type: "json" })) || {}, all = isDirector(me) || can(me, "tpay");
  if (all) return json({ cfg: S.cfg || {}, slips: S.slips || {}, people: (await peopleWhere(p => staff(p) && !isDirector(p))).map(p => ({ id: p.id, name: p.name, perms: p.perms || [] })) });
  if (!staff(me)) return fail("Staff payslips are for LHQ staff.", 403);
  return json({ cfg: { [me.id]: (S.cfg || {})[me.id] || null }, slips: Object.fromEntries(Object.entries(S.slips || {}).filter(([k, v]) => k.startsWith(me.id + "|") && v.st !== "prepared")) });
}
export async function spayPost(req, me) {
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
/* the scheduler's key: worked out from LHQ_SECRET, so there's nothing extra to set up; LHQ_TICK_KEY replaces it if set */
export const tickKey = () => process.env.LHQ_TICK_KEY || crypto.createHash("sha256").update("lhq-tick|" + secret()).digest("base64url").slice(0, 24);
export async function handle(req, context) {
  setSite((context && context.deploy && context.deploy.context) || "production", whichSite(req, context));
  if (!secret()) return fail("LHQ Hub isn't set up yet: add LHQ_SECRET in Netlify's environment variables.", 500);
  /* the live Hub never runs without its Supabase database: a missing address would otherwise start an empty Hub elsewhere */
  if (!dbMode() && !testSite() && !isPreview() && !testStore) return fail("LHQ Hub isn't connected to its database: add DATABASE_URL (Supabase) in Netlify's environment variables.", 503);
  setStoreOnDb(await usesDbStore());
  await loadJobs();
  const path = new URL(req.url).pathname.replace(/^\/api\/hub\/?/, "").replace(/\/$/, "");
  try {
    if (req.method === "GET" && path === "people") return await people(req);
    if (req.method === "POST" && path === "setup") return await setup(req);
    if (req.method === "POST" && path === "login") return await login(req);
    if (req.method === "POST" && path === "recover") return await recover(req);
    if (req.method === "GET" && /^cal\//.test(path)) return await calFeed(path);
    if (req.method === "GET" && path === "mpub") return await mpubGet(req);
    if (req.method === "GET" && path === "privacy") return await (await import("./join.mjs")).privacyGet();
    if (req.method === "GET" && path === "join") return await (await import("./join.mjs")).joinGet(req);
    if (req.method === "POST" && path === "join") return await (await import("./join.mjs")).joinPost(req, req.headers.get("x-nf-client-connection-ip") || req.headers.get("x-forwarded-for") || "", req.headers.get("user-agent") || "");
    if (req.method === "GET" && path === "rreqpub") return await (await import("./res.mjs")).pubGet(req);
    if (req.method === "POST" && path === "rreqpub") return await (await import("./res.mjs")).pubPost(req, req.headers.get("x-nf-client-connection-ip") || req.headers.get("x-forwarded-for") || "");
    if (req.method === "GET" && path === "cardspub") return await (await import("./cards.mjs")).pubGet(req);
    if (req.method === "GET" && path === "gspub") return await (await import("./gs.mjs")).pubGet(req);
    if (req.method === "POST" && path === "gspub") return await (await import("./gs.mjs")).pubPost(req, req.headers.get("x-nf-client-connection-ip") || req.headers.get("x-forwarded-for") || "");
    if (req.method === "GET" && path === "preqpub") return await (await import("./pgm.mjs")).pubGet(req);
    if (req.method === "POST" && path === "preqpub") return await (await import("./pgm.mjs")).pubPost(req, req.headers.get("x-nf-client-connection-ip") || req.headers.get("x-forwarded-for") || "");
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
    /* the Director covering a role (Mockup 64): History says "Wanangwa (as TC)" for what was done from that role's lines or workspace */
    { const h = HATS[String(req.headers.get("x-lhq-hat") || "")]; if (h && isDirector(me)) me = Object.assign({}, me, { hat: h }); }
    /* the test copy only (Mockup 74, 19 Dec): the Director becomes anyone, to test every account from one browser. Never on the pilot or live Hub. */
    if (req.method === "POST" && path === "actas") {
      if (!isPreview()) return fail("Only on the test copy.", 403);
      if (!isDirector(me)) return fail("Only the Director.", 403);
      const { id } = await req.json().catch(() => ({})), p = (await getPeople()).find(x => x.id === id && x.active !== false && x.status !== "off");
      if (!p || p.id === me.id) return fail("That person can't be opened.", 404);
      const exp = Date.now() + 12 * 3600e3;
      return json({ token: dbMode() ? A.sign({ p: p.id, v: p.pv || 1, exp }) : newToken(p), me: pub(p), expires: exp });
    }
    /* the Business Advisor (Mockup 33): reads everything, changes nothing; comments are the one thing they send */
    if (isAdv(me) && req.method !== "GET" && !["advc", "account", "push", "fb", "signout", "help"].includes(path) && !(path === "people" && ((await req.clone().json().catch(() => ({}))).action === "list"))) return fail("Advisor view: read only.", 403);
    /* the Sandbox: the Director only; it can be seen as one of the real staff or tutors */
    if (req.headers.get("x-lhq-sbx") === "1") {
      if (!inSbx()) { if (!isDirector(me)) return fail("The Sandbox is for the Director.", 403); return await SBX.run({ dir: me }, () => handle(req, context)); }
      if (req.method === "POST" && ["people", "account", "cleanup", "store", "demo", "restore", "setup", "password"].includes(path) && !(path === "people" && ((await req.clone().json().catch(() => ({}))).action === "list"))) return fail("Not in the Sandbox: this changes the real Hub.", 409);
      const as = req.headers.get("x-lhq-as");
      if (as && as !== me.id) { const p = (await getPeople()).find(x => x.id === as && x.active !== false && !["student", "parent", "director"].includes(x.role)); if (!p) return fail("That person can't be viewed in the Sandbox.", 404); me = Object.assign({}, p); }
    }
    if (req.method === "POST" && path === "sbx") return await sbxPost(req, me);
    if (req.method === "GET" && path === "state") return await state(req, me);
    if (req.method === "GET" && path === "fullbackup") return await fullBackup(me);
    if (req.method === "GET" && path === "rev") return await rev(req, me);
    /* "See their view": the Director reads a tutor's or a family's own feed, read-only (16 Dec review) */
    const viewAs = async () => { const id = new URL(req.url).searchParams.get("as"); if (!id || !isDirector(me)) return me; return (await getPeople()).find(x => x.id === id) || me; };
    if (req.method === "GET" && path === "tutor") return await tutorGet(await viewAs());
    if (req.method === "GET" && path === "master") return await masterGet(req, me);
    if (req.method === "GET" && path === "content") return await contentGet(me);
    if (req.method === "GET" && path === "place") return await placeGet(me);
    if (path === "cards") return await (await import("./cards.mjs"))[req.method === "GET" ? "get" : "post"](req, me);
    if (path === "terms") return await (await import("./terms.mjs"))[req.method === "GET" ? "get" : "post"](req, me);
    if (path === "learn") return await (await import("./learn.mjs"))[req.method === "GET" ? "get" : "post"](req, me);
    if (req.method === "GET" && path === "learncert") return await (await import("./learn.mjs")).certGet(req, me);
    if (req.method === "POST" && path === "gsx") return await (await import("./gs.mjs")).admPost(req, me);
    if (req.method === "GET" && path === "gsdoc") return await (await import("./gs.mjs")).docGet(req, me);
    if (req.method === "POST" && path === "place") return await placePost(req, me);
    if (req.method === "POST" && path === "cmp") return await cmpPost(req, me);
    if (req.method === "GET" && path === "cmp") return await cmpMine(me);
    if (req.method === "GET" && path === "team") return await teamGet(req, me);
    if (req.method === "GET" && path === "mara") { if (!(await gOn("mara", me))) return NOT_ON(); if (isTutor(me) || ["student", "parent"].includes(me.role)) return await maraGet(me); return json({ ses: await maraFor(me.name, "tutor") }); }
    if (req.method === "POST" && path === "advc") return await advPost(req, me);
    if (req.method === "POST" && path === "bank") return await bankPost(req, me);
    if (req.method === "GET" && path === "help") return await helpGet(req, me);
    if (req.method === "POST" && path === "help") return await helpPost(req, me);
    if (req.method === "GET" && path === "paid") return await (await import("./features.mjs")).paidGet(req, me);
    if (req.method === "POST" && path === "paid") return await (await import("./features.mjs")).paidPost(req, me);
    if (req.method === "POST" && path === "resadm") return await (await import("./res.mjs")).admPost(req, me);
    if (req.method === "GET" && path === "ask") return await (await import("./ask.mjs")).askGet(req, me);
    if (req.method === "GET" && path === "sylt") return await (await import("./res.mjs")).sylTopics(req, me);
    if (req.method === "GET" && path === "inv") return await (await import("./join.mjs")).invGet(me);
    if (req.method === "GET" && path === "strk") return await (await import("./join.mjs")).strkGet(me);
    if (req.method === "POST" && path === "strk") return await (await import("./join.mjs")).strkPost(req, me);
    if (req.method === "POST" && path === "pgmadm") return await (await import("./pgm.mjs")).admPost(req, me);
    if (req.method === "POST" && path === "clsok") return await (await import("./features.mjs")).clsPost(req, me);
    if (req.method === "POST" && path === "owntrk") return await (await import("./features.mjs")).ownTrkPost(req, me);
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
    if (req.method === "POST" && path === "cleanup") return await (await import("./data.mjs")).cleanupPost(req, me);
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
    if (req.method === "GET" && path === "family") return await familyGet(await viewAs());
    if (req.method === "POST" && path === "prof") return await profPost(req, me);
    if (req.method === "POST" && path === "pic") return await picPost(req, me);
    if (req.method === "GET" && path === "pics") return await picsGet(req, me);
    if (req.method === "GET" && path === "bdays") return await bdaysGet(me);
    if (req.method === "POST" && path === "wish") return await wishPost(req, me);
    if (req.method === "POST" && path === "flagdone") return await flagDone(req, me);
    if (req.method === "POST" && path === "rename") return await renameAll(req, me);
    if (req.method === "GET" && path === "syl") return await (await import("./syl.mjs")).sylGet(me);
    if (req.method === "POST" && path === "syl") return await (await import("./syl.mjs")).sylPost(req, me);
    if (req.method === "GET" && path === "stuview") return await stuView(new URL(req.url).searchParams.get("k") || "", me);
    if (req.method === "POST" && path === "family") return await familyPost(req, me);
    if (req.method === "POST" && path === "confirmer") return await setConfirmer(req, me);
    if (req.method === "POST" && path === "exams") return await examsPost(req, me);
    if (req.method === "POST" && path === "kpi") return await kpiPost(req, me);
    if (req.method === "GET" && path === "kpi") return await kpiGet(req, me);
    if (req.method === "POST" && path === "pay") return await payPost(req, me);
    if (req.method === "GET" && path === "pay") return await payGet(req, me);
    if (req.method === "GET" && path === "activity") return await activityList(req, me);
    if (req.method === "GET" && path === "jobs") return await jobsGet(req, await viewAs());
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

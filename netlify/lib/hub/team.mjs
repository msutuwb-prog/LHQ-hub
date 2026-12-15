// LHQ Hub server, part: team (split from netlify/functions/hub.mjs; see that file for the storage notes)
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
import { TZ_MS, can, fail, getPeople, isDirector, json, readAll, staff, store, writeDocs } from "./core.mjs";
import { NOT_ON, act, addrMap, dayL, formalise, gOn, gate, mwToday } from "./people.mjs";
import { isTutor, nk, writeKv } from "./data.mjs";
import { idsOfFamily, idsOfStaff, idsOfTutor, peopleWhere, pushSafe } from "./push.mjs";
import { addDaysIso, jobDone, jobDue } from "./lists.mjs";
import { jobIds } from "./tc.mjs";
import { trkLib } from "./features.mjs";

/* ---------- Content (Mockup 24): assign, write, self-check, review ---------- */
export async function contentLib() { await import("../../../site/topics.js").catch(() => {}); await import("../../../site/content.js"); return globalThis.CONTENT; }
export const mayCoord = me => isDirector(me) || can(me, "content");
export async function contentGet(me) {
  if (!(await gOn("content", me))) return NOT_ON();
  const C = await contentLib(), [kv, set, obj] = await Promise.all(["lhq_content", "lhq_settings", "lhq_obj"].map(k => store().get("kv/" + k, { type: "json" })));
  const P = (kv && kv.p) || {}, conf = C.conf(set || {});
  if (mayCoord(me) || can(me, "tutors")) return json({ p: P, conf, coord: mayCoord(me) });
  if (!isTutor(me)) return fail("This part is for tutors.", 403);
  const mine = Object.fromEntries(Object.entries(P).filter(([, x]) => x && !x.del && nk(x.tutor) === nk(me.name)));
  const O = {}; Object.values(mine).forEach(x => { const sub = String(x.syl || "").split("|")[1] || ""; O[x.id] = C.objOf(obj || {}, sub, x.tk); });
  return json({ p: mine, conf: Object.assign({}, conf, { board: undefined }), obj: O, board: conf.board ? Object.values(P).filter(x => x && !x.del).map(x => ({ tutor: x.tutor, st: x.st, due: x.due, sub: x.sub || [], tries: x.tries || 0, okAt: x.okAt || 0, stars: ((x.rev || []).slice(-1)[0] || {}).stars || 0 })) : null });
}
export async function contentPost(req, me) {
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
export async function teamData(me, a0, b0) {
  await import("../../../site/team.js"); const TD = globalThis.TEAMD, t = mwToday(), now = Date.now();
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
export async function teamGet(req, me) {
  if (!isDirector(me)) return fail("The Team page is for the Director.", 403);
  const u = new URL(req.url), rep = u.searchParams.get("rep"), t = mwToday();
  if (!rep) return json({ people: await teamData(me) });
  const per = u.searchParams.get("per"), dd = v => /^\d{4}-\d{2}-\d{2}$/.test(v || "") ? v : "";
  const a = per === "today" ? t : per === "week" ? addDaysIso(t, -((new Date(t + "T12:00:00Z").getUTCDay() + 6) % 7)) : per === "month" ? t.slice(0, 8) + "01" : dd(u.searchParams.get("a")) || t, b = per === "dates" ? (dd(u.searchParams.get("b")) || t) : t;
  if (b < a || (Date.parse(b) - Date.parse(a)) / 864e5 > 370) return fail("Choose dates up to a year apart.");
  const L = (await teamData(me, a, b)).filter(p => rep === "all" || p.id === rep);
  return json({ a, b, people: L });
}
export async function teamPost(req, me) {
  if (!isDirector(me)) return fail("The Team page is for the Director.", 403);
  const b = await req.json().catch(() => ({}));
  if (b.action === "remind") { const p = (await teamData(me)).find(x => x.id === b.id); if (!p) return fail("Not found.", 404);
    const miss = p.duties.filter(d => d.st === "bad").map(d => d.n); await pushSafe([p.id], "change", { title: "From the Director · duties", body: miss.length ? miss.join(" · ") : "Please check your Today list", url: "/#home" }); return json({ ok: true, told: 1 }); }
  return fail("Unknown action.");
}
/* ---------- Marathon (Mockup 29): the public booking page and the tutors' and families' sessions ---------- */
export async function maraLib() { await import("../../../site/topics.js").catch(() => {}); await import("../../../site/marathon.js"); return globalThis.MARA; }
export async function maraOpen() { const G = await gate(); return G.stage("mara") !== "off"; }
/* public: the published runs (one a month), or one run's sessions per mode with places left (no names of who's booked).
   Mockup 32c: in person and online have their own topics; weekends not published yet are listed but empty. */
export async function mpubGet(req) {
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
  await import("../../../site/schools.js"); const schools = globalThis.SCHOOLLIST ? globalThis.SCHOOLLIST.names(set || {}) : [];   // the one school list (15 Dec)
  return json({ runs, schools, run: { id: r.id, name: r.name, lv: r.lv, sats: r.sats, pub: r.sats.filter(d => pw.has(d)), price: r.price || M.DEF.price, len: r.len, subs: (r.subs || []).map(x => x.sub),
    pams: (r.pams || []).map(x => ({ id: x.id, name: x.name, kind: x.kind, sub: x.sub, ch: x.ch, tks: x.tks || [], price: +x.price || M.DEF.pamPrice })) }, ses });
}
/* public: a booking makes an invoice straight away; paying holds the places. One session per time slot (all subjects run at once).
   A pamphlet the student already bought isn't charged again. "Ask LHQ to pick for me" goes to whoever owns intake. */
export async function mpubPost(req, ip) {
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
export async function maraFor(name, as) {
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
export async function mara2Lib() { const M = await maraLib(); await import("../../../site/mara2.js"); return { M, K: globalThis.MARAK }; }
export const famIdsOf = async st => [...new Set((await peopleWhere(p => (p.role === "student" && nk(p.name) === nk(st)) || (p.role === "parent" && (p.children || []).some(c => nk(c) === nk(st))))).map(p => p.id).concat(await idsOfFamily(nk(st))))];
export const kidsOf = me => me.role === "student" ? [me.name] : (me.children || []);
export const mwNow = () => { const d = new Date(Date.now() + TZ_MS); return d.toISOString().slice(0, 16); };
export async function maraState() { const [kv, bk, lg, chg, set] = await Promise.all(["lhq_mara", "lhq_mbk", "lhq_mlog", "lhq_mchg", "lhq_settings"].map(k => store().get("kv/" + k, { type: "json" }))); return { kv: kv || {}, bk: bk || {}, lg: lg || {}, chg: chg || {}, set: set || {} }; }
/* a change past its reply deadline: kept if anyone said no, otherwise it's applied */
export async function maraSettle(ST, M) {
  const now = mwNow(), due = Object.values(ST.chg).filter(c => c && c.st === "sent" && M.replyBy(c.d, ST.set) <= now);
  for (const c of due) await maraResolve(c.id, M, ST);
}
export async function maraResolve(id, M, ST0) {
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
export async function maraInvSync(bkIds, M) {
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
export async function maraGet(me) {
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
export async function maraPost(req, me) {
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
    const lines = {}; Object.entries(b.lines || {}).slice(0, 20).forEach(([k, v]) => { const t0 = txt(v, 300); if (t0) lines[txt(k, 80)] = t0; });   // D4: one line per session
    await writeKv("lhq_mlog", old => { const L = Object.assign({}, old); L.treps = Object.assign({}, L.treps); L.treps[nk(me.name) + "|" + d] = { ans, flags, lines, at: now }; return L; });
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

// LHQ Hub server, part: programmes (Mockups 41, 42 and 44, approved 9–10 Dec 2026)
/* Families see the programmes that fit (site/pgm.js), request a place (a student, a parent, or a parent through a 7-day link),
   LHQ quotes (the quote carries preq = the request), and a place counts as taken only when a receipt for it is recorded:
   the Accountant confirming the payment (decided 10 Dec). Requests live in lhq_preq; everything else is read from the documents. */
/* eslint-disable */
import crypto from "node:crypto";
import { fail, json, readAll, store } from "./core.mjs";
import { nk, writeKv } from "./data.mjs";
import { idsOfStaff, pushSafe } from "./push.mjs";
import { act, mwToday } from "./people.mjs";
const dm = d => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || "")); return m ? +m[3] + " " + ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+m[2] - 1] : ""; };

export async function lib() { await import("../../../site/pgm.js"); return globalThis.PGM; }
const txt = (v, n = 120) => String(v || "").trim().slice(0, n);
const phoneOk = v => String(v || "").replace(/\D/g, "").length >= 9;
export const reqState = (r, docs) => globalThis.PGM.reqState(r, docs);
export const bookedOf = (R, docs) => globalThis.PGM.booked(R, docs);
const reqsKv = async () => { await lib(); return (await store().get("kv/lhq_preq", { type: "json" })) || {}; };
const docsAll = async () => (await readAll("doc/")).filter(d => d && !d.del);
const lite = (r, st) => ({ id: r.id, prog: r.prog, run: r.run, coh: r.coh, subs: r.subs, st: st.s, num: st.num || "", at: r.at, by: r.by, code: st.s === "link" ? r.code : "", exp: r.exp || 0 });

/* the family page's part: each child's programmes, and their requests */
export async function famProgs(fd, set) {
  const PG = await lib(), R = await reqsKv(), anyOn = PG.list(set).some(p => p.fam !== "no");
  if (!anyOn) return;
  const docs = await docsAll(), B = bookedOf(R, docs), hide = (await store().get("kv/lhq_pnot", { type: "json" })) || {}, t = mwToday();
  (fd.kids || []).forEach(k => {
    const subs = [...new Set((k.subjects || []).map(x => x.sub).concat((k.own || []).map(T => T.sub)).filter(Boolean))];
    k.progs = PG.forKid(set, { level: k.level, subs }, t, B, hide[k.key]);
    k.preqs = Object.values(R).filter(r => r && r.key === k.key).map(r => lite(r, reqState(r, docs))).filter(x => x.st !== "cancel").sort((a, b) => b.at - a.at).slice(0, 10);
  });
}
/* check a request against the programme, the run, the cohort and the places */
async function checkReq(b, kid, set) {
  const PG = await lib(), p = PG.list(set).find(x => x.id === txt(b.prog, 40));
  if (!p || p.fam !== "req") return { err: "That programme isn't taking requests." };
  if (!PG.yearOk(p, kid.level)) return { err: `${p.name} is for ${p.from} to ${p.to}.` };
  const t = mwToday(), r = PG.nextRun(p, t);
  if (!r || r.id !== txt(b.run, 40)) return { err: "Requests for that run have closed." };
  const c = r.coh.find(x => x.id === txt(b.coh, 40)); if (!c) return { err: "Pick a cohort." };
  /* the programme's subjects (any, if it names none): a student may ask for one they don't do at LHQ */
  const subs = [...new Set((Array.isArray(b.subs) ? b.subs : []).map(s => txt(s, 60)).filter(Boolean))].slice(0, 8).map(s => (p.subs.find(m => nk(m) === nk(s)) || (p.subs.length ? null : s))).filter(Boolean);
  if (!subs.length) return { err: "Pick at least one subject." };
  const R = await reqsKv(), docs = await docsAll(), B = bookedOf(R, docs);
  const full = subs.filter(s => (+B[PG.gkey(p.id, r.id, c.id, s)] || 0) >= p.cap);
  if (full.length) return { err: `${full.join(", ")} · ${c.name} is full. Pick the other cohort${r.coh.length > 1 ? "" : " or ask LHQ"}.` };
  return { p, r, c, subs, R, docs };
}
/* one open request per child, programme and run: a new one replaces one not yet quoted */
function openOf(R, docs, key, prog, run) { return Object.values(R).find(x => x && x.key === key && x.prog === prog && x.run === run && ["new", "link", "exp"].includes(reqState(x, docs).s)); }
async function tellLhq(r, p) {
  const ids = [...new Set((await idsOfStaff("quotes").catch(() => [])).concat(await idsOfStaff("director").catch(() => [])))];
  if (ids.length) await pushSafe(ids, "change", { title: `${p.name} · ${r.student}`, body: `${(r.subs || []).join(", ")} · ${r.cohName || ""}${r.call ? " · call first" : ""} · ${r.par && r.par.name ? r.par.name : ""}`, url: "/#pgm/" + p.id });
}

/* family actions: hide a card, request a place (a student), book (a parent) */
export async function famPost(b, me, kids, set) {
  const key = nk(b.key || (kids[0] || {}).key), kid = kids.find(k => k.key === key); if (!kid) return fail("Which child?", 403);
  const now = Date.now();
  if (b.action === "pnot") {
    const id = txt(b.id, 40); if (!id) return fail("Which programme?");
    await writeKv("lhq_pnot", old => { const o = Object.assign({}, old), m = Object.assign({}, o[key]); if (b.on === false) delete m[id]; else m[id] = now; o[key] = m; return o; });
    return json({ ok: true });
  }
  if (b.action !== "preq") return null;
  const C = await checkReq(b, kid, set); if (C.err) return fail(C.err);
  const { p, r, c, subs, R, docs } = C, old = openOf(R, docs, key, p.id, r.id);
  const recs = (await store().get("kv/lhq_students", { type: "json" })) || {}, rec = recs[key] || {};
  let par, st = "new", code = "", exp = 0;
  if (me.role === "parent") par = { name: me.name, phone: txt(rec.phone || me.phone, 40) };
  else if (b.who === "link") { st = "link"; code = (old && old.code) || crypto.randomBytes(6).toString("base64url").replace(/[-_]/g, "X").slice(0, 8).toUpperCase(); exp = now + 7 * 864e5; par = { name: "", phone: "" }; }
  else { par = { name: txt(b.par && b.par.name, 80), phone: txt(b.par && b.par.phone, 40) }; if (!par.name || !phoneOk(par.phone)) return fail("Add your parent's name and WhatsApp number."); }
  const id = (old && old.id) || "pr" + crypto.randomBytes(6).toString("hex");
  const v = { id, prog: p.id, progName: p.name, run: r.id, runName: r.name || "", from: r.from, to: r.to, coh: c.id, cohName: c.name, subs, key, student: kid.name, year: kid.level || "", par, by: me.role, byName: me.name, note: txt(b.note, 400), st, code, exp, at: now, via: (old && old.via) || "" };
  await writeKv("lhq_preq", o => Object.assign({}, o, { [id]: v }));
  if (st === "new") await tellLhq(v, p);
  await act(me, "programmes", "preq." + (st === "link" ? "link" : "new"), `${st === "link" ? "Sent a parent link" : "Requested a place"} · ${p.name} · ${subs.join(", ")} · ${c.name} · ${kid.name}`, "preq", id);
  return json({ ok: true, id, code, exp });
}

/* the parent's link: no sign-in; works for 7 days and only for that request */
const byCode = (R, c) => Object.values(R).find(r => r && r.code && r.code === String(c || "").trim().toUpperCase());
export async function pubGet(req) {
  const c = new URL(req.url).searchParams.get("c") || "", R = await reqsKv(), r = byCode(R, c);
  if (!r || r.st === "x") return fail("This link isn't valid. Ask for a new one.", 404);
  const docs = await docsAll(), st = reqState(r, docs);
  if (st.s === "exp") return fail("This link has ended: links work for 7 days. Ask for a new one, or call LHQ on +265 992 525 250.", 410);
  const PG = await lib(), set = (await store().get("kv/lhq_settings", { type: "json" })) || {}, p = PG.list(set).find(x => x.id === r.prog), B = bookedOf(R, docs);
  const left = (r.subs || []).map(s => ({ sub: s, left: p ? Math.max(0, p.cap - (+B[PG.gkey(r.prog, r.run, r.coh, s)] || 0)) : null, cap: p ? p.cap : null }));
  return json({ ok: true, st: st.s, student: r.student, year: r.year, prog: r.progName, line: p ? p.line : "", what: p ? [p.page.what, p.page.get].filter(Boolean).join(" ") : "", mode: p ? p.mode : "", from: r.from, to: r.to, coh: r.cohName,
    time: (() => { const run = p && p.runs.find(x => x.id === r.run), co = run && run.coh.find(x => x.id === r.coh); const h = v => { const m = /^(\d{1,2}):(\d{2})$/.exec(v || ""); return m ? ((+m[1] % 12) || 12) + (m[2] === "00" ? "" : ":" + m[2]) : ""; }; return co && co.s ? h(co.s) + "–" + h(co.e) : ""; })(), subs: left, sent: st.s !== "link", phone: String(set.phone || "265 992 525 250") });
}
export async function pubPost(req, ip) {
  const b = await req.json().catch(() => ({})), now = Date.now();
  const rl = (await store().get("kv/lhq_prl", { type: "json" })) || {}, ipk = crypto.createHash("sha256").update(String(ip || "?")).digest("hex").slice(0, 16), recent = (rl[ipk] || []).filter(x => now - x < 3600e3);
  if (recent.length >= 8) return fail("Too many requests from here in the last hour. Please call LHQ on +265 992 525 250.", 429);
  await writeKv("lhq_prl", old => Object.assign({}, old, { [ipk]: recent.concat([now]) }));
  const R = await reqsKv(), r = byCode(R, b.c); if (!r || r.st === "x") return fail("This link isn't valid. Ask for a new one.", 404);
  const docs = await docsAll(); if (reqState(r, docs).s === "exp") return fail("This link has ended. Ask for a new one.", 410);
  if (r.st !== "link") return json({ ok: true, already: true });
  const par = { name: txt(b.name, 80), phone: txt(b.phone, 40) }; if (!par.name || !phoneOk(par.phone)) return fail("Add your name and WhatsApp number.");
  const v = Object.assign({}, r, { par, st: "new", call: b.action === "call", sentAt: now });
  await writeKv("lhq_preq", o => Object.assign({}, o, { [r.id]: v }));
  const PG = await lib(), p = PG.list((await store().get("kv/lhq_settings", { type: "json" })) || {}).find(x => x.id === r.prog) || { name: r.progName };
  await tellLhq(v, p);
  return json({ ok: true, text: b.action === "call" ? "Thank you. LHQ will call you, usually the same day." : "Thank you. LHQ will send you a quote on WhatsApp, usually the same day. The place is booked once it's paid." });
}

/* LHQ: not going ahead (frees nothing: only paid places count), the tutor for a group (makes it a class), and the call made */
export async function admPost(req, me) {
  const { can, isDirector } = await import("./core.mjs");
  if (!(isDirector(me) || can(me, "quotes"))) return fail("You don't have permission to handle programme requests.", 403);
  const b = await req.json().catch(() => ({})), now = Date.now(), R = await reqsKv();
  if (b.action === "cancel" || b.action === "called") {
    const r = R[txt(b.id, 40)]; if (!r) return fail("That request isn't here.", 404);
    const v = b.action === "cancel" ? Object.assign({}, r, { st: "x", xby: me.name, xat: now, xwhy: txt(b.why, 200) }) : Object.assign({}, r, { call: false, called: { by: me.name, at: now } });
    await writeKv("lhq_preq", o => Object.assign({}, o, { [r.id]: v }));
    await act(me, "programmes", "preq." + b.action, `${b.action === "cancel" ? "Not going ahead" : "Called"} · ${r.progName} · ${r.student}`, "preq", r.id);
    return json({ ok: true });
  }
  if (b.action === "tutor") {
    const g = { prog: txt(b.prog, 40), run: txt(b.run, 40), coh: txt(b.coh, 40), sub: txt(b.sub, 60) }, tutor = txt(b.tutor, 80);
    await writeKv("lhq_pgrp", o => Object.assign({}, o, { [[g.prog, g.run, g.coh, nk(g.sub)].join("|")]: Object.assign(g, { tutor, by: me.name, at: now }) }));
    await syncClasses();
    return json({ ok: true });
  }
  return fail("Unknown action.");
}
/* booked groups act as classes (decided 9 Dec): one class per group with a tutor, holding the students whose place is paid */
export async function syncClasses() {
  const G = (await store().get("kv/lhq_pgrp", { type: "json" })) || {}; if (!Object.keys(G).length) return;
  const PG = await lib(), R = await reqsKv(), docs = await docsAll(), set = (await store().get("kv/lhq_settings", { type: "json" })) || {}, L = PG.list(set);
  const cur = (await store().get("kv/lhq_classes", { type: "json" })) || {}, out = {};
  Object.entries(G).forEach(([k, g]) => { const p = L.find(x => x.id === g.prog), run = p && p.runs.find(x => x.id === g.run), co = run && run.coh.find(x => x.id === g.coh); if (!p || !run || !co) return;
    const stu = [...new Set(Object.values(R).filter(r => r && r.prog === g.prog && r.run === g.run && r.coh === g.coh && (r.subs || []).some(s => nk(s) === nk(g.sub)) && reqState(r, docs).s === "paid").map(r => r.key).filter(Boolean))].sort();
    const id = "pg" + crypto.createHash("sha256").update(k).digest("hex").slice(0, 12), was = cur[id];
    const v = { id, name: `${p.name} · ${g.sub} · ${co.name}`, sub: g.sub, mode: (run.mode || p.mode) === "onl" ? "online" : "in person", stu, tutor: g.tutor, at: Date.now(), pgm: { prog: g.prog, run: g.run, coh: g.coh, from: run.from, to: run.to }, ok: { by: "LHQ Programmes", at: Date.now() }, by: "LHQ Programmes" };
    if (!g.tutor || !stu.length) { if (was && !was.del) out[id] = Object.assign({}, was, { del: true, at: Date.now() }); return; }
    if (!was || was.del || was.tutor !== v.tutor || (was.stu || []).join() !== stu.join() || was.name !== v.name) out[id] = v; });
  if (Object.keys(out).length) await writeKv("lhq_classes", o => Object.assign({}, o, out));
}
/* a receipt for a request was saved: refresh the classes (called from the document save) */
export async function afterDocs(docs) { if (!(docs || []).some(d => d && d.preq)) return;
  await syncClasses().catch(e => console.error("pgm classes", e));
  /* a Study Tracker user whose place is paid: a full LHQ account */
  const R = await reqsKv(), all = await docsAll(), keys = [...new Set(Object.values(R).filter(r => r && r.key && reqState(r, all).s === "paid").map(r => r.key))];
  if (keys.length) await (await import("./join.mjs")).becameLhq(keys).catch(e => console.error("trk to lhq", e)); }

/* the notice to LHQ parents (Mockup 44 frame 1): once per run when booking opens, only where it fits, not while a payment is
   overdue, and not if they've switched off LHQ programmes. Called from the 9am push run. */
export async function noticeRun(once, pushTo, S, t, getCards) {
  const { dbMode } = await import("./core.mjs"), { q } = await import("../db.mjs"); if (!dbMode()) return;
  const set = (await store().get("kv/lhq_settings", { type: "json" })) || {}, PG = await lib(), L = PG.list(set).filter(p => p.fam === "req" && PG.status(p, t).k === "open"); if (!L.length) return;
  const rows = await q("SELECT s.name AS st, s.level, g.parent_id AS pid FROM guardians g JOIN students s ON s.id = g.student_id WHERE NOT g.del AND NOT s.del", []);
  const cards = await getCards(), its = S.items(cards, t), R = await reqsKv(), docs = await docsAll(), B = bookedOf(R, docs), hide = (await store().get("kv/lhq_pnot", { type: "json" })) || {};
  const over = overdueKeys(docs, set, t);
  for (const r of rows) { const key = nk(r.st); if (over.has(key)) continue;
    const subs = [...new Set(its.filter(it => nk(it.st) === key).map(it => it.sub))], c = PG.forKid(set, { level: r.level, subs }, t, B, hide[key]).find(x => x.card); if (!c) continue;
    if (Object.values(R).some(x => x && x.key === key && x.prog === c.id && x.run === c.run.id && reqState(x, docs).s !== "cancel")) continue;
    const g = c.groups.filter(x => x.left > 0).sort((a, b) => a.left - b.left)[0], N = String(r.st).split(" ")[0];
    await once(`pgm|${c.id}|${c.run.id}|${r.pid}|${key}`, () => pushTo([r.pid], "pgm", { title: `${c.name} is open for ${N}`, body: `${dm(c.run.from)} to ${dm(c.run.to)} · groups of ${c.cap} at most${g ? `. ${g.sub} ${g.cohName.toLowerCase()}s: ${g.left} place${g.left === 1 ? "" : "s"} left.` : "."}`, url: "/#me/prog/" + c.id }));
  }
}
/* students with an invoice overdue (the same sums as the family page, without the payment plan) */
export function overdueKeys(docs, set, t) {
  const num = v => Number(String(v || "").replace(/[^\d.-]/g, "")) || 0, grace = Math.max(0, Math.round(Number((set && set.graceDays) ?? 3) || 0)), out = new Set();
  const addD = (d, n) => { const x = new Date(d + "T00:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  docs.filter(d => d.type === "invoice").forEach(d => { const sub = (d.items || []).reduce((s, it) => s + num(it.sessions) * num(it.cost), 0), dc = Math.min(Math.max(d.discType === "amt" ? num(d.discValue) : sub * num(d.discValue) / 100, 0), sub), total = (d.items || []).length ? sub - dc : num(d.total);
    const paid = Math.max(num(d.paid), ...docs.filter(r => r.type === "receipt" && String(r.ref || "").trim().toUpperCase() === String(d.number || "").trim().toUpperCase()).map(r => num(r.prevPaid) + num(r.received)));
    const due = d.dueDate || ""; if (total - paid > 0.5 && due && addD(due, grace) < t) out.add(nk(d.student || d.name)); });
  return out; }

// LHQ Hub server, part: resources and the Learn & Study System for every student (Mockup 49, approved 11 Dec 2026)
/* Students ask for resources (study guides, Review Packs, more later) per subject; a parent pays (a 7-day link, their details, or
   their own account). LHQ quotes (the quote carries rreq), the Accountant records the receipt, Admin marks items ready or not
   available yet, then collected or delivered. A delivered resource that "turns on ARS + SRA reviews" switches that subject of
   the student's own tracker from Recall reviews to Self Mark with ARS + SRA. Requests: lhq_rreq. */
/* eslint-disable */
import crypto from "node:crypto";
import { can, fail, isDirector, json, readAll, store } from "./core.mjs";
import { nk, writeKv } from "./data.mjs";
import { idsOfStaff, pushSafe } from "./push.mjs";
import { act } from "./people.mjs";

export async function lib() { await import("../../../site/lss.js"); return globalThis.LSS; }
const txt = (v, n = 120) => String(v || "").trim().slice(0, n);
const kvGet = async k => (await store().get("kv/" + k, { type: "json" })) || {};
const docsAll = async () => (await readAll("doc/")).filter(d => d && !d.del);
const GET = { collect: "Collect at LHQ", ll: "Delivery in Lilongwe", out: "Outside Lilongwe" };
const lvOf = (L, prof, level) => L.prog(prof && prof.prog ? prof.prog : L.progOfYear(level)).lv;

/* the student's own profile: a tracker user's programme and subjects (sign-up, My subjects); an LHQ student's from their cards */
async function profOf(k, M) { const L = await lib(), m = M[k.key];
  if (m && m.prog) return { prog: m.prog, subs: m.subs || [], trk: !m.lhq };
  const subs = [...new Set((k.subjects || []).map(x => x.sub))]; return { prog: L.progOfYear(k.level), subs, trk: false }; }
/* subjects with a resource that turns on ARS + SRA, delivered or collected */
export function packsOf(R, set, key, L) { const ars = new Set(L.res(set).filter(r => r.ars).map(r => r.id)), out = new Set();
  Object.values(R || {}).forEach(r => { if (!r || r.key !== key || !["delivered", "collected"].includes(r.out)) return; (r.items || []).forEach(i => { if (i.st !== "na" && ars.has(i.res)) out.add(nk(i.sub)); }); });
  return out; }

/* the family page's part */
export async function famRes(fd, set) {
  const L = await lib(), M = await kvGet("lhq_trku"), R = await kvGet("lhq_rreq"), anyR = Object.keys(R).length, docs = anyR ? await docsAll() : [];
  for (const k of fd.kids || []) {
    const P = await profOf(k, M), lv = L.prog(P.prog).lv; k.prof = { prog: P.prog, progL: L.prog(P.prog).l, subs: P.subs, trk: P.trk };
    k.res = L.offer(set, lv, P.subs.length ? P.subs : (k.own || []).map(T => T.sub));
    k.rreqs = Object.values(R).filter(r => r && r.key === k.key).map(r => ({ id: r.id, items: r.items, get: r.get, st: L.rreqState(r, docs), at: r.at, code: r.st === "link" ? r.code : "", num: ((docs.filter(d => d.rreq === r.id && ["quote", "invoice"].includes(d.type)).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0))[0]) || {}).number || "", readyAt: r.readyAt || 0, outAt: r.outAt || 0 })).filter(r => r.st !== "cancel").sort((a, b) => b.at - a.at).slice(0, 10);
    /* each own subject's review type (Mockup 49 frame 3): Recall until a pack that turns on ARS + SRA is delivered;
       LHQ students keep ARS + SRA for the subjects they're taught at LHQ (they get the sheets) */
    const pk = packsOf(R, set, k.key, L), taught = new Set(P.trk ? [] : (k.subjects || []).map(x => nk(x.sub)));
    (k.own || []).forEach(T => { T.mode = pk.has(nk(T.sub)) || taught.has(nk(T.sub)) ? "ars" : "recall"; T.packFrom = pk.has(nk(T.sub)) ? 1 : 0; });
  }
  fd.lessons = L.lessons(set, (fd.kids || []).some(k => k.prof && k.prof.trk));
  fd.deliv = { ll: !!(L.deliv(set).ll >= 0) };
}

/* family actions: ask for resources, change a tracker user's programme and subjects */
export async function famPost(b, me, kids, set) {
  const L = await lib(), key = nk(b.key || (kids[0] || {}).key), kid = kids.find(k => k.key === key); if (!kid) return fail("Which child?", 403);
  const now = Date.now();
  if (b.action === "mysubs") { if (me.role !== "student") return fail("For students.", 403);
    const M = await kvGet("lhq_trku"), m = M[key]; if (!m) return fail("Your subjects come from your LHQ tuition.", 400);
    const prog = L.PROGS.some(p => p.id === b.prog) ? b.prog : m.prog, subs = [...new Set((Array.isArray(b.subs) ? b.subs : []).map(s => txt(s, 60)).filter(Boolean))].slice(0, 14);
    if (!subs.length) return fail("Pick at least one subject.");
    await writeKv("lhq_trku", o => Object.assign({}, o, { [key]: Object.assign({}, o[key], { prog, subs, subsAt: now }) })); return json({ ok: true }); }
  if (b.action !== "rreq") return null;
  const M = await kvGet("lhq_trku"), P = await profOf(Object.assign({}, kid, { subjects: [] }), M), lv = lvOf(L, M[key], kid.level), all = L.res(set);
  const items = (Array.isArray(b.items) ? b.items : []).slice(0, 30).map(i => ({ res: txt(i.res, 40), sub: txt(i.sub, 60) })).filter(i => { const r = all.find(x => x.id === i.res); return r && +r.price[lv] > 0 && i.sub && (!r.subs.length || r.subs.some(s => nk(s) === nk(i.sub))); })
    .filter((i, n, A) => A.findIndex(j => j.res === i.res && nk(j.sub) === nk(i.sub)) === n).map(i => Object.assign(i, { name: all.find(x => x.id === i.res).name, st: "" }));
  if (!items.length) return fail("Pick at least one resource.");
  const get = GET[b.get] ? b.get : "collect", recs = await kvGet("lhq_students"), rec = recs[key] || {};
  let par, st = "new", code = "", exp = 0, addr = null;
  if (me.role === "parent") { par = { name: me.name, phone: txt(rec.phone || me.phone, 40) }; if (get !== "collect") { addr = { where: txt(b.where, 60), addr: txt(b.addr, 200), to: txt(b.to, 80) || me.name }; if (!addr.addr) return fail("Add the address."); } }
  else if (b.who === "link") { st = "link"; code = crypto.randomBytes(6).toString("base64url").replace(/[-_]/g, "X").slice(0, 8).toUpperCase(); exp = now + 7 * 864e5; par = { name: "", phone: "" }; }
  else { par = { name: txt(b.par && b.par.name, 80), phone: txt(b.par && b.par.phone, 40) }; if (!par.name || String(par.phone).replace(/\D/g, "").length < 9) return fail("Add your parent's name and WhatsApp number."); }
  const id = "rr" + crypto.randomBytes(6).toString("hex"), m = M[key] || {};
  const v = { id, key, student: kid.name, year: kid.level || m.year || "", prog: P.prog, lv, items, get, addr, par, by: me.role, byName: me.name, st, code, exp, at: now, via: m.via ? (m.viaKind === "inv" ? "invited by " + m.viaName : "LHQ link: " + m.viaName) : "" };
  await writeKv("lhq_rreq", o => Object.assign({}, o, { [id]: v }));
  if (st === "new") await tell(v);
  await act(me, "resources", "rreq." + (st === "link" ? "link" : "new"), `${st === "link" ? "Sent a parent link" : "Asked for resources"} · ${items.map(i => i.name + " · " + i.sub).join(", ")} · ${kid.name}`, "rreq", id).catch(() => null);
  return json({ ok: true, id, code, exp });
}
async function tell(r) { const ids = [...new Set((await idsOfStaff("quotes").catch(() => [])).concat(await idsOfStaff("director").catch(() => [])))];
  if (ids.length) await pushSafe(ids, "change", { title: `Resources · ${r.student}`, body: `${r.items.length} item${r.items.length === 1 ? "" : "s"} · ${GET[r.get]}${r.call ? " · call first" : ""}`, url: "/#res" }); }

/* the parent's link: no sign-in, 7 days, that request only */
const byCode = (R, c) => Object.values(R).find(r => r && r.code && r.code === String(c || "").trim().toUpperCase());
export async function pubGet(req) { const L = await lib(), c = new URL(req.url).searchParams.get("c") || "", R = await kvGet("lhq_rreq"), r = byCode(R, c);
  if (!r || r.st === "x") return fail("This link isn't valid. Ask for a new one.", 404);
  if (r.st === "link" && r.exp < Date.now()) return fail("This link has ended: links work for 7 days. Ask for a new one, or call LHQ on +265 992 525 250.", 410);
  const set = await kvGet("lhq_settings"), all = L.res(set);
  return json({ ok: true, kind: "res", sent: r.st !== "link", student: r.student, year: r.year, prog: L.prog(r.prog).l, items: r.items.map(i => ({ name: i.name, sub: i.sub, inside: (all.find(x => x.id === i.res) || {}).inside || "" })), get: r.get, getL: GET[r.get], phone: String(set.phone || "265 992 525 250") }); }
export async function pubPost(req, ip) { const b = await req.json().catch(() => ({})), now = Date.now();
  const rl = await kvGet("lhq_prl"), ipk = crypto.createHash("sha256").update(String(ip || "?")).digest("hex").slice(0, 16), recent = (rl[ipk] || []).filter(x => now - x < 3600e3);
  if (recent.length >= 8) return fail("Too many requests from here in the last hour. Please call LHQ on +265 992 525 250.", 429);
  await writeKv("lhq_prl", old => Object.assign({}, old, { [ipk]: recent.concat([now]) }));
  const R = await kvGet("lhq_rreq"), r = byCode(R, b.c); if (!r || r.st === "x") return fail("This link isn't valid. Ask for a new one.", 404);
  if (r.st !== "link") return json({ ok: true, already: true }); if (r.exp < now) return fail("This link has ended. Ask for a new one.", 410);
  const par = { name: txt(b.name, 80), phone: txt(b.phone, 40) }; if (!par.name || par.phone.replace(/\D/g, "").length < 9) return fail("Add your name and WhatsApp number.");
  let addr = null; if (r.get !== "collect") { addr = { where: txt(b.where, 60), addr: txt(b.addr, 200), to: txt(b.to, 80) || par.name }; if (!addr.addr) return fail("Add the address."); if (r.get === "out" && !addr.where) return fail("Which town?"); }
  const v = Object.assign({}, r, { par, addr, st: "new", call: b.action === "call", sentAt: now });
  await writeKv("lhq_rreq", o => Object.assign({}, o, { [r.id]: v })); await tell(v);
  return json({ ok: true, text: b.action === "call" ? "Thank you. LHQ will call you, usually the same day." : "Thank you. LHQ will send you a quote on WhatsApp with the prices" + (r.get === "collect" ? "" : " and the delivery fee") + ", usually the same day." }); }

/* LHQ: items ready or not available yet, then collected or delivered; not going ahead */
export async function admPost(req, me) {
  if (!(isDirector(me) || can(me, "quotes"))) return fail("You don't have permission to handle resource requests.", 403);
  const b = await req.json().catch(() => ({})), now = Date.now(), R = await kvGet("lhq_rreq"), r = R[txt(b.id, 40)]; if (!r) return fail("That request isn't here.", 404);
  const L = await lib(), docs = await docsAll(), st = L.rreqState(r, docs);
  let v = JSON.parse(JSON.stringify(r)), what = "";
  if (b.action === "item") { const i = Number(b.i), s = ["ready", "na", ""].includes(b.st) ? b.st : null; if (!v.items[i] || s == null) return fail("Which item?"); v.items[i].st = s; v.items[i].stAt = now; if (s === "ready" && !v.readyAt && v.items.every(x => x.st)) v.readyAt = now; what = `${v.items[i].name} · ${v.items[i].sub}: ${s === "ready" ? "ready" : s === "na" ? "not available yet" : "cleared"}`; }
  else if (b.action === "out") { if (!["paid", "ready"].includes(st)) return fail("Only once it's paid."); const o = b.out === "delivered" ? "delivered" : "collected"; if (!v.items.some(x => x.st === "ready")) return fail("Mark what's ready first."); v.out = o; v.outAt = now; v.outBy = me.name; what = o === "delivered" ? "Delivered" : "Collected"; }
  else if (b.action === "cancel") { v.st = "x"; v.xby = me.name; v.xat = now; v.xwhy = txt(b.why, 200); what = "Not going ahead"; }
  else if (b.action === "called") { v.call = false; v.called = { by: me.name, at: now }; what = "Called"; }
  else return fail("Unknown action.");
  await writeKv("lhq_rreq", o => Object.assign({}, o, { [v.id]: v }));
  await act(me, "resources", "rreq." + b.action, `${what} · ${r.student}`, "rreq", r.id).catch(() => null);
  return json({ ok: true });
}
/* syllabus topics for Log a topic (Mockup 49 frame 9): the names LHQ uses, with Settings › Syllabuses changes */
export async function sylTopics(req, me) {
  if (!["student", "parent"].includes(me.role) && !me.role) return fail("Sign in.", 401);
  const k = txt(new URL(req.url).searchParams.get("k"), 120), S = await import("./syl.mjs"), over = await kvGet("lhq_syl");
  const L = await S.topicsOf(k, over).catch(() => []); return json({ ok: true, k, topics: L || [] });
}

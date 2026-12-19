// LHQ Hub server, part: Learning (Mockups 61 and 61b, approved Dec 2026)
/* Courses and videos with deadlines, prompts, follow-ups and proof, for staff, students and parents.
   An item is a video, a set of videos (in order or not) or a course on another platform (with sections to tick or none).
   It is Required (with "done within" days from when it reaches the person) or Recommended, for one audience.
   lhq_learn: items · lhq_learnp: each person's progress, by person id · lhq_learncert: certificates. All saved by the Hub only.
   Reviews go to the Director (or whoever has Learning in Who does what, when there is one). */
/* eslint-disable */
import { fail, getPeople, isDirector, json, readAll, store } from "./core.mjs";
import { nk, isTutor, writeKv } from "./data.mjs";
import { act, gOn, NOT_ON, familyOf, mwToday } from "./people.mjs";
import { pushSafe } from "./push.mjs";

const txt = (v, n = 200) => String(v == null ? "" : v).trim().slice(0, n);
const kv = async k => (await store().get("kv/" + k, { type: "json" })) || {};
const addDays = (d, n) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const CERT_MAX = 900000;
const wk = (k, f) => writeKv(k, o => f(o || {}));
export const KINDS = ["video", "set", "course", "tick"];
export const PROMPTS = ["staff", "student", "none"];
/* who an item is for: one audience */
export const FOR = [["staff", "All staff"], ["role:tutor", "Tutors"], ["role:office", "Office staff"], ["perm:tcoord", "Tuition Coordinator"], ["perm:lsc", "L&S Coordinator"], ["perm:content", "Content Coordinator"],
  ["perm:acct", "Accountant"], ["perm:bdo", "BDO"], ["stu:all", "All students"]].concat(Array.from({ length: 9 }, (_, i) => ["stu:y:Year " + (i + 5), "Students · Year " + (i + 5)]),
  [["stu:p:term", "Students · Term to Term"], ["stu:p:fast", "Students · Fast Track"], ["stu:p:hol", "Students · Holiday"], ["par:all", "Parents"]]);
const progOfCard = c => { const t = String((c && c.tt) || "").toLowerCase(); return t === "fast" ? "fast" : t === "hol" ? "hol" : "term"; };
/* the tags a person answers to */
export function tagsOf(me, cards) {
  if (!me) return [];
  if (me.role === "director") return ["staff", "role:director"];
  if (me.role === "admin") return ["staff", "role:office"].concat((me.perms || []).map(p => "perm:" + p), isTutor(me) ? ["role:tutor"] : []);
  if (me.role === "tutor" || isTutor(me)) return ["staff", "role:tutor"];
  if (me.role === "student") { const C = (cards || []).filter(c => nk(c.student) === nk(me.name)); return ["stu:all"].concat(C.map(c => "stu:y:" + c.year).filter(Boolean), C.map(c => "stu:p:" + progOfCard(c))); }
  if (me.role === "parent") return ["par:all"];
  return [];
}
const forMe = (it, tags) => it && !it.x && tags.includes(it.for);
const reviewer = me => isDirector(me);
/* cleaning an item the Director saves */
function cleanItem(b, old, me) {
  const kind = KINDS.includes(b.kind) ? b.kind : "video", now = Date.now();
  const vids = (Array.isArray(b.vids) ? b.vids : []).slice(0, 40).map((v, i) => ({ id: txt(v.id, 20) || "v" + (i + 1) + "_" + now.toString(36), t: txt(v.t, 120) || "Video " + (i + 1), url: txt(v.url, 300), len: txt(v.len, 20), d: txt(v.d, 400),
    q: (Array.isArray(v.q) ? v.q : []).map(q => txt(q, 200)).filter(Boolean).slice(0, 3), use: !!v.use })).filter(v => v.url);
  const it = Object.assign({}, old, {
    id: old ? old.id : "L" + now.toString(36), kind, t: txt(b.t, 120), d: txt(b.d, 600), link: txt(b.link, 300), plat: txt(b.plat, 60), len: txt(b.len, 30),
    cost: ["free", "lhq", "paid"].includes(b.cost) ? b.cost : "free", for: FOR.some(f => f[0] === b.for) ? b.for : "staff", req: !!b.req, within: Math.max(1, Math.min(120, Math.round(+b.within || 14))),
    kpi: !!b.kpi, order: b.order !== false, sugg: b.sugg !== false, vids: kind === "video" ? vids.slice(0, 1) : kind === "set" ? vids : [],
    secs: kind === "course" ? (Array.isArray(b.secs) ? b.secs : String(b.secs || "").split("\n")).map(s => txt(s, 120)).filter(Boolean).slice(0, 40) : [],
    pr: PROMPTS.includes(b.pr) ? b.pr : "staff", extra: txt(b.extra, 200), fu: !!b.fu && b.pr === "staff", cert: !!b.cert && kind === "course", watch: 90,
    at: old ? old.at : now, by: old ? old.by : me.name, ed: now });
  if (it.for === "par:all") { it.pr = "none"; it.fu = false; }
  return it;
}
const missItem = it => !it.t ? "Give it a title." : (it.kind === "video" || it.kind === "set") && !it.vids.length ? "Add at least one video link." : it.kind === "course" && !it.link ? "Add the course link." : "";

/* where a person is with an item */
export function stateOf(it, p, t) {
  p = p || {}; const start = p.st || t, due = it.req ? addDays(start, it.within) : null, V = it.vids || [], vd = V.filter(v => ((p.v || {})[v.id] || {}).done).length;
  const S = it.secs || [], sd = S.filter((s, i) => (p.s || {})[i]).length, partsN = V.length || S.length, partsD = V.length ? vd : sd;
  const allParts = partsN ? partsD >= partsN : true, done = !!p.done, late = !done && due && t > due;
  const sugg = V.length && it.sugg && it.req ? V.map((v, i) => addDays(start, Math.max(1, Math.round(it.within * (i + 1) / V.length)))) : [];
  const behind = sugg.filter((d, i) => d < t && !((p.v || {})[V[i].id] || {}).done).length;
  const fuDue = p.fuDue && !p.fua ? p.fuDue : null;
  return { start, due, done, late, partsN, partsD, allParts, sugg, behind, fuDue, fuNow: !!(fuDue && fuDue <= t) };
}
async function audience(it) {
  const P = (await getPeople()) || [], cards = (await readAll("doc/")).filter(d => d && !d.del && d.type === "card");
  return P.filter(p => p && p.active !== false && !p.off && forMe(it, tagsOf(p, cards)));
}

/* GET: my items with where I am; the Director also gets everything for reviewing */
export async function get(req, me) {
  if (!(await gOn("learning", me))) return NOT_ON();
  const t = mwToday(), L = await kv("lhq_learn"), all = Object.values(L.items || {}).filter(it => it && !it.x);
  const cards = ["student", "parent"].includes(me.role) ? (await readAll("doc/")).filter(d => d && !d.del && d.type === "card") : [];
  const tags = tagsOf(me, cards), mine = all.filter(it => forMe(it, tags)), P = await kv("lhq_learnp"), my = P[me.id] || {};
  /* an item reaches a person the first time they see it: that's when "done within" starts */
  const fresh = mine.filter(it => !my[it.id]);
  if (fresh.length) await wk("lhq_learnp", o => { const m = Object.assign({}, o[me.id]); fresh.forEach(it => { if (!m[it.id]) m[it.id] = { st: t }; }); return Object.assign({}, o, { [me.id]: m }); });
  const prog = Object.assign({}, my); fresh.forEach(it => { if (!prog[it.id]) prog[it.id] = { st: t }; });
  const out = { ok: true, t, items: mine, prog, rev: reviewer(me), FOR };
  /* parents: their children's Required items, done or not */
  if (me.role === "parent") {
    const kids = await familyOf(me), people = (await getPeople()) || [], C = (await readAll("doc/")).filter(d => d && !d.del && d.type === "card");
    out.kids = kids.map(k => { const sp = people.find(p => p.role === "student" && nk(p.name) === k.key), tg = tagsOf({ role: "student", name: k.name }, C), R = all.filter(it => it.req && forMe(it, tg));
      return { name: k.name, items: R.map(it => { const s = stateOf(it, sp ? (P[sp.id] || {})[it.id] : null, t); return { id: it.id, t: it.t, done: s.done, due: s.due, late: s.late }; }) }; });
  }
  if (reviewer(me)) {
    const people = ((await getPeople()) || []).filter(p => p && p.active !== false);
    out.all = all; out.people = people.map(p => ({ id: p.id, name: p.name, role: p.role })); out.progAll = P;
    out.spot = !!((await kv("lhq_settings")).learnSpot);
  }
  return json(out);
}

/* POST: the Director's items; everyone's progress, answers and follow-ups; reviewing */
export async function post(req, me) {
  if (!(await gOn("learning", me))) return NOT_ON();
  const b = await req.json().catch(() => ({})), t = mwToday(), now = Date.now(), A = b.action;
  if (A === "save" || A === "del" || A === "rev" || A === "reply" || A === "spot") {
    if (!reviewer(me)) return fail("Only the Director changes Learning.", 403);
    if (A === "spot") { await wk("lhq_settings", o => Object.assign({}, o, { learnSpot: !!b.on })); return json({ ok: true }); }
    if (A === "save") {
      const L = await kv("lhq_learn"), old = b.id ? (L.items || {})[b.id] : null; if (b.id && !old) return fail("Not found.", 404);
      const it = cleanItem(b, old, me), miss = missItem(it); if (miss) return fail(miss);
      await wk("lhq_learn", o => ({ items: Object.assign({}, (o || {}).items, { [it.id]: it }) }));
      await act(me, "learning", old ? "learn.edit" : "learn.add", `${old ? "Changed" : "Added"} ${it.t} in Learning`, "learn", it.id);
      let told = 0;
      if (!old && b.tell !== false) { const who = await audience(it); told = who.length; if (who.length) await pushSafe(who.map(p => p.id), "change", { title: (it.req ? "To do · " : "New in Learning · ") + it.t, body: it.req ? `Done within ${it.within} days` : "Recommended", url: "/#learn/i/" + it.id }); }
      return json({ ok: true, id: it.id, told });
    }
    if (A === "del") { await wk("lhq_learn", o => { const I = Object.assign({}, (o || {}).items), x = I[b.id]; if (x) I[b.id] = Object.assign({}, x, { x: now }); return { items: I }; }); return json({ ok: true }); }
    const pid = txt(b.pid, 40), id = txt(b.id, 40), what = b.what === "fu" ? "fu" : "p";
    if (A === "rev") { await wk("lhq_learnp", o => { const m = Object.assign({}, o[pid]), r = m[id]; if (!r) return o; m[id] = Object.assign({}, r, { [what === "fu" ? "fuRev" : "rev"]: { by: me.name, at: now } }); return Object.assign({}, o, { [pid]: m }); }); return json({ ok: true }); }
    if (A === "reply") { const msg = txt(b.text, 600); if (!msg) return fail("Write the reply.");
      await wk("lhq_learnp", o => { const m = Object.assign({}, o[pid]), r = m[id]; if (!r) return o; m[id] = Object.assign({}, r, { reply: { by: me.name, at: now, text: msg }, [what === "fu" ? "fuRev" : "rev"]: { by: me.name, at: now } }); return Object.assign({}, o, { [pid]: m }); });
      const it = ((await kv("lhq_learn")).items || {})[id]; await pushSafe([pid], "change", { title: "Reply · " + ((it && it.t) || "Learning"), body: msg.slice(0, 120), url: "/#learn/i/" + id }); return json({ ok: true }); }
  }
  const it = ((await kv("lhq_learn")).items || {})[txt(b.id, 40)];
  const cards = ["student", "parent"].includes(me.role) ? (await readAll("doc/")).filter(d => d && !d.del && d.type === "card") : [];
  if (!it || !forMe(it, tagsOf(me, cards))) return fail("That isn't in your Learning.", 404);
  const upd = async f => { let res; await wk("lhq_learnp", o => { const m = Object.assign({}, o[me.id]), r = Object.assign({ st: t }, m[it.id]); res = f(r); m[it.id] = r; return Object.assign({}, o, { [me.id]: m }); }); return res; };
  const vid = (it.vids || []).find(v => v.id === b.vid);
  if (A === "watch") { if (!vid) return fail("Not found.", 404); const w = Math.max(0, Math.min(100, Math.round(+b.w || 0)));
    await upd(r => { r.v = Object.assign({}, r.v); const x = Object.assign({}, r.v[vid.id]); x.w = Math.max(x.w || 0, w); if (b.noemb) x.noemb = 1; r.v[vid.id] = x; }); return json({ ok: true }); }
  if (A === "vdone") { if (!vid) return fail("Not found.", 404);
    const P0 = ((await kv("lhq_learnp"))[me.id] || {})[it.id] || {}, x0 = (P0.v || {})[vid.id] || {};
    if (it.order) { const i = it.vids.indexOf(vid); if (i > 0 && !(((P0.v || {})[it.vids[i - 1].id]) || {}).done) return fail("Finish the video before this one first."); }
    if (!x0.noemb && (x0.w || 0) < it.watch) return fail(`Watch at least ${it.watch}% first. You're at ${x0.w || 0}%.`);
    const ans = (Array.isArray(b.ans) ? b.ans : []).map(a => txt(a, 600)); if (vid.q.some((q, i) => !ans[i])) return fail("Answer the question" + (vid.q.length > 1 ? "s" : "") + " first.");
    await upd(r => { r.v = Object.assign({}, r.v); r.v[vid.id] = Object.assign({}, r.v[vid.id], { done: now, ans: ans.slice(0, vid.q.length), use: txt(b.use, 300) }); });
    /* a lone video with no prompts is done when it's watched and answered */
    if (it.pr === "none" && it.vids.every(v => v.id === vid.id || ((P0.v || {})[v.id] || {}).done)) await upd(r => { r.done = now; });
    return json({ ok: true }); }
  if (A === "sec") { const i = Math.round(+b.i); if (!(i >= 0 && i < (it.secs || []).length)) return fail("Not found.", 404); await upd(r => { r.s = Object.assign({}, r.s); if (b.on) r.s[i] = now; else delete r.s[i]; }); return json({ ok: true }); }
  if (A === "tick") { if (it.pr !== "none" && it.kind !== "tick") return fail("Send your answers to finish this one."); await upd(r => { if (b.on === false) delete r.done; else r.done = now; }); return json({ ok: true }); }
  if (A === "prompts") {
    const P0 = ((await kv("lhq_learnp"))[me.id] || {})[it.id] || {}, s = stateOf(it, P0, t); if (!s.allParts) return fail(it.vids.length ? "Finish every video first." : "Tick every section first.");
    const a = b.p || {}, p = { stood: txt(a.stood, 600), unl: txt(a.unl, 600), three: (Array.isArray(a.three) ? a.three : []).map(x => txt(x, 200)).slice(0, 3), by: /^\d{4}-\d{2}-\d{2}$/.test(a.by || "") ? a.by : "",
      fu: [2, 3, 4].includes(+a.fu) ? +a.fu : 3, q: txt(a.q, 600), main: txt(a.main, 300), try: txt(a.try, 300), useful: Math.max(0, Math.min(5, Math.round(+a.useful || 0))), extra: txt(a.extra, 600) };
    if (it.pr === "staff" && (!p.stood || !p.three.filter(Boolean).length)) return fail("Say what stood out, and at least one thing you'll do differently.");
    if (it.pr === "student" && (!p.main || !p.useful)) return fail("Write the main idea and say how useful it was.");
    const cert = String(b.cert || ""); if (it.cert && !cert && !P0.cert) return fail("Upload your certificate or statement (PDF or photo).");
    if (cert && !/^data:(image\/(jpeg|png|webp)|application\/pdf);base64,/.test(cert)) return fail("Add a photo or a PDF."); if (cert.length > CERT_MAX) return fail("That file is too large. Take a photo instead.");
    if (cert) await wk("lhq_learncert", o => Object.assign({}, o, { [me.id + "|" + it.id]: { d: cert, at: now } }));
    await upd(r => { r.p = p; r.done = now; if (cert) r.cert = 1; if (it.fu && p.three.filter(Boolean).length) r.fuDue = addDays(t, p.fu * 7); });
    return json({ ok: true }); }
  if (A === "fu") { const P0 = ((await kv("lhq_learnp"))[me.id] || {})[it.id] || {}; if (!P0.fuDue) return fail("No follow-up for this one.");
    const r0 = (Array.isArray(b.r) ? b.r : []).map(x => ["y", "p", "n"].includes(x) ? x : "").slice(0, 3);
    await upd(r => { r.fua = { r: r0, ch: txt(b.ch, 600), at: now }; }); return json({ ok: true }); }
  return fail("Unknown action.");
}
export async function certGet(req, me) {
  if (!(await gOn("learning", me))) return NOT_ON(); const u = new URL(req.url), k = txt(u.searchParams.get("pid"), 40) + "|" + txt(u.searchParams.get("id"), 40);
  if (!reviewer(me) && !k.startsWith(me.id + "|")) return fail("You don't have permission to see that.", 403);
  const c = (await kv("lhq_learncert"))[k]; return c ? json({ ok: true, d: c.d }) : fail("Not found.", 404);
}

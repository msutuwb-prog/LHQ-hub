/* LHQ Hub › Settings › Syllabuses (Mockup 46 frame 9, approved 10 Dec 2026).
   The Cambridge lists in site/topics.js stay as they are; LHQ's edits are kept in lhq_syl, one full topic list per syllabus
   ("IGCSE|Mathematics"), layered over the original everywhere (cards, the tutor's topic picker, Content, progress).
   One name per topic: renaming a topic (or linking a topic a tutor typed to one on the list) rewrites it in session logs,
   reviews, topic objectives, follow-ups, reviews done at home and Content. The Cambridge name is kept on a renamed topic (cam).
   Who: the Director and the Content Coordinator. */
import { can, fail, isDirector, json, readAll, store } from "./core.mjs";
import { writeKv } from "./data.mjs";

const nk = s => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
const txt = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);
export const canSyl = me => isDirector(me) || can(me, "content");
const base = async key => { const { topicsCtx } = await import("./tutors.mjs"); const TC = topicsCtx(); const set = TC.cardTopicSet ? TC.cardTopicSet(key) : null; return set ? JSON.parse(JSON.stringify(set.topics)) : null; };
/* the list in use: LHQ's edit, else the Cambridge list */
export async function topicsOf(key, over) { const o = (over || {})[key]; return o && Array.isArray(o.topics) ? o.topics : await base(key); }
export const namesOf = L => (L || []).flatMap(e => typeof e === "string" ? [e] : e && e.group ? [] : e && e.t ? [e.t, ...((e.sub || []).map(s => s.t))] : []);
/* a ctx whose card helpers read LHQ's edited lists */
export function withSyl(TC, over) {
  if (!TC || !over || !Object.keys(over).length) return TC;
  return Object.assign({}, TC, { cardTopicSet: key => { const s = TC.cardTopicSet(key), o = over[key]; return o && Array.isArray(o.topics) ? Object.assign({ code: s ? s.code : "" }, s || {}, { topics: o.topics }) : s; } });
}
/* the card subjects (by name) that use a syllabus */
async function subsUsing(key) { const cards = (await readAll("doc/")).filter(d => d && !d.del && d.type === "card");
  const S = new Set([nk(key.split("|").slice(1).join("|"))]); cards.forEach(c => (c.subjects || []).forEach(x => { if (x && x.list === key && x.name) S.add(nk(x.name)); })); return { S, cards }; }

/* one name everywhere: from → to, for the subjects using this syllabus */
export async function propagate(key, from, to) {
  const { S } = await subsUsing(key), f = nk(from), sw = v => nk(v) === f ? to : v, n = { logs: 0, obj: 0, fu: 0, done: 0, content: 0 };
  await writeKv("lhq_logs", old => { const o = old || { e: {} }, e = Object.assign({}, o.e || {});
    Object.keys(e).forEach(id => { const x = e[id]; if (!x || !S.has(nk(x.sub))) return; const y = Object.assign({}, x); let ch = false;
      if (x.tk && nk(x.tk) === f) { y.tk = to; ch = true; } ["fin", "tp"].forEach(a => { if (Array.isArray(x[a]) && x[a].some(v => nk(v) === f)) { y[a] = [...new Set(x[a].map(sw))]; ch = true; } });
      if (ch) { e[id] = Object.assign(y, { at: Date.now() }); n.logs++; } });
    return Object.assign({}, o, { e }); });
  await writeKv("lhq_obj", old => { const o = Object.assign({}, old || {}); S.forEach(s => { const a = s + "|" + f, b = s + "|" + nk(to); if (o[a] && !o[b]) { o[b] = Object.assign({}, o[a], { tk: to }); delete o[a]; n.obj++; } }); return o; });
  await writeKv("lhq_fu", old => { const o = Object.assign({}, old || {}); Object.keys(o).forEach(id => { const x = o[id]; if (x && S.has(nk(x.sub)) && nk(x.tk) === f) { o[id] = Object.assign({}, x, { tk: to }); n.fu++; } }); return o; });
  await writeKv("lhq_sradone", old => { const o = {}; Object.entries(old || {}).forEach(([id, v]) => { const P = id.split("|"); if (P.length >= 4 && S.has(nk(P[1])) && nk(P.slice(2, -1).join("|")) === f) { o[[P[0], P[1], to, P[P.length - 1]].join("|")] = v; n.done++; } else o[id] = v; }); return o; });
  await writeKv("lhq_content", old => { const o = Object.assign({ p: {} }, old || {}); o.p = Object.assign({}, o.p); Object.keys(o.p).forEach(id => { const p = o.p[id]; if (p && p.syl === key && nk(p.tk) === f) { o.p[id] = Object.assign({}, p, { tk: to }); n.content++; } }); return o; });
  return n;
}

/* topics typed by tutors that aren't on the list, per syllabus in use */
async function typed(over) {
  const { cards } = await subsUsing("x|x"), lists = new Map();   // student|subject -> syllabus key
  cards.forEach(c => (c.subjects || []).forEach(x => { if (x && x.list && x.name) lists.set(nk(c.student) + "|" + nk(x.name), x.list); }));
  const logs = ((await store().get("kv/lhq_logs", { type: "json" })) || {}).e || {}, by = new Map(), known = new Map();
  for (const e of Object.values(logs)) { if (!e || e.x || e.ty !== "s") continue; const key = lists.get(e.k); if (!key) continue;
    if (!known.has(key)) known.set(key, new Set(namesOf(await topicsOf(key, over)).map(nk)));
    [...(e.fin || []), ...(e.tp || [])].forEach(t => { if (!t || known.get(key).has(nk(t))) return; const id = key + "\u0001" + nk(t), o = by.get(id) || { key, t, st: new Set(), tu: new Set() }; o.st.add(e.st || e.k); if (e.tutor) o.tu.add(e.tutor); by.set(id, o); }); }
  return [...by.values()].map(o => ({ key: o.key, t: o.t, students: o.st.size, tutors: [...o.tu].slice(0, 3) }));
}

export async function sylGet(me) {
  if (!canSyl(me)) return fail("Only the Director and the Content Coordinator edit syllabuses.", 403);
  const over = (await store().get("kv/lhq_syl", { type: "json" })) || {};
  return json({ ok: true, over, typed: await typed(over) });
}

const cleanTopics = L => { if (!Array.isArray(L) || L.length > 300) return null; const out = [];
  for (const e of L) { if (typeof e === "string") { const t = txt(e, 120); if (t) out.push(t); continue; } if (!e || typeof e !== "object") return null;
    if (e.group) { out.push({ group: txt(e.group, 80) }); continue; } const t = txt(e.t, 120); if (!t) continue;
    const o = { t }; if (e.cam && nk(e.cam) !== nk(t)) o.cam = txt(e.cam, 120); if (e.ext) o.ext = true; if (e.n) o.n = txt(e.n, 12);
    if (Array.isArray(e.sub)) o.sub = e.sub.slice(0, 80).map(s => s && txt(s.t, 120) ? Object.assign({ t: txt(s.t, 120) }, s.n ? { n: txt(s.n, 12) } : {}, s.ext ? { ext: true } : {}, s.cam && nk(s.cam) !== nk(s.t) ? { cam: txt(s.cam, 120) } : {}) : null).filter(Boolean);
    out.push(o); }
  return out; };

export async function sylPost(req, me) {
  if (!canSyl(me)) return fail("Only the Director and the Content Coordinator edit syllabuses.", 403);
  const b = await req.json().catch(() => ({})), key = txt(b.key, 120), now = Date.now();
  if (!/^[^|]+\|.+$/.test(key) || !(await base(key))) return fail("Which syllabus?");
  const over = (await store().get("kv/lhq_syl", { type: "json" })) || {}, cur = JSON.parse(JSON.stringify(await topicsOf(key, over)));
  const save = async L => writeKv("lhq_syl", old => Object.assign({}, old || {}, { [key]: { topics: L, by: me.name, at: now } }));
  /* edit one topic (index in the list): its name, Extended only, its sub-topics; renames go everywhere */
  if (b.action === "edit") {
    const i = Number(b.i), e = cur[i]; if (!(i >= 0) || !e || e.group) return fail("That topic isn't there.");
    const was = typeof e === "string" ? { t: e } : e, t = txt(b.t, 120); if (!t) return fail("Give the topic a name.");
    const taken = new Set(namesOf(cur.filter((x, j) => j !== i)).map(nk)); if (taken.has(nk(t))) return fail("Another topic already has that name.");
    const sub = Array.isArray(was.sub) ? (Array.isArray(b.sub) ? b.sub : was.sub).slice(0, 80).map((s, j) => ({ old: (was.sub[j] || {}).t, t: txt(s && s.t, 120) || (was.sub[j] || {}).t, ext: !!(s && s.ext), n: (was.sub[j] || {}).n, cam: (was.sub[j] || {}).cam })) : null;
    const ren = []; if (nk(t) !== nk(was.t)) ren.push([was.t, t]); (sub || []).forEach(s => { if (s.old && nk(s.old) !== nk(s.t)) ren.push([s.old, s.t]); });
    const next = Object.assign({ t }, was.cam || nk(t) !== nk(was.t) ? { cam: was.cam || was.t } : {}, was.n ? { n: was.n } : {}, b.ext ? { ext: true } : {},
      sub ? { sub: sub.map(s => Object.assign({ t: s.t }, s.n ? { n: s.n } : {}, s.ext ? { ext: true } : {}, s.cam || (s.old && nk(s.old) !== nk(s.t)) ? { cam: s.cam || s.old } : {})) } : {});
    cur[i] = typeof e === "string" && !next.cam && !next.ext ? t : next;
    await save(cleanTopics(cur)); const moved = []; for (const [a, c] of ren) moved.push(await propagate(key, a, c));
    return json({ ok: true, topics: cur, moved });
  }
  if (b.action === "add") {   // a new topic, at the end of a group (or the list)
    const t = txt(b.t, 120); if (!t) return fail("Give the topic a name."); if (namesOf(cur).some(n => nk(n) === nk(t))) return fail("That topic is already on the list.");
    const g = txt(b.group, 80); let at = cur.length; if (g) { const gi = cur.findIndex(e => e && e.group && nk(e.group) === nk(g)); if (gi >= 0) { at = gi + 1; while (at < cur.length && !(cur[at] && cur[at].group)) at++; } }
    cur.splice(at, 0, { t }); await save(cleanTopics(cur)); return json({ ok: true, topics: cur });
  }
  if (b.action === "remove") { const i = Number(b.i), e = cur[i]; if (!(i >= 0) || !e || e.group) return fail("That topic isn't there."); cur.splice(i, 1); await save(cleanTopics(cur)); return json({ ok: true, topics: cur }); }
  if (b.action === "link") {   // a topic a tutor typed: becomes one on the list, everywhere
    const from = txt(b.from, 120), to = txt(b.to, 120); if (!from || !to) return fail("Which topics?"); if (!namesOf(cur).some(n => nk(n) === nk(to))) return fail("Pick a topic on the list.");
    return json({ ok: true, moved: await propagate(key, from, to) });
  }
  if (b.action === "reset") { await writeKv("lhq_syl", old => { const o = Object.assign({}, old || {}); delete o[key]; return o; }); return json({ ok: true }); }
  if (b.action === "obj") {   // a topic's objectives: short label, full objective, marks in the ARS marking guide
    const tk = txt(b.tk, 120), L0 = (Array.isArray(b.l) ? b.l : []).slice(0, 30), F0 = Array.isArray(b.f) ? b.f : [], M0 = Array.isArray(b.m) ? b.m : [];
    if (!tk) return fail("Which topic?"); const R = L0.map((l, i) => ({ l: txt(l, 120), f: txt(F0[i], 400), m: (v => v > 0 && v <= 50 ? v : null)(parseInt(M0[i], 10)) })).filter(r => r.l);
    const { S } = await subsUsing(key), subName = key.split("|").slice(1).join("|");
    await writeKv("lhq_obj", old => { const o = Object.assign({}, old || {}); S.forEach(s => { const k2 = s + "|" + nk(tk); if (R.length) o[k2] = Object.assign({ sub: o[k2] ? o[k2].sub : (s === nk(subName) ? subName : s), tk, l: R.map(r => r.l), by: me.name, at: now }, R.some(r => r.f) ? { f: R.map(r => r.f) } : {}, R.some(r => r.m) ? { m: R.map(r => r.m) } : {}); else delete o[k2]; }); return o; });
    return json({ ok: true });
  }
  return fail("Unknown action.");
}

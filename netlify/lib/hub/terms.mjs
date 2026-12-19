// LHQ Hub server, part: Terms in the Hub (Mockup 78, approved 19 Dec 2026)
/* The Director edits LHQ's tuition terms in sections and publishes dated versions. A version never changes once published:
   a family accepts the version named on their quote, and keeps it until they accept a later quote.
   lhq_terms: {draft: {secs}, vers: [{v, at, by, secs, ch}]} · lhq_termsacc: {quoteId: {v, by, byId, at, kid, num}}. Saved by the Hub only.
   Parents and students get the live version, only the sections for their role and programmes. */
/* eslint-disable */
import { can, fail, getPeople, isDirector, json, readAll, store } from "./core.mjs";
import { nk, writeKv } from "./data.mjs";
import { act, gOn, NOT_ON, familyOf } from "./people.mjs";
import { pushSafe } from "./push.mjs";
import { jobIds } from "./tc.mjs";

const kv = async k => (await store().get("kv/" + k, { type: "json" })) || {};
const wk = (k, f) => writeKv(k, o => f(o || {}));
const txt = (v, n) => String(v == null ? "" : v).replace(/\r/g, "").trim().slice(0, n);
export const PROGS = ["t2t", "fast", "hol", "drill", "mara"], WHO = ["parent", "student"], CTX = ["absence", "makeup", "pay", "stop", "online"];
const TT2P = { term: "t2t", fast: "fast", hol: "hol" };
const editor = me => isDirector(me);
const viewer = me => isDirector(me) || can(me, "tcoord");

/* one section, cleaned: title, text, programmes (none = all), who sees it, where it also shows */
export function clean(s, i) {
  const pick = (a, L) => [...new Set((Array.isArray(a) ? a : []).filter(x => L.includes(x)))];
  return { id: txt(s && s.id, 24) || "s" + Date.now().toString(36) + i, t: txt(s && s.t, 90), x: txt(s && s.x, 6000), p: pick(s && s.p, PROGS), w: pick(s && s.w, WHO), c: pick(s && s.c, CTX) };
}
/* what changed between two versions, by section title */
export function changes(a, b) {
  const A = new Map((a || []).map(s => [s.id, s])), B = new Map((b || []).map(s => [s.id, s])), out = [];
  (b || []).forEach(s => { const o = A.get(s.id); if (!o) out.push({ k: "new", t: s.t }); else if (o.t !== s.t || o.x !== s.x || o.p.join() !== s.p.join() || o.w.join() !== s.w.join() || o.c.join() !== s.c.join()) out.push({ k: "chg", t: s.t }); });
  (a || []).forEach(s => { if (!B.has(s.id)) out.push({ k: "gone", t: s.t }); });
  return out;
}
const live = T => (T.vers || []).slice(-1)[0] || null;
const forFamily = (V, role, progs) => V ? { v: V.v, at: V.at, secs: V.secs.filter(s => s.w.includes(role) && (!s.p.length || !progs.length || s.p.some(p => progs.includes(p)))) } : null;

/* a family's quotes and the programmes they are on */
async function famQuotes(me) {
  const kids = await familyOf(me), keys = new Set(kids.map(k => k.key));
  const docs = (await readAll("doc/")).filter(d => d && !d.del && keys.has(nk(d.student)));
  const progs = [...new Set(docs.map(d => TT2P[d.tt]).filter(Boolean))];
  if (docs.some(d => /marathon/i.test(d.tt + " " + (d.prog || "")))) progs.push("mara");
  return { kids, docs, progs };
}

export async function get(req, me) {
  if (!(await gOn("terms", me))) return NOT_ON();
  const T = await kv("lhq_terms"), V = live(T);
  if (viewer(me)) {
    const out = { ok: true, live: V ? V.v : 0, vers: T.vers || [], draft: T.draft || null, edit: editor(me) };
    const A = await kv("lhq_termsacc"), docs = (await readAll("doc/")).filter(d => d && !d.del && d.type === "quote");
    out.acc = Object.entries(A).map(([q, r]) => Object.assign({ q }, r)).sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 400);
    const done = new Set(Object.keys(A)), inv = new Set((await readAll("doc/")).filter(d => d && d.type === "invoice" && d.ref).map(d => String(d.ref).trim().toLowerCase()));
    out.waiting = docs.filter(d => !done.has(d.id) && !inv.has(String(d.number || "").trim().toLowerCase())).map(d => ({ q: d.id, num: d.number, kid: d.student, date: d.date })).slice(0, 200);
    return json(out);
  }
  if (!["parent", "student"].includes(me.role)) return fail("Not for this account.", 403);
  const F = await famQuotes(me), A = await kv("lhq_termsacc"), mine = {};
  F.docs.filter(d => A[d.id]).forEach(d => { mine[d.id] = A[d.id]; });
  return json({ ok: true, cur: forFamily(V, me.role, F.progs), progs: F.progs, acc: mine,
    /* the version each accepted quote named, for the PDF of what they agreed to */
    old: Object.fromEntries([...new Set(Object.values(mine).map(r => r.v))].filter(v => V && v !== V.v).map(v => [v, forFamily((T.vers || []).find(x => x.v === v), me.role, F.progs)])) });
}

export async function post(req, me) {
  if (!(await gOn("terms", me))) return NOT_ON();
  const b = await req.json().catch(() => ({})), A = b.action, now = Date.now();
  if (A === "save" || A === "publish") {
    if (!editor(me)) return fail("Only the Director changes the terms.", 403);
    if (A === "save") {
      const secs = (Array.isArray(b.secs) ? b.secs : []).slice(0, 60).map(clean).filter(s => s.t || s.x);
      await wk("lhq_terms", o => Object.assign({}, o, { draft: { secs, at: now, by: me.name } }));
      return json({ ok: true });
    }
    const T = await kv("lhq_terms"), d = T.draft && T.draft.secs;
    if (!d || !d.length) return fail("There's nothing to publish yet.");
    const prev = live(T), ch = changes(prev ? prev.secs : [], d);
    if (prev && !ch.length) return fail("Nothing has changed since version " + prev.v + ".");
    const v = (prev ? prev.v : 0) + 1, ver = { v, at: now, by: me.name, secs: d, ch };
    await wk("lhq_terms", o => Object.assign({}, o, { vers: (o.vers || []).concat(ver), draft: null }));
    await act(me, "terms", "terms.publish", `Published version ${v} of the terms`, "terms", String(v));
    /* parents hear about a change, never about the first version */
    if (prev) {
      const P = ((await getPeople()) || []).filter(p => p && p.active !== false && p.role === "parent").map(p => p.id);
      const list = ch.map(c => c.t).filter(Boolean).slice(0, 4).join(", ");
      await pushSafe(P, "change", { title: "LHQ's terms have changed", body: `${list ? list + ". " : ""}They apply from your next quote.`, url: "/#me/terms" });
    }
    return json({ ok: true, v, ch });
  }
  if (A === "accept") {
    if (me.role !== "parent") return fail("A parent accepts the quote.", 403);
    const T = await kv("lhq_terms"), V = live(T); if (!V) return fail("LHQ hasn't published its terms yet.");
    const F = await famQuotes(me), q = F.docs.find(d => d.id === String(b.q || "") && d.type === "quote");
    if (!q) return fail("That quote isn't yours.", 404);
    const had = (await kv("lhq_termsacc"))[q.id]; if (had) return json({ ok: true, rec: had });
    const rec = { v: V.v, by: me.name, byId: me.id, at: now, kid: q.student || "", num: q.number || "" };
    await wk("lhq_termsacc", o => Object.assign({}, o, { [q.id]: rec }));
    await act(me, "terms", "quote.accept", `${me.name} accepted quote ${q.number || ""} and the terms (version ${V.v})`, "quote", q.id);
    const ids = [...new Set([...(await jobIds("intake")), ...((await getPeople()) || []).filter(p => p && p.active !== false && (isDirector(p) || can(p, "quotes"))).map(p => p.id)])];
    await pushSafe(ids, "change", { title: `Quote accepted · ${q.student || ""}`, body: `${me.name} accepted ${q.number || "the quote"} and LHQ's terms (version ${V.v}). Make the invoice.`, url: "/#set/tcs/who" });
    return json({ ok: true, rec });
  }
  return fail("Unknown action.");
}

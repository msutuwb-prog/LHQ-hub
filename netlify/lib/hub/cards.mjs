// LHQ Hub server, part: card sets (programme cards, About LHQ, staff onboarding), from the card text doc (18–19 Dec 2026)
/* The starting text lives in site/cardsets.js; the Director's edits are kept in lhq_cards {sets: {id: {cards, qs, story, prompts, at, by}}}.
   Staff onboarding progress in lhq_cardsp {personId: {setId: {seen, done, ans}}}. Both saved by the Hub only.
   Programme sets and About LHQ also have a public read-only page (cards.html#t2t) to send on WhatsApp. */
/* eslint-disable */
import { can, fail, getPeople, isDirector, json, staff, store } from "./core.mjs";
import { writeKv } from "./data.mjs";
import { act, gate, gOn, NOT_ON } from "./people.mjs";
import { pushSafe } from "./push.mjs";

const kv = async k => (await store().get("kv/" + k, { type: "json" })) || {};
const wk = (k, f) => writeKv(k, o => f(o || {}));
const txt = (v, n) => String(v == null ? "" : v).replace(/\r/g, "").trim().slice(0, n);
export const PUBLIC = ["about", "t2t", "fast", "hol", "drill", "mara"];
const LOOKS = ["a", "b", "c", "set"], TONES = ["navy", "cream", "gold"];
export async function lib() { await import("../../../site/cardsets.js"); return globalThis.CARDSETS; }

/* one card, cleaned */
export function cleanCard(c) {
  const o = { look: LOOKS.includes(c && c.look) ? c.look : "a", k: txt(c && c.k, 60), t: txt(c && c.t, 220), x: txt(c && c.x, 1500) };
  if (o.look === "set") return { look: "set", set: txt(c.set, 20) };
  if (o.look === "b") o.tone = TONES.includes(c.tone) ? c.tone : "navy";
  ["big", "u", "ic", "kind", "hide", "more"].forEach(k => { const v = txt(c && c[k], 24); if (v) o[k] = v; });
  if (c && c.quote) o.quote = 1;
  return o;
}
export function cleanSet(s) {
  return { cards: (Array.isArray(s && s.cards) ? s.cards : []).slice(0, 40).map(cleanCard).filter(c => c.look === "set" || c.t || c.x),
    qs: (Array.isArray(s && s.qs) ? s.qs : []).slice(0, 30).map(q => ({ q: txt(q && q.q, 200), a: txt(q && q.a, 800) })).filter(q => q.q && q.a),
    prompts: (Array.isArray(s && s.prompts) ? s.prompts : []).slice(0, 6).map(p => txt(p, 160)).filter(Boolean), story: txt(s && s.story, 6000) };
}

export async function get(req, me) {
  if (!(await gOn("cards", me))) return NOT_ON();
  const C = await kv("lhq_cards"), P = await kv("lhq_cardsp"), out = { ok: true, sets: C.sets || {}, mine: P[me.id] || {} };
  if (isDirector(me) || can(me, "tcoord")) {
    const ppl = ((await getPeople()) || []).filter(p => p && p.active !== false && staff(p) || (p && p.role === "tutor"));
    out.staff = ppl.filter(p => p.role !== "director").map(p => ({ id: p.id, name: p.name, role: p.role, perms: p.perms || [], tutor: !!p.tutor, prog: P[p.id] || {} }));
  }
  return json(out);
}

export async function post(req, me) {
  if (!(await gOn("cards", me))) return NOT_ON();
  const b = await req.json().catch(() => ({})), A = b.action, id = txt(b.id, 20), now = Date.now(), L = await lib();
  if (!L.SETS[id]) return fail("Which set?");
  if (A === "save" || A === "reset") {
    if (!isDirector(me)) return fail("Only the Director changes the cards.", 403);
    await wk("lhq_cards", o => { const sets = Object.assign({}, o.sets); if (A === "reset") delete sets[id]; else sets[id] = Object.assign(cleanSet(b.set), { at: now, by: me.name }); return Object.assign({}, o, { sets }); });
    await act(me, "cards", "cards." + A, `${A === "reset" ? "Put back LHQ's text for" : "Changed"} the ${L.SETS[id].n} cards`, "cards", id);
    return json({ ok: true });
  }
  if (A === "seen" || A === "done") {
    if (!staff(me) && me.role !== "tutor") return json({ ok: true });
    const ans = (Array.isArray(b.ans) ? b.ans : []).slice(0, 6).map(x => txt(x, 1200));
    await wk("lhq_cardsp", o => { const m = Object.assign({}, o[me.id]), s = Object.assign({}, m[id]);
      if (A === "seen") s.seen = Math.max(s.seen || 0, Math.min(60, Math.round(+b.n || 0)));
      else { s.done = now; s.ans = ans; }
      m[id] = s; return Object.assign({}, o, { [me.id]: m }); });
    if (A === "done") {
      await act(me, "cards", "cards.done", `${me.name} finished ${L.SETS[id].n}`, "cards", id);
      const ids = ((await getPeople()) || []).filter(p => p && p.active !== false && p.id !== me.id && ((p.perms || []).includes("tcoord") || isDirector(p))).map(p => p.id);
      if (ids.length) await pushSafe(ids, "change", { title: `Onboarding · ${me.name}`, body: `Finished ${L.SETS[id].n}. ${ans.filter(Boolean).length ? "Their answers are in. " : ""}Book the meeting.`, url: "/#set/cards/staff" });
    }
    return json({ ok: true });
  }
  return fail("Unknown action.");
}

/* public: a programme's cards or About LHQ, read-only, no account */
export async function pubGet(req) {
  const u = new URL(req.url), id = txt(u.searchParams.get("set"), 20);
  if (!PUBLIC.includes(id)) return fail("Not found.", 404);
  if ((await gate()).stage("cards") !== "on") return fail("Not available yet.", 404);
  const C = await kv("lhq_cards");
  return json({ ok: true, id, set: (C.sets || {})[id] || null });
}

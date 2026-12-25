/* LHQ Hub › Who to ask and Who's who (D4, Mockup 53). The rules are in site/ask.js (browser and server).
   GET /api/hub/ask: the caller's questions, each with the person who answers it. Families get title and surname and no
   personal numbers (they message LHQ's number); staff and tutors get the person's WhatsApp from their profile, and Who's who. */
import { fail, getPeople, json, store } from "./core.mjs";
import { nk } from "./data.mjs";
import { addrMap } from "./people.mjs";
async function lib() { await import("../../../site/jobs.js"); await import("../../../site/tcoord.js"); await import("../../../site/ask.js"); return globalThis.ASK; }
export async function askGet(req, me) {
  if (!me) return fail("Sign in first.", 401);
  const A = await lib(), SO = store();
  const [people, set, away] = await Promise.all([getPeople(), SO.get("kv/lhq_settings", { type: "json" }), SO.get("kv/lhq_away", { type: "json" })]);
  const fam = ["student", "parent"].includes(me.role);
  const addr = fam ? await addrMap() : null;
  let PR = {};
  if (!fam) PR = (SO.rowsLike ? await SO.rowsLike("kv/lhq_prof", "p:") : await SO.get("kv/lhq_prof", { type: "json" })) || {};
  const phone = n => { const d = ((PR["p:" + nk(n)] || {}).det) || {}; return String(d.phone || "").trim(); };
  const ctx = { people, set: set || {}, away: away || {}, addr: n => addr && addr.get(nk(n)), phone };
  const out = { items: A.forMe(me, ctx) };
  if (!fam) out.who = A.whosWho(people);
  return json(out);
}

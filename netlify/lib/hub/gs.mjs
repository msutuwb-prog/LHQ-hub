// LHQ Hub server, part: Getting started (Mockup 65b, approved 17–18 Dec 2026)
/* Whoever owns intake sends the family a link (no account, 14 days, only for that student), or fills it in with them.
   The family's answers go to lhq_gs (saved by the Hub only); the school report goes to lhq_gsdoc and is read on demand.
   The tutor placing the student gets the answers with the placement, and the Hub drafts the workplan from them. */
/* eslint-disable */
import crypto from "node:crypto";
import { can, fail, isDirector, json, staff, store } from "./core.mjs";
import { nk, isTutor, writeKv } from "./data.mjs";
import { act, gate, gOn, NOT_ON } from "./people.mjs";
import { pushSafe } from "./push.mjs";

export async function lib() { await import("../../../site/gsf.js"); return globalThis.GSF; }
const txt = (v, n = 120) => String(v || "").trim().slice(0, n);
const DAYS = 14, DOC_MAX = 900000;
const kv = async k => (await store().get("kv/" + k, { type: "json" })) || {};
const open = async () => (await gate()).stage("gsf") !== "off";
const intakeOk = me => isDirector(me) || can(me, "tcoord") || can(me, "students") || can(me, "tutors");
const byCode = (G, c) => Object.values(G).find(r => r && r.code && r.code === String(c || "").trim().toUpperCase());
const live = r => r && r.st !== "x" && Date.now() < (r.exp || 0);

/* staff: make (or renew) the link, or stop it */
export async function admPost(req, me) {
  if (!(await gOn("gsf", me))) return NOT_ON();
  if (!staff(me) || !intakeOk(me)) return fail("You don't have permission to do that.", 403);
  const b = await req.json().catch(() => ({})), id = txt(b.id, 40), now = Date.now();
  const x = ((await kv("lhq_intake")).items || {})[id]; if (!x || x.del) return fail("That student isn't in intake.", 404);
  const cur = (await kv("lhq_gs"))[id];
  if (b.action === "cancel") {
    if (!cur) return fail("No link to stop.", 404);
    await writeKv("lhq_gs", o => Object.assign({}, o, { [id]: Object.assign({}, cur, { st: "x", xby: me.name, xat: now }) }));
    await act(me, "students", "gs.cancel", `Stopped the Getting started link · ${x.student}`, "intake", id);
    return json({ ok: true });
  }
  if (b.action !== "link") return fail("Unknown action.");
  const code = cur && cur.code && cur.st !== "x" ? cur.code : crypto.randomBytes(6).toString("base64url").replace(/[-_]/g, "X").slice(0, 8).toUpperCase();
  const v = Object.assign({}, cur, { id, code, exp: now + DAYS * 864e5, st: cur && cur.st === "done" ? "done" : "link", student: x.student, year: x.year || "", subs: x.subs || [], by: me.name, at: now });
  await writeKv("lhq_gs", o => Object.assign({}, o, { [id]: v }));
  await act(me, "students", "gs.link", `${cur ? "Renewed" : "Made"} the Getting started link · ${x.student}`, "intake", id);
  return json({ ok: true, code, exp: v.exp });
}

/* the family's link: what's known already, so they don't type it twice */
export async function pubGet(req) {
  if (!(await open())) return fail("This link isn't valid. Ask LHQ for a new one.", 404);
  const r = byCode(await kv("lhq_gs"), new URL(req.url).searchParams.get("c"));
  if (!r || r.st === "x") return fail("This link isn't valid. Ask LHQ for a new one.", 404);
  if (r.st === "done") return json({ ok: true, st: "done", student: r.student });
  if (!live(r)) return fail(`This link has ended: links work for ${DAYS} days. Ask LHQ for a new one, or call +265 992 525 250.`, 410);
  return json({ ok: true, st: r.st, student: r.student, year: r.year, subs: r.subs, exp: r.exp });
}
export async function pubPost(req, ip) {
  if (!(await open())) return fail("This link isn't valid. Ask LHQ for a new one.", 404);
  const now = Date.now(), rl = await kv("lhq_prl"), ipk = "gs" + crypto.createHash("sha256").update(String(ip || "?")).digest("hex").slice(0, 16), recent = (rl[ipk] || []).filter(x => now - x < 3600e3);
  if (recent.length >= 8) return fail("Too many tries from here in the last hour. Please call LHQ on +265 992 525 250.", 429);
  await writeKv("lhq_prl", old => Object.assign({}, old, { [ipk]: recent.concat([now]) }));
  const b = await req.json().catch(() => ({})), G = await kv("lhq_gs"), r = byCode(G, b.c);
  if (!r || r.st === "x") return fail("This link isn't valid. Ask LHQ for a new one.", 404);
  if (r.st === "done") return json({ ok: true, already: true });
  if (!live(r)) return fail("This link has ended. Ask LHQ for a new one.", 410);
  const S = await lib(), ans = S.clean(b.ans), doc = String(b.doc || "");
  const docOk = /^data:(image\/(jpeg|png|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/.test(doc);
  if (doc && !docOk) return fail("That file can't be read. Add a photo (JPEG or PNG) or a PDF.");
  if (doc.length > DOC_MAX) return fail("That file is too large. Take a photo of the report instead, or a smaller PDF.");
  const miss = S.check(ans, docOk); if (miss) return fail(miss);
  if (docOk) await writeKv("lhq_gsdoc", o => Object.assign({}, o, { [r.id]: { d: doc, at: now } }));
  await writeKv("lhq_gs", o => Object.assign({}, o, { [r.id]: Object.assign({}, o[r.id], { st: "done", ans, doc: docOk ? 1 : 0, doneAt: now }) }));
  const { jobIds } = await import("./tc.mjs"), ids = await jobIds("intake");
  if (ids.length) await pushSafe(ids, "change", { title: `Getting started · ${ans.student || r.student}`, body: `${(S.prog(ans.prog) || {}).n || ""} · ${ans.subs.join(", ")} · ready to place`, url: "/#tc/intake/" + r.id });
  return json({ ok: true, text: "Thank you. LHQ has your answers. The tutor uses them to place " + (ans.student || r.student).split(" ")[0] + ", and LHQ will be in touch about the plan and the quote." });
}

/* the school report: whoever handles intake, and the tutor placing the student */
export async function docGet(req, me) {
  if (!(await gOn("gsf", me))) return NOT_ON();
  const id = txt(new URL(req.url).searchParams.get("id"), 40), x = ((await kv("lhq_intake")).items || {})[id];
  if (!x) return fail("Not found.", 404);
  if (!(staff(me) && intakeOk(me)) && !(isTutor(me) && nk(x.placer) === nk(me.name))) return fail("You don't have permission to see that.", 403);
  const d = (await kv("lhq_gsdoc"))[id]; if (!d) return fail("No report was added.", 404);
  return json({ ok: true, d: d.d });
}
/* the answers for the placements a tutor has */
export async function forPlace(items) { const G = await kv("lhq_gs"); return items.map(x => { const r = G[x.id]; return r && r.st === "done" ? Object.assign({}, x, { gs: Object.assign({ doc: r.doc || 0 }, r.ans) }) : x; }); }

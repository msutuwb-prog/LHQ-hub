// LHQ Hub server, part: the Study Tracker for students outside LHQ (Mockup 41, approved 9 Dec 2026; changed 10 Dec)
/* Joining only through a link: a student's personal invite (no limit; it ends after 14 days unused, then they get a new one)
   or one of LHQ's own links (Facebook, a school visit, the free study session), each with an on/off switch and an optional end
   date. Year 6 and up. Sign-up in three steps with the Director's questions (Settings › Study Tracker sign-up; 15 Dec): no parent
   details and no consent tick at sign-up; a parent's name and phone come with I'm interested. The trail (who invited whom)
   stays with the account and with any enquiry or request it makes. I'm interested becomes an enquiry for the BDO. */
/* eslint-disable */
import crypto from "node:crypto";
import { can, fail, isDirector, json, store } from "./core.mjs";
import { nk, writeKv } from "./data.mjs";
import { idsOfStaff, pushSafe } from "./push.mjs";
import { act, mwToday } from "./people.mjs";

const txt = (v, n = 120) => String(v || "").trim().slice(0, n);
const INV_DAYS = 14, YEARS = ["Year 6", "Year 7", "Year 8", "Year 9", "Year 10", "Year 11", "Year 12", "Year 13"];   // the Hub's Year list (11 Dec)
/* programmes and their subjects from the syllabus lists, for sign-up (Mockup 49 frame 9) */
async function progSubs() { const L = (await import("./res.mjs")), LS = await L.lib(); const { topicsCtx } = await import("./tutors.mjs"); const TC = topicsCtx(), T = TC.TOPICS || globalThis.TOPICS || {};
  return LS.PROGS.map(p => ({ id: p.id, l: p.l, subs: Object.keys(T[p.key] || {}) })); }
const links = async () => (await store().get("kv/lhq_jlink", { type: "json" })) || {};
const members = async () => (await store().get("kv/lhq_trku", { type: "json" })) || {};
const newCode = (pre) => (String(pre || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 5) || "LHQ") + "-" + crypto.randomBytes(4).toString("base64url").replace(/[-_]/g, "X").slice(0, 4).toUpperCase();
/* a link works if it's on, not past its end, and (an invite) used or made within 14 days */
export function linkOk(L, now = Date.now()) { if (!L || L.off) return false; if (L.kind === "lhq") return !L.end || L.end >= mwToday(); return now - (L.last || L.at || 0) < INV_DAYS * 864e5; }
const setGet = async () => (await store().get("kv/lhq_settings", { type: "json" })) || {};
async function SU() { await import("../../../site/signup.js"); await import("../../../site/schools.js"); return { S: globalThis.SIGNUP, SC: globalThis.SCHOOLLIST }; }
const mayStaff = me => isDirector(me) || can(me, "bdo") || me.role === "bdo" || can(me, "students");

/* public: what the link says */
export async function joinGet(req) {
  const c = txt(new URL(req.url).searchParams.get("c"), 20).toUpperCase(), L = (await links())[c];
  if (!L) return fail("This link doesn't work. Ask for a new one.", 404);
  if (!linkOk(L)) return fail(L.kind === "lhq" ? "This link has ended." : "This invite has ended: invites end after 14 days unused. Ask your friend for a new one.", 410);
  const set = await setGet(), { S, SC } = await SU();
  return json({ ok: true, by: L.kind === "inv" ? L.byName : "", kind: L.kind, years: YEARS, progs: await progSubs(), qs: S.onList(set), schools: SC.names(set) });
}
/* public: LHQ's privacy notice (privacy.html), or that it is switched off */
export async function privacyGet() { const set = await setGet(), { S } = await SU(), P = S.priv(set);
  return json({ ok: true, on: P.on, secs: P.on ? P.secs : [], at: P.at, phone: (set.popphone || set.phone || "+265 992 525 250"), name: set.name || "LHQ Learning Solutions" }); }
/* public: make the account */
export async function joinPost(req, ip, ua) {
  const b = await req.json().catch(() => ({})), now = Date.now();
  const rl = (await store().get("kv/lhq_jrl", { type: "json" })) || {}, ipk = crypto.createHash("sha256").update(String(ip || "?")).digest("hex").slice(0, 16), recent = (rl[ipk] || []).filter(x => now - x < 3600e3);
  if (recent.length >= 5) return fail("Too many accounts from here in the last hour. Try again later.", 429);
  const c = txt(b.c, 20).toUpperCase(), L = (await links())[c];
  if (!L || !linkOk(L)) return fail("This link doesn't work any more. Ask for a new one.", 410);
  const year = YEARS.includes(b.year) ? b.year : ""; if (!year) return fail("Pick your Year. The Study Tracker is for Year 6 and up.");
  const PS = await progSubs(), pr = PS.find(p => p.id === b.prog) || null; if (!pr) return fail("Pick your programme.");
  const subs = [...new Set((Array.isArray(b.subs) ? b.subs : []).filter(x => pr.subs.includes(x)))].slice(0, 14); if (!subs.length) return fail("Pick your subjects.");
  if (!txt(b.school, 80)) return fail("Pick your school, or type it in.");
  const set = await setGet(), { S } = await SU(), A0 = S.answers(set, b.ans || {}, subs); if (A0.err) return fail(A0.err);
  const ans = A0.ans, phone = txt(ans.phone || b.phone, 40);
  await writeKv("lhq_jrl", old => Object.assign({}, old, { [ipk]: recent.concat([now]) }));
  const A = await import("../auth.mjs");
  let r; try { r = await A.trackerJoin({ name: b.name, year, school: b.school, phone, password: b.password, keep: true, ua }); }
  catch (e) { return fail(e.message, e.status || 400); }
  const key = r.key;
  await writeKv("lhq_trku", o => Object.assign({}, o, { [key]: { key, pid: r.me.id, name: r.me.name, year, prog: pr.id, subs, school: txt(b.school, 80), phone, ans, via: c, viaKind: L.kind, viaName: L.kind === "inv" ? L.byName : L.name, viaKey: L.byKey || "", at: now } }));
  await writeKv("lhq_jlink", o => { const n = Object.assign({}, o); if (n[c]) n[c] = Object.assign({}, n[c], { last: now, n: (n[c].n || 0) + 1 }); return n; });
  await act({ id: r.me.id, name: r.me.name, role: "student" }, "people", "trk.join", `${r.me.name} joined the Study Tracker · ${year} · ${L.kind === "inv" ? "invited by " + L.byName : "LHQ link: " + L.name}`, "people", r.me.id).catch(() => null);
  return json({ ok: true, token: r.token, me: r.me, keep: r.keep, expires: r.expires, username: r.me.username });
}

/* a student's own invite link and the friends who joined with it (LHQ students and tracker users alike) */
export async function invGet(me) {
  if (me.role !== "student") return fail("Invites are for students.", 403);
  const L = await links(), mine = Object.values(L).filter(x => x && x.kind === "inv" && x.by === me.id).sort((a, b) => b.at - a.at);
  let cur = mine.find(x => linkOk(x));
  if (!cur) { const code = newCode(me.name.split(" ")[0]); cur = { code, kind: "inv", by: me.id, byName: me.name, byKey: nk(me.name), at: Date.now(), last: Date.now(), n: 0 }; await writeKv("lhq_jlink", o => Object.assign({}, o, { [code]: cur })); }
  const codes = new Set(mine.map(x => x.code).concat([cur.code])), M = Object.values(await members()).filter(m => m && codes.has(m.via)).sort((a, b) => b.at - a.at);
  return json({ ok: true, code: cur.code, ends: cur.last + INV_DAYS * 864e5, friends: M.map(m => ({ name: m.name, year: m.year, at: m.at, lhq: !!m.lhq })) });
}

/* I'm interested (Mockup 41 frame 5): subjects, latest grades (self-reported) and where from, who to call and when → an enquiry */
export async function interest(b, me, kid) {
  const M = (await members())[kid.key] || null, now = Date.now();
  const subs = (Array.isArray(b.subs) ? b.subs : []).map(x => txt(x, 60)).filter(Boolean).slice(0, 8); if (!subs.length) return fail("Pick at least one subject.");
  const G = ["A*", "A", "B", "C", "D", "E", "F", "G", "U", "Not sure"], gr = subs.map(s => `${s} ${G.includes((b.grades || {})[s]) ? b.grades[s] : "Not sure"}`);
  const from = ["School report", "Mock", "Test"].includes(b.from) ? b.from : "", time = ["Morning", "Afternoon", "Evening"].includes(b.time) ? b.time : "";
  const par = { name: txt(b.pname, 80), phone: txt(b.pphone, 40) }; if (!par.name || par.phone.replace(/\D/g, "").length < 9) return fail("Add the name and phone number of who LHQ should call.");
  const PG = (await import("./pgm.mjs")), P = (await PG.lib()).list((await store().get("kv/lhq_settings", { type: "json" })) || {}).find(x => x.id === txt(b.prog, 40));
  const id = "en" + crypto.randomBytes(5).toString("hex"), trail = M ? (M.viaKind === "inv" ? `invited by ${M.viaName}` : `LHQ link: ${M.viaName}`) : "an LHQ student";
  const rec = { id, who: par.name, phone: par.phone, for: P && P.id !== "weekly" ? "programme" : "tuition", prog: P ? P.id : "weekly", year: kid.level || (M && M.year) || "", school: (M && M.school) || "", subj: subs.join(", "),
    src: "Study Tracker", srcOwner: "lhq", stage: "new", follow: mwToday(), d: mwToday(), lock: true, lockBy: "Study Tracker", student: "", trk: { key: kid.key, name: kid.name, via: M ? M.via : "", trail },
    notes: [`${kid.name} (${M ? "Study Tracker" : "LHQ student"}) asked${P ? " about " + P.name : ""}.`, `Latest grades (self-reported${from ? ", from a " + from.toLowerCase() : ""}): ${gr.join(", ")}.`, time ? `Best time to call: ${time.toLowerCase()}.` : "", `How they found LHQ: ${trail}.`, ...(M && M.ans ? (await SU()).S.lines(await setGet(), M.ans).map(x => `${x.q.replace(/\?$/, '')}: ${x.v}.`) : [])].filter(Boolean).join(" "), at: now, by: me.id, upd: now, updBy: me.name };
  if (M) await writeKv("lhq_trku", o => o[kid.key] ? Object.assign({}, o, { [kid.key]: Object.assign({}, o[kid.key], { par }) }) : o);
  await writeKv("lhq_enq", o => { const n = Object.assign({ items: {} }, o); n.items = Object.assign({}, n.items, { [id]: rec }); return n; });
  const ids = [...new Set((await idsOfStaff("bdo").catch(() => [])).concat(await idsOfStaff("director").catch(() => [])))];
  if (ids.length) await pushSafe(ids, "change", { title: `Enquiry · ${kid.name}`, body: `${P ? P.name + " · " : ""}${subs.join(", ")} · call ${par.name}${time ? " · " + time.toLowerCase() : ""}`, url: "/#enq" });
  await act(me, "people", "enq.trk", `I'm interested · ${kid.name}${P ? " · " + P.name : ""} · ${subs.join(", ")}`, "enq", id).catch(() => null);
  return json({ ok: true, id });
}

/* LHQ's view (Mockup 41 frame 8): accounts, used this week, now LHQ students, how they found it, LHQ's own links, top inviters, trails */
export async function strkGet(me) {
  if (!mayStaff(me)) return fail("For the Director and the BDO.", 403);
  const L = await links(), M = Object.values(await members()).filter(Boolean), { q } = await import("../db.mjs"), { dbMode } = await import("./core.mjs");
  const seen = dbMode() && M.length ? new Map((await q("SELECT id, last_seen FROM people WHERE id = ANY($1)", [M.map(m => m.pid)])).map(r => [r.id, r.last_seen ? new Date(r.last_seen).getTime() : 0])) : new Map();
  const wk = Date.now() - 7 * 864e5, byLink = {}; M.forEach(m => { byLink[m.via] = (byLink[m.via] || 0) + 1; });
  const inv = {}; Object.values(L).filter(x => x && x.kind === "inv").forEach(x => { const k = x.by; inv[k] = inv[k] || { name: x.byName, key: x.byKey, joined: 0, lhq: 0, codes: [] }; inv[k].codes.push(x.code); });
  M.filter(m => m.viaKind === "inv").forEach(m => { const x = Object.values(inv).find(i => i.codes.includes(m.via)); if (x) { x.joined++; if (m.lhq) x.lhq++; } });
  const tr = Object.keys(await members());
  return json({ ok: true, n: M.length, week: M.filter(m => (seen.get(m.pid) || 0) > wk).length, lhq: M.filter(m => m.lhq).length,
    src: { inv: M.filter(m => m.viaKind === "inv").length, lhq: Object.values(L).filter(x => x && x.kind === "lhq").map(x => ({ name: x.name, n: byLink[x.code] || 0 })) },
    links: Object.values(L).filter(x => x && x.kind === "lhq").sort((a, b) => b.at - a.at).map(x => ({ code: x.code, name: x.name, n: byLink[x.code] || 0, on: linkOk(x), off: !!x.off, end: x.end || "", at: x.at })),
    inviters: Object.values(inv).filter(x => x.joined).sort((a, b) => b.joined - a.joined).slice(0, 10).map(x => ({ name: x.name, key: x.key, joined: x.joined, lhq: x.lhq, tracker: tr.includes(x.key) })),
    people: M.sort((a, b) => b.at - a.at).slice(0, 200).map(m => ({ key: m.key, name: m.name, year: m.year, school: m.school, at: m.at, via: m.viaKind === "inv" ? "Invited by " + m.viaName : "LHQ link · " + m.viaName, viaKey: m.viaKey, lhq: !!m.lhq, used: seen.get(m.pid) || 0, par: m.par, ans: m.ans || null })) , qs: (await SU()).S.list(await setGet()) });
}
export async function strkPost(req, me) {
  if (!(isDirector(me) || can(me, "bdo") || me.role === "bdo")) return fail("For the Director and the BDO.", 403);
  const b = await req.json().catch(() => ({})), now = Date.now();
  if (b.action === "link") { const name = txt(b.name, 60); if (!name) return fail("Name the link, e.g. Facebook · December.");
    const end = /^\d{4}-\d{2}-\d{2}$/.test(String(b.end || "")) ? b.end : "", code = newCode(name);
    await writeKv("lhq_jlink", o => Object.assign({}, o, { [code]: { code, kind: "lhq", name, end, by: me.id, byName: me.name, at: now, n: 0 } }));
    await act(me, "people", "trk.link", `Made the Study Tracker link ${name}`, "jlink", code); return json({ ok: true, code }); }
  if (b.action === "switch") { const c = txt(b.code, 20).toUpperCase(), L = (await links())[c]; if (!L || L.kind !== "lhq") return fail("Not found.", 404);
    await writeKv("lhq_jlink", o => Object.assign({}, o, { [c]: Object.assign({}, o[c], { off: !b.on, end: b.end !== undefined ? (/^\d{4}-\d{2}-\d{2}$/.test(String(b.end || "")) ? b.end : "") : (o[c].end || "") }) })); return json({ ok: true }); }
  return fail("Unknown action.");
}
/* a place paid for a tracker user: a full LHQ account, history kept */
export async function becameLhq(keys) {
  const M = await members(), hit = (keys || []).filter(k => M[k] && !M[k].lhq); if (!hit.length) return;
  const A = await import("../auth.mjs"); for (const k of hit) await A.trackerToLhq(M[k].pid).catch(() => null);
  await writeKv("lhq_trku", o => { const n = Object.assign({}, o); hit.forEach(k => { if (n[k]) n[k] = Object.assign({}, n[k], { lhq: Date.now() }); }); return n; });
}

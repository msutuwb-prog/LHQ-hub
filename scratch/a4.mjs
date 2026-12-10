import { createRequire } from "node:module";
import { start } from "../test/e2e/server.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
await start(8951, "postgres://lhq:lhq@localhost/lhq_e2e"); const U = "http://localhost:8951/";
const b = await chromium.launch(); const ERR = {};
const mk = async (tag) => { const c = await b.newContext({ viewport: { width: 412, height: 860 } }); const p = await c.newPage(); ERR[tag] = []; p.on("pageerror", e => ERR[tag].push(e.message)); p.on("dialog", d => d.accept()); await p.addInitScript(() => { try{ sessionStorage.setItem('lhq_hw_seen', '1'); }catch(e){} }); return p; };
const p = await mk("director");
await p.goto(U); await p.waitForTimeout(1500);
await p.fill("#hubSc", "SETUP123"); await p.fill("#hubNm", "Wanangwa Msutu"); await p.fill("#hubP1", "Lilongwe-2026!"); await p.click("[data-k=go]"); await p.waitForTimeout(3000);
const api = (pg, path, body) => pg.evaluate(async ([path, body]) => { try { return await hub.api(path, body ? { method: "POST", body: JSON.stringify(body) } : {}); } catch (e) { return { error: e.message }; } }, [path, body]);
const d = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
await api(p, "people", { action: "add", name: "Emmanuel Mkwamba", role: "tutor" }).then(x => globalThis.tc = x);
await api(p, "sync", { upserts: [{ doc: { id: "c1", type: "card", number: "TC-0001", student: "Joshua Mbozi", periodStart: d(-3), periodEnd: d(60), subjects: [{ name: "Mathematics", tutor: "Emmanuel Mkwamba", days: ["Mo", "We", "Fr"], start: "15:00", end: "16:00", sessions: "8" }] }, savedAt: Date.now() }] });
const pc = await api(p, "people", { action: "add", name: "Grace Mbozi", role: "parent", childNames: ["Joshua Mbozi"] });
const sc = await api(p, "people", { action: "add", name: "Joshua Mbozi", role: "student" });
const ac = await api(p, "people", { action: "add", name: "Ireen Phiri", role: "admin" });
console.log("codes", !!tc.code, !!pc.code, !!sc.code, !!ac.code, sc.error || "");
const join = async (tag, code, pw) => { const q = await mk(tag); await q.goto(U); await q.waitForTimeout(1200); await q.click("[data-k=code]"); await q.waitForTimeout(400); await q.fill("#hubCode", code); await q.click("[data-k=go]"); await q.waitForTimeout(1200); await q.fill("#hubP1", pw); await q.fill("#hubP2", pw); await q.click("[data-k=go]"); await q.waitForTimeout(3500); return q; };
async function tour(tag, pg, routes) {
  await pg.reload(); await pg.waitForTimeout(2500);
  const lite = await pg.evaluate(() => ({ lite: !!window.LHQ_LITE, biz: !!window.BIZ, tut: !!window.TUT }));
  const empty = [];
  for (const r of routes) { await pg.goto(U + r); await pg.waitForTimeout(900); const n = await pg.evaluate(() => (document.getElementById('main') || document.body).innerText.trim().length); if (n < 20) empty.push(r); }
  console.log(tag, JSON.stringify(lite), "empty:", empty.join(" ") || "none", "errors:", ERR[tag].slice(0, 6));
}
const FAMR = ["#me", "#me/practice", "#me/calendar", "#me/progress", "#me/sessions", "#me/payments", "#me/more", "#me/tt", "#me/report", "#me/focus", "#me/habits", "#me/day", "#me/needs", "#me/mara", "#me/concern", "#set/appearance", "#set/help", "#set/notifications", "#settings", "#me/reminders", "#me/review"];
const P = await join("parent", pc.code, "Parent-2026!x"); await tour("parent", P, FAMR);
const S = sc.code ? await join("student", sc.code, "Student-2026!x") : null; if (S) await tour("student", S, FAMR);
const STAFF = ["#home", "#students", "#docs", "#biz", "#reports", "#calendar", "#tutors", "#activity", "#settings", "#set/appearance", "#more", "#kpi", "#enq", "#lsc", "#trk", "#tc", "#team", "#plan"];
await tour("director", p, STAFF);
const A = await join("admin", ac.code, "Admin-2026!x"); await tour("admin", A, STAFF.slice(0, 11));
/* every other staff role (10 Dec): an admin account with that role's permission */
for (const [nm, perms, routes] of [["Thoko Banda", ["tcoord"], ["#home", "#tc", "#calendar", "#students", "#settings"]], ["Chikondi Phiri", ["lsc"], ["#home", "#lsc", "#trk", "#students", "#settings"]],
  ["Mercy Gondwe", ["acct", "money"], ["#home", "#biz", "#docs", "#settings"]], ["Anna Navilati", ["bdo"], ["#home", "#enq", "#plan", "#settings"]], ["Kondwani Zulu", ["content"], ["#home", "#content", "#set/syl", "#settings"]], ["Ruth Mvula", ["advisor"], ["#adv", "#board", "#plan", "#settings"]]]) {
  const r = await api(p, "people", { action: "add", name: nm, role: "admin" }); if (!r || !r.code) { console.log(nm, "not added", JSON.stringify(r).slice(0, 120)); continue; }
  const pid = r.id || ((await api(p, "people")).people || []).find(x => x.name === nm)?.id; const ok = await api(p, "people", { action: "access", id: pid, perms });
  const tag = perms[0]; ERR[tag] = []; const Q = await join(tag, r.code, "Staff-2026!xx"); await tour(tag, Q, routes); }
const T = await join("tutor", tc.code, "Tutor-2026!x"); await tour("tutor", T, ["#teach", "#teach/cal", "#teach/sra", "#teach/report", "#settings", "#kpi"]);
/* a parent's phone, then staff signs in on it */
await P.evaluate(() => { try { localStorage.removeItem('lhq_session'); } catch (e) {} });
await b.close(); process.exit(0);

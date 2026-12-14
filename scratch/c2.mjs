/* C1 part 1 walk-through: a card with a real syllabus, a tutor's Learning Days, per-question ARS marks, a retest, Self Mark;
   screenshots of the student, parent, tutor and Director pages (light and dark) to /tmp/c2_*.png */
import { createRequire } from "node:module";
import { start } from "../test/e2e/server.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
await start(8958, "postgres://lhq:lhq@localhost/lhq_e2e"); const U = "http://localhost:8958/";
const b = await chromium.launch(), ERR = [];
const mk = async (dark) => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, colorScheme: dark ? "dark" : "light" }); const p = await c.newPage(); p.on("dialog", d => d.accept()); p.on("pageerror", e => ERR.push(e.message)); await p.addInitScript(() => { try { sessionStorage.setItem("lhq_hw_seen", "1"); localStorage.setItem("lhq_tips_off", "1"); } catch (e) {} }); return p; };
const api = (pg, path, body) => pg.evaluate(async ([path, body]) => { try { return await hub.api(path, body ? { method: "POST", body: JSON.stringify(body) } : {}); } catch (e) { return { error: e.message }; } }, [path, body]);
const d = n => new Date(Date.now() + 2 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
const p = await mk(); await p.goto(U); await p.waitForTimeout(1500);
await p.fill("#hubSc", "SETUP123"); await p.fill("#hubNm", "Wanangwa Msutu"); await p.fill("#hubP1", "Lilongwe-2026!"); await p.click("[data-k=go]"); await p.waitForTimeout(3000);
const tc = await api(p, "people", { action: "add", name: "Emmanuel Mkwamba", role: "tutor" });
await api(p, "sync", { upserts: [{ doc: { id: "c1", type: "card", number: "TC-0001", student: "Joshua Mbozi", level: "IGCSE", periodStart: d(-45), periodEnd: d(60), subjects: [
  { name: "Mathematics", tutor: "Emmanuel Mkwamba", days: ["Mo", "We", "Fr"], start: "15:00", end: "16:00", sessions: "30", list: "IGCSE|Mathematics", tier: "Extended", mode: "full" },
  { name: "Physics", tutor: "Emmanuel Mkwamba", days: ["Tu", "Th"], start: "15:00", end: "16:00", sessions: "20", list: "IGCSE|Physics", mode: "full" }] }, savedAt: Date.now() }] });
const pc = await api(p, "people", { action: "add", name: "Grace Mbozi", role: "parent", childNames: ["Joshua Mbozi"] });
const sc = await api(p, "people", { action: "add", name: "Joshua Mbozi", role: "student" });
const join = async (code, pw, dark) => { const q = await mk(dark); await q.goto(U); await q.waitForTimeout(1200); await q.click("[data-k=code]"); await q.waitForTimeout(400); await q.fill("#hubCode", code); await q.click("[data-k=go]"); await q.waitForTimeout(1200); await q.fill("#hubP1", pw); await q.fill("#hubP2", pw); await q.click("[data-k=go]"); await q.waitForTimeout(3500); return q; };
const t = await join(tc.code, "Tutor-2026!xx");
const k = "joshua mbozi|mathematics";
console.log("obj", JSON.stringify(await api(t, "tutor", { action: "obj", sub: "Mathematics", tk: "Trigonometry", l: ["Pythagoras", "Trig ratios", "Elevation", "Bearings"], f: ["Use Pythagoras’ theorem to find lengths in right-angled triangles", "Use sine, cosine and tangent ratios to calculate lengths and angles in right-angled triangles", "Solve problems involving angles of elevation and depression", "Use three-figure bearings and work out back bearings"], m: [4, 5, 4, 4] })));
const base = { v: 2, k, st: "Joshua Mbozi", sub: "Mathematics" };
const E = [
  Object.assign({ id: "ses0001", ty: "s", d: d(-40), a: "present", fin: ["Number"], tp: ["Number"] }, base),
  Object.assign({ id: "ses0002", ty: "s", d: d(-26), a: "present", fin: ["Trigonometry"], tp: ["Trigonometry"] }, base),
  Object.assign({ id: "ses0003", ty: "s", d: d(-12), a: "present", fin: ["Algebra and graphs"], tp: ["Algebra and graphs"] }, base),
  Object.assign({ id: "rev0001", ty: "r", d: d(-26), tk: "Trigonometry", rv: 0, h: "o", sc: 5, mx: 10, ars: 8, ao: 17, qm: [3, 2, 2, 1], qx: [4, 5, 4, 4], av: 2 }, base),
  Object.assign({ id: "rev0002", ty: "r", d: d(-25), tk: "Trigonometry", rv: 1, h: "o", sc: 3, mx: 10, ars: 10, ao: 17, qm: [4, 2, 3, 1], qx: [4, 5, 4, 4], av: 2 }, base),
  Object.assign({ id: "rev0003", ty: "r", d: d(-19), tk: "Trigonometry", rv: 2, h: "o", sc: 7, mx: 10, ars: 13, ao: 17, qm: [4, 3, 3, 3], qx: [4, 5, 4, 4], av: 2 }, base),
  Object.assign({ id: "rev0004", ty: "r", d: d(-40), tk: "Number", rv: 0, h: "o", sc: 8, mx: 10, ars: 12, ao: 14, av: 2 }, base),
  Object.assign({ id: "ses0004", ty: "s", d: d(-10), a: "present", fin: ["Loci"], tp: ["Loci"] }, base),
  Object.assign({ id: "rev0005", ty: "r", d: d(-12), tk: "Algebra and graphs", rv: 0, h: "o", sc: 4, mx: 10, ars: 6, ao: 16, av: 2 }, base)];
console.log("entries", JSON.stringify(await api(t, "tutor", { action: "entries", entries: E.map(e => Object.assign({ c: Date.now() }, e)) })).slice(0, 80));
const fa = await api(t, "tutor", { action: "fu", op: "add", k, st: "Joshua Mbozi", sub: "Mathematics", tk: "Trigonometry", act: "retest", by: d(-23), foc: "Trig ratios" });
console.log("fu", JSON.stringify(fa).slice(0, 120));
if (fa && fa.f) console.log("res", JSON.stringify(await api(t, "tutor", { action: "fu", op: "res", id: fa.f.id, apc: 75, pc: 80, d: d(-24) })).slice(0, 100));

await api(p, "sync", { upserts: [{ doc: { id: "c2", type: "card", number: "TC-0002", student: "Thandi Banda", level: "IGCSE", periodStart: d(-45), periodEnd: d(60), subjects: [
  { name: "Mathematics", tutor: "Emmanuel Mkwamba", days: ["Mo", "We", "Fr"], start: "15:00", end: "16:00", sessions: "30", list: "IGCSE|Mathematics", tier: "Core", mode: "full" }] }, savedAt: Date.now() }] });
const shot = async (pg, h, name, full = true) => { if (h) { await pg.goto(U + h); await pg.waitForTimeout(1800); } await pg.evaluate(() => document.querySelectorAll("#hwTip,.hw-spot,.hw-tip").forEach(x => x.remove())); await pg.screenshot({ path: `/tmp/c2_${name}.png`, fullPage: full }); return pg.evaluate(() => (document.getElementById("main") || document.body).innerText.slice(0, 700)); };
/* today's session, finished a topic: the student confirms and rates it */
const today = d(0), sesId = "ses" + Date.now().toString(36).slice(-6);
console.log("log", JSON.stringify(await api(t, "tutor", { action: "entries", entries: [Object.assign({ id: sesId, ty: "s", d: today, t1: "15:00", t2: "16:00", a: "attended", fin: ["Mensuration"], tp: ["Mensuration"], c: Date.now() }, base)] })).slice(0, 60));
const s = await join(sc.code, "Student-2026!x");
await s.reload(); await s.waitForTimeout(2500);
console.log("--- student home\n" + (await shot(s, "#me", "s_home")).slice(0, 500));
console.log("confirm", JSON.stringify(await api(s, "family", { action: "confirm", id: sesId })).slice(0, 60));
console.log("feedback", JSON.stringify(await api(s, "family", { action: "feedback", id: sesId, r: 4, c: "Mensuration made sense. A bit fast at the end." })).slice(0, 60));
/* own tracker */
console.log("own add", JSON.stringify(await api(s, "owntrk", { action: "add", sub: "Mathematics", t: "Fractions", s: d(-3), rev: "lhq" })).slice(0, 80));
console.log("own add 2", JSON.stringify(await api(s, "owntrk", { action: "add", sub: "Physics", t: "Forces", s: d(-1), rev: "short", cap: 3 })).slice(0, 80));
await s.reload(); await s.waitForTimeout(2500);
console.log("--- own\n" + (await shot(s, "#me/own", "s_own")).slice(0, 400));
console.log("--- my week\n" + (await shot(s, "#me/calendar", "s_week")).slice(0, 500));
console.log("--- habits\n" + (await shot(s, "#me/habits", "s_habits")).slice(0, 300));
console.log("--- notifications\n" + (await shot(s, "#set/notifications", "s_notif")).slice(0, 400));
await shot(s, "#set/appearance", "s_extras");
/* a class: the tutor makes it, the TC (Director here) confirms */
const cl = await api(t, "tutor", { action: "class", cls: { name: "IGCSE Maths · Mon group", sub: "Mathematics", stu: ["joshua mbozi", "thandi banda"], mode: "in person" } });
console.log("class", JSON.stringify(cl).slice(0, 160));
await t.goto(U + "#teach/classes"); await t.reload(); await t.waitForTimeout(2500); await shot(t, "", "t_classes");
await t.click("[data-tplus]").catch(e => console.log("no +", e.message.slice(0, 60))); await t.waitForTimeout(700); await t.screenshot({ path: "/tmp/c2_t_plus.png" });
await p.reload(); await p.waitForTimeout(2500);
console.log("--- tc classes\n" + (await shot(p, "#tc/cls", "d_cls")).slice(0, 400));
if (cl && cl.cls) console.log("clsok", JSON.stringify(await api(p, "clsok", { id: cl.cls.id, ok: true })));
await p.reload(); await p.waitForTimeout(2000);
console.log("--- tc feedback\n" + (await shot(p, "#tc/fb", "d_fb")).slice(0, 400));
console.log("errors", ERR.slice(0, 8)); await b.close(); process.exit(0);

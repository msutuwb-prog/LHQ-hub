/* Projections (Mockups 76-77, 80): in-person and online bricks, fee a session, programmes and their goals. */
import test from "node:test";
import assert from "node:assert/strict";
globalThis.window = globalThis; globalThis.document = { addEventListener() {} };
globalThis.HD = { me: () => ({ role: "director" }), today: () => "2026-12-19", saved: [], addDays: (d, n) => d };
globalThis.store = { get: () => ({}) };
await import("../site/proj.js");
const P = globalThis.PROJ;
const Z = () => ({ st: 0, sb: 0, sw: 0, fee: 0 });
const base = () => { const D = { fy: 2026, goal: { inc: 0 }, goals: {}, mix: {}, A: { ren: 75, other: 0 }, P: {} };
  P.PG.forEach(p => D.P[p.id] = { mo: p.mo.slice(), grp: p.grp, onl: p.onl, split: {}, rows: (p.subj ? ["m_math", "m_chem", "m_phys"] : P.LV.map(l => l[0])).map(k => ({ id: k, lv: k, i: Z(), o: Z() })) }); return D; };

test("a weekly brick: students × subjects × sessions a week × fee a session, a month = a week × 4.33", () => {
  const D = base(); D.P.t2t.rows[2].i = { st: 10, sb: 3, sw: 2, fee: 13000 };
  const M = P.model(D, "exp"), wk = 10 * 3 * 2 * 13000;
  assert.equal(M.P.t2t.rows["ig:i"].wk, wk); assert.ok(Math.abs(M.inc[0] - wk * 4.33) < 1e-6, "September");
  assert.equal(M.inc[10], 0, "July: Term to Term doesn't run");
  assert.equal(M.P.t2t.rows["ig:i"].nw, 2.5, "new a term = students × (1 − renewal)");
  assert.ok(Math.abs(P.model(D, "low").inc[0] - 0.85 * wk * 4.33) < 1e-6, "Low moves students by 15%");
});

test("online is its own row with its own fee, and uses no rooms", () => {
  const D = base(); D.P.t2t.rows[1].i = { st: 8, sb: 3, sw: 2, fee: 10000 }; D.P.t2t.rows[1].o = { st: 4, sb: 3, sw: 2, fee: 8500 };
  const M = P.model(D, "exp");
  assert.ok(Math.abs(M.inc[0] - (8 * 3 * 2 * 10000 + 4 * 3 * 2 * 8500) * 4.33) < 1e-6);
  assert.ok(M.inpH[0] < M.hrs[0], "online hours are not room hours");
  D.P.t2t.onl = false; assert.ok(Math.abs(P.model(D, "exp").inc[0] - 8 * 3 * 2 * 10000 * 4.33) < 1e-6, "online off: its rows drop out");
  assert.equal(P.leaves(D.P.hol, "hol").filter(L => L.m === "o").length, 0, "Holiday: no online rows");
});

test("a monthly brick (Marathon): students × sessions a month × fee, no subjects", () => {
  const D = base(); D.P.mara.rows[0].i = { st: 12, sb: 9, sw: 4, fee: 8000 };
  assert.equal(P.model(D, "exp", "mara").inc[0], 12 * 4 * 8000);
});

test("split by year: the Years replace the level, in person and online", () => {
  const D = base(), r = D.P.t2t.rows[1]; D.P.t2t.split.ls = 1;
  r.yrs = [{ id: "y7", y: 7, i: { st: 8, sb: 3, sw: 2, fee: 10000 }, o: { st: 2, sb: 3, sw: 2, fee: 8500 } }, { id: "y8", y: 8, i: Z(), o: Z() }, { id: "y9", y: 9, i: Z(), o: Z() }];
  const L = P.leaves(D.P.t2t, "t2t"); assert.ok(L.some(x => x.key === "ls:y7:o")); assert.ok(!L.some(x => x.key === "ls:i"));
  assert.ok(Math.abs(P.model(D, "exp").inc[0] - (8 * 3 * 2 * 10000 + 2 * 3 * 2 * 8500) * 4.33) < 1e-6);
});

test("a programme filter shows only that programme", () => {
  const D = base(); D.P.t2t.rows[2].i = { st: 10, sb: 3, sw: 2, fee: 13000 }; D.P.mara.rows[0].i = { st: 12, sb: 1, sw: 4, fee: 8000 };
  const all = P.model(D, "exp", "all"), m = P.model(D, "exp", "mara"), t = P.model(D, "exp", "t2t");
  assert.ok(Math.abs(all.inc[0] - m.inc[0] - t.inc[0]) < 1e-6); assert.deepEqual(Object.keys(m.P), ["mara"]);
});

test("goals: a programme's own goal, else its share of what's left by mix; All adds up", () => {
  const D = base(); D.goal.inc = 100000000; D.goals.mara = 10000000; D.mix = { t2t: 60, fast: 30, hol: 10, drill: 0, mara: 0 };
  const G = P.goalsOf(D); assert.equal(G.mara.v, 10000000); assert.ok(G.mara.own);
  assert.ok(Math.abs(G.t2t.v - 54000000) < 1e-6); assert.ok(Math.abs(G.hol.v - 9000000) < 1e-6);
  const tot = P.goalBy(D, "all").reduce((a, b) => a + b, 0); assert.ok(Math.abs(tot - 100000000) < 1e-3, "the months add up to the year's goal");
});

test("old bricks (one row, online %) move to an in-person row, keeping the fee as the fee a session", () => {
  const D = { fy: 2026, goal: { inc: 0 }, mix: {}, A: {}, P: { t2t: { mo: Array(12).fill(1), grp: 1, split: {}, rows: [{ id: "ig", lv: "ig", st: 10, sb: 3, sw: 2, fee: 15000, on: 20 }] } } };
  P.migrate(D); const r = D.P.t2t.rows.find(x => x.lv === "ig");
  assert.equal(r.i.st, 10); assert.equal(r.i.fee, 15000); assert.equal(r.o.st, 0); assert.equal(D.P.t2t.rows.length, 4);
  assert.equal(D.P.mara.rows.length, 3, "Marathon gets its subject rows");
});

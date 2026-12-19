/* Projections (Mockups 76-77): the brick model, splitting by year, and the year's months. */
import test from "node:test";
import assert from "node:assert/strict";
globalThis.window = globalThis; globalThis.document = { addEventListener() {} };
globalThis.HD = { me: () => ({ role: "director" }), today: () => "2026-12-19", saved: [], addDays: (d, n) => d };
globalThis.store = { get: () => ({}) };
await import("../site/proj.js");
const P = globalThis.PROJ;
const base = () => { const D = { fy: 2026, goal: { inc: 0 }, mix: {}, A: { ren: 75, other: 0 }, P: {} };
  P.PG.forEach(p => D.P[p.id] = { mo: p.mo.slice(), grp: p.grp, split: {}, rows: P.LV.map(([k]) => ({ id: k, lv: k, st: 0, sb: 0, sw: 0, fee: 0, on: 0 })) }); return D; };

test("a brick: students × subjects × fee a month, only in the months the programme runs", () => {
  const D = base(); Object.assign(D.P.t2t.rows[2], { st: 10, sb: 3, sw: 2, fee: 50000 });
  const M = P.model(D, "exp");
  assert.equal(M.inc[0], 10 * 3 * 50000, "September"); assert.equal(M.inc[10], 0, "July: Term to Term doesn't run");
  assert.equal(M.P.t2t.rows.ig.nw, 2.5, "new students a term = students × (1 − renewal)");
  const ses = 10 * 3 * 2 * 4.33; assert.ok(Math.abs(M.hrs[0] - ses * 50 / 60) < 1e-6, "hours from sessions of 50 minutes");
  assert.ok(Math.abs(P.model(D, "low").inc[0] - 0.85 * 1500000) < 1e-6, "Low moves students by 15%");
});

test("split by year: the Years add up and replace the level row", () => {
  const D = base(); Object.assign(D.P.t2t.rows[1], { st: 30, sb: 3, sw: 2, fee: 45000 }); D.P.t2t.split.ls = 1;
  D.P.t2t.rows[1].yrs = [{ id: "y7", y: 7, st: 8, sb: 3, sw: 2, fee: 45000, on: 0 }, { id: "y8", y: 8, st: 10, sb: 3, sw: 2, fee: 45000, on: 0 }, { id: "y9", y: 9, st: 12, sb: 3, sw: 2, fee: 47000, on: 50 }];
  const L = P.leaves(D.P.t2t); assert.equal(L.length, 6, "3 levels + 3 Years"); assert.ok(!L.some(r => r.id === "ls"));
  const M = P.model(D, "exp"); assert.equal(M.inc[0], (8 + 10) * 3 * 45000 + 12 * 3 * 47000);
  assert.ok(M.inpH[0] < M.hrs[0], "online hours use no rooms");
});

/* Projections (Mockups 76-77, 80, 82b): each programme counts its own way; goals by profile; earned money by day. */
import test from "node:test";
import assert from "node:assert/strict";
globalThis.window = globalThis; globalThis.document = { addEventListener() {} };
const TERMS = [["T1", "2026-09-07", "2026-12-11"], ["T2", "2027-01-11", "2027-04-01"], ["T3", "2027-04-26", "2027-07-09"]];
globalThis.MIN = { terms: () => TERMS };
globalThis.HD = { me: () => ({ role: "director" }), today: () => "2026-12-19", saved: [], addDays: (d, n) => d };
globalThis.store = { get: () => ({}) };
await import("../site/proj.js");
const P = globalThis.PROJ;
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${m || ""} ${a} ≠ ${b}`);
const Z = () => ({ st: 0, sb: 0, sw: 0, fee: 0 });
const base = () => { const D = P.seed("2026-12-19"); D.P.t2t.rows.forEach(r => { r.i = Z(); r.o = Z(); }); ["fast", "hol", "drill", "mara"].forEach(k => D.P[k].rows.forEach(r => { r.i = Z(); r.o = Z(); })); D.A = { ren: 75, other: 0 }; return D; };

test("weeks of tuition come from School terms: weekdays in term ÷ 5", () => {
  const W = P.termWeeks(2026);
  assert.deepEqual(W, [3.6, 4.4, 4.2, 1.8, 3, 4, 4.6, 1.2, 4.2, 4.4, 1.4, 0]);
});

test("Term to Term: a month = a week × its weeks; a period = a week × 4", () => {
  const D = base(); D.P.t2t.rows[2].i = { st: 10, sb: 3, sw: 2, fee: 13000 };
  const M = P.model(D, "exp"), wk = 10 * 3 * 2 * 13000, r = M.P.t2t.rows["ig:i"];
  assert.equal(r.wk, wk); assert.equal(r.unit, wk * 4);
  near(M.inc[3], wk * 1.8, "December"); near(M.inc[11], 0, "August");
  near(M.inc.reduce((a, b) => a + b, 0), wk * 36.8, "year");
  D.P.t2t.wk = Array(12).fill(null); D.P.t2t.wk[3] = 3; near(P.model(D, "exp").inc[3], wk * 3, "typed weeks");
});

test("online is its own row with its own fee; off = gone", () => {
  const D = base(); D.P.t2t.rows[1].i = { st: 8, sb: 3, sw: 2, fee: 10000 }; D.P.t2t.rows[1].o = { st: 4, sb: 3, sw: 2, fee: 8500 };
  near(P.model(D, "exp").inc[1], (8 * 3 * 2 * 10000 + 4 * 3 * 2 * 8500) * 4.4);
  D.P.t2t.onl = false; near(P.model(D, "exp").inc[1], 8 * 3 * 2 * 10000 * 4.4);
});

test("Fast Track: a cohort runs 4 months, holidays included, spread by its days", () => {
  const D = base(), C = D.P.fast.rows; assert.equal(C.length, 3, "three suggested cohorts"); assert.ok(C.every(r => r.sug));
  const jan = C[1]; assert.equal(jan.from, "2027-01-11"); assert.equal(jan.to, "2027-05-10");
  jan.i = { st: 8, sb: 3, sw: 3, fee: 15000 }; const wk = 8 * 3 * 3 * 15000, M = P.model(D, "exp", "fast"), r = M.P.fast.rows[jan.id + ":i"];
  near(r.unit, wk * 120 / 7, "the course"); near(M.inc[4], wk * 21 / 7, "January from the 11th"); near(M.inc[7], wk * 30 / 7, "April, a holiday month, still counts");
  near(M.inc.reduce((a, b) => a + b, 0), r.unit, "all inside the year");
});

test("Holiday: one row a holiday, its money spread over its weeks", () => {
  const D = base(), H = D.P.hol.rows; assert.deepEqual(H.map(h => h.name), ["December–January holiday", "April holiday", "July–August holiday"]);
  H[0].i = { st: 30, sb: 2, sw: 8, fee: 10000 }; const M = P.model(D, "exp", "hol"), tot = 30 * 2 * 8 * 10000;
  near(M.inc[3] + M.inc[4], tot); near(M.inc[3], tot * 14 / 20, "14 of its 20 weekdays are in December");
});

test("Exam Drill: counted in the holiday you pick", () => {
  const D = base(), [mj, on] = D.P.drill.rows; assert.equal(mj.hz, "2027-04-02"); assert.equal(on.hz, "2027-07-10");
  mj.i = { st: 10, sb: 1, sw: 4, fee: 10000 }; near(P.model(D, "exp", "drill").inc[7], 10 * 4 * 10000);
  mj.hz = D.P.hol.rows[0].id; assert.equal(P.model(D, "exp", "drill").inc[7], 0);
});

test("Marathon: students × sessions a month × fee, in the months it runs", () => {
  const D = base(); D.P.mara.rows[0].i = { st: 12, sb: 9, sw: 4, fee: 8000 };
  assert.equal(P.model(D, "exp", "mara").inc[0], 12 * 4 * 8000); assert.equal(P.model(D, "exp", "mara").inc[3], 0);
});

test("goals: own goal, else a share by mix; a profile sets the months", () => {
  const D = base(); D.goal.inc = 100000000; D.goals.mara = 10000000; D.mix = { t2t: 60, fast: 30, hol: 10, drill: 0, mara: 0 };
  const G = P.goalsOf(D); assert.equal(G.mara.v, 10000000); near(G.t2t.v, 54000000);
  near(P.goalBy(D, "all").reduce((a, b) => a + b, 0), 100000000, "the months add up");
  D.prof.mara = [50, 50, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; const g = P.goalBy(D, "mara"); assert.equal(g[0], 5000000); assert.equal(g[2], 0);
});

test("earned money: an invoice spread over its period by day; received on the day", () => {
  HD.saved = [{ type: "invoice", number: "I1", periodStart: "2026-11-16", periodEnd: "2026-12-15", total: 300000, items: [] }, { type: "receipt", ref: "I1", date: "2026-11-10", received: 300000 }];
  const E = P.actualByMonth(2026, "all", "earn"), Rc = P.actualByMonth(2026, "all", "rec");
  near(E[2], 150000, "15 of 30 days in November"); near(E[3], 150000); assert.equal(Rc[2], 300000); assert.equal(Rc[3], 0);
  HD.saved = [];
});

test("old bricks move across: in-person rows, fee kept; programmes take their new rows", () => {
  const D = { fy: 2026, goal: { inc: 0 }, mix: {}, A: {}, P: { t2t: { mo: Array(12).fill(1), grp: 1, split: {}, rows: [{ id: "ig", lv: "ig", st: 10, sb: 3, sw: 2, fee: 15000, on: 20 }] },
    hol: { mo: Array(12).fill(1), grp: 6, split: {}, rows: [{ id: "ig", lv: "ig", i: { st: 20, sb: 2, sw: 6, fee: 9000 }, o: Z() }] } } };
  P.migrate(D); const r = D.P.t2t.rows.find(x => x.lv === "ig");
  assert.equal(r.i.st, 10); assert.equal(r.i.fee, 15000); assert.equal(D.P.t2t.rows.length, 4);
  assert.equal(D.P.mara.rows.length, 3); assert.equal(D.P.hol.rows.length, 3); assert.ok(D.P.hol.rows.every(h => h.i.st === 20 && h.i.fee === 9000));
});

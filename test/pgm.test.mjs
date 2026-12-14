/* C3 (Mockups 41, 42, 44): programmes for families. The card window, places left counting paid requests only,
   one card at a time, Not for me, Which fits (at most 2), and a request's state from the documents. */
import test from "node:test";
import assert from "node:assert/strict";
await import("../site/pgm.js");
const PG = globalThis.PGM;
const HT = { id: "ht", name: "Holiday Tuition", fam: "req", from: "Year 9", to: "Year 13", cap: 3, cardW: 3, close: 1, subs: ["Physics", "Mathematics", "Chemistry"], fit: { goals: ["Get ahead"], when: ["Holidays"] },
  runs: [{ id: "dec", name: "December holiday", from: "2026-12-21", to: "2027-01-02", coh: [{ id: "m", name: "Morning", s: "08:00", e: "11:00" }, { id: "a", name: "Afternoon", s: "13:00", e: "16:00" }] }] };
const DR = { id: "drill", name: "Exam Drill", fam: "req", from: "Year 9", to: "Year 13", subs: [], fit: { goals: ["Exam practice", "Get ahead"], when: ["Weekends"] }, runs: [{ id: "mar", from: "2027-03-01", to: "2027-03-14", coh: [{ id: "all", name: "All" }] }] };
const MAR = { id: "mar", name: "Marathon", fam: "own", from: "Year 10", to: "Year 13", fit: { goals: ["Get ahead"], when: ["Weekends"] } };
const set = { progs: [HT, DR, MAR, { id: "weekly", name: "Weekly", fam: "no" }] };
const kid = { level: "Year 10", subs: ["Physics", "Biology"] };

test("the card shows from the weeks set before the run until requests close", () => {
  const p = PG.list(set)[0];
  assert.equal(PG.status(p, "2026-11-29").k, "soon", "4 weeks before: not yet");
  assert.equal(PG.status(p, "2026-11-30").k, "open", "3 weeks before");
  assert.equal(PG.status(p, "2026-12-20").k, "open", "the day before the start is the last day");
  assert.equal(PG.status(p, "2026-12-21").k, "none", "requests closed");
});

test("places left count paid requests only, per cohort and subject", () => {
  const R = { a: { id: "a", prog: "ht", run: "dec", coh: "m", subs: ["Physics"] }, b: { id: "b", prog: "ht", run: "dec", coh: "m", subs: ["Physics"] }, c: { id: "c", prog: "ht", run: "dec", coh: "m", subs: ["Physics"] } };
  const docs = [{ type: "quote", preq: "a", number: "Q-1" }, { type: "receipt", preq: "a", number: "R-1" }, { type: "quote", preq: "b", number: "Q-2" }];
  assert.equal(PG.reqState(R.a, docs).s, "paid"); assert.equal(PG.reqState(R.b, docs).s, "quoted"); assert.equal(PG.reqState(R.c, docs).s, "new");
  assert.equal(PG.reqState({ id: "x", st: "link", exp: 1 }, []).s, "exp");
  const B = PG.booked(R, docs), L = PG.forKid(set, kid, "2026-12-05", B, {}), ht = L.find(x => x.id === "ht");
  assert.deepEqual(ht.subs, ["Physics"], "their subjects the programme runs");
  assert.equal(ht.groups.find(g => g.coh === "m").left, 2, "quoted and requested places don't count");
  assert.equal(ht.groups.find(g => g.coh === "a").left, 3);
  assert.deepEqual([...new Set(ht.more.map(g => g.sub))], ["Mathematics", "Chemistry"], "other subjects, to add");
});

test("one card at a time; Not for me hides it; Year range and families-off respected", () => {
  let L = PG.forKid(set, kid, "2026-12-05", {}, {});
  assert.deepEqual(L.map(x => x.id), ["ht", "drill", "mar"], "Weekly isn't shown to families");
  assert.deepEqual(L.filter(x => x.card).map(x => x.id), ["ht"]);
  L = PG.forKid(set, kid, "2026-12-05", {}, { ht: 1 }); assert.equal(L.filter(x => x.card).length, 0, "hidden; the drill isn't open yet");
  assert.equal(L.find(x => x.id === "ht").hidden, true, "still listed");
  assert.equal(PG.forKid(set, { level: "Year 7", subs: ["Physics"] }, "2026-12-05", {}, {}).length, 0, "Year 7 is too young for all three");
});

test("Which fits: the goal must match, the time makes it the best fit, never more than 2", () => {
  const L = PG.forKid(set, kid, "2026-12-05", {}, {});
  const F = PG.fits(L, { goal: "Get ahead", when: "Holidays" });
  assert.equal(F.length, 2); assert.deepEqual(F[0], { id: "ht", best: true }); assert.equal(F[1].best, false);
  assert.deepEqual(PG.fits(L, { goal: "Resit", when: "Holidays" }), []);
  assert.equal(PG.fits(L, { goal: "Get ahead", when: "Weekdays" })[0].best, false, "no time match: no best fit");
});

test("old programme lists keep working: defaults fill the new fields", () => {
  const p = PG.norm({ id: "x", name: "Old", type: "short", from: "Year 6", to: "Year 9", fee: 1000, per: "place" });
  assert.equal(p.fam, "no"); assert.equal(p.cap, 10); assert.deepEqual(p.runs, []); assert.equal(p.fee, 1000);
  assert.ok(PG.list({}).some(x => x.id === "ht" && x.fam === "req"), "LHQ's programmes by default");
});

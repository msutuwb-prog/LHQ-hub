/* Trackers to print (trk.js): spacing, the daily limit, Marathon starts and the late rule */
import test from "node:test";
import assert from "node:assert/strict";
await import("../site/trk.js");
const T = globalThis.TRK;
const count = P => Math.max(...Object.values(P.load));
test("a topic every other day never gives more than 3 a day", () => {
  const P = T.place([...Array(10)].map((_, i) => ({ t: "T" + i })), { gap: 2, cap: 3, from: "2026-12-07" });
  assert.equal(P.out[1].d, "2026-12-09"); assert.equal(P.out[2].d, "2026-12-11"); assert.ok(count(P) <= 3);
});
test("days off are skipped for new topics", () => {
  const P = T.place([...Array(5)].map((_, i) => ({ t: "T" + i })), { gap: 1, cap: 9, off: [0], from: "2026-12-12" });
  assert.ok(P.out.every(o => new Date(o.d + "T12:00").getDay() !== 0));
});
test("Marathon: 4 on Saturday and 4 on Sunday start as soon as possible, at most 4 a day", () => {
  const P = T.placeSoon([...Array(4)].map((_, i) => ({ t: "S" + i, earliest: "2026-12-12" })).concat([...Array(4)].map((_, i) => ({ t: "U" + i, earliest: "2026-12-13" }))), { cap: 4, startBy: 4 });
  assert.ok(P.max <= 4); assert.ok(P.out.every(o => T.gap(o.s, o.d) <= 3)); assert.ok(!P.over);
});
test("a review done 3+ days late resets the ones after it; 1–2 days keeps them", () => {
  const a = T.topicDates("2026-12-01", { 1: { on: "2026-12-03" } }); assert.equal(a[2], "2026-12-04");
  const b = T.topicDates("2026-12-01", { 1: { on: "2026-12-06" } }); assert.equal(b[2], "2026-12-08"); assert.equal(b[3], "2026-12-12");
});
test("reprint moves missed reviews to today onwards within the limit", () => {
  const P = T.place([...Array(4)].map((_, i) => ({ t: "T" + i })), { gap: 2, cap: 3, from: "2026-12-01" });
  const R = T.reprint({ cap: 3, topics: P.out.map(o => ({ t: o.t, d: o.d, done: {} })) }, "2026-12-10");
  assert.ok(R.changes.length > 0); assert.ok(R.changes.every(c => c.to >= "2026-12-10"));
  const per = {}; R.topics.forEach(x => T.dueDates(x).forEach(d => { if (d >= "2026-12-10") per[d] = (per[d] || 0) + 1; })); assert.ok(Math.max(...Object.values(per)) <= 3);
});
test("the pack prints the pages asked for", () => {
  const h = T.packHTML({ st: "Tiwonge Banda", sub: "Mathematics", cap: 3, self: 1, topics: [{ t: "Fractions", d: "2026-12-07", done: {} }] }, { today: "2026-12-05", print: false });
  assert.ok(h.includes("Spaced repetition tracker") && h.includes("My tracker") && h.includes("Day by day") && h.includes("Score sheet"));
  assert.ok(h.includes("size:A4 portrait"), "7 reviews fit portrait");
  assert.ok(!h.includes("Start by"), "Start by only on Marathon packs");
  assert.ok(h.includes("Prepared by LHQ for <b>Tiwonge Banda</b>"));
  assert.equal((h.match(/<th>Review /g) || []).length, 21, "Review 1–7 on the tracker, the score sheet and the manual tracker");
  assert.equal((h.match(/SRA 7/g) || []).length, 1, "the score sheet has SRA 1–7");
  const m = T.packHTML({ st: "Jo", src: "marathon", cap: 4, topics: [{ t: "Waves", d: "2026-12-07", s: "2026-12-06", done: {} }] }, { print: false, parts: ["sug"] });
  assert.ok(m.includes("Start by<small>(latest)</small>"));
  const w = T.packHTML({ st: "Jo", cap: 3, rev: [0, 1, 2, 3, 7, 14, 30, 60, 90], topics: [{ t: "A", d: "2026-12-07", done: {} }] }, { print: false });
  assert.ok(w.includes("size:A4 landscape"), "9 reviews go landscape");
});
test("spacing: a tracker keeps its own; old trackers keep 1, 3, 7, 14, 30; auto limit picks the smallest that keeps pace", () => {
  assert.deepEqual(T.revOf({}), [0, 1, 3, 7, 14, 30, 60]);
  assert.deepEqual(T.revOf({ id: "tkold" }), [0, 1, 3, 7, 14, 30]);
  assert.deepEqual(T.revOf({ id: "x", rev: [0, 2, 5, 10] }), [0, 2, 5, 10]);
  assert.equal(T.okRev([0, 3, 2]), false); assert.equal(T.okRev([1, 3]), false);
  const D = T.dueDates({ d: "2026-12-07", done: {} }, { rev: [0, 2, 5, 10] }); assert.deepEqual(D, ["2026-12-07", "2026-12-09", "2026-12-12", "2026-12-17"]);
  const top = Array.from({ length: 12 }, (_, i) => ({ t: "T" + i })), ac = T.autoCap(top, { gap: 1, off: [0], from: "2026-12-09" });
  assert.equal(ac.options.length, 5); assert.ok(ac.pick >= 2 && ac.pick <= 6);
  const fast = ac.options[ac.options.length - 1].last, pk = ac.options.find(o => o.cap === ac.pick);
  assert.ok(T.gap(fast, pk.last) <= 7, "within a week of the fastest");
  assert.ok(ac.options.filter(o => o.cap < ac.pick).every(o => T.gap(fast, o.last) > 7), "and nothing smaller keeps pace");
});

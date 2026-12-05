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
  assert.ok(h.includes("Spaced repetition tracker") && h.includes("My tracker") && h.includes("Day by day") && h.includes("My marks"));
});

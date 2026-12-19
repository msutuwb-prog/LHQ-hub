/* Progress ladder (Mockup 66): the 5 bands, a square from the average of ARS and SRA, badges from what the student does,
   and the two new streaks (ARS with every SRA, sessions on time) with no freezes. */
import test from "node:test";
import assert from "node:assert/strict";
await import("../site/ladder.js");
const L = globalThis.LADDER, PG = await import("../netlify/lib/hub/progress.mjs");

test("bands: under 40 Gaps, 40–59 Weak, 60–79 Developing, 80+ Strong; Secure only from passing the last review", () => {
  assert.deepEqual([0, 39, 40, 59, 60, 79, 80, 100].map(L.step), [0, 0, 1, 1, 2, 2, 3, 3]);
  assert.equal(L.avg(63, 60), 62, "the square takes the average"); assert.equal(L.step(L.avg(63, 60)), 2, "Developing");
  assert.equal(L.avg(-1, 70), 70, "no ARS: the SRA alone"); assert.equal(L.avg(null, null), null);
  assert.equal(L.topicStep({ st: "secure", lA: 10, lS: 10 }), 4); assert.equal(L.topicStep({ st: "rev", lA: 85, lS: 75 }), 3); assert.equal(L.topicStep({ st: "new" }), null);
  assert.deepEqual(L.L.map(x => x.l), ["G", "W", "D", "S", "✓"], "a letter in every square, so colour is never the only clue");
});

test("badges come from Secure topics and the three streaks", () => {
  const k = { prog: { subs: [{ sub: "Maths", topics: [1, 2, 3, 4, 5].map(i => ({ tk: "T" + i, st: "secure" })) }, { sub: "Physics", topics: [{ tk: "Waves", st: "rev" }] }] }, streak: { best: 12, ars: { best: 9 }, time: { best: 30 } } };
  const B = Object.fromEntries(L.badges(k).map(b => [b.k, b]));
  assert.ok(B.sec1.got && B.sec5.got && !B.sec10.got, "5 Secure"); assert.ok(B.subj.got, "every taught Maths topic Secure");
  assert.ok(!B.every.got, "Physics has none yet"); assert.ok(B.day10.got && !B.day25.got); assert.ok(!B.ars10.got); assert.equal(B.ars10.v, 9); assert.ok(B.time30.got);
  assert.equal(L.badges({}).filter(b => b.got).length, 0);
});

test("streaks: ARS with every SRA counts tutor-marked reviews in a row; sessions on time break on late or absent, pause on cancelled", () => {
  const r = (d, ars, extra) => Object.assign({ ty: "r", d, sc: 7, mx: 10, ars, ao: 8 }, extra);
  const s = (d, a, extra) => Object.assign({ ty: "s", d, a }, extra);
  const E = [r("2026-12-01", 6), r("2026-12-02", 7), r("2026-12-03", null, { na: 1 }), r("2026-12-04", 5), r("2026-12-05", 8), r("2026-12-06", 8, { h: "m" }), r("2026-12-07", 8, { self: 1 }),
    s("2026-12-01", "attended"), s("2026-12-02", "attended"), s("2026-12-03", "late"), s("2026-12-04", "attended"), s("2026-12-05", "cancelled"), s("2026-12-06", "attended"), s("2026-12-07", "absent", { ex: 1 }), s("2026-12-08", "attended"),
    s("2026-12-30", "attended")];
  const S = PG.streaks2(E, "2026-12-20");
  assert.deepEqual(S.ars, { run: 2, best: 2 }, "the review with no ARS starts it again; moved and self-marked don't count");
  assert.deepEqual(S.time, { run: 3, best: 3 }, "late breaks it; cancelled and an excused absence pause it; future sessions wait");
  assert.deepEqual(PG.streaks2([s("2026-12-01", "attended"), s("2026-12-02", "absent")], "2026-12-20").time, { run: 0, best: 1 }, "an unexcused absence breaks it");
});

test("the topic path: workplan order first; taught stops take their step; planned stops show their week; behind only once the week has ended", async () => {
  globalThis.window = globalThis; await import("../site/gsf.js");
  const s = { sub: "Maths", order: ["Number", "Algebra", "Functions", "Vectors"], wp: { wk: 12, n: 3, start: "2026-12-01", rows: [{ t: "Algebra", k: "learn", n: 3 }, { t: "Number", k: "rev", n: 1 }, { t: "Functions", k: "learn", n: 3 }] },
    topics: [{ tk: "Algebra", chap: "Algebra", st: "rev", lA: 85, lS: 80, ld: "2026-12-02" }, { tk: "Number", chap: "Number", st: "secure", ld: "2026-12-05" }], notStarted: ["Functions", "Vectors"] };
  const S = L.stops(s, "2026-12-20");
  assert.deepEqual(S.map(x => x.name), ["Algebra", "Number", "Functions", "Vectors"], "the workplan's order, then the rest of the syllabus");
  assert.equal(S[0].step, 3, "Strong from the average"); assert.equal(S[1].step, 4, "Secure");
  assert.deepEqual([S[2].plan.w, S[2].plan.from, S[2].plan.n], [2, "2026-12-08", 3], "Functions: week 2 (3 + 1 sessions fill week 1 and spill over), 3 sessions");
  assert.equal(S[3].plan, null, "Vectors isn't in the workplan");
  assert.match(L.path(s, "2026-12-20"), /1 topic behind the plan/, "Functions' week ended without a Learning Day");
  assert.match(L.stopSheet(2), /Behind by/); assert.match(L.stopSheet(0), /Against the plan/);
  assert.match(L.path(s, "2026-12-10"), /On track/, "still inside Functions' week"); assert.match(L.stopSheet(2), /This week/);
});

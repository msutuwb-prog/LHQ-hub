/* C1 part 1 (Mockup 46, 10 Dec): Secure needs the ARS too (new reviews only), the per-subject objective switch,
   the ARS bands, and the progress builder (Taught / Secure against the syllabus, averages from LHQ marks only). */
import test from "node:test";
import assert from "node:assert/strict";
await import("../site/sra.js"); await import("../site/sread.js");
const SR = globalThis.SRA, RD = globalThis.SREAD;
const PG = await import("../netlify/lib/hub/progress.mjs");

test("Secure: the SRA at its mark and the ARS at its mark; no ARS, not Secure", () => {
  SR.setConf({ secure: 70, arsSecure: 60 });
  assert.equal(SR.passes({ sc: 8, mx: 10, ars: 13, ao: 17 }), true);
  assert.equal(SR.passes({ sc: 8, mx: 10 }), false, "an SRA alone is never Secure");
  assert.equal(SR.passes({ sc: 6, mx: 10, ars: 17, ao: 17 }), false, "SRA 60% is under 70%");
  assert.equal(SR.passes({ sc: 8, mx: 10, ars: 9, ao: 17 }), false, "ARS 53% is under 60%");
  assert.equal(SR.passes({ sc: 8, mx: 10, na: 1 }), false, "no ARS handed in");
  SR.setConf({ secure: 70, arsSecure: 50 });
  assert.equal(SR.passes({ sc: 8, mx: 10, ars: 9, ao: 17 }), true, "the ARS mark is editable");
  SR.setConf({});
});

test("ARS per objective: a default (on) plus one switch per subject", () => {
  assert.equal(RD.objOn({ def: true, by: {} }, "Mathematics"), true);
  assert.equal(RD.objOn({ def: true, by: { "english literature": false } }, "English Literature"), false);
  assert.equal(RD.objOn({ def: false, by: { physics: true } }, "Physics"), true);
  assert.equal(RD.objOn({ def: false, by: {} }, "Physics"), false);
  assert.equal(RD.objOn({}, "Physics"), true, "on unless switched off");
});

test("ARS bands from the printed tracker, editable", () => {
  RD.setConf({});
  assert.equal(RD.arsBand(85).l, "Strong recall"); assert.equal(RD.arsBand(76).l, "Developing recall");
  assert.equal(RD.arsBand(45).l, "Weak recall"); assert.equal(RD.arsBand(20).l, "Significant recall gaps");
  RD.setConf({ arsB: [{ l: "Great", p: 70 }, { l: "Not yet", p: 0 }] }); assert.equal(RD.arsBand(76).l, "Great"); RD.setConf({});
});

test("progress: Taught and Secure against the syllabus; averages from tutor marks only; own topics apart", () => {
  const TC = { cardTopicSet: () => ({ code: "0580", topics: [] }), cardTier: x => x.tier || "",
    cardEntries: () => [{ kind: "group" }, { kind: "topic", t: "Indices" }, { kind: "topic", t: "Vectors" }, { kind: "chapter", t: "Trigonometry", sub: [{ t: "Ratios" }, { t: "Bearings" }, { t: "3D trig", ext: true }] }, { kind: "topic", t: "Sets" }],
    cardSubsFor: (e, tier) => tier === "Core" ? e.sub.filter(s => !s.ext) : e.sub };
  const k = "joshua|mathematics", it = { k, sub: "Mathematics", x: { list: "IGCSE|Mathematics", tier: "Core" } }, t = "2026-12-10";
  const S = [{ k, topic: "Indices", stage: 0, learnt: "2026-10-01", status: "in" }, { k, topic: "Indices", stage: 6, status: "in", secure: true },
    { k, topic: "Ratios", stage: 0, learnt: "2026-11-01", status: "in" }, { k, topic: "Ratios", stage: 2, status: "in" },
    { k, topic: "Loci", stage: 0, learnt: "2026-11-20", status: "in" }, { k, topic: "Vectors", stage: 0, learnt: "2026-12-20", status: "upcoming" }];
  const ent = [{ ty: "r", k, tk: "Ratios", rv: 0, sc: 5, mx: 10, ars: 8, ao: 17, d: "2026-11-01", qm: [4, 1, 2, 1], qx: [4, 5, 4, 4] },
    { ty: "r", k, tk: "Ratios", rv: 2, sc: 7, mx: 10, ars: 13, ao: 17, d: "2026-11-15", qm: [4, 3, 3, 3], qx: [4, 5, 4, 4] },
    { ty: "r", k, tk: "Ratios", rv: 1, sc: 10, mx: 10, self: 1, d: "2026-11-08" }];
  const obj = { "mathematics|ratios": { l: ["Pythagoras", "Trig ratios", "Elevation", "Bearings"], f: ["", "Use sine, cosine and tangent", "", ""] } };
  const fu = [{ k, tk: "Ratios", act: "retest", res: { apc: 75, pc: 80, d: "2026-11-10", at: 1 } }];
  const P = PG.subjectProgress({ it, TC, S, ent, fu, obj, last: 6, t });
  assert.equal(P.total, 4, "4 syllabus topics (the chapter counts once)");
  assert.equal(P.taught, 38, "Indices 1 + Trigonometry 1 of 2 Core sub-topics = 1.5 of 4");
  assert.equal(P.secure, 25, "Indices only");
  assert.ok(P.notStarted.includes("Vectors"), "a Learning Day in the future isn't taught yet");
  const R = P.topics.find(x => x.tk === "Ratios");
  assert.equal(R.aS, 60, "the self-marked 100% stays out of the average"); assert.equal(R.lA, 76); assert.equal(R.rv, 3);
  assert.deepEqual(R.g.c.map(c => c.rv), [0, 2]); assert.equal(R.g.c[1].q[1], 60);
  assert.equal(R.rt.a, 75, "the retest shows beside the review, apart from its score");
  assert.equal(P.topics.find(x => x.tk === "Loci").own, true, "not in the syllabus: listed, left out of the %");
  assert.equal(P.topics.find(x => x.tk === "Indices").st, "secure");
});

test("streaks: reviews on their day in a row, and finished weeks with every review on time; holidays pause", () => {
  const r = (d, ok, o = {}) => Object.assign({ doOn: d, due: d, status: ok === "wait" ? "upcoming" : ok == null ? "late" : "in", onTime: ok === true, handed: ok === true || ok === false ? { sc: 8, mx: 10, ars: 7, ao: 10 } : null }, o);
  const S = [r("2026-11-02", true), r("2026-11-03", true), r("2026-11-04", false), r("2026-11-05", true), r("2026-11-06", true),
    /* a holiday week with nothing due */ r("2026-11-23", true), r("2026-11-24", true), r("2026-11-25", true),
    r("2026-11-26", true, { handed: { sc: 8, mx: 10, na: 1 } }), r("2026-11-30", true), r("2026-12-01", true), r("2026-12-02", true),
    r("2026-12-03", true, { pack: { on: "2026-12-03" } }), r("2026-12-09", "wait", { due: "2026-12-10" }), r("2026-12-07", true), r("2026-12-08", true), r("2026-12-09", true)];
  const X = PG.streaks(S, "2026-12-10");
  assert.equal(X.run, 6, "after the no-ARS review: 30 Nov, 1, 2, 7, 8, 9 Dec (the review done at home doesn't count; one still waiting doesn't break it)");
  assert.equal(X.best, 6);
  assert.equal(X.weeks, 1, "only the week of 30 Nov is fully on time among finished weeks after the break");
  assert.deepEqual(X.last12.slice(-5), ["n", "p", "p", "n", "y"], "2 Nov had a late one; 9 and 16 Nov nothing due (paused, not broken); 23 Nov had a review with no ARS; 30 Nov all on time");
  assert.deepEqual(X.ms.map(m => m.n), [5]);
});

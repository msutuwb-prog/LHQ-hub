/* Take-home pack: reviews after a period's last session go home on paper when there's a break before the next period */
import test from "node:test";
import assert from "node:assert/strict";
await import("../site/schedule.js");
await import("../site/sra.js");
const S = globalThis.SCHED, R = globalThis.SRA;
const card = (id, student, subs, a, b, tt = "fast") => ({ id, type: "card", number: "TC-" + id, student, periodStart: a, periodEnd: b, subjects: subs, tt });   // Fast track: the 7-review spacing
/* Tadala: holiday programme to Fri 11 Dec 2026, Maths Mon/Wed/Fri, Physics Wed/Fri */
const tadala = card("1", "Tadala Phiri", [{ name: "Mathematics", tutor: "Chisomo Banda", days: ["Mo", "We", "Fr"] }, { name: "Physics", tutor: "Peter Mvula", days: ["We", "Fr"] }], "2026-11-16", "2026-12-11");
const fin = (k, d, tp, sub) => ({ id: "s" + k + d, ty: "s", k, d, a: "present", fin: [tp], st: "Tadala Phiri", sub });
const E = [fin("tadala phiri|mathematics", "2026-12-07", "Quadratics", "Mathematics"), fin("tadala phiri|mathematics", "2026-12-02", "Vectors", "Mathematics"),
  fin("tadala phiri|physics", "2026-12-09", "Electricity", "Physics"), fin("tadala phiri|physics", "2026-12-04", "Waves", "Physics")];

test("pack: reviews after the last session, handed over that day, none lost", () => {
  const L = R.build(S.items([tadala], "2026-12-08", 45), E, "2026-12-08");
  const P = L.filter(x => x.pack);
  assert.ok(P.every(x => x.giveOn === "2026-12-11" && x.status === "pack"), "all handed over on the last session");
  assert.ok(P.every(x => x.doOn > "2026-12-11"), "only reviews after it");
  const q = P.filter(x => x.topic === "Quadratics").map(x => x.stage);
  assert.deepEqual(q, [3, 4, 5, 6], "Quadratics stages 3–6 (Reviews 4–7) go home; the earlier ones are given in sessions");
  assert.equal(L.filter(x => x.topic === "Quadratics" && x.stage === 2)[0].pack, undefined);
  const days = {}; P.forEach(x => { days[x.sub + x.doOn] = (days[x.sub + x.doOn] || 0) + 1; });
  assert.ok(Object.values(days).every(n => n <= 3), "at most 3 a day in one subject");
});

test("pack: spreading moves a fourth sheet in one subject a day earlier, not before the day after the hand-over; other subjects don't count", () => {
  /* four Maths topics finished the same day → four R5s on one day; three Physics/Chemistry ones the same day don't move */
  const c = card("2", "Linga Mwale", ["Mathematics", "Physics", "Chemistry"].map(n => ({ name: n, tutor: "T", days: ["Mo", "We", "Fr"] })), "2026-11-16", "2026-12-11");
  const e = [{ id: "m", ty: "s", k: "linga mwale|mathematics", d: "2026-12-04", a: "present", fin: ["A", "B", "C", "D"], st: "Linga Mwale", sub: "Mathematics" }]
    .concat(["Physics", "Chemistry"].map(n => ({ id: n, ty: "s", k: "linga mwale|" + n.toLowerCase(), d: "2026-12-04", a: "present", fin: ["T" + n], st: "Linga Mwale", sub: n })));
  const P = R.build(S.items([c], "2026-12-01", 45), e, "2026-12-01").filter(x => x.pack && x.stage === 4);
  assert.equal(P.length, 6);
  const moved = P.filter(x => x.from);
  assert.equal(moved.length, 1); assert.equal(moved[0].sub, "Mathematics"); assert.equal(moved[0].from, "2026-12-18"); assert.equal(moved[0].doOn, "2026-12-17");
});

test("pack: no pack when the next period carries straight on; a pack when there's a holiday", () => {
  const next = card("3", "Tadala Phiri", tadala.subjects, "2026-12-14", "2027-01-08");
  assert.equal(R.build(S.items([tadala, next], "2026-12-08", 45), E, "2026-12-08").filter(x => x.pack).length, 0, "renewed from Mon 14 Dec");
  const later = card("4", "Tadala Phiri", tadala.subjects, "2027-01-11", "2027-03-26");
  const P = R.build(S.items([tadala, later], "2026-12-08", 45), E, "2026-12-08").filter(x => x.pack);
  assert.ok(P.length > 0 && P.every(x => x.doOn < "2027-01-11"), "only reviews in the holiday; the rest are given in January as usual");
});

test("pack: handed over, then marked by the tutor when the student comes back", () => {
  const out = { id: "p1", ty: "p", k: "tadala phiri|mathematics", on: "2026-12-11", d: "2026-12-11", tutor: "Chisomo Banda", at: 1 };
  const L = R.build(S.items([tadala], "2026-12-20", 45), E.concat([out]), "2026-12-20").filter(x => x.pack && x.sub === "Mathematics");
  assert.ok(L.every(x => x.status === "home" && x.pack.out.by === "Chisomo Banda"));
  assert.ok(L.filter(x => x.sub === "Physics").length === 0);
  const mk = { id: "r1", ty: "r", v: 2, k: "tadala phiri|mathematics", tk: "Quadratics", rv: 3, d: "2027-01-12", sc: 8, mx: 10 };
  const M = R.build(S.items([tadala], "2027-01-12", 45), E.concat([out, mk]), "2027-01-12").find(x => x.topic === "Quadratics" && x.stage === 3);
  assert.equal(M.status, "in"); assert.deepEqual(M.score, { sc: 8, mx: 10 });
  const pk = R.packs(R.build(S.items([tadala], "2026-12-05", 45), E, "2026-12-05"), "2026-12-05");
  assert.equal(pk.length, 2, "both subjects show from 7 days before");
  assert.equal(R.packs(R.build(S.items([tadala], "2026-12-01", 45), E, "2026-12-01"), "2026-12-01").length, 0, "not yet 10 days before");
});

test("an SRA never handed out goes off Give today after 7 days, or once the topic's next review is due", () => {
  const c = card("9", "Wezi Banda", [{ name: "Physics", tutor: "Peter Mvula", days: ["Mo", "We", "Fr"] }], "2026-10-05", "2027-01-29");
  const e = [{ id: "w1", ty: "s", k: "wezi banda|physics", d: "2026-10-05", a: "present", fin: ["Waves"], st: "Wezi Banda", sub: "Physics" }];
  const at = t => R.build(S.items([c], t, 45), e, t).filter(x => x.topic === "Waves");
  const st = (d, n) => at(d).find(x => x.stage === n).status;
  assert.equal(st("2026-10-05", 1), "give", "R1 goes out at the learning-day session");
  assert.equal(st("2026-10-06", 0), "overdue", "R0 isn't missed just because R1 shares its session");
  assert.equal(st("2026-10-06", 1), "overdue", "not given: still on the list");
  assert.equal(st("2026-10-07", 1), "missed", "R2's day has come round");
  assert.equal(st("2026-10-13", 0), "missed", "7 days on");
  const T = R.today(at("2026-11-30").filter(x => !x.paused), "2026-11-30");
  assert.ok(T.give.every(x => x.giveOn >= "2026-11-23"), "nothing older than a week on Give today: " + T.give.map(x => x.giveOn));
});

test("the 6 Dec rule (Fast track): 7 reviews; due the day after; not handed in; late with a reason (Weekend excused); only the tutor moves a date; Secure after Review 7", () => {
  const it = { k: "jo|maths", days: ["Mo", "Tu", "We", "Th", "Fr", "Sa"], a: "2026-09-01", b: "2027-06-30", st: "Jo", sub: "Maths", ct: "fast" };
  const base = { k: "jo|maths", st: "Jo", sub: "Maths" };
  const E = [Object.assign({ id: "s1", ty: "s", d: "2026-09-07", a: "attended", fin: ["Fractions"] }, base)];
  let L = R.build([it], E, "2026-09-07").filter(x => x.topic === "Fractions");
  assert.deepEqual(L.map(x => x.label), ["Review 1", "Review 2", "Review 3", "Review 4", "Review 5", "Review 6", "Review 7"]);
  assert.deepEqual(L.map(x => x.doOn), ["2026-09-07", "2026-09-08", "2026-09-10", "2026-09-14", "2026-09-21", "2026-10-07", "2026-11-06"], "Learning Day, then +1, +3, +7, +14, +30, +60");
  /* Review 2 given Mon 7th for Tue 8th: due Wed 9th; on Thu 10th still out: not handed in, its date unchanged */
  E.push(Object.assign({ id: "g1", ty: "g", tk: "Fractions", rv: 1, d: "2026-09-07" }, base));
  let x = R.build([it], E, "2026-09-10").find(y => y.stage === 1);
  assert.equal(x.due, "2026-09-09"); assert.equal(x.status, "late"); assert.equal(x.doOn, "2026-09-08");
  /* handed in Fri 11th: late 2 days with a reason; Weekend is excused, Forgot isn't */
  E.push(Object.assign({ id: "r1", ty: "r", v: 2, tk: "Fractions", rv: 1, d: "2026-09-11", sc: 7, mx: 10, h: "l", why: "Forgot" }, base));
  x = R.build([it], E, "2026-09-11").find(y => y.stage === 1);
  assert.equal(x.status, "in"); assert.equal(x.lateBy, 2); assert.equal(x.why, "Forgot"); assert.equal(x.onTime, false);
  E[E.length - 1].why = "Weekend"; x = R.build([it], E, "2026-09-11").find(y => y.stage === 1);
  assert.equal(x.excused, true); assert.equal(x.onTime, true, "excused counts as on time");
  assert.equal(R.lateDefault("2026-09-12"), "Weekend", "due on a Saturday: Weekend is picked for you");
  /* the tutor couldn't give Review 3: it moves, with why; the others keep their dates */
  E.push(Object.assign({ id: "m1", ty: "g", tk: "Fractions", rv: 2, d: "2026-09-10", mv: "2026-09-15", why: "I was away" }, base));
  L = R.build([it], E, "2026-09-11").filter(y => y.topic === "Fractions").sort((a, b) => a.stage - b.stage);
  assert.equal(L[2].doOn, "2026-09-15"); assert.equal(L[2].moved.from, "2026-09-10"); assert.equal(L[2].moved.why, "I was away");
  assert.equal(L[3].doOn, "2026-09-14", "Review 4 keeps its date");
  /* Review 7 at 60%: not Secure, an extra review 14 days later (18 Dec); the extra at SRA 80% and ARS 80%: Secure */
  E.push(Object.assign({ id: "g7", ty: "g", tk: "Fractions", rv: 6, d: "2026-11-06" }, base), Object.assign({ id: "r7", ty: "r", v: 2, tk: "Fractions", rv: 6, d: "2026-11-07", sc: 6, mx: 10, h: "o" }, base));
  L = R.build([it], E, "2026-11-08").filter(y => y.topic === "Fractions").sort((a, b) => a.stage - b.stage);
  assert.equal(L[6].secure, false); assert.equal(L.length, 8); assert.equal(L[7].label, "Extra review"); assert.equal(L[7].doOn, "2026-11-21");
  assert.equal(R.topics(L)[0].secure, false);
  E.push(Object.assign({ id: "g8", ty: "g", tk: "Fractions", rv: 7, d: "2026-11-21" }, base), Object.assign({ id: "r8", ty: "r", v: 2, tk: "Fractions", rv: 7, d: "2026-11-22", sc: 8, mx: 10, ars: 7, ao: 10, h: "o" }, base));
  L = R.build([it], E, "2026-11-22").filter(y => y.topic === "Fractions").sort((a, b) => a.stage - b.stage);
  assert.equal(L.length, 8, "only one extra review"); assert.equal(R.topics(L)[0].secure, false, "ARS 70% is below 80%"); assert.equal(R.topics(L)[0].needs, true, "Needs work");
  E[E.length - 1].ars = 8; L = R.build([it], E, "2026-11-22").filter(y => y.topic === "Fractions");
  assert.equal(R.topics(L)[0].secure, true); assert.equal(R.topics(L)[0].needs, false);
});

test("the exam run-up: Secure topics come back once, spread over the weeks before the first paper; Settings change the Secure mark and reasons", () => {
  const it = { k: "jo|maths", days: ["Mo", "Tu", "We", "Th", "Fr", "Sa"], a: "2026-01-05", b: "2027-06-30", st: "Jo", sub: "Maths", ct: "fast" };
  const base = { k: "jo|maths", st: "Jo", sub: "Maths" }, E = []; R.setConf({ runUp: 21 });   // off by default since 18 Dec
  ["Fractions", "Ratio", "Algebra"].forEach((t, i) => {
    E.push(Object.assign({ id: "s" + i, ty: "s", d: "2026-01-0" + (5 + i), a: "attended", fin: [t] }, base));
    E.push(Object.assign({ id: "g" + i, ty: "g", tk: t, rv: 6, d: "2026-03-0" + (6 + i) }, base), Object.assign({ id: "r" + i, ty: "r", v: 2, tk: t, rv: 6, d: "2026-03-1" + i, sc: i === 2 ? 5 : 8, mx: 10, ars: 8, ao: 10, h: "o" }, base));
  });
  R.useExams(x => x.k === "jo|maths" ? "2026-05-01" : null);
  let L = R.build([it], E, "2026-03-20"), ru = L.filter(x => x.runup);
  assert.deepEqual(ru.map(x => x.topic).sort(), ["Fractions", "Ratio"], "only Secure topics (Algebra at 50% gets an extra review instead)");
  assert.ok(ru.every(x => x.doOn >= "2026-04-10" && x.doOn < "2026-04-30" && x.rl === "Run-up" && x.label === "Run-up review"));
  assert.notEqual(ru[0].doOn, ru[1].doOn, "spread across the window");
  assert.ok(L.some(x => x.topic === "Algebra" && x.extra));
  R.setConf({ runUp: 0 }); assert.equal(R.build([it], E, "2026-03-20").filter(x => x.runup).length, 0, "Off in Settings");
  R.setConf({ runUp: 21, secure: 90, reasons: ["Sick"], excused: [] }); assert.equal(R.topics(R.build([it], E, "2026-03-20")).filter(o => o.secure).length, 0, "a higher Secure mark");
  assert.deepEqual(R.conf().reasons, ["Sick"]);
  R.setConf({}); R.useExams(null);
});

test("Mockup 39: reading a score — bands, not learnt, forgotten, can't apply, can't recall, dropping, plain words for families", async () => {
  await import("../site/sread.js"); const Q = globalThis.SREAD; Q.setConf({});
  let r = Q.read({ p: 36, a: 33, stage: 1, hist: [50] });
  assert.equal(r.band[1], "Weak"); assert.equal(r.flag, true); assert.equal(r.sug, "reteach"); assert.ok(r.lines.some(l => /isn't learnt yet/.test(l))); assert.ok(r.lines.some(l => /Down 14/.test(l)));
  r = Q.read({ p: 50, a: 56, stage: 4, hist: [86, 86, 79, 71] }); assert.equal(r.kind, "forget"); assert.equal(r.sug, "recall", "forgotten with a low ARS: recall practice");
  r = Q.read({ p: 50, a: 89, stage: 3, hist: [79, 79, 71] }); assert.equal(r.kind, "apply"); assert.equal(r.sug, "qs");
  r = Q.read({ p: 86, a: 44, stage: 3, hist: [86, 93, 86] }); assert.equal(r.kind, "recall"); assert.equal(r.flag, true);
  r = Q.read({ p: 93, a: 89, stage: 4, hist: [86, 93, 86, 93] }); assert.equal(r.flag, false); assert.equal(r.band[1], "Strong"); assert.ok(r.lines.includes("No action needed."));
  r = Q.read({ p: 75, a: 80, stage: 3, hist: [90] }); assert.equal(r.flag, true, "dropping flags even on track"); assert.equal(r.band[1], "On track");
  assert.equal(Q.read({ p: 80, a: null, stage: 0, hist: [], self: true }).caveat.join(","), "self-marked,first review");
  assert.equal(Q.plain([50, 60, 90, 95, 92]), "Holding well"); assert.equal(Q.plain([40, 45]), "Needs another look");
  Q.setConf({ strong: 90, shaky: 60, iv: [{ k: "retest", l: "Retest", d: "" }, { k: "reteach", l: "Reteach", d: "", off: true }] });
  r = Q.read({ p: 40, a: 30, stage: 0, hist: [] }); assert.equal(r.sug, "retest", "an intervention switched off isn't suggested"); assert.equal(Q.read({ p: 85, stage: 3, hist: [85] }).band[1], "On track");
  /* a student's topics: latest reading first when flagged */
  Q.setConf({});
  const E = [{ id: "a", ty: "r", v: 2, k: "jo|maths", tk: "Fractions", rv: 0, d: "2026-10-05", sc: 9, mx: 10, ars: 8, ao: 9, sub: "Maths" }, { id: "b", ty: "r", v: 2, k: "jo|maths", tk: "Fractions", rv: 4, d: "2026-10-20", sc: 5, mx: 10, ars: 5, ao: 9, sub: "Maths", cmt: "Rushed", sh: 1 },
    { id: "c", ty: "r", v: 2, k: "jo|maths", tk: "Ratio", rv: 1, d: "2026-10-07", sc: 9, mx: 10, sub: "Maths" }];
  const T = Q.topics(E, "jo", []); assert.equal(T[0].tk, "Fractions"); assert.equal(T[0].last.r.kind, "forget"); assert.equal(T[1].last.r.flag, false);
  assert.match(Q.topicHTML(E, "jo|maths", "Fractions", []), /Rushed.*shared with the family/);
});

test("18 Dec: review spacing by programme; Custom spacing on a card subject; Settings change a programme's", () => {
  const it = (ct, x) => ({ k: "jo|maths", days: ["Mo", "Tu", "We", "Th", "Fr"], a: "2026-09-01", b: "2027-06-30", st: "Jo", sub: "Maths", ct, x: x || {} });
  const E = [{ id: "s1", ty: "s", k: "jo|maths", st: "Jo", sub: "Maths", d: "2026-09-07", a: "attended", fin: ["Fractions"] }];
  const off = L => L.map(x => Math.round((new Date(x.doOn) - new Date("2026-09-07")) / 864e5));
  assert.deepEqual(off(R.build([it("term")], E, "2026-09-07")), [0, 2, 5, 14, 45], "Term to term");
  assert.deepEqual(off(R.build([it("")], E, "2026-09-07")), [0, 2, 5, 14, 45], "no type: Term to term");
  assert.deepEqual(off(R.build([it("hol")], E, "2026-09-07")), [0, 2, 5, 14, 45], "Holiday");
  assert.deepEqual(off(R.build([it("fast")], E, "2026-09-07")), [0, 1, 3, 7, 14, 30, 60], "Fast track");
  assert.deepEqual(off(R.build([it("term", { revs: "3, 10, 30" })], E, "2026-09-07")), [0, 3, 10, 30], "Custom on the card subject");
  const L = R.build([it("term")], E, "2026-09-07"); assert.equal(L[4].last, 4); assert.equal(R.lastOf("jo|maths"), 4);
  R.setConf({ seq: { term: [0, 3, 7] } }); assert.deepEqual(off(R.build([it("term")], E, "2026-09-07")), [0, 3, 7], "Settings");
  R.setConf({ seq: { term: [0, 5, 3] } }); assert.deepEqual(off(R.build([it("term")], E, "2026-09-07")), [0, 2, 5, 14, 45], "a bad spacing falls back");
  R.setConf({});
});

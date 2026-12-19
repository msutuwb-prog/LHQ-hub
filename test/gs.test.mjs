/* Getting started (Mockup 65b): the pills (Covered alone, Covered + Revise, Covered + Learn, Learn alone), the steps each
   programme shows, what must be filled in, and the workplan the Hub drafts from the answers. */
import test from "node:test";
import assert from "node:assert/strict";
globalThis.window = globalThis;
await import("../site/topics.js");
await import("../site/gsf.js");
const S = globalThis.GSF;

test("the pills allow Covered, Covered + Revise, Covered + Learn and Learn; Revise ticks Covered; Revise and Learn never together", () => {
  assert.equal(S.tap("", "c"), "c"); assert.equal(S.tap("", "r"), "cr", "Revise ticks Covered too"); assert.equal(S.tap("", "l"), "l");
  assert.equal(S.tap("c", "l"), "cl"); assert.equal(S.tap("l", "c"), "cl"); assert.equal(S.tap("cr", "l"), "cl", "Learn replaces Revise");
  assert.equal(S.tap("cl", "r"), "cr", "Revise replaces Learn"); assert.equal(S.tap("cr", "c"), "", "no Revise without Covered");
  assert.equal(S.tap("cl", "c"), "l"); assert.equal(S.tap("cl", "l"), "c"); assert.equal(S.tap("l", "l"), "");
  for (const a of ["", "c", "cr", "cl", "l"]) for (const k of ["c", "r", "l"]) assert.ok(["", "c", "cr", "cl", "l"].includes(S.tap(a, k)), a + k);
});

test("Marathon and Exam Drill skip the topics; Term to Term and Fast Track need the school report", () => {
  assert.deepEqual(S.steps({ prog: "t2t" }), [1, 2, 3, 4, 5]); assert.deepEqual(S.steps({ prog: "mara" }), [1, 2, 4, 5]); assert.deepEqual(S.steps({ prog: "drill" }), [1, 2, 4, 5]);
  const a = S.clean({ prog: "t2t", student: "Chisomo Phiri", year: "Year 10", level: "IGCSE", subs: ["Mathematics"], res: { Mathematics: { gr: "C", from: "Midterm, this term" } }, par: { name: "Mrs Phiri", phone: "0999 123 456" } });
  assert.equal(S.check(a, false), "Add a photo or PDF of the school report."); assert.equal(S.check(a, true), "");
  assert.equal(S.check(Object.assign({}, a, { prog: "hol" }), false), "", "Holiday: the report is optional");
  assert.match(S.check(Object.assign({}, a, { res: {} }), true), /Mathematics grade/, "school results are required");
  assert.match(S.check(Object.assign({}, a, { par: { name: "Mrs Phiri", phone: "12" } }), true), /WhatsApp/);
});

test("clean keeps only the known shape: no days or times, topic choices only for chosen subjects", () => {
  const a = S.clean({ prog: "nope", year: "Year 99", level: "IGCSE", subs: ["Mathematics", "Mathematics", ""], top: { Mathematics: { Number: "c", Algebra: "zz" }, Physics: { Waves: "l" } }, days: ["Mon"], tgt: { Mathematics: "A", Physics: "B" } });
  assert.equal(a.prog, ""); assert.equal(a.year, ""); assert.deepEqual(a.subs, ["Mathematics"]); assert.deepEqual(a.top, { Mathematics: { Number: "c" } });
  assert.deepEqual(a.tgt, { Mathematics: "A" }); assert.equal(a.days, undefined);
});

test("the workplan: Covered left out, Learn 3, Learn again 2, Revise 1, syllabus order, weeks filled at the sessions a week", () => {
  const L = S.topicsOf("IGCSE", "Mathematics"); assert.ok(L.length >= 8 && L[0] === "Number", "chapters of the syllabus");
  assert.equal(S.matchSub("IGCSE", "Maths"), "Mathematics"); assert.equal(S.matchSub("IGCSE", "Chem"), "Chemistry");
  const R = S.draft(L.slice(0, 4), { [L[0]]: "c", [L[1]]: "cr", [L[2]]: "cl", [L[3]]: "l" });
  assert.deepEqual(R.map(r => [r.k, r.n]), [["rev", 1], ["again", 2], ["learn", 3]]); assert.equal(S.need(R), 6);
  const W = S.weeks(R, 2);
  assert.deepEqual(W.map(w => w.items.map(i => i.t + ":" + i.n)), [[L[1] + ":1", L[2] + ":1"], [L[2] + ":1", L[3] + ":1"], [L[3] + ":2"]], "a topic runs over into the next week");
  assert.equal(S.draft([L[0]], {})[0].q, 1, "not sure: drafted as Learn, marked for the tutor");
});

test("online per subject: a programme's modes, and the family's choice kept only where the programme allows a choice", () => {
  assert.deepEqual(S.modesOf("t2t").map(m => m[0]), ["inp", "onl", "any"]);
  assert.deepEqual(S.modesOf("hol").map(m => m[0]), ["inp"], "Holiday is in person");
  const a = S.clean({ prog: "fast", subs: ["Physics", "Maths"], md: { Physics: "onl", Maths: "zz", Chemistry: "onl" } });
  assert.deepEqual(a.md, { Physics: "onl" });
  assert.deepEqual(S.clean({ prog: "hol", subs: ["Physics"], md: { Physics: "onl" } }).md, {}, "no choice offered, nothing kept");
});

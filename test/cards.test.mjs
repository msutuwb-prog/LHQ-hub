/* Card sets: the agreed text loads, edits are cleaned, and each person gets the right onboarding sets. */
import test from "node:test";
import assert from "node:assert/strict";
import { cleanSet, PUBLIC } from "../netlify/lib/hub/cards.mjs";
globalThis.window = globalThis;
globalThis.document = { addEventListener() {} };
await import("../site/cardsets.js");
await import("../site/cardview.js");
const { SETS, ORDER } = globalThis.CARDSETS, V = globalThis.CARDV;

test("every agreed set is there, with the card counts from the card text doc", () => {
  assert.deepEqual(ORDER.slice().sort(), Object.keys(SETS).sort());
  const N = id => V.cardsOf(V.set(id)).length;
  assert.equal(N("t2t"), 9); assert.equal(N("fast"), 8); assert.equal(N("hol"), 7); assert.equal(N("drill"), 6); assert.equal(N("mara"), 8);
  assert.equal(N("staff"), 19, "the everyone set places the 7 About LHQ cards"); assert.equal(N("tutor"), 13);
  assert.equal(V.cardsOf(V.set("tutor"), { mara: true }).length, 9, "Marathon-only tutors skip 4 cards");
  assert.ok(PUBLIC.every(id => SETS[id] && SETS[id].aud !== "staff"), "only family sets are public");
  assert.ok(!JSON.stringify(SETS).match(/\[[0-9]/), "no bracket placeholders left");
});

test("an edited set keeps only known fields", () => {
  const s = cleanSet({ cards: [{ look: "zz", t: " Hi ", x: "a", evil: 1 }, { look: "b", tone: "pink", t: "B", quote: true }, { look: "set", set: "about" }, { look: "a" }], qs: [{ q: "Q", a: "" }, { q: "Why?", a: "Because" }], prompts: ["One", ""] });
  assert.deepEqual(s.cards, [{ look: "a", k: "", t: "Hi", x: "a" }, { look: "b", k: "", t: "B", x: "", tone: "navy", quote: 1 }, { look: "set", set: "about" }]);
  assert.deepEqual(s.qs, [{ q: "Why?", a: "Because" }]); assert.deepEqual(s.prompts, ["One"]);
});

test("the text becomes ticks, steps and bold, and nothing else", () => {
  assert.equal(V.body("**Hi** there\n- one\n1. a\n2. <b>"), '<p><b>Hi</b> there</p><div class="cv-l"><div class="cv-li"><i class="cv-tk">✓</i><span>one</span></div></div><div class="cv-l cv-o"><div class="cv-li"><i class="cv-n n0">1</i><span>a</span></div><div class="cv-li"><i class="cv-n n1">2</i><span>&lt;b&gt;</span></div></div>');
});

/* Mockup 49: programmes from the Year, resources offered per level and subject, a resource request's state, and the cards */
import test from "node:test";
import assert from "node:assert/strict";
await import("../site/lss.js");
const L = globalThis.LSS;
test("programme from the Year, Year 6 to 13", () => {
  assert.deepEqual(["Year 6", "Year 7", "Year 9", "Year 10", "Year 11", "Year 12", "Year 13"].map(L.progOfYear), ["pri", "low", "low", "igcse", "igcse", "al", "al"]);
  assert.equal(L.prog("pri").lv, "chk"); assert.equal(L.prog("al").key, "A Level");
});
test("resources: offered only where priced at the level and ready for the subject", () => {
  const set = { res: [{ id: "g", name: "Guide", price: { igcse: 20000 }, subs: [] }, { id: "p", name: "Pack", type: "pack", price: { igcse: 25000, al: 35000 }, subs: ["Physics"] }] };
  const O = L.offer(set, "igcse", ["Physics", "Biology"]);
  assert.deepEqual(O.map(r => [r.id, r.subs]), [["g", ["Physics", "Biology"]], ["p", ["Physics"]]]);
  assert.equal(O.find(r => r.id === "p").ars, true, "a Review Pack turns on ARS + SRA by default");
  assert.deepEqual(L.offer(set, "chk", ["Physics"]), [], "no Checkpoint prices: nothing offered");
});
test("a resource request's state", () => {
  const r = { id: "r1", items: [{ res: "p", sub: "Physics", st: "" }, { res: "g", sub: "Maths", st: "" }] };
  assert.equal(L.rreqState(r, []), "new");
  assert.equal(L.rreqState(r, [{ type: "quote", rreq: "r1" }]), "quoted");
  assert.equal(L.rreqState(r, [{ type: "receipt", rreq: "r1" }]), "paid");
  assert.equal(L.rreqState(Object.assign({}, r, { items: [{ st: "ready" }, { st: "na" }] }), [{ type: "receipt", rreq: "r1" }]), "ready");
  assert.equal(L.rreqState(Object.assign({}, r, { out: "delivered" }), []), "delivered");
  assert.equal(L.rreqState({ id: "x", st: "link", exp: 1 }, []), "exp");
});
test("cards: who sees each", () => {
  const set = { lessons: [{ t: "A", x: "a", who: "all" }, { t: "B", x: "b", who: "lhq" }, { t: "C", x: "c", who: "trk" }] };
  assert.deepEqual(L.lessons(set, true).map(c => c.t), ["A", "C"]); assert.deepEqual(L.lessons(set, false).map(c => c.t), ["A", "B"]);
  assert.equal(L.lessons({}, true).length, 6, "LHQ's six cards by default");
});

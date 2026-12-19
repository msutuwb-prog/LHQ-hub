/* Terms in the Hub (Mockup 78): sections are cleaned, versions compare by section, families see only their sections. */
import test from "node:test";
import assert from "node:assert/strict";
import { clean, changes } from "../netlify/lib/hub/terms.mjs";
globalThis.window = globalThis;
globalThis.document = { addEventListener() {} };
await import("../site/terms.js");
const T = globalThis.TERMS;

test("a section keeps only known programmes, audiences and moments", () => {
  const s = clean({ id: "a", t: " Fees ", x: "Pay on time", p: ["t2t", "nope", "t2t"], w: ["parent", "admin"], c: ["absence", "x"] }, 0);
  assert.deepEqual(s, { id: "a", t: "Fees", x: "Pay on time", p: ["t2t"], w: ["parent"], c: ["absence"] });
  assert.ok(clean({}, 3).id.startsWith("s"), "a new section gets an id");
});

test("changes between versions: added, changed and removed, by title", () => {
  const a = [clean({ id: "1", t: "Fees", x: "A", w: ["parent"] }, 0), clean({ id: "2", t: "Old", x: "B", w: ["parent"] }, 1)];
  const b = [clean({ id: "1", t: "Fees", x: "A2", w: ["parent"] }, 0), clean({ id: "3", t: "New", x: "C", w: ["parent"] }, 1)];
  assert.deepEqual(changes(a, b), [{ k: "chg", t: "Fees" }, { k: "new", t: "New" }, { k: "gone", t: "Old" }]);
  assert.deepEqual(changes(a, a), [], "no change, nothing to publish");
  assert.deepEqual(T.changes(a, b), changes(a, b), "the page shows the same changes the server records");
});

test("families see their role's sections, general ones and their programme's note", () => {
  const S = T.DEF;
  const par = T.forRole(S, "parent", ["t2t"]).map(s => s.id), stu = T.forRole(S, "student", ["t2t"]).map(s => s.id);
  assert.ok(par.includes("fees") && par.includes("n_t2t") && !par.includes("n_mara"));
  assert.ok(!stu.includes("fees") && !stu.includes("stop"), "money sections stay with parents");
  assert.ok(stu.includes("ask") && stu.includes("lhqstop"));
  assert.ok(T.forRole(S, "parent", []).some(s => s.id === "n_mara"), "no programme known: every note shows");
});

test("text: bold and lists, nothing else gets through", () => {
  assert.equal(T.md("**Late.** Pay\n- one\n- <b>two</b>"), "<p><b>Late.</b> Pay</p><ul><li>one</li><li>&lt;b&gt;two&lt;/b&gt;</li></ul>");
});

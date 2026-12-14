/* Mockup 50 (D1): a fixed menu per role, two roles combined, the + actions, pages refused for a role */
import test from "node:test";
import assert from "node:assert/strict";
await import("../site/menus.js");
const M = globalThis.MENUS;
const A = (perms, extra) => Object.assign({ role: "admin", perms }, extra || {});
test("each role's bar", () => {
  assert.deepEqual(M.menuFor(A(["quotes", "cards", "students", "tutors", "msgs", "classes"]), {}).bar, ["students", "docs", "calendar"]);
  assert.deepEqual(M.menuFor(A(["tcoord", "cards", "students", "tutors", "classes"]), {}).bar, ["tc", "students", "calendar"], "the TC's defaults don't make them admin");
  assert.deepEqual(M.menuFor(A(["bdo", "ann"]), {}).bar, ["enq", "partners", "strk"]);
  assert.deepEqual(M.menuFor(A(["content"]), {}).bar, ["content", "syl", "tutors"]);
  assert.equal(M.menuFor({ role: "director" }, {}), null, "the Director's menu is unchanged");
});
test("two roles: both main pages; staff who teach keep Teaching", () => {
  assert.deepEqual(M.menuFor(A(["tcoord", "lsc"]), {}).bar, ["tc", "lsc", "students"]);
  const b = M.menuFor(A(["acct", "receipts", "money"], { tutor: true }), {}); assert.deepEqual(b.bar, ["business", "docs"]); assert.equal(b.teach, true);
  assert.deepEqual(M.plusFor(A(["tcoord", "lsc"]), {}).slice(0, 5), ["obs", "concern", "plan", "cls", "checkin"]);
});
test("the Director's changes, and pages refused", () => {
  const set = { menus: { bdo: { bar: ["enq", "strk", "schools"], off: ["reports"], plus: ["enq", "link"] } } };
  const m = M.menuFor(A(["bdo"]), set); assert.deepEqual(m.bar, ["enq", "strk", "schools"]); assert.ok(!m.more.includes("reports"));
  assert.deepEqual(M.plusFor(A(["bdo"]), set), ["enq", "link"]);
  assert.equal(M.pageOff(A(["bdo"]), {}, "docs"), true); assert.equal(M.pageOff(A(["bdo"]), {}, "students"), true);
  assert.equal(M.pageOff(A(["quotes"]), {}, "docs"), false); assert.equal(M.pageOff({ role: "director" }, {}, "docs"), false);
});

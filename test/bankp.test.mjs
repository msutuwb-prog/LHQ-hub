/* Reading a bank statement (bankp.js): an invented NBM-style page, laid out the way pdf.js gives it */
import test from "node:test";
import assert from "node:assert/strict";
await import("../site/bankp.js");
const B = globalThis.BANKP;
let y = 5000; const L = [];
const line = (...cells) => { const xs = [158, 710, 1262, 1814, 2366, 2918]; cells.forEach((s, i) => L.push({ s, x: xs[i], y })); y -= 80; };
const note = s => { L.push({ s, x: 710, y }); y -= 60; };
line("01 JUN 25", "E-Credit", "FT1\\BNK", "01 JUN 25", "300,000.00", "310,000.00"); note("JOHN BANDA/FEES FOR MARY BANDA");
line("02 JUN 25", "Account Transfer Charge", "FT2\\BNK", "02 JUN 25", "-815.50", "309,184.50"); L.push({ s: "s", x: 710, y: y + 26 }); note("Tutor pay peter*+265999");
line("02 JUN 25", "Funds Transfer by Mo626", "FT2\\BNK", "02 JUN 25", "-100,000.00", "209,184.50"); note("Tutor pay peter*+265999");
line("03 JUN 25", "Funds Transfer by Mo626", "FT3\\BNK", "03 JUN 25", "-50,000.00", "159,184.50"); note("Mouse.*LEARNHQ TUTO");
line("03 JUN 25", "Funds Transfer by Mo626", "FT3\\BNK", "03 JUN 25", "50,000.00", "209,184.50"); note("Mouse.*LEARNHQ TUTO");
line("04 JUN 25", "Funds Transfer by Mo626", "FT4\\BNK", "04 JUN 25", "120,000.00", "329,184.50"); note("George Tuition.*KALUBA GEORGE*+2659");
line("05 JUN 25", "Funds Transfer by Mo626", "FT5\\BNK", "05 JUN 25", "-30,000.00", "299,184.50"); note("Kate*0981064688");
L.push({ s: "Balance at Period End", x: 158, y }, { s: "299,184.50", x: 2918, y });

test("reads every line and checks the balances", () => {
  const P = B.parse([L]);
  assert.equal(P.tx.length, 7); assert.deepEqual(P.breaks, []); assert.equal(P.open, 10000); assert.equal(P.close, 299184.5); assert.ok(P.endOk);
  assert.equal(P.tx[1].ty, "Account Transfer Charges"); assert.equal(P.tx[3].n, "Mouse");
});
test("drops reversals, adds up charges, sorts by rules, remembers payers", () => {
  const P = B.parse([L]), R = B.prepare(P, { payers: { "kaluba george": "George Kaluba" } }, { names: [] });
  assert.equal(R.stats.rev, 2); assert.equal(R.stats.chgN, 1);
  const by = n => R.rows.find(r => r.n.startsWith(n));
  assert.equal(by("Tutor pay").cat, "Tutor pay"); assert.equal(by("Tutor pay").who, "Peter");
  assert.equal(by("JOHN BANDA").stu, "Mary Banda"); assert.ok(by("JOHN BANDA").ok);
  assert.equal(by("George").stu, "George Kaluba"); assert.equal(by("George").how, "payer");
  assert.ok(!by("Kate").ok); assert.equal(R.rows.find(r => r.ty === "Bank charges").amt, -815.5);
});
test("a statement already read in is skipped", () => {
  const P = B.parse([L]), R1 = B.prepare(P, null, {}), R2 = B.prepare(P, null, { imported: new Set(R1.rows.map(r => r.id)) });
  assert.equal(R2.rows.filter(r => r.dup).length, R1.rows.length);
});
test("a missing line breaks the balance chain", () => {
  const cut = L.filter(i => !(i.y <= 4760 && i.y > 4600)), P = B.parse([cut]);
  assert.ok(P.breaks.length > 0);
});
test("tutor pay already confirmed as a payslip is skipped", () => {
  const P = B.parse([L]), R = B.prepare(P, null, { slips: [{ id: "peter mvula|2025-06", name: "peter mvula", ym: "2025-06", amount: 100000 }] });
  const r = R.rows.find(x => x.n.startsWith("Tutor pay")); assert.equal(r.match, "pay:peter mvula|2025-06"); assert.ok(r.ok);
});

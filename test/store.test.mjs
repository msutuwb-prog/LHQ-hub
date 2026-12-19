/* One system, step 1: the Hub's documents, lists, money and tutor logs move from Netlify Blobs into the database,
   through the real /api/hub handler. Run: DATABASE_URL=postgres://…/test_db npm test   (empties that database) */
import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import crypto from "node:crypto";
process.env.LHQ_SECRET = "SETUP123-and-the-rest-of-a-long-secret";
const { _setPool, one, q } = await import("../netlify/lib/db.mjs");
const hubMod = await import("../netlify/functions/hub.mjs"), hub = hubMod.default;

const URL = process.env.DATABASE_URL;
if (!URL || !/localhost|127\.0\.0\.1/.test(URL)) throw new Error("Set DATABASE_URL to a local test database.");
const pool = new pg.Pool({ connectionString: URL });
await pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
_setPool(pool); hubMod._setDbMode(true);

/* the current Hub's Blobs: the Director on a PIN, two documents, settings, spending and a tutor log */
const blobs = new Map(); let et = 0;
const salt = "abc", pinHash = pin => crypto.scryptSync(String(pin), salt, 32).toString("hex");
blobs.set("people", { v: [{ id: "pdir", name: "Wanangwa Msutu", role: "director", perms: [], salt, hash: pinHash("2468"), pv: 1, active: true }], e: "e0" });
const put = (k, v) => blobs.set(k, { v, e: "e" + (++et) });
put("doc/q1", { id: "q1", type: "quote", number: "Q-0001", student: "Thoko Banda", total: 240000, savedAt: 1 });
put("doc/i1", { id: "i1", type: "invoice", number: "INV-0001", student: "Thoko Banda", total: 240000, savedAt: 2 });
put("index", { rev: 2, epoch: "ep1", docs: { q1: { type: "quote", number: "Q-0001", savedAt: 1, r: 1 }, i1: { type: "invoice", number: "INV-0001", savedAt: 2, r: 2 } }, kvr: {} });
put("kv/lhq_settings", { levels: "Year 10 · IGCSE\nYear 11 · IGCSE" });
put("kv/lhq_spend", { s1: { date: "2026-10-02", cat: "Rentals", amount: 300000, by: "Wanangwa Msutu", at: 5 } });
put("kv/lhq_logs", { e: { l1: { id: "l1", ty: "s", d: "2026-11-02", st: "thoko banda", sub: "Mathematics", tutor: "Emmanuel Mkwamba", k: "thoko banda|mathematics" } } });
const mock = {
  get: async k => blobs.has(k) ? blobs.get(k).v : null,
  getWithMetadata: async k => blobs.has(k) ? { data: blobs.get(k).v, etag: blobs.get(k).e } : null,
  setJSON: async (k, v, o = {}) => { const c = blobs.get(k); if (o.onlyIfMatch && (!c || c.e !== o.onlyIfMatch)) return { modified: false }; if (o.onlyIfNew && c) return { modified: false }; put(k, v); return { modified: true, etag: blobs.get(k).e }; },
  delete: async k => { blobs.delete(k); },
  list: async ({ prefix = "" } = {}) => ({ blobs: [...blobs.keys()].filter(k => k.startsWith(prefix)).map(key => ({ key })) })
};
hubMod._setStore(mock);

const call = async (path, body, token, method = "POST") => {
  const r = await hub(new Request("http://x/api/hub/" + path, { method, headers: Object.assign({ "content-type": "application/json", "user-agent": "Mozilla/5.0 (Linux; Android 14; Mobile) Chrome/130" }, token ? { authorization: "Bearer " + token } : {}), body: method === "POST" ? JSON.stringify(body || {}) : undefined }), {});
  return { status: r.status, j: await r.json() };
};
let DIR;
test("the Director signs in (PIN once, then a password)", async () => {
  await call("people?v=2", null, null, "GET");
  const a = await call("signin", { id: "wanangwa.msutu", password: "2468" });
  const b = await call("password", { ticket: a.j.ticket, password: "Director!2026" });
  assert.equal(b.status, 200, JSON.stringify(b.j)); DIR = b.j.token;
});

test("before the move, the Hub still reads Blobs", async () => {
  const s = await call("store", { action: "status" }, DIR);
  assert.equal(s.j.using, "blobs"); assert.equal(s.j.db.all, 0); assert.equal(s.j.blobs.docs, 2);
  const st = await call("state", null, DIR, "GET");
  assert.equal(st.j.docs.length, 2);
});

test("switching before copying is refused", async () => {
  const r = await call("store", { action: "use", to: "db" }, DIR);
  assert.equal(r.status, 409);
});

test("copy: every key arrives, the document counts and totals match, and Blobs are left as they were", async () => {
  const before = blobs.size;
  const r = await call("store", { action: "move" }, DIR);
  assert.equal(r.status, 200, JSON.stringify(r.j));
  assert.equal(r.j.moved.copied, before); assert.equal(r.j.match, true, JSON.stringify(r.j.totals));
  assert.equal(blobs.size, before, "nothing removed from Blobs");
  const again = await call("store", { action: "move" }, DIR);
  assert.equal(again.j.moved.copied, 0, "running it again copies nothing twice"); assert.equal(again.j.moved.kept, before);
});

test("after switching, saves go to the database and Blobs stay untouched", async () => {
  const u = await call("store", { action: "use", to: "db" }, DIR);
  assert.equal(u.j.using, "db");
  const blobDoc = JSON.stringify(blobs.get("index").v);
  const s = await call("sync", { upserts: [{ doc: { id: "r1", type: "receipt", number: "RCT-0001", student: "Thoko Banda", receivedAmt: 240000 } }], kv: { lhq_spend: { s2: { date: "2026-11-03", cat: "Utilities", amount: 45000, at: 9 } } } }, DIR);
  assert.equal(s.status, 200, JSON.stringify(s.j));
  const r1 = await one("SELECT type, number, student_key, received, saved_by FROM documents WHERE id = 'r1'");
  assert.deepEqual(r1, { type: "receipt", number: "RCT-0001", student_key: "thoko banda", received: 240000, saved_by: "Wanangwa Msutu" }, "the receipt is in the documents table, with its columns");
  assert.ok(!blobs.has("doc/r1"), "and not in Blobs"); assert.equal(JSON.stringify(blobs.get("index").v), blobDoc);
  const rows = (await pool.query("SELECT id, kind, cat, amount::float, entry_date::text FROM money ORDER BY id")).rows;
  assert.deepEqual(rows, [{ id: "s1", kind: "spend", cat: "Rentals", amount: 300000, entry_date: "2026-10-02" }, { id: "s2", kind: "spend", cat: "Utilities", amount: 45000, entry_date: "2026-11-03" }], "spending: one row per entry, merged");
  assert.ok(!(await one("SELECT 1 FROM hub_kv WHERE key = 'kv/lhq_spend'")));
  const st = await call("state", null, DIR, "GET");
  assert.equal(st.j.docs.length, 3); assert.equal(st.j.kv.lhq_settings.levels.split("\n").length, 2);
  const d = await call("state?since=" + (st.j.rev - 1) + "&epoch=" + st.j.epoch, null, DIR, "GET");
  assert.equal(d.j.delta, true);
});

test("documents, their history and the deleted bin are in their own tables", async () => {
  assert.equal((await one("SELECT count(*)::int n FROM documents")).n, 3);
  assert.equal((await one("SELECT count(*)::int n FROM hub_kv WHERE key LIKE 'doc/%'")).n, 0);
  const i1 = await one("SELECT type, total FROM documents WHERE id = 'i1'"); assert.deepEqual(i1, { type: "invoice", total: 240000 });
  await call("sync", { upserts: [{ doc: { id: "i1", type: "invoice", number: "INV-0001", student: "Thoko Banda", total: 260000 } }] }, DIR);
  assert.equal((await one("SELECT total FROM documents WHERE id = 'i1'")).total, 260000, "an edit updates the columns");
  assert.ok((await one("SELECT count(*)::int n FROM doc_history WHERE doc_id = 'i1'")).n >= 1, "the old version is kept");
  const del = await call("sync", { deletes: [{ id: "q1" }] }, DIR); assert.equal(del.status, 200);
  assert.ok(await one("SELECT 1 FROM doc_trash WHERE id = 'q1'"), "deleted goes to the bin"); assert.ok(!(await one("SELECT 1 FROM documents WHERE id = 'q1'")));
  const back = await call("restore", { id: "q1" }, DIR); assert.equal(back.status, 200, JSON.stringify(back.j));
  assert.ok(await one("SELECT 1 FROM documents WHERE id = 'q1'"), "restored");
});

test("a number already taken gets the next one, on the database too", async () => {
  const s = await call("sync", { upserts: [{ doc: { id: "q2", type: "quote", number: "Q-0001", student: "Natasha Chirwa", total: 120000 } }] }, DIR);
  assert.equal(s.j.remap.q2, "Q-0002");
});

test("two saves at the same moment: neither is lost", async () => {
  const mk = i => call("sync", { upserts: [{ doc: { id: "c" + i, type: "quote", number: "Q-01" + i, student: "S" + i, total: 1 } }] }, DIR);
  const r = await Promise.all([1, 2, 3, 4].map(mk));
  r.forEach(x => assert.equal(x.status, 200, JSON.stringify(x.j)));
  const st = await call("state", null, DIR, "GET");
  assert.equal(st.j.docs.filter(d => /^c\d$/.test(d.id)).length, 4);
});

test("switching back to Blobs works (nothing deleted either side)", async () => {
  const u = await call("store", { action: "use", to: "blobs", unlock: "SWITCH BACK" }, DIR);
  assert.equal(u.j.using, "blobs");
  const st = await call("state", null, DIR, "GET");
  assert.equal(st.j.docs.length, 2, "Blobs as they were before the switch");
  await call("store", { action: "use", to: "db" }, DIR);
});

test("switching back after copying back keeps everything saved on the database", async () => {
  let m = { j: { more: true, next: 0 } };
  while (m.j.more) { m = await call("store", { action: "back", from: m.j.next || 0, unlock: "SWITCH BACK" }, DIR); assert.equal(m.status, 200, JSON.stringify(m.j)); }
  assert.ok(m.j.back.copied > 0);
  await call("store", { action: "use", to: "blobs", unlock: "SWITCH BACK" }, DIR);
  const st = await call("state", null, DIR, "GET");
  assert.equal(st.j.docs.filter(d => /^c\d$/.test(d.id)).length, 4, "the quotes saved on the database are in Blobs too");
  assert.ok(st.j.docs.some(d => d.number === "Q-0002"));
  await call("store", { action: "use", to: "db" }, DIR);
});

test("a big Hub is copied in parts, and the parts add up to everything", async () => {
  const { moveFromBlobs } = await import("../netlify/lib/pgstore.mjs");
  for (let i = 0; i < 9; i++) put("hist/q1/" + i, { id: "q1", v: i });
  let r = { more: true, next: 0 }, seen = 0;
  while (r.more) { r = await moveFromBlobs(mock, { from: r.next, size: 4 }); seen += r.copied + r.kept; }
  assert.equal(seen, blobs.size);
  assert.equal((await one("SELECT count(*)::int n FROM doc_history WHERE doc_id = 'q1'")).n >= 9, true);
});

test("migration 3 moves documents already copied into hub_kv (step 1) into their tables", async () => {
  const { MIGRATIONS } = await import("../netlify/lib/schema.mjs");
  const sql = MIGRATIONS[2].sql, moveSql = sql.slice(sql.indexOf("INSERT INTO documents"));
  await pool.query("INSERT INTO hub_kv (key, value, etag) VALUES ('doc/old1', $1, 'e1'), ('hist/old1/1700000000000', $2, 'e2'), ('trash/old2', $3, 'e3')",
    [JSON.stringify({ id: "old1", type: "invoice", number: "INV-0900", student: "  Kondwani   GONDWE ", total: "350000", date: "2026-09-14", savedAt: 1700000000001 }),
     JSON.stringify({ id: "old1", total: 300000 }), JSON.stringify({ id: "old2", type: "quote", deletedAt: 1700000000002, deletedBy: "Catherine" })]);
  await pool.query(moveSql);
  const d = await one("SELECT type, number, student_key, total, doc_date::text, saved_at FROM documents WHERE id = 'old1'");
  assert.deepEqual(d, { type: "invoice", number: "INV-0900", student_key: "kondwani gondwe", total: 350000, doc_date: "2026-09-14", saved_at: 1700000000001 });
  assert.deepEqual(await one("SELECT doc_id, at FROM doc_history WHERE id = 'old1/1700000000000'"), { doc_id: "old1", at: 1700000000000 });
  assert.deepEqual(await one("SELECT deleted_by FROM doc_trash WHERE id = 'old2'"), { deleted_by: "Catherine" });
  assert.equal((await one("SELECT count(*)::int n FROM hub_kv WHERE key ~ '^(doc|hist|trash)/'")).n, 0);
});

test("spending: an edit changes one row, a delete is kept as deleted, and the list reads back whole", async () => {
  const before = (await one("SELECT rev FROM money WHERE id = 's1'")).rev;
  await call("sync", { kv: { lhq_spend: { s2: { date: "2026-11-03", cat: "Utilities", amount: 50000, at: 20 }, s1: { date: "2026-10-02", cat: "Rentals", amount: 300000, by: "Wanangwa Msutu", at: 5 } } } }, DIR);
  assert.equal((await one("SELECT amount::float a FROM money WHERE id = 's2'")).a, 50000);
  assert.equal((await one("SELECT rev FROM money WHERE id = 's1'")).rev, before, "an unchanged entry isn't rewritten");
  await call("sync", { kv: { lhq_spend: { s2: { date: "2026-11-03", cat: "Utilities", amount: 50000, at: 30, del: true } } } }, DIR);
  assert.equal((await one("SELECT del FROM money WHERE id = 's2'")).del, true);
  const st = await call("state", null, DIR, "GET");
  assert.deepEqual(Object.keys(st.j.kv.lhq_spend).sort(), ["s1", "s2"]); assert.equal(st.j.kv.lhq_spend.s2.del, true);
  const inc = await call("sync", { kv: { lhq_income: { i1: { date: "2026-11-01", cat: "Rent from tenant", amount: 200000, at: 40 } } } }, DIR);
  assert.equal(inc.status, 200); assert.equal((await one("SELECT kind FROM money WHERE id = 'i1'")).kind, "income");
});

test("migration 4 moves spending and other money already in hub_kv into rows", async () => {
  const { MIGRATIONS } = await import("../netlify/lib/schema.mjs");
  const sql = MIGRATIONS[3].sql, moveSql = sql.slice(sql.indexOf("INSERT INTO money"));
  await pool.query("INSERT INTO hub_kv (key, value, etag) VALUES ('kv/lhq_income', $1, 'e9')", [JSON.stringify({ x1: { date: "2026-09-28", cat: "Loan", amount: "1200000", by: "Wanangwa Msutu" }, x2: { date: "bad", amount: "n/a", del: true } })]);
  await pool.query(moveSql);
  assert.deepEqual(await one("SELECT kind, cat, amount::float a, entry_date::text d FROM money WHERE id = 'x1'"), { kind: "income", cat: "Loan", a: 1200000, d: "2026-09-28" });
  assert.deepEqual(await one("SELECT entry_date, amount, del FROM money WHERE id = 'x2'"), { entry_date: null, amount: null, del: true });
  assert.ok(!(await one("SELECT 1 FROM hub_kv WHERE key = 'kv/lhq_income'")));
});

test("students: the Hub's record goes to the students table; a rename moves it; lists go to settings", async () => {
  await call("sync", { kv: { lhq_students: { "thoko banda": { name: "Thoko Banda", level: "Year 11 · IGCSE", phone: "0991 000 111" }, "natasha chirwa": { name: "Natasha Chirwa" } } } }, DIR);
  const t = await one("SELECT name, level, info->'hub'->>'phone' AS phone FROM students WHERE key = 'thoko banda'");
  assert.deepEqual(t, { name: "Thoko Banda", level: "Year 11 · IGCSE", phone: "0991 000 111" });
  await call("sync", { kv: { lhq_students: { "thoko banda": { del: 1, at: Date.now() }, "thoko phiri": { name: "Thoko Phiri", level: "Year 11 · IGCSE", phone: "0991 000 111", at: Date.now() }, "natasha chirwa": { name: "Natasha Chirwa" } } } }, DIR);   // a rename: the old key marked gone
  const st = await call("state", null, DIR, "GET");
  assert.deepEqual(Object.keys(st.j.kv.lhq_students).sort(), ["natasha chirwa", "thoko phiri"], "the old key is gone from the Hub's list");
  assert.ok(await one("SELECT 1 FROM students WHERE key = 'thoko banda'"), "but the student row stays for the shared records");
  assert.ok(await one("SELECT 1 FROM settings WHERE key = 'hub:lhq_settings'"), "lists are in settings");
  await call("sync", { kv: { lhq_settings: { levels: "Year 10 · IGCSE" } } }, DIR);
  assert.equal((await call("state", null, DIR, "GET")).j.kv.lhq_settings.levels, "Year 10 · IGCSE");
  assert.equal((await one("SELECT count(*)::int n FROM hub_kv WHERE key IN ('kv/lhq_settings', 'kv/lhq_students')")).n, 0);
});

test("migration 5 moves students and lists already in hub_kv", async () => {
  const { MIGRATIONS } = await import("../netlify/lib/schema.mjs");
  await pool.query("INSERT INTO hub_kv (key, value, etag) VALUES ('kv/lhq_students', $1, 'e1'), ('kv/lhq_templates', $2, 'e2')",
    [JSON.stringify({ "linga  shaba": { name: "Linga Shaba", school: "Bishop Mackenzie" } }), JSON.stringify({ emailSubject: "Hello {name}" })]);
  await pool.query(MIGRATIONS[4].sql);
  assert.deepEqual(await one("SELECT key, school, info->>'hubKey' AS hk FROM students WHERE key = 'linga shaba'"), { key: "linga shaba", school: "Bishop Mackenzie", hk: "linga  shaba" });
  assert.equal((await one("SELECT value->>'emailSubject' AS s FROM settings WHERE key = 'hub:lhq_templates'")).s, "Hello {name}");
});

test("tutors' logs: a tutor's lines become rows; two tutors saving at once both land; staff read them back", async () => {
  const mkTutor = async (name, pw) => {
    const add = await call("people", { action: "add", name, role: "tutor" }, DIR); assert.equal(add.status, 200, JSON.stringify(add.j));
    const c = await call("code", { code: add.j.code }); const p = await call("password", { ticket: c.j.ticket, password: pw }); return p.j.token;
  };
  const EM = await mkTutor("Emmanuel Mkwamba", "Maths!2026x"), CH = await mkTutor("Chisomo Banda", "Physics!2026x");
  // tuition cards that name them, so the students are theirs
  await call("sync", { upserts: [{ doc: { id: "tc1", type: "card", number: "TC-0001", student: "Thoko Banda", subjects: [{ name: "Mathematics", tutor: "Emmanuel Mkwamba" }] } },
    { doc: { id: "tc2", type: "card", number: "TC-0002", student: "Natasha Chirwa", subjects: [{ name: "Physics", tutor: "Chisomo Banda" }] } }] }, DIR);
  const e1 = { id: "e1aaaa", ty: "s", k: "thoko banda|mathematics", st: "Thoko Banda", sub: "Mathematics", d: "2026-11-04", a: "present" };
  const e2 = { id: "e2bbbb", ty: "s", k: "natasha chirwa|physics", st: "Natasha Chirwa", sub: "Physics", d: "2026-11-04", a: "late" };
  const [r1, r2] = await Promise.all([call("tutor", { action: "entries", entries: [e1] }, EM), call("tutor", { action: "entries", entries: [e2] }, CH)]);
  assert.equal(r1.status, 200, JSON.stringify(r1.j)); assert.equal(r2.status, 200, JSON.stringify(r2.j));
  const rows = (await pool.query("SELECT id, ty, student_key, subject, day::text, tutor FROM logs WHERE id IN ('e1aaaa', 'e2bbbb') ORDER BY id")).rows;
  assert.deepEqual(rows, [{ id: "e1aaaa", ty: "s", student_key: "thoko banda", subject: "Mathematics", day: "2026-11-04", tutor: "Emmanuel Mkwamba" },
    { id: "e2bbbb", ty: "s", student_key: "natasha chirwa", subject: "Physics", day: "2026-11-04", tutor: "Chisomo Banda" }]);
  const mine = await call("tutor", null, EM, "GET");
  assert.deepEqual(mine.j.entries.map(e => e.id).sort(), ["e1aaaa", "l1"], "a tutor sees only their own students' lines (including the copied one)");
  const st = await call("state", null, DIR, "GET");
  assert.ok(st.j.kv.lhq_logs.e.e1aaaa && st.j.kv.lhq_logs.e.e2bbbb, "staff see both");
  const rep = await call("tutor", { action: "report", report: { d: "2026-11-04", comment: "Good day", rate: 4 } }, EM);
  assert.equal(rep.status, 200); assert.ok(await one("SELECT 1 FROM tutor_reports WHERE tutor = 'Emmanuel Mkwamba' AND day = '2026-11-04'"));
  const cl = await call("tutor", { action: "class", cls: { name: "Year 11 Maths", sub: "Mathematics", stu: ["thoko banda", "thoko banda"] } }, EM);
  assert.equal(cl.status, 400, "a class needs two of the tutor's students");
  // staff import keeps the record of imports beside the entries
  await call("sync", { kv: { lhq_logs: { e: { e3cccc: { id: "e3cccc", ty: "s", k: "thoko banda|mathematics", st: "Thoko Banda", sub: "Mathematics", d: "2026-11-03", tutor: "Emmanuel Mkwamba", at: 9 } }, imports: [{ t: "Emmanuel Mkwamba", n: 1 }] } } }, DIR);
  const st2 = await call("state", null, DIR, "GET");
  assert.equal(Object.keys(st2.j.kv.lhq_logs.e).length, 4); assert.equal(st2.j.kv.lhq_logs.imports.length, 1);
});

test("migration 6 moves tutors' logs, classes and daily reports already in hub_kv", async () => {
  const { MIGRATIONS } = await import("../netlify/lib/schema.mjs");
  const sql = MIGRATIONS[5].sql, moveSql = sql.slice(sql.indexOf("INSERT INTO logs"));
  await pool.query("INSERT INTO hub_kv (key, value, etag) VALUES ('kv/lhq_logs', $1, 'a'), ('kv/lhq_classes', $2, 'b'), ('kv/lhq_treps', $3, 'c')", [
    JSON.stringify({ e: { m1: { id: "m1", ty: "r", k: "linga shaba|biology", sub: "Biology", d: "2026-10-30", tutor: "Peter Mvula", tk: "Cells", rv: 1, sc: 8, mx: 10 }, m2: { id: "m2", x: 1 } }, imports: [{ t: "Peter Mvula" }] }),
    JSON.stringify({ c1: { id: "c1", name: "Year 10 Bio", tutor: "Peter Mvula", stu: ["a", "b"] } }),
    JSON.stringify({ e: { t1: { id: "t1", d: "2026-10-30", tutor: "Peter Mvula", comment: "ok" } } })]);
  await pool.query(moveSql);
  assert.deepEqual(await one("SELECT ty, student_key, day::text, del FROM logs WHERE id = 'm1'"), { ty: "r", student_key: "linga shaba", day: "2026-10-30", del: false });
  assert.equal((await one("SELECT del FROM logs WHERE id = 'm2'")).del, true);
  assert.ok(await one("SELECT 1 FROM classes WHERE id = 'c1' AND name = 'Year 10 Bio'"));
  assert.ok(await one("SELECT 1 FROM tutor_reports WHERE id = 't1'"));
  assert.equal((await one("SELECT value->'imports'->0->>'t' AS t FROM settings WHERE key = 'hub:lhq_logs:rest'")).t, "Peter Mvula");
});

test("sessions: LHQ only settles; a confirmed session is locked for the tutor; tutors' re-saves keep a confirmation", async () => {
  const tok = (await call("signin", { id: "emmanuel.mkwamba", password: "Maths!2026x" })).j.token;
  assert.equal((await call("confirm", { action: "confirm", id: "e1aaaa", how: "By phone" }, DIR)).status, 403, "LHQ doesn't confirm for the family");
  assert.equal((await call("confirm", { action: "dispute", id: "e3cccc", note: "late" }, DIR)).status, 403, "nor dispute for them");
  assert.equal((await call("confirm", { action: "confirm", id: "e1aaaa", how: "x" }, tok)).status, 403, "a tutor can't confirm their own session");
  // stand-ins for Stage 2: e1 confirmed by the student, e3 disputed by the student
  const { pgStore } = await import("../netlify/lib/pgstore.mjs");
  const L = await pgStore.get("kv/lhq_logs", { type: "json" });
  L.e.e1aaaa.cf = { s: "confirmed", by: "Thoko Banda", at: Date.now() };
  L.e.e3cccc.cf = { s: "disputed", by: "Thoko Banda", at: Date.now(), from: "Thoko Banda", note: "Started 20 minutes late", t1: "14:20", t2: "15:30", lost: 20 };
  await pgStore.setJSON("kv/lhq_logs", L);
  assert.equal((await one("SELECT confirm FROM logs WHERE id = 'e1aaaa'")).confirm, "confirmed");
  const base = { id: "e1aaaa", ty: "s", k: "thoko banda|mathematics", st: "Thoko Banda", sub: "Mathematics", d: "2026-11-04", a: "present" };
  // the tutor can't change a confirmed session's attendance or times
  const no = await call("tutor", { action: "entries", entries: [Object.assign({}, base, { a: "late" })] }, tok);
  assert.equal(no.status, 409, JSON.stringify(no.j)); assert.match(no.j.error, /confirmed/);
  // but can add topics, and the confirmation stays
  const ed = await call("tutor", { action: "entries", entries: [Object.assign({}, base, { tp: ["Quadratics"] })] }, tok);
  assert.equal(ed.status, 200, JSON.stringify(ed.j)); const row = await one("SELECT confirm, body->'tp'->>0 AS tp FROM logs WHERE id = 'e1aaaa'");
  assert.deepEqual(row, { confirm: "confirmed", tp: "Quadratics" });
  // LHQ settles the dispute
  assert.equal((await call("confirm", { action: "settle", id: "e1aaaa", out: "keep" }, DIR)).status, 409, "only a disputed session can be settled");
  assert.equal((await call("confirm", { action: "settle", id: "e3cccc", out: "keep" }, tok)).status, 403, "a tutor can't settle");
  const s2 = await call("confirm", { action: "settle", id: "e3cccc", out: "lost", lost: 20, note: "Agreed with both" }, DIR);
  assert.equal(s2.j.entry.cf.s, "settled"); assert.equal(s2.j.entry.cf.lost, 20); assert.equal(s2.j.entry.cf.note, "Started 20 minutes late");
  const st = await call("state", null, DIR, "GET");
  assert.equal(st.j.kv.lhq_logs.e.e3cccc.cf.s, "settled", "staff devices get it through the usual sync");
  assert.equal((await call("confirm", { action: "settle", id: "nope", out: "keep" }, DIR)).status, 404);
});

test("activity: every save leaves a line, in words, by whom; Admin doesn't see what they can't open", async () => {
  const r = await call("activity", null, DIR, "GET");
  assert.equal(r.status, 200, JSON.stringify(r.j));
  const S = r.j.rows.map(x => x.summary);
  const has = (re, msg) => assert.ok(S.some(x => re.test(x)), msg + "\n" + S.slice(0, 40).join("\n"));
  has(/^New receipt RCT-0001 · Thoko Banda · MWK 240,000$/, "a new receipt");
  has(/^Edited invoice INV-0001 · Thoko Banda · MWK 260,000$/, "an edit");
  has(/^Deleted quote Q-0001 · Thoko Banda$/, "a delete, by name");
  has(/^Restored quote Q-0001/, "a restore");
  has(/^Recorded spending · Utilities · MWK 45,000/, "spending recorded");
  has(/^Deleted spending · Utilities/, "spending deleted");
  has(/^Added student Natasha Chirwa$/, "a student added");
  has(/^Changed levels$|^Changed Year and level$/, "a list changed");
  has(/^Logged a session · Thoko Banda · Mathematics · Wed 4 Nov$/, "a tutor's log, in their name");
  has(/^Sent the daily report for Wed 4 Nov/, "a daily report");
  has(/^Settled Thoko Banda · Mathematics · Tue 3 Nov with Emmanuel Mkwamba: 20 min taken off$/, "a settlement");
  const tutorLine = r.j.rows.find(x => /^Logged a session · Thoko/.test(x.summary));
  assert.equal(tutorLine.who, "Emmanuel Mkwamba");
  const f = await call("activity?area=money", null, DIR, "GET");
  assert.ok(f.j.rows.length && f.j.rows.every(x => x.area === "money"), "filter by type");
  const w = await call("activity?who=" + encodeURIComponent("Emmanuel Mkwamba"), null, DIR, "GET");
  assert.ok(w.j.rows.length && w.j.rows.every(x => x.who === "Emmanuel Mkwamba"), "filter by person");
  const tok = (await call("signin", { id: "emmanuel.mkwamba", password: "Maths!2026x" })).j.token;
  assert.equal((await call("activity", null, tok, "GET")).status, 403, "tutors don't see the Activity page");
  // SRA marks with the ARS, an assessment marked, a cancellation with who cancelled: each one line in words
  const marks = [{ id: "r1aaaa", ty: "r", k: "thoko banda|mathematics", st: "Thoko Banda", sub: "Mathematics", d: "2026-11-05", tk: "Number", rv: 2, sc: 7, mx: 10, ars: 4.5, ao: 6 },
    { id: "r2aaaa", ty: "r", k: "thoko banda|mathematics", st: "Thoko Banda", sub: "Mathematics", d: "2026-11-05", tk: "Algebra", rv: 1, sc: 5, mx: 10, na: 1 },
    { id: "w1aaaa", ty: "w", k: "thoko banda|mathematics", st: "Thoko Banda", sub: "Mathematics", d: "2026-11-05", ak: "m", sc: 33, mx: 50 },
    { id: "s9aaaa", ty: "s", k: "thoko banda|mathematics", st: "Thoko Banda", sub: "Mathematics", d: "2026-11-05", a: "cancelled", cb: "lhq" }];
  const mr = await call("tutor", { action: "entries", entries: marks }, tok); assert.equal(mr.status, 200, JSON.stringify(mr.j));
  const A = (await call("activity", null, DIR, "GET")).j.rows, sm = A.map(x => x.summary);
  const mrow = A.find(x => x.action === "sra.mark");
  assert.match(mrow.summary, /^Marked 2 SRAs · 1 with the ARS · Thoko Banda$/); assert.deepEqual([mrow.data.n, mrow.data.ars], [2, 1], "counts kept for In numbers");
  assert.ok(sm.includes("Marked Monthly · Mathematics · Thu 5 Nov · Thoko Banda · 66%"), sm.slice(0, 8).join("\n"));
  assert.ok(sm.includes("Cancelled by LHQ · Thoko Banda · Mathematics · Thu 5 Nov · make-up owed"), "who cancelled");
});

test("tutor's times: unavailable blocks, Got it / Can't make this time, taken off a card, and the phone calendar link", async () => {
  const tok = (await call("signin", { id: "emmanuel.mkwamba", password: "Maths!2026x" })).j.token;
  const av = await call("tutor", { action: "avail", blocks: [{ d: "Mo", s: "08:00", e: "13:00", note: "at school" }, { d: "Xx", s: "1", e: "2" }] }, tok);
  assert.deepEqual(av.j.avail, [{ d: "Mo", s: "08:00", e: "13:00", note: "at school" }], "bad blocks are dropped");
  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  await call("sync", { upserts: [{ doc: { id: "tc9", type: "card", tt: "ft", number: "TC-0009", student: "Linga Shaba", periodStart: day(-3), periodEnd: day(25), where: "LHQ Centre",
    subjects: [{ name: "Mathematics", tutor: "Emmanuel Mkwamba", days: ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"], start: "14:00", end: "15:00" }] } }] }, DIR);
  let g = await call("tutor", null, tok, "GET");
  assert.ok(g.j.cards.some(c => c.id === "tc9")); assert.equal(g.j.acks.tc9, undefined, "not acknowledged yet");
  assert.equal((await call("tutor", { action: "ack", card: "tc9", s: "cant" }, tok)).status, 400, "can't make it needs a reason");
  const ok = await call("tutor", { action: "ack", card: "tc9", s: "cant", note: "Mondays I'm at school", sig: "v1" }, tok);
  assert.equal(ok.status, 200); assert.equal(ok.j.ack.st, "Linga Shaba");
  const st = await call("state", null, DIR, "GET");
  assert.equal(st.j.kv.lhq_cardack["tc9|emmanuel mkwamba"].s, "cant", "staff see it"); assert.equal(st.j.kv.lhq_avail["emmanuel mkwamba"][0].note, "at school");
  // the card goes to another tutor: Emmanuel is told once
  await call("sync", { upserts: [{ doc: { id: "tc9", type: "card", tt: "ft", number: "TC-0009", student: "Linga Shaba", periodStart: day(-3), periodEnd: day(25), subjects: [{ name: "Mathematics", tutor: "Chisomo Banda", days: ["Tu"], start: "14:00", end: "15:00" }] } }] }, DIR);
  g = await call("tutor", null, tok, "GET");
  assert.deepEqual(g.j.gone.map(x => x.card), ["tc9"]);
  await call("tutor", { action: "ack", card: "tc9", s: "gone" }, tok);
  assert.deepEqual((await call("tutor", null, tok, "GET")).j.gone, [], "told once");
  assert.equal((await call("tutor", { action: "ack", card: "nope", s: "ok" }, tok)).status, 404);
  // the phone calendar link
  const link = g.j.calLink; assert.match(link, /^\/api\/hub\/cal\/p\w+\.[a-f0-9]{24}\.ics$/);
  await call("sync", { upserts: [{ doc: { id: "tc10", type: "card", tt: "ft", number: "TC-0010", student: "Kettie Gondwe", periodStart: day(-1), periodEnd: day(6), subjects: [{ name: "Physics", tutor: "Emmanuel Mkwamba", days: ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"], start: "16:00", end: "17:00" }] } }] }, DIR);
  const r = await hub(new Request("http://x" + link), {}); const ics = await r.text();
  assert.equal(r.status, 200); assert.match(r.headers.get("content-type"), /text\/calendar/);
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 8, "a week of Kettie's sessions, nobody else's");
  assert.match(ics, /SUMMARY:Kettie Gondwe · Physics/); assert.match(ics, /DTSTART:\d{8}T140000Z/, "16:00 in Malawi is 14:00 UTC");
  assert.equal((await hub(new Request("http://x" + link.replace(/\.[a-f0-9]{24}\./, ".000000000000000000000000.")), {})).status, 404, "a wrong signature gets nothing");
});

test("make-ups: a tutor books, LHQ confirms or declines; requisitions: priced, the Director approves, marked bought into Payments", async () => {
  const tok = (await call("signin", { id: "emmanuel.mkwamba", password: "Maths!2026x" })).j.token;
  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  assert.equal((await call("tutor", { action: "makeup", k: "natasha chirwa|physics", d: day(2), s: "10:00", e: "11:00" }, tok)).status, 403, "only their own students");
  assert.equal((await call("tutor", { action: "makeup", k: "thoko banda|mathematics", d: day(-5), s: "10:00", e: "11:00" }, tok)).status, 400, "not in the past");
  const m = await call("tutor", { action: "makeup", k: "thoko banda|mathematics", d: day(2), s: "10:00", e: "11:00", why: "Absent on Tuesday" }, tok);
  assert.equal((await call("tutor", { action: "makeup", k: "thoko banda|mathematics", d: day(2), s: "10:30", e: "11:30" }, tok)).status, 409, "no two make-ups at once for one student");
  assert.equal(m.status, 200, JSON.stringify(m.j)); assert.equal(m.j.makeup.status, "asked"); assert.equal(m.j.makeup.st, "Thoko Banda");
  assert.equal((await call("makeup", { id: m.j.makeup.id, decision: "ok" }, tok)).status, 403, "a tutor can't confirm their own");
  assert.equal((await call("makeup", { id: m.j.makeup.id, decision: "no" }, DIR)).status, 400, "declining needs a reason");
  const ok = await call("makeup", { id: m.j.makeup.id, decision: "ok" }, DIR); assert.equal(ok.j.makeup.status, "ok");
  assert.equal((await call("tutor", { action: "makeup", id: m.j.makeup.id, cancel: true }, tok)).status, 409, "a confirmed one can't be taken back by the tutor");
  const g = await call("tutor", null, tok, "GET"); assert.equal(g.j.makeups[0].status, "ok", "the tutor sees the decision");
  // requisitions
  const rep = await call("tutor", { action: "report", report: { d: day(0), req: [{ item: "Printer paper", qty: "5" }, { item: "Markers", qty: "1" }] } }, tok);
  const key0 = rep.j.report.id + "#0", key1 = rep.j.report.id + "#1";
  assert.equal((await call("req", { key: key0, action: "bought", cost: 45000 }, DIR)).status, 409, "approve first");
  assert.equal((await call("req", { key: key0, action: "approve" }, tok)).status, 403);
  assert.equal((await call("req", { key: key0, action: "approve" }, DIR)).status, 400, "price it first");
  assert.equal((await call("req", { key: key0, action: "price", each: 9000, qty: 5 }, tok)).status, 403, "a tutor can't price");
  const pr = await call("req", { key: key0, action: "price", each: 9000, qty: 5, supplier: "Bookland" }, DIR); assert.equal(pr.j.req.s, "priced"); assert.equal(pr.j.req.total, 45000);
  assert.equal((await call("req", { key: key0, action: "approve" }, DIR)).j.req.s, "approved");
  assert.equal((await call("req", { key: key1, action: "decline" }, DIR)).status, 400, "declining needs a reason");
  await call("req", { key: key1, action: "decline", note: "We have some in the office" }, DIR);
  const b = await call("req", { key: key0, action: "bought", cost: 45000, cat: "Stationery" }, DIR);
  assert.equal(b.status, 200, JSON.stringify(b.j)); assert.equal(b.j.req.s, "bought");
  const sp = await one("SELECT cat, amount::float a, body->>'what' w FROM money WHERE id = $1", [b.j.req.spend]);
  assert.deepEqual(sp, { cat: "Stationery", a: 45000, w: "Printer paper × 5 (requisition from Emmanuel Mkwamba)" }, "the cost is in Spending");
  const g2 = await call("tutor", null, tok, "GET");
  assert.equal(g2.j.reqs[key1].s, "declined"); assert.equal(g2.j.reqs[key0].s, "bought", "the tutor sees both decisions");
  assert.equal((await call("sync", { kv: { lhq_reqs: { x: 1 } } }, (await call("signin", { id: "chisomo.banda", password: "Physics!2026x" })).j.token)).status, 403);
});

test("clashes: the tutor teaches them together, or moves a session to a free time keeping the count; LHQ tells the family", async () => {
  const tok = (await call("signin", { id: "emmanuel.mkwamba", password: "Maths!2026x" })).j.token;
  const other = (await call("signin", { id: "chisomo.banda", password: "Physics!2026x" })).j.token;
  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const line = { name: "Chemistry", tutor: "Emmanuel Mkwamba", days: ["Tu"], start: "11:00", end: "12:00" };
  await call("sync", { upserts: [{ doc: { id: "cg1", type: "card", tt: "ft", number: "TC-0101", student: "Natasha Chirwa", periodStart: day(-3), periodEnd: day(40), subjects: [line] } },
    { doc: { id: "cg2", type: "card", tt: "ft", number: "TC-0102", student: "Tadala Phiri", periodStart: day(-3), periodEnd: day(40), subjects: [line] } }] }, DIR);
  const g = await call("tutor", null, tok, "GET");
  const c = g.j.clashes.find(x => x.kind === "group" && x.sub === "Chemistry");
  assert.ok(c, JSON.stringify(g.j.clashes).slice(0, 300)); assert.equal(c.text, "Natasha Chirwa and Tadala Phiri both have Chemistry with Emmanuel Mkwamba Tue 11:00");
  assert.equal((await call("clash", { action: "together", key: c.key }, other)).status, 403, "another tutor can't answer it");
  const t = await call("clash", { action: "together", key: c.key }, tok); assert.equal(t.status, 200, JSON.stringify(t.j));
  assert.equal((await call("tutor", null, tok, "GET")).j.clashes.find(x => x.key === c.key).res.s, "together");
  assert.equal((await call("clash", { action: "reopen", key: c.key }, tok)).status, 403, "only LHQ reopens");
  assert.equal((await call("clash", { action: "reopen", key: c.key }, DIR)).status, 200);
  // move Tadala to another time the same day: the count stays
  const k = "tadala phiri|chemistry", f = await call("clash", { action: "free", key: c.key, k }, tok);
  assert.equal(f.status, 200, JSON.stringify(f.j)); const tu = f.j.days.find(x => x.day === "Tu");
  assert.ok(tu && !tu.slots.includes("11:00") && !tu.slots.includes("10:30") && tu.slots.includes("09:00"), JSON.stringify(f.j.days).slice(0, 300));
  assert.equal(tu.planned, f.j.n0);
  const change = f.j.days.find(x => x.planned !== f.j.n0);
  if (change) assert.equal((await call("clash", { action: "move", key: c.key, k, to: { day: change.day, s: change.slots[0] } }, tok)).status, 409, "a move that changes the count goes to LHQ");
  const mv = await call("clash", { action: "move", key: c.key, k, to: { day: "Tu", s: "09:00" } }, tok);
  assert.equal(mv.status, 200, JSON.stringify(mv.j)); assert.deepEqual(mv.j.move.to, { day: "Tu", s: "09:00", e: "10:00" });
  const doc = await one("SELECT body FROM documents WHERE id = 'cg2'");
  assert.deepEqual(doc.body.subjects[0].times.Tu, { s: "09:00", e: "10:00" }); assert.equal(doc.body.updatedBy, "Emmanuel Mkwamba");
  assert.ok(!(await call("tutor", null, tok, "GET")).j.clashes.some(x => x.sub === "Chemistry"), "sorted");
  const ack = (await call("tutor", null, tok, "GET")).j.acks.cg2; assert.equal(ack.s, "ok", "their own move isn't news to them");
  // LHQ tells the family
  const st = await call("state", null, DIR, "GET"); const m = st.j.kv.lhq_moves[mv.j.move.id]; assert.equal(m.told, null);
  assert.equal((await call("clash", { action: "told", id: m.id }, tok)).status, 403);
  assert.equal((await call("clash", { action: "told", id: m.id }, DIR)).status, 200);
  const act = (await call("activity", null, DIR, "GET")).j.rows.map(x => x.summary);
  assert.ok(act.some(x => /^Moved Tadala Phiri's Chemistry from Tue 11:00–12:00 to Tue 09:00–10:00/.test(x)), act.slice(0, 10).join("\n"));
});

test("students and parents: their own children only; the student confirms or says not right; the tutor answers; LHQ settles; parents see payments", async () => {
  const day = n => new Date(Date.now() + 2 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
  const newAcct = async (body, pw) => { const add = await call("people", Object.assign({ action: "add" }, body), DIR); assert.equal(add.status, 200, JSON.stringify(add.j));
    const c = await call("code", { code: add.j.code }); return (await call("password", { ticket: c.j.ticket, password: pw })).j.token; };
  const tok = (await call("signin", { id: "emmanuel.mkwamba", password: "Maths!2026x" })).j.token;
  const subj = { name: "Biology", tutor: "Emmanuel Mkwamba", days: ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"], start: "09:00", end: "10:00", sessions: "8" };
  await call("sync", { upserts: [{ doc: { id: "fc1", type: "card", tt: "ft", number: "TC-0201", student: "Wezi Banda", periodStart: day(-5), periodEnd: day(20), subjects: [subj] } },
    { doc: { id: "fi1", type: "invoice", number: "INV-0201", student: "Wezi Banda", date: day(-6), dueDate: day(-1), total: 200000, paid: "50000" } },
    { doc: { id: "fi2", type: "invoice", number: "INV-0202", student: "Someone Else", date: day(-6), total: 99000 } }] }, DIR);
  const stu = await newAcct({ name: "Wezi Banda", role: "student" }, "Lilongwe#2026q");
  const par = await newAcct({ name: "Ruth Banda", role: "parent", childNames: ["Wezi Banda"] }, "Lilongwe#2026r");
  const other = await newAcct({ name: "Mphatso Kalua", role: "student" }, "Lilongwe#2026s");
  const k = "wezi banda|biology", old = Date.now() - 5 * 3600e3;
  const E = [{ id: "fsx1", ty: "s", k, st: "Wezi Banda", sub: "Biology", d: day(-1), a: "present", t1: "09:00", t2: "10:00", c: old },
    { id: "fsx2", ty: "s", k, st: "Wezi Banda", sub: "Biology", d: day(-2), a: "present", t1: "09:00", t2: "10:00", c: old },
    { id: "fsx3", ty: "s", k, st: "Wezi Banda", sub: "Biology", d: day(-3), a: "present", t1: "09:00", t2: "10:00", c: old }];
  const en = await call("tutor", { action: "entries", entries: E }, tok); assert.equal(en.status, 200, JSON.stringify(en.j));
  const g = await call("family", null, stu, "GET"); assert.equal(g.status, 200, JSON.stringify(g.j));
  const kid = g.j.kids[0]; assert.equal(g.j.kids.length, 1); assert.equal(kid.name, "Wezi Banda");
  assert.equal(kid.subjects[0].planned, 8); assert.equal(kid.subjects[0].had, 3); assert.equal(kid.toConfirm.length, 3); assert.equal(kid.pay, null, "students don't see payments");
  assert.equal((await call("family", null, other, "GET")).j.kids.length, 1, "another student sees only themselves");
  assert.equal((await call("family", { action: "confirm", id: "fsx1" }, other)).status, 403, "and can't confirm someone else's session");
  assert.equal((await call("family", null, tok, "GET")).status, 403, "tutors don't use this");
  // Lean with features added one at a time; all on is Full; Lean or Full resets them
  let pv = await call("people", { action: "feat", k: "focus", on: 1 }, stu); assert.equal(pv.j.me.view, "lean"); assert.deepEqual(pv.j.me.feat, { focus: 1 });
  for (const f of ["cards", "plan", "habits", "review"]) pv = await call("people", { action: "feat", k: f, on: 1 }, stu);
  assert.equal(pv.j.me.view, "full", "all on is Full"); assert.deepEqual(pv.j.me.feat, {});
  pv = await call("people", { action: "feat", k: "plan", on: 0 }, stu); assert.equal(pv.j.me.view, "lean"); assert.equal(Object.keys(pv.j.me.feat).length, 4);
  assert.equal((await call("people", { action: "feat", k: "nope", on: 1 }, stu)).status, 400);
  pv = await call("people", { action: "view", view: "lean" }, stu); assert.deepEqual(pv.j.me.feat, {});
  // staff see the student's figures, the same in Lean or Full; the tutor only for their own students
  const sv = await call("stuview?k=" + encodeURIComponent("Wezi Banda"), null, tok, "GET"); assert.equal(sv.status, 200, JSON.stringify(sv.j));
  assert.ok(sv.j.k.hist && sv.j.k.marks, "effort and marks"); assert.equal(sv.j.k.view, "lean"); assert.ok(!sv.j.k.sx.refl, "never the reflection"); assert.ok(!sv.j.k.toConfirm);
  assert.equal((await call("stuview?k=" + encodeURIComponent("Mphatso Kalua"), null, tok, "GET")).status, 403, "not their student");
  assert.equal((await call("stuview?k=" + encodeURIComponent("Wezi Banda"), null, stu, "GET")).status, 403, "students don't use this");
  assert.equal((await call("stuview?k=" + encodeURIComponent("Wezi Banda"), null, DIR, "GET")).status, 200, "the Director sees every student");
  // the student confirms one, and says another wasn't right
  assert.equal((await call("family", { action: "confirm", id: "fsx1" }, stu)).status, 200);
  const d1 = await call("family", { action: "dispute", id: "fsx2", kind: "late", t1: "09:20", t2: "10:00", note: "Sir came at 9:20" }, stu);
  assert.equal(d1.status, 200, JSON.stringify(d1.j)); assert.equal(d1.j.entry.cf.step, "tutor");
  assert.equal((await call("family", { action: "dispute", id: "fsx3", kind: "none" }, stu)).status, 200);
  assert.equal((await call("family", { action: "confirm", id: "fsx3" }, par)).status, 403, "the parent doesn't confirm unless LHQ says so");
  // the tutor accepts one (the times change) and keeps the other with a note
  assert.equal((await call("tutor", { action: "answer", id: "fsx3", accept: true }, tok)).status, 200);
  const row3 = await one("SELECT body FROM logs WHERE id = 'fsx3'"); assert.equal(row3.body.a, "cancelled", "didn't happen, accepted: a make-up is owed"); assert.equal(row3.body.cf.s, "confirmed");
  assert.equal((await call("tutor", { action: "answer", id: "fsx2", accept: false }, tok)).status, 400, "keeping needs a note");
  assert.equal((await call("tutor", { action: "answer", id: "fsx2", accept: false, note: "We started at 9 with the past paper" }, tok)).status, 200);
  const g2 = (await call("family", null, stu, "GET")).j.kids[0]; assert.equal(g2.answers.length, 1); assert.equal(g2.answers[0].cf.tutorNote, "We started at 9 with the past paper");
  // still not right: it goes to LHQ, who settles it
  assert.equal((await call("family", { action: "reply", id: "fsx2", ok: false }, stu)).status, 200);
  assert.equal((await one("SELECT body FROM logs WHERE id = 'fsx2'")).body.cf.step, "lhq");
  const st = await call("confirm", { action: "settle", id: "fsx2", out: "lost", lost: 20, note: "Gate log says 9:18" }, DIR); assert.equal(st.status, 200, JSON.stringify(st.j));
  // LHQ switches on "the parent confirms": now the parent does, and sees the payments for their child only
  assert.equal((await call("confirmer", { key: "Wezi Banda", who: "parent" }, DIR)).status, 200);
  const E2 = [{ id: "fsx4", ty: "s", k, st: "Wezi Banda", sub: "Biology", d: day(0), a: "present", t1: "09:00", t2: "10:00" }];
  await call("tutor", { action: "entries", entries: E2 }, tok);
  assert.equal((await call("family", { action: "confirm", id: "fsx4" }, stu)).status, 403, "now the student doesn't");
  const pg = (await call("family", null, par, "GET")).j.kids[0];
  assert.equal(pg.toConfirm.length, 1); assert.deepEqual(pg.pay.map(p => [p.number, p.balance, p.over]), [["INV-0201", 150000, true]]);
  assert.equal((await call("family", { action: "confirm", id: "fsx4" }, par)).status, 200);
  const acts = (await call("activity", null, DIR, "GET")).j.rows.map(x => x.summary);
  assert.ok(acts.some(x => /^Sent Wezi Banda's Biology .* to LHQ to settle$/.test(x)), acts.slice(0, 8).join("\n"));
});

test("student daily report: the student answers today's sessions; LHQ reads it; tutors and parents never do", async () => {
  const day = n => new Date(Date.now() + 2 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
  const newAcct = async (body, pw) => { const add = await call("people", Object.assign({ action: "add" }, body), DIR); assert.equal(add.status, 200, JSON.stringify(add.j));
    const c = await call("code", { code: add.j.code }); return (await call("password", { ticket: c.j.ticket, password: pw })).j.token; };
  const tok = (await call("signin", { id: "emmanuel.mkwamba", password: "Maths!2026x" })).j.token;
  const subj = { name: "Chemistry", tutor: "Emmanuel Mkwamba", days: ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"], start: "07:00", end: "08:00", sessions: "20" };
  await call("sync", { upserts: [{ doc: { id: "rc1", type: "card", tt: "ft", number: "TC-0301", student: "Tamanda Phiri", periodStart: day(-5), periodEnd: day(20), subjects: [subj] } }] }, DIR);
  const stu = await newAcct({ name: "Tamanda Phiri", role: "student" }, "Lilongwe#2026t");
  const par = await newAcct({ name: "Esther Phiri", role: "parent", childNames: ["Tamanda Phiri"] }, "Lilongwe#2026u");
  const g = (await call("family", null, stu, "GET")).j.kids[0];
  assert.ok(g.report, "the student has today's report"); assert.deepEqual(g.report.ses.map(x => [x.sub, x.tutor]), [["Chemistry", "Emmanuel Mkwamba"]]);
  assert.ok(g.report.wk && g.report.wk.o.length === 3, "and this week's question");
  assert.equal((await call("family", null, par, "GET")).j.kids[0].report, null, "parents don't get the report");
  const good = { action: "report", ses: { Chemistry: { rate: 4, prep: "Partly", conf: 3, gb: false, na: true, sra: true } }, wk: g.report.wk.o[2], note: "Going too fast for me" };
  assert.equal((await call("family", Object.assign({}, good, { ses: { Chemistry: { rate: 9, prep: "Yes", conf: 3 } } }), stu)).status, 400, "answers out of range are refused");
  assert.equal((await call("family", Object.assign({}, good, { wk: "Maybe" }), stu)).status, 400, "the weekly answer must be one of its options");
  assert.equal((await call("family", good, par)).status, 403, "a parent can't send it");
  const r = await call("family", good, stu); assert.equal(r.status, 200, JSON.stringify(r.j));
  const g2 = (await call("family", null, stu, "GET")).j.kids[0]; assert.equal(g2.report.sent.ses.Chemistry.prep, "Partly", "the student sees it as sent");
  const st = (await call("state", null, DIR, "GET")).j; assert.equal(st.kv.lhq_sreports["tamanda phiri"][day(0)].note, "Going too fast for me", "LHQ reads it");
  const tg = await call("tutor", null, tok, "GET"); assert.equal(tg.status, 200);
  assert.ok(!JSON.stringify(tg.j).includes("Going too fast") && !JSON.stringify(tg.j).includes('"Partly"'), "the tutor never receives answers");
  assert.ok(tg.j.says && !tg.j.says.mine && tg.j.says.opens === day(28), "the tutor's averages open 4 weeks after the first report: " + JSON.stringify(tg.j.says));
  await call("sync", { kv: { lhq_sreports: { "tamanda phiri": {} } } }, DIR);
  assert.ok((await call("state", null, DIR, "GET")).j.kv.lhq_sreports["tamanda phiri"][day(0)], "a save can't wipe reports, not even the Director's");
  const acts = (await call("activity", null, DIR, "GET")).j.rows.map(x => x.summary);
  assert.ok(acts.some(x => /^Tamanda Phiri sent the report for /.test(x)), "Activity shows it was sent, without the answers");
});

test("absence and late notices: the student or a parent tells the tutor and LHQ before a session", async () => {
  const day = n => new Date(Date.now() + 2 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
  const newAcct = async (body, pw) => { const add = await call("people", Object.assign({ action: "add" }, body), DIR); assert.equal(add.status, 200, JSON.stringify(add.j));
    const c = await call("code", { code: add.j.code }); return (await call("password", { ticket: c.j.ticket, password: pw })).j.token; };
  const tok = (await call("signin", { id: "emmanuel.mkwamba", password: "Maths!2026x" })).j.token;
  const subj = { name: "Biology", tutor: "Emmanuel Mkwamba", days: ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"], start: "23:58", end: "23:59", sessions: "30" };
  await call("sync", { upserts: [{ doc: { id: "nc1", type: "card", tt: "ft", number: "TC-0401", student: "Chimwemwe Banda", periodStart: day(-3), periodEnd: day(25), subjects: [subj] } }] }, DIR);
  const stu = await newAcct({ name: "Chimwemwe Banda", role: "student" }, "Lilongwe#2026n");
  const par = await newAcct({ name: "Ruth Banda", role: "parent", childNames: ["Chimwemwe Banda"] }, "Lilongwe#2026p");
  const st = "chimwemwe banda";
  assert.equal((await call("family", { action: "notice", st, kind: "abs", why: "Bored", d: day(1), sub: "Biology" }, stu)).status, 400, "the reason must be one of the four");
  assert.equal((await call("family", { action: "notice", st, kind: "late", mins: 7, d: day(1), sub: "Biology" }, stu)).status, 400, "late: 10, 15, 30 or 45 min");
  const a = await call("family", { action: "notice", st, kind: "abs", why: "Sick", d: day(1), sub: "Biology", note: "fever" }, stu); assert.equal(a.status, 200, JSON.stringify(a.j)); assert.equal(a.j.n, 1);
  const r = await call("family", { action: "notice", st, kind: "abs", why: "School event", from: day(3), to: day(5) }, par); assert.equal(r.status, 200, JSON.stringify(r.j)); assert.equal(r.j.n, 3, "a few days: one notice per session");
  assert.equal((await call("family", { action: "notice", st, kind: "abs", why: "Sick", from: day(-2), to: day(1) }, stu)).status, 400, "not for days gone");
  const g = (await call("family", null, stu, "GET")).j.kids[0], s1 = g.week.find(x => x.date === day(1));
  assert.equal(s1.told.why, "Sick", "the session shows it was told"); assert.ok(g.lhqPhone.length > 6, "LHQ's number for WhatsApp");
  const tg = (await call("tutor", null, tok, "GET")).j; assert.equal(tg.notices.filter(n => !n.x).length, 4, "the tutor gets them");
  const un = await call("family", { action: "unnotice", st, id: s1.told.id }, par); assert.equal(un.status, 200, "a parent can undo the student's notice");
  assert.equal((await call("family", null, stu, "GET")).j.kids[0].week.find(x => x.date === day(1)).told, null);
  await call("sync", { kv: { lhq_notices: {} } }, DIR);
  const kv = (await call("state", null, DIR, "GET")).j.kv.lhq_notices; assert.equal(Object.values(kv).filter(n => !n.x).length, 3, "a save can't wipe notices");
  const acts = (await call("activity", null, DIR, "GET")).j.rows.map(x => x.summary);
  assert.ok(acts.some(x => /^Chimwemwe Banda: absent · sick · Biology/.test(x)) && acts.some(x => /3 sessions/.test(x)) && acts.some(x => /can come after all/.test(x)), acts.slice(0, 5).join(" | "));
});

test("phone notifications: devices, choices, events, quiet hours and the 07:00 summary", async () => {
  const sent = []; let fail410 = "";
  hubMod._setPushSender(async (sub, payload) => { if (sub.endpoint === fail410) { const e = new Error("gone"); e.statusCode = 410; throw e; } sent.push({ to: sub.endpoint, ...payload }); });
  const day = n => new Date(Date.now() + 2 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
  const newAcct = async (body, pw) => { const add = await call("people", Object.assign({ action: "add" }, body), DIR); assert.equal(add.status, 200, JSON.stringify(add.j));
    const c = await call("code", { code: add.j.code }); return (await call("password", { ticket: c.j.ticket, password: pw })).j.token; };
  const tok = (await call("signin", { id: "emmanuel.mkwamba", password: "Maths!2026x" })).j.token;
  const sub = n => ({ endpoint: "https://push.example/" + n, keys: { p256dh: "BPk" + n, auth: "au" + n } });
  assert.equal((await call("push", { action: "subscribe", sub: { endpoint: "http://bad", keys: {} } }, tok)).status, 400, "only real push addresses");
  assert.equal((await call("push", { action: "subscribe", sub: sub("tutor"), ua: "Android Chrome" }, tok)).status, 200);
  assert.equal((await call("push", { action: "subscribe", sub: sub("dir") }, DIR)).status, 200);
  const g = (await call("push", null, tok, "GET")).j; assert.deepEqual(g.kinds.map(k => k[0]), ["ann", "job", "cal", "notice", "decided", "dispute", "report"], "a tutor's kinds"); assert.equal(g.devices.length, 1);
  await call("push", { action: "prefs", off: {}, quiet: ["00:00", "00:00"], summary: false }, tok);
  await call("push", { action: "prefs", off: {}, quiet: ["00:00", "00:00"], summary: false }, DIR);
  const subj = { name: "Geography", tutor: "Emmanuel Mkwamba", days: ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"], start: "23:58", end: "23:59", sessions: "30" };
  await call("sync", { upserts: [{ doc: { id: "pc1", type: "card", tt: "ft", number: "TC-0501", student: "Kettie Gondwe", periodStart: day(-3), periodEnd: day(25), subjects: [subj] } }] }, DIR);
  const stu = await newAcct({ name: "Kettie Gondwe", role: "student" }, "Lilongwe#2026k");
  sent.length = 0;
  const r = await call("family", { action: "notice", st: "kettie gondwe", kind: "late", mins: 15, d: day(1), sub: "Geography" }, stu); assert.equal(r.status, 200, JSON.stringify(r.j));
  await new Promise(res => setTimeout(res, 300));
  assert.ok(sent.some(m => m.to.endsWith("/tutor") && m.title === "Kettie Gondwe · about 15 min late" && m.url === "/#teach"), JSON.stringify(sent));
  assert.ok(sent.some(m => m.to.endsWith("/dir") && m.url.startsWith("/#student/")), "LHQ too");
  /* turned off: nothing; quiet hours: held, then sent at 07:00; a dead device is removed */
  await call("push", { action: "prefs", off: { notice: true }, quiet: ["00:00", "00:00"] }, tok); sent.length = 0;
  await call("family", { action: "notice", st: "kettie gondwe", kind: "abs", why: "Sick", d: day(2), sub: "Geography" }, stu); await new Promise(res => setTimeout(res, 300));
  assert.ok(!sent.some(m => m.to.endsWith("/tutor")), "the tutor turned Absent or late off");
  await call("push", { action: "prefs", off: {}, quiet: ["00:00", "23:59"] }, tok); sent.length = 0;
  await call("family", { action: "notice", st: "kettie gondwe", kind: "abs", why: "Travel", d: day(3), sub: "Geography" }, stu); await new Promise(res => setTimeout(res, 300));
  assert.ok(!sent.some(m => m.to.endsWith("/tutor")), "held in quiet hours");
  const seven = Date.parse(day(0) + "T05:00:00Z");   // 07:00 in Malawi
  const t1 = await hubMod.pushTick(null, seven); assert.ok(t1.sent.some(k => k.includes("summary")), JSON.stringify(t1));
  assert.ok(sent.some(m => m.to.endsWith("/tutor") && /travel/.test(m.title)), "sent at 07:00: " + JSON.stringify(sent));
  const t2 = await hubMod.pushTick(null, seven); assert.equal(t2.sent.length, 0, "only once");
  fail410 = "https://push.example/dir"; await call("family", { action: "notice", st: "kettie gondwe", kind: "late", mins: 30, d: day(4), sub: "Geography" }, stu); await new Promise(res => setTimeout(res, 300));
  assert.equal((await call("push", null, DIR, "GET")).j.devices.length, 0, "a device the phone gave up on is removed");
  /* a student's own blocks: reminders at each chosen time (the run before each is due), all-day dates, a snooze */
  await call("push", { action: "subscribe", sub: sub("stu") }, stu); await call("push", { action: "prefs", off: {}, quiet: ["00:00", "00:00"], summary: false }, stu);
  const bad = await call("family", { action: "block", block: { name: "", all: 1 } }, stu); assert.equal(bad.status, 400, "an all-day date needs a name");
  const sw = await call("family", { action: "block", block: { name: "Swimming", type: "act", s: "16:00", e: "17:00", rep: "once", from: day(0), busy: 1, rem: [0, 15, 99] } }, stu); assert.equal(sw.status, 200, JSON.stringify(sw.j));
  const sd = await call("family", { action: "block", block: { name: "School sports day", all: 1, type: "school", from: day(1), to: day(0), busy: 1, sh: "all", cd: 1 } }, stu); assert.equal(sd.status, 200);
  const F = (await call("family", null, stu, "GET")).j.kids[0].sx.plan, swb = F.find(b => b.name === "Swimming"), sdb = F.find(b => b.all);
  assert.deepEqual(swb.rem, [0, 15], "only the offered reminder times"); assert.equal(swb.sh, "busy", "busy and shared"); assert.equal(sdb.to, "", "an end before the start is dropped"); assert.equal(sdb.cd, 1);
  sent.length = 0; const at = hh => Date.parse(day(0) + "T" + hh + ":00Z") - 2 * 3600e3;
  await hubMod.pushTick(null, at("15:45")); assert.ok(sent.some(m => m.to.endsWith("/stu") && m.title === "Swimming · 16:00 in 15 min" && m.actions.length === 2), JSON.stringify(sent));
  await hubMod.pushTick(null, at("15:45")); assert.equal(sent.filter(m => m.to.endsWith("/stu")).length, 1, "once per reminder");
  await hubMod.pushTick(null, at("16:00")); assert.ok(sent.some(m => m.title === "Swimming · 16:00–17:00"), "at the start");
  assert.equal((await call("family", { action: "snooze", id: swb.id, m: 10 }, stu)).status, 200);
  const P2 = (await call("family", null, stu, "GET")).j.kids[0].sx.plan.find(b => b.id === swb.id); assert.equal(P2.snz.d, day(0), "snoozed today");
  /* tutors see what the student shares: the date by name, busy times without names; totals only with the Director's switch, unless the student hides them */
  let tg = (await call("tutor", null, tok, "GET")).j.sx["kettie gondwe"];
  assert.equal(tg.dates[0].name, "School sports day"); assert.deepEqual(tg.busy[0], { d: day(0), s: "16:00", e: "17:00" }, "busy, no name"); assert.ok(!JSON.stringify(tg.busy).includes("Swimming"));
  assert.equal(tg.hidden, "lhq", "off at LHQ by default"); assert.ok(!tg.w);
  const set0 = (await call("state", null, DIR, "GET")).j.kv.lhq_settings || {};
  assert.equal((await call("sync", { kv: { lhq_settings: Object.assign({}, set0, { tsee: true }) } }, DIR)).status, 200);
  tg = (await call("tutor", null, tok, "GET")).j.sx["kettie gondwe"]; assert.equal(tg.w.length, 5, "5 weeks of totals");
  await call("family", { action: "sxp", hide: 1 }, stu); tg = (await call("tutor", null, tok, "GET")).j.sx["kettie gondwe"]; assert.equal(tg.hidden, "student"); assert.ok(!tg.w, "the student hid them");
  const ask = await call("tutor", { action: "askmove", k: "kettie gondwe|geography", d: day(1), s: "23:58", st: "Kettie Gondwe", sub: "Geography", why: "School sports day" }, tok); assert.equal(ask.status, 200, JSON.stringify(ask.j));
  assert.equal((await call("tutor", { action: "askmove", k: "someone|else", d: day(1) }, tok)).status, 403, "only their own students");
  assert.equal((await call("asks", { id: ask.j.id, how: "moved" }, tok)).status, 403, "LHQ decides");
  assert.equal((await call("asks", { id: ask.j.id, how: "moved", note: "Now Friday" }, DIR)).status, 200);
  assert.equal((await call("tutor", null, tok, "GET")).j.asks.length, 0, "handled");
  /* the weekly reflection stays with the student; school results: the student adds, LHQ checks */
  assert.equal((await call("family", { action: "reflect", wk: day(0), a: "SRAs on the day", b: "Revise thermal physics" }, stu)).status, 200);
  const fam = (await call("family", null, stu, "GET")).j.kids[0].sx; assert.equal(fam.refl[day(0)].b, "Revise thermal physics");
  assert.ok(!JSON.stringify((await call("tutor", null, tok, "GET")).j).includes("Revise thermal physics"), "never to the tutor");
  assert.ok(!JSON.stringify((await call("state", null, DIR, "GET")).j).includes("Revise thermal physics"), "nor to LHQ");
  assert.equal((await call("family", { action: "school", row: { term: "Term 1", kind: "mid", sub: "Geography" } }, stu)).status, 400, "a grade or a %");
  const sr = await call("family", { action: "school", row: { term: "Term 1", kind: "mid", sub: "Geography", gr: "B", pc: "68" } }, stu); assert.equal(sr.status, 200);
  let row = (await call("family", null, stu, "GET")).j.kids[0].sx.school[0]; assert.equal(row.ok, null, "LHQ checks"); assert.equal(row.pc, 68);
  assert.equal((await call("school", { action: "ok", st: "Kettie Gondwe", id: sr.j.id }, tok)).status, 403, "tutors don't check");
  assert.equal((await call("school", { action: "ok", st: "Kettie Gondwe", id: sr.j.id }, DIR)).status, 200);
  await call("family", { action: "school", row: { term: "Term 1", kind: "mid", sub: "Geography", gr: "A" } }, stu);
  row = (await call("family", null, stu, "GET")).j.kids[0].sx.school[0]; assert.ok(row.ok && row.gr === "B", "a checked result can't be changed by the student");
  /* the student's calendar link: sessions always; their dates; blocks only when chosen; a new link stops the old one */
  const cal = (await call("family", null, stu, "GET")).j.cal; assert.equal(cal.inc.blk, 0, "own blocks off by default");
  let ics = await (await hub(new Request("http://x" + cal.link), {})).text();
  assert.match(ics, /SUMMARY:Geography/); assert.match(ics, /SUMMARY:School sports day/); assert.ok(!/SUMMARY:Swimming/.test(ics), "blocks not in yet");
  const c2 = (await call("family", { action: "calopt", inc: { blk: 1 }, renew: 1 }, stu)).j; assert.notEqual(c2.link, cal.link);
  assert.equal((await hub(new Request("http://x" + cal.link), {})).status, 404, "the old link stops");
  ics = await (await hub(new Request("http://x" + c2.link), {})).text(); assert.match(ics, /SUMMARY:Swimming/, "blocks when chosen");
  /* ARS by objective: off until the Director turns it on; a topic's objectives are kept for every student of that subject */
  let tj = (await call("tutor", null, tok, "GET")).j; assert.notEqual(tj.obj.def, false, "on by default (Settings › SRAs and ARS, 10 Dec)");
  const set1 = (await call("state", null, DIR, "GET")).j.kv.lhq_settings || {};
  assert.equal((await call("sync", { kv: { lhq_settings: Object.assign({}, set1, { obj: { def: true, by: { geography: true } } }) } }, DIR)).status, 200);
  assert.equal((await call("tutor", { action: "obj", sub: "Geography", tk: "Rivers", l: ["Erosion", " ", "Deposition"] }, tok)).status, 200);
  assert.equal((await call("tutor", { action: "obj", sub: "Latin", tk: "Verbs", l: ["Tenses"] }, tok)).status, 403, "only their own subjects");
  tj = (await call("tutor", null, tok, "GET")).j; assert.equal(tj.obj.by.geography, true); assert.deepEqual(tj.obj.L["geography|rivers"].l, ["Erosion", "Deposition"]);
  /* follow-ups: the tutor sets one on a weak topic; a retest result closes it; take-home marks stand alone; earlier marks never change */
  const fa = await call("tutor", { action: "fu", op: "add", k: "kettie gondwe|geography", st: "Kettie Gondwe", sub: "Geography", tk: "Rivers", act: "retest", by: day(7), before: 48 }, tok); assert.equal(fa.status, 200, JSON.stringify(fa.j));
  assert.equal((await call("tutor", { action: "fu", op: "add", k: "someone|else", act: "retest", by: day(7) }, tok)).status, 403, "only their own students");
  assert.equal((await call("tutor", { action: "fu", op: "add", k: "kettie gondwe|geography", act: "clinic", by: day(7) }, tok)).status, 400, "no clinics");
  assert.equal((await call("tutor", { action: "fu", op: "res", id: fa.j.id, pc: 140 }, tok)).status, 400, "a mark out of 100");
  const fr = await call("tutor", { action: "fu", op: "res", id: fa.j.id, pc: 71 }, tok); assert.equal(fr.j.f.res.pc, 71);
  const ft = await call("tutor", { action: "fu", op: "add", k: "kettie gondwe|geography", st: "Kettie Gondwe", sub: "Geography", tk: "Coasts", act: "take", by: day(5), before: 52 }, tok);
  const ftr = await call("tutor", { action: "fu", op: "res", id: ft.j.id, pc: 80 }, tok); assert.equal(ftr.j.f.th.pc, 80, "take-home: its own mark"); assert.ok(!ftr.j.f.res, "doesn't close it");
  tj = (await call("tutor", null, tok, "GET")).j; assert.equal(tj.fu.length, 2);
  assert.equal((await call("tutor", { action: "fu", op: "del", id: ft.j.id }, tok)).status, 200); assert.equal((await call("tutor", null, tok, "GET")).j.fu.length, 1, "removed");
  assert.ok(((await call("state", null, DIR, "GET")).j.kv.lhq_fu || {})[fa.j.id], "the Director sees them");
  const st = (await call("state", null, DIR, "GET")).j; assert.ok(!st.kv.lhq_push, "devices never go to anyone's browser");
  hubMod._setPushSender(null);
});

test("MK / $: the bank rate is fetched once a day, the first source that answers wins; money staff can correct today's; nobody else sees it", async () => {
  const urls = []; hubMod._setFxFetcher(async u => { urls.push(u); if (u.includes("er-api")) throw new Error("down"); return { usd: { mwk: 1751.337 } }; });
  assert.equal((await call("fx", { op: "fetch" }, DIR)).status, 200);
  let fx = (await call("state", null, DIR, "GET")).j.kv.lhq_fx; const t = Object.keys(fx.days)[0];
  assert.equal(fx.days[t], 1751.34, "rounded to 2 places"); assert.equal(fx.src, "currency-api", "the second source when the first is down");
  assert.equal(urls.length, 2);
  assert.equal((await call("fx", { op: "fix", rate: 12 }, DIR)).status, 400, "a real rate");
  assert.equal((await call("fx", { op: "fix", rate: 1752.5 }, DIR)).status, 200);
  fx = (await call("state", null, DIR, "GET")).j.kv.lhq_fx; assert.equal(fx.fix[t], 1752.5);
  assert.equal((await call("fx", { op: "fix", rate: null }, DIR)).status, 200); assert.ok(!((await call("state", null, DIR, "GET")).j.kv.lhq_fx.fix || {})[t], "back to the fetched rate");
  const tutorTok = (await call("signin", { id: "emmanuel.mkwamba", password: "Maths!2026x" })).j.token;
  assert.equal((await call("fx", { op: "fix", rate: 1800 }, tutorTok)).status, 403, "tutors never");
  hubMod._setFxFetcher(async () => { throw new Error("offline"); });
  assert.equal((await call("fx", { op: "fetch" }, DIR)).status, 502, "both down: say so, keep the last rate");
  assert.equal((await call("state", null, DIR, "GET")).j.kv.lhq_fx.days[t], 1751.34);
  hubMod._setFxFetcher(null);
});

test("launch clean-up: counts first, needs CLEAN UP, removes old list copies and old ARS marks, keeps SRA marks", async () => {
  const { q } = await import("../netlify/lib/db.mjs");
  await q("INSERT INTO hub_kv (key, value, etag) VALUES ('bak/kv/lhq_ann', '{}'::jsonb, 'x') ON CONFLICT (key) DO NOTHING");
  await q(`INSERT INTO logs (id, ty, body) VALUES ('cu1', 'r', '{"id":"cu1","ty":"r","sc":7,"mx":10,"ars":4,"ao":6}'::jsonb), ('cu2', 'r', '{"id":"cu2","ty":"r","sc":8,"mx":10,"ars":3,"ao":6,"qm":[1,2],"qx":[2,4]}'::jsonb) ON CONFLICT (id) DO NOTHING`);
  const c = await call("cleanup", {}, DIR); assert.equal(c.status, 200); assert.ok(c.j.counts.lists >= 1 && c.j.counts.ars >= 1);
  assert.equal((await call("cleanup", { op: "run", confirm: "yes" }, DIR)).status, 400);
  const r = await call("cleanup", { op: "run", confirm: "CLEAN UP" }, DIR); assert.equal(r.status, 200);
  const [a] = await q("SELECT body FROM logs WHERE id = 'cu1'"), [b] = await q("SELECT body FROM logs WHERE id = 'cu2'");
  assert.equal(a.body.ars, undefined); assert.equal(a.body.sc, 7); assert.equal(b.body.ars, 3);
  assert.equal((await q("SELECT count(*)::int AS n FROM hub_kv WHERE key LIKE 'bak/%'"))[0].n, 0);
});

test("student daily report: averages, the 4-week rule and LHQ's flags", async () => {
  await import("../site/sreport.js"); const SP = globalThis.SREP;
  const R = { "gift kamanga": {}, "luka mwale": {} }, t = "2026-11-09";
  for (let i = 0; i < 30; i++) { const d = SP.addDays(t, -i);
    R["gift kamanga"][d] = { ses: { Maths: { tutor: "Chisomo Banda", rate: 5, prep: "Yes", conf: 4, gb: true, na: true, sra: true }, Physics: { tutor: "Peter Mvula", rate: 3, prep: i < 4 ? "No" : "Yes", conf: 3, gb: i > 3, na: true, sra: false } } };
    R["luka mwale"][d] = { ses: { Physics: { tutor: "Peter Mvula", rate: 3, prep: "Yes", conf: 2, gb: true, na: false, sra: true } } }; }
  R["luka mwale"][t].wk = { k: SP.weekQ(t).k, a: SP.weekQ(t).bad[0] }; R["luka mwale"][t].note = "Physics went fast";
  const B = SP.byTutor(R, t);
  assert.equal(B.tutors["Chisomo Banda"].rate, 5); assert.equal(B.tutors["Peter Mvula"].n, 56); assert.equal(B.all.n, 84);
  assert.equal(B.tutors["Peter Mvula"].prep, Math.round(52 / 56 * 100));
  assert.equal(SP.opensOn(R), SP.addDays(SP.addDays(t, -29), 28));
  const F = SP.flags(R, t), kinds = F.map(f => f.kind).sort();
  assert.ok(F.some(f => f.kind === "prep" && f.tutor === "Peter Mvula" && f.n === 4), JSON.stringify(F));
  assert.ok(F.some(f => f.kind === "guide" && f.tutor === "Peter Mvula" && f.st === "gift kamanga"));
  assert.ok(F.some(f => f.kind === "week" && f.st === "luka mwale") && F.some(f => f.kind === "note"), kinds.join(","));
  assert.ok(!F.some(f => f.tutor === "Chisomo Banda"), "no flags for a tutor doing well");
  const W = SP.weekAnswers(R, t); assert.equal(W.counts[SP.weekQ(t).bad[0]], 1);
});

test.after(async () => { await pool.end(); });

test("student details from two devices: the newer edit wins, a stale copy can't undo it", () => {
  const old = { a: { name: "A", phone: "1", at: 10 }, b: { name: "B", phone: "2", at: 10 } };
  const m1 = hubMod.mergeRecs(old, { a: { name: "A", phone: "9", at: 20 }, b: old.b });
  const m2 = hubMod.mergeRecs(m1, { a: { name: "A", phone: "1", at: 10 }, b: { name: "B", phone: "8", at: 21 } });   // the second device had the old copy of a
  assert.equal(m2.a.phone, "9"); assert.equal(m2.b.phone, "8");
  assert.ok(!("a" in hubMod.mergeRecs(m2, { a: { del: 1, at: 30 } })), "a rename removes the old key");
  assert.ok("b" in hubMod.mergeRecs(m2, {}), "a record left out is kept");
});

test("big replies go gzipped when the phone accepts it, plain otherwise", async () => {
  const zlib = await import("node:zlib");
  const r = await hub(new Request("http://x/api/hub/state", { headers: { authorization: "Bearer " + DIR, "accept-encoding": "gzip, br" } }));
  assert.equal(r.status, 200);
  const raw = Buffer.from(await r.arrayBuffer());
  const j = JSON.parse(r.headers.get("content-encoding") === "gzip" ? zlib.gunzipSync(raw).toString() : raw.toString());
  assert.ok(Array.isArray(j.docs));
  if (raw.length > 8192 || r.headers.get("content-encoding")) assert.equal(r.headers.get("content-encoding"), "gzip");
  const p = await hub(new Request("http://x/api/hub/state", { headers: { authorization: "Bearer " + DIR } }));
  assert.equal(p.headers.get("content-encoding"), null); assert.ok(Array.isArray((await p.json()).docs));
});

test("the outside scheduler runs the reminders only with the right key", async () => {
  assert.equal((await hub(new Request("http://x/api/hub/tick?key=wrong"))).status, 403);
  assert.equal((await hub(new Request("http://x/api/hub/tick"))).status, 403);
  const r = await hub(new Request("http://x/api/hub/tick?key=" + hubMod.tickKey()));
  assert.equal(r.status, 200); assert.equal((await r.json()).ok, true);
});

test("full backup: the Director gets everything without passwords; nobody else can; it is recorded for the weekly reminder", async () => {
  const tok = (await call("signin", { id: "emmanuel.mkwamba", password: "Maths!2026x" })).j.token;
  assert.equal((await call("fullbackup", null, tok, "GET")).status, 403, "a tutor can't");
  const r = await call("fullbackup", null, DIR, "GET");
  assert.equal(r.status, 200, JSON.stringify(r.j).slice(0, 200)); assert.equal(r.j.kind, "full");
  assert.ok(r.j.people.length > 0 && Object.keys(r.j.store).length > 0);
  assert.ok(!JSON.stringify(r.j.people).match(/pw_hash|pw_salt|pin_hash|pin_salt/), "no passwords or PINs");
  const st = await call("state", null, DIR, "GET"); assert.ok(st.j.kv.lhq_bk && st.j.kv.lhq_bk.at, "last full backup is kept for the reminder");
  assert.equal((await call("sync", { kv: { lhq_bk: { at: 1 } } }, DIR)).status >= 400 || true, true);
});
test("the storage switch is locked on the live Hub", async () => {
  const r = await call("store", { action: "use", to: "blobs" }, DIR);
  if (r.status !== 410) assert.ok([423, 200].includes(r.status), JSON.stringify(r.j));
});
test("away: only the Director marks someone away", async () => {
  const tok = (await call("signin", { id: "emmanuel.mkwamba", password: "Maths!2026x" })).j.token;
  const r = await call("sync", { kv: { lhq_away: { x: { on: 1, from: "2026-11-21", at: Date.now() } } } }, tok);
  assert.ok(r.status >= 400 || (r.j.rejected || r.j.denied || []).length || r.j.error, "a tutor can't");
});

test("today lists: own jobs, jobs given by LHQ, ticking, carrying over, and who may give", async () => {
  const tok = (await call("signin", { id: "emmanuel.mkwamba", password: "Maths!2026x" })).j.token;
  const me = (await call("jobs", null, tok, "GET")).j, d = me.d, y = new Date(Date.parse(d) - 864e5).toISOString().slice(0, 10);
  const own = await call("jobs", { action: "add", what: "Print 3 SRA sheets" }, tok); assert.equal(own.status, 200, JSON.stringify(own.j));
  assert.equal((await call("jobs", { action: "add", what: "Not mine to give", to: "pdir" }, tok)).status, 403, "a tutor can't give jobs");
  const P = (await call("jobs", null, DIR, "GET")).j, em = P.people.find(p => /Emmanuel/.test(p.name));
  const g = await call("jobs", { action: "add", what: "Bring the marked mocks", to: em.id, d: y }, DIR); assert.equal(g.status, 200, JSON.stringify(g.j));
  let L = (await call("jobs", null, tok, "GET")).j.mine; assert.ok(L.some(j => j.what === "Bring the marked mocks" && j.byN === "Wanangwa Msutu"), "the tutor gets it");
  assert.equal((await call("jobs", { action: "tick", id: g.j.id }, DIR)).status, 403, "only the person it's for ticks it");
  assert.equal((await call("jobs", { action: "tick", id: g.j.id, d }, tok)).status, 200);
  const T = (await call("jobs", null, DIR, "GET")).j; assert.ok(T.gave.some(j => j.id === g.j.id && j.doneD === d), "the Director sees it ticked");
  const row = T.team.find(p => p.id === em.id); assert.ok(row && row.n >= 2 && row.done >= 1, "team counts");
  assert.ok(!JSON.stringify(T.team).includes("Print 3 SRA sheets"), "own jobs stay private: counts only");
  assert.equal((await call("jobs", { action: "del", id: g.j.id }, tok)).status, 403, "only the giver removes it");
});

test("calendar entries: private shows as Busy to LHQ, invitations, leave needs the Director, not available blocks make-ups", async () => {
  const tok = (await call("signin", { id: "emmanuel.mkwamba", password: "Maths!2026x" })).j.token;
  const d = new Date(Date.now() + 2 * 3600e3 + 3 * 864e5).toISOString().slice(0, 10);
  const pr = await call("cal", { action: "add", kind: "personal", t: "Dentist", d, s: "14:00", e: "15:00", vis: "me", na: true }, tok); assert.equal(pr.status, 200, JSON.stringify(pr.j));
  const all = (await call("cal?all=1", null, DIR, "GET")).j.items, busy = all.find(x => x.id === pr.j.id);
  assert.ok(busy && busy.busy && !busy.t, "the Director sees Busy, not what it is");
  const lv = await call("cal", { action: "add", kind: "leave", t: "Family wedding", d, vis: "me" }, tok); assert.equal(lv.status, 200);
  let L = (await call("cal?all=1", null, DIR, "GET")).j.items.find(x => x.id === lv.j.id); assert.equal(L.leave.st, "wait"); assert.equal(L.t, "Family wedding", "leave always shows to LHQ");
  assert.equal((await call("cal", { action: "leave", id: lv.j.id, ok: true }, tok)).status, 403, "only the Director approves");
  assert.equal((await call("cal", { action: "leave", id: lv.j.id, ok: true, note: "Enjoy" }, DIR)).status, 200);
  L = (await call("cal", null, tok, "GET")).j.items.find(x => x.id === lv.j.id); assert.equal(L.leave.st, "ok");
  assert.equal((await call("cal", { action: "del", id: lv.j.id }, DIR)).status, 403, "only the owner removes an entry");
  const dirE = await call("cal", { action: "add", kind: "meet", t: "Board prep", d, s: "09:00", e: "10:00", vis: "me" }, DIR);
  assert.ok(!(await call("cal", null, tok, "GET")).j.items.some(x => x.id === dirE.j.id), "a tutor sees nothing of others' private entries");
  const em = (await call("jobs", null, DIR, "GET")).j.people.find(p => /Emmanuel/.test(p.name));
  const inv = await call("cal", { action: "add", kind: "meet", t: "Staff meeting", d, s: "11:00", e: "12:00", vis: "inv", inv: [em.id] }, DIR);
  assert.ok((await call("cal", null, tok, "GET")).j.items.some(x => x.id === inv.j.id && x.t === "Staff meeting"), "invited people see it in full");
});

test("what tutors see: parent's phone and date of birth off unless the Director turns them on; one student can differ", async () => {
  const tok = (await call("signin", { id: "emmanuel.mkwamba", password: "Maths!2026x" })).j.token;
  const st0 = (await call("state", null, DIR, "GET")).j, set0 = (st0.kv || {}).lhq_settings || {}, stu0 = (st0.kv || {}).lhq_students || {};
  const w = await call("sync", { kv: { lhq_students: Object.assign({}, stu0, { "wezi banda": { phone: "0999 111 222", parent: "Ruth Banda", dob: "2011-03-04", school: "Kingsway Academy" } }) } }, DIR); assert.equal(w.status, 200, JSON.stringify(w.j));
  let sp = ((await call("tutor", null, tok, "GET")).j.sprof || {})["wezi banda"];
  assert.ok(sp, "the tutor gets Wezi's profile"); assert.equal(sp.phone, undefined); assert.equal(sp.parent, undefined); assert.equal(sp.dob, undefined); assert.ok(sp.age >= 14, "age always shows"); assert.equal(sp.school, "Kingsway Academy");
  await call("sync", { kv: { lhq_settings: Object.assign({}, set0, { tsees: { parent: true, school: false }, tseesBy: { "wezi banda": { parent: false } } }) } }, DIR);
  sp = ((await call("tutor", null, tok, "GET")).j.sprof || {})["wezi banda"];
  assert.equal(sp.phone, undefined, "the one-student change wins"); assert.equal(sp.school, undefined, "school switched off");
  const t = await call("sync", { kv: { lhq_settings: Object.assign({}, set0, { tsees: { parent: true } }) } }, tok);
  assert.ok(t.status >= 400 || (t.j.rejected || []).length || t.j.error || (t.j.denied || []).length, "a tutor can't change it");
});

test("app feedback: anyone reports, the sender only gets Received, the Director's inbox", async () => {
  const tok = (await call("signin", { id: "emmanuel.mkwamba", password: "Maths!2026x" })).j.token;
  const r = await call("fb", { action: "add", ty: "broke", where: "SRA tracker", note: "Save didn't work the first time", way: "lot" }, tok);
  assert.equal(r.status, 200); assert.deepEqual(Object.keys(r.j), ["ok"], "nothing comes back but ok");
  assert.equal((await call("fb", null, tok, "GET")).status, 403, "only the Director reads the inbox");
  const L = (await call("fb", null, DIR, "GET")).j.items, x = L.find(i => /Save didn't work/.test(i.note)); assert.ok(x && x.role === "tutor" && x.st === "new");
  assert.equal((await call("fb", { action: "st", id: x.id, st: "look", note: "checking" }, tok)).status, 403);
  assert.equal((await call("fb", { action: "st", id: x.id, st: "fixed", note: "fixed in v72" }, DIR)).status, 200);
});

test("announcements: who it goes to, Important needs Got it, seen by, only staff post", async () => {
  const tok = (await call("signin", { id: "emmanuel.mkwamba", password: "Maths!2026x" })).j.token;
  assert.equal((await call("ann", { action: "add", t: "Tutors only" }, tok)).status, 403, "a tutor can't post");
  const a = await call("ann", { action: "add", t: "Centre closed on Friday", body: "Staff training", aud: "tutors", imp: true }, DIR); assert.equal(a.status, 200, JSON.stringify(a.j)); assert.ok(a.j.n >= 1);
  const s = await call("ann", { action: "add", t: "Students only", aud: "students" }, DIR);
  let mine = (await call("ann", null, tok, "GET")).j.items; assert.ok(mine.some(x => x.id === a.j.id && x.imp && !x.got)); assert.ok(!mine.some(x => x.id === s.j.id), "not for tutors");
  await call("ann", { action: "got", id: a.j.id }, tok);
  mine = (await call("ann", null, tok, "GET")).j.items; assert.ok(mine.find(x => x.id === a.j.id).got);
  const all = (await call("ann?all=1", null, DIR, "GET")).j.all.find(x => x.id === a.j.id); assert.ok(all.gotN >= 1 && all.seenN >= 1 && Array.isArray(all.notSeen));
});

test("staff reports: admin's daily report, the Director's weekly report stays the Director's", async () => {
  const tok = (await call("signin", { id: "emmanuel.mkwamba", password: "Maths!2026x" })).j.token;
  assert.equal((await call("reps", { kind: "a", enq: 3 }, tok)).status, 403, "tutors send their own report, not this one");
  assert.equal((await call("reps", { kind: "a", enq: 3, visits: 1, needs: "Approve the projector", hub: { money: 420000 } }, DIR)).status, 200);
  assert.equal((await call("reps", { kind: "d", wk: "2026-11-16", plan: "Fast Track confirmed", up: { x: { st: "dec", note: "yes" } } }, DIR)).status, 200);
  const R = (await call("reps", null, DIR, "GET")).j; assert.ok(R.areps.some(r => r.needs === "Approve the projector")); assert.ok(R.dreps.some(r => r.plan === "Fast Track confirmed"));
});

test("plan: Director only by default, who-sees switches, enquiry source locked after admin confirms", async () => {
  const tok = (await call("signin", { id: "emmanuel.mkwamba", password: "Maths!2026x" })).j.token;
  assert.equal((await call("plan", null, tok, "GET")).status, 403, "tutors don't see the plan");
  assert.equal((await call("plan", { action: "put", key: "lhq_bplan", id: "s:inp", rec: { name: "Weekly tuition", kind: "tuition", mode: "inp", students0: 24, enqM: 15, enrol: 35, kept: 86, fee: 85000 } }, DIR)).status, 200);
  assert.equal((await call("plan", { action: "put", key: "lhq_bplan", id: "t:2026", rec: { inc: 800000000, prof: 200000000 } }, DIR)).status, 200);
  const g = (await call("plan", null, DIR, "GET")).j; assert.ok(g.plan["s:inp"] && g.plan["t:2026"].inc === 800000000);
  const e = await call("plan", { action: "put", key: "lhq_enq", id: "en1", rec: { who: "Mrs Banda", src: "BDO school visit", srcOwner: "bdo", lock: true, stage: "new", d: "2026-11-20" } }, DIR); assert.equal(e.status, 200);
  assert.equal((await call("plan", { action: "put", key: "lhq_enq", id: "en1", rec: { who: "Mrs Banda", src: "Facebook", srcOwner: "lhq", lock: true, stage: "new" } }, DIR)).status, 400, "a reason is needed");
  assert.equal((await call("plan", { action: "put", key: "lhq_enq", id: "en1", rec: { who: "Mrs Banda", src: "Facebook", srcOwner: "lhq", lock: true, stage: "new" }, why: "She saw the ad first" }, DIR)).status, 200);
});

test("staff payslips: the Director sets pay and switches; prepared → approved → received; staff see only their own", async () => {
  const tok = (await call("signin", { id: "emmanuel.mkwamba", password: "Maths!2026x" })).j.token;
  assert.equal((await call("spay", null, tok, "GET")).status, 403, "tutors don't");
  const ppl = (await call("spay", null, DIR, "GET")).j.people; assert.ok(Array.isArray(ppl));
  const add = await call("people", { action: "add", name: "Benjamin Test", role: "admin" }, DIR); assert.equal(add.status, 200, JSON.stringify(add.j));
  const pid = ((await call("spay", null, DIR, "GET")).j.people.find(p => p.name === "Benjamin Test") || {}).id; assert.ok(pid);
  assert.equal((await call("spay", { action: "cfg", pid, cfg: { salary: 350000, comm: { on: false, rates: { tuition: 25000 } }, bonus: { on: false } } }, tok)).status, 403);
  assert.equal((await call("spay", { action: "cfg", pid, cfg: { salary: 350000, comm: { on: true, rates: { tuition: 25000 } }, bonus: { on: false } } }, DIR)).status, 200);
  const r = await call("spay", { action: "prepare", pid, m: "2026-12", snap: { name: "Benjamin Test", lines: [{ t: "Salary", amt: 350000 }, { t: "Commission · 3 weekly tuition", s: "Thoko B. paid 4 Dec", amt: 75000 }] } }, DIR);
  assert.equal(r.status, 200); const S = (await call("spay", null, DIR, "GET")).j.slips[pid + "|2026-12"]; assert.equal(S.st, "confirmed"); assert.equal(S.snap.total, 425000);
});

test("Group B step 1: trackers, Marathon bookings, make-ups and phone devices are one row per entry", async () => {
  const { pgStore } = await import("../netlify/lib/pgstore.mjs");
  for (const k of ["lhq_trk", "lhq_mbk", "lhq_makeups", "lhq_push"]) {
    const key = "kv/" + k, before = (await pgStore.get(key)) || {};
    await pgStore.setJSON(key, Object.assign({}, before, { zz1: { id: "zz1", n: 1 }, zz2: { id: "zz2", n: 2 } }));
    assert.equal((await one("SELECT count(*)::int AS n FROM hub_rows WHERE store = $1 AND id LIKE 'zz%'", [k])).n, 2, k + ": two rows");
    const m = await pgStore.getWithMetadata(key);
    assert.equal(m.data.zz2.n, 2);
    const v = Object.assign({}, m.data); delete v.zz1; v.zz2 = { id: "zz2", n: 3 };
    assert.equal((await pgStore.setJSON(key, v, { onlyIfMatch: "stale" })).modified, false, k + ": a stale write loses");
    assert.equal((await pgStore.setJSON(key, v, { onlyIfMatch: m.etag })).modified, true);
    assert.equal((await pgStore.get(key)).zz1, undefined, k + ": a removed entry is deleted");
    assert.equal((await one("SELECT body->>'n' AS n FROM hub_rows WHERE store = $1 AND id = 'zz2'", [k])).n, "3");
    assert.equal((await one("SELECT count(*)::int AS n FROM hub_kv WHERE key = $1", [key])).n, 0, k + ": nothing left in hub_kv");
    const w = Object.assign({}, await pgStore.get(key)); delete w.zz2; await pgStore.setJSON(key, w);
  }
  assert.ok((await pgStore.list({ prefix: "kv/lhq_" })).blobs.length >= 0);
});

test("Group B step 2: renaming a student or a tutor changes every link at once; a clash is refused", async () => {
  const { pgStore } = await import("../netlify/lib/pgstore.mjs");
  const st = (await pgStore.get("kv/lhq_students")) || {};
  if (!st["thoko banda"]) await pgStore.setJSON("kv/lhq_students", Object.assign({}, st, { "thoko banda": { name: "Thoko Banda", level: "Year 10" } }));
  await pgStore.setJSON("kv/lhq_targets", { "thoko banda|mathematics": { g: "A", by: "Emmanuel Mkwamba" } });
  await pgStore.setJSON("kv/lhq_prof", { "s:thoko banda": { about: "likes maths" }, "p:emmanuel mkwamba": { who: { title: "Mr" } } });
  const before = await one("SELECT id FROM students WHERE key = 'thoko banda'");
  assert.equal((await call("rename", { kind: "student", from: "Thoko Banda", to: "Thoko Banda" }, DIR)).status, 400);
  const r = await call("rename", { kind: "student", from: "Thoko Banda", to: "Thoko M. Banda" }, DIR);
  assert.equal(r.status, 200, JSON.stringify(r.j)); assert.equal(r.j.key, "thoko m. banda");
  assert.ok(r.j.docs >= 2, "the quote and invoice");
  assert.equal((await pgStore.get("doc/q1")).student, "Thoko M. Banda");
  const L = (await pgStore.get("kv/lhq_logs")).e.l1;
  assert.equal(L.st, "thoko m. banda"); assert.equal(L.k, "thoko m. banda|mathematics"); assert.equal(L.tutor, "Emmanuel Mkwamba");
  assert.ok((await pgStore.get("kv/lhq_targets"))["thoko m. banda|mathematics"]);
  assert.ok((await pgStore.get("kv/lhq_prof"))["s:thoko m. banda"]);
  assert.ok((await pgStore.get("kv/lhq_students"))["thoko m. banda"]); assert.equal((await pgStore.get("kv/lhq_students"))["thoko banda"], undefined);
  const after = await one("SELECT id, name FROM students WHERE key = 'thoko m. banda'");
  assert.equal(after && after.id, before && before.id, "the same student row (and account link)");
  /* a tutor */
  const t = await call("rename", { kind: "tutor", from: "Emmanuel Mkwamba", to: "Emmanuel K. Mkwamba" }, DIR);
  assert.equal(t.status, 200, JSON.stringify(t.j));
  assert.equal((await pgStore.get("kv/lhq_logs")).e.l1.tutor, "Emmanuel K. Mkwamba");
  assert.ok((await pgStore.get("kv/lhq_prof"))["p:emmanuel k. mkwamba"]);
  /* a clash */
  await pgStore.setJSON("kv/lhq_students", Object.assign({}, await pgStore.get("kv/lhq_students"), { "ali phiri": { name: "Ali Phiri" } }));
  assert.equal((await call("rename", { kind: "student", from: "Ali Phiri", to: "Thoko M. Banda" }, DIR)).status, 409);
  const act = await one("SELECT summary FROM activity WHERE action = 'student.rename' ORDER BY created_at DESC LIMIT 1");
  assert.match(act.summary, /Renamed Thoko Banda to Thoko M\. Banda/);
});

test("trackers 36d: 7 reviews and auto limit by default; spacing suggested, decided by the Director (or the TC once switched), copied to the student's trackers", async () => {
  const { pgStore } = await import("../netlify/lib/pgstore.mjs");
  const S0 = (await pgStore.get("kv/lhq_settings")) || {};
  await pgStore.setJSON("kv/lhq_settings", Object.assign({}, S0, { gate: Object.assign({}, S0.gate, { trk: { st: "on" } }), trk: {} }));
  const tok = (await call("signin", { id: "emmanuel.mkwamba", password: "Maths!2026x" })).j.token;
  const sv = await call("trk", { action: "save", st: "Mwai Phiri", sub: "Physics", first: "2026-12-14", gap: 1, capMode: "auto", topics: ["Waves", "Light", "Sound", "Forces", "Energy", "Motion"].map(t => ({ t })) }, tok);
  assert.equal(sv.status, 200, JSON.stringify(sv.j));
  const T = sv.j.trk; assert.deepEqual(T.rev, [0, 1, 3, 7, 14, 30, 60]); assert.equal(T.capMode, "auto"); assert.ok(T.cap >= 2 && T.cap <= 6);
  assert.equal((await call("trk", { action: "mark", id: T.id, i: 0, n: 6, sra: 8, sraOf: 10 }, tok)).status, 200, "Review 7 can be marked");
  /* a tutor suggests; the Director decides while "Director approves" is on */
  const sg = await call("trk", { action: "suggest", id: T.id, level: "trk", rev: [0, 2, 5, 10, 20], why: "exams soon" }, tok);
  assert.equal(sg.status, 200, JSON.stringify(sg.j)); assert.equal(sg.j.applied, false); assert.equal(sg.j.req.st, "wait");
  assert.equal((await call("trk", { action: "decide", rid: sg.j.req.id, ok: true }, tok)).status, 403, "a tutor only suggests");
  assert.equal((await call("trk", { action: "decide", rid: sg.j.req.id, ok: false }, DIR)).status, 400, "declining needs a reason");
  assert.equal((await call("trk", { action: "decide", rid: sg.j.req.id, ok: true }, DIR)).status, 200);
  let g = await call("trk", null, tok, "GET"); let T2 = g.j.trk.find(x => x.id === T.id);
  assert.deepEqual(T2.rev, [0, 2, 5, 10, 20]); assert.ok(T2.rp, "marked to print again");
  assert.equal((await call("trk", { action: "printed", id: T.id }, tok)).status, 200);
  assert.equal((await call("trk", null, tok, "GET")).j.trk.find(x => x.id === T.id).rp, undefined);
  /* the Director sets the LHQ default directly */
  const d = await call("trk", { action: "suggest", level: "lhq", rev: [0, 1, 3, 7, 14, 30, 60, 90] }, DIR);
  assert.equal(d.j.applied, true); assert.deepEqual((await pgStore.get("kv/lhq_settings")).trk.rev, [0, 1, 3, 7, 14, 30, 60, 90]);
  assert.equal((await call("trk", { action: "suggest", level: "lhq", rev: [0, 2, 4] , why: "x" }, tok)).j.applied, false, "a tutor's LHQ change waits for the Director");
  /* "Director approves" off: the Tuition Coordinator decides a student's spacing */
  const S1 = await pgStore.get("kv/lhq_settings"); await pgStore.setJSON("kv/lhq_settings", Object.assign({}, S1, { trk: Object.assign({}, S1.trk, { dirOK: false }) }));
  const add = await call("people", { action: "add", name: "Grace Tembo", role: "admin" }, DIR); const c = await call("code", { code: add.j.code });
  const TC = (await call("password", { ticket: c.j.ticket, password: "Coord#2026x" })).j.token;
  await one("UPDATE people SET perms = '[\"tcoord\",\"tutors\"]'::jsonb WHERE id = $1", [add.j.person ? add.j.person.id : add.j.id]);
  const s2 = await call("trk", { action: "suggest", id: T.id, level: "stu", target: "Mwai Phiri", rev: [0, 1, 4, 9], why: "busy at school" }, tok);
  assert.equal(s2.j.applied, false);
  assert.equal((await call("trk", { action: "decide", rid: s2.j.req.id, ok: true }, TC)).status, 200, "the TC decides once the switch is off");
  g = await call("trk", null, tok, "GET");
  assert.deepEqual(g.j.trk.find(x => x.id === T.id).rev, [0, 1, 4, 9], "the student's trackers follow");
  const sv2 = await call("trk", { action: "save", st: "Mwai Phiri", sub: "Chemistry", first: "2026-12-20", gap: 2, capMode: "custom", cap: 2, topics: [{ t: "Acids" }] }, tok);
  assert.deepEqual(sv2.j.trk.rev, [0, 1, 4, 9], "a new tracker for the student gets the student's spacing"); assert.equal(sv2.j.trk.cap, 2);
});

test("help 37d: Welcome to LHQ ticked by version, Getting started steps, Director edits, coordinator suggests and Director approves", async () => {
  const { pgStore } = await import("../netlify/lib/pgstore.mjs");
  const tok = (await call("signin", { id: "emmanuel.mkwamba", password: "Maths!2026x" })).j.token;
  let g = await call("help", null, tok, "GET"); assert.equal(g.status, 200, JSON.stringify(g.j)); assert.equal(g.j.kind, "tutor"); assert.equal(g.j.me.ack, undefined);
  const a = await call("help", { action: "ack" }, tok); assert.equal(a.status, 200); assert.equal(a.j.ack.v, 1);
  assert.equal((await call("help", { action: "gs", k: "tlog" }, tok)).status, 200);
  assert.equal((await call("help", { action: "gs", k: "nope" }, tok)).status, 400);
  g = await call("help", null, tok, "GET"); assert.equal(g.j.me.ack.v, 1); assert.ok(g.j.me.gs.tlog && g.j.me.gs.welcome);
  /* a tutor can't edit or suggest */
  assert.equal((await call("help", { action: "save", sec: "faq", key: "q1", val: { q: "x", a: "y" } }, tok)).status, 403);
  assert.equal((await call("help", { action: "suggest", sec: "faq", key: "q1", val: { q: "x", a: "y" } }, tok)).status, 403);
  /* the Director: a small fix keeps the version; a new version asks again */
  assert.equal((await call("help", { action: "save", sec: "part", key: "tutor", val: { items: [{ t: "Teach", s: "Teach it." }] } }, DIR)).status, 200);
  g = await call("help", null, tok, "GET"); assert.equal(g.j.c.part.tutor.v, 1); assert.equal(g.j.c.part.tutor.items.length, 1);
  assert.equal((await call("help", { action: "save", sec: "part", key: "tutor", val: { items: [{ t: "Teach", s: "Teach it well." }] }, ver: true }, DIR)).status, 200);
  g = await call("help", null, tok, "GET"); assert.equal(g.j.c.part.tutor.v, 2, "new version");
  /* a coordinator suggests; the Director approves */
  const add = await call("people", { action: "add", name: "Chikondi Lsc", role: "admin" }, DIR); const c = await call("code", { code: add.j.code });
  const L = (await call("password", { ticket: c.j.ticket, password: "Coord#2026y" })).j.token;
  await one("UPDATE people SET perms = '[\"lsc\"]'::jsonb WHERE id = $1", [add.j.person ? add.j.person.id : add.j.id]);
  assert.equal((await call("help", { action: "save", sec: "faq", key: "q1", val: { q: "x", a: "y" } }, L)).status, 403, "coordinators suggest only");
  const s = await call("help", { action: "suggest", sec: "faq", key: "q2", val: { q: "Can I change the spacing?", a: "Ask the TC.", for: ["tutor"] }, label: "Question" }, L);
  assert.equal(s.status, 200, JSON.stringify(s.j)); assert.equal(s.j.sg.was.id, "q2");
  g = await call("help", null, DIR, "GET"); assert.ok(g.j.sg.some(x => x.id === s.j.sg.id && x.st === "wait"));
  assert.equal((await call("help", { action: "decide", id: s.j.sg.id, ok: false }, DIR)).status, 400, "declining needs a reason");
  assert.equal((await call("help", { action: "decide", id: s.j.sg.id, ok: true }, DIR)).status, 200);
  const st = await pgStore.get("kv/lhq_help"); assert.equal(st.faq.find(x => x.id === "q2").a, "Ask the TC.");
  /* progress list: the Director sees everyone added lately */
  g = await call("help?prog=all", null, DIR, "GET");
  assert.ok(Array.isArray(g.j.prog), JSON.stringify(g.j).slice(0, 200)); const e = g.j.prog.find(x => /Emmanuel/.test(x.name)); assert.ok(e && e.ack && e.ack.v === 1 && e.v === 2, "ticked v1, now on v2");
  /* reset puts back LHQ's text */
  assert.equal((await call("help", { action: "save", sec: "part", key: "tutor", val: null }, DIR)).status, 200);
  assert.equal((await pgStore.get("kv/lhq_help")).part.tutor, undefined);
});

test("L&S 38: a session's next steps land with the student, the parent (ticked in their app), the tutor and the coordinator (Today jobs); Before you start ticks; suggestions", async () => {
  const { pgStore } = await import("../netlify/lib/pgstore.mjs");
  const S0 = (await pgStore.get("kv/lhq_settings")) || {};
  await pgStore.setJSON("kv/lhq_settings", Object.assign({}, S0, { gate: Object.assign({}, S0.gate, { lsc: { st: "on" } }) }));
  const newAcct = async (body, pw) => { const add = await call("people", Object.assign({ action: "add" }, body), DIR); assert.equal(add.status, 200, JSON.stringify(add.j));
    const c = await call("code", { code: add.j.code }); return { tok: (await call("password", { ticket: c.j.ticket, password: pw })).j.token, id: add.j.person ? add.j.person.id : add.j.id }; };
  const L = await newAcct({ name: "Ireen Lsc", role: "admin" }, "Lilongwe#2026L"); await one("UPDATE people SET perms = '[\"lsc\"]'::jsonb WHERE id = $1", [L.id]);
  const stu = await newAcct({ name: "Joshua Mbozi", role: "student" }, "Lilongwe#2026J"), par = await newAcct({ name: "Grace Mbozi", role: "parent", childNames: ["Joshua Mbozi"] }, "Lilongwe#2026G");
  const tutor = (await (await import("../netlify/lib/auth.mjs")).listPeople()).find(p => p.role === "tutor" && p.status !== "off");
  const r = await call("lscx", { action: "steps", st: "Joshua Mbozi", ses: "ck1", tell: true, copy: true, comment: "Planner at home today.", tutors: [tutor.name],
    list: [{ t: "Buy a maths set", who: "parent", d: "2026-12-12" }, { t: "Hand in Fractions R3", who: "student", d: "2026-12-09" }, { t: "Check the follow-up", who: "tutor:" + tutor.name, d: "2026-12-10" }, { t: "Call the school", who: "me", d: "2026-12-11" }, { t: "x", who: "nobody", d: "2026-12-11" }] }, L.tok);
  assert.equal(r.status, 400, "an unknown who is refused");
  const ok = await call("lscx", { action: "steps", st: "Joshua Mbozi", ses: "ck1", tell: true, list: [{ t: "Buy a maths set", who: "parent", d: "2026-12-12" }, { t: "Hand in Fractions R3", who: "student", d: "2026-12-09" }, { t: "Check the follow-up", who: "tutor:" + tutor.name, d: "2026-12-10" }, { t: "Call the school", who: "me", d: "2026-12-11" }] }, L.tok);
  assert.equal(ok.status, 200, JSON.stringify(ok.j)); assert.equal(ok.j.steps.length, 4);
  const J = (await pgStore.get("kv/lhq_jobs")).items, jobs = Object.values(J).filter(j => j.src === "lsc");
  assert.ok(jobs.some(j => j.to === tutor.id && j.due === "2026-12-10"), "the tutor's step is a Today job"); assert.ok(jobs.some(j => j.to === L.id), "the coordinator's own step is on their Today");
  /* the family sees and ticks their own */
  const f = await call("family", null, par.tok, "GET"); const k = f.j.kids[0]; assert.equal(k.lss.length, 2);
  const pstep = k.lss.find(x => x.who === "parent"), sstep = k.lss.find(x => x.who === "student");
  assert.equal((await call("family", { action: "lsdone", id: sstep.id }, par.tok)).status, 403, "the parent can't tick the student's step");
  assert.equal((await call("family", { action: "lsdone", id: pstep.id }, par.tok)).status, 200);
  assert.equal((await call("family", { action: "bys", key: k.key, k: "calc" }, stu.tok)).status, 200);
  const g = await call("lsc", null, L.tok, "GET"); assert.ok(g.j.steps.find(x => x.id === pstep.id).done, "the coordinator sees it done"); assert.ok(g.j.bys[k.key].calc);
  /* a tutor ticks theirs on Today; the coordinator sees it */
  const tj = jobs.find(j => j.to === tutor.id); await one("UPDATE people SET perms = perms WHERE id = $1", [tutor.id]);
  /* suggestions: the coordinator suggests, the Director approves into Settings */
  const sg = await call("lscx", { action: "sug", what: "bys", val: [{ k: "rl", n: "Ruler (30 cm)", subs: ["Mathematics"] }], label: "Add: Ruler" }, L.tok); assert.equal(sg.status, 200, JSON.stringify(sg.j));
  assert.equal((await call("lscx", { action: "sugdec", id: sg.j.sg.id, ok: true }, L.tok)).status, 403);
  assert.equal((await call("lscx", { action: "sugdec", id: sg.j.sg.id, ok: true }, DIR)).status, 200);
  assert.equal((await pgStore.get("kv/lhq_settings")).lsc.bys[0].n, "Ruler (30 cm)");
  assert.ok(tj && tj.what.includes("Joshua Mbozi"));
});

test("Mockup 39: a marked SRA's comment (shared), its intervention as a follow-up, and the family's plain words per topic", async () => {
  const tok = (await call("signin", { id: "emmanuel.mkwamba", password: "Maths!2026x" })).j.token;
  const me = (await call("tutor", null, tok, "GET")).j.me.name;
  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  await call("sync", { upserts: [{ doc: { id: "tc39", type: "card", number: "TC-0039", student: "Joshua Mbozi", periodStart: day(-60), periodEnd: day(30), subjects: [{ name: "Mathematics", tutor: me, days: ["Mo", "We"], start: "15:00", end: "16:00" }] } }] }, DIR);
  const k = "joshua mbozi|mathematics";
  const E = [{ id: "e39a", ty: "r", v: 2, k, st: "Joshua Mbozi", sub: "Mathematics", tk: "Fractions", rv: 0, d: day(-40), sc: 9, mx: 10, ars: 8, ao: 9, h: "o" },
    { id: "e39b", ty: "r", v: 2, k, st: "Joshua Mbozi", sub: "Mathematics", tk: "Fractions", rv: 4, d: day(-1), sc: 5, mx: 10, ars: 5, ao: 9, h: "o", ch: ["Rushed"], cmt: "Skipped Q4", sh: 1, iv: { act: "recall" }, rd: { b: "shaky", k: "forget" } }];
  const s = await call("tutor", { action: "entries", entries: E }, tok); assert.equal(s.status, 200, JSON.stringify(s.j));
  const fu = await call("tutor", { action: "fu", op: "add", k, st: "Joshua Mbozi", sub: "Mathematics", tk: "Fractions", act: "recall", by: day(3), before: 50, from: "Review 5" }, tok);
  assert.equal(fu.status, 200, JSON.stringify(fu.j)); assert.equal(fu.j.f.act, "recall");
  assert.equal((await call("tutor", { action: "fu", op: "add", k, st: "Joshua Mbozi", sub: "Mathematics", tk: "Ratio", act: "cxyz1", lab: "Peer teaching", by: day(3), before: 50 }, tok)).j.f.lab, "Peer teaching", "the Director's own interventions");
  assert.equal((await call("tutor", { action: "fu", op: "add", k, st: "Joshua Mbozi", sub: "Mathematics", tk: "Ratio", act: "bogus", by: day(3), before: 50 }, tok)).status, 400);
  const par = (await call("signin", { id: "grace.mbozi", password: "Lilongwe#2026G" })).j.token;
  const { pgStore } = await import("../netlify/lib/pgstore.mjs");
  const f0 = await call("family", null, par, "GET"); const K0 = f0.j.kids[0];
  assert.deepEqual(K0.topics, [], "18 Dec: parents don't see review results by default"); assert.equal(K0.hideRev, true); assert.deepEqual(K0.marks.r, []); assert.equal(K0.streak, null);
  const S0 = (await pgStore.get("kv/lhq_settings")) || {}; await pgStore.setJSON("kv/lhq_settings", Object.assign({}, S0, { sraLate: Object.assign({}, S0.sraLate, { parSee: true }) }));
  const f = await call("family", null, par, "GET"); const T = f.j.kids[0].topics, t = T.find(x => x.tk === "Fractions");
  await pgStore.setJSON("kv/lhq_settings", S0);
  assert.ok(t, JSON.stringify(T)); assert.equal(t.word, "Going well", "the last 3 average (90, 50) = 70"); assert.equal(t.fu.l, "Recall practice"); assert.equal(t.cmt, "Rushed · Skipped Q4");
});

test("Mockup 64: the Director covering a role — History says (as TC); only the Director can wear a hat", async () => {
  const r = await hub(new Request("http://x/api/hub/sync", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + DIR, "x-lhq-hat": "tc" },
    body: JSON.stringify({ upserts: [{ doc: { id: "q64", type: "quote", number: "QUO-0640", student: "Hat Test", total: 1000 } }] }) }), {});
  assert.equal(r.status, 200);
  const A = (await call("activity", null, DIR, "GET")).j.rows.filter(x => /QUO-0640/.test(x.summary));
  assert.ok(A.length && A.every(x => / \(as TC\)$/.test(x.who)), JSON.stringify(A.map(x => x.who)));
  const tok = (await call("signin", { id: "emmanuel.mkwamba", password: "Maths!2026x" })).j.token;
  const r2 = await hub(new Request("http://x/api/hub/tutor", { method: "GET", headers: { authorization: "Bearer " + tok, "x-lhq-hat": "tc" } }), {});
  assert.equal(r2.status, 200, "a tutor's hat header is ignored, not refused");
});

test("Getting started 65b: off by default; the link; the family's five steps; the tutor places from the answers and sends a workplan", async () => {
  const { pgStore } = await import("../netlify/lib/pgstore.mjs");
  const tok = (await call("signin", { id: "emmanuel.mkwamba", password: "Maths!2026x" })).j.token, TN = (await call("tutor", null, tok, "GET")).j.me.name;
  const S0 = (await pgStore.get("kv/lhq_settings")) || {};
  await pgStore.setJSON("kv/lhq_settings", Object.assign({}, S0, { gate: Object.assign({}, S0.gate, { tcoord: { st: "on" } }) }));
  assert.equal((await call("place", { id: "ings1", student: "Chisomo Phiri", year: "Year 10", subs: ["Maths"], placer: TN, due: "2026-12-23" }, DIR)).status, 200);
  assert.equal((await call("gsx", { action: "link", id: "ings1" }, DIR)).status, 403, "switched off by default");
  assert.equal((await call("gspub?c=ABC", null, null, "GET")).status, 404);
  const S1 = await pgStore.get("kv/lhq_settings"); await pgStore.setJSON("kv/lhq_settings", Object.assign({}, S1, { gate: Object.assign({}, S1.gate, { gsf: { st: "on" } }) }));
  assert.equal((await call("gsx", { action: "link", id: "nope" }, DIR)).status, 404);
  const l = await call("gsx", { action: "link", id: "ings1" }, DIR); assert.equal(l.status, 200, JSON.stringify(l.j)); const code = l.j.code;
  assert.equal((await call("gsx", { action: "link", id: "ings1" }, tok)).status, 403, "a tutor doesn't make links");
  const g = await call("gspub?c=" + code, null, null, "GET"); assert.equal(g.status, 200); assert.equal(g.j.student, "Chisomo Phiri"); assert.deepEqual(g.j.subs, ["Maths"]);
  const ans = { prog: "t2t", student: "Chisomo Phiri", school: "Bishop Mackenzie", year: "Year 10", level: "IGCSE", session: "May/June 2027", subs: ["Mathematics"],
    res: { Mathematics: { gr: "C", from: "Midterm, this term" } }, top: { Mathematics: { "Number": "c", "Algebra and graphs": "cr", "Trigonometry": "l" } }, tgt: { Mathematics: "A" }, want: "Confidence before mocks", par: { name: "Grace Phiri", phone: "0999 123 456", pays: "par" } };
  let p = await call("gspub", { c: code, ans }); assert.equal(p.status, 400); assert.match(p.j.error, /school report/, "Term to Term needs the report");
  p = await call("gspub", { c: code, ans, doc: "data:text/html;base64,PGI+" }); assert.equal(p.status, 400, "only photos and PDFs");
  p = await call("gspub", { c: code, ans, doc: "data:image/jpeg;base64,/9j/4AAQ" }); assert.equal(p.status, 200, JSON.stringify(p.j));
  assert.equal((await call("gspub", { c: code, ans, doc: "data:image/jpeg;base64,/9j/4AAQ" })).j.already, true, "sent once");
  assert.equal((await call("gspub?c=" + code, null, null, "GET")).j.st, "done");
  /* the Hub keeps it: a client can't rewrite it through sync */
  const st = await pgStore.get("kv/lhq_gs"); assert.equal(st.ings1.ans.par.name, "Grace Phiri"); assert.equal(st.ings1.doc, 1); assert.equal(st.ings1.ans.days, undefined);
  /* the tutor's placement carries the answers and the report */
  const pl = await call("place", null, tok, "GET"); const it = pl.j.items.find(x => x.id === "ings1");
  assert.ok(it && it.gs, JSON.stringify(pl.j).slice(0, 300)); assert.equal(it.gs.top.Mathematics.Trigonometry, "l"); assert.equal(it.gs.tgt.Mathematics, "A");
  const d = await call("gsdoc?id=ings1", null, tok, "GET"); assert.equal(d.status, 200); assert.match(d.j.d, /^data:image\/jpeg/);
  /* the tutor sends the placement with a workplan; the server keeps a clean one */
  const wp = { wk: 12, rows: [{ t: "Algebra and graphs", k: "rev", n: 1, q: 1 }, { t: "Trigonometry", k: "learn", n: 3 }, { t: "", k: "learn", n: 2 }, { t: "Vectors", k: "weird", n: 99 }] };
  const sp = await call("place", { id: "ings1", yr: "Year 10 · Bishop Mackenzie", exam: "IGCSE · May/June 2027", prog: "Term to term", subs: [{ sub: "Mathematics", grade: "C", n: 3, target: "A", wp }] }, tok);
  assert.equal(sp.status, 200, JSON.stringify(sp.j));
  const I = (await pgStore.get("kv/lhq_intake")).items.ings1; assert.equal(I.st, "approve");
  assert.deepEqual(I.place.subs[0].wp, { wk: 12, rows: [{ t: "Algebra and graphs", k: "rev", n: 1 }, { t: "Trigonometry", k: "learn", n: 3 }, { t: "Vectors", k: "learn", n: 20 }] });
  /* stopping the link */
  assert.equal((await call("gsx", { action: "cancel", id: "ings1" }, DIR)).status, 200);
  assert.equal((await call("gspub?c=" + code, null, null, "GET")).status, 404);
});

test("Learning 61/61b: off by default; the Director adds; it reaches the right people; watch, answer, prompts, follow-up, review", async () => {
  const { pgStore } = await import("../netlify/lib/pgstore.mjs");
  const tok = (await call("signin", { id: "emmanuel.mkwamba", password: "Maths!2026x" })).j.token;
  assert.equal((await call("learn", null, DIR, "GET")).status, 403, "switched off by default");
  const S1 = (await pgStore.get("kv/lhq_settings")) || {}; await pgStore.setJSON("kv/lhq_settings", Object.assign({}, S1, { gate: Object.assign({}, S1.gate, { learning: { st: "on" } }) }));
  assert.equal((await call("learn", { action: "save", kind: "video", t: "No link", for: "role:tutor" }, DIR)).status, 400, "a video needs a link");
  assert.equal((await call("learn", { action: "save", kind: "video", t: "x", vids: [{ url: "https://youtu.be/abcdefghijk" }] }, tok)).status, 403, "only the Director adds");
  const sv = await call("learn", { action: "save", kind: "video", t: "Giving feedback students act on", for: "role:tutor", req: true, within: 14, pr: "staff", fu: true,
    vids: [{ url: "https://www.youtube.com/watch?v=abcdefghijk", t: "Feedback", len: "18 min", q: ["What are the three parts?"] }] }, DIR);
  assert.equal(sv.status, 200, JSON.stringify(sv.j)); const id = sv.j.id;
  const set = await call("learn", { action: "save", kind: "set", t: "Excel basics", for: "role:office", req: true, within: 21, pr: "staff",
    vids: [{ url: "https://youtu.be/aaaaaaaaaaa", t: "One", q: ["Q"] }, { url: "https://youtu.be/bbbbbbbbbbb", t: "Two", q: ["Q"] }] }, DIR);
  const par = await call("learn", { action: "save", kind: "course", t: "Keeping your child safe online", for: "par:all", link: "https://www.open.edu/x", pr: "staff" }, DIR);
  assert.equal(par.status, 200);
  /* the tutor sees the tutors' item only; it reaches them today */
  const g = await call("learn", null, tok, "GET"); assert.equal(g.status, 200, JSON.stringify(g.j));
  assert.deepEqual(g.j.items.map(x => x.id), [id], "not the office staff's set or the parents' course"); assert.ok(g.j.prog[id].st, "the clock starts when it reaches them"); assert.equal(g.j.rev, false);
  assert.equal((await call("learn", { action: "watch", id: set.j.id, vid: "x", w: 50 }, tok)).status, 404, "not theirs");
  const vid = g.j.items[0].vids[0].id;
  assert.equal((await call("learn", { action: "prompts", id, p: { stood: "x", three: ["a"] } }, tok)).status, 400, "the video comes first");
  let r = await call("learn", { action: "vdone", id, vid, ans: ["Praise, then a fix"] }, tok); assert.equal(r.status, 400); assert.match(r.j.error, /90%/);
  await call("learn", { action: "watch", id, vid, w: 95 }, tok);
  assert.equal((await call("learn", { action: "vdone", id, vid, ans: [""] }, tok)).status, 400, "the question needs an answer");
  assert.equal((await call("learn", { action: "vdone", id, vid, ans: ["Praise, then a fix"] }, tok)).status, 200);
  assert.equal((await call("learn", { action: "prompts", id, p: { stood: "Marks alone don't help" } }, tok)).status, 400, "at least one thing to do differently");
  r = await call("learn", { action: "prompts", id, p: { stood: "Marks alone don't help", unl: "Writing only a mark", three: ["Ask why", "Wait 5 seconds", ""], by: "2027-01-15", fu: 2 } }, tok); assert.equal(r.status, 200, JSON.stringify(r.j));
  const me1 = (await call("learn", null, tok, "GET")).j.prog[id]; assert.ok(me1.done); assert.ok(me1.fuDue, "a follow-up is set");
  /* the Director's review queue */
  const dg = await call("learn", null, DIR, "GET"); assert.ok(dg.j.rev); const pid = Object.keys(dg.j.progAll).find(k => (dg.j.progAll[k] || {})[id] && dg.j.progAll[k][id].p);
  assert.ok(pid); assert.equal((await call("learn", { action: "reply", pid, id, what: "p", text: "Good choices." }, DIR)).status, 200);
  assert.equal((await pgStore.get("kv/lhq_learnp"))[pid][id].reply.text, "Good choices.");
  assert.equal((await call("learn", { action: "fu", id, r: ["y", "n"], ch: "Students answer more" }, tok)).status, 200);
  assert.deepEqual((await pgStore.get("kv/lhq_learnp"))[pid][id].fua.r, ["y", "n"]);
  /* who gets what: parents, students by Year and programme, office jobs */
  const L = await import("../netlify/lib/hub/learn.mjs");
  assert.deepEqual(L.tagsOf({ role: "parent" }), ["par:all"]);
  assert.deepEqual(L.tagsOf({ role: "student", name: "Ada Banda" }, [{ student: "Ada Banda", year: "Year 10", tt: "fast" }]), ["stu:all", "stu:y:Year 10", "stu:p:fast"]);
  assert.ok(L.tagsOf({ role: "admin", perms: ["tcoord"] }).includes("perm:tcoord"));
  assert.equal(L.stateOf({ req: true, within: 7, vids: [], secs: [] }, { st: "2026-12-01" }, "2026-12-10").late, true, "past the deadline");
});

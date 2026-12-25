/* Any job to anyone (Mockup 70): a job adds its access while held, never stored; the tables match; locks. */
import test from "node:test";
import assert from "node:assert/strict";
import { JOB_PERMS, can, jobPerms, pub, setJobs } from "../netlify/lib/hub/core.mjs";
const X = (await import("../site/jobs.js")).default || globalThis.JOBX;
const far = "2099-01-01", past = "2000-01-01";

test("the page and the server list the same jobs and access", () => {
  assert.deepEqual(Object.fromEntries(X.LIST.map(j => [j[0], j[3]])), JOB_PERMS);
});

test("a job adds its access while held, and only to office staff", () => {
  const maureen = { id: "m", role: "admin", perms: ["content"] }, tutor = { id: "t", role: "tutor", perms: [] };
  setJobs({ tt: { to: "m", until: far }, mu: { to: "t" } });
  assert.ok(can(maureen, "moveclass")); assert.ok(can(maureen, "classes")); assert.ok(!can(maureen, "quotes"));
  assert.deepEqual(jobPerms(tutor), []); assert.ok(!can(tutor, "classes"));
  const P = pub(maureen); assert.ok(P.perms.includes("classes")); assert.deepEqual(P.jperm.sort(), ["classes", "moveclass"]); assert.deepEqual(P.jobs, ["tt"]);
  assert.deepEqual(maureen.perms, ["content"], "never stored");
});

test("after its end date the job gives nothing", () => {
  const p = { id: "m", role: "admin", perms: [] }; setJobs({ tt: { to: "m", until: past } });
  assert.ok(!can(p, "classes")); assert.deepEqual(pub(p).jperm, []);
  setJobs({});
});

test("held, jobsOf and locks on the page", () => {
  const set = { jobs: { print: { to: "m", until: "" }, cmp: { to: "m", until: past } } };
  assert.deepEqual(X.jobsOf(set, "m", "2026-12-25"), ["print"]); assert.deepEqual(X.permsOf(set, "m", "2026-12-25"), ["content"]);
  assert.match(X.lockWhy("cmp", { name: "Grace Phiri", role: "admin", tutor: true }), /teaches/);
  assert.equal(X.lockWhy("cmp", { name: "A", role: "admin" }), null);
  assert.match(X.lockWhy("mu", { name: "T", role: "tutor" }), /office/);
});

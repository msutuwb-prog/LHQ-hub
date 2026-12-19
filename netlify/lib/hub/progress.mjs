/* LHQ Hub › My progress (Mockup 46, approved 10 Dec 2026).
   For one student, per subject: how much of the syllabus is Taught and Secure, and each topic's ARS and SRA averages from
   LHQ marks (tutor-marked; self-marked kept apart), the latest marks, where the topic is up to, any retest, and the
   objective-by-review grid behind it. Pure: the caller passes what it has already read.

   Taught: a syllabus topic with a Learning Day that has happened. A chapter with sub-topics counts in proportion to its
   sub-topics taught (a tutor may log the chapter, or its sub-topics one by one). Core students leave out Extended-only
   sub-topics. Secure: the same, for topics that passed the last review (tutor-marked). Topics not in the syllabus are
   listed as own topics and left out of both. */

const nk = s => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
const pcOf = (a, b) => a != null && a !== "" && +b > 0 ? Math.round(+a / +b * 100) : null;
const avg = L => { const V = L.filter(v => v != null); return V.length ? Math.round(V.reduce((x, y) => x + y, 0) / V.length) : null; };

/* the syllabus for a card subject: chapters (with their sub-topics for the student's tier) and single topics */
export function syllabusOf(TC, x) {
  if (!TC || !x || !x.list || !TC.cardTopicSet) return null;
  const set = TC.cardTopicSet(x.list); if (!set) return null;
  const tier = TC.cardTier ? TC.cardTier(x) : "";
  const L = TC.cardEntries(set).filter(e => e.kind !== "group").map(e => e.kind === "chapter"
    ? { t: e.t, sub: (TC.cardSubsFor ? TC.cardSubsFor(e, tier) : e.sub).map(s => s.t) }
    : { t: e.t, sub: null }).filter(e => !e.sub || e.sub.length);
  return { code: set.code || "", tier, topics: L };
}

/* one subject. it: schedule item (k, sub, x); S: SRA build for the student (all subjects); ent: the student's log entries;
   fu: follow-ups; obj: topic objectives (lhq_obj); last: SRA.LAST; t: today */
export function subjectProgress({ it, TC, S, ent, fu, obj, last, t }) {
  const syl = syllabusOf(TC, it.x), mine = S.filter(x => x.k === it.k);
  const taughtSet = new Set(mine.filter(x => x.stage === 0 && x.learnt && x.learnt <= t).map(x => nk(x.topic)));
  const byTopic = new Map(); mine.forEach(x => { const id = nk(x.topic); const o = byTopic.get(id) || { tk: x.topic, of: 0, done: 0, secure: false, stage: -1, extra: false }; o.of++;
    if (x.status === "in") { o.done++; if (!x.runup && x.stage > o.stage) { o.stage = x.stage; o.extra = !!x.extra; } if (x.extra && x.secure === false) o.needs = true; }
    if (x.secure === true) o.secure = true; else if (x.secure === "self" && !o.secure) o.secure = "self"; byTopic.set(id, o); });
  const secSet = new Set([...byTopic.entries()].filter(([, o]) => o.secure === true).map(([id]) => id));
  /* Taught and Secure against the syllabus */
  let tot = 0, tau = 0, sec = 0; const inSyl = new Set(), notStarted = [];
  (syl ? syl.topics : []).forEach(e => { tot++; const ids = e.sub ? e.sub.map(nk) : []; [nk(e.t), ...ids].forEach(id => inSyl.add(id));
    const part = set => set.has(nk(e.t)) ? 1 : ids.length ? ids.filter(id => set.has(id)).length / ids.length : 0;
    const a = part(taughtSet), b = part(secSet); tau += a; sec += b; if (!a) notStarted.push(e.t); });
  /* each topic logged: averages from tutor marks, latest, state, retest, grid */
  const R = ent.filter(e => e && !e.x && e.ty === "r" && e.k === it.k && e.h !== "m" && !e.self && pcOf(e.sc, e.mx) != null);
  const topics = [...taughtSet].map(id => { const o = byTopic.get(id) || { tk: id }, M = R.filter(e => nk(e.tk) === id).sort((a, b) => (+a.rv || 0) - (+b.rv || 0) || String(a.d).localeCompare(String(b.d)));
    const aPc = e => e.na ? null : pcOf(e.ars, e.ao), L0 = M[M.length - 1];
    const ob = (obj || {})[nk(it.sub) + "|" + id], lab = ob && (ob.l || []).length ? ob.l : null;
    const grid = M.filter(e => e.qm && e.qx).map(e => ({ rv: +e.rv || 0, q: e.qx.map((m, i) => pcOf(e.qm[i], m)), a: aPc(e), s: pcOf(e.sc, e.mx) }));
    const F = (fu || []).filter(f => f && !f.x && f.k === it.k && nk(f.tk) === id && f.act === "retest" && f.res).sort((a, b) => (b.res.at || 0) - (a.res.at || 0))[0];
    const st = o.secure === true ? "secure" : o.secure === "self" ? "self" : o.stage > last ? (o.needs ? "needs" : "extra") : M.length ? "rev" : "new";
    /* for the topic path (19 Dec): the Learning Day, the next review, and the chapter it belongs to */
    const its0 = mine.filter(x => nk(x.topic) === id), ld = its0.map(x => x.learnt).filter(Boolean).sort()[0], nx = its0.filter(x => x.status !== "in" && x.doOn).map(x => x.doOn).sort()[0];
    const chap = syl ? (syl.topics.find(e => nk(e.t) === id || (e.sub || []).some(s0 => nk(s0) === id)) || {}).t : undefined;
    return { tk: o.tk || (M[0] || {}).tk || id, own: !!syl && !inSyl.has(id), st, sd: st === "secure" && L0 ? L0.d : undefined, ld, nx, chap, rv: o.stage >= 0 ? Math.min(o.stage, last) + 1 : 0, of: last + 1,
      aA: avg(M.map(aPc)), aS: avg(M.map(e => pcOf(e.sc, e.mx))), lA: L0 ? aPc(L0) : null, lS: L0 ? pcOf(L0.sc, L0.mx) : null,
      rt: F ? { a: F.res.apc != null ? F.res.apc : null, s: F.res.pc != null ? F.res.pc : null, d: F.res.d } : null,
      g: lab || grid.length ? { l: lab || (grid[0] ? grid[0].q.map((x, i) => "Q" + (i + 1)) : []), f: ob ? ob.f || [] : [], c: grid } : null };
  }).sort((a, b) => ({ secure: 3, self: 2 }[a.st] || 0) - ({ secure: 3, self: 2 }[b.st] || 0) || String(a.tk).localeCompare(String(b.tk)));
  return { k: it.k, sub: it.sub, code: syl ? syl.code : "", tier: syl ? syl.tier : "", total: tot,
    taught: tot ? Math.round(tau / tot * 100) : null, secure: tot ? Math.round(sec / tot * 100) : null,
    nTaught: Math.round(tau * 10) / 10, nSecure: Math.round(sec * 10) / 10, topics, notStarted, order: syl ? syl.topics.map(e => e.t) : [] };
}

/* own marks: the student's self-marked reviews, apart from LHQ's */
export function ownMarks(sras) {
  const L = (sras || []).filter(x => x.self);
  return { n: L.length, aS: avg(L.map(x => pcOf(x.self.sc, x.self.mx))), aA: avg(L.map(x => x.self.na ? null : pcOf(x.self.ars, x.self.ao))) };
}

/* Streaks (Mockup 47, decided 10 Dec). Both count LHQ's real habit, not opening the app.
   Review streak: reviews in a row (by their day) handed in on time with the ARS and the SRA. Excused late reasons and dates the
   tutor moved count as on time (the schedule already says so); a review not yet past its hand-in day waits; Self Mark and reviews
   done at home don't count. Weekly streak: finished weeks in a row where every review due was done on time; weeks with nothing
   due (holidays) pause it. Best kept; milestones at 5, 10, 25 and 50 reviews with the day each was reached. */
const MILES = [5, 10, 25, 50];
const monday = d => { const x = new Date(d + "T12:00:00Z"), w = (x.getUTCDay() + 6) % 7; x.setUTCDate(x.getUTCDate() - w); return x.toISOString().slice(0, 10); };
export function streaks(S, t) {
  const L = (S || []).filter(x => x && !x.pack && !x.runup && x.doOn && x.doOn <= t && !(x.handed && x.handed.self))
    .map(x => { const done = x.status === "in"; const ok = done && x.onTime && !(x.handed && x.handed.na);
      const wait = !done && x.due && x.due >= t; return { d: x.doOn, ok, wait }; })
    .filter(x => !x.wait).sort((a, b) => a.d.localeCompare(b.d));
  let run = 0, best = 0; const ms = [];
  L.forEach(x => { if (x.ok) { run++; if (run > best) best = run; if (MILES.includes(run) && !ms.some(m => m.n === run)) ms.push({ n: run, d: x.d }); } else run = 0; });
  /* weeks: finished ones only (the week before this one and earlier) */
  const thisW = monday(t), W = new Map(); L.forEach(x => { const w = monday(x.d); if (w >= thisW) return; const o = W.get(w) || { ok: 0, n: 0 }; o.n++; if (x.ok) o.ok++; W.set(w, o); });
  const weeks = []; let wrun = 0, wbest = 0;
  for (let i = 52; i >= 1; i--) { const x = new Date(thisW + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() - 7 * i); const w = x.toISOString().slice(0, 10), o = W.get(w);
    const s = !o ? "p" : o.ok === o.n ? "y" : "n"; if (s === "y") { wrun++; if (wrun > wbest) wbest = wrun; } else if (s === "n") wrun = 0; weeks.push(s); }
  return { run, best, weeks: wrun, wbest, last12: weeks.slice(-12), ms: ms.filter(m => m.n <= best) };
}

/* Two more streaks (Mockup 66, decided 18 Dec). No freezes: a miss starts it again; days with nothing (weekends, holidays) and
   excused days only pause them. ARS with every SRA: tutor-marked reviews in a row where the ARS was handed in with the SRA.
   Sessions on time: sessions in a row the student came to on time, from the session log (late breaks it; absent breaks it
   unless excused; cancelled or moved by LHQ pauses it). */
export function streaks2(ent, t) {
  const run = L => { let r = 0, b = 0; L.forEach(ok => { if (ok) { r++; if (r > b) b = r; } else r = 0; }); return { run: r, best: b }; };
  const E = (ent || []).filter(e => e && !e.x && e.d && e.d <= t);
  const R = E.filter(e => e.ty === "r" && e.h !== "m" && !e.self && pcOf(e.sc, e.mx) != null).sort((a, b) => String(a.d).localeCompare(String(b.d)) || (a.at || 0) - (b.at || 0));
  const S = E.filter(e => e.ty === "s" && !["cancelled", "moved"].includes(e.a) && !(e.a === "absent" && (e.ex || e.why === "excused")))
    .sort((a, b) => String(a.d + (a.t1 || "")).localeCompare(String(b.d + (b.t1 || ""))));
  return { ars: run(R.map(e => !e.na && pcOf(e.ars, e.ao) != null)), time: run(S.map(e => ["attended", "present", "together"].includes(e.a || "attended"))) };
}

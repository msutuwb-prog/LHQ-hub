/* LHQ Hub › the LHQ Learn and Study System's spaced review. One schedule, worked out the same way for tutors, students, parents and LHQ.
   A topic's Learning Day is the session where the tutor marked it finished. It is Review 1; the later reviews come at the
   programme's spacing ("do on"): Term to term, Holiday and Marathon 2, 5, 14 and 45 days; Fast track 1, 3, 7, 14, 30 and 60
   (18 Dec 2026; Settings can change each, and the TC can set a Custom spacing on a student's subject). Each review is the topic's Active Recall Sheet (ARS, the same each time) and that review's Spaced
   Repetition Assessment (SRA 1–7). A sheet for a day with no session is handed out at the session before ("give on").
   Rule of 6 Dec 2026: due the day after its date (or after it was given, if later). Not in by then: not handed in.
   Handed in later: late, with a reason; "Weekend" is excused. Dates never move, except when the tutor couldn't give it:
   the tutor moves that review and says why. The last review at or above both Secure marks (ARS 80%, SRA 70%):
   the topic is Secure. Below them: a follow-up, then one extra review 14 days later; still below: "Needs work" (no more SRAs).
   Works on plain data so any page can use it: entries (tutors' logs) and roster items ({k, days, card period}). */
(typeof window !== "undefined" ? window : globalThis).SRA = (function(){
  const STAGES = [{n: 0, l: 'Review 1', d: 0}, {n: 1, l: 'Review 2', d: 1}, {n: 2, l: 'Review 3', d: 3}, {n: 3, l: 'Review 4', d: 7}, {n: 4, l: 'Review 5', d: 14}, {n: 5, l: 'Review 6', d: 30}, {n: 6, l: 'Review 7', d: 60}];
  const LAST = 6, EXTRA = 14;   // LAST: the longest spacing's last review (Fast track); each item has its own (x.last)
  /* late hand-in reasons; excused ones don't count against the student. Settings can replace both (lhq_settings.sraLate). */
  const REASONS = ['Weekend', 'Sick', 'School workload', 'Forgot', 'Lost the sheet', 'Other'], EXCUSED = ['Weekend'], SECURE = 70;
  const RUNUP = 0;   // Secure topics coming back once before the first paper: off (18 Dec: no more SRAs once Secure); Settings can turn it on
  /* review spacing by programme: days after the Learning Day (0) */
  const SEQ = {term: [0, 2, 5, 14, 45], fast: [0, 1, 3, 7, 14, 30, 60], hol: [0, 2, 5, 14, 45], mara: [0, 2, 5, 14, 45]};
  const okSeq = L => Array.isArray(L) && L.length >= 2 && L.length <= 12 && L[0] === 0 && L.every((v, i) => Number.isInteger(v) && v >= 0 && (i === 0 || v > L[i - 1]));
  let CONF = {reasons: REASONS, excused: EXCUSED, secure: SECURE, arsSecure: 80, runUp: RUNUP, seq: SEQ, parSee: false};
  const setConf = c => { c = c || {}; CONF = {reasons: Array.isArray(c.reasons) && c.reasons.length ? c.reasons : REASONS, excused: Array.isArray(c.excused) ? c.excused : EXCUSED, secure: +c.secure > 0 ? +c.secure : SECURE, arsSecure: c.arsSecure === 0 || c.arsSecure === '0' ? 0 : +c.arsSecure > 0 ? +c.arsSecure : 80, runUp: c.runUp === 0 || c.runUp === '0' ? 0 : +c.runUp > 0 ? +c.runUp : RUNUP,
    seq: Object.fromEntries(Object.keys(SEQ).map(k => [k, okSeq(c.seq && c.seq[k]) ? c.seq[k].slice() : SEQ[k].slice()])), parSee: !!c.parSee}; return CONF; };
  /* an item's programme (from its card's tuition type) and its spacing; a Custom spacing on the card's subject wins */
  const progOf = it => { const t = String((it && (it.pg || it.ct)) || '').toLowerCase(); return t === 'fast' ? 'fast' : t === 'hol' ? 'hol' : t === 'mara' ? 'mara' : 'term'; };
  const parseRevs = v => { if(Array.isArray(v)) return v; const L = String(v || '').split(/[^0-9]+/).filter(Boolean).map(Number); return L.length ? [0].concat(L) : null; };
  const seqOf = it => { const own = it && (it.rev || (it.x && (it.x.rev || parseRevs(it.x.revs)))); return okSeq(own) ? own : CONF.seq[progOf(it)] || SEQ.term; };
  /* the exam date for an item (student + subject): set by whoever has the targets and timetables (EXAMS.firstPaper) */
  let EXOF = null; const useExams = f => { EXOF = typeof f === 'function' ? f : null; };
  const RUN_N = 90;   // a run-up review's stage number (kept apart from the extra reviews)
  const excused = why => !!why && CONF.excused.includes(why);
  const pcOf = r => r && r.sc != null && r.sc !== '' && +r.mx > 0 ? Math.round(+r.sc / +r.mx * 100) : null;
  /* passes the last review (10 Dec): SRA at the Secure mark and the ARS at the ARS Secure mark; no ARS, not Secure */
  const arsPc = r => r && !r.na && r.ars != null && r.ars !== '' && +r.ao > 0 ? Math.round(+r.ars / +r.ao * 100) : null;
  const passes = r => { const p = pcOf(r); if(p == null || p < CONF.secure) return false; const a = arsPc(r); return a != null && a >= CONF.arsSecure; };
  const DAYC = ['Su','Mo','Tu','We','Th','Fr','Sa'];
  const iso = dt => dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
  const parse = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
  const ADD = new Map(), DOW = new Map();   // the same few hundred dates come up again and again: worked out once
  const dayGap = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
  const add = (s, n) => { const k = s + '|' + n; let v = ADD.get(k); if(v === undefined){ const d = parse(s); d.setDate(d.getDate() + n); v = iso(d); if(ADD.size > 50000) ADD.clear(); ADD.set(k, v); } return v; };
  const addMonth = s => { const d = parse(s), day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + 1); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return iso(d); };
  const dow = s => { let v = DOW.get(s); if(v === undefined){ v = DAYC[parse(s).getDay()]; DOW.set(s, v); } return v; };
  const label = n => (STAGES[n] || {}).l || 'Review ' + (n + 1);

  /* is this a session day for the item? (its days, inside its tuition period) */
  const isDay = (it, d) => (it.days || []).includes(dow(d)) && (!it.a || d >= it.a) && (!it.b || d <= it.b);
  const prevDay = (it, d, floor) => { for(let x = d, i = 0; i < 62; i++, x = add(x, -1)){ if(x < floor) return floor; if(isDay(it, x)) return x; } return floor; };
  const nextDay = (it, d) => { for(let x = d, i = 0; i < 62; i++, x = add(x, 1)) if(isDay(it, x)) return x; return d; };

  /* Take-home pack: a period that ends with a real break (no next period, or the next one starts more than 9 days after
     the last session) sends every review dated after the last session home on paper, handed over at that last session.
     A period: {a, b, days}; an item may carry all its periods (it.periods), else its own a/pa, b and days. */
  const BREAK = 9, PER_DAY = 3;   // at most 3 sheets a day in one subject (18 Dec)
  const periodsOf = it => (it.periods && it.periods.length ? it.periods : [{a: it.pa || it.a, b: it.b, days: it.days}]).filter(p => p && p.b).slice().sort((p, q) => String(p.a || '').localeCompare(String(q.a || '')));
  const onDay = (p, d) => (p.days || []).includes(dow(d)) && (!p.a || d >= p.a) && d <= p.b;
  function packFor(it, learnt){
    const P = periodsOf(it), i = P.findIndex(p => (!p.a || learnt >= p.a) && learnt <= p.b); if(i < 0) return null;
    const p = P[i]; let last = null;
    for(let x = p.b, n = 0; n < 400 && (!p.a || x >= p.a); n++, x = add(x, -1)) if(onDay(p, x)){ last = x; break; }
    if(!last || last < learnt) last = learnt;
    const N = P.slice(i + 1).find(q => q.a > p.b); let first = null;
    if(N) for(let x = N.a, n = 0; n < 400 && x <= N.b; n++, x = add(x, 1)) if(onDay(N, x)){ first = x; break; }
    if(first && first <= add(last, BREAK)) return null;   // carries on straight into the next period: SRAs are given as usual
    return {on: last, until: first};
  }
  /* at most 3 sheets a day for one student in one subject: extras move a day earlier (never on or before the hand-over day), else later */
  function spread(list){
    const by = {}; list.filter(x => x.pack).forEach(x => { const s = String(x.st || '').toLowerCase() + '|' + String(x.sub || '').toLowerCase(); (by[s] = by[s] || []).push(x); });
    Object.values(by).forEach(L => {
      const cnt = {}; L.sort((p, q) => p.doOn.localeCompare(q.doOn) || p.sub.localeCompare(q.sub) || p.topic.localeCompare(q.topic) || p.stage - q.stage);
      L.forEach(x => {
        let d = x.doOn;
        if((cnt[d] || 0) >= PER_DAY){
          let e = d; while(e > add(x.pack.on, 1) && (cnt[e] || 0) >= PER_DAY) e = add(e, -1);
          if((cnt[e] || 0) >= PER_DAY){ e = d; while((cnt[e] || 0) >= PER_DAY) e = add(e, 1); }
          x.from = d; x.doOn = d = e;
        }
        cnt[d] = (cnt[d] || 0) + 1;
      });
    });
    return list;
  }

  /* build every SRA for these roster items from these log entries */
  /* each item's last review, kept from the latest build so marks read on their own (Extra vs Review N) */
  const LASTK = new Map(); const lastOf = k => LASTK.has(k) ? LASTK.get(k) : LAST;
  function build(items, entries, today){
    const byK = new Map(items.map(it => [it.k, it])), out = []; items.forEach(it => LASTK.set(it.k, seqOf(it).length - 1));
    const live = entries.filter(e => e && !e.x);
    // Learning Days: the first attended session where a topic was marked finished
    const LD = new Map();
    live.filter(e => e.ty === 's' && Array.isArray(e.fin) && e.fin.length && e.a !== 'absent' && e.a !== 'cancelled')
      .sort((a, b) => a.d.localeCompare(b.d)).forEach(e => e.fin.forEach(t => { const key = e.k + '\u0001' + t; if(!LD.has(key)) LD.set(key, {k: e.k, topic: t, d: e.d, st: e.st, sub: e.sub}); }));
    const outs = new Map();    // packs handed over (ty 'p'): by k + the last session's day
    live.filter(e => e.ty === 'p' && e.k && e.on).forEach(e => outs.set(e.k + '\u0001' + e.on, e));
    const marks = new Map();   // given (ty 'g') and handed in (ty 'r') by k + topic + stage
    const mv = new Map();      // the tutor couldn't give it: that review moves (ty 'g' with mv = the new date, why)
    live.filter(e => e.ty === 'g' && e.mv).sort((a, b) => (a.at || 0) - (b.at || 0)).forEach(e => mv.set(e.k + '\u0001' + e.tk + '\u0001' + e.rv, e));
    live.filter(e => (e.ty === 'g' && !e.mv) || (e.ty === 'r' && e.v === 2)).sort((a, b) => (a.d || '').localeCompare(b.d || '') || (a.at || 0) - (b.at || 0)).forEach(e => { const key = e.k + '\u0001' + e.tk + '\u0001' + e.rv; const m = marks.get(key) || {}; if(e.ty === 'g') m.g = e; else m.r = e; marks.set(key, m); });   // the latest wins
    /* the run-up: Secure topics of a subject with a known first paper, spread across the run-up window (not the last 2 days) */
    const RU = new Map();
    if(EXOF && CONF.runUp > 0){ const sec = new Map();
      LD.forEach(x => { const L0 = seqOf(byK.get(x.k) || {}).length - 1; for(let n = L0; n < L0 + 2; n++){ const r = (marks.get(x.k + '\u0001' + x.topic + '\u0001' + n) || {}).r, p = r && r.h !== 'm' ? pcOf(r) : null; if(p == null) break; if(passes(r) && !r.self){ (sec.get(x.k) || sec.set(x.k, []).get(x.k)).push({x, on: r.d}); break; } } });
      sec.forEach((L, k) => { let ex = null; try{ ex = EXOF(byK.get(k) || {k}); }catch(e){} if(!ex) return; const w = Math.max(1, CONF.runUp - 2), start = add(ex, -CONF.runUp);
        L.sort((a, b) => a.x.d.localeCompare(b.x.d)).forEach((o, i) => { const d = add(start, Math.floor(i * w / L.length)); if(d > o.on) RU.set(k + '\u0001' + o.x.topic, {d, ex}); }); }); }
    LD.forEach(x => {
      const it = byK.get(x.k) || {k: x.k, days: [], st: x.st, sub: x.sub};
      const pk = packFor(it, x.d);
      /* the programme's spacing; the last review below the Secure marks: one extra review 14 days after it was handed in */
      const SQ = seqOf(it), L1 = SQ.length - 1, ST = SQ.map((d, n) => ({n, l: label(n), d}));
      { const r = (marks.get(x.k + '\u0001' + x.topic + '\u0001' + L1) || {}).r, p = r && r.h !== 'm' ? pcOf(r) : null;
        if(p != null && !passes(r)) ST.push({n: L1 + 1, l: 'Extra review', from: r.d, d: EXTRA, extra: true}); }
      const ru = RU.get(x.k + '\u0001' + x.topic); if(ru) ST.push({n: RUN_N, l: 'Run-up review', on: ru.d, runup: true, exam: ru.ex});
      ST.forEach(S => {
        const mvE = mv.get(x.k + '\u0001' + x.topic + '\u0001' + S.n);
        const doOn0 = S.on ? S.on : S.from ? add(S.from, S.d) : S.m ? addMonth(x.d) : add(x.d, S.d), doOn = mvE && mvE.mv > doOn0 ? mvE.mv : doOn0;
        const m = marks.get(x.k + '\u0001' + x.topic + '\u0001' + S.n) || {};
        /* in the take-home pack: after the last session, before any next period, and not given on its own */
        if(pk && S.n > 0 && doOn > pk.on && (!pk.until || doOn < pk.until) && !m.g){
          const o = outs.get(x.k + '\u0001' + pk.on) || null, r = m.r && m.r.h !== 'm' ? m.r : null;
          out.push({k: x.k, st: it.st || x.st, sub: it.sub || x.sub, topic: x.topic, stage: S.n, last: L1, prog: progOf(it), label: S.extra || S.runup ? S.l : label(S.n), rl: S.runup ? 'Run-up' : S.extra ? 'Extra' : 'R' + (S.n + 1), runup: !!S.runup, learnt: x.d, doOn, giveOn: pk.on, due: null,
            status: r ? 'in' : o ? 'home' : 'pack', pack: {on: pk.on, until: pk.until, out: o ? {d: o.d, by: o.tutor || '', at: o.at || 0} : null},
            score: r && r.sc != null && r.sc !== '' ? {sc: r.sc, mx: r.mx} : null, moved: null, given: null, handed: r, paused: false});
          return;
        }
        const giveOn = S.n === 0 ? x.d : isDay(it, doOn) ? doOn : prevDay(it, doOn, mvE ? add(doOn, -14) : x.d);
        const after = !!(it.b && doOn > it.b && !m.g && !m.r);   // after the tuition period: waits for the next one
        // it comes back at the first session after it was given and after its do-on day (given early, it keeps its day)
        /* due the day after its date, or after the day it was given if that was later; the tutor can set another due date when handing it out */
        let st = 'upcoming', due = m.g ? (m.g.due && m.g.due >= m.g.d ? m.g.due : add(m.g.d > doOn ? m.g.d : doOn, 1)) : null, moved = mvE ? {from: doOn0, why: mvE.why || '', by: mvE.tutor || ''} : null;
        if(m.r && m.r.h !== 'm') st = 'in';
        else if(m.g){ if(m.r && m.r.h === 'm' && m.r.d >= m.g.d) due = nextDay(it, add(m.r.d, 1));   // older "moved to the next session" marks still read
          st = today > due ? 'late' : today === due ? 'collect' : 'given'; }   // 'late' = past due and not in: not handed in
        else if(after) st = 'after';
        else if(giveOn < today) st = 'overdue';
        else if(giveOn === today) st = 'give';
        /* late: handed in after the due date, or still out after it; whole days */
        const hIn = m.r && m.r.h !== 'm' ? m.r.d : null, lateBy = due ? Math.max(0, dayGap(due, hIn || (st === 'late' ? today : due))) : 0;
        const why = hIn && lateBy ? (m.r.why || '') : '', exc = excused(why), pc = hIn ? pcOf(m.r) : null;
        out.push({k: x.k, st: it.st || x.st, sub: it.sub || x.sub, topic: x.topic, stage: S.n, label: S.extra || S.runup ? S.l : label(S.n), rl: S.runup ? 'Run-up' : S.extra ? 'Extra' : 'R' + (S.n + 1), runup: !!S.runup, exam: S.exam || null, learnt: x.d, doOn, giveOn, due, status: st, lateBy, why, excused: exc,
          onTime: !!hIn && (!lateBy || exc), extra: !!S.extra, last: L1, prog: progOf(it), secure: S.n >= L1 && !S.runup && pc != null ? (passes(m.r) ? (m.r.self ? 'self' : true) : false) : null,
          score: m.r && m.r.h !== 'm' && m.r.sc != null && m.r.sc !== '' ? {sc: m.r.sc, mx: m.r.mx} : null, moved, given: m.g || null, handed: m.r || null, paused: !!(it.b && it.b < today && !it.next)});
      });
    });
    /* never handed out: after 7 days, or once the topic's next review is due, it's missed. It leaves the tutor's list
       (still counted against "SRAs given on their day") so Give today never piles up. */
    const wk = add(today, -7), nextOn = new Map(out.map(y => [y.k + '\u0001' + y.topic + '\u0001' + y.stage, y.giveOn]));
    out.forEach(x => { const n = nextOn.get(x.k + '\u0001' + x.topic + '\u0001' + (x.stage + 1));   // the next review's own day (not one given at the same session)
      if(x.status === 'overdue' && (x.giveOn < wk || (n && n > x.giveOn && n <= today))) x.status = 'missed'; });
    return spread(out).sort((a, b) => a.giveOn.localeCompare(b.giveOn) || a.topic.localeCompare(b.topic) || a.stage - b.stage);
  }
  /* the packs: one per student + subject + last session, with its sheets in date order.
     soon = days ahead a pack shows before its hand-over day (to print in time); ended packs show until their last sheet. */
  function packs(list, t, soon = 7){
    const by = new Map();
    list.filter(x => x.pack).forEach(x => { const key = x.k + '\u0001' + x.pack.on; if(!by.has(key)) by.set(key, {k: x.k, st: x.st, sub: x.sub, on: x.pack.on, out: x.pack.out, sheets: []}); by.get(key).sheets.push(x); });
    return [...by.values()].map(p => { p.sheets.sort((a, b) => a.doOn.localeCompare(b.doOn) || a.stage - b.stage); p.end = p.sheets[p.sheets.length - 1].doOn; return p; })
      .filter(p => p.on <= add(t, soon) && p.end >= add(t, -7)).sort((a, b) => a.on.localeCompare(b.on) || a.st.localeCompare(b.st) || a.sub.localeCompare(b.sub));
  }
  /* what a tutor does today: hand out, collect, and print for the next session day */
  function today(list, t){
    const live = list.filter(x => !x.paused);
    const give = live.filter(x => x.status === 'give' || x.status === 'overdue');
    const collect = live.filter(x => x.status === 'collect' || x.status === 'late');
    const tomorrow = add(t, 1), next = live.filter(x => x.status === 'upcoming').map(x => x.giveOn).sort()[0];
    const printDay = next && next > t ? next : tomorrow;
    const print = live.filter(x => x.status === 'upcoming' && x.giveOn === printDay);
    const groups = {}; print.forEach(x => { const g = groups[x.topic + '\u0001' + x.stage] = groups[x.topic + '\u0001' + x.stage] || {topic: x.topic, stage: x.stage, label: x.label, sub: x.sub, students: []}; g.students.push(x); });
    return {give, collect, print: Object.values(groups), printDay};
  }
  /* each topic's state: Secure once its last review (or the extra review) passes both marks; the extra review handed in and
     still below them: "Needs work" (no more SRAs; it comes back in assessments) */
  function topics(list){ const by = new Map();
    list.forEach(x => { const key = x.k + '\u0001' + x.topic; const o = by.get(key) || {k: x.k, st: x.st, sub: x.sub, topic: x.topic, learnt: x.learnt, done: 0, of: 0, secure: false, needs: false, last: null};
      o.of++; if(x.status === 'in') o.done++; if(x.secure === true) o.secure = true; else if(x.secure === 'self' && !o.secure) o.secure = 'self'; if(x.stage >= (x.last != null ? x.last : LAST) && !x.runup && x.status === 'in') o.last = x;
      if(x.extra && x.status === 'in' && x.secure === false) o.needs = true; by.set(key, o); });
    by.forEach(o => { if(o.secure) o.needs = false; }); return [...by.values()]; }
  const lateDefault = due => due ? (['Sa', 'Su'].includes(dow(due)) ? 'Weekend' : '') : '';
  return {STAGES, LAST, RUN_N, SEQ, seqOf, progOf, okSeq, lastOf, useExams, build, today, label, add, addMonth, isDay, nextDay, packs, packFor, topics, setConf, conf: () => CONF, excused, lateDefault, dow, pcOf, passes, arsPc};
})();

/* LHQ Hub › Sessions, losses and tutor money (Mockup 27, approved 1–2 Dec 2026). Browser and server (same file).
   Per student and subject: Planned (from the card and invoice), Had, Owed, Left and Behind pace.
   Value of a session = the invoice line ÷ its sessions (after the invoice's discount).
   Every missed session has a reason: student absent, tutor cancelled, LHQ closed, cancelled by the student, not logged.
   Absence with less than 12 h notice counts as delivered (Settings › Sessions and losses: on/off, the hours).
   At the end of a period what's owed is settled: made up by a date, carried to the next card, credited on the next
   invoice, refunded, or written off; it can be split. Sessions the tutor caused that are credited, refunded or written
   off are what the tutor "cost us". They count in KPIs (on by default); taking them off pay is off by default.
   kv lhq_settle: {"cardId|subject": {lines: [{how: make|carry|credit|refund|write, n, d}], v (value each), tn (tutor-caused n), by, at}} */
(function(G){
  const nk = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const num = v => { const n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; };
  const DEF = {late: false, hours: 12, kpi: true, pay: false, ft: {how: 'salary', pct: 50, fixed: 0}, pt: {how: 'none', pct: 50, fixed: 0}, cap: 0, free: 0, never: ['closed', 'student']};
  const rules = set => { const r = Object.assign({}, DEF, ((set || {}).loss) || {}); r.ft = Object.assign({}, DEF.ft, r.ft || {}); r.pt = Object.assign({}, DEF.pt, r.pt || {}); return r; };
  const WHY = {absent: 'Student absent', lateabs: 'Absent, under the notice time', tutor: 'Tutor cancelled', closed: 'LHQ closed or cancelled', student: 'Cancelled by the student', nolog: 'Not logged', short: 'Paid for, not on the timetable'};
  const HOW = {make: 'Make up by a date', carry: 'Carry to the next card', credit: 'Credit on the next invoice', refund: 'Refund', write: 'Write off'};
  const TUTOR = ['tutor', 'nolog'];   // the reasons that are the tutor's

  /* the invoice behind a card, and what one session of a subject is worth */
  const invOf = (card, docs) => card ? (docs || []).find(d => d && !d.del && d.type === 'invoice' && card.ref && nk(d.number) === nk(card.ref)) || null : null;
  function valueOf(card, sub, docs){
    const inv = invOf(card, docs); if(!inv) return 0;
    const L = (inv.items || []), sumL = L.reduce((s, it) => s + num(it.sessions) * num(it.cost), 0); if(!sumL) return 0;
    let disc = inv.discType === 'amt' ? num(inv.discValue) : sumL * num(inv.discValue) / 100; disc = Math.min(Math.max(disc, 0), sumL);
    const it = L.find(x => nk(x.name || x.subject || x.desc) === nk(sub)) || L.find(x => nk(x.name || x.subject || x.desc).includes(nk(sub)));
    if(!it || !num(it.sessions)) return 0; return Math.round(num(it.cost) * (sumL - disc) / sumL);
  }
  /* the notice given for an absence, in hours before the session */
  function noticeH(e, notices, startMin){
    const n = Object.values(notices || {}).find(x => x && !x.x && x.kind === 'abs' && x.d === e.d && nk(x.st) === nk(String(e.k || '').split('|')[0]) && (!x.sub || nk(x.sub) === nk(e.sub)));
    if(!n || !n.at) return null; const [y, m, d] = e.d.split('-').map(Number), at = Date.UTC(y, m - 1, d) + ((startMin != null ? startMin : 8 * 60)) * 60000 - (globalThis.LHQ_TZ_MS || 7200000);   // Malawi is UTC+2
    return (at - n.at) / 3600e3;
  }
  function reasonOf(e, R, notices){
    if(e.a === 'absent'){ if(!R.late) return 'absent'; const h = noticeH(e, notices, G.SCHED ? G.SCHED.mins(e.s || e.t1) : null); return h != null && h >= R.hours ? 'absent' : 'lateabs'; }
    if(e.a === 'cancelled') return e.cb === 'lhq' ? 'closed' : e.cb === 'student' ? 'student' : 'tutor';
    return null;
  }
  /* one student, one subject, one card */
  function item(it, ctx){
    const S = G.SCHED, R = rules(ctx.set), t = ctx.t, T = S.tally(it, ctx.entries || [], t, ctx.cf);
    const card = (ctx.cards || []).find(c => c.id === it.card), v = valueOf(card, it.sub, ctx.docs);
    const E = (T.entries || []).filter(e => !e.mk), by = {absent: 0, lateabs: 0, tutor: 0, closed: 0, student: 0, nolog: 0, short: 0}, missed = [];
    E.forEach(e => { const w = reasonOf(e, R, ctx.notices); if(!w) return; by[w]++; missed.push({d: e.d, why: w, e}); });
    /* planned sessions in the past with no log at all */
    const logged = new Set((T.entries || []).map(e => e.d)), until = it.b && it.b < S.addDays(t, -1) ? it.b : S.addDays(t, -1);
    if(it.pa && until >= it.pa) S.sessions((ctx.cards || []).filter(c => c.id === it.card), it.pa, until, {}).filter(x => S.nk(x.sub) === S.nk(it.sub) && !x.cx && !logged.has(x.date))
      .forEach(x => { by.nolog++; missed.push({d: x.date, why: 'nolog', x}); });
    /* paid for on the card but no longer on the timetable (e.g. a card ended at the holiday) */
    if(it.cap && T.planned < it.cap) by.short = it.cap - T.planned;
    const had = T.had + by.lateabs, owed = Math.max(0, T.owed - by.lateabs);
    const key = it.card + '|' + nk(it.sub), st = ((ctx.settle || {})[key]) || null;
    return Object.assign({}, T, {it, key, card, v, had, owed, by, missed: missed.sort((a, b) => b.d.localeCompare(a.d)), st, tutorN: TUTOR.filter(k => !(R.never || []).includes(k)).reduce((n, k) => n + by[k], 0), ended: !!it.b && it.b < t});
  }
  const all = ctx => G.SCHED.items((ctx.cards || []).filter(c => c && !c.del && (c.type || 'card') === 'card'), ctx.t, ctx.keep || 120).map(it => item(it, ctx));
  /* to settle: a period that has ended (or ends within 7 days) with sessions still owed, not settled yet */
  const toSettle = ctx => all(ctx).filter(x => x.it.b && x.it.b <= G.SCHED.addDays(ctx.t, 7) && x.owed + x.by.nolog + x.by.short > 0 && !x.st);
  /* what a settlement costs, and how much of it is the tutor's */
  function cost(st){ if(!st) return {n: 0, amt: 0, tn: 0, tamt: 0}; const lostN = (st.lines || []).filter(l => ['credit', 'refund', 'write'].includes(l.how)).reduce((s, l) => s + (+l.n || 0), 0);
    const tn = Math.min(lostN, +st.tn || 0); return {n: lostN, amt: lostN * (+st.v || 0), tn, tamt: tn * (+st.v || 0)}; }

  /* ---------- tutors · money (Director and Accountant): brought in, pay, margin, cost us, net ---------- */
  function money(ctx, a, b){
    const S = G.SCHED, R = rules(ctx.set), E = (ctx.entries || []).filter(e => e && !e.x && e.ty === 's' && e.d >= a && e.d <= b), cards = (ctx.cards || []).filter(c => c && !c.del && (c.type || 'card') === 'card');
    const vCache = new Map(), vOf = (st, sub, d) => { const key = nk(st) + '|' + nk(sub) + '|' + d.slice(0, 7); if(vCache.has(key)) return vCache.get(key);
      const c = cards.filter(c => nk(c.student) === nk(st) && c.periodStart <= d && c.periodEnd >= d && (c.subjects || []).some(x => nk(x.name) === nk(sub)))[0]; const v = valueOf(c, sub, ctx.docs); vCache.set(key, v); return v; };
    const out = new Map(), T = n => { const k = nk(n); if(!out.has(k)) out.set(k, {tutor: n, inN: 0, inAmt: 0, pay: 0, costN: 0, cost: 0, rows: []}); return out.get(k); };
    E.forEach(e => { if(!e.tutor) return; const st = String(e.k || '').split('|')[0], taught = e.a === 'attended' || e.a === 'late', la = e.a === 'absent' && reasonOf(e, R, ctx.notices) === 'lateabs';
      if(!taught && !la) return; const v = vOf(e.st || st, e.sub, e.d), x = T(e.tutor); x.inN++; x.inAmt += v; });
    /* pay: each month's payslip that falls in the range (whole months) */
    if(G.TPAY && ctx.pay){ const months = []; for(let m = a.slice(0, 7); m <= b.slice(0, 7); m = (() => { const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 1)); return d.toISOString().slice(0, 7); })()) months.push(m);
      G.TPAY.tutors({entries: ctx.entries, cards, pay: ctx.pay}).forEach(tu => months.forEach(m => { const s = G.TPAY.shown(Object.assign({}, ctx, {cards}), tu, m); if(s && s.total) T(tu).pay += s.total; })); }
    /* cost us: settlements made in the range, the tutor's share */
    Object.entries(ctx.settle || {}).forEach(([k, st]) => { if(!st || !st.at) return; const d = new Date(st.at + (globalThis.LHQ_TZ_MS || 7200000)).toISOString().slice(0, 10); if(d < a || d > b) return;
      const c = cards.find(x => x.id === k.split('|')[0]), sub = (c && (c.subjects || []).find(x => nk(x.name) === k.split('|')[1])) || {}, co = cost(st); if(!co.tn || !sub.tutor) return;
      const x = T(sub.tutor); x.costN += co.tn; x.cost += co.tamt; x.rows.push({st: c.student, sub: sub.name, n: co.tn, amt: co.tamt, d}); });
    return [...out.values()].map(x => Object.assign(x, {inAmt: Math.round(x.inAmt), pay: Math.round(x.pay), margin: Math.round(x.inAmt - x.pay), net: Math.round(x.inAmt - x.pay - x.cost)})).sort((p, q) => q.net - p.net);
  }

  /* ---------- off pay (only when switched on): tutor-caused sessions settled this month ---------- */
  function payLines(ctx, tutor, m, place, R0){
    const R = rules(ctx.set); if(!R.pay) return [];
    const tn = nk(tutor), cards = (ctx.cards || []), L = [];
    Object.entries(ctx.settle || {}).forEach(([k, st]) => { if(!st || !st.at || new Date(st.at + (globalThis.LHQ_TZ_MS || 7200000)).toISOString().slice(0, 7) !== m) return;
      const c = cards.find(x => x.id === k.split('|')[0]), sub = c && (c.subjects || []).find(x => nk(x.name) === k.split('|')[1]); if(!sub || nk(sub.tutor) !== tn) return;
      const co = cost(st); for(let i = 0; i < co.tn; i++) L.push({st: c.student, sub: sub.name, v: +st.v || 0}); });
    const free = Math.max(0, +R.free || 0), use = L.slice(free); if(!use.length) return [];
    const P = place === 'full' ? R.ft : R.pt, sesM = Math.max(1, (ctx.planM || 0));
    const each = x => P.how === 'none' ? 0 : P.how === 'full' ? x.v : P.how === 'pct' ? x.v * (+P.pct || 0) / 100 : P.how === 'fixed' ? +P.fixed || 0 : P.how === 'salary' ? (+R0.salary || 0) / sesM : 0;
    let amt = use.reduce((s, x) => s + each(x), 0); if(+R.cap > 0) amt = Math.min(amt, +R.cap);
    return amt ? [{n: use.length, free: Math.min(free, L.length), amt: Math.round(amt), rows: use.map(x => ({t: `${x.st} · ${x.sub}`, s: 'settled this month', v: Math.round(each(x))}))}] : [];
  }

  G.LOSS = {DEF, rules, WHY, HOW, TUTOR, valueOf, invOf, reasonOf, item, all, toSettle, cost, money, payLines, nk};
})(typeof window !== 'undefined' ? window : globalThis);

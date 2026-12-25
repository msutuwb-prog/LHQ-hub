/* LHQ Hub › Business › Projections (Mockups 76–77, 80, 81 and 82b; 82b approved 25 Dec 2026). Built brick by brick: a brick is
   one programme × one level, cohort, holiday or exam series, in person and online. Each programme counts its own way:
   Term to Term in 4-week periods, back to back, paused in the school holidays (weeks from Settings › School terms);
   Fast Track in 4-month cohorts from its runs in Settings › Programmes, holidays included; Holiday per school holiday;
   Exam Drill in the holiday you pick before each exam series; Marathon by the session in the months it runs.
   The goal (top-down) is set against the bricks (bottom-up), month by month from each programme's profile; the gap is
   closed by your mix or by capacity first. The agreed plan is a numbered version and never changes underneath you.
   Stored in the Plan's records (lhq_bplan: "proj" the draft, "projv:N" the agreed versions). */
window.PROJ = (function(){
  const e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const re = () => { if(typeof render === 'function') render(); };
  const ME = () => HD.me() || {}, isDir = () => ME().role === 'director', t0 = () => HD.today();
  const MON = ['Sep','Oct','Nov','Dec','Jan','Feb','Mar','Apr','May','Jun','Jul','Aug'];
  const WK = 4.33, LEN = 50 / 60;
  /* the programmes: colour, students in a session, how they count (kind), whether online is allowed */
  const PG = [
    {id: 't2t', n: 'Term to Term', c: '#073763', grp: 1, onl: true, kind: 'wk', ul: 'Sessions a week', note: '4-week periods, paused in the holidays'},
    {id: 'fast', n: 'Fast Track', c: '#3b82c4', grp: 6, onl: true, kind: 'coh', ul: 'Sessions a week', note: '4-month cohorts'},
    {id: 'hol', n: 'Holiday', c: '#f0b429', grp: 6, onl: false, kind: 'hol', ul: 'Sessions in the holiday', note: 'the school holidays'},
    {id: 'drill', n: 'Exam Drill', c: '#7c5cc4', grp: 10, onl: false, kind: 'drl', ul: 'Papers', note: 'the holiday before the exams', nosb: true},
    {id: 'mara', n: 'Marathon', c: '#1f8a5b', grp: 6, mo: [1,1,1,0,1,1,1,1,1,0,0,0], onl: true, kind: 'mo', ul: 'Sessions a month each', note: 'weekends', subj: true}];
  const UNIT = {wk: 'A period (4 weeks)', coh: 'The course', hol: 'The holiday', drl: 'The drill', mo: 'A month'};
  const noSb = p => !!(p.subj || p.nosb);
  const PGK = Object.fromEntries(PG.map(p => [p.id, p]));
  /* levels (fee a session to start with), split into Years where wanted; Marathon is by subject */
  const LV = [['pri', 'Primary', 'Y5–6', [5, 6], 8000], ['ls', 'Lower Secondary', 'Y7–9', [7, 8, 9], 10000], ['ig', 'IGCSE', 'Y10–11', [10, 11], 13000], ['as', 'AS & A Level', 'Y12–13', [12, 13], 16000]];
  const MS = [['m_math', 'IGCSE Maths', '', null, 8000], ['m_chem', 'IGCSE Chemistry', '', null, 8000], ['m_phys', 'IGCSE Physics', '', null, 8000]];
  const lvlsOf = p => (PGK[p] || {}).subj ? MS : LV;
  const LVK = Object.fromEntries(LV.concat(MS).map(l => [l[0], l]));
  const MODE = {i: 'In person', o: 'Online'};
  const COLS = [['st', 'Students'], ['sb', 'Subjects'], ['sw', 'Sessions'], ['fee', 'Fee a session'], ['wk', 'A week'], ['mo', 'A period or course'], ['per', 'Total for the period'], ['mg', 'Margin'], ['hrs', 'Hours a month'], ['nw', 'New a term']];
  const COLDEF = ['st', 'sb', 'sw', 'fee', 'wk', 'mo', 'mg', 'hrs'];
  const SCEN = {low: .85, exp: 1, high: 1.15};
  /* 150000000 → 150,000,000 for typed figures; decimals kept */
  const th = v => { if(v == null || v === '') return ''; const [i, d] = String(v).split('.'); return i.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (d != null ? '.' + d : ''); };
  const mk = n => { n = Math.round(n || 0); const a = Math.abs(n); return (n < 0 ? '−' : '') + (a >= 1e6 ? (a / 1e6).toFixed(a >= 1e7 ? 1 : 2) + 'M' : a >= 1e3 ? Math.round(a / 1e3) + 'k' : String(a)); };
  const pct = v => v == null || !isFinite(v) ? '–' : Math.round(v) + '%';
  const uid = () => Math.random().toString(36).slice(2, 9);

  /* ---------- the year and today's place in it ---------- */
  const fyStart = t => { const [y, m] = t.split('-').map(Number); return m >= 9 ? y : y - 1; };
  const fyLabel = y => `${y}/${String(y + 1).slice(2)}`;
  const monOf = d => { const [y, m] = String(d || '').split('-').map(Number); return (m + 3) % 12; };   // Sep → 0
  const isoM = (y, i) => { const m = (i + 8) % 12 + 1, yy = i >= 4 ? y + 1 : y; return `${yy}-${String(m).padStart(2, '0')}`; };
  const PER = {m: ['Month', 1], q: ['Quarter', 3], h: ['Half-year', 6], y: ['Year', 12]};
  function range(k, at){ const n = PER[k][1], a = Math.floor(at / n) * n; return [a, a + n - 1]; }
  const rangeL = (k, a, b, y) => k === 'y' ? fyLabel(y) : a === b ? `${MON[a]} ${isoM(y, a).slice(0, 4)}` : `${MON[a]}–${MON[b]} ${isoM(y, b).slice(0, 4)}`;

  /* ---------- the calendar: School terms, holidays, Fast Track cohorts ---------- */
  const DAY = 864e5, dD = s => new Date(s + 'T00:00:00Z'), isoD = d => d.toISOString().slice(0, 10), addD = (s, n) => isoD(new Date(dD(s).getTime() + n * DAY));
  const fyA = y => `${y}-09-01`, fyB = y => `${y + 1}-08-31`, Z12 = () => Array(12).fill(0);
  const MONF = ['September','October','November','December','January','February','March','April','May','June','July','August'];
  const dShort = s => { const d = dD(s); return `${d.getUTCDate()} ${MON[(d.getUTCMonth() + 4) % 12]}`; };
  /* days in [a, b] that fall in each month of the year y (weekdays only, or every day) */
  function daysBy(y, a, b, all){ const out = Z12(); if(!a || !b || a > b) return out; const s0 = a < fyA(y) ? fyA(y) : a, e0 = b > fyB(y) ? fyB(y) : b; if(s0 > e0) return out;
    for(let x = dD(s0).getTime(), e1 = dD(e0).getTime(); x <= e1; x += DAY){ const d = new Date(x), w = d.getUTCDay(); if(all || (w && w < 6)) out[(d.getUTCMonth() + 4) % 12]++; } return out; }
  const wdTotal = (a, b) => { let n = 0; for(let x = dD(a).getTime(), e1 = dD(b).getTime(); x <= e1; x += DAY){ const w = new Date(x).getUTCDay(); if(w && w < 6) n++; } return n; };
  const termsAll = () => (window.MIN && MIN.terms ? MIN.terms() : []);
  const termsIn = y => termsAll().filter(t => t[2] >= fyA(y) && t[1] <= fyB(y));
  /* weeks of tuition in each month: weekdays inside the terms ÷ 5 */
  function termWeeks(y){ const W = Z12(); termsIn(y).forEach(t => daysBy(y, t[1], t[2]).forEach((n, i) => W[i] += n)); return W.map(n => Math.round(n / 5 * 10) / 10); }
  /* the school holidays that start in the year: the gaps between terms (the last runs to the end of August) */
  function holidays(y){ const T = termsAll(), out = [];
    T.forEach((t, k) => { const a = addD(t[2], 1), nx = T[k + 1], b = nx ? addD(nx[1], -1) : fyB(fyStart(t[2])); if(a > b || a < fyA(y) || a > fyB(y)) return;
      const per = daysBy(y, a, b), names = per.map((n, i) => n >= 5 ? MONF[i] : '').filter(Boolean), wd = wdTotal(a, b);
      out.push({id: a, from: a, to: b, name: (names.length ? names.join('–') : MONF[monOf(a)]) + ' holiday', weeks: Math.round(wd / 5 * 10) / 10, wd}); });
    return out; }
  /* Fast Track cohorts: the runs of Fast Track in Settings › Programmes that overlap the year; 4 months each */
  const plus4 = s => { const d = dD(s); d.setUTCMonth(d.getUTCMonth() + 4); return addD(isoD(d), -1); };
  const firstMon = s => { let d = s; while(dD(d).getUTCDay() !== 1) d = addD(d, 1); return d; };
  function cohorts(y){ const P = window.PGM && typeof settingsKV === 'function' ? PGM.list(settingsKV() || {}) : [], ft = P.find(p => p.id === 'ft') || P.find(p => /fast/i.test(p.name || ''));
    const L = ((ft && ft.runs) || []).map(r => r.from).filter(f => f <= fyB(y) && plus4(f) >= fyA(y));
    if(L.length) return [...new Set(L)].sort().map(f => ({from: f, to: plus4(f), sug: false}));
    return [`${y}-09-01`, `${y + 1}-01-08`, `${y + 1}-05-01`].map(firstMon).map(f => ({from: f, to: plus4(f), sug: true})); }
  const cohName = f => { const d = dD(f); return `${MONF[(d.getUTCMonth() + 4) % 12]} ${d.getUTCFullYear()} cohort`; };

  /* ---------- the Hub's own figures: money in, invoices, cards, rates ---------- */
  const docs = () => (HD.saved || []).filter(d => d && !d.del);
  const num = v => Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')) || 0;
  const totOf = d => { if(!Array.isArray(d.items) || !d.items.length) return num(d.total); const sub = d.items.reduce((s, it) => s + num(it.sessions) * num(it.cost), 0);
    const dc = Math.min(Math.max(d.discType === 'amt' ? num(d.discValue) : sub * num(d.discValue) / 100, 0), sub); return sub - dc; };
  const nk = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const progOfDoc = d => ({term: 't2t', fast: 'fast', hol: 'hol'})[d.tt] || (/marathon/i.test((d.tt || '') + ' ' + (d.prog || '')) ? 'mara' : /drill/i.test((d.tt || '') + ' ' + (d.prog || '')) ? 'drill' : 't2t');
  const lvOf = l => { const n = +String(l || '').replace(/\D/g, ''); if(/a ?level|as\b/i.test(l || '')) return 'as'; if(/igcse/i.test(l || '')) return 'ig'; if(/checkpoint|lower/i.test(l || '')) return n === 6 ? 'pri' : 'ls'; return n >= 12 ? 'as' : n >= 10 ? 'ig' : n >= 7 ? 'ls' : n ? 'pri' : 'ig'; };
  const yearOf = l => { const n = +((/year\s*(\d+)/i.exec(l || '') || [])[1] || 0); return n || null; };
  /* actual money: earned (each invoice spread over its period, by day) or received (receipts on the day) */
  function actualByMonth(y, prog, how){ const A = Z12(), from = isoM(y, 0), to = isoM(y, 11), byNum = {}, one = prog && prog !== 'all';
    if((how || UI.act) === 'earn'){ docs().filter(d => d.type === 'invoice' && (!one || progOfDoc(d) === prog)).forEach(d => { const tot = totOf(d); if(!tot) return;
        if(d.periodStart && d.periodEnd && d.periodStart <= d.periodEnd){ const per = daysBy(y, d.periodStart, d.periodEnd, true), all = Math.round((dD(d.periodEnd) - dD(d.periodStart)) / DAY) + 1; per.forEach((n, i) => A[i] += tot * n / all); }
        else { const m = String(d.date || '').slice(0, 7); if(m >= from && m <= to) A[monOf(d.date)] += tot; } }); return A; }
    if(one) docs().filter(d => d.type === 'invoice').forEach(d => { byNum[String(d.number || '').trim().toUpperCase()] = progOfDoc(d); });
    docs().filter(d => d.type === 'receipt').forEach(r => { const m = String(r.date || '').slice(0, 7); if(m < from || m > to) return; if(one && byNum[String(r.ref || '').trim().toUpperCase()] !== prog) return; A[monOf(r.date)] += num(r.received); }); return A; }
  const rates = () => { const R = window.TPAY ? TPAY.rules(store.get('lhq_pay', {}) || {}) : {}; return {inp: +R.inp || 8000, onl: +R.onl || 7000, ginp: +R.ginp || 12000, gonl: +R.gonl || 10000}; };
  /* renewal: tuition periods that ended in the last year, and how many had a later invoice */
  function renewalRate(t){ const inv = docs().filter(d => d.type === 'invoice' && d.periodEnd), y1 = HD.addDays(t, -365); let ended = 0, kept = 0;
    inv.filter(d => d.periodEnd < t && d.periodEnd >= y1).forEach(d => { ended++; if(inv.some(x => x !== d && nk(x.student) === nk(d.student) && (x.periodStart || x.date || '') >= d.periodEnd.slice(0, 7))) kept++; });
    return {v: ended ? Math.round(kept / ended * 100) : null, n: ended}; }
  function convRate(){ const Q = docs().filter(d => d.type === 'quote'), I = new Set(docs().filter(d => d.type === 'invoice' && d.ref).map(d => String(d.ref).trim().toLowerCase()));
    return {v: Q.length ? Math.round(Q.filter(q => I.has(String(q.number || '').trim().toLowerCase())).length / Q.length * 100) : null, n: Q.length}; }

  /* ---------- the starting bricks, from today's cards ---------- */
  const V0 = (fee, sb, sw) => ({st: 0, sb, sw, fee});
  const onlFee = f => Math.round(f * .85 / 500) * 500;
  const lvRow = (p, k, fee0) => ({id: k, lv: k, lock: false, i: V0(fee0, p.subj ? 1 : k === 'ig' ? 4 : 3, 2), o: V0(onlFee(fee0), p.subj ? 1 : 3, 2)});
  /* the rows a programme should have in the year: levels, cohorts, holidays or exam series */
  function shape(p, y){ if(p.kind === 'coh') return cohorts(y).map(c => ({id: c.from, kind: 'coh', from: c.from, to: c.to, sug: c.sug}));
    if(p.kind === 'hol') return holidays(y).map(h => ({id: h.id, kind: 'hol', from: h.from, to: h.to, name: h.name}));
    if(p.kind === 'drl'){ const H = holidays(y), before = m => { const L = H.filter(h => h.from < `${y + 1}-${m}-01`); return L.length ? L[L.length - 1].id : ''; };
      return [{id: 'mj', kind: 'drl', name: 'May/June exams', hz0: before('05')}, {id: 'on', kind: 'drl', name: 'Oct/Nov exams', hz0: before('10')}]; }
    return null; }
  /* old level rows of a programme that now counts by cohort, holiday or series: their students go into each new row */
  const merge = rows => { const out = {}; ['i', 'o'].forEach(m => { const L = rows.map(r => r[m]).filter(Boolean); const big = L.slice().sort((a, b) => (+b.st || 0) - (+a.st || 0))[0] || V0(10000, 1, 1);
    out[m] = {st: L.reduce((s2, v) => s2 + (+v.st || 0), 0), sb: +big.sb || 1, sw: +big.sw || 1, fee: +big.fee || 0}; }); return out; };
  function sync(D){ PG.forEach(p => { const pr = D.P[p.id]; if(!pr) return; const want = shape(p, D.fy); if(!want) return;
      const old = pr.rows || [], lvOld = old.filter(r => r.lv && LVK[r.lv] && !r.kind), base = lvOld.length ? merge(lvOld) : null, fee0 = p.kind === 'drl' ? 10000 : p.kind === 'hol' ? 10000 : 13000;
      const rows = want.map(w => { const r = old.find(x => x.kind && x.id === w.id); if(r) return Object.assign(r, w, {hz: r.hz || w.hz0});
        const n = Object.assign({}, w, {lock: false, hz: w.hz0, i: base ? JSON.parse(JSON.stringify(base.i)) : V0(fee0, p.kind === 'drl' ? 1 : 3, p.kind === 'hol' ? 8 : p.kind === 'drl' ? 4 : 3), o: base ? JSON.parse(JSON.stringify(base.o)) : V0(onlFee(fee0), 3, 3)});
        if(base && p.kind === 'coh' && want.indexOf(w) > 0) { n.i.st = 0; n.o.st = 0; } return n; });
      old.filter(r => r.kind && !want.some(w => w.id === r.id) && ((+(r.i || {}).st || 0) + (+(r.o || {}).st || 0)) > 0).forEach(r => rows.push(Object.assign(r, {gone: true})));
      pr.rows = rows; }); return D; }
  function seed(t){ const cards = docs().filter(d => d.type === 'card' && d.periodEnd >= t), inv = docs().filter(d => d.type === 'invoice' && Array.isArray(d.items));
    const costs = {}; inv.forEach(d => d.items.forEach(it => { const c = num(it.cost), n = num(it.sessions); if(c && n > 1) { const k = lvOf(d.level); (costs[k] = costs[k] || []).push(c); } }));
    /* fee a session = an invoice line’s cost (lines are priced a session; one-off programme lines are left out) */
    const avgC = k => costs[k] && costs[k].length ? Math.round(costs[k].reduce((a, b) => a + b, 0) / costs[k].length / 500) * 500 : 0;
    const P = {}, y = fyStart(t);
    PG.forEach(p => { const mine = cards.filter(c => progOfDoc(c) === p.id), rows = [];
      const side = (L, on, k, fee) => { const S = L.map(c => (c.subjects || []).filter(x => x.name && (on ? x.how === 'onl' : x.how !== 'onl'))).filter(a => a.length);
        const sb = S.length ? S.reduce((a, x) => a + x.length, 0) / S.length : (p.subj ? 1 : k === 'ig' ? 4 : 3), sw = S.length ? S.reduce((a, x) => a + x.reduce((b, y2) => b + (y2.days || []).length, 0) / x.length, 0) / S.length : 2;
        return {st: S.length, sb: Math.round(sb * 10) / 10 || 1, sw: Math.max(1, Math.round(sw)), fee: on ? onlFee(fee) : fee}; };
      if(p.kind === 'wk' || p.kind === 'mo') lvlsOf(p.id).forEach(([k, , , , fee0]) => { const L = p.subj ? [] : mine.filter(c => lvOf(c.level) === k), fee = avgC(k) || fee0; rows.push({id: k, lv: k, lock: false, i: side(L, false, k, fee), o: side(L, true, k, fee)}); });
      else { const fee = avgC('ig') || 13000; rows.push({id: 'all', lv: 'ig', i: side(mine, false, 'ig', fee), o: side(mine, true, 'ig', fee)}); }
      P[p.id] = {mo: (p.mo || []).slice(), grp: p.grp, onl: p.onl, rows, split: {}}; });
    return sync({fy: y, goal: {inc: 0, prof: 0}, goals: {}, prof: {}, P, mix: {t2t: 60, fast: 25, hol: 15, drill: 0, mara: 0},
      A: {ren: null, conv: null, cpn: 31000, hrs: 650, hpt: 60, rooms: 3, other: 1500000}, at: Date.now(), v2: 1}); }
  /* bricks saved before: rows with an online % → an in-person row (fee kept as the fee a session); then the year's shape */
  function migrate(D){ if(!D || !D.P) return D; D.goals = D.goals || {}; D.prof = D.prof || {};
    PG.forEach(p => { const pr = D.P[p.id] = D.P[p.id] || {mo: (p.mo || []).slice(), grp: p.grp, rows: [], split: {}}; if(pr.onl == null) pr.onl = p.onl; pr.split = pr.split || {};
      if(p.kind === 'mo' && !(Array.isArray(pr.mo) && pr.mo.length === 12)) pr.mo = p.mo.slice();
      const conv = r => { if(r.i) return r; const fee = +r.fee || 8000; return {i: {st: +r.st || 0, sb: +r.sb || 1, sw: +r.sw || 1, fee}, o: {st: 0, sb: +r.sb || 1, sw: +r.sw || 1, fee: onlFee(fee)}}; };
      pr.rows = (pr.rows || []).map(r => r.kind ? r : Object.assign({}, r, conv(r), r.yrs ? {yrs: r.yrs.map(y2 => Object.assign({id: y2.id, y: y2.y}, conv(y2)))} : {}));
      if(p.kind === 'wk' || p.kind === 'mo'){ const want = lvlsOf(p.id).map(l => l[0]);
        pr.rows = want.map(k => { const old = pr.rows.find(r => r.lv === k && !r.kind); if(!old) return lvRow(p, k, LVK[k][4]); const r = {id: k, lv: k, lock: !!old.lock, i: old.i, o: old.o}; if(old.yrs) r.yrs = old.yrs; return r; }); } });
    D.v2 = 1; return sync(D); }

  /* ---------- the model ---------- */
  /* every brick, in person and (where the programme allows it) online, by level or by Year */
  function leaves(pr, pid){ const out = [], md = pr.onl ? ['i', 'o'] : ['i'];
    pr.rows.forEach((r, ri) => { if(r.lv && pr.split[r.lv] && r.yrs) r.yrs.forEach((y, yi) => md.forEach(m => out.push({key: `${r.id}:${y.id}:${m}`, ri, yi, m, lv: r.lv, y: y.y, v: y[m] || V0(0, 1, 1), lock: r.lock, r})));
      else md.forEach(m => out.push({key: `${r.id}:${m}`, ri, yi: -1, m, lv: r.lv, v: r[m] || V0(0, 1, 1), lock: r.lock, r})); });
    return out; }
  const progs = prog => !prog || prog === 'all' ? PG : PG.filter(p => p.id === prog);
  /* weeks of Term to Term tuition a month: School terms, or what you typed */
  const weeksOf = (D, pr) => termWeeks(D.fy).map((w, i) => pr.wk && pr.wk[i] != null && pr.wk[i] !== '' ? +pr.wk[i] : w);
  /* how a row's money falls into the months: weeks (Term to Term, Fast Track), shares of a holiday, or months on/off */
  function spread(D, p, pr, r){ const y = D.fy;
    if(p.kind === 'wk') return weeksOf(D, pr);
    if(p.kind === 'coh') return daysBy(y, r.from, r.to, true).map(n => n / 7);
    if(p.kind === 'hol' || p.kind === 'drl'){ const H = p.kind === 'hol' ? r : holidays(y).find(h => h.id === r.hz); if(!H || !H.from) return Z12(); const t = wdTotal(H.from, H.to); return daysBy(y, H.from, H.to).map(n => t ? n / t : 0); }
    return (pr.mo || p.mo || Z12()).map(Number); }
  const courseWeeks = r => r.from && r.to ? (Math.round((dD(r.to) - dD(r.from)) / DAY) + 1) / 7 : 0;
  /* one brick: money and sessions month by month */
  function calc(p, pr, L, sp, k, R){ const v = L.v, st = (+v.st || 0) * (k || 1), sb = noSb(p) ? 1 : (+v.sb || 0), sw = +v.sw || 0, fee = +v.fee || 0, grp = Math.max(1, +pr.grp || 1);
    const base = st * sb * sw, y = sp.map(f => base * fee * f), ses = sp.map(f => base * f / grp), rate = grp > 1 ? (L.m === 'o' ? R.gonl : R.ginp) : (L.m === 'o' ? R.onl : R.inp);
    const wk = p.kind === 'wk' || p.kind === 'coh' ? base * fee : null, unit = p.kind === 'wk' ? base * fee * 4 : p.kind === 'coh' ? base * fee * courseWeeks(L.r) : base * fee;
    return {y, ses, cost: ses.map(n => n * rate), hrs: ses.map(n => n * LEN), wk, unit, st}; }
  function model(D, scen, prog){ const k = SCEN[scen || 'exp'] || 1, R = rates(), A = D.A || {}, ren = (A.ren != null ? A.ren : (D._ren != null ? D._ren : 76)) / 100;
    const out = {P: {}, inc: Z12(), cost: Z12(), hrs: Z12(), inpH: Z12(), st: Z12()};
    progs(prog).forEach(p => { const pr = D.P[p.id]; if(!pr) return; const o = out.P[p.id] = {inc: Z12(), cost: Z12(), hrs: Z12(), st: Z12(), rows: {}}, SP = {};
      leaves(pr, p.id).forEach(L => { const sp = SP[L.ri] = SP[L.ri] || spread(D, p, pr, L.r), c = calc(p, pr, L, sp, k, R), inc = c.y.reduce((a, b) => a + b, 0), cost = c.cost.reduce((a, b) => a + b, 0), on = c.hrs.filter(h => h > 0);
        o.rows[L.key] = {wk: c.wk, unit: c.unit, y: c.y, inc, cost, hrs: on.length ? on.reduce((a, b) => a + b, 0) / on.length : 0, m: inc ? (inc - cost) / inc * 100 : null, nw: p.kind === 'wk' || p.kind === 'mo' ? Math.round((+L.v.st || 0) * (1 - ren) * 10) / 10 : null, st: c.st, sp};
        for(let i = 0; i < 12; i++){ if(!c.y[i] && !c.hrs[i]) continue; o.inc[i] += c.y[i]; o.cost[i] += c.cost[i]; o.hrs[i] += c.hrs[i]; o.st[i] += c.st; if(L.m === 'i') out.inpH[i] += c.hrs[i]; } });
      for(let i = 0; i < 12; i++){ out.inc[i] += o.inc[i]; out.cost[i] += o.cost[i]; out.hrs[i] += o.hrs[i]; out.st[i] += o.st[i]; } });
    out.other = (+A.other || 0) * (prog && prog !== 'all' ? progShare(D, prog) : 1); return out; }
  const sum = (a, x, y) => a.slice(x, y + 1).reduce((s, v) => s + v, 0);
  const profOf = (M, a, b) => sum(M.inc, a, b) - sum(M.cost, a, b) - M.other * (b - a + 1);
  /* other costs are shared by programmes in proportion to their income */
  function progShare(D, prog){ const M = model(D, 'exp', 'all'), tot = sum(M.inc, 0, 11); return tot ? sum((M.P[prog] || {inc: [0]}).inc, 0, 11) / tot : 1 / PG.length; }
  /* goals: a programme's own goal, else its share (by your mix) of what the year's goal leaves; All = their total */
  function goalsOf(D){ const own = D.goals || {}, G = +(D.goal || {}).inc || 0, mineSum = PG.reduce((s, p) => s + (+own[p.id] || 0), 0), rest = Math.max(0, G - mineSum);
    const free = PG.filter(p => !(+own[p.id])), mixT = free.reduce((s, p) => s + (+(D.mix || {})[p.id] || 0), 0);
    const M = model(D, 'exp', 'all'), incT = free.reduce((s, p) => s + sum((M.P[p.id] || {inc: [0]}).inc, 0, 11), 0), out = {};
    PG.forEach(p => { out[p.id] = +own[p.id] ? {v: +own[p.id], own: true} : {v: rest * (mixT ? (+(D.mix || {})[p.id] || 0) / mixT : incT ? sum((M.P[p.id] || {inc: [0]}).inc, 0, 11) / incT : 1 / free.length), own: false}; });
    return out; }
  /* a programme's profile: % of its goal in each month (saved); none yet = the bricks' monthly shape */
  const profSum = pf => Array.isArray(pf) ? pf.reduce((a, b) => a + (+b || 0), 0) : 0;
  function shapeOf(D, pid){ const inc = (model(D, 'exp', pid).P[pid] || {}).inc || Z12(), t = sum(inc, 0, 11), x = inc.map(v => t ? Math.round(v / t * 1000) / 10 : 0);
    if(t){ const r = Math.round((100 - x.reduce((a, b) => a + b, 0)) * 10) / 10, i = x.indexOf(Math.max(...x)); x[i] = Math.round((x[i] + r) * 10) / 10; } return x; }
  function goalBy(D, prog){ const g = goalsOf(D), out = Z12();
    progs(prog).forEach(p => { const pf = (D.prof || {})[p.id], ps = profSum(pf);
      const sh = ps > 0 ? pf.map(v => (+v || 0) / ps) : (() => { const x = shapeOf(D, p.id), t = x.reduce((a, b) => a + b, 0); return t ? x.map(v => v / t) : Z12().map(() => 1 / 12); })();
      for(let i = 0; i < 12; i++) out[i] += g[p.id].v * sh[i]; });
    return out; }
  const goalProf = (D, prog) => { const G = +(D.goal || {}).inc || 0, P = +(D.goal || {}).prof || 0, g = goalsOf(D), part = progs(prog).reduce((s, p) => s + g[p.id].v, 0); return G ? P * part / G : 0; };
  /* the month a figure of this year stands in: today, or before / after the year */
  const nowIx = y => { const t = t0(); return t < fyA(y) ? -1 : t > fyB(y) ? 12 : monOf(t); };

  /* ---------- state ---------- */
  let RAW = null, loading = false, failAt = 0, DR = null, dirty = false, UI = {per: 'q', at: null, scen: 'exp', open: 't2t', gapBy: 'mix', prog: 'all', hide: true, colsOpen: false, act: 'earn', src: 'agreed', profOpen: ''};
  const colKey = () => 'lhq_pjcols_' + (ME().id || ''), cols = () => { try{ const c = JSON.parse(localStorage.getItem(colKey()) || 'null'); return Array.isArray(c) && c.length ? c : COLDEF; }catch(e){ return COLDEF; } };
  async function load(force){ if(loading || (!force && RAW) || Date.now() - failAt < 15000) return; loading = true;
    try{ RAW = await hub.api('plan'); DR = null; }catch(x){ failAt = Date.now(); RAW = RAW || {err: x.message}; } loading = false; re(); }
  const recs = () => ((RAW && RAW.plan) || {});
  const vers = () => Object.entries(recs()).filter(([k]) => /^projv:/.test(k)).map(([, v]) => v).filter(Boolean).sort((a, b) => a.v - b.v);
  let hubAt = -1;
  function draft(){ const t = t0(); if(!DR){ const r = recs().proj; DR = r && r.P ? migrate(JSON.parse(JSON.stringify(r))) : seed(t); hubAt = -1; }
    /* the Hub's own renewal and conversion figures, worked out again whenever the documents change */
    const n = (HD.saved || []).length; if(n !== hubAt){ hubAt = n; const rr = renewalRate(t), cv = convRate(); DR._ren = rr.v; DR._renN = rr.n; DR._conv = cv.v; DR._convN = cv.n; }
    return DR; }
  const agreed = () => { const V = vers(); return V.length ? V[V.length - 1] : null; };
  const planSrc = () => { const a = agreed(); return a && UI.src !== 'draft' ? migrate(Object.assign(JSON.parse(JSON.stringify(a.snap)), {_ren: draft()._ren, _conv: draft()._conv})) : draft(); };
  async function save(){ const D = draft(), rec = JSON.parse(JSON.stringify(D)); Object.keys(rec).filter(k => k[0] === '_').forEach(k => delete rec[k]); rec.at = Date.now();
    try{ await hub.api('plan', {method: 'POST', body: JSON.stringify({action: 'put', key: 'lhq_bplan', id: 'proj', rec})}); dirty = false; toast('Saved'); RAW.plan = Object.assign({}, RAW.plan, {proj: rec}); re(); }
    catch(x){ toast(x.message || 'Couldn\'t save.'); } }
  async function agree(){ const D = draft(), v = (agreed() ? agreed().v : 0) + 1, snap = JSON.parse(JSON.stringify(D)); Object.keys(snap).filter(k => k[0] === '_').forEach(k => delete snap[k]);
    try{ await hub.api('plan', {method: 'POST', body: JSON.stringify({action: 'put', key: 'lhq_bplan', id: 'projv:' + v, rec: {v, at: Date.now(), by: ME().name, snap}})});
      await hub.api('plan', {method: 'POST', body: JSON.stringify({action: 'put', key: 'lhq_bplan', id: 'proj', rec: Object.assign(snap, {at: Date.now()})})}); dirty = false; toast(`Version ${v} agreed`); await load(true); }
    catch(x){ toast(x.message || 'Couldn\'t.'); } }

  /* ---------- drawing ---------- */
  const CSS = `<style>.pj-pills{display:flex;gap:6px;flex-wrap:wrap;align-items:center}.pj-tabs{display:flex;flex-wrap:wrap;gap:2px;border-bottom:1px solid var(--line);margin:12px 0 10px}.pj-tabs a{padding:9px 10px;font-weight:800;font-size:13.5px;color:var(--muted);text-decoration:none;border-bottom:2px solid transparent;white-space:nowrap}.pj-tabs a.on{color:var(--ink,var(--text));border-color:var(--accent)}
.pj-row{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));margin-bottom:10px}.pj-k{border:1px solid var(--line);border-radius:14px;background:var(--card,var(--surface));padding:12px 14px;min-width:0}.pj-k .k{font-size:11px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:var(--muted)}.pj-k .v{font-size:22px;font-weight:800;margin:4px 0 2px}.pj-k .v small{font-size:12px;color:var(--muted);margin-right:4px}.pj-k .s{font-size:12.5px;color:var(--muted)}
.pj-dn{color:var(--rd);font-weight:800}.pj-up{color:var(--ok,#1f8a5b);font-weight:800}.pj-bar{display:flex;height:20px;border-radius:7px;overflow:hidden;background:var(--line2,#eef0f3);margin:8px 0 6px}.pj-bar i{display:block;height:100%}.pj-lg{display:flex;gap:6px 14px;flex-wrap:wrap;font-size:12px;color:var(--muted);font-weight:700}.pj-lg b{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:5px;vertical-align:-1px}
.pj-t{width:100%;border-collapse:collapse;font-size:13px}.pj-t th{font-size:10.5px;text-transform:uppercase;letter-spacing:.04em;color:var(--muted);text-align:right;padding:6px 5px;border-bottom:1px solid var(--line);white-space:nowrap}.pj-t th:first-child,.pj-t td:first-child{text-align:left}.pj-t td{padding:6px 5px;border-bottom:1px solid var(--line2,var(--line));text-align:right;white-space:nowrap}.pj-t tr.sub td:first-child{padding-left:18px;color:var(--muted)}.pj-t tr.lvl td{font-weight:800}
.pj-in{width:64px;padding:5px 6px;border:1px solid var(--line);border-radius:7px;font:inherit;text-align:right;background:var(--surface);color:inherit}.pj-in.w{width:110px}.pj-scroll{overflow-x:auto}.pj-pg{border:1px solid var(--line);border-radius:14px;margin-top:10px;background:var(--card,var(--surface));overflow:hidden}.pj-pg>.h{display:flex;align-items:center;gap:10px;padding:12px 14px;font-weight:800;cursor:pointer;flex-wrap:wrap}.pj-pg>.h small{font-weight:700;color:var(--muted)}.pj-pg>.h .r{margin-left:auto;font-size:13px}.pj-pg .b{padding:0 14px 12px}
.pj-dot{width:10px;height:10px;border-radius:50%;flex:none}.pj-lk{background:none;border:0;cursor:pointer;color:var(--muted);padding:0 2px;font-size:13px}.pj-lk.on{color:var(--accent)}.pj-ln{font-size:12px;font-weight:800;color:var(--accent);background:none;border:0;cursor:pointer;padding:0 0 0 6px}.pj-ln.off{color:var(--muted)}
.pj-mo{display:flex;gap:3px;flex-wrap:wrap;margin:4px 0 10px}.pj-mo button{border:1px solid var(--line);background:var(--surface);border-radius:7px;padding:3px 6px;font:inherit;font-size:11.5px;font-weight:800;color:var(--muted);cursor:pointer}.pj-mo button.on{background:var(--accent);border-color:var(--accent);color:#fff}
.pj-wk .it2{display:flex;gap:12px;align-items:flex-start;padding:9px 0;border-top:1px solid var(--line2,var(--line))}.pj-wk .it2:first-of-type{border-top:0}.pj-wk .it2 b{font-size:19px;min-width:52px}.pj-wk small{display:block;color:var(--muted);font-size:12.5px}
.pj-warn{border-left:4px solid var(--rd);background:var(--hover,rgba(0,0,0,.04));border-radius:10px;padding:9px 12px;font-size:13px;margin-top:8px}.pj-warn.am{border-color:#f0b429}.pj-tag{font-size:11px;font-weight:800;border-radius:20px;padding:2px 8px;white-space:nowrap}.pj-tag.g{background:#e3f4ea;color:#1f6b46}.pj-tag.a{background:#fdf1d6;color:#8a5a00}.pj-tag.r{background:#fbe3e0;color:#9b2c20}.pj-tag.x{background:var(--hover,#eef0f3);color:var(--muted)}
[data-theme=dark] .pj-tag.g{background:#173a2a;color:#8fd6b0}[data-theme=dark] .pj-tag.a{background:#3a2e12;color:#f2c96b}[data-theme=dark] .pj-tag.r{background:#3d1d1a;color:#f2a69b}
.pj-as .g td{font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);padding-top:14px}.pj-as td.asrc{text-align:left;white-space:normal;color:var(--muted)}.pj-pf{margin:6px 0 4px;min-width:0}.pj-pf .k span{white-space:normal}.pj-pf .note{white-space:normal}.pj-pf td,.pj-pf th{padding:5px 6px}.pj-pf .pj-in{width:58px}.pj-pf .pj-in.w{width:118px}.pj-pf tr.t td{font-weight:800;border-top:2px solid var(--line)}
@media (max-width:700px){.pj-as,.pj-as>tbody,.pj-as>tbody>tr,.pj-as>tbody>tr>td{display:block;width:auto}.pj-as>tbody>tr.hd{display:none}.pj-as>tbody>tr.g>td{padding:14px 2px 6px;border:0}
.pj-as>tbody>tr.r{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 8px;border:1px solid var(--line);border-radius:14px;background:var(--card,var(--surface));padding:12px 13px;margin-bottom:8px}.pj-as>tbody>tr.r>td{border:0;padding:0;text-align:left;white-space:normal}
.pj-as>tbody>tr.r>td.an{font-weight:800;font-size:14px}.pj-as>tbody>tr.r>td.acf{text-align:right}.pj-as>tbody>tr.r>td.av,.pj-as>tbody>tr.r>td.asrc{grid-column:1/-1}.pj-as>tbody>tr.r>td.av .pj-in{width:100%;font-size:16px;font-weight:700;padding:10px 12px;text-align:left;border-radius:10px}.pj-as>tbody>tr.r>td.asrc{font-size:12.5px}
.pj-as>tbody>tr.pf>td{padding:0 0 10px;border:0}.pj-pf .pj-in{width:46px}.pj-pf .pj-in.w{width:92px}.pj-pf td,.pj-pf th{padding:5px 3px}.pj-as>tbody>tr.pf .pj-scroll{overflow:visible}}
.pj-sens .r2x{display:grid;grid-template-columns:minmax(0,190px) 1fr 70px;gap:10px;align-items:center;padding:6px 0;font-size:13px}.pj-sens .tt{height:11px;border-radius:4px;background:#1f8a5b}</style>`;
  const pill = (attr, cur, v, l) => `<button type="button" class="chip${cur === v ? ' on' : ''}" ${attr}="${v}">${l}</button>`;
  const kc = (k, v, s, money) => `<div class="pj-k"><div class="k">${k}</div><div class="v">${money ? '<small>MWK</small>' : ''}${v}</div><div class="s">${s || ''}</div></div>`;
  function head(tab){ const D = draft(), y = D.fy, A = agreed(), at = UI.at == null ? monOf(t0()) : UI.at, [a, b] = range(UI.per, at);
    return `${CSS}<a class="crumb" href="#plan">‹ Plan</a><div class="ph"><div class="tt"><h1>Projections</h1><p>${fyLabel(y)} plan, Sep–Aug · ${A ? `version ${A.v}, agreed ${new Date(A.at).toLocaleDateString('en-GB', {day: 'numeric', month: 'short'})}` : 'not agreed yet'}${dirty ? ' · unsaved changes' : ''}</p></div>
      ${isDir() ? `<div class="acts">${dirty ? '<button type="button" class="btn" data-pjsave>Save</button>' : ''}<button type="button" class="btn n" data-pjagree>${A ? 'Agree as version ' + (A.v + 1) : 'Agree as version 1'}</button></div>` : ''}</div>
      <div class="pj-pills" style="margin-bottom:10px">${[['all', 'All programmes', '']].concat(PG.map(p => [p.id, p.n, p.c])).map(([k, l, c]) => `<button type="button" class="chip${UI.prog === k ? ' on' : ''}" data-pjprog="${k}">${c ? `<i class="pj-dot" style="display:inline-block;width:8px;height:8px;margin-right:6px;background:${c}"></i>` : ''}${l}</button>`).join('')}</div>
      <div class="pj-pills">${Object.entries(PER).map(([k, [l]]) => pill('data-pjper', UI.per, k, l)).join('')}<button type="button" class="btn sm" data-pjat="-1" aria-label="Earlier">‹</button><b style="font-size:13.5px">${rangeL(UI.per, a, b, y)}</b><button type="button" class="btn sm" data-pjat="1" aria-label="Later">›</button>
        <span style="margin-left:auto"></span>${[['low', 'Low'], ['exp', 'Expected'], ['high', 'High']].map(([k, l]) => pill('data-pjscen', UI.scen, k, l)).join('')}</div>
      ${termsIn(y).length ? '' : `<div class="pj-warn" style="margin:10px 0 0"><b>No School terms for ${fyLabel(y)}.</b> Term to Term, Holiday and Exam Drill count 0 weeks. ${isDir() ? '<a href="#set/terms">Set the terms</a>' : ''}</div>`}
      <div class="pj-tabs">${[['', 'Overview'], ['bricks', 'Bricks'], ['cap', 'Capacity and cash'], ['ass', 'Assumptions']].map(([k, l]) => `<a href="#proj${k ? '/' + k : ''}" class="${tab === k ? 'on' : ''}">${l}</a>`).join('')}</div>`; }
  const per = () => { const at = UI.at == null ? monOf(t0()) : UI.at; return range(UI.per, at); };

  /* secured (invoices for the period, by day) and likely (renewals of periods that end before it ends) */
  const mEnd = (y, i) => { const [yy, mm] = isoM(y, i).split('-').map(Number); return isoD(new Date(Date.UTC(yy, mm, 0))); };
  function cover(a, b, prog){ const y = draft().fy, A0 = isoM(y, a) + '-01', B0 = mEnd(y, b), inv = docs().filter(d => d.type === 'invoice' && d.periodStart && d.periodEnd && d.periodStart <= d.periodEnd && (!prog || prog === 'all' || progOfDoc(d) === prog));
    const days = (s0, e0) => s0 > e0 ? 0 : Math.round((dD(e0) - dD(s0)) / DAY) + 1;
    let sec = 0, lik = 0; const ren = (draft().A.ren != null ? draft().A.ren : draft()._ren != null ? draft()._ren : 76) / 100;
    inv.forEach(d => { const tot = totOf(d), all = days(d.periodStart, d.periodEnd), daily = all ? tot / all : 0;
      sec += daily * days(d.periodStart > A0 ? d.periodStart : A0, d.periodEnd < B0 ? d.periodEnd : B0);
      const later = inv.some(x => x !== d && nk(x.student) === nk(d.student) && x.periodStart > d.periodEnd.slice(0, 7));
      if(!later && d.periodEnd >= A0 && d.periodEnd < B0) lik += daily * ren * days(addD(d.periodEnd, 1), B0); });
    return {sec, lik}; }
  function chart(M, G, ACT, D){ const X = i => 46 + i * 46, mx = Math.max(1, ...M.inc, ...G, ...ACT) * 1.12, Y = v => 200 - v / mx * 180;
    let s = `<svg viewBox="0 0 600 230" width="100%" height="230" role="img" aria-label="Money in by month">`;
    [0, .25, .5, .75, 1].forEach(f => { const v = mx * f; s += `<line x1="34" x2="596" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line2,#eef0f3)"/><text x="0" y="${Y(v) + 4}" font-size="10" fill="var(--muted)">${mk(v)}</text>`; });
    for(let i = 0; i < 12; i++){ s += `<rect x="${X(i) - 22}" y="10" width="44" height="200" fill="transparent" data-pjtr="${i}" style="cursor:pointer"><title>${MON[i]}: how the plan is worked out</title></rect>`; let y0 = 200; PG.filter(p => M.P[p.id]).forEach(p => { const v = ((M.P[p.id] || {}).inc || [])[i] || 0, h = v / mx * 180; if(h > .5){ s += `<rect x="${X(i) - 14}" y="${y0 - h}" width="28" height="${h}" fill="${p.c}" rx="2" data-pjtr="${i}" style="cursor:pointer"><title>${p.n} · ${MON[i]} · MWK ${mk(v)}</title></rect>`; y0 -= h; } });
      s += `<text x="${X(i)}" y="218" font-size="10" fill="var(--muted)" text-anchor="middle">${MON[i]}</text>`; }
    if(G.some(v => v)) s += `<polyline fill="none" stroke="#c0392b" stroke-width="2" stroke-dasharray="5 4" points="${G.map((v, i) => `${X(i)},${Y(v)}`).join(' ')}"/>`;
    const now = Math.min(11, nowIx(D.fy)), AL = now < 0 ? [] : ACT.slice(0, now + 1);
    s += `<polyline fill="none" stroke="var(--ink,#14213d)" stroke-width="2.5" points="${AL.map((v, i) => `${X(i)},${Y(v)}`).join(' ')}"/>` + AL.map((v, i) => `<circle cx="${X(i)}" cy="${Y(v)}" r="3.5" fill="var(--ink,#14213d)"><title>Actual · ${MON[i]} · MWK ${mk(v)}</title></circle>`).join('');
    return s + `</svg><div class="pj-lg">${PG.filter(p => M.P[p.id]).map(p => `<span><b style="background:${p.c}"></b>${p.n}</span>`).join('')}<span><b style="background:#c0392b"></b>Goal</span><span><b style="background:var(--ink,#14213d)"></b>${UI.act === 'earn' ? 'Earned' : 'Received'}</span></div>`; }
  /* how a month's plan is worked out: every brick with money in it */
  function trace(i){ const P0 = UI.src === 'draft' || !agreed() ? draft() : planSrc(), M = model(P0, UI.scen, UI.prog), y = P0.fy; let tot = 0;
    const L = []; progs(UI.prog).forEach(p => { const pr = P0.P[p.id]; if(!pr) return; leaves(pr, p.id).forEach(x => { const r = (M.P[p.id] || {rows: {}}).rows[x.key]; if(!r || !(r.y[i] > .5)) return; tot += r.y[i];
      const v = x.v, f = r.sp[i], what = rowName(p, x) + ' · ' + MODE[x.m].toLowerCase(), base = `${th(Math.round(r.st * 10) / 10)}${noSb(p) ? '' : ' × ' + th(v.sb) + ' subjects'} × ${th(v.sw)} ${p.kind === 'wk' || p.kind === 'coh' ? 'a week' : p.ul.toLowerCase()} × ${th(v.fee)}`;
      const how = p.kind === 'wk' || p.kind === 'coh' ? `${base} × ${Math.round(f * 10) / 10} weeks` : p.kind === 'mo' ? base : `${base} × ${Math.round(f * 100)}% of the holiday`;
      L.push(`<div class="it"><span class="t"><b>${e(p.n)} · ${e(what)}</b><small>${how}</small></span><b>${th(Math.round(r.y[i]))}</b></div>`); }); });
    openSheet(`<div class="hx"><h3>${MONF[i]} ${isoM(y, i).slice(0, 4)} · plan</h3><button class="ib" data-close>✕</button></div><p class="sp">${UI.src === 'draft' || !agreed() ? 'Your draft' : 'Agreed version ' + agreed().v} · ${({low: 'Low', exp: 'Expected', high: 'High'})[UI.scen]}</p>
      <div class="card">${L.join('') || '<p class="empty">No money in the plan this month.</p>'}</div><div class="it" style="font-weight:800"><span class="t">${MONF[i]}</span><b>MWK ${th(Math.round(tot))}</b></div>`); }

  function overview(){ const D = draft(), A0 = agreed(), useD = UI.src === 'draft' || !A0, P0 = useD ? D : planSrc(), pg = UI.prog, M = model(P0, UI.scen, pg), F = model(D, UI.scen, pg), [a, b] = per(), y = D.fy, ACT = actualByMonth(y, pg), now = nowIx(y);
    const G = goalBy(P0, pg), goal = sum(G, a, b), plan = sum(M.inc, a, b), past = Math.min(b, now - 1);
    const fc = (past >= a ? sum(ACT, a, past) : 0) + sum(F.inc, Math.max(a, past + 1), b), prof = profOf(M, a, b), gpY = goalProf(P0, pg), gY = sum(G, 0, 11), gpPer = gpY && gY ? gpY * goal / gY : 0;
    const C = cover(a, b, pg), sec = Math.min(plan, C.sec), lik = Math.min(Math.max(0, plan - sec), C.lik), find = Math.max(0, plan - sec - lik), gap = Math.max(0, goal - plan), T = Math.max(goal, plan, 1);
    const w = v => (v / T * 100).toFixed(1) + '%';
    const earn = UI.act === 'earn';
    let h = head('') + `<div class="pj-pills" style="margin-bottom:10px">${pill('data-pjact', UI.act, 'earn', 'Earned')}${pill('data-pjact', UI.act, 'rec', 'Received')}${A0 ? `<select class="in" data-pjsrc style="width:auto;padding:6px 10px"><option value="agreed"${useD ? '' : ' selected'}>Plan: agreed version ${A0.v}</option><option value="draft"${useD ? ' selected' : ''}>Plan: your draft</option></select>` : '<span class="note">Plan: your draft (nothing agreed yet)</span>'}</div><div class="pj-row">${kc('Goal · ' + rangeL(UI.per, a, b, y), goal ? mk(goal) : '–', goal ? (pg === 'all' ? `the programmes added up · profit goal MWK ${mk(gpPer)}` : goalsOf(P0)[pg].own ? `your goal for ${PGK[pg].n}` : `${PGK[pg].n}’s share, from your mix`) : isDir() ? '<a href="#proj/ass">Set the year’s goal</a>' : 'No goal set', true)}
      ${kc(useD ? 'Plan · draft' : 'Plan · version ' + A0.v, mk(plan), goal ? (gap ? `<span class="pj-dn">MWK ${mk(gap)} short</span> of the goal` : '<span class="pj-up">Covers the goal</span>') : 'what the bricks add up to', true)}
      ${kc(earn ? 'Earned so far' : 'Received so far', mk(past >= a ? sum(ACT, a, past) : 0), earn ? 'invoices spread over their periods' : 'receipts', true)}${kc('Forecast', mk(fc), (earn ? 'earned' : 'received') + ' so far + your draft for the months left', true)}</div><div class="pj-row">${kc('Profit in plan', mk(prof), `${pct(plan ? prof / plan * 100 : null)} margin${gpPer ? ' · goal ' + mk(gpPer) : ''}`, true)}</div>
      <div class="pj-k" style="margin-bottom:10px"><div class="k">How the ${goal ? 'goal' : 'plan'} is covered</div><div class="pj-bar"><i style="width:${w(sec)};background:#1f8a5b"></i><i style="width:${w(lik)};background:#f0b429"></i><i style="width:${w(find)};background:#3b82c4"></i><i style="width:${w(gap)};background:repeating-linear-gradient(45deg,#c0392b44 0 6px,transparent 6px 12px)"></i></div>
        <div class="pj-lg"><span><b style="background:#1f8a5b"></b>Secured · MWK ${mk(sec)} · invoiced for these months</span><span><b style="background:#f0b429"></b>Likely · ${mk(lik)} · renewals at ${pct(D.A.ren != null ? D.A.ren : D._ren != null ? D._ren : 76)}</span><span><b style="background:#3b82c4"></b>To find · ${mk(find)} · new students in the bricks</span>${gap ? `<span><b style="background:#c0392b55"></b>Gap · ${mk(gap)} · in no brick yet</span>` : ''}</div></div>
      ${pg === 'all' && goal ? `<div class="pj-k" style="margin-bottom:10px"><div class="k">Goals by programme · ${rangeL(UI.per, a, b, y)}</div><div class="pj-row" style="margin:8px 0 0">${PG.map(p => { const gp = sum(goalBy(P0, p.id), a, b), pl = sum(model(P0, UI.scen, p.id).inc, a, b); return `<div class="pj-k" style="padding:9px 11px"><div class="k" style="display:flex;gap:6px;align-items:center"><i class="pj-dot" style="background:${p.c}"></i>${p.n}</div><div class="v" style="font-size:17px"><small>MWK</small>${mk(gp)}</div><div class="s">${goalsOf(P0)[p.id].own ? 'your goal' : 'from the mix'}${profSum((P0.prof || {})[p.id]) ? ' · profile' : ''} · plan ${mk(pl)}${pl < gp ? ' <span class="pj-dn">short</span>' : ''}</div></div>`; }).join('')}</div></div>` : ''}
      <div class="pj-k" style="margin-bottom:10px"><div class="k">Money in by month · plan${pg === 'all' ? ' by programme' : ''}, goal and ${earn ? 'earned' : 'received'} · tap a month</div>${chart(M, G, ACT, D)}</div>`;
    h += (now >= 0 && now <= 11 ? week(M, now, pg) : '') + `<p class="note">Low and High move every brick’s students by ${Math.round((1 - SCEN.low) * 100)}%.</p>`;
    return h; }
  /* this week: what keeps the plan on track */
  function week(M, now, prog){ const t = t0(), D = draft(), y = D.fy, cards = docs().filter(d => d.type === 'card' && d.periodStart <= t && d.periodEnd >= t);
    const act = {}; PG.forEach(p => act[p.id] = new Set(cards.filter(c => progOfDoc(c) === p.id).map(c => nk(c.student))).size);
    const rows = progs(prog).filter(p => ((M.P[p.id] || {}).inc || [])[now] > 0).map(p => ({p, plan: Math.round(((M.P[p.id] || {}).st || [])[now] || 0), have: act[p.id]}));
    const short = rows.reduce((s, r) => s + Math.max(0, r.plan - r.have), 0), dl = new Date(t), left = Math.max(1, Math.ceil((new Date(dl.getFullYear(), dl.getMonth() + 1, 0).getDate() - dl.getDate() + 1) / 7));
    const enrol = Math.ceil(short / left), conv = (D.A.conv != null ? D.A.conv : D._conv != null ? D._conv : 45) / 100, quotes = Math.ceil(enrol / Math.max(.05, conv));
    const inv = docs().filter(d => d.type === 'invoice' && d.periodEnd), soon = inv.filter(d => d.periodEnd >= t && d.periodEnd <= HD.addDays(t, 21) && !inv.some(x => x !== d && nk(x.student) === nk(d.student) && x.periodStart >= d.periodEnd.slice(0, 7)));
    const quoted = soon.filter(d => docs().some(q => q.type === 'quote' && nk(q.student) === nk(d.student) && (q.date || '') >= HD.addDays(d.periodEnd, -30))).length;
    let due = 0, n = 0, late = 0; const wkEnd = HD.addDays(t, 6);
    docs().filter(d => d.type === 'invoice').forEach(d => { const tot = totOf(d), paid = Math.max(num(d.paid), ...docs().filter(r => r.type === 'receipt' && String(r.ref || '').trim().toUpperCase() === String(d.number || '').trim().toUpperCase()).map(r => num(r.prevPaid) + num(r.received)), 0);
      const R = window.PAYPLAN && tot - paid > .5 ? PAYPLAN.rows(d, tot, t) : null; if(!R) return; PAYPLAN.mark(R, paid); R.filter(x => !x.paid && x.due && x.due <= wkEnd).forEach(x => { due += x.left != null ? x.left : x.amt; n++; if(x.due < t) late++; }); });
    const it = (v, t1, s) => `<div class="it2"><b>${v}</b><div><strong>${t1}</strong><small>${s}</small></div></div>`;
    return `<div class="h2">This week · to stay on the plan</div><div class="pj-row"><div class="pj-k pj-wk">${it(enrol, 'New enrolments this week', `${short} short of this month’s plan · ${left} week${left > 1 ? 's' : ''} left`)}${it(quotes, 'Quotes to send', `at your ${pct(conv * 100)} quote-to-invoice rate`)}${it(soon.length, 'Renewals due', `periods ending in the next 3 weeks · ${soon.length - quoted} not quoted yet`)}${it(mk(due), 'Cash due', `${n} instalment${n === 1 ? '' : 's'}${late ? ` · <span class="pj-dn">${late} late</span>` : ''}`)}</div>
      <div class="pj-k"><div class="k">Students against plan · ${MON[now]}</div>${rows.map(r => `<div style="padding:7px 0;border-top:1px solid var(--line2,var(--line))"><div style="display:flex;justify-content:space-between;font-size:13.5px"><b>${r.p.n}</b><span>${r.have} of ${r.plan}${r.have < r.plan * .9 ? ' <span class="pj-tag a">behind</span>' : ''}</span></div><div class="pj-bar" style="height:7px;margin:5px 0 0"><i style="width:${Math.min(100, r.plan ? r.have / r.plan * 100 : 100)}%;background:${r.p.c}"></i></div></div>`).join('') || '<p class="note">No programme runs this month in the plan.</p>'}</div></div>`; }

  /* ---------- Bricks ---------- */
  /* a row's name: the level, the cohort, the holiday or the exam series */
  const rowLabel = (p, r) => r.kind === 'coh' ? `${cohName(r.from)} · ${dShort(r.from)} to ${dShort(r.to)}` : r.kind === 'hol' ? `${r.name} · ${dShort(r.from)} to ${dShort(r.to)}` : r.kind === 'drl' ? r.name : (LVK[r.lv] ? LVK[r.lv][1] + (LVK[r.lv][2] ? ` (${LVK[r.lv][2]})` : '') : r.id);
  const rowName = (p, x) => (x.r.kind ? (x.r.kind === 'coh' ? cohName(x.r.from) : x.r.name) : LVK[x.lv] ? LVK[x.lv][1] : x.r.id) + (x.y ? ' Y' + x.y : '');
  /* the strip above a programme's table: weeks of tuition, holiday weeks, the cohorts, or the months Marathon runs */
  function strip(D, p, pr, ed){ const y = D.fy, box = (m, v, on, attr) => `<label style="display:block;border:1px solid ${on ? 'var(--accent)' : 'var(--line)'};border-radius:9px;padding:5px 2px;text-align:center;font-size:11px;font-weight:800;color:var(--muted);background:var(--surface)">${m}${attr ? `<input ${attr} value="${v}" inputmode="decimal" aria-label="${m}" style="display:block;width:100%;border:0;background:none;text-align:center;font:inherit;font-size:14px;font-weight:800;color:var(--ink,var(--text));padding:2px 0 0">` : `<b style="display:block;font-size:14px;color:${v ? 'var(--ink,var(--text))' : 'var(--muted)'};margin-top:2px">${v}</b>`}</label>`;
    const grid = x => `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(46px,1fr));gap:4px;margin:6px 0 4px">${x}</div>`;
    if(p.kind === 'wk'){ const W = weeksOf(D, pr), T = W.reduce((a, b) => a + b, 0), typed = i => pr.wk && pr.wk[i] != null && pr.wk[i] !== '';
      return `<div class="pj-k" style="margin-bottom:10px"><div class="k" style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><span>Weeks of tuition a month · outside the holidays</span>${ed && (pr.wk || []).some((v, i) => typed(i)) ? '<button type="button" class="pj-ln" data-pjwkr>Reset to School terms</button>' : '<a class="pj-ln" href="#set/terms">Settings › School terms</a>'}</div>
        ${grid(MON.map((m, i) => box(m, Math.round(W[i] * 10) / 10, typed(i), ed ? `data-pjwk="${i}"` : '')).join(''))}<div class="s">${Math.round(T * 10) / 10} weeks · ${Math.round(T / 4 * 10) / 10} periods a year</div></div>`; }
    if(p.kind === 'hol' || p.kind === 'drl'){ const W = Z12(); holidays(y).forEach(h => daysBy(y, h.from, h.to).forEach((n, i) => W[i] += n));
      return `<div class="pj-k" style="margin-bottom:10px"><div class="k" style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><span>Holiday weeks a month</span><a class="pj-ln" href="#set/terms">Settings › School terms</a></div>${grid(MON.map((m, i) => box(m, Math.round(W[i] / 5 * 10) / 10, false)).join(''))}<div class="s">The gaps between School terms</div></div>`; }
    if(p.kind === 'coh'){ const H = holidays(y), pos = d => Math.max(0, Math.min(100, (dD(d) - dD(fyA(y))) / (dD(fyB(y)) - dD(fyA(y)) + DAY) * 100));
      const shade = H.map(h => `<i style="position:absolute;left:${pos(h.from)}%;width:${pos(h.to) - pos(h.from)}%;top:0;bottom:0;background:repeating-linear-gradient(45deg,#f0b42933 0 6px,transparent 6px 12px)"></i>`).join('');
      const bars = pr.rows.map(r => { const st = (+(r.i || {}).st || 0) + (pr.onl ? +(r.o || {}).st || 0 : 0); return `<div style="position:relative;height:22px;margin:4px 0"><i style="position:absolute;left:${pos(r.from)}%;width:${Math.max(2, pos(r.to) - pos(r.from))}%;top:0;bottom:0;border-radius:6px;background:${p.c};opacity:.85"></i><span style="position:absolute;left:calc(${pos(r.from)}% + 8px);top:3px;font-size:11.5px;font-weight:800;color:#fff;white-space:nowrap">${MON[monOf(r.from)]} cohort · ${st}</span></div>`; }).join('');
      const sug = pr.rows.some(r => r.sug);
      return `<div class="pj-k" style="margin-bottom:10px"><div class="k" style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><span>Cohorts across ${fyLabel(y)} · holidays shaded</span><a class="pj-ln" href="#set/progs/ft">Settings › Programmes › Fast Track</a></div><div style="position:relative;margin-top:8px">${shade}${bars}</div>
        <div style="display:grid;grid-template-columns:repeat(12,1fr);font-size:10.5px;color:var(--muted);font-weight:700;margin-top:4px">${MON.map(m => `<span>${m}</span>`).join('')}</div>${sug ? '<div class="pj-warn am">No Fast Track runs for this year in Settings › Programmes yet: these start dates are suggested.</div>' : ''}</div>`; }
    return `<div class="pj-mo">${MON.map((m, i) => `<button type="button" class="${pr.mo[i] ? 'on' : ''}" data-pjmo="${p.id}|${i}" ${ed ? '' : 'disabled'}>${m}</button>`).join('')}</div>`; }
  function bricks(){ const D = draft(), ed = isDir(), [a, b] = per(), C = cols(), show = k => C.includes(k), y = D.fy;
    let h = head('bricks') + `<div class="pj-pills" style="margin:0 0 8px"><button type="button" class="chip${UI.hide ? ' on' : ''}" data-pjhide>Hide empty rows</button><span style="margin-left:auto"></span><button type="button" class="btn sm" data-pjcols>Columns ▾</button></div>`
      + (UI.colsOpen ? `<div class="pj-k" style="margin-bottom:10px"><div class="k">Columns · saved for you</div><div class="pj-pills" style="margin-top:8px">${COLS.map(([k, l]) => `<button type="button" class="chip${show(k) ? ' on' : ''}" data-pjcol="${k}">${l}</button>`).join('')}</div></div>` : '');
    progs(UI.prog).forEach(p => { const pr = D.P[p.id], M = model(D, 'exp', p.id), o = M.P[p.id] || {inc: Z12(), cost: Z12(), st: [0], rows: {}}, open = UI.prog !== 'all' || UI.open === p.id, inc = sum(o.inc, a, b), cost = sum(o.cost, a, b), st = Math.round(Math.max(0, ...o.st));
      h += `<div class="pj-pg"><div class="h" ${UI.prog === 'all' ? `data-pjopen="${p.id}"` : ''}><span class="pj-dot" style="background:${p.c}"></span>${p.n}<small>· ${st} students · ${p.note}</small><span class="r">MWK ${mk(inc)} in ${PER[UI.per][0].toLowerCase()} · ${pct(inc ? (inc - cost) / inc * 100 : null)} margin${UI.prog === 'all' ? (open ? ' ▾' : ' ›') : ''}</span></div>`;
      if(!open){ h += '</div>'; return; }
      const cl = C.filter(k => !(noSb(p) && k === 'sb') && !(k === 'wk' && !(p.kind === 'wk' || p.kind === 'coh')) && !(k === 'nw' && !(p.kind === 'wk' || p.kind === 'mo')));
      const lab = {st: 'Students', sb: 'Subjects', sw: p.ul, fee: 'Fee a session', wk: 'A week', mo: p.kind === 'coh' ? 'The course' : UNIT[p.kind], per: 'In ' + PER[UI.per][0].toLowerCase(), mg: 'Margin', hrs: 'Hours a month', nw: 'New a term'};
      const inp = (path, v, w) => ed ? `<input class="pj-in${w ? ' w' : ''}" data-pjf="${path}" value="${e(th(v))}" inputmode="decimal">` : e(th(v));
      const cell = (k, L, x, path) => k === 'st' ? inp(path + '|st', L.v.st) : k === 'sb' ? inp(path + '|sb', L.v.sb) : k === 'sw' ? inp(path + '|sw', L.v.sw) : k === 'fee' ? inp(path + '|fee', L.v.fee, 1)
        : k === 'wk' ? `<span style="color:var(--muted)">${x.wk != null ? th(Math.round(x.wk)) : '–'}</span>` : k === 'mo' ? `<b>${th(Math.round(x.unit || 0))}</b>` : k === 'per' ? mk(sum(x.y || Z12(), a, b)) : k === 'mg' ? pct(x.m) : k === 'hrs' ? Math.round(x.hrs || 0) : k === 'nw' ? (x.nw || 0) : '';
      const LL = leaves(pr, p.id), tag = m => `<span class="pj-tag ${m === 'o' ? 'g' : 'x'}" style="margin-left:6px">${MODE[m]}</span>`, H = holidays(y);
      h += `<div class="b">${strip(D, p, pr, ed)}
        <div class="pj-pills" style="margin:0 0 8px">${ed ? `<button type="button" class="chip${pr.onl ? ' on' : ''}" data-pjonl="${p.id}">Online allowed</button>` : ''}<span class="note">Students a session: ${inp(p.id + '|grp', pr.grp)}</span></div>
        <div class="pj-scroll"><table class="pj-t"><tr><th>Brick</th>${cl.map(k => `<th>${lab[k]}</th>`).join('')}</tr>`;
      pr.rows.forEach((r, ri) => { const L0 = LVK[r.lv], sp = !!(r.lv && pr.split[r.lv] && r.yrs), mine = LL.filter(L => L.ri === ri), any = mine.some(L => +L.v.st > 0);
        if(UI.hide && !any && !r.kind) return;
        const tot = mine.reduce((s2, L) => s2 + sum(((o.rows[L.key] || {}).y || Z12()), a, b), 0), stT = mine.reduce((s2, L) => s2 + (+L.v.st || 0), 0);
        const hz = r.kind === 'drl' ? (ed ? ` <select class="in" data-pjhz="${p.id}|${ri}" style="width:auto;padding:3px 8px;font-size:12.5px;display:inline-block">${H.map(x => `<option value="${x.id}"${x.id === r.hz ? ' selected' : ''}>${e(x.name)}</option>`).join('') || '<option>No holidays</option>'}</select>` : ` · ${e((H.find(x => x.id === r.hz) || {}).name || 'no holiday')}`) : '';
        const links = ed ? `<button type="button" class="pj-ln${r.lock ? '' : ' off'}" data-pjlock="${p.id}|${ri}">${r.lock ? 'Locked' : 'Lock'}</button>${!r.kind && L0 && L0[3] ? `<button type="button" class="pj-ln" data-pjsplit="${p.id}|${ri}">${sp ? 'Join' : 'Split by year'}</button>` : ''}` : r.lock ? ' <span class="pj-tag x">Locked</span>' : '';
        h += `<tr class="lvl"><td colspan="${cl.length + 1}">${e(rowLabel(p, r))}${r.kind === 'hol' ? ` · ${Math.round(wdTotal(r.from, r.to) / 5 * 10) / 10} weeks` : ''}${hz}${r.gone ? ' <span class="pj-tag a">not in Settings any more</span>' : ''}${links} <span style="color:var(--muted);font-weight:700">· ${stT} students · MWK ${mk(tot)} in ${PER[UI.per][0].toLowerCase()}</span></td></tr>`;
        mine.forEach(L => { if(UI.hide && !(+L.v.st > 0) && any && sp) return; const x = o.rows[L.key] || {}, path = `${p.id}|${ri}|${L.yi}|${L.m}`;
          h += `<tr class="sub"><td>${L.y ? 'Year ' + L.y : ''}${tag(L.m)}</td>${cl.map(k => `<td>${cell(k, L, x, path)}</td>`).join('')}</tr>`; }); });
      const how = {wk: 'A period = a week × 4. A month = a week × its weeks of tuition.', coh: 'The course = a week × its weeks (17 or so), spread over its 4 months, holidays included.', hol: 'The holiday = students × subjects × sessions × fee, spread over its weeks.', drl: 'The drill = students × papers × fee, in the holiday you pick.', mo: 'A month = students × sessions × fee, in the months it runs.'}[p.kind];
      h += `</table></div><p class="note" style="margin:8px 0 0">${how}</p></div></div>`; });
    return h + gapBlock(D); }

  /* close the gap: your mix, or capacity first (best margin until tutor hours run out); each programme adds to its best-paying brick that has students */
  function gapPlan(D){ const [a, b] = per(), pg = UI.prog, G = goalBy(planSrc(), pg), goal = sum(G, a, b), M = model(D, 'exp', pg), plan = sum(M.inc, a, b), gap = Math.max(0, goal - plan);
    if(!gap) return {gap: 0, adds: []};
    const R0 = rates(), one = (p, L) => { const pr = D.P[p.id], c = calc(p, pr, Object.assign({}, L, {v: Object.assign({}, L.v, {st: 1})}), spread(D, p, pr, L.r), 1, R0); return {u: sum(c.y, a, b), h1: Math.max(0, ...c.hrs.slice(a, b + 1))}; };
    const cand = p => { const pr = D.P[p.id]; let best = null; leaves(pr, p.id).forEach(L => { if(L.lock) return; const x = one(p, L); const sc = ((+L.v.st || 0) > 0 ? 1e12 : 0) + x.u; if(x.u > 0 && (!best || sc > best.sc)) best = {L, u: x.u, h1: x.h1, sc}; }); return best; };
    const adds = []; let left = gap, P = progs(pg);
    if(UI.gapBy === 'mix'){ const tot = P.reduce((s2, p) => s2 + (+D.mix[p.id] || 0), 0) || 1;
      P.forEach(p => { const sh = P.length === 1 ? 1 : (+D.mix[p.id] || 0) / tot; if(!sh) return; const c = cand(p); if(!c) return; const n = Math.ceil(gap * sh / c.u); if(n > 0){ adds.push({p, L: c.L, n, inc: n * c.u}); left -= n * c.u; } }); }
    else { const cap = (+D.A.hrs || 650), hrsNow = Math.max(...model(D, 'exp', 'all').hrs.slice(a, b + 1)); let room = Math.max(0, cap - hrsNow);
      const mg = p => { const o = M.P[p.id] || {}, i = sum(o.inc || [0], 0, 11), c = sum(o.cost || [0], 0, 11); return i ? (i - c) / i : 0; };
      P.slice().sort((x, y) => mg(y) - mg(x)).forEach(p => { if(left <= 0) return; const c = cand(p); if(!c) return;
        const n = Math.min(Math.ceil(left / c.u), c.h1 ? Math.floor(room / c.h1) : Math.ceil(left / c.u)); if(n > 0){ adds.push({p, L: c.L, n, inc: n * c.u}); left -= n * c.u; room -= n * c.h1; } }); }
    return {gap, adds, left: Math.max(0, left)}; }
  const addTo = (D, x, n) => { const r = D.P[x.p.id].rows[x.L.ri], v = x.L.yi >= 0 ? r.yrs[x.L.yi][x.L.m] : r[x.L.m]; v.st = (+v.st || 0) + n; };
  const leafName = x => `${rowName(x.p, x.L)} · ${MODE[x.L.m].toLowerCase()}`;
  function gapBlock(D){ const g = gapPlan(D), [a, b] = per(); if(!sum(goalBy(planSrc(), UI.prog), 0, 11)) return `<div class="h2">Close the gap</div><p class="note">${UI.prog === 'all' ? 'Set the year’s income goal' : 'Set a goal for ' + PGK[UI.prog].n} in Assumptions to see the gap.</p>`;
    if(!g.gap) return `<div class="h2">Close the gap</div><div class="pj-k"><span class="pj-up">The bricks cover the goal for ${rangeL(UI.per, a, b, D.fy)}.</span></div>`;
    const n = g.adds.reduce((s2, x) => s2 + x.n, 0), cpn = +D.A.cpn || 31000, P1 = JSON.parse(JSON.stringify(D)); g.adds.forEach(x => addTo(P1, x, x.n));
    const M = model(D, 'exp', 'all'), M1 = model(P1, 'exp', 'all'), dh = Math.max(...M1.hrs.slice(a, b + 1)) - Math.max(...M.hrs.slice(a, b + 1)), over = M1.hrs.map((h, i) => h > (+D.A.hrs || 650) && i >= a && i <= b ? MON[i] : '').filter(Boolean);
    return `<div class="h2">Close the gap · MWK ${mk(g.gap)} short in ${rangeL(UI.per, a, b, D.fy)}</div><div class="pj-row"><div class="pj-k"><div class="k">How to fill it</div><div class="pj-pills" style="margin:8px 0">${pill('data-pjgap', UI.gapBy, 'mix', 'Your mix')}${pill('data-pjgap', UI.gapBy, 'cap', 'Capacity first')}</div>
      <div class="pj-scroll">${UI.gapBy === 'mix' && UI.prog === 'all' ? `<table class="pj-t"><tr><th>Programme</th><th>Share</th><th>Adds</th></tr>${PG.map(p => { const x = g.adds.find(y => y.p === p); return `<tr><td>${p.n}</td><td>${isDir() ? `<input class="pj-in" data-pjmix="${p.id}" value="${+D.mix[p.id] || 0}" inputmode="numeric">%` : (+D.mix[p.id] || 0) + '%'}</td><td>${x ? `+${x.n} · ${leafName(x)}` : '–'}</td></tr>`; }).join('')}</table>`
        : `<table class="pj-t"><tr><th>Programme</th><th>Adds</th><th>Brings</th></tr>${g.adds.map(x => `<tr><td>${x.p.n}</td><td>+${x.n} · ${leafName(x)}</td><td>MWK ${mk(x.inc)}</td></tr>`).join('') || '<tr><td colspan="3">No room left in tutor hours.</td></tr>'}</table>`}</div>
      ${isDir() && g.adds.length ? '<div class="acts" style="margin-top:8px"><button type="button" class="btn n" data-pjuse>Use these</button></div><p class="note">Nothing changes until “Use these”. Locked bricks stay as they are.</p>' : ''}</div>
      <div class="pj-k pj-wk"><div class="k">What that takes</div><div class="it2"><b>+${n}</b><div><strong>students</strong><small>across ${rangeL(UI.per, a, b, D.fy)}</small></div></div><div class="it2"><b>+${Math.round(dh)} h</b><div><strong>tutor hours a month, at the busiest</strong><small>${D.A.hrs || 650} h available</small></div></div><div class="it2"><b>+${mk(n * cpn)}</b><div><strong>marketing</strong><small>at MWK ${mk(cpn)} a new student</small></div></div>
      ${g.left > 1 ? `<div class="pj-warn"><b>Not reachable this way:</b> MWK ${mk(g.left)} still short. ${UI.gapBy === 'cap' ? 'Tutor hours run out first.' : 'Unlock a brick or change the mix.'} Add a tutor, a programme or a new stream.</div>` : ''}${over.length ? `<div class="pj-warn am">Over tutor hours in ${over.join(', ')}.</div>` : ''}</div></div>`; }

  /* ---------- Capacity and cash ---------- */
  function capPage(){ const D = draft(), M = model(UI.src === 'draft' || !agreed() ? D : planSrc(), UI.scen, UI.prog), A = D.A, cap = +A.hrs || 650, mx = Math.max(cap, ...M.hrs) * 1.1, rooms = +A.rooms || 3, roomH = rooms * 9 * 26;
    const bars = M.hrs.map((h, i) => `<div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:3px;height:160px;font-size:10.5px;color:var(--muted);font-weight:700"><span>${Math.round(h)}</span><i style="display:block;width:100%;border-radius:5px 5px 0 0;height:${h / mx * 130}px;background:${h > cap ? '#c0392b' : '#3b82c4'}" title="${MON[i]}: ${Math.round(h)} h"></i>${MON[i]}</div>`).join('');
    const peak = Math.max(...M.hrs), pi = M.hrs.indexOf(peak), hpt = +A.hpt || 60, tutors = new Set(docs().filter(d => d.type === 'card' && d.periodEnd >= t0()).flatMap(c => (c.subjects || []).map(x => nk(x.tutor))).filter(Boolean)).size;
    const free = M.hrs.map(h => cap - h), fi = free.indexOf(Math.max(...free)), inpPk = Math.max(...M.inpH);
    let h = head('cap') + `<div class="h2">Capacity · tutor hours a month${UI.prog === 'all' ? '' : ' for ' + PGK[UI.prog].n} · ${cap} h available in all</div><div class="pj-k"><div style="display:flex;gap:6px;align-items:flex-end">${bars}</div><div class="pj-lg" style="margin-top:6px"><span><b style="background:#3b82c4"></b>Fits</span><span><b style="background:#c0392b"></b>Over · ${M.hrs.map((x, i) => x > cap ? MON[i] : '').filter(Boolean).join(', ') || 'none'}</span></div></div>
      <div class="pj-row" style="margin-top:10px">${kc('Tutors needed', Math.ceil(peak / hpt), `at the peak (${MON[pi]}) at ${hpt} h each · ${tutors} teaching now`)}${kc('Spare hours', Math.round(Math.max(0, free[fi])) + ' h', `in ${MON[fi]} · a good month for extra groups`)}${kc('Rooms', pct(inpPk / roomH * 100), `in-person hours at the peak · ${rooms} rooms`)}${kc('Online share', pct(sum(M.hrs, 0, 11) ? (1 - sum(M.inpH, 0, 11) / sum(M.hrs, 0, 11)) * 100 : null), 'of teaching hours · uses no rooms')}</div>`;
    const other = M.other, inn = M.inc, out = M.cost.map(c => c + other), mx2 = Math.max(1, ...inn, ...out);
    h += `<div class="h2">Cash · in from the plan, out = tutor pay + other costs (MWK ${mk(other)} a month${UI.prog === 'all' ? '' : ', its share by income'})</div><div class="pj-row"><div class="pj-k"><div style="display:flex;gap:5px;align-items:flex-end;height:180px">${MON.map((m, i) => `<div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:2px;height:100%;font-size:10px;color:var(--muted);font-weight:700"><div style="display:flex;gap:2px;align-items:flex-end;width:100%;height:150px"><i style="flex:1;border-radius:4px 4px 0 0;background:#1f8a5b;height:${inn[i] / mx2 * 150}px;cursor:pointer" title="In ${mk(inn[i])} · tap for how" data-pjtr="${i}"></i><i style="flex:1;border-radius:4px 4px 0 0;background:#c0392b;height:${out[i] / mx2 * 150}px" title="Out ${mk(out[i])}"></i></div>${m}</div>`).join('')}</div>
      <div class="pj-lg" style="margin-top:6px"><span><b style="background:#1f8a5b"></b>In</span><span><b style="background:#c0392b"></b>Out</span></div>${MON.map((m, i) => inn[i] < out[i] ? `<div class="pj-warn am">${m}: MWK ${mk(out[i] - inn[i])} more out than in.</div>` : '').join('')}</div>${sens(D)}</div>`;
    return h; }
  function sens(D){ const pg = UI.prog, base = model(D, 'exp', pg), P0 = profOf(base, 0, 11), cpn = +D.A.cpn || 31000, ren = D.A.ren != null ? D.A.ren : D._ren != null ? D._ren : 76;
    const allSt = progs(pg).reduce((s2, p) => s2 + leaves(D.P[p.id], p.id).reduce((a, L) => a + (+L.v.st || 0), 0), 0), newY = r => allSt * 3 * (1 - r / 100);
    const tryIt = f => { const X = JSON.parse(JSON.stringify(D)); f(X); return profOf(model(X, 'exp', pg), 0, 11) - P0; };
    const each = (X, fn) => progs(pg).forEach(p => leaves(X.P[p.id], p.id).forEach(L => { const r = X.P[p.id].rows[L.ri]; fn(L.yi >= 0 ? r.yrs[L.yi] : r, L, p, X.P[p.id]); }));
    const big = progs(pg).map(p => ({p, i: sum((base.P[p.id] || {}).inc || [0], 0, 11)})).sort((x, y) => y.i - x.i)[0];
    const L = [[`Renewal ${pct(ren)} → ${pct(ren + 5)}`, (newY(ren) - newY(ren + 5)) * cpn],
      ['Fees +5%', tryIt(X => each(X, (o, L1) => { o[L1.m].fee = (+o[L1.m].fee || 0) * 1.05; }))],
      [`${big ? big.p.n : 'Biggest programme'} +5 students`, big ? tryIt(X => { const c = leaves(X.P[big.p.id], big.p.id).sort((a, b) => (+b.v.st || 0) - (+a.v.st || 0))[0]; if(c) c.v.st = (+c.v.st || 0) + 5; }) : 0],
      ['Move 10% of in-person students online', tryIt(X => each(X, (o, L1, p, pr) => { if(L1.m !== 'i' || !pr.onl) return; const n = (+o.i.st || 0) * .1; o.i.st = (+o.i.st || 0) - n; o.o = o.o || {st: 0, sb: o.i.sb, sw: o.i.sw, fee: Math.round((+o.i.fee || 0) * .85)}; o.o.st = (+o.o.st || 0) + n; }))],
      ['One more student in each group session', tryIt(X => progs(pg).forEach(p => { if((+X.P[p.id].grp || 1) > 1) X.P[p.id].grp = +X.P[p.id].grp + 1; }))]].sort((a, b) => b[1] - a[1]);
    const mx = Math.max(1, ...L.map(x => Math.abs(x[1])));
    return `<div class="pj-k pj-sens"><div class="k">What moves profit most · a year</div><div style="margin-top:6px">${L.map(([t, v]) => `<div class="r2x"><span>${e(t)}</span><div><div class="tt" style="width:${Math.abs(v) / mx * 100}%;background:${v < 0 ? '#c0392b' : '#1f8a5b'}"></div></div><b>${v < 0 ? '' : '+'}${mk(v)}</b></div>`).join('')}</div><p class="note">Renewal saves the marketing for students you’d otherwise have to find. Online uses its own fee a session.</p></div>`; }

  /* ---------- Assumptions ---------- */
  /* a programme's goal by month: type a % or an amount; plan next to it */
  function profBox(D, pid){ const g = goalsOf(D)[pid].v, pf = (D.prof || {})[pid] || Z12(), ps = profSum(pf), M = model(D, 'exp', pid), inc = (M.P[pid] || {}).inc || Z12(), ed = isDir();
    if(!g) return `<p class="note">Set a goal for ${PGK[pid].n} or the year first.</p>`;
    const rows = MON.map((m, i) => (+pf[i] || 0) > 0 || inc[i] > .5 ? `<tr><td>${m}</td><td>${ed ? `<input class="pj-in" data-pjpp="${pid}|${i}" value="${+pf[i] ? Math.round(pf[i] * 10) / 10 : ''}" inputmode="decimal">` : (+pf[i] || 0)} %</td><td>${ed ? `<input class="pj-in w" data-pjpa="${pid}|${i}" value="${th(Math.round(g * (+pf[i] || 0) / 100))}" inputmode="decimal">` : th(Math.round(g * (+pf[i] || 0) / 100))}</td><td${inc[i] < g * (+pf[i] || 0) / 100 - 1000 ? ' class="pj-dn" title="short of the goal"' : ''}>${mk(inc[i])}</td></tr>` : '').join('');
    const ok = Math.abs(ps - 100) < .5;
    return `<div class="pj-k pj-pf"><div class="k" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><span>${PGK[pid].n} · goal by month · MWK ${th(Math.round(g))} a year</span><span style="margin-left:auto"></span>${ed ? `<button type="button" class="pj-ln" data-pjfill="${pid}">Fill from bricks</button><button type="button" class="pj-ln off" data-pjpclr="${pid}">Clear</button>` : ''}</div>
      <table class="pj-t" style="margin-top:6px"><tr><th>Month</th><th>%</th><th>Goal (MWK)</th><th>Plan</th></tr>${rows}<tr class="t"><td>Total</td><td${ok ? '' : ' class="pj-dn"'}>${Math.round(ps * 10) / 10} %</td><td>${th(Math.round(g * ps / 100))}</td><td${sum(inc, 0, 11) < g - 1000 ? ' class="pj-dn"' : ''}>${mk(sum(inc, 0, 11))}</td></tr></table>${sum(inc, 0, 11) < g - 1000 ? `<p class="note">Plan in red: short of that month’s goal. In all MWK ${mk(g - sum(inc, 0, 11))} short.</p>` : ''}${ok ? '' : '<div class="pj-warn">The months must add up to 100% before you can save.</div>'}</div>`; }
  function assPage(){ const D = draft(), A = D.A, ed = isDir(), t = t0(), y = D.fy;
    const conf = (v, n, man) => man ? '<span class="pj-tag x">Your figure</span>' : v == null ? '<span class="pj-tag r">No data</span>' : n >= 20 ? '<span class="pj-tag g">Holding</span>' : '<span class="pj-tag a">Low data</span>';
    const inp = (k, v, ph) => ed ? `<input class="pj-in w" data-pja="${k}" value="${v == null ? '' : e(th(v))}" placeholder="${e(ph || '')}" inputmode="decimal">` : e(v == null ? ph : th(v));
    const actM = actualByMonth(y, 'all', 'earn'), now = Math.min(12, Math.max(0, nowIx(y))), M = model(planSrc(), 'exp', 'all'), brk = [], GG = goalsOf(D), mine = '<span class="pj-tag x">Your figure</span>';
    if(D._ren != null && A.ren != null && Math.abs(D._ren - A.ren) >= 10) brk.push(`Renewal: you assume ${A.ren}%, the Hub measures ${D._ren}%.`);
    if(now > 0){ const a0 = sum(actM, 0, now - 1), p0 = sum(M.inc, 0, now - 1); if(p0 && a0 < p0 * .85) brk.push(`Money earned so far is ${pct(a0 / p0 * 100)} of the plan for Sep–${MON[now - 1]}.`); }
    const G = [[`Goals for ${fyLabel(y)}`, [['Income goal for the year', inp('g.inc', (D.goal || {}).inc || '', 'e.g. 150,000,000'), 'Set with the board', mine], ['Profit goal for the year', inp('g.prof', (D.goal || {}).prof || '', 'e.g. 40,000,000'), 'Set with the board', mine]]],
      ['Goals by programme', PG.map(p => { const pf = profSum((D.prof || {})[p.id]) > 0;
        return [p.n, ed ? `<input class="pj-in w" data-pjg="${p.id}" value="${th(+(D.goals || {})[p.id] || '')}" placeholder="${th(Math.round(GG[p.id].v))}" inputmode="decimal">` : th(Math.round(GG[p.id].v)),
          `${GG[p.id].own ? 'Your figure' : 'Blank = its share of what the year’s goal leaves, by your mix'} · <button type="button" class="pj-ln" style="padding:0" data-pjprof="${p.id}">${pf ? 'By month: your profile' : 'By month: from the bricks'} ${UI.profOpen === p.id ? '▾' : '›'}</button>`, GG[p.id].own ? mine : '<span class="pj-tag g">From the mix</span>', p.id]; })],
      ['Rates the Hub measures', [['Renewal', inp('ren', A.ren, D._ren != null ? D._ren + ' (Hub)' : '76'), D._ren != null ? `Hub: ${D._ren}% of ${D._renN} periods that ended in 12 months` : 'No periods ended yet', conf(D._ren, D._renN, A.ren != null)],
        ['Quote → invoice', inp('conv', A.conv, D._conv != null ? D._conv + ' (Hub)' : '45'), D._conv != null ? `Hub: ${D._conv}% of ${D._convN} quotes` : 'No quotes yet', conf(D._conv, D._convN, A.conv != null)]]],
      ['Your figures', [['Cost per new student (MWK)', inp('cpn', A.cpn), 'Marketing return', '<span class="pj-tag a">Low data</span>'], ['Other costs a month (MWK)', inp('other', A.other), 'Rent, salaries, running costs', mine],
        ['Tutor hours available a month', inp('hrs', A.hrs), 'From tutor availability', mine], ['Hours a tutor teaches a month', inp('hpt', A.hpt), '', mine], ['Rooms', inp('rooms', A.rooms), '', mine]]],
      ['Tutor pay a session', [['From Settings › Tutor pay', Object.entries(rates()).map(([k, v]) => `${({inp: 'In person', onl: 'Online', ginp: 'Group', gonl: 'Group online'})[k]} MWK ${th(v)}`).join('<br>'), '', '<span class="pj-tag g">Holding</span>']]]];
    const body = G.map(([g, rows]) => `<tr class="g"><td colspan="4">${g}</td></tr>` + rows.map(r => `<tr class="r"><td class="an">${r[0]}</td><td class="av">${r[1]}</td><td class="asrc">${r[2]}</td><td class="acf">${r[3]}</td></tr>${r[4] && UI.profOpen === r[4] ? `<tr class="pf"><td colspan="4"><div class="pj-scroll">${profBox(D, r[4])}</div></td></tr>` : ''}`).join('')).join('');
    return head('ass') + (brk.length ? brk.map(b => `<div class="pj-warn">${e(b)}</div>`).join('') : '') + `<div class="pj-k" style="margin-top:8px"><table class="pj-t pj-as"><tr class="hd"><th>Assumption</th><th>Value</th><th style="text-align:left">Source</th><th>Confidence</th></tr>${body}</table>
      <p class="note">Blank = use the Hub’s figure. Changing one changes your draft; the agreed plan changes only when you agree a new version.</p></div>
      ${vers().length ? `<div class="h2">Agreed versions</div><div class="card">${vers().slice().reverse().map(v => `<div class="it"><span class="t"><b>Version ${v.v}</b><small>${new Date(v.at).toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'})} · ${e(v.by)} · goal MWK ${mk((v.snap.goal || {}).inc)}</small></span></div>`).join('')}</div>` : ''}`; }

  /* ---------- page, clicks, typing ---------- */
  function page(a){ if(!(isDir() || (RAW && RAW.vis && RAW.vis.streams))){ if(!RAW){ load(); return '<p class="empty">Loading…</p>'; } return '<p class="empty">Projections are for the Director and whoever sees the Plan.</p>'; }
    if(!RAW){ load(); return '<p class="empty">Loading…</p>'; } if(RAW.err) return `<p class="empty">${e(RAW.err)}</p>`;
    return a === 'bricks' ? bricks() : a === 'cap' ? capPage() : a === 'ass' ? assPage() : overview(); }
  /* path: prog|grp  or  prog|row|year (-1 = level)|mode|field */
  const setPath = (o, path, v) => { const k = path.split('|'), P = o.P[k[0]]; if(k[1] === 'grp'){ P.grp = v; return; } const r = P.rows[+k[1]], t = +k[2] >= 0 ? r.yrs[+k[2]] : r; t[k[3]] = t[k[3]] || {st: 0, sb: 1, sw: 1, fee: 0}; t[k[3]][k[4]] = v; };
  const changed = () => { dirty = true; };
  /* commas appear as you type in the Assumptions boxes; the caret stays put */
  document.addEventListener('input', ev => { const t = ev.target, d = t.dataset || {}; if(!d.pja && !d.pjg && !d.pjpa && !d.pjf) return; const v = t.value, at = t.selectionStart, before = v.slice(0, at).replace(/[^\d.]/g, '').length;
    const raw = v.replace(/[^\d.]/g, ''), f = th(raw); if(f === v) return; t.value = f; let n = 0, k = 0; while(k < f.length && n < before){ if(/[\d.]/.test(f[k])) n++; k++; } try{ t.setSelectionRange(k, k); }catch(e2){} });
  document.addEventListener('change', ev => { const t = ev.target, d = t.dataset || {}; if(d.pjsrc != null){ UI.src = t.value; return re(); }
    if(!d.pjf && !d.pja && !d.pjmix && !d.pjg && !d.pjwk && !d.pjhz && !d.pjpp && !d.pjpa) return; if(!isDir()) return; const D = draft(), v = t.value.trim() === '' ? null : +t.value.replace(/[^\d.-]/g, '');
    if(d.pjwk){ const pr = D.P.t2t; pr.wk = pr.wk || Array(12).fill(null); pr.wk[+d.pjwk] = v; if(pr.wk.every(x => x == null)) delete pr.wk; }
    else if(d.pjhz){ const [pid, ri] = d.pjhz.split('|'); D.P[pid].rows[+ri].hz = t.value; }
    else if(d.pjpp || d.pjpa){ const [pid, i] = (d.pjpp || d.pjpa).split('|'), g = goalsOf(D)[pid].v; D.prof[pid] = (D.prof[pid] || Z12()).slice(); D.prof[pid][+i] = d.pjpp ? (v || 0) : g ? Math.round((v || 0) / g * 1000) / 10 : 0; }
    else if(d.pjf){ setPath(D, d.pjf, v == null ? 0 : v); } else if(d.pjmix){ D.mix[d.pjmix] = v || 0; } else if(d.pjg){ D.goals = D.goals || {}; if(v) D.goals[d.pjg] = v; else delete D.goals[d.pjg]; } else if(d.pja === 'g.inc' || d.pja === 'g.prof'){ D.goal = Object.assign({}, D.goal, {[d.pja.slice(2)]: v || 0}); } else D.A[d.pja] = v;
    changed(); re(); });
  document.addEventListener('click', ev => { const b = ev.target.closest && ev.target.closest('[data-pjper],[data-pjat],[data-pjscen],[data-pjopen],[data-pjmo],[data-pjlock],[data-pjsplit],[data-pjgap],[data-pjuse],[data-pjsave],[data-pjagree],[data-pjprog],[data-pjhide],[data-pjcols],[data-pjcol],[data-pjonl],[data-pjtr],[data-pjact],[data-pjwkr],[data-pjprof],[data-pjfill],[data-pjpclr]'); if(!b) return; const d = b.dataset, D = draft();
    if(d.pjper){ UI.per = d.pjper; return re(); }
    if(d.pjat){ const n = PER[UI.per][1], at = UI.at == null ? monOf(t0()) : UI.at; UI.at = Math.max(0, Math.min(11, at + n * +d.pjat)); return re(); }
    if(d.pjscen){ UI.scen = d.pjscen; return re(); }
    if(d.pjopen){ UI.open = UI.open === d.pjopen ? '' : d.pjopen; return re(); }
    if(d.pjgap){ UI.gapBy = d.pjgap; return re(); }
    if(d.pjtr != null){ return trace(+d.pjtr); }
    if(d.pjact){ UI.act = d.pjact; return re(); }
    if(d.pjprof){ UI.profOpen = UI.profOpen === d.pjprof ? '' : d.pjprof; if(UI.profOpen && isDir() && !profSum((D.prof || {})[d.pjprof])){ D.prof = D.prof || {}; D.prof[d.pjprof] = shapeOf(D, d.pjprof); changed(); } return re(); }
    if(d.pjprog){ UI.prog = d.pjprog; if(d.pjprog !== 'all') UI.open = d.pjprog; return re(); }
    if(d.pjhide != null){ UI.hide = !UI.hide; return re(); }
    if(d.pjcols != null){ UI.colsOpen = !UI.colsOpen; return re(); }
    if(d.pjcol){ const c = cols().slice(), i = c.indexOf(d.pjcol); if(i >= 0){ if(c.length > 1) c.splice(i, 1); } else c.push(d.pjcol); const o = COLS.map(x => x[0]).filter(k => c.includes(k)); try{ localStorage.setItem(colKey(), JSON.stringify(o)); }catch(e2){} return re(); }
    if(!isDir()) return;
    if(d.pjwkr != null){ delete D.P.t2t.wk; changed(); return re(); }
    if(d.pjfill){ D.prof[d.pjfill] = shapeOf(D, d.pjfill); changed(); return re(); }
    if(d.pjpclr){ delete D.prof[d.pjpclr]; changed(); return re(); }
    if(d.pjonl){ const pr = D.P[d.pjonl]; pr.onl = !pr.onl; changed(); return re(); }
    if(d.pjmo){ const [p, i] = d.pjmo.split('|'); D.P[p].mo[+i] = D.P[p].mo[+i] ? 0 : 1; changed(); return re(); }
    if(d.pjlock){ const [p, i] = d.pjlock.split('|'); const r = D.P[p].rows[+i]; r.lock = !r.lock; changed(); return re(); }
    if(d.pjsplit){ const [p, i] = d.pjsplit.split('|'), pr = D.P[p], r = pr.rows[+i];
      if(pr.split[r.lv]){ const Y = r.yrs || []; ['i', 'o'].forEach(m => { const st = Y.reduce((s2, y) => s2 + (+(y[m] || {}).st || 0), 0); r[m] = Object.assign({}, r[m], {st}); }); delete pr.split[r.lv]; }
      else { const ys = LVK[r.lv][3]; r.yrs = ys.map((yy, k) => { const o = {id: 'y' + yy, y: yy}; ['i', 'o'].forEach(m => { const v = r[m] || V0(0, 1, 1), n = +v.st || 0, ea = Math.floor(n / ys.length); o[m] = Object.assign({}, v, {st: ea + (k < n - ea * ys.length ? 1 : 0)}); }); return o; }); pr.split[r.lv] = 1; }
      changed(); return re(); }
    if(d.pjuse != null){ const g = gapPlan(D); g.adds.forEach(x => addTo(D, x, x.n)); changed(); toast(`Added ${g.adds.reduce((s2, x) => s2 + x.n, 0)} students to the bricks · Save to keep them`); return re(); }
    const bad = PG.filter(p => { const ps = profSum((D.prof || {})[p.id]); return ps > 0 && Math.abs(ps - 100) >= .5; });
    if((d.pjsave != null || d.pjagree != null) && bad.length){ toast(`${bad.map(p => p.n).join(', ')}: the months must add up to 100%`); UI.profOpen = bad[0].id; location.hash = '#proj/ass'; return re(); }
    if(d.pjsave != null) return save();
    if(d.pjagree != null){ if(!confirm(`Agree the bricks as version ${(agreed() ? agreed().v : 0) + 1}? It won’t change after this; the next change becomes a new version.`)) return; return agree(); } });
  return {page, load, model, seed, leaves, migrate, sync, goalsOf, goalBy, holidays, cohorts, termWeeks, actualByMonth, PG, LV, reset: () => { RAW = null; DR = null; }};
})();

/* LHQ Hub › Programmes (Mockups 41, 42 and 44, approved 9–10 Dec 2026). One list for the whole Hub (Settings › Programmes,
   lhq_settings.progs): quotes, enquiries, the Plan and Tutor pay read the name, Years and fee; families read the rest.
   A programme has runs (a holiday, or a monthly intake), each with cohorts (Morning 8–11 …); a group is one cohort and one
   subject, with the same number of places. A place counts as taken only when the Accountant marks the quote paid.
   Shared by the page and the server. */
(function(G){
  const GOALS = ['Catch up', 'Get ahead', 'Resit', 'Exam practice'], WHEN = ['Holidays', 'Weekends', 'Weekdays'];
  const PAGE = [['who', 'Who it’s for'], ['what', 'What happens'], ['assess', 'How they’re assessed'], ['long', 'How long'], ['size', 'Group size'], ['get', 'What you get']];
  const FAM = {no: 'Families don’t see it', req: 'Request a place', own: 'Its own booking page', call: 'Families ask LHQ to call'};
  const HOL = [{id: 'm', name: 'Morning', s: '08:00', e: '11:00'}, {id: 'a', name: 'Afternoon', s: '13:00', e: '16:00'}];
  const DEF = [
    {id: 'weekly', name: 'Weekly tuition', type: 'weekly', from: 'Year 1', to: 'University', mode: 'both', fee: 180000, per: 'month', months: '', fam: 'no'},
    {id: 'ht', name: 'Holiday Tuition', type: 'short', from: 'Year 9', to: 'Year 13', mode: 'inp', fee: 0, per: 'place', months: '4,8,12', fam: 'req', ars: true, cap: 10, cardW: 3, close: 1,
      line: 'Your hardest topics, in small groups, in the holidays', fit: {goals: ['Catch up', 'Get ahead'], when: ['Holidays']},
      quote: 'Your place is confirmed when payment is received. If the group fills first, we’ll offer the other cohort or refund you in full.',
      page: {who: 'Mostly exam years working on their hardest topics; others learning ahead.', what: 'Small groups on one subject at a time, led by an LHQ tutor.', assess: 'An Active Recall Sheet (ARS) and a Spaced Repetition Assessment (SRA) after each completed topic, then reviews on the days the Hub sets.', long: 'About 2 weeks of weekdays. Mornings or afternoons.', size: '', get: 'A progress report at the end.'}},
    {id: 'ft', name: 'Fast Track', type: 'short', from: 'Year 10', to: 'Year 13', mode: 'both', fee: 180000, per: 'course', months: '', fam: 'req', ars: true, cap: 10, cardW: 3, close: 1,
      line: 'The whole syllabus in 4 months, for resits or external candidates', fit: {goals: ['Resit', 'Catch up'], when: ['Weekdays', 'Weekends']},
      page: {who: 'IGCSE and A Level students resitting, or sitting as external candidates.', what: 'The whole syllabus in about 4 months, online or in person.', assess: 'An ARS and an SRA after each completed topic, then reviews on the days the Hub sets.', long: 'About 4 months. A new intake most months.', size: '', get: 'Progress reports along the way.'}},
    {id: 'drill', name: 'Exam Drill Sessions', type: 'exam', from: 'Year 9', to: 'Year 13', mode: 'inp', fee: 0, per: 'place', months: '3,4', fam: 'req', cap: 10, cardW: 3, close: 1,
      line: 'Past-paper practice in the 1 to 2 months before exams', fit: {goals: ['Exam practice'], when: ['Holidays', 'Weekends']},
      page: {who: 'Checkpoint, IGCSE and A Level students in the run-up to their exams.', what: 'Timed past papers, marked and gone through together.', assess: 'Past papers, marked by the tutor.', long: '2 weeks, in the holidays or at weekends.', size: '', get: 'Marked papers and what to work on.'}},
    {id: 'mar', name: 'Marathon Sessions', type: 'short', from: 'Year 10', to: 'Year 13', mode: 'both', fee: 0, per: 'session', months: '', fam: 'own',
      line: 'One topic, 50 minutes. Pick and pay for the sessions you want', fit: {goals: ['Catch up', 'Exam practice'], when: ['Weekends']},
      page: {who: 'IGCSE and A Level students.', what: 'One topic per 50-minute session, from a timetable published in advance.', assess: 'Learning only: no tests.', long: 'Saturdays 8–3 and Sundays 10–3. Come to as many or as few as you like.', size: 'As set on the timetable.', get: 'The sessions you pick.'}},
    {id: 'ielts', name: 'IELTS', type: 'exam', from: 'Year 12', to: 'University', mode: 'onl', fee: 250000, per: 'course', months: '', fam: 'no'},
    {id: 'sat', name: 'SAT', type: 'exam', from: 'Year 11', to: 'Year 13', mode: 'onl', fee: 250000, per: 'course', months: '', fam: 'no'},
    {id: 'part', name: 'Partner activities', type: 'activity', from: 'Reception', to: 'Year 13', mode: 'inp', fee: 0, per: 'month', months: '', fam: 'no'}];

  const nk = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const yearIx = v => { const t = String(v || '').toLowerCase(); if(/reception/.test(t)) return 0; if(/college/.test(t)) return 14; if(/universit/.test(t)) return 15; const m = /(\d{1,2})/.exec(t); return m ? +m[1] : -1; };
  const addDays = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const isD = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
  const num = (v, d, lo, hi) => { const n = parseInt(v, 10); return n >= lo && n <= hi ? n : d; };

  function norm(p){ p = Object.assign({}, p || {}); const d = DEF.find(x => x.id === p.id) || {};
    p.fam = FAM[p.fam] ? p.fam : FAM[d.fam] ? d.fam : 'no'; p.ars = p.ars != null ? !!p.ars : !!d.ars;
    p.cap = num(p.cap, d.cap || 10, 1, 60); p.cardW = num(p.cardW, d.cardW || 3, 1, 8); p.close = num(p.close, d.close != null ? d.close : 1, 0, 14);
    p.line = String(p.line != null ? p.line : d.line || ''); p.quote = String(p.quote != null ? p.quote : d.quote || '');
    p.subs = Array.isArray(p.subs) ? p.subs.filter(Boolean) : [];
    p.page = Object.assign({}, d.page || {}, p.page || {}); p.fit = {goals: ((p.fit || d.fit || {}).goals || []).filter(g => GOALS.includes(g)), when: ((p.fit || d.fit || {}).when || []).filter(w => WHEN.includes(w))};
    p.runs = (Array.isArray(p.runs) ? p.runs : []).filter(r => r && isD(r.from)).map(r => Object.assign({}, r, {to: isD(r.to) && r.to >= r.from ? r.to : r.from, coh: Array.isArray(r.coh) && r.coh.length ? r.coh : [{id: 'all', name: 'All', s: '', e: ''}]})).sort((a, b) => a.from.localeCompare(b.from));
    return p; }
  const list = set => { const L = set && Array.isArray(set.progs) && set.progs.length ? set.progs : DEF; return L.map(norm); };
  const yearOk = (p, level) => { const y = yearIx(level); return y < 0 || (yearIx(p.from) <= y && y <= yearIx(p.to)); };
  const closes = (p, r) => addDays(r.from, -p.close);
  const opens = (p, r) => addDays(r.from, -7 * p.cardW);
  /* the run families see now: the first one still taking requests */
  const nextRun = (p, t) => p.runs.find(r => closes(p, r) >= t) || null;
  function status(p, t){ if(p.fam === 'no') return {k: 'off', l: 'Not shown to families'}; if(p.fam === 'own') return {k: 'own', l: 'Own booking'};
    const r = nextRun(p, t); if(!r) return {k: 'none', l: p.runs.length ? 'No run coming' : 'No runs yet'};
    return t >= opens(p, r) ? {k: 'open', l: 'Booking open', run: r} : {k: 'soon', l: 'Opens ' + opens(p, r), run: r, opens: opens(p, r)}; }
  /* subjects that matter for a student: theirs that the programme runs (all theirs if it names none) */
  function subsFor(p, mine){ const M = (mine || []).filter(Boolean), P = p.subs; if(!P.length) return M; if(!M.length) return P.slice(); return P.filter(s => M.some(m => nk(m) === nk(s) || nk(s).startsWith(nk(m)) || nk(m).startsWith(nk(s)))); }
  const gkey = (pid, rid, cid, sub) => [pid, rid, cid, nk(sub)].join('|');
  function groups(p, r, subs, booked){ const B = booked || {}, out = [];
    subs.forEach(s => r.coh.forEach(c => { const n = +B[gkey(p.id, r.id, c.id, s)] || 0; out.push({sub: s, coh: c.id, cohName: c.name, s: c.s || '', e: c.e || '', cap: p.cap, taken: n, left: Math.max(0, p.cap - n)}); }));
    return out; }
  /* what one student sees: programmes for their Year, with the coming run and places for their subjects; card = the one for Home */
  function forKid(set, kid, t, booked, hide){ const H = hide || {}, L = [];
    list(set).filter(p => p.fam !== 'no' && yearOk(p, kid.level)).forEach(p => { const st = status(p, t), r = st.run || null, subs = subsFor(p, kid.subs);
      if(p.subs.length && kid.subs && kid.subs.length && !subs.length) return;   // runs none of their subjects
      L.push({id: p.id, name: p.name, line: p.line, fam: p.fam, ars: p.ars, page: p.page, cap: p.cap, quote: p.quote, from: p.from, to: p.to, mode: p.mode, fit: p.fit, st: st.k, stl: st.l, opens: st.opens || '',
        run: r ? {id: r.id, name: r.name || '', from: r.from, to: r.to, mode: r.mode || p.mode, closes: closes(p, r), coh: r.coh} : null, subs, groups: r ? groups(p, r, subs, booked) : [], more: r ? groups(p, r, p.subs.filter(x => !subs.some(y => nk(y) === nk(x))), booked) : [],
        hidden: !!H[p.id], card: st.k === 'open' && !H[p.id] && subs.length > 0}); });
    const c = L.filter(x => x.card).sort((a, b) => a.run.from.localeCompare(b.run.from))[0]; L.forEach(x => { x.card = !!c && x.id === c.id; });
    return L; }
  /* Which programme fits? the goal must match; when they can come makes it the best fit; never more than 2 */
  function fits(L, a){ const g = a && a.goal, w = a && a.when; if(!g) return [];
    return (L || []).filter(p => (p.fit.goals || []).includes(g)).map(p => ({p, s: (w && (p.fit.when || []).includes(w) ? 2 : 0) + (p.st === 'open' ? 1 : 0) + (p.fam === 'own' ? 0 : 0.5)}))
      .sort((x, y) => y.s - x.s).slice(0, 2).map((x, i) => ({id: x.p.id, best: i === 0 && x.s >= 2})); }
  /* a request's state, from the request and the documents made for it (they carry preq): a receipt means paid */
  function reqState(r, docs, now){
    if(!r || r.st === 'x') return {s: 'cancel'};
    const D = (docs || []).filter(d => d && !d.del && d.preq === r.id);
    const rc = D.filter(d => d.type === 'receipt'), qd = D.filter(d => ['quote', 'invoice'].includes(d.type || 'quote')).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
    if(rc.length) return {s: 'paid', num: (qd[0] || rc[0]).number || '', rc: rc[0].number || ''};
    if(qd.length) return {s: 'quoted', num: qd[0].number || '', qid: qd[0].id, at: qd[0].date || ''};
    if(r.st === 'link') return {s: r.exp && r.exp < (now || Date.now()) ? 'exp' : 'link'};
    return {s: 'new'}; }
  /* places taken: paid requests only (decided 10 Dec) */
  function booked(R, docs){ const B = {}; Object.values(R || {}).forEach(r => { if(reqState(r, docs).s !== 'paid') return; (r.subs || []).forEach(x => { const k = gkey(r.prog, r.run, r.coh, x); B[k] = (B[k] || 0) + 1; }); }); return B; }
  const api = {reqState, booked, GOALS, WHEN, PAGE, FAM, HOL, DEF, norm, list, yearOk, yearIx, nextRun, status, closes, opens, subsFor, groups, gkey, forKid, fits};
  G.PGM = api; if(typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

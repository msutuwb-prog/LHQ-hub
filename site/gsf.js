/* LHQ Hub › Getting started (Mockup 65b, approved 17–18 Dec 2026): the family's five steps before placement, and the
   workplan the Hub drafts from them for the tutor. Steps: 1 about the student, 2 latest school results (required; the report
   too for Term to Term and Fast Track), 3 topics per subject (Covered / Revise / Learn; Marathon and Exam Drill skip it),
   4 goals (no days or times: the TC proposes the timetable), 5 contacts. The knowledge check is shelved.
   Topic choices: Covered alone, Covered + Revise, Covered + Learn, or Learn alone; blank = not sure, the tutor decides.
   Shared by gs.html, the placement page (tcoord.js) and the server (netlify/lib/hub/gs.mjs). */
(function(G){
  const PROGS = [
    {id: 't2t', n: 'Term to Term', topics: true, doc: true, wk: 12, md: 'both'},
    {id: 'fast', n: 'Fast Track', topics: true, doc: true, centre: true, wk: 16, md: 'both'},
    {id: 'hol', n: 'Holiday', topics: true, doc: false, wk: 2, md: 'inp'},
    {id: 'drill', n: 'Exam Drill', topics: false, doc: false, wk: 2, md: 'inp'},
    {id: 'mara', n: 'Marathon', topics: false, doc: false, wk: 0, md: 'both'}];
  /* online per subject (Mockup 79): what a programme allows, and the family's choice for each subject */
  const MODES = [['inp', 'In person'], ['onl', 'Online'], ['any', 'Either']];
  const modesOf = id => { const p = PROGS.find(x => x.id === id); return !p || p.md === 'both' ? MODES : MODES.filter(m => m[0] === p.md); };
  const prog = id => PROGS.find(p => p.id === id) || null;
  const progByName = n => PROGS.find(p => p.n.toLowerCase() === String(n || '').trim().toLowerCase()) || null;
  /* the levels with topic lists, as families know them */
  const LEVELS = [['Primary (Year 6)', 'Primary Checkpoint (Year 6)'], ['Lower Secondary (Years 7–9)', 'Lower Secondary Checkpoint (Years 7–9)'], ['IGCSE', 'IGCSE'], ['A Level', 'AS and A Level'], ['IB', 'IB'], ['IELTS', 'IELTS'], ['SAT', 'SAT']];
  const YEARS = Array.from({length: 13}, (_, i) => 'Year ' + (i + 1));
  const levelOfYear = y => { const n = +String(y || '').replace(/\D/g, ''); return n === 6 ? 'Primary (Year 6)' : n >= 7 && n <= 9 ? 'Lower Secondary (Years 7–9)' : n === 10 || n === 11 ? 'IGCSE' : n === 12 || n === 13 ? 'A Level' : ''; };
  const GRADES = ['A*', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'U'];
  const FROM = ['Midterm, this term', 'End of last term', 'Mock exam', 'Other'];
  const SESSIONS = (() => { const y = new Date().getFullYear(); const L = []; for(let i = 0; i < 3; i++){ L.push('May/June ' + (y + i), 'October/November ' + (y + i)); } return ['Not sure yet'].concat(L); })();
  const PAYS = [['par', 'Parent'], ['grd', 'Guardian'], ['oth', 'Someone else']];

  /* topic lists: the chapters of the subject's syllabus (topics.js), groups left out */
  const lists = () => G.TOPICS || {};
  const subjectsOf = lv => Object.keys(lists()[lv] || {});
  /* a subject as typed at intake ("Maths", "Chem") → its name in the level's list */
  const ALIAS = {maths: 'mathematics', math: 'mathematics', 'add maths': 'additional mathematics', bio: 'biology', chem: 'chemistry', phys: 'physics', physic: 'physics', econ: 'economics', econs: 'economics', english: 'english language', business: 'business studies', bs: 'business studies', cs: 'computer science', 'comp sci': 'computer science', geo: 'geography', acc: 'accounting', accounts: 'accounting', lit: 'english literature', 'eng lit': 'english literature'};
  function matchSub(lv, s){ const L = subjectsOf(lv), n = String(s || '').trim().toLowerCase(); if(!n) return '';
    const want = [n, ALIAS[n]].filter(Boolean); for(const w of want){ const hit = L.find(x => x.toLowerCase() === w) || L.find(x => x.toLowerCase() === w.replace(/ studies$/, '')); if(hit) return hit; }
    return n.length >= 4 ? (L.find(x => x.toLowerCase().startsWith(n)) || '') : ''; }
  function topicsOf(lv, sub){ const T = (lists()[lv] || {})[sub]; return ((T && T.topics) || []).map(t => typeof t === 'string' ? t : t && t.t ? t.t : null).filter(Boolean); }

  /* the pills: '' not sure · c Covered · cr Covered + Revise · cl Covered + Learn · l Learn */
  const OK = ['', 'c', 'cr', 'cl', 'l'];
  function tap(cur, k){ cur = OK.includes(cur) ? cur : '';
    if(k === 'c') return cur === 'c' || cur === 'cr' ? '' : cur === 'cl' ? 'l' : cur === 'l' ? 'cl' : 'c';
    if(k === 'r') return cur === 'cr' ? 'c' : 'cr';
    if(k === 'l') return cur === 'cl' ? 'c' : cur === 'l' ? '' : cur === '' ? 'l' : 'cl';
    return cur; }
  const has = (cur, k) => k === 'c' ? ['c', 'cr', 'cl'].includes(cur) : k === 'r' ? cur === 'cr' : k === 'l' ? ['cl', 'l'].includes(cur) : false;
  const LINE = {'': 'Not sure · the tutor decides', c: 'Done at school · left out of the plan', cr: 'Done at school · revision sessions', cl: 'Done at school, not understood · taught again', l: 'Not done yet · taught'};

  /* the workplan draft: Learn gets full teaching time, Learn again a little less, Revise a revision session, Covered is left out */
  const KIND = {learn: 'Learn', again: 'Learn again', rev: 'Revise'};
  const PER = {learn: 3, again: 2, rev: 1};
  const kindOf = c => c === 'cr' ? 'rev' : c === 'cl' ? 'again' : c === 'c' ? null : 'learn';
  function draft(list, ch){ ch = ch || {}; return (list || []).map(t => { const k = kindOf(ch[t] || ''); return k ? Object.assign({t, k, n: PER[k]}, ch[t] ? {} : {q: 1}) : null; }).filter(Boolean); }
  const need = rows => (rows || []).reduce((s, r) => s + (+r.n || 0), 0);
  /* week by week: each week takes the sessions a week, in order; a topic can run over two weeks */
  function weeks(rows, perWeek){ perWeek = Math.max(1, +perWeek || 1); const out = []; let w = null, left = 0;
    (rows || []).forEach(r => { let n = Math.max(0, +r.n || 0);
      while(n > 0){ if(!w || left === 0){ w = {w: out.length + 1, items: []}; out.push(w); left = perWeek; }
        const take = Math.min(n, left), last = w.items[w.items.length - 1];
        if(last && last.t === r.t) last.n += take; else w.items.push({t: r.t, k: r.k, n: take});
        n -= take; left -= take; } });
    return out; }

  /* answers, cleaned (the server keeps only this shape) */
  const txt = (v, n) => String(v == null ? '' : v).trim().slice(0, n || 120);
  function clean(a){ a = a || {}; const subs = [...new Set((Array.isArray(a.subs) ? a.subs : []).map(s => txt(s, 60)).filter(Boolean))].slice(0, 8), o = {};
    o.prog = prog(a.prog) ? a.prog : ''; o.student = txt(a.student, 80); o.school = txt(a.school, 80); o.year = YEARS.includes(a.year) ? a.year : '';
    o.level = LEVELS.some(l => l[0] === a.level) ? a.level : ''; o.session = txt(a.session, 40); o.centre = txt(a.centre, 80); o.subs = subs;
    const pick = (m, f) => { const r = {}; subs.forEach(s => { const v = f((m || {})[s]); if(v != null && v !== '') r[s] = v; }); return r; };
    o.res = pick(a.res, v => v && (GRADES.includes(v.gr) || FROM.includes(v.from)) ? {gr: GRADES.includes(v.gr) ? v.gr : '', from: FROM.includes(v.from) ? v.from : ''} : null);
    o.top = pick(a.top, v => { if(!v || typeof v !== 'object') return null; const r = {}; Object.keys(v).slice(0, 120).forEach(t => { if(OK.includes(v[t]) && v[t]) r[txt(t, 120)] = v[t]; }); return Object.keys(r).length ? r : null; });
    o.tgt = pick(a.tgt, v => GRADES.includes(v) ? v : null);
    o.md = pick(a.md, v => modesOf(o.prog).some(m => m[0] === v) && modesOf(o.prog).length > 1 ? v : null);
    o.want = txt(a.want, 400); o.needs = txt(a.needs, 400);
    const p = a.par || {}; o.par = {name: txt(p.name, 80), rel: txt(p.rel, 30), phone: txt(p.phone, 40), email: txt(p.email, 80), pays: PAYS.some(x => x[0] === p.pays) ? p.pays : 'par', payer: txt(p.payer, 80)};
    return o; }
  /* what's missing before it can be sent, step by step ('' = fine) */
  function missing(a, step, hasDoc){ const p = prog(a.prog);
    if(step === 1){ if(!p) return 'Choose the programme.'; if(!a.student) return "Add the student's name."; if(!a.year) return 'Choose the Year.'; if(!a.level) return 'Choose the level.'; if(!(a.subs || []).length) return 'Choose at least one subject.'; return ''; }
    if(step === 2){ const s = (a.subs || []).find(x => !((a.res || {})[x] || {}).gr); if(s) return `Add the latest ${s} grade.`; if(p && p.doc && !hasDoc) return 'Add a photo or PDF of the school report.'; return ''; }
    if(step === 5){ const q = a.par || {}; if(!q.name) return "Add the parent or guardian's name."; if(String(q.phone || '').replace(/\D/g, '').length < 9) return 'Add a WhatsApp number we can reach.'; if(q.pays === 'oth' && !q.payer) return 'Say who pays.'; return ''; }
    return ''; }
  const steps = a => { const p = prog(a.prog); return [1, 2].concat(p && !p.topics ? [] : [3]).concat([4, 5]); };
  function check(a, hasDoc){ for(const s of [1, 2, 5]){ const m = missing(a, s, hasDoc); if(m) return m; } return ''; }

  G.GSF = {MODES, modesOf, PROGS, prog, progByName, LEVELS, YEARS, levelOfYear, GRADES, FROM, SESSIONS, PAYS, subjectsOf, matchSub, topicsOf, tap, has, LINE, KIND, PER, kindOf, draft, need, weeks, clean, missing, steps, check};
})(typeof window !== 'undefined' ? window : globalThis);

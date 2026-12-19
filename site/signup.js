/* LHQ Hub › Study Tracker sign-up questions (Mockups 54c and 56, approved 15 Dec 2026). Three short steps:
   1 about you, 2 subjects (with grade now and aiming for), 3 optional extras, then the password. No parent details at sign-up:
   a parent's name and phone are asked only at "I'm interested" in LHQ tuition. The Director adds, edits, reorders and switches off
   questions in Settings › Study Tracker sign-up (lhq_settings.signup.qs). Name, Year, programme, school and subjects are needed
   to make the account: they can be reworded, not removed or switched off. Shared by the page, the sign-up page and the server. */
(function(G){
  const FIXED = ['name', 'year', 'prog', 'school', 'subs'];
  const TYPES = {one: 'Choose one', many: 'Choose one or more', list: 'A list (dropdown)', text: 'Short text', num: 'Number', phone: 'Phone number', grades: 'Grade per subject'};
  const DEF = [
    {id: 'name', q: 'Your name and surname', type: 'text', step: 1, req: true, on: true},
    {id: 'year', q: 'Year', type: 'list', step: 1, req: true, on: true},
    {id: 'prog', q: 'Programme', type: 'list', step: 1, req: true, on: true},
    {id: 'school', q: 'School', type: 'list', step: 1, req: true, on: true},
    {id: 'exam', q: 'When are your exams?', type: 'list', ch: ['May/June 2027', 'Oct/Nov 2027', 'May/June 2028', 'Oct/Nov 2028', 'Not sure'], step: 1, req: true, on: true},
    {id: 'city', q: 'Where do you live?', type: 'list', ch: ['Lilongwe', 'Blantyre', 'Zomba', 'Mzuzu', 'Other'], step: 1, req: true, on: true},
    {id: 'phone', q: 'Your phone (WhatsApp)', type: 'phone', step: 1, req: false, on: true},
    {id: 'board', q: 'Which exam board?', type: 'one', ch: ['Cambridge', 'Edexcel', 'IB', 'Other'], step: 1, req: false, on: false},
    {id: 'subs', q: 'Your subjects', type: 'many', step: 2, req: true, on: true},
    {id: 'grades', q: 'Grade now and aiming for', type: 'grades', step: 2, req: false, on: true},
    {id: 'tutor', q: 'Do you have a tutor now?', type: 'one', ch: ['Yes', 'No'], step: 3, req: false, on: true},
    {id: 'help', q: 'What do you want help with most?', type: 'many', ch: ['Exam technique', 'Catching up', 'Staying ahead', 'A revision plan'], step: 3, req: false, on: true},
    {id: 'time', q: 'How much time can you study on a school day?', type: 'one', ch: ['30 min', '1 hour', '2 hours', 'More'], step: 3, req: false, on: true}];
  const GRADES = {igcse: ['A*', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'U'], al: ['A*', 'A', 'B', 'C', 'D', 'E', 'U'], low: ['A*', 'A', 'B', 'C', 'D', 'E'], pri: ['A*', 'A', 'B', 'C', 'D', 'E'], nine: ['9', '8', '7', '6', '5', '4', '3', '2', '1']};
  const gradesFor = prog => GRADES[prog] || GRADES.igcse;
  /* the list in order; fixed questions always there and on; a Director's list keeps LHQ's fixed ones even if they were removed by hand */
  function list(set){ const S = set && set.signup && Array.isArray(set.signup.qs) ? set.signup.qs : null; let L = (S || DEF).filter(q => q && q.id).map(q => Object.assign({}, q));
    FIXED.forEach(id => { if(!L.some(q => q.id === id)) L.splice(FIXED.indexOf(id), 0, Object.assign({}, DEF.find(q => q.id === id))); });
    return L.map(q => FIXED.includes(q.id) ? Object.assign({}, DEF.find(d => d.id === q.id), {q: q.q || DEF.find(d => d.id === q.id).q, fixed: true, on: true, req: true}) : Object.assign({step: 1, ch: []}, q, {step: [1, 2, 3].includes(+q.step) ? +q.step : 1})); }
  const onList = set => list(set).filter(q => q.on);
  const step = (set, n) => onList(set).filter(q => q.step === n);
  const steps = set => [1, 2, 3].filter(n => step(set, n).length || n === 3);
  /* the extra answers (not the fixed ones) from what was sent: {id: value}; an error for a required one left out */
  function answers(set, b, subs){ const out = {}; let err = '';
    onList(set).filter(q => !q.fixed).forEach(q => { const v = (b || {})[q.id]; let x;
      if(q.type === 'many') x = (Array.isArray(v) ? v : []).map(s => String(s).slice(0, 60)).filter(s => (q.ch || []).includes(s));
      else if(q.type === 'grades') { x = {}; (subs || []).forEach(s => { const g = (v || {})[s] || {}; const now = String(g.now || '').slice(0, 4), aim = String(g.aim || '').slice(0, 4); if(now || aim) x[s] = {now, aim}; }); if(!Object.keys(x).length) x = null; }
      else if(q.type === 'one' || q.type === 'list') x = (q.ch || []).includes(v) ? v : '';
      else if(q.type === 'num') x = v === '' || v == null || isNaN(+v) ? '' : +v;
      else x = String(v || '').trim().slice(0, q.type === 'phone' ? 40 : 200);
      const empty = x == null || x === '' || (Array.isArray(x) && !x.length);
      if(empty){ if(q.req && !err) err = q.q.replace(/\?$/, '') + ': please answer.'; return; }
      out[q.id] = x; });
    return {ans: out, err}; }
  /* "When are your exams? May/June 2027" lines for LHQ's view */
  function lines(set, ans){ const L = list(set); return Object.entries(ans || {}).map(([id, v]) => { const q = L.find(x => x.id === id); const lbl = q ? q.q : id;
    const val = Array.isArray(v) ? v.join(', ') : v && typeof v === 'object' ? Object.entries(v).map(([s, g]) => `${s} ${g.now || '?'} → ${g.aim || '?'}`).join(', ') + ' (self-reported)' : String(v);
    return {q: lbl, v: val}; }); }
  /* the privacy notice (Mockup 56 frame 3): on by default; the Director edits, adds, reorders or removes sections, or switches it off */
  const PRIV = [
    {id: 'who', h: 'Who we are', x: 'LHQ Learning Solutions, Area 47, Sector 4, Lilongwe. We decide how your information is used.'},
    {id: 'what', h: 'What we keep and why', x: '1. Students: name, Year, school, subjects, sessions, marks and reports, to teach and track progress\n2. Parents: name, phone and email, to send reports, quotes and receipts\n3. Payments: amounts and references, for our accounts'},
    {id: 'sees', h: 'Who sees it', x: 'Only LHQ staff who need it, and the student’s own family. We never sell it.'},
    {id: 'where', h: 'Where it’s kept', x: 'On secure servers run for LHQ outside Malawi, protected by passwords and encryption.'},
    {id: 'long', h: 'How long', x: 'While you’re with LHQ, then 2 years for records and 6 years for money records.'},
    {id: 'rights', h: 'Your rights', x: 'See, correct or delete your information, or stop us using it. Complaints: MACRA (the data protection authority).'}];
  /* the privacy notice is shelved (19 Dec): off everywhere, its text kept */
  const priv = set => { const P = (set && set.privacy) || {}; return {on: false, secs: Array.isArray(P.secs) ? P.secs : PRIV, at: P.at || 0}; };
  G.SIGNUP = {FIXED, TYPES, DEF, GRADES, gradesFor, list, onList, step, steps, answers, lines, PRIV, priv};
})(typeof window !== 'undefined' ? window : globalThis);

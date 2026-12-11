/* LHQ Hub › menus and quick actions per staff role (Mockup 50, approved 11 Dec 2026).
   Each role has a fixed menu: Home, its 3 main pages on the bar, the rest under More; and a + button with its daily actions.
   The Director changes both in Settings › Menus & quick actions (lhq_settings.menus[role] = {bar, off, plus}). Someone with two
   roles gets both. Icons come from the Hub's own sets (the icon sheet agreed 11 Dec). Shared by the page and the server. */
(function(G){
  /* every page a staff role can have: label, address, menu icon, and who it can be for */
  const PAGES = {
    students: ['Students', '#students', 'students'], docs: ['Documents', '#docs', 'docs'], business: ['Business', '#biz', 'business'],
    reports: ['Reports', '#reports', 'reports'], calendar: ['Calendar', '#calendar', 'calendar'], tutors: ['Tutors', '#tutors', 'tutors'],
    activity: ['History', '#activity', 'activity'], team: ['Team', '#team', 'team'], lsc: ['Learn & Study', '#lsc', 'lsc'], trk: ['Trackers', '#trk', 'trk'],
    tc: ['Tuition', '#tc', 'tc'], pgm: ['Programmes', '#pgm', 'pgm'], res: ['Resource requests', '#res', 'res'], strk: ['Study Tracker', '#strk', 'strk'],
    enq: ['Enquiries', '#enq', 'enq'], partners: ['Partners', '#plan/partners', 'ptn'], schools: ['Schools', '#plan/schools', 'school'], plan: ['Plan', '#plan', 'advplan'],
    content: ['Content', '#content', 'cnt'], syl: ['Syllabuses', '#set/syl', 'syl'], paid: ['To check', '#paid', 'paid'], pay: ['Payslips', '#pay', 'mpay'], reqs: ['Requisitions', '#reqs', 'box'],
    adv: ['Advisor', '#adv', 'adv'], kpi: ['Tutor KPIs', '#kpi', 'users'], mara: ['Marathon', '#mara', 'tcal'], master: ['Master timetable', '#calendar/master', 'calendar'], owed: ['Sessions owed', '#owed', 'clock'], how: ['How LHQ works', '#how', 'how'], ask: ['Who to ask', '#ask', 'ask']};
  const ROLES = ['admin', 'acct', 'tc', 'lsc', 'bdo', 'content'];
  const RN = {director: 'Director', admin: 'Admin', acct: 'Accountant', tc: 'Tuition Coordinator', lsc: 'L&S Coordinator', bdo: 'BDO', content: 'Content Coordinator', tutor: 'Tutor'};
  /* the defaults agreed in Mockup 50: the bar after Home, and what's under More */
  const DEF = {
    admin: {bar: ['students', 'docs', 'calendar'], more: ['business', 'reports', 'tutors', 'pgm', 'res', 'trk']},
    acct: {bar: ['business', 'docs', 'paid'], more: ['pay', 'reqs', 'students', 'reports', 'calendar']},
    tc: {bar: ['tc', 'students', 'calendar'], more: ['tutors', 'trk', 'reports']},
    lsc: {bar: ['lsc', 'trk', 'students'], more: ['calendar', 'tutors', 'reports']},
    bdo: {bar: ['enq', 'partners', 'strk'], more: ['schools', 'calendar', 'reports']},
    content: {bar: ['content', 'syl', 'tutors'], more: ['calendar', 'reports']}};
  /* quick actions: label, line, icon (page icons first, then menu icons), and where it goes */
  const ACTIONS = {
    quote: ['Make a quote', 'From scratch or a plan', 'quote', 'doc.html#new=quote'], student: ['Add a student', 'Name, Year, parent', 'students', '#students!#addStu'],
    makeup: ['Book a make-up', 'For a missed session', 'calendar', '#calendar'], ann: ['Announcement', 'To families or staff', 'mega', '#ann![data-annnew]'],
    receipt: ['Record a receipt', 'Money in', 'receipt', 'doc.html#new=receipt'], payout: ['Payment out', 'Spending', 'cash', '#biz/spending'],
    paid: ['Payments to check', 'From parents', 'mpay', '#paid'], bal: ['Today’s balances', 'Enter them', 'bank', '#biz/balances'],
    obs: ['Book an observation', 'Onto your Today list', 'eye', '#tc/obs'], concern: ['Record a concern', 'Taken by phone', 'alert', '#tc/cmp![data-tcnewc]'],
    plan: ['Approve a plan', 'Plans waiting', 'card', '#tc/intake'], cls: ['Confirm a class', 'Made by a tutor', 'users', '#tc/cls'],
    checkin: ['Check-in note', 'After a check-in', 'edit', '#lsc/log'], start: ['Start a student', 'Getting started', 'lsc', '#lsc/start'], lscfu: ['Follow-up', 'Not keeping the system', 'alert', '#lsc/keep'], trk: ['Trackers', 'Print or update', 'trk', '#trk'],
    enq: ['New enquiry', 'Who, what, where from', 'quote', '#enq![data-enqnew]'], enqfu: ['Follow-up done', 'Due today', 'clock', '#enq'], visit: ['School visit', 'Log a contact', 'school', '#plan/schools'], link: ['New link', 'Study Tracker', 'link', '#strk'],
    assign: ['Assign a piece', 'To a tutor, with a date', 'edit', '#content'], review: ['Review a piece', 'Submitted', 'tsra', '#content/reviews'], syl: ['Edit a syllabus', 'Names and objectives', 'list', '#set/syl'], map: ['The map', 'What’s written', 'layout', '#content'],
    approve: ['Approvals', 'Waiting for you', 'check', '#home']};
  const PLUS = {admin: ['quote', 'student', 'makeup', 'ann'], acct: ['receipt', 'payout', 'paid', 'bal'], tc: ['obs', 'concern', 'plan', 'cls'], lsc: ['checkin', 'start', 'lscfu', 'trk'],
    bdo: ['enq', 'enqfu', 'visit', 'link'], content: ['assign', 'review', 'syl', 'map'], director: ['approve', 'quote', 'receipt', 'ann', 'enq', 'obs']};
  /* which actions a role may be given: only from its own pages (Mockup 50 frame 5) */
  const MAYDO = {admin: ['quote', 'student', 'makeup', 'ann', 'receipt'], acct: ['receipt', 'payout', 'paid', 'bal', 'quote'], tc: ['obs', 'concern', 'plan', 'cls', 'makeup', 'ann'], lsc: ['checkin', 'start', 'lscfu', 'trk', 'ann'],
    bdo: ['enq', 'enqfu', 'visit', 'link', 'ann'], content: ['assign', 'review', 'syl', 'map'], director: Object.keys(ACTIONS)};
  /* a person's roles, from their permissions; the first is the main one */
  function rolesOf(m){ m = m || {}; const P = m.perms || []; if(m.role === 'director') return ['director']; if(m.role === 'bdo') return ['bdo']; if(m.role !== 'admin') return [];
    const R = []; if(P.includes('acct')) R.push('acct'); if(P.includes('tcoord')) R.push('tc'); if(P.includes('lsc')) R.push('lsc'); if(P.includes('bdo')) R.push('bdo'); if(P.includes('content')) R.push('content');
    if(P.includes('quotes') || !R.length) R.unshift('admin'); return [...new Set(R)]; }
  const cfg = (set, r) => { const D = DEF[r] || {bar: [], more: []}, S = ((set || {}).menus || {})[r] || {}; return {bar: Array.isArray(S.bar) && S.bar.length === 3 ? S.bar : D.bar, off: Array.isArray(S.off) ? S.off : [], more: D.more, plus: Array.isArray(S.plus) && S.plus.length ? S.plus.filter(k => ACTIONS[k]) : PLUS[r] || []}; };
  /* the menu for a person: bar keys (3, or 4 with Teaching for staff who teach), and More keys; ok(key) says if the page exists for them */
  function menuFor(m, set, ok){ const R = rolesOf(m); ok = ok || (() => true); if(!R.length || R[0] === 'director') return null;
    const C = R.map(r => cfg(set, r)), bar = [], more = [];
    const push = (L, k) => { if(PAGES[k] && ok(k) && !bar.includes(k) && !more.includes(k)) L.push(k); };
    /* two roles: each role's first page, then the first role's second, …; the rest under More. Staff who teach keep Teaching first */
    const N = m.tutor ? 2 : 3;
    for(let i = 0; i < 3; i++) C.forEach(c => { if(bar.length < N && c.bar[i] && !c.off.includes(c.bar[i])) push(bar, c.bar[i]); });
    C.forEach(c => c.bar.concat(c.more).forEach(k => { if(!c.off.includes(k)) push(more, k); }));
    return {roles: R, bar, more, teach: !!m.tutor}; }
  function plusFor(m, set){ const R = rolesOf(m); if(!R.length) return []; const out = []; R.forEach(r => cfg(set, r).plus.forEach(k => { if(!out.includes(k) && out.length < 8) out.push(k); })); return out; }
  /* a page switched off for every one of a person's roles is refused for them */
  function pageOff(m, set, key){ const R = rolesOf(m); if(!R.length || R[0] === 'director' || !PAGES[key]) return false; return R.every(r => { const c = cfg(set, r); return c.off.includes(key) || !c.bar.concat(c.more).includes(key); }); }
  const api = {PAGES, ROLES, RN, DEF, ACTIONS, PLUS, MAYDO, rolesOf, cfg, menuFor, plusFor, pageOff};
  G.MENUS = api; if(typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

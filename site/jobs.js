/* LHQ Hub › Any job to anyone (Mockup 70, approved 18 Dec 2026). Settings › Who does what gives any operational job to anyone on
   staff, for good or until a date. A job adds only the access it needs (the server adds it while the job is held, never to the
   person's own access) and the Learning cards that go with it; on its end date it goes back to its role by itself.
   Locked: complaints about tutoring never go to someone who teaches; the Director-only jobs never move; money pages follow the
   person's role, except Recording payments, which is that job.
   Stored in lhq_settings.jobs: {job: {to: personId, until: 'YYYY-MM-DD' or '', note, by, at}}. */
(function(G){
  /* [key, name, the role that holds it by default, what it adds] (the server keeps the same table: netlify/lib/hub/core.mjs JOB_PERMS) */
  const LIST = [
    ['intake', 'Intake and placement', 'tc', ['tcoord']],
    ['mu', 'Make-ups to confirm', 'tc', ['classes']],
    ['disp', 'Disputed sessions', 'tc', ['classes']],
    ['tt', "Timetable changes and tutors' requests", 'tc', ['classes', 'moveclass']],
    ['trep', "Tutors' daily reports", 'tc', ['tcoord']],
    ['hol', 'Holiday decisions on term cards', 'tc', ['cards']],
    ['cmp', 'Complaints about tutoring', 'tc', ['tcoord']],
    ['renew', 'Renewal conversation', 'tc', ['tcoord']],
    ['mchg', 'Marathon changes (confirm)', 'tc', ['classes']],
    ['print', 'Printing', 'content', ['content']],
    ['crev', 'Content review', 'content', ['content']],
    ['enq', 'Enquiries (walk-ins, calls)', 'bdo', ['bdo']],
    ['chk', 'Check-ins', 'lsc', ['lsc']],
    ['rcpt', 'Recording payments', 'acct', ['receipts']]];
  const PERM_OF = Object.fromEntries(LIST.map(j => [j[0], j[3]]));
  const NAME = Object.fromEntries(LIST.map(j => [j[0], j[1]]));
  const ROLE_N = {tc: 'Tuition Coordinator', content: 'Content Coordinator', bdo: 'Business Development Officer', lsc: 'Learning & Study Coordinator', acct: 'Accountant', admin: 'Admin', director: 'Director'};
  const ROLE_PERM = {tc: 'tcoord', content: 'content', bdo: 'bdo', lsc: 'lsc', acct: 'acct'};
  const DIR_ONLY = ['People & access', 'Pay rules and KPI bonuses', 'Approving spending and payslips'];
  /* the job's holder today, if it was given to a person (and hasn't ended) */
  const held = (set, k, t) => { const a = ((set || {}).jobs || {})[k]; return a && a.to && !(a.until && a.until < t) ? a : null; };
  const jobsOf = (set, pid, t) => LIST.filter(j => { const a = held(set, j[0], t); return a && a.to === pid; }).map(j => j[0]);
  const permsOf = (set, pid, t) => [...new Set(jobsOf(set, pid, t).flatMap(k => PERM_OF[k]))];
  /* why a job can't go to this person (null = it can) */
  function lockWhy(k, p){ if(!p) return 'Choose someone.';
    if(p.active === false) return 'They are switched off.';
    if(!(p.role === 'admin' || p.role === 'director')) return 'Jobs go to office staff. Give them an office role in People & access first.';
    if(k === 'cmp' && (p.tutor || p.role === 'tutor')) return `Not possible: ${String(p.name || '').split(' ')[0]} teaches. A complaint about a tutor never goes to a tutor.`;
    return null; }
  const api = {LIST, PERM_OF, NAME, ROLE_N, ROLE_PERM, DIR_ONLY, held, jobsOf, permsOf, lockWhy};
  G.JOBX = api; if(typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

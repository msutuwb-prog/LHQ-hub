/* LHQ Hub › Who to ask (D4, Mockup 53 frames 7–8, approved 11 Dec 2026). Browser and server (same file).
   A list by issue, not an organogram: each question with the person who answers it, worked out from People and access
   (roles and permissions) and Settings › Who does what, so it changes by itself when someone's role does. The Director edits
   the questions in Settings › Who to ask (lhq_settings.ask: [{id, q, aud: fam|staff|all, who}]).
   Families see their questions with the person's title and surname, and message LHQ's number; staff and tutors see staff
   questions with the person's own WhatsApp. Someone marked away: the Director covers. */
(function(G){
  const nk = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  /* who: a role (acct, tc, lsc, content, bdo, admin, director) or a job in Who does what (job:mu, job:tt, job:cmp …) */
  const WHO = {acct: 'Accountant', tc: 'Tuition Coordinator', lsc: 'Learning & Study Coordinator', content: 'Content Coordinator', bdo: 'Business Development Officer', admin: 'Admin', director: 'Director', 'job:tt': 'Timetable changes (Who does what)', 'job:mu': 'Make-ups (Who does what)', 'job:cmp': 'Complaints about tutoring (Who does what)', 'job:disp': 'Disputed sessions (Who does what)'};
  const AUD = {fam: 'Families', staff: 'Staff and tutors', all: 'Everyone'};
  const DEF = [
    {id: 'a1', q: 'Payments, invoices and receipts', aud: 'all', who: 'acct'},
    {id: 'a2', q: 'Timetable, make-ups, a missed session', aud: 'all', who: 'job:tt'},
    {id: 'a3', q: 'How to study, trackers, the Learn & Study system', aud: 'all', who: 'lsc'},
    {id: 'a4', q: 'A problem with a tutor', aud: 'fam', who: 'job:cmp'},
    {id: 'a5', q: 'Content, guides, ARS and SRA sheets', aud: 'staff', who: 'content'},
    {id: 'a6', q: 'Pay and payslips', aud: 'staff', who: 'acct'},
    {id: 'a7', q: 'Printing and supplies', aud: 'staff', who: 'job:print'},
    {id: 'a8', q: 'Enquiries, partners and schools', aud: 'staff', who: 'bdo'},
    {id: 'a9', q: 'Anything else', aud: 'all', who: 'admin'}];
  const list = set => { const L = (set || {}).ask; return Array.isArray(L) && L.length ? L : DEF; };
  const FALL = {tc: 'admin', lsc: 'admin', content: 'director', acct: 'director', bdo: 'admin', admin: 'director', director: null};
  /* the person for a role, from People and access */
  function holder(people, role){ const P = (people || []).filter(p => p && p.active !== false && p.status !== 'off' && p.status !== 'removed'), has = (p, k) => (p.perms || []).includes(k);
    const f = {acct: p => p.role !== 'director' && has(p, 'acct'), tc: p => p.role !== 'director' && has(p, 'tcoord'), lsc: p => p.role !== 'director' && has(p, 'lsc'), content: p => p.role !== 'director' && has(p, 'content'),
      bdo: p => p.role !== 'director' && (p.role === 'bdo' || has(p, 'bdo')), admin: p => p.role === 'admin' && has(p, 'quotes'), director: p => p.role === 'director'}[role];
    return f ? P.find(f) || null : null; }
  /* resolve one question: the role, through Who does what for jobs, then down the fall-back line until someone holds it */
  function resolve(x, ctx){ let role = x.who;
    if(/^job:/.test(role)){ const job = role.slice(4), T = G.TCD, X = G.JOBX, hasTC = !!holder(ctx.people, 'tc'), tcJob = T && T.JOBS.some(j => j[0] === job);
      /* a job given to someone (Who does what, Mockup 70) goes to them; a job outside the Coordinator's goes to its role */
      const a = X ? X.held(ctx.set, job, new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10)) : null, gp = a && (ctx.people || []).find(p => p && p.id === a.to && p.active !== false);
      if(gp){ const away = (ctx.away || {})[gp.id], cv = away && away.on ? holder(ctx.people, 'director') : null; return {person: gp, role: 'job', cover: cv && cv.id !== gp.id ? cv : null}; }
      role = !tcJob && X ? ({tc: 'tc', content: 'content', bdo: 'bdo', lsc: 'lsc', acct: 'acct'})[(X.LIST.find(j => j[0] === job) || [])[2]] || 'admin' : T ? T.owner(Object.assign({}, ctx.set, {jobs: {}}), job, hasTC) : 'admin'; if(role === 'tc' && !hasTC) role = 'admin'; }
    let p = null, r = role; for(let i = 0; i < 6 && r; i++){ p = holder(ctx.people, r); if(p) break; r = FALL[r]; }
    if(!p) return null;
    const away = (ctx.away || {})[p.id], cover = away && away.on ? holder(ctx.people, 'director') : null;
    return {person: p, role: r, cover: cover && cover.id !== p.id ? cover : null}; }
  const ROLEL = {job: 'Covering', acct: 'Accountant', tc: 'Tuition Coordinator', lsc: 'L&S Coordinator', content: 'Content Coordinator', bdo: 'BDO', admin: 'Admin', director: 'Director'};
  /* what someone sees: their audience's questions with names (families: title and surname) and contacts (staff only) */
  function forMe(me, ctx){ const fam = ['student', 'parent'].includes((me || {}).role), aud = fam ? 'fam' : 'staff';
    return list(ctx.set).filter(x => x && x.q && (x.aud === 'all' || x.aud === aud)).map(x => { const R = resolve(x, ctx); if(!R) return null;
      const nm = p => fam ? (ctx.addr && ctx.addr(p.name)) || p.name : p.name, ph = p => fam ? '' : ((ctx.phone && ctx.phone(p.name)) || '');
      return {id: x.id, q: x.q, name: nm(R.person), role: ROLEL[R.role] || '', phone: ph(R.person), cover: R.cover ? {name: nm(R.cover), phone: ph(R.cover)} : null}; }).filter(Boolean); }
  /* Who's who (staff): everyone grouped by role */
  function whosWho(people){ const P = (people || []).filter(p => p && p.active !== false && !['student', 'parent'].includes(p.role) && p.status !== 'off' && p.status !== 'removed'), has = (p, k) => (p.perms || []).includes(k);
    const grp = p => p.role === 'director' ? 'Director' : p.role === 'tutor' ? 'Tutors' : has(p, 'tcoord') || has(p, 'lsc') || has(p, 'content') ? 'Coordinators' : 'Office';
    const what = p => p.role === 'director' ? 'Director' : p.role === 'tutor' ? 'Tutor' : [has(p, 'tcoord') && 'Tuition Coordinator', has(p, 'lsc') && 'L&S Coordinator', has(p, 'content') && 'Content Coordinator', has(p, 'acct') && 'Accountant', (p.role === 'bdo' || has(p, 'bdo')) && 'BDO', p.role === 'admin' && has(p, 'quotes') && 'Admin', has(p, 'advisor') && 'Business Advisor'].filter(Boolean).join(' · ') || 'Staff';
    const out = {}; ['Director', 'Office', 'Coordinators', 'Tutors'].forEach(g => out[g] = []); P.forEach(p => out[grp(p)].push({id: p.id, name: p.name, what: what(p)}));
    Object.values(out).forEach(L => L.sort((a, b) => a.name.localeCompare(b.name))); return out; }
  G.ASK = {DEF, WHO, AUD, list, holder, resolve, forMe, whosWho, nk};
})(typeof window !== 'undefined' ? window : globalThis);

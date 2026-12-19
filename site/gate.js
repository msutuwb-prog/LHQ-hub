/* LHQ Hub › Features: switch on when tested (Mockup 30, approved 2 Dec 2026).
   Everything is built; the Director decides who sees each feature. Four stages:
     off   nobody
     dir   the Director only (testing)
     pilot the Director and the people picked
     on    everyone the feature is for (their permissions still apply)
   Off hides it everywhere (menus, Home cards, search, links, reminders, messages) and the server refuses it.
   Switching off deletes nothing. A feature is never more open than what it needs. The core (sign-in, students,
   tuition cards, quotes, invoices, receipts, Settings) is always on and not listed.
   Stored in lhq_settings.gate = {key: {st, who: [person ids]}}. Used by the browser and the server (same file). */
(function(root){
  const ORDER = ['off', 'dir', 'pilot', 'on'], SN = {off: 'Off', dir: 'Director', pilot: 'Pilot', on: 'On'};
  /* key, name, area, what it is, needs, default stage, the routes it owns, Settings pages, Home cards */
  const F = [
    {k: 'logging', n: 'Session logging', a: 'Teaching', d: 'Tutors log; families confirm', def: 'on', r: [/^#teach\/log/, /^#confirm/, /^#sessions/, /^#owed(?!\/money)/]},
    {k: 'tt', n: 'Timetables', a: 'Teaching', d: 'Student timetables, changes, publish', def: 'dir', r: [/^#student\/[^/]+\/tt/, /^#me\/tt/], set: ['timetables']},
    {k: 'master', n: 'Master timetable', a: 'Teaching', d: "Groups, schools' calendars, holiday cards", needs: ['tt'], def: 'dir', r: [/^#master/, /^#groups/, /^#schoolcal/, /^#calendar\/master/, /^#teach\/master/], cards: ['schcal']},
    {k: 'sra', n: 'SRA tracker', a: 'Teaching', d: 'Give, collect, print', def: 'on', r: [/^#teach\/sra/, /^#teach\/fu/, /^#srafig/, /^#fu/]},
    {k: 'dreport', n: 'Daily reports', a: 'Teaching', d: "Tutors' and admin's end-of-day report", def: 'on', r: [/^#teach\/report/, /^#areport/]},
    {k: 'prep', n: 'Reports to parents', a: 'Teaching', d: 'Progress reports families see', def: 'on', r: [/^#me\/report/]},
    {k: 'counts', n: 'Session counts and losses', a: 'Pay and performance', d: 'Behind pace, missed-session reasons', needs: ['logging'], def: 'dir', r: [/^#losses/, /^#tmoney/, /^#owed\/money/], set: ['losses']},
    {k: 'kpi', n: 'Tutor KPIs', a: 'Pay and performance', d: 'Scores, weeks and months', needs: ['logging'], def: 'on', r: [/^#kpi/, /^#teach\/perf/], set: ['kpi']},
    {k: 'pay', n: 'Payslips', a: 'Pay and performance', d: 'Tutor and staff pay, check and sign', def: 'on', r: [/^#pay\b/, /^#teach\/pay/, /^#mypay/, /^#spay/], set: ['tpay'], cards: ['tpay']},
    {k: 'kpipay', n: 'KPI bonuses in pay', a: 'Pay and performance', d: 'KPI money on payslips', needs: ['kpi', 'pay'], def: 'off', r: [/^#kpib/]},
    {k: 'settle', n: 'End-of-period settlement', a: 'Pay and performance', d: 'Credits and refunds for sessions not had', needs: ['counts'], def: 'off', r: [/^#settle/]},
    {k: 'famacc', n: 'Student and parent accounts', a: 'Families', d: 'Calendar, sessions, payments', def: 'on', r: []},
    {k: 'practice', n: 'Practice and progress', a: 'Families', d: "Students' practice, SRA results", needs: ['famacc'], def: 'on', r: [/^#me\/practice/, /^#me\/progress/, /^#me\/subject/]},
    {k: 'fams', n: 'Families and referrals', a: 'Families', d: 'Family pages, referral discounts', def: 'on', r: [/^#fams/], set: ['referrals']},
    {k: 'spend', n: 'Spending and budgets', a: 'Business', d: '', def: 'on', r: [/^#biz\/spending/, /^#biz\/budgets/, /^#biz\/cat/, /^#biz\/allocations/], cards: ['spend']},
    {k: 'bal', n: 'Daily balances', a: 'Business', d: 'Accountant enters, Director sees', def: 'on', r: [/^#biz\/balances/], cards: ['bal']},
    {k: 'bdo', n: 'BDO planner', a: 'Business', d: 'Enquiries, partners, schools', def: 'on', r: [/^#enq/, /^#biz\/pipeline/, /^#biz\/marketing/, /^#plan\/partner/, /^#plan\/schools/], cards: ['enqs', 'partners', 'schools']},
    {k: 'plan', n: 'Plan and five years', a: 'Business', d: 'Year planner, streams, board report', def: 'on', r: [/^#plan/, /^#board/, /^#proj/]},
    {k: 'mara', n: 'Marathon', a: 'Teaching', d: 'Weekend sessions by topic, public booking page, bookings', def: 'dir', r: [/^#mara/, /^#me\/mara/, /^#teach\/mara/], set: ['maraset']},
    {k: 'lsc', n: 'Learning & Study Coordinator', a: 'Teaching', d: 'Getting started, keeping the system, check-ins, paper planners, is it working', def: 'dir', r: [/^#lsc/], set: ['lsset']},
    {k: 'trk', n: 'Trackers to print', a: 'Teaching', d: 'Spaced repetition trackers for any student, Marathon packs, reprint from today', def: 'dir', r: [/^#trk/, /^#teach\/trk/, /^#me\/trk/], set: ['trkset']},
    {k: 'bank', n: 'Bank statements', a: 'Business', d: 'Read NBM statements into spending, money in and balances', def: 'dir', r: [/^#bank/]},
    {k: 'advisor', n: 'Business Advisor', a: 'Business', d: 'Read-only account: money against Budget, five-year plan, funding, risks, comments, board report', needs: ['plan'], def: 'off', r: [/^#adv/], set: ['advset']},
    {k: 'team', n: 'Team page', a: 'Business', d: "Key staff's duties, Today lists and figures (Director)", def: 'dir', r: [/^#team/], set: ['teamduties']},
    {k: 'tcoord', n: 'Tuition Coordinator', a: 'Teaching', d: 'Intake and placement, on plan, observations, complaints, end-of-tuition reviews; Who does what', def: 'dir', r: [/^#tc\b/, /^#teach\/place/, /^#me\/concern/], set: ['who', 'obscrit'], cards: ['tcin', 'tcoff', 'tccmp', 'tcrev']},
    {k: 'cards', n: 'Card sets', a: 'Everyone', d: 'Programme cards, About LHQ and staff onboarding, in looks A to D; edited in Settings › Cards; public programme pages', def: 'off', r: [/^#cards/, /^#me\/cards/, /^#set\/cards/], set: ['cards']},
    {k: 'terms', n: 'Terms in the Hub', a: 'Parents, students, Director', d: 'Tuition terms edited in Settings, published as versions, accepted with each quote, shown as cards and when they matter', def: 'off', r: [/^#me\/terms/, /^#set\/tcs/], set: ['tcs']},
    {k: 'learning', n: 'Learning', a: 'Everyone', d: 'Courses and videos with deadlines, prompts, follow-ups and proof, for staff, students and parents', def: 'off', r: [/^#learn/, /^#me\/learn/]},
    {k: 'ladder', n: 'Progress ladder', a: 'Families', d: "Students' topic ladder, rings, badges, streaks, the Secure moment, ladder colours on review grids, drawn empty states", needs: ['practice'], def: 'off', r: [/^#me\/badges/, /^#me\/streaks/]},
    {k: 'gsf', n: 'Getting started', a: 'Teaching', d: "The family's five steps before placement (topics: Covered, Revise, Learn) and the workplan the Hub drafts for the tutor", needs: ['tcoord'], def: 'off', r: []},
    /* Hide for now (Feature audit, 9 Dec): off at launch; switching one on later is not new work */
    {k: 'reflect', n: 'Weekly reflection', a: 'Families', d: "Students' week, month and term review, two lines a week", needs: ['famacc'], def: 'off', r: [/^#me\/review/]},
    {k: 'bdoscore', n: 'BDO scoreboard and week', a: 'Business', d: 'Scores against targets and the week page', needs: ['bdo'], def: 'off', r: [/^#score/, /^#bweek/], cards: ['score']},
    {k: 'sbx', n: 'Sandbox', a: 'Business', d: 'A made-up copy of LHQ for trying plans', def: 'off', r: [/^#sbx/], set: ['sandbox']},
    {k: 'content', n: 'Content', a: 'Teaching', d: 'Content map, assigning, reviews, tutors writing', def: 'on', r: [/^#content/, /^#teach\/content/], set: ['content']},
  ];
  const BY = Object.fromEntries(F.map(x => [x.k, x]));
  /* the launch set (Mockup 30, frame 8); the Director can change it */
  const LAUNCH = {logging: 'on', sra: 'on', famacc: 'on', practice: 'on', spend: 'on', bal: 'on', plan: 'on', dreport: 'pilot', tt: 'pilot', kpi: 'pilot', fams: 'pilot', bdo: 'pilot',
    master: 'dir', counts: 'dir', pay: 'dir', prep: 'off', kpipay: 'off', settle: 'off', content: 'on', tcoord: 'dir', gsf: 'off', ladder: 'off', learning: 'off', terms: 'off', cards: 'off', advisor: 'off', reflect: 'off', bdoscore: 'off', sbx: 'off'};

  let SET = null;
  const setOf = s => (s || SET || readSet() || {}).gate || {};
  function readSet(){ try{ return root.localStorage ? JSON.parse(root.localStorage.getItem('lhq_settings') || 'null') : null; }catch(e){ return null; } }
  function useSet(s){ SET = s || {}; }
  /* tutors and families don't get the settings: the server tells them what's on for them (kept as lhq_gates) */
  function given(){ if(SET) return null; try{ if(!root.localStorage || root.localStorage.getItem('lhq_settings')) return null; return JSON.parse(root.localStorage.getItem('lhq_gates') || 'null'); }catch(e){ return null; } }
  const own = (k, s) => { const g = setOf(s)[k], f = BY[k]; return (g && ORDER.includes(g.st)) ? g.st : f ? f.def : 'on'; };
  /* the stage a feature is effectively at: never more open than what it needs */
  function stage(k, s){ const f = BY[k]; if(!f) return 'on'; const gv = !s && given(); if(gv && gv[k]) return gv[k].st; let i = ORDER.indexOf(own(k, s)); (f.needs || []).forEach(n => { i = Math.min(i, ORDER.indexOf(stage(n, s))); }); return ORDER[i]; }
  const whoOf = (k, s) => ((setOf(s)[k] || {}).who || []);
  const isDir = me => !!me && me.role === 'director';
  /* can this person see it? */
  function on(k, me, s){ const f = BY[k]; if(!f) return true; const gv = !s && given(); if(gv) return gv[k] ? !!gv[k].on : stage(k) === 'on'; if(!me) return stage(k, s) === 'on';
    const ok = kk => { const st = own(kk, s); if(st === 'off') return false; if(st === 'on' || isDir(me)) return true; if(st === 'dir') return false; return whoOf(kk, s).includes(me.id); };
    const all = kk => ok(kk) && (BY[kk].needs || []).every(all); return all(k); }
  const ofRoute = h => { h = String(h || ''); const x = F.find(f => (f.r || []).some(re => re.test(h))); return x ? x.k : null; };
  const ofSet = id => { const x = F.find(f => (f.set || []).includes(id)); return x ? x.k : null; };
  const ofCard = id => { const x = F.find(f => (f.cards || []).includes(id)); return x ? x.k : null; };
  /* what depends on a feature (to warn when it goes down) */
  const dependents = k => F.filter(f => (f.needs || []).includes(k)).map(f => f.k);

  const api = {F, BY, ORDER, SN, LAUNCH, useSet, own, stage, whoOf, on, ofRoute, ofSet, ofCard, dependents};
  if(typeof module !== 'undefined' && module.exports) module.exports = api; else root.GATE = api;
})(typeof window !== 'undefined' ? window : globalThis);

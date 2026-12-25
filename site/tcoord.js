/* LHQ Hub › the Tuition Coordinator (Mockup 31, approved 4 Dec 2026): "from yes to well taught".
   Intake (ready → tutor places → Coordinator approves → admin quotes → first-week check → 4-week review → settled),
   On plan (sessions, change since Before LHQ, Learn & Study adherence, who acts), observations, complaints about tutoring,
   end-of-tuition reviews (→ admin's renewal quote), and Settings › Who does what (Director only).
   Stores: lhq_intake {items}, lhq_results {key: {before: {sub: {pct, grade, d}}, sch: [{id, d, term, sub, pct, grade}]}}, lhq_cmp (server), lhq_trev {cardId: review}.
   No money: the Coordinator sees session counts, never amounts. */
(function(G){
  const JOBS = [
    ['intake', 'Intake and placement', ['tc', 'admin', 'director']],
    ['mu', 'Make-ups to confirm', ['tc', 'admin']],
    ['disp', 'Disputed sessions', ['tc', 'admin']],
    ['tt', "Timetable changes and tutors' requests", ['tc', 'admin']],
    ['trep', "Tutors' daily reports", ['tc', 'admin']],
    ['hol', 'Holiday decisions on term cards', ['tc', 'admin']],
    ['cmp', 'Complaints about tutoring', ['tc', 'admin', 'director']],
    ['renew', 'Renewal conversation', ['tc', 'admin']],
    ['mchg', 'Marathon changes (confirm)', ['tc', 'admin', 'director']]];
  const WHO = {tc: 'Tuition Coordinator', admin: 'Admin', director: 'Director'};
  /* Needs attention lines → the job they belong to */
  const JOB_OF = x => x.job === 'mu' ? 'mu' : x.g === 'disp' ? 'disp' : ['cant', 'seen', 'notutor', 'tell', 'clsent'].includes(x.g) || x.g === 'ask' || x.href === '#asks' ? 'tt'
    : ['rprep', 'rguide', 'rweek', 'rnote', 'rmiss', 'flag', 'slip', 'late2', 'pkout'].includes(x.g) ? 'trep' : x.g === 'hol' ? 'hol' : x.g === 'tcint' ? 'intake' : x.g === 'tccmp' ? 'cmp' : x.g === 'tcrev' ? 'renew' : x.g === 'mchg' ? 'mchg' : x.g === 'mask' ? 'intake' : null;
  /* no Tuition Coordinator yet: the Director covers the role (Mockup 64, 17 Dec), so the jobs keep their Who does what owner as if one existed */
  const ADMIN_KEEPS = ['mu', 'tt'];   // 18 Dec: make-ups and timetable changes stay with Admin while the Director covers the role
  const owner = (set, job, hasTC, cover) => { const X = G.JOBX, t = G.HD && G.HD.today ? G.HD.today() : new Date().toISOString().slice(0, 10), a = X ? X.held(set, job, t) : null; if(a) return 'p:' + a.to;   // given to a person (Mockup 70)
    const w = ((set || {}).who || {})[job]; return hasTC ? (w || 'tc') : cover ? (w || (ADMIN_KEEPS.includes(job) ? 'admin' : 'tc')) : 'admin'; };
  const STAGES = [['ready', 'Ready to enrol', 'BDO or admin'], ['place', 'Placement', 'tutor · within 3 days'], ['approve', 'Plan to approve', 'Coordinator'], ['quote', 'Quote and payment', 'admin'], ['first', 'First-week check', 'Coordinator · after week 1'], ['review', '4-week review', 'Coordinator']];
  /* who acts on a student-subject: falling marks while keeping the Learn & Study system → teaching; not keeping it → L&S */
  function tag(x){ const ch = x.ch, keep = x.keep;
    if(ch != null && ch < 0 && keep != null && keep < 70) return ['lsc', 'To L&S'];
    if(ch != null && ch < 0) return ['teach', 'Teaching'];
    if(x.behind >= 2) return ['pace', 'Pace'];
    return ['ok', 'On plan']; }
  G.TCD = {JOBS, WHO, JOB_OF, owner, STAGES, tag};
})(typeof window !== 'undefined' ? window : globalThis);

if(typeof window !== 'undefined') window.TC = (function(){
  const e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const D = () => window.TCD, re = () => { if(typeof render === 'function') render(); };
  const SET = () => (typeof settingsKV === 'function' ? settingsKV() : HD.settings) || {};
  const ME = () => HD.me() || {}, perms = () => ME().perms || [];
  const nk = x => String(x || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const t0 = () => HD.today(), nice = d => d ? HD.nice(d) : '', first = n => String(n || '').split(' ')[0];
  const isTC = () => perms().includes('tcoord') && ME().role !== 'director';
  const gOn = p => !window.GATE || GATE.on('tcoord', p);
  const tcPeople = () => (HD.people() || []).filter(p => p && p.active !== false && p.role !== 'director' && (p.perms || []).includes('tcoord') && gOn(p));   // the Director has every permission but isn't a Coordinator
  const hasTC = () => tcPeople().length > 0;
  const mayTC = () => ME().role === 'director' || (isTC() && gOn(ME()));
  const covTC = () => !hasTC() && !!window.COVER;   // nobody holds the role: the Director covers it
  const ownerOf = job => D().owner(SET(), job, hasTC(), covTC());
  const copied = () => (SET().who || {}).copy !== false;
  /* is this job mine? The Director sees what's theirs, and everything while "Keep me copied" is on */
  function mine(job){ const o = ownerOf(job), r = ME().role;
    if(o.slice(0, 2) === 'p:') return o === 'p:' + ME().id || (r === 'director' && copied());
    if(r === 'director') return o === 'director' || copied() || o === 'admin' || (o === 'tc' && covTC());
    if(isTC()) return o === 'tc';
    return o === 'admin'; }
  /* Needs attention: lines for jobs that have moved go to their new owner; a Coordinator sees only their jobs' lines */
  function attnFilter(out){ if(!hasTC() && !isTC() && !covTC()) return out;
    return out.filter(x => { const j = D().JOB_OF(x); if(!j) return !isTC() || ME().role === 'director'; return mine(j); }); }
  /* intake items are created and sent to a tutor through the server (it tells the tutor) */
  const ask = body => hub.api('place', {method: 'POST', body: JSON.stringify(Object.assign({action: 'ask'}, body))}).then(() => hub.pull());

  const I = () => ((store.get('lhq_intake', {}) || {}).items) || {};
  const saveI = (id, patch) => { const o = JSON.parse(JSON.stringify(store.get('lhq_intake', {}) || {})); o.items = o.items || {}; o.items[id] = Object.assign({}, o.items[id], patch, {upd: Date.now(), updBy: ME().name}); store.set('lhq_intake', o); };
  /* Getting started (Mockup 65b): the family's link and answers (lhq_gs, saved by the Hub), and the workplan draft */
  const GSON = () => !!window.GSF && (!window.GATE || GATE.on('gsf', ME()));
  const GS = () => store.get('lhq_gs', {}) || {};
  const gsUrl = c => location.origin + '/gs.html#' + c, isoOf = ms => new Date(ms).toISOString().slice(0, 10);
  function gsSummary(a, id, doc){ const S = window.GSF, p = S.prog(a.prog), cnt = sb => { const c = Object.values((a.top || {})[sb] || {}), n = k => c.filter(v => S.has(v, k)).length; return c.length ? `topics: ${n('c')} covered, ${n('r')} revise, ${n('l')} learn` : ''; };
    return `<div class="card">${[['Programme', p ? p.n : '–'], ['School · Year', [a.school, a.year].filter(Boolean).join(' · ')], ['Level · exam', [a.level, a.session, a.centre ? 'centre: ' + a.centre : ''].filter(Boolean).join(' · ')]].map(([l, v]) => `<div class="it"><span class="t"><b>${l}</b><small>${e(v || '–')}</small></span></div>`).join('')}
      ${(a.subs || []).map(sb => { const r = (a.res || {})[sb] || {}; return `<div class="it"><span class="t"><b>${e(sb)}</b><small>${e([{inp: 'in person', onl: 'online', any: 'in person or online'}[(a.md || {})[sb]] || '', 'now ' + (r.gr || '–') + (r.from ? ' (' + r.from.toLowerCase() + ')' : ''), (a.tgt || {})[sb] ? 'target ' + a.tgt[sb] : '', cnt(sb)].filter(Boolean).join(' · '))}</small></span></div>`; }).join('')}
      ${a.want ? `<div class="it"><span class="t"><b>What they want</b><small>${e(a.want)}</small></span></div>` : ''}${a.needs ? `<div class="it"><span class="t"><b>Affects learning</b><small>${e(a.needs)}</small></span></div>` : ''}
      ${a.par ? `<div class="it"><span class="t"><b>Contact</b><small>${e([a.par.name, a.par.phone, a.par.email, a.par.pays === 'oth' ? 'paid by ' + a.par.payer : a.par.pays === 'grd' ? 'guardian pays' : 'parent pays'].filter(Boolean).join(' · '))}</small></span></div>` : ''}
      <div class="it"><span class="t"><b>School report</b><small>${doc ? 'Added' : 'Not added'}</small></span>${doc ? `<button class="btn sm" data-gsdoc="${id}">Open</button>` : ''}</div></div>`; }
  function gsCard(x){ if(!GSON()) return ''; const g = GS()[x.id];
    if(!g || g.st === 'x') return `<div class="card pad"><div class="cap">Getting started</div><p class="note" style="margin:0 0 10px">The family's five steps: about the student, school results, topics, goals and contacts. The tutor places from their answers.</p><button class="btn n sm" data-gsl="${x.id}">Make the link</button></div>`;
    if(g.st === 'done') return `<div class="h2">Getting started · filled in ${nice(isoOf(g.doneAt))}</div>${gsSummary(g.ans || {}, x.id, g.doc)}`;
    const ended = (g.exp || 0) < Date.now(), wa = 'https://wa.me/?text=' + encodeURIComponent(`Hello. Please fill in LHQ's Getting started for ${first(x.student)}: ${gsUrl(g.code)} It takes about 10 minutes and the link works for 14 days.`);
    return `<div class="card pad"><div class="cap">Getting started · ${ended ? 'link ended' : 'waiting for the family'}</div><p class="note" style="margin:0 0 8px">${ended ? 'Ended' : 'Works until'} ${nice(isoOf(g.exp))}. Send it on WhatsApp, or fill it in with the family.</p>
      <input class="in" readonly value="${e(gsUrl(g.code))}" aria-label="Getting started link">
      <div class="acts" style="gap:8px;flex-wrap:wrap">${ended ? '' : `<button class="btn sm" data-gscopy="${e(g.code)}">Copy</button><a class="btn sm" target="_blank" rel="noopener" href="${e(wa)}">WhatsApp</a><a class="btn sm" target="_blank" rel="noopener" href="gs.html#${e(g.code)}">Fill in now</a>`}<button class="btn sm" data-gsl="${x.id}">${ended ? 'New link' : 'Extend 14 days'}</button><button class="btn sm" data-gsx="${x.id}">Stop</button></div></div>`; }
  /* the workplan draft on the placement page: weeks, topics in order, kind and sessions; week by week below */
  function wpList(lv, sb){ const S = window.GSF; return S.topicsOf(lv, S.matchSub(lv, sb)); }
  function wpView(y){ const w = y.wp; if(!w || !window.GSF) return ''; const W = GSF.weeks(w.rows, y.n);
    return `<details style="margin-top:8px"><summary class="note" style="cursor:pointer">Workplan · ${w.rows.length} topic${w.rows.length === 1 ? '' : 's'} · ${W.length} of ${w.wk} weeks · tentative</summary><div class="card" style="margin-top:6px">${W.map(x => `<div class="it"><span class="t"><b>Week ${x.w}</b><small>${x.items.map(it => `${e(it.t)} · ${GSF.KIND[it.k]} ${it.n}`).join(' · ')}</small></span></div>`).join('')}</div></details>`; }
  function wpBlock(y, i){ if(!GSON()) return ''; const S = window.GSF, w = y.wp, L = wpList(PF.lv, y.sub);
    if(!w) return L.length ? `<div class="cap" style="margin-top:10px">Workplan draft</div><button class="btn sm" data-wp="${i}|new">Draft from the syllabus</button>` : '';
    const need = S.need(w.rows), have = (+y.n || 1) * (+w.wk || 1), left = L.filter(t => !w.rows.some(r => r.t === t));
    return `<div class="cap" style="margin-top:10px">Workplan draft · tentative</div>
      <div class="r2"><label class="f"><span>Weeks</span><input class="in" inputmode="numeric" data-wpwk="${i}" value="${e(w.wk)}"></label><p class="note" style="align-self:end;margin:0 0 10px">${need} sessions planned · ${have} fit in ${w.wk} weeks at ${e(y.n)} a week</p></div>
      ${need > have ? '<div class="warn" style="margin:6px 0">More than the weeks hold: shorten or remove topics, add weeks, or add sessions a week.</div>' : ''}
      ${y.wpNote ? `<p class="note" style="margin:4px 0">${e(y.wpNote)}</p>` : ''}
      <div class="card" style="margin:8px 0">${w.rows.map((r, j) => `<div class="it" style="flex-wrap:wrap;gap:6px"><span class="t" style="flex:1 1 150px"><b style="white-space:normal">${e(r.t)}</b><small>${r.q ? 'Family not sure · ' : ''}${S.KIND[r.k]} · ${r.n} session${r.n === 1 ? '' : 's'}</small></span>
        <div class="chips" style="margin:0">${['learn', 'again', 'rev'].map(k => `<button type="button" class="chip${r.k === k ? ' on' : ''}" data-wp="${i}|k|${j}|${k}">${S.KIND[k]}</button>`).join('')}</div>
        <span style="display:inline-flex;align-items:center;gap:2px"><button type="button" class="ib" data-wp="${i}|n|${j}|-1" aria-label="One session fewer">−</button><b style="min-width:18px;text-align:center">${r.n}</b><button type="button" class="ib" data-wp="${i}|n|${j}|1" aria-label="One session more">+</button></span>
        ${j ? `<button type="button" class="ib" data-wp="${i}|up|${j}" aria-label="Move up">↑</button>` : ''}<button type="button" class="ib" data-wp="${i}|rm|${j}" aria-label="Remove ${e(r.t)}">✕</button></div>`).join('') || '<p class="empty">No topics.</p>'}</div>
      ${left.length ? `<select class="in" data-wpadd="${i}"><option value="">Add a topic</option>${left.map(t => `<option>${e(t)}</option>`).join('')}</select>` : ''}
      ${wpView(y)}`; }
  const R = () => store.get('lhq_results', {}) || {};
  const saveR = (key, f) => { const o = JSON.parse(JSON.stringify(R())); o[key] = f(Object.assign({before: {}, sch: []}, o[key])); store.set('lhq_results', o); };
  const REV = () => store.get('lhq_trev', {}) || {};
  const saveRev = (id, v) => { const o = Object.assign({}, REV()); o[id] = Object.assign({}, o[id], v, {at: Date.now(), by: ME().name}); store.set('lhq_trev', o); };
  const CMP = () => Object.values(store.get('lhq_cmp', {}) || {}).filter(Boolean);
  const saved = () => store.get('lhq_saved', []) || [];
  const cards = () => saved().filter(d => d && !d.del && (d.type || '') === 'card');
  const tutors = () => (HD.people() || []).filter(p => p.active !== false && (p.role === 'tutor' || p.tutor)).map(p => p.name).sort();
  const skey = n => nk(n);
  const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  /* ---------- the stage an intake item is really at (a quote or a card moves it on) ---------- */
  function stageOf(x){ if(x.st !== 'quote') return x.st;
    const c = cards().find(c => nk(c.student) === nk(x.student) && (c.savedAt || 0) >= (x.apprAt || 0)); return c ? 'first' : 'quote'; }
  const quoteOf = x => saved().find(d => d && !d.del && d.tcIn === x.id && ['quote', 'invoice'].includes(d.type));
  const late = x => { const s = stageOf(x), t = t0();
    if(s === 'place') return x.due && x.due < t; if(s === 'approve') return x.place && Date.now() - x.place.at > 2 * 864e5;
    if(s === 'first') { const c = cards().find(c => nk(c.student) === nk(x.student)); return c && c.periodStart && HD.dayDiff(c.periodStart, t) > 10; }
    if(s === 'review') return x.revDue && x.revDue < t; return false; };
  const live = () => Object.values(I()).filter(x => x && !x.del && x.st !== 'done');

  /* ---------- On plan: each student-subject on a current card ---------- */
  let memo = {at: 0, L: []};
  function onPlan(){
    if(Date.now() - memo.at < 4000 && memo.L) return memo.L;
    const t = t0(), C = cards(), E = Object.values(((store.get('lhq_logs', {e: {}}) || {}).e) || {}).filter(x => x && !x.x);
    let L = [];
    try{
      const ctx = {cards: C, docs: saved(), entries: E, notices: store.get('lhq_notices', {}) || {}, settle: {}, set: SET(), t, cf: HD.cfState};
      L = window.LOSS ? LOSS.all(ctx).filter(x => !x.ended) : [];
    }catch(err){ L = []; }
    /* Learn & Study adherence: SRAs due in the last 8 weeks that were handed in */
    const from = HD.addDays(t, -56), its = window.SCHED ? SCHED.items(C, t) : [];
    let SR = []; try{ SR = window.SRA && its.length ? SRA.build(its, E, t) : []; }catch(err){ SR = []; }
    const keepOf = st => { const X = SR.filter(x => nk(x.st) === nk(st) && x.stage > 0 && x.doOn >= from && x.doOn < t && !['after', 'pack', 'home'].includes(x.status)); if(X.length < 3) return null; return Math.round(X.filter(x => x.handed).length / X.length * 100); };
    const res = R();
    memo = {at: Date.now(), L: L.map(x => { const st = x.it.st, sub = x.it.sub, r = res[skey(st)] || {}, b = (r.before || {})[sub] || Object.entries(r.before || {}).find(([k]) => nk(k) === nk(sub)) && Object.entries(r.before).find(([k]) => nk(k) === nk(sub))[1];
      const last = (r.sch || []).filter(y => nk(y.sub) === nk(sub) && y.pct != null && y.pct !== '').sort((a, c) => (c.d || '').localeCompare(a.d || ''))[0];
      const ch = b && b.pct != null && b.pct !== '' && last ? Math.round(+last.pct - +b.pct) : null;
      const o = {st, sub, tutor: x.it.tutor || '', had: x.had, expected: x.expected, planned: x.planned, behind: x.behind || 0, before: b ? b.pct : null, now: last ? last.pct : null, ch, keep: keepOf(st), card: x.it.card, end: x.it.b};
      o.tag = D().tag(o); return o; })};
    return memo.L; }

  /* ---------- Home cards ---------- */
  function figs(){ const L = live(), P = onPlan(), off = P.filter(x => x.tag[0] !== 'ok'), C = CMP().filter(x => x.state !== 'closed'), rv = revDue();
    return {intake: L.length, waitPlace: L.filter(x => stageOf(x) === 'place').length, toApprove: L.filter(x => stageOf(x) === 'approve').length, off: off.length, all: P.length, cmp: C.length, cmpNew: C.filter(x => x.state === 'new').length, rev: rv.length, revOpen: rv.filter(x => !REV()[x.id]).length}; }
  const L_ = (h, html, c) => `<a class="${c || 's'}" href="${h}">${html}</a>`;
  const CARDS = {
    tcin: {s: 'Intake', t: 'Intake', ic: 'users', need: 'tcoord', d: 'New students from "ready to enrol" to settled in', href: '#tc/intake', html: () => { const f = figs(); return `${L_('#tc/intake', `${f.intake} <small>in intake</small>`, 'v')}<div class="s">${f.waitPlace ? f.waitPlace + ' waiting on a placement' : f.toApprove ? f.toApprove + ' plan' + (f.toApprove === 1 ? '' : 's') + ' to approve' : 'Nothing waiting'}</div>`; }},
    tcoff: {s: 'Off plan', t: 'Off plan', ic: 'alert', need: 'tcoord', d: 'Students behind, or whose marks are falling', href: '#tc/plan', html: () => { const f = figs(); return `${L_('#tc/plan', `${f.off} <small>off plan</small>`, 'v')}<div class="s">of ${f.all} student-subjects</div>`; }},
    tccmp: {s: 'Complaints', t: 'Complaints', ic: 'quote', need: 'tcoord', d: 'Complaints about tutoring, to answer within 2 days', href: '#tc/cmp', html: () => { const f = figs(); return `${L_('#tc/cmp', `${f.cmp} <small>open</small>`, 'v')}<div class="s${f.cmpNew ? ' warn' : ''}">${f.cmpNew ? f.cmpNew + ' new' : 'None new'}</div>`; }},
    tcrev: {s: 'Reviews', t: 'Reviews due', ic: 'clock', need: 'tcoord', d: 'Cards ending in 3 weeks: the end-of-tuition review', href: '#tc/rev', html: () => { const f = figs(); return `${L_('#tc/rev', `${f.rev} <small>due</small>`, 'v')}<div class="s">${f.revOpen} not started</div>`; }}};

  /* Needs attention lines of the Coordinator's own (routed like the rest) */
  function needs(){ if(!(hasTC() || mayTC())) return []; const out = [];
    live().forEach(x => { const s = stageOf(x); if(s === 'approve') out.push({w: -1, g: 'tcint', s: {name: `Approve ${first(x.student)}'s plan`}, href: '#tc/intake/' + x.id, ico: 'check', col: '--am', sub: `${x.place ? 'Placed by ' + x.place.by : ''}`, btn: ['Open', '#tc/intake/' + x.id]});
      else if(late(x)) out.push({w: 0, g: 'tcint', s: {name: `${x.student} · ${D().STAGES.find(y => y[0] === s)[1].toLowerCase()} is late`}, href: '#tc/intake/' + x.id, ico: 'clock', col: '--rd', sub: s === 'place' ? `${x.placer || 'No tutor'} · due ${nice(x.due)}` : '', btn: ['Open', '#tc/intake/' + x.id]}); });
    CMP().filter(x => x.state === 'new').forEach(x => out.push({w: -2, g: 'tccmp', s: {name: `Complaint · ${x.from}`}, href: '#tc/cmp/' + x.id, ico: 'alert', col: '--rd', sub: `${x.sub ? x.sub + ' · ' : ''}"${x.note.slice(0, 60)}"`, btn: ['Open', '#tc/cmp/' + x.id]}));
    /* admin: plans approved, waiting to be priced; renewals agreed */
    if(!isTC() && can('quotes')) live().filter(x => stageOf(x) === 'quote' && !quoteOf(x)).forEach(x => out.push({w: -1, s: {name: `Quote ready to price · ${x.student}`}, href: 'doc.html#new=quote&intake=' + x.id, ico: 'quote', col: '--am', sub: (x.plan && x.plan.subs || []).map(y => `${y.sub} ${y.n} a week`).join(' · ') + ' · approved by ' + first(x.apprBy || ''), btn: ['Price it', 'doc.html#new=quote&intake=' + x.id]}));
    if(!isTC() && can('quotes')) Object.entries(REV()).filter(([id, v]) => v && v.st === 'sent' && v.conv === 'agreed' && !v.quoted).forEach(([id, v]) => { const c = cards().find(c => c.id === id); if(!c) return; const inv = saved().find(d => d.number === c.ref || d.id === c.invId) || saved().filter(d => d.type === 'invoice' && nk(d.student) === nk(c.student)).sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0];
      out.push({w: -1, s: {name: `Renewal agreed · ${c.student}`}, href: inv ? 'doc.html#renew=' + inv.id : '#student/' + encodeURIComponent(skey(c.student)), ico: 'quote', col: '--am', sub: `${({cont: 'Continue', change: 'Change the plan', hol: 'Holiday tuition'})[v.rec] || ''} · from ${first(v.by)}`, btn: ['Renewal quote', inv ? 'doc.html#renew=' + inv.id : '#student/' + encodeURIComponent(skey(c.student))]}); });
    return out; }

  /* ---------- pages ---------- */
  const tabs = cur => `<div class="chips" style="margin-bottom:12px">${[['', 'Today'], ['intake', 'Intake'], ['plan', 'On plan'], ['obs', 'Observations'], ['cmp', 'Complaints'], ['rev', 'Reviews']].map(([k, l]) => `<a class="chip${cur === k ? ' on' : ''}" href="#tc${k ? '/' + k : ''}">${l}</a>`).join('')}</div>`;
  function route(a, b){ if(!(mayTC() || perms().includes('students') || perms().includes('quotes'))) return '<p class="empty">This part is for the Tuition Coordinator.</p>';
    if(a === 'intake') return b ? approvePage(b) : intakePage();
    if(a === 'plan') return planPage(b);
    if(a === 'obs') return obsPage();
    if(a === 'cmp') return cmpPage(b);
    if(a === 'rev') return b ? revPage(b) : revList();
    if(a === 'fb') return fbPage();
    if(a === 'cls') return clsPage();
    return homePage(); }
  /* classes to confirm (Mockup 47): each with a check against the students' cards (same subject, same tutor) */
  const CLS = () => Object.values((typeof store !== 'undefined' && store.get('lhq_classes', {})) || {}).filter(c => c && !c.del);
  function clsCheck(c){ const nk = s => String(s || '').trim().toLowerCase(), CD = cards();
    return (c.stu || []).map(st => { const ok = CD.some(d => nk(d.student) === nk(st) && (d.subjects || []).some(x => nk(x.name) === nk(c.sub) && nk(x.tutor) === nk(c.tutor))); return {st, ok}; }); }
  function clsPage(){ const P = CLS().filter(c => c.pend), OK = CLS().filter(c => !c.pend).sort((a, b) => ((b.ok || {}).at || 0) - ((a.ok || {}).at || 0));
    const nm = st => String(st).replace(/\b\w/g, m => m.toUpperCase());
    return `<a class="crumb" href="#tc">‹ Tuition</a><div class="ph"><div class="tt"><h1>Classes to confirm</h1><p>${P.length} waiting · a class works for logging once confirmed</p></div></div>
      ${P.map(c => { const K = clsCheck(c), bad = K.filter(x => !x.ok); return `<div class="card pad"><b>${e(c.name)}</b><p class="note" style="margin:4px 0 8px">${e(c.tutor)} · ${e(c.sub)} · ${e(c.mode || '')} · ${K.map(x => e(nm(x.st))).join(', ')}</p>
        <p class="note" style="margin:0 0 10px">${bad.length ? `<b style="color:var(--rd,#b42318)">Not on their card with ${e(c.tutor)} for ${e(c.sub)}: ${bad.map(x => e(nm(x.st))).join(', ')}</b>` : `All ${K.length} have ${e(c.sub)} with ${e(c.tutor)} on their cards ✓`}</p>${c.back ? `<p class="note" style="margin:0 0 10px">Sent back: ${e(c.back.note)}</p>` : ''}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><button type="button" class="btn" data-clsback="${e(c.id)}">Change</button><button type="button" class="btn n" data-clsok="${e(c.id)}">Confirm</button></div></div>`; }).join('') || '<p class="empty">Nothing to confirm. ✓</p>'}
      <div class="h2">Confirmed <em>${OK.length}</em></div><div class="card">${OK.map(c => `<div class="it"><span class="t"><b>${e(c.name)}</b><small>${e(c.tutor)} · ${e(c.sub)} · ${(c.stu || []).length} students${c.ok ? ' · confirmed by ' + e(c.ok.by) : ''}</small></span></div>`).join('') || '<p class="empty">None yet.</p>'}</div>`; }
  document.addEventListener('click', async ev => { const b = ev.target.closest('[data-clsok],[data-clsback]'); if(!b) return; const id = b.dataset.clsok || b.dataset.clsback, ok = !!b.dataset.clsok;
    const note = ok ? '' : prompt('What needs changing? The tutor sees this.'); if(!ok && !note) return;
    try{ await hub.api('clsok', {method: 'POST', body: JSON.stringify({id, ok, note})}); toast(ok ? 'Confirmed' : 'Sent back'); await hub.pull(); if(typeof render === 'function') render(); }catch(x){ toast(x.message); } });
  /* session feedback (Mockup 47): students' optional ratings and comments after confirming; watch each tutor's trend, not single ratings */
  function fbPage(){ const F = Object.values((typeof store !== 'undefined' && store.get('lhq_sfb', {})) || {}).filter(x => x && x.d), t = new Date().toISOString().slice(0, 10);
    const ago = n => { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); }, a4 = ago(28), a8 = ago(56);
    const avg = L => { const V = L.map(x => x.r).filter(v => v >= 1); return V.length ? Math.round(V.reduce((p, q) => p + q, 0) / V.length * 10) / 10 : null; };
    const tutors = [...new Set(F.map(x => x.tutor).filter(Boolean))].map(n => { const L = F.filter(x => x.tutor === n), now = avg(L.filter(x => x.d >= a4)), was = avg(L.filter(x => x.d >= a8 && x.d < a4));
      return {n, now, was, k: L.filter(x => x.d >= a4).length, drop: now != null && was != null && was - now >= 0.5}; }).sort((x, y) => (y.drop - x.drop) || String(x.n).localeCompare(String(y.n)));
    const C = F.filter(x => x.c).sort((x, y) => (y.at || 0) - (x.at || 0)).slice(0, 30);
    return `<a class="crumb" href="#tc">‹ Tuition</a><div class="ph"><div class="tt"><h1>Session feedback</h1><p>After students confirm · optional · only you and the Director see it</p></div></div>
      <div class="h2">By tutor <em>last 4 weeks</em></div><div class="card">${tutors.map(x => `<div class="it"><span class="t"><b>${e(x.n)}</b><small>${x.k} rating${x.k === 1 ? '' : 's'}${x.was != null ? ' · ' + x.was + ' the 4 weeks before' : ''}</small></span><span class="tag ${x.drop ? 'rd' : x.now == null ? '' : 'ok'}">${x.now == null ? '–' : x.now + ' of 5'}${x.drop ? ' ↓' : ''}</span></div>`).join('') || '<p class="empty">No ratings yet.</p>'}</div>
      <div class="h2">Comments <em>${C.length}</em></div><div class="card">${C.map(x => `<div class="it"><span class="t"><b>${e(x.st)} · ${e(x.sub)}</b><small style="white-space:normal">${e(x.tutor)} · ${e(x.d)}${x.r ? ' · ' + x.r + ' of 5' : ''}<br>${e(x.c)}</small></span></div>`).join('') || '<p class="empty">No comments yet.</p>'}</div>`; }
  function homePage(){ const f = figs();
    return `<div class="ph"><div class="tt"><h1>Tuition</h1><p>From "yes" to well taught · ${f.intake} in intake · ${f.off} off plan</p></div></div>${tabs('')}
      <div class="mcs chips" data-n="4">${Object.entries(CARDS).map(([k, c]) => `<div class="mc" data-go="${c.href}" role="link" tabindex="0"><span class="l">${c.t}</span>${c.html()}</div>`).join('')}</div>
      <div class="card">${(n => `<a class="it" href="#tc/cls"><span class="t"><b>Classes to confirm</b><small>Classes tutors made, checked against the cards</small></span>${n ? `<span class="tag am">${n}</span>` : ''}<span class="chev">›</span></a>`)(CLS().filter(c => c.pend).length)}</div>
      <div class="card"><a class="it" href="#tc/fb"><span class="t"><b>Session feedback</b><small>Students' ratings and comments, by tutor</small></span><span class="chev">›</span></a></div>
      <div class="h2">Needs you</div><div class="card">${needs().map(x => `<a class="it" href="${x.href}"><span class="t"><b>${e(x.s.name)}</b><small>${e(x.sub || '')}</small></span><span class="chev">›</span></a>`).join('') || '<p class="empty">Nothing waiting. ✓</p>'}</div>
      `; }

  /* intake board */
  function intakePage(){ const L = live(), by = k => L.filter(x => stageOf(x) === k);
    const sug = (store.get('lhq_enq', null) ? Object.values(store.get('lhq_enq', {}) || {}) : []).filter(x => x && !x.del && x.stage === 'enrolled' && x.who && !Object.values(I()).some(y => y && nk(y.student) === nk(x.who)) && !cards().some(c => nk(c.student) === nk(x.who))).slice(0, 5);
    return `<a class="crumb" href="#tc">‹ Tuition</a><div class="ph"><div class="tt"><h1>Intake</h1><p>${L.length} student${L.length === 1 ? '' : 's'} · each step has an owner and a deadline</p></div><div class="acts"><button class="btn n sm" data-tcadd>+ Add a student</button></div></div>
      ${sug.length ? `<div class="card pad" style="border-color:var(--gold)"><div class="cap">Enrolled by the BDO · not in intake yet</div>${sug.map(x => `<div class="it"><span class="t"><b>${e(x.who)}</b><small>${e([x.level, x.subs || x.sub].filter(Boolean).join(' · '))}</small></span><button class="btn sm" data-tcadd="${e(x.who)}">Add</button></div>`).join('')}</div>` : ''}
      <div class="tc-k" data-full>${D().STAGES.map(([k, l, w]) => { const X = by(k); return `<div class="tc-col"><div class="tc-ch"><b>${l}</b><small>${w}</small><em>${X.length}</em></div>${X.map(x => `<a class="tc-i${late(x) ? ' late' : ''}" href="#tc/intake/${x.id}"><b>${e(x.student)}</b><small>${e(sub(x, k))}</small></a>`).join('') || '<p class="note" style="margin:4px 2px">None</p>'}</div>`; }).join('')}</div>
      `; }
  function sub(x, k){ const P = x.plan || x.place || {};
    const gst = () => { if(!GSON()) return ''; const g = GS()[x.id]; return !g || g.st === 'x' ? '' : g.st === 'done' ? ' · Getting started ✓' : ' · Getting started sent'; };
    if(k === 'ready') return [x.year, (x.subs || []).join(', ')].filter(Boolean).join(' · ') + gst();
    if(k === 'place') return `${x.placer || 'no tutor yet'} · due ${nice(x.due)}` + gst();
    if(k === 'approve') return (P.subs || []).map(y => `${y.sub} ${y.n} a week`).join(' · ') + (x.place ? ' · ' + x.place.by : '');
    if(k === 'quote'){ const q = quoteOf(x); return q ? `${q.number} · ${q.type === 'invoice' ? 'invoiced' : 'quote ' + (q.sentAt ? 'sent' : 'made')}` : 'with admin to price'; }
    if(k === 'first'){ const c = cards().find(c => nk(c.student) === nk(x.student)); return c ? `started ${nice(c.periodStart)} · ask family and tutor` : ''; }
    if(k === 'review') return `due ${nice(x.revDue)}`; return ''; }

  function addSheet(name){ let F = {student: name || '', year: '', subs: '', placer: '', due: HD.addDays(t0(), 3)};
    const T = tutors();
    openSheet(`<div class="hx"><h3>Add to intake</h3><button class="ib" data-close>✕</button></div>
      <label class="f"><span>Student</span><input class="in" id="tcS" value="${e(F.student)}" list="tcSL"><datalist id="tcSL">${(HD.students() || []).map(s => `<option value="${e(s.name)}">`).join('')}</datalist></label>
      <div class="r2"><label class="f"><span>Year</span><input class="in" id="tcY" placeholder="Year 10"></label><label class="f"><span>Subjects</span><input class="in" id="tcSu" placeholder="Maths, Physics"></label></div>
      <label class="f"><span>Tutor to place them</span><select class="in" id="tcP"><option value="">Choose later</option>${T.map(n => `<option>${e(n)}</option>`).join('')}</select></label>
      <label class="f"><span>Placement due</span><input class="in" type="date" id="tcD" value="${F.due}"></label>
      <button class="btn n full" id="tcGo">Add</button><p class="note">With a tutor chosen, it goes straight to them to place (their Home and a notification).</p>`);
    document.getElementById('tcGo').onclick = () => { const v = id => document.getElementById(id).value.trim(); if(!v('tcS')) return toast('Name the student.');
      const pl = v('tcP'); document.getElementById('tcGo').disabled = true;
      ask({id: uid('in'), student: v('tcS'), year: v('tcY'), subs: v('tcSu').split(/[,;]+/).map(x => x.trim()).filter(Boolean), placer: pl, due: v('tcD')}).then(() => { closeSheet(); toast(pl ? 'Sent to ' + first(pl) + ' to place' : 'Added'); re(); }).catch(err => { document.getElementById('tcGo').disabled = false; toast(err.message); }); }; }

  /* one intake item: ask a tutor, approve the plan, first-week check, 4-week review */
  function approvePage(id){ const x = I()[id]; if(!x) return '<p class="empty">Not found.</p>'; const s = stageOf(x), P = x.place || {}, T = tutors();
    const head = `<a class="crumb" href="#tc/intake">‹ Intake</a><div class="ph"><div class="tt"><h1>${e(x.student)}</h1><p>${e(D().STAGES.find(y => y[0] === s)[1])}${x.place ? ' · placed by ' + e(P.by) + ' · ' + nice(new Date(P.at).toISOString().slice(0, 10)) : ''}</p></div><div class="acts"><button class="btn sm" data-tcdel="${x.id}">Remove</button></div></div>`;
    if(s === 'ready' || s === 'place') return head + `<div class="card pad"><div class="f"><span>Tutor to place them</span></div><select class="in" id="tcPl"><option value="">Choose</option>${T.map(n => `<option${nk(n) === nk(x.placer) ? ' selected' : ''}>${e(n)}</option>`).join('')}</select>
      <label class="f"><span>Due</span><input class="in" type="date" id="tcDu" value="${e(x.due || HD.addDays(t0(), 3))}"></label><button class="btn n" data-tcask="${x.id}">${s === 'place' ? 'Send again' : 'Ask them to place'}</button></div>
      <p class="note">No trial session: the tutor meets the student (or reads the school report), fills in Before LHQ and recommends the plan.</p>${gsCard(x)}`;
    if(s === 'approve'){ const subs = (x.plan && x.plan.subs) || (P.subs || []).map(y => Object.assign({tutor: P.by, tt: ''}, y));
      return head + subs.map((y, i) => `<div class="card pad"><div class="cap">${e(y.sub)} · ${y.n} a week · ${y.len} min</div>
        <p class="note" style="margin:0 0 8px">${e(P.prog || '')}${y.target ? ' · target ' + e(y.target) : ''} · now ${e(y.grade || '–')}${y.pct != null ? ' (' + y.pct + '%)' : ''}${y.pred ? ' · predicted ' + e(y.pred) : ''}</p>
        ${y.weak ? `<p class="note" style="margin:0 0 8px">Weak: ${e(y.weak)}</p>` : ''}
        <div class="r2"><label class="f"><span>Sessions a week</span><input class="in" inputmode="numeric" data-tcn="${i}" value="${y.n}"></label><label class="f"><span>Tutor</span><select class="in" data-tct="${i}">${T.map(n => `<option${nk(n) === nk(y.tutor) ? ' selected' : ''}>${e(n)}</option>`).join('')}</select></label></div>
        <label class="f"><span>Draft timetable</span><input class="in" data-tctt="${i}" value="${e(y.tt || '')}" placeholder="Mon, Wed 15:00 · Sat 09:00"></label>${wpView(y)}</div>`).join('') +
        (P.note ? `<div class="card pad"><div class="cap">From ${e(P.by)}</div><p style="margin:0">${e(P.note)}</p></div>` : '') +
        (GSON() && (GS()[x.id] || {}).st === 'done' ? `<div class="h2">Getting started</div>${gsSummary(GS()[x.id].ans || {}, x.id, GS()[x.id].doc)}` : '') +
        `<div class="acts" style="gap:8px"><button class="btn" data-tcback="${x.id}">Back to the tutor</button><button class="btn n" data-tcok="${x.id}">Approve · send to admin</button></div>
        <p class="note">Admin gets "Quote ready to price" with the subjects, sessions, tutor and timetable filled in. Nobody types the plan twice. Before LHQ goes on the student's record.</p>`; }
    if(s === 'quote'){ const q = quoteOf(x); return head + `<div class="card pad"><p style="margin:0">${q ? `${e(q.number)} · ${q.type === 'invoice' ? 'invoiced' : q.sentAt ? 'quote sent ' + nice(new Date(q.sentAt).toISOString().slice(0, 10)) : 'quote made, not sent yet'}` : 'With admin to price.'}</p></div><p class="note">When the tuition card is made, this moves on to the first-week check.</p>`; }
    if(s === 'first') return head + `<div class="card pad"><p style="margin:0 0 10px">Ask the family and the tutor how the first week went.</p><label class="f"><span>Notes</span><textarea class="in" id="tcFn" rows="3">${e(x.firstN || '')}</textarea></label><button class="btn n" data-tcfirst="${x.id}">Done · 4-week review next</button></div>`;
    if(s === 'review') return head + `<div class="card pad"><p style="margin:0 0 10px">Four weeks in: sessions, the first marks, and whether the plan is right.</p><label class="f"><span>Notes</span><textarea class="in" id="tcRn" rows="3">${e(x.revN || '')}</textarea></label><button class="btn n" data-tcsettle="${x.id}">Settled in · move to On plan</button></div>`;
    return head + '<p class="empty">Settled in.</p>'; }

  /* ---------- On plan ---------- */
  let PV = {by: 'student', f: 'off'};
  function planPage(){ const L = onPlan(), off = L.filter(x => x.tag[0] !== 'ok'), show = PV.f === 'off' ? off.concat(L.filter(x => x.tag[0] === 'ok')) : L;
    const head = `<a class="crumb" href="#tc">‹ Tuition</a><div class="ph"><div class="tt"><h1>On plan</h1><p>${L.length} student-subjects · ${off.length} off plan</p></div><div class="acts"><button class="btn sm" data-tcres>+ School result</button></div></div>
      <div class="chips">${[['student', 'By student'], ['tutor', 'By tutor'], ['subject', 'By subject']].map(([k, l]) => `<button type="button" class="chip${PV.by === k ? ' on' : ''}" data-tcby="${k}">${l}</button>`).join('')}<span style="width:10px"></span>${PV.by === 'student' ? [['off', 'Off plan first'], ['all', 'All']].map(([k, l]) => `<button type="button" class="chip${PV.f === k ? ' on' : ''}" data-tcf="${k}">${l}</button>`).join('') : ''}</div>`;
    const pc = v => v == null || v === '' ? '–' : Math.round(v) + '%', sg = v => v == null ? '' : (v > 0 ? '+' : '') + v;
    if(PV.by === 'student') return head + `<div class="card">${show.map(x => `<button type="button" class="it" data-tcrow="${e(x.st)}|${e(x.sub)}"><span class="t"><b>${e(x.st)} · ${e(x.sub)}</b><small>${e(x.tutor)} · ${x.had} of ${x.expected}${x.behind ? `, ${x.behind} behind` : ''} · ${x.before == null && x.now == null ? 'no results yet' : `${pc(x.before)} → ${pc(x.now)}${x.ch != null ? ` (${sg(x.ch)})` : ''}`} · ${x.keep == null ? 'L&S –' : (x.keep >= 70 ? 'keeping L&S ' : 'not keeping L&S ') + x.keep + '%'}</small></span><span class="tag tc-${x.tag[0]}">${x.tag[1]}</span></button>`).join('') || '<p class="empty">No current tuition cards.</p>'}</div>
      `;
    const key = PV.by === 'tutor' ? 'tutor' : 'sub', grp = new Map(); L.forEach(x => { const k = x[key] || '(none)'; if(!grp.has(k)) grp.set(k, []); grp.get(k).push(x); });
    const obs = Object.values(((store.get('lhq_kpi', {}) || {}).obs) || {});
    return head + `<div class="card">${[...grp.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([k, X]) => { const C = X.filter(x => x.ch != null), av = C.length ? Math.round(C.reduce((s, x) => s + x.ch, 0) / C.length) : null, onP = X.filter(x => !x.behind).length;
      const O = key === 'tutor' ? obs.filter(o => o && nk(o.tutor) === nk(k)).sort((a, b) => b.d.localeCompare(a.d))[0] : null, osc = O ? Object.values(O.c || {}) : [], os = osc.length ? (osc.reduce((s, v) => s + v, 0) / osc.length).toFixed(1) : null;
      return `<div class="it"><span class="t"><b>${e(k)}</b><small>${X.length} student${X.length === 1 ? '' : 's'} · ${onP} on pace · average change ${av == null ? '–' : sg(av) + ' pts'}${key === 'tutor' ? ' · observed ' + (os ? os + ' / 5' : 'not yet') : ''}</small></span>${X.filter(x => x.tag[0] !== 'ok').length ? `<span class="tag am">${X.filter(x => x.tag[0] !== 'ok').length} off plan</span>` : '<span class="tag ok">on plan</span>'}</div>`; }).join('') || '<p class="empty">No current tuition cards.</p>'}</div>`; }
  function rowSheet(st, sb){ const x = onPlan().find(y => y.st === st && y.sub === sb); if(!x) return; const r = R()[skey(st)] || {};
    openSheet(`<div class="hx"><div><h3>${e(st)} · ${e(sb)}</h3><p class="note" style="margin:2px 0 0">${e(x.tutor)}</p></div><button class="ib" data-close>✕</button></div>
      <div class="card">${[['Sessions', `${x.had} of ${x.expected} so far${x.behind ? ` · ${x.behind} behind` : ''} · ${x.planned} on the card`], ['Before LHQ', x.before != null ? x.before + '%' : 'not recorded'], ['Latest school result', x.now != null ? x.now + '%' : 'none yet'], ['Learn & Study', x.keep == null ? 'not enough SRAs yet' : x.keep + '% of SRAs handed in · 8 weeks'], ['Who acts', x.tag[1]]].map(([l, v]) => `<div class="it"><span class="t"><b>${l}</b></span><span>${e(v)}</span></div>`).join('')}</div>
      ${(r.sch || []).filter(y => nk(y.sub) === nk(sb)).length ? `<div class="h2">School results</div><div class="card">${r.sch.filter(y => nk(y.sub) === nk(sb)).sort((a, b) => b.d.localeCompare(a.d)).map(y => `<div class="it"><span class="t"><b>${y.term === 'mid' ? 'Midterm' : y.term === 'end' ? 'End of term' : 'Result'} · ${nice(y.d)}</b></span><span>${e(y.pct)}%${y.grade ? ' · ' + e(y.grade) : ''}</span></div>`).join('')}</div>` : ''}
      <div class="acts" style="gap:8px;flex-wrap:wrap"><button class="btn sm" data-tcres="${e(st)}|${e(sb)}">+ School result</button><a class="btn sm" href="#student/${encodeURIComponent(skey(st))}">Student</a><a class="btn sm" href="#student/${encodeURIComponent(skey(st))}/tt">Timetable</a></div>`); }
  function resSheet(st0, sb0){ const S = (HD.students() || []).filter(s => s.cur && s.cur.card);
    openSheet(`<div class="hx"><h3>School result</h3><button class="ib" data-close>✕</button></div>
      <label class="f"><span>Student</span><select class="in" id="rsS">${S.map(s => `<option${nk(s.name) === nk(st0) ? ' selected' : ''}>${e(s.name)}</option>`).join('')}</select></label>
      <div class="r2"><label class="f"><span>Subject</span><input class="in" id="rsU" value="${e(sb0 || '')}"></label><label class="f"><span>Date</span><input class="in" type="date" id="rsD" value="${t0()}"></label></div>
      <div class="chips" id="rsT">${[['mid', 'Midterm'], ['end', 'End of term'], ['before', 'Before LHQ']].map(([k, l], i) => `<button type="button" class="chip${i === 0 ? ' on' : ''}" data-rst="${k}">${l}</button>`).join('')}</div>
      <div class="r2"><label class="f"><span>Mark %</span><input class="in" inputmode="numeric" id="rsP"></label><label class="f"><span>Grade</span><input class="in" id="rsG"></label></div>
      <button class="btn n full" id="rsGo">Save</button><p class="note">From the school report card. Compared only with this student's own Before LHQ.</p>`);
    let term = 'mid'; document.querySelectorAll('#sheet [data-rst]').forEach(b => b.onclick = () => { term = b.dataset.rst; document.querySelectorAll('#sheet [data-rst]').forEach(c => c.classList.toggle('on', c === b)); });
    document.getElementById('rsGo').onclick = () => { const v = id => document.getElementById(id).value.trim(), st = v('rsS'), sb = v('rsU'), p = v('rsP'); if(!st || !sb || p === '') return toast('Student, subject and mark.');
      const pct = Math.max(0, Math.min(100, +p));
      saveR(skey(st), r => { if(term === 'before'){ r.before = Object.assign({}, r.before, {[sb]: {pct, grade: v('rsG'), d: v('rsD')}}); } else r.sch = (r.sch || []).concat([{id: uid('r'), d: v('rsD'), term, sub: sb, pct, grade: v('rsG'), by: ME().name}]); return r; });
      memo.at = 0; closeSheet(); toast('Saved'); re(); }; }

  /* ---------- observations ---------- */
  const crit = () => { const c = (SET().kpi || {}).crit; return Array.isArray(c) && c.length ? c : (window.KPI ? KPI.CRIT : []); };
  const termStart = () => { const t = t0(), m = +t.slice(5, 7); return t.slice(0, 4) + '-' + (m <= 4 ? '01' : m <= 8 ? '05' : '09') + '-01'; };
  function obsPage(){ const O = Object.values(((store.get('lhq_kpi', {}) || {}).obs) || {}).filter(Boolean), ts = termStart();
    const teaching = [...new Set(cards().filter(c => c.periodEnd >= t0()).flatMap(c => (c.subjects || []).map(x => x.tutor).filter(Boolean)))].sort();
    const jobs = Object.values(((store.get('lhq_jobs', {}) || {}).items) || {}).filter(j => j && !j.del && /^Observe /.test(j.what || '') && !j.doneD);
    const done = teaching.filter(n => O.some(o => nk(o.tutor) === nk(n) && o.d >= ts));
    return `<a class="crumb" href="#tc">‹ Tuition</a><div class="ph"><div class="tt"><h1>Observations</h1><p>Each tutor once a term · ${done.length} of ${teaching.length} done</p></div></div>
      <div class="card">${teaching.map(n => { const last = O.filter(o => nk(o.tutor) === nk(n)).sort((a, b) => b.d.localeCompare(a.d))[0], th = last && last.d >= ts, bk = jobs.find(j => j.what.includes(n)), sc = last ? Object.values(last.c || {}) : [];
        return `<div class="it"><span class="t"><b>${e(n)}</b><small>${th ? `${nice(last.d)} · ${(sc.reduce((s, v) => s + v, 0) / sc.length).toFixed(1)} / 5` : bk ? 'booked ' + nice(bk.d) : last ? 'last ' + nice(last.d) + ' · not yet this term' : 'not yet observed'}</small></span>${th ? '<span class="tag ok">done</span>' : ''}${!th && !bk ? `<button class="btn sm" data-tcbook="${e(n)}">Book</button>` : ''}<button class="btn sm${th ? '' : ' n'}" data-tcobs="${e(n)}">Observe</button></div>`; }).join('') || '<p class="empty">No tutors on current cards.</p>'}</div>
      `; }
  function obsSheet(name){ const from = HD.addDays(t0(), -30), E = Object.values(((store.get('lhq_logs', {e: {}}) || {}).e) || {}).filter(x => x && !x.x && x.ty === 's' && nk(x.tutor) === nk(name) && x.d >= from && !['absent', 'cancelled'].includes(x.a)).sort((a, b) => b.d.localeCompare(a.d)).slice(0, 40); const MR = window.MARA ? Object.values(((store.get('lhq_mara', {}) || {}).runs) || {}).filter(r => r && !r.del).flatMap(r => MARA.slots(r)).filter(x => x.topic && nk(x.tutor) === nk(name) && x.d >= from && x.d <= t0()).map(x => ({d: x.d, st: 'Marathon · ' + x.topic, sub: x.sub, md: x.mode === 'on' ? 'o' : '', prog: 'mara'})) : []; E.push(...MR); E.sort((a, b) => b.d.localeCompare(a.d));
    const sc = {}, C = crit(); let nt = '', ses = '0';
    const draw = () => { openSheet(`<div class="hx"><div><h3>Observe</h3><p class="note" style="margin:2px 0 0">${e(name)}</p></div><button class="ib" data-close>✕</button></div>
      <label class="f"><span>Session</span><select class="in" id="obS">${E.map((x, i) => `<option value="${i}"${String(i) === ses ? ' selected' : ''}>${nice(x.d)} · ${e(x.st)} · ${e(x.sub)}${x.md === 'o' ? ' · online' : ''}</option>`).join('') || '<option value="">No sessions logged in the last 30 days</option>'}</select></label>
      ${C.map(cr => `<div class="kp-crit"><span>${e(cr)}</span><div class="kp-sc">${[1, 2, 3, 4, 5].map(n => `<button type="button" class="${sc[cr] === n ? 'on' : ''}" data-obc="${e(cr)}|${n}">${n}</button>`).join('')}</div></div>`).join('')}
      <label class="f"><span>Notes</span><textarea class="in" id="obN" rows="3">${e(nt)}</textarea></label><button class="btn n full" id="obGo">Save</button>`);
      document.querySelectorAll('#sheet [data-obc]').forEach(b => b.onclick = () => { const [cr, n] = b.dataset.obc.split('|'); nt = document.getElementById('obN').value; ses = document.getElementById('obS').value; sc[cr] = sc[cr] === +n ? 0 : +n; draw(); });
      document.getElementById('obGo').onclick = async () => { const x = E[+document.getElementById('obS').value]; if(!x) return toast('Choose the session.');
        try{ await hub.api('kpi', {method: 'POST', body: JSON.stringify({action: 'obs', tutor: name, d: x.d, st: x.st, sub: x.sub, md: x.md === 'o' ? 'online' : 'in person', prog: x.prog || '', c: sc, n: document.getElementById('obN').value})}); await hub.pull(); closeSheet(); toast('Saved'); re(); }catch(err){ toast(err.message); } }; };
    draw(); }
  function bookSheet(name){ const S = (window.SCHED ? SCHED.sessions(cards(), t0(), HD.addDays(t0(), 21), {tutor: name}) : []).slice(0, 30);
    openSheet(`<div class="hx"><h3>Book an observation</h3><button class="ib" data-close>✕</button></div><p class="sp">${e(name)}</p><div class="card">${S.map((x, i) => `<button type="button" class="it" data-obk="${i}"><span class="t"><b>${nice(x.date)} ${e(x.s)}</b><small>${e(x.student)} · ${e(x.sub)}</small></span><span class="chev">›</span></button>`).join('') || '<p class="empty">No sessions in the next 3 weeks.</p>'}</div><p class="note">It goes on your Today for that day. The tutor isn't told.</p>`);
    document.querySelectorAll('#sheet [data-obk]').forEach(b => b.onclick = async () => { const x = S[+b.dataset.obk]; try{ await hub.api('jobs', {method: 'POST', body: JSON.stringify({action: 'add', what: `Observe ${name} · ${x.sub} ${x.s}`, d: x.date})}); await hub.pull(); closeSheet(); toast('Booked'); re(); }catch(err){ toast(err.message); } }); }

  /* ---------- complaints ---------- */
  function cmpPage(id){ const C = CMP().sort((a, b) => (a.state === 'closed') - (b.state === 'closed') || b.at - a.at);
    if(id) return cmpOne(C.find(x => x.id === id));
    const open = C.filter(x => x.state !== 'closed');
    return `<a class="crumb" href="#tc">‹ Tuition</a><div class="ph"><div class="tt"><h1>Complaints</h1><p>${open.filter(x => x.state === 'new').length} new · ${open.filter(x => x.state === 'handling').length} being handled · reply within 2 days</p></div><div class="acts"><button class="btn sm" data-tcnewc>+ Record one</button></div></div>
      <div class="card">${C.slice(0, 60).map(x => `<a class="it" href="#tc/cmp/${x.id}"><span class="t"><b>${e(x.from)}${x.st && nk(x.st) !== nk(x.from) ? ' · ' + e(first(x.st)) + "'s" : ''} ${e(x.sub || '')}</b><small>"${e(x.note.slice(0, 70))}" · ${HD.ago ? HD.ago(x.at) : ''}${x.how ? ' · ' + ({talk: 'talked to the tutor', change: 'tutor changed', no: 'not upheld'})[x.how] : ''}</small></span><span class="tag ${x.state === 'new' ? 'rd' : x.state === 'handling' ? 'am' : 'ok'}">${x.state === 'new' ? 'new' : x.state === 'handling' ? 'handling' : 'closed'}</span></a>`).join('') || '<p class="empty">No complaints. ✓</p>'}</div>
      `; }
  function cmpOne(x){ if(!x) return '<p class="empty">Not found.</p>';
    const E = Object.values(((store.get('lhq_logs', {e: {}}) || {}).e) || {}).filter(y => y && !y.x && y.ty === 's' && nk(y.st) === nk(x.st) && (!x.sub || nk(y.sub) === nk(x.sub))).sort((a, b) => b.d.localeCompare(a.d)).slice(0, 5);
    return `<a class="crumb" href="#tc/cmp">‹ Complaints</a><div class="ph"><div class="tt"><h1>${e(x.from)}'s complaint</h1><p>${e([x.st, x.sub, x.tutor].filter(Boolean).join(' · '))} · ${new Date(x.at).toLocaleString('en-GB', {weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'})}</p></div></div>
      <div class="card pad"><p style="margin:0">"${e(x.note)}"</p></div>
      <div class="h2">Last ${E.length} sessions logged</div><div class="card">${E.map(y => `<div class="it"><span class="t"><b>${nice(y.d)} · ${e(y.sub)}</b><small>${e(y.tutor || '')} · ${e(y.a || '')}${y.t1 || y.s ? ' · started ' + e(y.t1 || y.s) : ''}${y.n ? ' · ' + e(String(y.n).slice(0, 60)) : ''}</small></span></div>`).join('') || '<p class="empty">No sessions logged.</p>'}</div>
      <div class="h2">What you did</div><div class="chips">${[['talk', 'Talk to the tutor'], ['change', 'Change the tutor'], ['no', 'Not upheld']].map(([k, l]) => `<button type="button" class="chip${x.how === k ? ' on' : ''}" data-cmh="${k}">${l}</button>`).join('')}</div>
      ${x.reply ? `<div class="card pad"><div class="cap">Replied ${HD.ago ? HD.ago(x.repAt) : ''}</div><p style="margin:0">${e(x.reply)}</p></div>` : ''}
      <label class="f"><span>Reply to the family</span><textarea class="in" id="cmR" rows="3" placeholder="Thank you for telling us…"></textarea></label>
      <div class="acts" style="gap:8px"><button class="btn" data-cmsend="${x.id}">Send</button><button class="btn n" data-cmclose="${x.id}">${x.state === 'closed' ? 'Send' : 'Send and close'}</button></div>
      ${x.how === 'change' ? `<p class="note">Change the tutor from the student's timetable: <a href="#student/${encodeURIComponent(skey(x.st))}/tt">open it</a>.</p>` : ''}`; }
  let cmHow = {};
  async function cmSend(id, close){ const r = (document.getElementById('cmR') || {}).value || ''; const x = CMP().find(y => y.id === id); if(!r.trim() && close && !x.reply) return toast('Write a reply first.');
    try{ await hub.api('cmp', {method: 'POST', body: JSON.stringify({id, reply: r, how: cmHow[id] || x.how || '', close})}); await hub.pull(); toast(close ? 'Sent and closed' : 'Sent'); re(); }catch(err){ toast(err.message); } }
  function newCmpSheet(){ toast('Record it from the family\'s call: add it in their words.');
    openSheet(`<div class="hx"><h3>Record a complaint</h3><button class="ib" data-close>✕</button></div><label class="f"><span>From</span><input class="in" id="ncF" placeholder="Mrs Banda"></label><div class="r2"><label class="f"><span>Student</span><input class="in" id="ncS"></label><label class="f"><span>Subject</span><input class="in" id="ncU"></label></div><label class="f"><span>What happened</span><textarea class="in" id="ncN" rows="3"></textarea></label><button class="btn n full" id="ncGo">Save</button>`);
    document.getElementById('ncGo').onclick = () => { const v = id => document.getElementById(id).value.trim(); if(v('ncN').length < 5) return toast('Say what happened.'); const o = Object.assign({}, store.get('lhq_cmp', {}) || {}), id = uid('cp');
      o[id] = {id, from: v('ncF') || 'By phone', st: v('ncS'), sub: v('ncU'), kind: 'tutoring', note: v('ncN'), at: Date.now(), state: 'new', rec: ME().name}; store.set('lhq_cmp', o); closeSheet(); re(); }; }

  /* ---------- end-of-tuition reviews ---------- */
  function revDue(){ const t = t0(), to = HD.addDays(t, 21); return cards().filter(c => c.periodEnd && c.periodEnd >= t && c.periodEnd <= to && (!c.tt || c.tt === 'term')).filter(c => !cards().some(d => d.id !== c.id && nk(d.student) === nk(c.student) && (d.periodStart || '') > c.periodEnd)).sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)); }
  function revList(){ const L = revDue(), V = REV();
    return `<a class="crumb" href="#tc">‹ Tuition</a><div class="ph"><div class="tt"><h1>Reviews due</h1><p>${L.length} card${L.length === 1 ? '' : 's'} ending in the next 3 weeks</p></div></div>
      <div class="card">${L.map(c => { const v = V[c.id]; return `<a class="it" href="#tc/rev/${c.id}"><span class="t"><b>${e(c.student)}</b><small>${e(c.number || '')} ends ${nice(c.periodEnd)} · ${(c.subjects || []).map(s => s.name).join(', ')}</small></span><span class="tag ${!v ? '' : v.conv === 'agreed' ? 'ok' : v.conv === 'no' ? 'rd' : 'am'}">${!v ? 'to do' : v.st === 'sent' ? ({agreed: 'agreed', thinking: 'thinking', no: 'not continuing'})[v.conv] || 'sent' : 'started'}</span></a>`; }).join('') || '<p class="empty">No cards ending in the next 3 weeks.</p>'}</div>
      `; }
  function revPage(id){ const c = cards().find(x => x.id === id); if(!c) return '<p class="empty">Not found.</p>'; const v = REV()[id] || {}, P = onPlan().filter(x => x.card === id || nk(x.st) === nk(c.student));
    const pill = (k, opts) => `<div class="chips">${opts.map(([o, l]) => `<button type="button" class="chip${v[k] === o ? ' on' : ''}" data-rv="${k}|${o}">${l}</button>`).join('')}</div>`;
    const lastRep = Object.values(((store.get('lhq_logs', {e: {}}) || {}).e) || {}).filter(y => y && !y.x && y.ty === 's' && nk(y.st) === nk(c.student) && y.n).sort((a, b) => b.d.localeCompare(a.d))[0];
    return `<a class="crumb" href="#tc/rev">‹ Reviews due</a><div class="ph"><div class="tt"><h1>${e(c.student)} · review</h1><p>${e(c.number || '')} ends ${nice(c.periodEnd)} · term to term</p></div></div>
      <div class="card">${P.map(x => `<div class="it"><span class="t"><b>${e(x.sub)} · ${e(x.tutor)}</b><small>${x.had} of ${x.planned} sessions · ${x.before != null ? x.before + '%' : '–'} → ${x.now != null ? x.now + '%' : '–'}${x.ch != null ? ` (${x.ch > 0 ? '+' : ''}${x.ch})` : ''} · L&amp;S ${x.keep == null ? '–' : x.keep + '%'}</small></span><span class="tag tc-${x.tag[0]}">${x.tag[1]}</span></div>`).join('') || '<p class="empty">No sessions yet.</p>'}
        ${lastRep ? `<div class="it"><span class="t"><b>Tutor's last note</b><small>"${e(String(lastRep.n).slice(0, 140))}" · ${nice(lastRep.d)}</small></span></div>` : ''}</div>
      <div class="h2">Recommend</div>${pill('rec', [['cont', 'Continue'], ['change', 'Change the plan'], ['hol', 'Holiday tuition'], ['stop', 'Stop']])}
      <div class="h2">The conversation</div>${pill('conv', [['agreed', 'Agreed'], ['thinking', 'Thinking'], ['no', 'Not continuing']])}
      ${v.conv === 'no' ? `<label class="f"><span>Why</span><select class="in" id="rvW">${['', 'Finished exams', 'Cost', 'Moving', 'Not happy with progress', 'Not happy with the tutor', 'Timing', 'Other'].map(w => `<option${v.why === w ? ' selected' : ''}>${w}</option>`).join('')}</select></label>` : ''}
      <label class="f"><span>Notes</span><textarea class="in" id="rvN" rows="2">${e(v.note || '')}</textarea></label>
      <button class="btn n" data-rvsend="${id}">${v.conv === 'agreed' ? 'Send to admin for the renewal quote' : 'Save'}</button>${v.st === 'sent' ? `<p class="note">Saved ${HD.ago ? HD.ago(v.at) : ''}${v.conv === 'agreed' ? ' · with admin' : ''}.</p>` : ''}`; }

  /* ---------- tutors: place a student ---------- */
  let PL = null;
  async function loadPL(){ try{ PL = (await hub.api('place')).items || []; }catch(err){ PL = []; } re(); }
  function tutorBlock(){ if(window.GATE && !GATE.on('tcoord', ME())) return ''; if(PL === null){ PL = []; loadPL(); return ''; }
    return PL.length ? `<div class="h2">To place <em>${PL.length}</em></div><div class="card">${PL.map(x => `<a class="it" href="#teach/place/${x.id}"><span class="t"><b>Place ${e(x.student)}</b><small>Asked by ${e(first(x.by))} · due ${nice(x.due)}${(x.subs || []).length ? ' · ' + e(x.subs.join(', ')) : ''}</small></span><span class="chev">›</span></a>`).join('')}</div>` : ''; }
  let PF = null;
  /* the placement form, filled from Getting started where the family has answered (Mockup 65b) */
  const PROG_OF = {t2t: 'Term to term', fast: 'Fast Track', hol: 'Holiday'};
  function pfFrom(x){ const g = GSON() ? x.gs : null, S = window.GSF, lv = (g && g.level) || (S ? S.levelOfYear(x.year) : '');
    const subs = g && (g.subs || []).length ? g.subs : (x.subs && x.subs.length ? x.subs : ['']), wk = g && S.prog(g.prog) ? (S.prog(g.prog).wk || 12) : 12;
    const F = {id: x.id, lv, yr: g ? [g.year, g.school].filter(Boolean).join(' · ') : (x.year || ''), school: '', exam: g ? [g.level, g.session === 'Not sure yet' ? '' : g.session].filter(Boolean).join(' · ') : '', prog: (g && PROG_OF[g.prog]) || 'Term to term', note: '',
      subs: subs.map(sb => ({sub: sb, pct: '', grade: g ? ((g.res || {})[sb] || {}).gr || '' : '', pred: '', weak: '', n: 2, len: 60, target: g ? (g.tgt || {})[sb] || '' : ''}))};
    if(GSON()) F.subs.forEach(y => { const L = wpList(lv, y.sub), ch = g && (g.top || {})[y.sub]; if(!L.length) return;
      y.wp = {wk, rows: S.draft(L, ch || {})}; if(!ch) y.wpNote = 'No topic choices from the family: every topic is drafted as Learn. Change what you know from the placement.'; });
    return F; }
  function placePage(id){ if(PL === null){ PL = []; loadPL(); } const x = (PL || []).find(y => y.id === id); if(!x) return `<a class="crumb" href="#teach">‹ Home</a><p class="empty">${PL && PL.length === 0 ? 'Not found, or already sent.' : 'Getting it…'}</p>`;
    if(!PF || PF.id !== id) PF = pfFrom(x);
    return `<a class="crumb" href="#teach">‹ Home</a><div class="ph"><div class="tt"><h1>Place ${e(x.student)}</h1><p>Asked by ${e(first(x.by))} · due ${nice(x.due)}</p></div></div>
      ${GSON() && x.gs ? `<div class="h2">From Getting started</div>${gsSummary(x.gs, x.id, x.gs.doc)}` : ''}
      <div class="card pad"><div class="r2"><label class="f"><span>Year · school</span><input class="in" data-pf="yr" value="${e(PF.yr)}"></label><label class="f"><span>Exam · series</span><input class="in" data-pf="exam" value="${e(PF.exam)}" placeholder="IGCSE · June 2027"></label></div></div>
      ${PF.subs.map((y, i) => `<div class="card pad"><label class="f"><span>Subject</span><input class="in" data-ps="${i}|sub" value="${e(y.sub)}"></label>
        <div class="cap" style="margin-top:6px">Before LHQ</div>
        <div class="r2"><label class="f"><span>Latest school result %</span><input class="in" inputmode="numeric" data-ps="${i}|pct" value="${e(y.pct)}"></label><label class="f"><span>Grade · predicted</span><input class="in" data-ps="${i}|grade" value="${e(y.grade)}" placeholder="C · B"></label></div>
        <label class="f"><span>Weak topics</span><input class="in" data-ps="${i}|weak" value="${e(y.weak)}"></label>
        <div class="cap" style="margin-top:6px">Recommendation</div>
        <div class="r2"><label class="f"><span>Sessions a week</span><input class="in" inputmode="numeric" data-ps="${i}|n" value="${e(y.n)}"></label><label class="f"><span>Target grade</span><input class="in" data-ps="${i}|target" value="${e(y.target)}"></label></div>${wpBlock(y, i)}</div>`).join('')}
      <button class="btn sm" data-pfadd>+ Another subject</button>
      <div class="f"><span>Programme</span></div><div class="chips">${['Term to term', 'Fast Track', 'Holiday'].map(p => `<button type="button" class="chip${PF.prog === p ? ' on' : ''}" data-pfp="${p}">${p}</button>`).join('')}</div>
      <label class="f"><span>Notes for the Coordinator</span><textarea class="in" data-pf="note" rows="3">${e(PF.note)}</textarea></label>
      <button class="btn n full" data-pfsend="${id}">Send to ${e(first(x.by))}</button>`; }
  const readPF = () => { document.querySelectorAll('[data-pf]').forEach(i => PF[i.dataset.pf] = i.value); document.querySelectorAll('[data-ps]').forEach(i => { const [n, k] = i.dataset.ps.split('|'); PF.subs[+n][k] = i.value; });
    document.querySelectorAll('[data-wpwk]').forEach(i => { const y = PF.subs[+i.dataset.wpwk]; if(y && y.wp) y.wp.wk = Math.max(1, Math.min(52, Math.round(+i.value || y.wp.wk))); }); };
  /* the workplan: weeks and sessions a week change the fit; a topic added from the syllabus joins as Learn */
  document.addEventListener('change', ev => { const t = ev.target; if(!PF || !location.hash.startsWith('#teach/place')) return;
    if(t.dataset.wpadd !== undefined && t.value){ readPF(); const y = PF.subs[+t.dataset.wpadd]; if(y && y.wp) y.wp.rows.push({t: t.value, k: 'learn', n: GSF.PER.learn}); return re(); }
    if(t.dataset.wpwk !== undefined || (t.dataset.ps && /\|(n|sub)$/.test(t.dataset.ps))){ readPF(); re(); } });

  /* ---------- families: raise a concern ---------- */
  let FC = null, fcAt = 0;
  async function loadFC(){ fcAt = Date.now(); try{ FC = (await hub.api('cmp')).items || []; }catch(err){ FC = FC || []; } re(); }
  function famPage(kids){ if(FC === null || Date.now() - fcAt > 15000){ FC = FC || []; loadFC(); }
    return `<a class="crumb" href="#me/more">‹ More</a><div class="ph"><div class="tt"><h1>Raise a concern</h1><p>About tutoring · LHQ replies within 2 days</p></div></div>
      <div class="card pad">${(kids || []).length > 1 ? `<label class="f"><span>Who it's about</span><select class="in" id="fcS">${kids.map(k => `<option>${e(k)}</option>`).join('')}</select></label>` : `<input type="hidden" id="fcS" value="${e((kids || [''])[0] || '')}">`}
        <label class="f"><span>Subject</span><input class="in" id="fcU" placeholder="Physics"></label>
        <label class="f"><span>What happened</span><textarea class="in" id="fcN" rows="4"></textarea></label><button class="btn n full" id="fcGo">Send to LHQ</button></div>
      ${(FC || []).length ? `<div class="h2">Yours</div><div class="card">${FC.sort((a, b) => b.at - a.at).map(x => `<div class="it"><span class="t"><b>${e(x.sub || 'Tutoring')} · ${new Date(x.at).toLocaleDateString('en-GB', {day: 'numeric', month: 'short'})}</b><small>"${e(x.note.slice(0, 80))}"${x.reply ? `<br>LHQ: ${e(x.reply)}` : ''}</small></span><span class="tag ${x.state === 'closed' ? 'ok' : 'am'}">${x.state === 'closed' ? 'closed' : x.reply ? 'replied' : 'received'}</span></div>`).join('')}</div>` : ''}
      <p class="note">For payments, call LHQ on 0992 525 250.</p>`; }

  /* ---------- Settings › Who does what (Director) and Observations ---------- */
  function whoPage(){ if(ME().role !== 'director') return '<p class="empty">Director only.</p>'; const w = SET().who || {}, tc = hasTC() || covTC(), CV = window.COVER;
    /* the roles and who holds them (Mockup 64): nobody yet = the Director covers it */
    const roles = CV ? `<div class="h2">Roles</div><div class="card">${CV.ROLES.map(r => { const H = CV.holders(r.k); return `<a class="it" href="#set/people">${CV.tag(r.k)}<span class="t"><b>${e(r.n)}</b><small>${H.length ? e(H.map(p => p.name).join(', ')) : e(first(ME().name)) + ' (covering)'}</small></span><span class="chev">›</span></a>`; }).join('')}</div>
      <p class="sec-p">Give someone a role in People &amp; access: that role's lines leave your Today list and bell and go to them. With Keep me copied on you still see them, for info.</p>` : '';
    const X = window.JOBX, t = t0(), J = SET().jobs || {}, ppl = (HD.people() || []).filter(p => p && p.active !== false && (p.role === 'admin' || p.role === 'director'));
    const byId = id => ppl.find(p => p.id === id) || (HD.people() || []).find(p => p.id === id), tom = HD.addDays(t, 1);
    /* who holds a job now: a person it was given to, else its role (or you, covering it) */
    const holder = k => { const a = X.held(SET(), k, t); if(a){ const p = byId(a.to); return {p, a, txt: p ? p.name : 'Someone no longer here'}; }
      const tcj = D().JOBS.find(x => x[0] === k); if(tcj){ const o = D().owner(SET(), k, hasTC(), covTC()); return {role: o, txt: o === 'tc' && !hasTC() ? `${first(ME().name)} (covering TC)` : D().WHO[o]}; }
      const rk = (X.LIST.find(x => x[0] === k) || [])[2], pk = X.ROLE_PERM[rk], H = (HD.people() || []).filter(p => p && p.active !== false && p.role === 'admin' && (p.perms || []).includes(pk) && !(p.jperm || []).includes(pk));
      return {role: rk, txt: H.length ? H.map(p => p.name).join(', ') : `${first(ME().name)} (covering ${X.ROLE_N[rk]})`}; };
    const ending = X.LIST.filter(([k]) => { const a = X.held(SET(), k, t); return a && a.until && a.until <= tom; });
    const load = {}; X.LIST.forEach(([k]) => { const h = holder(k); (h.p ? [h.p.name] : h.role === 'admin' ? ['Admin (the role)'] : h.role === 'director' ? [ME().name] : String(h.txt).replace(/ \(covering.*\)$/, '').split(', ')).forEach(n => { load[n] = (load[n] || 0) + 1; }); });
    return `<h2 class="sec-h">Who does what</h2><p class="sec-p">Any job can go to anyone on staff, for good or until a date. Everything moves with it: the right to act, notifications, Needs attention, Today and Team duties.</p>
      ${ending.map(([k, l]) => { const a = J[k], p = byId(a.to); return `<div class="card pad" style="border-color:var(--gold)"><b>${e(l)} goes back ${a.until === t ? 'tonight' : 'tomorrow'}</b><p class="sp" style="margin:4px 0 8px">${e(p ? p.name : '')} has covered since ${nice(new Date(a.at || Date.now()).toISOString().slice(0, 10))}</p><div class="acts" style="gap:8px"><button class="btn sm" data-jobgive="${k}">Extend</button><button class="btn sm" data-jobend="${k}">Let it end</button></div></div>`; }).join('')}
      ${roles}<div class="h2">Jobs</div>
      <div class="card">${X.LIST.map(([k, l]) => { const h = holder(k), a = h.a; return `<button type="button" class="it" data-jobgive="${k}" style="width:100%;text-align:left;background:none;border-left:0;border-right:0;border-top:0;cursor:pointer;flex-wrap:wrap;gap:8px"><span class="t" style="flex:1 1 200px"><b style="white-space:normal">${e(l)}${a && a.until ? ` <span class="tag" style="background:var(--am-bg);color:var(--am)">until ${nice(a.until)}</span>` : ''}</b><small>${e(h.txt)}${a && !a.until ? ' · for good' : ''}</small></span><span class="chev">›</span></button>`; }).join('')}
        <div class="it"><span class="t"><b>Keep me copied</b><small>When someone holds a job, you still see its items, for info</small></span><button type="button" class="lp-sw${w.copy !== false ? ' on' : ''}" data-whocopy role="switch" aria-checked="${w.copy !== false}" aria-label="Keep me copied"></button></div></div>
      <div class="h2">Director only</div><div class="card">${X.DIR_ONLY.map(x => `<div class="it"><span class="t"><b>${e(x)}</b><small>Can’t be handed on</small></span></div>`).join('')}</div>
      <div class="h2">Who holds how many jobs</div><div class="card">${Object.entries(load).sort((a, b) => b[1] - a[1]).map(([n, c]) => `<div class="it"><span class="t"><b>${e(n)}</b></span><b>${c}</b></div>`).join('')}</div>`; }
  /* give a job (Mockup 70 frames 2 and 3): to a role or a person, for good or until a date; what it adds; locked pairs */
  const GV = {};
  function giveSheet(k){ const X = window.JOBX, J = SET().jobs || {}, a = J[k] || {}, tcj = D().JOBS.find(x => x[0] === k), name = X.NAME[k];
    const ppl = (HD.people() || []).filter(p => p && p.active !== false && (p.role === 'admin' || p.role === 'director')).sort((x, y) => x.name.localeCompare(y.name));
    if(GV.k !== k){ GV.k = k; GV.to = a.to && X.held(SET(), k, t0()) ? 'p:' + a.to : ''; GV.till = a.until ? 'date' : 'good'; GV.until = a.until || HD.addDays(t0(), 7); GV.note = a.note || ''; }
    const roleOpts = tcj ? tcj[2].map(o => [o, o === 'tc' && !hasTC() ? 'Tuition Coordinator (you, covering)' : D().WHO[o]]) : [['', 'Its role: ' + X.ROLE_N[(X.LIST.find(x => x[0] === k) || [])[2]]]];
    const cur = GV.to || (tcj ? D().owner(Object.assign({}, SET(), {jobs: {}}), k, hasTC(), covTC()) : '');
    const p = cur.slice(0, 2) === 'p:' ? ppl.find(x => x.id === cur.slice(2)) : null, why = p ? X.lockWhy(k, p) : null;
    const base = p ? (p.perms || []).filter(x => !(p.jperm || []).includes(x)) : [], adds = p && p.role !== 'director' ? X.PERM_OF[k].filter(x => !base.includes(x)) : [];
    const plab = x => { const L = typeof PERMS !== 'undefined' ? PERMS.flatMap(g => g[1]) : []; const f = L.find(y => y[0] === x); return f ? f[1] : x; };
    const cards = p && window.CARDUI && p.role !== 'director' ? CARDUI.setsFor(Object.assign({}, p, {perms: base.concat(adds)})).filter(x => !CARDUI.setsFor(Object.assign({}, p, {perms: base})).includes(x)) : [];
    const cn = x => ((window.CARDSETS && CARDSETS.SETS[x]) || {}).name || x;
    openSheet(`<div class="hx"><h3>${e(name)}</h3><button class="ib" data-close>✕</button></div>
      <label class="f"><span>Give to</span><select class="in" id="jbTo"><optgroup label="Its role">${roleOpts.map(([v, l]) => `<option value="${v}"${!p && cur === v ? ' selected' : ''}>${e(l)}</option>`).join('')}</optgroup><optgroup label="Someone on staff">${ppl.map(x => `<option value="p:${x.id}"${p && p.id === x.id ? ' selected' : ''}>${e(x.name)}${x.role === 'director' ? ' (you)' : ''}</option>`).join('')}</optgroup></select></label>
      ${p ? `<div class="chips" style="margin:6px 0 10px"><button type="button" class="chip${GV.till === 'good' ? ' on' : ''}" data-jbtill="good">For good</button><button type="button" class="chip${GV.till === 'date' ? ' on' : ''}" data-jbtill="date">Until a date</button></div>
        ${GV.till === 'date' ? `<label class="f"><span>Until</span><input class="in" type="date" id="jbUntil" value="${GV.until}" min="${t0()}"></label>` : ''}
        ${why ? `<div class="card pad" style="border-color:var(--rd);color:var(--rd);font-weight:700">${e(why)}</div>` : `<div class="card pad"><div class="cap">This adds to ${e(first(p.name))}’s account</div><p class="sp" style="margin:4px 0 0">${adds.length ? adds.map(x => e(plab(x))).join(' · ') : 'Nothing new: they have this access already.'}</p>${adds.length ? `<p class="note" style="margin:6px 0 0">${GV.till === 'date' ? 'Taken away again on ' + nice(GV.until) + ', unless they have it already.' : 'Taken away again when the job comes back.'} Money pages follow ${e(first(p.name))}’s role, not this job${k === 'rcpt' ? ', except recording payments itself' : ''}.</p>` : ''}</div>
        ${cards.length ? `<div class="card pad"><div class="cap">Their Learning</div><p class="sp" style="margin:4px 0 0">The ${cards.map(x => e(cn(x))).join(', ')} cards are added.</p></div>` : ''}
        <label class="f"><span>Note for ${e(first(p.name))} (optional)</span><textarea class="in" id="jbNote" rows="2" placeholder="What to pick up first">${e(GV.note)}</textarea></label>`}` : ''}
      <div class="acts" style="gap:8px">${p && why ? '' : `<button class="btn n full" data-jbsave="${k}">${p ? 'Give the job' : 'Save'}</button>`}</div>`);
    const sh = document.getElementById('sheet');
    sh.querySelector('#jbTo').onchange = ev => { GV.to = ev.target.value; take(); giveSheet(k); };
    sh.querySelectorAll('[data-jbtill]').forEach(b => b.onclick = () => { take(); GV.till = b.dataset.jbtill; giveSheet(k); });
    function take(){ const u = sh.querySelector('#jbUntil'), n = sh.querySelector('#jbNote'); if(u) GV.until = u.value; if(n) GV.note = n.value; }
    const sv = sh.querySelector('[data-jbsave]'); if(sv) sv.onclick = () => { take(); const v = sh.querySelector('#jbTo').value, J2 = Object.assign({}, SET().jobs || {});
      if(v.slice(0, 2) === 'p:'){ if(GV.till === 'date' && !(GV.until && GV.until >= t0())) return toast('Choose an end date from today.');
        J2[k] = {to: v.slice(2), until: GV.till === 'date' ? GV.until : '', note: GV.note.trim(), by: ME().name, at: Date.now()}; saveSettings({jobs: J2}); toast(`${X.NAME[k]} · ${first((ppl.find(x => x.id === v.slice(2)) || {}).name)}${GV.till === 'date' ? ' until ' + nice(GV.until) : ''}`); }
      else { delete J2[k]; const patch = {jobs: J2}; if(tcj && v){ const w2 = Object.assign({}, SET().who || {}); w2[k] = v; patch.who = w2; } saveSettings(patch); toast(`${X.NAME[k]} · back with its role`); }
      GV.k = null; closeSheet(); re(); }; }
  function critPage(){ if(ME().role !== 'director') return '<p class="empty">Director only.</p>'; const C = crit();
    return `<h2 class="sec-h">Observations</h2><p class="sec-p">What you and the Tuition Coordinator score, 1 to 5, when sitting in on a session. Match your printed form. Old observations keep their scores.</p>
      <div class="card">${C.map((c, i) => `<div class="it"><input class="in" data-crit="${i}" value="${e(c)}" style="flex:1"><button class="ib" data-critdel="${i}" aria-label="Remove">✕</button></div>`).join('')}</div>
      <div class="acts" style="gap:8px"><button class="btn sm" data-critadd>+ Add</button><button class="btn n sm" data-critsave>Save</button><button class="btn sm" data-critreset>Use the Hub's list</button></div>`; }
  const saveCrit = L => { const k = Object.assign({}, SET().kpi || {}); k.crit = L; saveSettings({kpi: k}); re(); };

  /* ---------- clicks ---------- */
  document.addEventListener('click', ev => { if(window.VIEWAS) return; const t = ev.target.closest('[data-tcadd],[data-tcask],[data-tcok],[data-tcback],[data-tcfirst],[data-tcsettle],[data-tcdel],[data-tcby],[data-tcf],[data-tcrow],[data-tcres],[data-tcobs],[data-tcbook],[data-cmh],[data-cmsend],[data-cmclose],[data-tcnewc],[data-rv],[data-rvsend],[data-pfadd],[data-pfp],[data-pfsend],[data-wp],[data-gsl],[data-gsx],[data-gscopy],[data-gsdoc],[data-who],[data-whocopy],[data-jobgive],[data-jobend],[data-crit],[data-critdel],[data-critadd],[data-critsave],[data-critreset],#fcGo'); if(!t) return; const x = t.dataset;
    if(x.tcadd !== undefined) return addSheet(x.tcadd);
    if(x.tcask){ const pl = document.getElementById('tcPl').value, du = document.getElementById('tcDu').value; if(!pl) return toast('Choose the tutor.');
      ask({id: x.tcask, placer: pl, due: du}).then(() => { toast('Sent to ' + first(pl)); re(); }).catch(err => toast(err.message)); return; }
    if(x.tcok || x.tcback){ const id = x.tcok || x.tcback, it = I()[id], P = it.place || {};
      if(x.tcback){ saveI(id, {st: 'place'}); toast('Back with ' + first(it.placer)); return re(); }
      const subs = (P.subs || []).map((y, i) => Object.assign({sub: y.sub, n: +((document.querySelector(`[data-tcn="${i}"]`) || {}).value || y.n), len: y.len || 60, tutor: (document.querySelector(`[data-tct="${i}"]`) || {}).value || P.by, tt: (document.querySelector(`[data-tctt="${i}"]`) || {}).value || '', target: y.target}, y.wp ? {wp: y.wp} : {}));
      saveI(id, {st: 'quote', plan: {subs, prog: P.prog}, apprAt: Date.now(), apprBy: ME().name});
      saveR(skey(it.student), r => { (P.subs || []).forEach(y => { if(y.pct != null && y.pct !== '' && !(r.before || {})[y.sub]) r.before = Object.assign({}, r.before, {[y.sub]: {pct: +y.pct, grade: y.grade || '', d: t0()}}); }); return r; });
      memo.at = 0; toast('Approved · with admin to price'); location.hash = '#tc/intake'; return; }
    if(x.tcfirst){ saveI(x.tcfirst, {st: 'review', firstN: (document.getElementById('tcFn') || {}).value || '', firstAt: Date.now(), revDue: HD.addDays(t0(), 21)}); toast('4-week review due ' + nice(HD.addDays(t0(), 21))); return re(); }
    if(x.tcsettle){ saveI(x.tcsettle, {st: 'done', revN: (document.getElementById('tcRn') || {}).value || '', doneAt: Date.now()}); toast('Settled in'); location.hash = '#tc/intake'; return; }
    if(x.tcdel){ saveI(x.tcdel, {del: Date.now()}); toast('Removed'); location.hash = '#tc/intake'; return; }
    if(x.tcby){ PV.by = x.tcby; return re(); } if(x.tcf){ PV.f = x.tcf; return re(); }
    if(x.tcrow){ const [a, b] = x.tcrow.split('|'); return rowSheet(a, b); }
    if(x.tcres !== undefined){ const [a, b] = (x.tcres || '|').split('|'); return resSheet(a, b); }
    if(x.tcobs) return obsSheet(x.tcobs); if(x.tcbook) return bookSheet(x.tcbook);
    if(x.cmh){ const id = (location.hash.split('/')[2] || ''); cmHow[id] = x.cmh; document.querySelectorAll('[data-cmh]').forEach(b => b.classList.toggle('on', b === t)); return; }
    if(x.cmsend) return cmSend(x.cmsend, false); if(x.cmclose) return cmSend(x.cmclose, true);
    if(x.tcnewc !== undefined) return newCmpSheet();
    if(x.rv){ const [k, v] = x.rv.split('|'), id = location.hash.split('/')[2], cur = REV()[id] || {}; saveRev(id, {[k]: cur[k] === v ? '' : v, note: (document.getElementById('rvN') || {}).value || cur.note || ''}); return re(); }
    if(x.rvsend){ const cur = REV()[x.rvsend] || {}; if(!cur.rec || !cur.conv) return toast('Choose a recommendation and how the conversation went.'); const w = document.getElementById('rvW'); if(cur.conv === 'no' && w && !w.value) return toast('Say why.');
      saveRev(x.rvsend, {st: 'sent', note: (document.getElementById('rvN') || {}).value || '', why: w ? w.value : ''}); toast(cur.conv === 'agreed' ? 'With admin for the renewal quote' : 'Saved'); location.hash = '#tc/rev'; return; }
    if(x.wp){ readPF(); const [i, act, j, v] = x.wp.split('|'), y = PF.subs[+i], S = window.GSF; if(!y) return;
      if(act === 'new'){ y.wp = {wk: 12, rows: S.draft(wpList(PF.lv, y.sub), {})}; return re(); }
      const R = y.wp.rows, k = +j;
      if(act === 'k'){ R[k].k = v; R[k].n = S.PER[v]; delete R[k].q; } else if(act === 'n') R[k].n = Math.max(1, Math.min(20, R[k].n + +v)); else if(act === 'up' && k > 0) R.splice(k - 1, 0, R.splice(k, 1)[0]); else if(act === 'rm') R.splice(k, 1);
      return re(); }
    if(x.gsl){ t.disabled = true; hub.api('gsx', {method: 'POST', body: JSON.stringify({action: 'link', id: x.gsl})}).then(() => hub.pull()).then(() => { toast('Link ready'); re(); }).catch(err => { t.disabled = false; toast(err.message); }); return; }
    if(x.gsx){ t.disabled = true; hub.api('gsx', {method: 'POST', body: JSON.stringify({action: 'cancel', id: x.gsx})}).then(() => hub.pull()).then(() => { toast('Link stopped'); re(); }).catch(err => { t.disabled = false; toast(err.message); }); return; }
    if(x.gscopy){ const u = gsUrl(x.gscopy); (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(() => toast('Copied')).catch(() => toast(u)); return; }
    if(x.gsdoc){ t.disabled = true; hub.api('gsdoc?id=' + encodeURIComponent(x.gsdoc)).then(r => { t.disabled = false; const m = /^data:([^;]+);base64,(.*)$/.exec(r.d || ''); if(!m) return toast('That report can’t be opened.');
        const b = atob(m[2]), u8 = new Uint8Array(b.length); for(let i = 0; i < b.length; i++) u8[i] = b.charCodeAt(i); window.open(URL.createObjectURL(new Blob([u8], {type: m[1]})), '_blank', 'noopener'); }).catch(err => { t.disabled = false; toast(err.message); }); return; }
    if(x.pfadd !== undefined){ readPF(); PF.subs.push({sub: '', pct: '', grade: '', pred: '', weak: '', n: 2, len: 60, target: ''}); return re(); }
    if(x.pfp){ readPF(); PF.prog = x.pfp; return re(); }
    if(x.pfsend){ readPF(); const subs = PF.subs.filter(y => y.sub.trim()).map(y => { const [g, p] = String(y.grade || '').split(/[·,\/]/).map(s => s.trim()); return Object.assign({}, y, {grade: g || '', pred: p || ''}); }); if(!subs.length) return toast('Add a subject.');
      t.disabled = true; hub.api('place', {method: 'POST', body: JSON.stringify({id: x.pfsend, yr: PF.yr, exam: PF.exam, prog: PF.prog, note: PF.note, subs})}).then(() => { PF = null; PL = null; toast('Sent'); location.hash = '#teach'; }).catch(err => { t.disabled = false; toast(err.message); }); return; }
    if(x.jobgive){ GV.k = null; return giveSheet(x.jobgive); }
    if(x.jobend){ const J2 = Object.assign({}, SET().jobs || {}); delete J2[x.jobend]; saveSettings({jobs: J2}); toast('Back with its role'); return re(); }
    if(x.who){ const [k, o] = x.who.split('|'), w = Object.assign({}, SET().who || {}); w[k] = o; saveSettings({who: w}); return re(); }
    if(x.whocopy !== undefined){ const w = Object.assign({}, SET().who || {}); w.copy = w.copy === false; saveSettings({who: w}); return re(); }
    if(x.critdel){ const L = crit().slice(); L.splice(+x.critdel, 1); return saveCrit(L); }
    if(x.critadd !== undefined){ return saveCrit(crit().concat(['New part'])); }
    if(x.critsave !== undefined){ const L = [...document.querySelectorAll('[data-crit]')].map(i => i.value.trim()).filter(Boolean); saveCrit(L); return toast('Saved'); }
    if(x.critreset !== undefined){ const k = Object.assign({}, SET().kpi || {}); delete k.crit; saveSettings({kpi: k}); return re(); }
    if(t.id === 'fcGo'){ const v = id => (document.getElementById(id) || {}).value || ''; if(v('fcN').trim().length < 5) return toast('Say what happened.'); t.disabled = true;
      hub.api('cmp', {method: 'POST', body: JSON.stringify({st: v('fcS'), sub: v('fcU'), note: v('fcN'), kind: 'tutoring'})}).then(r => { toast(r.text || 'Sent'); FC = null; re(); }).catch(err => { t.disabled = false; toast(err.message); }); }
  });
  document.addEventListener('click', ev => { const m = ev.target.closest('.mc[data-go^="#tc"]'); if(m) location.hash = m.dataset.go; });

  return {route, CARDS, needs, mine, attnFilter, figs, tutorBlock, placePage, famPage, whoPage, critPage, crit, hasTC, isTC, mayTC, onPlan};
})();

/* LHQ Hub › Timetables (Mockup 25, approved 1–2 Dec 2026).
   A student's timetable is tentative and changes as the term goes. The tuition card holds the usual week; LHQ edits a draft
   on this device (move, swap, edit, cancel with a make-up, add, times and breaks), each change "this week only" or
   "from now on", then publishes it: the server writes the one-off changes (kv lhq_tt), puts "from now on" changes on the
   card, and tells the student, the parent and each tutor involved once. Students and parents see tutors as Mr Goliati.
   Colours: gold = moved or changed, green = added or make-up, red = cancelled. Rooms are not shown (optional, later). */
window.TT = (function(){
  const DC = ['Mo','Tu','We','Th','Fr','Sa','Su'], DN = {Mo:'Mon',Tu:'Tue',We:'Wed',Th:'Thu',Fr:'Fri',Sa:'Sat',Su:'Sun'}, DL = {Mo:'Monday',Tu:'Tuesday',We:'Wednesday',Th:'Thursday',Fr:'Friday',Sa:'Saturday',Su:'Sunday'};
  const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const S = () => window.SCHED, nk = v => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const today = () => (window.HD && HD.today) ? HD.today() : new Date(Date.now() + (globalThis.LHQ_TZ_MS || 7200000)).toISOString().slice(0, 10);
  const monOf = d => S().addDays(d, -((S().parse(d).getDay() + 6) % 7));
  const dcOf = d => S().dayCode(d);
  const dl = d => d ? `${DN[dcOf(d)]} ${+d.slice(8)} ${MON[+d.slice(5, 7) - 1]}` : '';
  const dshort = d => d ? `${+d.slice(8)} ${MON[+d.slice(5, 7) - 1]}` : '';
  const mins = t => S().mins(t), hm = n => S().hhmm(n);
  const toast = m => (window.toast || (() => {}))(m);
  const rerender = () => { if(typeof render === 'function') render(); };
  const store = () => HD.store;
  const setting = () => Object.assign({parents: true, pause: true, tnames: false, who: 'admin', note: 'Tentative · times can change; you\'ll be told in the app'}, ((store().get('lhq_settings', {}) || {}).tt) || {});
  const may = () => window.HD && (HD.isDir() || (setting().who !== 'dir' && HD.can('tutors')));

  /* ---------- the data ---------- */
  const cardsAll = () => HD.load().filter(d => d && d.type === 'card' && !d.del);
  const ttAll = () => store().get('lhq_tt', {}) || {};
  const DK = 'lhq_ttdraft';
  const draftOf = key => Object.assign({items: [], brk: null}, ((store().get(DK, {}) || {})[key]) || {});
  const setDraft = (key, d) => { const A = Object.assign({}, store().get(DK, {}) || {}); if(d && (d.items.length || d.brk)) A[key] = d; else delete A[key]; store().set(DK, A); };
  const stuOf = key => (HD.students() || []).find(x => x.key === key);
  /* the student's cards with the draft's "from now on" changes applied (the same way the server applies them) */
  function previewCards(name, items){
    const C = cardsAll().map(c => nk(c.student) === nk(name) ? JSON.parse(JSON.stringify(c)) : c);
    (items || []).filter(x => x.kind === 'pattern').forEach(p => {
      const c = C.filter(c => nk(c.student) === nk(name) && c.periodEnd >= p.from && (c.subjects || []).some(y => nk(y.name) === nk(p.sub))).sort((a, b) => a.periodStart.localeCompare(b.periodStart))[0]; if(!c) return;
      const x = c.subjects.find(y => nk(y.name) === nk(p.sub)), cur = S().pat(x, p.from), v = {days: p.days, times: p.times, tutor: p.tutor != null ? p.tutor : (cur.tutor || x.tutor || '')};
      if(p.from <= c.periodStart){ x.days = v.days; x.times = v.times; x.tutor = v.tutor; x.chg = (x.chg || []).filter(q => q.from > p.from); }
      else x.chg = (x.chg || []).filter(q => q.from !== p.from).concat([Object.assign({from: p.from}, v)]);
    });
    return C;
  }
  function overlay(key, items){
    const E = Object.assign({}, ttAll().e || {});
    (items || []).filter(x => ['cancel','move','tutor','add'].includes(x.kind)).forEach((x, i) => { E['draft' + i] = Object.assign({}, x, {k: key + '|' + nk(x.sub), stName: x.stName, draft: 1}); });
    return {e: E};
  }
  const subjectsOf = name => { const t = today(); const L = new Map();
    cardsAll().filter(c => nk(c.student) === nk(name) && c.periodEnd >= S().addDays(t, -14)).forEach(c => (c.subjects || []).forEach(x => { if(x.name) L.set(nk(x.name), {sub: x.name, x, card: c}); })); return [...L.values()]; };
  function tutorList(){ const L = new Set(); cardsAll().forEach(c => (c.subjects || []).forEach(x => { if(x.tutor) L.add(x.tutor); }));
    (HD.people() || []).filter(p => (p.role === 'tutor' || p.tutor) && p.active !== false).forEach(p => L.add(p.name));
    String(((store().get('lhq_settings', {}) || {}).tutors) || '').split('\n').map(x => x.trim()).filter(Boolean).forEach(x => L.add(x)); return [...L].sort(); }

  /* ---------- a week as rows and days ----------
     ses: [{date|d, s, e, sub, tutor, cx, was, add, mk, ch}] ; brk: [{days, s, e, label}] ; pats: changes from now on [{sub, from}] */
  function model(ses, brk, mon, o = {}){
    const L = ses.map(x => Object.assign({}, x, {date: x.date || x.d}));
    const shown = new Set(L.map(x => dcOf(x.date)).concat((o.usualDays || [])));
    const days = DC.filter(d => shown.has(d)).map(dc => ({dc, d: S().addDays(mon, DC.indexOf(dc))}));
    const B = (brk || []).filter(b => b.days.some(d => shown.has(d)));
    const keyR = (s, e2) => s + '|' + e2, rows = new Map();
    L.forEach(x => { if(x.s) rows.set(keyR(x.s, x.e), {s: x.s, e: x.e}); });
    B.forEach(b => rows.set(keyR(b.s, b.e), {s: b.s, e: b.e, brk: b}));
    const R = [...rows.values()].sort((p, q) => (mins(p.s) - mins(q.s)) || (mins(p.e) - mins(q.e)));
    L.forEach(x => { x.cls = x.cx ? 'cx' : (x.add || x.mk) ? 'ad' : (x.was || (x.ch || []).some(k => k === 'tutor' || k === 'move') || (o.pats || []).some(p => nk(p.sub) === nk(x.sub) && p.from <= x.date && p.from >= S().addDays(mon, -13))) ? 'ch' : '';
      x.note = x.cx ? 'Cancelled' : x.mk ? 'Make-up' : x.add ? 'Added' : x.was ? (x.was.date && x.was.date !== x.date ? 'Moved from ' + DN[dcOf(x.was.date)] : 'Moved from ' + x.was.s) : (x.ch || []).includes('tutor') ? 'Tutor changed' : ((o.pats || []).find(p => nk(p.sub) === nk(x.sub) && p.from <= x.date && p.from >= S().addDays(mon, -13)) ? 'From ' + dshort((o.pats || []).find(p => nk(p.sub) === nk(x.sub) && p.from <= x.date).from) : ''); });
    return {mon, days, rows: R, ses: L, brk: B, at: (d, s, e2) => L.filter(x => x.date === d && x.s === s && (e2 == null || x.e === e2)), usual: !!o.usual};
  }
  const addrF = n => n;   // staff see names as written; families get "Mr Goliati" from the server

  /* the grid (computer) and the day tabs (phone) */
  function gridHTML(M, o = {}){
    if(!M.days.length) return `<p class="empty">No sessions ${M.usual ? 'in the usual week' : 'this week'}.</p>`;
    const name = o.name || addrF, cell = x => `<button type="button" class="tt-c ${x.cls}${x.draft ? ' dr' : ''}" ${o.edit ? `data-ttses="${e(x.date)}|${e(x.s)}|${e(x.sub)}"` : 'tabindex="-1"'}><b>${e(x.sub)}</b>${o.tutors !== false && x.tutor ? `<small>${e(name(x.tutor))}</small>` : ''}${x.note && !M.usual ? `<em>${e(x.note)}</em>` : ''}</button>`;
    const head = `<div></div>` + M.days.map(D => `<div class="tt-h">${M.usual ? DN[D.dc] : `${DN[D.dc]} <small>${+D.d.slice(8)}</small>`}</div>`).join('');
    const body = M.rows.map(r => {
      if(r.brk && !M.days.some(D => M.at(D.d, r.s, r.e).length)) return `<div class="tt-tm">${e(r.s)}–${e(r.e)}</div><div class="tt-c br" style="grid-column:span ${M.days.length}">${e(r.brk.label)}</div>`;
      return `<div class="tt-tm">${e(r.s)}–${e(r.e)}</div>` + M.days.map(D => { const X = M.at(D.d, r.s, r.e); if(X.length) return `<div class="tt-st">${X.map(cell).join('')}</div>`;
        const b = M.brk.find(b => b.s === r.s && b.e === r.e && b.days.includes(D.dc)); return b ? `<div class="tt-c br">${e(b.label)}</div>` : '<div></div>'; }).join('');
    }).join('');
    const tabs = M.days.map((D, i) => { const chg = M.ses.some(x => x.date === D.d && x.cls); return `<button type="button" class="${i === (o.dayI || 0) ? 'on ' : ''}${chg && !M.usual ? 'chd' : ''}" data-ttday="${i}">${DN[D.dc]}${M.usual ? '' : `<small>${+D.d.slice(8)}</small>`}</button>`; }).join('');
    const dayList = D => M.rows.map(r => { const X = M.at(D.d, r.s, r.e); if(X.length) return X.map(x => `<button type="button" class="tt-c tt-l ${x.cls}${x.draft ? ' dr' : ''}" ${o.edit ? `data-ttses="${e(x.date)}|${e(x.s)}|${e(x.sub)}"` : 'tabindex="-1"'}><span class="tt-lt">${e(x.s)}–${e(x.e)}</span><span><b>${e(x.sub)}</b>${o.tutors !== false && x.tutor ? `<small>${e(name(x.tutor))}</small>` : ''}${x.note && !M.usual ? `<em>${e(x.note)}</em>` : ''}</span></button>`).join('');
      const b = M.brk.find(b => b.s === r.s && b.e === r.e && b.days.includes(D.dc)); return b ? `<div class="tt-c br">${e(b.label)} · ${e(r.s)}–${e(r.e)}</div>` : ''; }).join('') || '<p class="empty" style="margin:0">Nothing this day.</p>';
    return `<div class="tt-wide"><div class="tt-g" style="grid-template-columns:78px repeat(${M.days.length},minmax(${M.days.length > 5 ? 96 : 112}px,1fr))">${head}${body}</div></div>
      <div class="tt-phone">${M.days.length <= 2 ? `<div class="tt-g" style="grid-template-columns:70px repeat(${M.days.length},minmax(0,1fr))">${head}${body}</div>` : `<div class="tt-tabs">${tabs}</div>${M.days.map((D, i) => `<div class="tt-dl" data-ttdl="${i}"${i === (o.dayI || 0) ? '' : ' hidden'}>${dayList(D)}</div>`).join('')}`}</div>
      ${M.usual ? '' : `<div class="tt-key"><span><i style="background:var(--gold,#f4b223)"></i>Moved or changed</span><span><i style="background:var(--ok)"></i>Added or make-up</span><span><i style="background:var(--rd)"></i>Cancelled</span><span><i style="background:var(--brand)"></i>As usual</span></div>`}`;
  }
  const clsOfKind = k => k === 'cancel' ? 'cx' : (k === 'add') ? 'ad' : 'ch';
  function changesHTML(L, o = {}){
    if(!L.length) return '';
    return `<div class="h2">${e(o.title || 'Changes this week')} <em>${L.length}</em></div><div class="card"><ul class="tt-chg">${L.map(x => `<li class="${x.cls || clsOfKind(x.kind)}${x.draft ? ' dr' : ''}">${e(x.text)}${x.draft ? ' <span class="tt-dtag">Draft</span>' : ''}<small>${[x.why, x.by, x.at ? dshort(new Date(x.at + (globalThis.LHQ_TZ_MS || 7200000)).toISOString().slice(0, 10)) : ''].filter(Boolean).map(e).join(' · ')}</small></li>`).join('')}</ul></div>`;
  }

  /* ---------- LHQ's page: Students › a student › Timetable ---------- */
  const ST = {key: '', week: 'this', edit: false, dayI: 0};
  function weekMon(){ const m = monOf(today()); return ST.week === 'next' ? S().addDays(m, 7) : ST.week === 'n2' ? S().addDays(m, 14) : /^\d{4}-\d{2}-\d{2}$/.test(ST.week) ? monOf(ST.week) : m; }
  function staffModel(s, o = {}){
    const D = draftOf(s.key), items = o.noDraft ? [] : D.items, C = previewCards(s.name, items), mon = ST.week === 'usual' || o.usual ? monOf(today()) : weekMon(), sun = S().addDays(mon, 6);
    const usualSes = S().sessions(C, mon, sun, {student: s.name, tt: {e: {}}});
    const ses = (ST.week === 'usual' || o.usual) ? usualSes : S().sessions(C, mon, sun, {student: s.name, cancelled: true, tt: overlay(s.key, items)});
    ses.forEach(x => { if((x.tt || []).some(c => c.draft)) x.draft = 1; x.ch = (x.tt || []).map(c => c.kind); });
    const T = ttAll(), pub = Object.values(T.e || {}).filter(x => x && !x.x && String(x.k || '').split('|')[0] === s.key);
    const pats = pub.filter(x => x.kind === 'pattern').map(x => ({sub: x.sub, from: x.from})).concat(items.filter(x => x.kind === 'pattern').map(x => ({sub: x.sub, from: x.from, draft: 1})));
    items.filter(x => x.kind === 'pattern').forEach(p => ses.forEach(x => { if(nk(x.sub) === nk(p.sub) && x.date >= p.from) x.draft = 1; }));
    const cardB = (cardsAll().filter(c => nk(c.student) === nk(s.name) && (c.brk || []).length && c.periodStart <= S().addDays(mon, 6)).sort((a, b) => b.periodStart.localeCompare(a.periodStart))[0] || {}).brk;   // breaks from the quote, until LHQ changes them here
    const brk = D.brk && !o.noDraft ? D.brk : ((T.brk || {})[s.key] || cardB || []);
    const M = model(ses, brk, mon, {usual: ST.week === 'usual' || o.usual, pats, usualDays: usualSes.map(x => x.day)});
    const inWeek = x => { const d = x.kind === 'pattern' ? x.from : x.kind === 'move' && x.to ? (x.to.d >= mon && x.to.d <= sun ? x.to.d : x.d) : x.d; return x.kind === 'pattern' ? (d <= sun && d >= S().addDays(mon, -13)) : d >= mon && d <= sun; };
    const chg = pub.filter(x => !x.quiet).filter(inWeek).sort((a, b) => (b.at || 0) - (a.at || 0)).concat(items.filter(x => !x.quiet).filter(inWeek).map(x => Object.assign({draft: 1}, x)));
    return {M, chg, items, D};
  }
  function page(key){
    const s = stuOf(key); if(!s) return '<p class="empty">Not found.</p>';
    if(ST.key !== key){ ST.key = key; ST.week = 'this'; ST.edit = false; ST.dayI = 0; }
    const {M, chg, items, D} = staffModel(s), v = (ttAll().v || {})[key], n = (items.length + (D.brk ? 1 : 0));
    const ed = ST.edit && may();
    const sel = `<select class="in tt-wk" id="ttWeek" aria-label="Which week">${[['this','This week · ' + dshort(monOf(today())) + ' – ' + dshort(S().addDays(monOf(today()), 6))],['next','Next week · ' + dshort(S().addDays(monOf(today()), 7))],['n2','In 2 weeks · ' + dshort(S().addDays(monOf(today()), 14))],['usual','The usual week']].map(([k, l]) => `<option value="${k}"${ST.week === k ? ' selected' : ''}>${l}</option>`).join('')}${/^\d{4}/.test(ST.week) ? `<option value="${ST.week}" selected>Week of ${dshort(monOf(ST.week))}</option>` : ''}<option value="pick">Pick a week…</option></select>`;
    return `<div class="tt-top"><div><span class="tt-stamp">Tentative · ${v ? `version ${v.n} · published ${dshort(new Date(v.at + (globalThis.LHQ_TZ_MS || 7200000)).toISOString().slice(0, 10))}` : 'not published yet'}</span>${ed ? ` <span class="tt-stamp ed">Editing · version ${(v ? v.n : 0) + 1} draft</span>` : ''}</div>
      <div class="tt-acts">${sel}<button class="btn sm" data-ttdl>Download</button>${v ? '<button class="btn sm" data-tthist>History</button>' : ''}${may() ? `<button class="btn sm ${ed ? '' : 'n'}" data-ttedit>${ed ? 'Done' : 'Edit'}</button>` : ''}</div></div>
      ${ed ? `<div class="tt-edbar"><button class="btn sm" data-tttimes>Times and breaks</button><button class="btn sm" data-ttadd>+ Add a session</button><span class="note" style="margin:0">Tap a session to move, swap, edit or cancel it.</span></div>` : ''}
      <div class="card pad tt-card">${gridHTML(M, {edit: ed, dayI: ST.dayI})}</div>
      ${changesHTML(chg)}
      ${n ? `<div class="tt-pub"><span class="t"><b>${n} change${n === 1 ? '' : 's'} not published</b>Nobody is told until you publish</span><button class="btn sm" data-ttdiscard>Discard</button><button class="btn n sm" data-ttpub>Publish</button></div>` : ''}
      <p class="note">The card says what was agreed (subjects, sessions, price); the timetable says when. ${ed ? '' : 'Edit to change it.'}</p>`;
  }

  /* ---------- clash check for a slot ---------- */
  function clashes(s, d, a, b, tutor, skip){
    const out = [], C = previewCards(s.name, draftOf(s.key).items), ov = overlay(s.key, draftOf(s.key).items), A = mins(a), B = mins(b);
    if(A == null || B == null || B <= A) return ['Check the times'];
    const H = Object.assign({}, S().OPEN, ((store().get('lhq_settings', {}) || {}).openHours) || {})[dcOf(d)];
    if(!H || !H[0]) out.push(`LHQ is closed on ${DL[dcOf(d)]}s`); else if(A < mins(H[0]) || B > mins(H[1])) out.push(`Outside opening hours (${H[0]}–${H[1]})`);
    const same = x => skip && skip.some(y => y.date === x.date && y.s === x.s && nk(y.sub) === nk(x.sub));
    if(tutor) S().sessions(C, d, d, {tutor, tt: ov}).filter(x => !same(x) && S().overlap(A, B, x.a, x.b)).forEach(x => out.push(`${tutor} teaches ${x.student} (${x.sub}) ${x.s}–${x.e}`));
    S().sessions(C, d, d, {student: s.name, tt: ov}).filter(x => !same(x) && S().overlap(A, B, x.a, x.b) && nk(x.tutor) !== nk(tutor)).forEach(x => out.push(`${s.name.split(' ')[0]} has ${x.sub} ${x.s}–${x.e}`));
    if(tutor) S().unavailable(store().get('lhq_avail', {}) || {}, tutor, dcOf(d), A, B).forEach(u => out.push(`${tutor} isn't available ${u.s}–${u.e}${u.note ? ' (' + u.note + ')' : ''}`));
    return [...new Set(out)];
  }
  const checkHTML = L => L.length ? `<div class="tt-warn"><b>${e(L[0])}</b>${L.slice(1).map(e).join('<br>')}<small>You can still add it: it stays red on the calendars until it's sorted.</small></div>` : '<div class="tt-ok">✓ Free for both · within opening hours</div>';

  /* ---------- the change sheet ---------- */
  let CX = null;
  const LENS = [30, 40, 45, 50, 60, 75, 90, 120];
  const lenSel = (id, cur) => `<select class="in" id="${id}">${[...new Set(LENS.concat(cur ? [cur] : []))].sort((a, b) => a - b).map(n => `<option value="${n}"${n === cur ? ' selected' : ''}>${n} min</option>`).join('')}</select>`;
  function openChange(d, s0, sub, pre){
    const s = stuOf(ST.key), {M} = staffModel(s), x = M.ses.find(y => y.date === d && y.s === s0 && nk(y.sub) === nk(sub)); if(!x) return false;
    CX = Object.assign({s, x, mode: x.cx ? 'cancel' : 'move', scope: 'week', mk: 'yes'}, pre || {}); drawChange(); return true;
  }
  /* a tutor asked to move a session (Home › Move a session?): approve publishes their suggestion; change opens it here */
  const askKey = a => String(a.k || '').split('|')[0];
  function askCX(a){ const key = askKey(a), s = stuOf(key); if(!s) return null; ST.key = key; ST.week = monOf(a.d);
    const {M} = staffModel(s), x = M.ses.find(y => y.date === a.d && (!a.s || y.s === a.s) && nk(y.sub) === nk(a.sub)); if(!x) return null;
    return {s, x, mode: 'move', scope: a.scope === 'from' ? 'from' : 'week', mk: 'yes', toD: (a.to || {}).d || a.d, toS: (a.to || {}).s || x.s, from: a.d, why: a.why || ''}; }
  async function approveAsk(a){ const c = askCX(a); if(!c) throw new Error('That session isn\'t on the timetable any more.');
    CX = c; const L = build(); if(typeof L === 'string') throw new Error(L);
    await hub.api('tt', {method: 'POST', body: JSON.stringify({action: 'publish', st: c.s.key, name: c.s.name, items: L.map(it => Object.assign(it, {stName: c.s.name}))})});
    return L; }
  function changeAsk(a){ const c = askCX(a); if(!c){ toast('That session isn\'t on the timetable any more.'); return; } ST.edit = true; ST.dayI = 0; ST.ask = a.id; const go = '#student/' + c.s.key + '/tt';
    if(location.hash !== go) location.hash = go; setTimeout(() => { if(openChange(c.x.date, c.x.s, c.x.sub, {mode: 'move', scope: c.scope, toD: c.toD, toS: c.toS, from: c.from, why: c.why})) {} }, 350); }
  function drawChange(){
    const {s, x} = CX, len = mins(x.e) - mins(x.s), others = staffModel(s).M.ses.filter(y => !y.cx && !(y.date === x.date && y.s === x.s && y.sub === x.sub));
    const pills = (id, L, cur) => `<div class="seg tt-seg" data-ttpill="${id}">${L.map(([k, l]) => `<button type="button" class="${cur === k ? 'on' : ''}" data-v="${k}">${l}</button>`).join('')}</div>`;
    let body = '';
    if(CX.mode === 'move') body = `<div class="r2"><label class="f"><span>To</span><input class="in" type="date" id="tcD" value="${e(CX.toD || x.date)}"></label><label class="f"><span>Starts</span><input class="in" type="time" id="tcS" value="${e(CX.toS || x.s)}"></label></div><p class="note" style="margin:-4px 0 8px">${len} min, as now</p>`;
    if(CX.mode === 'swap') body = `<label class="f"><span>Swap with</span><select class="in" id="tcW">${others.map((y, i) => `<option value="${i}"${CX.w === i ? ' selected' : ''}>${e(y.sub)} · ${dl(y.date)} ${e(y.s)} · ${e(y.tutor || '')}</option>`).join('')}</select></label>${others.length ? '' : '<p class="note">No other session this week.</p>'}`;
    if(CX.mode === 'edit') body = `<label class="f"><span>Tutor</span><select class="in" id="tcT">${tutorList().map(t => `<option${nk(t) === nk(CX.tu || x.tutor) ? ' selected' : ''}>${e(t)}</option>`).join('')}</select></label><div class="r2"><label class="f"><span>Starts</span><input class="in" type="time" id="tcS" value="${e(CX.toS || x.s)}"></label><label class="f"><span>Length</span>${lenSel('tcL', CX.len || len)}</label></div>`;
    if(CX.mode === 'cancel') body = `<label class="f"><span>Make it up?</span></label>${pills('mk', [['yes','Yes'],['no','No'],['later','Decide later']], CX.mk)}${CX.mk === 'yes' ? `<div class="r2" style="margin-top:8px"><label class="f"><span>On</span><input class="in" type="date" id="tcD" value="${e(CX.toD || x.date)}"></label><label class="f"><span>Starts</span><input class="in" type="time" id="tcS" value="${e(CX.toS || '')}"></label></div>` : ''}`;
    const scope = CX.mode === 'cancel' ? '' : `<label class="f"><span>How far</span></label><div class="tt-reach"><button type="button" class="${CX.scope === 'week' ? 'on' : ''}" data-ttscope="week"><b>This week only</b><small>${dl(x.date)}</small></button><button type="button" class="${CX.scope === 'from' ? 'on' : ''}" data-ttscope="from"><b>From now on</b><small>from <input type="date" id="tcF" value="${e(CX.from || x.date)}" aria-label="From"></small></button></div>`;
    openSheet(`<div class="hx"><h3>${e(x.sub)} · ${dl(x.date)} ${e(x.s)}</h3><button class="ib" data-close>✕</button></div><p class="sp">${e(x.tutor || 'No tutor')} · ${len} min${x.cx ? ' · cancelled' : ''}</p>
      ${pills('mode', [['move','Move'],['swap','Swap'],['edit','Edit'],['cancel','Cancel']], CX.mode)}<div style="height:10px"></div>${body}${scope}
      <label class="f" style="margin-top:8px"><span>Why <small>(they see this)</small></span><input class="in" id="tcY" value="${e(CX.why || '')}" placeholder="e.g. Mr Banda is off sick"></label>
      <div id="tcChk"></div><button class="btn n full" id="tcGo" style="margin-top:10px">Add to draft</button><p class="note" style="margin-top:8px">Nobody is told yet. Make more changes, then publish them together.</p>`);
    const sh = document.getElementById('sheet');
    sh.querySelectorAll('[data-ttpill] button').forEach(b => b.onclick = () => { read(); const k = b.parentElement.dataset.ttpill; if(k === 'mode') CX.mode = b.dataset.v; else CX.mk = b.dataset.v; drawChange(); });
    sh.querySelectorAll('[data-ttscope]').forEach(b => b.onclick = ev => { if(ev.target.tagName === 'INPUT'){ CX.scope = b.dataset.ttscope; sh.querySelectorAll('[data-ttscope]').forEach(x => x.classList.toggle('on', x === b)); return; } read(); CX.scope = b.dataset.ttscope; drawChange(); });
    sh.querySelectorAll('input,select').forEach(i => i.addEventListener('change', () => { read(); chk(); }));
    sh.querySelector('#tcGo').onclick = () => { read(); const L = build(); if(typeof L === 'string'){ toast(L); return; } const D = draftOf(s.key), g = 'g' + Date.now().toString(36);
      L.forEach(it => { it.gid = g; it.stName = s.name; }); D.items = D.items.concat(L); setDraft(s.key, D); closeSheet(); rerender(); toast('Added to the draft'); };
    chk();
  }
  function read(){ const v = id => { const el = document.getElementById(id); return el ? el.value : undefined; };
    if(v('tcD') !== undefined) CX.toD = v('tcD'); if(v('tcS') !== undefined) CX.toS = v('tcS'); if(v('tcT') !== undefined) CX.tu = v('tcT'); if(v('tcL') !== undefined) CX.len = +v('tcL');
    if(v('tcW') !== undefined) CX.w = +v('tcW'); if(v('tcF') !== undefined) CX.from = v('tcF'); if(v('tcY') !== undefined) CX.why = v('tcY'); }
  function target(){ const {x} = CX, len = mins(x.e) - mins(x.s);
    if(CX.mode === 'move') return {d: CX.toD || x.date, s: CX.toS || x.s, e: hm(mins(CX.toS || x.s) + len), tutor: x.tutor};
    if(CX.mode === 'edit') return {d: x.date, s: CX.toS || x.s, e: hm(mins(CX.toS || x.s) + (CX.len || len)), tutor: CX.tu || x.tutor};
    if(CX.mode === 'cancel' && CX.mk === 'yes' && CX.toS) return {d: CX.toD || x.date, s: CX.toS, e: hm(mins(CX.toS) + len), tutor: x.tutor};
    return null; }
  function chk(){ const el = document.getElementById('tcChk'); if(!el) return; const t = target();
    if(CX.mode === 'swap'){ const o = staffModel(CX.s).M.ses.filter(y => !y.cx && !(y.date === CX.x.date && y.s === CX.x.s && y.sub === CX.x.sub))[CX.w || 0];
      const l1 = mins(CX.x.e) - mins(CX.x.s), l2 = o ? mins(o.e) - mins(o.s) : l1; el.innerHTML = o ? (l1 === l2 ? '<div class="tt-ok">✓ Same length · they trade places</div>' : `<div class="tt-amb"><b>Lengths differ</b>${e(CX.x.sub)} is ${l1} min and ${e(o.sub)} ${l2} min: each keeps its own length from the other's start.</div>`) : ''; return; }
    el.innerHTML = t ? checkHTML(clashes(CX.s, t.d, t.s, t.e, t.tutor, [CX.x])) : ''; }
  function build(){
    const {x} = CX, why = (CX.why || '').trim(), len = mins(x.e) - mins(x.s), sub = x.sub, tu = x.tutor || '', week = CX.scope === 'week';
    const line = subjectsOf(CX.s.name).find(y => nk(y.sub) === nk(sub)), from = CX.from || x.date;
    const patOf = () => { const C = previewCards(CX.s.name, draftOf(CX.s.key).items), c = C.find(c => c.id === (line && line.card.id)) || C.find(c => nk(c.student) === nk(CX.s.name) && (c.subjects || []).some(y => nk(y.name) === nk(sub)));
      const xx = c && c.subjects.find(y => nk(y.name) === nk(sub)); if(!xx) return null; const P = S().pat(xx, from); const times = {}; (P.days || []).forEach(d => { times[d] = S().timesOf(P, d); }); return {days: (P.days || []).slice(), times, tutor: P.tutor || xx.tutor || ''}; };
    if(CX.mode === 'move'){ const t = target(); if(!t.s) return 'Choose a time.';
      if(week) return [{kind: 'move', sub, d: x.date, s: x.s, tutor: tu, to: {d: t.d, s: t.s, e: t.e}, why, tutors: [tu], text: `${sub} moved ${dl(x.date)} ${x.s} → ${dl(t.d)} ${t.s}–${t.e} · this week only`}];
      const P = patOf(); if(!P) return 'That subject isn\'t on a card.'; const od = dcOf(x.date), nd = dcOf(t.d);
      P.days = P.days.filter(d => d !== od).concat(P.days.includes(nd) && nd !== od ? [] : [nd]); delete P.times[od]; P.times[nd] = {s: t.s, e: t.e};
      return [{kind: 'pattern', sub, from, days: P.days, times: P.times, tutor: null, why, tutors: [tu], text: `${sub} moves to ${DN[nd]} ${t.s}–${t.e} (was ${DN[od]} ${x.s}) · from ${dl(from)}`}]; }
    if(CX.mode === 'swap'){ const o = staffModel(CX.s).M.ses.filter(y => !y.cx && !(y.date === x.date && y.s === x.s && y.sub === x.sub))[CX.w || 0]; if(!o) return 'Choose a session to swap with.';
      const l2 = mins(o.e) - mins(o.s), a = {d: o.date, s: o.s, e: hm(mins(o.s) + len)}, b = {d: x.date, s: x.s, e: hm(mins(x.s) + l2)};
      if(week) return [{kind: 'move', sub, d: x.date, s: x.s, tutor: tu, to: a, why, tutors: [tu, o.tutor], text: `${sub} ⇄ ${o.sub}: ${sub} ${dl(a.d)} ${a.s}, ${o.sub} ${dl(b.d)} ${b.s} · this week only`},
        {kind: 'move', sub: o.sub, d: o.date, s: o.s, tutor: o.tutor || '', to: b, why, tutors: [], text: `${o.sub} moved to ${dl(b.d)} ${b.s}–${b.e} (swap)`, quiet: 1}];
      const P1 = patOf(); CX.x = o; const P2 = patOf(); CX.x = x; if(!P1 || !P2) return 'Both subjects need a card.';
      const d1 = dcOf(x.date), d2 = dcOf(o.date);
      P1.days = P1.days.filter(d => d !== d1).concat([d2]); delete P1.times[d1]; P1.times[d2] = {s: a.s, e: a.e};
      P2.days = P2.days.filter(d => d !== d2).concat([d1]); delete P2.times[d2]; P2.times[d1] = {s: b.s, e: b.e};
      if(sub === o.sub) return 'Those are the same subject.';
      return [{kind: 'pattern', sub, from, days: [...new Set(P1.days)], times: P1.times, tutor: null, why, tutors: [tu, o.tutor], text: `${sub} ⇄ ${o.sub}: ${sub} ${DN[d2]} ${a.s}, ${o.sub} ${DN[d1]} ${b.s} · from ${dl(from)}`},
        {kind: 'pattern', sub: o.sub, from, days: [...new Set(P2.days)], times: P2.times, tutor: null, why, tutors: [], text: `${o.sub} moves to ${DN[d1]} ${b.s} (swap) · from ${dl(from)}`, quiet: 1}]; }
    if(CX.mode === 'edit'){ const t = target(), out = [], newT = CX.tu || tu, timeCh = t.s !== x.s || t.e !== x.e;
      if(!timeCh && nk(newT) === nk(tu)) return 'Nothing changed.';
      if(week){ if(nk(newT) !== nk(tu)) out.push({kind: 'tutor', sub, d: x.date, s: x.s, tutor: newT, why, tutors: [tu, newT], text: `${sub} ${dl(x.date)} with ${newT} (was ${tu}) · this week only`});
        if(timeCh) out.push({kind: 'move', sub, d: x.date, s: x.s, tutor: newT, to: {d: x.date, s: t.s, e: t.e}, why, tutors: [newT], text: `${sub} ${dl(x.date)} now ${t.s}–${t.e} (was ${x.s}–${x.e}) · this week only`}); return out; }
      const P = patOf(); if(!P) return 'That subject isn\'t on a card.'; const dc = dcOf(x.date); if(timeCh) P.times[dc] = {s: t.s, e: t.e};
      return [{kind: 'pattern', sub, from, days: P.days, times: P.times, tutor: nk(newT) !== nk(tu) ? newT : null, why, tutors: [tu, newT], text: `${sub}${nk(newT) !== nk(tu) ? ` now with ${newT} (was ${tu})` : ''}${timeCh ? ` ${DN[dc]} ${t.s}–${t.e} (was ${x.s}–${x.e})` : ''} · from ${dl(from)}`}]; }
    if(CX.mode === 'cancel'){ const out = [{kind: 'cancel', sub, d: x.date, s: x.s, tutor: tu, why, tutors: [tu], text: `${sub} ${dl(x.date)} ${x.s} cancelled${CX.mk === 'yes' && CX.toS ? ` · made up ${dl(CX.toD || x.date)} ${CX.toS}` : CX.mk === 'later' ? ' · make-up to be booked' : ''}`}];
      if(CX.mk === 'yes'){ const t = target(); if(!t) return 'Choose when the make-up is.'; out.push({kind: 'add', mk: 1, sub, d: t.d, s: t.s, e: t.e, tutor: tu, why, tutors: [], quiet: 1, text: `${sub} make-up ${dl(t.d)} ${t.s}–${t.e}`}); }
      return out; }
    return 'Choose what to do.';
  }

  /* ---------- add a session ---------- */
  function openAdd(){
    const s = stuOf(ST.key), L = subjectsOf(s.name); if(!L.length){ toast('No tuition card yet: make one first.'); return; }
    const F = {sub: L[0].sub, scope: 'week'}; const draw = () => { const ln = L.find(y => y.sub === F.sub) || L[0];
      openSheet(`<div class="hx"><h3>Add a session</h3><button class="ib" data-close>✕</button></div><p class="sp">${e(s.name)}</p>
        <label class="f"><span>Subject</span><select class="in" id="taSub">${L.map(y => `<option${y.sub === F.sub ? ' selected' : ''}>${e(y.sub)}</option>`).join('')}</select></label>
        <label class="f"><span>Tutor</span><select class="in" id="taT">${tutorList().map(t => `<option${nk(t) === nk(F.tu || ln.x.tutor) ? ' selected' : ''}>${e(t)}</option>`).join('')}</select></label>
        <div class="r2"><label class="f"><span>On</span><input class="in" type="date" id="taD" value="${e(F.d || today())}"></label><label class="f"><span>Starts</span><input class="in" type="time" id="taS" value="${e(F.s || '')}"></label></div>
        <label class="f"><span>Length</span>${lenSel('taL', F.len || 45)}</label>
        <label class="f"><span>How far</span></label><div class="tt-reach"><button type="button" class="${F.scope === 'week' ? 'on' : ''}" data-tascope="week"><b>Just this once</b><small>a one-off session</small></button><button type="button" class="${F.scope === 'from' ? 'on' : ''}" data-tascope="from"><b>Every week from then</b><small>adds the day to the card</small></button></div>
        <label class="f" style="margin-top:8px"><span>Why <small>(they see this)</small></span><input class="in" id="taY" value="${e(F.why || '')}"></label><div id="taChk"></div>
        <button class="btn n full" id="taGo" style="margin-top:10px">Add to draft</button>`);
      const sh = document.getElementById('sheet'), rd = () => { F.sub = sh.querySelector('#taSub').value; F.tu = sh.querySelector('#taT').value; F.d = sh.querySelector('#taD').value; F.s = sh.querySelector('#taS').value; F.len = +sh.querySelector('#taL').value; F.why = sh.querySelector('#taY').value; };
      const ck = () => { rd(); const el = sh.querySelector('#taChk'); el.innerHTML = F.s && F.d ? checkHTML(clashes(s, F.d, F.s, hm(mins(F.s) + F.len), F.tu, [])) : ''; };
      sh.querySelectorAll('input,select').forEach(i => i.addEventListener('change', () => { if(i.id === 'taSub'){ rd(); F.tu = ''; draw(); } else ck(); }));
      sh.querySelectorAll('[data-tascope]').forEach(b => b.onclick = () => { rd(); F.scope = b.dataset.tascope; draw(); });
      sh.querySelector('#taGo').onclick = () => { rd(); if(!F.d || !F.s) return toast('Choose the day and the time.'); const en = hm(mins(F.s) + F.len), D = draftOf(s.key), g = 'g' + Date.now().toString(36);
        let it; if(F.scope === 'week') it = {kind: 'add', sub: F.sub, d: F.d, s: F.s, e: en, tutor: F.tu, why: F.why, tutors: [F.tu], text: `${F.sub} added ${dl(F.d)} ${F.s}–${en}${F.tu ? ' with ' + F.tu : ''}`};
        else { const C = previewCards(s.name, D.items), c = C.find(c => nk(c.student) === nk(s.name) && c.periodEnd >= F.d && (c.subjects || []).some(y => nk(y.name) === nk(F.sub))); const xx = c && c.subjects.find(y => nk(y.name) === nk(F.sub)); if(!xx) return toast('No card covers that date.');
          const P = S().pat(xx, F.d), times = {}; (P.days || []).forEach(d => { times[d] = S().timesOf(P, d); }); const dc = dcOf(F.d); times[dc] = {s: F.s, e: en};
          it = {kind: 'pattern', sub: F.sub, from: F.d, days: [...new Set((P.days || []).concat([dc]))], times, tutor: null, why: F.why, tutors: [P.tutor || xx.tutor], text: `${F.sub} also ${DL[dcOf(F.d)]}s ${F.s}–${en} · from ${dl(F.d)}`}; }
        it.gid = g; it.stName = s.name; D.items = D.items.concat([it]); setDraft(s.key, D); closeSheet(); rerender(); toast('Added to the draft'); };
      ck(); };
    draw();
  }

  /* ---------- times and breaks: one day's slots, in order; change a time or length and what follows moves too ---------- */
  let TX = null;
  function openTimes(){
    const s = stuOf(ST.key), mon = monOf(today()), {M} = (() => { const w = ST.week; ST.week = 'usual'; const r = staffModel(s); ST.week = w; return r; })();
    if(!M.days.length){ toast('No usual week yet.'); return; }
    TX = {s, days: M.days.map(D => D.dc), day: 'all', follow: true, scope: 'week', from: today()}; TX.rows = rowsFor(M, M.days[0].dc); drawTimes();
  }
  function rowsFor(M, dc){ const D = M.days.find(x => x.dc === dc) || M.days[0];
    return M.rows.map(r => { const X = M.at(D.d, r.s, r.e); if(X.length) return X.map(x => ({kind: 's', sub: x.sub, tutor: x.tutor, s: x.s, len: mins(x.e) - mins(x.s), o: {s: x.s, e: x.e}})); const b = M.brk.find(b => b.s === r.s && b.e === r.e && b.days.includes(D.dc)); return b ? [{kind: 'b', label: b.label, s: b.s, len: mins(b.e) - mins(b.s)}] : []; }).flat(); }
  function drawTimes(){
    const T = TX, opts = [['all', 'All their days (' + T.days.map(d => DN[d]).join(', ') + ')']].concat(T.days.map(d => [d, DL[d] + ' only']));
    openSheet(`<div class="hx"><h3>Times and breaks</h3><button class="ib" data-close>✕</button></div><p class="sp">${e(T.s.name)} · every slot can be changed, added or removed</p>
      <label class="f"><span>Days</span><select class="in" id="txDay">${opts.map(([k, l]) => `<option value="${k}"${T.day === k ? ' selected' : ''}>${e(l)}</option>`).join('')}</select></label>
      <div class="card tt-slots">${T.rows.map((r, i) => `<div class="tt-slot${r.kind === 'b' ? ' brk' : ''}"><input class="in" type="time" data-txs="${i}" value="${e(r.s)}" aria-label="Starts"><span class="tt-sl">${r.kind === 's' ? `<b>${e(r.sub)}</b><small>${e(r.tutor || '')}</small>` : `<select class="in" data-txl="${i}">${['Break','Lunch'].map(l => `<option${r.label === l ? ' selected' : ''}>${l}</option>`).join('')}</select>`}</span>${lenSel('txL' + i, r.len).replace('<select', `<select data-txn="${i}"`)}${r.kind === 'b' ? `<button type="button" class="tt-rm" data-txrm="${i}" aria-label="Remove">✕</button>` : '<span></span>'}</div>`).join('')}
        <div class="tt-addr"><button type="button" class="btn sm" data-txadd="Break">+ Break</button><button type="button" class="btn sm" data-txadd="Lunch">+ Lunch</button></div></div>
      <div class="toggle"><div class="t"><b>Move what follows</b><small>Change a time or length and the slots after it shift</small></div><button type="button" class="sw-t ${T.follow ? 'on' : ''}" id="txF" role="switch" aria-checked="${T.follow}" aria-label="Move what follows"></button></div>
      <label class="f"><span>Sessions change</span></label><div class="tt-reach"><button type="button" class="${T.scope === 'week' ? 'on' : ''}" data-txscope="week"><b>This week only</b><small>${dshort(weekMon())} – ${dshort(S().addDays(weekMon(), 6))}</small></button><button type="button" class="${T.scope === 'from' ? 'on' : ''}" data-txscope="from"><b>From now on</b><small>from <input type="date" id="txFrom" value="${e(T.from)}" aria-label="From"></small></button></div>
      <p class="note">Breaks and lunch apply every week from when you publish. They never count as sessions or pay.</p>
      <div class="r2"><button class="btn" id="txPat">Save as a pattern</button><button class="btn n" id="txGo">Add to draft</button></div>`);
    const sh = document.getElementById('sheet');
    sh.querySelector('#txDay').onchange = ev => { T.day = ev.target.value; const w = ST.week; ST.week = 'usual'; const {M} = staffModel(T.s); ST.week = w; T.rows = rowsFor(M, T.day === 'all' ? T.days[0] : T.day); drawTimes(); };
    sh.querySelector('#txF').onclick = () => { T.follow = !T.follow; drawTimes(); };
    sh.querySelectorAll('[data-txscope]').forEach(b => b.onclick = ev => { if(ev.target.tagName === 'INPUT'){ T.scope = b.dataset.txscope; sh.querySelectorAll('[data-txscope]').forEach(x => x.classList.toggle('on', x === b)); return; } T.scope = b.dataset.txscope; drawTimes(); });
    const fd = sh.querySelector('#txFrom'); if(fd) fd.onchange = () => { T.from = fd.value; };
    const shift = (i, delta) => { if(!T.follow || !delta) return; for(let j = i + 1; j < T.rows.length; j++) T.rows[j].s = hm(mins(T.rows[j].s) + delta); };
    sh.querySelectorAll('[data-txs]').forEach(inp => inp.onchange = () => { const i = +inp.dataset.txs, was = mins(T.rows[i].s); T.rows[i].s = inp.value; shift(i, mins(inp.value) - was); drawTimes(); });
    sh.querySelectorAll('[data-txn]').forEach(sel => sel.onchange = () => { const i = +sel.dataset.txn, was = T.rows[i].len; T.rows[i].len = +sel.value; shift(i, +sel.value - was); drawTimes(); });
    sh.querySelectorAll('[data-txl]').forEach(sel => sel.onchange = () => { T.rows[+sel.dataset.txl].label = sel.value; });
    sh.querySelectorAll('[data-txrm]').forEach(b => b.onclick = () => { const i = +b.dataset.txrm, r = T.rows[i]; T.rows.splice(i, 1); shift(i - 1, -r.len); drawTimes(); });
    sh.querySelectorAll('[data-txadd]').forEach(b => b.onclick = () => { const last = T.rows[T.rows.length - 1], st = last ? hm(mins(last.s) + last.len) : '12:00'; T.rows.push({kind: 'b', label: b.dataset.txadd, s: st, len: b.dataset.txadd === 'Lunch' ? 45 : 15}); drawTimes(); });
    sh.querySelector('#txGo').onclick = saveTimes;
    sh.querySelector('#txPat').onclick = () => { const nm = (prompt('Name the pattern, e.g. Fast Track day', '') || '').trim(); if(!nm) return;
      const P = (setting().patterns || []).filter(p => p.name !== nm).concat([{name: nm, days: (T.day === 'all' ? T.days : [T.day]).slice(), rows: T.rows.map(r => ({kind: r.kind, s: r.s, len: r.len, label: r.label || ''}))}]);
      saveSet({patterns: P}); toast(`Saved "${nm}" · use it on quotes and invoices`); };
  }
  function saveTimes(){
    const T = TX, s = T.s, D = draftOf(s.key), days = T.day === 'all' ? T.days : [T.day], g = 'g' + Date.now().toString(36), items = [], mon = weekMon();
    const changed = T.rows.filter(r => r.kind === 's' && (r.s !== r.o.s || hm(mins(r.s) + r.len) !== r.o.e));
    if(T.scope === 'week'){
      changed.forEach(r => days.forEach(dc => { const d = S().addDays(mon, DC.indexOf(dc)), en = hm(mins(r.s) + r.len);
        items.push({kind: 'move', sub: r.sub, d, s: r.o.s, tutor: r.tutor, to: {d, s: r.s, e: en}, why: '', tutors: [r.tutor], text: `${r.sub} ${dl(d)} now ${r.s}–${en} (was ${r.o.s}–${r.o.e}) · this week only`}); }));
    } else {
      const C = previewCards(s.name, D.items);
      changed.forEach(r => { const c = C.filter(c => nk(c.student) === nk(s.name) && c.periodEnd >= T.from && (c.subjects || []).some(y => nk(y.name) === nk(r.sub))).sort((a, b) => a.periodStart.localeCompare(b.periodStart))[0];
        const xx = c && c.subjects.find(y => nk(y.name) === nk(r.sub)); if(!xx) return; const P = S().pat(xx, T.from), times = {}; (P.days || []).forEach(d => { times[d] = S().timesOf(P, d); });
        const en = hm(mins(r.s) + r.len); days.filter(d => (P.days || []).includes(d)).forEach(d => { times[d] = {s: r.s, e: en}; });
        items.push({kind: 'pattern', sub: r.sub, from: T.from, days: P.days, times, tutor: null, why: '', tutors: [r.tutor], text: `${r.sub} ${days.map(d => DN[d]).join(', ')} now ${r.s}–${en} (was ${r.o.s}–${r.o.e}) · from ${dl(T.from)}`}); });
    }
    const curB = D.brk || ((ttAll().brk || {})[s.key] || []), newRows = T.rows.filter(r => r.kind === 'b').map(r => ({days: days.slice(), s: r.s, e: hm(mins(r.s) + r.len), label: r.label}));
    const kept = curB.map(b => Object.assign({}, b, {days: b.days.filter(d => !days.includes(d))})).filter(b => b.days.length);
    const sig = L => JSON.stringify(L.map(b => [b.days.slice().sort(), b.s, b.e, b.label]).sort());
    const brk = kept.concat(newRows), brkCh = sig(brk) !== sig(curB);
    if(!items.length && !brkCh){ toast('Nothing changed.'); return; }
    items.forEach(it => { it.gid = g; it.stName = s.name; }); D.items = D.items.concat(items);
    if(brkCh){ D.brk = brk; D.brkText = `Breaks on ${days.map(d => DN[d]).join(', ')}: ${newRows.length ? newRows.map(b => `${b.label} ${b.s}–${b.e}`).join(', ') : 'none'}`; }
    setDraft(s.key, D); closeSheet(); rerender(); toast('Added to the draft');
  }

  /* ---------- publish ---------- */
  function openPublish(){
    const s = stuOf(ST.key), D = draftOf(s.key), set = setting();
    const groups = []; D.items.forEach(it => { const g = groups.find(x => x.gid === it.gid); if(g) g.L.push(it); else groups.push({gid: it.gid, L: [it]}); });
    /* does the number of sessions still match the card (and the invoice)? */
    const C0 = cardsAll(), C1 = previewCards(s.name, D.items), warn = [];
    [...new Set(D.items.filter(x => x.kind === 'pattern').map(x => x.sub))].forEach(sub => C1.filter(c => nk(c.student) === nk(s.name) && (c.subjects || []).some(y => nk(y.name) === nk(sub))).forEach(c1 => { const c0 = C0.find(c => c.id === c1.id); if(!c0) return;
      const x0 = c0.subjects.find(y => nk(y.name) === nk(sub)), x1 = c1.subjects.find(y => nk(y.name) === nk(sub)), n0 = S().planned(c0, x0), n1 = S().planned(c1, x1);
      if(n0 !== n1) warn.push(`${sub}: ${n0} → ${n1} sessions to ${dshort(c1.periodEnd)}. ${c1.number || 'The card'} and its invoice were based on ${n0}: update them after publishing, or make it this week only.`); }));
    const tutors = [...new Set(D.items.flatMap(x => x.tutors || []).filter(Boolean))];
    openSheet(`<div class="hx"><h3>Publish ${e(s.name.split(' ')[0])}'s timetable</h3><button class="ib" data-close>✕</button></div><p class="sp">Version ${(((ttAll().v || {})[s.key] || {}).n || 0) + 1}</p>
      <div class="card">${groups.map((g, i) => `<div class="it"><span class="tt-n">${i + 1}</span><span class="t">${g.L.filter(x => !x.quiet).map(x => `<b style="font-weight:600">${e(x.text)}</b>`).join('<br>')}${g.L[0].why ? `<small>${e(g.L[0].why)}</small>` : ''}</span><button type="button" class="btn sm" data-ttundo="${e(g.gid)}">Undo</button></div>`).join('')}
        ${D.brk ? `<div class="it"><span class="tt-n">${groups.length + 1}</span><span class="t"><b style="font-weight:600">${e(D.brkText || 'Breaks changed')}</b></span><button type="button" class="btn sm" data-ttundo="brk">Undo</button></div>` : ''}</div>
      ${warn.length ? warn.map(w => `<div class="tt-amb"><b>The number of sessions changes</b>${e(w)}</div>`).join('') : D.items.some(x => x.kind === 'pattern') ? '<div class="tt-ok">✓ Still the same number of sessions as the card</div>' : ''}
      <label class="f" style="margin-top:12px"><span>Who gets told</span></label><div class="card"><div class="it"><span class="t"><b>${e(s.name)}</b><small>all of it</small></span></div>
        <div class="it"><span class="t"><b>Parents</b><small>${set.parents ? 'all of it' : 'off in Settings › Timetables'}</small></span></div>
        ${tutors.map(t => `<div class="it"><span class="t"><b>${e(t)}</b><small>only their own sessions</small></span></div>`).join('')}</div>
      <button class="btn n full" id="ttGo" style="margin-top:10px">Publish · tell them</button><p class="note" style="margin-top:8px">One message each. Families see tutors as their title and surname.</p>`);
    document.querySelectorAll('[data-ttundo]').forEach(b => b.onclick = () => { const g = b.dataset.ttundo, D2 = draftOf(s.key); if(g === 'brk'){ D2.brk = null; D2.brkText = ''; } else D2.items = D2.items.filter(x => x.gid !== g); setDraft(s.key, D2); rerender(); if(D2.items.length || D2.brk) openPublish(); else closeSheet(); });
    document.getElementById('ttGo').onclick = async () => { const btn = document.getElementById('ttGo'); btn.disabled = true; btn.textContent = 'Publishing…';
      try{ const r = await hub.api('tt', {method: 'POST', body: JSON.stringify({action: 'publish', st: s.key, name: s.name, items: D.items, brk: D.brk || undefined, brkText: D.brkText || ''})});
        setDraft(s.key, null); if(ST.ask){ try{ await hub.api('asks', {method: 'POST', body: JSON.stringify({id: ST.ask, how: 'moved'})}); }catch(err){} ST.ask = null; } try{ await hub.pull(); }catch(err){} closeSheet(); ST.edit = false; rerender(); toast(`Published · version ${r.ver}${r.told && r.told.length ? ' · told ' + r.told.length : ''}`); }
      catch(err){ btn.disabled = false; btn.textContent = 'Publish · tell them'; toast(err.message || 'Not published. Try again.'); } };
  }
  function openHistory(){
    const s = stuOf(ST.key), v = (ttAll().v || {})[s.key]; if(!v) return;
    openSheet(`<div class="hx"><h3>History</h3><button class="ib" data-close>✕</button></div><p class="sp">${e(s.name)} · every published version is kept</p>
      <div class="card">${(v.hist || []).map(h => `<div class="it" style="align-items:flex-start"><span class="tt-n">${h.n}</span><span class="t"><b>${dshort(new Date(h.at + (globalThis.LHQ_TZ_MS || 7200000)).toISOString().slice(0, 10))} · ${e(h.by)}</b><small>${(h.items || []).map(e).join('<br>')}</small><small>${h.told && h.told.length ? 'Told: ' + h.told.map(t => t === 'family' ? 'the family' : e(t)).join(', ') : 'Nobody had the app yet'}</small></span></div>`).join('')}</div>`);
  }

  /* ---------- download: PDF (print) or image, A4 landscape, LHQ letterhead ---------- */
  function paperHTML(M, o){
    const st = HD.store.get('lhq_settings', {}) || {}, name = o.addr || (n => n);
    const rows = M.rows.map(r => { if(r.brk && !M.days.some(D => M.at(D.d, r.s, r.e).length)) return `<tr class="br"><td>${e(r.s)}–${e(r.e)}</td><td colspan="${M.days.length}">${e(r.brk.label)}</td></tr>`;
      return `<tr><td>${e(r.s)}–${e(r.e)}</td>${M.days.map(D => { const X = M.at(D.d, r.s, r.e); if(!X.length){ const b = M.brk.find(b => b.s === r.s && b.e === r.e && b.days.includes(D.dc)); return `<td class="${b ? 'bc' : ''}">${b ? e(b.label) : ''}</td>`; }
        return `<td class="${o.colours ? X[0].cls : ''}">${X.map(x => `<b>${e(x.sub)}</b>${o.tutors && x.tutor ? `<span>${e(name(x.tutor))}</span>` : ''}`).join('')}</td>`; }).join('')}</tr>`; }).join('');
    return `<div class="pp${M.days.length >= 6 ? '' : ' port'}"><div class="lh"><span class="wm">LHQ<i></i></span><small>LHQ Learning Solutions · ${e(st.address || 'Area 47, Sector 4, Lilongwe')}<br>${e(st.phone || '+265 992 525 250')} · ${e(st.email || 'learnhqes@gmail.com')}</small></div>
      <h4>${e(o.title)}</h4><div class="meta">${e(o.meta || '')}</div><span class="tent">${e(o.note)}</span>
      <table><tr><th>Time</th>${M.days.map(D => `<th>${M.usual ? DL[D.dc] : DN[D.dc] + ' ' + (+D.d.slice(8))}</th>`).join('')}</tr>${rows}</table>
      ${o.colours && !M.usual ? `<div class="pk"><span><i style="background:#f4b223"></i>Moved or changed</span><span><i style="background:#1f7a4d"></i>Added or make-up</span><span><i style="background:#b42318"></i>Cancelled</span></div>` : ''}
      ${o.colours && o.chg && o.chg.length && !M.usual ? `<div class="ft"><b>Changes this week</b>${o.chg.map(x => `<div>· ${e(x.text)}</div>`).join('')}</div>` : ''}</div>`;
  }
  const PAPER_CSS = `*{box-sizing:border-box}body{margin:0;font-family:-apple-system,"Segoe UI",Roboto,Arial,sans-serif;color:#14213d;background:#fff}
    .pp{width:1080px;padding:30px 34px;font-size:13px;line-height:1.3}.lh{display:flex;justify-content:space-between;gap:12px;border-bottom:3px solid #073763;padding-bottom:8px}
    .wm{font-weight:900;font-size:26px;color:#073763}.wm i{display:inline-block;width:8px;height:8px;border-radius:50%;background:#f4b223;margin-left:2px}.lh small{color:#6b7585;font-size:11px;text-align:right}
    h4{margin:14px 0 2px;font-size:18px;color:#073763}.meta{color:#6b7585;font-size:12px}.tent{display:inline-block;margin-top:5px;color:#7a5400;background:#fdf3d9;font-weight:700;border-radius:99px;padding:2px 10px;font-size:11px}
    table{width:100%;border-collapse:collapse;margin-top:12px;table-layout:fixed}th{font-size:10.5px;text-transform:uppercase;letter-spacing:.05em;color:#6b7585;text-align:left;padding:6px;border-bottom:2px solid #073763}th:first-child{width:96px}
    td{border-bottom:1px solid #e4e7ec;padding:6px;vertical-align:top;font-size:12px}td:first-child{font-weight:800;color:#6b7585;white-space:nowrap}td b{display:block;font-size:12.5px}td span{color:#6b7585;font-size:11px;display:block}
    td.ch{background:#fdf3d9;box-shadow:inset 3px 0 #f4b223}td.ad{background:#e6f4ec;box-shadow:inset 3px 0 #1f7a4d}td.cx{background:#fdecea;box-shadow:inset 3px 0 #b42318}td.cx b{text-decoration:line-through}
    td.bc,tr.br td{background:#fafbfc;color:#6b7585;font-size:11px;font-weight:700}tr.br td:not(:first-child){text-align:center}
    .pk{display:flex;gap:14px;font-size:11px;color:#6b7585;margin-top:8px}.pk i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:4px;vertical-align:-1px}
    .ft{margin-top:10px;font-size:11.5px;border-top:1px solid #e4e7ec;padding-top:6px}.ft b{color:#073763}.ft div{margin-top:2px}
    .pp.port{width:760px}@media print{.pp,.pp.port{width:auto;padding:0}}`;
  /* up to five days: portrait; six or seven: landscape (agreed 2 Dec) */
  const pageCSS = M => `@page{size:A4 ${M.days.length >= 6 ? 'landscape' : 'portrait'};margin:12mm}`;
  function downloadSheet(get){
    const F = {which: 'dated', tutors: true, colours: true, as: 'pdf'};
    const draw = () => { const sw = (k, t, sub) => `<div class="toggle"><div class="t"><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</div><button type="button" class="sw-t ${F[k] ? 'on' : ''}" data-ddsw="${k}" role="switch" aria-checked="${F[k]}" aria-label="${t}"></button></div>`;
      openSheet(`<div class="hx"><h3>Download timetable</h3><button class="ib" data-close>✕</button></div>
        <label class="f"><span>Which week</span></label><div class="seg tt-seg" data-dd="which">${[['usual','The usual week'],['dated','The week shown']].map(([k, l]) => `<button type="button" class="${F.which === k ? 'on' : ''}" data-v="${k}">${l}</button>`).join('')}</div>
        <div class="card" style="margin-top:12px">${sw('tutors', 'Tutors')}${sw('colours', 'Colours and changes list', 'Dated weeks only')}</div>
        <label class="f"><span>As</span></label><div class="seg tt-seg" data-dd="as">${[['pdf','PDF'],['img','Image']].map(([k, l]) => `<button type="button" class="${F.as === k ? 'on' : ''}" data-v="${k}">${l}</button>`).join('')}</div>
        <p class="note">${F.as === 'pdf' ? 'Opens the print window: choose "Save as PDF".' : 'Saves a picture you can send on WhatsApp.'}</p>
        <button class="btn n full" id="ddGo">Download</button>`);
      const sh = document.getElementById('sheet');
      sh.querySelectorAll('[data-dd] button').forEach(b => b.onclick = () => { F[b.parentElement.dataset.dd] = b.dataset.v; draw(); });
      sh.querySelectorAll('[data-ddsw]').forEach(b => b.onclick = () => { F[b.dataset.ddsw] = !F[b.dataset.ddsw]; draw(); });
      sh.querySelector('#ddGo').onclick = () => { const P = get(F.which === 'usual'), html = paperHTML(P.M, Object.assign({tutors: F.tutors, colours: F.colours}, P));
        if(F.as === 'pdf') printHTML(html, P.title, pageCSS(P.M)); else saveImage(html, P.file); closeSheet(); };
    };
    draw();
  }
  function printHTML(inner, title, page){
    const w = window.open('', '_blank'); if(!w){ toast('Allow pop-ups to download the PDF.'); return; }
    w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${e(title)}</title><style>${PAPER_CSS}${page || ''}</style></head><body>${inner}<script>setTimeout(function(){ print(); }, 300);<\/script></body></html>`); w.document.close();
  }
  function saveImage(inner, file){
    const host = document.createElement('div'); host.style.cssText = 'position:fixed;left:-99999px;top:0'; host.innerHTML = `<style>${PAPER_CSS}</style>${inner}`; document.body.appendChild(host);
    const el = host.querySelector('.pp'), W = el.offsetWidth, H = el.offsetHeight; document.body.removeChild(host);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml"><style>${PAPER_CSS}</style>${inner}</div></foreignObject></svg>`;
    const img = new Image(); img.onload = () => { const c = document.createElement('canvas'), k = 2; c.width = W * k; c.height = H * k; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.scale(k, k); g.drawImage(img, 0, 0);
      try{ const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = file + '.png'; document.body.appendChild(a); a.click(); a.remove(); toast('Image saved'); }catch(err){ toast('The image couldn\'t be made on this device. Use PDF.'); } };
    img.onerror = () => toast('The image couldn\'t be made on this device. Use PDF.'); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
  function staffDownload(){
    const s = stuOf(ST.key), lvl = s.level || '';
    downloadSheet(usual => { const w = ST.week; if(usual) ST.week = 'usual'; const {M, chg} = staffModel(s, {noDraft: true}); ST.week = w;
      return {M, chg: chg.filter(x => !x.draft), addr: n => window.PROF && PROF.addrOf ? PROF.addrOf(n) : n, title: `${s.name} · Timetable${M.usual ? ' · the usual week' : ' · ' + dshort(M.mon) + ' – ' + dshort(S().addDays(M.mon, 6)) + ' ' + M.mon.slice(0, 4)}`,
        meta: [lvl, [...new Set(M.ses.map(x => x.sub))].join(', ')].filter(Boolean).join(' · '), note: `${setting().note}${((ttAll().v || {})[s.key] || {}).n ? ' · version ' + ttAll().v[s.key].n : ''}`, file: `${s.name} timetable`}; });
  }

  /* ---------- the student's and parent's page (#me/tt) ---------- */
  const FS = {week: 0, dayI: 0};
  function famModel(k, usual){
    const T = k.tt || {ses: [], usual: [], brk: [], changes: []}, m0 = monOf(today()), mon = usual ? m0 : S().addDays(m0, 7 * FS.week), sun = S().addDays(mon, 6);
    const ses = (usual ? T.usual : T.ses.filter(x => x.d >= mon && x.d <= sun)).map(x => Object.assign({}, x, {date: x.d, ch: x.ch || []}));
    const pats = (T.changes || []).filter(x => x.kind === 'pattern').map(x => ({sub: x.sub || '', from: x.d}));
    const M = model(ses, T.brk || [], mon, {usual, pats, usualDays: (T.usual || []).map(x => dcOf(x.d))});
    const chg = (T.changes || []).filter(x => x.kind === 'pattern' ? (x.d <= sun && x.d >= S().addDays(mon, -13)) : (x.d >= mon && x.d <= sun)).map(x => Object.assign({}, x, {by: ''}));
    return {M, chg, T};
  }
  function famPage(k, isParent, crumbH){
    const usual = FS.week === 'u', {M, chg, T} = famModel(k, usual), m0 = monOf(today());
    return `${crumbH || ''}<div class="ph"><div class="tt"><h1>Timetable</h1><p>${e(k.name)}${k.level ? ' · ' + e(k.level) : ''}</p></div></div>
      <div class="tt-top"><span class="tt-stamp">Tentative${T.ver ? ` · version ${T.ver} · ${dshort(new Date(T.at + (globalThis.LHQ_TZ_MS || 7200000)).toISOString().slice(0, 10))}` : ''}</span><div class="tt-acts"><select class="in tt-wk" id="ttFWeek" aria-label="Which week">${[[0,'This week · ' + dshort(m0)],[1,'Next week · ' + dshort(S().addDays(m0, 7))],[2,'In 2 weeks'],[3,'In 3 weeks'],['u','The usual week']].map(([v, l]) => `<option value="${v}"${String(FS.week) === String(v) ? ' selected' : ''}>${l}</option>`).join('')}</select><button class="btn sm" data-ttfdl>Download</button></div></div>
      <div class="card pad tt-card">${gridHTML(M, {dayI: FS.dayI})}</div>${usual ? '' : changesHTML(chg)}
      <p class="note">Times can change. When they do, you get a message and the change shows here.</p>`;
  }
  function famDownload(k){
    downloadSheet(usual => { const w = FS.week; if(usual) FS.week = 'u'; const {M, chg, T} = famModel(k, usual); FS.week = w;
      return {M, chg, title: `${k.name} · Timetable${M.usual ? ' · the usual week' : ' · ' + dshort(M.mon) + ' – ' + dshort(S().addDays(M.mon, 6)) + ' ' + M.mon.slice(0, 4)}`, meta: [k.level, [...new Set(M.ses.map(x => x.sub))].join(', ')].filter(Boolean).join(' · '), note: `Tentative${T.ver ? ' · version ' + T.ver : ''} · times can change; you'll be told in the app`, file: `${k.name} timetable`}; });
  }

  /* ---------- Settings › Timetables ---------- */
  function settingsPage(){ const c = setting(), sw = (k, t, sub) => `<div class="toggle"><div class="t"><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</div><button type="button" class="sw-t ${c[k] ? 'on' : ''}" data-ttset="${k}" role="switch" aria-checked="${!!c[k]}" aria-label="${t}"></button></div>`;
    return `<h2 class="sec-h">Timetables</h2><p class="sec-p">Every timetable is tentative. Changes are drafted, then published: the student, parents and each tutor involved get one message.</p>
      <div class="card pad">${sw('parents', 'Tell parents', 'About every published change')}${sw('pause', 'Term-to-term pauses in holidays', 'Holidays are the gaps between terms in Settings › School terms. Fast Track and holiday cards carry on')}${sw('tnames', "Tutors see other tutors' students' names", 'On the master timetable. Off: they see "A student"')}</div>
      <div class="card pad"><label class="f"><span>Who can edit and publish</span><select class="in" id="ttWho">${[['admin','Director and admin'],['dir','Director only']].map(([k, l]) => `<option value="${k}"${c.who === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="f"><span>Note on every timetable</span><input class="in" id="ttNote" value="${e(c.note)}"></label><button class="btn n" id="ttSetSave">Save</button></div>
      <div class="h2">Patterns <em>${(c.patterns || []).length}</em></div><div class="card">${(c.patterns || []).map((p, i) => `<div class="it"><span class="t"><b>${e(p.name)}</b><small>${(p.days || []).map(d => DN[d]).join(', ')} · ${p.rows.filter(r => r.kind === 's').length} sessions${p.rows.some(r => r.kind === 'b') ? ' · ' + p.rows.filter(r => r.kind === 'b').map(r => `${e(r.label)} ${e(r.s)}`).join(', ') : ''}</small></span><button class="btn sm" data-ttpatrm="${i}">Remove</button></div>`).join('') || '<p class="empty">None yet. Make one from a student\'s Timetable › Edit › Times and breaks › Save as a pattern.</p>'}</div>
      <p class="note">Patterns fill in a quote's or invoice's timetable in one go. Tutors ask LHQ to move a session from their calendar; you approve it under Home › Move a session?</p>`; }
  function saveSet(patch){ const all = Object.assign({}, store().get('lhq_settings', {}) || {}); all.tt = Object.assign({}, setting(), patch); if(typeof saveSettings === 'function') saveSettings({tt: all.tt}); else store().set('lhq_settings', all); }

  /* ---------- clicks ---------- */
  document.addEventListener('click', ev => {
    const t = ev.target.closest('[data-ttpatrm],[data-ttses],[data-ttedit],[data-tttimes],[data-ttadd],[data-ttpub],[data-ttdiscard],[data-tthist],[data-ttdl],[data-ttday],[data-ttfdl],[data-ttset],#ttSetSave'); if(!t) return;
    if(t.dataset.ttpatrm != null){ const P = (setting().patterns || []).slice(); P.splice(+t.dataset.ttpatrm, 1); saveSet({patterns: P}); rerender(); return; }
    if(t.dataset.ttday != null){ const i = +t.dataset.ttday, box = t.closest('.tt-phone'); if(location.hash.startsWith('#me')) FS.dayI = i; else ST.dayI = i;
      box.querySelectorAll('[data-ttday]').forEach(b => b.classList.toggle('on', b === t)); box.querySelectorAll('[data-ttdl]').forEach(d => { d.hidden = +d.dataset.ttdl !== i; }); return; }
    if(t.dataset.ttses){ if(!ST.edit || !may()) return; const [d, s0, sub] = t.dataset.ttses.split('|'); openChange(d, s0, sub); return; }
    if(t.hasAttribute('data-ttedit')){ ST.edit = !ST.edit; rerender(); return; }
    if(t.hasAttribute('data-tttimes')) return openTimes();
    if(t.hasAttribute('data-ttadd')) return openAdd();
    if(t.hasAttribute('data-ttpub')) return openPublish();
    if(t.hasAttribute('data-tthist')) return openHistory();
    if(t.hasAttribute('data-ttdl')) return staffDownload();
    if(t.hasAttribute('data-ttdiscard')){ if(confirm('Discard the changes you haven\'t published?')){ setDraft(ST.key, null); rerender(); } return; }
    if(t.hasAttribute('data-ttfdl')){ const k = window.FAM && FAM.kid ? FAM.kid() : null; if(k) famDownload(k); return; }
    if(t.dataset.ttset){ saveSet({[t.dataset.ttset]: !setting()[t.dataset.ttset]}); rerender(); return; }
    if(t.id === 'ttSetSave'){ saveSet({who: document.getElementById('ttWho').value, note: document.getElementById('ttNote').value.trim() || setting().note}); toast('Saved'); rerender(); }
  });
  document.addEventListener('change', ev => {
    if(ev.target.id === 'ttWeek'){ const v = ev.target.value; if(v === 'pick'){ const d = prompt('Any day in the week (YYYY-MM-DD)', today()); if(d && /^\d{4}-\d{2}-\d{2}$/.test(d)) ST.week = monOf(d); } else ST.week = v; ST.dayI = 0; rerender(); }
    if(ev.target.id === 'ttFWeek'){ FS.week = ev.target.value === 'u' ? 'u' : +ev.target.value; FS.dayI = 0; rerender(); }
  });
  /* the master timetable drafts changes for several students at once and publishes each student's draft */
  async function publishKey(key){ const s = stuOf(key), D = draftOf(key); if(!s || (!D.items.length && !D.brk)) return null;
    const r = await hub.api('tt', {method: 'POST', body: JSON.stringify({action: 'publish', st: s.key, name: s.name, items: D.items, brk: D.brk || undefined, brkText: D.brkText || ''})}); setDraft(key, null); return r; }
  return {publishKey, setDraft, previewCards, overlay, tutorList, subjectsOf, clashes, monOf, dl, dshort, approveAsk, changeAsk, page, famPage, settingsPage, may, model, draftOf, staffModel};
})();

/* LHQ Hub › Master timetable (Mockup 28, approved 2 Dec 2026).
   One master per period of the LHQ calendar (Settings › School terms: term to term, and the holidays between terms).
   Every other timetable is a view of it: a tutor's, a subject's, a student's, a level's, a group's, a programme's.
   Built from the same sessions as everything else (tuition cards + published changes), so nothing needs keeping in step.
   Editing: tap a session (who's in it, change it), drag it to another slot, select several (give to a tutor, move by,
   cancel), tap a free box under a tutor to add a session. Changes go into each student's draft; "Publish all" publishes
   them and tells each student, their parents and the tutors involved. Also here: groups, schools' calendars, what's
   coming from the schools, and the run-up to a holiday (term cards end at the holiday or continue after it). */
window.MASTER = (function(){
  const e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const S = () => window.SCHED, nk = v => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const DC = ['Mo','Tu','We','Th','Fr','Sa','Su'], DN = {Mo:'Mon',Tu:'Tue',We:'Wed',Th:'Thu',Fr:'Fri',Sa:'Sat',Su:'Sun'};
  const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const today = () => HD.today(), monOf = d => S().addDays(d, -((S().parse(d).getDay() + 6) % 7)), dcOf = d => S().dayCode(d);
  const ds = d => d ? `${+d.slice(8)} ${MON[+d.slice(5, 7) - 1]}` : '', dl = d => d ? `${DN[dcOf(d)]} ${ds(d)}` : '';
  const mins = t => S().mins(t), hm = n => S().hhmm(n), toast = m => (window.toast || (() => {}))(m), rerender = () => { if(typeof render === 'function') render(); };
  const store = () => HD.store, may = () => window.TT && TT.may();
  const first = n => String(n || '').trim().split(/\s+/)[0];
  const cardsAll = () => HD.load().filter(d => d && d.type === 'card' && !d.del);
  const stuByName = n => (HD.students() || []).find(s => nk(s.name) === nk(n));
  const groups = () => Object.values(store().get('lhq_groups', {}) || {}).filter(g => g && !g.del);
  const PROG = c => c && c.tt === 'fast' ? 'ft' : c && c.tt === 'hol' ? 'hol' : 'term', PROGN = {term: 'Term to term', ft: 'Fast Track', hol: 'Holiday'};

  /* ---------- which master ---------- */
  function periods(){ const t = today(), L = S().cal().cal.filter(p => p.to >= S().addDays(t, -7) && p.from <= S().addDays(t, 200));
    return L.map((p, i) => Object.assign({}, p, {id: p.kind + ':' + p.from, now: p.from <= t && p.to >= t})); }
  const ST = {per: '', view: 'all', week: 'this', lay: 'time', day: 0, edit: false, sel: new Set(), dayI: 0};
  function per(){ const L = periods(); return L.find(p => p.id === ST.per) || L.find(p => p.now) || L[0] || {kind: 'term', name: 'Term', from: today(), to: S().addDays(today(), 120), id: 'x'}; }
  function weekMon(){ const P = per(), base = P.from > today() ? monOf(P.from) : monOf(today()), n = {this: 0, next: 1, n2: 2, n3: 3}[ST.week] || 0; return S().addDays(base, 7 * n); }

  /* ---------- the sessions, put together into slots (one tutor, one subject, one time: one box, however many students) ---------- */
  function slots(o = {}){
    const P = per(), mon = o.mon || weekMon(), sun = S().addDays(mon, 6), a = mon < P.from ? P.from : mon, b = sun > P.to ? P.to : sun; if(a > b) return [];
    const C = cardsAll(), byId = new Map(C.map(c => [c.id, c])), L = S().sessions(C, a, b, {cancelled: true});
    const D = store().get('lhq_ttdraft', {}) || {}, drafted = new Set(Object.keys(D));
    const m = new Map();
    L.forEach(x => { const c = byId.get(x.card) || {}, prog = x.add ? (x.add.prog || PROG(c)) : PROG(c); if(P.kind === 'holiday' && prog === 'term') return;
      const k = [x.date, x.s, x.e, nk(x.tutor), nk(x.sub)].join('|');
      if(!m.has(k)) m.set(k, {k, date: x.date, s: x.s, e: x.e, a: x.a, b: x.b, tutor: x.tutor, sub: x.sub, prog, st: [], ses: [], cls: ''});
      const g = m.get(k); g.st.push(x.student); g.ses.push(x);
      const cls = x.cx ? 'cx' : (x.add || x.mk) ? 'ad' : (x.was || (x.tt || []).some(t => t.kind === 'tutor')) ? 'ch' : ''; if(cls && !g.cls) g.cls = cls;
      if(drafted.has(nk(x.student))) g.dr = 1; });
    let out = [...m.values()];
    const v = ST.view, [vk, vv] = v.split(':');
    if(vk === 't') out = out.filter(x => nk(x.tutor) === vv);
    if(vk === 's') out = out.filter(x => nk(x.sub) === vv);
    if(vk === 'st') out = out.filter(x => x.st.some(n => nk(n) === vv));
    if(vk === 'lv'){ const lv = new Set((HD.students() || []).filter(s => nk(s.level) === vv).map(s => s.key)); out = out.filter(x => x.st.some(n => lv.has(nk(n)))); }
    if(vk === 'g'){ const g = groups().find(g => g.id === vv), set = new Set((g || {}).st || []); out = out.filter(x => x.st.some(n => set.has(nk(n)))); }
    if(vk === 'p') out = out.filter(x => x.prog === vv);
    return out.sort((p, q) => p.date.localeCompare(q.date) || (p.a ?? 9999) - (q.a ?? 9999));
  }
  function who(x){ if(x.st.length === 1) return x.st[0]; const set = new Set(x.st.map(nk)), g = groups().find(g => (g.st || []).length >= 2 && (g.st || []).every(k => set.has(k)));
    return g ? g.name + (set.size > g.st.length ? ` +${set.size - g.st.length}` : '') : `${x.st.length} students`; }

  /* ---------- the page ---------- */
  function viewOptions(){ const C = cardsAll(), T = new Set(), Sb = new Set(), Lv = new Set();
    C.forEach(c => (c.subjects || []).forEach(x => { if(x.tutor) T.add(x.tutor); if(x.name) Sb.add(x.name); })); (HD.students() || []).forEach(s => { if(s.level) Lv.add(s.level); });
    const og = (l, L) => L.length ? `<optgroup label="${l}">${L.join('')}</optgroup>` : '', op = (v, l) => `<option value="${e(v)}"${ST.view === v ? ' selected' : ''}>${e(l)}</option>`;
    return op('all', 'Everyone') + og('Programme', [op('p:term', 'Term to term only'), op('p:ft', 'Fast Track only'), op('p:hol', 'Holiday students only')])
      + og('Tutor', [...T].sort().map(t => op('t:' + nk(t), t))) + og('Subject', [...Sb].sort().map(t => op('s:' + nk(t), t)))
      + og('Level', [...Lv].sort().map(t => op('lv:' + nk(t), t))) + og('Group', groups().map(g => op('g:' + g.id, g.name)))
      + og('Student', (HD.students() || []).filter(s => s.cur).sort((a, b) => a.name.localeCompare(b.name)).map(s => op('st:' + s.key, s.name))); }
  function chip(x, o = {}){ const sel = ST.sel.has(x.k);
    if(o.ro) return `<div class="mt-chip ${x.prog} ${x.cls}${x.mine ? ' mine' : ''}"><b>${e(x.sub)}</b><small>${e(first(x.tutor) + ' · ' + (x.st.length === 1 ? x.st[0] : x.st.length + ' students'))}</small></div>`;
    return `<button type="button" class="mt-chip ${x.prog} ${x.cls}${x.dr ? ' dr' : ''}${sel ? ' sel' : ''}" data-mts="${e(x.k)}"${ST.edit && may() ? ' draggable="true"' : ''}><b>${e(x.sub)}</b><small>${e(o.noTutor ? who(x) : first(x.tutor) + ' · ' + who(x))}</small></button>`; }
  function byTime(L, o = {}){
    const P = o.P || per(), mon = o.mon || weekMon(), days = DC.map((dc, i) => ({dc, d: S().addDays(mon, i)})).filter(D => D.d >= P.from && D.d <= P.to && (L.some(x => x.date === D.d) || ['Mo','Tu','We','Th','Fr'].includes(D.dc)));
    if(!L.length) return '<p class="empty">No sessions in this view this week.</p>';
    const rows = [...new Map(L.map(x => [x.s + '|' + x.e, {s: x.s, e: x.e}])).values()].sort((p, q) => mins(p.s) - mins(q.s));
    const cell = (D, r) => { const X = L.filter(x => x.date === D.d && x.s === r.s && x.e === r.e); return `<div class="mt-cell${X.length ? '' : ' free'}" data-mtdrop="${D.d}|${r.s}|${r.e}">${X.map(x => chip(x, o)).join('')}</div>`; };
    const head = '<div></div>' + days.map(D => `<div class="mt-h">${DN[D.dc]} <small>${+D.d.slice(8)}</small></div>`).join('');
    const grid = `<div class="mt-g" style="grid-template-columns:78px repeat(${days.length},minmax(0,1fr))">${head}${rows.map(r => `<div class="mt-tm">${r.s}–${r.e}</div>` + days.map(D => cell(D, r)).join('')).join('')}</div>`;
    const di = Math.min(ST.dayI, days.length - 1), tabs = `<div class="tt-tabs">${days.map((D, i) => `<button type="button" class="${i === di ? 'on' : ''}" data-mtday="${i}">${DN[D.dc]}<small>${+D.d.slice(8)}</small></button>`).join('')}</div>`;
    const list = D => rows.map(r => { const X = L.filter(x => x.date === D.d && x.s === r.s && x.e === r.e); return X.length ? `<div class="mt-pr"><div class="mt-tm">${r.s}–${r.e}</div><div class="mt-cell">${X.map(x => chip(x, o)).join('')}</div></div>` : ''; }).join('') || '<p class="empty" style="margin:0">Nothing this day.</p>';
    return `<div class="tt-wide">${grid}</div><div class="tt-phone">${tabs}${days.map((D, i) => `<div data-mtdd="${i}"${i === di ? '' : ' hidden'}>${list(D)}</div>`).join('')}</div>`;
  }
  function byTutor(L){
    const P = per(), mon = weekMon(), days = DC.map((dc, i) => ({dc, d: S().addDays(mon, i)})).filter(D => D.d >= P.from && D.d <= P.to), di = Math.min(ST.day, days.length - 1), D = days[di];
    const tabs = `<div class="tt-tabs">${days.map((x, i) => `<button type="button" class="${i === di ? 'on' : ''}" data-mtpick="${i}">${DN[x.dc]}<small>${+x.d.slice(8)}</small></button>`).join('')}</div>`;
    if(!D) return tabs + '<p class="empty">No days in this period this week.</p>';
    const X = L.filter(x => x.date === D.d), wk = L, tutors = [...new Set(wk.map(x => x.tutor).filter(Boolean))].sort();
    const H = Object.assign({}, S().OPEN, ((store().get('lhq_settings', {}) || {}).openHours) || {})[D.dc];
    let rows = [...new Map(wk.map(x => [x.s + '|' + x.e, {s: x.s, e: x.e}])).values()].sort((p, q) => mins(p.s) - mins(q.s));
    if(H && H[0]) rows = rows.filter(r => mins(r.s) >= mins(H[0]) && mins(r.e) <= mins(H[1]));
    if(!tutors.length) return tabs + '<p class="empty">No sessions this week.</p>';
    const cell = (t, r) => { const Y = X.filter(x => nk(x.tutor) === nk(t) && x.s === r.s && x.e === r.e); if(Y.length) return `<div class="mt-cell">${Y.map(x => chip(x, {noTutor: true})).join('')}</div>`;
      const busy = X.some(x => nk(x.tutor) === nk(t) && S().overlap(mins(r.s), mins(r.e), x.a, x.b)); return busy ? '<div class="mt-cell"></div>' : `<button type="button" class="mt-cell free" data-mtfree="${e(t)}|${D.d}|${r.s}|${r.e}">free</button>`; };
    const grid = `<div class="mt-g" style="grid-template-columns:78px repeat(${tutors.length},minmax(74px,1fr))"><div></div>${tutors.map(t => `<div class="mt-h">${e(first(t))}</div>`).join('')}${rows.map(r => `<div class="mt-tm">${r.s}–${r.e}</div>` + tutors.map(t => cell(t, r)).join('')).join('')}</div>`;
    const ti = Math.min(ST.dayI, tutors.length - 1), ptabs = `<select class="in" id="mtTutorPick" style="margin-bottom:10px">${tutors.map((t, i) => `<option value="${i}"${i === ti ? ' selected' : ''}>${e(t)}</option>`).join('')}</select>`;
    const plist = rows.map(r => `<div class="mt-pr"><div class="mt-tm">${r.s}–${r.e}</div>${cell(tutors[ti], r)}</div>`).join('');
    return tabs + `<div class="tt-wide">${grid}</div><div class="tt-phone">${ptabs}${plist}</div><p class="note">Dashed boxes are free${may() ? ': tap one to add a session there' : ''}.</p>`;
  }
  function draftCount(){ const D = store().get('lhq_ttdraft', {}) || {}; return Object.values(D).reduce((n, d) => n + ((d && d.items) || []).length + (d && d.brk ? 1 : 0), 0); }
  function page(){
    const P = per(), L = slots(), mon = weekMon(), n = draftCount(), PL = periods(), hol = PL.find(p => p.kind === 'holiday' && p.from > today() && p.from <= S().addDays(today(), 28));
    const persel = `<select class="in" id="mtPer" aria-label="Which timetable">${PL.map(p => `<option value="${p.id}"${p.id === P.id ? ' selected' : ''}>${p.kind === 'holiday' ? 'Holiday' : 'Term to term'} · ${ds(p.from)} – ${ds(p.to)}${p.now ? ' (now)' : ''}</option>`).join('')}</select>`;
    const wks = [['this', 'This week'], ['next', 'Next week'], ['n2', 'In 2 weeks'], ['n3', 'In 3 weeks']].map(([k, l], i) => { const m = S().addDays(P.from > today() ? monOf(P.from) : monOf(today()), 7 * i); return m <= P.to ? `<option value="${k}"${ST.week === k ? ' selected' : ''}>${l} · ${ds(m)}</option>` : ''; }).join('');
    const nSt = new Set(L.flatMap(x => x.st.map(nk))).size, nT = new Set(L.map(x => nk(x.tutor))).size;
    return `${typeof crumb === 'function' ? crumb('#tutors', 'Tutors') : ''}<div class="ph"><div class="tt"><h1>Master timetable</h1><p>${P.kind === 'holiday' ? 'Holiday' : 'Term to term'} · ${nSt} students · ${nT} tutors · week of ${ds(mon)}</p></div>
      <div class="acts"><a class="btn sm" href="#groups">Groups</a><a class="btn sm" href="#schoolcal">Schools' calendars</a><button class="btn sm" data-mtdl>Download</button>${may() ? `<button class="btn sm ${ST.edit ? '' : 'n'}" data-mtedit>${ST.edit ? 'Done' : 'Edit'}</button>` : ''}</div></div>
      ${P.kind === 'holiday' ? `<div class="mt-ban hol"><b>${e(P.name)} · ${ds(P.from)} – ${ds(P.to)}</b>Term-to-term sessions pause; Fast Track and holiday students carry on. Changes here default to "for the holiday" and go back by themselves after.</div>` : ''}
      ${hol && P.kind !== 'holiday' ? holPrep(hol) : ''}
      ${comingCard(4)}
      <div class="mt-f">${persel}<select class="in" id="mtView" aria-label="View">${viewOptions()}</select><select class="in" id="mtWeek" aria-label="Week">${wks}</select>
        <div class="seg"><button class="${ST.lay === 'time' ? 'on' : ''}" data-mtlay="time">By time</button><button class="${ST.lay === 'tutor' ? 'on' : ''}" data-mtlay="tutor">By tutor</button></div></div>
      ${ST.edit && may() ? `<div class="tt-edbar"><button class="btn sm ${ST.selOn ? 'n' : ''}" data-mtselon>${ST.selOn ? 'Selecting: tap sessions' : 'Select several'}</button><span class="note" style="margin:0">Tap a session to change it${matchMedia('(hover:hover)').matches ? ', or drag it to another slot' : ''}.</span></div>` : ''}
      <div class="card pad tt-card" data-full>${ST.lay === 'tutor' ? byTutor(L) : byTime(L)}</div>
      <div class="tt-key"><span><i style="background:var(--brand)"></i>Term to term</span><span><i style="background:#7c3aed"></i>Fast Track</span><span><i style="background:#0e7490"></i>Holiday</span><span><i style="background:var(--gold,#f4b223)"></i>Changed</span><span><i style="background:var(--ok)"></i>Added or make-up</span><span><i style="background:var(--rd)"></i>Cancelled</span></div>
      ${ST.sel.size ? `<div class="tt-pub" data-full><span class="t"><b>${ST.sel.size} selected</b>change them together</span><button class="btn sm" data-mtbulk="give">Give to…</button><button class="btn sm" data-mtbulk="shift">Move by…</button><button class="btn sm" data-mtbulk="cancel">Cancel…</button><button class="btn sm" data-mtbulk="clear">Clear</button></div>` : ''}
      ${n ? `<div class="tt-pub" data-full><span class="t"><b>${n} change${n === 1 ? '' : 's'} not published</b>for ${Object.keys(store().get('lhq_ttdraft', {}) || {}).length} student(s) · nobody is told until you publish</span><button class="btn n sm" data-mtpub>Publish all</button></div>` : ''}
      <p class="note">The same sessions as every student's and tutor's timetable. Filter the view to see one tutor, subject, level, group or student.</p>`;
  }

  /* ---------- a session: who's in it, change it ---------- */
  const slotOf = k => slots({}).find(x => x.k === k) || slotsAll().find(x => x.k === k);
  function slotsAll(){ const v = ST.view; ST.view = 'all'; const L = slots(); ST.view = v; return L; }
  function openSlot(k, pre){
    const x = slotOf(k); if(!x) return;
    const L = x.st.map(n => stuByName(n) || {name: n, key: nk(n)});
    openSheet(`<div class="hx"><h3>${e(x.sub)} · ${dl(x.date)} ${x.s}–${x.e}</h3><button class="ib" data-close>✕</button></div><p class="sp">${e(x.tutor)} · ${PROGN[x.prog]}${x.cls === 'cx' ? ' · cancelled' : ''}</p>
      <div class="cap">Students · ${L.length}</div><div class="card one">${L.map(s => `<a class="it" href="#student/${encodeURIComponent(s.key)}/tt" data-close><span class="t"><b>${e(s.name)}</b><small>${e([s.level, s.school].filter(Boolean).join(' · '))}</small></span></a>`).join('')}</div>
      ${may() ? `<button class="btn n full" id="mtCh">Change this session</button>` : ''}`);
    const b = document.getElementById('mtCh'); if(b) b.onclick = () => openChange([x], pre);
  }
  /* one sheet for one or several sessions: move (to a day and time, or by some minutes), give to a tutor, cancel */
  function openChange(X, pre = {}){
    const P = per(), isHol = P.kind === 'holiday', one = X.length === 1, x = X[0];
    const F = Object.assign({mode: one ? 'move' : 'give', scope: isHol ? 'period' : 'week', from: x.date, until: isHol ? P.to : [S().addDays(x.date, 27), P.to].sort()[0], who: 'all', pick: new Set(X.flatMap(y => y.st.map(nk))), toD: x.date, toS: x.s, by: 30, tu: x.tutor, why: '', mk: 'no'}, pre);
    const allSt = [...new Set(X.flatMap(y => y.st))];
    const draw = () => {
      const modes = one ? [['move','Move'],['give','Give to'],['cancel','Cancel']] : [['give','Give to'],['shift','Move by'],['cancel','Cancel']];
      openSheet(`<div class="hx"><h3>${one ? `${e(x.sub)} · ${dl(x.date)} ${x.s}` : `${X.length} sessions`}</h3><button class="ib" data-close>✕</button></div><p class="sp">${one ? e(x.tutor) + ' · ' + e(who(x)) : X.map(y => `${e(y.sub)} ${DN[dcOf(y.date)]} ${y.s}`).slice(0, 6).join(' · ')}</p>
        <div class="seg tt-seg" data-mcp="mode">${modes.map(([k, l]) => `<button type="button" class="${F.mode === k ? 'on' : ''}" data-v="${k}">${l}</button>`).join('')}</div><div style="height:10px"></div>
        ${F.mode === 'move' ? `<div class="r2"><label class="f"><span>To</span><input class="in" type="date" id="mcD" value="${F.toD}"></label><label class="f"><span>Starts</span><input class="in" type="time" id="mcS" value="${F.toS}"></label></div>` : ''}
        ${F.mode === 'shift' ? `<label class="f"><span>Move all by</span><select class="in" id="mcBy">${[-60,-45,-30,-15,15,30,45,60,90].map(n => `<option value="${n}"${F.by === n ? ' selected' : ''}>${n > 0 ? '+' : ''}${n} min</option>`).join('')}</select></label>` : ''}
        ${F.mode === 'give' ? `<label class="f"><span>To tutor</span><select class="in" id="mcT">${TT.tutorList().map(t => `<option${nk(t) === nk(F.tu) ? ' selected' : ''}>${e(t)}</option>`).join('')}</select></label>` : ''}
        ${F.mode === 'cancel' ? `<p class="note">Cancelled for the dates below. Book make-ups from each student's timetable, or tap a free box under a tutor.</p>` : ''}
        <label class="f"><span>How far</span></label><div class="mt-reach">${[['week','This week only', dl(x.date)],['from','From now on', 'from a date'],['period','For a period', isHol ? 'the holiday' : 'from – until, then back']].filter(([k]) => !(F.mode === 'cancel' && k === 'from')).map(([k, l, s]) => `<button type="button" class="${F.scope === k ? 'on' : ''}" data-mcs="${k}"><b>${l}</b><small>${s}</small></button>`).join('')}</div>
        ${F.scope !== 'week' ? `<div class="r2" style="margin-top:8px"><label class="f"><span>From</span><input class="in" type="date" id="mcF" value="${F.from}"></label>${F.scope === 'period' ? `<label class="f"><span>Until</span><input class="in" type="date" id="mcU" value="${F.until}"></label>` : '<span></span>'}</div>` : ''}
        ${allSt.length > 1 ? `<label class="f"><span>Who</span></label><div class="seg tt-seg" data-mcp="who"><button type="button" class="${F.who === 'all' ? 'on' : ''}" data-v="all">All ${allSt.length}</button><button type="button" class="${F.who === 'pick' ? 'on' : ''}" data-v="pick">Pick…</button></div>
          ${F.who === 'pick' ? `<div class="card one" style="margin-top:8px">${allSt.map(n => `<label class="it" style="cursor:pointer"><input type="checkbox" data-mck="${e(nk(n))}"${F.pick.has(nk(n)) ? ' checked' : ''}> <span class="t"><b>${e(n)}</b></span></label>`).join('')}</div>` : ''}` : ''}
        <label class="f" style="margin-top:8px"><span>Why <small>(they see this)</small></span><input class="in" id="mcY" value="${e(F.why)}"></label>
        <div id="mcChk"></div><button class="btn n full" id="mcGo" style="margin-top:10px">Add to draft</button><p class="note" style="margin-top:8px">Nothing is sent yet. Publish all when you're done.</p>`);
      const sh = document.getElementById('sheet'), rd = () => { const v = id => { const el = sh.querySelector('#' + id); return el ? el.value : undefined; };
        if(v('mcD') !== undefined) F.toD = v('mcD'); if(v('mcS') !== undefined) F.toS = v('mcS'); if(v('mcBy') !== undefined) F.by = +v('mcBy'); if(v('mcT') !== undefined) F.tu = v('mcT');
        if(v('mcF') !== undefined) F.from = v('mcF'); if(v('mcU') !== undefined) F.until = v('mcU'); if(v('mcY') !== undefined) F.why = v('mcY'); };
      sh.querySelectorAll('[data-mcp] button').forEach(b => b.onclick = () => { rd(); F[b.parentElement.dataset.mcp] = b.dataset.v; if(F.mode === 'cancel' && F.scope === 'from') F.scope = 'week'; draw(); });
      sh.querySelectorAll('[data-mcs]').forEach(b => b.onclick = () => { rd(); F.scope = b.dataset.mcs; draw(); });
      sh.querySelectorAll('[data-mck]').forEach(c => c.onchange = () => { if(c.checked) F.pick.add(c.dataset.mck); else F.pick.delete(c.dataset.mck); });
      sh.querySelectorAll('input,select').forEach(i => i.addEventListener('change', () => { rd(); chk(); }));
      const chk = () => { const el = sh.querySelector('#mcChk'); if(!el) return; if(!one || F.mode === 'cancel'){ el.innerHTML = ''; return; }
        const s0 = stuByName(x.st[0]); if(!s0) return; const len = mins(x.e) - mins(x.s), d = F.mode === 'move' ? F.toD : x.date, st = F.mode === 'move' ? F.toS : x.s, tu = F.mode === 'give' ? F.tu : x.tutor;
        const L = TT.clashes(s0, d, st, hm(mins(st) + len), tu, x.ses); el.innerHTML = L.length ? `<div class="tt-warn"><b>${e(L[0])}</b>${L.slice(1).map(e).join('<br>')}</div>` : '<div class="tt-ok">✓ Free · within opening hours</div>'; };
      chk();
      sh.querySelector('#mcGo').onclick = () => { rd(); const r = build(X, F); if(typeof r === 'string') return toast(r); closeSheet(); ST.sel.clear(); rerender(); toast(`Added to the draft · ${r} change${r === 1 ? '' : 's'}`); };
    };
    draw();
  }
  /* the current pattern of a student's subject on a date (with the draft's changes) */
  function patOf(name, sub, d){ const key = nk(name), C = TT.previewCards(name, TT.draftOf(key).items);
    const c = C.filter(c => nk(c.student) === key && c.periodEnd >= d && c.periodStart <= S().addDays(d, 60) && (c.subjects || []).some(y => nk(y.name) === nk(sub))).sort((a, b) => a.periodStart.localeCompare(b.periodStart))[0];
    const x = c && c.subjects.find(y => nk(y.name) === nk(sub)); if(!x) return null; const P = S().pat(x, d), times = {}; (P.days || []).forEach(dd => { times[dd] = S().timesOf(P, dd); });
    return {days: (P.days || []).slice(), times, tutor: P.tutor || x.tutor || ''}; }
  const cardOn = (name, sub, d) => cardsAll().some(c => nk(c.student) === nk(name) && c.periodStart <= d && c.periodEnd >= d && (c.subjects || []).some(y => nk(y.name) === nk(sub)));
  function build(X, F){
    const g = 'm' + Date.now().toString(36), why = (F.why || '').trim(); let n = 0;
    const add = (name, it) => { const key = nk(name), D = TT.draftOf(key); D.items = D.items.concat([Object.assign({gid: g, stName: name, why}, it)]); TT.setDraft(key, D); n++; };
    const who = st => F.who === 'pick' ? st.filter(s => F.pick.has(nk(s))) : st;
    if(F.scope !== 'week' && (!F.from || (F.scope === 'period' && (!F.until || F.until < F.from)))) return 'Check the dates.';
    for(const x of X){ const len = mins(x.e) - mins(x.s), dc = dcOf(x.date);
      const ns = F.mode === 'move' ? F.toS : F.mode === 'shift' ? hm(mins(x.s) + F.by) : x.s, nd = F.mode === 'move' ? F.toD : x.date, ne = hm(mins(ns) + len), ndc = dcOf(nd), tu = F.mode === 'give' ? F.tu : x.tutor;
      for(const name of who(x.st)){
        if(F.mode === 'cancel'){
          if(F.scope === 'week') add(name, {kind: 'cancel', sub: x.sub, d: x.date, s: x.s, tutor: x.tutor, tutors: [x.tutor], text: `${x.sub} ${dl(x.date)} ${x.s} cancelled`});
          else { let n0 = 0; for(let d = F.from; d <= F.until; d = S().addDays(d, 1)){ if(dcOf(d) !== dc) continue;
              add(name, {kind: 'cancel', sub: x.sub, d, s: x.s, tutor: x.tutor, tutors: n0 ? [] : [x.tutor], quiet: n0 ? 1 : 0, text: n0 ? `${x.sub} ${dl(d)} ${x.s} cancelled` : `${x.sub} ${DN[dc]}s ${x.s} cancelled ${ds(F.from)} – ${ds(F.until)}`}); n0++; } }
          continue; }
        if(F.scope === 'week'){
          if(F.mode === 'give') add(name, {kind: 'tutor', sub: x.sub, d: x.date, s: x.s, tutor: tu, tutors: [x.tutor, tu], text: `${x.sub} ${dl(x.date)} with ${tu} (was ${x.tutor}) · this week only`});
          else add(name, {kind: 'move', sub: x.sub, d: x.date, s: x.s, tutor: x.tutor, to: {d: nd, s: ns, e: ne}, tutors: [x.tutor], text: `${x.sub} moved ${dl(x.date)} ${x.s} → ${dl(nd)} ${ns}–${ne} · this week only`});
          continue; }
        const P = patOf(name, x.sub, F.from); if(!P) return `${name}: ${x.sub} isn't on a card for ${ds(F.from)}.`;
        const before = JSON.parse(JSON.stringify(P));
        if(F.mode === 'move' || F.mode === 'shift'){ P.days = P.days.filter(d => d !== dc).concat(P.days.includes(ndc) && ndc !== dc ? [] : [ndc]); delete P.times[dc]; P.times[ndc] = {s: ns, e: ne}; }
        const label = F.mode === 'give' ? `${x.sub} with ${tu} (was ${x.tutor})` : `${x.sub} ${DN[ndc]} ${ns}–${ne} (was ${DN[dc]} ${x.s})`;
        add(name, {kind: 'pattern', sub: x.sub, from: F.from, days: [...new Set(P.days)], times: P.times, tutor: F.mode === 'give' ? tu : null, tutors: [x.tutor, tu], text: `${label} · ${F.scope === 'period' ? `${ds(F.from)} – ${ds(F.until)}, then back` : 'from ' + dl(F.from)}`});
        if(F.scope === 'period' && patOf(name, x.sub, S().addDays(F.until, 1)) && cardOn(name, x.sub, S().addDays(F.until, 1))) add(name, {kind: 'pattern', sub: x.sub, from: S().addDays(F.until, 1), days: before.days, times: before.times, tutor: F.mode === 'give' ? before.tutor : null, tutors: [], quiet: 1, text: `${x.sub} back to the usual from ${dl(S().addDays(F.until, 1))}`});
      }
    }
    return n;
  }

  /* ---------- add a session in a free box ---------- */
  function openFree(t, d, s0, e0){
    const studs = (HD.students() || []).filter(s => s.cur).sort((a, b) => a.name.localeCompare(b.name)), P = per(), isHol = P.kind === 'holiday';
    const F = {for: 'st', st: '', g: '', sub: '', scope: isHol ? 'period' : 'once', from: d, until: isHol ? P.to : [S().addDays(d, 27), P.to].sort()[0]};
    const draw = () => { const subs = F.for === 'g' ? [...new Set(((groups().find(g => g.id === F.g) || {}).st || []).flatMap(k => TT.subjectsOf((stuByName(k) || {name: k}).name).map(x => x.sub)))] : F.st ? TT.subjectsOf((studs.find(s => s.key === F.st) || {}).name).map(x => x.sub) : [];
      openSheet(`<div class="hx"><h3>Add a session</h3><button class="ib" data-close>✕</button></div><p class="sp">${e(t)} · ${dl(d)} · ${s0}–${e0} (free)</p>
        <div class="seg tt-seg" data-mfp="for"><button type="button" class="${F.for === 'st' ? 'on' : ''}" data-v="st">A student</button><button type="button" class="${F.for === 'g' ? 'on' : ''}" data-v="g">A group</button></div>
        <label class="f" style="margin-top:8px"><span>${F.for === 'g' ? 'Group' : 'Student'}</span><select class="in" id="mfW"><option value="">Choose…</option>${F.for === 'g' ? groups().map(g => `<option value="${g.id}"${F.g === g.id ? ' selected' : ''}>${e(g.name)} · ${(g.st || []).length}</option>`).join('') : studs.map(s => `<option value="${s.key}"${F.st === s.key ? ' selected' : ''}>${e(s.name)}${s.level ? ' · ' + e(s.level) : ''}</option>`).join('')}</select></label>
        <label class="f"><span>Subject</span><select class="in" id="mfSub">${subs.length ? subs.map(x => `<option${x === F.sub ? ' selected' : ''}>${e(x)}</option>`).join('') : '<option value="">Choose the student first</option>'}</select></label>
        <label class="f"><span>How far</span></label><div class="mt-reach">${[['once','Just this once','e.g. a make-up'],['from','Every week','from a date'],['period','For a period','from – until']].map(([k, l, s]) => `<button type="button" class="${F.scope === k ? 'on' : ''}" data-mfs="${k}"><b>${l}</b><small>${s}</small></button>`).join('')}</div>
        ${F.scope !== 'once' ? `<div class="r2" style="margin-top:8px"><label class="f"><span>From</span><input class="in" type="date" id="mfF" value="${F.from}"></label>${F.scope === 'period' ? `<label class="f"><span>Until</span><input class="in" type="date" id="mfU" value="${F.until}"></label>` : '<span></span>'}</div>` : ''}
        <div id="mfChk"></div><button class="btn n full" id="mfGo" style="margin-top:10px">Add to draft</button>`);
      const sh = document.getElementById('sheet'), rd = () => { const w = sh.querySelector('#mfW').value; if(F.for === 'g') F.g = w; else F.st = w; const sb = sh.querySelector('#mfSub'); F.sub = sb ? sb.value : ''; const f = sh.querySelector('#mfF'), u = sh.querySelector('#mfU'); if(f) F.from = f.value; if(u) F.until = u.value; };
      sh.querySelectorAll('[data-mfp] button').forEach(b => b.onclick = () => { rd(); F.for = b.dataset.v; draw(); });
      sh.querySelectorAll('[data-mfs]').forEach(b => b.onclick = () => { rd(); F.scope = b.dataset.mfs; draw(); });
      sh.querySelector('#mfW').onchange = () => { rd(); F.sub = ''; draw(); };
      sh.querySelector('#mfGo').onclick = () => { rd(); const names = F.for === 'g' ? ((groups().find(g => g.id === F.g) || {}).st || []).map(k => (stuByName(k) || {name: k}).name) : F.st ? [(studs.find(s => s.key === F.st) || {}).name] : [];
        if(!names.length || !F.sub) return toast('Choose who and the subject.');
        const g = 'm' + Date.now().toString(36), dc = dcOf(d); let n = 0;
        for(const name of names){ const key = nk(name), D = TT.draftOf(key);
          if(F.scope === 'once'){ D.items.push({gid: g, stName: name, kind: 'add', sub: F.sub, d, s: s0, e: e0, tutor: t, tutors: [t], text: `${F.sub} added ${dl(d)} ${s0}–${e0} with ${t}`}); n++; }
          else { const P = patOf(name, F.sub, F.from); if(!P){ toast(`${name}: ${F.sub} isn't on a card for ${ds(F.from)}.`); continue; } const before = JSON.parse(JSON.stringify(P));
            P.times[dc] = {s: s0, e: e0}; P.days = [...new Set(P.days.concat([dc]))];
            D.items.push({gid: g, stName: name, kind: 'pattern', sub: F.sub, from: F.from, days: P.days, times: P.times, tutor: null, tutors: [t], text: `${F.sub} also ${DN[dc]}s ${s0}–${e0} · ${F.scope === 'period' ? `${ds(F.from)} – ${ds(F.until)}` : 'from ' + dl(F.from)}`}); n++;
            if(F.scope === 'period' && cardOn(name, F.sub, S().addDays(F.until, 1))) D.items.push({gid: g, stName: name, kind: 'pattern', sub: F.sub, from: S().addDays(F.until, 1), days: before.days, times: before.times, tutor: null, tutors: [], quiet: 1, text: `${F.sub} back to the usual from ${dl(S().addDays(F.until, 1))}`}); }
          TT.setDraft(key, D); }
        closeSheet(); rerender(); if(n) toast(`Added to the draft · ${n}`); };
    };
    draw();
  }
  async function publishAll(btn){
    const keys = Object.keys(store().get('lhq_ttdraft', {}) || {}); if(!keys.length) return; btn.disabled = true; let ok = 0, bad = [];
    for(const k of keys){ btn.textContent = `Publishing ${ok + bad.length + 1} of ${keys.length}…`; try{ await TT.publishKey(k); ok++; }catch(err){ bad.push(k + ': ' + (err.message || 'failed')); } }
    try{ await hub.pull(); }catch(err){} rerender(); toast(bad.length ? `Published ${ok}; ${bad.length} not: ${bad[0]}` : `Published for ${ok} student${ok === 1 ? '' : 's'} · everyone involved told`);
  }

  /* ---------- the run-up to a holiday: term cards end at the holiday or continue after it ---------- */
  function holCards(h){ return cardsAll().filter(c => (!c.tt || c.tt === 'term') && c.periodStart < h.from && c.periodEnd >= h.from && !c.holDone); }
  function holPrep(h){ const L = holCards(h), nFt = new Set(cardsAll().filter(c => c.tt === 'fast' && c.periodEnd >= h.from && c.periodStart <= h.to).map(c => nk(c.student))).size, nH = new Set(cardsAll().filter(c => c.tt === 'hol' && c.periodStart <= h.to && c.periodEnd >= h.from).map(c => nk(c.student))).size;
    return `<div class="mt-ban hol" data-full><b>${e(h.name)} · ${ds(h.from)} – ${ds(h.to)} · starts in ${Math.round((S().parse(h.from) - S().parse(today())) / 864e5)} days</b>
      ${L.length ? `${L.length} term card${L.length === 1 ? '' : 's'} run past ${ds(S().addDays(h.from, -1))}: choose for each whether it ends at the holiday or continues after it. ` : 'No term cards cross the holiday. '}${nFt} Fast Track and ${nH} holiday students carry on: open the Holiday master to restructure Fast Track.
      <div class="acts" style="margin-top:8px">${L.length ? `<button class="btn sm" data-mthol="${h.from}|${h.to}">Term cards · ${L.length}</button>` : ''}<button class="btn sm" data-mtper="${h.kind}:${h.from}">Open the Holiday master</button></div></div>`; }
  function openHolCards(from, to){
    const h = {from, to}, L = holCards(h), len = Math.round((S().parse(to) - S().parse(from)) / 864e5) + 1;
    const left = c => (c.subjects || []).reduce((n, x) => { let k = 0; for(let d = from; d <= c.periodEnd; d = S().addDays(d, 1)) if(S().daysOn(x, d).includes(dcOf(d))) k++; return n + k; }, 0);
    openSheet(`<div class="hx"><h3>Term cards and the holiday</h3><button class="ib" data-close>✕</button></div><p class="sp">Holiday ${ds(from)} – ${ds(to)} · ${len} days</p>
      <div class="card one">${L.map(c => `<div class="it" style="flex-wrap:wrap"><span class="t" style="min-width:180px"><b>${e(c.student)} · ${e(c.number || '')}</b><small>to ${ds(c.periodEnd)} · ${left(c)} sessions fall in the holiday</small></span>
        <button class="btn sm" data-hc="${e(c.id)}|end">End ${ds(S().addDays(from, -1))}</button><button class="btn sm n" data-hc="${e(c.id)}|cont">Continue · to ${ds(S().addDays(c.periodEnd, len))}</button></div>`).join('') || '<p class="empty">None left.</p>'}</div>
      <p class="note">End: the card stops before the holiday; the sessions left are settled (credit or refund) or carried to the next card. Continue: the end date moves after the holiday and sessions resume when term starts. The family is told either way.</p>`);
    document.querySelectorAll('[data-hc]').forEach(b => b.onclick = async () => { const [id, how] = b.dataset.hc.split('|'); b.disabled = true;
      try{ const r = await hub.api('tt', {method: 'POST', body: JSON.stringify({action: 'holcard', id, how, from, to})}); await hub.pull(); toast(r.text || 'Done'); openHolCards(from, to); }catch(err){ b.disabled = false; toast(err.message); } });
  }

  /* ---------- groups: students who share a timetable ---------- */
  function groupsPage(){ const G = groups();
    return `${typeof crumb === 'function' ? crumb('#master', 'Master timetable') : ''}<div class="ph"><div class="tt"><h1>Groups</h1><p>Students who share a timetable</p></div>${may() ? '<div class="acts"><button class="btn n sm" data-grnew>+ New group</button></div>' : ''}</div>
      <div class="card one">${G.map(g => `<button type="button" class="it" data-grop="${g.id}"><span class="t"><b>${e(g.name)}</b><small>${(g.st || []).length} students · ${e(PROGN[g.prog] || 'Any programme')}</small></span><span class="chev">›</span></button>`).join('') || '<p class="empty">No groups yet. A group is, say, a Fast Track intake: change its session once and choose all of them or only some.</p>'}</div>
      <p class="note">On the master, choose View › Group to see only a group's sessions. A student in a group can still have their own extra sessions.</p>`; }
  function openGroup(id){
    const G = store().get('lhq_groups', {}) || {}, g = Object.assign({id: id || 'g' + Date.now().toString(36), name: '', prog: 'ft', st: []}, G[id] || {}), sel = new Set(g.st), studs = (HD.students() || []).filter(s => s.cur || sel.has(s.key)).sort((a, b) => a.name.localeCompare(b.name));
    openSheet(`<div class="hx"><h3>${id ? 'Group' : 'New group'}</h3><button class="ib" data-close>✕</button></div>
      <label class="f"><span>Name</span><input class="in" id="grN" value="${e(g.name)}" placeholder="e.g. Fast Track · January intake"></label>
      <label class="f"><span>Programme</span><select class="in" id="grP">${[['ft','Fast Track'],['term','Term to term'],['hol','Holiday'],['','Any']].map(([k, l]) => `<option value="${k}"${g.prog === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="f"><span>Students · <b id="grC">${sel.size}</b></span><input class="in" id="grQ" placeholder="Find a student"></label>
      <div class="card one" style="max-height:300px;overflow:auto">${studs.map(s => `<label class="it" data-grs="${e(nk(s.name))}" style="cursor:pointer"><input type="checkbox" value="${e(s.key)}"${sel.has(s.key) ? ' checked' : ''}> <span class="t"><b>${e(s.name)}</b><small>${e(s.level || '')}</small></span></label>`).join('')}</div>
      <div class="r2" style="margin-top:10px">${id ? '<button class="btn" id="grDel" style="color:var(--rd)">Remove group</button>' : '<span></span>'}<button class="btn n" id="grGo">Save</button></div>`);
    const sh = document.getElementById('sheet');
    sh.querySelector('#grQ').oninput = ev => { const q = nk(ev.target.value); sh.querySelectorAll('[data-grs]').forEach(r => { r.hidden = q && !r.dataset.grs.includes(q); }); };
    sh.querySelectorAll('[data-grs] input').forEach(c => c.onchange = () => { if(c.checked) sel.add(c.value); else sel.delete(c.value); sh.querySelector('#grC').textContent = sel.size; });
    const save = v => { const A = Object.assign({}, store().get('lhq_groups', {}) || {}); if(v) A[g.id] = v; else delete A[g.id]; store().set('lhq_groups', A); closeSheet(); rerender(); };
    sh.querySelector('#grGo').onclick = () => { const name = sh.querySelector('#grN').value.trim(); if(!name) return toast('Name the group.'); if(sel.size < 2) return toast('A group needs at least 2 students.');
      save(Object.assign({}, g, {name, prog: sh.querySelector('#grP').value, st: [...sel], at: Date.now(), by: (window.me ? me() : {}).name})); toast('Saved'); };
    const del = sh.querySelector('#grDel'); if(del) del.onclick = () => { if(confirm('Remove this group? Students and their sessions stay as they are.')) save(null); };
  }

  /* ---------- schools' calendars and what's coming ---------- */
  const SCK = 'lhq_schcal', KINDS = [['end','Term ends'],['hol','Holiday'],['half','Half term'],['start','Term starts'],['exams','Exams']];
  function schoolList(){ const R = store().get('lhq_students', {}) || {}, by = new Map();
    (HD.students() || []).forEach(s => { const sc = ((R[s.key] || {}).school || s.school || '').trim(); if(!sc) return; const k = nk(sc); if(!by.has(k)) by.set(k, {k, name: sc, st: [], cur: 0}); const o = by.get(k); o.st.push(s); if(s.cur && (!s.cur.inv.periodEnd || s.cur.inv.periodEnd >= today())) o.cur++; });
    Object.keys(store().get(SCK, {}) || {}).forEach(k => { if(!by.has(k)) by.set(k, {k, name: ((store().get(SCK, {}) || {})[k] || {}).name || k, st: [], cur: 0}); });
    return [...by.values()].sort((a, b) => b.cur - a.cur || a.name.localeCompare(b.name)); }
  const calOfSchool = k => (((store().get(SCK, {}) || {})[k] || {}).d || []).slice().sort((a, b) => (a.from || '').localeCompare(b.from || ''));
  function coming(days = 70){ const t = today(), end = S().addDays(t, days), out = [];
    schoolList().forEach(sc => calOfSchool(sc.k).forEach(x => { if(!x.from || x.from < t || x.from > end) return; const n = sc.cur, Y = sc.st.filter(s => s.cur && /1[01]|12|13/.test(s.level || '')).length;
      const job = x.kind === 'end' || x.kind === 'hol' ? 'Market the holiday programme to their parents · plan holiday sessions' : x.kind === 'half' ? 'Offer half-term catch-up sessions' : x.kind === 'start' ? 'Send renewal quotes before term · term-to-term resumes' : x.kind === 'exams' ? `Offer Exam Drill in the weeks before${Y ? ` · ${Y} exam-year students` : ''}` : '';
      out.push({d: x.from, text: `${sc.name} · ${(KINDS.find(k => k[0] === x.kind) || ['', 'Date'])[1].toLowerCase()} ${ds(x.from)}${x.to && x.to !== x.from ? ' – ' + ds(x.to) : ''} · ${n} student${n === 1 ? '' : 's'}`, job, k: sc.k}); }));
    return out.sort((a, b) => a.d.localeCompare(b.d)); }
  function comingCard(max){ const L = coming(); if(!L.length) return '';
    return `<div class="h2">Coming up from the schools <em>${L.length}</em></div><div class="card one">${L.slice(0, max || 8).map(x => `<a class="it" href="#schoolcal"><span class="t"><b>${e(x.text)}</b><small>${e(x.job)}</small></span><span class="tt-stamp">${Math.max(0, Math.round((S().parse(x.d) - S().parse(today())) / 864e5))} days</span></a>`).join('')}</div>`; }
  function schoolPage(){ const L = schoolList(), H = S().cal().cal.filter(p => p.kind === 'holiday' && p.to >= today()).slice(0, 2);
    const offs = L.map(sc => calOfSchool(sc.k).find(x => (x.kind === 'end' || x.kind === 'hol') && x.from >= today())).filter(Boolean), nxt = H[0];
    const sugg = nxt && offs.length ? (() => { const before = offs.filter(x => x.from < nxt.from).length; return `<div class="tt-amb"><b>LHQ's next holiday: ${ds(nxt.from)} – ${ds(nxt.to)}</b>${before} of ${offs.length} schools with dates close before it. Change LHQ's dates in Settings › School terms; students whose school closes earlier can be added to holiday sessions from the Holiday master.</div>`; })() : '';
    return `${typeof crumb === 'function' ? crumb('#master', 'Master timetable') : ''}<div class="ph"><div class="tt"><h1>Schools' calendars</h1><p>Each school our students attend, with its terms, holidays and exams</p></div></div>
      ${sugg}${comingCard(12)}<div class="h2">Schools <em>${L.length}</em></div><div class="card one">${L.map(sc => { const c = calOfSchool(sc.k), nx = c.find(x => x.from >= today());
        return `<button type="button" class="it" data-sco="${e(sc.k)}"><span class="t"><b>${e(sc.name)}</b><small>${sc.cur} current student${sc.cur === 1 ? '' : 's'} · ${c.length ? `${c.length} dates${nx ? ' · next: ' + (KINDS.find(k => k[0] === nx.kind) || ['', ''])[1].toLowerCase() + ' ' + ds(nx.from) : ''}` : 'no dates yet'}</small></span><span class="chev">›</span></button>`; }).join('') || '<p class="empty">Add each student\'s school on their details page first.</p>'}</div>
      <p class="note">The BDO or admin enters each school's dates from its circular. The jobs go to whoever does them: holiday sessions to admin, marketing to the BDO.</p>`; }
  function openSchool(k){
    const A = store().get(SCK, {}) || {}, sc = schoolList().find(x => x.k === k) || {k, name: k}, rows = calOfSchool(k).map(x => Object.assign({}, x));
    const draw = () => { openSheet(`<div class="hx"><h3>${e(sc.name)}</h3><button class="ib" data-close>✕</button></div><p class="sp">${(sc.st || []).length} students · this school's dates</p>
      <div class="card one">${rows.map((x, i) => `<div class="it" style="flex-wrap:wrap;gap:6px"><select class="in" data-sk="${i}" style="flex:1;min-width:130px">${KINDS.map(([v, l]) => `<option value="${v}"${x.kind === v ? ' selected' : ''}>${l}</option>`).join('')}</select><input class="in" type="date" data-sf="${i}" value="${e(x.from || '')}" style="flex:1;min-width:130px"><input class="in" type="date" data-su="${i}" value="${e(x.to || '')}" style="flex:1;min-width:130px" aria-label="Until (optional)"><button class="ib" data-sr="${i}" aria-label="Remove">✕</button></div>`).join('') || '<p class="empty">No dates yet.</p>'}</div>
      <div class="acts" style="margin-top:8px"><button class="btn sm" id="scAdd">+ A date</button><select class="in" id="scCopy" style="width:auto"><option value="">Copy another school's dates…</option>${schoolList().filter(x => x.k !== k && calOfSchool(x.k).length).map(x => `<option value="${e(x.k)}">${e(x.name)}</option>`).join('')}</select></div>
      <button class="btn n full" id="scGo" style="margin-top:12px">Save</button>`);
      const sh = document.getElementById('sheet'), rd = () => rows.forEach((x, i) => { x.kind = sh.querySelector(`[data-sk="${i}"]`).value; x.from = sh.querySelector(`[data-sf="${i}"]`).value; x.to = sh.querySelector(`[data-su="${i}"]`).value; });
      sh.querySelector('#scAdd').onclick = () => { rd(); rows.push({kind: 'end', from: '', to: ''}); draw(); };
      sh.querySelectorAll('[data-sr]').forEach(b => b.onclick = () => { rd(); rows.splice(+b.dataset.sr, 1); draw(); });
      sh.querySelector('#scCopy').onchange = ev => { if(!ev.target.value) return; rd(); calOfSchool(ev.target.value).forEach(x => rows.push(Object.assign({}, x))); draw(); };
      sh.querySelector('#scGo').onclick = () => { rd(); const B = Object.assign({}, store().get(SCK, {}) || {}); B[k] = {name: sc.name, d: rows.filter(x => x.from).map(x => ({kind: x.kind, from: x.from, to: x.to || ''})), at: Date.now()}; store().set(SCK, B); closeSheet(); rerender(); toast('Saved'); };
    };
    draw();
  }

  /* ---------- download the view ---------- */
  function download(){ const L = slots(), P = per(), mon = weekMon(), days = DC.map((dc, i) => ({dc, d: S().addDays(mon, i)})).filter(D => D.d >= P.from && D.d <= P.to && L.some(x => x.date === D.d));
    const rows = [...new Map(L.map(x => [x.s + '|' + x.e, {s: x.s, e: x.e}])).values()].sort((p, q) => mins(p.s) - mins(q.s)), sel = document.getElementById('mtView'), vname = sel ? sel.options[sel.selectedIndex].text : 'Everyone';
    const body = rows.map(r => `<tr><td>${r.s}–${r.e}</td>${days.map(D => `<td>${L.filter(x => x.date === D.d && x.s === r.s && x.e === r.e).map(x => `<div class="c ${x.prog}"><b>${e(x.sub)}</b><span>${e(first(x.tutor))} · ${e(who(x))}</span></div>`).join('')}</td>`).join('')}</tr>`).join('');
    const land = days.length >= 6, w = window.open('', '_blank'); if(!w) return toast('Allow pop-ups to download.');
    w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Master timetable · ${e(vname)}</title><style>body{font-family:-apple-system,"Segoe UI",Roboto,Arial,sans-serif;color:#14213d;margin:0;padding:18px}h1{font-size:18px;color:#073763;margin:0}p{color:#6b7585;font-size:11px;margin:2px 0 10px}
      table{width:100%;border-collapse:collapse;table-layout:fixed}th{font-size:10px;text-transform:uppercase;color:#6b7585;text-align:left;border-bottom:2px solid #073763;padding:4px}th:first-child{width:72px}td{border-bottom:1px solid #e4e7ec;padding:3px;vertical-align:top;font-size:10px}td:first-child{font-weight:800;color:#6b7585}
      .c{border-left:3px solid #073763;background:#fafbfc;border-radius:3px;padding:2px 4px;margin-bottom:2px}.c.ft{border-left-color:#7c3aed}.c.hol{border-left-color:#0e7490}.c b{display:block;font-size:10px}.c span{color:#6b7585;font-size:9px}
      @page{size:A4 ${land ? 'landscape' : 'portrait'};margin:10mm}</style></head><body><h1>LHQ · Master timetable · ${e(vname)}</h1><p>${P.kind === 'holiday' ? 'Holiday' : 'Term to term'} · week of ${ds(mon)} ${mon.slice(0, 4)} · tentative</p>
      <table><tr><th>Time</th>${days.map(D => `<th>${DN[D.dc]} ${+D.d.slice(8)}</th>`).join('')}</tr>${body}</table><script>setTimeout(function(){print()},300)<\/script></body></html>`); w.document.close(); }

  /* ---------- clicks, drags ---------- */
  let dragK = null;
  document.addEventListener('click', ev => {
    const t = ev.target.closest('[data-mts],[data-mtedit],[data-mtlay],[data-mtday],[data-mtpick],[data-mtfree],[data-mtpub],[data-mtselon],[data-mtbulk],[data-mtdl],[data-mthol],[data-mtper],[data-grnew],[data-grop],[data-sco]'); if(!t) return;
    const D = t.dataset;
    if(D.mts){ if(ST.edit && ST.selOn){ ST.sel.has(D.mts) ? ST.sel.delete(D.mts) : ST.sel.add(D.mts); rerender(); return; } if(ST.edit && may()){ const x = slotOf(D.mts); if(x) openChange([x]); return; } openSlot(D.mts); return; }
    if(t.hasAttribute('data-mtedit')){ ST.edit = !ST.edit; ST.selOn = false; ST.sel.clear(); rerender(); return; }
    if(D.mtlay){ ST.lay = D.mtlay; rerender(); return; }
    if(D.mtday != null){ ST.dayI = +D.mtday; const box = t.closest('.tt-phone'); box.querySelectorAll('[data-mtday]').forEach(b => b.classList.toggle('on', b === t)); box.querySelectorAll('[data-mtdd]').forEach(d => { d.hidden = +d.dataset.mtdd !== ST.dayI; }); return; }
    if(D.mtpick != null){ ST.day = +D.mtpick; rerender(); return; }
    if(D.mtfree){ if(!may()) return; const [tu, d, s0, e0] = D.mtfree.split('|'); openFree(tu, d, s0, e0); return; }
    if(t.hasAttribute('data-mtpub')) return publishAll(t);
    if(t.hasAttribute('data-mtselon')){ ST.selOn = !ST.selOn; if(!ST.selOn) ST.sel.clear(); rerender(); return; }
    if(D.mtbulk){ if(D.mtbulk === 'clear'){ ST.sel.clear(); rerender(); return; } const X = slotsAll().filter(x => ST.sel.has(x.k)); if(!X.length) return; openChange(X, {mode: D.mtbulk}); return; }
    if(t.hasAttribute('data-mtdl')) return download();
    if(D.mthol){ const [f, u] = D.mthol.split('|'); openHolCards(f, u); return; }
    if(D.mtper){ ST.per = D.mtper; ST.week = 'this'; rerender(); return; }
    if(t.hasAttribute('data-grnew')) return openGroup('');
    if(D.grop){ if(may()) openGroup(D.grop); else { ST.view = 'g:' + D.grop; location.hash = '#master'; } return; }
    if(D.sco){ if(may() || (window.HD && (HD.can('bdo') || HD.can('students')))) openSchool(D.sco); return; }
  });
  document.addEventListener('change', ev => { const id = ev.target.id;
    if(id === 'mtPer'){ ST.per = ev.target.value; ST.week = 'this'; rerender(); } if(id === 'mtView'){ ST.view = ev.target.value; rerender(); } if(id === 'mtWeek'){ ST.week = ev.target.value; rerender(); }
    if(id === 'mtTutorPick'){ ST.dayI = +ev.target.value; rerender(); } });
  document.addEventListener('dragstart', ev => { const c = ev.target.closest && ev.target.closest('[data-mts]'); if(!c || !ST.edit) return; dragK = c.dataset.mts; ev.dataTransfer.effectAllowed = 'move'; try{ ev.dataTransfer.setData('text/plain', dragK); }catch(err){} });
  document.addEventListener('dragover', ev => { const c = ev.target.closest && ev.target.closest('[data-mtdrop]'); if(!c || !dragK) return; ev.preventDefault(); document.querySelectorAll('.mt-cell.target').forEach(x => x.classList.remove('target')); c.classList.add('target'); });
  document.addEventListener('drop', ev => { const c = ev.target.closest && ev.target.closest('[data-mtdrop]'); if(!c || !dragK) return; ev.preventDefault(); const [d, s0] = c.dataset.mtdrop.split('|'), x = slotOf(dragK); dragK = null; c.classList.remove('target'); if(x) openChange([x], {mode: 'move', toD: d, toS: s0}); });
  document.addEventListener('dragend', () => { dragK = null; document.querySelectorAll('.mt-cell.target').forEach(x => x.classList.remove('target')); });

  /* tutors: the master, read only, from the server (other tutors' students' names hidden unless LHQ shows them) */
  let TD = null, TW = 0;
  async function tutorFetch(){ const w = TW; try{ TD = Object.assign(await hub.api('master?w=' + w), {w}); }catch(err){ TD = {err: err.message, w}; } rerender(); }
  function tutorPage(){
    if(!TD || TD.w !== TW){ if(!TD || !TD.loading){ TD = {loading: 1, w: TW}; tutorFetch(); } return '<p class="empty">Getting the master timetable…</p>'; }
    if(TD.loading) return '<p class="empty">Getting the master timetable…</p>'; if(TD.err) return `<p class="empty">${e(TD.err)}</p>`;
    const L = (TD.slots || []).map(x => Object.assign({k: x.date + x.s + x.tutor + x.sub, prog: x.prog || 'term', cls: x.cx ? 'cx' : ''}, x));
    const mon = TD.mon, P = {from: mon, to: S().addDays(mon, 6)};
    return `<div class="mt-f"><div class="seg">${[0, 1, 2].map(i => `<button class="${TW === i ? 'on' : ''}" data-mtw="${i}">${['This week', 'Next week', 'In 2 weeks'][i]}</button>`).join('')}</div></div>
      ${TD.hol ? `<div class="mt-ban hol"><b>${e(TD.hol.name)} · ${ds(TD.hol.from)} – ${ds(TD.hol.to)}</b>Term-to-term sessions pause. Fast Track and holiday students carry on.</div>` : ''}
      <div class="card pad tt-card" data-full>${byTime(L, {ro: 1, mon, P})}</div>
      <div class="tt-key"><span><i style="background:var(--brand)"></i>Term to term</span><span><i style="background:#7c3aed"></i>Fast Track</span><span><i style="background:#0e7490"></i>Holiday</span><span><i style="background:var(--gold,#f4b223)"></i>Yours</span></div>
      <p class="note">Read only. Ask LHQ to change a session from your own timetable.${TD.hidden ? " Other tutors' students' names are hidden." : ''}</p>`; }
  document.addEventListener('click', ev => { const b = ev.target.closest('[data-mtw]'); if(!b) return; TW = +b.dataset.mtw; TD = null; rerender(); });

  return {tutorPage, page, groupsPage, schoolPage, comingCard, coming, holPrep, periods};
})();

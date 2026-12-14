/* LHQ Hub › Settings › Programmes (Mockup 42 frame 1, approved 9 Dec 2026). The Director sets up each programme: who it's for,
   subjects, runs or intakes with their cohorts, places per group, when families see the card, when requests close, the line on
   every quote, the programme's page, whether it uses ARS and SRAs, and which goals and times it fits. The fee is for LHQ's
   quotes only: families never see a price. Saved in lhq_settings.progs (Director only). */
window.PGMUI = (function(){
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const today = () => (window.HD && HD.today ? HD.today() : new Date().toISOString().slice(0, 10));
  const day = d => { if(!d) return ''; const x = new Date(d + 'T00:00:00Z'); return x.getUTCDate() + ' ' + ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][x.getUTCMonth()]; };
  const hm = v => { const m = /^(\d{1,2}):(\d{2})$/.exec(v || ''); if(!m) return ''; const h = +m[1], mm = m[2]; return (h % 12 || 12) + (mm === '00' ? '' : ':' + mm) + (h < 12 ? 'am' : 'pm'); };
  const span = c => c.s && c.e ? hm(c.s).replace(/[ap]m$/, '') + '–' + hm(c.e) : '';
  const raw = () => { const L = settingsKV().progs; return Array.isArray(L) && L.length ? L : PGM.DEF; };
  const subjects = () => { const L = lines(settingsKV().subjects || ''); return L.length ? L : ['Mathematics', 'Physics', 'Chemistry', 'Biology', 'Economics', 'English', 'Business Studies', 'Computer Science']; };
  const tagOf = st => st.k === 'open' ? 'ok' : st.k === 'own' ? 'bl' : st.k === 'off' ? '' : st.k === 'soon' ? 'am' : '';
  let D = null, Did = '';   // the programme being edited (a copy until Save)

  function summary(p){ const r = PGM.nextRun(p, today());
    if(p.fam === 'own') return 'Booked and paid on its own page';
    if(p.fam === 'no') return `${esc(p.from)} – ${esc(p.to)} · for quotes and reports only`;
    return r ? `${esc(r.name || 'Next run')} · ${day(r.from)} to ${day(r.to)} · ${r.coh.length} cohort${r.coh.length === 1 ? '' : 's'} · ${p.cap} a group` : `${esc(p.from)} – ${esc(p.to)} · add a run to show it to families`; }
  function list(){ const L = PGM.list(settingsKV()), t = today();
    return `<h2 class="sec-h">Programmes</h2><p class="sec-p">${L.length} programmes, used everywhere in the Hub. Families see the ones switched on for them, from the weeks you set before each run.</p>
      <div class="card">${L.map(p => { const st = PGM.status(p, t); return `<a class="it" href="#set/progs/${esc(p.id)}"><span class="t"><b>${esc(p.name)}</b><small>${summary(p)}</small></span><span class="tag ${tagOf(st)}">${esc(st.k === 'soon' ? 'Opens ' + day(st.opens) : st.l)}</span></a>`; }).join('')}</div>
      <a class="btn n" href="#set/progs/new">+ New programme</a><p class="sec-p" style="margin-top:12px">Families never see a price: LHQ sends each family a quote. The fee here only fills in the quote.</p>`; }

  const sel = (id, opts, v) => `<select class="in" id="${id}">${opts.map(([k, l]) => `<option value="${esc(k)}"${String(v) === String(k) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  const chips = (attr, all, on) => `<div class="chips" style="margin:4px 0 10px">${all.map(x => `<button type="button" class="chip${on.some(o => SCHED.nk(o) === SCHED.nk(x)) ? ' on' : ''}" ${attr}="${esc(x)}">${esc(x)}</button>`).join('')}</div>`;
  const seg = (attr, opts, v) => `<div class="seg" style="display:flex;margin-bottom:10px">${opts.map(([k, l]) => `<button type="button" class="${k === v ? 'on' : ''}" ${attr}="${esc(k)}">${esc(l)}</button>`).join('')}</div>`;
  function edit(id){
    if(Did !== id || !D){ Did = id; D = id === 'new' ? PGM.norm({id: 'p' + Date.now().toString(36), name: '', type: 'short', from: 'Year 9', to: 'Year 13', mode: 'inp', fee: 0, per: 'place', months: '', fam: 'req', runs: []}) : (() => { const p = raw().find(x => x.id === id); return p ? PGM.norm(JSON.parse(JSON.stringify(p))) : null; })(); }
    if(!D) return `<a class="crumb" href="#set/progs">‹ Programmes</a><p class="empty">That programme isn't on the list.</p>`;
    const p = D, Y = YEARS_ALL.map(y => [y, y]), shown = p.fam !== 'no', subs = [...new Set(subjects().concat(p.subs))];
    const runs = p.runs.map((r, i) => `<button type="button" class="it" data-pgrun="${i}"><span class="t"><b>${esc(r.name || 'Run ' + (i + 1))}</b><small>${day(r.from)} to ${day(r.to)} · ${r.coh.map(c => esc(c.name) + (span(c) ? ' ' + span(c) : '')).join(', ')} · ${({inp: 'in person', onl: 'online', both: 'in person and online'})[r.mode || p.mode] || ''}</small></span><span class="chev">›</span></button>`).join('');
    return `<a class="crumb" href="#set/progs">‹ Programmes</a><h2 class="sec-h">${esc(p.name || 'New programme')}</h2><p class="sec-p">Programme details. Changes show to families straight away.</p>
      <div class="card pad"><div class="cap">About it</div>
        <label class="f"><span>Name</span><input class="in" id="pgN" value="${esc(p.name)}" placeholder="e.g. Holiday Tuition" maxlength="60"></label>
        <label class="f"><span>One line for families</span><input class="in" id="pgL" value="${esc(p.line)}" placeholder="e.g. Your hardest topics, in groups of 10 at most" maxlength="120"></label>
        <label class="f"><span>Type</span>${sel('pgT', Object.entries({weekly: 'Weekly', short: 'Short course', exam: 'Exam prep', activity: 'Activity'}), p.type)}</label>
        <div class="r2"><label class="f"><span>From</span>${sel('pgF', Y, p.from)}</label><label class="f"><span>To</span>${sel('pgTo', Y, p.to)}</label></div>
        <div class="cap">Where</div>${seg('data-pgmode', [['inp', 'In person'], ['onl', 'Online'], ['both', 'Both']], p.mode)}
        <div class="cap">Subjects <span style="text-transform:none;letter-spacing:0;font-weight:600">· none picked means any subject</span></div>${chips('data-pgsub', subs, p.subs)}</div>
      <div class="card pad"><div class="cap">Families</div><label class="f"><span>Families see it as</span>${sel('pgFam', Object.entries(PGM.FAM), p.fam)}</label>
        <div class="it" style="padding-left:0;padding-right:0"><span class="t"><b>Uses ARS and SRAs</b><small>Adds “Your part at home” to its page and “ARS and SRA given” to the student’s record</small></span><button type="button" class="lp-sw${p.ars ? ' on' : ''}" data-pgars role="switch" aria-checked="${p.ars}" aria-label="Uses ARS and SRAs"></button></div></div>
      ${shown && p.fam !== 'own' ? `<div class="h2"><span>Runs</span><em>${p.runs.length}</em></div><div class="card">${runs || '<p class="empty">No runs yet. Families see it once a run is coming.</p>'}<button type="button" class="it" data-pgrun="new" style="color:var(--accent)"><span class="t"><b>+ Add a run</b><small>A holiday, or one intake</small></span></button></div>
      <div class="card pad"><div class="cap">Places</div><label class="f"><span>Students in each group (one cohort, one subject)</span>${sel('pgCap', [4, 5, 6, 8, 10, 12, 15, 20, 25, 30].map(n => [n, n]).concat(p.cap && ![4, 5, 6, 8, 10, 12, 15, 20, 25, 30].includes(p.cap) ? [[p.cap, p.cap]] : []), p.cap)}</label>
        <div class="cap">When families see it</div><label class="f"><span>The card appears</span>${sel('pgW', [1, 2, 3, 4, 5, 6].map(n => [n, n + ' week' + (n === 1 ? '' : 's') + ' before']), p.cardW)}</label>
        <label class="f"><span>Requests close</span>${sel('pgC', [[0, 'On the start day'], [1, '1 day before'], [2, '2 days before'], [3, '3 days before'], [7, '1 week before']], p.close)}</label>
        <div class="cap">On every quote</div><label class="f"><textarea class="in" id="pgQ" rows="3" maxlength="400" placeholder="e.g. Your place is confirmed when payment is received.">${esc(p.quote)}</textarea></label>
        <p class="note" style="margin:0">A place counts as taken only once the quote is marked paid.</p></div>` : ''}
      ${shown ? `<div class="h2"><span>Its page</span></div><div class="card pad">${PGM.PAGE.map(([k, l]) => `<label class="f"><span>${esc(l)}</span><textarea class="in" rows="2" data-pgpage="${k}" maxlength="400"${k === 'size' ? ` placeholder="Blank: ${p.cap} at most per subject and cohort"` : ''}>${esc(p.page[k] || '')}</textarea></label>`).join('')}</div>
      <div class="h2"><span>Which programme fits?</span></div><div class="card pad"><p class="note" style="margin:0 0 8px">Suggested when a family picks one of these goals; best fit when the times match too. At most 2 suggestions.</p>
        <div class="cap">Goals it fits</div>${chips('data-pggoal', PGM.GOALS, p.fit.goals)}<div class="cap">When they can come</div>${chips('data-pgwhen', PGM.WHEN, p.fit.when)}</div>` : ''}
      <div class="h2"><span>For LHQ only</span></div><div class="card pad">
        <div class="r2"><label class="f"><span>Usual fee (MWK)</span><input class="in" id="pgFee" inputmode="numeric" value="${esc(p.fee || '')}"></label><label class="f"><span>Charged</span>${sel('pgP', Object.entries({month: 'Per month', course: 'Per course', place: 'Per place', session: 'Per session'}), p.per)}</label></div>
        <p class="note" style="margin:0">Fills in the quote; LHQ can change it there. Families never see it here.</p></div>
      <button class="btn n full" id="pgGo">Save</button>${id !== 'new' && !['weekly'].includes(id) ? '<button class="btn full" id="pgDel" style="margin-top:8px;color:var(--rd)">Remove the programme</button>' : ''}`; }
  /* keep what's typed before redrawing */
  function keep(){ if(!D) return; const v = id => { const n = document.getElementById(id); return n ? n.value : null; }, set = (k, id, f) => { const x = v(id); if(x != null) D[k] = f ? f(x) : x; };
    set('name', 'pgN', x => x.trim()); set('line', 'pgL', x => x.trim()); set('type', 'pgT'); set('from', 'pgF'); set('to', 'pgTo'); set('fam', 'pgFam');
    set('cap', 'pgCap', x => +x); set('cardW', 'pgW', x => +x); set('close', 'pgC', x => +x); set('quote', 'pgQ', x => x.trim()); set('fee', 'pgFee', x => +String(x).replace(/[^\d]/g, '') || 0); set('per', 'pgP');
    document.querySelectorAll('[data-pgpage]').forEach(n => { D.page[n.dataset.pgpage] = n.value.trim(); }); }
  function save(){ keep(); const p = D; if(!p.name) return toast('Give it a name');
    if(PGM.yearIx(p.from) > PGM.yearIx(p.to)) return toast('“From” is after “To”');
    const L = raw().map(x => Object.assign({}, x)), i = L.findIndex(x => x.id === p.id), out = Object.assign({}, i >= 0 ? L[i] : {}, p);
    if(i >= 0) L[i] = out; else L.push(out); saveSettings({progs: L}); D = null; Did = ''; location.hash = '#set/progs'; }

  /* one run: name, dates, where, cohorts */
  function runSheet(i){ keep(); const R = i === 'new' ? {id: 'r' + Date.now().toString(36), name: '', from: '', to: '', mode: D.mode, coh: PGM.HOL.map(c => Object.assign({}, c))} : JSON.parse(JSON.stringify(D.runs[+i]));
    const draw = () => { openSheet(`<div class="hx"><h3>${i === 'new' ? 'New run' : esc(R.name || 'Run')}</h3><button class="ib" data-close>✕</button></div>
      <label class="f"><span>Name</span><input class="in" id="prN" value="${esc(R.name)}" placeholder="e.g. December holiday" maxlength="40"></label>
      <div class="r2"><label class="f"><span>Starts</span><input class="in" type="date" id="prF" value="${esc(R.from)}"></label><label class="f"><span>Ends</span><input class="in" type="date" id="prT" value="${esc(R.to)}"></label></div>
      <div class="cap">Where</div>${seg('data-prmode', [['inp', 'In person'], ['onl', 'Online'], ['both', 'Both']], R.mode || D.mode)}
      <div class="cap">Cohorts</div>${R.coh.map((c, j) => `<div class="card pad" style="margin-bottom:8px"><div style="display:flex;gap:8px;align-items:flex-end"><label class="f" style="flex:1;margin:0"><span>Name</span><input class="in" data-prc="${j}" data-f="name" value="${esc(c.name)}" maxlength="24" placeholder="e.g. Morning"></label><button type="button" class="ib" data-prx="${j}" aria-label="Remove ${esc(c.name || 'this cohort')}">✕</button></div>
        <div class="r2" style="margin-top:8px"><label class="f" style="margin:0"><span>From</span><input class="in" type="time" data-prc="${j}" data-f="s" value="${esc(c.s)}"></label><label class="f" style="margin:0"><span>To</span><input class="in" type="time" data-prc="${j}" data-f="e" value="${esc(c.e)}"></label></div></div>`).join('')}
      <button type="button" class="lnk" id="prAdd">+ Add a cohort</button>
      <button class="btn n full" id="prGo" style="margin-top:14px">Save the run</button>${i !== 'new' ? '<button class="btn full" id="prDel" style="margin-top:8px;color:var(--rd)">Remove the run</button>' : ''}`);
      const sh = document.getElementById('sheet'), take = () => { R.name = sh.querySelector('#prN').value.trim(); R.from = sh.querySelector('#prF').value; R.to = sh.querySelector('#prT').value; sh.querySelectorAll('[data-prc]').forEach(n => { R.coh[+n.dataset.prc][n.dataset.f] = n.value.trim(); }); };
      sh.querySelectorAll('[data-prmode]').forEach(b => b.onclick = () => { take(); R.mode = b.dataset.prmode; draw(); });
      sh.querySelectorAll('[data-prx]').forEach(b => b.onclick = () => { take(); if(R.coh.length < 2) return toast('Keep at least one cohort'); R.coh.splice(+b.dataset.prx, 1); draw(); });
      sh.querySelector('#prAdd').onclick = () => { take(); R.coh.push({id: 'c' + Date.now().toString(36), name: '', s: '', e: ''}); draw(); };
      sh.querySelector('#prGo').onclick = () => { take(); if(!R.from) return toast('Pick the start date'); if(R.to && R.to < R.from) return toast('It ends before it starts'); if(!R.to) R.to = R.from;
        if(R.coh.some(c => !c.name)) return toast('Name every cohort'); if(R.coh.some(c => (c.s || c.e) && !(c.s && c.e && c.s < c.e))) return toast('Check the cohort times');
        if(i === 'new') D.runs.push(R); else D.runs[+i] = R; D.runs.sort((a, b) => a.from.localeCompare(b.from)); closeSheet(); render(); toast('Added to the programme · Save to keep it'); };
      const del = sh.querySelector('#prDel'); if(del) del.onclick = () => { D.runs.splice(+i, 1); closeSheet(); render(); }; };
    draw(); }

  document.addEventListener('click', e => { const t = e.target.closest && e.target.closest('[data-pgsub],[data-pggoal],[data-pgwhen],[data-pgmode],[data-pgars],[data-pgrun],#pgGo,#pgDel'); if(!t || !D || typeof route === 'undefined' || route.page !== 'set') return;
    e.preventDefault(); keep();
    const tog = (L, x) => { const i = L.findIndex(o => SCHED.nk(o) === SCHED.nk(x)); if(i >= 0) L.splice(i, 1); else L.push(x); };
    if(t.dataset.pgsub != null) tog(D.subs, t.dataset.pgsub); else if(t.dataset.pggoal != null) tog(D.fit.goals, t.dataset.pggoal); else if(t.dataset.pgwhen != null) tog(D.fit.when, t.dataset.pgwhen);
    else if(t.dataset.pgmode != null) D.mode = t.dataset.pgmode; else if(t.dataset.pgars != null) D.ars = !D.ars;
    else if(t.dataset.pgrun != null) return runSheet(t.dataset.pgrun);
    else if(t.id === 'pgGo') return save();
    else if(t.id === 'pgDel'){ const L = raw().filter(x => x.id !== D.id); saveSettings({progs: L}); D = null; Did = ''; location.hash = '#set/progs'; return; }
    render(); });
  document.addEventListener('change', e => { if(e.target && e.target.id === 'pgFam' && D){ keep(); render(); } });
  function page(id){ if(!id){ D = null; Did = ''; return list(); } return edit(id); }
  return {page};
})();

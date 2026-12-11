/* LHQ Hub › KPIs you can edit, and KPI bonuses (Mockup 27, approved 1–2 Dec 2026).
   Settings › Tutor KPIs: add a KPI (from Hub data, or a score the Director enters), edit its name, target and weight,
   switch it off or remove it; the bonus rules (off by default, set before the period); a cost preview on last term.
   #kpib: the Director approves each tutor's bonus lines before payslips go out; #kpib/scores: enter manual scores. */
window.KPIX = (function(){
  const K = () => window.KPI, e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const mk = n => 'MWK ' + Math.round(n || 0).toLocaleString('en-US'), nk = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const SET = () => (typeof settingsKV === 'function' ? settingsKV() : HD.settings) || {};
  const ctx = () => ({cards: saved.filter(d => typeOf(d) === 'card'), entries: Object.values(((store.get('lhq_logs', {e: {}}) || {}).e) || {}), treps: Object.values(((store.get('lhq_treps', {e: {}}) || {}).e) || {}),
    makeups: Object.values(store.get('lhq_makeups', {}) || {}), sreports: store.get('lhq_sreports', {}) || {}, targets: store.get('lhq_targets', {}) || {}, kpi: store.get('lhq_kpi', {}) || {}, set: SET(), t: HD.today(),
    classes: (v => Array.isArray(v) ? v : Object.values(v || {}))(store.get('lhq_classes', [])), pay: store.get('lhq_pay', {}) || {}, settle: store.get('lhq_settle', {}) || {}, docs: saved});
  let D = null;   // the draft while editing
  const fresh = () => { const c = K().conf(SET()); return {tg: Object.assign({}, c.tg), defs: JSON.parse(JSON.stringify(c.defs)), extra: JSON.parse(JSON.stringify(c.extra)), bonus: JSON.parse(JSON.stringify(c.bonus)), run: c.run, many: c.many}; };
  const tutors = () => K().tutors(ctx());

  /* ---------- Settings › Tutor KPIs ---------- */
  function settingsPage(){
    if(!isDir()) return '<p class="empty">Director only.</p>'; if(!D) D = fresh(); const c = K().conf(SET());
    const sw = (id, on, t, sub) => `<div class="it"><span class="t"><b>${t}</b><small>${sub}</small></span><button class="lp-sw${on ? ' on' : ''}" id="${id}" role="switch" aria-checked="${on}" aria-label="${t}"></button></div>`;
    const core = K().CORE.map(([id, n]) => ({id, n, d: D.defs[id] || {}, core: 1})), extra = D.extra.map((x, i) => ({id: x.id, n: x.name, d: x, i}));
    const row = x => { const off = x.core ? x.d.off : x.d.off, tg = x.core ? D.tg[x.id] : x.d.tg;
      return `<div class="kx-r${off ? ' off' : ''}"><input class="in" data-kxn="${x.id}" value="${e(x.core ? (x.d.name || x.n) : x.n)}" aria-label="Name"><label>Target<input class="in" data-kxt="${x.id}" inputmode="numeric" value="${e(tg)}">%</label><label>Weight<input class="in" data-kxw="${x.id}" inputmode="numeric" value="${e(x.d.w || 1)}"></label>
        <button type="button" class="btn sm" data-kxoff="${x.id}">${off ? 'Switch on' : 'Switch off'}</button><button type="button" class="ib" data-kxdel="${x.id}" aria-label="Remove">✕</button>${x.core ? '' : `<small>${e(K().SRC[x.d.src || 'manual'])}</small>`}</div>`; };
    const removed = core.filter(x => x.d.del);
    return `<h2 class="sec-h">Tutor KPIs</h2><div class="h2">Who sees it</div><div class="card">${sw('kAdm', c.admin, 'Admin', 'All tutors · with Tutors access')}${sw('kTut', c.tutors, 'Tutors', 'Their own · Week and Month')}</div>
      <div class="h2">KPIs <em>${core.filter(x => !x.d.del && !x.d.off).length + extra.filter(x => !x.d.off && !x.d.del).length} in use</em></div>
      <div class="card pad">${core.filter(x => !x.d.del).map(row).join('')}${extra.filter(x => !x.d.del).map(row).join('')}
        <button type="button" class="btn sm" data-kxadd style="margin-top:8px">+ Add a KPI</button>${removed.length ? `<p class="note" style="margin:8px 0 0">Removed: ${removed.map(x => `<button type="button" class="lnk" data-kxback="${x.id}">${e(x.n)} (put back)</button>`).join(' · ')}</p>` : ''}</div>
      
      <div class="h2">Watched lines on the page <em>${K().shown(SET()).length} of 4</em></div><div class="card">${K().WATCH.map(([id, n]) => { const on = K().shown(SET()).includes(id), full = K().shown(SET()).length >= 4;
        return `<label class="it" style="cursor:pointer${!on && full ? ';opacity:.55' : ''}"><input type="checkbox" data-kxshow="${id}"${on ? ' checked' : ''}${!on && full ? ' disabled' : ''}> <span class="t"><b>${e(n)}</b></span></label>`; }).join('')}</div>
      <p class="note" style="margin:-6px 2px 14px">Untick one to choose another. The rest stay under More lines, for you and the tutors.</p>
      <div class="h2">Falling short</div><div class="card pad"><div class="it" style="padding:6px 0"><span class="t">A KPI below target</span><input class="in" style="width:70px;text-align:right" inputmode="numeric" id="kRun" value="${D.run}"> weeks running</div><div class="it" style="padding:6px 0"><span class="t">Or below target at once</span><input class="in" style="width:70px;text-align:right" inputmode="numeric" id="kMany" value="${D.many}"> KPIs</div></div>
      ${bonusEditor()}
      <div class="acts"><button class="btn n" id="kxSave">Save</button><a class="btn" href="#kpi">KPIs</a>${D.bonus.on ? '<a class="btn" href="#kpib">Bonuses to approve</a>' : ''}</div>`;
  }
  function bonusEditor(){
    const B = D.bonus, A = K().active({kpi: {tg: D.tg, defs: D.defs, extra: D.extra}}), T = tutors(), on = window.GATE ? GATE.stage('kpipay') : 'on';
    const rule = (r, i) => `<div class="card pad kx-b"><div class="row" style="gap:8px;flex-wrap:wrap;align-items:center"><select class="in" data-kbk="${i}" style="flex:1;min-width:180px">${A.map(a => `<option value="${a.id}"${r.kpi === a.id ? ' selected' : ''}>${e(a.name)}</option>`).join('')}</select><button type="button" class="ib" data-kbdel="${i}" aria-label="Remove">✕</button></div>
      <div class="seg" style="margin:8px 0"><button type="button" class="${r.how !== 'item' ? 'on' : ''}" data-kbh="${i}|level">By level</button><button type="button" class="${r.how === 'item' ? 'on' : ''}" data-kbh="${i}|item">Per item</button></div>
      <div class="seg" style="margin:0 0 8px"><button type="button" class="${r.unit !== 'pct' ? 'on' : ''}" data-kbu="${i}|mwk">MWK</button><button type="button" class="${r.unit === 'pct' ? 'on' : ''}" data-kbu="${i}|pct">% of pay</button></div>
      ${r.how === 'item' ? `<label class="f"><span>For each one done</span><input class="in" data-kbper="${i}" inputmode="numeric" value="${e(r.per || '')}"></label>`
        : `${(r.levels || []).map((l, j) => `<div class="row" style="gap:8px;margin-bottom:6px;align-items:center"><span class="note" style="margin:0">At</span><input class="in" style="width:70px" data-kbla="${i}|${j}" inputmode="numeric" value="${e(l.at)}"><span class="note" style="margin:0">% or more</span><input class="in" style="flex:1" data-kblm="${i}|${j}" inputmode="numeric" value="${e(l.amt)}" placeholder="${r.unit === 'pct' ? '%' : 'MWK'}"><button type="button" class="ib" data-kblx="${i}|${j}">✕</button></div>`).join('')}<button type="button" class="btn sm" data-kbladd="${i}">+ Level</button>`}
      <label class="f" style="margin-top:8px"><span>Who</span><select class="in" data-kbw="${i}"><option value="all">All tutors</option>${T.map(t => `<option${Array.isArray(r.who) && r.who.map(nk).includes(nk(t)) ? ' selected' : ''}>${e(t)}</option>`).join('')}</select></label></div>`;
    return `<div class="h2">KPI bonuses <em>${B.on ? 'on' : 'off'}</em></div><div class="card">${`<div class="it"><span class="t"><b>Pay KPI bonuses</b><small>Set before the period starts · the Director approves each line${on !== 'on' ? ` · Settings › Features: KPI bonuses in pay is ${GATE.SN[on]}` : ''}</small></span><button class="lp-sw${B.on ? ' on' : ''}" id="kbOn" role="switch" aria-checked="${!!B.on}"></button></div>`}</div>
      ${B.on ? `<div class="card pad"><div class="seg" style="margin-bottom:10px"><button type="button" class="${B.every !== 'term' ? 'on' : ''}" data-kbev="month">Paid monthly</button><button type="button" class="${B.every === 'term' ? 'on' : ''}" data-kbev="term">Paid termly</button></div>
        <div class="r2"><label class="f"><span>Minimum sessions taught</span><input class="in" id="kbMin" inputmode="numeric" value="${e(B.min || '')}"></label><label class="f"><span>Cap a tutor, MWK</span><input class="in" id="kbCap" inputmode="numeric" value="${e(B.cap || '')}" placeholder="no cap"></label></div></div>
        ${(B.rules || []).map(rule).join('')}<button type="button" class="btn sm" data-kbadd>+ Rule</button>
        <div class="card pad" style="margin-top:10px" id="kbPrev"><b>Cost preview</b><p class="note" style="margin:4px 0 0">Tap to work out what these rules would have cost last term.</p><button type="button" class="btn sm" data-kbprev style="margin-top:8px">Work it out</button></div>` : ''}`;
  }
  const rd = () => { if(!D) return; document.querySelectorAll('[data-kxn]').forEach(el => { const id = el.dataset.kxn, x = D.extra.find(y => y.id === id); if(x) x.name = el.value; else (D.defs[id] = D.defs[id] || {}).name = el.value; });
    document.querySelectorAll('[data-kxt]').forEach(el => { const id = el.dataset.kxt, x = D.extra.find(y => y.id === id); if(x) x.tg = +el.value; else D.tg[id] = +el.value; });
    document.querySelectorAll('[data-kxw]').forEach(el => { const id = el.dataset.kxw, x = D.extra.find(y => y.id === id); if(x) x.w = +el.value || 1; else (D.defs[id] = D.defs[id] || {}).w = +el.value || 1; });
    const B = D.bonus; document.querySelectorAll('[data-kbk]').forEach(el => { B.rules[+el.dataset.kbk].kpi = el.value; }); document.querySelectorAll('[data-kbper]').forEach(el => { B.rules[+el.dataset.kbper].per = +el.value || 0; });
    document.querySelectorAll('[data-kbla]').forEach(el => { const [i, j] = el.dataset.kbla.split('|'); B.rules[+i].levels[+j].at = +el.value; }); document.querySelectorAll('[data-kblm]').forEach(el => { const [i, j] = el.dataset.kblm.split('|'); B.rules[+i].levels[+j].amt = +el.value; });
    document.querySelectorAll('[data-kbw]').forEach(el => { B.rules[+el.dataset.kbw].who = el.value === 'all' ? 'all' : [el.value]; });
    if($('kbMin')) B.min = +$('kbMin').value || 0; if($('kbCap')) B.cap = +$('kbCap').value || 0; if($('kRun')) D.run = +$('kRun').value || 2; if($('kMany')) D.many = +$('kMany').value || 3; };
  const re = () => { if(typeof render === 'function') render(); };
  function addKpi(){ openSheet(`<div class="hx"><h3>Add a KPI</h3><button class="ib" data-close>✕</button></div><label class="f"><span>Name</span><input class="in" id="kaN" placeholder="e.g. Calls to parents"></label>
      <label class="f"><span>Comes from</span><select class="in" id="kaS">${Object.entries(K().SRC).map(([k, l]) => `<option value="${k}">${e(l)}</option>`).join('')}</select></label><label class="f"><span>Target %</span><input class="in" id="kaT" inputmode="numeric" value="80"></label>
      <button class="btn n full" id="kaGo">Add</button>`);
    $('kaGo').onclick = () => { const n = $('kaN').value.trim(); if(!n) return toast('Name it'); rd(); D.extra.push({id: 'x' + Date.now().toString(36), name: n, src: $('kaS').value, tg: +$('kaT').value || 0, w: 1}); closeSheet(); re(); }; }
  function preview(){ const C = ctx(), terms = (SET().terms || []).filter(t => t[2] < C.t).sort((a, b) => a[2].localeCompare(b[2])), T = terms.pop();
    const r = T ? {type: 'term', a: T[1], b: T[2], name: T[0]} : K().range('month', HD.addDays(C.t, -30)), set = Object.assign({}, SET(), {kpi: Object.assign({}, SET().kpi || {}, {tg: D.tg, defs: D.defs, extra: D.extra, bonus: D.bonus})}), C2 = Object.assign({}, C, {set});
    const L = tutors().map(tu => ({tu, b: K().bonus(C2, tu, r, 0)})).filter(x => x.b.total > 0);
    const el = $('kbPrev'); if(el) el.innerHTML = `<b>Cost preview · ${e(r.name || '')} ${r.a.slice(0, 4)}</b><p class="note" style="margin:4px 0 8px">${mk(L.reduce((s, x) => s + x.b.total, 0))} for ${L.length} of ${tutors().length} tutors${D.bonus.rules.some(x => x.unit === 'pct') ? ' · % rules left out (they depend on pay)' : ''}</p>${L.map(x => `<div class="tp-dl"><span>${e(x.tu)}</span><b>${mk(x.b.total)}</b></div>`).join('')}`; }
  async function save(){ rd(); const tg = {}; let bad = false; Object.entries(D.tg).forEach(([k, v]) => { if(!(v >= 0 && v <= 100)) bad = true; tg[k] = v; }); if(bad) return toast('Targets are 0 to 100');
    saveSettings({kpi: Object.assign({}, SET().kpi || {}, {tg, defs: D.defs, extra: D.extra, bonus: D.bonus, run: D.run, many: D.many})}); D = null; toast('Saved'); re(); }
  document.addEventListener('click', ev => { const t = ev.target.closest('[data-kxoff],[data-kxdel],[data-kxback],[data-kxadd],#kxSave,#kbOn,[data-kbev],[data-kbadd],[data-kbdel],[data-kbh],[data-kbu],[data-kbladd],[data-kblx],[data-kbprev],[data-kbok],[data-kbm],[data-kms]'); if(!t || !D && !t.matches('[data-kbok],[data-kbm],[data-kms]')) return;
    const x = t.dataset, ex = id => D.extra.find(y => y.id === id), B = D && D.bonus;
    if(t.matches('[data-kbok],[data-kbm],[data-kms]')) return;
    rd();
    if(x.kxoff){ const z = ex(x.kxoff); if(z) z.off = !z.off; else { const d = D.defs[x.kxoff] = D.defs[x.kxoff] || {}; d.off = !d.off; } return re(); }
    if(x.kxdel){ if(!confirm('Remove this KPI? Its history is kept.')) return; const z = ex(x.kxdel); if(z) z.del = 1; else (D.defs[x.kxdel] = D.defs[x.kxdel] || {}).del = 1; return re(); }
    if(x.kxback){ (D.defs[x.kxback] = D.defs[x.kxback] || {}).del = 0; return re(); }
    if(t.hasAttribute('data-kxadd')) return addKpi();
    if(t.id === 'kxSave') return save();
    if(t.id === 'kbOn'){ B.on = !B.on; return re(); }
    if(x.kbev){ B.every = x.kbev; return re(); }
    if(t.hasAttribute('data-kbadd')){ B.rules.push({kpi: 'ses', how: 'level', unit: 'mwk', levels: [{at: 95, amt: 10000}], who: 'all'}); return re(); }
    if(x.kbdel){ B.rules.splice(+x.kbdel, 1); return re(); }
    if(x.kbh){ const [i, v] = x.kbh.split('|'); B.rules[+i].how = v; if(v === 'level' && !(B.rules[+i].levels || []).length) B.rules[+i].levels = [{at: 95, amt: 0}]; return re(); }
    if(x.kbu){ const [i, v] = x.kbu.split('|'); B.rules[+i].unit = v; return re(); }
    if(x.kbladd){ (B.rules[+x.kbladd].levels = B.rules[+x.kbladd].levels || []).push({at: '', amt: ''}); return re(); }
    if(x.kblx){ const [i, j] = x.kblx.split('|'); B.rules[+i].levels.splice(+j, 1); return re(); }
    if(t.hasAttribute('data-kbprev')) return preview();
  });
  window.addEventListener('hashchange', () => { if(!/^#set\/kpi/.test(location.hash)) D = null; });

  /* ---------- #kpib: approve each tutor's bonus lines; enter manual scores ---------- */
  const MON = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  let BM = null;
  function bonusPage(sub){
    if(!isDir()) return '<p class="empty">Only the Director approves bonuses.</p>';
    if(sub === 'scores') return scoresPage();
    const C = ctx(), B = K().conf(C.set).bonus, m = BM || HD.addDays(C.t, -20).slice(0, 7), pay = C.pay, terms = (C.set.terms || []);
    const r = B.every === 'term' ? (() => { const T = terms.find(t => t[2].slice(0, 7) === m); return T ? {type: 'term', a: T[1], b: T[2], name: T[0]} : null; })() : K().range('month', m + '-01');
    const months = Array.from({length: 6}, (_, i) => { const d = new Date(Date.UTC(+C.t.slice(0, 4), +C.t.slice(5, 7) - 1 - i, 1)); return d.toISOString().slice(0, 7); });
    const head = `<a class="crumb" href="#kpi">‹ KPIs</a><div class="ph"><div class="tt"><h1>KPI bonuses</h1><p>${B.every === 'term' ? 'Paid termly, on the payslip of the month the term ends' : 'Paid monthly'} · approve before payslips go out</p></div><div class="acts"><a class="btn sm" href="#kpib/scores">Scores to enter</a><a class="btn sm" href="#set/kpi">Rules</a></div></div>
      <select class="in" id="kbM" style="max-width:260px;margin-bottom:12px">${months.map(x => `<option value="${x}"${x === m ? ' selected' : ''}>${MON[+x.slice(5) - 1]} ${x.slice(0, 4)}</option>`).join('')}</select>`;
    if(!B.on) return head + '<p class="empty">KPI bonuses are off. Switch them on in Settings › Tutor KPIs.</p>';
    if(!r) return head + `<p class="empty">No term ends in ${MON[+m.slice(5) - 1]}. Termly bonuses are approved in the month a term ends.</p>`;
    const T = tutors().map(tu => { const base = window.TPAY ? (TPAY.month(C, tu, m).lines.filter(l => !l.kpib).reduce((s, l) => s + l.amt, 0)) : 0, b = K().bonus(C, tu, r, base), cur = ((pay.kpib || {})[nk(tu) + '|' + m]) || null; return {tu, b, cur}; });
    return head + `<div class="card">${T.map(({tu, b, cur}) => `<div class="it" style="flex-wrap:wrap;align-items:flex-start"><span class="t" style="min-width:200px"><b>${e(tu)}</b><small>${b.lines.map(l => `${e(l.label.replace('KPI bonus · ', ''))}: ${e(l.sub)} → ${mk(l.amt)}`).join('<br>') || 'No rules apply'}${!b.ok ? `<br><b style="color:var(--rd)">${b.ses} sessions · under the minimum ${b.min}</b>` : ''}${b.cap && b.lines.reduce((s, l) => s + l.amt, 0) > b.cap ? `<br>capped at ${mk(b.cap)}` : ''}</small></span>
      <b style="margin-left:auto">${mk(b.total)}</b>${cur && cur.ok ? `<span class="tag ok">Approved</span><button class="btn sm" data-kbok="${e(tu)}|0">Undo</button>` : b.total > 0 ? `<button class="btn n sm" data-kbok="${e(tu)}|1">Approve</button>` : ''}</div>`).join('') || '<p class="empty">No tutors.</p>'}</div>
      `;
  }
  function scoresPage(){ const C = ctx(), A = K().active(C.set).filter(a => a.src === 'manual'), m = BM || C.t.slice(0, 7), man = (C.kpi.man || {});
    return `<a class="crumb" href="#kpib">‹ KPI bonuses</a><div class="ph"><div class="tt"><h1>Scores to enter</h1><p>KPIs that are a score the Director enters · ${MON[+m.slice(5) - 1]} ${m.slice(0, 4)}</p></div></div>
      ${A.length ? A.map(a => `<div class="h2">${e(a.name)} <em>target ${a.tg}%</em></div><div class="card">${tutors().map(tu => `<div class="it"><span class="t"><b>${e(tu)}</b></span><input class="in" style="width:80px;text-align:right" inputmode="numeric" data-kms="${a.id}|${e(nk(tu))}|${m}" value="${e(((man[a.id] || {})[nk(tu) + '|' + m]) ?? '')}"> %</div>`).join('')}</div>`).join('') + '<button class="btn n" id="kmsGo">Save scores</button>'
        : '<p class="empty">No KPIs are entered by hand. Add one in Settings › Tutor KPIs (Comes from: a score the Director enters).</p>'}`; }
  document.addEventListener('change', ev => { if(ev.target.id === 'kbM'){ BM = ev.target.value; re(); }
    const sh = ev.target.dataset && ev.target.dataset.kxshow; if(sh){ const L = K().shown(SET()).filter(x => x !== sh); if(ev.target.checked) L.push(sh);
      if(!L.length) return re(); saveSettings({kpi: Object.assign({}, SET().kpi || {}, {show: L.slice(0, 4)})}); re(); } });
  document.addEventListener('click', async ev => { const t = ev.target.closest('[data-kbok],#kmsGo'); if(!t) return;
    if(t.id === 'kmsGo'){ const sc = []; document.querySelectorAll('[data-kms]').forEach(el => { const [id, tk, m] = el.dataset.kms.split('|'); sc.push({id, tk, m, v: el.value === '' ? null : +el.value}); });
      try{ await hub.api('kpi', {method: 'POST', body: JSON.stringify({action: 'man', sc})}); await hub.pull(); toast('Saved'); re(); }catch(err){ toast(err.message); } return; }
    const [tu, ok] = t.dataset.kbok.split('|'), C = ctx(), B = K().conf(C.set).bonus, m = BM || HD.addDays(C.t, -20).slice(0, 7);
    const r = B.every === 'term' ? (() => { const T = (C.set.terms || []).find(x => x[2].slice(0, 7) === m); return T ? {type: 'term', a: T[1], b: T[2], name: T[0]} : null; })() : K().range('month', m + '-01'); if(!r) return;
    const base = window.TPAY ? TPAY.month(C, tu, m).lines.filter(l => !l.kpib).reduce((s, l) => s + l.amt, 0) : 0, b = K().bonus(C, tu, r, base);
    let lines = b.lines.filter(l => l.amt > 0); if(b.cap){ let left = b.cap; lines = lines.map(l => { const a = Math.min(l.amt, left); left -= a; return Object.assign({}, l, {amt: a}); }).filter(l => l.amt > 0); }
    t.disabled = true; try{ await hub.api('pay', {method: 'POST', body: JSON.stringify({action: 'kpib', tutor: tu, m, ok: ok === '1', lines: lines.map(l => ({label: l.label, sub: l.sub, amt: l.amt}))})}); await hub.pull(); toast(ok === '1' ? 'Approved' : 'Undone'); re(); }catch(err){ t.disabled = false; toast(err.message); } });
  return {settingsPage, bonusPage};
})();

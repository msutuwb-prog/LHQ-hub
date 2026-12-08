/* LHQ Hub › a student's printed trackers in their own app (Mockup 36): the pack to print, today's reviews and, when the tracker
   says the student marks their own, recording the ARS and SRA (optional, never a result). Also the L&S Coordinator's notes. */
window.FTRK = (function(){
  const e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const t0 = () => HD.today(), stu = () => (HD.me() || {}).role === 'student';
  const list = k => (k && k.trk || []).filter(T => !T.del);
  const today = k => { const t = t0(), out = []; list(k).forEach(T => T.topics.forEach((x, i) => TRK.dueDates(x, T).forEach((d, n) => { if(!(x.done || {})[n] && d <= t && d >= HD.addDays(t, -2)) out.push({T, x, i, n, d}); }))); return out; };
  /* Mockup 38: next steps from the L&S Coordinator, ticked here; Before you start (what the student needs), ticked when bought */
  const BYS0 = [{k: 'calc', n: 'Scientific calculator', ex: 'Casio fx-991 or similar', subs: ['Mathematics', 'Physics', 'Chemistry', 'Biology']}, {k: 'mset', n: 'Maths set', subs: ['Mathematics']},
    {k: 'nb', n: 'A4 notebook, one per subject'}, {k: 'pf', n: 'Pocket folder for Guides, ARSs and SRAs'}, {k: 'pen', n: 'Pens, pencils and an eraser'}, {k: 'hl', n: 'Highlighter'},
    {k: 'pl', n: 'LHQ Academic Planner', ex: 'given by LHQ'}, {k: 'gp', n: 'Graph paper', subs: ['Mathematics', 'Physics']}];
  const nk4 = s => String(s || '').trim().toLowerCase().replace(/[^a-z]/g, '').slice(0, 4);
  const bysFor = (items, subjects) => (items || BYS0).filter(i => !i.subs || !i.subs.length || i.subs.some(x => (subjects || []).some(y => nk4(y) === nk4(x))));
  const first = n => String(n || '').split(' ')[0];
  const kidSubs = k => (k.subjects || []).map(x => x.sub || x.name || x);
  function stepRows(k){ const me = (HD.me() || {}).role, L = ((k && k.lss) || []).filter(x => x.who === me);
    return L.map(x => `<div class="it"><button type="button" class="td-mk${x.done ? ' ok' : ''}" data-flss="${e(x.id)}|${x.done ? 0 : 1}" aria-label="${x.done ? 'Not done' : 'Done'}">${x.done ? '✓' : ''}</button><span class="t"><b>${e(x.t)}</b><small>From ${e(first(x.by))} (L&amp;S)${x.d ? ' · by ' + (HD.nice ? HD.nice(x.d) : x.d) : ''}</small></span></div>`); }
  function bysCard(k){ if(!k || !k.bys) return ''; const L = bysFor(k.bys.items, kidSubs(k)), got = k.bys.got || {}, n = L.filter(i => got[i.k]).length; if(!L.length || n === L.length) return '';
    return `<a class="card it" href="#me/needs" style="padding:12px 16px;margin-bottom:16px"><span class="f-mk am">!</span><span class="t"><b>Things ${(HD.me() || {}).role === 'parent' ? e(first(k.name)) + ' needs' : 'you need'}</b><small>${n} of ${L.length} · bring them to the first session</small></span><span class="chev">›</span></a>`; }
  function bysPage(k){ if(!k) return ''; const L = bysFor((k.bys || {}).items, kidSubs(k)), got = (k.bys || {}).got || {}, n = L.filter(i => got[i.k]).length, par = (HD.me() || {}).role === 'parent';
    return `<a class="crumb" href="#me">‹ Home</a><div class="ph"><div class="tt"><h1>Things ${par ? e(first(k.name)) + ' needs' : 'you need'}</h1><p>${n} of ${L.length}${kidSubs(k).length ? ' · for ' + e(kidSubs(k).join(', ')) : ''}</p></div></div>
      <div class="card">${L.map(i => `<button type="button" class="it" data-fbys="${e(i.k)}|${got[i.k] ? 0 : 1}"><span class="td-mk${got[i.k] ? ' ok' : ''}">${got[i.k] ? '✓' : ''}</span><span class="t"><b>${e(i.n)}</b>${i.ex ? `<small>${e(i.ex)}</small>` : ''}</span></button>`).join('')}</div>`; }
  document.addEventListener('click', async ev => { const b = ev.target.closest('[data-flss],[data-fbys]'); if(!b || !window.FAM) return; const k = FAM.kid(); if(!k) return; ev.preventDefault();
    try{ if(b.dataset.flss){ const [id, on] = b.dataset.flss.split('|'); await hub.api('family', {method: 'POST', body: JSON.stringify({action: 'lsdone', id, on: on === '1'})}); const x = (k.lss || []).find(z => z.id === id); if(x) x.done = on === '1' ? {at: Date.now()} : null; }
      else { const [kk, on] = b.dataset.fbys.split('|'); await hub.api('family', {method: 'POST', body: JSON.stringify({action: 'bys', key: k.key, k: kk, on: on === '1'})}); k.bys = k.bys || {got: {}}; k.bys.got = Object.assign({}, k.bys.got); if(on === '1') k.bys.got[kk] = Date.now(); else delete k.bys.got[kk]; }
      if(FAM.saveCache) FAM.saveCache(); if(window.lhqRender) lhqRender(); }catch(x){ toast(x.message); } });
  function needs(k){ const S = stepRows(k); if(!window.TRK || !stu()) return S; return S.concat(needs0(k)); }
  function needs0(k){ return today(k).map(o => `<a class="it" href="#me/trk/${e(o.T.id)}"><span class="f-mk am">!</span><span class="t"><b>${e(o.x.t)} · Review ${o.n + 1}${o.d < t0() ? ' · late' : ''}</b><small>${e(o.T.sub || 'Tracker')} · ARS, then the SRA</small></span><span class="chev">›</span></a>`); }
  function notes(k){ const L = (k && k.lsn) || []; if(!L.length) return ''; return `<div class="h2">From LHQ</div><div class="card">${L.slice(0, 2).map(n => `<div class="it"><span class="f-mk bl">i</span><span class="t"><b>${e(n.text)}</b><small>${e((n.by || '').split(' ')[0])} · ${new Date(n.at).toLocaleDateString('en-GB', {day: 'numeric', month: 'short'})}</small></span></div>`).join('')}</div>`; }
  function card(k){ if(!window.TRK) return ''; const L = list(k); if(!L.length) return '';
    return `<div class="h2">Trackers</div><div class="card">${L.map(T => { const all = T.topics.length * TRK.revOf(T).length, done = T.topics.reduce((a, x) => a + Object.keys(x.done || {}).length, 0); return `<a class="it" href="#me/trk/${e(T.id)}"><span class="t"><b>${e(T.sub || 'Tracker')}${T.src === 'marathon' ? ' · Marathon' : ''}</b><small>${T.topics.length} topics · ${done} of ${all} reviews in · ends ${TRK.fd(T.end || t0())}</small></span><span class="chev">›</span></a>`; }).join('')}</div>`; }
  function page(k, id){ const T = list(k).find(x => x.id === id); if(!T) return '<a class="crumb" href="#me/practice">‹ Practice</a><p class="empty">Not found.</p>'; const t = t0();
    return `<a class="crumb" href="#me/practice">‹ Practice</a><div class="ph"><div class="tt"><h1>${e(T.sub || 'Tracker')}${T.src === 'marathon' ? ' · Marathon' : ''}</h1><p>${T.topics.length} topics · at most ${T.cap} a day${T.self ? ' · you mark your own' : ' · your tutor marks'}</p></div><div class="acts"><button class="btn sm" data-ftp="${e(T.id)}">Print</button></div></div>
      ${T.self && stu() ? '<p class="note">Recording your marks is optional. It never counts as a result.</p>' : ''}
      <div class="card">${T.topics.map((x, i) => { const D = TRK.dueDates(x, T), nx = D.findIndex((d, n) => !(x.done || {})[n]); return `<div class="it"><span class="t"><b>${e(x.t)}</b><small>${nx < 0 ? 'all done ✓' : 'Review ' + (nx + 1) + ' · ' + (D[nx] === t ? 'today' : D[nx] < t ? 'was ' + TRK.fd(D[nx]) : TRK.fw(D[nx]))} · ${Object.keys(x.done || {}).length} of 6 in</small></span>${nx >= 0 && stu() && D[nx] <= HD.addDays(t, 1) ? `<button class="btn sm" data-frec="${e(T.id)}|${i}|${nx}">${T.self ? 'Record' : 'Move'}</button>` : ''}</div>`; }).join('')}</div>`; }
  function recSheet(T, i, n){ const x = T.topics[i];
    openSheet(`<div class="hx"><h3>${e(x.t)} · Review ${n + 1}</h3><button class="ib" data-close>✕</button></div>
      ${T.self ? `<div class="r2"><label class="f"><span>ARS</span><div style="display:flex;gap:6px;align-items:center"><input class="in" id="frA" inputmode="decimal"> of <input class="in" id="frAo" inputmode="decimal"></div></label><label class="f"><span>SRA</span><div style="display:flex;gap:6px;align-items:center"><input class="in" id="frS" inputmode="numeric"> of <input class="in" id="frSo" inputmode="numeric" value="10"></div></label></div>
      <label class="f"><span>Did it on</span><input class="in" type="date" id="frOn" value="${t0()}"></label><button class="btn n full" id="frGo" style="margin-top:10px">Save</button>` : ''}
      <label class="f" style="margin-top:10px"><span>Can't do it then? Move it to</span><input class="in" type="date" id="frTo" value="${HD.addDays(t0(), 1)}" min="${t0()}"></label><button class="btn full" id="frMv">Move</button>`);
    const v = id => (document.getElementById(id) || {}).value, post = async body => { try{ await hub.api('trk', {method: 'POST', body: JSON.stringify(Object.assign({id: T.id, i, n}, body))}); closeSheet(); toast('Saved'); if(window.FAM) await FAM.refresh(); }catch(err){ toast(err.message); } };
    const g = document.getElementById('frGo'); if(g) g.onclick = () => post({action: 'mark', ars: v('frA'), arsOf: v('frAo'), sra: v('frS'), sraOf: v('frSo'), on: v('frOn')});
    document.getElementById('frMv').onclick = () => post({action: 'move', to: v('frTo')}); }
  document.addEventListener('click', ev => { const b = ev.target.closest('[data-frec],[data-ftp]'); if(!b || !window.FAM) return; const k = FAM.kid(); if(!k) return;
    if(b.dataset.ftp){ const T = list(k).find(x => x.id === b.dataset.ftp); if(!T) return; const w = window.open('', '_blank'); if(!w) return toast('Allow pop-ups to print'); w.document.write(TRK.packHTML(T, {today: t0()})); w.document.close(); return; }
    const [id, i, n] = b.dataset.frec.split('|'), T = list(k).find(x => x.id === id); if(T) recSheet(T, +i, +n); });
  return {needs, card, page, notes, bysCard, bysPage, bysFor, BYS0};
})();

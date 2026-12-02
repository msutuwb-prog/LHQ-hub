/* LHQ Hub › Features in the browser (Mockup 30): Settings › Features, hiding what someone can't use, the Pilot tags,
   and "Report a problem" tagged with the feature being tested. The rules themselves are in gate.js. */
window.GATEUI = (function(){
  const e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const G = () => window.GATE, ME = () => (window.HD && HD.me ? HD.me() : {}) || {}, isDir = () => ME().role === 'director';
  const store = () => HD.store, toast = m => (window.toast || (() => {}))(m), rerender = () => { if(typeof render === 'function') render(); };
  const keyOf = h => { h = String(h || ''); const m = h.match(/^#set\/([a-z]+)/); return m ? G().ofSet(m[1]) : G().ofRoute(h); };
  const okHref = h => { if(!G()) return true; const k = keyOf(h); return !k || G().on(k, ME()); };
  const NO = `<div class="ph"><div class="tt"><h1>Not switched on yet</h1><p>This part of the Hub is still being tested</p></div></div><div class="card pad"><p style="margin:0">LHQ switches it on for your account once it's ready.</p><a class="btn" href="#" onclick="history.back();return false" style="margin-top:12px">Back</a></div>`;
  const blocked = () => okHref(location.hash) ? '' : NO;

  /* after each page: drop links to what this person can't use; tag what's being tested; the "being tested" bar */
  function after(m){
    if(!G() || !m) return; const me = ME(), here = keyOf(location.hash);
    m.querySelectorAll('a[href^="#"]').forEach(a => { const k = keyOf(a.getAttribute('href')); if(!k) return;
      if(!G().on(k, me)){ const row = a.closest('.mcl') || a; row.remove(); return; }
      const st = G().stage(k); if(k !== here && (st === 'pilot' || st === 'dir') && a.classList.contains('it') && !a.querySelector('.ptag')){ const c = a.querySelector('.chev'); const tag = `<span class="ptag">${st === 'dir' ? 'Testing' : 'Pilot'}</span>`; if(c) c.insertAdjacentHTML('beforebegin', tag); else a.insertAdjacentHTML('beforeend', tag); } });
    const k = keyOf(location.hash), st = k && G().stage(k);
    if(k && (st === 'pilot' || st === 'dir') && !m.querySelector('.gt-bar')) m.insertAdjacentHTML('beforeend', `<div class="gt-bar" data-full><span class="t"><b>${e(G().BY[k].n)} is being tested</b>Something wrong? Tell LHQ.</span><button class="btn sm" data-gtrep="${k}">Report a problem</button></div>`);
  }

  /* ---------- report a problem about a feature ---------- */
  function openReport(k){ const f = G().BY[k] || {n: 'The Hub'}; let ty = 'wrong';
    const draw = () => { openSheet(`<div class="hx"><h3>Report a problem</h3><button class="ib" data-close>✕</button></div><p class="sp">About: <b>${e(f.n)}</b> · the page you were on is sent with it</p>
      <label class="f"><span>What happened?</span><textarea class="in" id="gtN" rows="4"></textarea></label>
      <div class="chips">${[['wrong','Wrong figure'],['broke',"Doesn't load"],['look','Confusing'],['idea','Other']].map(([v, l]) => `<button type="button" class="chip ${ty === v ? 'on' : ''}" data-gtty="${v}">${l}</button>`).join('')}</div>
      <button class="btn n full" id="gtGo">Send to LHQ</button>`);
      const sh = document.getElementById('sheet');
      sh.querySelectorAll('[data-gtty]').forEach(b => b.onclick = () => { const n = sh.querySelector('#gtN').value; ty = b.dataset.gtty; draw(); document.getElementById('gtN').value = n; });
      sh.querySelector('#gtGo').onclick = async () => { const note = sh.querySelector('#gtN').value.trim(); if(!note) return toast('Say what happened');
        try{ await hub.api('fb', {method: 'POST', body: JSON.stringify({action: 'add', from: 'feat', feat: k, ty: ty === 'wrong' || ty === 'look' ? 'looks' : ty, where: f.n, page: location.hash, note, dev: navigator.userAgent.slice(0, 120)})}); closeSheet(); toast('Received ✓ · thank you'); }catch(err){ toast(err.message); } }; };
    draw(); }

  /* ---------- Settings › Features (Director) ---------- */
  let FB = null, fbAt = 0;
  async function loadFb(){ if(!isDir() || (FB && Date.now() - fbAt < 60000)) return; fbAt = Date.now(); try{ FB = (await hub.api('fb')).items || []; rerender(); }catch(err){ FB = FB || []; } }
  const open = k => (FB || []).filter(x => x.feat === k && ['new', 'look'].includes(x.st));
  const stg = (st, n) => `<span class="stg ${st}">${G().SN[st]}${st === 'pilot' && n ? ' · ' + n : ''}</span>`;
  function settingsPage(){
    if(!isDir()) return '<p class="empty">Only the Director sets features.</p>'; loadFb();
    const F = G().F, cnt = st => F.filter(f => G().stage(f.k) === st).length, areas = [...new Set(F.map(f => f.a))], nProb = (FB || []).filter(x => x.feat && ['new', 'look'].includes(x.st)).length;
    return `<h2 class="sec-h">Features</h2><p class="sec-p">Switch features on once they've been tested · ${cnt('on')} on · ${cnt('pilot')} pilot · ${cnt('dir')} Director only · ${cnt('off')} off</p>
      <div class="acts" style="margin-bottom:10px"><button class="btn sm" data-gtprob>Problems · ${nProb}</button><button class="btn sm" data-gtlaunch>Launch set…</button></div>
      <div class="gt-leg"><span>${stg('off')}nobody</span><span>${stg('dir')}only you</span><span>${stg('pilot')}you + people you pick</span><span>${stg('on')}everyone it's for</span></div>
      ${areas.map(a => `<div class="h2">${e(a)} <em>${F.filter(f => f.a === a).length}</em></div><div class="card one">${F.filter(f => f.a === a).map(f => { const st = G().stage(f.k), own = G().own(f.k), P = open(f.k).length;
        return `<button type="button" class="it" data-gtf="${f.k}"><span class="t"><b>${e(f.n)}</b><small>${e([f.d, (f.needs || []).length ? 'needs ' + f.needs.map(n => G().BY[n].n).join(' · ') : '', own !== st ? `set to ${G().SN[own]}, held at ${G().SN[st]} by what it needs` : ''].filter(Boolean).join(' · '))}</small></span>${P ? `<span class="gt-cnt">${P}</span>` : ''}${stg(st, G().whoOf(f.k).length)}</button>`; }).join('')}</div>`).join('')}
      <p class="note">Always on and not listed: sign-in, students, tuition cards, quotes, invoices, receipts, Settings. Switching something off deletes nothing.</p>`;
  }
  const people = () => ((HD.people ? HD.people() : []) || []).filter(p => p.role !== 'director' && p.active !== false);
  const ROLE = {admin: 'Admin', tutor: 'Tutor', bdo: 'BDO', acct: 'Accountant', student: 'Student', parent: 'Parent'};
  function save(gate){ const all = Object.assign({}, store().get('lhq_settings', {}) || {}); all.gate = gate; if(typeof saveSettings === 'function') saveSettings({gate}); else store().set('lhq_settings', all); }
  function openFeat(k){
    const f = G().BY[k], cur = Object.assign({}, store().get('lhq_settings', {}) || {}).gate || {}, g = Object.assign({st: G().own(k), who: []}, cur[k] || {}), sel = new Set(g.who); let st = g.st, q = '';
    const draw = () => {
      const lower = (f.needs || []).filter(n => G().ORDER.indexOf(G().stage(n)) < G().ORDER.indexOf(st)), deps = G().dependents(k).filter(d => G().ORDER.indexOf(G().own(d)) > G().ORDER.indexOf(st));
      const P = people().filter(p => !q || p.name.toLowerCase().includes(q)).sort((a, b) => (sel.has(b.id) - sel.has(a.id)) || a.name.localeCompare(b.name)).slice(0, 40);
      openSheet(`<div class="hx"><h3>${e(f.n)}</h3><button class="ib" data-close>✕</button></div><p class="sp">${e(f.d || '')}</p>
        <div class="f"><span>Who sees it</span></div><div class="gt-p4">${G().ORDER.map(s => `<button type="button" class="${st === s ? 'on' : ''}" data-gts="${s}">${G().SN[s]}<small>${{off: 'nobody', dir: 'only you', pilot: '+ people', on: 'everyone'}[s]}</small></button>`).join('')}</div>
        ${lower.length ? `<div class="tt-warn"><b>It needs ${lower.length === 1 ? 'a feature that is' : 'features that are'} less open</b>${lower.map(n => `${e(G().BY[n].n)} is at ${G().SN[G().stage(n)]}`).join(' · ')}. Until ${lower.length === 1 ? 'it moves' : 'they move'}, this stays at that stage too.</div><button class="btn full" id="gtBoth" style="margin-top:8px">Move ${lower.length === 1 ? 'it' : 'them'} to ${G().SN[st]} as well</button>` : ''}
        ${deps.length ? `<div class="tt-amb"><b>Also held back</b>${deps.map(d => e(G().BY[d].n)).join(' · ')} need${deps.length === 1 ? 's' : ''} this, so ${deps.length === 1 ? 'it goes' : 'they go'} no further than ${G().SN[st]}.</div>` : ''}
        ${st === 'off' && G().own(k) !== 'off' ? `<div class="tt-amb"><b>Nothing is deleted</b>Its records stay saved. Nobody sees them, and nobody is reminded or messaged about it, until you switch it back on.</div>` : ''}
        ${st === 'pilot' ? `<div class="f" style="margin-top:12px"><span>Pilot · <b id="gtC">${sel.size}</b> ${sel.size === 1 ? 'person' : 'people'}</span><input class="in" id="gtQ" placeholder="Find someone" value="${e(q)}"></div>
          <div class="card one" style="max-height:280px;overflow:auto">${P.map(p => `<label class="it" style="cursor:pointer"><input type="checkbox" value="${e(p.id)}"${sel.has(p.id) ? ' checked' : ''}> <span class="t"><b>${e(p.name)}</b><small>${e(ROLE[p.role] || p.role || '')}</small></span></label>`).join('') || '<p class="empty">Nobody found.</p>'}</div>` : ''}
        <button class="btn n full" id="gtGo" style="margin-top:12px">Save</button>`);
      const sh = document.getElementById('sheet');
      sh.querySelectorAll('[data-gts]').forEach(b => b.onclick = () => { st = b.dataset.gts; draw(); });
      const qi = sh.querySelector('#gtQ'); if(qi) qi.oninput = () => { q = qi.value.trim().toLowerCase(); const pos = qi.selectionStart; draw(); const n = document.getElementById('gtQ'); n.focus(); n.setSelectionRange(pos, pos); };
      sh.querySelectorAll('.it input[type=checkbox]').forEach(c => c.onchange = () => { if(c.checked) sel.add(c.value); else sel.delete(c.value); const el = document.getElementById('gtC'); if(el) el.textContent = sel.size; });
      const both = sh.querySelector('#gtBoth'); if(both) both.onclick = () => { const all = Object.assign({}, cur); const up = n => { if(G().ORDER.indexOf(G().own(n)) < G().ORDER.indexOf(st)) all[n] = Object.assign({}, all[n] || {}, {st, who: st === 'pilot' ? [...new Set(((all[n] || {}).who || []).concat([...sel]))] : (all[n] || {}).who || []}); (G().BY[n].needs || []).forEach(up); };
        (f.needs || []).forEach(up); all[k] = {st, who: [...sel]}; save(all); closeSheet(); rerender(); toast('Saved'); };
      sh.querySelector('#gtGo').onclick = () => { if(st === 'pilot' && !sel.size) return toast('Pick at least one person, or choose Director.'); const all = Object.assign({}, cur); all[k] = {st, who: [...sel]}; save(all); closeSheet(); rerender(); toast('Saved'); };
    };
    draw();
  }
  function openLaunch(){ const L = G().LAUNCH, by = st => G().F.filter(f => (L[f.k] || 'on') === st).map(f => e(f.n)).join(' · ') || '–';
    openSheet(`<div class="hx"><h3>Launch set</h3><button class="ib" data-close>✕</button></div><p class="sp">Sets every feature's stage in one go. Pilot lists you've picked are kept. Change any of them after.</p>
      ${['on', 'pilot', 'dir', 'off'].map(st => `<div class="f"><span>${{on: 'On at launch', pilot: 'Pilot', dir: 'Director only', off: 'Off'}[st]}</span></div><div class="card pad" style="font-size:13.5px;margin-bottom:10px">${by(st)}</div>`).join('')}
      <button class="btn n full" id="gtLa">Apply the launch set</button>`);
    document.getElementById('gtLa').onclick = () => { const cur = (store().get('lhq_settings', {}) || {}).gate || {}, all = {};
      G().F.forEach(f => { const st = L[f.k] || 'on', who = (cur[f.k] || {}).who || []; all[f.k] = {st: st === 'pilot' && !who.length ? 'dir' : st, who}; });
      save(all); closeSheet(); rerender(); toast('Launch set applied · pilots with nobody picked start at Director'); }; }
  function openProblems(){ const L = (FB || []).filter(x => x.feat && ['new', 'look'].includes(x.st)), ks = [...new Set(L.map(x => x.feat))];
    openSheet(`<div class="hx"><h3>Problems · ${L.length}</h3><button class="ib" data-close>✕</button></div><p class="sp">Open reports from features being tested. They stay out of your bell.</p>
      ${ks.map(k => `<div class="h2">${e((G().BY[k] || {}).n || k)} <em>${L.filter(x => x.feat === k).length}</em></div><div class="card one">${L.filter(x => x.feat === k).map(x => `<a class="it" href="#feedback" data-close><span class="t"><b>"${e(String(x.note || '').slice(0, 90))}"</b><small>${e(x.byN || '')} · ${e(x.where || '')} · ${new Date(x.at).toLocaleDateString('en-GB', {day: 'numeric', month: 'short'})}</small></span></a>`).join('')}</div>`).join('') || '<p class="empty">No open problems. ✓</p>'}
      <p class="note">Mark each one Fixed or Won't fix in Reports › App feedback.</p>`); }

  document.addEventListener('click', ev => { const t = ev.target.closest('[data-gtf],[data-gtrep],[data-gtlaunch],[data-gtprob]'); if(!t) return;
    if(t.dataset.gtf) return openFeat(t.dataset.gtf); if(t.dataset.gtrep) return openReport(t.dataset.gtrep);
    if(t.hasAttribute('data-gtlaunch')) return openLaunch(); if(t.hasAttribute('data-gtprob')) return openProblems(); });
  /* People & access › a person: what they can see, and adding them to a pilot (frame 9) */
  function personBlock(p){ const yes = G().F.filter(f => G().on(f.k, p)), no = G().F.filter(f => !G().on(f.k, p));
    return `<div class="card pad"><div class="cap">Features · sees ${yes.length} of ${G().F.length}</div><p class="note" style="margin:0 0 8px">Permissions decide what they may do; Settings › Features decides what exists for them.</p>
      ${no.length ? `<div class="card one" style="margin:0">${no.map(f => { const st = G().stage(f.k); return `<div class="it"><span class="t"><b>${e(f.n)}</b><small>${G().SN[st]}${st === 'off' ? ' · nobody' : ''}</small></span>${st === 'dir' || st === 'pilot' ? `<button class="btn sm" data-gtadd="${f.k}|${e(p.id)}">Add to the pilot</button>` : ''}</div>`; }).join('')}</div>` : '<p class="note" style="margin:0">Everything that is switched on.</p>'}</div>`; }
  document.addEventListener('click', ev => { const b = ev.target.closest('[data-gtadd]'); if(!b) return; const [k, id] = b.dataset.gtadd.split('|');
    const cur = Object.assign({}, ((store().get('lhq_settings', {}) || {}).gate) || {}), g = Object.assign({st: G().own(k), who: []}, cur[k] || {});
    const lower = (G().BY[k].needs || []).filter(n => G().ORDER.indexOf(G().stage(n)) < 2); if(lower.length) return toast(`Needs ${lower.map(n => G().BY[n].n).join(', ')} at Pilot first`);
    cur[k] = {st: 'pilot', who: [...new Set((g.who || []).concat([id]))]}; save(cur); rerender(); toast('Added to the pilot'); });
  /* tutors and families: ask the server what's on for them (on opening, then every 5 minutes at most) */
  let gAt = 0;
  async function pullGates(){ const r = (ME().role || ''); if(!window.hub || !hub.session || !hub.session() || !['tutor', 'student', 'parent'].includes(r) || Date.now() - gAt < 300000) return; gAt = Date.now();
    try{ const j = await hub.api('gates'), was = localStorage.getItem('lhq_gates'), now = JSON.stringify(j.g || {}); if(was !== now){ localStorage.setItem('lhq_gates', now); rerender(); } }catch(err){} }
  window.addEventListener('hashchange', pullGates); setTimeout(pullGates, 400);
  return {pullGates, personBlock, okHref, blocked, after, settingsPage, openReport};
})();

/* LHQ Hub › resources and How it works, for LHQ (Mockup 49 frames 6–8, approved 11 Dec 2026).
   Settings › Resources: what LHQ sells (name, type, what's inside, a price per level, the subjects it's ready for, whether it turns
   on ARS + SRA reviews) and delivery fees. Settings › How it works: the card lessons (add, edit, remove, reorder; who sees each;
   a link at the end). Resource requests (#res): to quote, to pay, to prepare, out; Make the quote fills it in. */
window.RESUI = (function(){
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const S0 = () => settingsKV() || {}, L = () => window.LSS;
  const subjects = () => { const x = lines(S0().subjects || ''); return x.length ? x : ['Mathematics', 'Physics', 'Chemistry', 'Biology', 'Economics', 'Business Studies', 'Accounting', 'English', 'Geography', 'Computer Science']; };
  const money = n => (+n || 0).toLocaleString('en-GB');
  const sel = (id, opts, v) => `<select class="in" id="${id}">${opts.map(([k, l]) => `<option value="${esc(k)}"${String(v) === String(k) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;

  /* Settings › Resources */
  let RD = null;
  function resPage(id){ const R = L().res(S0());
    if(!id){ RD = null; const dv = L().deliv(S0());
      return `<h2 class="sec-h">Resources</h2><p class="sec-p">Sold to families. Add more any time; families see a resource for a subject once it has a price at their level.</p>
        <div class="card">${R.map(r => `<a class="it" href="#set/res/${esc(r.id)}"><span class="t"><b>${esc(r.name)}</b><small>${esc(L().LEVELS.filter(([k]) => +r.price[k] > 0).map(x => x[1]).join(', ') || 'No prices yet: not offered')} · ${r.subs.length ? r.subs.length + ' subjects' : 'all subjects'}${r.ars ? ' · turns on ARS + SRA reviews' : ''}</small></span><span class="chev">›</span></a>`).join('')}</div>
        <a class="btn n" href="#set/res/new">+ New resource</a>
        <div class="h2"><span>Delivery</span><em>on every resource quote</em></div><div class="card pad"><label class="f"><span>Collect at LHQ</span><input class="in" value="Free" disabled></label>
          <label class="f"><span>Delivery in Lilongwe (MWK)</span><input class="in" id="dvLL" inputmode="numeric" value="${dv.ll ? esc(dv.ll) : ''}"></label>
          <div class="cap">Outside Lilongwe</div>${dv.places.map((p, i) => `<div class="r2" style="grid-template-columns:1.4fr 1fr auto;align-items:end"><label class="f"><span>Town</span><input class="in" data-dvn="${i}" value="${esc(p.n)}" maxlength="40"></label><label class="f"><span>Fee (MWK)</span><input class="in" data-dvf="${i}" inputmode="numeric" value="${esc(p.f || '')}"></label><button type="button" class="ib" data-dvx="${i}" aria-label="Remove ${esc(p.n)}" style="margin-bottom:12px">✕</button></div>`).join('')}
          <button type="button" class="lnk" data-dvadd>+ Add a place</button><p class="note">Anywhere not listed: LHQ confirms the fee on the quote.</p><button type="button" class="btn n full" data-dvgo>Save delivery</button></div>`; }
    if(!RD || RD.id0 !== id){ const r = id === 'new' ? {id: 'r' + Date.now().toString(36), name: '', type: 'guide', inside: '', price: {chk: 0, igcse: 0, al: 0}, subs: [], ars: false} : R.find(x => x.id === id); RD = r ? Object.assign(JSON.parse(JSON.stringify(r)), {id0: id}) : null; }
    if(!RD) return `<a class="crumb" href="#set/res">‹ Resources</a><p class="empty">That resource isn't on the list.</p>`;
    const subs = [...new Set(subjects().concat(RD.subs))];
    return `<a class="crumb" href="#set/res">‹ Resources</a><h2 class="sec-h">${esc(RD.name || 'New resource')}</h2><div class="card pad">
      <label class="f"><span>Name</span><input class="in" id="rsN" value="${esc(RD.name)}" maxlength="60" placeholder="e.g. Review Pack · ARS + SRA"></label>
      <label class="f"><span>Type</span>${sel('rsT', Object.entries(L().TYPES), RD.type)}</label>
      <label class="f"><span>What’s inside</span><textarea class="in" id="rsI" rows="2" maxlength="300">${esc(RD.inside)}</textarea></label>
      <div class="cap">Price per subject (MWK) · blank means not offered</div><div class="r2" style="grid-template-columns:1fr 1fr 1fr">${L().LEVELS.map(([k, l]) => `<label class="f"><span>${l}</span><input class="in" data-rsp="${k}" inputmode="numeric" value="${+RD.price[k] ? esc(RD.price[k]) : ''}"></label>`).join('')}</div>
      <div class="cap">Subjects it’s ready for · none picked means all</div><div class="chips" style="margin:4px 0 10px">${subs.map(x => `<button type="button" class="chip${RD.subs.includes(x) ? ' on' : ''}" data-rss="${esc(x)}">${esc(x)}</button>`).join('')}</div>
      <div class="it" style="padding-left:0;padding-right:0"><span class="t"><b>Turns on ARS + SRA reviews</b><small>When it’s delivered, that subject’s reviews become Self Mark with ARS + SRA</small></span><button type="button" class="lp-sw${RD.ars ? ' on' : ''}" data-rsars role="switch" aria-checked="${RD.ars}" aria-label="Turns on ARS + SRA reviews"></button></div></div>
      <button class="btn n full" data-rsgo>Save</button>${id !== 'new' ? '<button class="btn full" data-rsdel style="margin-top:8px;color:var(--rd)">Remove the resource</button>' : ''}`; }
  function rsKeep(){ if(!RD) return; const v = id => { const n = document.getElementById(id); return n ? n.value : null; };
    if(v('rsN') != null){ RD.name = v('rsN').trim(); RD.type = v('rsT'); RD.inside = v('rsI').trim(); } document.querySelectorAll('[data-rsp]').forEach(n => { RD.price[n.dataset.rsp] = +String(n.value).replace(/[^\d]/g, '') || 0; }); }
  const dvRead = () => { const dv = L().deliv(S0()), P = []; document.querySelectorAll('[data-dvn]').forEach(n => { const i = n.dataset.dvn, f = document.querySelector(`[data-dvf="${i}"]`); P.push({n: n.value.trim(), f: +String(f ? f.value : '').replace(/[^\d]/g, '') || 0}); });
    const ll = document.getElementById('dvLL'); return {ll: ll ? +String(ll.value).replace(/[^\d]/g, '') || 0 : dv.ll, places: P}; };

  /* Settings › How it works */
  let LD = null;
  function lessonsPage(id){ const raw = () => { const x = S0().lessons; return Array.isArray(x) && x.length ? x : L().LESSONS; };
    if(id == null || id === ''){ LD = null; const C = raw();
      return `<h2 class="sec-h">How it works</h2><p class="sec-p">The LHQ Learn & Study System in short cards, for students and their families. Up and down change the order.</p>
        <div class="card">${C.map((c, i) => `<div class="it"><span class="t"><b>${esc(c.t)}</b><small>${esc(L().WHO[c.who || 'all'])}${c.link ? ' · links to ' + esc((L().LINKS[c.link] || [])[1] || '') : ''}</small></span><button type="button" class="ib" data-lsu="${i}" aria-label="Move up"${i ? '' : ' disabled'}>↑</button><button type="button" class="ib" data-lsd="${i}" aria-label="Move down"${i < C.length - 1 ? '' : ' disabled'}>↓</button><a class="ib" href="#set/lessons/${i}" aria-label="Edit">›</a></div>`).join('')}</div>
        <a class="btn n" href="#set/lessons/new">+ Add a card</a>`; }
    const C = raw(); if(!LD || LD.id0 !== id) LD = Object.assign(id === 'new' ? {id: 'l' + Date.now().toString(36), t: '', k: '', who: 'all', link: '', x: ''} : JSON.parse(JSON.stringify(C[+id] || {})), {id0: id});
    if(!LD.t && id !== 'new') return `<a class="crumb" href="#set/lessons">‹ How it works</a><p class="empty">That card isn't there.</p>`;
    return `<a class="crumb" href="#set/lessons">‹ How it works</a><h2 class="sec-h">${id === 'new' ? 'New card' : 'Edit a card'}</h2><div class="card pad">
      <label class="f"><span>Title</span><input class="in" id="lsT" value="${esc(LD.t)}" maxlength="80"></label>
      <label class="f"><span>Short label (over the title)</span><input class="in" id="lsK" value="${esc(LD.k || '')}" maxlength="24" placeholder="e.g. The ARS"></label>
      <label class="f"><span>Text · a blank line starts a new paragraph; lines starting 1. 2. 3. make a list</span><textarea class="in" id="lsX" rows="9" maxlength="1500">${esc(LD.x)}</textarea></label>
      <label class="f"><span>Who sees it</span>${sel('lsW', Object.entries(L().WHO), LD.who || 'all')}</label>
      <label class="f"><span>Link at the end</span>${sel('lsL', [['', 'None']].concat(Object.entries(L().LINKS).map(([k, v]) => [k, v[1]])), LD.link || '')}</label></div>
      <div class="r2"><button class="btn" data-lsdel style="color:var(--rd)"${id === 'new' ? ' disabled' : ''}>Remove</button><button class="btn n" data-lsgo>Save</button></div>`; }

  /* Resource requests (#res) */
  const may = () => isDir() || can('quotes');
  const docs = () => (typeof saved !== 'undefined' ? saved : []).filter(d => d && !d.del);
  const all = () => Object.values(store.get('lhq_rreq', {}) || {}).filter(r => r && r.id).map(r => Object.assign({}, r, {S: L().rreqState(r, docs())})).filter(r => r.S !== 'cancel').sort((a, b) => b.at - a.at);
  const TABS = [['quote', 'To quote', r => r.S === 'new'], ['pay', 'To pay', r => r.S === 'quoted'], ['prep', 'To prepare', r => ['paid', 'ready'].includes(r.S)], ['out', 'Out', r => ['collected', 'delivered'].includes(r.S)]];
  const GETL = {collect: 'collect', ll: 'Lilongwe', out: 'outside Lilongwe'};
  let tab = 'quote';
  function attention(){ if(!may() || !window.LSS) return []; const W = all().filter(r => r.S === 'new'); if(!W.length) return [];
    return [{w: 0, g: 'rreq', s: {name: W.length === 1 ? `${W[0].student} · resources` : `${W.length} resource requests to quote`}, href: '#res', ico: 'quote', col: '--am', sub: W.slice(0, 3).map(r => `${r.student} · ${r.items.length} item${r.items.length === 1 ? '' : 's'}${r.call ? ' · call first' : ''}`).join(' · '), btn: W.length === 1 ? ['Make the quote', 'doc.html#new=quote&rreq=' + W[0].id] : ['See them', '#res']}]; }
  function reqPage(id){ if(!may()) return '<p class="empty">For the Director and admins with Quotes.</p>'; if(!window.LSS) return '<p class="empty">Loading…</p>';
    const A = all();
    if(id){ const r = A.find(x => x.id === id); if(!r) return `<a class="crumb" href="#res">‹ Resource requests</a><p class="empty">That request isn't here.</p>`;
      const num = ((docs().filter(d => d.rreq === r.id && ['quote', 'invoice'].includes(d.type)).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0))[0]) || {}).number || '', ph = r.par && r.par.phone, wa = String(ph || '').replace(/\D/g, '').replace(/^0/, '265');
      return `<a class="crumb" href="#res">‹ Resource requests</a><div class="ph"><div class="tt"><h1>${esc(r.student)}</h1><p>${[num, r.year, ({new: 'to quote', quoted: 'waiting for payment', paid: 'paid', ready: 'ready', collected: 'collected', delivered: 'delivered', link: 'with the parent', exp: 'link ended'})[r.S], GETL[r.get]].filter(Boolean).map(esc).join(' · ')}</p></div></div>
        <div class="card">${r.items.map((i, n) => `<div class="it"><span class="t"><b>${esc(i.name)} · ${esc(i.sub)}</b><small>${esc(L().prog(r.prog).l)}</small></span>${['paid', 'ready'].includes(r.S) ? `<button type="button" class="btn sm${i.st === 'ready' ? ' n' : ''}" data-rqi="${n}" data-v="ready">Ready</button><button type="button" class="btn sm" data-rqi="${n}" data-v="${i.st === 'na' ? '' : 'na'}">${i.st === 'na' ? 'Not available ✓' : 'Not available yet'}</button>` : i.st === 'ready' ? '<span class="tag ok">Ready</span>' : i.st === 'na' ? '<span class="tag am">Not available yet</span>' : ''}</div>`).join('')}</div>
        <div class="card pad">${r.get === 'collect' ? '<b>Collect at LHQ</b>' : `<b>Deliver to</b><p class="note" style="margin:4px 0 0">${esc([r.addr && r.addr.where, r.addr && r.addr.addr, r.addr && r.addr.to].filter(Boolean).join(' · ') || 'Ask the parent for the address')}</p>`}<p class="note" style="margin:6px 0 0">${esc((r.par && r.par.name) || '')} ${esc(ph || '')}${r.via ? ' · ' + esc(r.via) : ''}${r.call ? ' · <b>call first</b>' : ''}</p>${ph ? `<div style="display:flex;gap:6px;margin-top:8px"><a class="btn sm" href="tel:+${wa}">Call</a><a class="btn sm" href="https://wa.me/${wa}" target="_blank" rel="noopener">WhatsApp</a></div>` : ''}</div>
        ${r.S === 'new' ? `<a class="btn n full" href="doc.html#new=quote&rreq=${esc(r.id)}">Make the quote</a>` : ''}
        ${['paid', 'ready'].includes(r.S) ? `<div class="r2"><button class="btn" data-rqo="collected">Collected</button><button class="btn n" data-rqo="delivered">Delivered</button></div><p class="note">${r.items.some(i => (L().res(S0()).find(x => x.id === i.res) || {}).ars) ? 'Delivered or collected: those subjects’ reviews turn into ARS + SRA in the student’s tracker.' : ''}</p>` : ''}
        ${['new', 'quoted', 'link', 'exp'].includes(r.S) ? `<button class="btn full" data-rqx style="margin-top:8px">Not going ahead</button>` : ''}`; }
    const T = TABS.find(x => x[0] === tab) || TABS[0], M = A.filter(T[2]);
    return `<div class="ph"><div class="tt"><h1>Resource requests</h1><p>${A.filter(r => !['collected', 'delivered'].includes(r.S)).length} open</p></div>${isDir() ? '<div class="acts"><a class="btn" href="#set/res">Settings</a></div>' : ''}</div>
      <div class="seg" style="display:flex">${TABS.map(([k, l, f]) => `<button type="button" class="${k === tab ? 'on' : ''}" data-rqtab="${k}">${l}${A.filter(f).length ? ' ' + A.filter(f).length : ''}</button>`).join('')}</div>
      <div class="card" style="margin-top:12px">${M.map(r => `<a class="it" href="#res/${esc(r.id)}"><span class="t"><b>${esc(r.student)}</b><small>${esc(r.items.map(i => i.name.split(' · ')[0] + ' · ' + i.sub).join(', '))} · ${esc(GETL[r.get])}${r.par && r.par.name ? ' · ' + esc(r.par.name) : ''}${r.call ? ' · call first' : ''}</small></span><span class="chev">›</span></a>`).join('') || '<p class="empty">Nothing here.</p>'}
      ${tab === 'quote' && A.some(r => ['link', 'exp'].includes(r.S)) ? A.filter(r => ['link', 'exp'].includes(r.S)).map(r => `<a class="it" href="#res/${esc(r.id)}"><span class="t"><b>${esc(r.student)}</b><small>With the parent · ${r.items.length} item${r.items.length === 1 ? '' : 's'}</small></span><span class="tag">${r.S === 'exp' ? 'Link ended' : 'Waiting'}</span></a>`).join('') : ''}</div>`; }

  async function post(body, ok){ try{ await hub.api('resadm', {method: 'POST', body: JSON.stringify(body)}); toast(ok); await hub.pull(); render(); }catch(e){ toast(e.message); } }
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-rss],[data-rsars],[data-rsgo],[data-rsdel],[data-dvadd],[data-dvx],[data-dvgo],[data-lsu],[data-lsd],[data-lsgo],[data-lsdel],[data-rqtab],[data-rqi],[data-rqo],[data-rqx]'); if(!b || typeof route === 'undefined') return; e.preventDefault();
    const d = b.dataset;
    if(d.rss != null || d.rsars != null){ rsKeep(); if(d.rsars != null) RD.ars = !RD.ars; else { const i = RD.subs.indexOf(d.rss); if(i >= 0) RD.subs.splice(i, 1); else RD.subs.push(d.rss); } return render(); }
    if(d.rsgo != null){ rsKeep(); if(!RD.name) return toast('Give it a name'); const R = L().res(S0()), r = Object.assign({}, RD); delete r.id0; const i = R.findIndex(x => x.id === r.id); if(i >= 0) R[i] = r; else R.push(r); saveSettings({res: R}); RD = null; location.hash = '#set/res'; return; }
    if(d.rsdel != null){ saveSettings({res: L().res(S0()).filter(x => x.id !== RD.id)}); RD = null; location.hash = '#set/res'; return; }
    if(d.dvadd != null || d.dvx != null || d.dvgo != null){ const dv = dvRead(); if(d.dvadd != null) dv.places.push({n: '', f: 0}); if(d.dvx != null) dv.places.splice(+d.dvx, 1); if(d.dvgo != null) dv.places = dv.places.filter(p => p.n); saveSettings({deliv: dv}); if(d.dvgo != null) toast('Saved'); return render(); }
    if(d.lsu != null || d.lsd != null){ const x = S0().lessons, C = (Array.isArray(x) && x.length ? x : L().LESSONS).slice(), i = +(d.lsu != null ? d.lsu : d.lsd), j = d.lsu != null ? i - 1 : i + 1; if(j < 0 || j >= C.length) return; [C[i], C[j]] = [C[j], C[i]]; saveSettings({lessons: C}); return render(); }
    if(d.lsgo != null || d.lsdel != null){ const x = S0().lessons, C = (Array.isArray(x) && x.length ? x : L().LESSONS).slice(), v = id => document.getElementById(id).value;
      if(d.lsdel != null){ C.splice(+LD.id0, 1); saveSettings({lessons: C}); LD = null; location.hash = '#set/lessons'; return; }
      const c = {id: LD.id, t: v('lsT').trim(), k: v('lsK').trim(), x: v('lsX').trim(), who: v('lsW'), link: v('lsL')}; if(!c.t || !c.x) return toast('Give it a title and text');
      if(LD.id0 === 'new') C.push(c); else C[+LD.id0] = c; saveSettings({lessons: C}); LD = null; location.hash = '#set/lessons'; return; }
    if(d.rqtab){ tab = d.rqtab; return render(); }
    const id = route.args && route.args[0];
    if(d.rqi != null) return post({action: 'item', id, i: +d.rqi, st: d.v}, d.v === 'ready' ? 'Ready' : d.v === 'na' ? 'Not available yet' : 'Cleared');
    if(d.rqo) return post({action: 'out', id, out: d.rqo}, d.rqo === 'delivered' ? 'Delivered' : 'Collected');
    if(d.rqx != null) return post({action: 'cancel', id}, 'Not going ahead'); });
  return {resPage, lessonsPage, reqPage, attention};
})();

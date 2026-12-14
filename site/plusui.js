/* LHQ Hub › the + button for staff, and Settings › Menus & quick actions (Mockup 50, approved 11 Dec 2026).
   The + on every staff Home opens the role's daily actions (two roles: both lists; the Director: the most-used of every role).
   The Director sets each role's bar, what's under More, and its + actions here. Icons: the Hub's own (icon sheet, 11 Dec). */
window.PLUSUI = (function(){
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const NEWI = {eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', school: '<path d="M3 21h18M5 21V10l7-5 7 5v11"/><path d="M10 21v-5h4v5M12 9v2"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.8"/>', mega: '<path d="M3 10v4a1 1 0 0 0 1 1h3l6 4V5L7 9H4a1 1 0 0 0-1 1z"/><path d="M17 9a4 4 0 0 1 0 6"/>'};
  const icon = (k, s = 18) => { const p = NEWI[k] || (typeof ICP !== 'undefined' && ICP[k]); return p ? `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${p}</svg>` : (window.LHQNav ? LHQNav.ic(k, s) : ''); };
  const S0 = () => (typeof settingsKV === 'function' ? settingsKV() : {}) || {};
  const me = () => (window.HD && HD.me && HD.me()) || {};
  const keys = () => { const m = me(); if(!window.MENUS) return []; return m.role === 'director' ? MENUS.cfg(S0(), 'director').plus : MENUS.plusFor(m, S0()); };
  const css = () => { if(document.getElementById('plusCss')) return; const st = document.createElement('style'); st.id = 'plusCss';
    st.textContent = `.s-fab{position:fixed;right:16px;bottom:calc(86px + env(safe-area-inset-bottom));width:56px;height:56px;border-radius:18px;border:0;background:var(--accent,var(--brand));color:var(--onaccent,#fff);display:grid;place-items:center;box-shadow:0 8px 20px rgba(0,0,0,.22);z-index:40;cursor:pointer}@media(min-width:900px){.s-fab{bottom:28px}}
.qa-c{margin:0;padding:12px;text-align:left;font:inherit;cursor:pointer;display:flex;gap:10px;align-items:center;color:inherit}.qa-c b{display:block;font-size:14px;line-height:1.25}.qa-c small{display:block;color:var(--muted);font-size:12px;margin-top:2px}.qa-i{width:32px;height:32px;border-radius:10px;display:grid;place-items:center;flex:none;background:color-mix(in srgb,var(--accent) 12%,transparent);color:var(--accent)}`; document.head.appendChild(st); };
  /* a quick action card: the Hub's card, its icon, the action and one line */
  const card = (k, attr) => { const a = MENUS.ACTIONS[k]; return a ? `<button type="button" class="card qa-c" ${attr}="${esc(k)}"><span class="qa-i">${icon(a[2])}</span><span><b>${esc(a[0])}</b><small>${esc(a[1])}</small></span></button>` : ''; };
  function mount(page){ const m = me(); document.querySelectorAll('.s-fab').forEach(x => x.remove()); if(page !== 'home' || !window.MENUS || ['tutor', 'student', 'parent'].includes(m.role) || !keys().length) return;
    css(); document.body.insertAdjacentHTML('beforeend', `<button type="button" class="s-fab" data-splus aria-label="Quick actions">${icon('plus', 24).replace('stroke-width="1.8"', 'stroke-width="2.6"')}</button>`); }
  function sheet(){ css(); const L = keys(), dir = me().role === 'director';
    openSheet(`<div class="hx"><h3>Quick actions${dir ? ' · everything' : ''}</h3><button class="ib" data-close>✕</button></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${L.map(k => card(k, 'data-sqa')).join('')}</div>${dir ? '<p class="note" style="margin:10px 0 0">Each role’s are set in Settings › Menus &amp; quick actions.</p>' : ''}`); }
  function go(k){ const a = MENUS.ACTIONS[k]; if(!a) return; closeSheet(); const [h, sel] = String(a[3]).split('!');
    if(h.startsWith('doc.html')){ location.href = h; return; } if(location.hash === h){ if(sel){ const n = document.querySelector(sel); if(n) n.click(); } return; }
    location.hash = h; if(sel){ let n = 0; const t = setInterval(() => { const x = document.querySelector(sel); if(x || ++n > 25){ clearInterval(t); if(x) x.click(); } }, 120); } }

  /* Settings › Menus & quick actions (Director) */
  let ed = null;
  function setPage(role){ if(!window.MENUS) return '<p class="sec-p">Loading…</p>'; const M = MENUS, R = M.ROLES;
    if(!role) return `<h2 class="sec-h">Menus &amp; quick actions</h2><p class="sec-p">One menu per role, the same for everyone in it. Home is always first and More always last; someone with two roles gets both roles’ main pages.</p>
      <div class="card">${R.map(r => { const c = M.cfg(S0(), r); return `<a class="it" href="#set/menus/${r}"><span class="t"><b>${esc(M.RN[r])}</b><small>${c.bar.map(k => esc(M.PAGES[k][0])).join(', ')} · + ${c.plus.length} action${c.plus.length === 1 ? '' : 's'}</small></span><span class="chev">›</span></a>`; }).join('')}
        <a class="it" href="#set/menus/director"><span class="t"><b>Director (your +)</b><small>${M.cfg(S0(), 'director').plus.length} actions</small></span><span class="chev">›</span></a></div>
      <p class="note">The tutor’s menu and + are fixed: Home, Calendar, SRAs, Report.</p>`;
    if(!ed || ed.r !== role){ const c = M.cfg(S0(), role); ed = {r: role, bar: c.bar.slice(), off: c.off.slice(), plus: c.plus.slice()}; }
    const all = role === 'director' ? [] : [...new Set(M.DEF[role].bar.concat(M.DEF[role].more))], may = M.MAYDO[role] || [];
    const sel = (i) => `<label class="f"><span>${['First', 'Second', 'Third'][i]}</span><select class="in" data-mnbar="${i}">${all.map(k => `<option value="${k}"${ed.bar[i] === k ? ' selected' : ''}>${esc(M.PAGES[k][0])}</option>`).join('')}</select></label>`;
    return `<a class="crumb" href="#set/menus">‹ Menus &amp; quick actions</a><h2 class="sec-h">${esc(M.RN[role])}</h2>
      ${role === 'director' ? '' : `<div class="card pad"><div class="cap">The bar after Home</div>${[0, 1, 2].map(sel).join('')}
        <div class="cap" style="margin-top:6px">Under More</div>${all.filter(k => !ed.bar.includes(k)).map(k => `<div class="it" style="padding-left:0;padding-right:0"><span class="t"><b>${esc(M.PAGES[k][0])}</b></span><button type="button" class="lp-sw${ed.off.includes(k) ? '' : ' on'}" data-mnoff="${k}" role="switch" aria-checked="${!ed.off.includes(k)}" aria-label="${esc(M.PAGES[k][0])}"></button></div>`).join('')}
        <p class="note" style="margin:6px 0 0">A page switched off here can’t be opened by this role at all.</p></div>`}
      <div class="h2"><span>Quick actions</span><em>${ed.plus.length} of 6</em></div><div class="card">${ed.plus.map((k, i) => { const a = M.ACTIONS[k]; return `<div class="it"><span class="qa-i" style="margin-right:4px">${icon(a[2])}</span><span class="t"><b>${esc(a[0])}</b><small>${esc(a[1])}</small></span><button type="button" class="ib" data-mnu="${i}" aria-label="Move up"${i ? '' : ' disabled'}>↑</button><button type="button" class="ib" data-mnx="${i}" aria-label="Remove ${esc(a[0])}">✕</button></div>`; }).join('')}</div>
      ${ed.plus.length < 6 && may.some(k => !ed.plus.includes(k)) ? `<label class="f"><span>Add an action</span><select class="in" data-mnadd><option value="">Choose…</option>${may.filter(k => !ed.plus.includes(k)).map(k => `<option value="${k}">${esc(M.ACTIONS[k][0])}</option>`).join('')}</select></label>` : ''}
      <p class="note">Only actions from this role’s own pages can be added.</p><button type="button" class="btn n full" data-mngo>Save</button><button type="button" class="btn full" data-mnreset style="margin-top:8px">Back to LHQ’s defaults</button>`; }
  document.addEventListener('click', e => { const t = e.target.closest && e.target.closest('[data-splus],[data-sqa],[data-mnoff],[data-mnu],[data-mnx],[data-mngo],[data-mnreset]'); if(!t) return; e.preventDefault();
    if(t.dataset.splus != null) return sheet(); if(t.dataset.sqa) return go(t.dataset.sqa);
    if(!ed) return; const d = t.dataset;
    if(d.mnoff){ const i = ed.off.indexOf(d.mnoff); if(i >= 0) ed.off.splice(i, 1); else ed.off.push(d.mnoff); return render(); }
    if(d.mnu){ const i = +d.mnu; [ed.plus[i - 1], ed.plus[i]] = [ed.plus[i], ed.plus[i - 1]]; return render(); }
    if(d.mnx){ ed.plus.splice(+d.mnx, 1); return render(); }
    const all = Object.assign({}, S0().menus || {});
    if(d.mnreset != null){ delete all[ed.r]; saveSettings({menus: all}); ed = null; toast('Back to the defaults'); return render(); }
    if(d.mngo != null){ if(new Set(ed.bar).size !== 3) return toast('Pick three different pages for the bar'); if(!ed.plus.length) return toast('Keep at least one action');
      all[ed.r] = {bar: ed.bar, off: ed.off.filter(k => !ed.bar.includes(k)), plus: ed.plus}; saveSettings({menus: all}); toast('Saved'); if(window.LHQNav) LHQNav.refresh(); } });
  document.addEventListener('change', e => { const t = e.target; if(!ed || !t.dataset) return; if(t.dataset.mnbar != null){ ed.bar[+t.dataset.mnbar] = t.value; render(); } if(t.dataset.mnadd != null && t.value){ ed.plus.push(t.value); render(); } });
  /* Settings › Cards on pages (Mockup 50 frame 6): the cards on Students, a student's page, Business and Tutors, per role */
  const PGS = [['students', 'Students'], ['student', 'A student’s page'], ['biz', 'Business'], ['tutors', 'Tutors']];
  let pc = {r: 'admin', p: 'students', L: null};
  function cardsPage(){ if(!window.PC || !window.MENUS) return '<p class="sec-p">Loading…</p>'; const lib = PC.LIB[pc.p] || {};
    if(!pc.L) pc.L = (PC.roleList(pc.p, pc.r) || PC.DEF[pc.p]()).filter(k => typeof k === 'string' && lib[k]);
    const sel = (attr, opts, v) => `<select class="in" ${attr}>${opts.map(([k, l]) => `<option value="${k}"${k === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    return `<h2 class="sec-h">Cards on pages</h2><p class="sec-p">Everyone in a role sees the same cards, so help and training match. Staff still choose their own Home cards. A card a role can’t see (money, for example) never shows for it.</p>
      <div class="card pad"><label class="f"><span>Role</span>${sel('data-pcr', MENUS.ROLES.map(r => [r, MENUS.RN[r]]), pc.r)}</label><label class="f"><span>Page</span>${sel('data-pcp', PGS, pc.p)}</label>
        <div class="cap" style="margin-top:6px">Cards, in order</div>${pc.L.map((k, i) => `<div class="it" style="padding-left:0;padding-right:0"><span class="t"><b>${esc(lib[k].t)}</b><small>${esc(lib[k].d || '')}</small></span><button type="button" class="ib" data-pcu="${i}" aria-label="Move up"${i ? '' : ' disabled'}>↑</button><button type="button" class="ib" data-pcx="${i}" aria-label="Remove">✕</button></div>`).join('') || '<p class="note">No cards.</p>'}
        ${Object.keys(lib).some(k => !pc.L.includes(k)) ? `<label class="f"><span>Add a card</span><select class="in" data-pca><option value="">Choose…</option>${Object.entries(lib).filter(([k]) => !pc.L.includes(k)).map(([k, c]) => `<option value="${k}">${esc(c.t)}</option>`).join('')}</select></label>` : ''}</div>
      <button type="button" class="btn n full" data-pcgo>Save</button>`; }
  document.addEventListener('change', e => { const t = e.target; if(!t.dataset) return; if(t.dataset.pcr != null){ pc = {r: t.value, p: pc.p, L: null}; render(); } if(t.dataset.pcp != null){ pc = {r: pc.r, p: t.value, L: null}; render(); } if(t.dataset.pca != null && t.value){ pc.L.push(t.value); render(); } });
  document.addEventListener('click', e => { const t = e.target.closest && e.target.closest('[data-pcu],[data-pcx],[data-pcgo]'); if(!t || !pc.L) return; e.preventDefault(); const d = t.dataset;
    if(d.pcu){ const i = +d.pcu; [pc.L[i - 1], pc.L[i]] = [pc.L[i], pc.L[i - 1]]; return render(); } if(d.pcx){ pc.L.splice(+d.pcx, 1); return render(); }
    const all = JSON.parse(JSON.stringify(S0().pageCards || {})); all[pc.r] = Object.assign({}, all[pc.r], {[pc.p]: pc.L.slice()}); saveSettings({pageCards: all}); });
  return {mount, sheet, setPage, cardsPage, icon, card};
})();

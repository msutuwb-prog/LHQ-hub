/* LHQ Hub › Notifications that don't pile up (Mockup 59, approved 16 Dec 2026).
   Every line that needs someone gets ···: Later (back at a time), Hand to… (a job on their Home; staff only), Not needed (hidden until it changes).
   Info lines: Clear all moves them to Earlier (30 days). Kept on each person's account (me().cards.nl), so it follows them to any device.
   Lines are matched by a key that ignores counts and dates (17 make-ups → "# make-ups"), and Not needed also keeps a signature: a new member or a changed line brings it back. */
window.NL = (function(){
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const L0 = () => { const c = (me().cards || {}).nl; return Array.isArray(c) ? c : []; };
  /* a line from the bell or Home: {t, s, href, key?, sig?} */
  const keyOf = x => x.key || ('b:' + (x.href || '') + ':' + String(x.t || '').replace(/\d[\d,]*/g, '#')).slice(0, 120);
  const sigOf = x => (x.sig || (String(x.t || '') + '|' + String(x.s || '').replace(/\b\d+ (day|days|hour|hours|min|mins|week|weeks)\b/g, ''))).slice(0, 200);
  function stateOf(x){ const k = keyOf(x), e = L0().find(y => y.k === k); if(!e) return null; const now = Date.now();
    if(e.u) return e.u > now ? e : null; if(e.h) return e; if(e.n != null) return e.n === sigOf(x) ? e : null; return null; }
  const hidden = x => !!stateOf(x);
  const visible = L => L.filter(x => !hidden(x));
  const putOff = L => L.filter(hidden);
  let saveT = 0;
  function save(L){
    const now = Date.now(); L = L.filter(e => e.k === '_clr' || (e.u ? e.u > now - 864e5 : (now - (e.at || 0)) < 90 * 864e5)).slice(-80);   // a finished Later goes after a day; others after 90 days
    const s = hub.session(); if(s && s.me){ s.me.cards = Object.assign({}, s.me.cards || {}, {nl: L}); store.set('lhq_session', s); }
    clearTimeout(saveT); saveT = setTimeout(() => hub.api('people', {method: 'POST', body: JSON.stringify({action: 'cards', page: 'nl', cards: L})}).catch(() => toast('Couldn’t save that online. It holds on this device.')), 400);
    refresh();
  }
  const put = (x, e) => save(L0().filter(y => y.k !== keyOf(x)).concat(Object.assign({k: keyOf(x), t: String(x.t || '').slice(0, 90), href: x.href || '', at: Date.now()}, e)));
  const drop = k => save(L0().filter(y => y.k !== k));
  function refresh(){ try{ if(window.lhqBellRefresh) lhqBellRefresh(); if(typeof render === 'function') render(); }catch(e){} }
  /* the times on offer */
  function times(){
    const d = new Date(), at = (dd, h) => { const x = new Date(dd); x.setHours(h, 0, 0, 0); return x; }, T = [];
    if(d.getHours() < 16) T.push(['This evening', '18:00', at(d, 18)]); else T.push(['In 3 hours', String(new Date(Date.now() + 108e5).toTimeString()).slice(0, 5), new Date(Date.now() + 108e5)]);
    const tm = new Date(d); tm.setDate(d.getDate() + 1); T.push(['Tomorrow', '07:00', at(tm, 7)]);
    const mo = new Date(d); mo.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7)); T.push(['Monday', `${mo.getDate()} ${mo.toLocaleString('en-GB', {month: 'short'})} · 07:00`, at(mo, 7)]);
    return T;
  }
  const whenTxt = u => { const d = new Date(u), t = new Date(); const sameDay = (a, b) => a.toDateString() === b.toDateString(), tm = new Date(t); tm.setDate(t.getDate() + 1);
    return (sameDay(d, t) ? 'today' : sameDay(d, tm) ? 'tomorrow' : d.toLocaleDateString('en-GB', {weekday: 'short', day: 'numeric', month: 'short'})) + ' at ' + d.toTimeString().slice(0, 5); };
  const mayGive = () => ['director', 'admin'].includes(me().role) && !window.VIEWAS;
  /* ··· on a line */
  let cur = null;
  function menu(x){
    cur = x; const T = times(), P = mayGive() ? HD.people().filter(p => p.id !== me().id && p.active !== false && ['director', 'admin', 'bdo', 'tutor'].includes(p.role)) : [];
    openSheet(`<div class="hx"><h3>${esc(x.t)}</h3><button class="ib" data-close aria-label="Close">✕</button></div>${x.s ? `<p class="sp">${esc(x.s)}</p>` : ''}
      <div class="card"><div class="it" style="cursor:default"><span class="ico">${ic('clock')}</span><span class="t"><b>Later</b><small>Hidden until then</small></span></div>
        <div class="nl-when">${T.map(([l, s], i) => `<button type="button" data-nlu="${i}"><b>${l}</b><small>${s}</small></button>`).join('')}<label><b>Pick a day</b><input type="date" class="in" id="nlDay" min="${today()}"></label></div></div>
      ${P.length ? `<div class="card"><div class="it" style="cursor:default"><span class="ico">${ic('user')}</span><span class="t"><b>Hand to…</b><small>Becomes a job on their Home</small></span></div>
        <div class="nl-hand"><select class="in" id="nlTo"><option value="">Choose</option>${P.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select><button type="button" class="btn n" id="nlGive">Hand over</button></div></div>` : ''}
      <div class="card"><button type="button" class="it" data-nlnn><span class="ico">${ic('box')}</span><span class="t"><b>Not needed</b><small>Hidden until something about it changes</small></span></button></div>
      ${x.href ? `<a class="btn full" href="${esc(x.href)}" data-close>Open</a>` : ''}`);
    T.forEach(([, , d], i) => { const b = document.querySelector(`[data-nlu="${i}"]`); if(b) b.onclick = () => later(d); });
    const dy = document.getElementById('nlDay'); if(dy) dy.onchange = () => { if(dy.value) later(new Date(dy.value + 'T07:00:00')); };
    const g = document.getElementById('nlGive'); if(g) g.onclick = give;
    const nn = document.querySelector('[data-nlnn]'); if(nn) nn.onclick = () => { put(cur, {n: sigOf(cur)}); done('Not needed · back if it changes', cur); };
  }
  function done(msg, x){ closeSheet(); const k = keyOf(x); toastUndo(msg, () => drop(k)); }
  function later(d){ if(!(d > new Date())) return toast('Choose a time after now'); put(cur, {u: +d}); done('Back ' + whenTxt(+d), cur); }
  async function give(){
    const to = (document.getElementById('nlTo') || {}).value; if(!to) return toast('Choose who to hand it to');
    const p = HD.people().find(x => x.id === to), x = cur;
    try{ const r = await hub.api('jobs', {method: 'POST', body: JSON.stringify({action: 'add', what: (x.t + (x.s ? ' · ' + x.s : '')).slice(0, 140), to})});
      put(x, {h: p ? p.name : '', j: r.id}); done(`Handed to ${p ? first(p.name) : 'them'} · a job on their Home`, x); }
    catch(e){ toast(e.message || 'Couldn’t hand it over'); }
  }
  /* a message with Undo */
  function toastUndo(msg, undo){
    let el = document.getElementById('nlToast'); if(el) el.remove();
    el = document.createElement('div'); el.id = 'nlToast'; el.className = 'nl-toast'; el.innerHTML = `<span>${esc(msg)}</span><button type="button">Undo</button>`;
    document.body.appendChild(el); el.querySelector('button').onclick = () => { undo(); el.remove(); toast('Back on your list'); };
    setTimeout(() => el.remove(), 6000);
  }
  /* the list of what is put off, from the bell or Home */
  function listSheet(){
    const L = L0().filter(e => e.k !== '_clr'), now = Date.now();
    const la = L.filter(e => e.u && e.u > now), ha = L.filter(e => e.h), nn = L.filter(e => e.n != null);
    const row = (e, sub, btn) => `<div class="it"><span class="ico" style="color:var(--am)">${ic('alert')}</span><span class="t"><b>${esc(e.t)}</b><small>${esc(sub)}</small></span><button type="button" class="btn sm" data-nlback="${esc(e.k)}">${btn}</button></div>`;
    openSheet(`<div class="hx"><h3>Later and not needed</h3><button class="ib" data-close aria-label="Close">✕</button></div><p class="sp">Back on their own, or when they change.</p>
      ${la.length || ha.length ? `<div class="h2">Later</div><div class="card one">${la.map(e => row(e, 'Back ' + whenTxt(e.u), 'Now')).join('')}${ha.map(e => row(e, `Handed to ${e.h} · ${ago(e.at)}`, 'Take back')).join('')}</div>` : ''}
      ${nn.length ? `<div class="h2">Not needed</div><div class="card one">${nn.map(e => row(e, `Hidden ${nice(new Date(e.at).toISOString().slice(0, 10))} · back if it changes`, 'Bring back')).join('')}</div>` : ''}
      ${la.length || ha.length || nn.length ? '' : '<p class="empty">Nothing put off.</p>'}`);
    document.querySelectorAll('[data-nlback]').forEach(b => b.onclick = () => { drop(b.dataset.nlback); listSheet(); });
  }
  function countOff(L){ const now = Date.now(), A = L0(); const off = L.filter(hidden); return {later: off.filter(x => { const e = stateOf(x); return e && (e.u || e.h); }).length, nn: off.filter(x => { const e = stateOf(x); return e && e.n != null; }).length}; }
  const offLine = L => { const c = countOff(L); if(!c.later && !c.nn) return '';
    return `<button type="button" class="it nl-off" data-nllist><span class="ico">${ic('clock')}</span><span class="t"><b>${[c.later ? c.later + ' for later' : '', c.nn ? c.nn + ' not needed' : ''].filter(Boolean).join(' · ')}</b></span><span class="chev">›</span></button>`; };
  /* info: Clear all → Earlier */
  const hsh = t => { let h = 5381; for(let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  const clrE = () => L0().find(e => e.k === '_clr') || {};
  const clearedAt = () => clrE().at || 0;
  /* cleared: by time when the line has one, else by the line itself (kept as short fingerprints) */
  const isCleared = x => (x.at && x.at <= clearedAt()) || (clrE().s || []).includes(hsh(sigOf(x)));
  const clearInfo = L => save(L0().filter(e => e.k !== '_clr').concat({k: '_clr', at: Date.now(), s: (L || []).map(x => hsh(sigOf(x))).slice(0, 60)}));
  /* ··· on any line: a span (it can sit inside a link or a button row); the item is kept by its key */
  const REG = new Map();
  const dots = x => { const k = keyOf(x); REG.set(k, x); return `<span class="nl-dots" role="button" tabindex="0" data-nli="${esc(k)}" aria-label="Later, hand to or not needed">···</span>`; };
  const onDots = e => { const t = e.target.closest && e.target.closest('[data-nli]'); if(!t) return; if(e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); e.stopPropagation(); const x = REG.get(t.dataset.nli); if(x) menu(x); };
  document.addEventListener('click', onDots, true); document.addEventListener('keydown', onDots, true);
  document.addEventListener('click', e => { const t = e.target.closest && e.target.closest('[data-nllist]'); if(t){ e.preventDefault(); listSheet(); } });
  const css = `.nl-dots{flex:none;margin-left:4px;width:34px;height:34px;border-radius:10px;border:1px solid var(--line);background:var(--surface);color:var(--muted);font-weight:800;letter-spacing:1px;cursor:pointer;display:grid;place-items:center;padding:0}
.nl-dots:hover{border-color:var(--accent);color:var(--accent)}.nl-when{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:0 14px 14px}.nl-when button,.nl-when label{border:1px solid var(--line);border-radius:12px;padding:9px;text-align:center;background:var(--surface);cursor:pointer;font:inherit;color:inherit;min-width:0}
.nl-when small{display:block;color:var(--muted);font-size:11.5px}.nl-when label input{margin-top:4px;padding:4px 6px;min-height:0;font-size:13px;width:100%}.nl-hand{display:flex;gap:8px;padding:0 14px 14px}.nl-hand select{flex:1;min-width:0}
.nl-toast{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(84px + env(safe-area-inset-bottom));z-index:120;background:#14213d;color:#fff;border-radius:14px;padding:11px 14px;display:flex;gap:16px;align-items:center;font-weight:700;font-size:13.5px;box-shadow:0 10px 30px rgba(0,0,0,.3);width:max-content;max-width:calc(100vw - 24px)}
.nl-toast button{all:unset;cursor:pointer;color:#f4b223;font-weight:800}.nl-off b{font-size:13.5px}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  return {keyOf, sigOf, hidden, visible, putOff, menu, listSheet, offLine, countOff, clearedAt, isCleared, clearInfo, dots};
})();

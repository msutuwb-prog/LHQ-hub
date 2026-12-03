/* LHQ Hub › Marathon pages for LHQ (Mockup 29): #mara (runs), #mara/<id> (the master: one weekend, every subject side by
   side; By subject, mode and tutor), #mara/<id>/book (bookings), #mara/<id>/fig (figures). Set-up and pamphlets in sheets.
   Families book on /marathon.html; tutors and families see their sessions at #teach/mara and #me/mara. Rules in marathon.js. */
window.MARAUI = (function(){
  const M = () => window.MARA, e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const nk = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' '), mk = n => 'MWK ' + Math.round(n || 0).toLocaleString('en-US');
  const re = () => { if(typeof render === 'function') render(); }, may = () => isDir() || can('tutors'), mayBk = () => isDir() || can('students') || can('money');
  const K = () => store.get('lhq_mara', {}) || {}, RUNS = () => Object.values(K().runs || {}).filter(r => r && !r.del).sort((a, b) => ((b.sats || [])[0] || '').localeCompare((a.sats || [])[0] || ''));
  const BK = () => Object.values(store.get('lhq_mbk', {}) || {}).filter(b => b && !b.del), run = id => (K().runs || {})[id];
  const save = r => { const o = JSON.parse(JSON.stringify(K())); o.runs = o.runs || {}; o.runs[r.id] = Object.assign({}, r, {at: Date.now(), by: (HD.me() || {}).name}); store.set('lhq_mara', o); };
  const dl = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', {weekday: 'short', day: 'numeric', month: 'short'}), ds = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', {day: 'numeric', month: 'short'});
  const tutors = () => [...new Set(saved.filter(d => d.type === 'card').flatMap(d => (d.subjects || []).map(x => x.tutor)).concat((HD.people() || []).filter(p => p.role === 'tutor' || p.tutor).map(p => p.name)).filter(Boolean))].sort();
  const need = () => { if(window.TOPICS) return false; if(!need.p) need.p = (typeof loadScript === 'function' ? loadScript('topics.js') : Promise.resolve()).then(re).catch(() => {}); return true; };
  const ST = {wk: 0, sub: '', mode: '', edit: false, pick: null, bf: 'unpaid'};

  /* ---------- the runs ---------- */
  function list(){ const L = RUNS(), B = BK();
    return `<div class="ph"><div class="tt"><h1>Marathon</h1><p>Weekend sessions by topic · its own programme</p></div><div class="acts">${may() ? '<button class="btn n sm" data-mnew>+ New Marathon</button>' : ''}<a class="btn sm" href="marathon.html" target="_blank" rel="noopener">Booking page ↗</a></div></div>
      <div class="card">${L.map(r => { const b = B.filter(x => x.run === r.id); return `<a class="it" href="#mara/${r.id}"><span class="t"><b>${e(r.name)}</b><small>${(r.sats || []).length} weekend${(r.sats || []).length === 1 ? '' : 's'}${(r.sats || []).length ? ' · ' + ds(r.sats[0]) + ' – ' + ds(M().addD(r.sats[r.sats.length - 1], 1)) : ''} · ${(r.subs || []).map(x => e(x.sub)).join(', ')} · ${b.length} booking${b.length === 1 ? '' : 's'}</small></span><span class="tag ${r.st === 'pub' ? 'ok' : ''}">${r.st === 'pub' ? 'Published' : 'Draft'}</span></a>`; }).join('') || '<p class="empty">No Marathons yet.</p>'}</div>
      <p class="note">Families book on the booking page (share its link). Only published Marathons show there. A booking makes an invoice; paying holds the places.</p>`; }

  /* ---------- set up a run (and change it later) ---------- */
  function openSetup(id){ const r0 = id ? JSON.parse(JSON.stringify(run(id))) : {id: 'm' + Date.now().toString(36), name: 'IGCSE Marathon', lv: 'IGCSE', sats: [], sat: M().DEF.sat.slice(), sun: M().DEF.sun.slice(), len: 50, brk: 10, cap: Object.assign({}, M().DEF.cap), price: Object.assign({}, M().DEF.price), pamPrice: M().DEF.pamPrice, subs: M().SUBS.map(sub => ({sub, tip: '', ton: ''})), pams: [], top: {}, links: {}, st: 'draft'};
    const T = tutors(), first = r0.sats[0] || (() => { const d = new Date(); d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7 || 7)); return d.toISOString().slice(0, 10); })();
    const draw = () => { const n = r0.sats.length || 4;
      openSheet(`<div class="hx"><h3>${id ? 'Marathon set-up' : 'New Marathon'}</h3><button class="ib" data-close>✕</button></div>
        <label class="f"><span>Name</span><input class="in" id="msN" value="${e(r0.name)}"></label>
        <div class="r2"><label class="f"><span>Level</span><select class="in" id="msL">${['IGCSE', 'AS Level', 'A Level'].map(l => `<option${r0.lv === l ? ' selected' : ''}>${l}</option>`).join('')}</select></label><label class="f"><span>First Saturday</span><input class="in" type="date" id="msF" value="${first}"></label></div>
        <div class="r2"><label class="f"><span>Weekends</span><input class="in" id="msW" inputmode="numeric" value="${n}"></label><label class="f"><span>Session · break (min)</span><input class="in" id="msLB" value="${r0.len} · ${r0.brk}"></label></div>
        <div class="r2"><label class="f"><span>Saturday</span><input class="in" id="msSa" value="${r0.sat.join(' – ')}"></label><label class="f"><span>Sunday</span><input class="in" id="msSu" value="${r0.sun.join(' – ')}"></label></div>
        <div class="r2"><label class="f"><span>Places in person</span><input class="in" id="msCi" inputmode="numeric" value="${r0.cap.ip}"></label><label class="f"><span>Places online</span><input class="in" id="msCo" inputmode="numeric" value="${r0.cap.on}"></label></div>
        <div class="r2"><label class="f"><span>In person, MWK</span><input class="in" id="msPi" inputmode="numeric" value="${r0.price.ip}"></label><label class="f"><span>Online, MWK</span><input class="in" id="msPo" inputmode="numeric" value="${r0.price.on}"></label></div>
        <div class="f"><span>Subjects and tutors <small>(one tutor per mode for the whole weekend)</small></span></div>
        <div class="card">${r0.subs.map((x, i) => `<div class="it" style="flex-wrap:wrap;gap:6px"><input class="in" data-mss="${i}" value="${e(x.sub)}" style="flex:1 1 140px"><select class="in" data-msi="${i}" style="flex:1 1 140px"><option value="">In person: choose…</option>${T.map(t => `<option${t === x.tip ? ' selected' : ''}>${e(t)}</option>`).join('')}</select><select class="in" data-mso="${i}" style="flex:1 1 140px"><option value="">Online: choose…</option>${T.map(t => `<option${t === x.ton ? ' selected' : ''}>${e(t)}</option>`).join('')}</select><button type="button" class="ib" data-msx="${i}" aria-label="Remove">✕</button></div>`).join('')}<button type="button" class="it" data-msadd><span class="t"><b style="color:var(--accent)">+ Add a subject</b></span></button></div>
        <button class="btn n full" id="msGo" style="margin-top:12px">${id ? 'Save' : 'Make the timetable'}</button>${id ? '<p class="note">Changing dates or times keeps the topics already set where the slot still exists.</p>' : ''}`);
      const sh = document.getElementById('sheet'), v = i => sh.querySelector('#' + i).value, rd = () => { sh.querySelectorAll('[data-mss]').forEach(i => { r0.subs[+i.dataset.mss].sub = i.value.trim(); }); sh.querySelectorAll('[data-msi]').forEach(i => { r0.subs[+i.dataset.msi].tip = i.value; }); sh.querySelectorAll('[data-mso]').forEach(i => { r0.subs[+i.dataset.mso].ton = i.value; }); };
      sh.querySelectorAll('[data-msx]').forEach(b => b.onclick = () => { rd(); r0.subs.splice(+b.dataset.msx, 1); draw(); });
      sh.querySelector('[data-msadd]').onclick = () => { rd(); r0.subs.push({sub: '', tip: '', ton: ''}); draw(); };
      sh.querySelector('#msGo').onclick = () => { rd(); const f = v('msF'), w = Math.max(1, Math.min(20, +v('msW') || 1)); if(new Date(f + 'T12:00:00').getDay() !== 6) return toast('The first day must be a Saturday');
        const [len, brk] = v('msLB').split(/[^0-9]+/).map(Number), tm = x => (x.match(/\d{1,2}:\d{2}/g) || []).map(t => t.padStart(5, '0'));
        Object.assign(r0, {name: v('msN').trim() || 'Marathon', lv: v('msL'), sats: Array.from({length: w}, (_, i) => M().addD(f, 7 * i)), len: len || 50, brk: brk || 10, sat: tm(v('msSa')).length === 2 ? tm(v('msSa')) : r0.sat, sun: tm(v('msSu')).length === 2 ? tm(v('msSu')) : r0.sun,
          cap: {ip: +v('msCi') || 10, on: +v('msCo') || 10}, price: {ip: +v('msPi') || 0, on: +v('msPo') || 0}, subs: r0.subs.filter(x => x.sub)});
        if(!r0.subs.length) return toast('Add a subject'); save(r0); closeSheet(); location.hash = '#mara/' + r0.id; re(); toast(id ? 'Saved' : 'Timetable made: fill in the topics'); }; };
    draw(); }

  /* ---------- the master: one weekend, subjects side by side ---------- */
  function master(id){ const r = run(id); if(!r) return '<p class="empty">Not found.</p>'; if(need()) return '<p class="empty">Loading…</p>';
    const wk = Math.min(ST.wk, Math.max(0, (r.sats || []).length - 1)), sat = (r.sats || [])[wk]; if(!sat) return `<a class="crumb" href="#mara">‹ Marathon</a><p class="empty">No weekends set. <button class="btn sm" data-mset="${r.id}">Set up</button></p>`;
    const S = M().sessions(r).filter(x => x.wk === wk), P = M().places(r, BK(), saved), narrow = matchMedia('(max-width:640px)').matches, sub1 = ST.sub || (narrow ? (r.subs[0] || {}).sub : ''), subs = (r.subs || []).filter(x => !sub1 || x.sub === sub1), modes = ST.mode ? [ST.mode] : ['ip', 'on'];
    const cnt = (k, md) => ((P[k + '|' + md] || {}).paid || []).length, un = (k, md) => ((P[k + '|' + md] || {}).unpaid || []).length, cap = md => M().capOf(r, md);
    const box = x => { const sel = ST.pick === x.k; return `<button type="button" class="ma-bx${sel ? ' sel' : ''}${x.topic ? '' : ' empty'}" data-mbx="${e(x.k)}"${ST.edit ? ' draggable="true"' : ''}><b>${e(x.topic || (ST.edit ? '+ Topic' : '—'))}</b>${modes.map(md => `<span class="md">${M().MODE[md]} <em class="${cnt(x.k, md) >= cap(md) ? 'full' : ''}">${cnt(x.k, md)}/${cap(md)}${un(x.k, md) ? ` <small>+${un(x.k, md)}</small>` : ''}</em></span>`).join('')}</button>`; };
    const day = (w, d) => { const sl = M().slotsOf(r, w); return `<div class="ma-day">${dl(d)}</div>` + sl.map(s => `<div class="ma-tm">${s}</div>` + subs.map(x => box(S.find(y => y.d === d && y.s === s && y.sub === x.sub) || {k: M().key(d, s, x.sub), topic: ''})).join('')).join(''); };
    const nb = BK().filter(b => b.run === r.id).length, pub = r.st === 'pub';
    return `<a class="crumb" href="#mara">‹ Marathon</a><div class="ph"><div class="tt"><h1>${e(r.name)}</h1><p>Weekend ${wk + 1} · ${dl(sat)} – ${dl(M().addD(sat, 1))} · <b>${pub ? 'published' : 'draft'}</b> · ${nb} booking${nb === 1 ? '' : 's'}</p></div>
      <div class="acts"><a class="btn sm" href="#mara/${r.id}/book">Bookings</a><a class="btn sm" href="#mara/${r.id}/fig">Figures</a>${may() ? `<button class="btn sm" data-mset="${r.id}">Set-up</button><button class="btn sm" data-mpam="${r.id}">Pamphlets · ${(r.pams || []).length}</button><button class="btn sm" data-mlink="${r.id}">Online links</button><button class="btn sm ${ST.edit ? 'n' : ''}" data-medit>${ST.edit ? 'Done' : 'Edit'}</button>${pub ? `<button class="btn sm" data-munpub="${r.id}">Unpublish</button>` : `<button class="btn n sm" data-mpub="${r.id}">Publish</button>`}` : ''}</div></div>
      <div class="mt-f"><select class="in" id="maW">${(r.sats || []).map((d, i) => `<option value="${i}"${i === wk ? ' selected' : ''}>Weekend ${i + 1} · ${ds(d)}</option>`).join('')}</select><select class="in" id="maS">${narrow ? '' : '<option value="">All subjects</option>'}${(r.subs || []).map(x => `<option${sub1 === x.sub ? ' selected' : ''}>${e(x.sub)}</option>`).join('')}</select><select class="in" id="maM"><option value="">In person and online</option><option value="ip"${ST.mode === 'ip' ? ' selected' : ''}>In person only</option><option value="on"${ST.mode === 'on' ? ' selected' : ''}>Online only</option></select></div>
      ${ST.edit ? `<div class="tt-edbar"><button class="btn sm" data-mfill="${r.id}">Fill topics in order…</button><button class="btn sm" data-mcopy="${r.id}">Copy to the next weekend</button><span class="note" style="margin:0">Tap a box to set its topic. Tap one box, then another in the same subject, to swap them${matchMedia('(hover:hover)').matches ? ', or drag one onto another' : ''}.</span></div>` : ''}
      <div class="card pad tt-card" data-full><div class="ma-g" style="grid-template-columns:58px repeat(${subs.length},minmax(0,1fr))"><div></div>${subs.map(x => `<div class="ma-h">${e(x.sub)}<small>${e([x.tip, x.ton].filter(Boolean).map(t => t.split(' ')[0]).join(' · ') || 'no tutors yet')}</small></div>`).join('')}${day('sat', sat)}${day('sun', M().addD(sat, 1))}</div></div>
      <p class="note">Numbers are paid places out of ${cap('ip')}; "+2" is booked but not paid. Tap a box to see who's registered${may() ? ' or change the topic' : ''}. ${pub ? 'Changing a published topic tells everyone booked on it.' : 'Nothing is on the booking page until you publish.'}</p>`; }

  /* a session: who's registered, by mode; change its topic */
  function openBox(id, k){ const r = run(id), x = M().sessions(r).find(y => y.k === k) || {k, d: k.split('|')[0], s: k.split('|')[1], sub: (r.subs.find(y => nk(y.sub) === k.split('|')[2]) || {}).sub, topic: ''}, P = M().places(r, BK(), saved); let md = 'ip';
    const draw = () => { const p = P[k + '|' + md] || {paid: [], unpaid: []}, L = p.paid.map(b => ({b, ok: 1})).concat(p.unpaid.map(b => ({b, ok: 0}))), tl = M().topicsOf(r, x.sub);
      openSheet(`<div class="hx"><h3>${e(x.topic || 'No topic yet')}</h3><button class="ib" data-close>✕</button></div><p class="sp">${e(x.sub)} · ${dl(x.d)} · ${x.s}–${M().hm(M().mins(x.s) + (+r.len || 50))} · ${e(md === 'ip' ? x.tip || 'no tutor' : x.ton || 'no tutor')}</p>
        <div class="seg tt-seg"><button type="button" class="${md === 'ip' ? 'on' : ''}" data-mbm="ip">In person · ${p === P[k + '|ip'] ? p.paid.length : ((P[k + '|ip'] || {}).paid || []).length}/${M().capOf(r, 'ip')}</button><button type="button" class="${md === 'on' ? 'on' : ''}" data-mbm="on">Online · ${((P[k + '|on'] || {}).paid || []).length}/${M().capOf(r, 'on')}</button></div>
        <div class="card" style="margin-top:10px">${L.map(({b, ok}) => `<a class="it" href="${typeof stuHref === 'function' ? stuHref(b.student) : '#students'}" data-close><span class="t"><b>${e(b.student)}</b><small>${e([b.yr, b.school].filter(Boolean).join(' · '))} · ${e(b.inv)}</small></span><span class="tag ${ok ? 'ok' : 'am'}">${ok ? 'paid' : 'not paid'}</span></a>`).join('') || '<p class="empty">Nobody yet.</p>'}</div>
        ${may() ? `<label class="f" style="margin-top:10px"><span>Topic</span><select class="in" id="mbT"><option value="">—</option>${[...new Set(tl.concat(x.topic ? [x.topic] : []))].map(t => `<option${t === x.topic ? ' selected' : ''}>${e(t)}</option>`).join('')}<option value="__own">Type another…</option></select></label><input class="in" id="mbO" placeholder="Topic" hidden>
          <div class="r2" style="margin-top:8px"><button class="btn" id="mbIns">Insert here, shift the rest</button><button class="btn n" id="mbGo">Save topic</button></div>` : ''}`);
      const sh = document.getElementById('sheet'); sh.querySelectorAll('[data-mbm]').forEach(b => b.onclick = () => { md = b.dataset.mbm; draw(); });
      const sel = sh.querySelector('#mbT'); if(!sel) return; sel.onchange = () => { sh.querySelector('#mbO').hidden = sel.value !== '__own'; };
      const val = () => sel.value === '__own' ? sh.querySelector('#mbO').value.trim() : sel.value;
      sh.querySelector('#mbGo').onclick = () => { setTopic(r, k, val()); closeSheet(); re(); toast('Saved'); };
      sh.querySelector('#mbIns').onclick = () => { insertAt(r, k, val()); closeSheet(); re(); toast('Inserted · the rest moved along'); }; };
    draw(); }
  const subSlots = (r, k) => { const [d, , sk] = k.split('|'), sat = r.sats.find(s => s === d || M().addD(s, 1) === d); return M().sessions(r).filter(y => (y.d === sat || y.d === M().addD(sat, 1)) && nk(y.sub) === sk).map(y => y.k).sort(); };
  function setTopic(r, k, t){ const o = JSON.parse(JSON.stringify(r)); o.top = o.top || {}; if(t) o.top[k] = t; else delete o.top[k]; save(o); }
  function insertAt(r, k, t){ const o = JSON.parse(JSON.stringify(r)); o.top = o.top || {}; const L = subSlots(o, k), i = L.indexOf(k); if(i < 0) return; for(let j = L.length - 1; j > i; j--){ const v = o.top[L[j - 1]]; if(v) o.top[L[j]] = v; else delete o.top[L[j]]; } if(t) o.top[k] = t; else delete o.top[k]; save(o); }
  function swap(r, a, b){ const o = JSON.parse(JSON.stringify(r)); o.top = o.top || {}; const x = o.top[a], y = o.top[b]; if(y) o.top[a] = y; else delete o.top[a]; if(x) o.top[b] = x; else delete o.top[b]; save(o); }
  function openFill(id){ const r = run(id), wk = ST.wk; let sub = ST.sub || (r.subs[0] || {}).sub, from = '';
    const draw = () => { const tl = M().topicsOf(r, sub);
      openSheet(`<div class="hx"><h3>Fill topics in order</h3><button class="ib" data-close>✕</button></div><p class="sp">Weekend ${wk + 1} · fills the empty boxes from the topic you choose, in order. Topics can repeat in later weekends.</p>
        <label class="f"><span>Subject</span><select class="in" id="mfS">${r.subs.map(x => `<option${x.sub === sub ? ' selected' : ''}>${e(x.sub)}</option>`).join('')}</select></label>
        <label class="f"><span>Start from</span><select class="in" id="mfT">${tl.map((t, i) => `<option value="${i}"${String(i) === from ? ' selected' : ''}>${i + 1}. ${e(t)}</option>`).join('') || '<option value="">No topic list for this subject</option>'}</select></label>
        <label class="it" style="cursor:pointer"><input type="checkbox" id="mfO"> <span class="t"><b>Also replace topics already set</b></span></label><button class="btn n full" id="mfGo" style="margin-top:10px">Fill</button>`);
      const sh = document.getElementById('sheet'); sh.querySelector('#mfS').onchange = ev => { sub = ev.target.value; from = ''; draw(); };
      sh.querySelector('#mfGo').onclick = () => { const i0 = +sh.querySelector('#mfT').value || 0, over = sh.querySelector('#mfO').checked, o = JSON.parse(JSON.stringify(r)); o.top = o.top || {};
        const L = M().sessions(o).filter(x => x.wk === wk && x.sub === sub).map(x => x.k).sort(); let i = i0; L.forEach(k => { if(!over && o.top[k]) return; if(i < tl.length) o.top[k] = tl[i++]; });
        save(o); closeSheet(); re(); toast('Filled'); }; };
    draw(); }
  function copyNext(id){ const r = run(id), wk = ST.wk; if(wk + 1 >= r.sats.length) return toast('This is the last weekend'); const o = JSON.parse(JSON.stringify(r)); o.top = o.top || {};
    M().sessions(o).filter(x => x.wk === wk).forEach(x => { const t = o.top[x.k]; if(!t) return; const d2 = M().addD(x.d, 7), k2 = M().key(d2, x.s, x.sub); if(!o.top[k2]) o.top[k2] = t; }); save(o); ST.wk = wk + 1; re(); toast('Copied to the next weekend (empty boxes only)'); }
  function openPams(id){ const r = JSON.parse(JSON.stringify(run(id))); r.pams = r.pams || [];
    const draw = () => { openSheet(`<div class="hx"><h3>Pamphlets</h3><button class="ib" data-close>✕</button></div><p class="sp">Each is a named compilation of a chapter's topics, sold with bookings.</p>
      <div class="card">${r.pams.map((p, i) => `<button class="it" data-pe="${i}"><span class="t"><b>${e(p.name)} · ${e(p.sub)}</b><small>${e(p.kind)} · Chapter: ${e(p.ch)} · ${(p.tks || []).length} topics · ${mk(p.price)}</small></span></button>`).join('')}<button class="it" data-pe="new"><span class="t"><b style="color:var(--accent)">+ Add a pamphlet</b></span></button></div>`);
      document.querySelectorAll('#sheet [data-pe]').forEach(b => b.onclick = () => edit(b.dataset.pe)); };
    const edit = i => { const p = i === 'new' ? {id: 'p' + Date.now().toString(36), name: '', kind: 'SRA', sub: (r.subs[0] || {}).sub || '', ch: '', tks: [], price: r.pamPrice || M().DEF.pamPrice} : Object.assign({}, r.pams[+i]), tl = () => M().topicsOf(r, p.sub);
      const d2 = () => { openSheet(`<div class="hx"><h3>${i === 'new' ? 'New pamphlet' : e(p.name)}</h3><button class="ib" data-close>✕</button></div>
        <label class="f"><span>Name</span><input class="in" id="pN" value="${e(p.name)}" placeholder="e.g. SRA Topic Comp 1"></label>
        <div class="r2"><label class="f"><span>Kind</span><select class="in" id="pK">${['SRA', 'ARS'].map(k => `<option${p.kind === k ? ' selected' : ''}>${k}</option>`).join('')}</select></label><label class="f"><span>Subject</span><select class="in" id="pS">${r.subs.map(x => `<option${x.sub === p.sub ? ' selected' : ''}>${e(x.sub)}</option>`).join('')}</select></label></div>
        <div class="r2"><label class="f"><span>Chapter</span><input class="in" id="pC" value="${e(p.ch)}" placeholder="e.g. Numbers"></label><label class="f"><span>Price, MWK</span><input class="in" id="pP" inputmode="numeric" value="${e(p.price)}"></label></div>
        <div class="f"><span>Topics in it · ${p.tks.length}</span></div><div class="card one" style="max-height:240px;overflow:auto">${tl().map((t, i, A) => { const c = M().chapterOf(r, p.sub, t), c0 = i ? M().chapterOf(r, p.sub, A[i - 1]) : null; return (c && c !== c0 ? `<div class="cap" style="padding:8px 14px 2px">${e(c)}</div>` : '') + `<label class="it" style="cursor:pointer"><input type="checkbox" data-pt="${e(t)}"${p.tks.includes(t) ? ' checked' : ''}> <span class="t"><b style="font-weight:600">${e(t)}</b></span></label>`; }).join('') || '<p class="empty">No topic list for this subject.</p>'}</div>
        <div class="r2" style="margin-top:10px">${i !== 'new' ? '<button class="btn" id="pDel">Remove</button>' : '<span></span>'}<button class="btn n" id="pGo">Save</button></div>`);
        const sh = document.getElementById('sheet'), rd = () => { p.name = sh.querySelector('#pN').value.trim(); p.kind = sh.querySelector('#pK').value; p.ch = sh.querySelector('#pC').value.trim(); p.price = +sh.querySelector('#pP').value || 0; };
        sh.querySelector('#pS').onchange = ev => { rd(); p.sub = ev.target.value; p.tks = []; d2(); };
        sh.querySelectorAll('[data-pt]').forEach(c => c.onchange = () => { c.checked ? p.tks.push(c.dataset.pt) : p.tks.splice(p.tks.indexOf(c.dataset.pt), 1); });
        const del = sh.querySelector('#pDel'); if(del) del.onclick = () => { r.pams.splice(+i, 1); save(r); draw(); };
        sh.querySelector('#pGo').onclick = () => { rd(); if(!p.ch && p.tks.length) p.ch = M().chapterOf(r, p.sub, p.tks[0]); if(!p.name || !p.ch) return toast('Name it and give its chapter'); if(i === 'new') r.pams.push(p); else r.pams[+i] = p; save(r); re(); draw(); }; };
      d2(); };
    draw(); }
  function openLinks(id){ const r = JSON.parse(JSON.stringify(run(id))), wk = ST.wk, sat = r.sats[wk]; r.links = r.links || {};
    openSheet(`<div class="hx"><h3>Online links · weekend ${wk + 1}</h3><button class="ib" data-close>✕</button></div><p class="sp">One link per subject per day. Paid online students see it in the app from 15 minutes before.</p>
      <div class="card">${r.subs.flatMap(x => [sat, M().addD(sat, 1)].map(d => `<div class="it" style="flex-wrap:wrap"><span class="t" style="min-width:140px"><b>${e(x.sub)}</b><small>${dl(d)}</small></span><input class="in" style="flex:2" data-ml="${d}|${nk(x.sub)}" value="${e(r.links[d + '|' + nk(x.sub)] || '')}" placeholder="https://"></div>`)).join('')}</div><button class="btn n full" id="mlGo" style="margin-top:10px">Save</button>`);
    document.getElementById('mlGo').onclick = () => { document.querySelectorAll('[data-ml]').forEach(i => { if(i.value.trim()) r.links[i.dataset.ml] = i.value.trim(); else delete r.links[i.dataset.ml]; }); save(r); closeSheet(); toast('Saved'); }; }

  /* ---------- bookings ---------- */
  function bookings(id){ const r = run(id); if(!r) return '<p class="empty">Not found.</p>'; const B = BK().filter(b => b.run === id), P = M().places(r, BK(), saved);
    const st = b => { const H = M().held(r, b, saved), n = (b.items || []).length, paid = M().paidOf(b.inv, saved), filled = (b.items || []).filter(i => !H.has(i.k + '|' + i.mode) && ((P[i.k + '|' + i.mode] || {}).paid || []).length >= M().capOf(r, i.mode));
      return {H, n, paid, filled, cls: filled.length ? 'filled' : H.size >= n && n ? 'paid' : 'unpaid'}; };
    const L = B.map(b => Object.assign({b}, st(b))), c = k => L.filter(x => x.cls === k).length, F = L.filter(x => x.cls === ST.bf).sort((a, b) => b.b.at - a.b.at);
    const S = new Map(M().sessions(r).map(x => [x.k, x]));
    return `<a class="crumb" href="#mara/${id}">‹ ${e(r.name)}</a><div class="ph"><div class="tt"><h1>Bookings</h1><p>${e(r.name)} · ${B.length} booking${B.length === 1 ? '' : 's'}</p></div></div>
      <div class="seg" style="margin-bottom:10px">${[['unpaid', 'Not paid'], ['paid', 'Paid'], ['filled', 'Filled before paying']].map(([k, l]) => `<button class="${ST.bf === k ? 'on' : ''}" data-mbf="${k}">${l} · ${c(k)}</button>`).join('')}</div>
      <div class="card">${F.map(x => `<div class="it" style="flex-wrap:wrap"><span class="t" style="min-width:200px"><b>${e(x.b.student)} · ${x.n} session${x.n === 1 ? '' : 's'}${(x.b.pams || []).length ? ' + ' + x.b.pams.length + ' pamphlet' + (x.b.pams.length === 1 ? '' : 's') : ''}</b><small>${e(x.b.inv)} · paid ${mk(x.paid)} · ${e(x.b.par && x.b.par.name || '')} ${e(x.b.par && x.b.par.phone || x.b.phone || '')}${x.filled.length ? '<br>Full before paying: ' + x.filled.map(i => { const s = S.get(i.k); return s ? `${e(s.sub)} ${dl(s.d)} ${s.s} (${M().MODE[i.mode]})` : ''; }).join(', ') : ''}</small></span>
        <a class="btn sm" href="doc.html?id=${encodeURIComponent(x.b.invId || '')}">Invoice</a>${x.filled.length && mayBk() ? `<button class="btn sm" data-moff="${x.b.id}">Offer another</button>` : ''}</div>`).join('') || '<p class="empty">None here.</p>'}</div>
      <p class="note">Paid places are held in date order as far as the money goes. When a session fills before someone pays, offer them another session: their invoice line is changed to match.</p>`; }
  function openOffer(bid){ const b = (store.get('lhq_mbk', {}) || {})[bid], r = run(b.run), P = M().places(r, BK(), saved), H = M().held(r, b, saved), S = M().sessions(r).filter(x => x.topic && x.d >= HD.today());
    const bad = (b.items || []).filter(i => !H.has(i.k + '|' + i.mode) && ((P[i.k + '|' + i.mode] || {}).paid || []).length >= M().capOf(r, i.mode)); let ix = 0, to = '';
    const draw = () => { const i = bad[ix], x = S.find(y => y.k === i.k) || {}, opts = S.filter(y => y.sub === x.sub && y.k !== i.k && ((P[y.k + '|' + i.mode] || {}).paid || []).length < M().capOf(r, i.mode));
      openSheet(`<div class="hx"><h3>Offer another session</h3><button class="ib" data-close>✕</button></div><p class="sp">${e(b.student)} · ${e(x.sub)} · ${e(x.topic)} · ${x.d ? dl(x.d) : ''} ${x.s || ''} is full</p>
        <label class="f"><span>Move to</span><select class="in" id="moT">${opts.map(y => `<option value="${e(y.k)}">${dl(y.d)} ${y.s} · ${e(y.topic)} · ${M().capOf(r, i.mode) - ((P[y.k + '|' + i.mode] || {}).paid || []).length} left</option>`).join('') || '<option value="">No free sessions</option>'}</select></label>
        <button class="btn n full" id="moGo">Move</button><p class="note">The invoice line changes to the new session. Tell the family; the price is the same.</p>`);
      document.getElementById('moGo').onclick = () => { const k2 = document.getElementById('moT').value; if(!k2) return; const A = Object.assign({}, store.get('lhq_mbk', {}) || {}), nb = JSON.parse(JSON.stringify(A[bid]));
        nb.items = nb.items.map(it => it.k === i.k && it.mode === i.mode ? {k: k2, mode: i.mode} : it); nb.moved = (nb.moved || []).concat([{from: i.k, to: k2, at: Date.now()}]); A[bid] = nb; store.set('lhq_mbk', A);
        const inv = saved.find(d => d.id === b.invId), y = S.find(z => z.k === k2), x0 = S.find(z => z.k === i.k);
        if(inv && y && x0){ const d2 = JSON.parse(JSON.stringify(inv)); d2.items = d2.items.map(l => l.desc && l.desc.includes(x0.topic) && l.desc.includes(x0.s) ? Object.assign({}, l, {desc: l.desc.replace(x0.topic, y.topic).replace(dl(x0.d), dl(y.d)).replace(x0.s, y.s)}) : l); const all = store.get('lhq_saved', []), j = all.findIndex(z => z.id === d2.id); if(j >= 0){ d2.savedAt = Date.now(); all[j] = d2; store.set('lhq_saved', all); } }
        closeSheet(); re(); toast('Moved'); }; };
    if(bad.length) draw(); else toast('Nothing to move'); }

  /* ---------- figures ---------- */
  function figures(id){ const r = run(id); if(!r) return ''; const B = BK().filter(b => b.run === id), P = M().places(r, BK(), saved), S = M().sessions(r).filter(x => x.topic);
    const booked = B.reduce((s, b) => { const inv = saved.find(d => d.id === b.invId); return s + (inv && HD.total ? HD.total(inv) : 0); }, 0), paid = B.reduce((s, b) => s + M().paidOf(b.inv, saved), 0);
    const fill = md => { const n = S.length * M().capOf(r, md); return n ? Math.round(S.reduce((s, x) => s + ((P[x.k + '|' + md] || {}).paid || []).length, 0) / n * 100) : 0; };
    const bySub = r.subs.map(x => ({sub: x.sub, n: S.filter(y => y.sub === x.sub).reduce((s, y) => s + ((P[y.k + '|ip'] || {}).paid || []).length + ((P[y.k + '|on'] || {}).paid || []).length, 0)})), mx = Math.max(1, ...bySub.map(x => x.n));
    const top = S.map(x => ({t: `${x.sub} · ${x.topic}`, n: ((P[x.k + '|ip'] || {}).paid || []).length + ((P[x.k + '|on'] || {}).paid || []).length})).sort((a, b) => b.n - a.n).slice(0, 8);
    return `<a class="crumb" href="#mara/${id}">‹ ${e(r.name)}</a><div class="ph"><div class="tt"><h1>Figures</h1><p>${e(r.name)}</p></div></div>
      <div class="ls-kpi"><div><small>Booked</small><b>${mk(booked)}</b></div><div><small>Paid</small><b>${mk(paid)}</b></div><div><small>In person filled</small><b>${fill('ip')}%</b></div><div><small>Online filled</small><b>${fill('on')}%</b></div></div>
      <div class="h2">Paid places by subject</div><div class="card pad">${bySub.map(x => `<div class="ma-bar"><span>${e(x.sub)}</span><i style="width:${Math.round(x.n / mx * 100)}%"></i><b>${x.n}</b></div>`).join('')}</div>
      <div class="h2">Most booked sessions</div><div class="card">${top.map(x => `<div class="it"><span class="t"><b>${e(x.t)}</b></span><b>${x.n}</b></div>`).join('') || '<p class="empty">No paid places yet.</p>'}</div>`; }

  /* ---------- tutors and families: their Marathon sessions ---------- */
  let MD = null;
  function mine(back){ if(!MD){ MD = {loading: 1}; hub.api('mara').then(j => { MD = j; re(); }).catch(err => { MD = {err: err.message}; re(); }); }
    const L = (MD && MD.ses) || [], tutor = (HD.me() || {}).role === 'tutor', now = new Date(), t = HD.today();
    const soon = x => x.d === t && (M().mins(x.s) - (now.getHours() * 60 + now.getMinutes())) <= 15;
    return `<a class="crumb" href="${back}">‹ Back</a><div class="ph"><div class="tt"><h1>Marathon</h1><p>${tutor ? 'Sessions you teach' : 'Your booked sessions'}</p></div></div>
      ${MD && MD.loading ? '<p class="empty">Getting your sessions…</p>' : MD && MD.err ? `<p class="empty">${e(MD.err)}</p>` : `<div class="card">${L.map(x => `<div class="it"><span class="t"><b>${e(x.sub)} · ${e(x.topic)}</b><small>${dl(x.d)} · ${x.s}–${x.e} · ${M().MODE[x.mode]}${tutor ? ` · ${x.n} paid` : ''}${!tutor && !x.paid ? ' · pay ' + e(x.inv) + ' to hold your place' : ''}</small></span>${x.link && (tutor || soon(x)) ? `<a class="btn sm" href="${e(x.link)}" target="_blank" rel="noopener">Join</a>` : `<span class="tag ${tutor || x.paid ? 'ok' : 'am'}">${tutor ? x.n + '/10' : x.paid ? 'paid' : 'not paid'}</span>`}</div>`).join('') || '<p class="empty">No Marathon sessions.</p>'}</div>`}
      ${tutor ? '' : '<a class="btn full" href="marathon.html">+ Book more Marathon sessions</a>'}`; }

  /* ---------- clicks ---------- */
  let dragK = null;
  document.addEventListener('click', ev => { const t = ev.target.closest('[data-mnew],[data-mset],[data-mpam],[data-mlink],[data-medit],[data-mpub],[data-munpub],[data-mbx],[data-mfill],[data-mcopy],[data-mbf],[data-moff]'); if(!t) return; const x = t.dataset, id = (location.hash.split('/')[1] || '');
    if(t.hasAttribute('data-mnew')) return openSetup(''); if(x.mset) return openSetup(x.mset); if(x.mpam) return openPams(x.mpam); if(x.mlink) return openLinks(x.mlink);
    if(t.hasAttribute('data-medit')){ ST.edit = !ST.edit; ST.pick = null; return re(); }
    if(x.mpub){ const r = run(x.mpub), n = M().sessions(r).filter(s => s.topic).length; if(!n) return toast('Set some topics first'); if(!confirm(`Publish ${n} sessions to the booking page?`)) return; save(Object.assign({}, r, {st: 'pub', pubAt: Date.now()})); re(); return toast('Published: the booking page shows it now'); }
    if(x.munpub){ if(!confirm('Take it off the booking page? Bookings already made stay.')) return; save(Object.assign({}, run(x.munpub), {st: 'draft'})); return re(); }
    if(x.mbx){ const r = run(id); if(ST.edit && may()){ if(ST.pick && ST.pick !== x.mbx && ST.pick.split('|')[2] === x.mbx.split('|')[2]){ swap(r, ST.pick, x.mbx); ST.pick = null; re(); return toast('Swapped'); } if(ST.pick === x.mbx){ ST.pick = null; openBox(id, x.mbx); return re(); } ST.pick = x.mbx; return re(); } return openBox(id, x.mbx); }
    if(x.mfill) return openFill(x.mfill); if(x.mcopy) return copyNext(x.mcopy);
    if(x.mbf){ ST.bf = x.mbf; return re(); } if(x.moff) return openOffer(x.moff); });
  document.addEventListener('change', ev => { const i = ev.target.id; if(i === 'maW'){ ST.wk = +ev.target.value; re(); } if(i === 'maS'){ ST.sub = ev.target.value; re(); } if(i === 'maM'){ ST.mode = ev.target.value; re(); } });
  document.addEventListener('dragstart', ev => { const b = ev.target.closest && ev.target.closest('[data-mbx]'); if(!b || !ST.edit) return; dragK = b.dataset.mbx; });
  document.addEventListener('dragover', ev => { const b = ev.target.closest && ev.target.closest('[data-mbx]'); if(b && dragK) ev.preventDefault(); });
  document.addEventListener('drop', ev => { const b = ev.target.closest && ev.target.closest('[data-mbx]'); if(!b || !dragK) return; ev.preventDefault(); const id = location.hash.split('/')[1], k = b.dataset.mbx;
    if(k !== dragK && k.split('|')[2] === dragK.split('|')[2]){ swap(run(id), dragK, k); re(); toast('Swapped'); } else if(k !== dragK) toast('Swap topics within the same subject'); dragK = null; });
  window.addEventListener('hashchange', () => { if(!/^#(me|teach)\/mara/.test(location.hash)) MD = null; });

  function route(id, sub){ if(!id) return list(); if(sub === 'book') return bookings(id); if(sub === 'fig') return figures(id); return master(id); }
  return {route, mine};
})();

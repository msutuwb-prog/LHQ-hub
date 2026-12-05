/* LHQ Hub › Trackers to print (Mockup 36). Tutors (#teach/trk), the L&S Coordinator and staff (#trk) make a spaced repetition
   tracker for a student, with or without a Hub account, print the pack (suggested tracker, manual tracker, day by day and, when the
   student marks their own, a record sheet), mark reviews and reprint from today. Marathon packs come from a booking.
   Dates are worked out by trk.js (here for the preview, on the server when saved, counting the student's other trackers). */
window.TRKUI = (function(){
  const e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const nk = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const re = () => { if(typeof render === 'function') render(); };
  const t0 = () => HD.today(), fd = d => TRK.fd(d), fw = d => TRK.fw(d);
  const ME = () => HD.me() || {}, isStaff = () => ['director', 'admin'].includes(ME().role);
  const SET = () => (((typeof settingsKV === 'function' ? settingsKV() : HD.settings) || {}).trk) || {};
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  let L = null, busy = false;
  async function load(force){ if(busy || (L && !force)) return; busy = true; try{ L = (await hub.api('trk')).trk || []; }catch(err){ L = L || []; } busy = false; re(); }
  const base = () => location.hash.startsWith('#teach') ? '#teach/trk' : '#trk';
  /* who can be picked: students on cards (staff), or the tutor's own students */
  function roster(){ if(!isStaff() && window.TUT && TUT.items) return TUT.items().map(i => ({st: i.st, sub: i.sub, lv: i.lv, topics: i.topics || []}));
    const out = []; (HD.saved || []).filter(d => d && !d.del && d.type === 'card').forEach(c => (c.subjects || []).forEach(x => { let topics = []; try{ if(window.cardTopicNames) topics = cardTopicNames(JSON.parse(JSON.stringify(x))); }catch(err){} out.push({st: c.student, sub: x.name, lv: c.level, topics}); }));
    const by = new Map(); out.forEach(o => by.set(nk(o.st) + '|' + nk(o.sub), o)); return [...by.values()].sort((a, b) => a.st.localeCompare(b.st)); }
  function syllabus(lv, sub){ const T = window.TOPICS || {}; let L0 = [];
    Object.keys(T).forEach(k => { if(lv && !nk(k).includes(nk(lv).split(' ')[0])) return; const S = T[k][Object.keys(T[k]).find(s => nk(s) === nk(sub))]; if(S && S.topics) L0 = L0.concat(S.topics.filter(x => typeof x === 'string')); });
    return [...new Set(L0)]; }

  /* ---------- the list ---------- */
  function list(){ load(); if(!L) return '<p class="empty">Loading…</p>';
    const A = L.filter(x => !x.del).sort((a, b) => b.at - a.at);
    return `${location.hash.startsWith('#teach') ? '<a class="crumb" href="#teach">‹ Home</a>' : ''}<div class="ph"><div class="tt"><h1>Trackers</h1><p>Spaced repetition trackers to print · Learning Day, then +1, +3, +7, +14, +30</p></div><div class="acts">${isStaff() && window.MARA ? '<a class="btn sm" href="#trk/mara">From a Marathon booking</a>' : ''}<a class="btn n sm" href="${base()}/new">+ New</a></div></div>
      <div class="card">${A.map(T => { const done = T.topics.reduce((a, x) => a + Object.keys(x.done || {}).length, 0), all = T.topics.length * 6;
        return `<a class="it" href="${base()}/${e(T.id)}"><span class="t"><b>${e(T.st)}${T.sub ? ' · ' + e(T.sub) : ''}</b><small>${T.src === 'marathon' ? 'Marathon · ' : ''}${T.topics.length} topics · ${fd(T.topics[0].d)} – ${fd(T.end || T.topics[T.topics.length - 1].d)} · ${done} of ${all} reviews in${T.acct ? '' : ' · no Hub account'}${T.self ? ' · student marks' : ''}</small></span><span class="chev">›</span></a>`; }).join('') || '<p class="empty">No trackers yet.</p>'}</div>`; }

  /* ---------- making one ---------- */
  let F = null;
  function fresh(pre){ const S0 = SET(); return Object.assign({st: '', other: '', sub: '', lv: '', first: t0(), gap: 2, cap: +S0.cap || 3, off: [0], self: !!S0.self, topics: [], src: 'tutor'}, pre || {}); }
  function form(id){
    if(!F || F._id !== (id || 'new')){ const T = id && L ? L.find(x => x.id === id) : null; F = T ? fresh({_id: id, st: T.st, sub: T.sub, first: T.first || T.topics[0].d, gap: T.gap, cap: T.cap, off: T.off || [], self: !!T.self, topics: T.topics.map(x => ({t: x.t, s: x.s || '', pg: x.pg || ''})), src: T.src, bk: T.bk || '', tutor: T.tutor || ''}) : fresh({_id: 'new'}); }
    const R = roster(), names = [...new Set(R.map(r => r.st))], who = F.st === '__other' ? F.other : F.st, subs = R.filter(r => nk(r.st) === nk(who)).map(r => r.sub);
    const it = R.find(r => nk(r.st) === nk(who) && nk(r.sub) === nk(F.sub)), pool = [...new Set(((it && it.topics) || []).concat(syllabus(it ? it.lv : F.lv, F.sub)))].filter(t => !F.topics.some(x => nk(x.t) === nk(t)));
    const fixed = F.topics.some(x => x.s), P = F.topics.length ? (fixed ? TRK.placeSoon(F.topics.map(x => ({t: x.t, earliest: x.s || F.first})), {cap: F.cap, startBy: +SET().startBy || 4}) : TRK.place(F.topics.map(x => ({t: x.t})), {gap: F.gap, cap: F.cap, off: F.off, from: F.first})) : null;
    return `<a class="crumb" href="${base()}">‹ Trackers</a><div class="ph"><div class="tt"><h1>${F._id === 'new' ? 'New tracker' : 'Edit tracker'}</h1><p>Prints a pack · saved for marking and reprinting</p></div></div>
      <div class="card pad">
        <label class="f"><span>Student</span><select class="in" data-tf="st"><option value="">Choose…</option>${names.map(n => `<option${n === F.st ? ' selected' : ''}>${e(n)}</option>`).join('')}<option value="__other"${F.st === '__other' ? ' selected' : ''}>Someone without a Hub account…</option></select></label>
        ${F.st === '__other' ? `<label class="f"><span>Name</span><input class="in" data-tf="other" value="${e(F.other)}"></label>` : ''}
        <div class="r2"><label class="f"><span>Subject</span>${subs.length ? `<select class="in" data-tf="sub"><option value="">Choose…</option>${subs.map(s => `<option${s === F.sub ? ' selected' : ''}>${e(s)}</option>`).join('')}</select>` : `<input class="in" data-tf="sub" value="${e(F.sub)}" placeholder="Mathematics">`}</label>
          <label class="f"><span>First Learning Day</span><input class="in" type="date" data-tf="first" value="${e(F.first)}"></label></div>
        ${subs.length ? '' : `<label class="f"><span>Level (for the topic list)</span><select class="in" data-tf="lv"><option value="">Any</option>${Object.keys(window.TOPICS || {}).map(k => `<option${k === F.lv ? ' selected' : ''}>${e(k)}</option>`).join('')}</select></label>`}</div>
      <div class="h2">Topics, in order <span>${F.topics.length}</span></div>
      <div class="card">${F.topics.map((x, i) => `<div class="it"><span class="t"><b>${e(x.t)}</b><small>${P ? fw(P.out[i].d) : ''}${x.s ? ' · session ' + fd(x.s) : ''}</small></span><button class="ib" data-tup="${i}" aria-label="Move up">↑</button><button class="ib" data-trm="${i}" aria-label="Remove">✕</button></div>`).join('') || '<p class="empty">Add the topics the student has covered.</p>'}</div>
      <div class="card pad"><div class="r2"><select class="in" data-tadd><option value="">+ Add a topic…</option>${pool.map(t => `<option>${e(t)}</option>`).join('')}</select><input class="in" data-ttype placeholder="or type one and press Enter"></div></div>
      <div class="card pad"><div class="r2"><label class="f"><span>New topic every</span><select class="in" data-tf="gap">${[1, 2, 3, 4].map(n => `<option value="${n}"${+F.gap === n ? ' selected' : ''}>${n === 1 ? 'day' : n + ' days'}</option>`).join('')}</select></label>
        <label class="f"><span>At most a day</span><select class="in" data-tf="cap">${[2, 3, 4, 5].map(n => `<option${+F.cap === n ? ' selected' : ''}>${n}</option>`).join('')}</select></label></div>
        <div class="f"><span>No new topic on</span></div><div class="chips">${DAYS.map((d, i) => `<button type="button" class="chip${F.off.includes(i) ? ' on' : ''}" data-toff="${i}">${d}</button>`).join('')}</div>
        <div class="toggle"><div class="t"><b>Student marks their own</b><small>adds the record sheet · kept out of results</small></div><button class="sw-t ${F.self ? 'on' : ''}" data-tself role="switch" aria-checked="${!!F.self}" aria-label="Student marks their own"></button></div></div>
      ${P ? `<div class="kpis" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-bottom:10px"><div class="card pad" style="margin:0"><small>Topics</small><b style="display:block;font-size:18px">${F.topics.length}</b></div><div class="card pad" style="margin:0"><small>Ends</small><b style="display:block;font-size:18px">${fd(P.end)}</b></div><div class="card pad" style="margin:0"><small>Most a day</small><b style="display:block;font-size:18px">${P.max}</b></div></div>${P.over ? `<p class="note" style="color:var(--am)">Too many sessions to keep to ${F.cap} a day: some days have ${P.max}.</p>` : ''}` : ''}
      <button class="btn n full" data-tsave>Save</button>${F._id !== 'new' ? '<p class="note">Reviews already marked keep their dates.</p>' : ''}`; }
  async function save(){ const st = F.st === '__other' ? F.other.trim() : F.st; if(!st) return toast('Whose tracker?'); if(!F.topics.length) return toast('Add the topics');
    try{ const j = await hub.api('trk', {method: 'POST', body: JSON.stringify({action: 'save', id: F._id === 'new' ? '' : F._id, st, sub: F.sub, first: F.first, gap: F.gap, cap: F.cap, off: F.off, self: F.self, topics: F.topics, src: F.src, bk: F.bk, tutor: F.tutor})});
      F = null; await load(true); location.hash = base() + '/' + j.trk.id; toast('Saved'); }catch(err){ toast(err.message); } }

  /* ---------- one tracker ---------- */
  function view(id){ load(); if(!L) return '<p class="empty">Loading…</p>'; const T = L.find(x => x.id === id); if(!T) return `<a class="crumb" href="${base()}">‹ Trackers</a><p class="empty">Not found.</p>`;
    const t = t0(), cell = (x, i, d, n) => { const m = (x.done || {})[n], late = !m && d < t; return `<button type="button" class="tk-c${m ? ' done' : late ? ' late' : d === t ? ' now' : ''}" data-tkmk="${e(T.id)}|${i}|${n}"><b>${fd(d)}</b><small>${m ? (m.sra != null ? m.sra + (m.sraOf ? '/' + m.sraOf : '') : '✓') + (m.self ? ' · self' : '') : late ? 'not in' : d === t ? 'today' : ''}</small></button>`; };
    const lateN = T.topics.reduce((a, x) => a + TRK.dueDates(x).filter((d, n) => !(x.done || {})[n] && d < t).length, 0);
    return `<a class="crumb" href="${base()}">‹ Trackers</a><div class="ph"><div class="tt"><h1>${e(T.st)}${T.sub ? ' · ' + e(T.sub) : ''}</h1><p>${T.src === 'marathon' ? 'Marathon · ' : ''}${T.topics.length} topics · at most ${T.cap} a day · ends ${fd(T.end || t)}${T.acct ? '' : ' · no Hub account'}${T.self ? ' · student marks their own' : ' · tutor marks'}</p></div>
      <div class="acts"><button class="btn n sm" data-tprint="${e(T.id)}">Print</button>${lateN ? `<button class="btn sm" data-tkrep="${e(T.id)}">Reprint from today</button>` : ''}<a class="btn sm" href="${base()}/edit/${e(T.id)}">Edit</a></div></div>
      ${T.over ? `<p class="note" style="color:var(--am)">Some days have ${T.max} reviews: more sessions than the limit allows.</p>` : ''}
      <div class="card tk-g"><div class="tk-r tk-h"><span>Topic</span>${TRK.LBL.map(l => `<span>${l}</span>`).join('')}</div>${T.topics.map((x, i) => { const D = TRK.dueDates(x); return `<div class="tk-r"><span class="tk-n"><b>${e(x.t)}</b>${x.s && x.s !== x.d ? `<small>session ${fd(x.s)}</small>` : ''}</span>${D.map((d, n) => cell(x, i, d, n)).join('')}</div>`; }).join('')}</div>
      <p class="note">Tap a date to record the ARS and SRA. ${lateN ? lateN + ' review' + (lateN === 1 ? '' : 's') + ' past their date: Reprint from today moves them. ' : ''}1–2 days late keeps the later dates; 3 days or more counts again from the day it was done.</p>
      ${T.hist && T.hist.length ? `<p class="note">Reprinted ${T.hist.length} time${T.hist.length === 1 ? '' : 's'} · last ${new Date(T.hist[T.hist.length - 1].at).toLocaleDateString('en-GB', {day: 'numeric', month: 'short'})}</p>` : ''}
      <button class="btn full" data-tdel="${e(T.id)}" style="margin-top:8px">Remove this tracker</button>`; }
  function markSheet(T, i, n){ const x = T.topics[i], m = (x.done || {})[n] || {}, D = TRK.dueDates(x);
    openSheet(`<div class="hx"><h3>${e(x.t)} · ${n ? 'Review ' + n : 'Learning Day'}</h3><button class="ib" data-close>✕</button></div><p class="note" style="margin:0 0 8px">Due ${fw(D[n])}${m.self ? ' · recorded by the student' : ''}</p>
      <div class="r2"><label class="f"><span>ARS</span><div style="display:flex;gap:6px;align-items:center"><input class="in" id="mkA" inputmode="decimal" value="${m.ars == null ? '' : m.ars}"> of <input class="in" id="mkAo" inputmode="decimal" value="${m.arsOf == null ? '' : m.arsOf}"></div></label>
      <label class="f"><span>SRA</span><div style="display:flex;gap:6px;align-items:center"><input class="in" id="mkS" inputmode="numeric" value="${m.sra == null ? '' : m.sra}"> of <input class="in" id="mkSo" inputmode="numeric" value="${m.sraOf == null ? 10 : m.sraOf}"></div></label></div>
      <label class="f"><span>Done on</span><input class="in" type="date" id="mkOn" value="${m.on || (D[n] <= t0() ? D[n] : t0())}"></label>
      <div class="r2" style="margin-top:10px">${m.on ? '<button class="btn" id="mkClr">Clear</button>' : `<button class="btn" id="mkMv">Move it…</button>`}<button class="btn n" id="mkGo">Save</button></div>`);
    const v = id => document.getElementById(id).value, post = async body => { try{ await hub.api('trk', {method: 'POST', body: JSON.stringify(Object.assign({id: T.id, i, n}, body))}); closeSheet(); await load(true); toast('Saved'); }catch(err){ toast(err.message); } };
    document.getElementById('mkGo').onclick = () => post({action: 'mark', ars: v('mkA'), arsOf: v('mkAo'), sra: v('mkS'), sraOf: v('mkSo'), on: v('mkOn')});
    const c = document.getElementById('mkClr'); if(c) c.onclick = () => post({action: 'mark', clear: 1});
    const mv = document.getElementById('mkMv'); if(mv) mv.onclick = () => { const to = prompt('Move to which day? (YYYY-MM-DD)', HD.addDays(t0(), 1)); if(to) post({action: 'move', to}); }; }
  function printSheet(T){ const P = {sug: 1, man: 1, day: 1, rec: T.self ? 1 : 0, mb: 0};
    const draw = () => { openSheet(`<div class="hx"><h3>Print the pack</h3><button class="ib" data-close>✕</button></div>
      ${[['sug', 'Suggested tracker'], ['man', 'Manual tracker'], ['day', 'Day by day'], ['rec', 'Record sheet · student\'s marks'], ['mb', 'Show “tutor / me” boxes']].map(([k, l]) => `<div class="toggle"><div class="t"><b>${l}</b></div><button class="sw-t ${P[k] ? 'on' : ''}" data-pp="${k}" role="switch" aria-checked="${!!P[k]}" aria-label="${l}"></button></div>`).join('')}
      <button class="btn n full" id="ppGo" style="margin-top:10px">Print</button><p class="note">A4 landscape. Grey dates are suggestions.</p>`);
      document.querySelectorAll('[data-pp]').forEach(b => b.onclick = () => { P[b.dataset.pp] = P[b.dataset.pp] ? 0 : 1; draw(); });
      document.getElementById('ppGo').onclick = () => { const parts = ['sug', 'man', 'day', 'rec'].filter(k => P[k]); if(!parts.length) return toast('Choose a page'); const w = window.open('', '_blank'); if(!w) return toast('Allow pop-ups to print'); w.document.write(TRK.packHTML(T, {parts, mb: !!P.mb, today: t0()})); w.document.close(); closeSheet(); }; };
    draw(); }
  async function reprint(T){ try{ const j = await hub.api('trk', {method: 'POST', body: JSON.stringify({action: 'reprint', id: T.id})});
      openSheet(`<div class="hx"><h3>Reprint from today</h3><button class="ib" data-close>✕</button></div><p class="note" style="margin:0 0 8px">${j.changes.length} date${j.changes.length === 1 ? '' : 's'} move · at most ${T.cap} a day</p>
        <div class="card">${j.changes.slice(0, 30).map(c => `<div class="it"><span class="t"><b>${e(c.t)} · ${c.n ? '+' + TRK.REV[c.n] : 'Learning Day'}</b></span><s style="color:var(--muted);font-size:12.5px">${fd(c.from)}</s><b style="margin-left:8px">${fd(c.to)}</b></div>`).join('') || '<p class="empty">Nothing to move.</p>'}</div>
        <div class="r2"><button class="btn" data-close>Cancel</button><button class="btn n" id="rpGo">Save and print</button></div><p class="note">The old dates stay in the tracker's history.</p>`);
      document.getElementById('rpGo').onclick = async () => { try{ await hub.api('trk', {method: 'POST', body: JSON.stringify({action: 'reprint', id: T.id, apply: 1})}); closeSheet(); await load(true); const T2 = L.find(x => x.id === T.id); if(T2) printSheet(T2); }catch(err){ toast(err.message); } };
    }catch(err){ toast(err.message); } }

  /* ---------- Marathon: a pack from a booking ---------- */
  function maraPage(){ if(!window.MARA) return ''; const K = store.get('lhq_mara', {}) || {}, BK = Object.values(store.get('lhq_mbk', {}) || {}).filter(b => b && !b.del && (b.items || []).length);
    const rows = BK.map(b => { const r = (K.runs || {})[b.run]; if(!r) return null; const S = new Map(MARA.slots(r).map(x => [x.id, x])), T = (b.items || []).map(i => S.get(i.k + '|' + i.mode)).filter(x => x && x.topic).sort((a, c) => (a.d + a.s).localeCompare(c.d + c.s)); return T.length ? {b, r, T} : null; }).filter(Boolean).sort((a, c) => c.T[0].d.localeCompare(a.T[0].d));
    return `<a class="crumb" href="#trk">‹ Trackers</a><div class="ph"><div class="tt"><h1>From a Marathon booking</h1><p>The Learning Day is the session · extra topics start on the next free days · student marks their own</p></div></div>
      <div class="card">${rows.map(o => { const has = (L || []).some(T => T.bk === o.b.id && !T.del); return `<div class="it"><span class="t"><b>${e(o.b.student)}</b><small>${[...new Set(o.T.map(x => x.sub))].map(e).join(', ')} · ${o.T.length} sessions · ${fd(o.T[0].d)}${o.T.length > 1 && o.T[o.T.length - 1].d !== o.T[0].d ? '–' + fd(o.T[o.T.length - 1].d) : ''}</small></span>${has ? '<span class="tag ok">made</span>' : `<button class="btn sm n" data-tmb="${e(o.b.id)}">Make</button>`}</div>`; }).join('') || '<p class="empty">No Marathon bookings.</p>'}</div>`; }
  async function fromBooking(id){ const K = store.get('lhq_mara', {}) || {}, b = (store.get('lhq_mbk', {}) || {})[id]; if(!b) return; const r = (K.runs || {})[b.run], S = new Map(MARA.slots(r).map(x => [x.id, x]));
    const T = (b.items || []).map(i => S.get(i.k + '|' + i.mode)).filter(x => x && x.topic).sort((a, c) => (a.d + a.s).localeCompare(c.d + c.s));
    const subs = [...new Set(T.map(x => x.sub))];
    try{ const j = await hub.api('trk', {method: 'POST', body: JSON.stringify({action: 'save', st: b.student, sub: subs.join(', '), src: 'marathon', bk: b.id, self: SET().selfM !== false, cap: +SET().capM || 4, tutor: 'Marathon', topics: T.map(x => ({t: x.topic + (subs.length > 1 ? ' (' + x.sub + ')' : ''), s: x.d, pg: ''}))})});
      await load(true); location.hash = '#trk/' + j.trk.id; toast('Made · print the pack'); }catch(err){ toast(err.message); } }

  /* ---------- Settings › Trackers ---------- */
  function settingsPage(){ const s = SET(), sw = (k, l, sub, def) => `<div class="toggle"><div class="t"><b>${l}</b>${sub ? `<small>${sub}</small>` : ''}</div><button class="sw-t ${(s[k] == null ? def : s[k]) ? 'on' : ''}" data-tsw="${k}|${def ? 1 : 0}" role="switch" aria-checked="${!!(s[k] == null ? def : s[k])}" aria-label="${l}"></button></div>`;
    const sel = (k, l, opts, def) => `<label class="f"><span>${l}</span><select class="in" data-tkset="${k}">${opts.map(([v, t]) => `<option value="${v}"${String(s[k] == null ? def : s[k]) === String(v) ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
    return `<h2 class="sec-h">Trackers</h2><p class="sec-p">Spaced repetition trackers to print, for any student, with or without a Hub account.</p>
      <div class="card pad">${sw('self', 'Students mark their own', 'default for new trackers · kept out of results', false)}${sw('selfM', 'Marathon packs: students mark their own', '', true)}</div>
      <div class="card pad">${sel('cap', 'At most a day · tuition', [[2, 2], [3, 3], [4, 4]], 3)}${sel('capM', 'At most a day · Marathon', [[3, 3], [4, 4], [5, 5]], 4)}${sel('startBy', 'Start by · days after the session', [[3, 3], [4, 4], [5, 5]], 4)}${sel('late', 'Count again when late by', [[2, '2 days or more'], [3, '3 days or more']], 3)}</div>`; }

  /* ---------- events ---------- */
  document.addEventListener('change', ev => { const t = ev.target; if(!F) return;
    if(t.dataset && t.dataset.tf){ const k = t.dataset.tf; F[k] = ['gap', 'cap'].includes(k) ? +t.value : t.value; if(k === 'st'){ F.sub = ''; F.topics = []; } if(k === 'sub') F.topics = []; re(); }
    if(t.hasAttribute && t.hasAttribute('data-tadd') && t.value){ F.topics.push({t: t.value}); re(); }
    if(t.dataset && t.dataset.tkset) saveSettings({trk: Object.assign({}, SET(), {[t.dataset.tkset]: +t.value})});
  });
  document.addEventListener('keydown', ev => { const t = ev.target; if(ev.key === 'Enter' && t.hasAttribute && t.hasAttribute('data-ttype') && t.value.trim() && F){ F.topics.push({t: t.value.trim()}); re(); } });
  document.addEventListener('click', ev => { const t = ev.target.closest('[data-tup],[data-trm],[data-toff],[data-tself],[data-tsave],[data-tkmk],[data-tprint],[data-tkrep],[data-tdel],[data-tmb],[data-tsw]'); if(!t) return; const x = t.dataset;
    if(x.tup){ const i = +x.tup; if(i){ [F.topics[i - 1], F.topics[i]] = [F.topics[i], F.topics[i - 1]]; } return re(); }
    if(x.trm){ F.topics.splice(+x.trm, 1); return re(); }
    if(x.toff){ const i = +x.toff; F.off = F.off.includes(i) ? F.off.filter(z => z !== i) : F.off.concat(i); return re(); }
    if(x.tself !== undefined){ F.self = !F.self; return re(); }
    if(x.tsave !== undefined) return save();
    const T = L && L.find(y => y.id === (x.tprint || x.tkrep || x.tdel || (location.hash.split('/').pop())));
    if(x.tkmk){ const [id, i, n] = x.tkmk.split('|'), T2 = L && L.find(y => y.id === id); if(T2) markSheet(T2, +i, +n); return; }
    if(x.tprint && T) return printSheet(T);
    if(x.tkrep && T) return reprint(T);
    if(x.tdel && T){ if(!confirm('Remove this tracker?')) return; hub.api('trk', {method: 'POST', body: JSON.stringify({action: 'del', id: T.id})}).then(() => load(true)).then(() => { location.hash = base(); }).catch(err => toast(err.message)); return; }
    if(x.tmb) return fromBooking(x.tmb);
    if(x.tsw){ const [k, d] = x.tsw.split('|'), s = SET(), cur = s[k] == null ? d === '1' : !!s[k]; saveSettings({trk: Object.assign({}, s, {[k]: !cur})}); return; }
  });
  /* the tutor's SRA page (Today): tracker reviews due today or late, and tomorrow's to print */
  function tutorBlock(){ load(); if(!L) return ''; const t = t0(), tm = HD.addDays(t, 1), due = [], next = [];
    L.filter(T => !T.del && !T.self).forEach(T => T.topics.forEach((x, i) => TRK.dueDates(x).forEach((d, n) => { if((x.done || {})[n]) return; const o = {T, x, i, n, d}; if(d <= t && d >= HD.addDays(t, -14)) due.push(o); else if(d === tm) next.push(o); })));
    if(!due.length && !next.length) return '';
    const row = o => `<button type="button" class="it" data-tkmk="${e(o.T.id)}|${o.i}|${o.n}"><span class="t"><b>${e(o.T.st)} · ${e(o.x.t)} · ${o.n ? 'Review ' + o.n : 'Learning Day'}</b><small>${e(o.T.sub || 'Tracker')} · ${o.d < t ? '<b style="color:var(--rd);display:inline">due ' + fd(o.d) + '</b>' : o.d === t ? 'today' : 'tomorrow'}</small></span><span class="chev">›</span></button>`;
    return `${due.length ? `<div class="h2">From trackers · ${due.length}</div><div class="card">${due.sort((a, b) => a.d.localeCompare(b.d)).map(row).join('')}</div>` : ''}${next.length ? `<div class="h2">Trackers · print for tomorrow · ${next.length}</div><div class="card">${next.map(row).join('')}</div>` : ''}`; }
  function route(a, b){ if(a === 'new'){ if(!F || F._id !== 'new') F = null; return form(); } if(a === 'edit') return form(b); if(a === 'mara') return maraPage(); if(a) return view(a); F = null; return list(); }
  return {route, settingsPage, load, tutorBlock, list: () => L || []};
})();

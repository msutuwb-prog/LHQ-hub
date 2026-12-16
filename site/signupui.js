/* LHQ Hub › Settings for the Study Tracker sign-up questions, the privacy notice and the one school list (Mockup 56, approved 15 Dec 2026).
   All three live in lhq_settings, so a change reaches every account. Director only.
   · Sign-up questions: add, edit (question, answer type, choices, step, required or optional), move up or down, switch off, delete.
     Name, Year, programme, school and subjects can be reworded only. Switching off keeps answers already given.
   · Privacy: show or hide the notice (privacy.html, the line on quotes, invoices and receipts, More › Privacy); add, edit, move or
     remove its sections; requests from families (a copy, a correction, deleting) recorded and marked answered.
   · Schools: one list for every school field. Schools typed on records that aren't on it wait here: add them, or mark them as the
     same as one on the list (the records change to it and the typed name is kept as another name, so it is found next time). */
window.SIGNUPUI = (function(){
  const e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const SET = () => (typeof settingsKV === 'function' ? settingsKV() : {}) || {}, isDir = () => ((window.HD && HD.me && HD.me()) || {}).role === 'director';
  const save = fields => { const s = Object.assign({}, store.get('lhq_settings', {}), fields); store.set('lhq_settings', s); if(window.hub && hub.push) hub.push(); toast('Saved'); render(); };
  const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'], dt = at => { const d = new Date(at); return d.getDate() + ' ' + MON[d.getMonth()]; };
  const arrows = (k, i, n) => `<button type="button" class="ib" data-${k}="${i}|-1" aria-label="Move up"${i ? '' : ' disabled'}>↑</button><button type="button" class="ib" data-${k}="${i}|1" aria-label="Move down"${i < n - 1 ? '' : ' disabled'}>↓</button>`;
  const sw = (attr, on) => `<button type="button" class="sw-t ${on ? 'on' : ''}" ${attr} aria-pressed="${on}"><i></i></button>`;
  const SU = () => window.SIGNUP;

  /* ---------- Sign-up questions ---------- */
  let QE = null;
  const qList = () => SU().list(SET()), qSave = L => save({signup: {qs: L.map(q => { const o = Object.assign({}, q); delete o.fixed; return o; })}});
  function signupSet(sub){ if(!isDir()) return '<p class="empty">Director only.</p>'; const L = qList();
    if(sub != null && sub !== ''){ const i = sub === 'new' ? -1 : +sub, q0 = i >= 0 ? L[i] : {id: 'q' + Date.now().toString(36), q: '', type: 'one', ch: ['', ''], step: 3, req: false, on: true}; if(!q0) return '<p class="empty">Not there.</p>';
      if(!QE || QE.id !== q0.id) QE = JSON.parse(JSON.stringify(q0)); const fx = !!QE.fixed, chs = ['one', 'many', 'list'].includes(QE.type);
      return `<a class="crumb" href="#set/signup">‹ Sign-up questions</a><h2 class="sec-h">${i < 0 ? 'New question' : 'Edit question'}</h2><div class="card pad">
        <label class="f"><span>Question</span><input class="in" id="suQ" value="${e(QE.q)}" maxlength="90"></label>
        ${fx ? `<p class="note">Needed to make the account: it can be reworded, not changed or removed.</p>` : `
        <label class="f"><span>Answer</span><select class="in" id="suT">${Object.entries(SU().TYPES).map(([v, l]) => `<option value="${v}"${QE.type === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
        ${chs ? `<div style="font-size:12px;font-weight:800;color:var(--muted);margin:10px 0 4px">Choices</div>${(QE.ch || []).map((c, j) => `<div style="display:flex;gap:6px;align-items:center;margin:0 0 6px"><input class="in" data-such="${j}" value="${e(c)}" maxlength="60" style="flex:1">${arrows('sumc', j, QE.ch.length)}<button type="button" class="ib" data-surc="${j}" aria-label="Remove">✕</button></div>`).join('')}<button type="button" class="btn sm" data-suac>+ Add a choice</button>` : ''}
        ${QE.type === 'grades' ? '<p class="note">Asks grade now and aiming for, for each subject picked. Grades follow the programme.</p>' : ''}
        <div class="r2" style="margin-top:10px"><label class="f"><span>Step</span><select class="in" id="suS">${[1, 2, 3].map(n => `<option value="${n}"${+QE.step === n ? ' selected' : ''}>Step ${n}</option>`).join('')}</select></label>
          <div><div style="font-size:12px;font-weight:800;color:var(--muted);margin:10px 0 4px">Answer is</div><div class="seg" style="margin-top:4px"><button type="button" class="${QE.req ? 'on' : ''}" data-sureq="1">Required</button><button type="button" class="${QE.req ? '' : 'on'}" data-sureq="0">Optional</button></div></div></div>`}</div>
        <div class="r2"><button class="btn" data-sudel="${i}" style="color:var(--rd)"${i < 0 || fx ? ' disabled' : ''}>Delete question</button><button class="btn n" data-susave="${i}">Save</button></div>`; }
    QE = null; const on = L.filter(q => q.on).length;
    return `<h2 class="sec-h">Study Tracker sign-up</h2><p class="sec-p">What a student is asked when they join · ${on} on. Answers show in More › Study Tracker and on enquiries from the tracker.</p>
      <div class="card">${L.map((q, i) => `<div class="it"><a class="t" href="#set/signup/${i}" style="color:inherit;text-decoration:none"><b>${e(q.q)}</b><small>Step ${q.step} · ${q.req ? 'Required' : 'Optional'}${q.fixed ? ' · needed to make the account' : ' · ' + e(SU().TYPES[q.type] || '')}</small></a>${arrows('sumv', i, L.length)}${q.fixed ? '<span class="tag">Fixed</span>' : sw(`data-suon="${i}"`, q.on)}</div>`).join('')}</div>
      <div class="acts"><a class="btn n" href="#set/signup/new">+ Add a question</a><button type="button" class="btn" data-sureset>Put back LHQ’s questions</button></div>`; }

  /* ---------- Privacy ---------- */
  let PE = null;
  const pv = () => SU().priv(SET()), pvSave = o => save({privacy: Object.assign({}, (SET().privacy || {}), o)});
  function privacySet(sub){ if(!isDir()) return '<p class="empty">Director only.</p>'; const P = pv(), L = P.secs, R = ((SET().privacy || {}).req) || {};
    if(sub === 'req'){ return reqForm(); }
    if(sub != null && sub !== ''){ const i = sub === 'new' ? -1 : +sub, x0 = i >= 0 ? L[i] : {id: 's' + Date.now().toString(36), h: '', x: ''}; if(!x0) return '<p class="empty">Not there.</p>'; if(!PE || PE.id !== x0.id) PE = JSON.parse(JSON.stringify(x0));
      return `<a class="crumb" href="#set/privacy">‹ Privacy</a><h2 class="sec-h">${i < 0 ? 'New section' : 'Edit section'}</h2><div class="card pad">
        <label class="f"><span>Heading</span><input class="in" id="pvH" value="${e(PE.h)}" maxlength="60"></label>
        <label class="f"><span>Text · lines starting 1. 2. 3. make a list</span><textarea class="in" id="pvX" rows="7" maxlength="1500">${e(PE.x)}</textarea></label></div>
        <div class="r2"><button class="btn" data-pvdel="${i}" style="color:var(--rd)"${i < 0 ? ' disabled' : ''}>Delete section</button><button class="btn n" data-pvsave="${i}">Save</button></div>`; }
    PE = null; const RL = Object.values(R).sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || b.at - a.at), open = RL.filter(r => !r.done).length;
    return `<h2 class="sec-h">Privacy</h2><p class="sec-p">The notice and requests from families${P.at ? ' · updated ' + dt(P.at) : ''}</p>
      <div class="card pad"><div style="display:flex;align-items:center;gap:12px"><span style="flex:1"><b>Show the privacy notice</b><small style="display:block;color:var(--muted)">On quotes, invoices and receipts, and More › Privacy. Off hides them all; the text is kept.</small></span>${sw('data-pvon', P.on)}</div></div>
      <div class="h2">Notice · ${L.length} section${L.length === 1 ? '' : 's'}</div>
      <div class="card">${L.map((x, i) => `<div class="it"><a class="t" href="#set/privacy/${i}" style="color:inherit;text-decoration:none"><b>${e(x.h)}</b><small>${e(String(x.x || '').split('\n')[0].slice(0, 80))}</small></a>${arrows('pvmv', i, L.length)}</div>`).join('') || '<p class="empty">No sections.</p>'}</div>
      <div class="acts"><a class="btn n" href="#set/privacy/new">+ Add a section</a><a class="btn" href="privacy.html" target="_blank" rel="noopener">See it</a><button type="button" class="btn" data-pvreset>Put back LHQ’s text</button></div>
      <div class="h2">Requests from families${open ? ' · ' + open : ''}</div>
      <div class="card">${RL.map(r => `<div class="it"><span class="t"><b>${e(r.who)} · ${e(r.what)}${r.st ? ' · ' + e(r.st) : ''}</b><small>${e(r.via || 'WhatsApp')} · ${dt(r.at)}${r.done ? ' · answered ' + dt(r.done) : ' · reply within 30 days'}${r.note ? ' · ' + e(r.note) : ''}</small></span>${r.done ? '<span class="tag ok">Done</span>' : `${r.stKey ? `<button type="button" class="btn sm" data-pvcopy="${e(r.stKey)}">Their records</button>` : ''}<button type="button" class="btn sm" data-pvdone="${e(r.id)}">Answered</button>`}</div>`).join('') || '<p class="empty">None.</p>'}</div>
      <div class="acts"><a class="btn" href="#set/privacy/req">+ Record a request</a></div>
      <p class="note">“Their records” downloads everything the Hub holds on that student, to send to the family. To delete a student, open them in Students.</p>`; }
  function reqForm(){ const ST = (window.HD ? HD.students() : []).map(s => [s.key, s.name]).sort((a, b) => a[1].localeCompare(b[1]));
    return `<a class="crumb" href="#set/privacy">‹ Privacy</a><h2 class="sec-h">Record a request</h2><div class="card pad">
      <label class="f"><span>From</span><input class="in" id="rqW" maxlength="80" placeholder="e.g. Mr Phiri"></label>
      <label class="f"><span>About</span><select class="in" id="rqS"><option value="">Not an LHQ student</option>${ST.map(([k, n]) => `<option value="${e(k)}">${e(n)}</option>`).join('')}</select></label>
      <label class="f"><span>They want</span><select class="in" id="rqT">${['A copy of their records', 'A correction', 'Their records deleted', 'Us to stop using their information', 'Something else'].map(x => `<option>${x}</option>`).join('')}</select></label>
      <label class="f"><span>Came by</span><select class="in" id="rqV">${['WhatsApp', 'Phone call', 'Email', 'In person'].map(x => `<option>${x}</option>`).join('')}</select></label>
      <label class="f"><span>Note · optional</span><input class="in" id="rqN" maxlength="160"></label></div><button class="btn n full" data-pvreq>Save</button>`; }
  function download(key){ const s = (window.HD ? HD.students() : []).find(x => x.key === key) || {}, R = (store.get('lhq_students', {}) || {})[key] || {}, n = String(s.name || key).toLowerCase();
    const docs = (typeof saved !== 'undefined' ? saved : []).filter(d => d && String(d.student || '').toLowerCase() === n), logs = Object.values(((store.get('lhq_logs', {e: {}}) || {}).e) || {}).filter(x => x && String(x.k || '').split('|')[0] === key);
    const blob = new Blob([JSON.stringify({student: s.name || key, record: R, documents: docs, sessions: logs, made: new Date().toISOString(), by: 'LHQ Learning Solutions'}, null, 1)], {type: 'application/json'});
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'LHQ records · ' + (s.name || key) + '.json'; document.body.appendChild(a); a.click(); a.remove(); }

  /* ---------- Schools ---------- */
  let SQ = '', STRK = null, strkAt = 0;
  const SL = () => window.SCHOOLLIST, sList = () => SL().list(SET()).map(x => Object.assign({}, x));
  const sSave = (L, extra) => save({schools: Object.assign({}, SET().schools || {}, {L}, extra || {})});
  function recs(){ const out = [], R = store.get('lhq_students', {}) || {};
    (window.HD ? HD.students() : []).forEach(s => { const sc = (R[s.key] || {}).school || s.school; if(sc) out.push({school: sc, who: s.name, where: 'student'}); });
    (typeof saved !== 'undefined' ? saved : []).forEach(d => { if(d && d.school) out.push({school: d.school, who: d.student || d.name, where: d.number || 'document'}); });
    Object.values(((store.get('lhq_enq', {}) || {}).items) || {}).forEach(x => { if(x && x.school) out.push({school: x.school, who: x.who, where: 'enquiry'}); });
    Object.values(store.get('lhq_mbk', {}) || {}).forEach(b => { if(b && b.school) out.push({school: b.school, who: b.student, where: 'Marathon booking'}); });
    (STRK || []).forEach(m => { if(m.school) out.push({school: m.school, who: m.name, where: 'sign-up'}); });
    return out; }
  function schoolsSet(sub){ if(!isDir()) return '<p class="empty">Director only.</p>'; const L = sList(), cnt = {};
    if(Date.now() - strkAt > 20e3){ strkAt = Date.now(); hub.api('strk').then(j => { STRK = j.people || []; render(); }).catch(() => {}); }
    recs().filter(r => r.where === 'student').forEach(r => { const k = SL().nk(r.school); cnt[k] = (cnt[k] || 0) + 1; });
    if(sub != null && sub !== ''){ const i = sub === 'new' ? -1 : +sub, x = i >= 0 ? L[i] : {n: '', a: 'Lilongwe', k: ''}; if(!x) return '<p class="empty">Not there.</p>'; const areas = [...new Set(L.map(y => y.a).filter(Boolean))];
      return `<a class="crumb" href="#set/schools">‹ Schools</a><h2 class="sec-h">${i < 0 ? 'Add a school' : e(x.n)}</h2><div class="card pad">
        <label class="f"><span>Name</span><input class="in" id="scN" value="${e(x.n)}" maxlength="80"></label>
        <label class="f"><span>Area</span><input class="in" id="scA" value="${e(x.a || '')}" list="scAl" maxlength="40"><datalist id="scAl">${areas.map(a => `<option value="${e(a)}">`).join('')}</datalist></label>
        <label class="f"><span>Other names · found by search, comma between</span><input class="in" id="scK" value="${e(x.k || '')}" maxlength="160"></label>
        ${i >= 0 ? `<p class="note">${cnt[SL().nk(x.n)] || 0} students. Renaming changes every record that has the old name.</p>` : ''}</div>
        ${i >= 0 ? `<label class="f"><span>Merge into</span><select class="in" id="scM"><option value="">Don’t merge</option>${L.filter((y, j) => j !== i).map(y => `<option>${e(y.n)}</option>`).join('')}</select></label>` : ''}
        <div class="r2"><button class="btn" data-scdel="${i}" style="color:var(--rd)"${i < 0 || cnt[SL().nk(x.n)] ? ' disabled' : ''}>Remove</button><button class="btn n" data-scsave="${i}">Save</button></div>`; }
    const P = SL().pending(SET(), recs()), q = SQ.trim().toLowerCase(), F = L.map((x, i) => [x, i]).filter(([x]) => !q || (window.schoolMatch ? schoolMatch(x, q) : x.n.toLowerCase().includes(q)));
    return `<h2 class="sec-h">Schools</h2><p class="sec-p">One list for the whole Hub · ${L.length} schools. Every school field suggests from it.</p>
      ${P.length ? `<div class="card pad" style="margin-bottom:12px"><b>${P.length} new from typing</b><small style="display:block;color:var(--muted);margin:2px 0 8px">Typed on a record and not on the list</small>
        ${P.slice(0, 20).map(p => `<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:6px 0;border-top:1px solid var(--line2)"><span style="flex:1 1 220px;min-width:0"><b>${e(p.n)}</b><small style="display:block;color:var(--muted)">${e(p.from.slice(0, 2).map(f => f.who + ' · ' + f.where).join(', '))}${p.from.length > 2 ? ' +' + (p.from.length - 2) : ''}</small></span>
          <select class="in" data-scsame="${e(p.n)}" style="width:auto;max-width:150px;padding:6px 8px"><option value="">Same as…</option>${L.map(y => `<option>${e(y.n)}</option>`).join('')}</select><button type="button" class="btn sm" data-scadd="${e(p.n)}">Add</button><button type="button" class="ib" data-scign="${e(p.k)}" aria-label="Not a school">✕</button></div>`).join('')}</div>` : ''}
      <input class="in" id="scQ" value="${e(SQ)}" placeholder="Search schools" style="margin:0 0 8px">
      <div class="card">${F.map(([x, i]) => `<a class="it" href="#set/schools/${i}"><span class="t"><b>${e(x.n)}</b><small>${e(x.a || '')} · ${cnt[SL().nk(x.n)] || 0} students</small></span><span class="chev">›</span></a>`).join('') || '<p class="empty">No school matches.</p>'}</div>
      <div class="acts"><a class="btn n" href="#set/schools/new">+ Add a school</a></div>`; }
  /* every LHQ record with the old name gets the new one; the old name is kept as another name of the school */
  function renameRecords(from, to){ const k = SL().nk(from), hit = v => SL().nk(v) === k; let n = 0;
    const R = Object.assign({}, store.get('lhq_students', {}) || {}); Object.keys(R).forEach(key => { if(R[key] && hit(R[key].school)){ R[key] = Object.assign({}, R[key], {school: to, upd: Date.now()}); n++; } }); store.set('lhq_students', R);
    const D = (store.get('lhq_saved', []) || []).map(d => { if(d && hit(d.school)){ n++; return Object.assign({}, d, {school: to, savedAt: Date.now()}); } return d; }); store.set('lhq_saved', D); if(typeof saved !== 'undefined'){ saved.length = 0; D.forEach(d => saved.push(d)); }
    const E = store.get('lhq_enq', {}) || {}; if(E.items){ const it = Object.assign({}, E.items); Object.keys(it).forEach(id => { if(it[id] && hit(it[id].school)){ it[id] = Object.assign({}, it[id], {school: to}); n++; } }); store.set('lhq_enq', Object.assign({}, E, {items: it})); }
    const B = Object.assign({}, store.get('lhq_mbk', {}) || {}); Object.keys(B).forEach(id => { if(B[id] && hit(B[id].school)){ B[id] = Object.assign({}, B[id], {school: to}); n++; } }); store.set('lhq_mbk', B);
    const C = Object.assign({}, store.get('lhq_schcal', {}) || {}), kt = SL().nk(to); if(C[k] && k !== kt){ C[kt] = Object.assign({}, C[k], {name: to}); delete C[k]; store.set('lhq_schcal', C); }
    return n; }
  const alias = (x, name) => { const ks = String(x.k || '').split(/\s*,\s*/).filter(Boolean); if(SL().nk(name) !== SL().nk(x.n) && !ks.some(y => SL().nk(y) === SL().nk(name))) ks.push(name); return Object.assign({}, x, {k: ks.join(', ')}); };

  document.addEventListener('input', ev => { if(ev.target.id === 'scQ'){ SQ = ev.target.value; const p = ev.target.selectionStart; render(); const q = document.getElementById('scQ'); if(q){ q.focus(); try{ q.setSelectionRange(p, p); }catch(x){} } } });
  document.addEventListener('change', ev => { const t = ev.target;
    if(t.id === 'suT' && QE){ QE.type = t.value; if(['one', 'many', 'list'].includes(QE.type) && !(QE.ch || []).length) QE.ch = ['', '']; render(); }
    if(t.dataset && t.dataset.such != null && QE){ QE.ch[+t.dataset.such] = t.value; }
    if(t.dataset && t.dataset.scsame && t.value){ const L = sList(), j = L.findIndex(x => x.n === t.value); if(j < 0) return; const n = renameRecords(t.dataset.scsame, t.value); L[j] = alias(L[j], t.dataset.scsame); sSave(L); toast(n ? `${n} record${n === 1 ? '' : 's'} changed` : 'Saved'); } });
  document.addEventListener('click', ev => { const t = ev.target.closest && ev.target.closest('[data-sumv],[data-suon],[data-sureset],[data-susave],[data-sudel],[data-sureq],[data-suac],[data-surc],[data-sumc],[data-pvon],[data-pvmv],[data-pvsave],[data-pvdel],[data-pvreset],[data-pvreq],[data-pvdone],[data-pvcopy],[data-scsave],[data-scdel],[data-scadd],[data-scign]'); if(!t) return; const d = t.dataset;
    const keepQ = () => { const q = document.getElementById('suQ'); if(q && QE) QE.q = q.value; const s = document.getElementById('suS'); if(s && QE) QE.step = +s.value; document.querySelectorAll('[data-such]').forEach(el => { if(QE) QE.ch[+el.dataset.such] = el.value; }); };
    /* sign-up questions */
    if(d.sumv){ const L = qList(), [i, s] = d.sumv.split('|').map(Number), j = i + s; if(j < 0 || j >= L.length) return; [L[i], L[j]] = [L[j], L[i]]; return qSave(L); }
    if(d.suon != null){ const L = qList(), i = +d.suon; L[i].on = !L[i].on; return qSave(L); }
    if(d.sureset != null){ if(!confirm('Put back LHQ’s questions? Your changes to the questions go.')) return; const s = Object.assign({}, store.get('lhq_settings', {})); delete s.signup; store.set('lhq_settings', s); toast('Put back'); return render(); }
    if(d.sureq != null){ keepQ(); QE.req = d.sureq === '1'; return render(); }
    if(d.suac != null){ keepQ(); QE.ch = (QE.ch || []).concat(''); return render(); }
    if(d.surc != null){ keepQ(); QE.ch.splice(+d.surc, 1); return render(); }
    if(d.sumc){ keepQ(); const [i, s] = d.sumc.split('|').map(Number), j = i + s; if(j < 0 || j >= QE.ch.length) return; [QE.ch[i], QE.ch[j]] = [QE.ch[j], QE.ch[i]]; return render(); }
    if(d.susave != null){ keepQ(); const L = qList(), i = +d.susave, q = Object.assign({}, QE, {q: String(QE.q || '').trim(), ch: (QE.ch || []).map(x => String(x).trim()).filter(Boolean)});
      if(!q.q) return toast('Write the question'); if(!q.fixed && ['one', 'many', 'list'].includes(q.type) && q.ch.length < 2) return toast('Give at least two choices');
      if(i < 0) L.push(q); else L[i] = q; QE = null; location.hash = '#set/signup'; return qSave(L); }
    if(d.sudel != null){ const i = +d.sudel, L = qList(); if(i < 0 || L[i].fixed || !confirm('Delete this question? Answers already given stay on old records.')) return; L.splice(i, 1); QE = null; location.hash = '#set/signup'; return qSave(L); }
    /* privacy */
    if(d.pvon != null){ return pvSave({on: !pv().on}); }
    if(d.pvmv){ const L = pv().secs.slice(), [i, s] = d.pvmv.split('|').map(Number), j = i + s; if(j < 0 || j >= L.length) return; [L[i], L[j]] = [L[j], L[i]]; return pvSave({secs: L, at: Date.now()}); }
    if(d.pvreset != null){ if(!confirm('Put back LHQ’s text for the notice?')) return; const o = Object.assign({}, SET().privacy || {}); delete o.secs; o.at = Date.now(); return save({privacy: o}); }
    if(d.pvsave != null){ const L = pv().secs.slice(), i = +d.pvsave, x = Object.assign({}, PE, {h: document.getElementById('pvH').value.trim(), x: document.getElementById('pvX').value.trim()}); if(!x.h) return toast('Give it a heading');
      if(i < 0) L.push(x); else L[i] = x; PE = null; location.hash = '#set/privacy'; return pvSave({secs: L, at: Date.now()}); }
    if(d.pvdel != null){ const i = +d.pvdel, L = pv().secs.slice(); if(i < 0 || !confirm('Delete this section?')) return; L.splice(i, 1); PE = null; location.hash = '#set/privacy'; return pvSave({secs: L, at: Date.now()}); }
    if(d.pvreq != null){ const v = id => document.getElementById(id).value.trim(), who = v('rqW'); if(!who) return toast('Who asked?'); const sk = v('rqS'), st = sk ? ((window.HD ? HD.students() : []).find(s => s.key === sk) || {}).name || '' : '';
      const id = 'pr' + Date.now().toString(36), R = Object.assign({}, (SET().privacy || {}).req, {[id]: {id, who, st, stKey: sk, what: v('rqT'), via: v('rqV'), note: v('rqN'), at: Date.now(), by: ((HD.me && HD.me()) || {}).name || ''}});
      location.hash = '#set/privacy'; return pvSave({req: R}); }
    if(d.pvdone){ const R = Object.assign({}, (SET().privacy || {}).req); if(R[d.pvdone]) R[d.pvdone] = Object.assign({}, R[d.pvdone], {done: Date.now()}); return pvSave({req: R}); }
    if(d.pvcopy){ return download(d.pvcopy); }
    /* schools */
    if(d.scsave != null){ const L = sList(), i = +d.scsave, v = id => (document.getElementById(id) || {}).value || '', x = {n: v('scN').trim(), a: v('scA').trim(), k: v('scK').trim()}, m = v('scM'); if(!x.n) return toast('Name the school');
      if(L.some((y, j) => j !== i && SL().nk(y.n) === SL().nk(x.n))) return toast('That school is on the list already');
      if(i < 0){ L.push(x); sSave(L); location.hash = '#set/schools'; return; }
      const old = L[i].n; let n = 0;
      if(m){ const j = L.findIndex(y => y.n === m); n = renameRecords(old, m); L[j] = alias(L[j], old); L.splice(i, 1); }
      else { if(SL().nk(old) !== SL().nk(x.n)) n = renameRecords(old, x.n); L[i] = SL().nk(old) !== SL().nk(x.n) ? alias(x, old) : x; }
      location.hash = '#set/schools'; sSave(L); if(n) toast(`${n} record${n === 1 ? '' : 's'} changed`); return; }
    if(d.scdel != null){ const L = sList(), i = +d.scdel; if(i < 0 || !confirm('Remove ' + L[i].n + ' from the list?')) return; L.splice(i, 1); location.hash = '#set/schools'; return sSave(L); }
    if(d.scadd){ const L = sList(); L.push({n: d.scadd, a: 'Other', k: ''}); return sSave(L); }
    if(d.scign){ const ign = ((SET().schools || {}).ign || []).concat(d.scign); return sSave(sList(), {ign}); }
  });
  return {signupSet, privacySet, schoolsSet};
})();

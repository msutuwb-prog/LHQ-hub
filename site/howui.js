/* LHQ Hub › How LHQ works, Who to ask and Who's who on screen (D4, Mockup 53 frames 5–8, approved 11 Dec 2026).
   #how (the cards for your role), #how/<n>; #ask (Who to ask, every account); #who (Who's who, staff);
   Settings › How LHQ works (the cards for each role, who has read them) and Settings › Who to ask (the questions).
   The card text lives in help.js (lhq_help 'how'); what each person has read in lhq_helpme (howread). */
window.HOWUI = (function(){
  const H = () => window.HELP, e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const ME = () => (window.HD && HD.me && HD.me()) || {}, SET = () => (typeof settingsKV === 'function' ? settingsKV() : HD.settings) || {};
  const C = () => H().content(window.HELPUI ? HELPUI.state().c : {}), mine = () => (window.HELPUI ? HELPUI.state().me : {}) || {};
  const re = () => { if(typeof render === 'function') render(); };
  const LHQ_WA = '265992525250';
  const KL = k => (H().KINDS.find(x => x[0] === k) || [k, k])[1];
  const HOWK = () => Object.keys(C().how || {});
  let VK = '';   // the Director looking at another role's cards
  const kindNow = () => { const k = H().kindOf(ME()); return HOWK().includes(k) ? k : (VK && HOWK().includes(VK) ? VK : 'tutor'); };
  const para = x => String(x || '').split(/\n\s*\n/).map(b => { const L = b.split('\n'); return L.every(l => /^\d+\.\s/.test(l.trim())) ? `<ol>${L.map(l => `<li>${e(l.trim().replace(/^\d+\.\s*/, ''))}</li>`).join('')}</ol>` : `<p>${e(b).replace(/\n/g, '<br>')}</p>`; }).join('');
  const css = () => { if(document.getElementById('howCss')) return; const s = document.createElement('style'); s.id = 'howCss';
    s.textContent = `.hw-lesson{border:1px solid var(--line);border-radius:18px;background:var(--surface);padding:16px 16px 14px;max-width:620px}.hw-lesson .k{font-size:11.5px;font-weight:800;color:var(--muted);text-transform:uppercase;letter-spacing:.05em}.hw-lesson h3{margin:4px 0 8px;font-size:19px;color:var(--brand)}.hw-lesson p{margin:0 0 10px;font-size:14.5px;line-height:1.55}.hw-lesson ol{margin:0 0 10px;padding-left:20px;font-size:14.5px;line-height:1.55}
.hw-dots{display:flex;gap:5px;justify-content:center;margin:12px 0 0}.hw-dots i{width:7px;height:7px;border-radius:50%;background:var(--line)}.hw-dots i.on{background:var(--accent)}.hw-nav{display:grid;grid-template-columns:1fr 2fr;gap:8px;margin-top:12px;max-width:620px}
.hw-kl{display:grid;grid-template-columns:1fr auto;gap:2px 10px;padding:8px 0;border-top:1px solid var(--line2);font-size:14px}.hw-kl:first-child{border-top:0}.hw-kl span{font-weight:800;color:var(--brand)}
.ask-it{flex-wrap:wrap}.ask-it .t{min-width:200px}.ask-it .t b{white-space:normal}.ask-it .acts{display:flex;gap:6px}`; document.head.appendChild(s); };
  /* ---------- reading ---------- */
  const readMap = () => mine().how || {};
  const stOf = c => { const r = readMap()[c.id]; return !r ? '' : r === H().hashOf(c) ? 'read' : 'up'; };
  const mark = (L, all) => { const h = {}; L.forEach(c => { h[c.id] = H().hashOf(c); }); if(window.HELPUI){ const S = HELPUI.state(); S.me = Object.assign({}, S.me, {how: Object.assign({}, (S.me || {}).how, h)}); if(all){ S.me.gs = Object.assign({}, S.me.gs, {howlhq: Date.now()}); } }
    if(!hub.session || !hub.session()) return; hub.api('help', {method: 'POST', body: JSON.stringify({action: 'howread', h, all: !!all})}).catch(() => {}); };
  /* ---------- the special cards ---------- */
  let ASKD = null, askAt = 0;
  const loadAsk = force => { if(!force && ASKD && Date.now() - askAt < 120e3) return; askAt = Date.now(); hub.api('ask').then(j => { ASKD = j; re(); }).catch(err => { ASKD = {err: err.message, items: []}; re(); }); };
  function kpiBlock(){ const K = window.KPI; if(!K) return ''; const A = K.active(SET()), W = K.shown(SET()).map(id => K.NAMES[id]).filter(Boolean);
    return `<div style="margin:4px 0 10px">${A.map(a => `<div class="hw-kl"><b>${e(a.name)}</b><span>${a.tg}%</span></div>`).join('')}</div>${W.length ? `<p>LHQ also watches: ${e(W.join(', ').toLowerCase())}.</p>` : ''}`; }
  const askRows = (L, fam) => L.map(x => { const msg = encodeURIComponent(`Hello LHQ, a question for ${x.name}${x.role ? ' (' + x.role + ')' : ''} about ${x.q.toLowerCase()}: `), num = x.phone ? String(x.phone).replace(/[^\d]/g, '').replace(/^0/, '265') : '';
    const btns = fam || !num ? `<a class="btn sm" target="_blank" rel="noopener" href="https://wa.me/${LHQ_WA}?text=${msg}">Message</a>` : `<a class="btn sm" href="tel:+${num}">Call</a><a class="btn sm" target="_blank" rel="noopener" href="https://wa.me/${num}">WhatsApp</a>`;
    return `<div class="it ask-it"><span class="t"><b>${e(x.q)}</b><small>${e(x.name)}${x.role ? ' · ' + e(x.role) : ''}</small>${x.cover ? `<small style="color:var(--am);font-weight:700">Away · ${e(x.cover.name)} covers</small>` : ''}</span><span class="acts">${btns}</span></div>`; }).join('');
  function askBlock(){ loadAsk(); if(!ASKD) return '<p class="note">Loading…</p>'; const fam = ['student', 'parent'].includes(ME().role);
    return `<div class="card" style="margin:6px 0 10px">${askRows(ASKD.items || [], fam) || '<p class="empty">Nothing set up yet.</p>'}</div>`; }
  /* ---------- #how ---------- */
  function page(n){ css(); const k = kindNow(), L = H().howFor(C(), k), dir = ME().role === 'director';
    const pick = dir ? `<label class="f" style="max-width:320px"><span>Cards for</span><select class="in" id="hwK">${HOWK().map(x => `<option value="${x}"${x === k ? ' selected' : ''}>${e(KL(x))}</option>`).join('')}</select></label>` : '';
    if(!L.length) return `<div class="ph"><div class="tt"><h1>How LHQ works</h1></div></div>${pick}<p class="empty">No cards for your role yet.</p>`;
    if(n == null || n === ''){
      return `<div class="ph"><div class="tt"><h1>How LHQ works</h1><p>For ${e(KL(k).toLowerCase())} · ${L.length} short cards</p></div>${dir ? '<div class="acts"><a class="btn sm" href="#set/how">Edit</a></div>' : ''}</div>${pick}
        <div class="card">${L.map((c, i) => { const st = dir ? '' : stOf(c); return `<a class="it" href="#how/${i}"><span class="t"><b>${i + 1} · ${e(c.t)}</b></span>${st === 'read' ? '<span class="tag ok">Read</span>' : st === 'up' ? '<span class="tag am">Updated</span>' : ''}</a>`; }).join('')}</div>
        <p class="note">What LHQ expects of you, and what to expect from LHQ.${dir ? '' : ' “Updated” means LHQ changed a card after you read it.'}</p><a class="btn n" href="#how/0">${Object.keys(readMap()).length ? 'Read again' : 'Start'}</a>`; }
    const i = Math.max(0, Math.min(L.length - 1, +n || 0)), c = L[i];
    if(!dir) mark([c]);
    const body = para(c.x) + (c.kind === 'kpi' ? kpiBlock() : c.kind === 'ask' ? askBlock() : '');
    return `<a class="crumb" href="#how">‹ How LHQ works</a><div class="hw-lesson"><div class="k">${i + 1} of ${L.length}</div><h3>${e(c.t)}</h3>${body}<div class="hw-dots">${L.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('')}</div></div>
      <div class="hw-nav">${i ? `<a class="btn" href="#how/${i - 1}">‹ Back</a>` : '<span></span>'}${i < L.length - 1 ? `<a class="btn n" href="#how/${i + 1}">Next ›</a>` : dir ? '<a class="btn n" href="#how">Done</a>' : '<button type="button" class="btn n" data-hwall>I’ve read them all</button>'}</div>`; }
  /* ---------- #ask and #who ---------- */
  function askPage(){ css(); loadAsk(); const fam = ['student', 'parent'].includes(ME().role);
    if(!ASKD) return `<div class="ph"><div class="tt"><h1>Who to ask</h1></div></div><p class="note">Loading…</p>`;
    return `<div class="ph"><div class="tt"><h1>Who to ask</h1><p>${fam ? 'LHQ · Area 47, Sector 4 · Mon–Sat 8–5, Sun 2–5' : 'Staff and tutors'}</p></div>${!fam ? '<div class="acts"><a class="btn sm" href="#who">Who\'s who</a></div>' : ''}</div>
      ${ASKD.err ? `<p class="note">${e(ASKD.err)}</p>` : ''}<div class="card">${askRows(ASKD.items || [], fam) || '<p class="empty">Nothing set up yet.</p>'}</div>
      <p class="note">${fam ? 'Message opens WhatsApp to LHQ\'s number with the topic and the person\'s name written in.' : 'From People and access and Who does what, so it changes by itself when someone\'s role does.'}</p>`; }
  function whoPage(){ if(['student', 'parent', 'tutor'].includes(ME().role) && ME().role !== 'tutor') return '<p class="empty">For LHQ staff.</p>'; css(); loadAsk();
    if(!ASKD) return `<div class="ph"><div class="tt"><h1>Who's who</h1></div></div><p class="note">Loading…</p>`; const W = ASKD.who || {}, n = Object.values(W).reduce((a, L) => a + L.length, 0);
    return `<a class="crumb" href="#ask">‹ Who to ask</a><div class="ph"><div class="tt"><h1>Who's who</h1><p>LHQ staff · ${n} ${n === 1 ? 'person' : 'people'}</p></div></div>${Object.entries(W).filter(([, L]) => L.length).map(([g, L]) => `<div class="h2">${e(g)}${g === 'Tutors' ? ` <em>${L.length}</em>` : ''}</div><div class="card">${L.map(p => `<div class="it"><span class="t"><b>${e(p.name)}</b><small>${e(p.what)}</small></span></div>`).join('')}</div>`).join('')}`; }
  /* ---------- Settings › How LHQ works ---------- */
  let ED = null, PROG = null, progAt = 0;
  const loadProg = force => { if(ME().role !== 'director' || (!force && PROG && Date.now() - progAt < 600e3)) return; progAt = Date.now(); hub.api('help?prog=all').then(j => { PROG = j.prog || []; if(window.HELPUI) HELPUI.state().c = j.c || HELPUI.state().c; re(); }).catch(() => {}); };
  const saveHow = (k, L) => hub.api('help', {method: 'POST', body: JSON.stringify({action: 'save', sec: 'how', key: k, val: L})}).then(() => { if(window.HELPUI){ const S = HELPUI.state(); S.c = H().applyTo(S.c, 'how', k, L); } progAt = 0; loadProg(true); re(); toast('Saved'); }).catch(err => toast(err.message));
  function setPage(sub){ css(); if(ME().role !== 'director') return '<p class="empty">Director only.</p>'; loadProg(Date.now() - progAt > 20e3); const k = HOWK().includes(VK) ? VK : 'tutor', L = H().howFor(C(), k);
    if(sub != null && sub !== ''){ const i = sub === 'new' ? -1 : +sub, c0 = i >= 0 ? L[i] : {id: 'x' + Date.now().toString(36), t: '', x: ''}; if(!c0) return '<p class="empty">That card isn\'t there.</p>'; if(!ED || ED.id !== c0.id) ED = JSON.parse(JSON.stringify(c0));
      return `<a class="crumb" href="#set/how">‹ How LHQ works</a><h2 class="sec-h">${i < 0 ? 'New card' : 'Edit a card'} · ${e(KL(k))}</h2><div class="card pad">
        <label class="f"><span>Title</span><input class="in" id="hwT" value="${e(ED.t)}" maxlength="80"></label>
        <label class="f"><span>Text · a blank line starts a new paragraph; lines starting 1. 2. 3. make a list</span><textarea class="in" id="hwX" rows="8" maxlength="1500">${e(ED.x)}</textarea></label>
        <label class="f"><span>Also shows</span><select class="in" id="hwKd">${[['', 'Nothing else'], ['kpi', 'The tutor KPIs and targets (from Settings › Tutor KPIs)'], ['ask', 'Who to ask']].map(([v, l]) => `<option value="${v}"${(ED.kind || '') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label></div>
        <div class="r2"><button class="btn" data-hwdel="${i}" style="color:var(--rd)"${i < 0 ? ' disabled' : ''}>Remove</button><button class="btn n" data-hwsave="${i}">Save</button></div>`; }
    ED = null; const P = (PROG || []).filter(p => p.kind === k && p.how);
    return `<h2 class="sec-h">How LHQ works</h2><p class="sec-p">Short cards for each role: what is expected of them and what to expect from LHQ. Reading them is a Getting started step; a card you change shows “Updated” to people who read it before.</p>
      <label class="f" style="max-width:320px"><span>Role</span><select class="in" id="hwK">${HOWK().map(x => `<option value="${x}"${x === k ? ' selected' : ''}>${e(KL(x))}</option>`).join('')}</select></label>
      <div class="card">${L.map((c, i) => `<div class="it"><span class="t"><b>${i + 1} · ${e(c.t)}</b>${c.kind ? `<small>${c.kind === 'kpi' ? 'with the tutor KPIs' : 'with Who to ask'}</small>` : ''}</span><button type="button" class="ib" data-hwmv="${i}|-1" aria-label="Move up"${i ? '' : ' disabled'}>↑</button><button type="button" class="ib" data-hwmv="${i}|1" aria-label="Move down"${i < L.length - 1 ? '' : ' disabled'}>↓</button><a class="ib" href="#set/how/${i}" aria-label="Edit">›</a></div>`).join('') || '<p class="empty">No cards.</p>'}</div>
      <div class="acts" style="margin-bottom:14px"><a class="btn n" href="#set/how/new">+ Add a card</a><a class="btn" href="#how">See them</a><button type="button" class="btn" data-hwreset>Put back LHQ's cards</button></div>
      <div class="h2">Who has read them</div><div class="card">${PROG == null ? '<p class="note" style="margin:10px 14px">Loading…</p>' : P.map(p => `<div class="it"><span class="t"><b>${e(p.name)}</b><small>${p.how.read} of ${p.how.n}${p.how.up ? ` · ${p.how.up} changed since they read ${p.how.up === 1 ? 'it' : 'them'}` : ''}</small></span><span class="tag ${p.how.read >= p.how.n && !p.how.up ? 'ok' : p.how.up ? 'am' : 'rd'}">${p.how.read >= p.how.n && !p.how.up ? 'Read' : p.how.up ? 'Updated' : 'Not yet'}</span></div>`).join('') || '<p class="empty">Nobody in this role yet.</p>'}</div>`; }
  /* Needs attention (Director): staff who haven't read their cards a week after they were added */
  function attention(){ if(ME().role !== 'director') return []; loadProg(); const wk = Date.now() - 7 * 864e5;
    return (PROG || []).filter(p => p.how && p.how.read < p.how.n && p.added && p.added < wk && p.status !== 'off').map(p => ({w: -1, s: {name: `${p.name} hasn't read How LHQ works`}, href: '#set/how', ico: 'help', col: '--am', sub: `${p.how.read} of ${p.how.n} cards · ${KL(p.kind)}`})); }
  /* ---------- Settings › Who to ask ---------- */
  let AE = null;
  function askSet(sub){ if(ME().role !== 'director') return '<p class="empty">Director only.</p>'; const A = window.ASK, L = A.list(SET());
    if(sub != null && sub !== ''){ const i = sub === 'new' ? -1 : +sub, x0 = i >= 0 ? L[i] : {id: 'a' + Date.now().toString(36), q: '', aud: 'all', who: 'admin'}; if(!x0) return '<p class="empty">Not there.</p>'; if(!AE || AE.id !== x0.id) AE = JSON.parse(JSON.stringify(x0));
      return `<a class="crumb" href="#set/ask">‹ Who to ask</a><h2 class="sec-h">${i < 0 ? 'New question' : 'Edit a question'}</h2><div class="card pad">
        <label class="f"><span>The question, as people would put it</span><input class="in" id="akQ" value="${e(AE.q)}" maxlength="80" placeholder="e.g. Content, guides, ARS and SRA sheets"></label>
        <label class="f"><span>Who sees it</span><select class="in" id="akA">${Object.entries(A.AUD).map(([v, l]) => `<option value="${v}"${AE.aud === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="f"><span>Who answers</span><select class="in" id="akW">${Object.entries(A.WHO).map(([v, l]) => `<option value="${v}"${AE.who === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
        <p class="note" style="margin:0">If nobody holds that role yet, the next person up answers (admin, then you).</p></div>
        <div class="r2"><button class="btn" data-akdel="${i}" style="color:var(--rd)"${i < 0 ? ' disabled' : ''}>Remove</button><button class="btn n" data-aksave="${i}">Save</button></div>`; }
    AE = null;
    return `<h2 class="sec-h">Who to ask</h2><p class="sec-p">The questions people have, and who answers each. The person comes from People and access and Who does what, so it follows role changes. Families see title and surname and message LHQ's number; staff see each other's WhatsApp.</p>
      <div class="card">${L.map((x, i) => `<div class="it"><span class="t"><b>${e(x.q)}</b><small>${e(A.AUD[x.aud] || '')} · ${e(A.WHO[x.who] || x.who)}</small></span><button type="button" class="ib" data-akmv="${i}|-1"${i ? '' : ' disabled'} aria-label="Move up">↑</button><button type="button" class="ib" data-akmv="${i}|1"${i < L.length - 1 ? '' : ' disabled'} aria-label="Move down">↓</button><a class="ib" href="#set/ask/${i}" aria-label="Edit">›</a></div>`).join('')}</div>
      <div class="acts"><a class="btn n" href="#set/ask/new">+ Add a question</a><a class="btn" href="#ask">See it</a></div>`; }
  document.addEventListener('change', ev => { if(ev.target.id === 'hwK'){ VK = ev.target.value; re(); } });
  document.addEventListener('click', ev => { const t = ev.target.closest && ev.target.closest('[data-hwall],[data-hwsave],[data-hwdel],[data-hwmv],[data-hwreset],[data-aksave],[data-akdel],[data-akmv]'); if(!t) return; const d = t.dataset;
    const k = HOWK().includes(VK) ? VK : 'tutor', L = H().howFor(C(), k).slice();
    if(d.hwall != null){ const L2 = H().howFor(C(), kindNow()); mark(L2, true); toast('Thank you ✓'); location.hash = '#how'; return; }
    if(d.hwmv){ const [i, s] = d.hwmv.split('|').map(Number), j = i + s; if(j < 0 || j >= L.length) return; [L[i], L[j]] = [L[j], L[i]]; return saveHow(k, L); }
    if(d.hwreset != null){ if(!confirm('Put back LHQ\'s cards for this role?')) return; return saveHow(k, null); }
    if(d.hwdel != null){ const i = +d.hwdel; if(i < 0 || !confirm('Remove this card?')) return; L.splice(i, 1); location.hash = '#set/how'; return saveHow(k, L); }
    if(d.hwsave != null){ const i = +d.hwsave, c = Object.assign({}, ED, {t: document.getElementById('hwT').value.trim(), x: document.getElementById('hwX').value.trim()}), kd = document.getElementById('hwKd').value; if(kd) c.kind = kd; else delete c.kind;
      if(!c.t) return toast('Give it a title'); if(i < 0) L.push(c); else L[i] = c; location.hash = '#set/how'; return saveHow(k, L); }
    const A = window.ASK, Q = A.list(SET()).slice(), saveQ = Q2 => { saveSettings({ask: Q2}); re(); toast('Saved'); };
    if(d.akmv){ const [i, s] = d.akmv.split('|').map(Number), j = i + s; if(j < 0 || j >= Q.length) return; [Q[i], Q[j]] = [Q[j], Q[i]]; return saveQ(Q); }
    if(d.akdel != null){ const i = +d.akdel; if(i < 0 || !confirm('Remove this question?')) return; Q.splice(i, 1); location.hash = '#set/ask'; return saveQ(Q); }
    if(d.aksave != null){ const i = +d.aksave, x = Object.assign({}, AE, {q: document.getElementById('akQ').value.trim(), aud: document.getElementById('akA').value, who: document.getElementById('akW').value}); if(!x.q) return toast('Write the question');
      if(i < 0) Q.push(x); else Q[i] = x; location.hash = '#set/ask'; ASKD = null; return saveQ(Q); } });
  return {page, askPage, whoPage, setPage, askSet, attention, loadAsk};
})();

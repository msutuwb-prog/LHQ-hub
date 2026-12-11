/* LHQ Hub › for students and parents: How it works (the Learn & Study System in card lessons), Recall reviews, logging a topic
   from the syllabus, My subjects, and resources (Mockup 49, approved 11 Dec 2026). Data: lessons, k.prof, k.res, k.rreqs and
   each own tracker's mode from /api/hub/family. */
window.FLSS = (function(){
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'], day = d => { const [y, m, x] = String(d || '').split('-').map(Number); return x ? x + ' ' + MON[m - 1] : ''; };
  const T = () => new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10);
  const add1 = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const me = () => ((window.hub && hub.session && hub.session()) || {}).me || {};
  const par = () => me().role === 'parent', trk = () => (me().perms || []).includes('trk');
  const D = () => (window.FAM && FAM.data ? FAM.data() : {}) || {};
  const crumb = (h, l) => `<a class="crumb" href="${h}">‹ ${esc(l)}</a>`;
  const ph = (h, p) => `<div class="ph"><div class="tt"><h1>${esc(h)}</h1>${p ? `<p>${esc(p)}</p>` : ''}</div></div>`;
  const sub = n => String(n || '').replace(/^Mathematics$/i, 'Maths');
  const api = async body => { const k = window.FAM && FAM.kid(); return hub.api('family', {method: 'POST', body: JSON.stringify(Object.assign({key: k && k.key}, body))}); };
  const redraw = () => { if(typeof render === 'function') render(); };
  const css = () => { if(document.getElementById('flssCss')) return; const st = document.createElement('style'); st.id = 'flssCss';
    st.textContent = `.fl-lesson{background:var(--surface);border:1px solid var(--line);border-radius:18px;padding:18px 16px 14px;margin:0 0 12px}.fl-lesson .k{font-size:11.5px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:var(--accent)}.fl-lesson h3{font-size:19px;margin:6px 0 8px;line-height:1.25}.fl-lesson p{font-size:14.5px;line-height:1.55;margin:0 0 10px}.fl-lesson ol{margin:0 0 10px;padding-left:20px;font-size:14px;line-height:1.55}
.fl-dots{display:flex;gap:5px;justify-content:center;margin:4px 0 12px}.fl-dots i{width:7px;height:7px;border-radius:50%;background:var(--line)}.fl-dots i.on{background:var(--accent);width:18px;border-radius:9px}.fl-nav{display:grid;grid-template-columns:1fr 1.6fr;gap:8px}
.fl-res{display:flex;align-items:center;gap:10px;border-top:1px solid var(--line);padding-top:10px;margin-top:4px;font-size:13.5px;color:var(--muted)}.fl-how{background:color-mix(in srgb,var(--accent) 8%,transparent);border-radius:12px;padding:10px 12px;font-size:13.5px;line-height:1.5;margin:0 0 12px}
.fl-rate{display:flex;gap:6px;margin:6px 0 10px}.fl-rate button{flex:1;height:42px;border-radius:12px;border:1.5px solid var(--line);background:var(--surface);font:inherit;font-weight:800;color:var(--ink,var(--text))}.fl-rate button.on{background:var(--accent);border-color:var(--accent);color:var(--onaccent,#fff)}
.fl-mode{font-size:10.5px;font-weight:800;border-radius:99px;padding:2px 8px;margin-left:6px;vertical-align:2px;background:var(--line);color:var(--muted)}.fl-mode.p{background:color-mix(in srgb,#12b76a 16%,transparent);color:#0f7a4a}
.fl-prog{display:flex;margin:8px 0 4px}.fl-prog div{flex:1;text-align:center;font-size:11.5px;font-weight:800;color:var(--muted);position:relative;padding-top:20px}.fl-prog div::before{content:"";position:absolute;top:5px;left:50%;width:12px;height:12px;border-radius:50%;background:var(--line);transform:translateX(-50%)}.fl-prog div.on{color:inherit}.fl-prog div.on::before{background:#12b76a}
.fl-pills{display:flex;gap:6px;flex-wrap:wrap}.fl-pills button{border:1px solid var(--line);background:var(--surface);border-radius:99px;padding:7px 13px;font:inherit;font-weight:700;font-size:13px;color:var(--muted)}.fl-pills button.on{background:var(--accent);border-color:var(--accent);color:var(--onaccent,#fff)}`;
    document.head.appendChild(st); };

  /* How it works: one card at a time */
  const para = x => String(x || '').split(/\n\s*\n/).map(b => { const L = b.split('\n'); return L.every(l => /^\s*\d+\.\s/.test(l)) ? `<ol>${L.map(l => `<li>${esc(l.replace(/^\s*\d+\.\s*/, ''))}</li>`).join('')}</ol>` : `<p>${esc(b).replace(/\n/g, '<br>')}</p>`; }).join('');
  function how(n){ css(); const L = D().lessons || (window.LSS ? LSS.lessons({}, trk()) : []); if(!L.length) return `${crumb('#me/more', 'More')}<p class="empty">Nothing here yet.</p>`;
    const i = Math.max(0, Math.min(L.length - 1, +n || 0)), c = L[i], lk = window.LSS && LSS.LINKS[c.link];
    return `${crumb('#me', 'Home')}${ph('How it works', 'The LHQ Learn & Study System')}<div class="fl-lesson"><div class="k">${i + 1} of ${L.length}${c.k ? ' · ' + esc(c.k) : ''}</div><h3>${esc(c.t)}</h3>${para(c.x)}${lk && !par() ? `<div class="fl-res"><span style="flex:1">${esc(lk[0])}</span><a class="lnk" href="#me/res${lk[2] ? '/' + lk[2] : ''}">${esc(lk[1])} ›</a></div>` : ''}</div>
      <div class="fl-dots">${L.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('')}</div><div class="fl-nav">${i ? `<a class="btn" href="#me/how/${i - 1}">Back</a>` : '<span></span>'}${i < L.length - 1 ? `<a class="btn n" href="#me/how/${i + 1}">Next</a>` : '<button type="button" class="btn n" data-flhowdone>Done</button>'}</div>`; }

  /* Recall review (Mockup 49 frame 2) */
  function recall(T0, i, n){ css(); const x = T0.topics[i]; let rate = '', hardN = ((x.hard || {})[n] || 0);
    const draw = () => { openSheet(`<div class="hx"><h3>${esc(x.t)}</h3><button class="ib" data-close>✕</button></div><p class="sp">${esc(sub(T0.sub))} · Review ${n + 1} · Recall review</p>
      <div class="fl-how"><b>How:</b> close your notes, write everything you remember about ${esc(x.t)}, check and fill the gaps, then do a few questions on it.</div>
      <a class="btn full" href="#me/focus" data-close style="margin-bottom:12px">Start a 25-minute Focus round</a>
      <div class="cap">How did it go?</div><div class="fl-rate">${[['easy', 'Easy'], ['ok', 'OK'], ['hard', 'Hard']].map(([v, l]) => `<button type="button" class="${rate === v ? 'on' : ''}" data-flr="${v}">${l}</button>`).join('')}</div>
      <div class="cap">Questions right · optional</div><div style="display:flex;gap:8px;align-items:center;margin-bottom:10px"><input class="in" id="flQ" inputmode="numeric" style="width:80px" aria-label="Questions right"><span>/</span><input class="in" id="flQo" inputmode="numeric" style="width:80px" aria-label="Out of"></div>
      ${rate === 'hard' && hardN >= 1 ? `<p class="note" style="color:var(--am);margin:0 0 10px">Hard twice in a row. Go back to your notes, your textbook or a guide for ${esc(x.t)} before tomorrow.</p>` : ''}
      <p class="note" style="margin:0 0 10px">${rate === 'hard' ? `Hard: Review ${n + 1} again tomorrow, ${day(add1(T(), 1))}.` : n + 1 < (T0.rev || []).length ? `Next: Review ${n + 2} on ${day(add1(x.d, T0.rev[n + 1]))}.` : 'This is the last review.'}</p>
      <button type="button" class="btn n full" id="flGo">Save</button><label class="f" style="margin-top:12px"><span>Can't do it today? Move it to</span><input class="in" type="date" id="flTo" value="${add1(T(), 1)}"></label><button type="button" class="btn full" id="flMv">Move</button>`);
      const sh = document.getElementById('sheet'), q = sh.querySelector('#flQ'), qo = sh.querySelector('#flQo'), keep = [q.value, qo.value];
      sh.querySelectorAll('[data-flr]').forEach(b => b.onclick = () => { const a = [q.value, qo.value]; rate = b.dataset.flr; draw(); const s2 = document.getElementById('sheet'); s2.querySelector('#flQ').value = a[0]; s2.querySelector('#flQo').value = a[1]; });
      sh.querySelector('#flGo').onclick = async () => { if(!rate) return toast('Say how it went'); try{ const j = await hub.api('owntrk', {method: 'POST', body: JSON.stringify({action: 'recall', id: T0.id, i, n, rate, q: q.value, qOf: qo.value})}); closeSheet(); toast(j.again ? `Again tomorrow${j.twice ? ' · go back to your notes first' : ''}` : 'Saved'); await FAM.refresh(); }catch(e){ toast(e.message); } };
      sh.querySelector('#flMv').onclick = async () => { try{ await hub.api('owntrk', {method: 'POST', body: JSON.stringify({action: 'move', id: T0.id, i, n, to: sh.querySelector('#flTo').value})}); closeSheet(); toast('Moved'); await FAM.refresh(); }catch(e){ toast(e.message); } }; };
    draw(); }

  /* Log a topic (Mockup 49 frame 9): syllabus topics first; the day it was finished is Review 1 */
  const SYL = {};
  const subsOf = k => [...new Set(((k.prof || {}).subs || []).concat((k.subjects || []).map(x => x.sub)))];
  const keyOf = (k, s) => { const p = window.LSS ? LSS.prog((k.prof || {}).prog) : {key: 'IGCSE'}; return p.key + '|' + s; };
  /* review topics only (11 Dec): a chapter's sub-topics, or a topic with none; chapters and groups are headings */
  const names = L => (L || []).flatMap(e => typeof e === 'string' ? [{t: e}] : e && e.group ? [{g: e.group}] : e && e.t ? ((e.sub || []).length ? [{g: e.t}].concat(e.sub.map(s => ({t: s.t, sub: 1}))) : [{t: e.t}]) : []);
  function addTopic(){ css(); const k = FAM.kid(), subs = subsOf(k); if(!subs.length){ location.hash = trk() ? '#me/mysubs' : '#me/more'; return toast(trk() ? 'Pick your subjects first' : 'No subjects yet'); }
    let sb = subs[0], rv = 'lhq', d0 = T();
    const draw = () => { const key = keyOf(k, sb), L = SYL[key]; if(L === undefined){ SYL[key] = null; hub.api('sylt?k=' + encodeURIComponent(key)).then(j => { SYL[key] = j.topics || []; draw(); }).catch(() => { SYL[key] = []; draw(); }); }
      const N = names(L || []), any = N.some(x => x.t);
      openSheet(`<div class="hx"><h3>Log a topic</h3><button class="ib" data-close>✕</button></div>
      <label class="f"><span>Subject</span><select class="in" id="ltS">${subs.map(x => `<option${x === sb ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
      <label class="f"><span>Topic${any ? ' · ' + esc((key.split('|')[0] || '')) + ' ' + esc(sb) : ''}</span>${L === null || L === undefined ? '<p class="note">Loading the syllabus…</p>' : any ? `<select class="in" id="ltT">${N.map(x => x.g ? `<option disabled>— ${esc(x.g)} —</option>` : `<option value="${esc(x.t)}">${x.sub ? '  ' : ''}${esc(x.t)}</option>`).join('')}<option value="">My own topic…</option></select>` : ''}<input class="in" id="ltT2" placeholder="Topic name" maxlength="100" style="${any ? 'display:none;margin-top:6px' : ''}"></label>
      <label class="f"><span>Finished on</span><input class="in" type="date" id="ltD" value="${d0}" max="${T()}"></label>
      <label class="f"><span>Spacing</span><select class="in" id="ltR"><option value="lhq"${rv === 'lhq' ? ' selected' : ''}>LHQ's: the day you finish, then +1, +3, +7, +14, +30, +60 days</option><option value="short"${rv === 'short' ? ' selected' : ''}>Shorter: the day you finish, then +1, +2, +4, +7, +14, +30</option><option value="own"${rv === 'own' ? ' selected' : ''}>My own</option></select></label>
      ${rv === 'own' ? '<label class="f"><span>Days after, e.g. 1, 3, 7, 14</span><input class="in" id="ltRc" placeholder="1, 3, 7, 14, 30"></label>' : ''}
      <p class="note">${d0 === T() ? `Review 1 is today, the day you finished it. Review 2 is tomorrow, ${day(add1(T(), 1))}.` : `Review 1 was ${day(d0)}: do it today. The rest still count from ${day(d0)}.`}</p>
      <button type="button" class="btn n full" id="ltGo">${d0 === T() ? 'Add · do Review 1 today' : 'Add'}</button>`);
      const sh = document.getElementById('sheet'), t2 = sh.querySelector('#ltT2'), sT = sh.querySelector('#ltT');
      sh.querySelector('#ltS').onchange = e => { sb = e.target.value; draw(); }; sh.querySelector('#ltR').onchange = e => { rv = e.target.value; draw(); }; sh.querySelector('#ltD').onchange = e => { d0 = e.target.value || T(); draw(); };
      if(sT) sT.onchange = () => { t2.style.display = sT.value ? 'none' : ''; };
      sh.querySelector('#ltGo').onclick = async () => { const tp = sT && sT.value ? sT.value : (t2.value || '').trim(), c = sh.querySelector('#ltRc'); if(!tp) return toast('Which topic?');
        const body = {action: 'add', sub: sb, t: tp, s: d0, rev: rv === 'own' ? String(c ? c.value : '').split(/[^0-9]+/).filter(Boolean).map(Number) : rv};
        try{ await hub.api('owntrk', {method: 'POST', body: JSON.stringify(body)}); closeSheet(); toast('Added · Review 1 is due'); await FAM.refresh(); }catch(e){ toast(e.message); } }; };
    draw(); }

  /* My subjects (tracker users): programme and subjects */
  let MS = null;
  function mysubs(k){ css(); const P = k.prof || {}, PR = window.LSS ? LSS.PROGS : []; if(!MS || MS.k !== k.key) MS = {k: k.key, prog: P.prog || 'igcse', subs: (P.subs || []).slice(), L: null};
    return `${crumb('#me/more', 'More')}${ph('My subjects', 'For your tracker and resources')}<div class="card pad"><label class="f"><span>Programme</span><select class="in" id="msP">${PR.map(p => `<option value="${p.id}"${p.id === MS.prog ? ' selected' : ''}>${esc(p.l)}</option>`).join('')}</select></label>
      <div class="cap" style="margin-top:8px">Subjects</div><div class="chips" style="margin:4px 0 6px">${[...new Set(MS.subs.concat(subsFor(MS.prog)))].map(x => `<button type="button" class="chip${MS.subs.includes(x) ? ' on' : ''}" data-fls="${esc(x)}">${esc(x)}</button>`).join('')}</div></div><button type="button" class="btn n full" data-flsgo>Save</button>`; }
  const PSUBS = {pri: ['Mathematics', 'English', 'Science'], low: ['Mathematics', 'English', 'Science'], igcse: ['Mathematics', 'Additional Mathematics', 'Biology', 'Chemistry', 'Physics', 'Business Studies', 'Economics', 'English Language', 'English Literature', 'Geography', 'History', 'Accounting', 'Combined Science', 'Global Perspectives', 'Art and Design', 'Computer Science', 'ICT', 'French'], al: ['Pure Mathematics 1', 'Pure Mathematics 3', 'Probability and Statistics 1', 'Probability and Statistics 2', 'Mechanics', 'Further Mathematics', 'Biology', 'Physics', 'Chemistry', 'Business', 'Economics', 'Geography', 'History', 'English Language', 'English Literature', 'Sociology', 'Psychology', 'Computer Science', 'Accounting']};
  const subsFor = p => PSUBS[p] || [];

  /* Resources (Mockup 49 frames 4–5): the list, asking for some, and where each request is */
  const ST = {link: 'With your parent', exp: 'Link ended', new: 'Requested', quoted: 'Quoted', paid: 'Paid', ready: 'Ready', collected: 'Collected', delivered: 'Delivered'};
  const STEPS = ['new', 'quoted', 'paid', 'ready', 'out'];
  function resList(k, only){ css(); const L = (k.res || []).filter(r => !only || r.type === only || r.id === only), R = k.rreqs || [], N = (k.name || '').split(' ')[0];
    return `${crumb('#me/more', 'More')}${ph('Resources', `For ${(k.prof || {}).progL || k.level || ''} · from LHQ`)}
      ${R.length ? `<div class="h2"><span>${par() ? N + '’s requests' : 'Your requests'}</span></div><div class="card">${R.map(r => `<a class="it" href="#me/rreq/${esc(r.id)}"><span class="t"><b>${r.items.length} item${r.items.length === 1 ? '' : 's'}${r.num ? ' · ' + esc(r.num) : ''}</b><small>${esc(r.items.map(i => i.name.split(' · ')[0] + ' · ' + sub(i.sub)).join(', '))}</small></span><span class="tag ${['delivered', 'collected'].includes(r.st) ? 'ok' : r.st === 'exp' ? 'rd' : 'bl'}">${esc(ST[r.st] || r.st)}</span></a>`).join('')}</div>` : ''}
      ${L.map(r => `<div class="card pad"><b style="font-size:15px">${esc(r.name)}</b><p class="note" style="margin:4px 0 6px">${esc(r.inside)}${r.ars ? ' Turns your tracker’s reviews for that subject into ARS + SRA.' : ''}</p><small class="note">For ${esc(r.subs.map(sub).join(', '))}</small></div>`).join('') || '<p class="empty">No resources for your subjects yet.</p>'}
      ${(k.res || []).length ? `${only ? '<a class="lnk" href="#me/res">All resources ›</a>' : '<p class="note">More resources are coming.</p>'}<a class="btn n full" href="#me/resreq" style="margin-top:8px">${par() ? 'Request for ' + esc(N) : 'Request resources'}</a>` : ''}`; }
  let RR = null;
  function resReq(k){ css(); const L = k.res || []; if(!L.length) return resList(k);
    if(!RR || RR.k !== k.key) RR = {k: k.key, pick: {}, get: 'collect', who: 'link', pn: '', pp: '', addr: '', to: '', where: ''};
    const subs = [...new Set(L.flatMap(r => r.subs))], N = (k.name || '').split(' ')[0];
    const seg = (attr, opts, v) => `<div class="seg" style="display:flex">${opts.map(([a, b]) => `<button type="button" class="${a === v ? 'on' : ''}" ${attr}="${a}">${b}</button>`).join('')}</div>`;
    return `${crumb('#me/res', 'Resources')}${ph(par() ? 'Request for ' + N : 'Request resources', par() ? 'LHQ sends you a quote' : 'Your parent pays; LHQ sends a quote')}
      <div class="card pad">${subs.map(s => `<div class="cap" style="margin-top:6px">${esc(s)}</div><div class="fl-pills">${L.filter(r => r.subs.includes(s)).map(r => `<button type="button" class="${RR.pick[r.id + '|' + s] ? 'on' : ''}" data-flp="${esc(r.id + '|' + s)}">${esc(r.name.split(' · ')[0])}</button>`).join('')}</div>`).join('')}</div>
      <div class="card pad"><div class="cap">Getting it</div>${seg('data-flget', [['collect', 'Collect at LHQ'], ['ll', 'Lilongwe'], ['out', 'Outside Lilongwe']], RR.get)}
        ${par() && RR.get !== 'collect' ? `${RR.get === 'out' ? `<label class="f"><span>Town</span><input class="in" id="flW" value="${esc(RR.where)}" maxlength="60"></label>` : ''}<label class="f"><span>Address</span><input class="in" id="flA" value="${esc(RR.addr)}" maxlength="200"></label><label class="f"><span>Who receives it</span><input class="in" id="flTo2" value="${esc(RR.to)}" maxlength="80" placeholder="${esc(me().name || '')}"></label>` : `<p class="note" style="margin:8px 0 0">${RR.get === 'collect' ? 'At LHQ, Area 47, Mon to Sat 8–5.' : 'Your parent adds the address. Delivery is added to the quote.'}</p>`}</div>
      ${par() ? `<button type="button" class="btn n full" data-flsend>Request</button><p class="note" style="text-align:center">LHQ sends you a quote on WhatsApp${RR.get === 'collect' ? '' : ' with the delivery fee'}, usually the same day.</p>`
        : `<div class="card pad"><div class="cap">Who pays?</div>${seg('data-flwho', [['link', 'Send it to my parent'], ['det', 'Add their details']], RR.who)}${RR.who === 'det' ? `<label class="f"><span>Parent or guardian</span><input class="in" id="flPn" value="${esc(RR.pn)}" maxlength="80"></label><label class="f"><span>Their phone (WhatsApp)</span><input class="in" id="flPp" value="${esc(RR.pp)}" inputmode="tel" maxlength="40"></label>${RR.get !== 'collect' ? '<p class="note">LHQ will ask them for the address.</p>' : ''}` : '<p class="note" style="margin-top:8px">Your parent gets a WhatsApp link to check it and add the address. It works for 7 days.</p>'}</div>
        <button type="button" class="btn n full" data-flsend>${RR.who === 'link' ? 'Send to my parent' : 'Send the request'}</button>`}`; }
  function rreq(k, id){ css(); const r = (k.rreqs || []).find(x => x.id === id); if(!r) return `${crumb('#me/res', 'Resources')}<p class="empty">That request isn't here.</p>`;
    const at = r.st === 'link' || r.st === 'exp' ? -1 : ['delivered', 'collected'].includes(r.st) ? 4 : STEPS.indexOf(r.st === 'ready' ? 'ready' : r.st);
    return `${crumb('#me/res', 'Resources')}${ph('Your request', `${r.items.length} item${r.items.length === 1 ? '' : 's'} · ${({collect: 'collect at LHQ', ll: 'delivery in Lilongwe', out: 'outside Lilongwe'})[r.get] || ''}`)}
      <div class="card pad">${at < 0 ? `<b>${esc(ST[r.st])}</b><p class="note" style="margin:4px 0 0">${r.st === 'exp' ? 'The link to your parent ended. Ask again from Resources.' : 'Your parent checks it and sends it to LHQ.'}</p>` : `<div class="fl-prog">${['Requested', 'Quoted', 'Paid', 'Ready', r.get === 'collect' ? 'Collected' : 'Delivered'].map((l, j) => `<div class="${j <= at ? 'on' : ''}">${l}</div>`).join('')}</div>`}</div>
      <div class="card">${r.items.map(i => `<div class="it"><span class="t"><b>${esc(i.name)}</b><small>${esc(i.sub)}</small></span>${i.st === 'ready' ? '<span class="tag ok">Ready</span>' : i.st === 'na' ? '<span class="tag am">Not available yet</span>' : ''}</div>`).join('')}</div>`; }

  document.addEventListener('click', async e => { const t = e.target.closest && e.target.closest('[data-flhowdone],[data-fls],[data-flsgo],[data-flp],[data-flget],[data-flwho],[data-flsend]'); if(!t) return; e.preventDefault();
    const k = window.FAM && FAM.kid(); if(!k) return;
    if(t.dataset.flhowdone != null){ try{ if(window.HELPUI && HELPUI.did) HELPUI.did('how'); }catch(x){} try{ localStorage.setItem('lhq_how_done', '1'); }catch(x){} location.hash = '#me'; return; }
    if(t.dataset.fls != null){ const s = t.dataset.fls, i = MS.subs.indexOf(s); const p = document.getElementById('msP'); if(p) MS.prog = p.value; if(i >= 0) MS.subs.splice(i, 1); else MS.subs.push(s); return redraw(); }
    if(t.dataset.flsgo != null){ const p = document.getElementById('msP'); if(p) MS.prog = p.value; try{ await api({action: 'mysubs', prog: MS.prog, subs: MS.subs}); toast('Saved'); MS = null; await FAM.refresh(); }catch(err){ toast(err.message); } return; }
    if(!RR) return; const v = id => { const n = document.getElementById(id); return n ? n.value : null; };
    [['flPn', 'pn'], ['flPp', 'pp'], ['flA', 'addr'], ['flTo2', 'to'], ['flW', 'where']].forEach(([id, f]) => { if(v(id) != null) RR[f] = v(id); });
    if(t.dataset.flp != null){ RR.pick[t.dataset.flp] = !RR.pick[t.dataset.flp]; return redraw(); }
    if(t.dataset.flget != null){ RR.get = t.dataset.flget; return redraw(); } if(t.dataset.flwho != null){ RR.who = t.dataset.flwho; return redraw(); }
    if(t.dataset.flsend != null){ const items = Object.keys(RR.pick).filter(x => RR.pick[x]).map(x => { const [res, ...s] = x.split('|'); return {res, sub: s.join('|')}; }); if(!items.length) return toast('Pick at least one');
      const body = {action: 'rreq', items, get: RR.get};
      if(par()){ if(RR.get !== 'collect'){ if(!RR.addr.trim()) return toast('Add the address'); Object.assign(body, {addr: RR.addr, to: RR.to, where: RR.where}); } }
      else { body.who = RR.who; if(RR.who === 'det'){ if(!RR.pn.trim() || RR.pp.replace(/\D/g, '').length < 9) return toast('Add their name and WhatsApp number'); body.par = {name: RR.pn.trim(), phone: RR.pp.trim()}; } }
      t.disabled = true;
      try{ const j = await api(body);
        if(j.code){ const url = location.origin + '/p.html#' + j.code, msg = `Can you get me these from LHQ: ${items.map(i => ((k.res || []).find(r => r.id === i.res) || {name: i.res}).name.split(' · ')[0] + ' (' + sub(i.sub) + ')').join(', ')}? Please look and send it to LHQ: ${url}`;
          const w = window.open('https://wa.me/?text=' + encodeURIComponent(msg), '_blank'); if(!w) location.href = 'https://wa.me/?text=' + encodeURIComponent(msg); toast('Pick your parent in WhatsApp and send it'); }
        else toast('Sent. LHQ will send a quote.');
        RR = null; await FAM.refresh(); location.hash = '#me/rreq/' + j.id; }
      catch(err){ toast(err.message); t.disabled = false; } } });
  return {how, recall, addTopic, mysubs, resList, resReq, rreq};
})();

/* LHQ Hub › Settings › Syllabuses (Mockup 46 frame 9, approved 10 Dec 2026). The Director and the Content Coordinator
   keep one list of topics per syllabus: rename (the new name goes everywhere), Extended only, sub-topics, add or remove,
   each topic's objectives (short label, full objective, marks in the ARS marking guide), and topics tutors typed that
   aren't on the list (link to one on it, or add). LHQ's edits (lhq_syl) are laid over the Cambridge lists on this device. */
window.SYLUI = (function(){
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const nk = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  let BASE = null, pend = null, applied = '', key = '', D = null, busy = false, err = '';
  /* the edited lists, laid over window.TOPICS (kept: the Cambridge original, to reset) */
  function apply(over){ if(!over){ over = pend || (typeof store !== 'undefined' ? store.get('lhq_syl', null) : null); if(!over) return; }   // tutors get theirs with their data, not from the shared lists
    if(!window.TOPICS){ pend = over; return; } pend = null; const s = JSON.stringify(over); if(s === applied) return; applied = s;
    if(!BASE) BASE = JSON.parse(JSON.stringify(window.TOPICS));
    Object.keys(BASE).forEach(lv => Object.keys(BASE[lv] || {}).forEach(sub => { const k = lv + '|' + sub, o = over[k], T = window.TOPICS[lv] && window.TOPICS[lv][sub]; if(!T) return; T.topics = o && Array.isArray(o.topics) ? JSON.parse(JSON.stringify(o.topics)) : JSON.parse(JSON.stringify(BASE[lv][sub].topics || [])); })); }
  const keys = () => { const T = BASE || window.TOPICS || {}, L = []; Object.keys(T).forEach(lv => Object.keys(T[lv] || {}).forEach(sub => { if(((T[lv][sub] || {}).topics || []).length) L.push(lv + '|' + sub); })); return L; };
  const inUse = () => { const S = new Set(); (typeof saved !== 'undefined' ? saved : []).filter(d => d && d.type === 'card' && !d.del).forEach(c => (c.subjects || []).forEach(x => { if(x && x.list) S.add(x.list); })); return S; };
  const listOf = k => { const [lv, ...r] = k.split('|'), T = (window.TOPICS[lv] || {})[r.join('|')]; return (T && T.topics) || []; };
  const objOf = (k, tk) => { const O = (typeof store !== 'undefined' && store.get('lhq_obj', {})) || {}, sub = nk(k.split('|').slice(1).join('|')); return O[sub + '|' + nk(tk)] || null; };
  async function load(){ if(busy) return; busy = true; try{ D = await hub.api('syl'); err = ''; if(D.over) apply(D.over); }catch(e){ err = e.message || 'Not loaded'; } busy = false; if(typeof render === 'function') render(); }
  async function post(body, ok){ try{ const j = await hub.api('syl', {method: 'POST', body: JSON.stringify(Object.assign({key}, body))}); if(ok) toast(ok); try{ await hub.pull(); }catch(e){} D = null; load(); return j; }catch(e){ toast(e.message || 'Not saved'); return null; } }

  function page(){
    if(!window.TOPICS){ if(!page.p) page.p = (typeof loadScript === 'function' ? loadScript('topics.js') : Promise.resolve()).then(() => { apply(); if(typeof render === 'function') render(); }).catch(() => {}); return '<h2 class="sec-h">Syllabuses</h2><p class="sec-p">Loading…</p>'; }
    if(!D && !err){ load(); return '<h2 class="sec-h">Syllabuses</h2><p class="sec-p">Loading…</p>'; }
    if(err) return `<h2 class="sec-h">Syllabuses</h2><p class="sec-p">${esc(err)}</p>`;
    const U = inUse(), K = keys(); if(!key) key = [...U][0] || K.find(k => /^IGCSE\|Mathematics$/.test(k)) || K[0];
    const L = listOf(key), over = (D.over || {})[key], typed = (D.typed || []).filter(x => x.key === key), all = (D.typed || []).length;
    let g = '', rows = [];
    L.forEach((e, i) => { if(e && e.group){ rows.push(`<div class="cap" style="padding:12px 12px 2px">${esc(e.group)}</div>`); return; } const t = typeof e === 'string' ? e : e.t, o = objOf(key, t), m = o && o.m && o.m.some(Boolean) ? o.m.reduce((a, v) => a + (+v || 0), 0) : 0;
      rows.push(`<button type="button" class="it" data-sylt="${i}"><span class="t"><b>${esc(t)}${e.ext ? ' <span class="tag">Extended only</span>' : ''}</b><small>${e.sub ? e.sub.length + ' sub-topics · ' : ''}${o ? o.l.length + ' objectives · ' + (m ? 'marks set (' + m + ')' : '<b style="color:var(--am)">marks not set</b>') : 'objectives from the syllabus'}${e.cam ? ' · Cambridge: ' + esc(e.cam) : ''}</small></span><span class="chev">›</span></button>`); });
    return `<h2 class="sec-h">Syllabuses</h2><p class="sec-p">One list of topics per syllabus, used everywhere: cards, logging, Content and progress. Renaming a topic changes it everywhere.</p>
      <label class="f"><span>Syllabus</span><select class="in" data-sylk>${K.map(k => `<option value="${esc(k)}"${k === key ? ' selected' : ''}>${esc(k.replace('|', ' · '))}${U.has(k) ? ' · in use' : ''}${(D.over || {})[k] ? ' · edited' : ''}</option>`).join('')}</select></label>
      ${typed.length ? `<div class="h2"><span>Typed by tutors</span><em>${typed.length} to sort</em></div><div class="card">${typed.map((x, j) => `<div class="it" style="flex-wrap:wrap;gap:8px"><span class="t"><b>“${esc(x.t)}”</b><small>${esc(x.tutors.join(', ') || 'a tutor')} · ${x.students} student${x.students === 1 ? '' : 's'}</small></span><select class="in" data-syllk="${j}" style="max-width:190px"><option value="">Link to…</option>${L.filter(e => e && !e.group).flatMap(e => [typeof e === 'string' ? e : e.t, ...((e.sub || []).map(s => s.t))]).map(n => `<option>${esc(n)}</option>`).join('')}</select><button type="button" class="btn sm" data-sylad="${j}">Add</button></div>`).join('')}</div>` : all ? `<p class="sec-p">${all} typed topic${all === 1 ? '' : 's'} to sort in other syllabuses.</p>` : ''}
      <div class="h2"><span>Topics</span><em>${L.filter(e => e && !e.group).length}</em></div><div class="card">${rows.join('')}</div>
      <div class="r2"><input class="in" id="sylNew" placeholder="Add a topic" maxlength="120"><button type="button" class="btn" data-syladd>Add</button></div>
      ${over ? `<p class="sec-p">Edited by ${esc(over.by || 'LHQ')}. <button type="button" class="lnk" data-sylreset>Go back to the Cambridge list</button></p>` : '<p class="sec-p">The Cambridge list, unchanged.</p>'}`;
  }
  /* one topic: name, Extended only, sub-topics, objectives */
  function topicSheet(i){ const L = listOf(key), e0 = L[i]; if(!e0 || e0.group) return; const e = typeof e0 === 'string' ? {t: e0} : e0, o = objOf(key, e.t) || {l: [], f: [], m: []};
    const R = (o.l.length ? o.l : (e.sub || []).map(s => s.t)).map((l, j) => ({l, f: (o.f || [])[j] || '', m: (o.m || [])[j] || ''}));
    const draw = () => { openSheet(`<div class="hx"><h3>${esc(e.t)}</h3><button class="ib" data-close>✕</button></div>
      <label class="f"><span>Name used everywhere</span><input class="in" id="syN" value="${esc(e.t)}" maxlength="120"></label>${e.cam ? `<p class="note" style="margin:-4px 0 10px">Cambridge: “${esc(e.cam)}”</p>` : ''}
      <label class="it" style="cursor:pointer;padding-left:0"><input type="checkbox" id="syX"${e.ext ? ' checked' : ''}> <span class="t"><b>Extended only</b><small>Core students leave it out of Taught and Secure</small></span></label>
      ${e.sub ? `<div class="cap" style="margin-top:10px">Sub-topics</div>${e.sub.map((s, j) => `<div class="r2" style="margin-bottom:6px"><input class="in" data-sys="${j}" value="${esc(s.t)}" maxlength="120"><label style="display:flex;gap:6px;align-items:center;font-size:13px"><input type="checkbox" data-sysx="${j}"${s.ext ? ' checked' : ''}> Extended</label></div>`).join('')}` : ''}
      <div class="cap" style="margin-top:12px">Objectives · one per ARS question</div><p class="note" style="margin:0 0 8px">Short label for screens · marks from the ARS marking guide · the full objective shows on tap and on reports</p>
      ${R.map((r, j) => `<div style="border:1px solid var(--line);border-radius:12px;padding:8px;margin-bottom:8px"><div class="r2" style="grid-template-columns:1fr 76px;margin-bottom:6px"><input class="in" data-syl="${j}" value="${esc(r.l)}" placeholder="Short label" maxlength="120"><input class="in" data-sym="${j}" value="${esc(r.m)}" inputmode="numeric" placeholder="Marks"></div><textarea class="in" data-syf="${j}" rows="2" placeholder="The full objective (optional)">${esc(r.f)}</textarea></div>`).join('')}
      <button type="button" class="btn sm" id="syOa" style="margin-bottom:12px">+ Add an objective</button>
      <button type="button" class="btn n full" id="syGo">Save</button><button type="button" class="btn full" id="syRm" style="margin-top:8px">Remove the topic</button>
      <p class="note" style="margin-top:8px">A new name replaces the old one in every tracker, logged session, review, objective, follow-up and Content piece.</p>`);
      const sh = document.getElementById('sheet'), rd = () => R.forEach((r, j) => { const g = a => sh.querySelector(`[data-sy${a}="${j}"]`); r.l = g('l').value.trim(); r.f = g('f').value.trim(); r.m = parseInt(g('m').value, 10) || ''; });
      sh.querySelector('#syOa').onclick = () => { rd(); R.push({l: '', f: '', m: ''}); draw(); };
      sh.querySelector('#syGo').onclick = async () => { rd(); const t = sh.querySelector('#syN').value.trim(), sub = e.sub ? e.sub.map((s, j) => ({t: sh.querySelector(`[data-sys="${j}"]`).value.trim(), ext: sh.querySelector(`[data-sysx="${j}"]`).checked})) : null;
        const j1 = await post({action: 'edit', i, t, ext: sh.querySelector('#syX').checked, sub}); if(!j1) return; const R2 = R.filter(r => r.l);
        const j2 = await post({action: 'obj', tk: t, l: R2.map(r => r.l), f: R2.map(r => r.f), m: R2.map(r => r.m || null)}, nk(t) !== nk(e.t) ? 'Saved · renamed everywhere' : 'Saved'); if(j2) closeSheet(); };
      sh.querySelector('#syRm').onclick = async () => { if(!confirm(`Remove “${e.t}” from the list? Logged sessions and marks stay.`)) return; if(await post({action: 'remove', i}, 'Removed')) closeSheet(); }; };
    draw(); }
  function bind(){
    document.querySelectorAll('[data-sylk]').forEach(s => s.onchange = () => { key = s.value; render(); });
    document.querySelectorAll('[data-sylt]').forEach(b => b.onclick = () => topicSheet(+b.dataset.sylt));
    const add = document.querySelector('[data-syladd]'); if(add) add.onclick = () => { const v = (document.getElementById('sylNew').value || '').trim(); if(v) post({action: 'add', t: v}, 'Added'); };
    const rs = document.querySelector('[data-sylreset]'); if(rs) rs.onclick = () => { if(confirm('Go back to the Cambridge list for this syllabus? Names you changed stay as they are in the records.')) post({action: 'reset'}, 'Back to the Cambridge list'); };
    const T = () => ((D && D.typed) || []).filter(x => x.key === key);
    document.querySelectorAll('[data-syllk]').forEach(s => s.onchange = () => { const x = T()[+s.dataset.syllk]; if(x && s.value && confirm(`Change “${x.t}” to “${s.value}” everywhere?`)) post({action: 'link', from: x.t, to: s.value}, 'Linked'); });
    document.querySelectorAll('[data-sylad]').forEach(b => b.onclick = () => { const x = T()[+b.dataset.sylad]; if(x) post({action: 'add', t: x.t}, 'Added to the list'); });
  }
  return {apply, page, bind};
})();

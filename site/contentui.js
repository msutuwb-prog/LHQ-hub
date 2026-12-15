/* LHQ Hub › Content pages (Mockup 24). Coordinator and Director: #content (home and the map), #content/reviews,
   #content/tutors, #content/tutor/<name>, #content/piece/<id>; Settings › Content. Tutors: #teach/content and
   #teach/content/<id> (write, self-check, submit). Rules and figures are in content.js; changes go through /api/hub/content. */
window.CONTENTUI = (function(){
  const C = () => window.CONTENT, e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const nk = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' '), enc = encodeURIComponent, dec = s => { try{ return decodeURIComponent(s); }catch(x){ return s; } };
  const SET = () => (typeof settingsKV === 'function' ? settingsKV() : HD.settings) || {}, cf = () => C().conf(SET());
  const ME = () => HD.me() || {}, coord = () => isDir() || can('content'), re = () => { if(typeof render === 'function') render(); };
  const P = () => ((store.get('lhq_content', {}) || {}).p) || {}, live = () => Object.values(P()).filter(p => p && !p.del);
  const t0 = () => HD.today(), nice = d => HD.nice ? HD.nice(d) : d, days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const typeOf2 = id => cf().types.find(x => x.id === id) || {name: id, chk: []}, sylName = id => { const [lv, sub] = String(id || '').split('|'); return `${lv} ${sub}`; };
  const stars = n => '★'.repeat(Math.round(n || 0)) + '<span style="opacity:.3">' + '★'.repeat(Math.max(0, 5 - Math.round(n || 0))) + '</span>';
  const api = async (body) => { const r = await hub.api('content', {method: 'POST', body: JSON.stringify(body)}); try{ await hub.pull(); }catch(x){} TD = null; return r; };
  const syl = () => C().syllabi(), taught = () => { const S = new Set(saved.filter(d => d.type === 'card' && !d.del).flatMap(d => (d.subjects || []).map(x => nk(x.name)))); return syl().filter(s => S.has(nk(s.sub)) || live().some(p => p.syl === s.id)); };
  const tutors = () => [...new Set(saved.filter(d => d.type === 'card').flatMap(d => (d.subjects || []).map(x => x.tutor)).concat(live().map(p => p.tutor)).filter(Boolean))].sort();

  /* ---------- the coordinator's home and the map ---------- */
  let MV = 'subject';
  function home(){
    if(!coord() && !can('tutors')) return '<p class="empty">This part is for the Content Coordinator and the Director.</p>';
    const L = live(), t = t0(), rv = L.filter(p => p.st === 'submitted'), wk = L.filter(p => p.due >= t && p.due <= HD.addDays(t, 6)), od = L.filter(p => p.st !== 'approved' && p.due < t && p.st !== 'submitted');
    const S = taught(), T = cf().types, cov = S.flatMap(s => T.filter(ty => ty.counts !== false && C().typeOk(ty, s)).map(ty => C().cover(P(), s, ty))), pc = cov.reduce((a, x) => a + x.n, 0) ? Math.round(cov.reduce((a, x) => a + x.ok, 0) / cov.reduce((a, x) => a + x.n, 0) * 100) : 0;
    const oldest = rv.length ? Math.max(...rv.map(p => days(C().dayOf((p.sub || []).slice(-1)[0]), t))) : 0;
    return `<div class="ph"><div class="tt"><h1>Content</h1><p>Content belongs to a syllabus, so Years 10 and 11 share one set</p></div><div class="acts">${coord() ? '<button class="btn n sm" data-coas>+ Assign content</button>' : ''}<a class="btn sm" href="#content/reviews">Reviews · ${rv.length}</a><a class="btn sm" href="#content/tutors">Tutors</a>${isDir() || coord() ? '<a class="btn sm" href="#set/content">Settings</a>' : ''}</div></div>
      <div class="ls-kpi"><div><small>Coverage</small><b>${pc}%</b></div><a href="#content/reviews" style="color:inherit"><div><small>To review</small><b>${rv.length}</b>${oldest ? `<small>oldest ${oldest} day${oldest === 1 ? '' : 's'}</small>` : ''}</div></a><div><small>Due this week</small><b>${wk.length}</b></div><div><small>Overdue</small><b style="color:var(${od.length ? '--rd' : '--ok'})">${od.length}</b></div></div>
      ${od.length ? `<div class="h2">Overdue <em>${od.length}</em></div><div class="card">${od.slice(0, 8).map(row).join('')}</div>` : ''}
      <div class="seg" style="margin:6px 0 10px">${[['subject', 'By subject'], ['level', 'By class'], ['tutor', 'By tutor']].map(([k, l]) => `<button class="${MV === k ? 'on' : ''}" data-comv="${k}">${l}</button>`).join('')}</div>
      <div class="card pad tt-card" data-full><div class="tt-wide" style="display:block">${map()}</div></div>
      `;
  }
  function map(){ const T = cf().types.filter(ty => ty.counts !== false), S = taught();
    const pc = x => x.n ? Math.round(x.ok / x.n * 100) : null, cell = (x, s, ty) => { const p = pc(x); return `<button type="button" class="co-c" data-coas="${e(s ? s.id : '')}|${e(ty ? ty.id : '')}" style="--p:${p || 0}%">${p == null ? '–' : p + '%'}${x.open ? `<small>${x.open} open</small>` : ''}</button>`; };
    if(MV === 'tutor' && innerWidth < 700){ const L = live(), TU = tutors().filter(tu => L.some(p => nk(p.tutor) === nk(tu)));
      return TU.map(tu => `<div class="co-pg"><a href="#content/tutor/${enc(tu)}"><b>${e(tu)}</b></a><div class="co-pc">${T.map(ty => { const M = L.filter(p => nk(p.tutor) === nk(tu) && p.type === ty.id); return `<div><small>${e(ty.name)}</small><span class="co-pn">${M.length ? `${M.filter(p => p.st === 'approved').length} of ${M.length}` : '–'}</span></div>`; }).join('')}</div></div>`).join('') || '<p class="empty">No content assigned yet.</p>'; }
    if(MV === 'tutor'){ const L = live(); return `<table class="co-t"><tr><th>Tutor</th>${T.map(ty => `<th>${e(ty.name)}</th>`).join('')}</tr>${tutors().filter(tu => L.some(p => nk(p.tutor) === nk(tu))).map(tu => `<tr><td><a href="#content/tutor/${enc(tu)}">${e(tu)}</a></td>${T.map(ty => { const M = L.filter(p => nk(p.tutor) === nk(tu) && p.type === ty.id); return `<td>${M.length ? `${M.filter(p => p.st === 'approved').length} of ${M.length}` : '–'}</td>`; }).join('')}</tr>`).join('') || `<tr><td colspan="${T.length + 1}">Nothing assigned yet.</td></tr>`}</table>`; }
    const by = MV === 'level' ? s => s.lv : s => s.sub, G = [...new Set(S.map(by))].sort();
    /* a phone: each syllabus as a block, its content types two by two (16 Dec: no sideways scroll) */
    if(innerWidth < 700){ const box = (lab, X) => `<div class="co-pc">${X.map(([ty, h]) => `<div><small>${e(ty.name)}</small>${h}</div>`).join('')}</div>`;
      return G.map(g => { const SS = S.filter(s => by(s) === g);
        const tot = ty => { const X = SS.filter(s => C().typeOk(ty, s)).map(s => C().cover(P(), s, ty)); return {n: X.reduce((a, x) => a + x.n, 0), ok: X.reduce((a, x) => a + x.ok, 0), open: X.reduce((a, x) => a + x.open, 0)}; };
        return `<div class="co-pg"><b>${e(g)}</b> <small>${SS.length} syllabus${SS.length === 1 ? '' : 'es'} · all</small>${box(g, T.map(ty => [ty, cell(tot(ty))]))}${SS.length > 1 ? SS.map(s => `<div class="co-ps">${e(MV === 'level' ? s.sub : s.lv)}${s.code ? ` <small>${e(s.code)}</small>` : ''}${box('', T.filter(ty => C().typeOk(ty, s)).map(ty => [ty, cell(C().cover(P(), s, ty), s, ty)]))}</div>`).join('') : ''}</div>`; }).join('') || '<p class="empty">No syllabuses with students yet.</p>'; }
    return `<table class="co-t"><tr><th>${MV === 'level' ? 'Class · subject' : 'Subject · syllabus'}</th>${T.map(ty => `<th>${e(ty.name)}</th>`).join('')}</tr>${G.map(g => { const SS = S.filter(s => by(s) === g);
      const tot = ty => { const X = SS.filter(s => C().typeOk(ty, s)).map(s => C().cover(P(), s, ty)); return {n: X.reduce((a, x) => a + x.n, 0), ok: X.reduce((a, x) => a + x.ok, 0), open: X.reduce((a, x) => a + x.open, 0)}; };
      return `<tr class="g"><td><b>${e(g)}</b><small>${SS.length} syllabus${SS.length === 1 ? '' : 'es'}</small></td>${T.map(ty => `<td>${cell(tot(ty))}</td>`).join('')}</tr>` + SS.map(s => `<tr><td>${e(MV === 'level' ? s.sub : s.lv)}${s.code ? ` <small>${e(s.code)}</small>` : ''}</td>${T.map(ty => `<td>${C().typeOk(ty, s) ? cell(C().cover(P(), s, ty), s, ty) : ''}</td>`).join('')}</tr>`).join(''); }).join('') || `<tr><td colspan="${T.length + 1}">No syllabuses with students yet.</td></tr>`}</table>`; }
  const row = p => { const t = t0(), late = p.st !== 'approved' && p.st !== 'submitted' && p.due < t;
    return `<a class="it" href="#content/piece/${p.id}"><span class="t"><b>${e(p.tk)} · ${e(typeOf2(p.type).name)}${(p.tries || 0) > 1 && p.st === 'submitted' ? ' (try ' + p.tries + ')' : ''}</b><small>${e(p.tutor)} · ${e(sylName(p.syl))} · ${p.st === 'submitted' ? `${days(C().dayOf((p.sub || []).slice(-1)[0]), t)} days waiting` : `due ${nice(p.due)}`}</small></span><span class="tag ${p.st === 'approved' ? 'ok' : late || p.st === 'changes' ? 'am' : ''}">${late ? 'Overdue' : C().ST[p.st]}</span></a>`; };

  /* ---------- reviews ---------- */
  let RV = 'submitted';
  function reviews(){ const L = live(), n = k => L.filter(p => p.st === k).length, F = RV === 'approved' ? L.filter(p => p.st === 'approved').sort((a, b) => (b.okAt || 0) - (a.okAt || 0)).slice(0, 40) : L.filter(p => p.st === RV).sort((a, b) => ((a.sub || []).slice(-1)[0] || 0) - ((b.sub || []).slice(-1)[0] || 0));
    return `<a class="crumb" href="#content">‹ Content</a><div class="ph"><div class="tt"><h1>Reviews</h1><p>Review within ${cf().review} days</p></div></div>
      <div class="seg" style="margin-bottom:10px">${[['submitted', 'To review'], ['changes', 'Changes'], ['approved', 'Done']].map(([k, l]) => `<button class="${RV === k ? 'on' : ''}" data-corv="${k}">${l} ${n(k)}</button>`).join('')}</div>
      <div class="card">${F.map(row).join('') || '<p class="empty">Nothing here. ✓</p>'}</div>
      `; }

  /* ---------- tutors ---------- */
  let TP = 'term';
  const per = () => { const t = t0(); if(TP === 'week') return [HD.addDays(t, -6), t]; if(TP === 'month') return [t.slice(0, 8) + '01', t]; const T = (SET().terms || []).find(x => x[1] <= t && x[2] >= t); return T ? [T[1], t] : [HD.addDays(t, -90), t]; };
  const kTile = (k, tg) => { const v = k == null ? null : k; return v; };
  function tutorsPage(){ const [a, b] = per(), T = tutors().map(tu => ({tu, k: C().kpis(P(), tu, a, b, t0())})).filter(x => x.k.all).sort((p, q) => ((q.k.ont || 0) + (q.k.qua || 0) * 20) - ((p.k.ont || 0) + (p.k.qua || 0) * 20));
    return `<a class="crumb" href="#content">‹ Content</a><div class="ph"><div class="tt"><h1>Tutors</h1><p>Ranked by on time and quality, not by how many pieces</p></div></div>
      <div class="seg" style="margin-bottom:10px">${[['week', 'Week'], ['month', 'Month'], ['term', 'Term']].map(([k, l]) => `<button class="${TP === k ? 'on' : ''}" data-cotp="${k}">${l}</button>`).join('')}</div>
      <div class="card">${T.map((x, i) => `<a class="it" href="#content/tutor/${enc(x.tu)}" style="flex-wrap:wrap"><span class="t" style="min-width:160px"><b>${i + 1} · ${e(x.tu)}</b><small>${x.k.onN} of ${x.k.due} due on time · ${x.k.open} open${x.k.open >= 10 ? ' · heavy' : ''}</small></span><span class="ls-cols"><span><small>On time</small>${x.k.ont == null ? '–' : x.k.ont + '%'}</span><span><small>Quality</small>${x.k.qua == null ? '–' : x.k.qua}</span><span><small>First time</small>${x.k.first == null ? '–' : x.k.first + '%'}</span><span><small>Open</small>${x.k.open}</span></span></a>`).join('') || '<p class="empty">Nothing assigned yet.</p>'}</div>
      `; }
  function kpiCard(k){ const tg = cf().tg, it = (l, v, s, ok) => `<div class="it"><span class="t"><b>${l}</b><small>${s}</small></span><b style="color:var(${v == null ? '--muted' : ok ? '--ok' : '--am'})">${v == null ? '–' : v}</b></div>`;
    return `<div class="card">${it('On time', k.ont == null ? null : k.ont + '%', `submitted by the due date · target ${tg.ont}%`, k.ont >= tg.ont)}${it('Quality', k.qua, `average rating · target ${tg.qua}`, k.qua >= tg.qua)}${it('Approved first time', k.first == null ? null : k.first + '%', `no changes needed · target ${tg.first}%`, k.first >= tg.first)}${it('Fix speed', k.fix == null ? null : k.fix + ' days', `feedback to resubmission · target ${tg.fix} days`, k.fix != null && k.fix <= tg.fix)}</div>`; }
  function tutorPage(name){ name = dec(name || ''); const [a, b] = per(), k = C().kpis(P(), name, a, b, t0()), L = live().filter(p => nk(p.tutor) === nk(name)), S = [...new Set(L.map(p => p.syl))];
    return `<a class="crumb" href="#content/tutors">‹ Tutors</a><div class="ph"><div class="tt"><h1>${e(name)}</h1><p>${S.length} class${S.length === 1 ? '' : 'es'} · this term</p></div>${coord() ? `<div class="acts"><button class="btn n sm" data-coas="||${e(name)}">+ Assign content</button></div>` : ''}</div>
      <div class="h2">Content KPIs</div>${kpiCard(k)}
      <div class="h2">By class <em>approved of assigned</em></div><div class="card">${S.map(s => { const M = L.filter(p => p.syl === s), od = M.filter(p => p.st !== 'approved' && p.st !== 'submitted' && p.due < t0()).length, last = M.map(p => p.due).sort().pop();
        return `<div class="it"><span class="t"><b>${e(sylName(s))}</b><small>${M.filter(p => p.st === 'approved').length} of ${M.length} · by ${nice(last)}</small></span>${od ? `<span class="tag am">${od} overdue</span>` : '<span class="tag ok">on track</span>'}</div>`; }).join('') || '<p class="empty">Nothing assigned.</p>'}</div>
      <div class="h2">Waiting on ${e(String(name).split(' ')[0])}</div><div class="card">${L.filter(p => ['assigned', 'started', 'changes'].includes(p.st)).sort((a, b) => a.due.localeCompare(b.due)).map(row).join('') || '<p class="empty">Nothing. ✓</p>'}</div>`; }

  /* ---------- assign many pieces at once ---------- */
  function openAssign(pre){ const [s0, ty0, tu0] = String(pre || '').split('|'), S = taught().length ? taught() : syl(), F = {tu: tu0 || '', syl: s0 || (S[0] || {}).id || '', types: new Set(ty0 ? [ty0] : ['sra']), tks: new Set(), due: HD.addDays(t0(), 14)};
    const draw = () => { const s = syl().find(x => x.id === F.syl), T = cf().types, ty = T.filter(x => F.types.has(x.id)), U = s ? [...new Set(ty.flatMap(x => C().units(s, x)))] : [];
      const have = new Set(live().filter(p => p.syl === F.syl && F.types.has(p.type)).map(p => nk(p.tk)));
      openSheet(`<div class="hx"><h3>Assign content</h3><button class="ib" data-close>✕</button></div>
        <label class="f"><span>Tutor</span><select class="in" id="caT"><option value="">Choose…</option>${tutors().map(t => `<option${t === F.tu ? ' selected' : ''}>${e(t)}</option>`).join('')}</select></label>
        <label class="f"><span>Class · syllabus</span><select class="in" id="caS">${syl().map(x => `<option value="${e(x.id)}"${x.id === F.syl ? ' selected' : ''}>${e(x.lv)} · ${e(x.sub)}${x.code ? ' (' + e(x.code) + ')' : ''}</option>`).join('')}</select></label>
        <div class="f"><span>Content types</span></div><div class="chips">${T.map(x => `<button type="button" class="chip${F.types.has(x.id) ? ' on' : ''}" data-cat="${x.id}">${e(x.name)}</button>`).join('')}</div>
        <div class="f"><span>Topics · <b>${F.tks.size}</b> chosen <button type="button" class="lnk" data-caall>${F.tks.size ? 'Clear' : 'All not done'}</button></span></div>
        <div class="card one" style="max-height:260px;overflow:auto">${U.map(u => `<label class="it" style="cursor:pointer"><input type="checkbox" data-cau="${e(u)}"${F.tks.has(u) ? ' checked' : ''}> <span class="t"><b style="font-weight:600">${e(u)}</b>${have.has(nk(u)) ? '<small>already assigned or ready</small>' : ''}</span></label>`).join('') || '<p class="empty">No topics for this syllabus.</p>'}</div>
        <label class="f"><span>Due</span><input class="in" type="date" id="caD" value="${F.due}"></label>
        <button class="btn n full" id="caGo">Assign ${F.tks.size * F.types.size} piece${F.tks.size * F.types.size === 1 ? '' : 's'}</button><p class="note">Skips pieces already ready or assigned. The tutor gets them on their content list, with a reminder ${cf().remind} days before.</p>`);
      const sh = document.getElementById('sheet'), rd = () => { F.tu = sh.querySelector('#caT').value; F.due = sh.querySelector('#caD').value; };
      sh.querySelector('#caS').onchange = ev => { rd(); F.syl = ev.target.value; F.tks.clear(); draw(); };
      sh.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { rd(); F.types.has(b.dataset.cat) ? F.types.delete(b.dataset.cat) : F.types.add(b.dataset.cat); draw(); });
      sh.querySelectorAll('[data-cau]').forEach(c => c.onchange = () => { rd(); c.checked ? F.tks.add(c.dataset.cau) : F.tks.delete(c.dataset.cau); draw(); });
      sh.querySelector('[data-caall]').onclick = () => { rd(); if(F.tks.size) F.tks.clear(); else U.filter(u => !have.has(nk(u))).forEach(u => F.tks.add(u)); draw(); };
      sh.querySelector('#caGo').onclick = async () => { rd(); if(!F.tu) return toast('Choose the tutor'); try{ const r = await api({action: 'assign', tutor: F.tu, syl: F.syl, tks: [...F.tks], types: [...F.types], due: F.due}); closeSheet(); re(); toast(`Assigned ${r.n}${r.skipped ? ` · ${r.skipped} skipped` : ''}`); }catch(err){ toast(err.message); } };
    };
    draw(); }

  /* ---------- a piece: the coordinator reviews; others see it ---------- */
  function piece(id){ const p = P()[id]; if(!p) return '<p class="empty">That piece isn\'t there any more.</p>'; const ty = typeOf2(p.type), sub = String(p.syl).split('|')[1], O = C().objOf(store.get('lhq_obj', {}) || {}, sub, p.tk), K = ty.chk.concat(cf().every);
    const last = (p.rev || []).slice(-1)[0], can2 = coord() && p.st === 'submitted', self = p.self || {o: [], c: {}};
    const rv = RVD[id] = RVD[id] || {o: O.map(() => ''), c: Object.fromEntries(K.map(k => [k.id, self.c[k.id] !== false && !!self.c[k.id]])), stars: 0, ticks: new Set(), fb: ''};
    const okO = rv.o.filter(v => v === 'y').length, okC = K.filter(k => rv.c[k.id]).length;
    return `<a class="crumb" href="#content/reviews">‹ Reviews</a><div class="ph"><div class="tt"><h1>${e(p.tk)} · ${e(ty.name)}</h1><p>${e(p.tutor)} · ${e(sylName(p.syl))} · ${p.st === 'submitted' ? 'submitted ' + nice(C().dayOf((p.sub || []).slice(-1)[0])) : C().ST[p.st]} · due ${nice(p.due)}${(p.tries || 0) > 1 ? ' · try ' + p.tries : ''}</p></div>
      <div class="acts">${p.link ? `<a class="btn sm" href="${e(p.link)}" target="_blank" rel="noopener">Open in Google Drive ↗</a>` : ''}${coord() && p.st !== 'approved' ? `<button class="btn sm" data-codue="${id}">Move the date</button><button class="btn sm" data-corem="${id}">Remind</button><button class="btn sm" data-codel="${id}">Remove</button>` : ''}</div></div>
      ${p.note ? `<div class="card pad"><b>${e(String(p.tutor).split(' ')[0])}'s note</b><p class="note" style="margin:4px 0 0">"${e(p.note)}"</p><p class="note" style="margin:4px 0 0">Ticked ${(self.o || []).filter(Boolean).length} of ${O.length} objectives and ${K.filter(k => self.c[k.id]).length} of ${K.length} checks.</p></div>` : ''}
      ${ty.obj !== false ? `<div class="h2">1 · Objectives · ${e(p.tk)} <em>${okO} of ${O.length} fully</em></div><div class="card">${O.map((o, i) => `<div class="it" style="flex-wrap:wrap"><span class="t" style="min-width:180px"><b style="font-weight:600">${e(o)}</b><small>${e(String(p.tutor).split(' ')[0])}: ${(self.o || [])[i] ? '✓' : '–'}</small></span>${can2 ? `<span class="seg">${[['y', 'Yes'], ['p', 'Part'], ['n', 'No']].map(([k, l]) => `<button type="button" class="${rv.o[i] === k ? 'on' : ''}" data-coo="${id}|${i}|${k}">${l}</button>`).join('')}</span>` : last ? `<span class="tag">${({y: 'Yes', p: 'Part', n: 'No'})[(last.o || [])[i]] || '–'}</span>` : ''}</div>`).join('') || '<p class="empty">No objectives for this topic yet: add them in Settings › Teaching › Topic objectives.</p>'}</div>` : ''}
      <div class="h2">2 · ${e(ty.name)} checklist <em>${okC} of ${K.length}</em></div><div class="card">${K.map(k => `<label class="it" style="cursor:${can2 ? 'pointer' : 'default'}"><input type="checkbox" data-coc="${id}|${k.id}"${rv.c[k.id] ? ' checked' : ''}${can2 ? '' : ' disabled'}> <span class="t"><b style="font-weight:600">${e(k.t)}</b>${k.tick ? `<small>No → ${e(k.tick)}</small>` : ''}</span></label>`).join('')}</div>
      ${can2 ? `<div class="h2">3 · Rating and feedback</div><div class="card pad"><div class="co-st">${[1, 2, 3, 4, 5].map(n => `<button type="button" class="${rv.stars >= n ? 'on' : ''}" data-cos="${id}|${n}">★</button>`).join('')}</div>
        <div class="chips" style="margin:10px 0">${cf().ticks.map(t => `<button type="button" class="chip${rv.ticks.has(t) || K.some(k => k.tick === t && !rv.c[k.id]) ? ' on' : ''}" data-cotk="${id}|${e(t)}">${e(t)}</button>`).join('')}</div>
        <textarea class="in" id="coFb" rows="4" placeholder="What to change, or what's good">${e(rv.fb)}</textarea>
        <div class="r2" style="margin-top:10px"><button class="btn" data-cogo="${id}|0">Needs changes</button><button class="btn n" data-cogo="${id}|1">Approve</button></div></div>`
        : (p.rev || []).length ? `<div class="h2">Reviews</div><div class="card">${p.rev.slice().reverse().map(r => `<div class="it"><span class="t"><b>${r.ok ? 'Approved' : 'Changes needed'} · ${stars(r.stars)}</b><small>${e(r.by)} · ${nice(C().dayOf(r.at))}${(r.ticks || []).length ? ' · ' + r.ticks.map(e).join(', ') : ''}${r.fb ? '<br>"' + e(r.fb) + '"' : ''}</small></span></div>`).join('')}</div>` : ''}`; }
  const RVD = {};

  /* ---------- tutors: My content and writing a piece ---------- */
  let TD = null;
  async function tload(){ try{ TD = await hub.api('content'); }catch(err){ TD = {err: err.message}; } re(); }
  function mine(id){
    if(!TD){ TD = {loading: 1}; tload(); return '<p class="empty">Getting your content…</p>'; } if(TD.loading) return '<p class="empty">Getting your content…</p>'; if(TD.err) return `<p class="empty">${e(TD.err)}</p>`;
    if(id) return writer(id);
    const L = Object.values(TD.p || {}), t = t0(), T = (SET().terms || []).find(x => x[1] <= t && x[2] >= t), k = C().kpis(TD.p, ME().name, T ? T[1] : HD.addDays(t, -90), t, t);
    const grp = (l, F) => { const X = L.filter(F).sort((a, b) => (a.due || '').localeCompare(b.due || '')); return X.length ? `<div class="h2">${l} <em>${X.length}</em></div><div class="card">${X.map(p => `<a class="it" href="#teach/content/${p.id}"><span class="t"><b>${e(p.tk)} · ${e(typeOf2(p.type).name)}</b><small>${e(sylName(p.syl))} · due ${nice(p.due)}</small></span><span class="tag ${p.st === 'changes' || (p.due < t && p.st !== 'approved' && p.st !== 'submitted') ? 'am' : p.st === 'approved' ? 'ok' : ''}">${p.due < t && ['assigned', 'started'].includes(p.st) ? 'Overdue' : C().ST[p.st]}</span></a>`).join('')}</div>` : ''; };
    return `<a class="crumb" href="#teach">‹ Home</a><div class="ph"><div class="tt"><h1>My content</h1><p>${k.onN} of ${k.due} done on time this term · ${k.open} open</p></div></div>
      ${grp('To fix', p => p.st === 'changes')}${grp('To write', p => ['assigned', 'started'].includes(p.st))}${grp('With the coordinator', p => p.st === 'submitted')}${grp('Approved', p => p.st === 'approved')}
      ${!L.length ? '<p class="empty">Nothing assigned to you yet.</p>' : ''}<div class="h2">My content KPIs</div>${kpiCard(k)}<p class="note">Tutors see their own page and ratings. You aren't paid for content; it counts in your KPIs.</p>`; }
  const WD = {};
  function writer(id){ const p = (TD.p || {})[id]; if(!p) return '<p class="empty">That piece isn\'t yours or isn\'t there.</p>'; const ty = typeOf2(p.type), O = (TD.obj || {})[id] || [], K = ty.chk.concat((TD.conf || cf()).every || []), c0 = TD.conf || cf();
    const w = WD[id] = WD[id] || {o: O.map((_, i) => !!((p.self || {}).o || [])[i]), c: Object.assign({}, (p.self || {}).c || {}), link: p.link || '', note: p.note || ''}, last = (p.rev || []).slice(-1)[0], open = ['assigned', 'started', 'changes'].includes(p.st);
    if(p.st === 'assigned') api({action: 'start', id}).catch(() => {});
    return `<a class="crumb" href="#teach/content">‹ My content</a><div class="ph"><div class="tt"><h1>${e(p.tk)} · ${e(ty.name)}</h1><p>${e(sylName(p.syl))} · due ${nice(p.due)} · ${C().ST[p.st]}</p></div><div class="acts">${(c0.tpl || {})[p.type] ? `<a class="btn sm" href="${e(c0.tpl[p.type])}" target="_blank" rel="noopener">Template ↗</a>` : ''}${c0.style ? `<a class="btn sm" href="${e(c0.style)}" target="_blank" rel="noopener">Style guide ↗</a>` : ''}</div></div>
      ${last && !last.ok && p.st === 'changes' ? `<div class="card pad" style="border-left:3px solid var(--am)"><b>Changes needed · ${stars(last.stars)}</b><p class="note" style="margin:4px 0 0">${(last.ticks || []).map(e).join(', ')}${last.fb ? `<br>${e(last.by)}: "${e(last.fb)}"` : ''}</p></div>` : last && last.ok ? `<div class="card pad" style="border-left:3px solid var(--ok)"><b>Approved · ${stars(last.stars)}</b>${last.fb ? `<p class="note" style="margin:4px 0 0">"${e(last.fb)}"</p>` : ''}</div>` : ''}
      ${ty.obj !== false ? `<div class="h2">Objectives in this resource <em>${w.o.filter(Boolean).length} of ${O.length}</em></div><div class="card">${O.map((o, i) => `<label class="it" style="cursor:pointer"><input type="checkbox" data-cwo="${id}|${i}"${w.o[i] ? ' checked' : ''}${open ? '' : ' disabled'}> <span class="t"><b style="font-weight:600">${e(o)}</b></span></label>`).join('') || '<p class="empty">No objectives listed for this topic: say what it covers in the note.</p>'}</div>` : ''}
      <div class="h2">Check before you submit <em>${K.filter(k => w.c[k.id]).length} of ${K.length}</em></div><div class="card">${K.map(k => `<label class="it" style="cursor:pointer"><input type="checkbox" data-cwc="${id}|${k.id}"${w.c[k.id] ? ' checked' : ''}${open ? '' : ' disabled'}> <span class="t"><b style="font-weight:600">${e(k.t)}</b></span></label>`).join('')}</div>
      ${open ? `<label class="f"><span>Google Drive link</span><input class="in" id="cwL" value="${e(w.link)}" placeholder="https://drive.google.com/…"></label><label class="f"><span>Note for the reviewer (optional)</span><textarea class="in" id="cwN" rows="3">${e(w.note)}</textarea></label>
        <button class="btn n full" data-cwgo="${id}">${p.st === 'changes' ? 'Resubmit for review' : 'Submit for review'}</button><p class="note">For a guide, SRA or ARS each objective is ticked or explained in the note. The coordinator sees every tick and the note.</p>` : ''}`; }

  /* ---------- Settings › Content ---------- */
  function settingsPage(){ if(!isDir() && !can('content')) return '<p class="empty">Director and Content Coordinator only.</p>'; const c = cf();
    const sw = (k, v, t, s) => `<div class="it"><span class="t"><b>${t}</b><small>${s}</small></span><button class="lp-sw${v ? ' on' : ''}" data-csw="${k}" role="switch" aria-checked="${!!v}" aria-label="${t}"></button></div>`;
    const num = (k, v, t, s, u) => `<div class="it"><span class="t"><b>${t}</b><small>${s}</small></span><input class="in" style="width:70px;text-align:right" inputmode="numeric" data-cnum="${k}" value="${v}"> ${u || ''}</div>`;
    return `<h2 class="sec-h">Content</h2><p class="sec-p">Director and Content Coordinator</p>
      <div class="card">${sw('board', c.board, 'Tutors see the all-tutors board', 'Off: each tutor sees only their own page')}${sw('dirView', c.dirView, 'Director sees reviews and the team\'s activity', 'View only · the coordinator does the reviewing')}
        ${num('review', c.review, 'Review within', 'after this it shows in Needs attention', 'days')}${num('remind', c.remind, 'Remind the writer', 'before the due date', 'days')}</div>
      <div class="h2">Content KPI targets</div><div class="card">${num('tg.ont', c.tg.ont, 'On time', 'submitted by the due date', '%')}${num('tg.qua', c.tg.qua, 'Quality', 'average rating out of 5', '')}${num('tg.first', c.tg.first, 'Approved first time', 'no changes needed', '%')}${num('tg.fix', c.tg.fix, 'Fix speed', 'feedback to resubmission', 'days')}</div>
      <div class="h2">What needs work <em>the tick-boxes</em></div><div class="card pad"><textarea class="in" id="cTicks" rows="4">${e(c.ticks.join('\n'))}</textarea><p class="note" style="margin:6px 0 0">One per line.</p></div>
      <div class="h2">Templates <em>a Drive link per content type</em></div><div class="card">${c.types.map(t => `<div class="it"><span class="t"><b>${e(t.name)}</b></span><input class="in" style="flex:2" data-ctpl="${t.id}" value="${e(c.tpl[t.id] || '')}" placeholder="https://"></div>`).join('')}<div class="it"><span class="t"><b>Style guide</b></span><input class="in" style="flex:2" id="cStyle" value="${e(c.style)}" placeholder="https://"></div></div>
      <div class="h2">Content types and checklists <em>${c.types.length}</em></div><div class="card">${c.types.map(t => `<button class="it" data-cty="${t.id}"><span class="t"><b>${e(t.name)} · ${e(t.code || '')}</b><small>made for each ${t.each}${t.with ? ' · goes with ' + e(typeOf2(t.with).name) : ''} · ${t.chk.length} checks${t.obj === false ? '' : ' · objectives ticked'}${t.counts === false ? ' · not counted' : ''}</small></span></button>`).join('')}
        <button class="it" data-cty="every"><span class="t"><b>Every type</b><small>${c.every.length} checks on every piece</small></span></button><button class="it" data-cty="new"><span class="t"><b style="color:var(--accent)">+ Add a content type</b><small>e.g. Solved past paper, Topical exam</small></span></button></div>
      <button class="btn n" id="cSave">Save</button>`; }
  const saveC = patch => { saveSettings({content: Object.assign({}, SET().content || {}, patch)}); };
  function openType(id){ const c = cf(), isE = id === 'every', isN = id === 'new', t0x = isE ? {name: 'Every type', chk: c.every} : isN ? {id: 't' + Date.now().toString(36), name: '', code: '', each: 'topic', levels: [], with: '', obj: true, counts: true, chk: []} : JSON.parse(JSON.stringify(c.types.find(x => x.id === id)));
    const LV = Object.keys(window.TOPICS || {}), ck = t0x.chk.map(x => Object.assign({}, x));
    const draw = () => { openSheet(`<div class="hx"><h3>${isE ? 'Every type' : isN ? 'Add a content type' : e(t0x.name)}</h3><button class="ib" data-close>✕</button></div>
      ${isE ? '' : `<div class="r2"><label class="f"><span>Name</span><input class="in" id="ctN" value="${e(t0x.name)}"></label><label class="f"><span>Short code</span><input class="in" id="ctC" value="${e(t0x.code || '')}"></label></div>
        <label class="f"><span>Made for each</span><select class="in" id="ctE">${[['topic', 'Topic'], ['chapter', 'Chapter'], ['paper', 'Exam paper'], ['once', 'Once per syllabus']].map(([k, l]) => `<option value="${k}"${t0x.each === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="f"><span>Goes with</span><select class="in" id="ctW"><option value="">Nothing</option>${c.types.filter(x => x.id !== t0x.id).map(x => `<option value="${x.id}"${t0x.with === x.id ? ' selected' : ''}>${e(x.name)}</option>`).join('')}</select></label>
        <div class="f"><span>Classes it applies to <small>(none ticked: all)</small></span></div><div class="chips">${LV.map(l => `<button type="button" class="chip${(t0x.levels || []).includes(l) ? ' on' : ''}" data-ctl="${e(l)}">${e(l)}</button>`).join('')}</div>
        <div class="card"><label class="it" style="cursor:pointer"><input type="checkbox" id="ctO"${t0x.obj !== false ? ' checked' : ''}> <span class="t"><b>The tutor ticks objectives</b></span></label><label class="it" style="cursor:pointer"><input type="checkbox" id="ctK"${t0x.counts !== false ? ' checked' : ''}> <span class="t"><b>Counts on the map and in KPIs</b></span></label></div>`}
      <div class="f"><span>Checklist · ${ck.length}</span></div><div class="card">${ck.map((x, i) => `<div class="it"><input class="in" data-ckt="${i}" value="${e(x.t)}" style="flex:2"><select class="in" data-ckk="${i}" style="flex:1"><option value="">No tick</option>${c.ticks.map(tk => `<option${x.tick === tk ? ' selected' : ''}>${e(tk)}</option>`).join('')}</select><button type="button" class="ib" data-ckx="${i}">✕</button></div>`).join('')}<button type="button" class="it" data-ckadd><span class="t"><b style="color:var(--accent)">+ Add an item</b></span></button></div>
      <p class="note">An item linked to a tick fills that tick when it's marked No, so the review is quicker.</p><div class="r2">${!isE && !isN ? '<button class="btn" id="ctDel">Remove type</button>' : '<span></span>'}<button class="btn n" id="ctGo">Save</button></div>`);
      const sh = document.getElementById('sheet'), rd = () => { sh.querySelectorAll('[data-ckt]').forEach(i => { ck[+i.dataset.ckt].t = i.value; }); sh.querySelectorAll('[data-ckk]').forEach(i => { ck[+i.dataset.ckk].tick = i.value; });
        if(!isE){ t0x.name = sh.querySelector('#ctN').value; t0x.code = sh.querySelector('#ctC').value; t0x.each = sh.querySelector('#ctE').value; t0x.with = sh.querySelector('#ctW').value; t0x.obj = sh.querySelector('#ctO').checked; t0x.counts = sh.querySelector('#ctK').checked; } };
      sh.querySelectorAll('[data-ctl]').forEach(b => b.onclick = () => { rd(); const L = t0x.levels = t0x.levels || [], v = b.dataset.ctl; L.includes(v) ? L.splice(L.indexOf(v), 1) : L.push(v); draw(); });
      sh.querySelectorAll('[data-ckx]').forEach(b => b.onclick = () => { rd(); ck.splice(+b.dataset.ckx, 1); draw(); });
      sh.querySelector('[data-ckadd]').onclick = () => { rd(); ck.push({id: 'k' + Date.now().toString(36), t: '', tick: ''}); draw(); };
      const del = sh.querySelector('#ctDel'); if(del) del.onclick = () => { if(!confirm('Remove this content type? Pieces already made keep their type.')) return; saveC({types: c.types.filter(x => x.id !== id)}); closeSheet(); re(); };
      sh.querySelector('#ctGo').onclick = () => { rd(); const items = ck.filter(x => x.t.trim()); if(isE){ saveC({every: items}); } else { if(!t0x.name.trim()) return toast('Name it'); t0x.chk = items; saveC({types: isN ? c.types.concat([t0x]) : c.types.map(x => x.id === id ? t0x : x)}); } closeSheet(); re(); };
    };
    draw(); }

  /* ---------- clicks ---------- */
  document.addEventListener('click', async ev => { const t = ev.target.closest('[data-coas],[data-comv],[data-corv],[data-cotp],[data-coo],[data-cos],[data-cotk],[data-cogo],[data-codue],[data-corem],[data-codel],[data-cwgo],[data-csw],[data-cty],#cSave'); if(!t) return; const x = t.dataset;
    if(x.coas != null) return coord() ? openAssign(x.coas) : null;
    if(x.comv){ MV = x.comv; return re(); } if(x.corv){ RV = x.corv; return re(); } if(x.cotp){ TP = x.cotp; return re(); }
    const fb = document.getElementById('coFb'); if(fb){ const id0 = (x.coo || x.cos || x.cotk || x.cogo || '').split('|')[0]; if(RVD[id0]) RVD[id0].fb = fb.value; }
    if(x.coo){ const [id, i, v] = x.coo.split('|'); RVD[id].o[+i] = v; return re(); }
    if(x.cos){ const [id, n] = x.cos.split('|'); RVD[id].stars = +n; return re(); }
    if(x.cotk){ const [id, v] = x.cotk.split('|'), S = RVD[id].ticks; S.has(v) ? S.delete(v) : S.add(v); return re(); }
    if(x.cogo){ const [id, ok] = x.cogo.split('|'), r = RVD[id], K = typeOf2(P()[id].type).chk.concat(cf().every), ticks = new Set(r.ticks); K.forEach(k => { if(k.tick && !r.c[k.id]) ticks.add(k.tick); });
      try{ await api({action: 'review', id, o: r.o, c: r.c, stars: r.stars, ticks: [...ticks], fb: r.fb, ok: ok === '1'}); delete RVD[id]; toast(ok === '1' ? 'Approved' : 'Sent back with your feedback'); location.hash = '#content/reviews'; }catch(err){ toast(err.message); } return; }
    if(x.codue){ const d = prompt('New due date (YYYY-MM-DD)', P()[x.codue].due); if(!d) return; try{ await api({action: 'due', id: x.codue, due: d}); re(); toast('Moved'); }catch(err){ toast(err.message); } return; }
    if(x.corem){ try{ const r = await api({action: 'remind', id: x.corem}); toast(r.told ? 'Reminded' : 'They have no phone notifications on'); }catch(err){ toast(err.message); } return; }
    if(x.codel){ if(!confirm('Remove this piece?')) return; try{ await api({action: 'remove', id: x.codel}); location.hash = '#content'; }catch(err){ toast(err.message); } return; }
    if(x.cwgo){ const id = x.cwgo, w = WD[id]; w.link = (document.getElementById('cwL') || {}).value || ''; w.note = (document.getElementById('cwN') || {}).value || '';
      try{ await api({action: 'submit', id, link: w.link, note: w.note, self: {o: w.o, c: w.c}}); delete WD[id]; toast('Submitted · the coordinator will review it'); location.hash = '#teach/content'; }catch(err){ toast(err.message); } return; }
    if(x.csw){ const c = cf(); saveC({[x.csw]: !c[x.csw]}); return re(); }
    if(x.cty) return openType(x.cty);
    if(t.id === 'cSave'){ const c = cf(), tg = Object.assign({}, c.tg), o = {}; document.querySelectorAll('[data-cnum]').forEach(i => { const k = i.dataset.cnum; if(k.startsWith('tg.')) tg[k.slice(3)] = +i.value || 0; else o[k] = +i.value || 0; });
      const tpl = {}; document.querySelectorAll('[data-ctpl]').forEach(i => { if(i.value.trim()) tpl[i.dataset.ctpl] = i.value.trim(); });
      saveC(Object.assign(o, {tg, tpl, style: (document.getElementById('cStyle') || {}).value || '', ticks: document.getElementById('cTicks').value.split('\n').map(s => s.trim()).filter(Boolean)})); return re(); } });
  document.addEventListener('change', ev => { const t = ev.target, x = t.dataset || {};
    if(x.coc){ const [id, k] = x.coc.split('|'); if(RVD[id]){ const fb = document.getElementById('coFb'); if(fb) RVD[id].fb = fb.value; RVD[id].c[k] = t.checked; re(); } }
    if(x.cwo){ const [id, i] = x.cwo.split('|'); WD[id].o[+i] = t.checked; } if(x.cwc){ const [id, k] = x.cwc.split('|'); WD[id].c[k] = t.checked; } });
  window.addEventListener('hashchange', () => { if(/^#teach\/content$/.test(location.hash)) TD = null; });

  const need = () => { if(window.TOPICS) return false; if(!need.p) need.p = (typeof loadScript === 'function' ? loadScript('topics.js') : Promise.resolve()).then(re).catch(() => {}); return true; };
  function route(a, b){ if(need()) return '<p class="empty">Loading the syllabuses…</p>'; if(a === 'reviews') return reviews(); if(a === 'tutors') return tutorsPage(); if(a === 'tutor') return tutorPage(b); if(a === 'piece') return piece(b); return home(); }
  /* the tutor's Home row */
  const tutorRow = () => `<a class="it" href="#teach/content"><span class="t"><b>My content</b><small>Guides, SRAs and more to write · reviews</small></span><span class="chev">›</span></a>`;
  return {route, mine, settingsPage, tutorRow, kpiCard};
})();

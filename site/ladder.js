/* LHQ Hub › progress for students (Mockup 66, approved 18 Dec 2026). One switch: Settings › Features › Progress ladder.
   The 5 ladder colours everywhere (Gaps → Weak → Developing → Strong → Secure), a letter in each square so colour is never the
   only clue; a review square takes the AVERAGE of its ARS % and SRA %, then the band. Subject rings (the share of taught topics
   that are Secure: it only fills), badges from things the student controls, three streaks (no freezes), the Secure moment
   (full screen, once, with a sound if sounds are on) and drawn empty states on student and parent pages.
   Students only: parents never see review results (the server strips them unless the Director allows it). */
(function(G){
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const L = [{n: 'Gaps', c: '#d9534f', f: '#fff', l: 'G'}, {n: 'Weak', c: '#c98a0b', f: '#fff', l: 'W'}, {n: 'Developing', c: '#3b82c4', f: '#fff', l: 'D'},
    {n: 'Strong', c: '#1f9d74', f: '#fff', l: 'S'}, {n: 'Secure', c: '#F4B223', f: '#073763', l: '✓'}];
  const RANGE = ['under 40%', '40–59%', '60–79%', '80% or more', 'passed the last review'];
  const on = () => { try{ return !!G.GATE && G.GATE.on('ladder', G.HD && G.HD.me ? G.HD.me() : null); }catch(e){ return false; } };
  /* a % → a step (0 Gaps … 3 Strong); Secure (4) only comes from passing the last review */
  const step = p => p == null ? null : p >= 80 ? 3 : p >= 60 ? 2 : p >= 40 ? 1 : 0;
  const avg = (a, s) => { const V = [a, s].filter(v => v != null && v >= 0); return V.length ? Math.round(V.reduce((x, y) => x + y, 0) / V.length) : null; };
  const chip = i => `<span class="ld-chip" style="background:${L[i].c};color:${L[i].f}">${L[i].n}</span>`;
  const bar = i => `<span class="ld-bar" role="img" aria-label="${i == null ? 'Not marked yet' : L[i].n}">${L.map((x, j) => `<i style="${i != null && j <= i ? 'background:' + L[i].c : ''}"></i>`).join('')}</span>`;
  const sq = (i, attrs, title) => `<span class="ld-sq" style="background:${L[i].c};color:${L[i].f}"${attrs ? ' ' + attrs : ''}${title ? ` title="${esc(title)}"` : ''}>${L[i].l}</span>`;
  const legend = () => `<div class="ld-leg">${L.map((x, i) => `<span><span class="ld-sq sm" style="background:${x.c};color:${x.f}">${x.l}</span>${x.n}</span>`).join('')}</div>`;
  function ring(p, s){ s = s || 64; const r = 26, c = 2 * Math.PI * r, v = Math.max(0, Math.min(100, p || 0));
    return `<svg width="${s}" height="${s}" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="${r}" fill="none" stroke="var(--line)" stroke-width="7"/>${v > 0 ? `<circle cx="32" cy="32" r="${r}" fill="none" stroke="#F4B223" stroke-width="7" stroke-linecap="round" stroke-dasharray="${(c * v / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 32 32)"/>` : ''}<text x="32" y="37" text-anchor="middle" font-size="15" font-weight="800" fill="currentColor">${Math.round(v)}%</text></svg>`; }
  /* line icons in the Hub's style (24 grid, 2px stroke, round ends) */
  const IC = {star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z"/>', medal: '<circle cx="12" cy="14" r="5"/><path d="M8.5 9.5L6 3h4l2 4 2-4h4l-2.5 6.5"/><path d="M12 12v4"/>',
    layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>', calok: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M8 3v4M16 3v4M3.5 10h17M9 15l2 2 4-4"/>',
    shield: '<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    flame: '<path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.4 1.2-3.8 2.4-5 .2 1.6 1 2.6 2.1 3 0-3-.5-5.5.5-8z"/>', book: '<path d="M4 5.5A2 2 0 0 1 6 4h5v15H6a2 2 0 0 0-2 2z"/><path d="M20 5.5A2 2 0 0 0 18 4h-5v15h5a2 2 0 0 1 2 2z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', growth: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>', target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".6"/>',
    box: '<path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/>', wallet: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M16 14.5h2"/>'};
  const ic = (k, s, st) => `<svg viewBox="0 0 24 24" width="${s || 20}" height="${s || 20}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none;${st || ''}">${IC[k] || ''}</svg>`;
  /* drawn empty states (student and parent pages only) */
  const EMPTY = {today: ['sun', '#F4B223', 'No reviews today', 'Enjoy the break.'], secure: ['layers', '#3b82c4', 'No topics Secure yet', 'Your first one comes after its last review.'],
    badges: ['star', '#F4B223', 'No badges yet', 'Your first comes with your first Secure topic, or 5 reviews on their day.'], pay: ['wallet', '#1f9d74', 'Nothing to pay', 'Invoices and receipts show here.'],
    home: ['box', '#3b82c4', 'Nothing to do at home', 'Reviews to do at home show here.'], ses: ['clock', '#3b82c4', 'No sessions today', 'Your timetable is in the Calendar.']};
  const empty = (k, t, l) => { const e = EMPTY[k] || EMPTY.today; return `<div class="ld-empty"><span style="color:${e[1]}">${ic(e[0], 44)}</span><p><b>${esc(t || e[2])}</b><br>${esc(l == null ? e[3] : l)}</p></div>`; };

  /* a topic's step from the progress payload: Secure, or the average of its latest ARS and SRA */
  const topicStep = t => !t ? null : t.st === 'secure' ? 4 : step(avg(t.lA, t.lS));
  /* rings: per subject, Secure topics out of the taught ones (never goes backwards: only Secure counts) */
  function rings(subs){ const R = (subs || []).filter(s => s && s.topics && s.topics.length);
    if(!R.length) return ''; return `<div class="ld-rings">${R.map(s => { const n = s.topics.filter(t => t.st === 'secure').length, of = s.topics.length, p = of ? n / of * 100 : 0;
      return `<a href="#me/subject/${encodeURIComponent(s.k)}">${ring(p)}<b>${esc(s.sub)}</b><small>${n} of ${of} taught</small></a>`; }).join('')}</div>`; }
  /* the topic ladder for one subject (frame 1) */
  function topicRows(s){ if(!s) return ''; const T = (s.topics || []).slice().sort((a, b) => (topicStep(b) == null ? -1 : topicStep(b)) - (topicStep(a) == null ? -1 : topicStep(a)) || String(a.tk).localeCompare(String(b.tk)));
    const line = t => t.st === 'secure' ? 'Secure' + (t.sd ? ' · ' + dl(t.sd) : '') : t.st === 'needs' ? 'Needs work · extra review' : t.st === 'extra' ? 'Extra review' : t.st === 'new' || (t.lA == null && t.lS == null) ? 'Learning Day done · no marks yet' : `Review ${t.rv} of ${t.of} · ${L[topicStep(t)].n}`;
    return `<div class="card">${T.map(t => `<button type="button" class="it" data-pgtk="${esc(s.k)}" data-pgt="${esc(t.tk)}"><span class="t"><b>${esc(t.tk)}</b><small>${esc(line(t))}</small></span>${bar(topicStep(t))}<span class="chev">›</span></button>`).join('') || '<p class="empty">No topics taught yet.</p>'}
      ${(s.notStarted || []).length ? `<div class="it" style="cursor:default"><span class="t"><b style="font-weight:700">Not taught yet · ${s.notStarted.length}</b><small style="white-space:normal">${esc(s.notStarted.slice(0, 12).join(' · '))}${s.notStarted.length > 12 ? ' · …' : ''}</small></span>${bar(null)}</div>` : ''}</div>${legend()}`; }

  /* the topic path (Mockup 67 E, asked for 19 Dec): each chapter of the syllabus a stop on the path, in the order of the
     approved workplan when there is one. A taught stop shows its ladder step (Secure gets the shield); a stop not taught
     yet is locked. Tap a stop: taught → its ARS and SRA, the next review and how it went against the plan; not taught →
     when it's planned and how many sessions. The plan's weeks run from the day the plan was approved. */
  const nk = v => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const addD = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const dayDiff = (a, b) => Math.round((new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / 864e5);
  function stops(s, t){ const wp = s.wp, out = [], seen = new Set(), T = s.topics || [];
    const plan = {}; if(wp && G.GSF){ G.GSF.weeks(wp.rows, wp.n).forEach(w => w.items.forEach(it => { const k = nk(it.t); if(!plan[k]) plan[k] = {w: w.w, from: addD(wp.start, (w.w - 1) * 7), n: (wp.rows.find(r => nk(r.t) === k) || {}).n || it.n, kind: it.k}; })); }
    const push = name => { const k = nk(name); if(!k || seen.has(k)) return; seen.add(k); const mine = T.filter(x => nk(x.chap || x.tk) === k);
      const marks = mine.filter(x => x.lA != null || x.lS != null), sec = mine.length && mine.every(x => x.st === 'secure'), v = marks.length ? Math.round(marks.reduce((a, x) => a + avg(x.lA, x.lS), 0) / marks.length) : null;
      const ld = mine.map(x => x.ld).filter(Boolean).sort()[0], nx = mine.map(x => x.nx).filter(Boolean).sort()[0];
      out.push({name, mine, taught: mine.length > 0, step: !mine.length ? null : sec ? 4 : step(v), v, ld, nx, plan: plan[k] || null}); };
    (wp ? wp.rows.map(r => r.t) : []).forEach(push); (s.order || []).forEach(push); T.filter(x => x.own || !x.chap).forEach(x => push(x.chap || x.tk));
    return out; }
  const ended = (pl, t) => pl && addD(pl.from, 6) < t, thisWk = (pl, t) => pl && pl.from <= t && !ended(pl, t);
  function pathSummary(L, t, s){ if(!s.wp) return 'No workplan yet: the order follows the syllabus.'; const due = L.filter(x => ended(x.plan, t)), behind = due.filter(x => !x.taught);
    return behind.length ? `<b style="color:var(--rd,#d9534f)">${behind.length} topic${behind.length === 1 ? '' : 's'} behind the plan</b> · ${due.length - behind.length} of ${due.length} planned so far taught` : due.length ? `<b style="color:#1f9d74">On track</b> · ${due.length} of ${due.length} planned so far taught` : `<b style="color:#1f9d74">On track</b> · the plan started ${dl(s.wp.start)}`; }
  function path(s, t){ if(!s) return ''; t = t || new Date().toISOString().slice(0, 10); const L = stops(s, t); if(!L.length) return '<div class="card"><p class="empty">No topics yet.</p></div>';
    const W = 340, xs = [70, 170, 270, 170], gap = 96, H = L.length * gap + 30, P = L.map((x, i) => [xs[i % 4], 44 + i * gap]);
    let d = `M${P[0][0]} ${P[0][1]}`; for(let i = 1; i < P.length; i++) d += ` C${P[i - 1][0]} ${P[i - 1][1] + 52} ${P[i][0]} ${P[i][1] - 52} ${P[i][0]} ${P[i][1]}`;
    const node = (x, i) => { const [cx, cy] = P[i], k = x.step, right = cx < 200, tx = right ? cx + 34 : cx - 34, anc = right ? 'start' : 'end', room = Math.floor((right ? W - tx - 4 : tx - 4) / 7.4), lab = esc(x.name.length > room ? x.name.slice(0, room - 1).trimEnd() + '…' : x.name);
      const sub = x.taught ? (k == null ? 'Learning Day done' : k === 4 ? 'Secure' : LL[k].n) : x.plan ? (ended(x.plan, t) ? 'Behind plan' : thisWk(x.plan, t) ? 'This week' : 'Week ' + x.plan.w + ' · ' + dl(x.plan.from)) : 'Not taught yet';
      const circ = !x.taught ? `<circle cx="${cx}" cy="${cy}" r="24" fill="var(--surface)" stroke="${ended(x.plan, t) ? '#d9534f' : thisWk(x.plan, t) ? '#3b82c4' : 'var(--muted)'}" stroke-width="2" stroke-dasharray="4 4"/><g transform="translate(${cx - 9} ${cy - 10}) scale(.75)" stroke="var(--muted)" fill="none" stroke-width="2.4" stroke-linecap="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></g>`
        : k === 4 ? `<circle cx="${cx}" cy="${cy}" r="25" fill="#F4B223"/><g transform="translate(${cx - 12} ${cy - 12})" stroke="#073763" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${IC.shield}</g>`
        : k == null ? `<circle cx="${cx}" cy="${cy}" r="24" fill="var(--surface)" stroke="#3b82c4" stroke-width="3"/><text x="${cx}" y="${cy + 5}" text-anchor="middle" font-size="13" font-weight="800" fill="#3b82c4">LD</text>`
        : `<circle cx="${cx}" cy="${cy}" r="24" fill="${LL[k].c}"/><text x="${cx}" y="${cy + 5}" text-anchor="middle" font-size="15" font-weight="800" fill="${LL[k].f}">${LL[k].l}</text>`;
      return `<g class="ld-stop" role="button" tabindex="0" data-pstop="${i}" aria-label="${esc(x.name)} · ${esc(sub)}">${circ}<text x="${tx}" y="${cy - 2}" text-anchor="${anc}" class="ld-pl">${lab}</text><text x="${tx}" y="${cy + 14}" text-anchor="${anc}" class="ld-ps"${!x.taught && ended(x.plan, t) ? ' style="fill:#d9534f"' : ''}>${esc(sub)}</text></g>`; };
    const LL = L5;
    PATH = {s, L, t};
    return `<p class="note" style="margin:0 0 8px">${pathSummary(L, t, s)}</p><div class="card pad ld-path"><svg viewBox="0 0 ${W} ${H}" role="group" aria-label="${esc(s.sub)} topic path"><path d="${d}" fill="none" stroke="var(--line)" stroke-width="5" stroke-dasharray="1 11" stroke-linecap="round"/>${L.map(node).join('')}</svg></div>${legend()}`; }
  let PATH = null;
  function stopSheet(i){ if(!PATH) return ''; const x = PATH.L[+i], t = PATH.t; if(!x) return '';
    const pl = x.plan, planTxt = pl ? `Week ${pl.w} of the workplan · from ${dl(pl.from)} · ${pl.n} session${pl.n === 1 ? '' : 's'}${pl.kind && G.GSF ? ' · ' + G.GSF.KIND[pl.kind] : ''}` : '';
    let h = `<div class="hx"><div><h3>${esc(x.name)}</h3><p class="note" style="margin:2px 0 0">${x.taught ? (x.step === 4 ? 'Secure' : x.step == null ? 'Learning Day done' : LL5n(x.step)) : 'Not taught yet'}</p></div><button class="ib" data-close aria-label="Close">✕</button></div><div class="card">`;
    if(x.taught){ h += x.mine.map(m => `<div class="it" style="cursor:default"><span class="t"><b style="white-space:normal">${esc(m.tk)}</b><small>${m.st === 'secure' ? 'Secure' + (m.sd ? ' · ' + dl(m.sd) : '') : m.lA == null && m.lS == null ? 'No marks yet' : `Review ${m.rv} of ${m.of}`} ${m.lA != null ? ' · ARS ' + m.lA + '%' : ''}${m.lS != null ? ' · SRA ' + m.lS + '%' : ''}</small></span>${topicStep(m) != null ? chip(topicStep(m)) : ''}</div>`).join('');
      if(x.ld) h += `<div class="it" style="cursor:default"><span class="t"><b>Learning Day</b><small>${dl(x.ld)}</small></span></div>`;
      if(x.nx && x.step !== 4) h += `<div class="it" style="cursor:default"><span class="t"><b>Next review</b><small>${dl(x.nx)}${x.nx < t ? ' · late' : x.nx === t ? ' · today' : ''}</small></span></div>`;
      if(pl){ const late = x.ld ? dayDiff(addD(pl.from, 6), x.ld) : null; h += `<div class="it" style="cursor:default"><span class="t"><b>Against the plan</b><small>${planTxt}</small></span><b style="color:${late != null && late > 0 ? '#d9534f' : '#1f9d74'}">${late == null ? '' : late > 0 ? late + ' day' + (late === 1 ? '' : 's') + ' late' : x.ld < pl.from ? 'Early' : 'On time'}</b></div>`; }
      else h += `<div class="it" style="cursor:default"><span class="t"><b>Against the plan</b><small>Not in a workplan</small></span></div>`; }
    else h += pl ? `<div class="it" style="cursor:default"><span class="t"><b>When it’s planned</b><small>${planTxt}</small></span>${ended(pl, t) ? `<b style="color:#d9534f">Behind by ${dayDiff(addD(pl.from, 6), t)} day${dayDiff(addD(pl.from, 6), t) === 1 ? '' : 's'}</b>` : thisWk(pl, t) ? '<b style="color:#3b82c4">This week</b>' : ''}</div>`
      : `<div class="it" style="cursor:default"><span class="t"><b>When it’s planned</b><small>Not in a workplan yet. Your tutor plans it.</small></span></div>`;
    return h + '</div>'; }
  const L5 = L, LL5n = k => L[k].n;
  /* Path or List on a subject page: the student picks; remembered on this device */
  const view = () => { try{ return localStorage.getItem('lhq_ldview') || 'path'; }catch(e){ return 'path'; } };
  const viewPills = () => `<div class="chips" style="margin:0 0 10px">${[['path', 'Path'], ['list', 'List']].map(([k, l]) => `<button type="button" class="chip${view() === k ? ' on' : ''}" data-pview="${k}">${l}</button>`).join('')}</div>`;
  const subjectView = (s, t) => viewPills() + (view() === 'list' ? topicRows(s) : path(s, t));
  if(typeof document !== 'undefined') document.addEventListener('click', ev => { const b = ev.target.closest && ev.target.closest('[data-pview]'); if(!b) return; try{ localStorage.setItem('lhq_ldview', b.dataset.pview); }catch(e){} if(window.render) render(); });
  if(typeof document !== 'undefined'){ document.addEventListener('click', ev => { const g = ev.target.closest && ev.target.closest('[data-pstop]'); if(g && window.openSheet) openSheet(stopSheet(g.dataset.pstop)); });
    document.addEventListener('keydown', ev => { const g = ev.key === 'Enter' && ev.target.closest && ev.target.closest('[data-pstop]'); if(g && window.openSheet){ ev.preventDefault(); openSheet(stopSheet(g.dataset.pstop)); } }); }
  /* badges (frame 3): from things the student controls, never from comparing with others */
  const BADGES = [
    {k: 'sec1', ic: 'star', n: 'First Secure', bg: '#F4B223', fg: '#073763', need: 1, of: x => x.sec, unit: 'Secure topic'},
    {k: 'sec5', ic: 'star', n: '5 Secure topics', bg: '#F4B223', fg: '#073763', need: 5, of: x => x.sec, unit: 'Secure topics'},
    {k: 'sec10', ic: 'medal', n: '10 Secure topics', bg: '#F4B223', fg: '#073763', need: 10, of: x => x.sec, unit: 'Secure topics'},
    {k: 'sec25', ic: 'medal', n: '25 Secure topics', bg: '#073763', fg: '#F4B223', need: 25, of: x => x.sec, unit: 'Secure topics'},
    {k: 'subj', ic: 'layers', n: 'Subject Secure', bg: '#1f9d74', fg: '#fff', need: 1, of: x => x.subj, unit: 'subject with every taught topic Secure (5 or more)'},
    {k: 'every', ic: 'target', n: 'Secure in every subject', bg: '#1f9d74', fg: '#fff', need: 1, of: x => x.every, unit: 'Secure topic in each of 2 or more subjects'},
    {k: 'day10', ic: 'flame', n: '10 on their day', bg: '#d9534f', fg: '#fff', need: 10, of: x => x.day, unit: 'reviews on their day in a row'},
    {k: 'day25', ic: 'flame', n: '25 on their day', bg: '#d9534f', fg: '#fff', need: 25, of: x => x.day, unit: 'reviews on their day in a row'},
    {k: 'ars10', ic: 'book', n: 'ARS with every SRA', bg: '#3b82c4', fg: '#fff', need: 10, of: x => x.ars, unit: 'reviews in a row with the ARS'},
    {k: 'ars30', ic: 'book', n: 'ARS with 30 SRAs', bg: '#3b82c4', fg: '#fff', need: 30, of: x => x.ars, unit: 'reviews in a row with the ARS'},
    {k: 'time10', ic: 'calok', n: '10 sessions on time', bg: '#073763', fg: '#fff', need: 10, of: x => x.time, unit: 'sessions on time in a row'},
    {k: 'time30', ic: 'calok', n: '30 sessions on time', bg: '#073763', fg: '#fff', need: 30, of: x => x.time, unit: 'sessions on time in a row'}];
  function facts(k){ const S = (k && k.prog && k.prog.subs) || [], T = S.flatMap(s => s.topics || []), st = (k && k.streak) || {};
    return {sec: T.filter(t => t.st === 'secure').length, subj: S.filter(s => { const X = (s.topics || []).filter(t => !t.own); return X.length >= 5 && X.every(t => t.st === 'secure'); }).length,
      every: S.length >= 2 && S.every(s => (s.topics || []).some(t => t.st === 'secure')) ? 1 : 0, day: st.best || 0, ars: (st.ars || {}).best || 0, time: (st.time || {}).best || 0}; }
  const badges = k => { const F = facts(k); return BADGES.map(b => { const v = b.of(F); return Object.assign({}, b, {v, got: v >= b.need}); }); };
  function badgesPage(k, back){ const B = badges(k), got = B.filter(b => b.got);
    return `${back || ''}<div class="ph"><div class="tt"><h1>Badges</h1><p>${got.length} of ${B.length} · only you see these</p></div></div>
      ${got.length ? '' : `<div class="card">${empty('badges')}</div>`}<div class="ld-bdg">${B.map(b => `<div class="${b.got ? '' : 'off'}"><span class="c" style="background:${b.bg};color:${b.fg}">${ic(b.ic, 24)}</span><b>${esc(b.n)}</b><small>${b.got ? 'Earned' : `${Math.min(b.v, b.need)} of ${b.need}`}</small></div>`).join('')}</div>
      <p class="note">Badges come from what you do: Secure topics, reviews on their day, the ARS with every SRA, sessions on time. Never from comparing with anyone else.</p>`; }
  /* streaks (frame 4): three, no freezes; weekends, holidays and excused days pause them */
  function streaksPage(k, back){ const st = (k && k.streak) || {}, A = st.ars || {}, Tm = st.time || {};
    const S = [['flame', st.run || 0, 'Reviews on their day', '#d9534f', st.best || 0], ['book', A.run || 0, 'ARS with every SRA', '#3b82c4', A.best || 0], ['clock', Tm.run || 0, 'Sessions on time', '#1f9d74', Tm.best || 0]];
    return `${back || ''}<div class="ph"><div class="tt"><h1>Streaks</h1><p>Weekends and holidays pause them</p></div></div>
      <div class="ld-stk">${S.map(([i, n, l, c]) => `<div><span style="color:${c}">${ic(i, 22)}</span><b>${n}</b><small>${l}</small></div>`).join('')}</div>
      <div class="card">${S.map(([i, n, l, c, b]) => `<div class="it"><span class="t"><b>${l}</b><small>Best ${b}${n && n >= b ? ' · this is your best' : ''}</small></span></div>`).join('')}</div>
      <p class="note">No freezes: a miss starts a streak again. Sessions on time come from the session log; a session LHQ cancels or an excused absence doesn't break it.</p>`; }
  /* the entry on My progress: rings, then Badges and Streaks */
  function progTop(k){ const B = badges(k), got = B.filter(b => b.got).length, st = (k && k.streak) || {};
    return `<div class="h2">Secure so far</div>${rings((k.prog || {}).subs) || `<div class="card">${empty('secure')}</div>`}
      <div class="card"><a class="it" href="#me/badges"><span style="color:#F4B223">${ic('star', 20)}</span><span class="t"><b>Badges</b><small>${got} of ${B.length}</small></span><span class="chev">›</span></a>
      <a class="it" href="#me/streaks"><span style="color:#d9534f">${ic('flame', 20)}</span><span class="t"><b>Streaks</b><small>${st.run || 0} on their day · ${(st.ars || {}).run || 0} with the ARS · ${(st.time || {}).run || 0} on time</small></span><span class="chev">›</span></a></div>`; }

  /* the Secure moment (frame 5): once per topic and per badge, the next time the student opens the Hub; the first time the
     switch is on, what's already there is noted quietly so nobody gets a flood */
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], dl = d => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || '')); return m ? +m[3] + ' ' + MON[+m[2] - 1] : ''; };
  const seenKey = k => 'lhq_ldseen_' + String(k.key || k.name || '').toLowerCase();
  function news(k){ const T = ((k.prog || {}).subs || []).flatMap(s => (s.topics || []).filter(t => t.st === 'secure').map(t => ({id: 't:' + s.sub + '|' + t.tk, t, s}))), B = badges(k).filter(b => b.got).map(b => ({id: 'b:' + b.k, b}));
    let seen = null; try{ seen = JSON.parse(localStorage.getItem(seenKey(k)) || 'null'); }catch(e){}
    const all = T.concat(B).map(x => x.id); if(!seen){ try{ localStorage.setItem(seenKey(k), JSON.stringify(all)); }catch(e){} return []; }
    return T.concat(B).filter(x => !seen.includes(x.id)); }
  function markSeen(k, ids){ let seen = []; try{ seen = JSON.parse(localStorage.getItem(seenKey(k)) || '[]'); }catch(e){} try{ localStorage.setItem(seenKey(k), JSON.stringify([...new Set(seen.concat(ids))])); }catch(e){} }
  let showing = false;
  function moment(k){ if(showing || !k || typeof document === 'undefined') return; const N = news(k); if(!N.length) return;
    const t = N.find(x => x.t), b = N.filter(x => x.b), first = t || b[0], ring0 = t ? (s => { const of = (s.topics || []).length; return of ? Math.round(s.topics.filter(x => x.st === 'secure').length / of * 100) : 0; })(t.s) : null;
    const el = document.createElement('div'); el.className = 'ld-mo'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', t ? t.t.tk + ' is Secure' : 'New badge');
    el.innerHTML = `<div class="ld-mo-in"><span class="ld-burst a"></span><span class="ld-burst b"></span><span class="ld-mo-ic">${ic(t ? 'shield' : first.b.ic, 64)}</span>
      <h2>${t ? esc(t.t.tk) + ' is Secure' : 'New badge · ' + esc(first.b.n)}</h2><p>${t ? `${t.t.lA != null ? 'ARS ' + t.t.lA + '% · ' : ''}${t.t.lS != null ? 'SRA ' + t.t.lS + '% ' : ''}at the last review. No more SRAs for this topic.` : esc('Earned for ' + first.b.need + ' ' + first.b.unit + '.')}</p>
      ${t && b.length ? `<div class="ld-mo-b"><span style="background:${b[0].b.bg};color:${b[0].b.fg}">${ic(b[0].b.ic, 20)}</span><span><b>New badge · ${esc(b[0].b.n)}</b><small>${esc(t.s.sub)} ring now ${ring0}%</small></span></div>` : t ? `<div class="ld-mo-b"><span style="background:#F4B223;color:#073763">${ic('target', 20)}</span><span><b>${esc(t.s.sub)} ring now ${ring0}%</b><small>Secure topics only go up</small></span></div>` : ''}
      ${N.length > 1 + (t && b.length ? 1 : 0) ? `<p style="font-size:13px;margin:12px 0 0">And ${N.length - 1 - (t && b.length ? 1 : 0)} more since you last looked.</p>` : ''}
      <button type="button" class="ld-mo-go">Nice</button></div>`;
    document.body.appendChild(el); showing = true;
    try{ if(G.SOUNDS && G.SOUNDS.on()) G.SOUNDS.tone('rise'); }catch(e){}
    const close = () => { markSeen(k, N.map(x => x.id)); el.remove(); showing = false; };
    el.querySelector('.ld-mo-go').onclick = close; el.addEventListener('keydown', e => { if(e.key === 'Escape') close(); }); setTimeout(() => { const g = el.querySelector('.ld-mo-go'); if(g) g.focus(); }, 50); }

  /* a review square's details (frame 7b): ARS with each objective, SRA, both bands, the average, the change, the gaps */
  function cellSheet(o){ const a = o.a != null && o.a >= 0 ? o.a : null, s = o.p, v = avg(a, s), i = o.secure ? 4 : step(v), pa = o.prev ? (o.prev.a != null && o.prev.a >= 0 ? o.prev.a : null) : null, ps = o.prev ? o.prev.p : null;
    const obj = o.obj || [], gaps = obj.filter(x => x.v != null && x.v < 60).map(x => x.l);
    return `<div class="hx"><div><h3>${esc(o.tk)} · ${esc(o.head)}</h3><p class="note" style="margin:2px 0 0">${o.d ? 'Done ' + dl(o.d) : ''}${o.by ? ' · marked by ' + esc(o.by) : ''}</p></div><button class="ib" data-close aria-label="Close">✕</button></div>
      <div class="card"><div class="it"><span class="t"><b>ARS · ${a == null ? 'not handed in' : a + '%'}</b>${obj.length ? `<small style="white-space:normal">${obj.map(x => `${esc(x.l)} ${x.v == null ? '–' : x.v + '%'}`).join(' · ')}</small>` : ''}</span>${a != null ? chip(step(a)) : ''}</div>
      <div class="it"><span class="t"><b>SRA · ${s == null ? '–' : s + '%'}</b></span>${s != null ? chip(step(s)) : ''}</div>
      <div class="it"><span class="t"><b>Why ${L[i].n}</b><small style="white-space:normal">${o.secure ? 'This review made the topic Secure.' : a != null && s != null ? `The square uses the average of the two: (${a}% + ${s}%) ÷ 2 = ${v}%, which is ${L[i].n} (${RANGE[i]}).` : `${v}% is ${L[i].n} (${RANGE[i]}).`}</small></span></div>
      ${o.prev ? `<div class="it"><span class="t"><b>Since the last review</b><small>${pa != null && a != null ? `ARS ${pa}% → ${a}% · ` : ''}SRA ${ps == null ? '–' : ps + '%'} → ${s == null ? '–' : s + '%'}</small></span><span style="color:${avg(a, s) >= avg(pa, ps) ? '#1f9d74' : '#d9534f'}">${ic('growth', 20, avg(a, s) >= avg(pa, ps) ? '' : 'transform:scaleY(-1)')}</span></div>` : ''}
      ${gaps.length ? `<div class="it"><span class="t"><b>Gaps</b><small style="white-space:normal">${esc(gaps.join(', '))} (from the ARS)</small></span></div>` : ''}</div>`; }

  const CSS = `.ld-chip{display:inline-block;border-radius:7px;padding:2px 7px;font-size:11.5px;font-weight:800;white-space:nowrap}
.ld-bar{display:flex;gap:3px;width:96px;flex:none}.ld-bar i{flex:1;height:8px;border-radius:3px;background:var(--line)}
.ld-sq{display:inline-grid;place-items:center;min-width:24px;height:24px;border-radius:6px;font-size:11.5px;font-weight:800;line-height:1}.ld-sq.sm{min-width:18px;height:18px;font-size:10px;border-radius:5px;margin-right:4px}
.ld-leg{display:flex;flex-wrap:wrap;gap:6px 12px;font-size:12px;color:var(--muted);margin:6px 2px 12px}.ld-leg>span{display:inline-flex;align-items:center}
.ld-rings{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:8px;margin:0 0 12px}.ld-rings a{background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:10px 6px;text-align:center;color:var(--ink);text-decoration:none}.ld-rings b{display:block;font-size:13.5px;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ld-rings small{color:var(--muted);font-size:11.5px}
.ld-bdg{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:8px;margin:0 0 12px}.ld-bdg>div{border-radius:16px;padding:12px 6px;text-align:center;border:1px solid var(--line);background:var(--surface)}.ld-bdg .c{width:48px;height:48px;border-radius:50%;display:grid;place-items:center;margin:0 auto 6px}.ld-bdg b{display:block;font-size:12.5px;line-height:1.2}.ld-bdg small{display:block;color:var(--muted);font-size:11px;margin-top:2px}
.ld-bdg .off{opacity:.5}.ld-bdg .off .c{background:var(--line)!important;color:var(--muted)!important}
.ld-stk{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:0 0 12px}.ld-stk>div{border-radius:16px;padding:10px;background:var(--surface);border:1px solid var(--line)}.ld-stk b{display:block;font-size:24px;line-height:1.1}.ld-stk small{display:block;font-size:11.5px;color:var(--muted);line-height:1.25}
.ld-empty{text-align:center;padding:22px 14px}.ld-empty>span{display:flex;justify-content:center}.ld-empty p{margin:8px 0 0;color:var(--muted);font-size:13.5px}.ld-empty b{color:var(--ink)}
.ld-mo{position:fixed;inset:0;z-index:9999;background:rgba(7,20,40,.72);display:grid;place-items:center;padding:18px;animation:ldF .25s ease}
.ld-mo-in{background:#073763;color:#fff;border-radius:22px;padding:30px 20px 22px;text-align:center;position:relative;overflow:hidden;max-width:380px;width:100%;box-shadow:0 20px 60px rgba(0,0,0,.4)}
.ld-mo-in h2{margin:12px 0 6px;font-size:24px;position:relative;color:#fff}.ld-mo-in p{margin:0 0 4px;opacity:.9;font-size:14px;position:relative}
.ld-mo-ic{color:#F4B223;display:flex;justify-content:center;position:relative;animation:ldP .6s cubic-bezier(.2,1.6,.4,1)}
.ld-burst{position:absolute;border-radius:50%}.ld-burst.a{width:180px;height:180px;background:#F4B223;opacity:.18;right:-60px;top:-60px}.ld-burst.b{width:90px;height:90px;background:#1f9d74;opacity:.25;left:-30px;bottom:40px}
.ld-mo-b{background:rgba(255,255,255,.1);border-radius:14px;padding:10px;display:flex;gap:10px;align-items:center;text-align:left;position:relative;margin-top:14px}.ld-mo-b>span:first-child{border-radius:50%;width:40px;height:40px;display:grid;place-items:center;flex:none}.ld-mo-b b{display:block}.ld-mo-b small{opacity:.85}
.ld-mo-go{margin-top:16px;width:100%;border:0;border-radius:12px;padding:12px;font:inherit;font-weight:800;background:#F4B223;color:#073763;cursor:pointer;position:relative}
@keyframes ldF{from{opacity:0}}@keyframes ldP{0%{transform:scale(.3);opacity:0}100%{transform:scale(1);opacity:1}}
@media (prefers-reduced-motion:reduce){.ld-mo,.ld-mo-ic{animation:none}}
.ld-path svg{display:block;width:100%;height:auto}.ld-stop{cursor:pointer}.ld-stop:focus{outline:none}.ld-stop:focus-visible circle{stroke:var(--accent);stroke-width:3}.ld-pl{font-size:12.5px;font-weight:800;fill:var(--ink)}.ld-ps{font-size:11px;font-weight:600;fill:var(--muted)}
.mk-g td.ld{cursor:pointer;padding:0}.mk-g td.ld .ld-sq{display:grid;min-width:0;width:100%;height:30px;border-radius:5px;font-size:12px}.mk-g td.ld .ld-sq:focus-visible{outline:2px solid var(--accent);outline-offset:1px}`;
  const css = () => { if(typeof document === 'undefined' || document.getElementById('ldCss')) return; const st = document.createElement('style'); st.id = 'ldCss'; st.textContent = CSS; document.head.appendChild(st); };
  css();
  G.LADDER = {path, stops, stopSheet, subjectView, L, RANGE, on, step, avg, chip, bar, sq, legend, ring, ic, empty, topicStep, rings, topicRows, BADGES, facts, badges, badgesPage, streaksPage, progTop, news, markSeen, moment, cellSheet, css, dl};
})(typeof window !== 'undefined' ? window : globalThis);

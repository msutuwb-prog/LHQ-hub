/* LHQ Hub › My progress / Thando's progress (Mockup 46, approved 10 Dec 2026). Draws the payload from progress.mjs:
   all subjects (Taught and Secure), one subject (tiles, topics with averages and latest marks), and one topic
   (the objective-by-review grid, like the printed ARS Tracker, and what Secure needs). Shared by family and staff pages. */
(function(G){
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const pc = v => v == null ? '–' : v + '%';
  const CSS = `.pg-two{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:0 0 12px}.pg-two div{background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:11px 12px}.pg-two b{display:block;font-size:24px;line-height:1.15;color:var(--ink)}.pg-two span{font-size:12px;color:var(--muted)}
.pg-tg{font-size:10.5px;font-weight:800;border-radius:99px;padding:2px 7px;margin-left:5px;vertical-align:1px;white-space:nowrap}.pg-self{background:color-mix(in srgb,var(--am) 16%,transparent);color:var(--am)}.pg-rt{background:color-mix(in srgb,var(--brand,#1d2a4d) 14%,transparent);color:var(--brand,#1d2a4d)}.pg-own{background:var(--line2);color:var(--muted)}
.pg-gw{overflow-x:auto;margin:0 -4px}.pg-gr{width:100%;border-collapse:collapse;font-size:12.5px}.pg-gr th,.pg-gr td{padding:6px 3px;text-align:center;border-top:1px solid var(--line2)}.pg-gr th{font-size:11px;color:var(--muted);font-weight:800}.pg-gr td:first-child,.pg-gr th:first-child{text-align:left;padding-left:4px;max-width:120px}
.pg-gr button{background:none;border:0;padding:0;font:inherit;color:var(--ink);text-align:left;cursor:pointer}
.pg-c{display:inline-block;min-width:30px;border-radius:7px;padding:2px 4px;font-weight:800}.pg-c0{background:color-mix(in srgb,#12b76a 18%,transparent);color:#0f7a4a}.pg-c1{background:color-mix(in srgb,#3b82f6 16%,transparent);color:#1d5fc4}.pg-c2{background:color-mix(in srgb,#f59e0b 20%,transparent);color:#a35f00}.pg-c3{background:color-mix(in srgb,#ef4444 16%,transparent);color:#b42318}
[data-theme=dark] .pg-c0{color:#5fd39a}[data-theme=dark] .pg-c1{color:#8db8ff}[data-theme=dark] .pg-c2{color:#ffc266}[data-theme=dark] .pg-c3{color:#ff8f87}
.pg-chk{display:flex;gap:10px;align-items:center;padding:6px 0;font-size:14px}.pg-chk i{font-style:normal;width:22px;height:22px;border-radius:50%;display:grid;place-items:center;font-size:12px;font-weight:900;flex:none;color:#fff}.pg-y{background:#12b76a}.pg-n{background:var(--muted)}.pg-chk small{color:var(--muted)}`;
  const css = () => { if(typeof document === 'undefined' || document.getElementById('pgCss')) return; const st = document.createElement('style'); st.id = 'pgCss'; st.textContent = CSS; document.head.appendChild(st); };
  const band = p => { if(p == null) return ''; const B = G.SREAD && G.SREAD.arsBand ? G.SREAD.arsBand(p) : {i: p >= 80 ? 0 : p >= 60 ? 1 : p >= 40 ? 2 : 3}; return 'pg-c pg-c' + B.i; };
  const cell = p => p == null ? '<span style="color:var(--muted)">–</span>' : `<span class="${band(p)}">${p}</span>`;
  const stateTag = t => t.st === 'secure' ? '<span class="tag ok">Secure</span>' : t.st === 'self' ? '<span class="tag am">Secure · self-marked</span>' : t.st === 'needs' ? '<span class="tag rd">Needs work</span>' : t.st === 'extra' ? '<span class="tag am">Extra review</span>' : t.st === 'rev' ? `<span class="tag ${t.lS != null && t.lS < 50 ? 'rd' : 'am'}">Review ${t.rv} of ${t.of}</span>` : '<span class="tag">Learning Day</span>';

  /* all subjects */
  function list(P, href){ css(); const S = (P && P.subs) || []; if(!S.length) return '';
    return `<div class="card">${S.map(s => `<a class="it" href="${href(s)}"><span class="t"><b>${esc(s.sub)}</b><small>${s.taught == null ? s.topics.length + ' topics logged' : `Taught ${s.taught}%${s.secure != null ? ` · Secure ${s.secure}%` : ''}`}</small></span><span class="chev">›</span></a>`).join('')}</div>`; }

  /* one subject: tiles and topics */
  function subject(s, o){ css(); o = o || {}; if(!s) return '';
    const tiles = s.taught == null ? '' : `<div class="pg-two"><div><span>Taught</span><b>${s.taught}%</b><span>${s.nTaught} of ${s.total} topics</span></div>${s.secure != null ? `<div><span>Secure</span><b>${s.secure}%</b><span>${s.nSecure} of ${s.total} topics</span></div>` : ''}</div>`;
    const row = t => `<button type="button" class="it" data-pgtk="${esc(s.k)}" data-pgt="${esc(t.tk)}"><span class="t"><b>${esc(t.tk)}${t.own ? ' <span class="pg-tg pg-own">Not in the syllabus</span>' : ''}</b><small style="white-space:normal">${s.secure == null ? (t.st === 'new' ? 'Learning Day' : `Review ${t.rv} of ${t.of}`) : t.aS == null ? 'No marks yet' : `Average · ARS ${pc(t.aA)} · SRA ${pc(t.aS)}<br>Latest · ARS ${pc(t.lA)} · SRA ${pc(t.lS)}${t.rt ? ` <span class="pg-tg pg-rt">Retest ${[t.rt.a != null ? 'ARS ' + t.rt.a + '%' : '', t.rt.s != null ? 'SRA ' + t.rt.s + '%' : ''].filter(Boolean).join(' · ')}</span>` : ''}`}</small></span>${stateTag(t)}<span class="chev">›</span></button>`;
    const ns = (s.notStarted || []);
    if(o.rows != null) return tiles + o.rows;
    return tiles + `<div class="card">${s.topics.length ? `<div class="cap" style="padding:12px 12px 0">${s.secure == null ? 'Topics' : 'Topics · averages from LHQ marks'}</div>${s.topics.map(row).join('')}` : '<p class="empty">No topics logged yet.</p>'}
      ${ns.length ? `<div class="it" style="cursor:default"><span class="t"><b style="font-weight:700">Not taught yet · ${ns.length}</b><small style="white-space:normal">${esc(ns.slice(0, 12).join(' · '))}${ns.length > 12 ? ' · …' : ''}</small></span></div>` : ''}</div>`; }

  /* one topic: the grid and what Secure needs */
  function topic(s, tk, o){ css(); o = o || {}; const t = s && s.topics.find(x => x.tk === tk); if(!t) return '<p class="empty">Not found.</p>';
    const g = t.g, n = t.of || 7, R = g ? g.c : [], cols = Math.max(n, ...R.map(c => c.rv + 1));
    const at = i => R.filter(c => c.rv === i).slice(-1)[0];
    const grid = g && g.l.length ? `<div class="card pad"><div class="cap">ARS · each objective at each review (%)</div><div class="pg-gw"><table class="pg-gr"><tr><th>Review →</th>${Array.from({length: cols}, (x, i) => `<th>${i < n ? i + 1 : 'X'}</th>`).join('')}</tr>
      ${g.l.map((l, j) => `<tr><td>${g.f[j] && g.f[j] !== l ? `<button type="button" data-pgobj="${esc(g.f[j])}" title="${esc(g.f[j])}">${esc(l)}</button>` : esc(l)}</td>${Array.from({length: cols}, (x, i) => { const c = at(i); return `<td>${cell(c ? c.q[j] : null)}</td>`; }).join('')}</tr>`).join('')}
      <tr><td><b>ARS</b></td>${Array.from({length: cols}, (x, i) => { const c = at(i); return `<td>${c ? cell(c.a) : ''}</td>`; }).join('')}</tr>
      <tr><td><b>SRA</b></td>${Array.from({length: cols}, (x, i) => { const c = at(i); return `<td>${c ? cell(c.s) : ''}</td>`; }).join('')}</tr></table></div>
      ${t.rt ? `<p class="note" style="margin:8px 0 0">Retest · ${[t.rt.a != null ? 'ARS ' + t.rt.a + '%' : '', t.rt.s != null ? 'SRA ' + t.rt.s + '%' : ''].filter(Boolean).join(' · ')} <span class="pg-tg pg-rt">Retest</span></p>` : ''}</div>`
      : `<div class="card pad"><p class="note" style="margin:0">${t.aS == null ? 'No marks yet.' : 'Marked as one ARS total, so there is no objective grid for this topic.'}</p></div>`;
    const sec = o.sec || 70, asec = o.asec == null ? 60 : o.asec, ok = (v, m) => v != null && v >= m;
    const chk = `<div class="card pad"><div class="cap">Secure at Review ${n} needs</div><div class="pg-chk"><i class="${ok(t.lS, sec) ? 'pg-y' : 'pg-n'}">${ok(t.lS, sec) ? '✓' : '·'}</i>SRA ${sec}% or more <small>· now ${pc(t.lS)}</small></div><div class="pg-chk"><i class="${ok(t.lA, asec) ? 'pg-y' : 'pg-n'}">${ok(t.lA, asec) ? '✓' : '·'}</i>ARS ${asec}% or more <small>· now ${pc(t.lA)}</small></div><div class="pg-chk"><i class="pg-y">✓</i>Both marked by a tutor</div></div>
      <p class="note">Overall so far: ARS ${pc(t.aA)} · SRA ${pc(t.aS)}. A summary only; Secure is decided at Review ${n}.</p>`;
    return grid + (t.st === 'secure' ? '<div class="card pad"><b>Secure</b><p class="note" style="margin:4px 0 0">Passed the last review, marked by a tutor.</p></div>' : chk); }

  /* own marks: one line, apart from LHQ's */
  const own = (P, who) => { const O = P && P.own; if(!O || !O.n) return ''; return `<div class="card"><div class="it" style="cursor:default"><span class="t"><b>Own marks <span class="pg-tg pg-self">Self-marked</span></b><small>${O.n} review${O.n === 1 ? '' : 's'} · SRA ${pc(O.aS)}${O.aA != null ? ' · ARS ' + pc(O.aA) : ''} · marked by ${esc(who)}, not checked by LHQ</small></span></div></div>`; };
  G.PROG = {list, subject, topic, own, css};
})(typeof window !== 'undefined' ? window : globalThis);

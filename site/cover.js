/* LHQ Hub › the Director covering roles (Mockup 64, approved 17 Dec 2026).
   While nobody holds the Tuition Coordinator, L&S Coordinator or Content Coordinator role, the Director covers it: that role's
   lines come to the Director's own Today list and bell, each tagged (TC, LSC, CC). A line opens the job itself; History records
   "Wanangwa (as TC)". The profile button lists the roles covered, to open a role's whole workspace (a coloured bar stays on top,
   with Back to Director). When someone is given the role (People and access), its lines go to them; with "Keep me copied" on
   the Director still sees them, for info. */
window.COVER = (function(){
  const ROLES = [
    {k: 'tc', n: 'Tuition Coordinator', s: 'TC', perm: 'tcoord', gate: 'tcoord', home: '#tc', sub: 'Intake, make-ups, timetables, complaints, observations', col: '#073763'},
    {k: 'lsc', n: 'L&S Coordinator', s: 'LSC', perm: 'lsc', gate: 'lsc', home: '#lsc', sub: 'Check-ins, intro sessions, habits', col: '#1f9d74'},
    {k: 'cc', n: 'Content Coordinator', s: 'CC', perm: 'content', gate: '', home: '#content', sub: 'Review queue, gap list, printing', col: '#3b82c4'}];
  const RK = Object.fromEntries(ROLES.map(r => [r.k, r]));
  const e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const ME = () => (window.HD && HD.me && HD.me()) || {}, dir = () => ME().role === 'director' && !window.VIEWAS;
  const gOn = (r, p) => !r.gate || !window.GATE || GATE.on(r.gate, p);
  /* who holds a role: an active person (not the Director) with its permission */
  const holders = k => { const r = RK[k]; return ((window.HD && HD.people && HD.people()) || []).filter(p => p && p.active !== false && p.role !== 'director' && (p.perms || []).includes(r.perm) && gOn(r, p)); };
  const covered = k => !!RK[k] && holders(k).length === 0 && gOn(RK[k], ME());
  const covering = () => dir() ? ROLES.filter(r => covered(r.k)) : [];
  const tag = k => RK[k] ? `<span class="rt-tag rt-${k}">${RK[k].s}</span>` : '';

  /* the hat: a role's workspace opened from the profile button (kept for this tab), or the page a tagged line opened */
  const HK = 'lhq_hat', NK = 'lhq_hatnav';
  const ss = {get: k => { try{ return sessionStorage.getItem(k) || ''; }catch(x){ return ''; } }, set: (k, v) => { try{ v ? sessionStorage.setItem(k, v) : sessionStorage.removeItem(k); }catch(x){} }};
  const page = () => (window.route && route.page) || '';
  const pageHat = () => { const p = page(); return p === 'tc' ? 'tc' : p === 'lsc' ? 'lsc' : p === 'content' ? 'cc' : ''; };
  function hat(){ if(!dir()) return ''; const h = ss.get(HK); if(h && RK[h]) return h; const ph = pageHat(); if(ph && covered(ph)) return ph;
    const [nh, np] = ss.get(NK).split('|'); return nh && RK[nh] && np === page() ? nh : ''; }
  const wearing = () => { const h = ss.get(HK); return dir() && RK[h] ? h : ''; };
  function wear(k){ ss.set(HK, RK[k] ? k : ''); ss.set(NK, ''); location.hash = RK[k] ? RK[k].home : '#home'; if(typeof render === 'function') setTimeout(render, 0); }
  /* a tagged line was opened: its page acts in that role until another page is opened */
  document.addEventListener('click', ev => { const a = ev.target.closest && ev.target.closest('[data-rhat]'); if(!a) return; const h = a.getAttribute('data-rhat'), href = a.getAttribute('href') || a.getAttribute('data-go') || '';
    const pg = (href.split('#')[1] || '').split('/')[0]; ss.set(NK, RK[h] && pg ? h + '|' + pg : ''); }, true);
  document.addEventListener('click', ev => { const b = ev.target.closest && ev.target.closest('[data-wear]'); if(!b) return; ev.preventDefault(); if(typeof closeSheet === 'function') try{ closeSheet(); }catch(x){} wear(b.getAttribute('data-wear')); });

  /* which role a Needs attention line belongs to (the Director's view only) */
  function roleOf(x){ if(!dir() || !x) return ''; if(x.cov) return covered(x.cov) ? x.cov : '';
    const j = window.TCD && TCD.JOB_OF ? TCD.JOB_OF(x) : null; if(j && covered('tc')){ const o = ((typeof settingsKV === 'function' ? settingsKV() : {}).who || {})[j] || 'tc'; return o === 'tc' ? 'tc' : ''; }
    /* the Tuition Coordinator's other lines: students slipping, packs, make-ups left at a period's end, Marathon disputes,
       students behind, absences today, tutors falling short, follow-ups overdue */
    const h = String(x.href || '');
    if(covered('tc') && (['slip', 'late2', 'flag', 'pkout', 'mdisp', 'muend'].includes(x.g) || /^#(kpi|owed|fu)(\/|$)/.test(h) || (!x.g && /\/sessions$/.test(h)))) return 'tc'; return ''; }
  /* lines for the roles the Director covers that no other part of Home brings: L&S Coordinator's to-dos, the Content Coordinator's queue */
  function lines(){ if(!dir()) return []; const out = [], t = HD.today();
    if(covered('lsc') && window.LSC && LSC.coverJobs) try{ LSC.coverJobs().forEach(x => out.push({w: x.w != null ? x.w - 1 : -1, g: 'lsc', cov: 'lsc', s: {name: x.t}, sub: x.sub, href: x.href, ico: 'user', col: '--am'})); }catch(err){}
    if(covered('cc')){ const P = Object.values(((typeof store !== 'undefined' && store.get('lhq_content', {})) || {}).p || {}).filter(p => p && !p.del);
      const rv = P.filter(p => p.st === 'submitted'), od = P.filter(p => p.st !== 'approved' && p.st !== 'submitted' && p.due && p.due < t);
      if(rv.length) out.push({w: -1, g: 'ccrev', cov: 'cc', s: {name: `${rv.length} piece${rv.length === 1 ? '' : 's'} of content to review`}, sub: rv.slice(0, 3).map(p => p.title || p.topic || '').filter(Boolean).join(', '), href: '#content/reviews', ico: 'docs', col: '--am'});
      if(od.length) out.push({w: 0, g: 'ccod', cov: 'cc', s: {name: `${od.length} piece${od.length === 1 ? '' : 's'} of content overdue`}, sub: 'from tutors', href: '#content', ico: 'clock', col: '--rd'}); }
    return out; }

  /* the bar on every page while a role's workspace is open */
  function bar(){ const h = wearing(); if(!h) return ''; const r = RK[h];
    return `<div class="rt-bar" style="background:${r.col}"><span>${r.n}</span><button type="button" data-wear="">Back to Director</button></div>`; }
  /* the profile sheet's "Roles you cover" */
  function profileBlock(){ const C = covering(); if(!C.length) return ''; const w = wearing();
    return `<div class="h2">Roles you cover</div><div class="card"><button type="button" class="it" data-wear=""><span class="rt-tag rt-d">Director</span><span class="t"><b>Director</b><small>Your own Home</small></span>${w ? '<span class="chev">›</span>' : '<b style="color:var(--ok)">✓</b>'}</button>${C.map(r => `<button type="button" class="it" data-wear="${r.k}">${tag(r.k)}<span class="t"><b>${e(r.n)}</b><small>${e(r.sub)}</small></span>${w === r.k ? '<b style="color:var(--ok)">✓</b>' : '<span class="chev">›</span>'}</button>`).join('')}</div>`; }
  const CSS = `.rt-tag{display:inline-block;font-size:10.5px;font-weight:800;letter-spacing:.03em;border-radius:6px;padding:1px 6px;margin-right:6px;vertical-align:1px;color:#fff;background:#073763;white-space:nowrap}
.rt-lsc{background:#1f9d74}.rt-cc{background:#3b82c4}.rt-d{background:#9C7A2E}[data-theme=dark] .rt-tc{background:#4b6f9c}
.rt-bar{display:flex;align-items:center;gap:10px;border-radius:12px;padding:8px 12px;margin:0 0 12px;color:#fff;font-weight:800;font-size:13.5px}.rt-bar button{margin-left:auto;background:rgba(255,255,255,.2);color:#fff;border:0;border-radius:8px;padding:4px 10px;font:inherit;font-size:12.5px;cursor:pointer}
.rt-gh{display:flex;align-items:center;gap:6px;padding:10px 14px 4px;font-size:12.5px;font-weight:800;color:var(--muted)}.rt-gh em{margin-left:auto;font-style:normal;font-weight:700}
.rt-seg{display:inline-flex;border:1px solid var(--line);border-radius:10px;overflow:hidden;font-size:12px;font-weight:700}.rt-seg button{padding:4px 9px;background:var(--surface);border:0;font:inherit;color:inherit;cursor:pointer}.rt-seg button.on{background:var(--accent);color:var(--onaccent)}
.rt-fp{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 10px}.rt-fp button{border:1px solid var(--line);border-radius:20px;padding:5px 10px;font:inherit;font-size:12.5px;font-weight:700;background:var(--surface);color:inherit;cursor:pointer}.rt-fp button.on{background:var(--accent);color:var(--onaccent);border-color:var(--accent)}`;
  function css(){ if(document.getElementById('rtCss')) return; const s = document.createElement('style'); s.id = 'rtCss'; s.textContent = CSS; document.head.appendChild(s); }
  if(typeof document !== 'undefined') css();
  /* the name button in the top bar: for the Director covering roles, a small sheet with the roles first */
  document.addEventListener('click', ev => { const b = ev.target.closest && ev.target.closest('#hubAcct'); if(!b || !covering().length || typeof openSheet !== 'function') return;
    ev.preventDefault(); ev.stopImmediatePropagation();
    openSheet(`<div class="hx"><h3>${e(ME().name || 'You')}</h3><button class="ib" data-close>✕</button></div><p class="sp">Director</p>${profileBlock()}<div class="card"><a class="it" href="#set/account" data-close><span class="t"><b>My account</b><small>Password, devices, appearance</small></span><span class="chev">›</span></a></div>`); }, true);
  /* Home's view: by role or by time (kept on this device) */
  const VK = 'lhq_attview', view = () => { try{ return localStorage.getItem(VK) === 'time' ? 'time' : 'role'; }catch(x){ return 'role'; } };
  document.addEventListener('click', ev => { const b = ev.target.closest && ev.target.closest('[data-attview]'); if(!b) return; try{ localStorage.setItem(VK, b.getAttribute('data-attview')); }catch(x){} if(typeof render === 'function') render(); });
  /* the bell's role filter (this panel only) */
  let BF = '';
  const bellFilter = () => BF, setBellFilter = v => { BF = RK[v] || v === 'd' ? v : ''; };
  return {ROLES, RK, covered, covering, holders, tag, hat, wearing, wear, roleOf, lines, bar, profileBlock, view, bellFilter, setBellFilter, dir};
})();

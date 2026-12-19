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
  /* no bar since 19 Dec (Mockup 73 A): the switcher in the top bar names the role */
  function bar(){ return ''; }
  /* the profile sheet's "Roles you cover" */
  function profileBlock(){ const C = covering(); if(!C.length) return ''; const w = wearing();
    return `<div class="h2">Roles you cover</div><div class="card"><button type="button" class="it" data-wear=""><span class="rt-tag rt-d">Director</span><span class="t"><b>Director</b><small>Your own Home</small></span>${w ? '<span class="chev">›</span>' : '<b style="color:var(--ok)">✓</b>'}</button>${C.map(r => `<button type="button" class="it" data-wear="${r.k}">${tag(r.k)}<span class="t"><b>${e(r.n)}</b><small>${e(r.sub)}</small></span>${w === r.k ? '<b style="color:var(--ok)">✓</b>' : '<span class="chev">›</span>'}</button>`).join('')}</div>`; }
  const CSS = `.rt-tag{display:inline-block;font-size:10.5px;font-weight:800;letter-spacing:.03em;border-radius:6px;padding:1px 6px;margin-right:6px;vertical-align:1px;color:#fff;background:#073763;white-space:nowrap}
.rt-lsc{background:#1f9d74}.rt-cc{background:#3b82c4}.rt-d{background:#9C7A2E}[data-theme=dark] .rt-tc{background:#4b6f9c}
.rt-bar{display:flex;align-items:center;gap:10px;border-radius:12px;padding:8px 12px;margin:0 0 12px;color:#fff;font-weight:800;font-size:13.5px}.rt-bar button{margin-left:auto;background:rgba(255,255,255,.2);color:#fff;border:0;border-radius:8px;padding:4px 10px;font:inherit;font-size:12.5px;cursor:pointer}
.hub-acct.rs{box-shadow:inset 0 0 0 2px var(--rs);white-space:nowrap}.hub-acct .rs-s{display:none}@media (max-width:440px){.hub-acct .rs-f{display:none}.hub-acct .rs-s{display:inline}}
#rsMenu{position:absolute;z-index:10050;width:min(290px,calc(100vw - 16px));max-height:min(70vh,560px);overflow:auto;background:var(--surface);color:var(--ink);border:1px solid var(--line);border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.18);padding:4px 0}
#rsMenu .g,#rsMenu .g2{font-size:10.5px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);padding:10px 14px 4px}#rsMenu .g2{padding-top:8px;letter-spacing:.03em}
#rsMenu .o{display:flex;align-items:center;gap:8px;width:100%;padding:9px 14px;border:0;background:none;color:inherit;font:inherit;font-size:14px;font-weight:700;text-align:left;cursor:pointer;text-decoration:none}#rsMenu .o:hover,#rsMenu .o.on{background:var(--hover,rgba(0,0,0,.05))}
#rsMenu .o .t{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#rsMenu .o small{color:var(--muted);font-size:12px;font-weight:700}.rs-d{width:9px;height:9px;border-radius:50%;flex:none}
[data-theme=dark] #rsMenu .rs-d[style*="#073763"]{background:#7fa6d6!important}
#rsMenu .rs-q{display:block;width:calc(100% - 28px);margin:4px 14px 2px;border:1px solid var(--line);border-radius:10px;padding:8px 10px;font:inherit;font-size:14px;background:var(--surface);color:inherit}#rsMenu .sep{border-top:1px solid var(--line);margin:4px 0}
.rt-gh{display:flex;align-items:center;gap:6px;padding:10px 14px 4px;font-size:12.5px;font-weight:800;color:var(--muted)}.rt-gh em{margin-left:auto;font-style:normal;font-weight:700}
.rt-seg{display:inline-flex;border:1px solid var(--line);border-radius:10px;overflow:hidden;font-size:12px;font-weight:700}.rt-seg button{padding:4px 9px;background:var(--surface);border:0;font:inherit;color:inherit;cursor:pointer}.rt-seg button.on{background:var(--accent);color:var(--onaccent)}
.rt-fp{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 10px}.rt-fp button{border:1px solid var(--line);border-radius:20px;padding:5px 10px;font:inherit;font-size:12.5px;font-weight:700;background:var(--surface);color:inherit;cursor:pointer}.rt-fp button.on{background:var(--accent);color:var(--onaccent);border-color:var(--accent)}`;
  function css(){ if(document.getElementById('rtCss')) return; const s = document.createElement('style'); s.id = 'rtCss'; s.textContent = CSS; document.head.appendChild(s); }
  if(typeof document !== 'undefined') css();
  /* the name button in the top bar is the role switcher (Mockups 73 A and 74, 19 Dec): it names the role you're working as, with a ring in
     its colour, and opens a short menu: Director first, the roles you cover, and on the test copy anyone at all (hub.actAs) */
  const ACOL = {tutor: '#7c5cc4', parent: '#d9822b', student: '#2a9bb0'};
  const testCopy = () => document.documentElement.classList.contains('lhq-test');
  const act = () => (window.hub && hub.acting && hub.acting()) || null;
  const acted = () => { const a = act(); return a ? ME() : null; };
  function label(){ const a = acted(), w = wearing();
    if(a) return {n: a.name || 'Someone', s: (a.name || '').split(' ')[0], col: ACOL[a.role] || (a.tutor ? ACOL.tutor : '#6b7585')};
    if(w) return {n: RK[w].n, s: RK[w].s, col: RK[w].col};
    if(dir() && (covering().length || testCopy())) return {n: 'Director', s: 'Director', col: '#9C7A2E'};
    return null; }
  function paint(){ const b = document.getElementById('hubAcct'); if(!b) return; const L = label(); let t = b.querySelector('.rs-l');
    if(!L){ b.classList.remove('rs'); b.style.removeProperty('--rs'); if(t){ t.remove(); b.lastElementChild && (b.lastElementChild.style.display = ''); } return; }
    const nm = b.querySelector('span:not(.hub-dot):not(.rs-l)'); if(nm) nm.style.display = 'none';
    if(!t){ t = document.createElement('span'); t.className = 'rs-l'; b.appendChild(t); }
    b.classList.add('rs'); b.style.setProperty('--rs', L.col); t.innerHTML = `<span class="rs-f">${e(L.n)}</span><span class="rs-s">${e(L.s)}</span> ▾`; }
  const ROLEN = p => p.role === 'student' ? 'Students' : p.role === 'parent' ? 'Parents' : (p.tutor || p.role === 'tutor') ? 'Tutors' : 'Staff';
  function everyone(){ const a = act(); if(a && a.ppl) return a.ppl;
    return ((window.HD && HD.people && HD.people()) || []).filter(p => p && p.active !== false && p.status !== 'off' && p.role !== 'director').map(p => ({id: p.id, name: p.name, role: p.role, tutor: !!p.tutor})); }
  function menu(btn){ close(); const a = act(), w = wearing(), C = a ? [] : covering(), me = ME();
    const row = (attr, col, n, small, on) => `<button type="button" class="o${on ? ' on' : ''}" ${attr}><span class="rs-d" style="background:${col}"></span><span class="t">${e(n)}</span>${small ? `<small>${e(small)}</small>` : ''}${on ? '<small>✓</small>' : ''}</button>`;
    let h = '<div class="g">Work as</div>' + row(a ? 'data-actback' : 'data-wear=""', '#9C7A2E', 'Director', a ? 'Back' : 'Your Home', !a && !w) + C.map(r => row(`data-wear="${r.k}"`, r.col, r.n, '', w === r.k)).join('');
    if(testCopy() && (a || dir())){ const P = everyone(); if(P.length){
      h += `<div class="g">Test copy · become anyone</div><input class="rs-q" placeholder="Search ${P.length} people" aria-label="Search people"><div class="rs-list">`;
      ['Staff', 'Tutors', 'Parents', 'Students'].forEach(g => { const L = P.filter(p => ROLEN(p) === g).sort((x, y) => x.name.localeCompare(y.name)); if(L.length) h += `<div class="g2">${g}</div>` + L.map(p => row(`data-actas="${e(p.id)}" data-q="${e(p.name.toLowerCase())}"`, ACOL[p.role] || (p.tutor ? ACOL.tutor : '#6b7585'), p.name, '', a && me.id === p.id)).join(''); });
      h += '</div>'; } }
    h += `<div class="sep"></div><a class="o" href="#set/account" data-rsx><span class="t">My account</span></a>`;
    const m = document.createElement('div'); m.id = 'rsMenu'; m.innerHTML = h; document.body.appendChild(m);
    const r = btn.getBoundingClientRect(); m.style.top = (r.bottom + 6 + scrollY) + 'px'; m.style.left = Math.max(8, Math.min(r.left, innerWidth - m.offsetWidth - 8)) + 'px';
    const q = m.querySelector('.rs-q'); if(q) q.oninput = () => { const v = q.value.trim().toLowerCase(); m.querySelectorAll('[data-q]').forEach(x => x.style.display = !v || x.dataset.q.includes(v) ? '' : 'none'); m.querySelectorAll('.g2').forEach(g => { let n = g.nextElementSibling, any = false; while(n && !n.classList.contains('g2')){ if(n.style.display !== 'none') any = true; n = n.nextElementSibling; } g.style.display = any ? '' : 'none'; }); }; }
  function close(){ const m = document.getElementById('rsMenu'); if(m) m.remove(); }
  document.addEventListener('click', ev => { const t = ev.target; if(!t.closest) return;
    const b = t.closest('#hubAcct'); if(b){ if(!label()) return; ev.preventDefault(); ev.stopImmediatePropagation(); return document.getElementById('rsMenu') ? close() : menu(b); }
    const m = document.getElementById('rsMenu'); if(!m) return; if(!m.contains(t)) return close();
    const x = t.closest('[data-actas],[data-actback],[data-rsx],[data-wear]'); if(!x) return;
    if(x.hasAttribute('data-actas')){ ev.preventDefault(); ev.stopImmediatePropagation(); const a = act(); if(!a){ /* keep the list for while you're someone else */ } close(); return hub.actAs(x.getAttribute('data-actas'), everyone()); }
    if(x.hasAttribute('data-actback')){ ev.preventDefault(); ev.stopImmediatePropagation(); close(); return hub.actBack(); }
    close(); }, true);
  addEventListener('resize', close);
  /* Home's view: by role or by time (kept on this device) */
  const VK = 'lhq_attview', view = () => { try{ return localStorage.getItem(VK) === 'time' ? 'time' : 'role'; }catch(x){ return 'role'; } };
  document.addEventListener('click', ev => { const b = ev.target.closest && ev.target.closest('[data-attview]'); if(!b) return; try{ localStorage.setItem(VK, b.getAttribute('data-attview')); }catch(x){} if(typeof render === 'function') render(); });
  /* the bell's role filter (this panel only) */
  let BF = '';
  const bellFilter = () => BF, setBellFilter = v => { BF = RK[v] || v === 'd' ? v : ''; };
  return {paint, ROLES, RK, covered, covering, holders, tag, hat, wearing, wear, roleOf, lines, bar, profileBlock, view, bellFilter, setBellFilter, dir};
})();

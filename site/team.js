/* LHQ Hub › the Director's Team page (Mockup 26, approved 3 Dec 2026). Browser and server (same file for the duties).
   One card per key staff account: Today (done, open, overdue), key duties checked by the Hub from what's recorded,
   the main figures for their role, last in the Hub, away or on leave. A missed duty goes to the Director's Needs
   attention. See their view (view only), Download (PDF, any period), Reassign while someone is away.
   Settings › Team duties: lhq_settings.team = {duties: {role: {dutyId: {on, v}}}} */
(function(G){
  /* role → duties: id, name, what "v" means, default v */
  const DUTIES = {
    acct: [{id: 'bal', n: 'Balances entered', u: 'every working day, by', v: '17:00'}, {id: 'reqs', n: 'Requisitions bought', u: 'within, days of approval', v: 2}, {id: 'slips', n: 'Payslips prepared', u: 'by day of the month', v: 28}],
    admin: [{id: 'mku', n: 'Make-ups confirmed', u: 'within, days', v: 2}, {id: 'arep', n: 'Daily report sent', u: 'every working day, by', v: '17:00'}, {id: 'ren', n: 'Renewal quotes sent', u: 'days before a card ends', v: 7}],
    bdo: [{id: 'fu', n: 'Enquiry follow-ups on time', u: 'days late allowed', v: 0}, {id: 'wrep', n: 'Weekly report sent', u: 'by Friday at', v: '17:00'}],
    tc: [{id: 'plc', n: 'Plans approved', u: 'within, days of the placement', v: 2}, {id: 'cmp', n: 'Complaints answered', u: 'within, days', v: 2}, {id: 'obs', n: 'Tutors observed', u: 'each tutor, times a term', v: 1}],
    content: [{id: 'rev', n: 'Reviews done', u: 'within, days', v: 3}, {id: 'asg', n: "Next month's content assigned", u: 'by day of the month', v: 25}],
  };
  const ROLES = {acct: 'Accountant', admin: 'Admin', bdo: 'BDO', tc: 'Tuition Coordinator', content: 'Content Coordinator'};
  const roleOf = p => { const P = p.perms || []; return P.includes('acct') ? 'acct' : P.includes('bdo') ? 'bdo' : P.includes('content') ? 'content' : P.includes('tcoord') ? 'tc' : 'admin'; };
  const conf = (set, role) => { const D = (((set || {}).team || {}).duties || {})[role] || {}; return (DUTIES[role] || []).map(d => Object.assign({}, d, {on: D[d.id] ? D[d.id].on !== false : true, v: D[d.id] && D[d.id].v != null && D[d.id].v !== '' ? D[d.id].v : d.v})); };
  G.TEAMD = {DUTIES, ROLES, roleOf, conf};
})(typeof window !== 'undefined' ? window : globalThis);

if(typeof window !== 'undefined') window.TEAM = (function(){
  const e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const re = () => { if(typeof render === 'function') render(); }, D = () => window.TEAMD;
  let T = null, tAt = 0;
  async function load(force){ if(!isDir() || (!force && T && Date.now() - tAt < 60000)) return; tAt = Date.now(); try{ T = await hub.api('team'); }catch(err){ T = {err: err.message}; } re(); }
  const ago = at => { if(!at) return 'not in the Hub yet'; const m = Math.round((Date.now() - at) / 60000); return m < 3 ? 'in the Hub now' : m < 60 ? `in the Hub ${m} min ago` : m < 1440 ? `in the Hub ${Math.round(m / 60)} h ago` : `last in ${new Date(at).toLocaleDateString('en-GB', {weekday: 'short', day: 'numeric', month: 'short'})}`; };
  const ini = n => String(n || '').split(/\s+/).map(x => x[0]).slice(0, 2).join('').toUpperCase();
  const mark = st => `<span class="tm-m ${st}">${st === 'ok' ? '✓' : st === 'bad' ? '!' : '…'}</span>`;
  const pron = p => p.sex === 'F' ? 'her' : p.sex === 'M' ? 'his' : 'their';
  function card(p){ const bad = p.duties.some(d => d.st === 'bad'), t = p.today || {n: 0, done: 0, late: 0}, open = Math.max(0, t.n - t.done);
    const w = n => t.n ? Math.round(n / t.n * 100) : 0;
    return `<div class="tm-c${bad ? ' bad' : ''}"><a class="tm-hd" href="#team/${e(p.id)}"><span class="tm-av">${ini(p.name)}<i class="${p.away ? 'away' : p.seen && Date.now() - p.seen < 600000 ? 'on' : ''}"></i></span><span class="t"><b>${e(p.name)}</b><small>${e(D().ROLES[p.role])} · ${p.away ? e(p.away) : ago(p.seen)}</small></span></a>
      <div class="tm-bar">${t.n ? `<i class="d" style="width:${w(t.done)}%"></i><i class="o" style="width:${w(open - t.late)}%"></i><i class="ov" style="width:${w(t.late)}%"></i>` : ''}</div>
      <div class="tm-tl"><span><b>${t.done}</b> done</span><span><b>${open}</b> open</span><span${t.late ? ' class="rd"' : ''}><b>${t.late}</b> overdue</span></div>
      <div class="tm-dus">${p.duties.map(d => `<div class="tm-du">${mark(d.st)}<span>${e(d.n)}</span><small>${e(d.sub)}</small></div>`).join('') || '<p class="note" style="margin:0">No duties switched on.</p>'}</div>
      <div class="tm-fg">${p.figs.map(f => `<div>${e(f.l)}<b${f.bad ? ' class="rd"' : ''}>${e(f.v)}</b></div>`).join('')}</div>
      <div class="tm-acts">${p.away && p.give && p.give.length ? `<button class="btn sm" data-tmre="${e(p.id)}">Reassign today's · ${p.give.length}</button>` : ''}<button class="btn sm" data-tmview="${e(p.id)}">See ${pron(p)} view</button><button class="btn sm" data-tmdl="${e(p.id)}">Download</button>${bad && !p.away ? `<button class="btn sm" data-tmrem="${e(p.id)}">Remind</button>` : ''}</div></div>`; }
  function page(id){
    if(!isDir()) return '<p class="empty">The Team page is for the Director.</p>'; load();
    if(!T) return '<p class="empty">Getting the team…</p>'; if(T.err) return `<p class="empty">${e(T.err)}</p>`;
    if(id) return person(id);
    const L = (T.people || []).slice().sort((a, b) => (b.duties.some(d => d.st === 'bad') - a.duties.some(d => d.st === 'bad')) || a.name.localeCompare(b.name)), miss = L.reduce((n, p) => n + p.duties.filter(d => d.st === 'bad').length, 0);
    return `<div class="ph"><div class="tt"><h1>Team</h1><p>${new Date().toLocaleDateString('en-GB', {weekday: 'long', day: 'numeric', month: 'long'})} · ${L.length} ${L.length === 1 ? 'person' : 'people'}${miss ? ` · <b style="color:var(--rd)">${miss} dut${miss === 1 ? 'y' : 'ies'} missed</b>` : ''}</p></div><div class="acts"><button class="btn sm" data-tmdl="all">Download all…</button><a class="btn sm" href="#set/teamduties">Duties</a></div></div>
      <div class="tm-g" data-full>${L.map(card).join('') || '<p class="empty">No staff accounts yet. Add them in Settings › People & access.</p>'}</div>
      <p class="note">Cards with a missed duty have a red edge and come first. Tutors aren't on this page: they have Tutor KPIs.</p>`; }
  function person(id){ const p = (T.people || []).find(x => x.id === id); if(!p) return '<p class="empty">Not found.</p>';
    return `<a class="crumb" href="#team">‹ Team</a><div class="ph"><div class="tt"><h1>${e(p.name)}</h1><p>${e(D().ROLES[p.role])} · ${p.away ? e(p.away) : ago(p.seen)}</p></div><div class="acts"><button class="btn sm" data-tmview="${e(p.id)}">See ${pron(p)} view</button><button class="btn sm" data-tmdl="${e(p.id)}">Download…</button><button class="btn sm" data-tmgive="${e(p.id)}">+ Give a job</button></div></div>
      <div class="h2">Duties this week</div><div class="card pad">${p.duties.map(d => `<div class="tm-du" style="margin-bottom:6px">${mark(d.st)}<span><b>${e(d.n)}</b></span><small>${e(d.sub)}</small></div>${(d.wk || []).length ? `<div class="tm-wk">${d.wk.map(x => `<div>${x.l}<span class="${x.st}">${x.st === 'ok' ? '✓' : x.st === 'bad' ? '✕' : x.st === 'wait' ? '…' : '–'}</span></div>`).join('')}</div>` : ''}`).join('<div style="height:10px"></div>') || '<p class="empty">No duties switched on.</p>'}</div>
      <div class="h2">Today · ${p.today.done} of ${p.today.n}</div><div class="card">${(p.jobs || []).map(j => `<div class="it"><span class="t"><b>${e(j.what)}</b><small>${e(j.from)}</small></span><span class="tag ${j.done ? 'ok' : j.late ? 'am' : ''}">${j.done ? 'done' : j.late ? 'overdue' : 'open'}</span></div>`).join('') || '<p class="empty">Nothing on their list today.</p>'}</div>
      <div class="h2">Figures</div><div class="card">${p.figs.map(f => `<div class="it"><span class="t"><b>${e(f.l)}</b></span><b${f.bad ? ' style="color:var(--rd)"' : ''}>${e(f.v)}</b></div>`).join('')}</div>`; }

  /* ---------- reassign, remind, give a job ---------- */
  function openRe(id){ const p = (T.people || []).find(x => x.id === id); if(!p) return; const others = (T.people || []).filter(x => x.id !== id && !x.away); let to = (others[0] || {}).id || 'me', until = 'today';
    const draw = () => { openSheet(`<div class="hx"><h3>${e(p.name.split(' ')[0])}'s duties today</h3><button class="ib" data-close>✕</button></div><p class="sp">${e(p.away || '')}</p>
      <div class="card">${p.give.map(g => `<div class="it"><span class="t"><b>${e(g)}</b></span></div>`).join('')}</div>
      <div class="f"><span>Give to</span></div><div class="chips">${others.map(o => `<button type="button" class="chip${to === o.id ? ' on' : ''}" data-rto="${o.id}">${e(o.name.split(' ')[0])}</button>`).join('')}<button type="button" class="chip${to === 'me' ? ' on' : ''}" data-rto="me">Me</button></div>
      <div class="f"><span>For</span></div><div class="chips"><button type="button" class="chip${until === 'today' ? ' on' : ''}" data-run="today">Today</button><button type="button" class="chip${until === 'back' ? ' on' : ''}" data-run="back">Until ${e(p.name.split(' ')[0])} is back</button></div>
      <button class="btn n full" id="reGo" style="margin-top:12px">Reassign ${p.give.length}</button><p class="note" style="margin-top:8px">They show on that person's Today, marked "covering for ${e(p.name.split(' ')[0])}".</p>`);
      document.querySelectorAll('#sheet [data-rto]').forEach(b => b.onclick = () => { to = b.dataset.rto; draw(); }); document.querySelectorAll('#sheet [data-run]').forEach(b => b.onclick = () => { until = b.dataset.run; draw(); });
      document.getElementById('reGo').onclick = async () => { try{ for(const g of p.give) await hub.api('jobs', {method: 'POST', body: JSON.stringify(Object.assign({action: 'add', what: `${g} · covering for ${p.name.split(' ')[0]}`}, to === 'me' ? {} : {to}, until === 'back' ? {rep: 'daily'} : {}))}); closeSheet(); toast('Reassigned'); load(true); }catch(err){ toast(err.message); } }; };
    draw(); }

  /* ---------- download: a printable report for a period ---------- */
  function openDl(id){ let per = 'week', a = '', b = '';
    const draw = () => { openSheet(`<div class="hx"><h3>${id === 'all' ? 'Everyone' : e(((T.people || []).find(x => x.id === id) || {}).name || '')} · report</h3><button class="ib" data-close>✕</button></div>
      <div class="f"><span>Period</span></div><div class="chips">${[['today', 'Today'], ['week', 'This week'], ['month', 'This month'], ['dates', 'Dates…']].map(([k, l]) => `<button type="button" class="chip${per === k ? ' on' : ''}" data-dper="${k}">${l}</button>`).join('')}</div>
      ${per === 'dates' ? `<div class="r2"><label class="f"><span>From</span><input class="in" type="date" id="dA" value="${a}"></label><label class="f"><span>To</span><input class="in" type="date" id="dB" value="${b}"></label></div>` : ''}
      <p class="note">Duties and how often they were on time, Today lists day by day, the figures for the role, and their daily reports. Opens ready to save as a PDF.</p><button class="btn n full" id="dGo" style="margin-top:10px">Download</button>`);
      document.querySelectorAll('#sheet [data-dper]').forEach(x => x.onclick = () => { per = x.dataset.dper; draw(); });
      document.getElementById('dGo').onclick = async () => { const A = document.getElementById('dA'), B = document.getElementById('dB'); if(A){ a = A.value; b = B.value; }
        const w = window.open('', '_blank'); if(!w) return toast('Allow pop-ups to download.'); w.document.write('<p style="font-family:sans-serif">Preparing…</p>');
        try{ const r = await hub.api(`team?rep=${id}&per=${per}&a=${a}&b=${b}`); w.document.open(); w.document.write(paper(r)); w.document.close(); closeSheet(); }catch(err){ w.close(); toast(err.message); } }; };
    draw(); }
  function paper(r){ const P = r.people || [];
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>LHQ · Team report · ${e(r.a)} – ${e(r.b)}</title><style>body{font-family:-apple-system,"Segoe UI",Roboto,Arial,sans-serif;color:#14213d;margin:0;padding:22px}h1{font-size:19px;color:#073763;margin:0}h2{font-size:15px;color:#073763;margin:22px 0 6px;border-bottom:2px solid #073763;padding-bottom:4px}p{color:#6b7585;font-size:11px;margin:2px 0 8px}
      table{width:100%;border-collapse:collapse;font-size:11.5px;margin-bottom:8px}td,th{border-bottom:1px solid #e4e7ec;padding:4px 6px;text-align:left;vertical-align:top}th{font-size:10px;text-transform:uppercase;color:#6b7585}.r{text-align:right}.bad{color:#b42318;font-weight:700}@page{size:A4;margin:12mm}</style></head><body>
      <h1>LHQ · Team report</h1><p>${new Date(r.a + 'T12:00:00').toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'})} – ${new Date(r.b + 'T12:00:00').toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'})} · made ${new Date().toLocaleString('en-GB')}</p>
      ${P.map(p => `<h2>${e(p.name)} · ${e(D().ROLES[p.role])}</h2><table><tr><th>Duty</th><th class="r">On time</th></tr>${p.duties.map(d => `<tr><td>${e(d.n)} <span style="color:#6b7585">${e(d.rule || '')}</span></td><td class="r${d.miss ? ' bad' : ''}">${d.ok} of ${d.ok + d.miss}</td></tr>`).join('')}</table>
        <table><tr><th>Day</th><th>Today list</th><th>Daily report</th></tr>${(p.days || []).map(x => `<tr><td>${new Date(x.d + 'T12:00:00').toLocaleDateString('en-GB', {weekday: 'short', day: 'numeric', month: 'short'})}</td><td>${x.done} of ${x.n} done${x.late ? ` · <span class="bad">${x.late} overdue</span>` : ''}</td><td>${x.rep ? 'sent' : '–'}</td></tr>`).join('')}</table>
        <table>${p.figs.map(f => `<tr><td>${e(f.l)}</td><td class="r">${e(f.v)}</td></tr>`).join('')}</table>`).join('')}
      <script>setTimeout(function(){print()},300)<\/script></body></html>`; }

  /* ---------- see their view: their Home as they see it, view only ---------- */
  function view(id){ const p = (T.people || []).find(x => x.id === id), full = (HD.people() || []).find(x => x.id === id); if(!p || !full) return toast('Not found');
    window.VIEWAS = Object.assign({}, full, {perms: full.perms || [], role: full.role}); try{ sessionStorage.setItem('lhq_viewas', JSON.stringify(window.VIEWAS)); }catch(err){}
    location.hash = '#home'; re(); }
  function exitView(){ window.VIEWAS = null; try{ sessionStorage.removeItem('lhq_viewas'); }catch(err){} location.hash = '#team'; re(); }
  try{ const v = sessionStorage.getItem('lhq_viewas'); if(v) window.VIEWAS = JSON.parse(v); }catch(err){}
  /* while viewing: no writes, no buttons (links still open pages) */
  document.addEventListener('click', ev => { if(!window.VIEWAS) return; const x = ev.target.closest('[data-vexit]'); if(x){ ev.preventDefault(); return exitView(); }
    const t = ev.target.closest('button, input, select, textarea, label, [data-cnew], [role=switch]'); if(t && !t.closest('#sheet .hx') && !t.matches('[data-close]')){ ev.preventDefault(); ev.stopPropagation(); toast('View only · Exit to act as yourself'); } }, true);
  function strip(m){ if(!window.VIEWAS || !m || m.querySelector('.tm-view')) return; m.insertAdjacentHTML('afterbegin', `<div class="tm-view" data-full>👁 Viewing as ${e(window.VIEWAS.name)} · view only<button type="button" data-vexit>Exit</button></div>`); }

  document.addEventListener('click', ev => { const t = ev.target.closest('[data-tmre],[data-tmview],[data-tmdl],[data-tmrem],[data-tmgive]'); if(!t || window.VIEWAS) return; const x = t.dataset;
    if(x.tmre) return openRe(x.tmre); if(x.tmview) return view(x.tmview); if(x.tmdl) return openDl(x.tmdl);
    if(x.tmrem){ hub.api('team', {method: 'POST', body: JSON.stringify({action: 'remind', id: x.tmrem})}).then(r => toast(r.told ? 'Reminded' : 'They have no phone notifications on')).catch(err => toast(err.message)); return; }
    if(x.tmgive && window.TODAY && TODAY.jobSheet){ TODAY.jobSheet(null, x.tmgive); } });

  /* ---------- Settings › Team duties ---------- */
  let SR = 'acct';
  function settingsPage(){ if(!isDir()) return '<p class="empty">Director only.</p>'; const set = (typeof settingsKV === 'function' ? settingsKV() : HD.settings) || {}, L = D().conf(set, SR);
    return `<h2 class="sec-h">Team duties</h2><p class="sec-p">What each role must do, and by when. A missed duty goes to your Needs attention. The Hub checks them from what's recorded, so nobody ticks them by hand.</p>
      <div class="chips">${Object.entries(D().ROLES).map(([k, l]) => `<button type="button" class="chip${SR === k ? ' on' : ''}" data-tdr="${k}">${l}</button>`).join('')}</div>
      <div class="card">${L.map(d => `<div class="tm-dr"><span>${e(d.n)}<small>${e(d.u)}</small></span><input class="in" data-tdv="${d.id}" value="${e(d.v)}"${/by$|at$/.test(d.u) && /:/.test(String(d.v)) ? ' type="time"' : ' inputmode="numeric"'}><button type="button" class="lp-sw${d.on ? ' on' : ''}" data-tdo="${d.id}" role="switch" aria-checked="${d.on}" aria-label="${e(d.n)}"></button></div>`).join('')}</div>
      <button class="btn n" id="tdSave">Save</button>`; }
  const saveD = (patch) => { const set = (typeof settingsKV === 'function' ? settingsKV() : HD.settings) || {}, t = JSON.parse(JSON.stringify(set.team || {})); t.duties = t.duties || {}; t.duties[SR] = Object.assign({}, t.duties[SR] || {}, patch); saveSettings({team: t}); T = null; };
  document.addEventListener('click', ev => { const t = ev.target.closest('[data-tdr],[data-tdo],#tdSave'); if(!t) return;
    if(t.dataset.tdr){ SR = t.dataset.tdr; return re(); }
    if(t.dataset.tdo){ const cur = D().conf(settingsKV(), SR).find(d => d.id === t.dataset.tdo); saveD({[cur.id]: {on: !cur.on, v: cur.v}}); return re(); }
    if(t.id === 'tdSave'){ const p = {}; document.querySelectorAll('[data-tdv]').forEach(i => { const cur = D().conf(settingsKV(), SR).find(d => d.id === i.dataset.tdv); p[cur.id] = {on: cur.on, v: /:/.test(i.value) ? i.value : +i.value}; }); saveD(p); return re(); } });

  /* the Director's Needs attention: one line per missed duty */
  function needs(){ if(!isDir()) return []; load(); return ((T && T.people) || []).flatMap(p => p.duties.filter(d => d.st === 'bad').map(d => ({p, d}))); }
  return {page, settingsPage, strip, needs, load};
})();

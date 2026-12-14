/* LHQ Hub › Programmes for LHQ (Mockup 42 frame 5, approved 9 Dec 2026). Requests waiting for a quote (also in Needs attention),
   waiting for the parent's link, waiting for payment, and booked; Make the quote opens a quote filled in from the request.
   Groups: paid, waiting for payment and waiting for a quote per cohort and subject, so LHQ doesn't quote more families than
   there are places, and the tutor for each group (the group becomes a class). For the Director and admins with Quotes. */
window.PGMADM = (function(){
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'], day = d => { const [y, m, x] = String(d || '').split('-').map(Number); return x ? x + ' ' + MON[m - 1] : ''; };
  const may = () => isDir() || can('quotes');
  const R = () => store.get('lhq_preq', {}) || {};
  const docs = () => (typeof saved !== 'undefined' ? saved : []).filter(d => d && !d.del);
  const progs = () => PGM.list(settingsKV()).filter(p => p.fam === 'req');
  const ago = at => { const h = Math.floor((Date.now() - at) / 36e5); return h < 1 ? 'just now' : h < 24 ? h + ' h ago' : h < 48 ? 'yesterday' : Math.floor(h / 24) + ' days ago'; };
  const waNo = v => { let d = String(v || '').replace(/\D/g, ''); if(d.startsWith('0')) d = '265' + d.slice(1); return d; };
  const left = (n, of) => `<span class="tag ${n <= 0 ? 'rd' : n <= 2 ? 'rd' : n <= 5 ? 'am' : 'ok'}">${n <= 0 ? 'Full' : n + ' of ' + of + ' left'}</span>`;
  const all = () => { const D = docs(); return Object.values(R()).filter(r => r && r.id).map(r => Object.assign({}, r, {S: PGM.reqState(r, D)})).filter(r => r.S.s !== 'cancel'); };
  let tab = {};

  /* Needs attention: requests waiting for a quote */
  function attention(){ if(!may() || !window.PGM) return []; const W = all().filter(r => r.S.s === 'new'); if(!W.length) return [];
    return [{w: 0, g: 'pgmq', s: {name: W.length === 1 ? `${W[0].student} · ${W[0].progName}` : `${W.length} programme requests to quote`}, href: W.length === 1 ? '#pgm/' + W[0].prog : '#pgm', ico: 'quote', col: '--am', sub: W.slice(0, 3).map(r => `${r.student} · ${r.subs.join(', ')}${r.call ? ' · call first' : ''}`).join(' · '), btn: W.length === 1 ? ['Make the quote', 'doc.html#new=quote&preq=' + W[0].id] : ['See them', '#pgm']}]; }

  function list(){ const A = all(), t = today();
    return `<div class="ph"><div class="tt"><h1>Programmes</h1><p>Requests, quotes and places</p></div>${isDir() ? '<div class="acts"><a class="btn" href="#set/progs">Settings</a></div>' : ''}</div>
      <div class="card">${progs().map(p => { const st = PGM.status(p, t), mine = A.filter(r => r.prog === p.id && (!st.run || r.run === st.run.id)), n = s => mine.filter(r => r.S.s === s).length;
        return `<a class="it" href="#pgm/${esc(p.id)}"><span class="t"><b>${esc(p.name)}</b><small>${st.run ? `${esc(st.run.name || 'Next run')} · ${day(st.run.from)} to ${day(st.run.to)} · ` : ''}${n('new')} to quote · ${n('quoted')} waiting for payment · ${n('paid')} booked</small></span><span class="tag ${st.k === 'open' ? 'ok' : st.k === 'soon' ? 'am' : ''}">${esc(st.k === 'soon' ? 'Opens ' + day(st.opens) : st.l)}</span></a>`; }).join('') || '<p class="empty">No programmes take requests yet. Set one up in Settings › Programmes.</p>'}</div>`; }

  function row(r){ const ph = r.par && r.par.phone, S = r.S, D = S.s === 'quoted' ? Math.floor((Date.now() - (r.at || 0)) / 864e5) : 0;
    const right = S.s === 'new' ? `<a class="btn sm n" href="doc.html#new=quote&preq=${esc(r.id)}">Make the quote</a>` : S.s === 'quoted' ? `<span class="tag ${D >= 3 ? 'rd' : 'am'}">${D >= 3 ? 'Chase' : 'Not paid'}</span>` : S.s === 'paid' ? '<span class="tag ok">Booked</span>' : S.s === 'exp' ? '<span class="tag rd">Link ended</span>' : '<span class="tag">With the parent</span>';
    return `<div class="it" style="flex-wrap:wrap"><span class="t"><b>${esc(r.student)}${r.year ? ' · ' + esc(r.year) : ''}${S.num ? ' · ' + esc(S.num) : ''}</b><small>${esc(r.subs.join(', '))} · ${esc(r.cohName)}${r.par && r.par.name ? ' · ' + esc(r.par.name) : ''}${r.by === 'student' ? ' · from ' + esc(String(r.student).split(' ')[0]) : r.by === 'parent' ? ' · booked by the parent' : ''}${r.via ? ' · via ' + esc(r.via) : ''} · ${ago(r.sentAt || r.at)}${r.call ? ' · <b>call first</b>' : ''}${r.note ? ' · “' + esc(r.note) + '”' : ''}</small></span>${right}
      ${S.s === 'new' || S.s === 'quoted' ? `<div style="display:flex;gap:6px;width:100%;margin-top:6px">${ph ? `<a class="btn sm" href="tel:+${waNo(ph)}">Call</a><a class="btn sm" href="https://wa.me/${waNo(ph)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}${r.call ? `<button type="button" class="btn sm" data-pgcalled="${esc(r.id)}">Called</button>` : ''}<button type="button" class="btn sm" data-pgx="${esc(r.id)}">Not going ahead</button></div>` : ''}</div>`; }

  function one(id, tb){ const p = progs().find(x => x.id === id); if(!p) return `<a class="crumb" href="#pgm">‹ Programmes</a><p class="empty">That programme doesn't take requests.</p>`;
    const t = today(), A = all().filter(r => r.prog === p.id), runs = p.runs.filter(r => A.some(x => x.run === r.id) || r === PGM.nextRun(p, t)), sel = tab[id + 'r'] && runs.find(r => r.id === tab[id + 'r']) || PGM.nextRun(p, t) || runs[runs.length - 1];
    tb = tb || 'req'; const M = sel ? A.filter(r => r.run === sel.id) : [];
    const head = `<a class="crumb" href="#pgm">‹ Programmes</a><div class="ph"><div class="tt"><h1>${esc(p.name)}</h1><p>${sel ? `${day(sel.from)} to ${day(sel.to)}${sel.name ? ' · ' + esc(sel.name) : ''}` : 'No run yet'}</p></div></div>
      ${runs.length > 1 ? `<label class="f"><span>Run</span><select class="in" data-pgrsel="${esc(id)}">${runs.map(r => `<option value="${esc(r.id)}"${r === sel ? ' selected' : ''}>${esc(r.name || 'Run')} · ${day(r.from)}</option>`).join('')}</select></label>` : ''}
      <div class="seg" style="display:flex"><a href="#pgm/${esc(id)}" class="${tb === 'req' ? 'on' : ''}">Requests</a><a href="#pgm/${esc(id)}/groups" class="${tb === 'groups' ? 'on' : ''}">Groups</a></div>`;
    if(!sel) return head + '<p class="empty">Add a run in Settings › Programmes.</p>';
    if(tb !== 'groups'){ const G = s => M.filter(r => r.S.s === s), sec = (h, L) => L.length ? `<div class="h2"><span>${h}</span><em>${L.length}</em></div><div class="card">${L.map(row).join('')}</div>` : '';
      return head + (sec('Waiting for a quote', G('new')) + sec('Waiting for payment', G('quoted')) + sec('With the parent', G('link').concat(G('exp'))) + sec('Booked', G('paid')) || '<p class="empty">No requests for this run yet.</p>'); }
    const TUT = (lines(settingsKV().tutors || '') || []).filter(Boolean), GR = store.get('lhq_pgrp', {}) || {};
    const subs = [...new Set((p.subs.length ? p.subs : []).concat(M.flatMap(r => r.subs)))];
    const rows = []; sel.coh.forEach(c => subs.forEach(s => { const of = r => r.coh === c.id && r.subs.some(x => SCHED.nk(x) === SCHED.nk(s)), paid = M.filter(r => of(r) && r.S.s === 'paid').length, wp = M.filter(r => of(r) && r.S.s === 'quoted').length, wq = M.filter(r => of(r) && r.S.s === 'new').length;
      if(!p.subs.length && !paid && !wp && !wq) return; const k = [p.id, sel.id, c.id, SCHED.nk(s)].join('|'), tu = (GR[k] || {}).tutor || '';
      rows.push(`<div class="it" style="flex-wrap:wrap"><span class="t"><b>${esc(s)} · ${esc(c.name)}</b><small>${paid} paid · ${wp} waiting for payment · ${wq} waiting for a quote</small><div style="height:8px;border-radius:9px;background:var(--line);overflow:hidden;margin-top:6px"><i style="display:block;height:100%;width:${Math.min(100, paid / p.cap * 100)}%;background:var(--accent)"></i></div></span>${left(p.cap - paid, p.cap)}
        ${paid || tu ? `<label class="f" style="width:100%;margin:8px 0 0"><span>Tutor · the group becomes a class</span><select class="in" data-pgtut="${esc(JSON.stringify({prog: p.id, run: sel.id, coh: c.id, sub: s}))}"><option value="">Not yet</option>${[...new Set(TUT.concat(tu ? [tu] : []))].map(x => `<option${x === tu ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label>` : ''}
        ${wp + wq > p.cap - paid && p.cap - paid >= 0 ? `<p class="note" style="margin:6px 0 0;color:var(--am)">${wp + wq} families waiting for ${Math.max(0, p.cap - paid)} place${p.cap - paid === 1 ? '' : 's'}: quote with care.</p>` : ''}</div>`); }));
    return head + `<div class="card">${rows.join('') || '<p class="empty">No groups yet: add subjects to the programme, or wait for requests.</p>'}</div><p class="sec-p">Families see places left after paid ones only. A group with a tutor and paid students becomes a class for logging sessions.</p>`; }

  function page(id, tb){ if(!may()) return '<p class="empty">For the Director and admins with Quotes.</p>'; if(!window.PGM) return '<p class="empty">Loading…</p>'; return id ? one(id, tb) : list(); }
  async function post(body, ok){ try{ await hub.api('pgmadm', {method: 'POST', body: JSON.stringify(body)}); toast(ok); await hub.pull(); render(); }catch(e){ toast(e.message); } }
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-pgx],[data-pgcalled]'); if(!b) return; e.preventDefault();
    if(b.dataset.pgcalled) return post({action: 'called', id: b.dataset.pgcalled}, 'Marked as called');
    const r = R()[b.dataset.pgx]; if(!r) return;
    openSheet(`<div class="hx"><h3>Not going ahead</h3><button class="ib" data-close>✕</button></div><p class="sp">${esc(r.student)} · ${esc(r.progName)} · ${esc(r.subs.join(', '))}</p><label class="f"><span>Why (for LHQ)</span><input class="in" id="pgxWhy" maxlength="200" placeholder="e.g. The parent chose the April holiday"></label><button class="btn n full" id="pgxGo">Not going ahead</button><p class="note">The family sees it’s no longer requested. Only paid places count, so no place is freed.</p>`);
    document.getElementById('pgxGo').onclick = () => { const why = document.getElementById('pgxWhy').value; closeSheet(); post({action: 'cancel', id: r.id, why}, 'Done'); }; });
  document.addEventListener('change', e => { const s = e.target; if(s.dataset && s.dataset.pgtut){ const g = JSON.parse(s.dataset.pgtut); post(Object.assign({action: 'tutor', tutor: s.value}, g), s.value ? 'The group is a class for ' + s.value : 'Tutor taken off'); }
    if(s.dataset && s.dataset.pgrsel){ tab[s.dataset.pgrsel + 'r'] = s.value; render(); } });
  return {page, attention};
})();

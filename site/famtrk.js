/* LHQ Hub › a student's printed trackers in their own app (Mockup 36): the pack to print, today's reviews and, when the tracker
   says the student marks their own, recording the ARS and SRA (optional, never a result). Also the L&S Coordinator's notes. */
window.FTRK = (function(){
  const e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const t0 = () => HD.today(), stu = () => (HD.me() || {}).role === 'student';
  const list = k => (k && k.trk || []).filter(T => !T.del);
  const today = k => { const t = t0(), out = []; list(k).forEach(T => T.topics.forEach((x, i) => TRK.dueDates(x, T).forEach((d, n) => { if(!(x.done || {})[n] && d <= t && d >= HD.addDays(t, -2)) out.push({T, x, i, n, d}); }))); return out; };
  function needs(k){ if(!window.TRK || !stu()) return []; return today(k).map(o => `<a class="it" href="#me/trk/${e(o.T.id)}"><span class="f-mk am">!</span><span class="t"><b>${e(o.x.t)} · Review ${o.n + 1}${o.d < t0() ? ' · late' : ''}</b><small>${e(o.T.sub || 'Tracker')} · ARS, then the SRA</small></span><span class="chev">›</span></a>`); }
  function notes(k){ const L = (k && k.lsn) || []; if(!L.length) return ''; return `<div class="h2">From LHQ</div><div class="card">${L.slice(0, 2).map(n => `<div class="it"><span class="f-mk bl">i</span><span class="t"><b>${e(n.text)}</b><small>${e((n.by || '').split(' ')[0])} · ${new Date(n.at).toLocaleDateString('en-GB', {day: 'numeric', month: 'short'})}</small></span></div>`).join('')}</div>`; }
  function card(k){ if(!window.TRK) return ''; const L = list(k); if(!L.length) return '';
    return `<div class="h2">Trackers</div><div class="card">${L.map(T => { const all = T.topics.length * 6, done = T.topics.reduce((a, x) => a + Object.keys(x.done || {}).length, 0); return `<a class="it" href="#me/trk/${e(T.id)}"><span class="t"><b>${e(T.sub || 'Tracker')}${T.src === 'marathon' ? ' · Marathon' : ''}</b><small>${T.topics.length} topics · ${done} of ${all} reviews in · ends ${TRK.fd(T.end || t0())}</small></span><span class="chev">›</span></a>`; }).join('')}</div>`; }
  function page(k, id){ const T = list(k).find(x => x.id === id); if(!T) return '<a class="crumb" href="#me/practice">‹ Practice</a><p class="empty">Not found.</p>'; const t = t0();
    return `<a class="crumb" href="#me/practice">‹ Practice</a><div class="ph"><div class="tt"><h1>${e(T.sub || 'Tracker')}${T.src === 'marathon' ? ' · Marathon' : ''}</h1><p>${T.topics.length} topics · at most ${T.cap} a day${T.self ? ' · you mark your own' : ' · your tutor marks'}</p></div><div class="acts"><button class="btn sm" data-ftp="${e(T.id)}">Print</button></div></div>
      ${T.self && stu() ? '<p class="note">Recording your marks is optional. It never counts as a result.</p>' : ''}
      <div class="card">${T.topics.map((x, i) => { const D = TRK.dueDates(x, T), nx = D.findIndex((d, n) => !(x.done || {})[n]); return `<div class="it"><span class="t"><b>${e(x.t)}</b><small>${nx < 0 ? 'all done ✓' : 'Review ' + (nx + 1) + ' · ' + (D[nx] === t ? 'today' : D[nx] < t ? 'was ' + TRK.fd(D[nx]) : TRK.fw(D[nx]))} · ${Object.keys(x.done || {}).length} of 6 in</small></span>${nx >= 0 && stu() && D[nx] <= HD.addDays(t, 1) ? `<button class="btn sm" data-frec="${e(T.id)}|${i}|${nx}">${T.self ? 'Record' : 'Move'}</button>` : ''}</div>`; }).join('')}</div>`; }
  function recSheet(T, i, n){ const x = T.topics[i];
    openSheet(`<div class="hx"><h3>${e(x.t)} · Review ${n + 1}</h3><button class="ib" data-close>✕</button></div>
      ${T.self ? `<div class="r2"><label class="f"><span>ARS</span><div style="display:flex;gap:6px;align-items:center"><input class="in" id="frA" inputmode="decimal"> of <input class="in" id="frAo" inputmode="decimal"></div></label><label class="f"><span>SRA</span><div style="display:flex;gap:6px;align-items:center"><input class="in" id="frS" inputmode="numeric"> of <input class="in" id="frSo" inputmode="numeric" value="10"></div></label></div>
      <label class="f"><span>Did it on</span><input class="in" type="date" id="frOn" value="${t0()}"></label><button class="btn n full" id="frGo" style="margin-top:10px">Save</button>` : ''}
      <label class="f" style="margin-top:10px"><span>Can't do it then? Move it to</span><input class="in" type="date" id="frTo" value="${HD.addDays(t0(), 1)}" min="${t0()}"></label><button class="btn full" id="frMv">Move</button>`);
    const v = id => (document.getElementById(id) || {}).value, post = async body => { try{ await hub.api('trk', {method: 'POST', body: JSON.stringify(Object.assign({id: T.id, i, n}, body))}); closeSheet(); toast('Saved'); if(window.FAM) await FAM.refresh(); }catch(err){ toast(err.message); } };
    const g = document.getElementById('frGo'); if(g) g.onclick = () => post({action: 'mark', ars: v('frA'), arsOf: v('frAo'), sra: v('frS'), sraOf: v('frSo'), on: v('frOn')});
    document.getElementById('frMv').onclick = () => post({action: 'move', to: v('frTo')}); }
  document.addEventListener('click', ev => { const b = ev.target.closest('[data-frec],[data-ftp]'); if(!b || !window.FAM) return; const k = FAM.kid(); if(!k) return;
    if(b.dataset.ftp){ const T = list(k).find(x => x.id === b.dataset.ftp); if(!T) return; const w = window.open('', '_blank'); if(!w) return toast('Allow pop-ups to print'); w.document.write(TRK.packHTML(T, {today: t0()})); w.document.close(); return; }
    const [id, i, n] = b.dataset.frec.split('|'), T = list(k).find(x => x.id === id); if(T) recSheet(T, +i, +n); });
  return {needs, card, page, notes};
})();

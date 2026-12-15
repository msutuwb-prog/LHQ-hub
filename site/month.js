/* LHQ Hub › sessions this month (D3, 11 Dec 2026), for each tutor and for LHQ. Browser only, after schedule.js.
   Planned: every session on the current tuition cards this calendar month (one per student and subject), so it rises as soon as
   a student is put on a card, and falls when a card ends early or LHQ closes. Covered: logged as taught (present or late).
   Missed: logged absent or cancelled, and owed (decided 11 Dec). Should be at: the sessions planned before today.
   On track when covered has reached that; otherwise behind by the gap (missed + not logged yet). */
(function(G){
  const nk = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const TAUGHT = ['attended', 'late', 'present'];
  function blank(){ return {planned: 0, expected: 0, covered: 0, missed: 0, nolog: 0, left: 0, behind: 0}; }
  function calc(cards, entries, t, o = {}){
    const S = G.SCHED, from = o.from || t.slice(0, 8) + '01', to = o.to || new Date(Date.UTC(+t.slice(0, 4), +t.slice(5, 7), 0)).toISOString().slice(0, 10);
    const all = blank(), by = {}, B = n => { const k = nk(n) || '—'; if(!by[k]) by[k] = Object.assign(blank(), {tutor: n || 'No tutor'}); return by[k]; };
    const keep = n => !o.tutor || nk(n) === nk(o.tutor);
    /* only logs of planned sessions count (15 Dec): a make-up or an extra session isn't "covered" against the plan, so covered can't pass planned */
    const plan = new Map();
    S.sessions((cards || []).filter(c => c && !c.del && (c.type || 'card') === 'card'), from, to).filter(x => !x.cx && keep(x.tutor)).forEach(x => {
      plan.set(x.k + '|' + x.date, x); [all, B(x.tutor)].forEach(r => { r.planned++; if(x.date < t) r.expected++; }); });
    const seen = new Set();
    (entries || []).filter(e => e && !e.x && e.ty === 's' && e.d >= from && e.d <= t).forEach(e => { const id = e.k + '|' + e.d, x = plan.get(id); if(!x || seen.has(id)) return;
      const k = TAUGHT.includes(e.a) ? 'covered' : (e.a === 'absent' || e.a === 'cancelled') ? 'missed' : null; if(!k) return; seen.add(id);
      [all, B(x.tutor)].forEach(r => { r[k]++; if(e.d === t) r.expected++; }); });
    const fin = r => { r.left = Math.max(0, r.planned - r.covered - r.missed); r.behind = Math.max(0, r.expected - r.covered); r.nolog = Math.max(0, r.expected - r.covered - r.missed); return r; };
    fin(all); Object.values(by).forEach(fin);
    return {all, by: Object.values(by).filter(r => r.planned || r.covered || r.missed).sort((a, b) => b.behind - a.behind || a.tutor.localeCompare(b.tutor)), month: from.slice(0, 7)};
  }
  const MON = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  /* "December · 226 planned · 140 covered · 86 left" and its status */
  function line(r, t){ return `${MON[+t.slice(5, 7) - 1]} · ${r.planned} planned · ${r.covered} covered · ${r.left} left`; }
  function status(r){ if(!r.planned && !r.covered) return ['Nothing planned', 'gr'];
    return r.behind ? [`Behind by ${r.behind}`, 'am', [r.missed ? `${r.missed} missed (owed)` : '', r.nolog ? `${r.nolog} not logged yet` : ''].filter(Boolean).join(' · ')] : ['On track', 'ok', `should be at ${r.expected} by today`]; }
  G.MONTH = {calc, line, status};
})(typeof window !== 'undefined' ? window : globalThis);

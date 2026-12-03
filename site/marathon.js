/* LHQ Hub › Marathon (Mockup 29, approved 3 Dec 2026). Browser, server and the public page (same file).
   Its own programme, apart from term to term and Fast Track. For now IGCSE: Maths, Chemistry, Physics.
   Each weekend every subject runs its full schedule at the same time (Saturday 8:00–15:00, Sunday 10:00–15:00,
   50 minutes and 10-minute breaks), each slot with a topic, in person and online at the same time with different
   tutors (one tutor per subject and mode for the whole weekend). 10 places each. Paying holds the place: places go
   to whoever pays first; part payments hold sessions in date order. Pamphlets are named compilations of a chapter.
   kv lhq_mara: {runs: {id: {id, name, lv, sats: [YYYY-MM-DD], sat: [s, e], sun: [s, e], len, brk, cap: {ip, on}, price: {ip, on},
     subs: [{sub, tip, ton, list: [topics]}], pams: [{id, name, kind, sub, ch, tks: [], price}], top: {"date|s|sub": topic}, links: {"date|sub": url},
     st: draft|pub, pubAt, at, by}}}
   kv lhq_mbk (bookings, made by the public page): {id: {id, run, student, yr, school, phone, email, par: {name, phone, email},
     items: [{k, mode}], pams: [id], inv (number), invId, at, ip, moved: [..], wait: [k|mode]}} */
(function(G){
  const nk = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const num = v => { const n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; };
  const mins = t => { const m = /^(\d{1,2}):(\d{2})/.exec(String(t || '')); return m ? +m[1] * 60 + +m[2] : 0; }, hm = n => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
  const addD = (d, n) => { const [y, m, dd] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd + n)).toISOString().slice(0, 10); };
  const SUBS = ['Mathematics', 'Chemistry', 'Physics'];
  const DEF = {lv: 'IGCSE', sat: ['08:00', '15:00'], sun: ['10:00', '15:00'], len: 50, brk: 10, cap: {ip: 10, on: 10}, price: {ip: 15000, on: 12000}, pamPrice: 25000};
  const MODE = {ip: 'In person', on: 'Online'};
  /* the slots of a day: start every (len + brk) minutes while the session ends by the closing time */
  const slotsOf = (r, which) => { const [a, b] = (which === 'sun' ? r.sun : r.sat) || DEF[which]; const L = []; for(let t = mins(a); t + (+r.len || 50) <= mins(b); t += (+r.len || 50) + (+r.brk || 10)) L.push(hm(t)); return L; };
  const days = r => (r.sats || []).flatMap(s => [{d: s, w: 'sat'}, {d: addD(s, 1), w: 'sun'}]);
  const key = (d, s, sub) => `${d}|${s}|${nk(sub)}`;
  /* every session of a run (one per subject, date and slot; it runs in both modes) */
  function sessions(r){ const out = [];
    days(r).forEach(D => slotsOf(r, D.w).forEach(s => (r.subs || []).forEach(x => { const k = key(D.d, s, x.sub);
      out.push({k, d: D.d, w: D.w, s, e: hm(mins(s) + (+r.len || 50)), sub: x.sub, topic: (r.top || {})[k] || '', tip: x.tip || '', ton: x.ton || '', wk: (r.sats || []).indexOf(D.w === 'sat' ? D.d : addD(D.d, -1))}); })));
    return out; }
  const priceOf = (r, mode) => +((r.price || DEF.price)[mode]) || 0;
  /* what's been paid on an invoice: the most a receipt says has been paid in total */
  function paidOf(invNo, docs){ const inv = (docs || []).find(d => d && !d.del && d.type === 'invoice' && nk(d.number) === nk(invNo)); if(!inv) return 0;
    const R = (docs || []).filter(d => d && !d.del && d.type === 'receipt' && nk(d.ref) === nk(invNo)); return Math.max(num(inv.paid), R.reduce((m, x) => Math.max(m, num(x.prevPaid) + num(x.received)), 0)); }
  /* which booked sessions are held: paid ones, in date order, as far as the money goes; then pamphlets */
  function held(r, bk, docs){ let left = paidOf(bk.inv, docs); const S = new Map(sessions(r).map(x => [x.k, x]));
    const its = (bk.items || []).filter(i => S.has(i.k)).slice().sort((a, b) => a.k.localeCompare(b.k)), out = new Set();
    its.forEach(i => { const p = priceOf(r, i.mode); if(left + 0.5 >= p){ out.add(i.k + '|' + i.mode); left -= p; } });
    return out; }
  /* places: per session and mode, who's held (paid) and who's booked but not paid */
  function places(r, B, docs){ const P = {}; (B || []).filter(b => b && b.run === r.id && !b.del).forEach(b => { const H = held(r, b, docs);
      (b.items || []).forEach(i => { const k = i.k + '|' + i.mode; P[k] = P[k] || {paid: [], unpaid: []}; (H.has(k) ? P[k].paid : P[k].unpaid).push(b); }); });
    return P; }
  const capOf = (r, mode) => +((r.cap || DEF.cap)[mode]) || 10;
  /* the topic list for a subject: the run's own list, or the Hub's IGCSE topics */
  function topicsOf(r, sub){ const x = (r.subs || []).find(y => nk(y.sub) === nk(sub)); if(x && (x.list || []).length) return x.list;
    const T = (G.TOPICS || {})[r.lv || 'IGCSE'] || {}, k = Object.keys(T).find(n => nk(n) === nk(sub)) || Object.keys(T).find(n => nk(n).startsWith(nk(sub))); const L = k && T[k] && T[k].topics || [];
    return L.flatMap(t => typeof t === 'string' ? [t] : t && t.t ? ((t.sub || []).length ? t.sub.map(y => y.t || String(y)) : [t.t]) : []); }
  /* the chapter a topic belongs to (for pamphlets) */
  function chapterOf(r, sub, tk){ const T = (G.TOPICS || {})[r.lv || 'IGCSE'] || {}, k = Object.keys(T).find(n => nk(n) === nk(sub)); const L = k && T[k] && T[k].topics || []; const c = L.find(t => t && t.sub && t.sub.some(y => nk(y.t) === nk(tk))); return c ? c.t : ''; }
  G.MARA = {chapterOf, DEF, SUBS, MODE, slotsOf, days, key, sessions, priceOf, paidOf, held, places, capOf, topicsOf, mins, hm, addD, nk};
})(typeof window !== 'undefined' ? window : globalThis);

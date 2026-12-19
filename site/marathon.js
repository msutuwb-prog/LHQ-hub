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
  /* Mockup 32c: in person and online run their own topics at the same time. r.topm["k|ip"] / ["k|on"]; r.top[k] (older runs) is both.
     A cancelled box (r.cx["k|mode"]) has no session. */
  const topOf = (r, k, m) => { if((r.cx || {})[k + '|' + m]) return ''; const T = r.topm || {}; return Object.prototype.hasOwnProperty.call(T, k + '|' + m) ? T[k + '|' + m] || '' : (r.top || {})[k] || ''; };
  /* every time slot of a run per subject (k), with each mode's topic */
  /* worked out once per run until the run changes (15 Dec): pages and payslips ask for the same run's sessions many times */
  const SC = new WeakMap(), fp = r => JSON.stringify([r.sats, r.sat, r.sun, r.len, r.subs, r.topm, r.top, r.cx]);
  function sessions(r){ const f = fp(r), c = SC.get(r); if(c && c.f === f) return c.out; const out = sessions0(r); SC.set(r, {f, out}); return out; }
  function sessions0(r){ const out = [];
    days(r).forEach(D => slotsOf(r, D.w).forEach(s => (r.subs || []).forEach(x => { const k = key(D.d, s, x.sub), top = {ip: topOf(r, k, 'ip'), on: topOf(r, k, 'on')};
      out.push({k, d: D.d, w: D.w, s, e: hm(mins(s) + (+r.len || 50)), sub: x.sub, top, topic: top.ip || top.on, tip: x.tip || '', ton: x.ton || '', wk: (r.sats || []).indexOf(D.w === 'sat' ? D.d : addD(D.d, -1))}); })));
    return out; }
  /* every session: one per time slot, subject and mode, with its own topic and tutor */
  const slots = r => sessions(r).flatMap(x => ['ip', 'on'].map(m => ({id: x.k + '|' + m, k: x.k, mode: m, d: x.d, w: x.w, s: x.s, e: x.e, sub: x.sub, topic: x.top[m], tutor: m === 'ip' ? x.tip : x.ton, wk: x.wk})));
  /* the topics as one map, so editing writes per mode (older runs are converted on the first edit) */
  const topm = r => { const T = Object.assign({}, r.topm || {}); if(!r.topm) Object.entries(r.top || {}).forEach(([k, v]) => { if(v){ T[k + '|ip'] = v; T[k + '|on'] = v; } }); return T; };
  /* a weekend is ready to publish when every box has a topic (or is cancelled) and each subject has both tutors */
  function ready(r, wk){ const S = slots(r).filter(x => x.wk === wk); return !!S.length && S.every(x => x.topic || (r.cx || {})[x.id]) && (r.subs || []).every(x => x.tip && x.ton); }
  const pubW = r => r.st === 'pub' ? (Array.isArray(r.pubW) ? r.pubW : (r.sats || [])) : [];
  /* topic library (Mockup 32): parts defined once and used every run. lib: {"IGCSE|mathematics": [{id, name, title, ch, syl, obj: [], know, bring, pam, pages, st: draft|review|ok, by, at}]} */
  const libOf = (K, lv, sub) => ((K && K.lib) || {})[(lv || 'IGCSE') + '|' + nk(sub)] || [];
  const partOf = (K, lv, sub, name) => libOf(K, lv, sub).find(p => nk(p.name) === nk(name)) || null;
  /* reviews: the Learn & Study spacing for Marathon (Learning Day, then 2, 5, 14 and 45 days) */
  const REV = [0, 2, 5, 14, 45];   // Marathon uses the Term to term spacing (18 Dec); Settings › SRAs can change it
  const revDates = (d, iv) => (Array.isArray(iv) && iv.length ? iv : (G.SRA && G.SRA.conf && G.SRA.conf().seq && G.SRA.conf().seq.mara) || REV).map(n => addD(d, +n || 0));
  /* live changes (Mockup 32d): proposals until Thursday 18:00, replies by Friday 18:00 (Settings › Marathon › Changes) */
  const CHG = {pDay: -2, pAt: '18:00', rDay: -1, rAt: '18:00', silent: true, one: true, offer: true, sugg: '08:00', direct: false};
  const chgConf = set => Object.assign({}, CHG, ((set || {}).mara || {}).chg || {});
  const satOf = d => { const w = new Date(d + 'T12:00:00Z').getUTCDay(); return w === 0 ? addD(d, -1) : d; };
  const stamp = (d, at) => d + 'T' + (at || '18:00');
  const propUntil = (d, set) => { const c = chgConf(set); return stamp(addD(satOf(d), +c.pDay), c.pAt); };
  const replyBy = (d, set) => { const c = chgConf(set); return stamp(addD(satOf(d), +c.rDay), c.rAt); };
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
  /* what each invoice has had paid, for all invoices at once (one pass over the documents, not one per booking) */
  function paidMap(docs){ const inv = new Map(), rc = new Map();
    (docs || []).forEach(d => { if(!d || d.del) return; if(d.type === 'invoice') inv.set(nk(d.number), d); else if(d.type === 'receipt' && d.ref){ const k = nk(d.ref); rc.set(k, Math.max(rc.get(k) || 0, num(d.prevPaid) + num(d.received))); } });
    return k => { const i = inv.get(nk(k)); return i ? Math.max(num(i.paid), rc.get(nk(k)) || 0) : 0; }; }
  function places(r, B, docs){ const P = {}, pm = paidMap(docs), S = new Map(sessions(r).map(x => [x.k, x]));
    const heldF = bk => { let left = pm(bk.inv); const its = (bk.items || []).filter(i => S.has(i.k)).slice().sort((a, b) => a.k.localeCompare(b.k)), out = new Set();
      its.forEach(i => { const p = priceOf(r, i.mode); if(left + 0.5 >= p){ out.add(i.k + '|' + i.mode); left -= p; } }); return out; };
    (B || []).filter(b => b && b.run === r.id && !b.del).forEach(b => { const H = heldF(b);
      (b.items || []).forEach(i => { const k = i.k + '|' + i.mode; P[k] = P[k] || {paid: [], unpaid: []}; (H.has(k) ? P[k].paid : P[k].unpaid).push(b); }); });
    return P; }
  const capOf = (r, mode) => +((r.cap || DEF.cap)[mode]) || 10;
  /* the topic list for a subject: the run's own list, or the Hub's IGCSE topics */
  function topicsOf(r, sub){ const x = (r.subs || []).find(y => nk(y.sub) === nk(sub)); if(x && (x.list || []).length) return x.list;
    const T = (G.TOPICS || {})[r.lv || 'IGCSE'] || {}, k = Object.keys(T).find(n => nk(n) === nk(sub)) || Object.keys(T).find(n => nk(n).startsWith(nk(sub))); const L = k && T[k] && T[k].topics || [];
    return L.flatMap(t => typeof t === 'string' ? [t] : t && t.t ? ((t.sub || []).length ? t.sub.map(y => y.t || String(y)) : [t.t]) : []); }
  /* the chapter a topic belongs to (for pamphlets) */
  function chapterOf(r, sub, tk){ const T = (G.TOPICS || {})[r.lv || 'IGCSE'] || {}, k = Object.keys(T).find(n => nk(n) === nk(sub)); const L = k && T[k] && T[k].topics || []; const c = L.find(t => t && t.sub && t.sub.some(y => nk(y.t) === nk(tk))); return c ? c.t : ''; }
  G.MARA = {topOf, slots, topm, ready, pubW, libOf, partOf, REV, revDates, CHG, chgConf, satOf, propUntil, replyBy, chapterOf, DEF, SUBS, MODE, slotsOf, days, key, sessions, priceOf, paidOf, held, places, capOf, topicsOf, mins, hm, addD, nk};
})(typeof window !== 'undefined' ? window : globalThis);

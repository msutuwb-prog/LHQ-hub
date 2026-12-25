/* LHQ Hub demo, part 2 (Dec 2026): fills the features the first demo left empty, so every page can be tested.
   Runs after LHQDemo.build() and adds to what it made (previews only; everyone here is invented):
   every feature switched on for everyone; session logs back to the start of each card (not only the last 4 weeks);
   tutors who meet their KPIs and tutors who don't; observations and monthly reviews; a Marathon that has run (bookings,
   invoices and receipts, logs, ratings, day reports, a change) and one coming up; programmes with runs and requests;
   resource requests; content pieces at every step; intake and end-of-tuition reviews; Learn & Study starts; balances;
   items To decide (disputed sessions, make-ups to confirm, move requests, moved sessions); absence notices.
   No random draws: the same day gives the same demo. */
(function(){
  const DAY = 864e5, nk = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const at = d => new Date(d + 'T12:00:00').getTime(), addD = (d, n) => iso(new Date(at(d) + n * DAY));
  const h = (s, n) => { let x = 2166136261; s = String(s) + '|' + (n || 0); for(let i = 0; i < s.length; i++){ x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return (x >>> 0) % 1000 / 1000; };   // a fixed "random" number for a key
  const DN = {Su: 0, Mo: 1, Tu: 2, We: 3, Th: 4, Fr: 5, Sa: 6};
  const shift = (hm, n) => { const m = +hm.slice(0, 2) * 60 + +hm.slice(3, 5) + n; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  /* who meets their KPIs (good), who is close (mid) and who falls short (the rest, as the first demo made them) */
  const GOOD = ['ungweru kaonga', 'catherine mkwinda', 'emmanuel mkwamba', 'maureen story'], MID = ['chisomo banda', 'grace chinyama'];

  function add(D){
    const now = new Date(), t0 = iso(now), T = at(t0), docs = D.docs, kv = D.kv, logs = kv.lhq_logs.e, cards = docs.filter(d => d.type === 'card');
    const C = kv.lhq_counters, recs = kv.lhq_students;
    kv.lhq_makeups = kv.lhq_makeups || {};
    let uid = 0; const id = p => p + (++uid).toString(36).padStart(4, '0');

    /* ---- every feature on, for everyone it is for ---- */
    const F = (window.GATE && GATE.F) || [];
    kv.lhq_settings = Object.assign({}, kv.lhq_settings, {gate: Object.fromEntries(F.map(f => [f.k, {st: 'on', who: []}]))});

    /* ---- the default Term 1 ends on 11 Dec: cards that run past it become Fast Track (they carry on through the holiday);
       two stay term to term, so a few sessions paid for after the term ends show as owed (the real case to settle) ---- */
    const cur = cards.filter(c => c.periodEnd >= t0 && c.periodStart <= t0);
    const tEnd = ((window.SCHED && SCHED.calOf({}).cal) || []).filter(p => p.kind === 'term' && p.from <= t0).map(p => p.to).sort().pop() || t0;
    let keep = 2; cur.forEach(c => { if(c.periodEnd > tEnd){ if(keep > 0 && (c.subjects || []).length < 3) keep--; else c.tt = 'fast'; } });

    /* ---- each card runs long enough for the sessions it was sold with (the first demo's 26-day periods were a session short) ---- */
    if(window.SCHED) cards.forEach(cd => { if(!cd.tt && cd.periodEnd > tEnd && cd.periodStart <= tEnd) return; for(let n = 0; n < 12; n++){ const P = SCHED.sessions([cd], cd.periodStart, cd.periodEnd, {});
      const short = (cd.subjects || []).some(sb => +sb.sessions > P.filter(p => p.k.endsWith('|' + nk(sb.name))).length); if(!short) break; cd.periodEnd = addD(cd.periodEnd, 1); } });

    /* ---- every planned session before today has a log (the first demo logs only the last 4 weeks); missed ones were made up ---- */
    const logged = new Set(Object.values(logs).filter(e => e && e.ty === 's').map(e => e.k + '|' + e.d)), yd = addD(t0, -1);
    if(window.SCHED) cards.forEach(card => { if(card.periodStart > yd) return; SCHED.sessions([card], card.periodStart, card.periodEnd < yd ? card.periodEnd : yd, {}).forEach(p => {
      if(!p.tutor || logged.has(p.k + '|' + p.date)) return; logged.add(p.k + '|' + p.date);
      const eid = id('do'), a = h(p.k + p.date) < .03 ? 'absent' : 'attended', e = {id: eid, k: p.k, st: p.student, sub: p.sub, d: p.date, ty: 's', a, tp: [], at: at(p.date) + 6 * 3600e3, tutor: p.tutor};
      if(a !== 'absent'){ e.t1 = p.s; e.t2 = p.e; }
      logs[eid] = e;
      if(a === 'absent'){ const mid = id('mo'), md = addD(p.date, 2 + Math.floor(h(eid, 1) * 4)); kv.lhq_makeups[mid] = {id: mid, k: p.k, st: p.student, sub: p.sub, tutor: p.tutor, d: md, s: '15:00', e: '15:50', why: '', status: md < t0 ? 'ok' : 'asked', at: at(p.date) + DAY, by: p.tutor}; } }); });

    /* ---- tutors who meet their KPIs: on time, every session taught, a report every day they teach ---- */
    const subOf = e => { const c = cards.find(c => nk(c.student) === e.k.split('|')[0] && c.periodStart <= e.d && c.periodEnd >= e.d && (c.subjects || []).some(x => nk(x.name) === e.k.split('|')[1]));
      return c && c.subjects.find(x => nk(x.name) === e.k.split('|')[1]); };
    Object.values(logs).forEach(e => { if(!e || e.ty !== 's') return; const g = GOOD.includes(nk(e.tutor)), m = MID.includes(nk(e.tutor)); if(!g && !m) return;
      if(e.a === 'cancelled' && e.cb === 'tutor' && (g || h(e.id) < .5)){ e.a = 'attended'; delete e.cb; }
      if(e.t1 && (g || h(e.id, 1) < .6)){ const x = subOf(e); if(x && x.start && x.end){ const w = Object.keys(DN).find(y => DN[y] === new Date(at(e.d)).getDay()), tt = (x.times || {})[w] || {s: x.start, e: x.end}; e.t1 = tt.s; e.t2 = tt.e; } } });
    /* tutors who meet their KPIs book a make-up within 2 days of a missed session */
    Object.values(logs).filter(e => e && e.ty === 's' && !e.mk && (e.a === 'absent' || e.a === 'cancelled') && GOOD.includes(nk(e.tutor)) && e.d < t0).forEach(e => {
      if(Object.values(kv.lhq_makeups).some(m => m.k === e.k && iso(new Date(m.at || 0)) >= e.d && (m.at || 0) - at(e.d) <= 7 * DAY)) return;
      const mid = id('mk'), md = addD(e.d, 4); kv.lhq_makeups[mid] = {id: mid, k: e.k, st: e.st, sub: e.sub, tutor: e.tutor, d: md, s: '15:00', e: '15:50', why: 'Missed on ' + e.d, status: md < t0 ? 'ok' : 'asked', at: at(e.d) + DAY, by: e.tutor}; });
    /* logged on the day: at the end of the session's day (18:00); tutors who fall short log some the next day */
    Object.values(logs).forEach(e => { if(!e || e.ty !== 's' || e.d >= t0) return; const g = GOOD.includes(nk(e.tutor)), m = MID.includes(nk(e.tutor));
      e.at = at(e.d) + 6 * 3600e3 + (!g && h(e.id, 2) < (m ? .03 : .1) ? DAY : 0); if(e.c && !e.cf) e.c = e.at; });
    Object.values(kv.lhq_treps.e).forEach(r => { if(GOOD.includes(nk(r.tutor))) r.sent = r.at = at(r.d) + 2.5 * 3600e3; });
    const treps = kv.lhq_treps.e, have = new Set(Object.values(treps).map(r => nk(r.tutor) + '|' + r.d));
    Object.values(logs).forEach(e => { if(!e || e.ty !== 's' || e.d >= t0) return; const g = GOOD.includes(nk(e.tutor)) || (MID.includes(nk(e.tutor)) && h(e.tutor + e.d) < .7); const key = nk(e.tutor) + '|' + e.d;
      if(!g || have.has(key)) return; have.add(key); const rid = id('tq'); treps[rid] = {id: rid, tutor: e.tutor, d: e.d, sent: at(e.d) + 2.5 * 3600e3, at: at(e.d) + 2.5 * 3600e3, rate: 4, comment: '', req: []}; });
    Object.values(treps).forEach(r => { if(!r.comment && h(r.id) < .35) r.comment = ['Good sessions today; all on plan.', 'One student came late; we still finished the topic.', 'Need more graph paper.', 'Covered two SRAs and a past paper question.'][Math.floor(h(r.id, 2) * 4)]; });

    /* ---- observations and monthly reviews (Tutor KPIs) ---- */
    const tutorsAll = [...new Set(cards.flatMap(c => (c.subjects || []).map(x => x.tutor)).filter(Boolean))];
    const K = kv.lhq_kpi = Object.assign({obs: {}, rev: {}, left: {}}, kv.lhq_kpi), CR = (window.KPI && KPI.CRIT) || ['Prepared and on time', 'Explanations', 'Checks understanding', 'Student engagement', 'Uses SRAs and assessments', 'Time used well'];
    K.obs = K.obs || {}; K.rev = K.rev || {};
    const pm = iso(new Date(now.getFullYear(), now.getMonth() - 1, 1)).slice(0, 7);
    tutorsAll.forEach((tn, i) => { const g = GOOD.includes(nk(tn)), mine = Object.values(logs).filter(e => e.ty === 's' && e.tutor === tn && e.d < t0 && e.d >= addD(t0, -40) && e.a === 'attended');
      [0, 1].forEach(n => { const e = mine[Math.floor(mine.length * (n ? .25 : .8))]; if(!e) return; const oid = id('ob');
        K.obs[oid] = {id: oid, tutor: tn, d: e.d, st: e.st, sub: e.sub, md: n ? 'online' : 'in person', c: Object.fromEntries(CR.map((c, j) => [c, g ? 4 + (h(oid, j) < .5 ? 1 : 0) : 2 + Math.floor(h(oid, j) * 3)])), n: g ? 'Clear explanations; checked understanding with short questions.' : 'Started late; spend less time on recap and more on exam questions.', by: 'Wanangwa Msutu', at: at(e.d) + 5 * 3600e3}; });
      if(i % 2 === 0) K.rev[tn + '|' + pm] = {note: g ? 'A strong month. Keep the SRAs on their day.' : 'Sessions started late on several days. Arrive 10 minutes early.', focus: g ? 'Exam questions in the last 10 minutes' : 'Start on time', until: addD(t0, 20), by: 'Wanangwa Msutu', at: T - 8 * DAY, seen: i % 4 === 0 ? T - 6 * DAY : 0}; });

    /* ---- To decide: disputed sessions, make-ups to confirm, move requests, moved sessions, absence notices ---- */
    const recent = Object.values(logs).filter(e => e.ty === 's' && e.a === 'attended' && e.d < t0 && e.d >= addD(t0, -6)).sort((a, b) => a.d.localeCompare(b.d));
    recent.slice(0, 2).forEach((e, i) => { e.cf = {s: 'disputed', by: 'Parent of ' + e.st.split(' ')[0], from: 'the parent', at: at(e.d) + DAY, note: i ? 'The session ended 20 minutes early.' : 'My child says there was no session that day.', t1: e.t1 || '', t2: i && e.t2 ? shift(e.t2, -20) : '', step: 'lhq'}; e.c = at(e.d) + 19 * 3600e3; });
    recent.slice(2, 3).forEach(e => { e.cf = {s: 'disputed', step: 'tutor', by: e.st, from: e.st, at: at(e.d) + DAY, kind: 'time', t1: e.t1 || '', t2: e.t2 ? shift(e.t2, -15) : '', note: 'We stopped at quarter to.'}; });
    recent.slice(-4).forEach(e => { delete e.cf; e.c = T - 3600e3 * (2 + uid % 5); });   // waiting for the family to confirm
    const MU = kv.lhq_makeups; if(Object.values(MU).filter(m => m.status === 'asked').length < 2) Object.values(logs).filter(e => e.ty === 's' && e.a === 'absent' && e.d >= addD(t0, -7) && e.d < t0).slice(0, 3).forEach((e, i) => { const mid = id('mu'); MU[mid] = {id: mid, k: e.k, st: e.st, sub: e.sub, tutor: e.tutor, d: addD(t0, 2 + i), s: (15 + i) + ':00', e: (15 + i) + ':50', why: 'Missed on ' + e.d, status: 'asked', at: T - 3600e3 * (3 + i), by: e.tutor}; });
    const cc = cur.filter(c => c.subjects && c.subjects[0] && c.subjects[0].tutor && (c.subjects[0].days || []).length).slice(0, 6);
    const moves = kv.lhq_moves = {}, asks = kv.lhq_asks = {};
    cc.slice(0, 2).forEach((c, i) => { const x = c.subjects[0], d0 = x.days[0], to = Object.keys(DN).find(y => !x.days.includes(y) && y !== 'Su') || d0, mid = id('mv');
      moves[mid] = {id: mid, card: c.id, number: c.number, st: c.student, sub: x.name, tutor: x.tutor, from: {day: d0, s: x.start, e: x.end}, to: {day: to, s: '16:00', e: '17:00'}, n0: +x.sessions || 8, n1: +x.sessions || 8, by: x.tutor, at: T - (i + 1) * DAY, told: i ? {by: 'Catherine Mkwinda', at: T - DAY} : null}; });
    cc.slice(2, 5).forEach((c, i) => { const x = c.subjects[0], qid = id('q'); let d = t0; for(let n = 1; n < 10; n++){ const dd = addD(t0, n); if(x.days.some(y => DN[y] === new Date(at(dd)).getDay())){ d = dd; break; } }
      asks[qid] = {id: qid, k: nk(c.student) + '|' + nk(x.name), st: c.student, sub: x.name, d, s: x.start || '', why: ['A school trip that day', 'Mock exam at school', "I'm at a training course"][i], to: i === 1 ? null : {d: addD(d, 1), s: '16:00'}, scope: 'week', tutor: x.tutor, at: T - (i + 2) * 3600e3}; if(i === 2){ asks[qid].done = T - 3600e3; asks[qid].how = 'moved'; asks[qid].by = 'Catherine Mkwinda'; } });
    const NO = kv.lhq_notices = {}; cc.slice(0, 3).forEach((c, i) => { const x = c.subjects[0], nid = id('nt'); NO[nid] = {id: nid, st: nk(c.student), name: c.student, sub: x.name, k: nk(c.student) + '|' + nk(x.name), tutor: x.tutor, d: addD(t0, i), s: x.start || '', kind: i === 1 ? 'late' : 'abs', why: ['Unwell', 'Traffic', 'Family event'][i], mins: i === 1 ? 20 : 0, note: '', by: 'Parent of ' + c.student.split(' ')[0], role: 'parent', at: T - (3 - i) * 3600e3}; });

    /* ---- Marathon: one that has run (a few weekends ago) and one coming up ---- */
    if(window.MARA){ const M = window.MARA, sat = n => { const d = new Date(T); d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7) + 7 * n); return iso(d); };
      const TUT = {Mathematics: ['Ungweru Kaonga', 'Chisomo Banda'], Chemistry: ['Emmanuel Mkwamba', 'Dalitso Phiri'], Physics: ['Peter Mvula', 'Joseph Nkhoma']};
      const mkRun = (rid, name, sats, st) => { const r = {id: rid, name, lv: 'IGCSE', sats, sat: M.DEF.sat.slice(), sun: M.DEF.sun.slice(), len: 50, brk: 10, cap: Object.assign({}, M.DEF.cap), price: Object.assign({}, M.DEF.price), subs: M.SUBS.map(s => ({sub: s, tip: (TUT[s] || [])[0] || '', ton: (TUT[s] || [])[1] || '', list: []})), pams: [], topm: {}, links: {}, st, pubAt: T - 30 * DAY, at: T - 30 * DAY, by: 'Catherine Mkwinda'};
        M.sessions(r).forEach(x => { const L = M.topicsOf(r, x.sub), i = M.slotsOf(r, x.w).indexOf(x.s) + (x.w === 'sun' ? 7 : 0) + x.wk * 12; r.topm[x.k + '|ip'] = L[i % Math.max(1, L.length)] || 'Revision'; r.topm[x.k + '|on'] = L[(i + 3) % Math.max(1, L.length)] || 'Revision'; });
        r.pams = M.SUBS.map((s, i) => ({id: 'pm' + rid + i, name: s + ' · core topics', kind: 'sra', sub: s, ch: '', tks: M.topicsOf(r, s).slice(0, 4), price: M.DEF.pamPrice}));
        M.SUBS.forEach(s => { r.links[sats[0] + '|' + nk(s)] = 'https://meet.google.com/lhq-demo-' + s.slice(0, 3).toLowerCase(); }); return r; };
      const past = mkRun('mdemopast', 'IGCSE Marathon · November', [sat(-4), sat(-3)], 'pub'), next = mkRun('mdemonext', 'IGCSE Marathon · December', [sat(1), sat(2)], 'pub');
      kv.lhq_mara = {runs: {[past.id]: past, [next.id]: next}};
      const igs = Object.values(recs).filter(r => /IGCSE|Year 1[01]/.test(r.level || '')), EXT = ['Takondwa Phiri', 'Lusungu Banda', 'Chikumbutso Moyo', 'Faith Kalua', 'Mercy Zulu', 'Isaac Tembo'];
      const people = igs.slice(0, 12).map(r => ({student: r.name, yr: (r.level || 'Year 11').split(' · ')[0], school: r.school || '', phone: r.phone, par: {name: r.parent || '', phone: r.phone || '', email: r.email || ''}}))
        .concat(EXT.map((n, i) => ({student: n, yr: 'Year ' + (10 + i % 2), school: 'Kamuzu Academy', phone: '0888 40' + String(1000 + i * 37).slice(-4), par: {name: 'Parent of ' + n.split(' ')[0], phone: '0888 40' + String(1000 + i * 37).slice(-4), email: ''}})));
      const mbk = kv.lhq_mbk = {}, mlog = kv.lhq_mlog = {logs: {}, treps: {}, sreps: {}, revs: {}};
      [past, next].forEach((r, ri) => { const S = M.sessions(r);
        people.forEach((p, pi) => { if(ri === 1 && pi % 3 === 2) return; const mode = pi % 4 === 3 ? 'on' : 'ip', sub = M.SUBS[pi % 3], sub2 = M.SUBS[(pi + 1) % 3];
          const mine = S.filter(x => (x.sub === sub || (pi % 2 === 0 && x.sub === sub2)) && h(p.student + x.k) < (ri ? .35 : .45)).slice(0, 10); if(!mine.length) return;
          const items = mine.map(x => ({k: x.k, mode})), cost = items.reduce((a, i) => a + M.priceOf(r, i.mode), 0) + (pi % 5 === 0 ? M.DEF.pamPrice : 0);
          const n = ++C.invoice, num = 'INV-' + String(n).padStart(4, '0'), invId = 'mdinv' + ri + pi, bid = 'mbk' + ri + pi, bAt = (ri ? T - (6 - pi % 5) * DAY : at(r.sats[0]) - (9 - pi % 6) * DAY), pd = iso(new Date(bAt));
          const paid = ri === 0 ? cost : pi % 4 === 1 ? 0 : pi % 4 === 2 ? Math.round(cost / 2 / 1000) * 1000 : cost;
          const base = {name: p.par.name || p.student, student: p.student, level: p.yr + ' · IGCSE', address: '', email: p.par.email || '', phone: p.phone, forWhat: r.name, periodStart: r.sats[0], periodEnd: M.addD(r.sats[r.sats.length - 1], 1), period: '',
            items: [{desc: r.name + ' · ' + items.length + ' sessions (' + M.MODE[mode] + ')', days: '', sessions: String(items.length), cost: String(M.priceOf(r, mode))}].concat(pi % 5 === 0 ? [{desc: 'Pamphlet · ' + sub + ' core topics', days: '', sessions: '1', cost: String(M.DEF.pamPrice)}] : []),
            discType: 'pct', discValue: '', discReason: '', method: 'Airtel Money', school: p.school, exam: '', where: '', cardNote: '', subjects: [], intake: '', checklistId: '', incOff: [], plan: '', plan1: '', plan2: '', noInstLine: false, mara: r.id, mbk: bid};
          docs.push(Object.assign({}, base, {id: invId, type: 'invoice', number: num, date: pd, dueDate: pd, ref: '', paid: paid ? String(paid) : '', received: '', prevPaid: '', payRef: '', receivedBy: '', savedAt: bAt, createdBy: 'Marathon booking page', updatedBy: 'Benjamin Msutu', updatedAt: bAt, log: [{a: 'created', by: 'Marathon booking page', at: bAt, from: ''}], total: cost}));
          if(paid){ const rn = ++C.receipt; docs.push(Object.assign({}, base, {id: 'mdrct' + ri + pi, type: 'receipt', number: 'RCT-' + String(rn).padStart(4, '0'), date: iso(new Date(bAt + DAY)), dueDate: '', ref: num, paid: '', received: String(paid), receivedAmt: paid, prevPaid: '', payRef: 'AM' + (70000000 + pi * 7919 + ri), receivedBy: 'Benjamin Msutu', savedAt: bAt + DAY, createdBy: 'Benjamin Msutu', updatedBy: 'Benjamin Msutu', updatedAt: bAt + DAY, log: [{a: 'created', by: 'Benjamin Msutu', at: bAt + DAY, from: num}], total: cost})); }
          mbk[bid] = {id: bid, run: r.id, student: p.student, yr: p.yr, school: p.school, phone: p.phone, email: p.par.email, par: p.par, items, pams: pi % 5 === 0 ? [r.pams[pi % 3].id] : [], inv: num, invId, at: bAt, ip: ''}; });
        if(ri) return;
        /* the run that has happened: tutors' logs and day reports, students' ratings and confirmations, reviews */
        const P = M.places(r, Object.values(mbk), docs);
        M.slots(r).forEach(x => { const pl = (P[x.id] || {}).paid || []; if(!pl.length) return; const attd = {}; pl.forEach(b => { const v = h(b.id + x.id); attd[b.id] = v < .08 ? 'absent' : v < .16 ? 'late' : 'here'; });
          const late = h(x.id, 3) < (GOOD.includes(nk(x.tutor)) ? .05 : .3); mlog.logs[x.id] = {att: attd, cov: h(x.id, 4) < .8 ? 'all' : 'most', miss: [], t1: late ? shift(x.s, 9) : x.s, t2: x.e, by: x.tutor, at: at(x.d) + 8 * 3600e3};
          pl.forEach(b => { if(attd[b.id] === 'absent') return; const sk = nk(b.student) + '|' + x.d, s = mlog.sreps[sk] = mlog.sreps[sk] || {conf: {}, ans: {}, day: {}, at: at(x.d) + 10 * 3600e3};
            s.conf[x.id] = h(b.id + x.id, 5) < .95 ? 'yes' : 'no'; const rt = Math.max(2, Math.min(5, Math.round(3 + h(b.id + x.id, 6) * 2.4 - (late ? .8 : 0))));
            s.ans[x.id] = Object.assign({rate: rt}, h(b.id + x.id, 7) < .3 ? {com: ['Clear examples, thank you.', 'A bit fast near the end.', 'More past paper questions please.', 'The online sound cut out twice.'][Math.floor(h(b.id + x.id, 8) * 4)]} : {});
            if(h(sk, 9) < .25) s.day.imp = 'More breaks between Physics and Maths.'; }); });
        [...new Set(M.slots(r).filter(x => mlog.logs[x.id]).map(x => x.tutor + '|' + x.d))].forEach(k => { const [tn, d] = k.split('|'); if(h(k) < .12) return; mlog.treps[k] = {ans: {pace: h(k, 1) < .7 ? 'Right' : 'Too fast', chal: h(k, 2) < .6 ? ['None'] : ['Late students'], next: h(k, 3) < .4 ? 'Start Sunday with a recap quiz.' : '', note: ''}, flags: [], at: at(d) + 8.5 * 3600e3}; });
        Object.values(mbk).filter(b => b.run === r.id).slice(0, 6).forEach((b, i) => { const x = M.slots(r).find(s => b.items.some(it => it.k + '|' + it.mode === s.id)); if(!x) return;
          mlog.revs[nk(b.student) + '|' + x.id] = {1: {ars: 3 + i % 3, arsOf: 5, sra: 6 + i % 4, sraOf: 10, gaps: i % 2 ? 'Units and significant figures' : '', at: at(x.d) + DAY}}; }); });
      /* a change waiting for replies on the coming run */
      const nx = M.slots(next).find(x => x.sub === 'Chemistry' && x.mode === 'ip'), nx2 = nx && M.slots(next).find(x => x.d === nx.d && x.sub === 'Chemistry' && x.mode === 'ip' && x.s !== nx.s);
      if(nx && nx2) kv.lhq_mchg = {chdemo1: {id: 'chdemo1', run: next.id, kind: 'move', from: nx.id, to: nx2.k, toS: nx2.s, topic: nx.topic, why: 'The lab is booked that hour.', d: nx.d, by: 'Emmanuel Mkwamba', st: 'sent', rep: {}, clash: [], at: T - 5 * 3600e3}};
    }

    /* ---- programmes: Holiday Tuition now and Fast Track in January, with requests ---- */
    if(window.PGM){ const L = PGM.list({}).map(p => JSON.parse(JSON.stringify(p)));
      const ht = L.find(p => p.id === 'ht'), ft = L.find(p => p.id === 'ft');
      if(ht){ ht.fee = 150000; ht.subs = ['Mathematics', 'Physics', 'Chemistry', 'English']; ht.runs = [{id: 'htdec', name: 'December holiday', from: addD(t0, 3), to: addD(t0, 14), coh: [{id: 'm', name: 'Morning', s: '08:00', e: '11:00'}, {id: 'a', name: 'Afternoon', s: '13:00', e: '16:00'}]}]; }
      if(ft){ ft.runs = [{id: 'ftjan', name: 'January intake', from: (now.getFullYear() + 1) + '-01-11', to: (now.getFullYear() + 1) + '-05-07', coh: [{id: 'all', name: 'All', s: '', e: ''}]}]; }
      kv.lhq_settings.progs = L;
      const PR = kv.lhq_preq = {}; if(ht && ft) Object.values(recs).slice(0, 7).forEach((r, i) => { const fT = i === 5, rid = 'pqdemo' + i;
        PR[rid] = {id: rid, prog: fT ? 'ft' : 'ht', progName: fT ? 'Fast Track' : 'Holiday Tuition', run: fT ? 'ftjan' : 'htdec', runName: fT ? 'January intake' : 'December holiday', from: fT ? ft.runs[0].from : ht.runs[0].from, to: fT ? ft.runs[0].to : ht.runs[0].to,
          coh: fT ? 'all' : (i % 2 ? 'a' : 'm'), cohName: fT ? 'All' : (i % 2 ? 'Afternoon' : 'Morning'), subs: [['Mathematics'], ['Physics', 'Chemistry'], ['English']][i % 3], key: nk(r.name), student: r.name, year: (r.level || '').split(' · ')[0],
          par: {name: r.parent || '', phone: r.phone || ''}, by: i % 3 ? 'parent' : 'student', byName: i % 3 ? r.parent : r.name, note: i === 2 ? 'Mornings only please.' : '', st: i === 4 ? 'link' : 'new', code: i === 4 ? 'DEMO' + i + 'XYZ' : '', exp: i === 4 ? T + 5 * DAY : 0, at: T - (i + 1) * 5 * 3600e3, via: ''}; }); }

    /* ---- resource requests (study guides and Review Packs), with prices so they can be offered ---- */
    if(window.LSS && LSS.RES) kv.lhq_settings.res = LSS.RES.map(r => Object.assign({}, r, {price: r.type === 'pack' ? {chk: 15000, igcse: 20000, al: 25000} : {chk: 20000, igcse: 25000, al: 30000}}));
    kv.lhq_settings.deliv = {ll: 5000, places: [{n: 'Blantyre', p: 15000}, {n: 'Zomba', p: 15000}, {n: 'Mzuzu', p: 20000}]};
    const RR = kv.lhq_rreq = {}; Object.values(recs).slice(8, 13).forEach((r, i) => { const rid = 'rqdemo' + i, al = /A Level|AS/.test(r.level || ''), sub = ['Mathematics', 'Chemistry', 'Physics', 'Biology', 'English'][i];
      RR[rid] = {id: rid, key: nk(r.name), student: r.name, year: (r.level || '').split(' · ')[0], prog: 'weekly', lv: al ? 'al' : 'igcse',
        items: [{res: 'guide', sub, name: 'Study Guide pack', st: i === 4 ? 'ready' : ''}].concat(i % 2 ? [{res: 'pack', sub, name: 'Review Pack · ARS + SRA', st: i === 4 ? 'ready' : ''}] : []), get: i % 3 === 0 ? 'collect' : 'll', addr: i % 3 === 0 ? null : {where: 'Lilongwe', addr: 'Area 43, near the school', to: r.parent || r.name},
        par: {name: r.parent || '', phone: r.phone || ''}, by: 'parent', byName: r.parent || '', st: i === 3 ? 'link' : 'new', code: i === 3 ? 'RQDEMO3X' : '', exp: i === 3 ? T + 4 * DAY : 0, at: T - (i + 1) * DAY, via: ''};
      if(i === 4) Object.assign(RR[rid], {out: 'delivered', outAt: T - DAY, outBy: 'Catherine Mkwinda'}); });

    /* ---- content: pieces at every step, for the Content Coordinator ---- */
    const CT = kv.lhq_content = {p: {}}, CS = [['IGCSE|Chemistry', 'Stoichiometry', 'guide', 'Emmanuel Mkwamba', 'approved'], ['IGCSE|Chemistry', 'Stoichiometry', 'sra', 'Emmanuel Mkwamba', 'submitted'], ['IGCSE|Physics', 'Motion', 'guide', 'Peter Mvula', 'changes'],
      ['IGCSE|Mathematics', 'Algebraic manipulation', 'flash', 'Ungweru Kaonga', 'started'], ['IGCSE|Biology', 'Enzymes', 'ars', 'Maureen Story', 'assigned'], ['IGCSE|Mathematics', 'Simultaneous equations', 'sra', 'Chisomo Banda', 'assigned'], ['IGCSE|Economics', 'Market failure', 'guide', 'Benjamin Msutu', 'submitted']];
    CS.forEach(([syl, tk, type, tutor, st], i) => { const pid = 'ctdemo' + i, due = addD(t0, st === 'assigned' ? 10 + i : -3 + i), p = {id: pid, syl, tk, type, tutor, due, st, link: st === 'assigned' ? '' : 'https://drive.google.com/demo-' + pid, note: '', tries: st === 'changes' ? 1 : 0, sub: [], rev: [], by: 'Wanangwa Msutu', at: T - (20 - i) * DAY};
      if(['submitted', 'changes', 'approved'].includes(st)) p.sub = [T - (6 - i % 4) * DAY];
      if(st === 'changes') p.rev = [{at: T - 3 * DAY, by: 'Maureen Story', o: ['y', 'p', 'n'], c: {}, stars: 3, ticks: ['Too thin'], fb: 'Add worked examples for each objective.', ok: false}];
      if(st === 'approved'){ p.rev = [{at: T - 4 * DAY, by: 'Maureen Story', o: ['y', 'y', 'y'], c: {}, stars: 5, ticks: [], fb: 'Clear and complete.', ok: true}]; p.okAt = T - 4 * DAY; }
      CT.p[pid] = p; });

    /* ---- Tuition Coordinator: intake at each stage, and end-of-tuition reviews ---- */
    const IN = kv.lhq_intake = {items: {}}, NEWS = [['Chimwemwe Gondwe', 'Year 10', ['Mathematics', 'Physics'], 'ready'], ['Tionge Mwale', 'Year 12', ['Chemistry'], 'place'], ['Kondwani Soko', 'Year 9', ['English', 'Mathematics'], 'approve'], ['Alinafe Kumwenda', 'Year 11', ['Biology'], 'quote']];
    NEWS.forEach(([student, year, subs, st], i) => { const iid = 'indemo' + i, x = {id: iid, student, year, subs, by: 'Catherine Mkwinda', at: T - (6 - i) * DAY, placer: st === 'ready' ? '' : 'Emmanuel Mkwamba', due: addD(t0, st === 'place' ? -1 : 2), st, upd: T - DAY, updBy: 'Catherine Mkwinda'};
      if(st === 'approve' || st === 'quote'){ x.place = {yr: year, school: 'Bishop Mackenzie International School', exam: 'May/June 2027', prog: 'weekly', subs: subs.map(s => ({sub: s, pct: 48 + i * 5, grade: 'C', pred: 'B', weak: 'Exam technique', n: 2, len: 60, target: 'A'})), note: 'Keen; needs structure.', by: 'Emmanuel Mkwamba', at: T - 2 * DAY}; }
      if(st === 'quote'){ x.apprAt = T - DAY; x.plan = {prog: 'weekly', subs: x.place.subs.map(y => ({sub: y.sub, n: 2, len: 60, tutor: 'Emmanuel Mkwamba', tt: 'Mon, Thu 15:30', target: 'A', wp: {wk: 12, rows: [{t: 'Cell structure', k: 'learn', n: 3}, {t: 'Enzymes', k: 'rev', n: 1}, {t: 'Transport in plants', k: 'again', n: 2}, {t: 'Respiration', k: 'learn', n: 3}]}}))}; } IN.items[iid] = x; });
    const ended = cards.filter(c => c.periodEnd < t0 && c.periodEnd >= addD(t0, -30)).slice(0, 3), RV = kv.lhq_trev = {};
    ended.slice(0, 2).forEach((c, i) => { RV[c.id] = {rec: i ? 'pause' : 'renew', conv: i ? 'no' : 'yes', note: i ? 'Family is travelling in January.' : 'Wants the same plan next term.', at: T - (i + 1) * DAY, by: 'Catherine Mkwinda'}; });

    /* ---- Learn & Study: newer students getting started ---- */
    const LS = kv.lhq_lsc = {ob: {}, chk: {}, paper: {}, pw: {}, notes: {}}; Object.keys(recs).slice(-6).forEach((k, i) => { const st = {}; for(let j = 0; j < 2 + i; j++) st[j] = addD(t0, -14 + j * 2); LS.ob[k] = {start: addD(t0, -15 + i), steps: st}; if(i === 2) LS.paper[k] = 1; });

    /* ---- balances: the accountant's figures for the last two weeks ---- */
    const BL = kv.lhq_bal = {acc: {list: [{id: 'nbm', n: 'NBM', k: 'bank', main: 1}, {id: 'airtel', n: 'Airtel Money', k: 'mobile', main: 1}, {id: 'cash', n: 'Cash box', k: 'cash'}], at: T - 40 * DAY}, d: {}, n: {}};
    for(let i = 14; i >= 1; i--){ const d = addD(t0, -i); if(new Date(at(d)).getDay() === 0) continue; BL.d[d] = {nbm: {v: 4200000 + (14 - i) * 95000 - (i === 6 ? 120000 : 0), by: 'Benjamin Msutu', at: at(d) + 5 * 3600e3}, airtel: {v: 610000 + (14 - i) * 22000, by: 'Benjamin Msutu', at: at(d) + 5 * 3600e3}, cash: {v: 85000 + (i % 3) * 15000, by: 'Benjamin Msutu', at: at(d) + 5 * 3600e3}};
      if(i === 6) BL.n[d] = {t: 'Bank charges not recorded yet.', by: 'Benjamin Msutu', at: at(d) + 5 * 3600e3}; }

    return D;
  }
  window.LHQDemoMore = {add};
})();

/* LHQ Hub › Learning & Study Coordinator (Mockup 35, approved 5 Dec 2026). Owns "keeping the system": takes each new student through
   Learn & Study (Getting started, 2 sessions on how LHQ learning works), checks they keep it up, and shows whether it works.
   Every figure comes from what's recorded: SRAs on time, an ARS with each SRA (tutors' marks and printed trackers), daily reports on
   session days, a study plan for the week (weekly totals from the server, never block names or times). Students without a phone
   (paper planner) are never counted on daily reports. Marks only if the Director allows it. Stored in lhq_lsc:
   {ob: {key: {start, steps: {i: date}}}, chk: {id: {...}}, paper: {key: 1}, pw: {key: {week: {plan, mins, ars}}}, notes: {id: {...}}}. */
window.LSC = (function(){
  const e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const nk = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const re = () => { if(typeof render === 'function') render(); };
  const ME = () => HD.me() || {}, t0 = () => HD.today(), dl = d => HD.nice ? HD.nice(d) : d, first = n => String(n || '').split(' ')[0];
  const isLSC = () => (ME().perms || []).includes('lsc') && ME().role !== 'director', may = () => ME().role === 'director' || isLSC();
  const SET = () => Object.assign({habits: {sra: 1, ars: 1, rep: 1, plan: 1}, slip: 80, bad: 60, every: 14, marks: true}, (((typeof settingsKV === 'function' ? settingsKV() : HD.settings) || {}).lsc) || {});
  const STEPS0 = ['Planner given', 'How LHQ learning works · session 1', 'How LHQ learning works · session 2', 'Set up the account', 'Exam dates and targets', 'First study plan', 'First-week check', '4-week check'];
  const steps = () => (Array.isArray(SET().steps) && SET().steps.length ? SET().steps : STEPS0);
  /* Mockup 38: the session checklist (hub: pre-ticked from what the Hub knows), kinds of session, Before you start */
  const CK0 = [{t: 'Planner with them'}, {t: 'Reviews up to date', hub: 'sra'}, {t: 'An ARS with each SRA', hub: 'ars'}, {t: 'This week\'s study plan set', hub: 'plan'}, {t: 'Focus time logged', hub: 'focus'}, {t: 'Daily reports sent', hub: 'rep'}, {t: 'Exam dates and targets set'}, {t: 'Has everything on the list', hub: 'bys'}, {t: 'Your part explained and accepted', hub: 'part', first: 1}];
  const KINDS0 = ['How LHQ learning works 1', 'How LHQ learning works 2', 'Check-in', 'Drop-in', 'Meeting with a parent'];
  const ckList = () => (Array.isArray(SET().ck) && SET().ck.length ? SET().ck : CK0), kinds = () => (Array.isArray(SET().kinds) && SET().kinds.length ? SET().kinds : KINDS0);
  const bysList = () => (Array.isArray(SET().bys) ? SET().bys : (window.FTRK ? FTRK.BYS0 : []));
  const bysFor = subs => window.FTRK ? FTRK.bysFor(bysList(), subs) : bysList();
  const HUBK = {sra: 'SRAs on time', ars: 'ARS with each SRA', plan: 'study plan', focus: 'focus time', rep: 'daily reports', bys: 'Before you start', part: 'Welcome to LHQ ticked'};
  const K = () => store.get('lhq_lsc', {}) || {}, saveK = f => { const o = JSON.parse(JSON.stringify(K())); f(o); store.set('lhq_lsc', o); re(); };
  const H = [['sra', 'SRAs on time', 'handed in by the day after it was due'], ['ars', 'ARS with each SRA', 'an ARS recorded with the SRA'], ['rep', 'Daily report', 'sent on session days'], ['plan', 'Study plan', 'a plan set for the week']];
  const avg = a => { const v = a.filter(x => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
  const pc = (n, d) => d ? Math.round(n / d * 100) : null;
  let SV = null, svAt = 0;   // server weekly totals (study plans, focus)
  async function loadSV(){ if(window.TRKUI) TRKUI.load(); if(Date.now() - svAt < 120000) return; svAt = Date.now(); try{ SV = await hub.api('lsc'); re(); }catch(err){ SV = SV || {weeks: [], st: {}}; } }
  const mon = d => { const x = HD.parseISO(d), w = (x.getDay() + 6) % 7; return HD.addDays(d, -w); };
  const weeks = () => { const m = mon(t0()), W = []; for(let i = 7; i >= 0; i--) W.push(HD.addDays(m, -7 * i)); return W; };

  /* ---------- the figures ---------- */
  let memo = {at: 0};
  function data(){ if(Date.now() - memo.at < 5000 && memo.S) return memo;
    const t = t0(), W = weeks(), from = W[0], C = (HD.saved || []).filter(d => d && !d.del && d.type === 'card'), E = Object.values(((store.get('lhq_logs', {e: {}}) || {}).e) || {}).filter(x => x && !x.x);
    const its = window.SCHED ? SCHED.items(C, t) : []; let SR = []; try{ SR = window.SRA && its.length ? SRA.build(its, E, t) : []; }catch(err){ SR = []; }
    const P = window.TC && TC.onPlan ? TC.onPlan() : [], keys = new Map(); P.forEach(x => keys.set(nk(x.st), x.st));
    const TK = (window.TRKUI ? TRKUI.list() : []).filter(T => !T.del);
    TK.filter(T => T.src === 'marathon' && T.self && T.topics.some(x => Object.values(x.done || {}).some(m => m.self))).forEach(T => keys.set(nk(T.st), T.st));
    const SRP = store.get('lhq_sreports', {}) || {}, KK = K(), set = SET(), wk = d => W.filter(w => w <= d).pop(), ACC = new Set((HD.people() || []).filter(p => p && p.role === 'student').map(p => nk(p.name)));
    const S = [...keys.entries()].map(([key, st]) => {
      const paper = !!(KK.paper || {})[key], mara = !P.some(x => nk(x.st) === key), sub = P.filter(x => nk(x.st) === key);
      const h = {sra: {}, ars: {}, rep: {}, plan: {}}, items = {sra: {}, ars: {}};
      W.forEach(w => { h.sra[w] = [0, 0]; h.ars[w] = [0, 0]; h.rep[w] = [0, 0]; items.sra[w] = []; });
      SR.filter(x => nk(x.st) === key && x.doOn >= from && x.doOn < t && !['after', 'pack', 'home', 'upcoming'].includes(x.status)).forEach(x => { const w = wk(x.doOn); if(!w) return; h.sra[w][1]++; if(x.handed && (x.onTime != null ? x.onTime : !x.lateBy)) h.sra[w][0]++; /* excused late (Weekend) counts as on time */ items.sra[w].push(x); if(x.handed){ h.ars[w][1]++; if(x.handed.ars != null && !x.handed.na) h.ars[w][0]++; } });
      TK.filter(T => nk(T.st) === key).forEach(T => T.topics.forEach(x => TRK.dueDates(x, T).forEach((d, n) => { if(d < from || d >= t) return; const w = wk(d), m = (x.done || {})[n]; if(!w) return; h.sra[w][1]++; if(m && TRK.gap(d, m.on) <= 1 && (!m.self || !m.at || (m.at - HD.parseISO(d).getTime()) < 2.5 * 864e5)) h.sra[w][0]++; items.sra[w].push({topic: x.t, label: n ? 'Review ' + n : 'Learning Day', doOn: d, handed: m ? {d: m.on} : null, lateBy: m ? Math.max(0, TRK.gap(d, m.on) - 1) : null, self: m && m.self, sub: T.sub}); if(m){ h.ars[w][1]++; if(m.ars != null) h.ars[w][0]++; } })));
      const days = [...new Set(E.filter(x => x.ty === 's' && String(x.k || '').split('|')[0] === key && x.d >= from && x.d < t && !['absent', 'cancelled'].includes(x.a)).map(x => x.d))];
      days.forEach(d => { const w = wk(d); if(!w) return; h.rep[w][1]++; if((SRP[key] || {})[d]) h.rep[w][0]++; });
      const sv = ((SV && SV.st) || {})[key] || {}, pw = (KK.pw || {})[key] || {};
      W.forEach(w => { h.plan[w] = paper ? (pw[w] ? [pw[w].plan ? 1 : 0, 1] : [0, 0]) : (sv.plan && w in sv.plan ? [sv.plan[w], 1] : [0, 0]); });
      const acct = ACC.has(key), on = H.filter(([k]) => set.habits[k] && !(k === 'rep' && paper) && !((mara || (!acct && !paper)) && ['rep', 'plan'].includes(k)));
      const wv = w => avg(on.map(([k]) => pc(h[k][w][0], h[k][w][1])));
      const now = avg(W.slice(-3).map(wv)), was = avg(W.slice(-6, -3).map(wv));
      const ch = avg(sub.map(x => x.ch)), mem = avg(SR.filter(x => nk(x.st) === key && x.stage >= 3 && x.score && +x.score.mx > 0).map(x => +x.score.sc / +x.score.mx * 100));
      const flag = sub.find(x => x.tag && x.tag[0] === 'lsc');
      return {key, st, paper, mara, acct, sub, h, items, on, now: now == null ? null : Math.round(now), was: was == null ? null : Math.round(was), wv: W.map(wv), ch: ch == null ? null : Math.round(ch), mem: mem == null ? null : Math.round(mem), flag, tutors: [...new Set(sub.map(x => x.tutor).filter(Boolean))], focus: sv.focus || {}};
    });
    memo = {at: Date.now(), S, W, P}; return memo; }
  const stOf = v => { const s = SET(); return v == null ? ['n', '–', 'No data yet'] : v >= s.slip ? ['g', '✓', 'Keeping it'] : v >= s.bad ? ['w', '!', 'Slipping'] : ['b', '✕', 'Not keeping it']; };
  const pill = v => { const [c, i, t] = stOf(v); return `<span class="ls-pill ${c}">${i} ${t}</span>`; };
  const bars = (a, h = 22) => `<span class="ls-wk" style="height:${h}px">${a.map(v => `<i class="${v != null && v < 60 ? 'lo' : ''}" style="height:${v == null ? 2 : Math.max(3, v / 100 * h)}px;${v == null ? 'opacity:.25' : ''}" title="${v == null ? 'nothing due' : v + '%'}"></i>`).join('')}</span>`;
  const habitW = (s, k) => memo.W.map(w => pc(s.h[k][w][0], s.h[k][w][1]));
  const last3 = (s, k) => { const a = habitW(s, k).slice(-3); const v = avg(a); return v == null ? null : Math.round(v); };

  /* ---------- Getting started ---------- */
  function newOnes(){ const KK = K(), t = t0(), C = (HD.saved || []).filter(d => d && !d.del && d.type === 'card'), firstCard = {};
    C.forEach(c => { const k = nk(c.student), a = c.periodStart || c.date || ''; if(a && (!firstCard[k] || a < firstCard[k].a)) firstCard[k] = {a, st: c.student}; });
    const out = []; Object.entries(firstCard).forEach(([k, o]) => { const ob = (KK.ob || {})[k]; if(ob && ob.done) return; if(!ob && (o.a < HD.addDays(t, -35) || o.a > HD.addDays(t, 14))) return; out.push({key: k, st: o.st, start: (ob && ob.start) || o.a, steps: (ob && ob.steps) || {}}); });
    return out.sort((a, b) => a.start.localeCompare(b.start)); }
  const stepDue = (o, i) => { const S = steps(), lbl = S[i] || ''; if(/first-week/i.test(lbl)) return HD.addDays(o.start, 7); if(/4-week/i.test(lbl)) return HD.addDays(o.start, 28); if(/session 2/i.test(lbl)) return HD.addDays(o.start, 7); return o.start; };
  function startPage(sel){ const N = newOnes(), o = N.find(x => x.key === sel) || N[0], S = steps();
    return `<a class="crumb" href="#lsc">‹ Learn & Study</a><div class="ph"><div class="tt"><h1>Getting started</h1><p>New students · ${S.length} steps over 4 weeks</p></div></div>
      <div class="card">${N.map(x => { const n = Object.keys(x.steps).length; return `<a class="it${o && o.key === x.key ? ' ls-sel' : ''}" href="#lsc/start/${encodeURIComponent(x.key)}"><span class="t"><b>${e(x.st)}</b><small>started ${dl(x.start)} · ${n} of ${S.length} done</small><span class="ls-prog"><i style="width:${n / S.length * 100}%"></i></span></span><span class="chev">›</span></a>`; }).join('') || '<p class="empty">No new students.</p>'}</div>
      ${o ? `<div class="h2">${e(o.st)}</div><div class="card">${S.map((s, i) => { const d = o.steps[i], due = stepDue(o, i); return `<button type="button" class="it" data-lsstep="${e(o.key)}|${i}"><span class="ls-ck ${d ? 'done' : due <= t0() ? 'due' : ''}">${d ? '✓' : ''}</span><span class="t"><b>${e(s)}</b><small>${d ? 'done ' + dl(d) : 'due ' + dl(due)}</small></span></button>`; }).join('')}</div>
        ${Object.keys(o.steps).length >= S.length ? `<button class="btn n full" data-lsobdone="${e(o.key)}">Finished · move to Keeping the system</button>` : ''}` : ''}
      `; }

  /* ---------- the board ---------- */
  let FIL = 'slip', TUT = '';
  function keepPage(){ loadSV(); const M = data(), s0 = SET(), T = [...new Set(M.S.flatMap(s => s.tutors))].sort();
    let L = M.S.filter(s => !s.mara || FIL === 'mara').filter(s => FIL === 'all' ? true : FIL === 'slip' ? (s.now != null && s.now < s0.slip) : FIL === 'paper' ? s.paper : FIL === 'tc' ? !!s.flag : FIL === 'mara' ? s.mara : true).filter(s => !TUT || s.tutors.includes(TUT));
    L.sort((a, b) => (a.now == null ? 999 : a.now) - (b.now == null ? 999 : b.now));
    return `<a class="crumb" href="#lsc">‹ Learn & Study</a><div class="ph"><div class="tt"><h1>Keeping the system</h1><p>Each habit is the share of what was due that week · 8 weeks · amber under 60%</p></div>
      <div class="acts"><select class="in" data-lstut style="width:auto"><option value="">All tutors</option>${T.map(x => `<option${x === TUT ? ' selected' : ''}>${e(x)}</option>`).join('')}</select></div></div>
      <div class="chips">${[['slip', 'Slipping'], ['all', 'All'], ['paper', 'Paper planner'], ['tc', 'From the Tuition Coordinator'], ['mara', 'Marathon']].map(([k, l]) => `<button type="button" class="chip${FIL === k ? ' on' : ''}" data-lsfil="${k}">${l}</button>`).join('')}</div>
      <div class="card ls-tb"><div class="ls-r ls-h"><span>Student</span>${H.filter(([k]) => s0.habits[k]).map(([, l]) => `<span class="ls-hab">${l}</span>`).join('')}<span>Now</span></div>
      ${L.map(s => `<a class="ls-r" href="#lsc/stu/${encodeURIComponent(s.key)}"><span class="ls-nm"><b>${e(s.st)}${s.paper ? '<em class="ls-paper">paper</em>' : ''}${s.mara ? '<em class="ls-paper">Marathon</em>' : ''}</b><small>${e(s.tutors.join(', ') || (s.mara ? 'Marathon only' : ''))}</small></span>${H.filter(([k]) => s0.habits[k]).map(([k]) => `<span class="ls-hab">${!s.on.some(o => o[0] === k) ? '<small style="color:var(--muted)">not counted</small>' : `${bars(habitW(s, k))}<b>${last3(s, k) == null ? '–' : last3(s, k) + '%'}</b>`}</span>`).join('')}<span><b>${s.now == null ? '–' : s.now + '%'}</b>${s.now != null && s.was != null ? `<small style="color:${s.now < s.was ? 'var(--rd)' : 'var(--ok)'};font-weight:800">${s.now < s.was ? '▼' : '▲'} ${Math.abs(s.now - s.was)}</small>` : ''}</span></a>`).join('') || '<p class="empty">Nobody here.</p>'}</div>
      <p class="note">“Now” is the last 3 weeks; the arrow compares with the 3 weeks before. Students without a Hub account are counted on SRAs and ARS only; paper-planner students also on the plan you enter. Marathon-only students appear only when they record their own reviews.</p>`; }

  /* ---------- one student ---------- */
  const SS = () => ((SV && SV.steps) || []);
  const whoL = x => x.who === 'student' ? 'Student' : x.who === 'parent' ? 'Parent' : x.who === 'me' ? (x.by === ME().name ? 'Me' : first(x.by)) : first(x.tutor || x.who.slice(6));
  function stepsCard(key){ const L = SS().filter(x => x.st === key && !x.done).sort((a, b) => (a.d || '9').localeCompare(b.d || '9')), t = t0(); if(!L.length) return '';
    return `<div class="h2">Next steps <span>${L.length} open</span></div><div class="card">${L.map(x => `<div class="it"><span class="t"><b>${e(x.t)}</b><small${x.d && x.d < t ? ' style="color:var(--rd)"' : ''}>${x.d ? 'by ' + dl(x.d) + (x.d < t ? ' · overdue' : '') : ''}</small></span><span class="chip" style="pointer-events:none">${e(whoL(x))}</span>${['student', 'parent'].includes(x.who) ? `<button class="ib" data-lsstd="${e(x.id)}" aria-label="Done">✓</button>` : ''}<button class="ib" data-lssdel="${e(x.id)}" aria-label="Remove">✕</button></div>`).join('')}</div>`; }
  function trendCard(C){ const L = C.filter(c => c.ck); if(L.length < 2) return ''; const names = ckList().map(x => x.t);
    const rows = names.map(n => { const had = L.filter(c => n in c.ck); return had.length ? [n, had.filter(c => c.ck[n]).length, had.length] : null; }).filter(Boolean);
    return `<div class="h2">Over all sessions</div><div class="card pad">${rows.map(([n, a, b]) => `<div class="ls-row" style="margin:6px 0"><span style="flex:1">${e(n)}<span class="ls-prog"><i style="width:${a / b * 100}%"></i></span></span><b style="margin-left:12px">${a} of ${b}</b></div>`).join('')}</div>`; }
  /* what the Hub already knows, for the session checklist */
  function hubTick(s, hk){ const W = data().W.slice(-2), sum = k => W.reduce((a, w) => { const v = ((s.h || {})[k] || {})[w] || [0, 0]; return [a[0] + v[0], a[1] + v[1]]; }, [0, 0]);
    if(['sra', 'ars', 'rep', 'plan'].includes(hk)){ const [a, b] = sum(hk); if(!b) return null; return {on: a === b, txt: hk === 'plan' ? (a ? 'plan set' : 'no plan set') : `${a} of ${b} this fortnight`}; }
    if(hk === 'focus'){ const f = (((SV && SV.st) || {})[s.key] || {}).focus || {}, m = f[data().W.slice(-1)[0]] || 0; return {on: m > 0, txt: m + ' min this week'}; }
    if(hk === 'bys'){ const L = bysFor((s.sub || []).map(x => x.sub)), g = ((SV && SV.bys) || {})[s.key] || {}, n = L.filter(i => g[i.k]).length; return L.length ? {on: n === L.length, txt: `Before you start: ${n} of ${L.length}`} : null; }
    if(hk === 'part'){ const a = ((SV && SV.acks) || {})[s.key]; return {on: !!a, txt: a ? 'ticked ' + dl(new Date(a.at).toISOString().slice(0, 10)) : 'not ticked in their app'}; }
    return null; }
  let LG = null;
  function logPage(key){ loadSV(); const M = data(), s = M.S.find(x => x.key === key) || {key, st: key, sub: [], tutors: [], h: {}};
    if(!LG || LG.key !== key){ const K0 = kinds(), had = Object.values(K().chk || {}).filter(c => c.st === key);
      LG = {key, kind: had.length ? (K0.find(k => /check/i.test(k)) || K0[0]) : K0[0], how: 'In person', d: t0(), mins: '', ck: {}, why: '', cmt: '', ns: [], next: HD.addDays(t0(), (s.now != null && s.now < SET().slip) ? 7 : SET().every), tell: true, copy: false};
      ckList().forEach(x => { const h = x.hub ? hubTick(s, x.hub) : null; LG.ck[x.t] = h ? h.on : false; }); }
    const first1 = /\b1$/.test(LG.kind) || /works 1/.test(LG.kind), CK = ckList().filter(x => !x.first || first1), n = CK.filter(x => LG.ck[x.t]).length, miss = n < CK.length;
    const whoOpts = [['student', 'Student'], ['parent', 'Parent']].concat((s.tutors || []).map(t => ['tutor:' + t, t]), [['me', 'Me']]);
    return `<a class="crumb" href="#lsc/stu/${encodeURIComponent(key)}">‹ ${e(s.st)}</a><div class="ph"><div class="tt"><h1>Log a session</h1><p>${e(s.st)}</p></div></div>
      <div class="card pad"><label class="f"><span>Kind</span><select class="in" data-lgk>${kinds().map(k => `<option${k === LG.kind ? ' selected' : ''}>${e(k)}</option>`).join('')}</select></label>
        <div class="f"><span>How</span></div><div class="chips">${['In person', 'Phone', 'Online', 'With a parent'].map(h => `<button type="button" class="chip${h === LG.how ? ' on' : ''}" data-lgh="${h}">${h}</button>`).join('')}</div>
        <div class="r2"><label class="f"><span>Date</span><input class="in" type="date" data-lgf="d" value="${LG.d}"></label><label class="f"><span>Minutes</span><input class="in" inputmode="numeric" data-lgf="mins" value="${e(LG.mins)}"></label></div></div>
      <div class="h2"><span>What ${e(first(s.st))} has done</span><span>${n} of ${CK.length}</span></div>
      <div class="card">${CK.map(x => { const h = x.hub ? hubTick(s, x.hub) : null, on = !!LG.ck[x.t]; return `<button type="button" class="it" data-lgc="${e(x.t)}"><span class="td-mk${on ? ' ok' : ''}">${on ? '✓' : ''}</span><span class="t"><b>${e(x.t)}</b>${h ? `<small>Hub: ${e(h.txt)}</small>` : ''}</span></button>`; }).join('')}</div>
      <div class="card pad">${miss ? `<label class="f"><span>Why it slipped</span><select class="in" data-lgf="why"><option value="">—</option>${['Too many reviews at once', 'Forgot · no reminders', 'School workload', 'No phone at school', "Doesn't see the point", 'Other'].map(x => `<option${x === LG.why ? ' selected' : ''}>${e(x)}</option>`).join('')}</select></label>` : ''}
        <label class="f"><span>Comment</span><textarea class="in" rows="3" data-lgf="cmt" placeholder="What you talked about">${e(LG.cmt)}</textarea></label></div>
      <div class="h2"><span>Next steps</span><button type="button" class="btn sm" data-lgadd>+ Add</button></div>
      <div class="card pad">${LG.ns.map((x, i) => `<div class="ls-ns"><input class="in" data-lgn="${i}|t" value="${e(x.t)}" placeholder="What to do"><div class="r2"><select class="in" data-lgn="${i}|who">${whoOpts.map(([v, l]) => `<option value="${e(v)}"${v === x.who ? ' selected' : ''}>${e(l)}</option>`).join('')}</select><input class="in" type="date" data-lgn="${i}|d" value="${x.d}"></div><button type="button" class="lnk" data-lgrm="${i}">Remove</button></div>`).join('') || '<p class="note" style="margin:6px 0">None.</p>'}</div>
      <div class="card pad"><label class="f"><span>Next session</span><input class="in" type="date" data-lgf="next" value="${LG.next}"></label>
        <div class="toggle"><div class="t"><b>Tell the family</b><small>steps for the student and parent, in their app</small></div><button class="sw-t ${LG.tell ? 'on' : ''}" data-lgt="tell" role="switch" aria-checked="${LG.tell}" aria-label="Tell the family"></button></div>
        ${(s.tutors || []).length ? `<div class="toggle"><div class="t"><b>Copy the tutor${s.tutors.length > 1 ? 's' : ''}</b><small>${e(s.tutors.join(', '))} · the comment</small></div><button class="sw-t ${LG.copy ? 'on' : ''}" data-lgt="copy" role="switch" aria-checked="${LG.copy}" aria-label="Copy the tutor"></button></div>` : ''}</div>
      <button type="button" class="btn n full" data-lgsave>Save</button>`; }
  async function saveLog(){ const s = data().S.find(x => x.key === LG.key) || {key: LG.key, st: LG.key, tutors: []}, CK = ckList().filter(x => !x.first || /works 1|\b1$/.test(LG.kind));
    const ns = LG.ns.filter(x => x.t.trim()); if(ns.some(x => !x.d)) return toast('Give each step a date');
    const id = 'ck' + Date.now().toString(36), c = {id, st: LG.key, d: LG.d, kind: LG.kind, how: LG.how, mins: +LG.mins || 0, ck: Object.fromEntries(CK.map(x => [x.t, !!LG.ck[x.t]])), why: LG.why, cmt: LG.cmt.trim(), next: LG.next, by: ME().name, at: Date.now(), ns: ns.length};
    try{ await hub.api('lscx', {method: 'POST', body: JSON.stringify({action: 'steps', st: s.st, ses: id, list: ns, tell: LG.tell, copy: LG.copy, comment: c.cmt, tutors: s.tutors || []})}); }catch(err){ return toast(err.message); }
    const si = steps().findIndex(x => (/works 1|\b1$/.test(LG.kind) && /session 1/i.test(x)) || (/works 2|\b2$/.test(LG.kind) && /session 2/i.test(x)));
    saveK(o => { o.chk = Object.assign({}, o.chk, {[id]: c}); if(si >= 0 && newOnes().some(x => x.key === LG.key)){ o.ob = Object.assign({}, o.ob); const cur = Object.assign({start: t0(), steps: {}}, o.ob[LG.key]); cur.steps = Object.assign({}, cur.steps, {[si]: LG.d}); o.ob[LG.key] = cur; } });
    const k = LG.key; LG = null; svAt = 0; toast('Session saved'); location.replace('#lsc/stu/' + encodeURIComponent(k)); }
  document.addEventListener('click', async ev => { const t = ev.target.closest('[data-lgh],[data-lgc],[data-lgadd],[data-lgrm],[data-lgt],[data-lgsave],[data-lsstd],[data-lssdel]'); if(!t) return; const x = t.dataset;
    if(x.lsstd || x.lssdel){ try{ await hub.api('lscx', {method: 'POST', body: JSON.stringify(x.lsstd ? {action: 'stepdone', id: x.lsstd} : {action: 'stepdel', id: x.lssdel})}); svAt = 0; await loadSV(); toast(x.lsstd ? 'Ticked' : 'Removed'); }catch(err){ toast(err.message); } return; }
    if(!LG) return;
    if(x.lgh){ LG.how = x.lgh; return re(); } if(x.lgc){ LG.ck[x.lgc] = !LG.ck[x.lgc]; return re(); }
    if(t.hasAttribute('data-lgadd')){ LG.ns.push({t: '', who: 'student', d: HD.addDays(t0(), 7)}); return re(); }
    if(x.lgrm){ LG.ns.splice(+x.lgrm, 1); return re(); } if(x.lgt){ LG[x.lgt] = !LG[x.lgt]; return re(); }
    if(t.hasAttribute('data-lgsave')) return saveLog(); });
  document.addEventListener('input', ev => { const t = ev.target; if(!LG || !t.dataset) return; if(t.dataset.lgf) LG[t.dataset.lgf] = t.value; if(t.dataset.lgn){ const [i, f] = t.dataset.lgn.split('|'); LG.ns[+i][f] = t.value; } });
  document.addEventListener('change', ev => { const t = ev.target; if(!LG || !t.dataset) return; if(t.dataset.lgk){ LG.kind = t.value; re(); } else if(t.dataset.lgf === 'why' || (t.dataset.lgn && /who$/.test(t.dataset.lgn))){ if(t.dataset.lgf) LG.why = t.value; re(); } });
  function stuPage(key){ loadSV(); const M = data(), s = M.S.find(x => x.key === key); if(!s) return '<a class="crumb" href="#lsc/keep">‹ Keeping the system</a><p class="empty">Not found.</p>';
    const KK = K(), C = Object.values(KK.chk || {}).filter(c => c.st === key).sort((a, b) => b.d.localeCompare(a.d)), lateL = M.W.slice(-3).flatMap(w => s.items.sra[w] || []).filter(x => !x.handed || x.lateBy).slice(0, 8), set = SET();
    return `<a class="crumb" href="#lsc/keep">‹ Keeping the system</a><div class="ph"><div class="tt"><h1>${e(s.st)}</h1><p>${e(s.sub.map(x => x.sub).join(', ') || 'Marathon')}${s.tutors.length ? ' · ' + e(s.tutors.join(', ')) : ''}${s.paper ? ' · paper planner' : ''}</p></div>
      <div class="acts"><a class="btn n sm" href="#lsc/log/${encodeURIComponent(key)}">Log a session</a>${s.paper ? `<button class="btn sm" data-lspw="${e(key)}">Paper planner</button>` : ''}<button class="btn sm" data-lsnote="${e(key)}">Note to the family</button></div></div>
      ${stepsCard(key)}
      <div class="card pad"><div class="ls-row"><span><b style="font-size:26px">${s.now == null ? '–' : s.now + '%'}</b> <small style="color:var(--muted)">keeping the system · last 3 weeks</small></span>${pill(s.now)}</div></div>
      ${s.flag ? `<div class="card pad" style="border-color:var(--gold)"><b>From the Tuition Coordinator</b><p class="note" style="margin:4px 0 0">${e(s.flag.sub)} · marks ${s.flag.ch}% since Before LHQ · SRAs handed in ${s.flag.keep}%</p></div>` : ''}
      <div class="card">${H.filter(([k]) => set.habits[k]).map(([k, l, sub]) => { const counted = s.on.some(o => o[0] === k); return `<div class="ls-hb"><div class="ls-row"><b>${l}</b><span>${counted ? (last3(s, k) == null ? '–' : last3(s, k) + '%') : 'not counted'}</span></div><small>${counted ? sub : s.paper && k === 'rep' ? 'no phone: not counted' : s.mara ? 'Marathon only: not counted' : 'no Hub account: not counted'}</small>${counted ? `<div class="ls-bars">${habitW(s, k).map((v, i) => `<i class="${v != null && v < 60 ? 'lo' : ''}${i === 7 ? ' now' : ''}" style="height:${v == null ? 2 : Math.max(2, v / 100 * 34)}px" title="w/c ${dl(M.W[i])} · ${v == null ? 'nothing due' : v + '%'}"></i>`).join('')}</div>` : ''}</div>`; }).join('')}
        ${Object.keys(s.focus).length ? `<div class="ls-hb"><div class="ls-row"><b>Focus time</b><span>${Math.round((Object.values(s.focus).slice(-1)[0] || 0) / 60 * 10) / 10} h last week</span></div><small>shown, not counted</small></div>` : ''}</div>
      <div class="h2">Behind the SRA figure · last 3 weeks</div><div class="card">${lateL.map(x => `<div class="it"><span class="t"><b>${e(x.topic)} · ${e(x.label || '')}</b><small>${e(x.sub || '')} · due ${dl(x.doOn)} · ${x.handed ? 'in ' + dl(x.handed.d) + (x.self ? ' · self-recorded' : '') : 'not back'}</small></span></div>`).join('') || '<p class="empty">All on time. ✓</p>'}</div>
      ${set.marks ? `<div class="h2">Marks</div><div class="card">${s.sub.map(x => `<div class="it"><span class="t"><b>${e(x.sub)}</b><small>school · Before LHQ ${x.before != null ? x.before + '%' : '–'} → latest ${x.now != null ? x.now + '%' : '–'}</small></span><b style="color:${x.ch == null ? 'var(--muted)' : x.ch < 0 ? 'var(--rd)' : 'var(--ok)'}">${x.ch == null ? '–' : (x.ch > 0 ? '+' : '') + x.ch + ' pts'}</b></div>`).join('')}<div class="it"><span class="t"><b>Memory kept · Review 4 onwards</b><small>average SRA score</small></span><b>${s.mem == null ? '–' : s.mem + '%'}</b></div></div>` : ''}
      <div class="h2">Sessions <span>${C.length}</span></div><div class="card">${C.map(c => `<div class="it"><span class="t"><b>${e(c.kind || 'Check-in')}</b><small>${dl(c.d)} · ${e(String(c.how || '').toLowerCase())}${c.mins ? ' · ' + c.mins + ' min' : ''}${c.ck ? ' · ' + Object.values(c.ck).filter(Boolean).length + ' of ' + Object.keys(c.ck).length + ' ticked' : c.about ? ' · ' + e(c.about) : ''}${c.why ? ' · why: ' + e(c.why) : ''}</small>${c.cmt || c.agreed ? `<small>${e(c.cmt || 'Agreed: ' + c.agreed)}</small>` : ''}</span></div>`).join('') || '<p class="empty">None yet.</p>'}</div>
      ${trendCard(C)}
      <div class="toggle"><div class="t"><b>Paper planner</b><small>no phone · enter the week from the printed planner</small></div><button class="sw-t ${s.paper ? 'on' : ''}" data-lspaper="${e(key)}" role="switch" aria-checked="${s.paper}" aria-label="Paper planner"></button></div>`; }
  function chkSheet(key){ const s = data().S.find(x => x.key === key) || {st: key}, nx = HD.addDays(t0(), (s.now != null && s.now < SET().slip) ? 7 : SET().every);
    openSheet(`<div class="hx"><h3>Check-in · ${e(first(s.st))}</h3><button class="ib" data-close>✕</button></div>
      <div class="f"><span>How</span></div><div class="chips">${['In person', 'Phone', 'With a parent'].map((x, i) => `<button type="button" class="chip${i ? '' : ' on'}" data-ckh="${x}">${x}</button>`).join('')}</div>
      <label class="f"><span>Mostly about</span><select class="in" id="ckA">${['SRAs', 'ARS', 'Study plan', 'Daily report', 'Focus time', 'Exam prep', 'The planner'].map(x => `<option>${x}</option>`).join('')}</select></label>
      <label class="f"><span>Why it slipped</span><select class="in" id="ckW"><option value="">—</option>${['Too many SRAs at once', 'Forgot · no reminders', 'School workload', 'No phone at school', "Doesn't see the point", 'Other'].map(x => `<option>${x}</option>`).join('')}</select></label>
      <label class="f"><span>Agreed</span><input class="in" id="ckG" placeholder="SRAs straight after school, before the phone"></label>
      <label class="f"><span>Next check-in</span><input class="in" type="date" id="ckN" value="${nx}"></label>
      <div class="toggle"><div class="t"><b>Tell the family</b><small>the agreed line, in their app</small></div><button class="sw-t on" id="ckF" role="switch" aria-checked="true" aria-label="Tell the family"></button></div>
      ${(s.tutors || []).length ? `<div class="toggle"><div class="t"><b>Copy the tutor${s.tutors.length > 1 ? 's' : ''}</b><small>${e(s.tutors.join(', '))}</small></div><button class="sw-t" id="ckT" role="switch" aria-checked="false" aria-label="Copy the tutor"></button></div>` : ''}
      <button class="btn n full" id="ckGo" style="margin-top:10px">Save</button>`);
    let how = 'In person'; document.querySelectorAll('[data-ckh]').forEach(b => b.onclick = () => { document.querySelectorAll('[data-ckh]').forEach(z => z.classList.remove('on')); b.classList.add('on'); how = b.dataset.ckh; });
    const fb = document.getElementById('ckF'); fb.onclick = () => { fb.classList.toggle('on'); fb.setAttribute('aria-checked', fb.classList.contains('on')); };
    const tb = document.getElementById('ckT'); if(tb) tb.onclick = () => { tb.classList.toggle('on'); tb.setAttribute('aria-checked', tb.classList.contains('on')); };
    document.getElementById('ckGo').onclick = async () => { const v = id => document.getElementById(id).value, id = 'ck' + Date.now().toString(36), c = {id, st: key, d: t0(), how, about: v('ckA'), why: v('ckW'), agreed: v('ckG').trim(), next: v('ckN'), by: ME().name, at: Date.now()};
      saveK(o => { o.chk = Object.assign({}, o.chk, {[id]: c}); }); closeSheet();
      if(fb.classList.contains('on') && c.agreed){ try{ await hub.api('lscx', {method: 'POST', body: JSON.stringify({action: 'note', st: s.st, text: 'Agreed with ' + first(s.st) + ': ' + c.agreed})}); }catch(err){ toast(err.message); } }
      if(tb && tb.classList.contains('on')){ for(const tu of (s.tutors || [])){ try{ await hub.api('lscx', {method: 'POST', body: JSON.stringify({action: 'tutor', st: s.st, tutor: tu, text: `Check-in with ${first(s.st)}: ${c.about}${c.why ? ' · ' + c.why : ''}${c.agreed ? ' · agreed: ' + c.agreed : ''}`})}); }catch(err){} } c.copied = 1; }
      toast('Check-in saved'); }; }
  function noteSheet(key){ const s = data().S.find(x => x.key === key) || {st: key}, hab = s.now != null ? `${first(s.st)} kept ${s.now}% of the Learn & Study system over the last 3 weeks.` : '';
    openSheet(`<div class="hx"><h3>Note to ${e(first(s.st))}'s family</h3><button class="ib" data-close>✕</button></div>
      <div class="chips"><button type="button" class="chip on" data-nk="note">Note</button><button type="button" class="chip" data-nk="habits">Habits this month</button></div>
      <label class="f"><span>Note</span><textarea class="in" id="ntT" rows="3"></textarea></label><button class="btn n full" id="ntGo" style="margin-top:8px">Send</button><p class="note">Shows in their app and as a notification.</p>`);
    let kind = 'note'; document.querySelectorAll('[data-nk]').forEach(b => b.onclick = () => { document.querySelectorAll('[data-nk]').forEach(z => z.classList.remove('on')); b.classList.add('on'); kind = b.dataset.nk; if(kind === 'habits' && hab) document.getElementById('ntT').value = hab; });
    document.getElementById('ntGo').onclick = async () => { try{ await hub.api('lscx', {method: 'POST', body: JSON.stringify({action: 'note', st: s.st, kind, text: document.getElementById('ntT').value})}); closeSheet(); toast('Sent'); await hub.pull(); }catch(err){ toast(err.message); } }; }
  function paperSheet(key){ const s = data().S.find(x => x.key === key) || {st: key}, W = weeks(), w = W[W.length - 2], cur = ((K().pw || {})[key] || {})[w] || {};
    openSheet(`<div class="hx"><h3>Paper planner · ${e(first(s.st))}</h3><button class="ib" data-close>✕</button></div><p class="note" style="margin:0 0 8px">From the printed planner · labelled “from paper planner”. SRA marks still come from the tutor.</p>
      <label class="f"><span>Week</span><select class="in" id="ppW">${W.slice().reverse().map(x => `<option value="${x}"${x === w ? ' selected' : ''}>w/c ${dl(x)}</option>`).join('')}</select></label>
      <div class="f"><span>Study plan written for the week</span></div><div class="chips">${['Yes', 'No'].map(x => `<button type="button" class="chip${(cur.plan ? 'Yes' : 'No') === x ? ' on' : ''}" data-ppp="${x}">${x}</button>`).join('')}</div>
      <div class="f"><span>ARS done with the SRAs</span></div><div class="chips">${['All', 'Some', 'None'].map(x => `<button type="button" class="chip${(cur.ars || 'Some') === x ? ' on' : ''}" data-ppa="${x}">${x}</button>`).join('')}</div>
      <label class="f"><span>Study time written down (hours)</span><input class="in" id="ppM" inputmode="decimal" value="${cur.mins ? cur.mins / 60 : ''}"></label>
      <button class="btn n full" id="ppGo" style="margin-top:10px">Save week</button>`);
    let plan = cur.plan ? 'Yes' : 'No', ars = cur.ars || 'Some';
    document.querySelectorAll('[data-ppp]').forEach(b => b.onclick = () => { document.querySelectorAll('[data-ppp]').forEach(z => z.classList.remove('on')); b.classList.add('on'); plan = b.dataset.ppp; });
    document.querySelectorAll('[data-ppa]').forEach(b => b.onclick = () => { document.querySelectorAll('[data-ppa]').forEach(z => z.classList.remove('on')); b.classList.add('on'); ars = b.dataset.ppa; });
    document.getElementById('ppGo').onclick = () => { const wk = document.getElementById('ppW').value, h = +document.getElementById('ppM').value || 0; saveK(o => { o.pw = Object.assign({}, o.pw); o.pw[key] = Object.assign({}, o.pw[key], {[wk]: {plan: plan === 'Yes' ? 1 : 0, ars, mins: Math.round(h * 60), by: ME().name, at: Date.now()}}); }); closeSheet(); toast('Week saved'); }; }

  /* ---------- is it working? ---------- */
  function workPage(){ loadSV(); const M = data(), s0 = SET(), useM = s0.marks, pts = M.S.filter(s => s.now != null && (useM ? s.ch != null : s.mem != null));
    const W = 640, Ht = 260, L0 = 46, R0 = 12, T0 = 12, B0 = 30, yv = s => useM ? s.ch : s.mem, ys0 = pts.map(yv), lo = Math.min(useM ? -10 : 40, ...ys0), hi = Math.max(useM ? 10 : 100, ...ys0);
    const xs = v => L0 + (v - 0) / 100 * (W - L0 - R0), ys = v => T0 + (Ht - T0 - B0) * (1 - (v - lo) / (hi - lo || 1));
    let g = ''; for(let i = 0; i <= 4; i++){ const v = lo + (hi - lo) * i / 4; g += `<line x1="${L0}" x2="${W - R0}" y1="${ys(v)}" y2="${ys(v)}" stroke="var(--line2)"/><text x="${L0 - 6}" y="${ys(v) + 4}" text-anchor="end" font-size="10.5" fill="var(--muted)">${Math.round(v)}${useM ? '' : '%'}</text>`; }
    [0, 20, 40, 60, 80, 100].forEach(v => { g += `<text x="${xs(v)}" y="${Ht - 12}" text-anchor="middle" font-size="10.5" fill="var(--muted)">${v}%</text>`; });
    [s0.bad, s0.slip].forEach(v => { g += `<line x1="${xs(v)}" x2="${xs(v)}" y1="${T0}" y2="${Ht - B0}" stroke="var(--muted)" stroke-dasharray="3 3"/>`; });
    if(useM && lo < 0 && hi > 0) g += `<line x1="${L0}" x2="${W - R0}" y1="${ys(0)}" y2="${ys(0)}" stroke="var(--muted)"/>`;
    g += pts.map(s => `<a href="#lsc/stu/${encodeURIComponent(s.key)}"><circle cx="${xs(s.now)}" cy="${ys(yv(s))}" r="6.5" fill="${s.now < s0.bad ? '#c98500' : '#2b6cd4'}" stroke="var(--surface)" stroke-width="2"><title>${e(s.st)} · keeping ${s.now}% · ${useM ? (s.ch > 0 ? '+' : '') + s.ch + ' pts' : 'memory ' + s.mem + '%'}</title></circle></a>`).join('');
    const band = (a, b) => M.S.filter(s => !s.mara && s.now != null && s.now >= a && s.now < b), B = [['Keeping it', s0.slip, 101], ['Slipping', s0.bad, s0.slip], ['Not keeping it', 0, s0.bad]];
    const why = {}; Object.values(K().chk || {}).forEach(c => { if(c.why) why[c.why] = (why[c.why] || 0) + 1; }); const WL = Object.entries(why).sort((a, b) => b[1] - a[1]), wm = Math.max(1, ...WL.map(x => x[1]));
    const avgOf = (L, f) => { const v = avg(L.map(f)); return v == null ? '–' : Math.round(v); };
    return `<a class="crumb" href="#lsc">‹ Learn & Study</a><div class="ph"><div class="tt"><h1>Is it working?</h1><p>${pts.length} students · keeping the system against ${useM ? 'change in school marks since Before LHQ' : 'memory kept at reviews 3–5'}</p></div></div>
      <div class="ls-two"><div class="card pad"><svg viewBox="0 0 ${W} ${Ht}" width="100%" role="img" aria-label="Students by keeping the system">${g}<text x="${(L0 + W) / 2}" y="${Ht - 1}" text-anchor="middle" font-size="11" fill="var(--muted)">keeping the system →</text></svg><p class="note">Each dot is a student; tap for their page. Dashed lines: ${s0.bad}% and ${s0.slip}%.</p></div>
      <div><div class="card">${B.map(([l, a, b]) => { const X = band(a, b); return `<div class="it"><span class="t"><b>${l}</b><small>${X.length} students</small></span><span style="text-align:right">${useM ? `<b>${X.length ? (avgOf(X, s => s.ch) > 0 ? '+' : '') + avgOf(X, s => s.ch) + ' pts' : '–'}</b><small style="display:block;color:var(--muted)">marks</small>` : ''}<small style="display:block;color:var(--muted)">memory ${X.length ? avgOf(X, s => s.mem) + '%' : '–'}</small></span></div>`; }).join('')}</div>
      <div class="h2">Why students slipped <span>check-ins</span></div><div class="card pad">${WL.map(([w, n]) => `<div class="ls-row" style="font-size:13px;margin:5px 0"><span>${e(w)}</span><b>${n}</b></div><div class="ls-prog"><i style="width:${n / wm * 100}%;background:#c98500"></i></div>`).join('') || '<p class="empty">No check-ins yet.</p>'}</div></div></div>
      <p class="note">A pattern, not proof: students who keep the system may differ in other ways.</p>`; }

  /* ---------- Home and Today ---------- */
  function today(){ const t = t0(), KK = K(), M = data(), out = [];
    SS().filter(x => !x.done && x.d && x.d < t && x.by === ME().name && x.who !== 'me').forEach(x => out.push({t: `${x.stN || x.st}: ${x.t}`, sub: `${whoL(x).toLowerCase()}'s step · overdue since ${dl(x.d)}`, href: '#lsc/stu/' + encodeURIComponent(x.st), w: 0}));
    M.S.filter(s => s.flag).forEach(s => { const last = Object.values(KK.chk || {}).filter(c => c.st === s.key).map(c => c.d).sort().pop(); if(!last || last < HD.addDays(t, -14)) out.push({t: `${s.st} · from the Tuition Coordinator`, sub: `${s.flag.sub} falling · keeping ${s.now == null ? '–' : s.now + '%'} · check in`, href: '#lsc/stu/' + encodeURIComponent(s.key), w: 0}); });
    newOnes().forEach(o => steps().forEach((st, i) => { if(!o.steps[i] && stepDue(o, i) <= t && !steps().slice(0, i).some((x, j) => !o.steps[j] && stepDue(o, j) <= t)) out.push({t: `${o.st} · ${st}`, sub: 'getting started · due ' + dl(stepDue(o, i)), href: '#lsc/start/' + encodeURIComponent(o.key), w: 1}); }));
    const lastC = {}; Object.values(KK.chk || {}).forEach(c => { if(!lastC[c.st] || c.d > lastC[c.st].d) lastC[c.st] = c; }); Object.values(lastC).filter(c => c.next && c.next <= t).forEach(c => { const s = M.S.find(x => x.key === c.st); out.push({t: `${s ? s.st : c.st} · check-in due`, sub: 'last one ' + dl(c.d) + (c.agreed ? ' · ' + c.agreed : ''), href: '#lsc/stu/' + encodeURIComponent(c.st), w: 2}); });
    const W = weeks(), lw = W[W.length - 2]; M.S.filter(s => s.paper && !(((KK.pw || {})[s.key] || {})[lw])).forEach(s => out.push({t: `${s.st} · paper planner`, sub: 'enter last week from the printed planner', href: '#lsc/stu/' + encodeURIComponent(s.key), w: 3}));
    return out.sort((a, b) => a.w - b.w); }
  function home(){ if(!may()) return '<p class="empty">For the Learning & Study Coordinator.</p>'; loadSV(); const M = data(), s0 = SET(), S = M.S.filter(s => !s.mara), sl = S.filter(s => s.now != null && s.now < s0.slip), bad = S.filter(s => s.now != null && s.now < s0.bad), all = avg(S.map(s => s.now)), N = newOnes(), T = today();
    const keepers = S.filter(s => s.now != null && s.now >= s0.slip && s.ch != null), kch = avg(keepers.map(s => s.ch));
    const h = new Date().getHours(), greet = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
    return `<div class="ph"><div class="tt"><h1>${isLSC() ? greet + ', ' + e(window.PROF ? PROF.myName() : first(ME().name)) : 'Learn & Study'}</h1><p>Learning & Study Coordinator</p></div><div class="acts"><a class="btn sm" href="#trk">Trackers</a></div></div>
      <div class="ls-tiles"><a class="ls-tile" href="#lsc/keep"><span>Keeping the system</span><b>${all == null ? '–' : Math.round(all) + '%'}</b><small>${S.length} students · last 3 weeks</small></a>
        <a class="ls-tile" href="#lsc/keep" data-lsfil="slip"><span>Slipping</span><b>${sl.length}</b><small>${bad.length} not keeping it</small></a>
        <a class="ls-tile" href="#lsc/start"><span>Getting started</span><b>${N.length}</b><small>new students</small></a>
        <a class="ls-tile" href="#lsc/commit"><span>Commitment</span><b>${commits().length}</b><small>flagged or on a plan</small></a>
        <a class="ls-tile" href="#lsc/work"><span>Is it working?</span><b>${s0.marks && kch != null ? (kch > 0 ? '+' : '') + Math.round(kch) + ' pts' : '–'}</b><small>${s0.marks ? "keepers' marks since Before LHQ" : 'marks are off'}</small></a></div>
      <div class="h2">Needs you <span>${T.length}</span></div><div class="card">${T.slice(0, 12).map(x => `<a class="it" href="${x.href}"><span class="ls-ck ${x.w === 0 ? 'rd' : 'due'}"></span><span class="t"><b>${e(x.t)}</b><small>${e(x.sub)}</small></span><span class="chev">›</span></a>`).join('') || '<p class="empty">Nothing waiting. ✓</p>'}</div>
      ${homeSteps()}${homeBys(S)}`; }
  function homeSteps(){ const L = SS().filter(x => x.by === ME().name || !isLSC()), t = t0(), open = L.filter(x => !x.done), od = open.filter(x => x.d && x.d < t), m0 = t.slice(0, 7);
    const done = L.filter(x => x.done && new Date(x.done.at + 2 * 3600e3).toISOString().slice(0, 7) === m0), ok = done.filter(x => !x.d || new Date(x.done.at + 2 * 3600e3).toISOString().slice(0, 10) <= x.d);
    if(!L.length) return ''; return `<div class="h2">Next steps ${isLSC() ? 'you gave' : 'given'}</div><div class="ls-tiles"><div class="ls-tile"><span>Open</span><b>${open.length}</b><small>${od.length} overdue</small></div><div class="ls-tile"><span>Done this month</span><b>${done.length}</b><small>${done.length ? Math.round(ok.length / done.length * 100) + '% on time' : '–'}</small></div></div>`; }
  function homeBys(S){ const G = (SV && SV.bys) || {}, miss = {}; let n = 0;
    S.filter(s => !s.mara).forEach(s => { const L = bysFor((s.sub || []).map(x => x.sub)).filter(i => !(G[s.key] || {})[i.k]); if(L.length && Object.keys(G[s.key] || {}).length){ n++; L.forEach(i => { miss[i.n] = (miss[i.n] || 0) + 1; }); } });
    if(!n) return ''; return `<div class="h2">Before you start</div><div class="card"><a class="it" href="#lsc/keep"><span class="t"><b>${n} student${n === 1 ? '' : 's'} missing something</b><small>${e(Object.entries(miss).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => k.toLowerCase() + ' ' + v).join(' · '))}</small></span><span class="chev">›</span></a></div>`; }
  const todayJobs = () => isLSC() ? today().map(x => ({key: 'lsc:' + x.t, t: x.t, sub: x.sub, href: x.href})) : [];
  /* the Director covering the role (Mockup 64): the same to-dos, on the Director's Home with an LSC tag */
  const coverJobs = () => ME().role === 'director' && !window.VIEWAS ? today() : [];

  /* ---------- Settings › Learn & Study ---------- */
  /* Before you start, the session checklist and kinds of session: the Director edits; the L&S and Tuition Coordinators suggest */
  const isDir = () => ME().role === 'director', canSug = () => !isDir() && ((ME().perms || []).some(p => p === 'lsc' || p === 'tcoord'));
  const SUBS = () => { const set = new Set(); (HD.saved || []).filter(d => d && !d.del && d.type === 'card').forEach(c => (c.subjects || []).forEach(x => x.name && set.add(x.name))); ['Mathematics', 'Physics', 'Chemistry', 'Biology'].forEach(x => set.add(x)); return [...set].sort(); };
  async function putList(what, val, label){ if(isDir()){ saveS({[what]: val}); return; }
    const why = (document.getElementById('lgWhy') || {}).value || '';
    try{ await hub.api('lscx', {method: 'POST', body: JSON.stringify({action: 'sug', what, val, label, why})}); toast('Suggested · the Director decides'); }catch(err){ toast(err.message); } }
  function listSheet(what, i){ const L = JSON.parse(JSON.stringify(what === 'bys' ? bysList() : what === 'ck' ? ckList() : kinds())), x = i === 'new' ? (what === 'bys' ? {k: 'i' + Date.now().toString(36), n: '', ex: '', subs: []} : what === 'ck' ? {t: ''} : '') : L[+i];
    const title = {bys: 'Before you start', ck: 'Session checklist', kinds: 'Kinds of session'}[what], subs = SUBS();
    openSheet(`<div class="hx"><h3>${i === 'new' ? 'Add' : 'Edit'} · ${title}</h3><button class="ib" data-close>✕</button></div>
      ${what === 'bys' ? `<label class="f"><span>Item</span><input class="in" id="lgN" value="${e(x.n)}"></label><label class="f"><span>Note</span><input class="in" id="lgE" value="${e(x.ex || '')}" placeholder="e.g. Casio fx-991 or similar"></label>
        <div class="f"><span>For · none ticked: everyone</span></div><div class="chips" id="lgS">${subs.map(sb => `<button type="button" class="chip${(x.subs || []).includes(sb) ? ' on' : ''}" data-lgsub="${e(sb)}">${e(sb)}</button>`).join('')}</div>`
      : what === 'ck' ? `<label class="f"><span>Item</span><input class="in" id="lgN" value="${e(x.t)}"></label>${x.hub ? `<p class="note">Pre-ticked from the Hub: ${e(HUBK[x.hub] || x.hub)}</p>` : ''}`
      : `<label class="f"><span>Kind</span><input class="in" id="lgN" value="${e(x)}"></label>`}
      ${i === 'new' ? '' : `<div class="r2" style="margin:10px 0"><button type="button" class="btn sm" data-lgmv="-1">Move up</button><button type="button" class="btn sm" data-lgmv="1">Move down</button></div>`}
      ${canSug() ? '<label class="f"><span>Why</span><input class="in" id="lgWhy" placeholder="Optional"></label>' : ''}
      <div class="r2" style="margin-top:10px">${i === 'new' ? '<span></span>' : `<button type="button" class="btn" id="lgDel">${canSug() ? 'Suggest removing' : 'Remove'}</button>`}<button type="button" class="btn n" id="lgSave">${canSug() ? 'Suggest' : 'Save'}</button></div>`);
    document.querySelectorAll('#sheet [data-lgsub]').forEach(b => b.onclick = () => b.classList.toggle('on'));
    const v = id => (document.getElementById(id) || {}).value.trim();
    document.getElementById('lgSave').onclick = () => { const n = v('lgN'); if(!n) return toast('Write the item');
      const it = what === 'bys' ? Object.assign({}, x, {n, ex: v('lgE'), subs: [...document.querySelectorAll('#sheet [data-lgsub].on')].map(b => b.dataset.lgsub)}) : what === 'ck' ? Object.assign({}, x, {t: n}) : n;
      if(i === 'new') L.push(it); else L[+i] = it; closeSheet(); putList(what, L, `${title} · ${n}`); };
    const d = document.getElementById('lgDel'); if(d) d.onclick = () => { L.splice(+i, 1); closeSheet(); putList(what, L, `${title} · remove ${what === 'kinds' ? x : x.n || x.t}`); };
    document.querySelectorAll('#sheet [data-lgmv]').forEach(b => b.onclick = () => { const j = +i + +b.dataset.lgmv; if(j < 0 || j >= L.length) return; [L[+i], L[j]] = [L[j], L[+i]]; closeSheet(); putList(what, L, `${title} · order`); }); }
  function listsHTML(){ const SG = ((SV && SV.sg) || []).filter(x => x.st === 'wait'), lbl = {bys: 'Before you start', ck: 'Session checklist', kinds: 'Kinds of session'};
    const row = (what, i, t, sub) => `<button type="button" class="it" data-lgl="${what}|${i}"><span class="t"><b>${e(t)}</b>${sub ? `<small>${e(sub)}</small>` : ''}</span><span class="chev">›</span></button>`;
    return `${isDir() && SG.length ? `<div class="h2">Suggested <span>${SG.length}</span></div>${SG.map(x => `<div class="card pad" style="border-left:3px solid var(--gold)"><b>${e(x.label)}</b><p class="note" style="margin:2px 0 6px">${e(lbl[x.what])} · from ${e(x.by)}${x.why ? ' · ' + e(x.why) : ''}</p><p class="note" style="margin:0 0 8px">${e(x.val.map(y => typeof y === 'string' ? y : y.n || y.t).join(' · '))}</p><div class="r2"><button type="button" class="btn sm" data-lgdec="${x.id}|0">Decline</button><button type="button" class="btn n sm" data-lgdec="${x.id}|1">Approve</button></div></div>`).join('')}` : ''}
      <div class="h2"><span>Before you start</span><button type="button" class="btn sm" data-lgl="bys|new">+ Add</button></div><div class="card">${bysList().map((x, i) => row('bys', i, x.n, (x.subs || []).length ? x.subs.join(', ') : 'Everyone')).join('') || '<p class="note">Nothing on the list.</p>'}</div>
      <div class="h2"><span>Session checklist</span><button type="button" class="btn sm" data-lgl="ck|new">+ Add</button></div><div class="card">${ckList().map((x, i) => row('ck', i, x.t, (x.hub ? 'pre-ticked from the Hub' : 'ticked by hand') + (x.first ? ' · session 1 only' : ''))).join('')}</div>
      <div class="h2"><span>Kinds of session</span><button type="button" class="btn sm" data-lgl="kinds|new">+ Add</button></div><div class="card">${kinds().map((x, i) => row('kinds', i, x, '')).join('')}</div>`; }
  document.addEventListener('click', async ev => { const t = ev.target.closest('[data-lgl],[data-lgdec]'); if(!t) return;
    if(t.dataset.lgl){ const [w, i] = t.dataset.lgl.split('|'); return listSheet(w, i); }
    const [id, ok] = t.dataset.lgdec.split('|'); let note = ''; if(ok === '0'){ note = prompt('Why not?') || ''; if(!note.trim()) return; }
    try{ await hub.api('lscx', {method: 'POST', body: JSON.stringify({action: 'sugdec', id, ok: ok === '1', note})}); toast(ok === '1' ? 'Approved' : 'Declined'); svAt = 0; if(window.hub && hub.pull) await hub.pull(); loadSV(); }catch(err){ toast(err.message); } });
  function settingsPage(){ if(!isDir()){ if(!canSug()) return '<p class="empty">Director only.</p>'; loadSV(); return `<h2 class="sec-h">Learn & Study</h2><p class="sec-p">You suggest · the Director decides</p>${listsHTML()}`; } loadSV(); const s = SET(), S = steps();
    const sw = (k, l, sub, on) => `<div class="toggle"><div class="t"><b>${l}</b>${sub ? `<small>${sub}</small>` : ''}</div><button class="sw-t ${on ? 'on' : ''}" data-lssw="${k}" role="switch" aria-checked="${!!on}" aria-label="${l}"></button></div>`;
    return `<h2 class="sec-h">Learn & Study</h2><p class="sec-p">What the Learning & Study Coordinator counts and sees.</p>
      <div class="h2">What counts</div><div class="card pad">${H.map(([k, l, sub]) => sw('h:' + k, l, sub, s.habits[k])).join('')}</div>
      <div class="card pad"><label class="f"><span>Slipping under</span><select class="in" data-lscset="slip">${[85, 80, 75, 70].map(v => `<option${+s.slip === v ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
        <label class="f"><span>Not keeping it under</span><select class="in" data-lscset="bad">${[65, 60, 55, 50].map(v => `<option${+s.bad === v ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
        <label class="f"><span>Check-ins</span><select class="in" data-lscset="every">${[[14, 'Every 2 weeks · weekly when slipping'], [7, 'Every week'], [28, 'Monthly · weekly when slipping']].map(([v, l]) => `<option value="${v}"${+s.every === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label></div>
      <div class="h2">Getting started steps</div><div class="card">${S.map((x, i) => `<div class="it"><span class="t"><b>${e(x)}</b></span><button class="ib" data-lsup="${i}" aria-label="Up">↑</button><button class="ib" data-lsrm="${i}" aria-label="Remove">✕</button></div>`).join('')}</div>
      <div class="card pad"><div class="r2"><input class="in" id="lsNew" placeholder="New step"><button class="btn" data-lsadd>Add</button></div></div>
      <div class="h2">What the Coordinator sees</div><div class="card pad">${sw('marks', 'Marks', 'SRA, assessment and school marks', s.marks)}</div>${listsHTML()}`; }
  const saveS = patch => saveSettings({lsc: Object.assign({}, (((typeof settingsKV === 'function' ? settingsKV() : HD.settings) || {}).lsc) || {}, patch)});

  /* ---------- events ---------- */
  document.addEventListener('click', ev => { const t = ev.target.closest('[data-lsfil],[data-lsstep],[data-lsobdone],[data-lschk],[data-lsnote],[data-lspw],[data-lspaper],[data-lssw],[data-lsup],[data-lsrm],[data-lsadd]'); if(!t) return; const x = t.dataset;
    if(x.lsfil){ FIL = x.lsfil; if(t.tagName !== 'A') re(); return; }
    if(x.lsstep){ const [k, i] = x.lsstep.split('|'), o = newOnes().find(z => z.key === k); saveK(O => { O.ob = Object.assign({}, O.ob); const cur = Object.assign({start: o ? o.start : t0(), steps: {}}, O.ob[k]); cur.steps = Object.assign({}, cur.steps); if(cur.steps[i]) delete cur.steps[i]; else cur.steps[i] = t0(); O.ob[k] = cur; }); return; }
    if(x.lsobdone){ saveK(O => { O.ob = Object.assign({}, O.ob); O.ob[x.lsobdone] = Object.assign({}, O.ob[x.lsobdone], {done: t0()}); }); toast('Moved to Keeping the system'); return; }
    if(x.lschk) return chkSheet(x.lschk); if(x.lsnote) return noteSheet(x.lsnote); if(x.lspw) return paperSheet(x.lspw);
    if(x.lspaper){ const k = x.lspaper; saveK(O => { O.paper = Object.assign({}, O.paper); if(O.paper[k]) delete O.paper[k]; else O.paper[k] = 1; }); memo.at = 0; return; }
    if(x.lssw){ const s = SET(); if(x.lssw.startsWith('h:')){ const k = x.lssw.slice(2); return saveS({habits: Object.assign({}, s.habits, {[k]: s.habits[k] ? 0 : 1})}); } return saveS({[x.lssw]: !s[x.lssw]}); }
    if(x.lsup){ const i = +x.lsup; if(!i) return; const S = steps().slice(); [S[i - 1], S[i]] = [S[i], S[i - 1]]; return saveS({steps: S}); }
    if(x.lsrm){ const S = steps().slice(); S.splice(+x.lsrm, 1); return saveS({steps: S}); }
    if(t.hasAttribute('data-lsadd')){ const v = (document.getElementById('lsNew') || {}).value || ''; if(!v.trim()) return; return saveS({steps: steps().concat(v.trim())}); }
  });
  document.addEventListener('change', ev => { const t = ev.target; if(t.dataset && t.dataset.lscset) saveS({[t.dataset.lscset]: +t.value}); if(t.hasAttribute && t.hasAttribute('data-lstut')){ TUT = t.value; re(); } });
  /* ---------- the commitment track (terms, 19 Dec): measured effort, never grades ---------- */
  const CMS = {concern: ['w', 'Concern raised'], plan: ['w', 'Improvement plan'], final: ['b', 'Final warning'], stopped: ['b', 'Tuition stopped'], ok: ['g', 'Back on track']};
  const cmSet = () => Object.assign({sra: 3, abs: 2, late: 3}, SET().cm || {});
  function commits(){ const M = data(), t = t0(), W = weeks().slice(-4), from = HD.addDays(t, -30), th = cmSet(), CM = (SV && SV.cm) || {}, NT = (SV && SV.nt) || [];
    const E = Object.values(((store.get('lhq_logs', {e: {}}) || {}).e) || {}).filter(x => x && !x.x && x.ty === 's' && x.d >= from && x.d < t);
    const told = new Set(NT.filter(n => n.kind === 'abs').map(n => n.st + '|' + n.d));
    /* everyone on a current tuition card, not only students on a plan */
    const byK = new Map(M.S.filter(s => !s.mara).map(s => [s.key, s]));
    (HD.saved || []).filter(c => c && !c.del && c.type === 'card' && c.student && (!c.periodEnd || c.periodEnd >= t)).forEach(c => { const key = nk(c.student); if(!byK.has(key)) byK.set(key, {key, st: c.student, h: {sra: {}}}); });
    return [...byK.values()].map(s => { let due = 0, ok = 0; W.forEach(w => { const v = (s.h.sra || {})[w]; if(v){ ok += v[0]; due += v[1]; } });
      const mine = E.filter(x => String(x.k || '').split('|')[0] === s.key), abs = mine.filter(x => x.a === 'absent' && !told.has(s.key + '|' + x.d)).length, late = mine.filter(x => x.a === 'late').length, miss = due - ok;
      const hit = [miss >= th.sra ? `${miss} of ${due} SRAs late or not handed in (4 weeks)` : '', abs >= th.abs ? `${abs} sessions missed without notice (30 days)` : '', late >= th.late ? `late ${late} times (30 days)` : ''].filter(Boolean);
      const c = CM[s.key] || null; return {s, miss, due, abs, late, hit, c, rec: [`${miss} of ${due} SRAs late or missing`, `${abs} missed without notice`, `late ${late} times`].join(' · ')}; })
      .filter(x => x.hit.length || (x.c && !['ok', 'stopped'].includes(x.c.step))).sort((a, b) => (b.c ? 1 : 0) - (a.c ? 1 : 0) || b.hit.length - a.hit.length); }
  function commitPage(){ loadSV(); const L = commits(), th = cmSet(), t = t0();
    const btn = (x, step, l, n) => `<button type="button" class="btn sm${n ? ' n' : ''}" data-cmgo="${e(x.s.key)}|${step}">${l}</button>`;
    return `<a class="crumb" href="#lsc">‹ Learn & Study</a><div class="ph"><div class="tt"><h1>Commitment</h1><p>Flagged at ${th.sra} SRAs in 4 weeks, ${th.abs} missed without notice or late ${th.late} times in a month · as our terms say</p></div></div>
      <div class="card">${L.map(x => { const st = x.c && x.c.step, P = x.c && x.c.plan, over = P && P.to && P.to < t;
        const next = !st || st === 'ok' ? btn(x, 'concern', 'Tell the parent', 1) : st === 'concern' ? btn(x, 'plan', 'Start a plan', 1) + btn(x, 'ok', 'Back on track') : st === 'plan' ? btn(x, 'ok', 'Targets met') + btn(x, 'final', 'Final warning', over) : st === 'final' ? btn(x, 'ok', 'Back on track') + (ME().role === 'director' ? btn(x, 'stopped', 'Stop tuition') : '<small class="note">The Director stops tuition</small>') : '';
        return `<div class="it" style="align-items:flex-start"><span class="t"><b>${e(x.s.st)}${st ? ` <span class="ls-pill ${CMS[st][0]}">${CMS[st][1]}</span>` : ''}</b><small>${e(x.hit.join(' · ') || x.rec)}</small>${P ? `<small>Plan until ${dl(P.to)}${over ? ' · <b style="color:var(--rd)">ended</b>' : ''}: ${e(P.tg)}</small>` : ''}
          <span class="acts" style="margin-top:6px">${next}<a class="btn sm" href="#lsc/stu/${encodeURIComponent(x.s.key)}">Student</a></span></span></div>`; }).join('') || '<p class="empty">Nobody crossed a line. Good.</p>'}</div>
      <p class="note">Grades are never the reason. Each step tells the family in the Hub, with the record.</p>`; }
  let CMF = null;
  function cmSheet(){ const f = CMF, x = commits().find(y => y.s.key === f.key) || {s: {st: f.key}, rec: ''};
    openSheet(`<div class="hx"><h3>${e({concern: 'Tell the parent', plan: 'Improvement plan', final: 'Final warning', stopped: 'Stop tuition', ok: 'Back on track'}[f.step])} · ${e(x.s.st)}</h3><button class="ib" data-close>✕</button></div>
      ${['concern', 'final'].includes(f.step) ? `<label class="f"><span>The record the family sees</span><textarea class="in" id="cmRec" rows="3" maxlength="400">${e(f.rec != null ? f.rec : x.hit.join('; ') || x.rec)}</textarea></label>` : ''}
      ${f.step === 'plan' ? `<div class="f"><span>How long</span><div class="chips">${[2, 3, 4].map(n => `<button type="button" class="chip${f.wk === n ? ' on' : ''}" data-cmwk="${n}">${n} weeks</button>`).join('')}</div></div><label class="f"><span>Targets, agreed with the parent and student</span><textarea class="in" id="cmTg" rows="3" maxlength="600">${e(f.tg || 'Every SRA handed in on time; no sessions missed without notice; on time for every session.')}</textarea></label>` : ''}
      ${f.step === 'stopped' ? '<p class="note">The family is told, and unused paid sessions are refunded by bank transfer within 30 days, as our terms say.</p>' : ''}
      <button type="button" class="btn n full" id="cmGo">${f.step === 'stopped' ? 'Stop tuition' : 'Send'}</button>`);
    document.querySelectorAll('[data-cmwk]').forEach(b => b.onclick = () => { f.tg = document.getElementById('cmTg').value; f.wk = +b.dataset.cmwk; cmSheet(); });
    document.getElementById('cmGo').onclick = async ev => { const v = id => (document.getElementById(id) || {}).value || ''; ev.target.disabled = true;
      try{ await hub.api('lscx', {method: 'POST', body: JSON.stringify({action: 'commit', st: x.s.st, name: x.s.st, step: f.step, rec: v('cmRec'), tg: v('cmTg'), to: f.step === 'plan' ? HD.addDays(t0(), 7 * f.wk) : ''})});
        if(typeof closeSheet === 'function') closeSheet(); toast('Sent'); svAt = 0; await loadSV(); }
      catch(err){ ev.target.disabled = false; toast(err.message || 'Couldn\'t send.'); } }; }
  document.addEventListener('click', ev => { const b = ev.target.closest && ev.target.closest('[data-cmgo]'); if(!b) return; const [key, step] = b.dataset.cmgo.split('|'); CMF = {key, step, wk: 3}; cmSheet(); });
  function route(a, b){ if(!may()) return '<p class="empty">For the Learning & Study Coordinator.</p>'; const W = h => `<div class="mw">${h}</div>`;
    if(a === 'keep') return W(keepPage()); if(a === 'commit') return W(commitPage()); if(a === 'stu') return W(stuPage(decodeURIComponent(b || ''))); if(a === 'start') return W(startPage(decodeURIComponent(b || ''))); if(a === 'work') return W(workPage()); if(a === 'log') return W(logPage(decodeURIComponent(b || ''))); return W(home()); }
  return {route, home, settingsPage, todayJobs, coverJobs, isLSC, may};
})();

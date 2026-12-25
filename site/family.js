/* LHQ Hub › students and parents (Stage 2). A student sees their sessions (and confirms them with ✓ or ✕), their SRAs,
   their timetable and progress; a parent sees each of their children, the same counts, and their payments.
   Everything comes from /api/hub/family, which sends only this person's own children. Rendered by index.html at #me…  */
window.FAM = (function(){
  const CK = 'lhq_family';
  const read = (k, d) => { try{ const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; }catch(e){ return d; } };
  const write = (k, v) => { try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} };
  /* ARS + SRA: the ARS tick is a guide for the student (kept on this device); the tutor records the ARS score from the sheet */
  const arsDone = id => !!(read('lhq_arsdone', {})[id]);
  const steps = x => `<span class="f-2s"><button type="button" class="${arsDone(x.id) ? 'on' : ''}" data-fars="${esc(x.id)}" aria-label="ARS done"><i>✓</i>ARS</button><button type="button" class="${x.done ? 'on' : ''}" data-fdone="${esc(x.id)}" aria-label="SRA done"><i>✓</i>SRA</button></span>`;
  const DAYN = {Mo:'Mon',Tu:'Tue',We:'Wed',Th:'Thu',Fr:'Fri',Sa:'Sat',Su:'Sun'};
  const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'], WD = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const P = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
  const day = s => s ? `${WD[P(s).getDay()]} ${P(s).getDate()} ${MON[P(s).getMonth()]}` : '';
  const dshort = s => s ? `${P(s).getDate()} ${MON[P(s).getMonth()]}` : '';
  const mk = n => 'MWK ' + Math.round(+n || 0).toLocaleString('en-US');
  const firstN = n => window.lhqFirst ? lhqFirst(n) : String(n || '').trim().split(/\s+/)[0];
  const DLI = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>';
  let perSel = 'tp';
  const sub = n => String(n || '').replace(/^Mathematics$/i, 'Maths');
  /* one core Hub for every student, plus extras each student switches on (Mockup 47): Home cards, Focus, Plan my day, Habits and streaks, Review, My own tracker */
  const full = () => isParent() || ((window.VIEWAS || ((window.hub && hub.session && hub.session()) || {}).me || {}).view === 'full');
  /* Lean with features added one at a time (✎ on Home); Full is every feature on; parents always see everything */
  const FEAT = [['cards','Home cards','Reviews this week, topics dropping, countdowns'],['focus','Focus timer','Rounds of 25 or 50 min, minutes recorded'],['plan','Plan my day','Day and Year views, study blocks'],['habits','Habits and streaks','Your streaks, and effort against the period before'],['review','Review and reflection','Week, month, term; two lines a week'],['own','My own tracker','Spaced reviews for school topics · self-marked']];
  const isTrk = () => ((((((window.hub && hub.session && hub.session()) || {}).me) || {}).perms) || []).includes('trk');   // a Study Tracker account (Mockup 41)
  const has = f => full() || (isTrk() && ['own', 'focus', 'cards', 'habits', 'plan'].includes(f)) || !!((((((window.hub && hub.session && hub.session()) || {}).me) || {}).feat) || {})[f];
  const nAdded = () => FEAT.filter(([f]) => has(f)).length;
  let data = read(CK, null), loading = null, err = '', opened = false, kidI = +(read('lhq_family_kid', 0)) || 0;
  if(data && data.sraLate && window.SRA) try{ SRA.setConf(data.sraLate); }catch(e){}

  if(!document.getElementById('famCss')){ const st = document.createElement('style'); st.id = 'famCss'; st.textContent = `
.f-ok,.f-no{flex:none;width:40px;height:40px;border-radius:50%;border:1px solid var(--line);background:var(--surface);font-weight:900;font-size:16px;display:grid;place-items:center;padding:0;cursor:pointer}
.f-ok{background:var(--ok);border-color:var(--ok);color:#fff}.f-no{color:var(--rd)}
.f-status{display:flex;gap:12px;align-items:flex-start;background:var(--surface);border:1px solid var(--line);border-left:4px solid var(--c);border-radius:14px;padding:12px 14px;margin:0 0 14px;color:inherit;text-decoration:none}
.f-status .dot{flex:none;width:28px;height:28px;border-radius:50%;background:color-mix(in srgb,var(--c) 15%,transparent);color:var(--c);display:grid;place-items:center;font-weight:900;font-size:14px}
.f-status .t b{display:block;font-size:15px;line-height:1.35}.f-status .t small{display:block;color:var(--muted);font-size:13px;margin-top:3px;line-height:1.4}.f-status a{color:var(--accent);font-weight:800;text-decoration:none}
.f-st-ok{--c:var(--ok,#1f7a4d)}.f-st-am{--c:var(--am,#b7791f)}.f-st-rd{--c:var(--rd,#c0392b)}.f-st-bl{--c:var(--accent)}
.f-band{flex:none;font-size:12.5px;font-weight:800;border-radius:99px;padding:3px 10px;white-space:nowrap;--c:var(--ok,#1f7a4d);background:color-mix(in srgb,var(--c) 14%,transparent);color:var(--c)}
.f-b-ok{--c:var(--accent)}.f-b-shaky{--c:var(--am,#b7791f)}.f-b-weak{--c:var(--rd,#c0392b)}
.f-mk{flex:none;width:22px;height:22px;border-radius:50%;display:grid;place-items:center;font-size:12px;font-weight:900;border:2px solid var(--line);color:transparent}
.f-mk.ok{background:var(--ok);border-color:var(--ok);color:#fff}.f-mk.am{border-color:var(--am);color:var(--am);background:var(--am-bg)}.f-mk.rd{background:var(--rd);border-color:var(--rd);color:#fff}.f-mk.bl{border-color:var(--bl);color:var(--bl);background:var(--bl-bg)}
.f-bar{display:block;height:8px;border-radius:5px;background:var(--line2);position:relative;margin:7px 0 2px}.f-bar i{position:absolute;left:0;top:0;bottom:0;border-radius:5px;background:var(--ok)}.f-bar b{position:absolute;top:-3px;width:3px;height:14px;border-radius:2px;background:var(--ink)}
.f-n{float:right;font-weight:800}
.f-cal a span i.o{background:var(--ok)}
.f-dayl{font-size:12.5px;font-weight:700;color:var(--accent);text-decoration:none}
.f-kids{display:flex;gap:6px;overflow-x:auto;padding:2px 0 10px}
.f-kid{flex:none;border:1px solid var(--line);background:var(--surface);border-radius:12px;padding:8px 12px;font:inherit;font-weight:700;font-size:13px;display:flex;align-items:center;gap:7px;cursor:pointer;color:var(--ink)}
.f-kid.on{border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)}
.f-av{width:22px;height:22px;border-radius:50%;background:var(--bl-bg);color:var(--bl);display:grid;place-items:center;font-size:11px;font-weight:800}
.f-tick{flex:none;width:26px;height:26px;border-radius:50%;border:2px solid var(--line);display:grid;place-items:center;background:none;padding:0;font-weight:900;color:transparent;cursor:pointer}
.f-tick.on{background:var(--ok);border-color:var(--ok);color:#fff}
.f-dl{display:flex;align-items:center;justify-content:center;gap:8px}.f-per{display:flex!important;width:100%;margin-bottom:10px}.f-per button{flex:1;padding-left:6px!important;padding-right:6px!important}
.f-big{font-size:28px;font-weight:800;color:var(--brand);font-variant-numeric:tabular-nums}.f-sch{margin-top:10px;border-top:1px solid var(--line2);padding-top:6px}.f-sch .row{display:flex;justify-content:space-between;gap:10px;padding:4px 0;font-size:13.5px}.f-dli{flex:none;color:var(--muted)}
.f-2s{display:flex;gap:6px;flex:none;align-items:center}.f-2s button{display:inline-flex;align-items:center;gap:5px;height:34px;padding:0 10px 0 6px;border-radius:17px;border:1.5px solid var(--line);background:var(--surface);color:var(--muted);font:inherit;font-size:12.5px;font-weight:800;cursor:pointer}
.f-2s button i{width:20px;height:20px;border-radius:50%;border:2px solid var(--line);display:grid;place-items:center;font-style:normal;font-size:11px;color:transparent}.f-2s button.on{color:var(--ok);border-color:var(--ok)}.f-2s button.on i{background:var(--ok);border-color:var(--ok);color:#fff}
.f-pk{display:flex;align-items:center;gap:14px;padding:12px 14px;color:var(--ink);text-decoration:none}.f-pk .t{flex:1;min-width:0}.f-pk .t b{display:block}.f-pk .t small{color:var(--muted);font-size:12.5px}.f-ring{flex:none}
.f-day{width:40px;flex:none;text-align:center;line-height:1.1}.f-day small{display:block;font-size:10.5px;font-weight:800;color:var(--muted);text-transform:uppercase}.f-day b{font-size:18px;color:var(--brand)}
.f-sm{display:flex;align-items:center;gap:6px;margin-top:6px;font-size:12.5px;color:var(--muted);font-weight:700}.f-sm .in{width:58px;min-height:34px;padding:4px 8px;text-align:center}
.it .t b.f-aty{display:flex;align-items:center;gap:6px}.f-aty svg{flex:none}
.f-onl{display:inline-block;font-size:11px;font-weight:800;border-radius:20px;padding:1px 8px;background:#e3eefc;color:#1f4aa8;vertical-align:1px}[data-theme=dark] .f-onl{background:#1d2c48;color:#9db8f5}.f-told{color:var(--am);font-weight:800}.f-told.lt{color:var(--brand)}
.f-seg{display:grid;grid-template-columns:repeat(3,1fr);border:1px solid var(--line);border-radius:10px;overflow:hidden;margin-bottom:10px}.f-seg button{border:0;background:var(--bg);padding:10px 6px;font:inherit;font-weight:800;color:var(--muted);cursor:pointer}.f-seg button.on{background:var(--accent);color:var(--onaccent,#fff)}.f-seg button:disabled{opacity:.4;cursor:default}
.f-g2,.f-g4{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}.f-g2 .f-opt,.f-g4 .f-opt{width:100%;margin:0}
.f-wa{display:flex;justify-content:center;background:#1f8f4e!important;border-color:#1f8f4e!important;color:#fff!important;text-decoration:none}
.f-self{font-size:11.5px;font-weight:800;color:var(--am)}
.f-q{display:flex;align-items:center;gap:10px;padding:9px 0;border-top:1px solid var(--line2)}.f-q:first-child{border-top:0}.f-qt{flex:1;min-width:0}.f-qt b{display:block;font-size:14px}.f-qt small{display:block;color:var(--muted);font-size:12px;line-height:1.35}
.f-stp{display:flex;align-items:center;gap:4px}.f-stp button{width:34px;height:34px;border-radius:10px;border:1.5px solid var(--line);background:var(--surface);color:var(--ink);font:inherit;font-size:17px;font-weight:800;cursor:pointer}.f-stp b{min-width:28px;text-align:center;font-size:17px}.f-stp em{font-style:normal;color:var(--muted);font-weight:700;font-size:13px}
.f-mk2{display:grid;grid-template-columns:1fr auto 1fr 52px;gap:8px;align-items:center}.f-all{width:100%;border:0;background:none;color:var(--brand);font:inherit;font-weight:800;cursor:pointer;text-align:left}
.f-four{display:grid;grid-template-columns:repeat(4,1fr);text-align:center;gap:4px}.f-four b{display:block;font-size:20px;color:var(--brand)}.f-four small{color:var(--muted);font-size:12px}
.f-opt{display:flex;gap:10px;align-items:center;width:100%;text-align:left;border:1px solid var(--line);background:var(--surface);border-radius:12px;padding:11px 12px;margin:6px 0;font:inherit;font-weight:700;color:var(--ink);cursor:pointer}
.f-opt.on{border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)}
.f-cal{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;text-align:center}.f-cal span{font-size:11px;color:var(--muted);font-weight:700}
.f-cal a{border:1px solid var(--line2);background:var(--surface);border-radius:10px;padding:6px 0 5px;font-weight:700;font-size:13px;min-height:42px;display:flex;flex-direction:column;align-items:center;gap:3px;text-decoration:none;color:var(--ink)}
.f-cal a.on{border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)}.f-cal a.mute{opacity:.4}
.f-rs{background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:12px 14px;margin-bottom:12px}
.f-rs .hd b{font-size:15.5px}.f-rs .hd small{color:var(--muted);font-size:12.5px;margin-left:6px}
.f-q{margin:10px 0 0}.f-ql{font-size:12.5px;font-weight:700;color:var(--muted);margin-bottom:6px;display:flex;justify-content:space-between}
.f-row{display:flex;gap:8px}.f-row button{flex:1;min-height:40px;border-radius:12px;border:1.5px solid var(--line);background:var(--surface);font:inherit;font-weight:800;color:var(--muted);cursor:pointer;padding:6px 4px}
.f-row button.on{background:var(--accent);border-color:var(--accent);color:var(--onaccent)}
.f-got{display:flex;gap:14px;flex-wrap:wrap}.f-got button{display:inline-flex;align-items:center;gap:7px;border:0;background:none;padding:6px 2px;font:inherit;font-weight:700;font-size:13.5px;color:var(--ink);cursor:pointer}
.f-cfr{display:flex;align-items:center;gap:10px;background:var(--am-bg);border-radius:12px;padding:8px 10px;margin:4px 0 2px}.f-cfr span{flex:1;font-size:13px;font-weight:700}
.f-wk{border-color:var(--gold)}.f-wk .tg{font-size:10.5px;font-weight:800;color:var(--am);text-transform:uppercase;letter-spacing:.07em}
.f-cal i{width:5px;height:5px;border-radius:50%;background:var(--bl);display:inline-block;margin:0 1px}.f-cal i.g{background:var(--gold)}`; document.head.appendChild(st); }

  async function fetchData(){
    if(loading) return loading;
    loading = (async () => {
      try{ const j = await hub.api('family' + (window.VIEWAS && VIEWAS.id ? '?as=' + encodeURIComponent(VIEWAS.id) : '')); data = Object.assign(j, {at: Date.now()});
        /* a Study Tracker account that became a full LHQ account (C3): the menu follows */
        try{ const s0 = hub.session(); if(!window.VIEWAS && s0 && s0.me && j.me && JSON.stringify(s0.me.perms || []) !== JSON.stringify(j.me.perms || [])){ s0.me.perms = j.me.perms || []; localStorage.setItem('lhq_session', JSON.stringify(s0)); if(window.LHQNav && LHQNav.refresh) try{ LHQNav.refresh(); }catch(e){} } }catch(e){} if(window.SRA && j.sraLate) SRA.setConf(j.sraLate); write(CK, data); err = ''; if(window.PROF) PROF.setPref((j.mine || {}).pref || ''); }
      catch(e){ err = navigator.onLine ? e.message : 'offline'; }
      loading = null; render(); if(window.lhqBellRefresh) lhqBellRefresh();
    })();
    return loading;
  }
  /* stay current when a page is opened, not on a timer (Batch A5): on coming back to the app, and on moving to another page if
     what's shown is over a minute old (not while something is being filled in). Push notifications cover what happens in between. */
  (() => {
    const busy = () => (typeof form !== 'undefined' && form) || document.querySelector('#sheet:not([hidden])') || (document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName));
    const tick = min => { if(document.visibilityState !== 'visible' || !location.hash.startsWith('#me') || !data || busy()) return; if(Date.now() - (data.at || 0) > min) fetchData(); };
    document.addEventListener('visibilitychange', () => tick(15000));
    addEventListener('pageshow', () => tick(15000));
    addEventListener('hashchange', () => tick(60000));
  })();
  const me = () => window.VIEWAS || (hub.session() || {}).me || {};
  const isParent = () => me().role === 'parent';
  /* the progress ladder (Mockup 66): students only; drawn empty states on student and parent pages */
  const LDon = k => !!window.LADDER && LADDER.on() && !isParent() && !(k && k.hideRev), LDe = () => !!window.LADDER && LADDER.on();
  function ldCtx(k, s0){ if(!window.MARKS) return; const ps = s0 && ((k.prog && k.prog.subs) || []).find(p => p.sub === s0), it = s0 && (k.sras || []).find(x => x.sub === s0 && x.prog), seq = it && window.SRA && SRA.SEQ ? SRA.SEQ[it.prog] : null;
    MARKS.ctx = LDon(k) ? {lad: true, sec: new Set((k.secure || []).filter(x => !x.self).map(x => x.sub + '|' + x.topic)), prog: ps || null, seq: seq ? {[s0]: seq} : {}} : null; }
  const kids = () => (data && data.kids) || [];
  const kid = () => kids()[Math.min(kidI, Math.max(0, kids().length - 1))];
  /* exams: targets, On track and the student's papers (exams.js, examsui.js) */
  const nsub = v => String(v || '').trim().toLowerCase().replace(/^maths$/, 'mathematics');
  const exInfo = (k, x) => window.EXUI && k.exam ? EXUI.info(x.k, k.exam, ((k.marks || {}).w || []).filter(m => m.sub === x.sub)) : null;
  const choices = k => { if(!k || !k.exam || !window.EXAMS) return [];
    const L = k.subjects.map(x => { const i = exInfo(k, x); return i && i.c.code ? {code: i.c.code, ex: i.c.ex, as: i.c.as, lhq: 1} : null; }).filter(Boolean);
    ((k.exam.myexams || {})[k.key] || []).forEach(c => { if(!L.some(y => y.code === c.code && y.ex === c.ex)) L.push(Object.assign({removable: !isParent()}, c)); });
    return L; };
  function mineCtx(){ const k = kid(); if(!k || isParent()) return null;
    return {mine: ((k.exam && k.exam.myexams || {})[k.key] || []).slice(), lhq: choices(k).filter(c => c.lhq),
      save: async list => { await hub.api('exams', {method:'POST', body: JSON.stringify({action:'myexams', st: k.key, list})}); await fetchData(); }}; }
  /* LHQ's topical dates for the student's subjects, beside the tutors' assessments */
  const comingOf = k => { const t = T(), end = HD.isoOf(new Date(HD.parseISO(t).getTime() + 14 * 864e5)), L = (k.coming || []).slice();
    ((k.exam && k.exam.set && k.exam.set.topicals) || []).filter(x => x.d >= t && x.d <= end).forEach(x => { const s0 = k.subjects.find(y => nsub(y.sub) === nsub(x.sub) && (!x.ex || ((exInfo(k, y) || {c: {}}).c.ex || x.ex) === x.ex)); if(s0) L.push({d: x.d, s: '', sub: s0.sub, ak: x.ak || 'm', tp: x.tp ? [x.tp] : [], lhq: 1}); });
    return L.sort((a, b) => (a.d + (a.s || '')).localeCompare(b.d + (b.s || ''))); };
  const T = () => (data && data.today) || HD.today();

  /* ---------- pieces ---------- */
  function sesRow(x){
    const pct = x.planned ? Math.min(100, Math.round(x.had / x.planned * 100)) : 0, mark = x.planned ? Math.round(x.expected / x.planned * 100) : 0, behind = x.behind >= 2;
    return `<a class="it" href="#me/subject/${encodeURIComponent(x.k)}"><span class="f-mk ${behind ? 'am' : 'ok'}">${behind ? '!' : '✓'}</span><span class="t"><b>${esc(sub(x.sub))} <span class="f-n">${x.had}/${x.planned || '?'}</span></b>
      <span class="f-bar"><i style="width:${pct}%"></i><b style="left:${mark}%"></b></span>${x.owed ? `<small>${x.owed} owed</small>` : ''}</span><span class="chev">›</span></a>`;
  }
  /* what the tutor logged, so it can be checked: 15:00–15:50 · 50 min · Late */
  const mm = v => { const m = /^(\d{1,2}):(\d{2})/.exec(String(v || '')); return m ? +m[1] * 60 + +m[2] : null; };
  const logged = e => { const a = mm(e.t1), b = mm(e.t2), n = a != null && b != null && b > a ? b - a : 0;
    return [e.t1 && e.t2 ? `${esc(e.t1)}–${esc(e.t2)}` : esc(e.t1 || ''), n ? (n >= 60 ? `${Math.floor(n / 60)} h${n % 60 ? ' ' + n % 60 + ' min' : ''}` : n + ' min') : '', e.a && e.a !== 'attended' ? esc(e.a[0].toUpperCase() + e.a.slice(1)) : ''].filter(Boolean).join(' · '); };
  const confirmRow = e => `<div class="it"><span class="f-mk am">!</span><span class="t"><b>${esc(sub(e.sub))} · ${day(e.d)}</b><small style="white-space:normal"><span style="font-weight:800;color:var(--ink)">${logged(e)}</span> · logged by ${esc(firstN(e.tutor))} · ${Math.max(1, Math.round(e.left / 36e5))} h left to check</small></span>
    <button class="f-ok" data-fcf="yes:${esc(e.id)}" aria-label="Yes, it happened">✓</button><button class="f-no" data-fcf="no:${esc(e.id)}" aria-label="Not right">✕</button></div>`;
  const answerRow = e => `<div class="it" style="flex-wrap:wrap"><span class="f-mk am">!</span><span class="t"><b>${esc(firstN(e.tutor))}: “${esc(e.cf.tutorNote)}”</b><small>${esc(sub(e.sub))} · ${day(e.d)} · kept ${esc(e.t1)}–${esc(e.t2)}</small></span>
    <span class="acts" style="width:100%;margin:8px 0 0 34px"><button class="btn sm n" data-frep="ok:${esc(e.id)}">OK</button><button class="btn sm" data-frep="no:${esc(e.id)}">Still not right</button></span></div>`;
  const STL = {waiting:'Waiting', confirmed:'Confirmed', auto:'Confirmed itself', disputed:'Not right', settled:'Settled'};
  const stMark = e => !e.st ? `<span class="f-mk am">!</span>` : ['confirmed','auto','settled'].includes(e.st) ? '<span class="f-mk ok">✓</span>' : e.st === 'disputed' ? '<span class="f-mk rd">!</span>' : '<span class="f-mk"></span>';
  const stText = e => e.a === 'absent' ? 'Absent · owed' : e.a === 'cancelled' ? 'Cancelled · owed' : e.st === 'disputed' ? ({tutor:'With your tutor', student:'Your tutor answered', lhq:'With LHQ'}[e.cf && e.cf.step] || 'Not right') : e.st === 'settled' ? 'Settled' + (e.cf && e.cf.lost ? ` · ${e.cf.lost} min off` : '') : e.st === 'waiting' ? `${Math.max(1, Math.round(e.left / 36e5))} h` : (STL[e.st] || '');
  const kidChips = () => kids().length > 1 ? `<div class="f-kids">${kids().map((k, i) => `<button class="f-kid ${k === kid() ? 'on' : ''}" data-fkid="${i}"><span class="f-av">${esc(k.name[0])}</span>${esc(firstN(k.name))}</button>`).join('')}</div>` : '';

  /* ---------- absence and late notices: "Can't come" on a session that hasn't started ---------- */
  const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  const tm = v => { const m = /^(\d{1,2}):(\d{2})/.exec(String(v || '')); return m ? +m[1] * 60 + +m[2] : null; };
  const open4 = (x, late) => x.date > T() || (x.date === T() && tm(x.s) != null && tm(x.s) + (late ? 15 : 0) > nowMin());
  const toldL = n => n.kind === 'late' ? `About ${n.mins} min late` : `Absent · ${n.why.toLowerCase()}`;
  function sesTell(x){
    const n = x.told, can = open4(x, n && n.kind === 'late');
    const onl = /online/i.test(x.where || ''), joinOk = onl && x.link && /^https:\/\//.test(x.link) && x.date === T() && tm(x.s) != null && nowMin() >= tm(x.s) - 10 && nowMin() <= (tm(x.e) != null ? tm(x.e) : tm(x.s) + 60);
    return `<div class="it"><span class="cal-t">${esc(x.s)}<small>${esc(x.e)}</small></span><span class="t"><b>${esc(sub(x.sub))}${x.mu ? ' · make-up' : ''}</b><small>${onl ? '<span class="f-onl">Online</span> ' : ''}${n ? `<span class="f-told${n.kind === 'late' ? ' lt' : ''}">${esc(toldL(n))}</span>` : esc(x.tutor)}</small></span>
      ${joinOk ? `<a class="btn sm n" href="${esc(x.link)}" target="_blank" rel="noopener">Join</a>` : ''}${n ? (can ? `<button class="btn sm" data-funtell="${esc(n.id)}">Undo</button>` : '') : open4(x, true) ? `<button class="btn sm" data-ftell="${esc(x.date)}|${esc(x.sub)}|${esc(x.s)}">Can't come</button>` : ''}</div>`;
  }
  let NT = null;
  function tellSheet(){
    const f = NT, started = !open4({date: f.d, s: f.s}, false);
    if(started && f.kind !== 'late') f.kind = 'late';
    const opt = (on, attr, l) => `<button class="f-opt ${on ? 'on' : ''}" ${attr}><span class="f-tick ${on ? 'on' : ''}">✓</span>${l}</button>`;
    openSheet(`<div class="hx"><h3>${esc(sub(f.sub))} · ${f.d === T() ? 'today' : day(f.d)} ${esc(f.s)}</h3><button class="ib" data-close>✕</button></div>
      <div class="f-seg">${[['abs','Absent'],['late','Late'],['days','A few days']].map(([k, l]) => `<button class="${f.kind === k ? 'on' : ''}" data-ftk="${k}" ${started && k !== 'late' ? 'disabled' : ''}>${l}</button>`).join('')}</div>
      ${f.kind === 'late' ? `<div class="f-g4">${[10,15,30,45].map(m => opt(f.mins === m, `data-ftm="${m}"`, m + ' min')).join('')}</div>`
        : `${f.kind === 'days' ? `<div class="r2" style="margin:10px 0 4px"><label class="f" style="margin:0"><span>From</span><input class="in" type="date" id="ftFrom" value="${f.from}" min="${T()}"></label><label class="f" style="margin:0"><span>To</span><input class="in" type="date" id="ftTo" value="${f.to}" min="${T()}"></label></div>` : ''}
          <div class="f-g2">${['Sick','School event','Travel','Other'].map(w => opt(f.why === w, `data-ftw="${esc(w)}"`, w)).join('')}</div>`}
      ${window.TERMS && f.kind !== 'late' ? TERMS.ctx('absence', f.kind === 'days' ? null : ((new Date(f.d + 'T' + (f.s || '00:00') + ':00') - Date.now()) / 36e5)) : ''}
      <label class="f" style="margin-top:10px"><span>Note</span><input class="in" id="ftNote" value="${esc(f.note)}" maxlength="300"></label>
      <button class="btn n full" id="ftSend" ${(f.kind === 'late' ? f.mins : f.why) ? '' : 'disabled'}>Send</button>`);
    document.querySelectorAll('[data-ftk]').forEach(b => b.onclick = () => { f.kind = b.dataset.ftk; tellSheet(); });
    document.querySelectorAll('[data-ftw]').forEach(b => b.onclick = () => { f.why = b.dataset.ftw; tellSheet(); });
    document.querySelectorAll('[data-ftm]').forEach(b => b.onclick = () => { f.mins = +b.dataset.ftm; tellSheet(); });
    const keep = () => { f.note = $('ftNote').value; if($('ftFrom')){ f.from = $('ftFrom').value; f.to = $('ftTo').value; } };
    $('ftNote').oninput = keep; if($('ftFrom')){ $('ftFrom').onchange = keep; $('ftTo').onchange = keep; }
    $('ftSend').onclick = async () => { keep(); $('ftSend').disabled = true; const k = kid();
      const body = f.kind === 'days' ? {action:'notice', st:k.key, kind:'abs', why:f.why, from:f.from, to:f.to, note:f.note}
        : {action:'notice', st:k.key, kind:f.kind, why:f.why, mins:f.mins, d:f.d, sub:f.sub, s:f.s, note:f.note};
      const j = await post(body, 'Sent'); if(!j){ $('ftSend') && ($('ftSend').disabled = false); return; }
      const soon = f.kind !== 'days' && f.d === T() && tm(f.s) != null && tm(f.s) - nowMin() < 120;
      if(soon && k.lhqPhone){ const msg = `Hello LHQ, this is ${me().name}${isParent() ? ` (${firstN(k.name)}'s parent)` : ''}. ${isParent() ? firstN(k.name) : 'I'} ${f.kind === 'late' ? `will be about ${f.mins} min late for` : "can't come to"} ${f.sub} today at ${f.s}${f.kind === 'abs' ? ` (${f.why.toLowerCase()})` : ''}.${f.note ? ' ' + f.note : ''}`;
        openSheet(`<div class="hx"><h3>Sent</h3><button class="ib" data-close>✕</button></div><a class="btn n full f-wa" href="https://wa.me/${k.lhqPhone}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener" data-close>WhatsApp LHQ</a><button class="btn full" style="margin-top:8px" data-close>Done</button>`); }
      NT = null; };
  }

  /* ---------- pages ---------- */
  /* ---------- the enrolment pack (Mockup 65b frame 6): once the plan is approved, one page for the family ---------- */
  const PKN = {learn: 'Learn', again: 'Learn again', rev: 'Revise'};
  function startLines(k){ const P = k.pack; if(!P) return []; const t = T(), tent = !P.firstDone, ack = window.HELPUI ? ((HELPUI.state() || {}).me || {}).ack : null;
    const q = (k.pay || []).filter(d => d.type === 'quote' || d.type === 'invoice').sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))[0], nx = window.FDOC && FDOC.nextPay ? FDOC.nextPay([k]) : null;
    const tut = [...new Set(P.subs.map(y => y.tutor).filter(Boolean))];
    return [
      ['wp', 'Workplan', `${P.subs.map(y => sub(y.sub)).join(' and ')}${tent ? ' · tentative' : ''}`, P.subs.some(y => y.wk.length)],
      ['tt', 'Timetable', `${P.subs.map(y => `${sub(y.sub)} ${y.n} a week${y.tt ? ' · ' + y.tt : ''}`).join(' · ')}${tent ? ' · tentative' : ''}`, !!P.start],
      ['pay', 'Quote and payment dates', q ? `${q.number}${nx && nx.first && nx.first.due ? ' · next payment ' + day(nx.first.due) : ''}` : 'On its way from LHQ', !!q, isParent() ? '#me/payments' : ''],
      ['tg', 'Target grades', P.subs.map(y => `${sub(y.sub)} ${y.target || '–'}${y.before ? ' (before LHQ ' + (y.before.grade || (y.before.pct != null ? y.before.pct + '%' : '–')) + ')' : ''}`).join(' · '), P.subs.some(y => y.target)],
      ['part', 'Start kit and Your part', ack ? 'Accepted ' + day(new Date(ack.at).toISOString().slice(0, 10)) : 'At the first Learn & Study session', !!ack, '#welcome'],
      ['ls', 'Learn & Study intro', '2 sessions with the L&S Coordinator in the first two weeks', P.firstDone],
      ['tut', 'Your tutors', P.subs.map(y => `${y.tutor ? firstN(y.tutor) : 'to be named'} (${sub(y.sub)})`).join(' · '), !!tut.length],
      ['chk', 'Checks', P.start ? `First week ${day(P.firstDue)}${P.firstDone ? ' ✓' : ''} · 4-week review ${day(P.revDue)}${P.revDone ? ' ✓' : ''}` : 'Dates follow the first session', P.revDone],
      ['rep', 'Reports', 'Monthly, then a call from the tutor', true],
      ['ask', 'Who to ask', 'LHQ, by message or phone', true, '#ask']]; }
  function startCard(k){ const L = startLines(k); if(!L.length) return ''; const n = L.filter(x => x[3]).length;
    return `<a class="card it" href="#me/start" style="border-color:var(--gold)"><span class="f-mk am">${n}</span><span class="t"><b>${esc(firstN(k.name))}’s start at LHQ</b><small>${n} of ${L.length} ready · workplan, timetable, payments, checks</small></span><span class="chev">›</span></a>`; }
  function startPage(open){ const k = kid(); if(!k) return emptyNoKids(); const P = k.pack;
    if(!P) return kidChips() + `${crumb('#me', 'Home')}<p class="empty">Nothing here yet: LHQ sends this once the plan is approved.</p>`;
    if(open === 'wp') return kidChips() + crumb('#me/start', 'Start') + `<div class="ph"><div class="tt"><h1>Workplan</h1><p>${P.firstDone ? 'Agreed' : 'Tentative until the first-week check'} · topics in syllabus order</p></div></div>`
      + P.subs.map(y => `<div class="h2">${esc(sub(y.sub))} · ${y.n} a week</div><div class="card">${y.wk.length ? y.wk.map(w => `<div class="it"><span class="t"><b>Week ${w.w}</b><small>${w.items.map(i => `${esc(i.t)} · ${PKN[i.k] || ''} ${i.n}`).join(' · ')}</small></span></div>`).join('') : '<p class="empty">The tutor is finishing it.</p>'}</div>`).join('');
    const L = startLines(k);
    return kidChips() + crumb('#me', 'Home') + `<div class="ph"><div class="tt"><h1>Welcome to LHQ</h1><p>${esc(firstN(k.name))}’s start${P.prog ? ' · ' + esc(P.prog) : ''}</p></div></div>
      <div class="card">${L.map(([id, t1, s1, ok, href]) => { const h = href || (id === 'wp' ? '#me/start/wp' : id === 'tt' ? '#me/calendar' : ''); return `${h ? `<a class="it" href="${h}">` : '<div class="it">'}<span class="f-mk ${ok ? 'ok' : 'am'}" aria-label="${ok ? 'Done' : 'To come'}">${ok ? '✓' : '○'}</span><span class="t"><b>${esc(t1)}</b><small>${esc(s1)}</small></span>${h ? '<span class="chev">›</span></a>' : '</div>'}`; }).join('')}</div>
      <p class="note">Ticks fill in as each part is done.</p>`; }
  function home(){
    const k = kid(); if(!k) return emptyNoKids();
    const t = T(), today = k.week.filter(s => s.date === t), sraIn = k.sras.filter(x => x.due === t || x.status === 'late');
    const need = (repDue(k) ? [`<a class="it" href="#me/report"><span class="f-mk am">!</span><span class="t"><b>Today's report</b><small>${esc(k.report.ses.map(x => sub(x.sub)).join(', '))} · 2 min</small></span><span class="chev">›</span></a>`] : []).concat(k.toConfirm.map(confirmRow)).concat(isParent() ? [] : ownDue(k).map(o => `<a class="it" href="#me/own"><span class="f-mk bl">·</span><span class="t"><b>${esc(o.x.t)} · Review ${o.n + 1}</b><small>${esc(sub(o.T.sub))} · own · ${o.T.mode === 'recall' ? 'Recall review' : 'ARS + SRA'}</small></span><span class="chev">›</span></a>`)).concat(k.answers.map(answerRow), isParent() ? [] : sraIn.map(x => `<a class="it" href="#me/practice"><span class="f-mk am">!</span><span class="t"><b>${esc(x.topic)} ${(x.label || 'Review ' + (x.stage + 1))}</b><small>${esc(sub(x.sub))} · hand in ${x.due === t ? 'today' : 'late'}</small></span><span class="chev">›</span></a>`),
      isParent() ? [] : packOf(k).filter(x => x.doOn === t && !x.done).map(x => `<a class="it" href="#me/practice/pack"><span class="f-mk am">!</span><span class="t"><b>${esc(x.topic)} ${x.label} today</b><small>${esc(sub(x.sub))} · to do at home</small></span><span class="chev">›</span></a>`));
    if(window.FTRK) FTRK.needs(k).forEach(h => need.push(h));
    if(window.FUP) FUP.famL(k).filter(f => !f.a && !(f.act === 'take' && f.th) && (f.by === t || f.by === HD.addDays(t, 1) || f.by < t)).forEach(f => need.push(`<button type="button" class="it" data-ffu="${esc(f.id)}"><span class="f-mk ${f.by < t ? 'rd' : 'am'}">!</span><span class="t"><b>${f.lab || ({retest: 'Retest', reteach: 'Reteach', take: 'Reviews at home', recall: 'Recall practice', qs: 'Practice questions', extra: 'Extra review'})[f.act] || 'Practice'} ${f.by === t ? 'today' : f.by < t ? 'was due ' + day(f.by) : 'tomorrow'}: ${esc(f.tk)}</b><small>${esc(sub(f.sub))}${f.foc ? ' · focus: ' + esc(f.foc) : ''}</small></span><span class="chev">›</span></button>`));
    const pay = isParent() ? owedLine() : '', stl = statusLine(k);
    return `<div class="ph"><div class="tt"><h1>Hi ${esc(window.PROF && !window.VIEWAS ? PROF.myName() : firstN(me().name))}</h1><p>${isParent() && kids().length === 1 ? esc(firstN(k.name)) + ' · ' : ''}${day(t)}</p></div>${isParent() ? '' : `<div class="acts"><button class="ib" type="button" data-ffeat aria-label="Your Hub">${ic('edit', 18)}</button></div>`}</div>${kidChips()}
      ${startCard(k)}${stl}${window.FPGM ? FPGM.card(k, isParent() && kids().some(x => (x.pay || []).some(p => p.over && p.balance > 0.5))) : ''}${wsumCard(k)}${streakLine(k)}${window.TODAY ? TODAY.block({hub: need.map(h => { const tx = (/<b>([\s\S]*?)<\/b>/.exec(h) || [, ''])[1].replace(/<[^>]+>/g, ''); return {key: 'f' + k.key + '|' + tx, t: tx, html: h}; }), ready: true, scope: 'f' + k.key + '|', add: !isParent()}) : need.length ? `<div class="h2">Needs you <em>${need.length}</em></div><div class="card" style="border-left:3px solid var(--gold)">${need.join('')}</div>` : ''}${window.FTRK && !isTrk() ? FTRK.bysCard(k) : ''}${window.PROF && !isTrk() ? PROF.famTodo(k, isParent() ? 'parent' : 'student') : ''}
      ${today.length ? `<div class="h2">Sessions today</div><div class="card">${today.map(sesTell).join('')}</div>` : ''}${window.LEARN && !window.VIEWAS ? LEARN.homeCard() : ''}${window.SX && has('cards') ? SX.homeCards(k) : ''}${!full() && !nAdded() ? moreAsk() : ''}
      ${k.changes.length ? `<div class="h2">Changes</div><div class="card">${k.changes.slice(0, 3).map(c => `<div class="it"><span class="f-mk bl">i</span><span class="t"><b>${esc(sub(c.sub))} → ${DAYN[c.to.day]} ${esc(c.to.s)}</b><small>was ${DAYN[c.from.day]} ${esc(c.from.s)}</small></span></div>`).join('')}</div>` : ''}
      ${window.FTRK ? FTRK.notes(k) : ''}${packCard(k, true)}<div class="h2">Sessions</div><div class="card">${k.subjects.map(sesRow).join('') || '<p class="empty">No tuition booked right now.</p>'}</div>${pay}`;
  }
  /* the one-line status (Mockup 43, agreed 10 Dec): the most important one or two things, in this order: a payment overdue,
     SRAs late, a session missed, a payment due within 7 days, a topic that needs another look; otherwise on track.
     Before the timetable is published (or before the first session) it shows the tentative timetable instead. */
  const famWord = p => { if(p == null || !window.SREAD) return null; const F = SREAD.conf().fam.slice().sort((a, b) => b.p - a.p); const f = F.find(x => p >= x.p) || F[F.length - 1]; return f ? f.l : null; };
  const wordTag = w => w ? `<span class="f-band f-b-${window.SREAD ? SREAD.famClass(w) : 'ok'}">${esc(w)}</span>` : '';
  function statusLine(k){
    const t = T(), N = firstN(k.name), par = isParent(), parts = [];
    const DN = {Mo: 'Mon', Tu: 'Tue', We: 'Wed', Th: 'Thu', Fr: 'Fri', Sa: 'Sat', Su: 'Sun'};
    const started = (k.sessions || []).length > 0, tent = k.tt ? !k.tt.ver : !started;
    if(tent && (k.subjects || []).length){
      const L = k.subjects.map(x => `${sub(x.sub)} ${(x.days || []).map(d => DN[d] || d).join(', ')}${(x.times && x.times[0] && x.times[0].s) ? ' ' + x.times[0].s : ''}`).join(' · ');
      return `<a class="f-status f-st-bl" href="#me/calendar"><span class="dot">◷</span><span class="t"><b>${esc(par ? N + '’s' : 'Your')} tentative timetable: ${esc(L)}</b><small>Not confirmed yet: LHQ arranges it around ${par ? esc(N) + '’s' : 'your'} availability. See it ›</small></span></a>`; }
    const pay = par ? (() => { const seen = new Set(); return kids().flatMap(x => x.pay || []).filter(p => p.type === 'invoice' && p.balance > 0.5 && !seen.has(p.id) && seen.add(p.id)); })() : [];
    const over = pay.filter(p => p.over), soon = pay.filter(p => !p.over && p.due && p.due <= HD.addDays(t, 7));
    const late = (k.sras || []).filter(x => x.status === 'late'), missed = (k.sessions || []).filter(s => /absent|missed/i.test(s.a || '') && s.d >= HD.addDays(t, -14));
    const weak = (k.topics || []).filter(x => x.wc === 'weak');
    if(over.length) parts.push(['rd', `${mk(over.reduce((a, p) => a + p.balance, 0))} was due on ${day(over.map(p => p.due).sort()[0])}.`, '<a href="#me/payments">How to pay</a>']);
    if(late.length) parts.push(['am', `${late.length} SRA${late.length === 1 ? '' : 's'} late.`, '<a href="#me/practice">See the SRAs</a>']);
    if(missed.length) parts.push(['am', `${missed.length === 1 ? 'A session' : missed.length + ' sessions'} missed lately.`, '<a href="#me/sessions">See sessions</a>']);
    if(soon.length) parts.push(['am', `${mk(soon.reduce((a, p) => a + p.balance, 0))} due ${day(soon.map(p => p.due).sort()[0])}.`, '<a href="#me/payments">How to pay</a>']);
    if(weak.length) parts.push(['am', `${weak.length === 1 ? esc(weak[0].tk) + ' needs' : weak.length + ' topics need'} another look.`, '<a href="#me/sessions">See topics</a>']);
    if(!parts.length){ const nx = (k.week || []).filter(s => s.date >= t).sort((a, b) => (a.date + a.s).localeCompare(b.date + b.s))[0];
      return `<div class="f-status f-st-ok"><span class="dot">✓</span><span class="t"><b>${par ? esc(N) + ' is on track.' : 'You’re on track.'}${par && !pay.length ? ' Nothing owed.' : ''}</b>${nx ? `<small>Next: ${esc(sub(nx.sub))} ${nx.date === t ? 'today' : day(nx.date)} at ${esc(nx.s)}</small>` : ''}</span></div>`; }
    const top = parts.slice(0, 2), cls = top[0][0];
    return `<div class="f-status f-st-${cls}"><span class="dot">!</span><span class="t"><b>${top.map(x => x[1]).join(' ')}</b><small>${top.map(x => x[2]).join(' · ')}</small></span></div>`;
  }
  function owedLine(){
    const all = kids().flatMap(k => k.pay || []), owed = all.filter(p => p.type === 'invoice' && p.balance > 0.5), seen = new Set(), U = owed.filter(p => !seen.has(p.id) && seen.add(p.id));
    if(!U.length) return '';
    const sum = U.reduce((a, p) => a + p.balance, 0), next = U.map(p => p.due).filter(Boolean).sort()[0];
    return `<div class="h2">Payments</div><div class="card"><a class="it" href="#me/payments"><span class="f-mk ${U.some(p => p.over) ? 'rd' : 'am'}">!</span><span class="t"><b>${mk(sum)}</b><small>${U.some(p => p.over) ? 'Overdue' : next ? 'Due ' + day(next) : 'Owed'}</small></span><span class="chev">›</span></a></div>`;
  }
  function practice(tab){
    const k = kid(); if(!k) return emptyNoKids();
    const t = T(), L = k.sras;
    const doT = L.filter(x => x.doOn === t), inT = L.filter(x => x.due === t || x.status === 'late'), out = L.filter(x => x.status === 'given' && x.doOn !== t);
    const row = x => `<div class="it">${isParent() ? `<span class="f-mk ${x.done ? 'ok' : ''}">${x.done ? '✓' : ''}</span>` : ''}<span class="t"><b>${esc(x.topic)} ${(x.label || 'Review ' + (x.stage + 1))}</b><small>${esc(sub(x.sub))}${x.pack ? ' · to do at home' : x.due ? ' · hand in ' + (x.due === t ? 'today' : day(x.due)) : ''}</small></span>${isParent() ? '' : steps(x)}</div>`;
    return `<div class="ph"><div class="tt"><h1>Practice</h1></div>${isParent() || !window.SX || !has('focus') ? '' : '<div class="acts"><a class="btn" href="#me/focus">Focus</a></div>'}</div>${kidChips()}${packCard(k)}
      <div class="h2">Do today</div><div class="card">${doT.map(row).join('') || (LDe() ? LADDER.empty('today') : '<p class="empty">Nothing today. ✓</p>')}</div>${window.FUP ? FUP.famCard(k) : ''}${window.FTRK ? FTRK.card(k) : ''}${ownCard(k)}
      ${inT.length ? `<div class="h2">Hand in</div><div class="card">${inT.map(x => `<div class="it"><span class="f-mk am">!</span><span class="t"><b>${esc(x.topic)} ${(x.label || 'Review ' + (x.stage + 1))}</b><small>${esc(sub(x.sub))} · ${x.status === 'late' ? `<b style="color:var(--rd)">Not handed in · due ${day(x.due)}</b>` : 'today'}</small></span>${x.status === 'late' && !isParent() ? `<select class="in f-why" data-fwhy="${esc(x.id)}" aria-label="Why late" style="width:auto;max-width:46%"><option value="">Why late?</option>${((window.SRA && SRA.conf().reasons) || ['Weekend','Sick','School workload','Forgot','Lost the sheet','Other']).map(r => `<option${(x.why || x.wd) === r ? ' selected' : ''}>${esc(r)}</option>`).join('')}</select>` : ''}</div>`).join('')}</div>` : ''}
      ${out.length ? `<div class="h2">You have</div><div class="card">${out.map(row).join('')}</div>` : ''}
      ${comingOf(k).length ? `<div class="h2">Coming up <em>assessments</em></div><div class="card">${comingOf(k).map(a => `<div class="it"><span class="f-day"><small>${DAYN[['Su','Mo','Tu','We','Th','Fr','Sa'][HD.parseISO(a.d).getDay()]]}</small><b>${HD.parseISO(a.d).getDate()}</b></span><span class="t"><b class="f-aty">${window.MARKS ? MARKS.ico(a.ak) : ''}<span>${esc((window.MARKS ? MARKS.TY[a.ak] : '') || 'Assessment')} · ${esc(sub(a.sub))}</span></b><small>${[a.s, (a.tp || []).join(', '), a.lhq ? 'from LHQ' : ''].filter(Boolean).map(esc).join(' · ')}</small></span></div>`).join('')}</div>` : ''}`;
  }
  /* ---------- the take-home pack: review sheets after the last session, by date ---------- */
  const ring = (n, N, sz = 60) => { const r = sz / 2 - 6, c = 2 * Math.PI * r, a = N ? c * n / N : 0;
    return `<svg class="f-ring" width="${sz}" height="${sz}" viewBox="0 0 ${sz} ${sz}" aria-hidden="true"><circle cx="${sz/2}" cy="${sz/2}" r="${r}" fill="none" stroke="var(--line)" stroke-width="7"/><circle cx="${sz/2}" cy="${sz/2}" r="${r}" fill="none" stroke="var(--ok)" stroke-width="7" stroke-linecap="round" stroke-dasharray="${a} ${c}" transform="rotate(-90 ${sz/2} ${sz/2})"/><text x="50%" y="55%" text-anchor="middle" font-size="${sz > 56 ? 14 : 12.5}" font-weight="800" fill="var(--ink)">${n}/${N}</text></svg>`; };
  const packOf = k => (k.sras || []).filter(x => x.pack).sort((a, b) => a.doOn.localeCompare(b.doOn) || a.sub.localeCompare(b.sub));
  function packCard(k, small){
    const P = packOf(k); if(!P.length) return '';
    const t = T(), n = P.filter(x => x.done).length, nx = P.find(x => !x.done && x.doOn >= t) || P.find(x => !x.done);
    return `<a class="card f-pk" href="#me/practice/pack">${ring(n, P.length, small ? 52 : 60)}<span class="t"><b>Reviews to do at home</b><small>${nx ? `Next: ${esc(nx.topic)} ${nx.label} · ${nx.doOn === t ? 'today' : day(nx.doOn)}` : 'All done ✓'}</small></span><span class="chev">›</span></a>`;
  }
  let packAll = false;
  function takeHome(){
    const k = kid(); if(!k) return emptyNoKids();
    const t = T(), P = packOf(k), n = P.filter(x => x.done).length;
    if(!P.length) return `<div class="ph"><div class="tt"><h1>Reviews to do at home</h1></div></div>${kidChips()}<div class="card">${LDe() ? LADDER.empty('home') : '<p class="empty">No reviews to do at home.</p>'}</div>`;
    const subs = [...new Set(P.map(x => x.sub))];
    const row = x => `<div class="it" style="align-items:flex-start"><span class="f-day"><small>${DAYN[['Su','Mo','Tu','We','Th','Fr','Sa'][HD.parseISO(x.doOn).getDay()]].slice(0, 3)}</small><b>${HD.parseISO(x.doOn).getDate()}</b></span>
      <span class="t"><b>${esc(x.topic)} · ${x.label}</b><small>${esc(sub(x.sub))}${x.from ? ` · was ${day(x.from)}` : ''}${x.status === 'in' && x.score ? ` · ${x.score.sc}/${x.score.mx}` : ''}</small>
      ${(x.done || x.doOn <= t) && x.status !== 'in' ? (isParent() ? (x.self ? `<small>${selfLine(x)} <span class="f-self">self-marked</span></small>` : '')
        : x.self ? `<small>${selfLine(x)} <span class="f-self">self-marked</span> · <button type="button" class="f-all" style="width:auto;display:inline" data-fselfm="${esc(x.id)}">Change</button></small>` : `<button type="button" class="btn sm" style="margin-top:6px" data-fselfm="${esc(x.id)}">Self Mark</button>`) : ''}</span>
      ${isParent() ? `<span class="f-mk ${x.done ? 'ok' : ''}">${x.done ? '✓' : ''}</span>` : steps(x)}</div>`;
    const today = P.filter(x => x.doOn === t), next = P.filter(x => x.doOn > t), past = P.filter(x => x.doOn < t);
    return `<div class="ph"><div class="tt"><h1>Reviews to do at home</h1></div></div>${kidChips()}
      <div class="card f-pk">${ring(n, P.length)}<span class="t"><b>${n} of ${P.length} done</b><small>Last one ${day(P[P.length - 1].doOn)} · ${subs.map(x => esc(sub(x))).join(', ')}</small></span></div>
      ${today.length ? `<div class="h2">Today</div><div class="card">${today.map(row).join('')}</div>` : ''}
      ${next.length ? `<div class="h2">Next <em>${next.length}</em></div><div class="card">${(packAll ? next : next.slice(0, 4)).map(row).join('')}${next.length > 4 && !packAll ? `<button class="it f-all" data-fpkall>All ${next.length}</button>` : ''}</div>` : ''}
      ${past.length ? `<div class="h2">Earlier <em>${past.filter(x => x.done).length} of ${past.length} done</em></div><div class="card">${past.slice().reverse().map(row).join('')}</div>` : ''}
`;
  }
  /* My week (Mockup 47): one page for the week, with a Today view: sessions, LHQ reviews, own reviews and assessments, in time order */
  function myWeek(d0){ const k = kid(); if(!k) return emptyNoKids(); const t = T(), sel = /^\d{4}-\d{2}-\d{2}$/.test(d0 || '') ? d0 : t, P0 = HD.parseISO(sel), mon = HD.isoOf(new Date(P0.getTime() - ((P0.getDay() + 6) % 7) * 864e5));
    const days = Array.from({length: 7}, (_, i) => HD.isoOf(new Date(HD.parseISO(mon).getTime() + i * 864e5))), me0 = !isParent();
    const items = dd => [].concat(
      (k.week || []).filter(x => x.date === dd).map(x => ({tm: x.s || '', b: sub(x.sub), sm: `${x.s || ''}–${x.e || ''} · ${x.tutor || ''}`, tag: 'Session'})),
      (k.makeups || []).filter(x => x.d === dd).map(x => ({tm: x.s || '', b: sub(x.sub) + ' · make-up', sm: `${x.s || ''}–${x.e || ''} · ${x.tutor || ''}`, tag: 'Make-up'})),
      (k.sras || []).filter(x => x.doOn === dd && !x.done && x.status !== 'in').map(x => ({tm: '', b: `${x.topic} · ${x.label || 'Review ' + (x.stage + 1)}`, sm: `${sub(x.sub)} · ARS + SRA`, tag: dd < t ? 'Late' : 'Due', href: '#me/practice'})),
      (window.TRK && me0 ? ownList(k).filter(o => (o.d === dd && dd >= t) || (dd === t && o.d && o.d < t)) : []).map(o => ({tm: '', b: `${o.x.t} · Review ${o.n + 1}`, sm: `${sub(o.T.sub)} · own · ARS + SRA`, tag: 'Own', href: '#me/own'})),
      comingOf(k).filter(a => a.d === dd).map(a => ({tm: '', b: a.t || 'Assessment', sm: sub(a.sub || ''), tag: 'Test'}))
    ).sort((a, b) => (a.tm || '99').localeCompare(b.tm || '99'));
    const row = x => `<${x.href ? `a href="${x.href}"` : 'div'} class="it"><span class="t"><b>${x.tm ? esc(x.tm) + ' · ' : ''}${esc(x.b)}</b><small>${esc(x.sm)}</small></span><span class="tag${x.tag === 'Due' || x.tag === 'Late' ? ' am' : ''}">${x.tag}</span></${x.href ? 'a' : 'div'}>`;
    const strip = `<div style="display:flex;gap:4px;margin:0 0 12px">${days.map(dd => { const n = items(dd).length, D = HD.parseISO(dd); return `<a href="#me/calendar/week/${dd}" style="flex:1;text-align:center;text-decoration:none;border:1px solid var(--line);border-radius:12px;padding:6px 0;font-size:11px;font-weight:700;${dd === sel ? 'background:var(--accent);border-color:var(--accent);color:var(--onaccent)' : 'background:var(--surface);color:var(--muted)'}">${['Su','Mo','Tu','We','Th','Fr','Sa'][D.getDay()]}<b style="display:block;font-size:16px;color:${dd === sel ? 'var(--onaccent)' : 'var(--ink)'}">${D.getDate()}</b><span style="display:block;height:6px">${n ? '•' : ''}</span></a>`; }).join('')}</div>`;
    const prevW = HD.isoOf(new Date(HD.parseISO(mon).getTime() - 7 * 864e5)), nextW = HD.isoOf(new Date(HD.parseISO(mon).getTime() + 7 * 864e5)), L = items(sel);
    return `<div class="ph"><div class="tt"><h1>${me0 ? 'My week' : esc(firstN(k.name)) + '’s week'}</h1><p>${dshort(days[0])} – ${dshort(days[6])}</p></div>${window.TT ? '<a class="btn sm" href="#me/tt">Timetable</a>' : ''}${window.MARAUI ? '<a class="btn sm" href="#me/mara">Marathon</a>' : ''}</div>${kidChips()}
      <div class="seg" style="display:flex;margin-bottom:12px"><a style="flex:1;text-align:center;text-decoration:none" class="on">Week</a><a style="flex:1;text-align:center;text-decoration:none" href="#me/calendar/${sel.slice(0, 7)}/${sel}">Month</a>${window.SPLAN && has('plan') ? `<a style="flex:1;text-align:center;text-decoration:none" href="#me/year/${sel}">Year</a>` : ''}</div>
      <div class="cal-nav"><a class="btn sm" href="#me/calendar/week/${prevW}" aria-label="Last week">‹</a><b>${sel === t ? 'Today' : day(sel)}</b><a class="btn sm" href="#me/calendar/week/${nextW}" aria-label="Next week">›</a></div>${strip}
      <div class="h2">${sel === t ? 'Today · ' + day(sel).split(' ')[0] : day(sel)}${window.SPLAN && has('plan') && me0 ? ` <a class="f-dayl" href="#me/day/${sel}">Plan my day ›</a>` : ''}</div><div class="card">${L.map(row).join('') || '<p class="empty">Nothing on this day.</p>'}</div>
      <div class="h2">This week</div>${days.filter(dd => dd !== sel).map(dd => { const X = items(dd); return X.length ? `<div class="card"><div class="cap" style="padding:10px 12px 0">${day(dd)}</div>${X.map(row).join('')}</div>` : ''; }).join('') || '<p class="empty">Nothing else this week.</p>'}`; }
  function calendar(ym){
    const k = kid(); if(!k) return emptyNoKids();
    const t = T(), [y, m] = (ym || t.slice(0, 7)).split('-').map(Number), first = new Date(y, m - 1, 1), start = (first.getDay() + 6) % 7, nDays = new Date(y, m, 0).getDate();
    const iso = d => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, sel = route.args[2] || t;
    const by = {}; k.week.forEach(s => (by[s.date] = by[s.date] || []).push({k:'s', s})); k.makeups.forEach(s => (by[s.d] = by[s.d] || []).push({k:'s', s:{date:s.d, s:s.s, e:s.e, sub:s.sub, tutor:s.tutor, mu:1, told:s.told}}));
    k.sras.forEach(x => { [x.doOn, x.due].filter(Boolean).forEach(d => (by[d] = by[d] || []).push({k:'g', x})); });
    comingOf(k).forEach(a => (by[a.d] = by[a.d] || []).push({k:'a', a}));
    const prev = new Date(y, m - 2, 1), next = new Date(y, m, 1), ymOf = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    const L = by[sel] || [];
    return `<div class="ph"><div class="tt"><h1>${isParent() ? 'Calendar' : 'My month'}</h1></div>${window.TT ? '<a class="btn sm" href="#me/tt">Timetable</a>' : ''}${window.MARAUI ? '<a class="btn sm" href="#me/mara">Marathon</a>' : ''}</div>${kidChips()}
      ${true ? `<div class="seg" style="display:flex;margin-bottom:12px">${[['Week','#me/calendar/week/' + sel],['Month','']].concat(window.SPLAN && has('plan') ? [['Year','#me/year/' + sel]] : []).map(([l, h]) => h ? `<a style="flex:1;text-align:center;text-decoration:none" href="${h}">${l}</a>` : `<a style="flex:1;text-align:center;text-decoration:none" class="on">${l}</a>`).join('')}</div>` : ''}
      <div class="cal-nav"><a class="btn sm" href="#me/calendar/${ymOf(prev)}">‹</a><b>${['January','February','March','April','May','June','July','August','September','October','November','December'][m - 1]} ${y}</b><a class="btn sm" href="#me/calendar/${ymOf(next)}">›</a></div>
      <div class="card pad"><div class="f-cal">${['M','T','W','T','F','S','S'].map(x => `<span>${x}</span>`).join('')}${Array(start).fill('<span></span>').join('')}
        ${Array.from({length: nDays}, (_, i) => { const d = iso(i + 1), E = by[d] || []; return `<a class="${d === sel ? 'on' : ''}" href="#me/calendar/${y}-${String(m).padStart(2, '0')}/${d}">${i + 1}<span>${E.filter(e => e.k === 's').slice(0, 3).map(() => '<i></i>').join('')}${E.some(e => e.k !== 's') ? '<i class="g"></i>' : ''}${window.SPLAN && SPLAN.hasOwn(k, d) ? '<i class="o"></i>' : ''}${window.TODAY && TODAY.calCount(d) ? '<i class="o"></i>' : ''}</span></a>`; }).join('')}</div></div>
      <div class="h2">${day(sel)}${window.SPLAN && has('plan') ? ` <a class="f-dayl" href="#me/day/${sel}">${isParent() ? 'Day ›' : 'Plan my day ›'}</a>` : ''}</div><div class="card">${window.TODAY ? TODAY.calRows(sel) : ''}${window.SPLAN ? SPLAN.monthRows(k, sel, 1) : ''}${L.map(e => e.k === 's' ? sesTell(e.s)
        : e.k === 'a' ? `<div class="it"><span class="cal-t">${esc(e.a.s || '')}</span><span class="t"><b>${esc((window.MARKS ? MARKS.TY[MARKS.akN(e.a.ak)] : '') || 'Assessment')} · ${esc(sub(e.a.sub))}</b><small>${esc((e.a.tp || []).join(', '))}</small></span></div>`
        : `<div class="it"><span class="f-mk am">!</span><span class="t"><b>${esc(e.x.topic)} ${e.x.label || 'Review ' + (e.x.stage + 1)}</b><small>${esc(sub(e.x.sub))} · ${e.x.doOn === sel ? 'do' : 'hand in'}</small></span></div>`).join('') || (window.SPLAN && SPLAN.hasOwn(k, sel) || (window.TODAY && TODAY.calCount(sel)) ? '' : '<p class="empty">Nothing.</p>')}${window.SPLAN ? SPLAN.monthRows(k, sel) : ''}</div><button class="btn full" data-cnew="${sel}" style="margin-top:-4px">+ Entry on ${day(sel)}</button>
`;
  }
  /* Secure topics (the last review at or above both Secure marks) */
  /* streaks (Mockup 47): one line on Home; a milestone shows once, full card; parents see it too */
  /* the weekly summary (Mockup 48): written by the Hub; a card on the parent's Home from the day it goes out, for 3 days */
  const WS = () => Object.assign({dow: 5, h: 18, inc: {}}, ((kids()[0] || {}).wsumSet) || {}), wInc = x => (WS().inc || {})[x] !== false;
  function wsumHead(k){ const W = k.wsum; if(!W) return ''; const all = W.rev && W.ok === W.rev, S0 = k.streak || {};
    return all ? `A good week: every review on its day${S0.weeks > 1 ? ` ${ICX('flame', 14)} ${S0.weeks} weeks in a row` : ''}` : W.rev ? `${W.ok} of ${W.rev} reviews on their day` : W.ses ? `${W.ses} session${W.ses === 1 ? '' : 's'} this week` : 'A quiet week'; }
  function wsumCard(k){ if(!isParent() || !k || !k.wsum || WS().off === true) return ''; const d = new Date(Date.now() + 2 * 3600e3), dw = d.getUTCDay(), hr = d.getUTCHours(), gap = (dw - WS().dow + 7) % 7;
    if(gap > 2 || (gap === 0 && hr < WS().h)) return ''; const W = k.wsum;
    return `<a class="card pad" href="#me/week-sum" style="display:block;color:inherit;text-decoration:none;margin-bottom:12px"><div class="cap">${esc(firstN(k.name))}’s week</div><b style="display:block;font-size:16px;margin:2px 0 4px">${esc(wsumHead(k))}</b><span class="note">${W.ses} session${W.ses === 1 ? '' : 's'}${W.fin.length ? ' · ' + esc(W.fin[0].split(' · ')[1]) + ' taught' : ''} · tap for the week</span></a>`; }
  function weekSum(){ const k = kid(); if(!k || !k.wsum) return emptyNoKids(); const W = k.wsum, S0 = k.streak || {}, PS = (k.prog && k.prog.subs) || [], nm = esc(firstN(k.name));
    const B = window.MARKS ? MARKS.bySubject(k.marks || {}) : [], word = sb => { const m = B.find(x => x.sub === sb); return m && m.last != null ? famWord(m.last) : null; };
    const N = window.FDOC ? FDOC.nextPay(kids(), T()) : null, owe = N && N.first ? `${mk(N.first.amt)} due ${dshort(N.first.due)}` : 'Nothing owed';
    const nextS = (k.week || []).filter(x => x.date > T()).slice(0, 8), byS = {}; nextS.forEach(x => (byS[sub(x.sub)] = byS[sub(x.sub)] || []).push(day(x.date).split(' ')[0]));
    return `<a class="crumb" href="#me">‹ Home</a><div class="ph"><div class="tt"><h1>${isParent() ? nm + '’s week' : 'Your week'}</h1><p>${dshort(W.a)} – ${dshort(W.b)}</p></div></div>${kidChips()}
      ${wInc('ses') || wInc('rev') ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:0 0 12px">${wInc('ses') ? `<div class="card pad" style="margin:0"><small style="color:var(--muted)">Sessions</small><b style="display:block;font-size:22px">${W.ses}</b><small style="color:var(--muted)">${W.cf} confirmed</small></div>` : ''}${wInc('rev') ? `<div class="card pad" style="margin:0"><small style="color:var(--muted)">Reviews on their day</small><b style="display:block;font-size:22px">${W.ok} of ${W.rev}</b><small style="color:var(--muted)">${S0.run ? ICX('flame', 13) + ' ' + S0.run + ' in a row' : 'streak starts with the next one'}</small></div>` : ''}</div>` : ''}
      <div class="card">${wInc('tau') ? `<div class="it"><span class="t"><b>Taught this week</b><small style="white-space:normal">${W.fin.length ? esc(W.fin.map(x => x.replace(/^([^·]+)·/, (m0, a) => sub(a.trim()) + ' ·')).join(' · ')) : 'No topic finished this week'}</small></span></div>` : ''}
        ${wInc('how') && PS.length ? `<div class="it"><span class="t"><b>How it’s going</b><small style="white-space:normal">${PS.map(p => `${esc(sub(p.sub))}: ${word(p.sub) || (p.taught != null ? 'Taught ' + p.taught + '%' : '–')}`).join(' · ')}</small></span></div>` : ''}
        ${wInc('tau') && (k.secure || []).length ? `<div class="it"><span class="t"><b>Secure</b><small style="white-space:normal">${(k.secure || []).filter(x => !x.self).slice(-4).map(x => esc(x.topic) + ' · ' + esc(sub(x.sub))).join(' · ') || '–'}</small></span></div>` : ''}
        ${wInc('pay') && isParent() ? `<a class="it" href="#me/payments"><span class="t"><b>Payments</b><small>${owe}</small></span><span class="chev">›</span></a>` : ''}</div>
      ${wInc('next') ? `<div class="h2">Next week</div><div class="card"><div class="it"><span class="t"><b>Sessions</b><small style="white-space:normal">${Object.keys(byS).length ? Object.entries(byS).map(([a, D]) => `${esc(a)}: ${D.join(', ')}`).join(' · ') : 'None booked'}</small></span></div><div class="it"><span class="t"><b>Reviews</b><small>${W.next.rev} due${W.next.first ? ` · ${esc(W.next.first.tk)} ${esc(W.next.first.l)} on ${day(W.next.first.d).split(' ')[0]}` : ''}</small></span></div></div>` : ''}`; }
  function streakLine(k){ const S = k && k.streak; if(!S || (!S.run && !S.best)) return ''; const me0 = !isParent(), nm = esc(firstN(k.name));
    const M = (S.ms || []).slice(-1)[0], seenK = 'lhq_ms_' + (k.key || ''), fresh = M && M.d >= new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10) && (() => { try{ return +(localStorage.getItem(seenK) || 0) < M.n; }catch(e){ return false; } })();
    if(fresh){ setTimeout(() => { const b = document.querySelector('[data-msok]'); if(b) b.onclick = () => { try{ localStorage.setItem(seenK, String(M.n)); }catch(e){} render(); }; }, 0);
      return `<div class="card pad" style="text-align:center;padding:20px 14px"><div style="color:var(--am);display:flex;justify-content:center">${ICX('flame', 42)}</div><b style="font-size:19px;display:block;margin:6px 0 2px">${M.n} reviews on their day</b><p class="note" style="margin:0 0 10px">${me0 ? (S.run === S.best ? 'Your longest yet.' : 'Well done.') : nm + ' reached it on ' + esc(dshort(M.d)) + '.'}</p><button type="button" class="btn n" data-msok>${me0 ? 'Keep going' : 'Nice'}</button></div>`; }
    return `<a class="it card" href="#me/habits" style="display:flex;align-items:center;gap:10px;padding:10px 12px;margin-bottom:12px"><span style="color:var(--am);display:flex">${ICX('flame', 24)}</span><span class="t" style="flex:1"><b>${me0 ? '' : nm + ': '}${S.run} review${S.run === 1 ? '' : 's'} on their day</b><small>${S.weeks} week${S.weeks === 1 ? '' : 's'} in a row · Best ${S.best}</small></span><span class="chev">›</span></a>`; }
  /* My own tracker (Mockup 47): school topics, the student's own spacing, self-marked; an extra the student switches on */
  const ownOn = k => !!k && (has('own') || (k.own || []).length) && window.TRK;
  const ownList = k => (k.own || []).flatMap(T => (T.topics || []).map((x, i) => ({T, x, i, D: TRK.dueDates(x, T)}))).map(o => { const n = o.D.findIndex((d, j) => !(o.x.done || {})[j]); return Object.assign(o, {n, d: n < 0 ? null : o.D[n]}); });
  const ownDue = k => !window.TRK ? [] : ownList(k).filter(o => o.d && o.d <= T());
  function ownCard(k){ if(!ownOn(k) || isParent() && !(k.own || []).length) return ''; const L = ownList(k), due = L.filter(o => o.d && o.d <= T());
    return `<div class="h2">My own tracker <em>school topics</em></div><div class="card">${due.map(o => `<a class="it" href="#me/own"><span class="t"><b>${esc(o.x.t)} · Review ${o.n + 1}</b><small>${esc(sub(o.T.sub))} · own · ARS + SRA</small></span><span class="tag am">Due</span></a>`).join('')}
      <a class="it" href="#me/own"><span class="t"><b>${L.length ? L.length + ' topic' + (L.length === 1 ? '' : 's') : 'Add a school topic'}</b><small>${L.length ? 'Self-marked · never in your LHQ marks or streaks' : 'Spaced reviews for what you learn at school'}</small></span><span class="chev">›</span></a></div>`; }
  function ownPage(){ const k = kid(); if(!k) return emptyNoKids(); if(!window.TRK) return '<p class="empty">Loading…</p>'; const L = ownList(k).sort((a, b) => (a.d || '9').localeCompare(b.d || '9')), cap = ((k.own || [])[0] || {}).cap || 4, me0 = !isParent();
    const md = [...new Map((k.own || []).map(T => [T.sub, T.mode])).entries()];
    return `${isTrk() ? '' : '<a class="crumb" href="#me/practice">‹ Practice</a>'}<div class="ph"><div class="tt"><h1>${isTrk() ? 'My tracker' : 'My own tracker'}</h1><p>School topics · your own spacing · self-marked</p></div></div>
      ${md.length ? `<div class="card">${md.map(([s0, m]) => `<div class="it"><span class="t"><b>${esc(sub(s0))} <span class="tag ${m === 'recall' ? '' : 'ok'}" style="margin-left:6px">${m === 'recall' ? 'Recall' : 'ARS + SRA'}</span></b><small>${m === 'recall' ? 'Active recall and topic questions, then Easy, OK or Hard' : 'Self Mark with your ARS and SRA sheets'}</small></span></div>`).join('')}</div>` : ''}
      <div class="card">${L.map(o => `<div class="it"><span class="t"><b>${esc(o.x.t)} <span class="f-self">own</span></b><small>${esc(sub(o.T.sub))} · ${o.n < 0 ? 'all done ✓' : `Review ${o.n + 1} · ${o.d <= T() ? (o.d < T() ? 'was ' + dshort(o.d) : 'today') : dshort(o.d)}`}</small></span>${me0 && o.n >= 0 && o.d <= T() ? `<button type="button" class="btn sm n" data-ownmk="${esc(o.T.id)}|${o.i}|${o.n}">Self Mark</button>` : o.n >= 0 && o.d <= T() ? '<span class="tag am">Due</span>' : ''}</div>`).join('') || '<p class="empty">No school topics yet.</p>'}</div>
      ${me0 ? `<div class="card pad"><label class="f" style="margin:0"><span>Most reviews in a day</span><select class="in" data-owncap>${[2, 3, 4, 5, 6].map(n => `<option value="${n}"${+cap === n ? ' selected' : ''}>${n}</option>`).join('')}</select></label><p class="note" style="margin:6px 0 0">LHQ reviews always come first. Over the limit, your own move to the next free day.</p></div>
      <button type="button" class="btn n full" data-ownadd>+ Log a topic</button><p class="note">Self-marked, so it never changes your LHQ marks or streaks.</p>` : ''}`; }
  function ownAdd(){ if(window.FLSS) return FLSS.addTopic(); const k = kid(), subs = k.subjects.map(x => x.sub), P = (k.prog && k.prog.subs) || []; let sb = subs[0] || '', rv = 'lhq';
    const tops = s0 => { const p = P.find(x => x.sub === s0); return p ? [...new Set(p.topics.map(x => x.tk).concat(p.notStarted || []))] : []; };
    const draw = () => { const L = tops(sb); openSheet(`<div class="hx"><h3>Add a school topic</h3><button class="ib" data-close>✕</button></div>
      <label class="f"><span>Subject</span><select class="in" id="owS">${subs.map(x => `<option${x === sb ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
      <label class="f"><span>Topic</span>${L.length ? `<select class="in" id="owT">${L.map(x => `<option>${esc(x)}</option>`).join('')}<option value="">My own topic…</option></select>` : ''}<input class="in" id="owT2" placeholder="Topic name" maxlength="100" style="${L.length ? 'display:none;margin-top:6px' : ''}"></label>
      <label class="f"><span>Learnt at school on</span><input class="in" type="date" id="owD" value="${T()}" max="${T()}"></label>
      <label class="f"><span>Spacing</span><select class="in" id="owR"><option value="lhq"${rv === 'lhq' ? ' selected' : ''}>LHQ's: 1, 3, 7, 14, 30, 60, 90 days</option><option value="short"${rv === 'short' ? ' selected' : ''}>Shorter: 1, 2, 4, 7, 14, 30 days</option><option value="own"${rv === 'own' ? ' selected' : ''}>My own</option></select></label>
      ${rv === 'own' ? '<label class="f"><span>Days after, e.g. 1, 3, 7, 14</span><input class="in" id="owRc" placeholder="1, 3, 7, 14, 30"></label>' : ''}
      <button type="button" class="btn n full" id="owGo">Add to my tracker</button>`);
      const sh = document.getElementById('sheet'), t2 = sh.querySelector('#owT2'), sT = sh.querySelector('#owT');
      sh.querySelector('#owS').onchange = e => { sb = e.target.value; draw(); }; sh.querySelector('#owR').onchange = e => { rv = e.target.value; draw(); };
      if(sT) sT.onchange = () => { t2.style.display = sT.value ? 'none' : ''; };
      sh.querySelector('#owGo').onclick = async () => { const tp = sT && sT.value ? sT.value : (t2.value || '').trim(), c = sh.querySelector('#owRc');
        const body = {action: 'add', sub: sb, t: tp, s: sh.querySelector('#owD').value, rev: rv === 'own' ? String(c ? c.value : '').split(/[^0-9]+/).filter(Boolean).map(Number) : rv};
        try{ await hub.api('owntrk', {method: 'POST', body: JSON.stringify(body)}); closeSheet(); toast('Added'); await fetchData(); }catch(e){ toast(e.message); } }; };
    draw(); }
  function ownMark(id, i, n){ const k = kid(), T0 = (k.own || []).find(x => x.id === id); if(!T0) return; if(T0.mode === 'recall' && window.FLSS) return FLSS.recall(T0, i, n); const x = T0.topics[i];
    openSheet(`<div class="hx"><h3>Self Mark</h3><button class="ib" data-close>✕</button></div><p class="sp">${esc(x.t)} · Review ${n + 1} · ${esc(sub(T0.sub))} · own</p>
      <div class="cap">ARS</div><div class="f-mk2" style="margin-bottom:12px"><input class="in" id="omA" inputmode="decimal" aria-label="ARS marks"><span>/</span><input class="in" id="omAo" inputmode="decimal" placeholder="?" aria-label="ARS out of"><b></b></div>
      <div class="cap">SRA</div><div class="f-mk2" style="margin-bottom:12px"><input class="in" id="omS" inputmode="decimal" aria-label="SRA marks"><span>/</span><input class="in" id="omSo" inputmode="decimal" value="10" aria-label="SRA out of"><b></b></div>
      <button type="button" class="btn n full" id="omGo">Save · self-marked</button><label class="f" style="margin-top:12px"><span>Can't do it today? Move it to</span><input class="in" type="date" id="omTo" value="${new Date(Date.now() + 864e5 + 2 * 3600e3).toISOString().slice(0, 10)}"></label><button type="button" class="btn full" id="omMv">Move</button>`);
    const v = id0 => (document.getElementById(id0) || {}).value, go = async body => { try{ await hub.api('owntrk', {method: 'POST', body: JSON.stringify(Object.assign({id, i, n}, body))}); closeSheet(); toast('Saved'); await fetchData(); }catch(e){ toast(e.message); } };
    document.getElementById('omGo').onclick = () => go({action: 'mark', ars: v('omA'), arsOf: v('omAo'), sra: v('omS'), sraOf: v('omSo'), on: T()});
    document.getElementById('omMv').onclick = () => go({action: 'move', to: v('omTo')}); }
  function secureCard(k){ const L = (k && k.secure) || []; if(!L.length) return ''; const by = {}; L.forEach(x => (by[x.sub] = by[x.sub] || []).push(esc(x.topic) + (x.self ? ' <span class="f-self">self-marked</span>' : '')));
    return `<div class="h2">Secure <em>${L.filter(x => !x.self).length}${L.some(x => x.self) ? ' · ' + L.filter(x => x.self).length + ' self-marked' : ''}</em></div><div class="card">${Object.entries(by).map(([sb, T]) => `<div class="it"><span class="f-mk ok">✓</span><span class="t"><b>${esc(sub(sb))}</b><small style="white-space:normal">${T.join(' · ')}</small></span></div>`).join('')}</div>`; }
  const progT = k => isParent() ? `${esc(firstN(k && k.name))}’s progress` : 'My progress';
  function progress(){
    const k = kid(); if(!k) return emptyNoKids();
    const B = window.MARKS ? MARKS.bySubject(k.marks || {}) : [], kOf = sb => (k.subjects.find(x => x.sub === sb) || {}).k;
    /* band words, not percentages, on Progress and the parent's Sessions (Mockup 43); the numbers stay on the subject page */
    /* My progress (Mockup 46): every subject with Taught and Secure, and the family word; tap one for its topics */
    const PS = (k.prog && k.prog.subs) || [], wOf = sb => { const m = B.find(x => x.sub === sb); return m && m.last != null ? wordTag(famWord(m.last)) : ''; };
    const marks = PS.length ? `<div class="h2">Subjects <em>${PS.length}</em></div><div class="card">${PS.map(s => `<a class="it" href="#me/subject/${encodeURIComponent(s.k)}"><span class="t"><b>${esc(sub(s.sub))}</b><small>${s.taught == null ? s.topics.length + ' topics logged' : `Taught ${s.taught}% · Secure ${s.secure}%`}</small></span>${wOf(s.sub)}<span class="chev">›</span></a>`).join('')}</div>${window.PROG ? PROG.own(k.prog, isParent() ? firstN(k.name) : 'you') : ''}`
      : B.length ? `<div class="h2">How it’s going</div><div class="card">${B.map(x => { const kk = kOf(x.sub), tag = kk ? `a href="#me/subject/${encodeURIComponent(kk)}"` : 'div';
      return `<${tag} class="it"><span class="t"><b>${esc(sub(x.sub))}</b><small>${x.w.length ? x.w.length + ' marked' : 'SRAs only'}</small></span>${MARKS.spark(x.w)}${x.last != null ? wordTag(famWord(x.last)) : ''}</${tag.split(' ')[0]}>`; }).join('')}</div>` : '';
    const tg = k.exam && window.EXUI ? `<div class="h2">Targets</div><div class="card">${k.subjects.map(x => { const i = exInfo(k, x); return i ? EXUI.row(i, sub(x.sub), `data-fgo="#me/subject/${encodeURIComponent(x.k)}"`) : ''; }).join('')}</div>` : '';
    const R0 = window.FDOC ? FDOC.range(k, 'tp', T()) : null;
    const dlb = isParent() && window.FDOC ? `<div class="h2">Report</div><div class="seg f-per">${FDOC.PER.map(([p, l]) => `<button type="button" class="${perSel === p ? 'on' : ''}" data-fper="${p}">${l.replace('This tuition period', 'Tuition period')}</button>`).join('')}</div>
      <button class="btn n full f-dl" type="button" data-fdl="rep">${DLI} Download report</button><p class="note" style="margin:6px 2px 14px">${(R => esc(R.label) + ' · ' + FDOC.rangeL(R))(FDOC.range(k, perSel, T()))}</p>` : '';
    return `<div class="ph"><div class="tt"><h1>${progT(k)}</h1>${R0 ? `<p>${esc(R0.label)} · ${FDOC.rangeL(R0)}</p>` : ''}</div><div class="acts"><a class="btn" href="#me/exams">${isParent() ? 'Exams' : 'My exams'}</a></div></div>${kidChips()}${LDon(k) ? LADDER.progTop(k) : ''}${tg}${isParent() && window.FUP ? FUP.famCard(k) : ''}${marks}${secureCard(k)}${window.SX ? (W => `<div class="h2">${has('review') || has('habits') || has('focus') || has('plan') ? 'This week' : 'School'}</div><div class="card">${has('review') ? `<a class="it" href="#me/review"><span class="t"><b>Review</b><small>Week, month, term, year</small></span><span class="chev">›</span></a>` : ''}${has('habits') ? `<a class="it" href="#me/habits"><span class="t"><b>Habits</b><small>Attendance, SRAs on their day, reports</small></span><span class="chev">›</span></a>` : ''}<a class="it" href="#me/school"><span class="t"><b>School results</b></span><span class="chev">›</span></a>${has('focus') ? `<button class="it" style="width:100%" data-sxd="ftime"><span class="t"><b>Focus time</b><small>Finished rounds</small></span><b>${SX.hmin(W.focus)}</b><span class="chev">›</span></button>` : ''}${has('plan') ? `<div class="it"><span class="t"><b>Study planned</b><small>${isParent() ? 'Their own blocks: total only' : '<a href="#me/day">Plan in Day view</a>'}</small></span><b>${SX.hmin(W.study)}</b></div>` : ''}</div>`)(SX.weekTotals(k)) : ''}<div class="h2">Sessions <button class="btn sm" data-fhelp style="padding:2px 8px;border-radius:50%">?</button></div><div class="card">${k.subjects.map(sesRow).join('') || '<p class="empty">No tuition booked right now.</p>'}</div>${dlb}`;
  }
  /* one topic: its objective grid and what Secure needs (Mockup 46, frame 3) */
  function topicPage(kk, tk){ const k = kids().find(x => x.subjects.some(s => s.k === kk)) || kid(); if(!k) return emptyNoKids();
    const ps = ((k.prog && k.prog.subs) || []).find(p => p.k === kk); if(!ps || !window.PROG) return `<p class="empty">Not found.</p>`;
    const t = ps.topics.find(x => x.tk === tk), SL = (data && data.sraLate) || {};
    return `${crumb('#me/subject/' + encodeURIComponent(kk), esc(sub(ps.sub)))}<div class="ph"><div class="tt"><h1>${esc(tk)}</h1><p>${t ? (t.st === 'secure' ? 'Secure' : t.rv ? `Review ${t.rv} of ${t.of}` : 'Learning Day done') : ''} · ${esc(sub(ps.sub))}</p></div></div>${PROG.topic(ps, tk, {sec: SL.secure || 70, asec: SL.arsSecure == null ? 60 : SL.arsSecure})}`; }
  function subject(kk){
    const k = kids().find(x => x.subjects.some(s => s.k === kk)) || kid(); if(!k) return emptyNoKids();
    const x = k.subjects.find(s => s.k === kk); if(!x) return `<p class="empty">Not found.</p>`;
    const L = k.sessions.filter(e => e.k === kk);
    const xi = exInfo(k, x);
    const ps = ((k.prog && k.prog.subs) || []).find(p => p.k === kk), many = k.subjects.length > 1;
    const swS = many ? `<label class="f"><span>Subject</span><select class="in" data-fsubsw>${k.subjects.map(s0 => `<option value="${esc(s0.k)}"${s0.k === kk ? ' selected' : ''}>${esc(sub(s0.sub))}</option>`).join('')}</select></label>` : '';
    return `${crumb('#me/progress', progT(k))}<div class="ph"><div class="tt"><h1>${esc(sub(x.sub))}</h1><p>${progT(k)}${ps && ps.code ? ' · ' + esc(ps.code) : ''}${ps && ps.tier ? ' ' + esc(ps.tier) : ''} · ${esc(x.tutor)}</p></div></div>${swS}${ps && window.PROG ? PROG.subject(ps, LDon(k) ? {rows: LADDER.subjectView(ps, HD.today())} : {}) : ''}${ldCtx(k, x.sub) || ''}
      ${xi ? EXUI.block(xi, isParent() ? '' : `data-fextg="${esc(x.k)}"`, false) : ''}
      ${(T => T.length && !(ps && ps.topics.length) ? `<div class="h2">Topics</div><div class="card">${T.map(t => `<div class="it"><span class="t"><b>${esc(t.tk)}</b><small style="white-space:normal">${esc(t.word || '')}${t.fu ? ` · ${esc(firstN(t.fu.tutor || x.tutor))}: ${esc(t.fu.l.toLowerCase())} by ${dshort(t.fu.by)}` : ''}</small>${t.cmt ? `<small style="white-space:normal">“${esc(t.cmt)}”</small>` : ''}</span>${t.word ? `<span class="band b-${t.wc}">${esc(t.word)}</span>` : ''}</div>`).join('')}</div>` : '')((k.topics || []).filter(t => nsub(t.sub) === nsub(x.sub)))}
      ${(M => M && (M.w.length || M.sra.length) ? `<div class="card pad"><b>Assessments</b><p class="note" style="margin:0 0 4px">% each time</p>${MARKS.line(M)}${MARKS.avgs(M)}</div>
        <div class="card pad"><b>Review marks</b><p class="note" style="margin:0 0 8px">% at each review of a topic</p>${MARKS.grid(M)}${window.FUP ? FUP.famRetests(k, x.sub) : ''}</div>${window.FUP ? FUP.famCard(k, x.sub) : ''}` : '')(window.MARKS && MARKS.bySubject(k.marks || {}).find(m => m.sub === x.sub))}
      <div class="card pad"><div class="f-four"><div><b>${x.planned}</b><small>Planned</small></div><div><b>${x.had}</b><small>Had</small></div><div><b>${x.remaining}</b><small>Left</small></div><div><b>${x.owed}</b><small>Owed</small></div></div></div>
      ${window.REV ? REV.chart(k, x.sub) : ''}
      <div class="h2">${x.times.map(t => `${DAYN[t.d]} ${t.s}`).join(' · ')}</div>
      ${xi && xi.pace ? EXUI.block(xi, '', true).replace(/^[\s\S]*?(<div class="h2">Syllabus)/, '$1') : xi && xi.papers.length ? EXUI.block(xi, '', true).replace(/^[\s\S]*?(<div class="h2">Exams)/, '$1') : ''}
      <div class="card">${L.map(e => `<div class="it">${stMark(e)}<span class="t"><b>${day(e.d)}${e.mk ? ' · make-up' : ''}</b><small>${e.a === 'absent' || e.a === 'cancelled' ? '' : logged(e) + ' · '}${esc(stText(e))}</small></span>${k.canConfirm && e.st === 'waiting' ? `<button class="f-ok" data-fcf="yes:${esc(e.id)}">✓</button><button class="f-no" data-fcf="no:${esc(e.id)}">✕</button>` : ''}</div>`).join('') || '<p class="empty">No sessions logged yet.</p>'}</div>`;
  }
  function payments(){
    const t = T(), N = window.FDOC ? FDOC.nextPay(kids(), t) : null; if(!N) return '';
    const W = {invoice:'Invoice', receipt:'Receipt', quote:'Quote'}, TT = window.PAYPLAN ? PAYPLAN.TT : {}, inv = N.open[0] || N.inv;
    const F = N.first, sched = inv && inv.balance > 0.5 ? (inv.rows || [{short: 'Balance', amt: inv.balance, due: inv.due, paid: false}]) : [];
    const nx = F ? `<div class="card pad f-nx"><span class="note" style="display:block;margin:0">Next payment</span><div class="f-big">${mk(F.amt)}</div><span class="note" style="display:block;margin:2px 0 0;color:${F.p.over ? 'var(--rd)' : 'var(--muted)'}">${esc(F.what)} ${F.p.over ? 'overdue since' : 'due'} ${F.due ? day(F.due) : '–'}${kids().length > 1 ? ' · ' + esc(firstN(F.p.kid)) : ''}</span>
        ${sched.length > 1 || N.after.length ? `<div class="f-sch">${sched.map(r => `<div class="row"><span>${esc(r.short)} · ${dshort(r.due)}</span><b style="color:${r.paid ? 'var(--ok)' : 'var(--ink)'}">${r.paid ? '✓ ' : ''}${mk(r.amt)}</b></div>`).join('')}${N.after.map(x => `<div class="row"><span>${esc(x.l)} · ${dshort(x.d)}</span><span class="note" style="margin:0">${esc(x.note)}</span></div>`).join('')}</div>` : ''}
        ${N.owed - F.amt > 0.5 ? `<p class="note" style="margin:8px 0 0">${mk(N.owed)} owed in all</p>` : ''}</div>`
      : `<div class="card pad"><b>Nothing owed. ✓</b>${N.after.length ? `<div class="f-sch">${N.after.map(x => `<div class="row"><span>${esc(x.l)} · ${dshort(x.d)}</span><span class="note" style="margin:0">${esc(x.note)}</span></div>`).join('')}</div>` : ''}</div>`;
    /* Pay now and Paid (Mockup 48) */
    const CL = kids().flatMap(k => k.claims || []).filter(c => c.state !== 'done' || Date.now() - c.at < 14 * 864e5);
    const clW = CL.length ? `<div class="h2">Told LHQ</div><div class="card">${CL.map(c => `<div class="it"><span class="t"><b>${mk(c.amt)} · ${esc(c.num)}</b><small>${esc(c.how)} · ${dshort(c.d)}${c.state === 'notfound' ? ' · ' + esc(c.note) : ''}</small></span><span class="tag ${c.state === 'done' ? 'ok' : c.state === 'notfound' ? 'rd' : 'am'}">${c.state === 'done' ? 'Received' : c.state === 'notfound' ? 'Not found yet' : 'Waiting for LHQ'}</span></div>`).join('')}</div>` : '';
    const payB = F && inv && inv.type === 'invoice' ? `<div style="display:grid;grid-template-columns:1.4fr 1fr;gap:8px;margin:0 0 12px"><button type="button" class="btn n" data-fpay="${esc(inv.id)}|${F.amt}">Pay now</button><button type="button" class="btn" data-fpaid="${esc(inv.id)}|${F.amt}">Paid</button></div>` : '';
    return `<div class="ph"><div class="tt"><h1>Payments</h1>${N.tt && TT[N.tt] ? `<p>${esc(TT[N.tt])}</p>` : ''}</div></div>${window.TERMS ? TERMS.quoteBox(N.all.filter(p => p.type === 'quote')) : ''}${nx}${payB}${clW}
      <div class="h2">History</div><div class="card">${N.all.map(p => `<div class="it"><span class="f-mk ${p.type === 'invoice' ? (p.balance > 0.5 ? (p.over ? 'rd' : 'am') : 'ok') : p.type === 'receipt' ? 'ok' : 'bl'}">${p.type === 'invoice' && p.balance > 0.5 ? '!' : p.type === 'quote' ? '' : '✓'}</span><span class="t"><b>${esc(p.number)} · ${mk(p.type === 'receipt' ? p.received : p.total)}</b><small>${W[p.type]} · ${day(p.date)}${kids().length > 1 ? ' · ' + esc(firstN(p.kid)) : ''}${p.type === 'invoice' ? (p.balance > 0.5 ? ` · ${mk(p.balance)} owed` : ' · paid') : ''}</small></span>${p.type === 'quote' ? '' : `<button class="ib f-dli" type="button" data-fdl="doc:${esc(p.id)}" aria-label="Download ${esc(p.number)}" title="Download">${DLI}</button>`}</div>`).join('') || '<p class="empty">Nothing yet.</p>'}</div>
      ${N.all.some(p => p.type !== 'quote') ? `<button class="btn n full f-dl" type="button" data-fdl="st" style="margin-top:4px">${DLI} Download statement</button>` : ''}
      ${payB ? '' : `<p class="note">To pay: ${esc((typeof settingsKV === 'function' && settingsKV().payHow) || 'see your invoice for LHQ\'s bank and mobile money details')}.</p>`}`;
  }

  /* Pay now (Mockup 48): the amount, the invoice number as the reference, and how; the Hub doesn't take the money */
  const copyT = (v, ok) => { try{ navigator.clipboard.writeText(v).then(() => toast(ok || 'Copied'), () => toast(v)); }catch(e){ toast(v); } };
  function paySheet(invId, amt){ const p = kids().flatMap(k => k.pay || []).find(x => x.id === invId); if(!p) return; const I = (kids()[0] || {}).payInfo || {}; let m = I.mobile ? 'air' : 'nbm';
    const and = /android/i.test(navigator.userAgent || ''), steps = L => L.map((t0, i) => `<div style="display:grid;grid-template-columns:24px 1fr;gap:8px;padding:5px 0;font-size:14px"><i style="font-style:normal;width:22px;height:22px;border-radius:50%;background:var(--line2);display:grid;place-items:center;font-size:12px;font-weight:800">${i + 1}</i><span>${t0}</span></div>`).join('');
    const box = (v, lab) => `<div style="display:flex;align-items:center;gap:8px;border:1px dashed var(--line);border-radius:12px;padding:10px 12px;margin:0 0 10px"><b style="flex:1;font-size:16px">${esc(v)}</b><button type="button" class="btn sm" data-fcopy="${esc(v)}">Copy</button></div>`;
    const draw = () => { openSheet(`<div class="hx"><h3>Pay ${mk(amt)}</h3><button class="ib" data-close>✕</button></div><p class="sp">${esc(p.number)}${kids().length > 1 ? ' · ' + esc(firstN(p.kid || '')) : ''}</p>
      ${I.mobile && I.accno ? `<div class="seg" style="display:flex;margin:0 0 12px"><button type="button" style="flex:1" class="${m === 'air' ? 'on' : ''}" data-fpm="air">Airtel Money</button><button type="button" style="flex:1" class="${m === 'nbm' ? 'on' : ''}" data-fpm="nbm">${esc(/national bank of malawi/i.test(I.bank || '') ? 'NBM' : (I.bank || 'Bank'))}</button></div>` : ''}
      <div class="cap">Reference · use exactly this</div>${box(p.number)}
      ${m === 'air' ? `<div class="cap">Send to · ${esc(I.mobname || 'LHQ Learning Solutions')}</div>${box(I.mobile)}${and ? `<a class="btn n full" href="tel:*211%23" style="margin-bottom:8px">Open Airtel Money · *211#</a>` : ''}${steps(['Send Money to the number above', 'Amount ' + mk(amt), 'Reference ' + esc(p.number), 'Come back and tap Paid'])}`
        : `<div class="cap">${esc(I.bank || 'Bank')} · ${esc(I.accname || 'LHQ Learning Solutions')}</div>${box(I.accno || '–')}${I.branch ? `<p class="note" style="margin:-4px 0 10px">${esc(I.branch)} branch · in your bank app or at a branch</p>` : ''}${steps(['Transfer to the account above', 'Amount ' + mk(amt), 'Reference ' + esc(p.number), 'Come back and tap Paid'])}`}
      <button type="button" class="btn full" data-fpaid="${esc(invId)}|${amt}" style="margin-top:8px">Paid</button>`);
      const sh = document.getElementById('sheet');
      sh.querySelectorAll('[data-fpm]').forEach(b => b.onclick = () => { m = b.dataset.fpm; draw(); });
      sh.querySelectorAll('[data-fcopy]').forEach(b => b.onclick = () => copyT(b.dataset.fcopy));
      sh.querySelectorAll('[data-fpaid]').forEach(b => b.onclick = () => paidSheet(invId, amt)); };
    draw(); }
  /* Paid: how much, how, when; the transaction ID and a photo of the proof are optional */
  function paidSheet(invId, amt){ const p = kids().flatMap(k => k.pay || []).find(x => x.id === invId); if(!p) return; let proof = '';
    openSheet(`<div class="hx"><h3>Paid</h3><button class="ib" data-close>✕</button></div><p class="sp">${esc(p.number)} · LHQ checks it and sends the receipt</p>
      <label class="f"><span>Amount (MWK)</span><input class="in" id="pdA" inputmode="numeric" value="${Math.round(amt)}"></label>
      <label class="f"><span>How</span><select class="in" id="pdH">${['Airtel Money', 'NBM transfer', 'Cash at LHQ', 'Other'].map(x => `<option>${x}</option>`).join('')}</select></label>
      <label class="f"><span>Paid on</span><input class="in" type="date" id="pdD" value="${T()}" max="${T()}"></label>
      <label class="f"><span>Transaction ID · optional</span><input class="in" id="pdT" maxlength="60"></label>
      <label class="f"><span>Proof · optional</span><input class="in" type="file" id="pdP" accept="image/*"></label><p class="note" id="pdPn" style="margin:-6px 0 10px"></p>
      <button type="button" class="btn n full" id="pdGo">Send to LHQ</button>`);
    const sh = document.getElementById('sheet'), v = id => sh.querySelector('#' + id).value;
    sh.querySelector('#pdP').onchange = e => { const f0 = e.target.files && e.target.files[0]; if(!f0) return; const img = new Image(), u = URL.createObjectURL(f0);
      img.onload = () => { const sc = Math.min(1, 1100 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        let q = .72; proof = c.toDataURL('image/jpeg', q); while(proof.length > 420000 && q > .3){ q -= .12; proof = c.toDataURL('image/jpeg', q); } sh.querySelector('#pdPn').textContent = 'Photo added ✓'; URL.revokeObjectURL(u); }; img.src = u; };
    sh.querySelector('#pdGo').onclick = async () => { const j = await post({action: 'paid', inv: invId, amt: v('pdA'), how: v('pdH'), d: v('pdD'), tx: v('pdT'), proof}, 'Sent · LHQ will check it'); }; }
  function more(){
    const priv = isParent() ? `<div class="card pad" style="margin-top:12px"><b>Privacy</b><p class="note" style="margin:4px 0 0">LHQ sees when you open an invoice, a receipt or an announcement, so they know it reached you. Nothing else you do in the Hub is tracked this way.</p></div>` : '';
    return `<div class="ph"><div class="tt"><h1>More</h1></div></div>${priv}<div class="card">
      <a class="it" href="#settings"><span class="t"><b>My account</b></span><span class="chev">›</span></a>
      ${window.PROF ? `<a class="it" href="#me/profile"><span class="t"><b>${isParent() ? 'Details LHQ needs' : 'My profile'}</b></span><span class="chev">›</span></a>` : ''}
      ${window.LEARN ? LEARN.moreRow() : ''}
      ${window.CARDUI ? CARDUI.moreRow() : ''}
      ${window.TERMS ? TERMS.moreRow() : ''}
      <a class="it" href="#me/exams"><span class="t"><b>${isParent() ? 'Exams' : 'My exams'}</b></span><span class="chev">›</span></a>
      <a class="it" href="#ask"><span class="t"><b>Who to ask</b><small>The right person at LHQ for each question</small></span><span class="chev">›</span></a>${true /* the privacy notice is shelved (19 Dec) */ ? '' : '<a class="it" href="privacy.html"><span class="t"><b>Privacy</b><small>How LHQ looks after your information</small></span><span class="chev">›</span></a>'}
      ${window.FLSS ? `<a class="it" href="#me/how"><span class="t"><b>How it works</b><small>The LHQ Learn & Study System in short cards</small></span><span class="chev">›</span></a>` : ''}
      ${window.FLSS && ((kid() || {}).res || []).length ? `<a class="it" href="#me/res"><span class="t"><b>Resources</b><small>Study guides, Review Packs and more</small></span><span class="chev">›</span></a>` : ''}
      ${window.FLSS && isTrk() ? `<a class="it" href="#me/mysubs"><span class="t"><b>My subjects</b><small>${esc(((kid() || {}).prof || {}).progL || '')} · ${(((kid() || {}).prof || {}).subs || []).length} subjects</small></span><span class="chev">›</span></a>` : ''}
      ${window.FPGM && !isParent() ? `<a class="it" href="#me/invite"><span class="t"><b>Invite a friend</b><small>LHQ Study Tracker · free for friends</small></span><span class="chev">›</span></a>` : ''}
      ${window.FPGM && (kid() || {}).progs ? `<a class="it" href="#me/progs"><span class="t"><b>LHQ Programmes</b><small>Holiday tuition, exam drills and more</small></span><span class="chev">›</span></a>` : ''}
      ${has('habits') ? `<a class="it" href="#me/habits"><span class="t"><b>Habits</b></span><span class="chev">›</span></a>` : ''}
      ${isParent() ? '' : `${has('focus') ? `<a class="it" href="#me/focus"><span class="t"><b>Focus</b></span><span class="chev">›</span></a>` : ''}
      <a class="it" href="#me/reminders"><span class="t"><b>Reminders</b></span><span class="chev">›</span></a>
      <a class="it" href="#me/sharing"><span class="t"><b>Sharing</b></span><span class="chev">›</span></a>
`}
      <a class="it" href="#exams"><span class="t"><b>Exam timetable</b></span><span class="chev">›</span></a>
      <a class="it" href="#set/notifications"><span class="t"><b>Notifications</b></span><span class="chev">›</span></a>
      <a class="it" href="#me/callink"><span class="t"><b>Calendar link</b><small>Google Calendar or iPhone</small></span><span class="chev">›</span></a>
      <a class="it" href="#set/appearance"><span class="t"><b>Appearance</b><small>Theme, colour, text size${isParent() ? '' : ', your extras'}</small></span><span class="chev">›</span></a>
      ${window.GATE && GATE.on('tcoord', HD.me()) ? `<a class="it" href="#me/concern"><span class="t"><b>Raise a concern</b><small>About tutoring · LHQ replies within 2 days</small></span><span class="chev">›</span></a>` : ''}
      <a class="it" href="tel:+265992525250"><span class="t"><b>Contact LHQ</b><small>0992 525 250</small></span><span class="chev">›</span></a></div>`;
  }
  const emptyNoKids = () => `<div class="ph"><div class="tt"><h1>Hi ${esc(window.PROF && !window.VIEWAS ? PROF.myName() : firstN(me().name))}</h1></div></div>${!data ? `<p class="empty">${err === 'offline' ? 'Offline.' : err ? esc(err) : 'Loading…'}</p>` : '<p class="empty">Your account isn\'t linked to a student yet. Ask LHQ.</p>'}`;

  /* ---------- today's report (students) ---------- */
  const RS = {};   // answers being filled in, by date
  const hmNow = () => { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  /* it opens once the day's first session has ended */
  const repOpen = k => !!(k && k.report && (k.report.sent || hmNow() >= (k.report.ses[0].e || '00:00')));
  const repDue = k => false;   // the student's daily report is replaced by confirming each session (Mockup 47)
  const seed = rep => { const s0 = rep.sent || {}, ses = {}; rep.ses.forEach(x => { const a = (s0.ses || {})[x.sub] || {}; ses[x.sub] = {rate: a.rate || 0, prep: a.prep || '', conf: a.conf || 0, gb: !!a.gb, na: !!a.na, sra: !!a.sra}; });
    return {ses, wk: s0.wk ? s0.wk.a : '', note: s0.note || '', edit: false}; };
  const repReady = (rep, st) => rep.ses.every(x => { const a = st.ses[x.sub]; return a.rate && a.prep && a.conf; }) && (!rep.wk || st.wk);
  function report(){
    const k = kid(), rep = k && k.report, back = `<a class="crumb" href="#me">‹ Home</a>`;
    if(isParent() || !rep) return back + '<p class="empty">No sessions today.</p>';
    const st = RS[rep.date] || (RS[rep.date] = seed(rep));
    if(rep.sent && !st.edit) return `${back}<div style="text-align:center;padding:40px 10px"><span class="f-mk ok" style="width:60px;height:60px;font-size:28px;margin:0 auto 12px">✓</span><h1 style="margin:0;color:var(--brand)">Sent</h1>
      <p class="note">Today's report · ${day(rep.date)}</p><button class="btn" data-frchg style="margin-top:10px">Change it</button></div>`;
    const E = encodeURIComponent, dots = (s, f, v) => `<div class="f-row">${[1, 2, 3, 4, 5].map(n => `<button class="${v === n ? 'on' : ''}" data-fr="${E(s)}|${f}|${n}">${n}</button>`).join('')}</div>`;
    const ses = rep.ses.map(x => { const a = st.ses[x.sub], tn = firstN(x.tutor) || 'Your tutor', cf = k.toConfirm.find(e => e.d === rep.date && e.sub === x.sub);
      return `<div class="f-rs"><div class="hd"><b>${esc(sub(x.sub))}</b><small>${esc(x.s)}–${esc(x.e)} · ${esc(tn)}</small></div>
        ${cf ? `<div class="f-cfr"><span>Happened as logged? <small>${logged(cf)}</small></span><button class="f-ok" data-fcf="yes:${esc(cf.id)}" aria-label="Yes">✓</button><button class="f-no" data-fcf="no:${esc(cf.id)}" aria-label="Not right">✕</button></div>` : ''}
        <div class="f-q"><div class="f-ql">The session</div>${dots(x.sub, 'rate', a.rate)}</div>
        <div class="f-q"><div class="f-ql">${esc(tn)} was prepared</div><div class="f-row">${['Yes','Partly','No'].map(o => `<button class="${a.prep === o ? 'on' : ''}" data-fr="${E(x.sub)}|prep|${o}">${o}</button>`).join('')}</div></div>
        <div class="f-q"><div class="f-ql">How sure you are of today's topic</div>${dots(x.sub, 'conf', a.conf)}</div>
        <div class="f-q"><div class="f-ql">You got</div><div class="f-got">${[['gb','Guide before'],['na','Notes after'],['sra','SRA']].map(([g, l]) => `<button data-frg="${E(x.sub)}|${g}"><span class="f-tick ${a[g] ? 'on' : ''}">✓</span>${l}</button>`).join('')}</div></div></div>`; }).join('');
    const ok = repReady(rep, st);
    return `${back}<div class="ph"><div class="tt"><h1>Today's report</h1><p>${day(rep.date)} · 1 = poor, 5 = great</p></div></div>${ses}
      ${rep.wk ? `<div class="f-rs f-wk"><div class="tg">This week</div><div style="font-weight:700;margin:4px 0 8px">${esc(rep.wk.q)}</div><div class="f-row">${rep.wk.o.map(o => `<button class="${st.wk === o ? 'on' : ''}" data-fwk="${esc(o)}">${esc(o)}</button>`).join('')}</div></div>` : ''}
      <div class="f-q" style="margin-bottom:12px"><div class="f-ql">Anything else <span>LHQ only</span></div><textarea class="in" id="frNote" rows="3" placeholder="Optional" style="min-height:70px">${esc(st.note)}</textarea></div>
      ${window.COMMS ? COMMS.box('frep', ['Practice','Home','Calendar','Progress','Somewhere else']) : ''}<div style="height:12px"></div><button class="btn n full" id="frSend" ${ok ? '' : 'disabled'}>Send</button><p class="note" style="text-align:center">Your tutors never see your answers.</p>`;
  }

  function page(sub0, a1, a2){
    if(!data || !opened || Date.now() - (data.at || 0) > 60000){ opened = true; fetchData(); }   /* always fresh when the app opens */
    if(!data) return emptyNoKids();
    if(me().role === 'student' && !window.VIEWAS && LDon(kid())) setTimeout(() => LADDER.moment(kid()), 500);
    if(sub0 === 'practice') return a1 === 'pack' ? takeHome() : practice();
    if(sub0 === 'own') return ownPage();
    if(window.FPGM && sub0 === 'invite' && !isParent()) return FPGM.invite();
    if(window.FLSS && ['how', 'res', 'resreq', 'rreq', 'mysubs'].includes(sub0)){ const k = kid(); if(!k) return emptyNoKids(); const a = decodeURIComponent(a1 || '');
      return (sub0 === 'how' ? '' : kidChips()) + (sub0 === 'how' ? FLSS.how(a) : sub0 === 'res' ? FLSS.resList(k, a) : sub0 === 'resreq' ? FLSS.resReq(k) : sub0 === 'rreq' ? FLSS.rreq(k, a) : FLSS.mysubs(k)); }
    if(window.FPGM && ['progs', 'prog', 'fit', 'consult', 'req', 'interest'].includes(sub0)){ const k = kid(); if(!k) return emptyNoKids(); const a = decodeURIComponent(a1 || '');
      return kidChips() + (sub0 === 'progs' ? FPGM.list(k) : sub0 === 'prog' ? FPGM.page(k, a) : sub0 === 'fit' ? FPGM.fit(k) : sub0 === 'consult' ? FPGM.consult(k) : sub0 === 'interest' ? FPGM.interest(k, a) : FPGM.req(k, a)); }
    if(sub0 === 'start') return startPage(a1);
    if(sub0 === 'week-sum') return weekSum();
    if(sub0 === 'calendar') return !a1 || a1 === 'week' ? myWeek(route.args[2]) : calendar(a1);
    if(sub0 === 'needs' && window.FTRK){ const k = kid(); if(!k) return emptyNoKids(); return kidChips() + FTRK.bysPage(k); }
    if(sub0 === 'trk' && window.FTRK){ const k = kid(); if(!k) return emptyNoKids(); return kidChips() + FTRK.page(k, a1); }
    if(sub0 === 'mara' && window.MARA2) return MARA2.famPage('#me/calendar');
    if(sub0 === 'tt' && window.TT){ const k = kid(); if(!k) return emptyNoKids(); return kidChips() + TT.famPage(k, isParent(), `<a class="crumb" href="#me/calendar">‹ Calendar</a>`); }
    if(sub0 === 'cards' && window.CARDUI && CARDUI.on()) return CARDUI.famPage(a1);
    if(sub0 === 'terms' && window.TERMS && TERMS.on()) return crumb('#me/more', 'More') + TERMS.famPage();
    if(sub0 === 'learn' && window.LEARN && LEARN.on()) return LEARN.route(a1, a2, ...location.hash.split('/').slice(4).map(decodeURIComponent));
    if((sub0 === 'badges' || sub0 === 'streaks') && LDon(kid())){ const k = kid(); return kidChips() + LADDER[sub0 + 'Page'](k, crumb('#me/progress', progT(k))); }
    if(sub0 === 'progress' || sub0 === 'sessions') return progress();
    if(sub0 === 'subject') return subject(decodeURIComponent(a1 || ''));
    if(sub0 === 'topic') return topicPage(decodeURIComponent(a1 || ''), decodeURIComponent(location.hash.split('/').slice(3).join('/') || ''));
    if(sub0 === 'payments' && isParent()) return payments();
    if(sub0 === 'more') return more();
    if(sub0 === 'concern' && window.TC) return TC.famPage((data.kids || []).map(k => k.name || k).filter(Boolean));
    if(sub0 === 'exams'){ const k = kid(); if(!k) return emptyNoKids(); return kidChips() + EXUI.myExams(choices(k), crumb('#me/progress', progT(kid())), !isParent()); }
    if(sub0 === 'report'){ location.replace('#me'); return ''; }
    if(sub0 === 'profile' && window.PROF){ const k = kid(); if(!k) return emptyNoKids(); return kidChips() + PROF.famPage(k, isParent() ? 'parent' : 'student', `<a class="crumb" href="#me/more">‹ More</a>`); }
    if(window.SX){ const k = kid(); if(k){
      if(sub0 === 'habits') return kidChips() + SX.habits(k);
      if(window.SPLAN && ['day','week','year','blk','snooze'].includes(sub0)) return SPLAN.page(k, sub0, a1, route.args[2], route.args[3]);
      if(!isParent() && sub0 === 'focus') return SX.focusPage(k, a1 ? decodeURIComponent(a1) : '');
      if(!isParent() && sub0 === 'reminders') return SX.reminders();
      if(!isParent() && sub0 === 'sharing') return SX.sharing(k);
      if(sub0 === 'switch'){ kidI = Math.max(0, +a1 || 0); write('lhq_family_kid', kidI); setTimeout(() => { location.hash = '#me'; }, 0); return ''; }
      if(sub0 === 'callink') return calLink();
      if(window.SOUNDS && sub0 === 'sounds') return SOUNDS.page();
      if(window.REV && sub0 === 'review') return kidChips() + REV.page(k, a1, route.args[2]);
      if(window.REV && sub0 === 'school') return kidChips() + REV.school(k);
      if(window.REV && !isParent() && sub0 === 'reflect') return REV.reflect(k, a1); } }
    return home();
  }

  /* ---------- actions ---------- */
const selfPc = (a, b) => a != null && a !== '' && +b > 0 ? Math.round(+a / +b * 100) + '%' : '';
  const selfLine = x => { const S = x.self; if(!S) return ''; return [S.na ? 'No ARS' : S.ars != null ? 'ARS ' + selfPc(S.ars, S.ao) : '', S.sc != null ? 'SRA ' + selfPc(S.sc, S.mx) : ''].filter(Boolean).join(' · '); };
  /* Self Mark (10 Dec): the ARS per question (or one total) and the SRA, from the pack's marking guide and worked solutions; kept for the student, never in LHQ marks */
  function selfSheet(x){ const S = x.self || {}, O = x.obj, st = {qm: O ? O.l.map((n, i) => S.qm && S.qm[i] != null ? +S.qm[i] : null) : null, qx: O ? O.l.map((n, i) => +(S.qx && S.qx[i]) || +O.m[i] || null) : null, ars: S.ars != null ? S.ars : '', ao: S.ao || '', sc: S.sc != null ? S.sc : '', mx: S.mx || 10, na: !!S.na};
    const tot = () => st.qm && st.qx.every(v => v > 0) && st.qm.every(v => v != null) ? st.qm.reduce((a, v) => a + v, 0) : null;
    const draw = () => { const T = tot(), AO = st.qx && st.qx.every(v => v > 0) ? st.qx.reduce((a, v) => a + v, 0) : '';
      openSheet(`<div class="hx"><h3>Self Mark</h3><button class="ib" data-close>✕</button></div><p class="sp">${esc(x.topic)} · ${esc(x.label)} · ${esc(sub(x.sub))}</p>
        <div class="cap">ARS · from the marking guide in your pack</div>${st.na ? '' : O ? `<div class="card pad" style="padding-top:2px;padding-bottom:2px">${O.l.map((n, i) => `<div class="f-q"><span class="f-qt"><b>${i + 1} · ${esc(n)}</b>${O.f[i] && O.f[i] !== n ? `<small>${esc(O.f[i])}</small>` : ''}</span>${st.qx[i] ? `<span class="f-stp"><button type="button" data-sq="m${i}" aria-label="One less">−</button><b>${st.qm[i] == null ? '–' : st.qm[i]}</b><button type="button" data-sq="p${i}" aria-label="One more">+</button><em>/ ${st.qx[i]}</em></span>` : `<input class="in" style="width:84px" data-sqx="${i}" inputmode="numeric" placeholder="out of" aria-label="Marks for question ${i + 1}">`}</div>`).join('')}</div><p class="note" style="margin:6px 0 12px"><b>${T == null ? '–' : T} / ${AO || '?'}</b> ${T != null && AO ? selfPc(T, AO) : ''}</p>`
          : `<div class="f-mk2" style="margin-bottom:12px"><input class="in" id="sfA" inputmode="decimal" value="${esc(st.ars)}" aria-label="ARS marks"><span>/</span><input class="in" id="sfAo" inputmode="decimal" value="${esc(st.ao)}" placeholder="?" aria-label="ARS out of"><b></b></div>`}
        <label class="f-sm" style="display:flex;gap:8px;align-items:center;margin:0 0 12px"><input type="checkbox" id="sfNa"${st.na ? ' checked' : ''}> No ARS done</label>
        <div class="cap">SRA · from the worked solutions</div><div class="f-mk2" style="margin-bottom:12px"><input class="in" id="sfS" inputmode="decimal" value="${esc(st.sc)}" aria-label="SRA marks"><span>/</span><input class="in" id="sfM" inputmode="decimal" value="${esc(st.mx)}" aria-label="SRA out of"><b></b></div>
        <button type="button" class="btn n full" id="sfGo">Save · self-marked</button>${x.self ? '<button type="button" class="btn full" id="sfDel" style="margin-top:8px">Remove my marks</button>' : ''}
        <p class="note" style="margin-top:10px">For you: it keeps your record going. It's tagged self-marked and stays out of your LHQ marks and streak.</p>`);
      const sh = document.getElementById('sheet'), keep = () => { const v = id => (sh.querySelector('#' + id) || {}).value; if(sh.querySelector('#sfA')){ st.ars = v('sfA'); st.ao = v('sfAo'); } st.sc = v('sfS'); st.mx = v('sfM'); };
      sh.querySelectorAll('[data-sq]').forEach(b => b.onclick = () => { keep(); const i = +b.dataset.sq.slice(1), v = st.qm[i]; st.qm[i] = b.dataset.sq[0] === 'p' ? Math.min(st.qx[i], v == null ? 1 : v + 1) : Math.max(0, v == null ? 0 : v - 1); draw(); });
      sh.querySelectorAll('[data-sqx]').forEach(n => n.onchange = () => { keep(); const v = parseInt(n.value, 10); if(v > 0 && v <= 50){ st.qx[+n.dataset.sqx] = v; draw(); } });
      sh.querySelector('#sfNa').onchange = e => { keep(); st.na = e.target.checked; draw(); };
      sh.querySelector('#sfGo').onclick = async () => { keep(); const body = {action: 'selfmark', id: x.id, sc: st.sc === '' ? null : +st.sc, mx: +st.mx || 10};
        if(st.na) body.na = 1; else if(O){ if(tot() == null){ toast('Mark every ARS question, or tick No ARS'); return; } body.qm = st.qm; body.qx = st.qx; } else if(st.ars !== '') Object.assign(body, {ars: +st.ars, ao: +st.ao});
        if(body.sc == null && body.qm == null && body.ars == null && !body.na){ toast('Add your marks'); return; }
        const j = await post(body, 'Saved · self-marked'); if(!j) return; closeSheet && closeSheet();
        if(!x.done) await hub.api('family', {method:'POST', body: JSON.stringify({action:'done', id: x.id, done: true})}).then(fetchData).catch(() => {}); };
      const del = sh.querySelector('#sfDel'); if(del) del.onclick = async () => { const j = await post({action: 'selfmark', id: x.id, sc: ''}, 'Removed'); if(j && window.closeSheet) closeSheet(); }; };
    draw(); }
  /* after confirming (Mockup 47): how was it? optional, for the Tuition Coordinator only */
  function howWas(id){ const e = kids().flatMap(k => k.sessions || []).find(x => x.id === id) || {}; let r = 0;
    const draw = () => { openSheet(`<div class="hx"><h3>Confirmed ✓</h3><button class="ib" data-close>✕</button></div><p class="sp">${esc(sub(e.sub || ''))}${e.tutor ? ' · ' + esc(firstN(e.tutor)) : ''} · thanks</p>
      <div class="cap">How was it? · optional</div><div style="display:flex;gap:6px;margin:6px 0 10px">${[1, 2, 3, 4, 5].map(n => `<button type="button" class="btn${r === n ? ' n' : ''}" style="flex:1;justify-content:center" data-hwr="${n}">${n}</button>`).join('')}</div>
      <textarea class="in" id="hwC" rows="3" maxlength="500" placeholder="Anything LHQ should know? (optional)"></textarea>
      <button type="button" class="btn n full" id="hwGo" style="margin-top:10px">Send to the Tuition Coordinator</button><button type="button" class="btn full" data-close style="margin-top:8px">Skip</button>
      <p class="note" style="margin-top:8px">Only the Tuition Coordinator reads ratings and comments.</p>`);
      const sh = document.getElementById('sheet'), keep = () => (sh.querySelector('#hwC') || {}).value || '';
      sh.querySelectorAll('[data-hwr]').forEach(b => b.onclick = () => { const c = keep(); r = +b.dataset.hwr; draw(); sh.querySelector('#hwC').value = c; });
      sh.querySelector('#hwGo').onclick = async () => { const c = keep().trim(); if(!r && !c){ closeSheet(); return; } const j = await post({action: 'feedback', id, r: r || null, c}, 'Sent · thank you'); if(j) closeSheet(); }; };
    draw(); }
  async function post(body, ok){
    try{ const j = await hub.api('family', {method:'POST', body: JSON.stringify(body)}); closeSheet(); toast(ok); await fetchData(); return j; }
    catch(e){ toast(e.message); }
  }
  function notRight(id){
    const e = kids().flatMap(k => k.sessions).find(x => x.id === id); if(!e) return;
    let pick = 'late';
    const draw = () => { openSheet(`<div class="hx"><h3>What happened?</h3><button class="ib" data-close>✕</button></div><p class="sp">${esc(sub(e.sub))} · ${day(e.d)} · ${esc(e.t1)}–${esc(e.t2)}</p>
      ${[['late','Started late'],['early','Ended early'],['none',"Didn't happen"],['other','Other']].map(([k, l]) => `<button class="f-opt ${pick === k ? 'on' : ''}" data-fpick="${k}"><span class="f-tick ${pick === k ? 'on' : ''}">✓</span>${l}</button>`).join('')}
      ${pick === 'late' || pick === 'early' ? `<div class="r2"><label class="f"><span>Start</span><input class="in" id="fT1" value="${esc(e.t1)}" placeholder="14:20"></label><label class="f"><span>End</span><input class="in" id="fT2" value="${esc(e.t2)}" placeholder="15:00"></label></div>` : ''}
      <label class="f"><span>${pick === 'other' ? 'What?' : 'Note (optional)'}</span><input class="in" id="fNote"></label>
      <button class="btn n full" id="fSend">Send</button>`);
      document.querySelectorAll('[data-fpick]').forEach(b => b.onclick = () => { pick = b.dataset.fpick; draw(); });
      $('fSend').onclick = () => post({action:'dispute', id, kind:pick, t1: $('fT1') ? $('fT1').value.trim() : '', t2: $('fT2') ? $('fT2').value.trim() : '', note: $('fNote').value}, 'Sent to your tutor'); };
    draw();
  }
  function bind(){
    if(window.SX) SX.bind(kid());
    if(window.SPLAN) SPLAN.bind(kid());
    if(window.REV) REV.bind(kid());
    const calPost = async body => { try{ const r = await hub.api('family', {method: 'POST', body: JSON.stringify(Object.assign({action: 'calopt'}, body))}); data.cal = {link: r.link, inc: r.inc}; write(CK, data); render(); return r; }catch(e){ toast(e.message); } };
    document.querySelectorAll('[data-fcal]').forEach(b => b.onclick = () => { const id = b.dataset.fcal, on = !(((data.cal || {}).inc || {})[id]); calPost({inc: {[id]: on}}).then(r => r && toast('Saved · your calendar updates in a few hours')); });
    document.querySelectorAll('[data-fcallink]').forEach(b => b.onclick = async () => { try{ await navigator.clipboard.writeText(location.origin + ((data.cal || {}).link || '')); toast('Link copied'); }catch(e){ toast('Copy didn\'t work'); } });
    document.querySelectorAll('[data-fcalnew]').forEach(b => b.onclick = () => calPost({renew: 1}).then(r => r && toast('New link · add it again; the old one stops')));
    if(window.SOUNDS && /^#me\/sounds/.test(location.hash)) SOUNDS.bind();
    document.querySelectorAll('[data-fmore]').forEach(b => b.onclick = async () => { write('lhq_moreAsk', 1); if(b.dataset.fmore === '1'){ const s0 = hub.session(); if(s0 && s0.me){ s0.me.view = 'full'; localStorage.setItem('lhq_session', JSON.stringify(s0)); } try{ await hub.api('people', {method: 'POST', body: JSON.stringify({action: 'view', view: 'full'})}); }catch(e){} toast('Full · change it in Appearance'); } render(); if(window.LHQNav && LHQNav.refresh) LHQNav.refresh(); });
    document.querySelectorAll('[data-fgo]').forEach(b => b.onclick = () => { location.hash = b.dataset.fgo; });
    document.querySelectorAll('[data-fextg]').forEach(b => b.onclick = () => { const k = kid(), x = k && k.subjects.find(y => y.k === b.dataset.fextg); if(!x) return;
      EXUI.targetSheet({k: x.k, name: k.name, sub: sub(x.sub), i: exInfo(k, x), onSaved: async () => { await fetchData(); render(); }}); });
    document.querySelectorAll('[data-myrm]').forEach(b => b.onclick = async () => { const ctx = mineCtx(); if(!ctx) return; const [code, ex] = b.dataset.myrm.split('|');
      try{ await ctx.save(ctx.mine.filter(m => !(m.code === code && m.ex === ex))); toast('Removed'); render(); }catch(e){ toast(e.message); } });
    document.querySelectorAll('[data-fkid]').forEach(b => b.onclick = () => { kidI = +b.dataset.fkid; write('lhq_family_kid', kidI); render(); });
    document.querySelectorAll('[data-fcf]').forEach(b => b.onclick = () => { const [a, ...r] = b.dataset.fcf.split(':'), id = r.join(':');
      if(a === 'yes') post({action:'confirm', id}, 'Confirmed').then(j => { if(j) howWas(id); }); else notRight(id); });
    document.querySelectorAll('[data-frep]').forEach(b => b.onclick = () => { const [a, ...r] = b.dataset.frep.split(':');
      post({action:'reply', id: r.join(':'), ok: a === 'ok'}, a === 'ok' ? 'Done' : 'Sent to LHQ'); });
    document.querySelectorAll('[data-fper]').forEach(b => b.onclick = () => { perSel = b.dataset.fper; render(); });
    if(window.FUP && kid()) FUP.famBind(kid());
    document.querySelectorAll('[data-ffeat]').forEach(b => b.onclick = featSheet);
    document.querySelectorAll('[data-fdl]').forEach(b => b.onclick = async () => { if(!window.FDOC || b.disabled) return; const v = b.dataset.fdl, t = T(), who = me().name || '';
      b.disabled = true; toast('Preparing the PDF…');
      try{
        if(v === 'rep'){ const k = kid(), R = FDOC.range(k, perSel, t); await FDOC.pdf(FDOC.report(k, perSel, t, who), `LHQ Progress_ ${k.name}_ ${R.label} ${R.a} to ${R.b < t ? R.b : t}`); }
        else if(v === 'st') await FDOC.pdf(FDOC.statement(kids(), t, who), `LHQ Statement_ ${kids().map(k => firstN(k.name)).join(' and ')}_ ${t}`);
        else { const p = FDOC.payOf(kids()).find(x => x.id === v.slice(4)); if(p){ hub.api('family', {method: 'POST', body: JSON.stringify({action: 'seen', id: p.id})}).catch(() => {}); await FDOC.pdf(FDOC.copy(p), `LHQ ${p.number}`); } }
        toast('PDF downloaded');
      }catch(e){ console.error(e); toast('Couldn\'t make the PDF. Try again.'); }
      b.disabled = false; });
    document.querySelectorAll('[data-fars]').forEach(b => b.onclick = () => { const A = read('lhq_arsdone', {}), id = b.dataset.fars; if(A[id]) delete A[id]; else A[id] = Date.now(); write('lhq_arsdone', A); b.classList.toggle('on', !!A[id]); toast(A[id] ? 'ARS done · now the SRA' : 'ARS not done'); });
    document.querySelectorAll('[data-fdone]').forEach(b => b.onclick = async () => { const on = !b.classList.contains('on'); b.classList.toggle('on', on);
      try{ await hub.api('family', {method:'POST', body: JSON.stringify({action:'done', id: b.dataset.fdone, done: on})}); const x = kids().flatMap(k => k.sras).find(s => s.id === b.dataset.fdone); if(x) x.done = on; write(CK, data); toast(on ? (arsDone(b.dataset.fdone) ? 'Done' : 'Done · next time, the ARS first') : 'Not done'); if(x && x.pack) render(); }
      catch(e){ b.classList.toggle('on', !on); toast(e.message); } });
    document.querySelectorAll('[data-fwhy]').forEach(sel => sel.onchange = async () => { const v = sel.value; if(!v) return;
      try{ await hub.api('family', {method:'POST', body: JSON.stringify({action:'why', id: sel.dataset.fwhy, why: v})}); const x = kids().flatMap(k => k.sras).find(s => s.id === sel.dataset.fwhy); if(x) x.why = v; write(CK, data); toast('Saved · your tutor will see it'); }catch(e){ toast(e.message); } });
    document.querySelectorAll('[data-ftell]').forEach(b => b.onclick = () => { const [d, sb, st] = b.dataset.ftell.split('|'); NT = {d, sub: sb, s: st, kind: 'abs', why: '', mins: 0, note: '', from: d, to: d}; tellSheet(); });
    document.querySelectorAll('[data-funtell]').forEach(b => b.onclick = () => post({action:'unnotice', st: kid().key, id: b.dataset.funtell}, 'Undone'));
    document.querySelectorAll('[data-fpkall]').forEach(b => b.onclick = () => { packAll = true; render(); });
    document.querySelectorAll('[data-ownadd]').forEach(b => b.onclick = ownAdd);
    document.querySelectorAll('[data-ownmk]').forEach(b => b.onclick = () => { const [id, i, n] = b.dataset.ownmk.split('|'); ownMark(id, +i, +n); });
    document.querySelectorAll('[data-owncap]').forEach(sl => sl.onchange = async () => { try{ await hub.api('owntrk', {method: 'POST', body: JSON.stringify({action: 'cap', cap: +sl.value})}); toast('Saved'); await fetchData(); }catch(e){ toast(e.message); } });
    document.querySelectorAll('[data-fpay]').forEach(b => b.onclick = () => { const [id, a] = b.dataset.fpay.split('|'); paySheet(id, +a); });
    document.querySelectorAll('[data-fpaid]').forEach(b => b.onclick = () => { const [id, a] = b.dataset.fpaid.split('|'); paidSheet(id, +a); });
    document.querySelectorAll('[data-pgtk]').forEach(b => b.onclick = () => { location.hash = '#me/topic/' + encodeURIComponent(b.dataset.pgtk) + '/' + encodeURIComponent(b.dataset.pgt); });
    document.querySelectorAll('[data-fsubsw]').forEach(sl => sl.onchange = () => { location.hash = '#me/subject/' + encodeURIComponent(sl.value); });
    document.querySelectorAll('[data-pgobj]').forEach(b => b.onclick = () => openSheet(`<div class="hx"><h3>${esc(b.textContent)}</h3><button class="ib" data-close>✕</button></div><p style="line-height:1.6">${esc(b.dataset.pgobj)}</p>`));
    document.querySelectorAll('[data-fselfm]').forEach(b => b.onclick = () => { const x = kids().flatMap(k => k.sras).find(s => s.id === b.dataset.fselfm); if(x) selfSheet(x); });
    /* today's report */
    const R0 = () => { const k = kid(); return k && k.report && RS[k.report.date]; };
    document.querySelectorAll('[data-fr]').forEach(b => b.onclick = () => { const [s0, f, v] = b.dataset.fr.split('|'), st = R0(); if(!st) return; st.ses[decodeURIComponent(s0)][f] = f === 'prep' ? v : +v; render(); });
    document.querySelectorAll('[data-frg]').forEach(b => b.onclick = () => { const [s0, g] = b.dataset.frg.split('|'), st = R0(), a = st && st.ses[decodeURIComponent(s0)]; if(!a) return; a[g] = !a[g]; render(); });
    document.querySelectorAll('[data-fwk]').forEach(b => b.onclick = () => { const st = R0(); if(st){ st.wk = b.dataset.fwk; render(); } });
    if($('frNote')) $('frNote').oninput = e => { const st = R0(); if(st) st.note = e.target.value; };
    document.querySelectorAll('[data-frchg]').forEach(b => b.onclick = () => { const st = R0(); if(st){ st.edit = true; render(); } });
    if($('frSend')) $('frSend').onclick = async () => { const k = kid(), st = R0(); if(!st) return; $('frSend').disabled = true; if(window.COMMS) COMMS.flush('frep');
      const j = await post({action:'report', ses: st.ses, wk: st.wk, note: st.note}, 'Sent');
      if(j){ st.edit = false; } else $('frSend').disabled = false; };
    document.querySelectorAll('[data-fhelp]').forEach(b => b.onclick = () => openSheet(`<div class="hx"><h3>Sessions</h3><button class="ib" data-close>✕</button></div><p style="line-height:1.7"><b>7/16</b>: had of planned so far.<br>The bar's dark mark: where you should be by today.<br><b>!</b> behind · <b>✓</b> on track · <b>owed</b>: make-ups due.</p>`));
  }
  /* the bell: what needs this person, and news */
  function bell(){
    if(!data) return {need: [], info: []};
    const t = T(), need = [], info = [];
    kids().forEach(k => {
      const who = kids().length > 1 ? firstN(k.name) + ' · ' : '';
      k.toConfirm.forEach(e => need.push({t:`${who}${sub(e.sub)} · ${day(e.d).split(' ')[0]} ${e.t1}–${e.t2}`, s:'Confirm', href:'#me'}));
      k.answers.forEach(e => need.push({t:`${who}${firstN(e.tutor)} answered`, s:`${sub(e.sub)} · ${day(e.d)}`, href:'#me'}));
      if(repDue(k)) need.push({t:"Today's report", s: k.report.ses.map(x => sub(x.sub)).join(', ') + ' · 2 min', href:'#me/report'});
      if(!isParent()) k.sras.filter(x => x.due === t || x.status === 'late').forEach(x => need.push({t:`${x.topic} ${(x.label || 'Review ' + (x.stage + 1))}`, s:'Hand in ' + (x.due === t ? 'today' : 'late'), href:'#me/practice'}));
      if(!isParent()) packOf(k).filter(x => x.doOn === t && !x.done).forEach(x => need.push({t:`${x.topic} ${x.label} today`, s:'Reviews to do at home', href:'#me/practice/pack'}));
      k.changes.forEach(c => info.push({t:`${who}${sub(c.sub)} → ${DAYN[c.to.day]} ${c.to.s}`, s:'was ' + DAYN[c.from.day] + ' ' + c.from.s, at:c.at, href:'#me'}));
      k.makeups.forEach(m => info.push({t:`${who}Make-up: ${sub(m.sub)} ${day(m.d)} ${m.s}`, s:'Confirmed', at:0, href:'#me/calendar'}));
      k.sessions.filter(e => e.cf && e.cf.agreed).slice(0, 3).forEach(e => info.push({t:`${who}${sub(e.sub)} · ${day(e.d)}`, s:'Sorted with ' + firstN(e.tutor), at:0, href:'#me/subject/' + encodeURIComponent(e.k)}));
    });
    if(isParent()){ const seen = new Set(); kids().flatMap(k => k.pay || []).filter(p => p.type === 'invoice' && p.balance > 0.5 && !seen.has(p.id) && seen.add(p.id)).forEach(p => need.push({t:mk(p.balance), s:(p.over ? 'Overdue · ' : 'Due ') + day(p.due) + ' · ' + p.number, href:'#me/payments'})); }
    return {need, info};
  }
  /* after 2 weeks on Lean, Home asks once */
  function featSheet(){
    openSheet(`<div class="hx"><h3>Your Hub</h3><button class="ib" data-close>✕</button></div><p class="sp">Add what you'll use. Take it off any time.</p><div class="card">${FEAT.map(([f, t0, s0]) => `<button type="button" class="it" style="width:100%" data-ffeatk="${f}"><span class="t"><b>${t0}</b><small>${s0}</small></span><span class="f-mk ${has(f) ? 'ok' : ''}">${has(f) ? '✓' : ''}</span></button>`).join('')}
      <div class="it"><span class="t"><b>School results</b><small>Always on</small></span><span class="f-mk ok">✓</span></div></div>`);
    document.querySelectorAll('[data-ffeatk]').forEach(b => b.onclick = async () => { const f = b.dataset.ffeatk, on = !has(f), s0 = hub.session();
      if(s0 && s0.me){ const cur = s0.me.view === 'full' ? Object.fromEntries(FEAT.map(([x]) => [x, 1])) : Object.assign({}, s0.me.feat || {}); if(on) cur[f] = 1; else delete cur[f];
        if(FEAT.every(([x]) => cur[x])){ s0.me.view = 'full'; s0.me.feat = {}; } else { s0.me.view = 'lean'; s0.me.feat = cur; } localStorage.setItem('lhq_session', JSON.stringify(s0)); }
      featSheet(); render();
      try{ const j = await hub.api('people', {method: 'POST', body: JSON.stringify({action: 'feat', k: f, on})}); if(j && j.me && s0){ s0.me.view = j.me.view; s0.me.feat = j.me.feat; localStorage.setItem('lhq_session', JSON.stringify(s0)); } }catch(e){ toast('Saved on this device'); } });
  }
  function moreAsk(){ if(isParent()) return ''; let f = read('lhq_first', 0); if(!f){ f = Date.now(); write('lhq_first', f); } if(read('lhq_moreAsk', 0) || Date.now() - f < 14 * 864e5) return '';
    return `<div class="card pad" style="margin-top:12px"><b>Want to see more?</b><p class="note" style="margin:2px 0 10px">Your cards, focus timer, habits, reviews and planning.</p><div style="display:flex;gap:8px"><button class="btn n" style="flex:1" data-fmore="1">Show me</button><button class="btn" style="flex:1" data-fmore="0">Not now</button></div></div>`; }
  /* search: only what's in this account, for the child in view (parents switch child from here too) */
  function searchGroups(){
    const k = kid(); if(!k) return []; const G = [], R = n => 'Review ' + (+n + 1), sk = sb => '#me/subject/' + encodeURIComponent((k.subjects.find(x => x.sub === sb) || {}).k || ''), me0 = isParent();
    if(me0 && kids().length > 1) G.push({g: 'Children', items: kids().map((c, i) => ({t: c.name, s: c === k ? 'in view' : 'switch to', href: '#me/switch/' + i}))});
    G.push({g: 'Subjects', items: k.subjects.map(x => ({t: sub(x.sub), s: (x.tutor || '') + (x.b ? ' · until ' + dshort(x.b) : ''), href: sk(x.sub)}))});
    const tp = new Map(); ((k.marks || {}).r || []).forEach(x => { if(!tp.has(x.sub + '|' + x.tk)) tp.set(x.sub + '|' + x.tk, x); }); (k.sras || []).forEach(x => { if(!tp.has(x.sub + '|' + x.topic)) tp.set(x.sub + '|' + x.topic, {sub: x.sub, tk: x.topic}); });
    G.push({g: 'Topics', items: [...tp.values()].map(x => ({t: x.tk, s: sub(x.sub), href: sk(x.sub)}))});
    G.push({g: 'Reviews', items: (k.sras || []).map(x => ({t: `${x.topic} ${x.label || R(x.stage)}`, s: `${sub(x.sub)} · ${x.done ? 'done' : 'do on ' + day(x.doOn)}${x.pack ? ' · at home' : ''}`, href: x.pack ? '#me/practice/pack' : '#me/practice'}))
      .concat(((k.marks || {}).r || []).map(x => ({t: `${x.tk} ${R(x.rv)}`, s: `${sub(x.sub)} · ${day(x.d)} · SRA ${x.p}%${x.a != null && x.a >= 0 ? ' · ARS ' + x.a + '%' : ''}`, href: sk(x.sub)})))});
    G.push({g: 'Sessions', items: (k.week || []).map(s0 => ({t: `${day(s0.date)} · ${sub(s0.sub)}`, s: `${s0.s}–${s0.e} · ${s0.tutor || ''}`, href: me0 ? '#me/calendar/' + s0.date.slice(0, 7) + '/' + s0.date : '#me/day/' + s0.date}))
      .concat(((k.hist || {}).s || []).slice().reverse().slice(0, 200).map(x => ({t: `${day(x[0])} · ${sub(x[1])}`, s: x[2] === 'attended' ? 'came' : x[2], href: sk(x[1])})))});
    G.push({g: 'Assessments', items: comingOf(k).map(a => ({t: `${(window.MARKS ? MARKS.TY[MARKS.akN(a.ak)] : '') || 'Assessment'} · ${sub(a.sub)}`, s: `${day(a.d)} · coming up${(a.tp || []).length ? ' · ' + a.tp.join(', ') : ''}`, href: '#me/calendar/' + a.d.slice(0, 7) + '/' + a.d}))
      .concat(((k.marks || {}).w || []).slice().reverse().map(x => ({t: `${(window.MARKS ? MARKS.TY[MARKS.akN(x.ak)] : '') || 'Assessment'} · ${sub(x.sub)}`, s: `${day(x.d)} · ${x.p}%`, href: sk(x.sub)})))});
    if(window.EXUI && k.exam) G.push({g: 'Exam papers', items: k.subjects.flatMap(x => { const i = exInfo(k, x); return ((i && i.papers) || []).map(p => ({t: `${p.code || ''} · ${sub(x.sub)}`, s: `${p.n || ''} ${p.a ? day(p.a) : ''}`, k: (p.code || '').replace('/', ' '), href: '#me/exams'})); })});
    if(!me0) G.push({g: 'Your dates and blocks', items: ((k.sx || {}).plan || []).map(b => ({t: b.name || 'Block', s: b.all ? 'all day · ' + day(b.from) : `${b.s}–${b.e} · ${({once: day(b.from), daily: 'every day', weekdays: 'weekdays', days: 'chosen days'})[b.rep] || ''}`, href: '#me/blk/' + b.id + '/' + (b.all || b.rep === 'once' ? b.from : T())}))});
    if(me0){ const seen = new Set(); G.push({g: 'Payments', items: kids().flatMap(c => c.pay || []).filter(p => !seen.has(p.id) && seen.add(p.id)).map(p => ({t: `${p.number || ''} · ${firstN(p.student || k.name)}`, s: `${mk(p.total || p.amount || 0)}${p.type === 'invoice' ? (p.balance > 0.5 ? ' · balance ' + mk(p.balance) : ' · paid') : ''}`, k: (p.number || '').replace(/-/g, ' ') + ' ' + (p.total || p.amount || ''), href: '#me/payments'}))}); }
    const pages = [['#me','Home'],['#me/practice','Practice','sras ars take-home'],['#me/calendar','Calendar','month'],['#me/progress', 'Progress','marks targets sessions'],['#me/exams', me0 ? 'Exams' : 'My exams','timetable papers'],['#me/review','Review','week month term year went well lagged'],['#me/school','School results','mid-term end of term grades']]
      .concat(me0 ? [['#me/payments','Payments','invoices receipts statement balance next payment']] : [['#me/report','Today\'s report','daily'],['#me/reminders','Reminders','sra hour'],['#me/sharing','Sharing','tutors see']])
      .concat(me0 ? [] : [has('focus') && ['#me/focus','Focus','timer pomodoro'], has('habits') && ['#me/habits','Habits'], has('plan') && ['#me/day','Day · Plan my day','schedule'], has('plan') && ['#me/week','My week','schedule blocks activities'], has('plan') && ['#me/year','Year'], ['#me/school','School results','marks report']].filter(Boolean))
      .concat([['#set/appearance','Appearance','theme dark colour text size extras focus habits'],['#set/notifications','Notifications','quiet hours']]);
    G.push({g: 'Pages', items: pages.map(([h, t, kw]) => ({t, k: kw || '', href: h}))});
    return G.filter(g => g.items.length);
  }
  /* the private calendar link (Google Calendar or an iPhone): one way, LHQ Hub to the calendar */
  function calLink(){
    const c = (data && data.cal) || {inc: {}}, I = c.inc || {}, sw = (on, id) => `<button type="button" class="sp-sw ${on ? 'on' : ''}" data-fcal="${id}" aria-label="On or off" style="width:46px;height:28px;border-radius:99px;border:0;background:${on ? 'var(--ok)' : 'var(--line)'};position:relative;flex:none;cursor:pointer"><i style="position:absolute;top:3px;left:${on ? 21 : 3}px;width:22px;height:22px;border-radius:50%;background:#fff"></i></button>`;
    const row = (t, s0, r) => `<div class="it"><span class="t"><b>${t}</b>${s0 ? `<small>${s0}</small>` : ''}</span>${r}</div>`;
    return `${crumb('#me/more', 'More')}<div class="ph"><div class="tt"><h1>Calendar link</h1><p>Google Calendar or iPhone</p></div></div>
      <div class="card">${row(isParent() ? 'Sessions and make-ups' : 'LHQ sessions and make-ups', isParent() ? 'Every child' : '', '<span>' + ICX('lock', 15) + '</span>')}
        ${isParent() ? row('Assessments', '', sw(I.as, 'as')) + row('Payment dates', 'Invoices with a balance', sw(I.pay, 'pay')) + row('Study blocks', 'Their own', '<span class="note">' + ICX('lock', 12) + ' private</span>')
          : row('SRA days', 'Do on, ARS + SRA', sw(I.sra, 'sra')) + row('Assessments', '', sw(I.as, 'as')) + row('My blocks and activities', 'Only in your own calendar', sw(I.blk, 'blk')) + row('My dates', '', sw(I.dt, 'dt'))}</div>
      <a class="btn n full" href="${'webcal://' + location.host + (c.link || '')}">Add to Google Calendar</a>
      <div style="display:flex;gap:8px;margin-top:8px"><button class="btn" style="flex:1" data-fcallink>Copy the link</button><button class="btn" style="flex:1" data-fcalnew>New link</button></div>
      `;
  }
  return {data: () => data, kid: () => kid(), kidOf: key => kids().find(k => k.key === key) || null, saveCache: () => write(CK, data), page, bind, bell, refresh: fetchData, mineCtx, steps, comingOf, sub, sesTell, full, has, FEAT, featSheet, searchGroups};
})();

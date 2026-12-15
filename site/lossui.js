/* LHQ Hub › Sessions and losses in the browser (Mockup 27): the Option A card on a student's Sessions tab,
   #owed Sessions owed (D2, Mockup 51: owed, booked, taught, written off, behind pace; settling), #owed/money (money per tutor,
   Director and Accountant only), Settings › Sessions and losses. The rules are in loss.js. */
window.LOSSUI = (function(){
  const L = () => window.LOSS, e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const mk = n => 'MWK ' + Math.round(n || 0).toLocaleString('en-US'), on = () => !window.GATE || GATE.on('counts', HD.me());
  const SET = () => (typeof settingsKV === 'function' ? settingsKV() : HD.settings) || {};
  const ctx = () => ({cards: saved.filter(d => typeOf(d) === 'card'), docs: saved, entries: Object.values(((store.get('lhq_logs', {e: {}}) || {}).e) || {}).filter(Boolean), notices: store.get('lhq_notices', {}) || {},
    settle: store.get('lhq_settle', {}) || {}, set: SET(), pay: store.get('lhq_pay', {}) || {}, classes: (v => Array.isArray(v) ? v : Object.values(v || {}))(store.get('lhq_classes', [])), t: HD.today(), cf: HD.cfState});
  const mayMoney = () => isDir() || (HD.isAcct && HD.isAcct(HD.me())) || can('acct');
  const maySettle = () => isDir() || can('acct') || can('money');
  const re = () => { if(typeof render === 'function') render(); };
  const nice = d => window.HD && HD.nice ? HD.nice(d) : d;

  /* ---------- the card (Option A): "12 of 22 had", one bar, three numbers, a Missed line ---------- */
  function card(it){ const C = ctx(), x = L().item(it, C), B = x.by, miss = Object.entries(B).filter(([k, n]) => n && k !== 'lateabs');
    const pct = x.planned ? Math.min(100, Math.round(x.had / x.planned * 100)) : 0, exp = x.planned ? Math.round(x.expected / x.planned * 100) : 0;
    return `<div class="h2">${e(it.sub)} <em>${e(it.tutor || 'No tutor')}</em></div><div class="card pad ls-c">
      <div class="ls-top"><b>${x.had} of ${x.planned || '?'} had</b>${x.behind ? `<span class="tag am">${x.behind} behind pace</span>` : '<span class="tag ok">On pace</span>'}</div>
      <div class="ls-bar"><i style="width:${pct}%"></i>${x.planned ? `<em style="left:${exp}%" title="Where they should be today"></em>` : ''}</div>
      <div class="ls-n"><div><b>${x.owed}</b><small>Owed</small></div><div><b>${x.remaining}</b><small>Left</small></div><div><b>${x.v ? mk(x.v) : '–'}</b><small>A session</small></div></div>
      ${miss.length || B.lateabs ? `<p class="note ls-miss"><b>Missed:</b> ${miss.map(([k, n]) => `${n} ${e(L().WHY[k].toLowerCase())}`).join(' · ')}${B.lateabs ? `${miss.length ? ' · ' : ''}${B.lateabs} absent with under ${L().rules(C.set).hours} h notice (counted as had)` : ''}</p>` : ''}
      ${x.st ? `<p class="note" style="margin:6px 0 0">Settled ${nice(new Date(x.st.at).toISOString().slice(0, 10))}: ${(x.st.lines || []).map(l => `${l.n} ${L().HOW[l.how].toLowerCase()}${l.d ? ' by ' + nice(l.d) : ''}`).join(' · ')}</p>`
        : x.ended && (x.owed || B.nolog || B.short) && maySettle() && sOn() ? `<button class="btn sm" data-lsset="${e(x.key)}" style="margin-top:8px">Settle ${x.owed + B.nolog + B.short} owed</button>` : ''}
      <p class="note" style="margin:6px 0 0">${nice(it.pa)} – ${nice(it.b)}${it.cap ? ` · ${it.cap} on the card` : ''}${x.confirmed ? ` · ${x.confirmed} confirmed` : ''}${x.waiting ? ` · ${x.waiting} waiting` : ''}${x.disputed ? ` · ${x.disputed} disputed` : ''}</p></div>`; }

  /* ---------- #owed (D2, Mockup 51): Sessions owed · Owed, Booked, Taught, Written off; behind pace as a count ---------- */
  const sOn = () => !window.GATE || GATE.on('settle', HD.me());
  const cOn = () => !window.GATE || GATE.on('counts', HD.me());
  /* what's owed (absent, cancelled, not logged, paid for but not on the timetable), less make-ups already booked */
  function calc(){ return HD.memo ? HD.memo('owed', calc0) : calc0(); }
  function calc0(){
    const C = ctx(), t = C.t, A = L().all(C), MU = Object.values(store.get('lhq_makeups', {}) || {}).filter(m => m && m.status !== 'no');
    const S = new Set(L().toSettle(C).map(x => x.key)), bk = k => MU.filter(m => m.k === k && m.d >= t).length;
    const O = A.filter(x => !x.st).map(x => { const n = x.owed + x.by.nolog + x.by.short, b = bk(x.it.k); return Object.assign(x, {n, bk: b, left: Math.max(0, n - b)}); })
      .filter(x => x.left > 0 || (S.has(x.key) && x.n > 0)).sort((a, b) => (S.has(b.key) - S.has(a.key)) || b.left - a.left || a.it.st.localeCompare(b.it.st));
    const BK = MU.filter(m => m.d >= t).sort((a, b) => (a.d + a.s).localeCompare(b.d + b.s)), beh = A.filter(x => x.behind > 0).sort((a, b) => b.behind - a.behind);
    return {C, t, A, MU, S, O, BK, beh, nOwed: O.reduce((s, x) => s + x.left, 0)}; }
  const sum = () => { const X = calc(); return {owed: X.nOwed, booked: X.BK.length, behind: X.beh.length}; };
  function owedPage(tab){
    if(!can('tutors') && !isDir()) return '<p class="empty">You don\'t have permission to see sessions.</p>';
    if(tab === 'money') return cOn() ? moneyPage() : '<p class="empty">Not switched on yet.</p>';
    const {C, t, A, MU, S, O, BK, beh, nOwed} = calc(), R = L().rules(C.set);
    const TG = MU.filter(m => m.status === 'ok' && m.d < t).sort((a, b) => (b.d + b.s).localeCompare(a.d + a.s)).slice(0, 40);
    const WO = Object.entries(C.settle).filter(([, s]) => s && s.at && (s.lines || []).some(l => ['credit', 'refund', 'write'].includes(l.how))).sort((a, b) => b[1].at - a[1].at).slice(0, 40);
    const cardOf = k => C.cards.find(c => c.id === k.split('|')[0]) || {}, subOf = k => { const c = cardOf(k); return ((c.subjects || []).find(x => L().nk(x.name) === k.split('|')[1]) || {}).name || k.split('|')[1]; };
    const why = x => Object.entries(x.by).filter(([k, n]) => n && k !== 'lateabs').map(([k, n]) => `${n} ${e(L().WHY[k].toLowerCase())}${L().TUTOR.includes(k) && !(R.never || []).includes(k) ? " (the tutor's)" : ''}`).join(' · ');
    const tb = ['owed', 'booked', 'taught', 'off'].includes(tab) ? tab : tab === 'behind' ? 'behind' : 'owed';
    const head = `<a class="crumb" href="#tutors">‹ Tutors</a><div class="ph"><div class="tt"><h1>Sessions owed</h1><p>Current cards · what's owed, and what happened to it</p></div><div class="acts">${mayMoney() && cOn() ? '<a class="btn sm" href="#owed/money">By tutor · money</a>' : ''}${isDir() ? '<a class="btn sm" href="#set/losses">Rules</a>' : ''}</div></div>
      <div class="cal-sum"><a href="#owed">${nOwed} owed</a><a href="#owed/booked">${BK.length} booked</a>${beh.length ? `<a class="am" href="#owed/behind">${beh.length} behind pace</a>` : '<span>On pace ✓</span>'}</div>
      <div class="tabs">${[['owed', 'Owed', O.length], ['booked', 'Booked', BK.length], ['taught', 'Taught'], ['off', 'Written off']].map(([k, l, n]) => `<a class="${tb === k ? 'on' : ''}" href="#owed${k === 'owed' ? '' : '/' + k}">${l}${n ? ` <i>${n}</i>` : ''}</a>`).join('')}</div>`;
    const muLine = (m, s0) => `<div class="it"><span class="t"><b>${e(m.st)} · ${e(m.sub)}</b><small>${s0}</small></span>${m.status === 'asked' ? '<a class="tag am" href="#calendar/decide">To confirm</a>' : ''}</div>`;
    let body = '';
    if(tb === 'owed'){
      const cred = maySettle() && sOn() ? Object.entries(C.settle).filter(([, s]) => s && (s.lines || []).some(l => l.how === 'credit') && !s.applied) : [];
      body = (cred.length ? `<div class="h2">Credits for the next invoice <em>${cred.length}</em></div><div class="card">${cred.map(([k, s]) => { const c = cardOf(k), n = (s.lines || []).filter(l => l.how === 'credit').reduce((a, l) => a + +l.n, 0);
          return `<div class="it"><span class="t"><b>${e(c.student || '')} · ${e(subOf(k))}</b><small>${n} session${n === 1 ? '' : 's'} · add as a discount on their next invoice</small></span>${mayMoney() ? `<b>${mk(n * s.v)}</b>` : ''}<button class="btn sm" data-lsapp="${e(k)}">Applied</button></div>`; }).join('')}</div>` : '')
        + `<div class="card">${O.map(x => { const st = S.has(x.key), soon = x.it.b && x.it.b <= HD.addDays(t, 7);
          const act = st && maySettle() && sOn() ? `<button class="btn sm n" data-lsset="${e(x.key)}">Settle</button>` : st ? '<span class="tag am">To settle</span>' : x.left && x.it.tutor && can('tutors') && !x.ended ? `<button class="btn sm n" data-owbk="${e(x.it.k)}">Book</button>` : '';
          return `<div class="it" style="flex-wrap:wrap"><span class="t" style="min-width:200px"><b>${e(x.it.st)} · ${e(x.it.sub)}</b><small>${x.left} owed${x.bk ? ` · ${x.bk} booked` : ''}${why(x) ? ' · ' + why(x) : ''} · ${e(x.it.tutor || 'No tutor')}${soon ? ` · card ${x.ended ? 'ended' : 'ends'} ${nice(x.it.b)}` : ''}</small></span>${act}</div>`; }).join('') || '<p class="empty">Nothing owed. ✓</p>'}</div>
        <p class="note">Settle shows when a card has ended or ends this week; only you and the accountant settle.</p>`
        + (cOn() ? (() => { const tot = {}; A.forEach(x => Object.entries(x.by).forEach(([k, n]) => { tot[k] = (tot[k] || 0) + n; }));
          return `<details class="card" style="padding:0"><summary class="it" style="cursor:pointer"><span class="t"><b>Missed, by reason</b><small>All current cards</small></span></summary>${Object.keys(L().WHY).map(k => `<div class="it"><span class="t"><b>${e(L().WHY[k])}</b><small>${k === 'lateabs' ? 'counted as had' : k === 'short' ? 'settled at the end of the card' : L().TUTOR.includes(k) ? "the tutor's" : k === 'absent' ? 'owed a make-up' : "owed, not the tutor's"}</small></span><b>${tot[k] || 0}</b></div>`).join('')}</details>`; })() : '');
    }
    if(tb === 'booked') body = `<div class="card">${BK.map(m => muLine(m, `${nice(m.d)} ${e(m.s)} · ${e(m.tutor)}${m.lhq ? ' · booked by ' + e(m.by || 'LHQ') : ''}`)).join('') || '<p class="empty">No make-ups booked.</p>'}</div>`;
    if(tb === 'taught') body = `<div class="card">${TG.map(m => muLine(m, `Made up ${nice(m.d)} · ${e(m.tutor)}`)).join('') || '<p class="empty">No make-ups taught yet.</p>'}</div>`;
    if(tb === 'off') body = `<div class="card">${WO.map(([k, s]) => { const c = cardOf(k), co = L().cost(s); return `<div class="it"><span class="t"><b>${e(c.student || '')} · ${e(subOf(k))}</b><small>${(s.lines || []).filter(l => l.how !== 'make').map(l => `${l.n} ${L().HOW[l.how].toLowerCase()}`).join(' · ')} · settled ${nice(new Date(s.at).toISOString().slice(0, 10))} by ${e(s.by || '')}</small></span>${co.amt && mayMoney() ? `<b>${mk(co.amt)}</b>` : ''}</div>`; }).join('') || '<p class="empty">Nothing written off.</p>'}</div>`;
    if(tb === 'behind') body = `<div class="h2">Behind pace <em>${beh.length}</em></div><div class="card">${beh.slice(0, 80).map(x => `<a class="it" href="${typeof stuHref === 'function' ? stuHref(x.it.st) : '#students'}"><span class="t"><b>${e(x.it.st)} · ${e(x.it.sub)}</b><small>${e(x.it.tutor || 'No tutor')} · ${x.had} of ${x.planned} had · should have had ${x.expected}</small></span><span class="tag am">${x.behind} behind</span></a>`).join('') || '<p class="empty">Everyone is on pace. ✓</p>'}</div><p class="note">Behind pace isn't owed: the timetable has fewer sessions so far than it should. The student's Sessions tab shows it per subject.</p>`;
    return head + body;
  }
  function openSettle(key){
    const C = ctx(), x = L().all(C).find(y => y.key === key); if(!x) return; const owed = x.owed + x.by.nolog + x.by.short, n = {make: owed, carry: 0, credit: 0, refund: 0, write: 0}; let d = HD.addDays(C.t, 21);
    const draw = () => { const sum = Object.values(n).reduce((a, b) => a + (+b || 0), 0);
      openSheet(`<div class="hx"><h3>${e(x.it.st)} · ${e(x.it.sub)}</h3><button class="ib" data-close>✕</button></div><p class="sp">${owed} owed · ${x.v ? mk(x.v) + ' a session' : 'no invoice value'}${x.tutorN ? ` · ${x.tutorN} the tutor's (${Object.entries(x.by).filter(([k, v]) => v && L().TUTOR.includes(k)).map(([k, v]) => v + ' ' + L().WHY[k].toLowerCase()).join(', ')})` : ''}</p>
        <div class="card">${Object.keys(L().HOW).map(h => `<div class="it"><span class="t"><b>${L().HOW[h]}</b><small>${h === 'make' ? 'booked from the timetable or Make-ups' : h === 'carry' ? 'added to their next card' : ['credit', 'refund'].includes(h) ? `<span data-lsamt="${h}">${x.v ? mk((+n[h] || 0) * x.v) : 'no invoice value'}</span>` : 'nothing given back'}</small></span><input class="in" style="width:70px;text-align:right" inputmode="numeric" data-lsn="${h}" value="${n[h] || ''}"></div>`).join('')}</div>
        <label class="f"><span>Make up by <small>(for sessions made up)</small></span><input class="in" type="date" id="lsD" value="${d}"></label>
        <p class="note" id="lsSum" style="color:var(${sum === owed ? '--ok' : '--rd'})">${sum} of ${owed} placed</p><button class="btn n full" id="lsGo">Save</button>`);
      const sh = document.getElementById('sheet'); sh.querySelectorAll('[data-lsn]').forEach(i => i.oninput = () => { n[i.dataset.lsn] = +i.value || 0; const s2 = Object.values(n).reduce((a, b) => a + (+b || 0), 0), el = sh.querySelector('#lsSum'); el.textContent = `${s2} of ${owed} placed`; el.style.color = `var(${s2 === owed ? '--ok' : '--rd'})`; const am = sh.querySelector(`[data-lsamt="${i.dataset.lsn}"]`); if(am && x.v) am.textContent = mk((+n[i.dataset.lsn] || 0) * x.v); });
      sh.querySelector('#lsGo').onclick = () => { const dd = sh.querySelector('#lsD'); if(dd) d = dd.value; const s2 = Object.values(n).reduce((a, b) => a + (+b || 0), 0); if(s2 !== owed) return toast(`Place all ${owed}`);
        const lines = Object.entries(n).filter(([, v]) => +v > 0).map(([how, v]) => Object.assign({how, n: +v}, how === 'make' ? {d} : {}));
        const A = Object.assign({}, store.get('lhq_settle', {}) || {}); A[key] = {lines, v: x.v, tn: x.tutorN, owed, by: (HD.me() || {}).name, at: Date.now()}; store.set('lhq_settle', A); closeSheet(); re(); toast('Settled'); };
    };
    draw(); }

  /* ---------- #tmoney: Tutors · money (Director and Accountant) ---------- */
  let TM = {per: 'month', a: '', b: ''};
  function range(C){ const t = C.t, y = +t.slice(0, 4), mo = +t.slice(5, 7), iso = d => d.toISOString().slice(0, 10), U = (yy, m, dd) => iso(new Date(Date.UTC(yy, m, dd)));
    const fy = mo >= 9 ? y : y - 1;   // the year runs September to August
    if(TM.per === 'month') return [t.slice(0, 8) + '01', t, 'This month'];
    if(TM.per === 'quarter'){ const q = Math.floor((mo - 1) / 3) * 3; return [U(y, q, 1), t, 'This quarter']; }
    if(TM.per === 'term'){ const T = (C.set.terms || []).find(x => x[1] <= t && x[2] >= t) || (C.set.terms || []).filter(x => x[2] < t).sort((a, b) => a[2].localeCompare(b[2])).pop(); return T ? [T[1], T[2] < t ? T[2] : t, T[0]] : [t.slice(0, 8) + '01', t, 'This month']; }
    if(TM.per === 'half') return mo >= 9 || mo <= 2 ? [U(fy, 8, 1), t, 'First half of the year'] : [U(fy + 1, 2, 1), t, 'Second half of the year'];
    if(TM.per === 'year') return [U(fy, 8, 1), t, 'This year (from September)'];
    return [TM.a || t.slice(0, 8) + '01', TM.b || t, 'Chosen dates']; }
  function moneyPage(){
    if(!mayMoney()) return '<p class="empty">Only the Director and the accountant see this.</p>';
    const C = ctx(), [a, b, lab] = range(C), R = L().money(C, a, b), tot = k => R.reduce((s, x) => s + x[k], 0);
    const P = [['month', 'Month'], ['term', 'Term'], ['quarter', 'Quarter'], ['half', 'Mid-year'], ['year', 'Year'], ['dates', 'Dates']];
    return `<a class="crumb" href="#owed">‹ Sessions owed</a><div class="ph"><div class="tt"><h1>By tutor · money</h1><p>${e(lab)} · ${nice(a)} – ${nice(b)} · Director and accountant only</p></div></div>
      <select class="in" id="tmP" style="max-width:240px;margin-bottom:10px">${P.map(([k, l]) => `<option value="${k}"${TM.per === k ? ' selected' : ''}>${l}</option>`).join('')}</select>
      ${TM.per === 'dates' ? `<div class="r2" style="max-width:420px"><label class="f"><span>From</span><input class="in" type="date" id="tmA" value="${a}"></label><label class="f"><span>To</span><input class="in" type="date" id="tmB" value="${b}"></label></div>` : ''}
      <div class="ls-kpi"><div><small>Brought in</small><b>${mk(tot('inAmt'))}</b></div><div><small>Pay</small><b>${mk(tot('pay'))}</b></div><div><small>Margin</small><b>${mk(tot('margin'))}</b></div><div><small>Cost us</small><b style="color:var(--rd)">${mk(tot('cost'))}</b></div><div><small>Net</small><b>${mk(tot('net'))}</b></div></div>
      <div class="card">${R.map(x => `<button class="it" data-tmt="${e(x.tutor)}" style="flex-wrap:wrap"><span class="t" style="min-width:160px"><b>${e(x.tutor)}</b><small>${x.inN} sessions brought in · pay ${mk(x.pay)}${x.costN ? ` · ${x.costN} lost` : ''}</small></span><span class="ls-cols"><span><small>Brought in</small>${mk(x.inAmt)}</span><span><small>Margin</small>${mk(x.margin)}</span><span><small>Cost us</small>${mk(x.cost)}</span><span><small>Net</small><b>${mk(x.net)}</b></span></span></button>`).join('') || '<p class="empty">No sessions in these dates.</p>'}</div>
      `; }
  function openTutor(name){ const C = ctx(), [a, b] = range(C), x = L().money(C, a, b).find(y => y.tutor === name); if(!x) return;
    openSheet(`<div class="hx"><h3>${e(name)}</h3><button class="ib" data-close>✕</button></div><div class="card">${[['Brought in', x.inAmt, `${x.inN} sessions`], ['Pay', x.pay, 'payslips'], ['Margin', x.margin, ''], ['Cost us', x.cost, `${x.costN} sessions lost`], ['Net', x.net, '']].map(([l, v, s]) => `<div class="tp-dl"><span>${l}</span><b>${mk(v)}</b>${s ? `<small>${s}</small>` : ''}</div>`).join('')}</div>
      ${x.rows.length ? `<div class="h2">Cost us</div><div class="card">${x.rows.map(r => `<div class="tp-dl"><span>${e(r.st)} · ${e(r.sub)}</span><b>${mk(r.amt)}</b><small>${r.n} session${r.n === 1 ? '' : 's'} · settled ${nice(r.d)}</small></div>`).join('')}</div>` : ''}<a class="btn full" href="#pay">Payslips</a>`); }

  /* ---------- Settings › Sessions and losses ---------- */
  function settingsPage(){
    if(!isDir()) return '<p class="empty">Director only.</p>'; const R = L().rules(SET());
    const sw = (id, v, t, s) => `<div class="it"><span class="t"><b>${t}</b><small>${s}</small></span><button class="lp-sw${v ? ' on' : ''}" data-lsw="${id}" role="switch" aria-checked="${!!v}" aria-label="${t}"></button></div>`;
    const sel = (id, v, opts) => `<select class="in" id="${id}" style="width:auto">${opts.map(([k, l]) => `<option value="${k}"${v === k ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
    return `<h2 class="sec-h">Sessions and losses</h2><p class="sec-p">How missed sessions are counted, and what a tutor-caused loss means for KPIs and pay.</p>
      <div class="h2">Absence with short notice</div><div class="card">${sw('late', R.late, 'Counts as delivered', 'A student absent without enough notice: the session counts as had')}
        ${R.late ? `<div class="it"><span class="t"><b>Notice needed</b><small>hours before the session</small></span><input class="in" id="lsH" style="width:80px;text-align:right" inputmode="numeric" value="${R.hours}"></div>` : ''}</div>
      <div class="h2">Sessions the tutor caused</div><div class="card">${sw('kpi', R.kpi, 'Show in KPIs', 'Cancelled by the tutor counts against "Sessions taught as planned"')}${sw('pay', R.pay, 'Take off pay', 'Only once a loss is settled (credited, refunded or written off)')}</div>
      ${R.pay ? `<div class="card pad"><div class="r2"><label class="f"><span>Full-time</span>${sel('lsFt', R.ft.how, [['salary', 'Salary ÷ sessions that month'], ['pct', '% of the session value'], ['fixed', 'A fixed amount'], ['full', 'The full session value']])}</label>
          <label class="f"><span>${R.ft.how === 'pct' ? '%' : R.ft.how === 'fixed' ? 'MWK' : '–'}</span><input class="in" id="lsFtV" inputmode="numeric" value="${R.ft.how === 'pct' ? R.ft.pct : R.ft.how === 'fixed' ? R.ft.fixed : ''}"${['pct', 'fixed'].includes(R.ft.how) ? '' : ' disabled'}></label></div>
        <div class="r2"><label class="f"><span>Part-time</span>${sel('lsPt', R.pt.how, [['none', 'Nothing extra (not paid already)'], ['pct', '% of the session value'], ['fixed', 'A fixed amount']])}</label>
          <label class="f"><span>${R.pt.how === 'pct' ? '%' : R.pt.how === 'fixed' ? 'MWK' : '–'}</span><input class="in" id="lsPtV" inputmode="numeric" value="${R.pt.how === 'pct' ? R.pt.pct : R.pt.how === 'fixed' ? R.pt.fixed : ''}"${['pct', 'fixed'].includes(R.pt.how) ? '' : ' disabled'}></label></div>
        <div class="r2"><label class="f"><span>Free each month</span><input class="in" id="lsFree" inputmode="numeric" value="${R.free || ''}" placeholder="0"></label><label class="f"><span>Monthly cap, MWK</span><input class="in" id="lsCap" inputmode="numeric" value="${R.cap || ''}" placeholder="no cap"></label></div></div>` : ''}
      <div class="h2">Never counted against the tutor</div><div class="card">${[['closed', 'LHQ closed or cancelled'], ['student', 'Cancelled by the student'], ['nolog', 'Not logged']].map(([k, l]) => `<label class="it" style="cursor:pointer"><input type="checkbox" data-lsnv="${k}"${(R.never || []).includes(k) ? ' checked' : ''}> <span class="t"><b>${l}</b></span></label>`).join('')}</div>
      <button class="btn n" id="lsSave">Save</button>`; }
  function saveSet(patch){ saveSettings({loss: Object.assign({}, L().rules(SET()), patch)}); }
  function readForm(){ const v = id => { const el = document.getElementById(id); return el ? el.value : undefined; }, R = L().rules(SET()), o = {};
    if(v('lsH') !== undefined) o.hours = Math.max(0, Math.min(168, +v('lsH') || 0));
    if(v('lsFt') !== undefined){ o.ft = Object.assign({}, R.ft, {how: v('lsFt')}); const n = +v('lsFtV') || 0; if(o.ft.how === 'pct') o.ft.pct = n; if(o.ft.how === 'fixed') o.ft.fixed = n; }
    if(v('lsPt') !== undefined){ o.pt = Object.assign({}, R.pt, {how: v('lsPt')}); const n = +v('lsPtV') || 0; if(o.pt.how === 'pct') o.pt.pct = n; if(o.pt.how === 'fixed') o.pt.fixed = n; }
    if(v('lsFree') !== undefined) o.free = +v('lsFree') || 0; if(v('lsCap') !== undefined) o.cap = +v('lsCap') || 0;
    o.never = [...document.querySelectorAll('[data-lsnv]')].filter(c => c.checked).map(c => c.dataset.lsnv); return o; }

  document.addEventListener('click', ev => { const t = ev.target.closest('[data-lsset],[data-lsapp],[data-tmt],[data-lsw],#lsSave'); if(!t) return; const x = t.dataset;
    if(x.lsset) return openSettle(x.lsset);
    if(x.lsapp){ const A = Object.assign({}, store.get('lhq_settle', {}) || {}); if(A[x.lsapp]) A[x.lsapp] = Object.assign({}, A[x.lsapp], {applied: Date.now()}); store.set('lhq_settle', A); toast('Marked applied'); return re(); }
    if(x.tmt) return openTutor(x.tmt);
    if(x.lsw){ const R = L().rules(SET()); saveSet(Object.assign(readForm(), {[x.lsw]: !R[x.lsw]})); return re(); }
    if(t.id === 'lsSave'){ saveSet(readForm()); toast('Saved'); return re(); } });
  document.addEventListener('change', ev => { const id = ev.target.id; if(id === 'tmP'){ TM.per = ev.target.value; re(); } if(id === 'tmA' || id === 'tmB'){ TM.a = (document.getElementById('tmA') || {}).value; TM.b = (document.getElementById('tmB') || {}).value; re(); }
    if(id === 'lsFt' || id === 'lsPt'){ saveSet(readForm()); re(); } });
  return {on, card, owedPage, sum, moneyPage, settingsPage, openSettle};
})();

/* LHQ Hub › spaced repetition trackers to print (Mockup 36, approved 5 Dec 2026). Shared by the server and the pages.
   A tracker: topics with a Learning Day each, then reviews 1, 3, 7, 14 and 30 days later. New topics are placed "every N days"
   but never so that a day carries more than `cap` reviews (counting busy days the student already has), never on a day off,
   and as soon as possible (start sooner helps recall). Marathon: the Learning Day is the session; topics past the limit start
   on the next free days, within `startBy` days.
   Late reviews: 1–2 days late keep the later dates; 3 days or more, the later reviews are counted again from the day it was done. */
(function(G){
  const REV = [0, 1, 3, 7, 14, 30], LBL = ['Learning Day', '+1', '+3', '+7', '+14', '+30'];
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const parse = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d, 12); };
  const add = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
  const gap = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
  const dow = s => parse(s).getDay();
  /* topics: [{t, earliest (YYYY-MM-DD)}]; opt: {gap, cap, off: [0-6], busy: {date: n}, startBy, from} → [{t, d}] */
  function place(topics, opt){ opt = opt || {}; const cap = Math.max(1, +opt.cap || 3), off = opt.off || [], c = Object.assign({}, opt.busy || {}), out = []; let next = opt.from || null;
    topics.forEach(x => { let d0 = x.earliest || next || opt.from; if(next && !x.earliest && d0 < next) d0 = next;
      let d = d0, best = null;
      for(let k = 0; k < 90; k++, d = add(d, 1)){ if(off.includes(dow(d)) && !x.earliest) continue; if(REV.every(r => (c[add(d, r)] || 0) < cap)){ best = d; break; } if(x.earliest && opt.startBy != null && k >= opt.startBy) break; }
      if(!best) best = d0;   // nothing fits inside the window: keep the session day and let the day go over (shown as a warning)
      REV.forEach(r => { const k2 = add(best, r); c[k2] = (c[k2] || 0) + 1; });
      out.push({t: x.t, d: best, s: x.earliest || null});
      if(!x.earliest) next = add(best, Math.max(1, +opt.gap || 1)); });
    const vals = Object.values(c); return {out, load: c, max: vals.length ? Math.max(...vals) : 0, end: Object.keys(c).sort().pop() || ''}; }
  /* Marathon and other fixed sessions: every topic starts as soon after its session as it can (start sooner helps recall),
     no day over the limit, none later than startBy days. A small search finds the arrangement with the least total waiting. */
  function placeSoon(topics, opt){ opt = opt || {}; const c0 = Math.max(1, +opt.cap || 4); for(let k = 0; k < 4; k++){ const r = soon1(topics, Object.assign({}, opt, {cap: c0 + k})); if(r){ r.over = k > 0; r.cap = c0 + k; return r; } } return place(topics, opt); }
  function soon1(topics, opt){ const cap = opt.cap, by = opt.startBy == null ? 4 : +opt.startBy, base = Object.assign({}, opt.busy || {});
    const L = topics.map((x, i) => ({x, i})).sort((a, b) => a.x.earliest.localeCompare(b.x.earliest)), n = L.length, cur = new Array(n), c = Object.assign({}, base);
    let best = null, bestCost = Infinity, nodes = 0;
    const go = (k, cost) => { if(cost >= bestCost || nodes++ > 200000) return; if(k === n){ bestCost = cost; best = cur.slice(); return; }
      const e = L[k].x.earliest; for(let j = 0; j <= by; j++){ const d = add(e, j), R = REV.map(r => add(d, r)); if(R.every(z => (c[z] || 0) < cap)){ R.forEach(z => c[z] = (c[z] || 0) + 1); cur[k] = d; go(k + 1, cost + j); R.forEach(z => c[z]--); } } };
    go(0, 0);
    if(!best) return null;
    const out = new Array(n); L.forEach((o, k) => { out[o.i] = {t: o.x.t, d: best[k], s: o.x.earliest}; });
    const ld = Object.assign({}, base); out.forEach(o => REV.forEach(r => { const z = add(o.d, r); ld[z] = (ld[z] || 0) + 1; }));
    const vals = Object.values(ld); return {out, load: ld, max: vals.length ? Math.max(...vals) : 0, end: Object.keys(ld).sort().pop() || ''}; }
  const dates = d => REV.map(r => add(d, r));
  /* a topic's review dates given what was done: done = {n: {on}}; a review done 3+ days late resets the ones after it */
  function topicDates(start, done, late){ late = late == null ? 3 : +late; const D = dates(start);
    for(let n = 0; n < REV.length; n++){ const x = (done || {})[n]; if(x && x.on && gap(D[n], x.on) >= late) for(let m = n + 1; m < REV.length; m++) D[m] = add(x.on, REV[m] - REV[n]); }
    return D; }
  /* the load for a whole tracker (or several) after marks: {date: n} of reviews still to do */
  function loadOf(trackers, today){ const c = {}; (trackers || []).forEach(T => (T.topics || []).forEach(x => { const D = topicDates(x.d, x.done, T.late); D.forEach((d, n) => { if(!(x.done || {})[n] && d >= today) c[d] = (c[d] || 0) + 1; }); })); return c; }
  /* reprint from today: reviews not done whose date has passed are moved to today onwards, at most cap a day; topics not yet
     started move too. Returns the new topic list (each with d and, where needed, moved reviews in x.mv {n: date}). */
  function reprint(T, today){ const cap = +T.cap || 3, late = T.late == null ? 3 : +T.late, c = {}, L = JSON.parse(JSON.stringify(T.topics || [])), changes = [];
    const fits = d => REV.every(r => (c[add(d, r)] || 0) < cap);
    const take = d => { let x = d < today ? today : d; for(let k = 0; k < 60 && (c[x] || 0) >= cap; k++) x = add(x, 1); c[x] = (c[x] || 0) + 1; return x; };
    L.forEach(x => { x.mv = {};
      if(!(x.done || {})[0] && x.d < today){ let d = today; for(let k = 0; k < 60 && !fits(d); k++) d = add(d, 1); REV.forEach(r => { const k2 = add(d, r); c[k2] = (c[k2] || 0) + 1; }); changes.push({t: x.t, n: 0, from: x.d, to: d}); x.d = d; x.done = {}; return; }
      const D = topicDates(x.d, x.done, late);
      for(let n = 0; n < REV.length; n++){ if((x.done || {})[n]) continue; const nd = take(D[n]);
        if(nd !== D[n]){ changes.push({t: x.t, n, from: D[n], to: nd}); x.mv[n] = nd; if(gap(D[n], nd) >= late) for(let m = n + 1; m < REV.length; m++) D[m] = add(nd, REV[m] - REV[n]); } } });
    return {topics: L, changes}; }
  const dueDates = x => { const D = topicDates(x.d, x.done); Object.entries(x.mv || {}).forEach(([n, d]) => { D[+n] = d; }); return D; };

  /* ---------- the printed pack (A4 landscape), as one HTML page ---------- */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const fd = s => parse(s).toLocaleDateString('en-GB', {day: 'numeric', month: 'short'}), fw = s => parse(s).toLocaleDateString('en-GB', {weekday: 'short', day: 'numeric', month: 'short'});
  function packHTML(T, o){ o = o || {}; const parts = o.parts || ['sug', 'man', 'day'].concat(T.self ? ['rec'] : []), cap = +T.cap || 3, today = o.today || iso(new Date());
    const head = t => `<div class="ph"><div><span class="lg">LHQ<i>.</i></span><h2>${t}</h2><div class="mt">${esc(T.st)}${T.sub ? ' · ' + esc(T.sub) : ''}${T.tutor ? ' · ' + (T.src === 'marathon' ? '' : 'tutor ') + esc(T.tutor) : ''} · at most ${cap} a day</div></div><div class="mt">Name ____________________ · printed ${fd(today)}</div></div>`;
    const first = (T.topics || []).map(x => x.d).sort()[0] || today;
    const cal = () => { const s0 = parse(first); s0.setDate(s0.getDate() - ((s0.getDay() + 6) % 7)); let h = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<div class="h">${d}</div>`).join(''); for(let i = 0; i < 42; i++){ const d = new Date(s0); d.setDate(d.getDate() + i); h += `<div class="${d.getDate() === 1 || i === 0 ? 'm' : ''}">${d.getDate() === 1 || i === 0 ? fd(iso(d)) : d.getDate()}</div>`; } return `<div class="cal">${h}</div>`; };
    const rules = man => `<div class="rules"><div class="rl"><b>How it works.</b> On each date: ARS first, then the SRA.${T.self ? ' Mark it with the model answers and write the marks on your record sheet.' : ' Hand it to your tutor at the next session.'}<br>
      <b>Starting late?</b> Read the ${T.src === 'marathon' ? "pamphlet's summary page" : 'guide'} first. Start by the red date.<br><b>Missed a day?</b> 1–2 days late: keep the other dates. 3 days or more: count again from the day you did it${man ? '' : ', and use your manual tracker from then on'}.<br>
      <b>Count</b> 1, 3, 7, 14 and 30 days from your start. No more than ${cap} a day: move one to tomorrow.${T.acct ? '<br><b>Changed a date?</b> Change it in the app too.' : ''}</div><div>${cal()}</div></div>`;
    const P = [];
    if(parts.includes('sug')) P.push(head(T.src === 'marathon' ? 'Marathon · spaced repetition tracker' : 'Spaced repetition tracker') + `<table><tr><th>Topic</th>${LBL.map(l => `<th>${l}</th>`).join('')}<th>Start by</th></tr>${(T.topics || []).map(x => { const D = dueDates(x); return `<tr><td class="tn">${esc(x.t)}${x.s && x.s !== x.d ? `<small>session ${fd(x.s)}</small>` : ''}${x.pg ? `<small>${esc(x.pg)}</small>` : ''}</td>${D.map(d => `<td><span class="d">${fd(d)}</span>${o.mb ? '<span class="bx"><span>tutor</span><span>me</span></span>' : ''}</td>`).join('')}<td class="sb">${fd(add(x.s || x.d, T.startBy != null ? +T.startBy : 4))}</td></tr>`; }).join('')}</table>` + rules(false));
    if(parts.includes('man')) P.push(head('My tracker') + `<table><tr><th>Topic</th>${LBL.map(l => `<th>${l}</th>`).join('')}</tr>${(T.topics || []).map(x => ({t: x.t})).concat([{t: ''}, {t: ''}]).map(x => `<tr><td class="tn">${esc(x.t)}</td>${REV.map((r, i) => `<td><span class="d">${i ? '' : 'start'}</span></td>`).join('')}</tr>`).join('')}</table>` + rules(true));
    if(parts.includes('day')){ const by = {}; (T.topics || []).forEach(x => dueDates(x).forEach((d, n) => { (by[d] = by[d] || []).push((n ? 'Review ' + n : 'Learning Day') + ' · ' + x.t); }));
      P.push(head('Day by day') + `<div class="dl">${Object.keys(by).sort().map(d => `<div><b>${fw(d)}</b>${by[d].map(t => `<span><i></i>${esc(t)}</span>`).join('')}</div>`).join('')}</div>`); }
    if(parts.includes('rec')) P.push(head('My marks · ARS and SRA') + `<table><tr><th>Topic</th>${LBL.map(l => `<th>${l}</th>`).join('')}</tr>${(T.topics || []).map(x => `<tr><td class="tn">${esc(x.t)}</td>${REV.map(() => `<td><span class="bx" style="padding-top:8px"><span>ARS __/__</span><span>SRA __/__</span></span></td>`).join('')}</tr>`).join('')}</table><div class="rl" style="margin-top:10px"><b>Marked by you</b> with the model answers.${T.acct ? ' Record it in the app the same day if you can. It\'s optional and never counts as a result.' : ''}</div>`);
    return `<!doctype html><html><head><meta charset="utf-8"><title>LHQ tracker · ${esc(T.st)}</title><style>
      @page{size:A4 landscape;margin:12mm}body{font:12px/1.4 Manrope,Arial,sans-serif;color:#14213d;margin:0}.pg{page-break-after:always;padding:4px}.pg:last-child{page-break-after:auto}
      .ph{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #073763;padding-bottom:6px;margin-bottom:8px;gap:10px}.lg{font-weight:900;font-size:20px;color:#073763}.lg i{color:#f4b223;font-style:normal}h2{margin:0;font-size:15px;color:#073763}.mt{color:#6b7585;font-size:11px}
      table{width:100%;border-collapse:collapse}th{background:#073763;color:#fff;font-size:10.5px;padding:5px;text-align:left;-webkit-print-color-adjust:exact;print-color-adjust:exact}td{border:1px solid #c9ced8;padding:0;height:36px;vertical-align:top}
      td .d{display:block;font-size:10.5px;color:#8a93a3;padding:3px 5px 0}td .bx{display:flex;gap:3px;padding:2px 5px}td .bx span{font-size:9px;color:#9aa3b2;border-top:1px dotted #c9ced8;flex:1}td.tn{padding:4px 6px;font-weight:700;width:150px}td.tn small{display:block;font-weight:400;color:#6b7585;font-size:10px}td.sb{width:64px;padding:4px;font-size:10.5px;color:#a1261b;font-weight:700}
      .rules{display:grid;grid-template-columns:1.25fr 1fr;gap:14px;margin-top:10px}.rl{font-size:11px;line-height:1.5}.rl b{color:#073763}.cal{display:grid;grid-template-columns:repeat(7,1fr);gap:2px;font-size:9.5px}.cal div{border:1px solid #e1e4ea;padding:1px 3px;min-height:15px}.cal .h{background:#f2f4f7;font-weight:800;text-align:center;border:0}.cal .m{color:#073763;font-weight:800}
      .dl{columns:3;column-gap:16px}.dl div{break-inside:avoid;border-bottom:1px solid #e1e4ea;padding:4px 0}.dl b{color:#073763;font-size:11px}.dl span{display:block;font-size:10.5px}.dl i{display:inline-block;width:10px;height:10px;border:1.5px solid #6b7585;border-radius:3px;margin-right:5px;vertical-align:-2px}
    </style></head><body>${P.map(p => `<div class="pg">${p}</div>`).join('')}${o.print === false ? '' : '<script>setTimeout(function(){print()},400)<\/script>'}</body></html>`; }
  G.TRK = {REV, LBL, add, gap, iso, place, placeSoon, dates, topicDates, dueDates, loadOf, reprint, packHTML, fd, fw};
})(typeof window !== 'undefined' ? window : globalThis);

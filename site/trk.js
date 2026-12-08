/* LHQ Hub › spaced repetition trackers to print (Mockups 36–36d, Dec 2026). Shared by the server and the pages.
   A tracker: topics with a Learning Day each (Review 1), then reviews at the tracker's spacing: by default 1, 3, 7, 14, 30 and
   60 days later (Reviews 2–7). The spacing is set at four levels (LHQ default, programme, student, tracker) and kept on each
   tracker as T.rev; trackers made before 8 Dec have no T.rev and keep the old 1, 3, 7, 14, 30. New topics are placed "every N days"
   but never so that a day carries more than `cap` reviews (counting busy days the student already has), never on a day off,
   and as soon as possible (start sooner helps recall). Marathon: the Learning Day is the session; topics past the limit start
   on the next free days, within `startBy` days.
   Late reviews: 1–2 days late keep the later dates; 3 days or more, the later reviews are counted again from the day it was done. */
(function(G){
  const DEF = [0, 1, 3, 7, 14, 30, 60], OLD = [0, 1, 3, 7, 14, 30];
  const okRev = r => Array.isArray(r) && r.length >= 2 && r.length <= 10 && r[0] === 0 && r.every((x, i) => Number.isInteger(x) && x >= 0 && x <= 365 && (!i || x > r[i - 1]));
  const revOf = T => okRev(T && T.rev) ? T.rev : (T && T.id && !T.rev ? OLD : DEF);   // a saved tracker without a spacing is from before 8 Dec
  const lbl = R => R.map((r, i) => i ? '+' + r : 'Learning Day');
  let REV = DEF, LBL = lbl(DEF);
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const parse = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d, 12); };
  const add = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
  const gap = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
  const dow = s => parse(s).getDay();
  /* topics: [{t, earliest (YYYY-MM-DD)}]; opt: {gap, cap, off: [0-6], busy: {date: n}, startBy, from} → [{t, d}] */
  function place(topics, opt){ opt = opt || {}; const REV = okRev(opt.rev) ? opt.rev : DEF, cap = Math.max(1, +opt.cap || 3), off = opt.off || [], c = Object.assign({}, opt.busy || {}), out = []; let next = opt.from || null;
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
  function soon1(topics, opt){ const REV = okRev(opt.rev) ? opt.rev : DEF, cap = opt.cap, by = opt.startBy == null ? 4 : +opt.startBy, base = Object.assign({}, opt.busy || {});
    const L = topics.map((x, i) => ({x, i})).sort((a, b) => a.x.earliest.localeCompare(b.x.earliest)), n = L.length, cur = new Array(n), c = Object.assign({}, base);
    let best = null, bestCost = Infinity, nodes = 0;
    const go = (k, cost) => { if(cost >= bestCost || nodes++ > 200000) return; if(k === n){ bestCost = cost; best = cur.slice(); return; }
      const e = L[k].x.earliest; for(let j = 0; j <= by; j++){ const d = add(e, j), R = REV.map(r => add(d, r)); if(R.every(z => (c[z] || 0) < cap)){ R.forEach(z => c[z] = (c[z] || 0) + 1); cur[k] = d; go(k + 1, cost + j); R.forEach(z => c[z]--); } } };
    go(0, 0);
    if(!best) return null;
    const out = new Array(n); L.forEach((o, k) => { out[o.i] = {t: o.x.t, d: best[k], s: o.x.earliest}; });
    const ld = Object.assign({}, base); out.forEach(o => REV.forEach(r => { const z = add(o.d, r); ld[z] = (ld[z] || 0) + 1; }));
    const vals = Object.values(ld); return {out, load: ld, max: vals.length ? Math.max(...vals) : 0, end: Object.keys(ld).sort().pop() || ''}; }
  const dates = (d, R) => (okRev(R) ? R : DEF).map(r => add(d, r));
  /* a topic's review dates given what was done: done = {n: {on}}; a review done 3+ days late resets the ones after it */
  function topicDates(start, done, late, R){ late = late == null ? 3 : +late; const REV = okRev(R) ? R : DEF, D = dates(start, REV);
    for(let n = 0; n < REV.length; n++){ const x = (done || {})[n]; if(x && x.on && gap(D[n], x.on) >= late) for(let m = n + 1; m < REV.length; m++) D[m] = add(x.on, REV[m] - REV[n]); }
    return D; }
  /* the load for a whole tracker (or several) after marks: {date: n} of reviews still to do */
  function loadOf(trackers, today){ const c = {}; (trackers || []).forEach(T => (T.topics || []).forEach(x => { const D = topicDates(x.d, x.done, T.late, revOf(T)); D.forEach((d, n) => { if(!(x.done || {})[n] && d >= today) c[d] = (c[d] || 0) + 1; }); })); return c; }
  /* reprint from today: reviews not done whose date has passed are moved to today onwards, at most cap a day; topics not yet
     started move too. Returns the new topic list (each with d and, where needed, moved reviews in x.mv {n: date}). */
  function reprint(T, today){ const REV = revOf(T), cap = +T.cap || 3, late = T.late == null ? 3 : +T.late, c = {}, L = JSON.parse(JSON.stringify(T.topics || [])), changes = [];
    const fits = d => REV.every(r => (c[add(d, r)] || 0) < cap);
    const take = d => { let x = d < today ? today : d; for(let k = 0; k < 60 && (c[x] || 0) >= cap; k++) x = add(x, 1); c[x] = (c[x] || 0) + 1; return x; };
    L.forEach(x => { x.mv = {};
      if(!(x.done || {})[0] && x.d < today){ let d = today; for(let k = 0; k < 60 && !fits(d); k++) d = add(d, 1); REV.forEach(r => { const k2 = add(d, r); c[k2] = (c[k2] || 0) + 1; }); changes.push({t: x.t, n: 0, from: x.d, to: d}); x.d = d; x.done = {}; return; }
      const D = topicDates(x.d, x.done, late, REV);
      for(let n = 0; n < REV.length; n++){ if((x.done || {})[n]) continue; const nd = take(D[n]);
        if(nd !== D[n]){ changes.push({t: x.t, n, from: D[n], to: nd}); x.mv[n] = nd; if(gap(D[n], nd) >= late) for(let m = n + 1; m < REV.length; m++) D[m] = add(nd, REV[m] - REV[n]); } } });
    return {topics: L, changes}; }
  const dueDates = (x, T) => { const D = topicDates(x.d, x.done, T && T.late, T ? revOf(T) : DEF); Object.entries(x.mv || {}).forEach(([n, d]) => { if(+n < D.length) D[+n] = d; }); return D; };
  /* Auto daily limit: the smallest limit that finishes within a week of the fastest; the others as alternatives */
  function autoCap(topics, opt){ const o = [2, 3, 4, 5, 6].map(cap => { const P = (opt.fixed ? placeSoon : place)(topics, Object.assign({}, opt, {cap})); return {cap, end: P.end, last: P.out.map(x => x.d).sort().pop() || '', max: P.max, over: !!P.over}; });
    const fast = o[o.length - 1].last, pick = (o.find(x => !x.over && gap(fast, x.last) <= 7) || o[o.length - 1]).cap; return {pick, options: o}; }   // last = the last topic's Learning Day

  /* ---------- the printed pack (Mockup 36d): Xamable's black-and-white look, A4 portrait unless the columns don't fit ----------
     pages: the tracker (tick boxes, a Learning Day column, "Start by (latest)" only on Marathon packs), the score sheet (same
     dates, ARS and SRA written separately), the manual tracker and day by day. The calendar follows the topics and moves to the
     next page whole when they fill the first. */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const fd = s => parse(s).toLocaleDateString('en-GB', {day: 'numeric', month: 'short'}), fw = s => parse(s).toLocaleDateString('en-GB', {weekday: 'short', day: 'numeric', month: 'short'});
  function packHTML(T, o){ o = o || {}; const R = revOf(T), parts = o.parts || ['sug', 'rec', 'man', 'day'], cap = +T.cap || 3, today = o.today || iso(new Date()), mara = T.src === 'marathon';
    const cols = R.map((r, i) => `<th>Review ${i + 1}<small>${i ? '+' + r + ' day' + (r === 1 ? '' : 's') : 'Learning Day'}</small></th>`).join('');
    const land = R.length > 7, logo = o.logo ? `<img class="xa" src="${esc(o.logo)}" alt="Xamable">` : '<span class="xw">Xa</span>';
    const head = t => `<div class="ph"><div class="phl">${logo}<div><h2>${t}</h2><div class="mt">${esc(T.sub || '')}${T.sub ? ' · ' : ''}at most ${cap} a day · ${R.slice(1).join(', ')} days</div></div></div><div class="mt r">Prepared by ${esc(o.by || 'LHQ')} for <b>${esc(T.st)}</b>${T.tutor ? '<br>' + (mara ? '' : 'tutor ') + esc(T.tutor) : ''} · printed ${fd(today)}</div></div>`;
    const first = (T.topics || []).map(x => x.d).sort()[0] || today;
    const cal = () => { const s0 = parse(first); s0.setDate(s0.getDate() - ((s0.getDay() + 6) % 7)); let h = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<div class="h">${d}</div>`).join(''); for(let i = 0; i < 70; i++){ const d = new Date(s0); d.setDate(d.getDate() + i); h += `<div class="${d.getDate() === 1 || i === 0 ? 'm' : ''}">${d.getDate() === 1 || i === 0 ? fd(iso(d)) : d.getDate()}</div>`; } return `<div class="calb"><div class="ct">Calendar · count your dates here</div><div class="cal">${h}</div></div>`; };
    const rules = man => `<div class="rl"><b>On each date:</b> the Active Recall Sheet (ARS) first, from memory, then that review's Spaced Repetition Assessment (SRA). Tick the box when it's done.
      ${T.self ? 'Mark both with the model answers and write the marks on the score sheet.' : 'Hand both in the next day; your tutor marks them.'}
      <b>Missed a day?</b> 1–2 days late: keep the other dates. 3 days or more: count again from the day you did it${man ? '' : ', on the manual tracker'}. <b>No more than ${cap} a day.</b>${T.acct ? ' <b>Changed a date?</b> Change it in the app too.' : ''}</div>`;
    const P = [];
    if(parts.includes('sug')) P.push(head(mara ? 'Marathon tracker' : 'Spaced repetition tracker') + `<table><tr><th class="tn">Topic</th>${cols}${mara ? '<th>Start by<small>(latest)</small></th>' : ''}</tr>${(T.topics || []).map(x => { const D = dueDates(x, T); return `<tr><td class="tn">${esc(x.t)}${x.s && x.s !== x.d ? `<small>session ${fd(x.s)}</small>` : ''}${x.pg ? `<small>${esc(x.pg)}</small>` : ''}</td>${D.map(d => `<td><span class="tk"></span><span class="d">${fd(d)}</span></td>`).join('')}${mara ? `<td class="sb">${fd(add(x.s || x.d, +T.startBy || 4))}</td>` : ''}</tr>`; }).join('')}</table>` + rules(false) + cal());
    if(parts.includes('rec')) P.push(head('Score sheet') + `<table class="sc"><tr><th class="tn">Topic</th>${cols}</tr>${(T.topics || []).map(x => { const D = dueDates(x, T); return `<tr><td class="tn">${esc(x.t)}</td>${D.map((d, n) => `<td><span class="d">${fd(d)}</span><span class="w"><i>ARS</i><u></u>/<u class="o"></u></span><span class="w"><i>SRA ${n + 1}</i><u></u>/<u class="o"></u></span></td>`).join('')}</tr>`; }).join('')}</table><div class="rl" style="margin-top:8px">Same dates as the tracker. ARS and SRA are scored separately and never added together.${T.self ? ' Marked by you with the model answers.' : ' Your tutor writes the marks.'}</div>`);
    if(parts.includes('man')) P.push(head('My tracker · fill in yourself') + `<table><tr><th class="tn">Topic</th>${cols}</tr>${(T.topics || []).map(x => ({t: x.t})).concat([{t: ''}, {t: ''}, {t: ''}]).map(x => `<tr><td class="tn">${esc(x.t)}</td>${R.map(() => `<td><span class="tk"></span><span class="d"></span></td>`).join('')}</tr>`).join('')}</table>` + rules(true) + cal());
    if(parts.includes('day')){ const by = {}; (T.topics || []).forEach(x => dueDates(x, T).forEach((d, n) => { (by[d] = by[d] || []).push('Review ' + (n + 1) + (n ? '' : ' · Learning Day') + ' · ' + x.t); }));
      P.push(head('Day by day') + `<div class="dl">${Object.keys(by).sort().map(d => `<div><b>${fw(d)}</b>${by[d].map(t => `<span><i></i>${esc(t)}</span>`).join('')}</div>`).join('')}</div>`); }
    return `<!doctype html><html><head><meta charset="utf-8"><title>Tracker · ${esc(T.st)}</title><style>
      @page{size:A4 ${land ? 'landscape' : 'portrait'};margin:11mm}body{font:11px/1.35 Calibri,Carlito,'Segoe UI',Arial,sans-serif;color:#111;margin:0}.pg{page-break-after:always}.pg:last-child{page-break-after:auto}
      .ph{display:flex;justify-content:space-between;align-items:center;border-bottom:1.5px solid #111;padding-bottom:6px;margin-bottom:8px;gap:10px}.phl{display:flex;align-items:center;gap:10px}.xa{height:30px;width:auto}.xw{font:900 24px/1 Arial,sans-serif;letter-spacing:-.04em}
      h2{margin:0;font-size:14px}.mt{color:#555;font-size:10px}.mt.r{text-align:right;line-height:1.45}.mt b{color:#111}
      table{width:100%;border-collapse:collapse;table-layout:fixed}th{font-size:9.5px;text-align:left;padding:3px 4px;border-bottom:1.5px solid #111;vertical-align:bottom}th small{display:block;font-weight:400;color:#555}
      th.tn,td.tn{width:${land ? 120 : 105}px}td{border:1px solid #bbb;padding:3px 4px;height:30px;vertical-align:top}td.tn{font-weight:700;font-size:10.5px}td.tn small{display:block;font-weight:400;color:#555;font-size:9px}
      td .tk{display:inline-block;width:11px;height:11px;border:1.3px solid #111;border-radius:2px;vertical-align:-2px;margin-right:4px}td .d{font-size:9.5px;color:#333}td.sb{font-weight:700;font-size:10px}
      table.sc td{height:52px}.w{display:flex;align-items:flex-end;gap:2px;margin-top:4px;font-size:8.5px;color:#555}.w i{font-style:normal;width:${land ? 30 : 26}px}.w u{flex:1;border-bottom:1px solid #777;height:14px;text-decoration:none}.w u.o{flex:.7}
      .rl{font-size:10px;line-height:1.45;margin-top:8px}.calb{break-inside:avoid;page-break-inside:avoid;margin-top:10px}.ct{font-size:9.5px;font-weight:700;margin-bottom:3px}.cal{display:grid;grid-template-columns:repeat(7,1fr);gap:2px;font-size:9px}.cal div{border:1px solid #ddd;padding:1px 3px;min-height:14px}.cal .h{font-weight:800;text-align:center;border:0;border-bottom:1px solid #111}.cal .m{font-weight:800}
      .dl{columns:${land ? 3 : 2};column-gap:16px}.dl div{break-inside:avoid;border-bottom:1px solid #ddd;padding:4px 0}.dl b{font-size:10.5px}.dl span{display:block;font-size:10px}.dl i{display:inline-block;width:10px;height:10px;border:1.3px solid #111;border-radius:2px;margin-right:5px;vertical-align:-2px}
    </style></head><body>${P.map(p => `<div class="pg">${p}</div>`).join('')}${o.print === false ? '' : '<script>setTimeout(function(){print()},500)<\/script>'}</body></html>`; }
  G.TRK = {DEF, OLD, okRev, revOf, lbl, get REV(){ return REV; }, get LBL(){ return LBL; }, add, gap, iso, place, placeSoon, dates, topicDates, dueDates, loadOf, reprint, autoCap, packHTML, fd, fw};
})(typeof window !== 'undefined' ? window : globalThis);

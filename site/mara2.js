/* LHQ Hub › Marathon, more than learning (Mockups 32, 32b, 32d, approved 5 Dec 2026).
   Shared rules (browser and server, window.MARAK): report questions, KPIs, the run scorecard, review status.
   Pages (browser, window.MARA2): topic library, tutor's sessions (log, day report, propose changes), the family's My Marathon
   (day report and confirmation, reviews with ARS and SRA, swap, replies to changes), the Coordinator's Changes, Marathon KPIs,
   the run scorecard, Settings › Marathon (every list editable) and a tutor's programmes (People & access).
   Stores: lhq_mlog {logs: {sid: {att: {bookingId: here|late|absent}, cov, miss: [], t1, t2, by, at}}, treps: {"tutor|date": {ans, flags, at}},
     sreps: {"student|date": {conf: {sid: yes|no}, ans: {sid: {q: v}}, day: {q: v}, at}}, revs: {"student|sid": {n: {ars, arsOf, sra, sraOf, gaps, at}}}}
   lhq_mchg {id: {id, run, kind: move|swap|topic|cancel, from, to, toS, topic, why, d, by, st: prop|back|conf|sent|moved|kept|wd, rep: {bookingId: ok|no|keep|"take:<sid>"}, clash: [bookingId], at, …}} */
(function(G){
  const nk = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  /* report questions (Settings › Marathon). per: ses (each session) or day (once). type: yn | choice | scale | text | many. kpi: which KPI it feeds */
  const QT = [
    {id: 'pace', q: 'Pace for the group', type: 'choice', opts: ['Too slow', 'Right', 'Too fast'], per: 'day', on: true},
    {id: 'chal', q: 'Challenges', type: 'many', opts: ['Late students', 'Materials', 'Room', 'Power', 'Online sound or video', 'None'], per: 'day', on: true},
    {id: 'next', q: 'A change for the next run', type: 'text', per: 'day', on: true},
    {id: 'note', q: 'Anything else', type: 'text', per: 'day', on: true}];
  /* D4 (Mockup 53): students rate each session, with an optional comment; the rest are off (switch back on in Settings › Marathon) */
  const QS = [
    {id: 'rate', q: 'Rate it', type: 'scale', per: 'ses', on: true, kpi: 'rat'},
    {id: 'com', q: 'A comment for LHQ (optional)', type: 'text', per: 'ses', on: true},
    {id: 'und', q: 'I understood', type: 'choice', opts: ['All', 'Most', 'Some', 'Little'], per: 'ses', on: false, kpi: 'und'},
    {id: 'prep', q: 'The tutor was prepared', type: 'yn', per: 'ses', on: false, kpi: 'pre'},
    {id: 'pace', q: 'Pace', type: 'choice', opts: ['Too slow', 'Right', 'Too fast'], per: 'ses', on: false},
    {id: 'cov', q: 'Did we cover it all?', type: 'choice', opts: ['Yes', 'Most', 'No'], per: 'ses', on: false},
    {id: 'av', q: 'Sound and video worked', type: 'yn', per: 'ses', on: false, online: true},
    {id: 'imp', q: 'One thing to improve', type: 'text', per: 'day', on: false},
    {id: 'again', q: 'Would you book again?', type: 'choice', opts: ['Yes', 'Maybe', 'No'], per: 'day', on: false}];
  const ATT = ['Here', 'Late', 'Absent'];
  const KP = [
    {id: 'ont', n: 'On time', d: 'sessions started within 5 minutes', on: true, t: 90},
    {id: 'lg', n: 'Logged the same day', d: 'attendance and coverage', on: true, t: 95},
    {id: 'cov', n: 'Covered as planned', d: 'all objectives reached', on: true, t: 80},
    {id: 'rep', n: 'Day reports sent', on: true, t: 100},
    {id: 'rat', n: 'Student rating', d: 'shows after 10 reports', on: true, t: 4},
    {id: 'und', n: 'Understood all or most', on: false, t: 75},
    {id: 'pre', n: 'Prepared', on: false, t: 90},
    {id: 'obs', n: 'Observation', on: true, t: 3.5},
    {id: 'conf', n: 'Confirmed by students', d: 'shown, not scored', on: true, info: true},
    {id: 'reb', n: 'Rebooked within 2 runs', d: 'shown, not scored', on: true, info: true}];
  const SC = [{id: 'head', n: 'Headline figures', on: true}, {id: 'tutor', n: 'By tutor', on: true}, {id: 'fix', n: 'Topics to fix before the next run', on: true}, {id: 'chal', n: 'Challenges reported', on: true},
    {id: 'next', n: 'Changes tutors suggested', on: true}, {id: 'flag', n: 'Students flagged', on: true}, {id: 'imp', n: 'What students said', on: true}];
  const conf = set => { const m = (set || {}).mara || {}; return {qt: Array.isArray(m.qt) ? m.qt : QT, qs: Array.isArray(m.qs) ? m.qs : QS, att: Array.isArray(m.att) && m.att.length ? m.att : ATT, kp: Array.isArray(m.kp) ? m.kp : KP, sc: Array.isArray(m.sc) ? m.sc : SC, rev: Array.isArray(m.rev) && m.rev.length ? m.rev : null, minR: +m.minR || 10}; };
  const attOn = v => /^(here|late)$/i.test(String(v || ''));
  const pct = (a, b) => b ? Math.round(a / b * 100) : null;
  const ses = (r, M) => M.slots(r).filter(x => x.topic);
  /* a tutor's Marathon figures over the runs given (ctx: {runs, mbk, mlog, kpi, set, docs, t}) */
  function kpi(ctx, tutor, M){ const L = ctx.mlog || {}, logs = L.logs || {}, out = {}, c = conf(ctx.set), mine = [];
    (ctx.runs || []).forEach(r => ses(r, M).forEach(x => { if(nk(x.tutor) === nk(tutor) && x.d <= ctx.t) mine.push(Object.assign({run: r.id, rr: r}, x)); }));
    const P = {}; (ctx.runs || []).forEach(r => Object.assign(P, M.places(r, Object.values(ctx.mbk || {}), ctx.docs || [])));
    const taught = mine.filter(x => ((P[x.id] || {}).paid || []).length), lg = taught.map(x => ({x, l: logs[x.id]})).filter(o => o.l);
    out.n = taught.length;
    out.ont = {v: pct(lg.filter(o => o.l.t1 && M.mins(o.l.t1) <= M.mins(o.x.s) + 5).length, lg.length), k: `${lg.filter(o => o.l.t1 && M.mins(o.l.t1) <= M.mins(o.x.s) + 5).length} of ${lg.length}`};
    out.lg = {v: pct(lg.filter(o => new Date(o.l.at).toISOString().slice(0, 10) <= o.x.d).length, taught.length), k: `${lg.filter(o => new Date(o.l.at).toISOString().slice(0, 10) <= o.x.d).length} of ${taught.length}`};
    out.cov = {v: pct(lg.filter(o => o.l.cov === 'all').length, lg.length), k: `${lg.filter(o => o.l.cov === 'all').length} of ${lg.length}`};
    const days = [...new Set(taught.map(x => x.d))], tr = days.filter(d => (L.treps || {})[nk(tutor) + '|' + d]);
    out.rep = {v: pct(tr.length, days.length), k: `${tr.length} of ${days.length}`};
    const A = []; Object.values(L.sreps || {}).forEach(s => Object.entries(s.ans || {}).forEach(([sid, a]) => { const x = taught.find(y => y.id === sid); if(x) A.push(a); }));
    const qs = c.qs.filter(q => q.on), qOf = k => qs.find(q => q.kpi === k);
    const qr = qOf('rat'), R = qr ? A.map(a => +a[qr.id]).filter(v => v > 0) : [];
    out.rat = {v: R.length >= c.minR ? +(R.reduce((s, v) => s + v, 0) / R.length).toFixed(1) : null, k: R.length ? (R.length >= c.minR ? `${(R.reduce((s, v) => s + v, 0) / R.length).toFixed(1)} / 5` : `${R.length} of ${c.minR} reports`) : '–', n: R.length};
    const qu = qOf('und'), U = qu ? A.map(a => a[qu.id]).filter(Boolean) : []; out.und = {v: pct(U.filter(v => ['All', 'Most'].includes(v) || (qu.opts || []).indexOf(v) < 2).length, U.length), k: U.length ? `${U.length} answers` : '–'};
    const qp = qOf('pre'), Pp = qp ? A.map(a => a[qp.id]).filter(Boolean) : []; out.pre = {v: pct(Pp.filter(v => v === 'Yes').length, Pp.length), k: Pp.length ? `${Pp.length} answers` : '–'};
    const O = Object.values(((ctx.kpi || {}).obs) || {}).filter(o => o && nk(o.tutor) === nk(tutor) && o.prog === 'mara'), os = O.map(o => { const v = Object.values(o.c || {}).filter(n => n > 0); return v.length ? v.reduce((s, n) => s + n, 0) / v.length : null; }).filter(v => v != null);
    out.obs = {v: os.length ? +(os.reduce((s, v) => s + v, 0) / os.length).toFixed(1) : null, k: os.length ? `${os.length} visit${os.length === 1 ? '' : 's'}` : 'none yet'};
    let ca = 0, cn = 0; Object.values(L.sreps || {}).forEach(s => Object.entries(s.conf || {}).forEach(([sid, v]) => { if(taught.some(x => x.id === sid)){ cn++; if(v === 'yes') ca++; } }));
    let att = 0; lg.forEach(o => Object.values(o.l.att || {}).forEach(v => { if(attOn(v)) att++; })); out.conf = {v: pct(ca, att), k: att ? `${ca} of ${att}` : '–'};
    const studs = new Set(); taught.forEach(x => ((P[x.id] || {}).paid || []).forEach(b => studs.add(nk(b.student))));
    const runIx = new Map((ctx.allRuns || ctx.runs || []).slice().sort((a, b) => (a.sats[0] || '').localeCompare(b.sats[0] || '')).map((r, i) => [r.id, i]));
    let reb = 0; studs.forEach(s => { const mineR = new Set(taught.filter(x => ((P[x.id] || {}).paid || []).some(b => nk(b.student) === s)).map(x => runIx.get(x.run))); const lastR = Math.max(...mineR);
      if(Object.values(ctx.mbk || {}).some(b => b && !b.del && nk(b.student) === s && runIx.get(b.run) > lastR && runIx.get(b.run) <= lastR + 2)) reb++; });
    out.reb = {v: pct(reb, studs.size), k: `${reb} of ${studs.size}`};
    /* the Marathon score out of 5: the scored KPIs that have figures, each against its target */
    const sc = c.kp.filter(k => k.on && !k.info && out[k.id] && out[k.id].v != null).map(k => { const v = out[k.id].v, t = +k.t || 1; return Math.min(1, ['rat', 'obs'].includes(k.id) ? v / t : v / t); });
    out.score = sc.length ? +(sc.reduce((s, v) => s + v, 0) / sc.length * 5).toFixed(1) : null;
    return out; }
  /* one run's scorecard */
  function scorecard(r, ctx, M){ const L = ctx.mlog || {}, logs = L.logs || {}, P = M.places(r, Object.values(ctx.mbk || {}), ctx.docs || []), S = ses(r, M).filter(x => x.d <= ctx.t), c = conf(ctx.set);
    let booked = 0, att = 0; S.forEach(x => { const n = ((P[x.id] || {}).paid || []).length; booked += n; const l = logs[x.id]; if(l) Object.values(l.att || {}).forEach(v => { if(attOn(v)) att++; }); });
    const qr = c.qs.find(q => q.kpi === 'rat' && q.on), qu = c.qs.find(q => q.kpi === 'und' && q.on), qp = c.qs.find(q => q.id === 'pace' && q.on);
    const ans = []; Object.entries(L.sreps || {}).forEach(([k, s]) => Object.entries(s.ans || {}).forEach(([sid, a]) => { const x = S.find(y => y.id === sid); if(x) ans.push({x, a, who: k.split('|')[0]}); }));
    const R = qr ? ans.map(o => +o.a[qr.id]).filter(v => v > 0) : [], avg = R.length ? +(R.reduce((s, v) => s + v, 0) / R.length).toFixed(1) : null;
    const lg = S.filter(x => logs[x.id] && ((P[x.id] || {}).paid || []).length), covAll = lg.filter(x => logs[x.id].cov === 'all').length;
    let ca = 0; Object.values(L.sreps || {}).forEach(s => Object.entries(s.conf || {}).forEach(([sid, v]) => { if(v === 'yes' && S.some(x => x.id === sid)) ca++; }));
    const tut = [...new Set(S.filter(x => ((P[x.id] || {}).paid || []).length).map(x => x.tutor + '|' + x.sub + '|' + x.mode))].filter(k => k.split('|')[0]).map(k => { const [tn, sub, md] = k.split('|'), X = S.filter(x => x.tutor === tn && x.sub === sub && x.mode === md && ((P[x.id] || {}).paid || []).length), A = ans.filter(o => X.includes(o.x)), Rr = qr ? A.map(o => +o.a[qr.id]).filter(v => v > 0) : [], U = qu ? A.map(o => o.a[qu.id]).filter(Boolean) : [];
      const lgx = X.filter(x => logs[x.id]), late = lgx.filter(x => logs[x.id].t1 && M.mins(logs[x.id].t1) > M.mins(x.s) + 5).length, cv = pct(lgx.filter(x => logs[x.id].cov === 'all').length, lgx.length), av = c.qs.find(q => q.id === 'av' && q.on), sv = av ? A.filter(o => o.a[av.id] === 'No').length : 0;
      const rt = Rr.length ? +(Rr.reduce((s, v) => s + v, 0) / Rr.length).toFixed(1) : null, un = pct(U.filter(v => ['All', 'Most'].includes(v)).length, U.length);
      return {tutor: tn, sub, md, rt, un, cv, late, sv, n: X.length, watch: (rt != null && rt < 3.8) || (cv != null && cv < 75) || late >= 2 || sv >= 2}; });
    const fix = [...new Set(S.map(x => x.sub + '|' + x.topic))].map(k => { const [sub, topic] = k.split('|'), X = S.filter(x => x.sub === sub && x.topic === topic), part = X.filter(x => logs[x.id] && logs[x.id].cov && logs[x.id].cov !== 'all').length, A = ans.filter(o => X.includes(o.x)), U = qu ? A.map(o => o.a[qu.id]).filter(Boolean) : [], un = pct(U.filter(v => ['All', 'Most'].includes(v)).length, U.length), fast = qp ? A.filter(o => o.a[qp.id] === 'Too fast').length : 0;
      const sug = Object.entries(L.treps || {}).filter(([kk, t]) => t && X.some(x => nk(x.tutor) === kk.split('|')[0] && x.d === kk.split('|')[1]) && (t.ans || {}).next).map(([kk, t]) => t.ans.next);
      return {sub, topic, part, n: X.length, un, fast, sug, bad: part > 0 || (un != null && un < 70) || fast >= 3}; }).filter(x => x.bad);
    const T = Object.entries(L.treps || {}).filter(([k]) => S.some(x => x.d === k.split('|')[1] && nk(x.tutor) === k.split('|')[0])).map(([k, t]) => Object.assign({tutor: k.split('|')[0], d: k.split('|')[1]}, t));
    const chal = {}; T.forEach(t => [].concat((t.ans || {}).chal || []).forEach(v => { if(v !== 'None') chal[v] = (chal[v] || 0) + 1; }));
    const imp = Object.entries(L.sreps || {}).filter(([k, s]) => S.some(x => x.d === k.split('|').pop())).map(([k, s]) => (s.day || {}).imp).filter(Boolean).concat(ans.map(o => o.a.com ? `${o.x.topic}: ${o.a.com}` : '').filter(Boolean));   // and each session's comment (D4)
    return {booked, att, avg, nR: R.length, covAll: pct(covAll, lg.length), nLg: lg.length, conf: pct(ca, att), tut, fix, chal, next: T.filter(t => (t.ans || {}).next).map(t => ({tutor: t.tutor, d: t.d, v: t.ans.next})), flags: T.flatMap(t => (t.flags || []).map(f => Object.assign({tutor: t.tutor, d: t.d}, f))), imp, students: new Set(S.flatMap(x => ((P[x.id] || {}).paid || []).map(b => nk(b.student)))).size}; }
  G.MARAK = {QT, QS, ATT, KP, SC, conf, kpi, scorecard, attOn, nk};
})(typeof window !== 'undefined' ? window : globalThis);

if(typeof window !== 'undefined') window.MARA2 = (function(){
  const e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const M = () => window.MARA, KK = () => window.MARAK, nk = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const re = () => { if(typeof render === 'function') render(); }, ME = () => HD.me() || {}, SET = () => (typeof settingsKV === 'function' ? settingsKV() : HD.settings) || {};
  const dl = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', {weekday: 'short', day: 'numeric', month: 'short'}), mk = n => 'MWK ' + Math.round(n || 0).toLocaleString('en-US');
  const MDL = {ip: 'In person', on: 'Online'}, mdTag = m => `<span class="tag ${m === 'ip' ? 'am' : 'bl'}" style="font-size:10px;padding:0 6px">${m === 'ip' ? 'IN PERSON' : 'ONLINE'}</span>`;
  const KV = () => store.get('lhq_mara', {}) || {}, RUNS = () => Object.values(KV().runs || {}).filter(r => r && !r.del), BK = () => store.get('lhq_mbk', {}) || {}, LOG = () => store.get('lhq_mlog', {}) || {}, CHG = () => store.get('lhq_mchg', {}) || {};
  const may = () => typeof isDir === 'function' && (isDir() || can('tutors')), mayLib = () => may() || (typeof can === 'function' && can('content'));
  const post = (body) => hub.api('mara', {method: 'POST', body: JSON.stringify(body)});
  const nice = t => HD.ago ? HD.ago(t) : '';

  /* ---------- topic library: parts defined once, used every run (tutors draft, the Content Coordinator approves) ---------- */
  const LS = {sub: '', lv: 'IGCSE'};
  function libPage0(){ if(!mayLib()) return '<p class="empty">Not available.</p>'; const subs = [...new Set(RUNS().flatMap(r => (r.subs || []).map(x => x.sub)).concat(M().SUBS))], sub = LS.sub || subs[0], L = M().libOf(KV(), LS.lv, sub);
    return `<a class="crumb" href="#mara">‹ Marathon</a><div class="ph"><div class="tt"><h1>Marathon topics</h1><p>${e(LS.lv)} ${e(sub)} · defined once, used every run</p></div><div class="acts"><button class="btn n sm" data-lbe="new">+ Add a part</button></div></div>
      <div class="chips">${subs.map(s => `<button type="button" class="chip${s === sub ? ' on' : ''}" data-lbs="${e(s)}">${e(s)}</button>`).join('')}</div>
      <div class="card">${L.map((p, i) => `<button type="button" class="it" data-lbe="${i}"><span class="t"><b>${e(p.name)}${p.title ? ' · ' + e(p.title) : ''}</b><small>${e(p.ch || 'no chapter')} · ${(p.obj || []).length} objective${(p.obj || []).length === 1 ? '' : 's'}${p.pages ? ' · pamphlet p. ' + e(p.pages) : ''}${p.by ? ' · ' + e(p.by.split(' ')[0]) : ''}</small></span><span class="tag ${p.st === 'ok' ? 'ok' : p.st === 'review' ? 'am' : ''}">${p.st === 'ok' ? 'approved' : p.st === 'review' ? 'to review' : 'draft'}</span></button>`).join('') || '<p class="empty">No parts yet. Each session\'s topic name (e.g. "Trigonometry 2") links to a part here.</p>'}</div>
      <p class="note">Tutors draft the parts they teach; the Content Coordinator approves. Until approved, families see the syllabus sub-topics. Parts appear first in the topic list when you set a session's topic.</p>`; }
  function libEdit(i){ const K0 = JSON.parse(JSON.stringify(KV())), key = LS.lv + '|' + nk(LS.sub || M().SUBS[0]), subs = [...new Set(RUNS().flatMap(r => (r.subs || []).map(x => x.sub)).concat(M().SUBS))], sub = LS.sub || subs[0];
    K0.lib = K0.lib || {}; const L = K0.lib[LS.lv + '|' + nk(sub)] = K0.lib[LS.lv + '|' + nk(sub)] || [], p = i === 'new' ? {id: 'lp' + Date.now().toString(36), name: '', title: '', ch: '', syl: [], obj: [], know: '', bring: '', pam: '', pages: '', st: 'draft'} : Object.assign({}, L[+i]);
    const T = (window.TOPICS || {})[LS.lv] || {}, tk = Object.keys(T).find(n => nk(n) === nk(sub)), chs = tk ? (T[tk].topics || []).filter(c => c && c.t) : [], ch = chs.find(c => c.t === p.ch);
    openSheet(`<div class="hx"><h3>${i === 'new' ? 'New part' : e(p.name)}</h3><button class="ib" data-close>✕</button></div>
      <div class="r2"><label class="f"><span>Name (as on the timetable)</span><input class="in" id="lbN" value="${e(p.name)}" placeholder="Trigonometry 2"></label><label class="f"><span>Title</span><input class="in" id="lbT" value="${e(p.title)}" placeholder="Sine and cosine rules"></label></div>
      <label class="f"><span>Chapter</span><select class="in" id="lbC"><option value="">—</option>${chs.map(c => `<option${c.t === p.ch ? ' selected' : ''}>${e(c.t)}</option>`).join('')}</select></label>
      ${ch && (ch.sub || []).length ? `<div class="f"><span>Syllabus sub-topics it covers</span></div><div class="chips">${ch.sub.map(s => { const lab = (s.n ? s.n + ' ' : '') + (s.t || s); return `<button type="button" class="chip${(p.syl || []).includes(lab) ? ' on' : ''}" data-lby="${e(lab)}">${e(lab)}</button>`; }).join('')}</div>` : ''}
      <label class="f"><span>You'll learn to (one per line)</span><textarea class="in" id="lbO" rows="4">${e((p.obj || []).join('\n'))}</textarea></label>
      <div class="r2"><label class="f"><span>Know first</span><input class="in" id="lbK" value="${e(p.know)}"></label><label class="f"><span>Bring</span><input class="in" id="lbB" value="${e(p.bring)}"></label></div>
      <label class="f"><span>Pamphlet pages (reviews use them)</span><input class="in" id="lbP" value="${e(p.pages)}" placeholder="14–19 · answers p. 41"></label>
      <div class="acts" style="margin-top:12px;gap:8px">${i !== 'new' ? '<button class="btn sm" id="lbX">Remove</button>' : ''}<button class="btn" id="lbD">Save as draft</button>${p.st === 'review' && (isDir() || can('content')) ? '<button class="btn" id="lbBk">Send back</button>' : ''}${isDir() || can('content') ? '<button class="btn n" id="lbA">Approve</button>' : '<button class="btn n" id="lbR">Send for review</button>'}</div>`);
    const sh = document.getElementById('sheet'), rd = () => { p.name = sh.querySelector('#lbN').value.trim(); p.title = sh.querySelector('#lbT').value.trim(); p.ch = sh.querySelector('#lbC').value; p.obj = sh.querySelector('#lbO').value.split('\n').map(s => s.trim()).filter(Boolean); p.know = sh.querySelector('#lbK').value.trim(); p.bring = sh.querySelector('#lbB').value.trim(); p.pages = sh.querySelector('#lbP').value.trim(); };
    sh.querySelector('#lbC').onchange = () => { rd(); if(i === 'new'){ L.push(p); i = String(L.length - 1); } else L[+i] = p; store.set('lhq_mara', K0); libEdit(i); };
    sh.querySelectorAll('[data-lby]').forEach(b => b.onclick = () => { const v = b.dataset.lby; p.syl = (p.syl || []).includes(v) ? p.syl.filter(x => x !== v) : (p.syl || []).concat(v); b.classList.toggle('on'); });
    const fin = st => { rd(); if(!p.name) return toast('Name it as it appears on the timetable'); p.st = st; p.by = p.by || ME().name; p.at = Date.now(); if(st === 'ok') p.okBy = ME().name; if(i === 'new') L.push(p); else L[+i] = p; store.set('lhq_mara', K0); closeSheet(); re(); toast(st === 'ok' ? 'Approved' : st === 'review' ? 'Sent for review' : 'Saved'); };
    sh.querySelector('#lbD').onclick = () => fin('draft'); const a = sh.querySelector('#lbA'); if(a) a.onclick = () => fin('ok'); const rv = sh.querySelector('#lbR'); if(rv) rv.onclick = () => fin('review'); const bk = sh.querySelector('#lbBk'); if(bk) bk.onclick = () => fin('draft');
    const x = sh.querySelector('#lbX'); if(x) x.onclick = () => { if(!confirm('Remove this part?')) return; L.splice(+i, 1); store.set('lhq_mara', K0); closeSheet(); re(); }; }

  /* ---------- tutor: my Marathon (log sessions, day report, propose changes) ---------- */
  let TD = null; const load = () => { TD = {loading: 1}; hub.api('mara').then(j => { TD = j; re(); }).catch(err => { TD = {err: err.message}; re(); }); };
  window.addEventListener('hashchange', () => { if(!/^#(me|teach)\/mara/.test(location.hash)) TD = null; });
  function tutorPage0(back){ if(!TD) load(); if(TD.loading) return `<a class="crumb" href="${back}">‹ Back</a><p class="empty">Getting your sessions…</p>`; if(TD.err) return `<p class="empty">${e(TD.err)}</p>`;
    const L = TD.ses || [], t = HD.today(), days = [...new Set(L.map(x => x.d))].sort(), past = days.filter(d => d <= t), due = past.filter(d => !(TD.treps || {})[d]), sugg = TD.sugg || [], P = TD.chg || [];
    const sesRow = x => { const lg = x.log; return `<div class="it" style="flex-wrap:wrap;gap:6px"><span class="t" style="min-width:180px"><b>${x.s} · ${e(x.topic)} ${mdTag(x.mode)}</b><small>${e(x.sub)} · ${x.n} paid${lg ? ` · logged: ${Object.values(lg.att || {}).filter(KK().attOn).length} here · covered ${e(lg.cov || '')}` : ''}${x.chg ? ' · change ' + e({prop: 'proposed', conf: 'confirmed, send it', sent: 'waiting for replies', back: 'sent back'}[x.chg.st] || x.chg.st) : ''}</small></span>
      ${x.d <= t && x.n ? `<button class="btn sm${lg ? '' : ' n'}" data-tlog="${e(x.id)}">${lg ? 'Edit log' : 'Log it'}</button>` : ''}${x.d > t && !x.chg && new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 16) < x.until ? `<button class="btn sm" data-tprop="${e(x.id)}">Propose a change</button>` : ''}${x.link && x.mode === 'on' ? `<a class="btn sm" href="${e(x.link)}" target="_blank" rel="noopener">Join</a>` : ''}</div>`; };
    return `<a class="crumb" href="${back}">‹ Back</a><div class="ph"><div class="tt"><h1>Marathon</h1><p>Sessions you teach · log each one, then one report a day</p></div></div>
      ${sugg.map(s => `<div class="card pad" style="border-color:var(--gold)"><div class="cap">Tidy up ${dl(s.d)}?</div><p class="note" style="margin:0 0 8px">${e(s.sub)} ${MDL[s.mode].toLowerCase()}: ${s.empty.map(x => x.s).join(' and ')} ${s.empty.length === 1 ? 'has' : 'have'} no bookings; ${s.from.s} has ${s.from.n}. Move ${e(s.from.topic)} to ${s.to}?${s.cancel.length ? ` ${s.cancel.map(x => e(x.topic)).join(', ')} (no bookings) would be cancelled.` : ''}</p>
        <div class="acts"><button class="btn sm" data-tsno="${e(s.from.id)}">Not now</button><button class="btn sm n" data-tsgo="${e(s.from.id)}~${e(s.toId)}">Propose this</button></div></div>`).join('')}
      ${due.map(d => `<div class="card pad" style="border-color:var(--gold)"><div class="it" style="padding:0"><span class="t"><b>Your day report · ${dl(d)}</b><small>About 2 minutes · due by 20:00</small></span><button class="btn n sm" data-trep="${d}">Send report</button></div></div>`).join('')}
      ${P.filter(c => c.st === 'conf').map(c => `<div class="card pad" style="border-color:var(--accent)"><div class="cap">Confirmed by ${e((c.confBy || '').split(' ')[0])}</div><p class="note" style="margin:0 0 8px">${e(chgText(c))}</p><button class="btn n sm" data-tsend="${e(c.id)}">Send to students and parents</button></div>`).join('')}
      ${P.filter(c => c.st === 'sent').map(c => repliesCard(c)).join('')}
      ${P.filter(c => c.st === 'back').map(c => `<div class="card pad"><div class="cap">Sent back by ${e((c.confBy || '').split(' ')[0])}</div><p class="note" style="margin:0">${e(chgText(c))}${c.note ? ' · "' + e(c.note) + '"' : ''}</p></div>`).join('')}
      ${(() => { const D = days.filter(d => d >= HD.addDays(t, -14)); if(!D.length) return '<p class="empty">No Marathon sessions coming up.</p>'; const cur = D.includes(TDAY) ? TDAY : (D.find(d => d >= t) || D[D.length - 1]);
        const pick = D.length > 4 ? `<select class="in" data-tday style="width:auto;margin-bottom:10px">${D.map(d => `<option value="${d}"${d === cur ? ' selected' : ''}>${dl(d)}${d === t ? ' · today' : ''}</option>`).join('')}</select>` : D.length > 1 ? `<div class="chips">${D.map(d => `<button type="button" class="chip${d === cur ? ' on' : ''}" data-tdy="${d}">${dl(d)}${d === t ? ' · today' : ''}</button>`).join('')}</div>` : `<div class="h2">${dl(cur)}</div>`;
        return pick + `<div class="card">${L.filter(x => x.d === cur).map(sesRow).join('')}</div>`; })()}
      ${TD.kpi && TD.kpi.n ? `<details class="card pad" style="margin-top:10px"><summary style="cursor:pointer;font-weight:800">Your Marathon KPIs · ${TD.kpi.score != null ? TD.kpi.score + ' / 5' : '–'}</summary><div style="margin-top:8px">${kpiRows(TD.kpi)}</div></details>` : ''}`; }
  let TDAY = '';
  document.addEventListener('click', ev => { const b = ev.target.closest && ev.target.closest('[data-tdy]'); if(b){ TDAY = b.dataset.tdy; if(typeof render === 'function') render(); } });
  document.addEventListener('change', ev => { const b = ev.target; if(b && b.hasAttribute && b.hasAttribute('data-tday')){ TDAY = b.value; if(typeof render === 'function') render(); } });
  const chgText = c => c.kind === 'move' ? `Move ${c.topic} (${dl(c.d)}) ${c.fromS} → ${c.toS}` : c.kind === 'swap' ? `Swap ${c.topic} (${c.fromS}) with ${c.topic2} (${c.toS}) · ${dl(c.d)}` : c.kind === 'topic' ? `${dl(c.d)} ${c.fromS}: ${c.topic} → ${c.newTopic}` : `Cancel ${c.topic} · ${dl(c.d)} ${c.fromS}`;
  function repliesCard(c){ const R = c.rep || {}, L = c.who || [], ok = L.filter(w => R[w.bk] === 'ok' || /^take:/.test(R[w.bk] || '')).length;
    return `<div class="card pad"><div class="cap">${e(chgText(c))} · replies by ${e(dl(c.by8.slice(0, 10)))} ${e(c.by8.slice(11))}</div><div class="bar-sm" style="display:flex;height:7px;border-radius:9px;overflow:hidden;background:var(--surface2);margin:6px 0"><i style="width:${L.length ? ok / L.length * 100 : 0}%;background:var(--ok,#1d6b3f)"></i></div>
      ${L.map(w => { const v = R[w.bk] || ''; return `<div class="it"><span class="t"><b>${e(w.student)}</b><small>${v === 'ok' ? 'OK' : v === 'no' || v === 'keep' ? 'can\'t make it' : /^take:/.test(v) ? 'took a later weekend' : (c.clash || []).includes(w.bk) ? 'clash · offered a later weekend' : 'no reply yet · counts as OK at the deadline'}</small></span><span class="tag ${v === 'ok' || /^take:/.test(v) ? 'ok' : v === 'no' || v === 'keep' ? 'rd' : (c.clash || []).includes(w.bk) ? 'am' : ''}">${v === 'ok' ? 'OK' : /^take:/.test(v) ? 'swapped' : v ? 'no' : (c.clash || []).includes(w.bk) ? 'offer sent' : 'waiting'}</span></div>`; }).join('')}
      ${c.by === ME().name ? `<button class="btn sm" data-twd="${e(c.id)}">Withdraw</button>` : ''}</div>`; }
  /* log a session: attendance, covered, objectives not reached, times */
  function logSheet(id){ const x = (TD.ses || []).find(y => y.id === id); if(!x) return; const c = KK().conf(SET()), lg = Object.assign({att: {}, cov: '', miss: [], t1: x.s, t2: x.e}, x.log || {});
    const draw = () => { openSheet(`<div class="hx"><div><h3>${e(x.topic)}</h3><p class="note" style="margin:2px 0 0">${dl(x.d)} ${x.s} · ${MDL[x.mode]} · ${x.roster.length} booked</p></div><button class="ib" data-close>✕</button></div>
      <div class="card">${x.roster.map(w => `<div class="it" style="flex-wrap:wrap;gap:6px"><span class="t" style="min-width:120px"><b>${e(w.student)}</b>${w.paid ? '' : '<small>not paid</small>'}</span><div class="chips" style="margin:0">${(TD.att || c.att).map(a => `<button type="button" class="chip${lg.att[w.bk] === a ? ' on' : ''}" data-la="${e(w.bk)}~${e(a)}">${e(a)}</button>`).join('')}</div></div>`).join('') || '<p class="empty">Nobody booked.</p>'}</div>
      <div class="f"><span>Covered as planned?</span></div><div class="chips">${[['all', 'All'], ['part', 'Part'], ['not', 'Not']].map(([k, l]) => `<button type="button" class="chip${lg.cov === k ? ' on' : ''}" data-lc="${k}">${l}</button>`).join('')}</div>
      ${lg.cov && lg.cov !== 'all' && (x.obj || []).length ? `<div class="f"><span>Not reached</span></div><div class="chips">${x.obj.map(o => `<button type="button" class="chip${lg.miss.includes(o) ? ' on' : ''}" data-lm="${e(o)}">${e(o)}</button>`).join('')}</div>` : lg.cov && lg.cov !== 'all' ? `<label class="f"><span>What wasn't reached</span><input class="in" id="lgM" value="${e(lg.miss.join(', '))}"></label>` : ''}
      <div class="r2"><label class="f"><span>Started</span><input class="in" type="time" id="lgA" value="${e(lg.t1)}"></label><label class="f"><span>Ended</span><input class="in" type="time" id="lgB" value="${e(lg.t2)}"></label></div>
      <button class="btn n full" id="lgGo" style="margin-top:10px">Save</button><p class="note">Saving starts each attending student's reviews. Absent students are told it was missed.</p>`);
      const sh = document.getElementById('sheet'), keep = () => { lg.t1 = sh.querySelector('#lgA').value; lg.t2 = sh.querySelector('#lgB').value; const m = sh.querySelector('#lgM'); if(m) lg.miss = m.value.split(',').map(s => s.trim()).filter(Boolean); };
      sh.querySelectorAll('[data-la]').forEach(b => b.onclick = () => { keep(); const [bk, a] = b.dataset.la.split('~'); lg.att[bk] = a; draw(); });
      sh.querySelectorAll('[data-lc]').forEach(b => b.onclick = () => { keep(); lg.cov = b.dataset.lc; draw(); });
      sh.querySelectorAll('[data-lm]').forEach(b => b.onclick = () => { keep(); const o = b.dataset.lm; lg.miss = lg.miss.includes(o) ? lg.miss.filter(y => y !== o) : lg.miss.concat(o); draw(); });
      sh.querySelector('#lgGo').onclick = async () => { keep(); if(x.roster.some(w => !lg.att[w.bk])) return toast('Mark everyone'); if(!lg.cov) return toast('Covered as planned?');
        try{ await post({action: 'log', id, att: lg.att, cov: lg.cov, miss: lg.miss, t1: lg.t1, t2: lg.t2}); closeSheet(); load(); toast('Saved'); }catch(err){ toast(err.message); } }; };
    draw(); }
  /* one form for a report from a question list */
  const qInput = (q, v, pre) => { const id = pre + q.id;
    if(q.type === 'text') return `<label class="f"><span>${e(q.q)}</span><input class="in" data-q="${e(id)}" value="${e(v || '')}"></label>`;
    const opts = q.type === 'yn' ? ['Yes', 'No'] : q.type === 'scale' ? ['1', '2', '3', '4', '5'] : q.opts || [], many = q.type === 'many', cur = many ? [].concat(v || []) : [String(v || '')];
    return `<div class="f"><span>${e(q.q)}</span></div><div class="chips" data-qg="${e(id)}"${many ? ' data-many' : ''}>${opts.map(o => `<button type="button" class="chip${cur.includes(o) ? ' on' : ''}" data-qv="${e(o)}">${e(o)}</button>`).join('')}</div>`; };
  const qRead = (root, pre, Q) => { const o = {}; Q.forEach(q => { const id = pre + q.id; if(q.type === 'text'){ const i = root.querySelector(`[data-q="${CSS.escape(id)}"]`); if(i && i.value.trim()) o[q.id] = i.value.trim(); return; }
    const g = root.querySelector(`[data-qg="${CSS.escape(id)}"]`); if(!g) return; const on = [...g.querySelectorAll('.chip.on')].map(b => b.dataset.qv); if(on.length) o[q.id] = q.type === 'many' ? on : q.type === 'scale' ? +on[0] : on[0]; }); return o; };
  const wireChips = root => root.querySelectorAll('[data-qg]').forEach(g => g.querySelectorAll('[data-qv]').forEach(b => b.onclick = () => { if(!g.hasAttribute('data-many')) g.querySelectorAll('.chip').forEach(c => c !== b && c.classList.remove('on')); b.classList.toggle('on'); }));
  function repSheet(d){ const Q = KK().conf(SET()).qt.filter(q => q.on && q.per !== 'ses'), X = (TD.ses || []).filter(x => x.d === d), flags = [], lines = {};
    const keepL = sh => sh.querySelectorAll('[data-sl]').forEach(i => { lines[i.dataset.sl] = i.value; });
    const studs = [...new Map(X.flatMap(x => x.roster).map(w => [nk(w.student), w.student])).values()];
    const draw = () => { openSheet(`<div class="hx"><div><h3>Your Marathon day</h3><p class="note" style="margin:2px 0 0">${dl(d)} · ${X.length} session${X.length === 1 ? '' : 's'} · one line per session</p></div><button class="ib" data-close>✕</button></div>
      <div class="card">${X.map(x => `<div class="it"><span class="t"><b>${x.s} · ${e(x.topic)}</b><small>${x.log ? `${Object.values(x.log.att || {}).filter(KK().attOn).length} of ${x.roster.length} here · covered ${e(x.log.cov)}` : 'not logged'}</small></span><span class="tag ${x.log ? 'ok' : x.n ? 'rd' : ''}">${x.log ? 'logged' : x.n ? 'log it' : 'nobody booked'}</span></div>${x.n ? `<div style="padding:0 14px 10px"><input class="in" data-sl="${e(x.id)}" value="${e(lines[x.id] || '')}" placeholder="One line on this session (optional)"></div>` : ''}`).join('')}</div>
      ${Q.map(q => qInput(q, '', 'tr.')).join('')}
      <div class="f"><span>Students to flag</span></div><div class="card">${flags.map((f, i) => `<div class="it"><span class="t"><b>${e(f.student)}</b><small>${e(f.why)}</small></span><button class="ib" data-fx="${i}">✕</button></div>`).join('') || '<p class="note" style="margin:8px 14px">None</p>'}</div>
      <div class="r2"><select class="in" id="fS"><option value="">Flag a student…</option>${studs.map(s => `<option>${e(s)}</option>`).join('')}</select><input class="in" id="fW" placeholder="Why, e.g. needs Algebra 1 first"></div><button class="btn sm" id="fAdd" style="margin-top:6px">+ Flag</button>
      <button class="btn n full" id="trGo" style="margin-top:12px">Send report</button>`);
      const sh = document.getElementById('sheet'); wireChips(sh);
      sh.querySelector('#fAdd').onclick = () => { keepL(sh); const s = sh.querySelector('#fS').value, w = sh.querySelector('#fW').value.trim(); if(!s || !w) return toast('Choose the student and say why'); flags.push({student: s, why: w}); draw(); };
      sh.querySelectorAll('[data-fx]').forEach(b => b.onclick = () => { keepL(sh); flags.splice(+b.dataset.fx, 1); draw(); });
      sh.querySelector('#trGo').onclick = async () => { if(X.some(x => x.n && !x.log)) return toast('Log every session first');
        keepL(sh); try{ await post({action: 'trep', d, ans: qRead(sh, 'tr.', Q), flags, lines}); closeSheet(); load(); toast('Report sent'); }catch(err){ toast(err.message); } }; };
    draw(); }
  /* propose a change: move, swap two, change topic, cancel */
  function propSheet(id, preTo){ const x = (TD.ses || []).find(y => y.id === id); if(!x) return; let kind = 'move', to = preTo || '', topic = '', why = '';
    const draw = () => { const fr = (TD.free || {})[id] || [], others = (TD.ses || []).filter(y => y.id !== id && y.sub === x.sub && y.mode === x.mode && M().satOf(y.d) === M().satOf(x.d)), tgt = kind === 'move' ? fr : kind === 'swap' ? others : [];
      openSheet(`<div class="hx"><div><h3>Propose a change</h3><p class="note" style="margin:2px 0 0">${e(x.topic)} · ${dl(x.d)} ${x.s} · ${x.n} booked · until ${e(dl(x.until.slice(0, 10)))} ${e(x.until.slice(11))}</p></div><button class="ib" data-close>✕</button></div>
        <div class="chips">${[['move', 'Move'], ['swap', 'Swap two'], ['topic', 'Change topic'], ['cancel', 'Cancel']].map(([k, l]) => `<button type="button" class="chip${kind === k ? ' on' : ''}" data-pk="${k}">${l}</button>`).join('')}</div>
        ${tgt.length || kind === 'move' || kind === 'swap' ? `<label class="f"><span>${kind === 'move' ? 'New time (empty slots)' : 'Swap with'}</span><select class="in" id="pT"><option value="">Choose…</option>${tgt.map(y => `<option value="${e(y.id)}"${y.id === to ? ' selected' : ''}>${dl(y.d)} ${y.s}${y.topic ? ' · ' + e(y.topic) + ' · ' + y.n + ' booked' : ' · empty'}</option>`).join('')}</select></label>` : ''}
        ${kind === 'topic' ? `<label class="f"><span>New topic</span><select class="in" id="pN">${(TD.topics || {})[x.sub] ? TD.topics[x.sub].map(t => `<option${t === topic ? ' selected' : ''}>${e(t)}</option>`).join('') : ''}</select></label>` : ''}
        <label class="f"><span>Why (goes to the Coordinator and the families)</span><input class="in" id="pW" value="${e(why)}"></label>
        <div id="pChk"></div><button class="btn n full" id="pGo" style="margin-top:10px">Send to the Coordinator</button>`);
      const sh = document.getElementById('sheet'); sh.querySelectorAll('[data-pk]').forEach(b => b.onclick = () => { kind = b.dataset.pk; to = ''; why = sh.querySelector('#pW').value; draw(); });
      const tS = sh.querySelector('#pT'); if(tS) tS.onchange = () => { to = tS.value; chk(); };
      const chk = async () => { const box = sh.querySelector('#pChk'); if(!(kind === 'move' || kind === 'swap') || !to){ box.innerHTML = ''; return; } box.innerHTML = '<p class="note">Checking their other bookings…</p>';
        try{ const j = await post({action: 'chk', id, to, kind}); box.innerHTML = `<div class="h2">Checked against their other bookings</div><div class="card">${j.who.map(w => `<div class="it"><span class="t"><b>${e(w.student)}</b><small>${w.clash ? 'has ' + e(w.clash) + ' then' : 'free then'}</small></span><span class="tag ${w.clash ? 'rd' : 'ok'}">${w.clash ? 'clash' : 'fine'}</span></div>`).join('') || '<p class="empty">Nobody booked.</p>'}</div>${j.who.some(w => w.clash) ? '<p class="note">Students with a clash will be offered the same topic on a later weekend. If they take it, the move stands.</p>' : ''}`; }catch(err){ box.innerHTML = `<p class="note">${e(err.message)}</p>`; } };
      if(to) chk();
      sh.querySelector('#pGo').onclick = async () => { why = sh.querySelector('#pW').value.trim(); const n = sh.querySelector('#pN'); if(n) topic = n.value; if((kind === 'move' || kind === 'swap') && !to) return toast('Choose where'); if(kind === 'topic' && !topic) return toast('Choose the topic');
        try{ const j = await post({action: 'prop', id, kind, to, topic, why}); closeSheet(); load(); toast(j.text || 'Sent to the Coordinator'); }catch(err){ toast(err.message); } }; };
    draw(); }

  /* ---------- the Coordinator: Changes (confirm or send back) ---------- */
  function changesPage0(rid){ const r = (KV().runs || {})[rid]; if(!r) return '<p class="empty">Not found.</p>'; const L = Object.values(CHG()).filter(c => c && c.run === rid).sort((a, b) => b.at - a.at);
    const st = {prop: ['am', 'to confirm'], conf: ['bl', 'confirmed · tutor to send'], sent: ['bl', 'waiting for replies'], moved: ['ok', 'done'], kept: ['', 'stays'], back: ['', 'sent back'], wd: ['', 'withdrawn']};
    return `<a class="crumb" href="#mara/${rid}">‹ ${e(r.name)}</a><div class="ph"><div class="tt"><h1>Changes</h1><p>Tutor proposes, you confirm, the tutor sends, families reply · ${L.filter(c => c.st === 'prop').length} to confirm</p></div></div>
      <div class="card">${L.map(c => `<div class="it" style="flex-wrap:wrap;gap:6px"><span class="t" style="min-width:220px"><b>${e(chgText(c))}</b><small>${e(c.by)} · ${nice(c.at)} · ${(c.who || []).length} booked${(c.clash || []).length ? ` · ${c.clash.length} clash` : ''}${c.why ? ' · "' + e(c.why) + '"' : ''}${c.res ? ' · ' + e(c.res) : ''}</small></span><span class="tag ${st[c.st][0]}">${st[c.st][1]}</span>
        ${c.st === 'prop' && mayConf() ? `<button class="btn sm" data-cback="${e(c.id)}">Send back</button><button class="btn sm n" data-cok="${e(c.id)}">Confirm</button>` : ''}</div>`).join('') || '<p class="empty">No changes proposed.</p>'}</div>
      <p class="note">Before replies are due, families can say OK or "Can't make it". No reply by the deadline counts as agreeing; one "Can't make it" keeps the session where it is, unless that student takes the same topic on a later weekend. Settings › Marathon › Changes has the deadlines and rules.</p>`; }
  const mayConf = () => isDir() || (window.TC ? TC.mine('mchg') || can('tcoord') : can('tutors'));
  /* ---------- disputes and flags (LHQ): a student says a logged session didn't happen for them; tutors flag students ---------- */
  function dispList(runId){ const L = store.get('lhq_mlog', {}) || {}, BK = Object.values(store.get('lhq_mbk', {}) || {}).filter(b => b && !b.del && (!runId || b.run === runId)), out = [];
    Object.entries(L.sreps || {}).forEach(([k, rp]) => { const st = k.split('|')[0]; Object.entries((rp || {}).conf || {}).forEach(([sid, v]) => { if(v !== 'no') return; const bk = BK.find(b => nk(b.student) === st && (b.items || []).some(i => i.k + '|' + i.mode === sid)); if(!bk) return; const att = (((L.logs || {})[sid] || {}).att || {})[bk.id], key = sid + '~' + bk.id; if(!KK().attOn(att) && !(L.disp || {})[key]) return; out.push({key, sid, bk, done: (L.disp || {})[key], at: rp.at}); }); });
    return out; }
  function flagList(){ const L = store.get('lhq_mlog', {}) || {}, out = []; Object.entries(L.treps || {}).forEach(([k, r]) => ((r || {}).flags || []).forEach((f, i) => { const key = k + '|' + i; out.push({key, tutor: k.split('|')[0], d: k.split('|')[1], f, done: (L.flagd || {})[key]}); })); return out; }
  function dispPage(runId){ const r = ((store.get('lhq_mara', {}) || {}).runs || {})[runId], S = r ? new Map(MARA.slots(r).map(x => [x.id, x])) : new Map(), D = dispList(runId), F = flagList().filter(x => !r || MARA.slots(r).some(y => y.d === x.d)), open = D.filter(x => !x.done), fo = F.filter(x => !x.done);
    const ses = sid => { const x = S.get(sid); return x ? `${x.topic} · ${x.sub} · ${dl(x.d)} ${x.s}${x.tutor ? ' · ' + x.tutor : ''}` : sid; };
    return `<div class="mw"><a class="crumb" href="#mara/${e(runId)}">‹ Marathon</a><div class="ph"><div class="tt"><h1>Disputes and flags</h1><p>${open.length} dispute${open.length === 1 ? '' : 's'} and ${fo.length} flag${fo.length === 1 ? '' : 's'} to settle</p></div></div>
      <div class="h2">Student says it didn't happen · ${D.length}</div><div class="card">${D.map(x => `<div class="it" style="flex-wrap:wrap;gap:6px"><span class="t" style="min-width:200px"><b>${e(x.bk.student)}</b><small>${e(ses(x.sid))} · tutor logged them as here${x.done ? ' · settled: ' + (x.done.res === 'student' ? 'agreed with the student (marked absent)' : "kept the tutor's log") + ' by ' + e((x.done.by || '').split(' ')[0]) : ''}</small></span>${x.done ? '<span class="tag ok">settled</span>' : `<button class="btn sm" data-mdsp="${e(x.key)}|tutor">Keep the log</button><button class="btn sm n" data-mdsp="${e(x.key)}|student">Agree: absent</button>`}</div>`).join('') || '<p class="empty">None. ✓</p>'}</div>
      <div class="h2">Students flagged by tutors · ${F.length}</div><div class="card">${F.map(x => `<div class="it"><span class="t"><b>${e(x.f.student)}</b><small>${e(x.f.why)} · ${e(x.tutor.replace(/\b\w/g, c => c.toUpperCase()))} · ${dl(x.d)}${x.done ? ' · seen by ' + e((x.done.by || '').split(' ')[0]) + (x.done.note ? ': ' + e(x.done.note) : '') : ''}</small></span>${x.done ? '<span class="tag ok">seen</span>' : `<button class="btn sm" data-mflg="${e(x.key)}">Seen</button>`}</div>`).join('') || '<p class="empty">None. ✓</p>'}</div>
      <p class="note">Agreeing with the student marks them absent in the tutor's log, which changes the tutor's session count and pay. The family isn't told automatically.</p></div>`; }
  function needs(){ const out = []; if(!(isDir() || can('tcoord') || can('tutors'))) return out;
    Object.values(CHG()).filter(c => c && c.st === 'prop').forEach(c => out.push({w: -1, g: 'mchg', s: {name: `Marathon change to confirm · ${c.by.split(' ')[0]}`}, href: '#mara/' + c.run + '/chg', ico: 'cal', col: '--am', sub: chgText(c), btn: ['Open', '#mara/' + c.run + '/chg']}));
    const A = Object.values(store.get('lhq_mask', {}) || {}).filter(a => a && a.st === 'new'); if(A.length) out.push({w: 0, g: 'mask', s: {name: `${A.length} asked LHQ to pick Marathon sessions`}, href: '#mara/' + A[0].run + '/asks', ico: 'users', col: '--am', sub: A.slice(0, 3).map(a => a.name).join(', '), btn: ['Pick', '#mara/' + A[0].run + '/asks']});
    { const D = dispList().filter(x => !x.done), F = flagList().filter(x => !x.done), run = (D[0] && D[0].bk.run) || Object.keys((store.get('lhq_mara', {}) || {}).runs || {})[0]; if(D.length || F.length) out.push({w: -1, g: 'mdisp', s: {name: `Marathon · ${D.length ? D.length + ' dispute' + (D.length === 1 ? '' : 's') : ''}${D.length && F.length ? ' and ' : ''}${F.length ? F.length + ' flag' + (F.length === 1 ? '' : 's') : ''} to settle`}, href: '#mara/' + run + '/disp', ico: 'alert', col: '--am', sub: D.slice(0, 2).map(x => x.bk.student).concat(F.slice(0, 2).map(x => x.f.student)).join(', '), btn: ['Open', '#mara/' + run + '/disp']}); }
    return out; }

  /* ---------- the family: My Marathon (sessions, day report, reviews, swap, replies to changes) ---------- */
  function famPage0(back){ if(!TD) load(); if(TD.loading) return `<a class="crumb" href="${back}">‹ Back</a><p class="empty">Getting your sessions…</p>`; if(TD.err) return `<p class="empty">${e(TD.err)}</p>`;
    const L = TD.ses || [], t = HD.today(), asks = TD.asks || [], dueR = TD.repDue || [], revs = TD.revs || [];
    const now = revs.filter(v => v.next && v.next.d <= t), soon = revs.filter(v => v.next && v.next.d > t);
    return `<a class="crumb" href="${back}">‹ Back</a><div class="ph"><div class="tt"><h1>My Marathon</h1><p>${revs.length} topic${revs.length === 1 ? '' : 's'} learned · ${now.length} review${now.length === 1 ? '' : 's'} to do</p></div></div>
      ${asks.map(c => `<div class="card pad" style="border-color:var(--gold)"><div class="cap">${c.clash ? `${e(c.topic)} is moving to ${e(c.toS)}, which clashes with your ${e(c.clash)}` : `${e(c.topic)} may move to ${e(c.toS)}`}</div>
        <p class="note" style="margin:0 0 8px">${dl(c.d)} · ${e(c.sub)} ${MDL[c.mode].toLowerCase()} · ${c.fromS} → ${e(c.toS)}${c.why ? ' · "' + e(c.why) + '"' : ''}. ${c.clash ? 'To keep both, take it on another weekend instead.' : `If we don't hear from you by <b>${e(dl(c.by8.slice(0, 10)))} ${e(c.by8.slice(11))}</b>, we'll take it as yes. If you can't, it stays at ${c.fromS}.`}</p>
        ${c.clash ? `<div class="card" style="margin:0 0 8px">${(c.offers || []).map(o => `<div class="it"><span class="t"><b>${dl(o.d)} · ${o.s} ${mdTag(o.mode)}</b><small>${o.left} places left${o.diff ? ' · ' + (o.diff < 0 ? mk(-o.diff) + ' back as credit' : 'pay ' + mk(o.diff) + ' more') : ''}</small></span><button class="btn sm n" data-frep="${e(c.id)}~take:${e(o.id)}">Take this</button></div>`).join('') || '<p class="empty">No later date yet.</p>'}</div><button class="btn full" data-frep="${e(c.id)}~keep">No, keep it at ${c.fromS}</button>`
          : `<div class="acts"><button class="btn" data-frep="${e(c.id)}~no" style="flex:1">Can't make it</button><button class="btn n" data-frep="${e(c.id)}~ok" style="flex:1">OK</button></div>`}</div>`).join('')}
      ${dueR.map(d => `<div class="card pad" style="border-color:var(--gold)"><div class="it" style="padding:0"><span class="t"><b>How was ${dl(d)}?</b><small>Confirm your sessions and rate them · about 1 minute</small></span><button class="btn n sm" data-fsr="${d}">Start</button></div></div>`).join('')}
      ${now.length ? `<div class="h2">Reviews to do</div>${now.map(revCard).join('')}` : ''}
      <div class="h2">Coming up</div><div class="card">${L.filter(x => x.d >= t).map(x => `<div class="it" style="flex-wrap:wrap;gap:6px"><span class="t" style="min-width:180px"><b>${dl(x.d)} ${x.s} · ${e(x.topic)} ${mdTag(x.mode)}</b><small>${e(x.sub)}${x.tutor ? ' · ' + e(x.tutor) : ''}${x.paid ? '' : ' · pay ' + e(x.inv) + ' to hold your place'}</small></span>${x.link ? `<a class="btn sm n" href="${e(x.link)}" target="_blank" rel="noopener">Join</a>` : ''}${x.paid && x.canSwap ? `<button class="btn sm" data-fsw="${e(x.id)}">Can't make it?</button>` : ''}</div>`).join('') || '<p class="empty">Nothing booked. <a href="marathon.html">Book sessions</a></p>'}</div>
      ${soon.length ? `<div class="h2">Learned</div>${soon.map(revCard).join('')}` : ''}
      <a class="btn full" href="marathon.html" style="margin-top:10px">+ Book more Marathon sessions</a>`; }
  function revCard(v){ return `<div class="card pad"><b>${e(v.topic)}</b><small style="color:var(--muted)"> · ${e(v.sub)} · Learning Day ${dl(v.d)}${v.tutor ? ' · ' + e(v.tutor) : ''}</small>
    <div class="ma-tl">${v.steps.map((s, i) => `<div class="s ${s.done ? 'done' : s.d <= HD.today() ? 'due' : ''}"><b>${i ? 'Review ' + i : 'Learning Day'} · ${dl(s.d)}${s.d === HD.today() ? ' · today' : ''}</b><small>${s.done ? `ARS ✓ ${s.done.ars != null ? s.done.ars + ' / ' + s.done.arsOf : ''} · SRA ✓ ${s.done.sra != null ? s.done.sra + ' / ' + s.done.sraOf : ''}` : `ARS first, then SRA${v.pages ? ' · p. ' + e(v.pages) : ''}${v.pam ? ' · ' + e(v.pam) : ''} · mark it with the model answers`}</small>${!s.done && s.d <= HD.today() && v.next && v.next.n === i ? `<button class="btn sm n" data-frv="${e(v.sid)}~${i}" style="margin-top:4px">Done</button>` : ''}</div>`).join('')}</div></div>`; }
  function revSheet(sid, n){ const v = (TD.revs || []).find(x => x.sid === sid); if(!v) return; const O = v.obj || [], gaps = new Set();
    openSheet(`<div class="hx"><div><h3>${n ? 'Review ' + n : 'Learning Day'} · ${e(v.topic)}</h3></div><button class="ib" data-close>✕</button></div>
      <div class="r2"><label class="f"><span>ARS · objectives recalled</span><div style="display:flex;gap:6px;align-items:center"><input class="in" id="rA" inputmode="decimal" style="width:80px"> <span>of</span> <input class="in" id="rAo" inputmode="numeric" value="${O.length || ''}" style="width:70px"></div></label>
        <label class="f"><span>SRA score</span><div style="display:flex;gap:6px;align-items:center"><input class="in" id="rS" inputmode="numeric" style="width:80px"> <span>of</span> <input class="in" id="rSo" inputmode="numeric" value="10" style="width:70px"></div></label></div>
      ${O.length ? `<div class="f"><span>Gaps</span></div><div class="chips">${O.map(o => `<button type="button" class="chip" data-gp="${e(o)}">${e(o)}</button>`).join('')}</div>` : ''}
      <button class="btn n full" id="rGo" style="margin-top:10px">Done</button>`);
    const sh = document.getElementById('sheet'); sh.querySelectorAll('[data-gp]').forEach(b => b.onclick = () => { b.classList.toggle('on'); gaps.has(b.dataset.gp) ? gaps.delete(b.dataset.gp) : gaps.add(b.dataset.gp); });
    sh.querySelector('#rGo').onclick = async () => { const g = id => sh.querySelector(id).value.trim(), num = v => v === '' ? null : +v;
      try{ await post({action: 'rev', sid, bk: v.bk, n, ars: num(g('#rA')), arsOf: num(g('#rAo')), sra: num(g('#rS')), sraOf: num(g('#rSo')), gaps: [...gaps]}); closeSheet(); load(); toast('Done ✓'); }catch(err){ toast(err.message); } }; }
  function srSheet(d){ const c = KK().conf(SET()), X = (TD.ses || []).filter(x => x.d === d && x.logged), Qs = c.qs.filter(q => q.on && q.per === 'ses'), Qd = c.qs.filter(q => q.on && q.per !== 'ses'), conf = {};
    const draw = () => { openSheet(`<div class="hx"><div><h3>How was today?</h3><p class="note" style="margin:2px 0 0">${dl(d)} · ${X.length} session${X.length === 1 ? '' : 's'}</p></div><button class="ib" data-close>✕</button></div>
      ${X.map(x => `<div class="card pad"><b>${e(x.topic)} · ${x.s}${x.tutor ? ' · ' + e(x.tutor) : ''}</b>
        <div class="chips" style="margin:6px 0"><button type="button" class="chip${conf[x.id] === 'yes' ? ' on' : ''}" data-cf="${e(x.id)}~yes">I was there</button><button type="button" class="chip${conf[x.id] === 'no' ? ' on' : ''}" data-cf="${e(x.id)}~no">I wasn't</button></div>
        ${conf[x.id] === 'yes' ? Qs.filter(q => !q.online || x.mode === 'on').map(q => qInput(q, '', x.id + '.')).join('') : ''}</div>`).join('')}
      ${Qd.map(q => qInput(q, '', 'day.')).join('')}
      <button class="btn n full" id="srGo" style="margin-top:10px">Send</button><p class="note">The tutor sees averages only, never your answers.</p>`);
      const sh = document.getElementById('sheet'); wireChips(sh);
      sh.querySelectorAll('[data-cf]').forEach(b => b.onclick = () => { const [id, v] = b.dataset.cf.split('~'); conf[id] = v; draw(); });
      sh.querySelector('#srGo').onclick = async () => { if(X.some(x => !conf[x.id])) return toast('Say whether you were at each session'); const ans = {}; X.filter(x => conf[x.id] === 'yes').forEach(x => { ans[x.id] = qRead(sh, x.id + '.', Qs); });
        try{ await post({action: 'srep', d, conf, ans, day: qRead(sh, 'day.', Qd)}); closeSheet(); load(); toast('Thank you ✓'); }catch(err){ toast(err.message); } }; };
    draw(); }
  function swapSheet(id){ const x = (TD.ses || []).find(y => y.id === id); if(!x) return;
    openSheet(`<div class="hx"><div><h3>Can't make it?</h3><p class="note" style="margin:2px 0 0">${e(x.topic)} · ${dl(x.d)} ${x.s} · swap to the same topic on a later weekend, any time before ${e(dl(x.swapBy.slice(0, 10)))} ${e(x.swapBy.slice(11))}</p></div><button class="ib" data-close>✕</button></div>
      <div class="card">${(x.swaps || []).map(o => `<div class="it"><span class="t"><b>${dl(o.d)} · ${o.s} ${mdTag(o.mode)}</b><small>${o.left} places left${o.diff ? ' · ' + (o.diff < 0 ? mk(-o.diff) + ' back as credit' : 'pay ' + mk(o.diff) + ' more') : ''}</small></span><button class="btn sm n" data-fswgo="${e(x.id)}~${e(o.id)}">Swap</button></div>`).join('') || '<p class="empty">This topic doesn\'t run again yet. LHQ will tell you when it does.</p>'}</div>
      <p class="note">After the weekend starts, a missed session can't be swapped or refunded.</p>`); }

  /* ---------- KPIs (a tab on the tutor's KPI page) and the scorecard ---------- */
  function ctx(){ const R = RUNS().filter(r => M().pubW(r).length); return {runs: R, allRuns: R, mbk: BK(), mlog: LOG(), kpi: store.get('lhq_kpi', {}) || {}, set: SET(), docs: (typeof saved !== 'undefined' ? saved : store.get('lhq_saved', [])), t: HD.today()}; }
  function kpiRows(F){ const c = KK().conf(SET()), fmt = (id, o) => o.v == null ? '–' : ['rat', 'obs'].includes(id) ? o.v + ' / 5' : o.v + '%';
    return c.kp.filter(k => k.on).map(k => { const o = F[k.id] || {}, good = o.v != null && !k.info && (['rat', 'obs'].includes(k.id) ? o.v >= +k.t : o.v >= +k.t);
      return `<div class="it"><span class="t"><b>${e(k.n)}</b><small>${e(k.d || '')}${k.d ? ' · ' : ''}${e(o.k || '')}</small></span><b>${fmt(k.id, o)}</b><span class="tag ${k.info ? '' : o.v == null ? '' : good ? 'ok' : 'am'}">${k.info ? 'info' : o.v == null ? '–' : good ? '✓' : 'below ' + k.t + (['rat', 'obs'].includes(k.id) ? '' : '%')}</span></div>`; }).join(''); }
  let KT = {};
  function kpiTabs(name){ const C = ctx(), F = KK().kpi(C, name, M()); if(!F.n) return ''; const on = KT[name] === 'mara';
    return `<div class="chips" style="margin-bottom:10px"><button type="button" class="chip${on ? '' : ' on'}" data-kt="${e(name)}|">Term to term</button><button type="button" class="chip${on ? ' on' : ''}" data-kt="${e(name)}|mara">Marathon · ${F.score != null ? F.score : '–'}</button></div>`; }
  const kpiOn = name => KT[name] === 'mara';
  function kpiPage(name){ const C = ctx(), F = KK().kpi(C, name, M()), pr = progOf(name);
    return `<div class="card pad"><div class="cap">Marathon · ${F.n} session${F.n === 1 ? '' : 's'} taught${pr.emp ? ' · ' + (pr.emp === 'ft' ? 'full-time' : 'part-time') : ''}</div><p class="note" style="margin:0">Score ${F.score != null ? '<b>' + F.score + ' / 5</b>' : '–'}: the scored KPIs against their targets. Not scored: students' reviews and ARS (self-reported). KPIs and targets are in Settings › Marathon.</p></div><div class="card">${kpiRows(F)}</div>`; }
  function scorecard0(rid){ const r = (KV().runs || {})[rid]; if(!r) return '<p class="empty">Not found.</p>'; const c = KK().conf(SET()), S = KK().scorecard(r, ctx(), M()), on = id => (c.sc.find(x => x.id === id) || {}).on !== false;
    return `<a class="crumb" href="#mara/${rid}">‹ ${e(r.name)}</a><div class="ph"><div class="tt"><h1>${e(r.name)} · scorecard</h1><p>${(r.subs || []).length} subjects · 2 modes · ${S.students} students · up to ${dl(HD.today())}</p></div><div class="acts"><button class="btn sm" data-scdl="${e(rid)}">Download PDF</button></div></div>
      ${on('head') ? `<div class="ls-kpi"><div><small>Attended</small><b>${S.att} / ${S.booked}</b></div><div><small>Rating</small><b>${S.avg != null ? S.avg : '–'}</b><small>${S.nR} reports</small></div><div><small>Covered all</small><b>${S.covAll != null ? S.covAll + '%' : '–'}</b><small>${S.nLg} logged</small></div><div><small>Confirmed</small><b>${S.conf != null ? S.conf + '%' : '–'}</b></div></div>` : ''}
      ${on('tutor') ? `<div class="h2">By tutor</div><div class="card">${S.tut.map(t => `<div class="it"><span class="t"><b>${e(t.tutor)} · ${e(t.sub)} ${MDL[t.md].toLowerCase()}</b><small>${t.rt != null ? t.rt : '–'} rating · understood ${t.un != null ? t.un + '%' : '–'} · covered ${t.cv != null ? t.cv + '%' : '–'}${t.late ? ' · ' + t.late + ' late start' + (t.late === 1 ? '' : 's') : ''}${t.sv ? ' · sound/video problems ' + t.sv : ''}</small></span><span class="tag ${t.watch ? 'am' : 'ok'}">${t.watch ? 'watch' : 'good'}</span></div>`).join('') || '<p class="empty">No sessions yet.</p>'}</div>` : ''}
      ${on('fix') ? `<div class="h2">Topics to fix before the next run</div><div class="card">${S.fix.map(f => `<div class="it"><span class="t"><b>${e(f.topic)} · ${e(f.sub)}</b><small>${f.part ? `part covered in ${f.part} of ${f.n}` : ''}${f.un != null ? ' · understood ' + f.un + '%' : ''}${f.fast ? ` · "too fast" from ${f.fast}` : ''}${f.sug.length ? ' · "' + e(f.sug[0]) + '"' : ''}</small></span></div>`).join('') || '<p class="empty">Nothing flagged.</p>'}</div>` : ''}
      ${on('chal') && Object.keys(S.chal).length ? `<div class="h2">Challenges reported</div><div class="card">${Object.entries(S.chal).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<div class="it"><span class="t"><b>${e(k)}</b></span><b>${n}</b></div>`).join('')}</div>` : ''}
      ${on('next') && S.next.length ? `<div class="h2">Changes tutors suggested</div><div class="card">${S.next.map(n => `<div class="it"><span class="t"><b>"${e(n.v)}"</b><small>${e(n.tutor)} · ${dl(n.d)}</small></span></div>`).join('')}</div>` : ''}
      ${on('flag') ? `<div class="h2">Students flagged · ${S.flags.length}</div><div class="card">${S.flags.map(f => `<div class="it"><span class="t"><b>${e(f.student)}</b><small>${e(f.why)} · ${e(f.tutor)}</small></span><span class="tag bl">to BDO</span></div>`).join('') || '<p class="empty">None.</p>'}</div>` : ''}
      ${on('imp') && S.imp.length ? `<div class="h2">What students said</div><div class="card">${S.imp.slice(0, 30).map(v => `<div class="it"><span class="t"><b>"${e(v)}"</b></span></div>`).join('')}</div>` : ''}`; }

  /* ---------- a tutor's programmes (People & access) ---------- */
  const progOf = name => (((store.get('lhq_prof', {}) || {})['p:' + nk(name)] || {}).prog) || {};
  const PROGL = () => { const L = window.PROGS ? PROGS().map(p => ({id: p.id, name: p.name})) : []; return L.concat(L.some(p => /marathon/i.test(p.name)) ? [] : [{id: 'mara', name: 'Marathon'}]); };
  function progCard(p){ if(!(p.role === 'tutor' || p.tutor)) return ''; const P = progOf(p.name), on = id => P.progs && P.progs[id] && P.progs[id].on, t = HD.today(), ed = typeof can === 'function' && (isDir() || can('tutors'));
    return `<div class="card pad"><div class="cap">Programmes ${e(p.name.split(' ')[0])} teaches</div>${PROGL().map(g => { const x = (P.progs || {})[g.id] || {}; return `<div class="toggle"><div class="t"><b>${e(g.name)}</b><small>${x.on ? 'since ' + (x.since ? dl(x.since) : '—') : x.until ? 'until ' + dl(x.until) : 'not teaching it'}</small></div><button class="sw-t ${x.on ? 'on' : ''}" data-prg="${e(p.name)}|${e(g.id)}" role="switch" aria-checked="${!!x.on}" aria-label="${e(g.name)}"${ed ? '' : ' disabled'}></button></div>`; }).join('')}
      <div class="toggle"><div class="t"><b>Employment</b><small>for pay and KPIs</small></div><div class="seg" style="width:auto">${[['ft', 'Full-time'], ['pt', 'Part-time']].map(([k, l]) => `<button type="button" class="${P.emp === k ? 'on' : ''}" data-pre="${e(p.name)}|${k}"${ed ? '' : ' disabled'}>${l}</button>`).join('')}</div></div>
      <p class="note" style="margin:6px 0 0">Switch a programme on or off at any time; the dates are kept. A tutor shows only in the programmes they're on (e.g. Marathon set-up), and their KPI page has a tab per programme.</p></div>`; }
  const saveProg = (name, f) => { const A = Object.assign({}, store.get('lhq_prof', {}) || {}), id = 'p:' + nk(name), cur = Object.assign({}, A[id] || {}), P = JSON.parse(JSON.stringify(cur.prog || {})); f(P); cur.prog = Object.assign(P, {at: Date.now(), by: ME().name}); A[id] = cur; store.set('lhq_prof', A); re(); };
  /* who can be picked as a Marathon tutor: those with Marathon switched on (everyone, until anyone has it) */
  const maraTutors = all => { const mid = (PROGL().find(g => /marathon/i.test(g.name)) || {}).id || 'mara', any = all.some(n => (progOf(n).progs || {})[mid]); return any ? all.filter(n => ((progOf(n).progs || {})[mid] || {}).on) : all; };

  /* ---------- Settings › Marathon: every list editable ---------- */
  let SE = '';
  function settingsPage(){ if(!isDir()) return '<p class="empty">Director only.</p>'; const c = KK().conf(SET()), m = SET().mara || {}, ch = M().chgConf(SET());
    if(SE) return editor(SE);
    const row = (k, n, s) => `<button type="button" class="it" data-mse="${k}"><span class="t"><b>${n}</b><small>${s}</small></span><span class="chev">›</span></button>`;
    return `<h2 class="sec-h">Marathon</h2><p class="sec-p">Every list here can be added to, edited, reordered and switched off. Questions that already have answers are switched off rather than removed, so old reports keep them.</p>
      <div class="card">${row('lib', 'Chapters and topics', 'the topic library · tutors draft, the Content Coordinator approves')}${row('qt', "Tutor's day report", c.qt.filter(q => q.on).length + ' questions')}${row('qs', "Student's day report", c.qs.filter(q => q.on).length + ' questions')}${row('att', 'Attendance options', c.att.join(' · '))}${row('rev', 'Reviews', (c.rev || M().REV).map(n => n ? '+' + n : 'Learning Day').join(', '))}${row('chg', 'Changes to a live schedule', `proposals until ${['', '', ''][0]}${dayN(ch.pDay)} ${ch.pAt} · replies by ${dayN(ch.rDay)} ${ch.rAt}`)}${row('kp', 'Marathon KPIs', c.kp.filter(k => k.on).length + ' on · ratings after ' + c.minR + ' reports')}${row('sc', 'Scorecard sections', c.sc.filter(s => s.on).length + ' on')}</div>
      `; }
  const dayN = n => ({'-2': 'Thursday', '-1': 'Friday', '-3': 'Wednesday', '0': 'Saturday'})[String(n)] || (n + ' days');
  const saveM = patch => { const m = Object.assign({}, SET().mara || {}, patch); saveSettings({mara: m}); re(); };
  function editor(k){ const c = KK().conf(SET()), back = `<button class="link" data-mse="" style="background:none;border:0;color:var(--accent);font-weight:800;cursor:pointer;padding:0">‹ Marathon</button>`;
    if(k === 'lib'){ location.hash = '#mara/lib'; SE = ''; return ''; }
    if(k === 'qt' || k === 'qs'){ const L = c[k], used = usedQ(k);
      return `${back}<h2 class="sec-h">${k === 'qt' ? "Tutor's day report" : "Student's day report"}</h2><p class="sec-p">${k === 'qs' ? 'Asked for each session they attended, then once for the day. "Were you there?" is always asked first.' : 'Once per day, after the tutor logs each session.'}</p>
        <div class="card">${L.map((q, i) => `<div class="it" style="gap:8px"><span class="t"><b>${e(q.q)}</b><small>${({yn: 'Yes / No', choice: 'Choice', scale: 'Scale 1–5', text: 'Short text', many: 'Tick many'})[q.type]}${(q.opts || []).length ? ' · ' + e(q.opts.join(' / ')) : ''} · ${q.per === 'ses' ? 'per session' : 'once a day'}${q.kpi ? ' · KPI' : ''}${q.online ? ' · online only' : ''}</small></span>
          <button class="ib" data-qup="${k}|${i}" aria-label="Up">↑</button><button class="sw-t ${q.on ? 'on' : ''}" data-qon="${k}|${i}" role="switch" aria-checked="${!!q.on}" aria-label="On"></button><button class="ib" data-qed="${k}|${i}" aria-label="Edit">${ICX('edit', 15)}</button>${used.has(q.id) ? '' : `<button class="ib" data-qrm="${k}|${i}" aria-label="Remove">✕</button>`}</div>`).join('')}</div>
        <div class="acts"><button class="btn sm" data-qed="${k}|new">+ Add a question</button><button class="btn sm" data-qreset="${k}">Use the Hub's list</button></div>`; }
    if(k === 'att' || k === 'chal'){ const L = k === 'att' ? c.att : ((c.qt.find(q => q.id === 'chal') || {}).opts || []);
      return `${back}<h2 class="sec-h">${k === 'att' ? 'Attendance options' : 'Challenges'}</h2><p class="sec-p">${k === 'att' ? 'The first two count as attended. Order matters.' : ''}</p><div class="card">${L.map((v, i) => `<div class="it"><input class="in" data-lv="${i}" value="${e(v)}" style="flex:1"><button class="ib" data-lrm="${i}">✕</button></div>`).join('')}</div><div class="acts"><button class="btn sm" data-ladd>+ Add</button><button class="btn n sm" data-lsave="${k}">Save</button></div>`; }
    if(k === 'rev'){ const L = c.rev || M().REV; return `${back}<h2 class="sec-h">Reviews</h2><p class="sec-p">Days after the Learning Day (0). Same as the Learn &amp; Study system by default.</p><input class="in" id="rvL" value="${e(L.join(', '))}"><div class="acts" style="margin-top:8px"><button class="btn n sm" data-rvsave>Save</button><button class="btn sm" data-rvreset>Use 0, 1, 3, 7, 14, 30</button></div>`; }
    if(k === 'chg'){ const ch = M().chgConf(SET()), sw = (key, l, s) => `<div class="toggle"><div class="t"><b>${l}</b>${s ? `<small>${s}</small>` : ''}</div><button class="sw-t ${ch[key] ? 'on' : ''}" data-chs="${key}" role="switch" aria-checked="${!!ch[key]}" aria-label="${l}"></button></div>`;
      return `${back}<h2 class="sec-h">Changing a live schedule</h2><p class="sec-p">Tutor proposes, the Coordinator confirms, the tutor sends to the booked students and parents.</p>
        <div class="card pad"><div class="r2"><label class="f"><span>Proposals until</span><div style="display:flex;gap:6px"><select class="in" id="chPd">${[-3, -2, -1].map(n => `<option value="${n}"${+ch.pDay === n ? ' selected' : ''}>${dayN(n)}</option>`).join('')}</select><input class="in" type="time" id="chPa" value="${e(ch.pAt)}"></div></label>
          <label class="f"><span>Replies by</span><div style="display:flex;gap:6px"><select class="in" id="chRd">${[-2, -1, 0].map(n => `<option value="${n}"${+ch.rDay === n ? ' selected' : ''}>${dayN(n)}</option>`).join('')}</select><input class="in" type="time" id="chRa" value="${e(ch.rAt)}"></div></label></div>
          <label class="f"><span>The Hub suggests moves (Thursday)</span><input class="in" type="time" id="chSg" value="${e(ch.sugg)}"></label><button class="btn n sm" data-chsave style="margin-top:8px">Save times</button>
          ${sw('silent', 'No reply counts as agreeing')}${sw('one', 'One "Can\'t make it" keeps it where it is')}${sw('offer', 'Offer a later weekend to students who can\'t', 'if they accept, the move stands')}${sw('direct', 'Tutors send without confirming', 'off for now')}</div>
        <p class="note">Who confirms: Settings › Who does what (Marathon changes). After the reply deadline only staff can change the weekend.</p>`; }
    if(k === 'kp'){ return `${back}<h2 class="sec-h">Marathon KPIs</h2><p class="sec-p">Marathon has its own score, beside term to term and Fast Track. "Info" KPIs are shown but not scored.</p>
      <div class="card">${c.kp.map((x, i) => `<div class="it" style="gap:8px"><span class="t"><b>${e(x.n)}</b><small>${x.info ? 'info' : 'target ' + e(x.t) + (['rat', 'obs'].includes(x.id) ? ' / 5' : '%')}</small></span>${x.info ? '' : `<input class="in" data-kt2="${i}" value="${e(x.t)}" style="width:70px">`}<button class="sw-t ${x.on ? 'on' : ''}" data-kon="${i}" role="switch" aria-checked="${!!x.on}" aria-label="On"></button></div>`).join('')}</div>
      <div class="r2"><label class="f"><span>Ratings show after</span><input class="in" id="kMin" value="${c.minR}" inputmode="numeric"></label><span></span></div><div class="acts" style="margin-top:8px"><button class="btn n sm" data-ksave>Save</button></div>`; }
    if(k === 'sc') return `${back}<h2 class="sec-h">Scorecard sections</h2><div class="card">${c.sc.map((x, i) => `<div class="it"><span class="t"><b>${e(x.n)}</b></span><button class="ib" data-sup="${i}">↑</button><button class="sw-t ${x.on ? 'on' : ''}" data-son="${i}" role="switch" aria-checked="${!!x.on}" aria-label="On"></button></div>`).join('')}</div>`;
    return ''; }
  const usedQ = k => { const s = new Set(), L = LOG(); if(k === 'qs') Object.values(L.sreps || {}).forEach(r => { Object.values(r.ans || {}).forEach(a => Object.keys(a).forEach(x => s.add(x))); Object.keys(r.day || {}).forEach(x => s.add(x)); }); else Object.values(L.treps || {}).forEach(r => Object.keys(r.ans || {}).forEach(x => s.add(x))); return s; };
  function qEdit(k, i){ const c = KK().conf(SET()), L = c[k].map(q => Object.assign({}, q)), q = i === 'new' ? {id: 'q' + Date.now().toString(36), q: '', type: 'choice', opts: [], per: k === 'qt' ? 'day' : 'ses', on: true} : L[+i];
    openSheet(`<div class="hx"><h3>${i === 'new' ? 'New question' : 'Edit · ' + e(q.q)}</h3><button class="ib" data-close>✕</button></div>
      <label class="f"><span>Question</span><input class="in" id="qQ" value="${e(q.q)}"></label>
      <div class="f"><span>Type</span></div><div class="chips" id="qT">${[['yn', 'Yes / No'], ['choice', 'Choice'], ['scale', 'Scale 1–5'], ['text', 'Short text'], ['many', 'Tick many']].map(([v, l]) => `<button type="button" class="chip${q.type === v ? ' on' : ''}" data-v="${v}">${l}</button>`).join('')}</div>
      <label class="f"><span>Choices (comma between)</span><input class="in" id="qO" value="${e((q.opts || []).join(', '))}"></label>
      ${k === 'qs' ? `<div class="f"><span>Asked</span></div><div class="chips" id="qP">${[['ses', 'Per session'], ['day', 'Once a day']].map(([v, l]) => `<button type="button" class="chip${q.per === v ? ' on' : ''}" data-v="${v}">${l}</button>`).join('')}</div>
        <label class="f"><span>Counts in KPI</span><select class="in" id="qK"><option value="">None</option>${[['rat', 'Student rating'], ['und', 'Understood all or most'], ['pre', 'Prepared']].map(([v, l]) => `<option value="${v}"${q.kpi === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
        <div class="toggle"><div class="t"><b>Online sessions only</b></div><button class="sw-t ${q.online ? 'on' : ''}" id="qOn" role="switch" aria-checked="${!!q.online}" aria-label="Online only"></button></div>` : ''}
      <button class="btn n full" id="qGo" style="margin-top:10px">Save</button>`);
    const sh = document.getElementById('sheet'); ['#qT', '#qP'].forEach(s => { const g = sh.querySelector(s); if(g) g.querySelectorAll('.chip').forEach(b => b.onclick = () => { g.querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === b)); }); });
    const on = sh.querySelector('#qOn'); if(on) on.onclick = () => on.classList.toggle('on');
    sh.querySelector('#qGo').onclick = () => { q.q = sh.querySelector('#qQ').value.trim(); if(!q.q) return toast('Write the question'); q.type = sh.querySelector('#qT .chip.on').dataset.v; q.opts = sh.querySelector('#qO').value.split(',').map(s => s.trim()).filter(Boolean);
      if(['choice', 'many'].includes(q.type) && q.opts.length < 2) return toast('Give at least two choices'); const p = sh.querySelector('#qP .chip.on'); if(p) q.per = p.dataset.v; const kk = sh.querySelector('#qK'); if(kk) q.kpi = kk.value; if(on) q.online = on.classList.contains('on');
      if(i === 'new') L.push(q); saveM({[k]: L}); closeSheet(); toast('Saved'); }; }

  /* ---------- clicks ---------- */
  document.addEventListener('click', async ev => { if(window.VIEWAS) return; const t = ev.target.closest('[data-mdsp],[data-mflg],[data-lbs],[data-lbe],[data-tlog],[data-trep],[data-tprop],[data-tsgo],[data-tsno],[data-tsend],[data-twd],[data-cok],[data-cback],[data-frep],[data-fsr],[data-frv],[data-fsw],[data-fswgo],[data-kt],[data-scdl],[data-prg],[data-pre],[data-mse],[data-qup],[data-qon],[data-qed],[data-qrm],[data-qreset],[data-ladd],[data-lrm],[data-lsave],[data-rvsave],[data-rvreset],[data-chs],[data-chsave],[data-kon],[data-ksave],[data-son],[data-sup],[data-mprop]'); if(!t) return; const x = t.dataset;
    const run = async (body, ok) => { try{ const j = await post(body); toast(j.text || ok || 'Done'); load(); await hub.pull().catch(() => {}); re(); }catch(err){ toast(err.message); } };
    if(x.lbs){ LS.sub = x.lbs; return re(); } if(x.lbe) return libEdit(x.lbe);
    if(x.mdsp){ const cut = x.mdsp.lastIndexOf('|'), key = x.mdsp.slice(0, cut), res = x.mdsp.slice(cut + 1); if(res === 'student' && !confirm('Mark them absent in the tutor\'s log?')) return; post({action: 'disp', key, res}).then(() => hub.pull()).then(() => { toast('Settled'); if(typeof render === 'function') render(); }).catch(err => toast(err.message)); return; }
    if(x.mflg){ const note = prompt('What was done? (optional)', '') || ''; post({action: 'flagok', key: x.mflg, note}).then(() => hub.pull()).then(() => { toast('Marked seen'); if(typeof render === 'function') render(); }).catch(err => toast(err.message)); return; }
    if(x.tlog) return logSheet(x.tlog); if(x.trep) return repSheet(x.trep); if(x.tprop) return propSheet(x.tprop);
    if(x.tsgo){ const [a, b] = x.tsgo.split('~'); return propSheet(a, b); } if(x.tsno) return run({action: 'sno', id: x.tsno}, 'Hidden');
    if(x.tsend) return run({action: 'send', id: x.tsend}, 'Sent to students and parents'); if(x.twd){ if(!confirm('Withdraw this change?')) return; return run({action: 'wd', id: x.twd}, 'Withdrawn'); }
    if(x.cok) return run({action: 'conf', id: x.cok}, 'Confirmed · back to the tutor to send');
    if(x.cback){ const note = prompt('Note for the tutor'); if(note === null) return; return run({action: 'back', id: x.cback, note}, 'Sent back'); }
    if(x.frep){ const [id, v] = x.frep.split('~'); return run({action: 'reply', id, v}, v === 'ok' ? 'Thank you' : /^take:/.test(v) ? 'Swapped ✓' : 'Noted: it stays where it is'); }
    if(x.fsr) return srSheet(x.fsr); if(x.frv){ const [sid, n] = x.frv.split('~'); return revSheet(sid, +n); }
    if(x.fsw) return swapSheet(x.fsw); if(x.fswgo){ const [a, b] = x.fswgo.split('~'); closeSheet(); return run({action: 'swap', id: a, to: b}, 'Swapped ✓'); }
    if(x.kt){ const [n, v] = x.kt.split('|'); KT[n] = v; return re(); }
    if(x.scdl){ const w = window.open('', '_blank'); if(!w) return toast('Allow pop-ups to download'); w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Scorecard</title><link rel="stylesheet" href="hub.css"><style>body{padding:24px;font-family:Manrope,system-ui,sans-serif}.acts,.crumb{display:none}</style></head><body>${scorecard(x.scdl)}<script>setTimeout(()=>print(),400)<\/script></body></html>`); w.document.close(); return; }
    if(x.prg){ const [n, id] = x.prg.split('|'); return saveProg(n, P => { P.progs = P.progs || {}; const cur = P.progs[id] || {}; P.progs[id] = cur.on ? Object.assign({}, cur, {on: false, until: HD.today()}) : Object.assign({}, cur, {on: true, since: cur.since && !cur.until ? cur.since : HD.today(), until: ''}); }); }
    if(x.pre){ const [n, v] = x.pre.split('|'); return saveProg(n, P => { P.emp = v; }); }
    if(x.mse !== undefined){ SE = x.mse; if(SE === 'lib'){ SE = ''; location.hash = '#mara/lib'; return; } return re(); }
    const c = KK().conf(SET());
    if(x.qup){ const [k, i] = x.qup.split('|'); if(+i === 0) return; const L = c[k].slice(); [L[+i - 1], L[+i]] = [L[+i], L[+i - 1]]; return saveM({[k]: L}); }
    if(x.qon){ const [k, i] = x.qon.split('|'), L = c[k].map(q => Object.assign({}, q)); L[+i].on = !L[+i].on; return saveM({[k]: L}); }
    if(x.qed){ const [k, i] = x.qed.split('|'); return qEdit(k, i); }
    if(x.qrm){ const [k, i] = x.qrm.split('|'); if(!confirm('Remove this question?')) return; const L = c[k].slice(); L.splice(+i, 1); return saveM({[k]: L}); }
    if(x.qreset){ const m = Object.assign({}, SET().mara || {}); delete m[x.qreset]; saveSettings({mara: m}); return re(); }
    if(t.hasAttribute('data-ladd')){ const L = [...document.querySelectorAll('[data-lv]')].map(i => i.value); L.push(''); const k = SE; return saveM(k === 'att' ? {att: L} : {}); }
    if(x.lrm){ const L = [...document.querySelectorAll('[data-lv]')].map(i => i.value); L.splice(+x.lrm, 1); return saveM({att: L}); }
    if(x.lsave){ const L = [...document.querySelectorAll('[data-lv]')].map(i => i.value.trim()).filter(Boolean); if(L.length < 2) return toast('Keep at least two'); saveM({att: L}); return toast('Saved'); }
    if(t.hasAttribute('data-rvsave')){ const L = document.getElementById('rvL').value.split(/[^0-9]+/).filter(Boolean).map(Number); if(!L.length) return toast('Add at least one'); if(L[0] !== 0) L.unshift(0); saveM({rev: [...new Set(L)].sort((a, b) => a - b)}); return toast('Saved'); }
    if(t.hasAttribute('data-rvreset')){ const m = Object.assign({}, SET().mara || {}); delete m.rev; saveSettings({mara: m}); return re(); }
    if(x.chs){ const ch = M().chgConf(SET()); ch[x.chs] = !ch[x.chs]; return saveM({chg: ch}); }
    if(t.hasAttribute('data-chsave')){ const ch = M().chgConf(SET()), v = id => document.getElementById(id).value; Object.assign(ch, {pDay: +v('chPd'), pAt: v('chPa') || '18:00', rDay: +v('chRd'), rAt: v('chRa') || '18:00', sugg: v('chSg') || '08:00'}); saveM({chg: ch}); return toast('Saved'); }
    if(x.kon){ const L = c.kp.map(k => Object.assign({}, k)); L[+x.kon].on = !L[+x.kon].on; return saveM({kp: L}); }
    if(t.hasAttribute('data-ksave')){ const L = c.kp.map(k => Object.assign({}, k)); document.querySelectorAll('[data-kt2]').forEach(i => { L[+i.dataset.kt2].t = +i.value || L[+i.dataset.kt2].t; }); saveM({kp: L, minR: Math.max(1, +document.getElementById('kMin').value || 10)}); return toast('Saved'); }
    if(x.son){ const L = c.sc.map(s => Object.assign({}, s)); L[+x.son].on = !L[+x.son].on; return saveM({sc: L}); }
    if(x.sup){ if(+x.sup === 0) return; const L = c.sc.slice(); [L[+x.sup - 1], L[+x.sup]] = [L[+x.sup], L[+x.sup - 1]]; return saveM({sc: L}); }
    if(x.mprop){ closeSheet(); return toast('Ask the tutor to propose it from their Marathon page, or change it after the weekend.'); }
  });

  const W = f => (...a) => `<div class="mw">${f(...a)}</div>`, libPage = W(libPage0), tutorPage = W(tutorPage0), famPage = W(famPage0), changesPage = W(changesPage0), scorecard = W(scorecard0);
  return {libPage, tutorPage, famPage, changesPage, needs, dispPage, dispList, flagList, kpiTabs, kpiOn, kpiPage, scorecard, progCard, maraTutors, settingsPage};
})();

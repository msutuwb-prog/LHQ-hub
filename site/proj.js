/* LHQ Hub › Business › Projections (Mockups 76–77, approved 19 Dec 2026). Built brick by brick: a brick is one programme ×
   one level (Primary, Lower Secondary, IGCSE, AS & A Level), split into Years where wanted. Each brick's students, subjects,
   sessions a week and fee a subject give its income, tutor cost, margin, hours and the new students a term it needs.
   The goal (top-down) is set against the bricks (bottom-up); the gap is closed by your mix or by capacity first, and the page
   says plainly when it can't be. One monthly model (September to August) gives the month, quarter, half-year and year.
   The agreed plan is a numbered version and never changes underneath you; the forecast is actual money so far plus the bricks
   for the months left. Stored in the Plan's records (lhq_bplan: "proj" the draft, "projv:N" the agreed versions). */
window.PROJ = (function(){
  const e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const re = () => { if(typeof render === 'function') render(); };
  const ME = () => HD.me() || {}, isDir = () => ME().role === 'director', t0 = () => HD.today();
  const MON = ['Sep','Oct','Nov','Dec','Jan','Feb','Mar','Apr','May','Jun','Jul','Aug'];
  const WK = 4.33, LEN = 50 / 60;
  /* the programmes: colour, students in a session, the months they run (Sep = 0) */
  const PG = [
    {id: 't2t', n: 'Term to Term', c: '#073763', grp: 1, mo: [1,1,1,1,1,1,1,1,1,1,0,0], onl: true, unit: 'wk', ul: 'Sessions a week', note: 'by term'},
    {id: 'fast', n: 'Fast Track', c: '#3b82c4', grp: 6, mo: [1,1,1,1,1,1,1,1,1,1,1,1], onl: true, unit: 'wk', ul: 'Sessions a week', note: '4 months each, rolling'},
    {id: 'hol', n: 'Holiday', c: '#f0b429', grp: 6, mo: [0,0,0,1,0,0,0,1,0,0,1,1], onl: false, unit: 'mo', ul: 'Sessions a holiday month', note: 'Dec, Apr, Jul–Aug'},
    {id: 'drill', n: 'Exam Drill', c: '#7c5cc4', grp: 10, mo: [0,1,0,0,0,0,0,1,1,0,0,0], onl: false, unit: 'mo', ul: 'Papers a month', note: 'before the exams'},
    {id: 'mara', n: 'Marathon', c: '#1f8a5b', grp: 6, mo: [1,1,1,0,1,1,1,1,1,0,0,0], onl: true, unit: 'mo', ul: 'Sessions a month each', note: 'weekends', subj: true}];
  const PGK = Object.fromEntries(PG.map(p => [p.id, p]));
  /* levels (fee a session to start with), split into Years where wanted; Marathon is by subject */
  const LV = [['pri', 'Primary', 'Y5–6', [5, 6], 8000], ['ls', 'Lower Secondary', 'Y7–9', [7, 8, 9], 10000], ['ig', 'IGCSE', 'Y10–11', [10, 11], 13000], ['as', 'AS & A Level', 'Y12–13', [12, 13], 16000]];
  const MS = [['m_math', 'IGCSE Maths', '', null, 8000], ['m_chem', 'IGCSE Chemistry', '', null, 8000], ['m_phys', 'IGCSE Physics', '', null, 8000]];
  const lvlsOf = p => (PGK[p] || {}).subj ? MS : LV;
  const LVK = Object.fromEntries(LV.concat(MS).map(l => [l[0], l]));
  const MODE = {i: 'In person', o: 'Online'};
  const COLS = [['st', 'Students'], ['sb', 'Subjects'], ['sw', 'Sessions'], ['fee', 'Fee a session'], ['wk', 'A week'], ['mo', 'A month'], ['per', 'Total for the period'], ['mg', 'Margin'], ['hrs', 'Hours a month'], ['nw', 'New a term']];
  const COLDEF = ['st', 'sb', 'sw', 'fee', 'wk', 'mo', 'mg', 'hrs'];
  const SCEN = {low: .85, exp: 1, high: 1.15};
  /* 150000000 → 150,000,000 for typed figures; decimals kept */
  const th = v => { if(v == null || v === '') return ''; const [i, d] = String(v).split('.'); return i.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (d != null ? '.' + d : ''); };
  const mk = n => { n = Math.round(n || 0); const a = Math.abs(n); return (n < 0 ? '−' : '') + (a >= 1e6 ? (a / 1e6).toFixed(a >= 1e7 ? 1 : 2) + 'M' : a >= 1e3 ? Math.round(a / 1e3) + 'k' : String(a)); };
  const pct = v => v == null || !isFinite(v) ? '–' : Math.round(v) + '%';
  const uid = () => Math.random().toString(36).slice(2, 9);

  /* ---------- the year and today's place in it ---------- */
  const fyStart = t => { const [y, m] = t.split('-').map(Number); return m >= 9 ? y : y - 1; };
  const fyLabel = y => `${y}/${String(y + 1).slice(2)}`;
  const monOf = d => { const [y, m] = String(d || '').split('-').map(Number); return (m + 3) % 12; };   // Sep → 0
  const isoM = (y, i) => { const m = (i + 8) % 12 + 1, yy = i >= 4 ? y + 1 : y; return `${yy}-${String(m).padStart(2, '0')}`; };
  const PER = {m: ['Month', 1], q: ['Quarter', 3], h: ['Half-year', 6], y: ['Year', 12]};
  function range(k, at){ const n = PER[k][1], a = Math.floor(at / n) * n; return [a, a + n - 1]; }
  const rangeL = (k, a, b, y) => k === 'y' ? fyLabel(y) : a === b ? `${MON[a]} ${isoM(y, a).slice(0, 4)}` : `${MON[a]}–${MON[b]} ${isoM(y, b).slice(0, 4)}`;

  /* ---------- the Hub's own figures: money in, invoices, cards, rates ---------- */
  const docs = () => (HD.saved || []).filter(d => d && !d.del);
  const num = v => Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')) || 0;
  const totOf = d => { if(!Array.isArray(d.items) || !d.items.length) return num(d.total); const sub = d.items.reduce((s, it) => s + num(it.sessions) * num(it.cost), 0);
    const dc = Math.min(Math.max(d.discType === 'amt' ? num(d.discValue) : sub * num(d.discValue) / 100, 0), sub); return sub - dc; };
  const nk = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const progOfDoc = d => ({term: 't2t', fast: 'fast', hol: 'hol'})[d.tt] || (/marathon/i.test((d.tt || '') + ' ' + (d.prog || '')) ? 'mara' : /drill/i.test((d.tt || '') + ' ' + (d.prog || '')) ? 'drill' : 't2t');
  const lvOf = l => { const n = +String(l || '').replace(/\D/g, ''); if(/a ?level|as\b/i.test(l || '')) return 'as'; if(/igcse/i.test(l || '')) return 'ig'; if(/checkpoint|lower/i.test(l || '')) return n === 6 ? 'pri' : 'ls'; return n >= 12 ? 'as' : n >= 10 ? 'ig' : n >= 7 ? 'ls' : n ? 'pri' : 'ig'; };
  const yearOf = l => { const n = +((/year\s*(\d+)/i.exec(l || '') || [])[1] || 0); return n || null; };
  function actualByMonth(y, prog){ const A = Array(12).fill(0), from = isoM(y, 0), to = isoM(y, 11), byNum = {};
    if(prog && prog !== 'all') docs().filter(d => d.type === 'invoice').forEach(d => { byNum[String(d.number || '').trim().toUpperCase()] = progOfDoc(d); });
    docs().filter(d => d.type === 'receipt').forEach(r => { const m = String(r.date || '').slice(0, 7); if(m < from || m > to) return; if(prog && prog !== 'all' && byNum[String(r.ref || '').trim().toUpperCase()] !== prog) return; A[monOf(r.date)] += num(r.received); }); return A; }
  const rates = () => { const R = window.TPAY ? TPAY.rules(store.get('lhq_pay', {}) || {}) : {}; return {inp: +R.inp || 8000, onl: +R.onl || 7000, ginp: +R.ginp || 12000, gonl: +R.gonl || 10000}; };
  /* renewal: tuition periods that ended in the last year, and how many had a later invoice */
  function renewalRate(t){ const inv = docs().filter(d => d.type === 'invoice' && d.periodEnd), y1 = HD.addDays(t, -365); let ended = 0, kept = 0;
    inv.filter(d => d.periodEnd < t && d.periodEnd >= y1).forEach(d => { ended++; if(inv.some(x => x !== d && nk(x.student) === nk(d.student) && (x.periodStart || x.date || '') >= d.periodEnd.slice(0, 7))) kept++; });
    return {v: ended ? Math.round(kept / ended * 100) : null, n: ended}; }
  function convRate(){ const Q = docs().filter(d => d.type === 'quote'), I = new Set(docs().filter(d => d.type === 'invoice' && d.ref).map(d => String(d.ref).trim().toLowerCase()));
    return {v: Q.length ? Math.round(Q.filter(q => I.has(String(q.number || '').trim().toLowerCase())).length / Q.length * 100) : null, n: Q.length}; }

  /* ---------- the starting bricks, from today's cards ---------- */
  const V0 = (fee, sb, sw) => ({st: 0, sb, sw, fee});
  function seed(t){ const cards = docs().filter(d => d.type === 'card' && d.periodEnd >= t), inv = docs().filter(d => d.type === 'invoice' && Array.isArray(d.items));
    const costs = {}; inv.forEach(d => d.items.forEach(it => { const c = num(it.cost), n = num(it.sessions); if(c && n > 1) { const k = lvOf(d.level); (costs[k] = costs[k] || []).push(c); } }));
    /* fee a session = an invoice line’s cost (lines are priced a session; one-off programme lines are left out) */
    const avgC = k => costs[k] && costs[k].length ? Math.round(costs[k].reduce((a, b) => a + b, 0) / costs[k].length / 500) * 500 : 0;
    const P = {};
    PG.forEach(p => { const mine = cards.filter(c => progOfDoc(c) === p.id), rows = [];
      lvlsOf(p.id).forEach(([k, , , , fee0]) => { const L = p.subj ? [] : mine.filter(c => lvOf(c.level) === k), fee = avgC(k) || fee0;
        const side = on => { const S = L.map(c => (c.subjects || []).filter(x => x.name && (on ? x.how === 'onl' : x.how !== 'onl'))).filter(a => a.length);
          const sb = S.length ? S.reduce((a, x) => a + x.length, 0) / S.length : (p.subj ? 1 : k === 'ig' ? 4 : 3), sw = S.length ? S.reduce((a, x) => a + x.reduce((b, y) => b + (y.days || []).length, 0) / x.length, 0) / S.length : 2;
          return {st: S.length, sb: Math.round(sb * 10) / 10 || 1, sw: Math.max(1, Math.round(sw)), fee: on ? Math.round(fee * .85 / 500) * 500 : fee}; };
        rows.push({id: k, lv: k, lock: false, i: side(false), o: side(true)}); });
      P[p.id] = {mo: p.mo.slice(), grp: p.grp, onl: p.onl, rows, split: {}}; });
    return {fy: fyStart(t), goal: {inc: 0, prof: 0}, goals: {}, P, mix: {t2t: 60, fast: 25, hol: 15, drill: 0, mara: 0},
      A: {ren: null, conv: null, cpn: 31000, hrs: 650, hpt: 60, rooms: 3, other: 1500000}, at: Date.now(), v2: 1}; }
  /* bricks saved before 20 Dec: one row with an online % → an in-person row; the fee number is kept as the fee a session */
  function migrate(D){ if(!D || !D.P) return D; D.goals = D.goals || {};
    PG.forEach(p => { const pr = D.P[p.id] = D.P[p.id] || {mo: p.mo.slice(), grp: p.grp, rows: [], split: {}}; if(pr.onl == null) pr.onl = p.onl; pr.split = pr.split || {};
      const conv = r => { if(r.i) return r; const fee = +r.fee || 8000; /* the old fee came from invoice lines, which are priced a session */
        return {st: undefined, i: {st: +r.st || 0, sb: +r.sb || 1, sw: +r.sw || 1, fee}, o: {st: 0, sb: +r.sb || 1, sw: +r.sw || 1, fee: Math.round(fee * .85 / 500) * 500}}; };
      const want = lvlsOf(p.id).map(l => l[0]);
      pr.rows = want.map(k => { const old = pr.rows.find(r => r.lv === k); if(!old) return {id: k, lv: k, lock: false, i: V0(LVK[k][4], p.subj ? 1 : 3, 2), o: V0(Math.round(LVK[k][4] * .85 / 500) * 500, p.subj ? 1 : 3, 2)};
        const c = conv(old), r = {id: k, lv: k, lock: !!old.lock, i: c.i, o: c.o}; if(old.yrs) r.yrs = old.yrs.map(y => { const cy = conv(y); return {id: y.id, y: y.y, i: cy.i, o: cy.o}; }); return r; }); });
    D.v2 = 1; return D; }

  /* ---------- the model ---------- */
  /* every brick, in person and (where the programme allows it) online, by level or by Year */
  function leaves(pr, pid){ const out = [], md = pr.onl ? ['i', 'o'] : ['i'];
    pr.rows.forEach((r, ri) => { if(pr.split[r.lv] && r.yrs) r.yrs.forEach((y, yi) => md.forEach(m => out.push({key: `${r.id}:${y.id}:${m}`, ri, yi, m, lv: r.lv, y: y.y, v: y[m] || V0(0, 1, 1), lock: r.lock})));
      else md.forEach(m => out.push({key: `${r.id}:${m}`, ri, yi: -1, m, lv: r.lv, v: r[m] || V0(0, 1, 1), lock: r.lock})); });
    return out; }
  const progs = prog => !prog || prog === 'all' ? PG : PG.filter(p => p.id === prog);
  function model(D, scen, prog){ const k = SCEN[scen || 'exp'] || 1, R = rates(), A = D.A || {}, ren = (A.ren != null ? A.ren : (D._ren != null ? D._ren : 76)) / 100;
    const out = {P: {}, inc: Array(12).fill(0), cost: Array(12).fill(0), hrs: Array(12).fill(0), inpH: Array(12).fill(0), st: Array(12).fill(0)};
    progs(prog).forEach(p => { const pr = D.P[p.id]; if(!pr) return; const o = out.P[p.id] = {inc: Array(12).fill(0), cost: Array(12).fill(0), hrs: Array(12).fill(0), st: Array(12).fill(0), rows: {}}, w = p.unit === 'wk' ? WK : 1, grp = Math.max(1, +pr.grp || 1);
      leaves(pr, p.id).forEach(L => { const v = L.v, st = (+v.st || 0) * k, sb = p.subj ? 1 : (+v.sb || 0), sw = +v.sw || 0, fee = +v.fee || 0;
        const wk = st * sb * sw * fee, inc = wk * w, ses = st * sb * sw * w / grp, rate = grp > 1 ? (L.m === 'o' ? R.gonl : R.ginp) : (L.m === 'o' ? R.onl : R.inp), cost = ses * rate, hrs = ses * LEN;
        o.rows[L.key] = {wk: p.unit === 'wk' ? wk : null, inc, cost, hrs, m: inc ? (inc - cost) / inc * 100 : null, nw: Math.round((+v.st || 0) * (1 - ren) * 10) / 10, st};
        pr.mo.forEach((on1, i) => { if(!on1) return; o.inc[i] += inc; o.cost[i] += cost; o.hrs[i] += hrs; o.st[i] += st; if(L.m === 'i') out.inpH[i] += hrs; }); });
      for(let i = 0; i < 12; i++){ out.inc[i] += o.inc[i]; out.cost[i] += o.cost[i]; out.hrs[i] += o.hrs[i]; out.st[i] += o.st[i]; } });
    out.other = (+A.other || 0) * (prog && prog !== 'all' ? progShare(D, prog) : 1); return out; }
  const sum = (a, x, y) => a.slice(x, y + 1).reduce((s, v) => s + v, 0);
  const profOf = (M, a, b) => sum(M.inc, a, b) - sum(M.cost, a, b) - M.other * (b - a + 1);
  /* other costs are shared by programmes in proportion to their income */
  function progShare(D, prog){ const M = model(D, 'exp', 'all'), tot = sum(M.inc, 0, 11); return tot ? sum((M.P[prog] || {inc: [0]}).inc, 0, 11) / tot : 1 / PG.length; }
  /* goals: a programme's own goal, else its share (by your mix) of what the year's goal leaves; All = their total */
  function goalsOf(D){ const own = D.goals || {}, G = +(D.goal || {}).inc || 0, mineSum = PG.reduce((s, p) => s + (+own[p.id] || 0), 0), rest = Math.max(0, G - mineSum);
    const free = PG.filter(p => !(+own[p.id])), mixT = free.reduce((s, p) => s + (+(D.mix || {})[p.id] || 0), 0);
    const M = model(D, 'exp', 'all'), incT = free.reduce((s, p) => s + sum((M.P[p.id] || {inc: [0]}).inc, 0, 11), 0), out = {};
    PG.forEach(p => { out[p.id] = +own[p.id] ? {v: +own[p.id], own: true} : {v: rest * (mixT ? (+(D.mix || {})[p.id] || 0) / mixT : incT ? sum((M.P[p.id] || {inc: [0]}).inc, 0, 11) / incT : 1 / free.length), own: false}; });
    return out; }
  function goalBy(D, prog){ const g = goalsOf(D), M = model(D, 'exp', 'all'), out = Array(12).fill(0);
    progs(prog).forEach(p => { const inc = (M.P[p.id] || {}).inc || Array(12).fill(0), tot = sum(inc, 0, 11), on = (D.P[p.id] || {}).mo || p.mo, n = on.filter(Boolean).length || 12;
      for(let i = 0; i < 12; i++) out[i] += tot ? g[p.id].v * inc[i] / tot : on[i] ? g[p.id].v / n : 0; });
    return out; }
  const goalProf = (D, prog) => { const G = +(D.goal || {}).inc || 0, P = +(D.goal || {}).prof || 0, g = goalsOf(D), part = progs(prog).reduce((s, p) => s + g[p.id].v, 0); return G ? P * part / G : 0; };

  /* ---------- state ---------- */
  let RAW = null, loading = false, failAt = 0, DR = null, dirty = false, UI = {per: 'q', at: null, scen: 'exp', open: 't2t', gapBy: 'mix', prog: 'all', hide: true, colsOpen: false};
  const colKey = () => 'lhq_pjcols_' + (ME().id || ''), cols = () => { try{ const c = JSON.parse(localStorage.getItem(colKey()) || 'null'); return Array.isArray(c) && c.length ? c : COLDEF; }catch(e){ return COLDEF; } };
  async function load(force){ if(loading || (!force && RAW) || Date.now() - failAt < 15000) return; loading = true;
    try{ RAW = await hub.api('plan'); DR = null; }catch(x){ failAt = Date.now(); RAW = RAW || {err: x.message}; } loading = false; re(); }
  const recs = () => ((RAW && RAW.plan) || {});
  const vers = () => Object.entries(recs()).filter(([k]) => /^projv:/.test(k)).map(([, v]) => v).filter(Boolean).sort((a, b) => a.v - b.v);
  let hubAt = -1;
  function draft(){ const t = t0(); if(!DR){ const r = recs().proj; DR = r && r.P ? migrate(JSON.parse(JSON.stringify(r))) : seed(t); hubAt = -1; }
    /* the Hub's own renewal and conversion figures, worked out again whenever the documents change */
    const n = (HD.saved || []).length; if(n !== hubAt){ hubAt = n; const rr = renewalRate(t), cv = convRate(); DR._ren = rr.v; DR._renN = rr.n; DR._conv = cv.v; DR._convN = cv.n; }
    return DR; }
  const agreed = () => { const V = vers(); return V.length ? V[V.length - 1] : null; };
  const planSrc = () => { const a = agreed(); return a ? migrate(Object.assign(JSON.parse(JSON.stringify(a.snap)), {_ren: draft()._ren, _conv: draft()._conv})) : draft(); };
  async function save(){ const D = draft(), rec = JSON.parse(JSON.stringify(D)); Object.keys(rec).filter(k => k[0] === '_').forEach(k => delete rec[k]); rec.at = Date.now();
    try{ await hub.api('plan', {method: 'POST', body: JSON.stringify({action: 'put', key: 'lhq_bplan', id: 'proj', rec})}); dirty = false; toast('Saved'); RAW.plan = Object.assign({}, RAW.plan, {proj: rec}); re(); }
    catch(x){ toast(x.message || 'Couldn\'t save.'); } }
  async function agree(){ const D = draft(), v = (agreed() ? agreed().v : 0) + 1, snap = JSON.parse(JSON.stringify(D)); Object.keys(snap).filter(k => k[0] === '_').forEach(k => delete snap[k]);
    try{ await hub.api('plan', {method: 'POST', body: JSON.stringify({action: 'put', key: 'lhq_bplan', id: 'projv:' + v, rec: {v, at: Date.now(), by: ME().name, snap}})});
      await hub.api('plan', {method: 'POST', body: JSON.stringify({action: 'put', key: 'lhq_bplan', id: 'proj', rec: Object.assign(snap, {at: Date.now()})})}); dirty = false; toast(`Version ${v} agreed`); await load(true); }
    catch(x){ toast(x.message || 'Couldn\'t.'); } }

  /* ---------- drawing ---------- */
  const CSS = `<style>.pj-pills{display:flex;gap:6px;flex-wrap:wrap;align-items:center}.pj-tabs{display:flex;flex-wrap:wrap;gap:2px;border-bottom:1px solid var(--line);margin:12px 0 10px}.pj-tabs a{padding:9px 10px;font-weight:800;font-size:13.5px;color:var(--muted);text-decoration:none;border-bottom:2px solid transparent;white-space:nowrap}.pj-tabs a.on{color:var(--ink,var(--text));border-color:var(--accent)}
.pj-row{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));margin-bottom:10px}.pj-k{border:1px solid var(--line);border-radius:14px;background:var(--card,var(--surface));padding:12px 14px;min-width:0}.pj-k .k{font-size:11px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:var(--muted)}.pj-k .v{font-size:22px;font-weight:800;margin:4px 0 2px}.pj-k .v small{font-size:12px;color:var(--muted);margin-right:4px}.pj-k .s{font-size:12.5px;color:var(--muted)}
.pj-dn{color:var(--rd);font-weight:800}.pj-up{color:var(--ok,#1f8a5b);font-weight:800}.pj-bar{display:flex;height:20px;border-radius:7px;overflow:hidden;background:var(--line2,#eef0f3);margin:8px 0 6px}.pj-bar i{display:block;height:100%}.pj-lg{display:flex;gap:6px 14px;flex-wrap:wrap;font-size:12px;color:var(--muted);font-weight:700}.pj-lg b{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:5px;vertical-align:-1px}
.pj-t{width:100%;border-collapse:collapse;font-size:13px}.pj-t th{font-size:10.5px;text-transform:uppercase;letter-spacing:.04em;color:var(--muted);text-align:right;padding:6px 5px;border-bottom:1px solid var(--line);white-space:nowrap}.pj-t th:first-child,.pj-t td:first-child{text-align:left}.pj-t td{padding:6px 5px;border-bottom:1px solid var(--line2,var(--line));text-align:right;white-space:nowrap}.pj-t tr.sub td:first-child{padding-left:18px;color:var(--muted)}.pj-t tr.lvl td{font-weight:800}
.pj-in{width:64px;padding:5px 6px;border:1px solid var(--line);border-radius:7px;font:inherit;text-align:right;background:var(--surface);color:inherit}.pj-in.w{width:110px}.pj-scroll{overflow-x:auto}.pj-pg{border:1px solid var(--line);border-radius:14px;margin-top:10px;background:var(--card,var(--surface));overflow:hidden}.pj-pg>.h{display:flex;align-items:center;gap:10px;padding:12px 14px;font-weight:800;cursor:pointer;flex-wrap:wrap}.pj-pg>.h small{font-weight:700;color:var(--muted)}.pj-pg>.h .r{margin-left:auto;font-size:13px}.pj-pg .b{padding:0 14px 12px}
.pj-dot{width:10px;height:10px;border-radius:50%;flex:none}.pj-lk{background:none;border:0;cursor:pointer;color:var(--muted);padding:0 2px;font-size:13px}.pj-lk.on{color:var(--accent)}.pj-ln{font-size:12px;font-weight:800;color:var(--accent);background:none;border:0;cursor:pointer;padding:0 0 0 6px}.pj-ln.off{color:var(--muted)}
.pj-mo{display:flex;gap:3px;flex-wrap:wrap;margin:4px 0 10px}.pj-mo button{border:1px solid var(--line);background:var(--surface);border-radius:7px;padding:3px 6px;font:inherit;font-size:11.5px;font-weight:800;color:var(--muted);cursor:pointer}.pj-mo button.on{background:var(--accent);border-color:var(--accent);color:#fff}
.pj-wk .it2{display:flex;gap:12px;align-items:flex-start;padding:9px 0;border-top:1px solid var(--line2,var(--line))}.pj-wk .it2:first-of-type{border-top:0}.pj-wk .it2 b{font-size:19px;min-width:52px}.pj-wk small{display:block;color:var(--muted);font-size:12.5px}
.pj-warn{border-left:4px solid var(--rd);background:var(--hover,rgba(0,0,0,.04));border-radius:10px;padding:9px 12px;font-size:13px;margin-top:8px}.pj-warn.am{border-color:#f0b429}.pj-tag{font-size:11px;font-weight:800;border-radius:20px;padding:2px 8px;white-space:nowrap}.pj-tag.g{background:#e3f4ea;color:#1f6b46}.pj-tag.a{background:#fdf1d6;color:#8a5a00}.pj-tag.r{background:#fbe3e0;color:#9b2c20}.pj-tag.x{background:var(--hover,#eef0f3);color:var(--muted)}
[data-theme=dark] .pj-tag.g{background:#173a2a;color:#8fd6b0}[data-theme=dark] .pj-tag.a{background:#3a2e12;color:#f2c96b}[data-theme=dark] .pj-tag.r{background:#3d1d1a;color:#f2a69b}
.pj-sens .r2x{display:grid;grid-template-columns:minmax(0,190px) 1fr 70px;gap:10px;align-items:center;padding:6px 0;font-size:13px}.pj-sens .tt{height:11px;border-radius:4px;background:#1f8a5b}</style>`;
  const pill = (attr, cur, v, l) => `<button type="button" class="chip${cur === v ? ' on' : ''}" ${attr}="${v}">${l}</button>`;
  const kc = (k, v, s, money) => `<div class="pj-k"><div class="k">${k}</div><div class="v">${money ? '<small>MWK</small>' : ''}${v}</div><div class="s">${s || ''}</div></div>`;
  function head(tab){ const D = draft(), y = D.fy, A = agreed(), at = UI.at == null ? monOf(t0()) : UI.at, [a, b] = range(UI.per, at);
    return `${CSS}<a class="crumb" href="#plan">‹ Plan</a><div class="ph"><div class="tt"><h1>Projections</h1><p>${fyLabel(y)} plan, Sep–Aug · ${A ? `version ${A.v}, agreed ${new Date(A.at).toLocaleDateString('en-GB', {day: 'numeric', month: 'short'})}` : 'not agreed yet'}${dirty ? ' · unsaved changes' : ''}</p></div>
      ${isDir() ? `<div class="acts">${dirty ? '<button type="button" class="btn" data-pjsave>Save</button>' : ''}<button type="button" class="btn n" data-pjagree>${A ? 'Agree as version ' + (A.v + 1) : 'Agree as version 1'}</button></div>` : ''}</div>
      <div class="pj-pills" style="margin-bottom:10px">${[['all', 'All programmes', '']].concat(PG.map(p => [p.id, p.n, p.c])).map(([k, l, c]) => `<button type="button" class="chip${UI.prog === k ? ' on' : ''}" data-pjprog="${k}">${c ? `<i class="pj-dot" style="display:inline-block;width:8px;height:8px;margin-right:6px;background:${c}"></i>` : ''}${l}</button>`).join('')}</div>
      <div class="pj-pills">${Object.entries(PER).map(([k, [l]]) => pill('data-pjper', UI.per, k, l)).join('')}<button type="button" class="btn sm" data-pjat="-1" aria-label="Earlier">‹</button><b style="font-size:13.5px">${rangeL(UI.per, a, b, y)}</b><button type="button" class="btn sm" data-pjat="1" aria-label="Later">›</button>
        <span style="margin-left:auto"></span>${[['low', 'Low'], ['exp', 'Expected'], ['high', 'High']].map(([k, l]) => pill('data-pjscen', UI.scen, k, l)).join('')}</div>
      <div class="pj-tabs">${[['', 'Overview'], ['bricks', 'Bricks'], ['cap', 'Capacity and cash'], ['ass', 'Assumptions']].map(([k, l]) => `<a href="#proj${k ? '/' + k : ''}" class="${tab === k ? 'on' : ''}">${l}</a>`).join('')}</div>`; }
  const per = () => { const at = UI.at == null ? monOf(t0()) : UI.at; return range(UI.per, at); };

  /* secured (invoices for the period) and likely (renewals of periods that end before it ends) */
  function cover(a, b, prog){ const y = draft().fy, A0 = isoM(y, a) + '-01', B0 = isoM(y, b) + '-31', inv = docs().filter(d => d.type === 'invoice' && d.periodStart && d.periodEnd && (!prog || prog === 'all' || progOfDoc(d) === prog));
    const mths = (s, e2) => Math.max(1, Math.round((new Date(e2) - new Date(s)) / (30.4 * 864e5)));
    let sec = 0, lik = 0; const ren = (draft().A.ren != null ? draft().A.ren : draft()._ren != null ? draft()._ren : 76) / 100;
    inv.forEach(d => { const tot = totOf(d), m = mths(d.periodStart, d.periodEnd), mo = tot / m;
      const s = d.periodStart > A0 ? d.periodStart : A0, e2 = d.periodEnd < B0 ? d.periodEnd : B0; if(s <= e2) sec += mo * Math.max(0, Math.round((new Date(e2) - new Date(s)) / (30.4 * 864e5)) || (s <= e2 ? 1 : 0));
      const later = inv.some(x => x !== d && nk(x.student) === nk(d.student) && x.periodStart >= d.periodEnd.slice(0, 7));
      if(!later && d.periodEnd >= A0 && d.periodEnd < B0) lik += mo * ren * Math.max(0, Math.round((new Date(B0) - new Date(d.periodEnd)) / (30.4 * 864e5))); });
    return {sec, lik}; }
  function chart(M, G, ACT, D){ const X = i => 46 + i * 46, mx = Math.max(1, ...M.inc, ...G, ...ACT) * 1.12, Y = v => 200 - v / mx * 180;
    let s = `<svg viewBox="0 0 600 230" width="100%" height="230" role="img" aria-label="Money in by month">`;
    [0, .25, .5, .75, 1].forEach(f => { const v = mx * f; s += `<line x1="34" x2="596" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line2,#eef0f3)"/><text x="0" y="${Y(v) + 4}" font-size="10" fill="var(--muted)">${mk(v)}</text>`; });
    for(let i = 0; i < 12; i++){ let y0 = 200; PG.filter(p => M.P[p.id]).forEach(p => { const v = ((M.P[p.id] || {}).inc || [])[i] || 0, h = v / mx * 180; if(h > .5){ s += `<rect x="${X(i) - 14}" y="${y0 - h}" width="28" height="${h}" fill="${p.c}" rx="2"><title>${p.n} · ${MON[i]} · MWK ${mk(v)}</title></rect>`; y0 -= h; } });
      s += `<text x="${X(i)}" y="218" font-size="10" fill="var(--muted)" text-anchor="middle">${MON[i]}</text>`; }
    if(G.some(v => v)) s += `<polyline fill="none" stroke="#c0392b" stroke-width="2" stroke-dasharray="5 4" points="${G.map((v, i) => `${X(i)},${Y(v)}`).join(' ')}"/>`;
    const now = D.fy === fyStart(t0()) ? monOf(t0()) : 11, AL = ACT.slice(0, now + 1);
    s += `<polyline fill="none" stroke="var(--ink,#14213d)" stroke-width="2.5" points="${AL.map((v, i) => `${X(i)},${Y(v)}`).join(' ')}"/>` + AL.map((v, i) => `<circle cx="${X(i)}" cy="${Y(v)}" r="3.5" fill="var(--ink,#14213d)"><title>Actual · ${MON[i]} · MWK ${mk(v)}</title></circle>`).join('');
    return s + `</svg><div class="pj-lg">${PG.filter(p => M.P[p.id]).map(p => `<span><b style="background:${p.c}"></b>${p.n}</span>`).join('')}<span><b style="background:#c0392b"></b>Goal</span><span><b style="background:var(--ink,#14213d)"></b>Actual</span></div>`; }

  function overview(){ const D = draft(), P0 = planSrc(), pg = UI.prog, M = model(P0, UI.scen, pg), F = model(D, UI.scen, pg), [a, b] = per(), y = D.fy, ACT = actualByMonth(y, pg), now = monOf(t0());
    const G = goalBy(P0, pg), goal = sum(G, a, b), plan = sum(M.inc, a, b), past = Math.min(b, now - 1);
    const fc = (past >= a ? sum(ACT, a, past) : 0) + sum(F.inc, Math.max(a, past + 1), b), prof = profOf(M, a, b), gpY = goalProf(P0, pg), gY = sum(G, 0, 11), gpPer = gpY && gY ? gpY * goal / gY : 0;
    const C = cover(a, b, pg), sec = Math.min(plan, C.sec), lik = Math.min(Math.max(0, plan - sec), C.lik), find = Math.max(0, plan - sec - lik), gap = Math.max(0, goal - plan), T = Math.max(goal, plan, 1);
    const w = v => (v / T * 100).toFixed(1) + '%';
    let h = head('') + `<div class="pj-row">${kc('Goal · ' + rangeL(UI.per, a, b, y), goal ? mk(goal) : '–', goal ? (pg === 'all' ? `the programmes added up · profit goal MWK ${mk(gpPer)}` : goalsOf(P0)[pg].own ? `your goal for ${PGK[pg].n}` : `${PGK[pg].n}’s share, from your mix`) : isDir() ? '<a href="#proj/ass">Set the year’s goal</a>' : 'No goal set', true)}
      ${kc('Plan (bricks)', mk(plan), goal ? (gap ? `<span class="pj-dn">MWK ${mk(gap)} short</span> of the goal` : '<span class="pj-up">Covers the goal</span>') : 'what the bricks add up to', true)}
      ${kc('Forecast', mk(fc), 'actual so far + bricks left', true)}${kc('Profit in plan', mk(prof), `${pct(plan ? prof / plan * 100 : null)} margin${gpPer ? ' · goal ' + mk(gpPer) : ''}`, true)}</div>
      <div class="pj-k" style="margin-bottom:10px"><div class="k">How the ${goal ? 'goal' : 'plan'} is covered</div><div class="pj-bar"><i style="width:${w(sec)};background:#1f8a5b"></i><i style="width:${w(lik)};background:#f0b429"></i><i style="width:${w(find)};background:#3b82c4"></i><i style="width:${w(gap)};background:repeating-linear-gradient(45deg,#c0392b44 0 6px,transparent 6px 12px)"></i></div>
        <div class="pj-lg"><span><b style="background:#1f8a5b"></b>Secured · MWK ${mk(sec)} · invoiced for these months</span><span><b style="background:#f0b429"></b>Likely · ${mk(lik)} · renewals at ${pct(D.A.ren != null ? D.A.ren : D._ren != null ? D._ren : 76)}</span><span><b style="background:#3b82c4"></b>To find · ${mk(find)} · new students in the bricks</span>${gap ? `<span><b style="background:#c0392b55"></b>Gap · ${mk(gap)} · in no brick yet</span>` : ''}</div></div>
      ${pg === 'all' && goal ? `<div class="pj-k" style="margin-bottom:10px"><div class="k">Goals by programme · ${rangeL(UI.per, a, b, y)}</div><div class="pj-row" style="margin:8px 0 0">${PG.map(p => { const gp = sum(goalBy(P0, p.id), a, b), pl = sum(model(P0, UI.scen, p.id).inc, a, b); return `<div class="pj-k" style="padding:9px 11px"><div class="k" style="display:flex;gap:6px;align-items:center"><i class="pj-dot" style="background:${p.c}"></i>${p.n}</div><div class="v" style="font-size:17px"><small>MWK</small>${mk(gp)}</div><div class="s">${goalsOf(P0)[p.id].own ? 'your goal' : 'from the mix'} · plan ${mk(pl)}${pl < gp ? ' <span class="pj-dn">short</span>' : ''}</div></div>`; }).join('')}</div></div>` : ''}
      <div class="pj-k" style="margin-bottom:10px"><div class="k">Money in by month · plan${pg === 'all' ? ' by programme' : ''}, goal and actual</div>${chart(M, G, ACT, D)}</div>`;
    h += week(M, now, pg) + `<p class="note">Low and High move every brick’s students by ${Math.round((1 - SCEN.low) * 100)}%. Actual is money received (receipts).</p>`;
    return h; }
  /* this week: what keeps the plan on track */
  function week(M, now, prog){ const t = t0(), D = draft(), y = D.fy, cards = docs().filter(d => d.type === 'card' && d.periodStart <= t && d.periodEnd >= t);
    const act = {}; PG.forEach(p => act[p.id] = new Set(cards.filter(c => progOfDoc(c) === p.id).map(c => nk(c.student))).size);
    const rows = progs(prog).filter(p => (D.P[p.id] || {}).mo && D.P[p.id].mo[now]).map(p => ({p, plan: Math.round(((M.P[p.id] || {}).st || [])[now] || 0), have: act[p.id]}));
    const short = rows.reduce((s, r) => s + Math.max(0, r.plan - r.have), 0), dl = new Date(t), left = Math.max(1, Math.ceil((new Date(dl.getFullYear(), dl.getMonth() + 1, 0).getDate() - dl.getDate() + 1) / 7));
    const enrol = Math.ceil(short / left), conv = (D.A.conv != null ? D.A.conv : D._conv != null ? D._conv : 45) / 100, quotes = Math.ceil(enrol / Math.max(.05, conv));
    const inv = docs().filter(d => d.type === 'invoice' && d.periodEnd), soon = inv.filter(d => d.periodEnd >= t && d.periodEnd <= HD.addDays(t, 21) && !inv.some(x => x !== d && nk(x.student) === nk(d.student) && x.periodStart >= d.periodEnd.slice(0, 7)));
    const quoted = soon.filter(d => docs().some(q => q.type === 'quote' && nk(q.student) === nk(d.student) && (q.date || '') >= HD.addDays(d.periodEnd, -30))).length;
    let due = 0, n = 0, late = 0; const wkEnd = HD.addDays(t, 6);
    docs().filter(d => d.type === 'invoice').forEach(d => { const tot = totOf(d), paid = Math.max(num(d.paid), ...docs().filter(r => r.type === 'receipt' && String(r.ref || '').trim().toUpperCase() === String(d.number || '').trim().toUpperCase()).map(r => num(r.prevPaid) + num(r.received)), 0);
      const R = window.PAYPLAN && tot - paid > .5 ? PAYPLAN.rows(d, tot, t) : null; if(!R) return; PAYPLAN.mark(R, paid); R.filter(x => !x.paid && x.due && x.due <= wkEnd).forEach(x => { due += x.left != null ? x.left : x.amt; n++; if(x.due < t) late++; }); });
    const it = (v, t1, s) => `<div class="it2"><b>${v}</b><div><strong>${t1}</strong><small>${s}</small></div></div>`;
    return `<div class="h2">This week · to stay on the plan</div><div class="pj-row"><div class="pj-k pj-wk">${it(enrol, 'New enrolments this week', `${short} short of this month’s plan · ${left} week${left > 1 ? 's' : ''} left`)}${it(quotes, 'Quotes to send', `at your ${pct(conv * 100)} quote-to-invoice rate`)}${it(soon.length, 'Renewals due', `periods ending in the next 3 weeks · ${soon.length - quoted} not quoted yet`)}${it(mk(due), 'Cash due', `${n} instalment${n === 1 ? '' : 's'}${late ? ` · <span class="pj-dn">${late} late</span>` : ''}`)}</div>
      <div class="pj-k"><div class="k">Students against plan · ${MON[now]}</div>${rows.map(r => `<div style="padding:7px 0;border-top:1px solid var(--line2,var(--line))"><div style="display:flex;justify-content:space-between;font-size:13.5px"><b>${r.p.n}</b><span>${r.have} of ${r.plan}${r.have < r.plan * .9 ? ' <span class="pj-tag a">behind</span>' : ''}</span></div><div class="pj-bar" style="height:7px;margin:5px 0 0"><i style="width:${Math.min(100, r.plan ? r.have / r.plan * 100 : 100)}%;background:${r.p.c}"></i></div></div>`).join('') || '<p class="note">No programme runs this month in the plan.</p>'}</div></div>`; }

  /* ---------- Bricks ---------- */
  function bricks(){ const D = draft(), ed = isDir(), [a, b] = per(), C = cols(), show = k => C.includes(k);
    let h = head('bricks') + `<div class="pj-pills" style="margin:0 0 8px"><button type="button" class="chip${UI.hide ? ' on' : ''}" data-pjhide>Hide empty rows</button><span style="margin-left:auto"></span><button type="button" class="btn sm" data-pjcols>Columns ▾</button></div>`
      + (UI.colsOpen ? `<div class="pj-k" style="margin-bottom:10px"><div class="k">Columns · saved for you</div><div class="pj-pills" style="margin-top:8px">${COLS.map(([k, l]) => `<button type="button" class="chip${show(k) ? ' on' : ''}" data-pjcol="${k}">${l}</button>`).join('')}</div></div>` : '');
    progs(UI.prog).forEach(p => { const pr = D.P[p.id], M = model(D, 'exp', p.id), o = M.P[p.id] || {inc: Array(12).fill(0), cost: Array(12).fill(0), st: [0], rows: {}}, open = UI.prog !== 'all' || UI.open === p.id, inc = sum(o.inc, a, b), cost = sum(o.cost, a, b), st = Math.round(Math.max(0, ...o.st));
      const mos = pr.mo.slice(a, b + 1).filter(Boolean).length;
      h += `<div class="pj-pg"><div class="h" ${UI.prog === 'all' ? `data-pjopen="${p.id}"` : ''}><span class="pj-dot" style="background:${p.c}"></span>${p.n}<small>· ${st} students · ${p.note}</small><span class="r">MWK ${mk(inc)} in ${PER[UI.per][0].toLowerCase()} · ${pct(inc ? (inc - cost) / inc * 100 : null)} margin${UI.prog === 'all' ? (open ? ' ▾' : ' ›') : ''}</span></div>`;
      if(!open){ h += '</div>'; return; }
      const cl = C.filter(k => !(p.subj && k === 'sb') && !(k === 'wk' && p.unit !== 'wk')), lab = {st: 'Students', sb: 'Subjects', sw: p.ul, fee: 'Fee a session', wk: 'A week', mo: 'A month', per: 'In ' + PER[UI.per][0].toLowerCase(), mg: 'Margin', hrs: 'Hours a month', nw: 'New a term'};
      const inp = (path, v, w) => ed ? `<input class="pj-in${w ? ' w' : ''}" data-pjf="${path}" value="${e(v)}" inputmode="decimal">` : e(v);
      const cell = (k, L, x, path) => k === 'st' ? inp(path + '|st', L.v.st) : k === 'sb' ? inp(path + '|sb', L.v.sb) : k === 'sw' ? inp(path + '|sw', L.v.sw) : k === 'fee' ? inp(path + '|fee', L.v.fee, 1)
        : k === 'wk' ? `<span style="color:var(--muted)">${x.wk != null ? mk(x.wk) : '–'}</span>` : k === 'mo' ? `<b>${mk(x.inc)}</b>` : k === 'per' ? mk(x.inc * mos) : k === 'mg' ? pct(x.m) : k === 'hrs' ? Math.round(x.hrs || 0) : k === 'nw' ? (x.nw || 0) : '';
      const LL = leaves(pr, p.id), tag = m => `<span class="pj-tag ${m === 'o' ? 'g' : 'x'}" style="margin-left:6px">${MODE[m]}</span>`;
      h += `<div class="b"><div class="pj-mo">${MON.map((m, i) => `<button type="button" class="${pr.mo[i] ? 'on' : ''}" data-pjmo="${p.id}|${i}" ${ed ? '' : 'disabled'}>${m}</button>`).join('')}</div>
        <div class="pj-pills" style="margin:0 0 8px">${ed ? `<button type="button" class="chip${pr.onl ? ' on' : ''}" data-pjonl="${p.id}">Online allowed</button>` : ''}<span class="note">Students a session: ${inp(p.id + '|grp', pr.grp)}</span></div>
        <div class="pj-scroll"><table class="pj-t"><tr><th>Brick</th>${cl.map(k => `<th>${lab[k]}</th>`).join('')}</tr>`;
      pr.rows.forEach((r, ri) => { const L0 = LVK[r.lv], sp = !!(pr.split[r.lv] && r.yrs), mine = LL.filter(L => L.ri === ri), any = mine.some(L => +L.v.st > 0);
        if(UI.hide && !any) return;
        const tot = mine.reduce((s2, L) => s2 + ((o.rows[L.key] || {}).inc || 0), 0), stT = mine.reduce((s2, L) => s2 + (+L.v.st || 0), 0);
        const links = ed ? `<button type="button" class="pj-ln${r.lock ? '' : ' off'}" data-pjlock="${p.id}|${ri}">${r.lock ? 'Locked' : 'Lock'}</button>${L0[3] ? `<button type="button" class="pj-ln" data-pjsplit="${p.id}|${ri}">${sp ? 'Join' : 'Split by year'}</button>` : ''}` : r.lock ? ' <span class="pj-tag x">Locked</span>' : '';
        h += `<tr class="lvl"><td colspan="${cl.length + 1}">${L0[1]}${L0[2] ? ` (${L0[2]})` : ''}${links} <span style="color:var(--muted);font-weight:700">· ${stT} students · MWK ${mk(tot)} a month</span></td></tr>`;
        mine.forEach(L => { if(UI.hide && !(+L.v.st > 0) && any && sp) return; const x = o.rows[L.key] || {}, path = `${p.id}|${ri}|${L.yi}|${L.m}`;
          h += `<tr class="sub"><td>${L.y ? 'Year ' + L.y : ''}${tag(L.m)}</td>${cl.map(k => `<td>${cell(k, L, x, path)}</td>`).join('')}</tr>`; }); });
      h += `</table></div><p class="note" style="margin:8px 0 0">${p.unit === 'wk' ? 'A week = students × subjects × sessions a week × fee a session. A month = a week × 4.33.' : `A month = students × ${p.subj ? '' : 'subjects × '}${p.ul.toLowerCase()} × fee a session, in the months it runs.`} Only the boxes are typed. Margin takes off tutor pay at your session rates${pr.grp > 1 ? `, one tutor for up to ${pr.grp} students` : ''}. ${UI.hide ? 'Turn off Hide empty rows to fill in a level with no students yet.' : ''}</p></div></div>`; });
    return h + gapBlock(D); }

  /* close the gap: your mix, or capacity first (best margin until tutor hours run out) */
  function gapPlan(D){ const [a, b] = per(), pg = UI.prog, G = goalBy(planSrc(), pg), goal = sum(G, a, b), M = model(D, 'exp', pg), plan = sum(M.inc, a, b), gap = Math.max(0, goal - plan);
    if(!gap) return {gap: 0, adds: []};
    const unit = (p, L) => { const pr = D.P[p.id], mo = pr.mo.slice(a, b + 1).filter(Boolean).length; return mo ? (p.subj ? 1 : (+L.v.sb || 0)) * (+L.v.sw || 0) * (+L.v.fee || 0) * (p.unit === 'wk' ? WK : 1) * mo : 0; };
    const cand = p => { const pr = D.P[p.id]; let best = null; leaves(pr, p.id).forEach(L => { if(L.lock) return; const u = unit(p, L); if(u && (!best || (+L.v.st || 0) > (+best.L.v.st || 0))) best = {L, u}; }); return best; };
    const adds = []; let left = gap, P = progs(pg);
    if(UI.gapBy === 'mix'){ const tot = P.reduce((s2, p) => s2 + (+D.mix[p.id] || 0), 0) || 1;
      P.forEach(p => { const sh = P.length === 1 ? 1 : (+D.mix[p.id] || 0) / tot; if(!sh) return; const c = cand(p); if(!c) return; const n = Math.ceil(gap * sh / c.u); if(n > 0){ adds.push({p, L: c.L, n, inc: n * c.u}); left -= n * c.u; } }); }
    else { const cap = (+D.A.hrs || 650), hrsNow = Math.max(...model(D, 'exp', 'all').hrs.slice(a, b + 1)); let room = Math.max(0, cap - hrsNow);
      const mg = p => { const o = M.P[p.id] || {}, i = sum(o.inc || [0], 0, 11), c = sum(o.cost || [0], 0, 11); return i ? (i - c) / i : 0; };
      P.slice().sort((x, y) => mg(y) - mg(x)).forEach(p => { if(left <= 0) return; const c = cand(p); if(!c) return; const pr = D.P[p.id], h1 = (p.subj ? 1 : (+c.L.v.sb || 0)) * (+c.L.v.sw || 0) * (p.unit === 'wk' ? WK : 1) / Math.max(1, +pr.grp || 1) * LEN;
        const n = Math.min(Math.ceil(left / c.u), h1 ? Math.floor(room / h1) : 0); if(n > 0){ adds.push({p, L: c.L, n, inc: n * c.u}); left -= n * c.u; room -= n * h1; } }); }
    return {gap, adds, left: Math.max(0, left)}; }
  const addTo = (D, x, n) => { const r = D.P[x.p.id].rows[x.L.ri], v = x.L.yi >= 0 ? r.yrs[x.L.yi][x.L.m] : r[x.L.m]; v.st = (+v.st || 0) + n; };
  const leafName = x => `${LVK[x.L.lv][1]}${x.L.y ? ' Y' + x.L.y : ''} · ${MODE[x.L.m].toLowerCase()}`;
  function gapBlock(D){ const g = gapPlan(D), [a, b] = per(); if(!sum(goalBy(planSrc(), UI.prog), 0, 11)) return `<div class="h2">Close the gap</div><p class="note">Set the year’s income goal in Assumptions to see the gap.</p>`;
    if(!g.gap) return `<div class="h2">Close the gap</div><div class="pj-k"><span class="pj-up">The bricks cover the goal for ${rangeL(UI.per, a, b, D.fy)}.</span></div>`;
    const n = g.adds.reduce((s2, x) => s2 + x.n, 0), cpn = +D.A.cpn || 31000, P1 = JSON.parse(JSON.stringify(D)); g.adds.forEach(x => addTo(P1, x, x.n));
    const M = model(D, 'exp', 'all'), M1 = model(P1, 'exp', 'all'), dh = Math.max(...M1.hrs.slice(a, b + 1)) - Math.max(...M.hrs.slice(a, b + 1)), over = M1.hrs.map((h, i) => h > (+D.A.hrs || 650) && i >= a && i <= b ? MON[i] : '').filter(Boolean);
    return `<div class="h2">Close the gap · MWK ${mk(g.gap)} short in ${rangeL(UI.per, a, b, D.fy)}</div><div class="pj-row"><div class="pj-k"><div class="k">How to fill it</div><div class="pj-pills" style="margin:8px 0">${pill('data-pjgap', UI.gapBy, 'mix', 'Your mix')}${pill('data-pjgap', UI.gapBy, 'cap', 'Capacity first')}</div>
      ${UI.gapBy === 'mix' && UI.prog === 'all' ? `<table class="pj-t"><tr><th>Programme</th><th>Share</th><th>Adds</th></tr>${PG.map(p => { const x = g.adds.find(y => y.p === p); return `<tr><td>${p.n}</td><td>${isDir() ? `<input class="pj-in" data-pjmix="${p.id}" value="${+D.mix[p.id] || 0}" inputmode="numeric">%` : (+D.mix[p.id] || 0) + '%'}</td><td>${x ? `+${x.n} · ${leafName(x)}` : '–'}</td></tr>`; }).join('')}</table>`
        : `<table class="pj-t"><tr><th>Programme</th><th>Adds</th><th>Brings</th></tr>${g.adds.map(x => `<tr><td>${x.p.n}</td><td>+${x.n} · ${leafName(x)}</td><td>MWK ${mk(x.inc)}</td></tr>`).join('') || '<tr><td colspan="3">No room left in tutor hours.</td></tr>'}</table>`}
      ${isDir() && g.adds.length ? '<div class="acts" style="margin-top:8px"><button type="button" class="btn n" data-pjuse>Use these</button></div><p class="note">Nothing changes until “Use these”. Locked bricks stay as they are.</p>' : ''}</div>
      <div class="pj-k pj-wk"><div class="k">What that takes</div><div class="it2"><b>+${n}</b><div><strong>students</strong><small>across ${rangeL(UI.per, a, b, D.fy)}</small></div></div><div class="it2"><b>+${Math.round(dh)} h</b><div><strong>tutor hours a month, at the busiest</strong><small>${D.A.hrs || 650} h available</small></div></div><div class="it2"><b>+${mk(n * cpn)}</b><div><strong>marketing</strong><small>at MWK ${mk(cpn)} a new student</small></div></div>
      ${g.left > 1 ? `<div class="pj-warn"><b>Not reachable this way:</b> MWK ${mk(g.left)} still short. ${UI.gapBy === 'cap' ? 'Tutor hours run out first.' : 'Unlock a brick or change the mix.'} Add a tutor, a programme or a new stream.</div>` : ''}${over.length ? `<div class="pj-warn am">Over tutor hours in ${over.join(', ')}.</div>` : ''}</div></div>`; }

  /* ---------- Capacity and cash ---------- */
  function capPage(){ const D = draft(), M = model(planSrc(), UI.scen, UI.prog), A = D.A, cap = +A.hrs || 650, mx = Math.max(cap, ...M.hrs) * 1.1, rooms = +A.rooms || 3, roomH = rooms * 9 * 26;
    const bars = M.hrs.map((h, i) => `<div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:3px;height:160px;font-size:10.5px;color:var(--muted);font-weight:700"><span>${Math.round(h)}</span><i style="display:block;width:100%;border-radius:5px 5px 0 0;height:${h / mx * 130}px;background:${h > cap ? '#c0392b' : '#3b82c4'}" title="${MON[i]}: ${Math.round(h)} h"></i>${MON[i]}</div>`).join('');
    const peak = Math.max(...M.hrs), pi = M.hrs.indexOf(peak), hpt = +A.hpt || 60, tutors = new Set(docs().filter(d => d.type === 'card' && d.periodEnd >= t0()).flatMap(c => (c.subjects || []).map(x => nk(x.tutor))).filter(Boolean)).size;
    const free = M.hrs.map(h => cap - h), fi = free.indexOf(Math.max(...free)), inpPk = Math.max(...M.inpH);
    let h = head('cap') + `<div class="h2">Capacity · tutor hours a month${UI.prog === 'all' ? '' : ' for ' + PGK[UI.prog].n} · ${cap} h available in all</div><div class="pj-k"><div style="display:flex;gap:6px;align-items:flex-end">${bars}</div><div class="pj-lg" style="margin-top:6px"><span><b style="background:#3b82c4"></b>Fits</span><span><b style="background:#c0392b"></b>Over · ${M.hrs.map((x, i) => x > cap ? MON[i] : '').filter(Boolean).join(', ') || 'none'}</span></div></div>
      <div class="pj-row" style="margin-top:10px">${kc('Tutors needed', Math.ceil(peak / hpt), `at the peak (${MON[pi]}) at ${hpt} h each · ${tutors} teaching now`)}${kc('Spare hours', Math.round(Math.max(0, free[fi])) + ' h', `in ${MON[fi]} · a good month for extra groups`)}${kc('Rooms', pct(inpPk / roomH * 100), `in-person hours at the peak · ${rooms} rooms`)}${kc('Online share', pct(sum(M.hrs, 0, 11) ? (1 - sum(M.inpH, 0, 11) / sum(M.hrs, 0, 11)) * 100 : null), 'of teaching hours · uses no rooms')}</div>`;
    const other = M.other, inn = M.inc, out = M.cost.map(c => c + other), mx2 = Math.max(1, ...inn, ...out);
    h += `<div class="h2">Cash · in from the plan, out = tutor pay + other costs (MWK ${mk(other)} a month${UI.prog === 'all' ? '' : ', its share by income'})</div><div class="pj-row"><div class="pj-k"><div style="display:flex;gap:5px;align-items:flex-end;height:180px">${MON.map((m, i) => `<div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:2px;height:100%;font-size:10px;color:var(--muted);font-weight:700"><div style="display:flex;gap:2px;align-items:flex-end;width:100%;height:150px"><i style="flex:1;border-radius:4px 4px 0 0;background:#1f8a5b;height:${inn[i] / mx2 * 150}px" title="In ${mk(inn[i])}"></i><i style="flex:1;border-radius:4px 4px 0 0;background:#c0392b;height:${out[i] / mx2 * 150}px" title="Out ${mk(out[i])}"></i></div>${m}</div>`).join('')}</div>
      <div class="pj-lg" style="margin-top:6px"><span><b style="background:#1f8a5b"></b>In</span><span><b style="background:#c0392b"></b>Out</span></div>${MON.map((m, i) => inn[i] < out[i] ? `<div class="pj-warn am">${m}: MWK ${mk(out[i] - inn[i])} more out than in.</div>` : '').join('')}</div>${sens(D)}</div>`;
    return h; }
  function sens(D){ const pg = UI.prog, base = model(D, 'exp', pg), P0 = profOf(base, 0, 11), cpn = +D.A.cpn || 31000, ren = D.A.ren != null ? D.A.ren : D._ren != null ? D._ren : 76;
    const allSt = progs(pg).reduce((s2, p) => s2 + leaves(D.P[p.id], p.id).reduce((a, L) => a + (+L.v.st || 0), 0), 0), newY = r => allSt * 3 * (1 - r / 100);
    const tryIt = f => { const X = JSON.parse(JSON.stringify(D)); f(X); return profOf(model(X, 'exp', pg), 0, 11) - P0; };
    const each = (X, fn) => progs(pg).forEach(p => leaves(X.P[p.id], p.id).forEach(L => { const r = X.P[p.id].rows[L.ri]; fn(L.yi >= 0 ? r.yrs[L.yi] : r, L, p, X.P[p.id]); }));
    const big = progs(pg).map(p => ({p, i: sum((base.P[p.id] || {}).inc || [0], 0, 11)})).sort((x, y) => y.i - x.i)[0];
    const L = [[`Renewal ${pct(ren)} → ${pct(ren + 5)}`, (newY(ren) - newY(ren + 5)) * cpn],
      ['Fees +5%', tryIt(X => each(X, (o, L1) => { o[L1.m].fee = (+o[L1.m].fee || 0) * 1.05; }))],
      [`${big ? big.p.n : 'Biggest programme'} +5 students`, big ? tryIt(X => { const c = leaves(X.P[big.p.id], big.p.id).sort((a, b) => (+b.v.st || 0) - (+a.v.st || 0))[0]; if(c) c.v.st = (+c.v.st || 0) + 5; }) : 0],
      ['Move 10% of in-person students online', tryIt(X => each(X, (o, L1, p, pr) => { if(L1.m !== 'i' || !pr.onl) return; const n = (+o.i.st || 0) * .1; o.i.st = (+o.i.st || 0) - n; o.o = o.o || {st: 0, sb: o.i.sb, sw: o.i.sw, fee: Math.round((+o.i.fee || 0) * .85)}; o.o.st = (+o.o.st || 0) + n; }))],
      ['One more student in each group session', tryIt(X => progs(pg).forEach(p => { if((+X.P[p.id].grp || 1) > 1) X.P[p.id].grp = +X.P[p.id].grp + 1; }))]].sort((a, b) => b[1] - a[1]);
    const mx = Math.max(1, ...L.map(x => Math.abs(x[1])));
    return `<div class="pj-k pj-sens"><div class="k">What moves profit most · a year</div><div style="margin-top:6px">${L.map(([t, v]) => `<div class="r2x"><span>${e(t)}</span><div><div class="tt" style="width:${Math.abs(v) / mx * 100}%;background:${v < 0 ? '#c0392b' : '#1f8a5b'}"></div></div><b>${v < 0 ? '' : '+'}${mk(v)}</b></div>`).join('')}</div><p class="note">Renewal saves the marketing for students you’d otherwise have to find. Online uses its own fee a session.</p></div>`; }

  /* ---------- Assumptions ---------- */
  function assPage(){ const D = draft(), A = D.A, ed = isDir(), t = t0(), y = D.fy;
    const conf = (v, n, man) => man ? '<span class="pj-tag x">Your figure</span>' : v == null ? '<span class="pj-tag r">No data</span>' : n >= 20 ? '<span class="pj-tag g">Holding</span>' : '<span class="pj-tag a">Low data</span>';
    const inp = (k, v, ph) => ed ? `<input class="pj-in w" data-pja="${k}" value="${v == null ? '' : e(th(v))}" placeholder="${e(ph || '')}" inputmode="decimal">` : e(v == null ? ph : th(v));
    const actM = actualByMonth(y), now = monOf(t), M = model(planSrc(), 'exp', 'all'), brk = [], GG = goalsOf(D);
    if(D._ren != null && A.ren != null && Math.abs(D._ren - A.ren) >= 10) brk.push(`Renewal: you assume ${A.ren}%, the Hub measures ${D._ren}%.`);
    if(now > 0){ const a0 = sum(actM, 0, now - 1), p0 = sum(M.inc, 0, now - 1); if(p0 && a0 < p0 * .85) brk.push(`Money in so far is ${pct(a0 / p0 * 100)} of the plan for Sep–${MON[now - 1]}.`); }
    const rows = [['Income goal for the year', inp('g.inc', (D.goal || {}).inc || '', 'e.g. 150,000,000'), 'Set with the board', '<span class="pj-tag x">Your figure</span>'],
      ['Profit goal for the year', inp('g.prof', (D.goal || {}).prof || '', 'e.g. 40,000,000'), 'Set with the board', '<span class="pj-tag x">Your figure</span>'],
      ...PG.map(p => [`Income goal · ${p.n}`, ed ? `<input class="pj-in w" data-pjg="${p.id}" value="${th(+(D.goals || {})[p.id] || '')}" placeholder="${th(Math.round(GG[p.id].v))}" inputmode="decimal">` : th(Math.round(GG[p.id].v)), GG[p.id].own ? 'Your figure' : 'Blank = its share of the year’s goal, by the mix in Close the gap', GG[p.id].own ? '<span class="pj-tag x">Your figure</span>' : '<span class="pj-tag g">From the mix</span>']),
      ['Renewal', inp('ren', A.ren, D._ren != null ? D._ren + ' (Hub)' : '76'), D._ren != null ? `Hub: ${D._ren}% of ${D._renN} periods that ended in 12 months` : 'No periods ended yet', conf(D._ren, D._renN, A.ren != null)],
      ['Quote → invoice', inp('conv', A.conv, D._conv != null ? D._conv + ' (Hub)' : '45'), D._conv != null ? `Hub: ${D._conv}% of ${D._convN} quotes` : 'No quotes yet', conf(D._conv, D._convN, A.conv != null)],
      ['Cost per new student (MWK)', inp('cpn', A.cpn), 'Marketing return', '<span class="pj-tag a">Low data</span>'],
      ['Tutor hours available a month', inp('hrs', A.hrs), 'Your figure, from tutor availability', '<span class="pj-tag x">Your figure</span>'],
      ['Hours a tutor teaches a month', inp('hpt', A.hpt), 'Your figure', '<span class="pj-tag x">Your figure</span>'],
      ['Rooms', inp('rooms', A.rooms), 'Your figure', '<span class="pj-tag x">Your figure</span>'],
      ['Other costs a month (MWK)', inp('other', A.other), 'Rent, salaries, running costs', '<span class="pj-tag x">Your figure</span>'],
      ['Tutor pay a session (MWK)', Object.entries(rates()).map(([k, v]) => `${({inp: 'in person', onl: 'online', ginp: 'group', gonl: 'group online'})[k]} ${th(v)}`).join(' · '), 'Settings › Tutor pay', '<span class="pj-tag g">Holding</span>']];
    return head('ass') + (brk.length ? brk.map(b => `<div class="pj-warn">${e(b)}</div>`).join('') : '') + `<div class="pj-k" style="margin-top:8px"><div class="pj-scroll"><table class="pj-t"><tr><th>Assumption</th><th>Value</th><th style="text-align:left">Source</th><th>Confidence</th></tr>${rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td style="text-align:left;white-space:normal">${r[2]}</td><td>${r[3]}</td></tr>`).join('')}</table></div>
      <p class="note">Blank = use the Hub’s figure, or for a programme’s goal, its share of what the year’s goal leaves. Changing one changes the forecast; the agreed plan changes only when you agree a new version. Year groups moving up in September and Year 11 and 13 leaving in June are not modelled yet: adjust those bricks by hand.</p></div>
      ${vers().length ? `<div class="h2">Agreed versions</div><div class="card">${vers().slice().reverse().map(v => `<div class="it"><span class="t"><b>Version ${v.v}</b><small>${new Date(v.at).toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'})} · ${e(v.by)} · goal MWK ${mk((v.snap.goal || {}).inc)}</small></span></div>`).join('')}</div>` : ''}`; }

  /* ---------- page, clicks, typing ---------- */
  function page(a){ if(!(isDir() || (RAW && RAW.vis && RAW.vis.streams))){ if(!RAW){ load(); return '<p class="empty">Loading…</p>'; } return '<p class="empty">Projections are for the Director and whoever sees the Plan.</p>'; }
    if(!RAW){ load(); return '<p class="empty">Loading…</p>'; } if(RAW.err) return `<p class="empty">${e(RAW.err)}</p>`;
    return a === 'bricks' ? bricks() : a === 'cap' ? capPage() : a === 'ass' ? assPage() : overview(); }
  /* path: prog|grp  or  prog|row|year (-1 = level)|mode|field */
  const setPath = (o, path, v) => { const k = path.split('|'), P = o.P[k[0]]; if(k[1] === 'grp'){ P.grp = v; return; } const r = P.rows[+k[1]], t = +k[2] >= 0 ? r.yrs[+k[2]] : r; t[k[3]] = t[k[3]] || {st: 0, sb: 1, sw: 1, fee: 0}; t[k[3]][k[4]] = v; };
  const changed = () => { dirty = true; };
  /* commas appear as you type in the Assumptions boxes; the caret stays put */
  document.addEventListener('input', ev => { const t = ev.target, d = t.dataset || {}; if(!d.pja && !d.pjg) return; const v = t.value, at = t.selectionStart, before = v.slice(0, at).replace(/[^\d.]/g, '').length;
    const raw = v.replace(/[^\d.]/g, ''), f = th(raw); if(f === v) return; t.value = f; let n = 0, k = 0; while(k < f.length && n < before){ if(/[\d.]/.test(f[k])) n++; k++; } try{ t.setSelectionRange(k, k); }catch(e2){} });
  document.addEventListener('change', ev => { const t = ev.target, d = t.dataset || {}; if(!d.pjf && !d.pja && !d.pjmix && !d.pjg) return; const D = draft(), v = t.value.trim() === '' ? null : +t.value.replace(/[^\d.-]/g, '');
    if(d.pjf){ setPath(D, d.pjf, v == null ? 0 : v); } else if(d.pjmix){ D.mix[d.pjmix] = v || 0; } else if(d.pjg){ D.goals = D.goals || {}; if(v) D.goals[d.pjg] = v; else delete D.goals[d.pjg]; } else if(d.pja === 'g.inc' || d.pja === 'g.prof'){ D.goal = Object.assign({}, D.goal, {[d.pja.slice(2)]: v || 0}); } else D.A[d.pja] = v;
    changed(); re(); });
  document.addEventListener('click', ev => { const b = ev.target.closest && ev.target.closest('[data-pjper],[data-pjat],[data-pjscen],[data-pjopen],[data-pjmo],[data-pjlock],[data-pjsplit],[data-pjgap],[data-pjuse],[data-pjsave],[data-pjagree],[data-pjprog],[data-pjhide],[data-pjcols],[data-pjcol],[data-pjonl]'); if(!b) return; const d = b.dataset, D = draft();
    if(d.pjper){ UI.per = d.pjper; return re(); }
    if(d.pjat){ const n = PER[UI.per][1], at = UI.at == null ? monOf(t0()) : UI.at; UI.at = Math.max(0, Math.min(11, at + n * +d.pjat)); return re(); }
    if(d.pjscen){ UI.scen = d.pjscen; return re(); }
    if(d.pjopen){ UI.open = UI.open === d.pjopen ? '' : d.pjopen; return re(); }
    if(d.pjgap){ UI.gapBy = d.pjgap; return re(); }
    if(d.pjprog){ UI.prog = d.pjprog; if(d.pjprog !== 'all') UI.open = d.pjprog; return re(); }
    if(d.pjhide != null){ UI.hide = !UI.hide; return re(); }
    if(d.pjcols != null){ UI.colsOpen = !UI.colsOpen; return re(); }
    if(d.pjcol){ const c = cols().slice(), i = c.indexOf(d.pjcol); if(i >= 0){ if(c.length > 1) c.splice(i, 1); } else c.push(d.pjcol); const o = COLS.map(x => x[0]).filter(k => c.includes(k)); try{ localStorage.setItem(colKey(), JSON.stringify(o)); }catch(e2){} return re(); }
    if(!isDir()) return;
    if(d.pjonl){ const pr = D.P[d.pjonl]; pr.onl = !pr.onl; changed(); return re(); }
    if(d.pjmo){ const [p, i] = d.pjmo.split('|'); D.P[p].mo[+i] = D.P[p].mo[+i] ? 0 : 1; changed(); return re(); }
    if(d.pjlock){ const [p, i] = d.pjlock.split('|'); const r = D.P[p].rows[+i]; r.lock = !r.lock; changed(); return re(); }
    if(d.pjsplit){ const [p, i] = d.pjsplit.split('|'), pr = D.P[p], r = pr.rows[+i];
      if(pr.split[r.lv]){ const Y = r.yrs || []; ['i', 'o'].forEach(m => { const st = Y.reduce((s2, y) => s2 + (+(y[m] || {}).st || 0), 0); r[m] = Object.assign({}, r[m], {st}); }); delete pr.split[r.lv]; }
      else { const ys = LVK[r.lv][3]; r.yrs = ys.map((yy, k) => { const o = {id: 'y' + yy, y: yy}; ['i', 'o'].forEach(m => { const v = r[m] || V0(0, 1, 1), n = +v.st || 0, ea = Math.floor(n / ys.length); o[m] = Object.assign({}, v, {st: ea + (k < n - ea * ys.length ? 1 : 0)}); }); return o; }); pr.split[r.lv] = 1; }
      changed(); return re(); }
    if(d.pjuse != null){ const g = gapPlan(D); g.adds.forEach(x => addTo(D, x, x.n)); changed(); toast(`Added ${g.adds.reduce((s2, x) => s2 + x.n, 0)} students to the bricks · Save to keep them`); return re(); }
    if(d.pjsave != null) return save();
    if(d.pjagree != null){ if(!confirm(`Agree the bricks as version ${(agreed() ? agreed().v : 0) + 1}? It won’t change after this; the next change becomes a new version.`)) return; return agree(); } });
  return {page, load, model, seed, leaves, migrate, goalsOf, goalBy, PG, LV, reset: () => { RAW = null; DR = null; }};
})();

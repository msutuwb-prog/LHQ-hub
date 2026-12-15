/* LHQ Hub › Business: money in, spending, profit and loss, and budgets, for LHQ's financial year (1 September to 31 August, FY_START in defaults.js).
   Loaded by index.html before its main script; the page functions run later and use that script's helpers
   (esc, mk, ic, toast, openSheet, can, saved …).

   Who sees what (the server enforces the same):
     Director          everything, and sets the budgets
     admin + "spend"   records payments and sees the payments list (can change only what they recorded)
     admin + "pl"      sees profit and loss, budgets, and the Profit card on Home
   Money in = payments received (receipts), by the date on the receipt. */
window.BIZ = (function(){
  const MONL = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const ONEOFF = ['Renovations','Purchases'];
  const NOT_COST = ['Loan repayment', 'Owner drawings'];   // owner drawings: the owner's own spending paid from LHQ's account (bank statements, 5 Dec 2026)   // money going out that isn't a cost of running LHQ (paying back a loan)
  const INCOME_TYPES = ['Rent from tenant','Loan received','Owner investment','Grant or sponsorship','Refund received','Other income'];
  const NOT_INCOME = ['Loan received','Owner investment'];   // money in that isn't earned: never counted as revenue or profit
  const ym = iso => String(iso || '').slice(0, 7);
  const monthName = m => { const [y, n] = m.split('-').map(Number); return `${MONL[n - 1]} ${y}`; };
  const monShort = m => MONL[+m.slice(5) - 1].slice(0, 3);
  const addMonth = (m, k) => { let [y, n] = m.split('-').map(Number); n += k; while(n > 12){ n -= 12; y++; } while(n < 1){ n += 12; y--; } return `${y}-${String(n).padStart(2, '0')}`; };
  const fyOf = m => { const [y, n] = m.split('-').map(Number); return n >= FY_START ? y : y - 1; };
  const fyMonths = fy => Array.from({length:12}, (_, i) => addMonth(`${fy}-${String(FY_START).padStart(2, '0')}`, i));
  const fyLabel = fy => `${MONL[FY_START - 1]} ${fy} – ${MONL[(FY_START + 10) % 12]} ${fy + (FY_START === 1 ? 0 : 1)}`;
  const thisMonth = () => ym(today());
  const cats = () => { const L = lines(settingsKV().spendCats || DEFAULT_SPEND_CATS.join('\n')); return L.length ? L : DEFAULT_SPEND_CATS; };
  const methods = () => lines(settingsKV().methods);
  const channels = () => { const L = lines(settingsKV().heardFrom || DEFAULT_HEARD.join('\n')); return L.filter(x => !FREE_CHANNELS.includes(x)); };
  const payees = () => [...new Set(spendAll().map(e => (e.to || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)).slice(0, 200);
  function guessChannel(what){
    const w = String(what || '').toLowerCase(), C = channels();
    const hit = [['instagram','Instagram'],['facebook','Facebook'],['tiktok','TikTok'],['whatsapp','WhatsApp'],['google','Google'],['flyer','Flyers or posters'],['poster','Flyers or posters'],['banner','Flyers or posters'],['study smart','Study Smart Session'],['school','Their school'],['radio','Radio or TV'],['tv','Radio or TV'],['event','An event'],['expo','An event']].find(([k]) => w.includes(k));
    return hit && C.includes(hit[1]) ? hit[1] : '';
  }
  const pct = (a, b) => b ? Math.round(a / b * 100) : 0;

  /* ---------- the figures ---------- */
  const spendAll = () => Object.values(store.get('lhq_spend', {}) || {}).filter(e => e && !e.del);
  const spendLive = () => spendAll().filter(e => !e.skip);
  const inPeriod = (e, months) => months.includes(ym(e.date));
  const budget = () => (store.get('lhq_budget', {}) || {}).m || {};
  const incomeAll = () => Object.values(store.get('lhq_income', {}) || {}).filter(e => e && !e.del);
  const incomeLive = () => incomeAll().filter(e => !e.skip);
  /* periods: 'YYYY-MM' a month · 'qYYYY-N' quarter N of the financial year starting in September YYYY · 'fyYYYY' the financial year */
  const isQ = p => /^q\d{4}-[1-4]$/.test(p), isY = p => /^fy\d{4}$/.test(p), isM = p => /^\d{4}-\d{2}$/.test(p);
  const qOf = m => { const fy = fyOf(m), i = fyMonths(fy).indexOf(m); return `q${fy}-${Math.floor(i / 3) + 1}`; };
  const qMonths = q => { const [fy, n] = q.slice(1).split('-').map(Number); return fyMonths(fy).slice((n - 1) * 3, n * 3); };
  function months(period, all){   // the months of a period; a current one stops at this month unless `all`
    const cur = thisMonth(), cut = L => all ? L : L.filter(m => m <= cur);
    if(isY(period)) return cut(fyMonths(+period.slice(2)));
    if(isQ(period)) return cut(qMonths(period));
    return [period];
  }
  function periodLabel(p){
    if(isY(p)) return fyLabel(+p.slice(2)) + (+p.slice(2) === fyOf(thisMonth()) ? ' · to date' : '');
    if(isQ(p)){ const L = qMonths(p); return `Q${p.slice(-1)} · ${monShort(L[0])} – ${monShort(L[2])} ${L[2].slice(0, 4)}`; }
    return monthName(p);
  }
  function shift(p, k){   // the period k steps earlier (−) or later (+)
    if(isY(p)) return 'fy' + (+p.slice(2) + k);
    if(isQ(p)){ let [fy, n] = p.slice(1).split('-').map(Number); n += k; while(n > 4){ n -= 4; fy++; } while(n < 1){ n += 4; fy--; } return `q${fy}-${n}`; }
    return addMonth(p, k);
  }
  const lastYear = p => isY(p) ? shift(p, -1) : isQ(p) ? shift(p, -4) : addMonth(p, -12);
  const amt = (v, d) => window.FX ? FX.adj(num(v), d) : num(v);   // MK / $: a dated amount at its own month's rate
  function figures(ms){
    const rcts = saved.filter(d => d.type === 'receipt' && ms.includes(ym(d.date)));
    const fees = incomeLive().filter(e => e.cat === 'Fees (from bank)' && inPeriod(e, ms));   // family payments read from a bank statement (before the Hub had receipts)
    const inc = rcts.reduce((a, r) => a + amt(r.received, r.date), 0) + fees.reduce((a, e) => a + amt(e.amount, e.date), 0);
    const invoiced = saved.filter(d => d.type === 'invoice' && ms.includes(ym(d.date))).reduce((a, i) => a + amt(HD.total(i), i.date), 0);
    const all = spendLive().filter(e => inPeriod(e, ms)), sp = all.filter(e => !NOT_COST.includes(e.cat)), byCat = {};
    sp.forEach(e => byCat[e.cat] = (byCat[e.cat] || 0) + amt(e.amount, e.date));
    const exp = sp.reduce((a, e) => a + amt(e.amount, e.date), 0), oneoff = ONEOFF.reduce((a, c) => a + (byCat[c] || 0), 0);
    const ins = incomeLive().filter(e => inPeriod(e, ms) && e.cat !== 'Fees (from bank)'), byType = {};
    ins.forEach(e => byType[e.cat] = (byType[e.cat] || 0) + amt(e.amount, e.date));
    const other = ins.filter(e => !NOT_INCOME.includes(e.cat)).reduce((a, e) => a + amt(e.amount, e.date), 0);
    const capital = ins.filter(e => NOT_INCOME.includes(e.cat)).reduce((a, e) => a + amt(e.amount, e.date), 0);
    const repaid = all.filter(e => NOT_COST.includes(e.cat)).reduce((a, e) => a + amt(e.amount, e.date), 0);
    const refunds = byCat['Refunds'] || 0;
    return {inc, other, revenue: inc + other, invoiced, exp, oneoff, byCat, byType, capital, repaid, refunds, profit: inc + other - exp, n: sp.length, list: all, income: ins};
  }
  function owed(){
    const st = saved.filter(d => d.type === 'invoice').map(i => HD.invState(i)).filter(s => s.balance > 0.005);
    const over = st.filter(s => s.over);
    return {amt: st.reduce((a, s) => a + s.balance, 0), n: st.length, overN: over.length, overAmt: over.reduce((a, s) => a + s.balance, 0)};
  }
  /* repeating costs (rent, internet, salaries): the next month's copy waits here for one tap */
  function due(key){
    const series = {};
    (key === 'lhq_income' ? incomeAll() : spendAll()).forEach(e => { const k = e.sid || e.id; (series[k] = series[k] || []).push(e); });
    const out = [], t = today(), cur = thisMonth();
    Object.entries(series).forEach(([sid, list]) => {
      list.sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.at || 0) - (b.at || 0));
      const last = list[list.length - 1]; if(last.rep !== 'm') return;
      const day = +list[0].date.slice(8);   // the day it was first paid, so the 31st stays the 31st after a short month
      for(let m = addMonth(ym(last.date), 1), i = 0; m <= cur && i < 3; m = addMonth(m, 1), i++){
        const [y, n] = m.split('-').map(Number), dim = new Date(y, n, 0).getDate();
        const date = `${m}-${String(Math.min(day, dim)).padStart(2, '0')}`;
        if(date <= t) out.push({sid, last, date});
      }
    });
    return out.sort((a, b) => a.date.localeCompare(b.date));
  }
  const mayEdit = e => isDir() || (can('spend') && e.by === me().name);

  /* ---------- pieces ---------- */
  function periodBar(tab, period, extra){
    const cur = thisMonth(), base = isM(period) ? period : months(period, true).filter(m => m <= cur).pop() || months(period, true)[0];
    const next = shift(period, 1), nextOK = months(next, true)[0] <= cur;
    const opt = (k, l, to) => `<button class="${k ? 'on' : ''}" data-bzp="${tab}/${to}${extra ? '/' + extra : ''}">${l}</button>`;
    const go = p => `#biz/${tab}/${p}${extra ? '/' + encodeURIComponent(extra) : ''}`;
    return `<div class="bz-per"><div class="seg" style="margin:0">${opt(isM(period), 'Month', base)}${opt(isQ(period), 'Quarter', qOf(base))}${opt(isY(period), 'Year', 'fy' + fyOf(base))}</div>
      <div class="bz-nav"><a class="ib" href="${go(shift(period, -1))}" aria-label="Earlier">${ic('back',16,2.2)}</a><b>${periodLabel(period)}</b>${nextOK ? `<a class="ib" href="${go(next)}" aria-label="Later">${ic('chev',16,2.2)}</a>` : '<span class="ib" style="opacity:.3">' + ic('chev',16,2.2) + '</span>'}</div></div>`;
  }
  function chart(fy, period){
    const ms = fyMonths(fy), cur = thisMonth(), F = ms.map(m => m <= cur ? figures([m]) : null);
    const max = Math.max(1, ...F.filter(Boolean).map(f => Math.max(f.inc, f.exp)));
    const fxR = window.FX && FX.active() ? FX.now().rate : 0, niceU = v => { const p = Math.pow(10, Math.floor(Math.log10(v))); return [1, 2, 2.5, 5, 10].map(x => x * p).find(x => x >= v); };   // in dollars: round dollar steps
    const step = fxR ? niceU(max / fxR / 4) * fxR : max > 20e6 ? 10e6 : max > 8e6 ? 5e6 : max > 2e6 ? 1e6 : 5e5, top = Math.ceil(max / step - 1e-9) * step;
    const ph = innerWidth < 700, W = ph ? 360 : 720, FS = ph ? 12 : 10.5, H = ph ? 240 : 220, pl = ph ? 40 : 46, pr = 8, pt = 12, pb = 26, cw = (W - pl - pr) / 12, bw = cw * .3;   // a phone draws its own narrower chart (16 Dec)
    const x = i => pl + cw * i + cw / 2, y = v => pt + (H - pt - pb) * (1 - v / top);
    let g = '';
    for(let v = 0; v <= top; v += step) g += `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line2)"/><text x="${pl - 6}" y="${y(v) + 4}" text-anchor="end" font-size="${FS}" fill="var(--muted)">${window.FX && FX.active() ? FX.usdShort(v) : v >= 1e6 ? (v / 1e6) + 'M' : v ? (v / 1e3) + 'k' : 0}</text>`;
    ms.forEach((m, i) => {
      const f = F[i], sel = period === m;
      if(sel) g += `<rect x="${x(i) - cw / 2 + 2}" y="${pt - 4}" width="${cw - 4}" height="${H - pt - pb + 4}" rx="6" fill="var(--hover)"/>`;
      if(f){
        g += `<rect x="${x(i) - bw - 1}" y="${y(f.inc)}" width="${bw}" height="${Math.max(0, y(0) - y(f.inc))}" rx="3" fill="var(--inc)"><title>${monthName(m)}: ${mk(f.inc)} in</title></rect>`;
        g += `<rect x="${x(i) + 1}" y="${y(f.exp)}" width="${bw}" height="${Math.max(0, y(0) - y(f.exp))}" rx="3" fill="var(--exp)"><title>${monthName(m)}: ${mk(f.exp)} spent</title></rect>`;
      }
      g += `<a href="#biz/pl/${m}"><rect x="${x(i) - cw / 2}" y="0" width="${cw}" height="${H}" fill="transparent"/><text x="${x(i)}" y="${H - 8}" text-anchor="middle" font-size="${FS}" fill="${f ? 'var(--ink)' : 'var(--muted)'}" font-weight="${sel ? 800 : 500}">${ph && i % 2 ? '' : monShort(m)}</text></a>`;
    });
    return `<div><svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Money in and payments by month, ${fyLabel(fy)}">${g}</svg></div>`;
  }
  const kpi = (l, v, s, cls = 'fl', href) => `<${href ? `a href="${href}"` : 'div'} class="kpi"><small>${l}</small><b>${v}</b>${s ? `<span class="${cls}">${s}</span>` : ''}</${href ? 'a' : 'div'}>`;
  const docsFor = (type, period) => `#docs/${type}/${isY(period) ? 'fy-' + period.slice(2) : isQ(period) ? 'q-' + period.slice(1) : 'm-' + period}`;
  const signed = v => (v < 0 ? '−' : '') + mk(Math.abs(v));

  /* ---------- profit and loss ---------- */
  function plView(period){
    const ms = months(period), f = figures(ms), fy = isY(period) ? +period.slice(2) : fyOf(isQ(period) ? qMonths(period)[0] : period);
    const live = months(period, true).includes(thisMonth()), o = owed();
    const prevP = shift(period, -1), prev = live ? null : figures(months(prevP));
    const toRec = live && can('spend') ? due().reduce((a, d) => a + num(d.last.amount), 0) : 0;
    const B = budget(), bTot = Object.values(B).reduce((a, v) => a + num(v), 0) * ms.length;
    const ch = prev && prev.exp ? Math.round((f.exp - prev.exp) / prev.exp * 100) : null;
    const rows = Object.entries(f.byCat).sort((a, b) => b[1] - a[1]);
    const otherRows = Object.entries(f.byType).filter(([t]) => !NOT_INCOME.includes(t));
    const so = live ? ' so far' : '', pShort = isM(prevP) ? monShort(prevP) : isQ(prevP) ? 'Q' + prevP.slice(-1) : 'last year';
    return `<div class="kpis">
      ${kpi('Money in' + so, mkShort(f.revenue), f.other ? `${mkShort(f.inc)} tuition · ${mkShort(f.other)} other` : `${mkShort(f.invoiced)} invoiced`, 'fl', '#biz/money/' + period)}
      ${kpi('Payments' + so, mkShort(f.exp), toRec ? `+ ${mkShort(toRec)} repeating to confirm` : ch == null ? (f.oneoff ? `incl. ${mkShort(f.oneoff)} one-off` : (bTot ? `budget ${mkShort(bTot)}` : '')) : `${ch > 0 ? '▲' : '▼'} ${Math.abs(ch)}% vs ${pShort}`, toRec ? 'fl' : ch == null ? 'fl' : ch > 0 ? 'dn' : 'up', `#biz/spending/${period}`)}
      ${kpi('Profit' + so, (f.profit < 0 ? '−' : '') + mkShort(Math.abs(f.profit)), f.revenue ? `${pct(f.profit, f.revenue)}% margin` : '', f.profit >= 0 ? 'up' : 'dn')}
      ${kpi('Owed to LHQ', mkShort(o.amt), o.overN ? `${o.overN} overdue · ${mkShort(o.overAmt)}` : 'nothing overdue', o.overN ? 'dn' : 'fl', '#biz/owed/' + period)}</div>
    <div class="card pad"><div class="cap bz-cap">Money in and payments · ${fyLabel(fy)}<span class="bz-leg"><span><i style="background:var(--inc)"></i>Money in</span><span><i style="background:var(--exp)"></i>Payments</span></span></div>${chart(fy, isM(period) ? period : null)}</div>
    <div class="card pad"><div class="cap">Profit and loss · ${periodLabel(period)}</div>
      <table class="bz-pl"><tr><td><a href="#biz/money/${period}" style="color:inherit"><b>Tuition</b></a> <small>payments received</small></td><td><b>${mk(f.inc)}</b></td></tr>
      ${otherRows.map(([t, v]) => `<tr><td><b>${esc(t)}</b></td><td><b>${mk(v)}</b></td></tr>`).join('')}
      ${otherRows.length ? `<tr class="sub2"><td>Money in</td><td>${mk(f.revenue)}</td></tr>` : ''}
      ${rows.map(([c, v]) => `<tr class="sub"><td><a href="#biz/cat/${period}/${encodeURIComponent(c)}">${esc(c)}</a>${ONEOFF.includes(c) ? ' <span class="tag gr">one-off</span>' : ''}</td><td>−${mk(v)}</td></tr>`).join('') || '<tr class="sub"><td colspan="2" style="color:var(--muted)">No payments recorded</td></tr>'}
      <tr class="sub2"><td>Total payments${bTot ? ` <small>budget ${mk(bTot)}</small>` : ''}</td><td>−${mk(f.exp)}</td></tr>
      <tr class="tot"><td>Profit</td><td>${signed(f.profit)}</td></tr>
      ${f.oneoff ? `<tr class="sub"><td>Profit without one-off costs</td><td>${signed(f.profit + f.oneoff)}</td></tr>` : ''}
      ${toRec ? `<tr class="sub"><td>Repeating costs not yet confirmed <a href="#biz/spending/${period}">confirm</a></td><td>−${mk(toRec)}</td></tr>` : ''}</table>
      ${f.capital || f.repaid ? `<div class="cap" style="margin-top:14px">Not counted in profit</div><table class="bz-pl">${Object.entries(f.byType).filter(([t]) => NOT_INCOME.includes(t)).map(([t, v]) => `<tr class="sub"><td>${esc(t)}</td><td>${mk(v)}</td></tr>`).join('')}${f.repaid ? `<tr class="sub"><td>Loan repayments</td><td>−${mk(f.repaid)}</td></tr>` : ''}</table>` : ''}
      ${live ? '<p class="note">This period is still going: costs paid at month end (such as salaries and tutor pay) are not all in yet, so profit looks higher than it will be.</p>' : ''}
      <p class="note">From Payments. Tutor pay from logs comes with Tutor pay.</p></div>
    ${!isM(period) ? monthTable(months(period)) : ''}`;
  }
  function monthTable(ms){
    const val = (fn, m) => { const v = fn(figures([m])); return window.FX && FX.active() ? FX.usdShort(v) : `${v < 0 ? '−' : ''}${(Math.abs(v) / 1e6).toFixed(1)}M`; }, R = [['Money in', f => f.revenue], ['Payments', f => -f.exp], ['Profit', f => f.profit]];
    if(innerWidth < 700) return `<div class="card pad"><div class="cap">Month by month</div><table class="bz-mt"><tr><th></th>${R.map(([l]) => `<th>${l}</th>`).join('')}</tr>${ms.map(m => `<tr><td><a href="#biz/pl/${m}">${monShort(m)}</a></td>${R.map(([l, fn]) => `<td${l === 'Profit' ? ' style="font-weight:800"' : ''}>${val(fn, m)}</td>`).join('')}</tr>`).join('')}</table></div>`;   // months down the side on a phone (16 Dec)
    return `<div class="card pad"><div class="cap">Month by month</div><div class="bz-scroll"><table class="bz-mt"><tr><th></th>${ms.map(m => `<th><a href="#biz/pl/${m}">${monShort(m)}</a></th>`).join('')}</tr>
      ${[['Money in', f => f.revenue], ['Payments', f => -f.exp], ['Profit', f => f.profit]].map(([l, fn]) => `<tr class="${l === 'Profit' ? 'tot' : ''}"><td>${l}</td>${ms.map(m => { const v = fn(figures([m])); return `<td>${window.FX && FX.active() ? FX.usdShort(v) : `${v < 0 ? '−' : ''}${(Math.abs(v) / 1e6).toFixed(1)}M`}</td>`; }).join('')}</tr>`).join('')}</table></div></div>`;
  }

  /* ---------- spending ---------- */
  let catF = '';
  function spendingView(period, cat){
    catF = cat || '';
    const ms = months(period), f = figures(ms), D = can('spend') ? due() : [];
    const list = f.list.filter(e => !catF || e.cat === catF).sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.at || 0) - (a.at || 0));
    const present = Object.keys(f.byCat), max = Math.max(1, ...Object.values(f.byCat));
    return `${D.length ? `<div class="card pad" style="border-color:var(--gold)"><div class="cap">Repeating costs to confirm</div>
        ${D.map(d => `<div class="it bz-due"><span class="t"><b>${esc(String(d.last.what || d.last.cat).replace(new RegExp('\\b' + MONL[+d.last.date.slice(5, 7) - 1] + '\\b', 'g'), MONL[+d.date.slice(5, 7) - 1]))}</b><small>${nice(d.date)} · ${esc(d.last.cat)} · last time ${mk(num(d.last.amount))}</small></span>
          <div class="acts"><button class="btn sm n" data-bzok="${d.sid}|${d.date}">Paid ${mkShort(num(d.last.amount))}</button><button class="btn sm" data-bzchg="${d.sid}|${d.date}">Other amount</button><button class="btn sm" data-bzskip="${d.sid}|${d.date}">Skip</button></div></div>`).join('')}
        </div>` : ''}
      ${catF ? '' : '<button class="btn sm flt-btn" data-flt style="margin:0 0 10px">Filter</button>'}<div class="chips ${catF ? '' : 'flt'}"><a class="chip ${catF ? '' : 'on'}" href="#biz/spending/${period}">All <i>${f.list.length}</i></a>${present.map(c => `<a class="chip ${catF === c ? 'on' : ''}" href="#biz/spending/${period}/${encodeURIComponent(c)}">${esc(c)}</a>`).join('')}</div>
      <div class="card">${list.map(e => `<${mayEdit(e) ? `button class="it" data-bzedit="${e.id}"` : 'div class="it"'}><span class="t"><b>${esc(e.what || e.cat)}</b><small>${[nice(e.date), e.cat, e.to, e.method, e.usd ? `paid $${e.usd} at ${(+e.fx).toFixed(2)}` : '', e.by ? 'by ' + first(e.by) : ''].filter(Boolean).map(esc).join(' · ')}</small></span>${e.rep === 'm' ? '<span class="tag bl">Monthly</span>' : ''}<b class="bz-amt">${mk(num(e.amount), e.date)}</b></${mayEdit(e) ? 'button' : 'div'}>`).join('') || `<p class="empty">No payments recorded for ${periodLabel(period)}${catF ? ' in ' + esc(catF) : ''}.</p>`}</div>
      ${present.length ? `<div class="card pad"><div class="cap bz-cap">By category <b>${mk(f.exp)}</b></div>${Object.entries(f.byCat).sort((a, b) => b[1] - a[1]).map(([c, v]) => `<div class="bz-hb"><span>${esc(c)}</span><span class="tr"><i style="width:${v / max * 100}%"></i></span><b>${mkShort(v)}</b></div>`).join('')}</div>` : ''}
      <button class="btn sm" data-bzcsv="${period}">${ic('box',15)} Download as a spreadsheet (CSV)</button>`;
  }

  /* ---------- budgets ---------- */
  function budgetView(period){
    const ms = months(period), f = figures(ms), B = budget(), C = cats(), multi = !isM(period);
    const tot = Object.values(B).reduce((a, v) => a + num(v), 0) * ms.length;
    const row = (c, s, b, link = true) => { const p = b ? s / b : 0, exact = b && Math.abs(p - 1) < .005, col = !b ? 'var(--muted)' : exact ? 'var(--ok)' : p > 1 ? 'var(--rd)' : p > .8 ? 'var(--gold)' : 'var(--ok)';
      return `<${link ? `a href="#biz/spending/${period}/${encodeURIComponent(c)}"` : 'div'} class="bz-bud"><div class="h"><b>${esc(c)}${ONEOFF.includes(c) ? ' <span class="tag gr">one-off</span>' : ''}</b><span>${mkShort(s)} of ${b ? mkShort(b) : 'no budget'}${exact ? ' <span class="tag ok">on budget</span>' : b && p > 1 ? ' <span class="tag rd">over</span>' : b && p > .8 ? ' <span class="tag am">80%+</span>' : ''}</span></div><div class="track"><i style="width:${b ? Math.min(100, p * 100) : 0}%;background:${col}"></i></div></${link ? 'a' : 'div'}>`; };
    const extra = Object.keys(f.byCat).filter(c => !C.includes(c));
    return `<p class="note" style="margin:-4px 0 12px">${multi ? `Payments in ${ms.length} month${ms.length === 1 ? '' : 's'} against ${ms.length} month${ms.length === 1 ? '' : 's'} of budget.` : `${periodLabel(period)}: payments against the monthly budget.`} Budgets repeat every month until they are changed.</p>
    ${Object.keys(B).length ? `<div class="card pad">${[...C, ...extra].map(c => row(c, f.byCat[c] || 0, num(B[c]) * ms.length)).join('')}</div>
      <div class="card pad"><div class="cap">Total</div>${row('All spending', f.exp, tot, false)}${multi ? '' : `<p class="note">${f.exp <= tot ? `${mk(tot - f.exp)} of this month's budget is left.` : `${mk(f.exp - tot)} over this month's budget.`}</p>`}</div>`
    : `<div class="card pad"><p class="empty" style="margin:0">No budgets yet.${isDir() ? ' Set a monthly amount for each category, then payments are measured against it here and in Profit & loss.' : ' The Director sets them.'}</p></div>`}
    ${isDir() ? `<button class="btn" data-bzbud>${ic('edit',16)} ${Object.keys(B).length ? 'Change budgets' : 'Set budgets'}</button>` : ''}`;
  }

  /* ---------- the page: your cards, then each section on its own page ---------- */
  /* D3 (Mockup 52, approved 11 Dec 2026): Business in 6 tabs. Overview takes in Home, Highlights, Charts and Profit & loss,
     with Marketing return on it; Payments takes a category's page; Allocations sit under Balances. Pipeline opens from
     Enquiries and Sessions from Reports (their pages stay, with the way back to where they now live). */
  const SEC = () => (window.PC ? PC.BIZ_SECTIONS : [['spending','Payments','spend|pl']]).filter(([, , need]) => need.split('|').some(k => can(k)));
  const TABS = [['overview', 'Overview'], ['money', 'Money in'], ['spending', 'Payments'], ['owed', 'Owed'], ['budgets', 'Budgets'], ['balances', 'Balances']];
  const SUB = {pl: ['overview', 'Profit & loss'], charts: ['overview', 'Charts'], marketing: ['overview', 'Marketing return'], cat: ['spending', 'Payments'], pipeline: ['#enq', 'Pipeline'], sessions: ['#reports/teaching', 'Sessions']};
  const tabsOf = () => { const T = SEC(); return TABS.filter(([k]) => T.some(x => x[0] === k)); };
  const tabBar = (on, period) => `<div class="tabs">${tabsOf().map(([k, l]) => `<a class="${on === k ? 'on' : ''}" href="#biz/${k}/${k === 'owed' || k === 'balances' ? '' : period}">${l}</a>`).join('')}</div>`;
  function page(tab, period, cat){
    const T = SEC(), TT = tabsOf();
    if(!T.length) return `<div class="ph"><div class="tt"><h1>Business</h1></div></div><p class="empty">The Director hasn't given you access to Business.</p>`;
    if(tab === 'allocations'){ setTimeout(() => location.replace('#biz/balances'), 0); return ''; }
    if(!tab || tab === 'home') tab = (TT[0] || [])[0] || T[0][0];
    const miK = tab === 'money' && window.MIN && MIN.ok(period) ? period : '';   // Money in also takes a day, week, term or half-year
    if(miK) period = MIN.std(miK);
    if(!period || !(isM(period) || isQ(period) || isY(period))){ if(tab === 'charts' && period) cat = period; period = thisMonth(); }
    const fy = isY(period) ? +period.slice(2) : fyOf(isQ(period) ? qMonths(period)[0] : period);
    const acts = `<div class="acts">${can('spend') ? `<button class="btn" data-bzin>${ic('plus',16,2.4)} Money in</button><button class="btn n" data-bznew>${ic('plus',16,2.4)} Payment</button>` : ''}</div>`;
    if(tab === 'cat'){ if(!T.some(x => x[0] === 'spending')) return page('', period); }
    else if(!T.some(x => x[0] === tab)) return page('', period);
    if(tab === 'charts' && /^p\d+$/.test(cat || '') && window.PC){ const it = PC.chosen('biz')[+cat.slice(1)]; if(it && it.c) INS.setChart(it.c); }
    const head = (sub) => `<div class="ph"><div class="tt"><h1>Business</h1><p>${sub}</p></div>${acts}</div>${tabBar(tab, period)}`;
    if(TT.some(([k]) => k === tab)){
      if(tab === 'overview'){
        const links = [['#biz/pl/' + period, 'Profit & loss'], ['#biz/charts', 'Make a chart'], isDir() || (window.PLAN && (PLAN.data() || {}).vis && Object.values(PLAN.data().vis).some(Boolean)) ? ['#plan', 'Business plan'] : null, isDir() ? ['#board', 'Board reports'] : null, window.BANK && BANK.may() && (!window.GATEUI || GATEUI.okHref('#bank')) ? ['#bank', 'Bank statements'] : null].filter(Boolean);
        return head(`Financial year ${fyLabel(fy)}${isDir() ? '' : ' · shared with you by the Director'}`) + periodBar('overview', period)
          + (window.INS ? INS.view('overview', period) : '') + (window.PC ? PC.block('biz', {period}, 'Your cards') : '')
          + `<div class="h2" id="mkt">Marketing return</div>${window.INS ? INS.view('marketing', period) : ''}`
          + `<div class="h2">More</div><div class="bz-secs">${links.map(([h, l]) => `<a href="${h}">${l}<span>›</span></a>`).join('')}</div>`
          + `<p class="note" style="margin-top:14px">Reports to download or send are under <a href="#reports/downloads">Reports</a>.</p>`;
      }
      if(tab === 'balances') return head('Banks, mobile money and cash') + (window.BAL ? BAL.page() : '') + (T.some(x => x[0] === 'allocations') && window.INS ? `<div class="h2">Allocations</div>${INS.pots(period)}` : '');
      const body = tab === 'budgets' ? budgetView(period) : tab === 'spending' ? (window.INS ? INS.spendTop(period) : '') + spendingView(period, cat)
        : tab === 'money' && window.MIN ? MIN.view(miK || period) : window.INS ? INS.view(tab, period, cat) : '';
      return head(tab === 'owed' ? 'As of today' : tab === 'money' && window.MIN ? esc(MIN.label(miK || period)) : periodLabel(period)).replace('<div class="acts">', tab === 'money' && window.PC && window.MIN ? '<div class="acts">' + PC.pencil('money') : '<div class="acts">')
        + (tab === 'owed' ? '' : tab === 'money' && window.MIN ? MIN.bar(miK || period) : periodBar(tab, period)) + body;
    }
    /* the pages that open from a tab (or from Enquiries and Reports) */
    const [up, name] = SUB[tab] || ['overview', 'Business'], upH = up.startsWith('#') ? up : '#biz/' + up + '/' + (up === 'owed' ? '' : period), upL = up.startsWith('#') ? (up === '#enq' ? 'Enquiries' : 'Reports') : (TABS.find(x => x[0] === up) || [])[1];
    const body = tab === 'pl' ? plView(period) : tab === 'cat' ? (window.INS ? INS.view('cat', period, cat) : '') : window.INS ? INS.view(tab, period, cat) : '';
    return `${crumb(upH, upL, 'biz/' + tab)}
      <div class="ph"><div class="tt"><h1>${esc(tab === 'cat' ? cat || name : name)}</h1><p>${tab === 'charts' ? 'Build a chart from any of the figures' : periodLabel(period)}</p></div>${tab === 'cat' ? acts : ''}</div>
      ${tab === 'charts' ? '' : periodBar(tab, period, tab === 'cat' ? cat : '')}
      ${body}`;
  }

  /* ---------- other money in: tenant rent, loans, owner investment, grants … ---------- */
  function incomeSheet(e, preset){
    const isNew = !e; e = e || Object.assign({id:uid(), date:today(), cat:'', amount:'', what:'', from:'', method:'', rep:''}, preset || {});
    openSheet(`<div class="hx"><h3>${isNew ? 'Record money in' : 'Money in'}</h3><button class="ib" data-close>✕</button></div>
      <p class="sp lm">Money that isn't a tuition payment (those come from receipts). ${isNew ? 'Any date works.' : `Recorded by ${esc(e.by || '')}.`}</p>
      <label class="f"><span>Type</span></label><div class="chips" id="inTypes">${INCOME_TYPES.map(c => `<button class="chip ${e.cat === c ? 'on' : ''}" data-c="${esc(c)}">${esc(c)}</button>`).join('')}</div>
      <p class="note" id="inNote" style="margin:-6px 0 12px"></p>
      <div class="r2"><label class="f"><span>Amount (MWK)</span><input class="in" id="inAmt" inputmode="numeric" value="${e.amount ? Number(e.amount).toLocaleString('en-US') : ''}" placeholder="0"></label><label class="f"><span>Date</span><input class="in" id="inDate" type="date" value="${esc(e.date)}"></label></div>
      <label class="f"><span id="inFromL">From</span><input class="in" id="inFrom" value="${esc(e.from || '')}" placeholder="e.g. the tenant's name, the bank" autocomplete="off" list="inFroms"><datalist id="inFroms">${[...new Set(incomeAll().map(x => x.from).filter(Boolean))].map(x => `<option value="${esc(x)}">`).join('')}</datalist></label>
      <label class="f lm"><span>Note (optional)</span><input class="in" id="inWhat" value="${esc(e.what || '')}" placeholder="e.g. Shop rent for November" autocomplete="off"></label>
      <div class="r2 lm"><label class="f"><span>Paid by</span><select class="in" id="inMethod"><option value="">Choose</option>${methods().map(m => `<option ${e.method === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></label>
        <label class="f"><span>Repeats</span><select class="in" id="inRep"><option value="">Once</option><option value="m" ${e.rep === 'm' ? 'selected' : ''}>Every month</option></select></label></div>
      <button class="lean-more" type="button" data-leanmore>+ More</button><button class="btn n full" id="inSave">Save</button>${isNew ? '' : `<a class="btn full" href="#activity/pay/${esc(e.id)}" data-close>History</a><button class="btn rd full" id="inDel">${ic('bin',16)} Delete</button>`}`);
    const note = c => { $('inNote').textContent = c === 'Loan received' ? 'Not revenue or profit. Record repayments under Loan repayment.' : c === 'Owner investment' ? 'Money put in by the owner: not revenue or profit.' : ''; $('inFromL').textContent = c === 'Loan received' ? 'Lender' : 'From'; };
    document.querySelectorAll('#inTypes .chip').forEach(b => b.onclick = () => { document.querySelectorAll('#inTypes .chip').forEach(x => x.classList.toggle('on', x === b)); note(b.dataset.c); });
    note(e.cat);
    $('inAmt').oninput = ev => { const d = ev.target.value.replace(/[^\d]/g, ''); ev.target.value = d ? Number(d).toLocaleString('en-US') : ''; };
    $('inSave').onclick = () => {
      const c = (document.querySelector('#inTypes .chip.on') || {}).dataset, amt = num($('inAmt').value);
      if(!c){ toast('Choose the type'); return; } if(!amt){ toast('Enter the amount'); $('inAmt').focus(); return; }
      Object.assign(e, {cat:c.c, amount:amt, date:$('inDate').value || today(), from:$('inFrom').value.trim(), what:$('inWhat').value.trim(), method:$('inMethod').value, rep:$('inRep').value});
      delete e.skip; e.at = Date.now(); if(!e.by) e.by = me().name;
      const all = store.get('lhq_income', {}) || {}; all[e.id] = e; store.set('lhq_income', all);
      closeSheet(); toast(isNew ? `Recorded: ${mk(amt)} · ${c.c}` : 'Saved'); render();
    };
    if($('inDel')) $('inDel').onclick = () => { if(!confirm('Delete this?')) return; e.del = true; e.at = Date.now(); const all = store.get('lhq_income', {}) || {}; all[e.id] = e; store.set('lhq_income', all); closeSheet(); toast('Deleted'); render(); };
  }
  /* loans: what was borrowed from each lender, repaid (Spending › Loan repayment, paid to that lender) and left */
  function loans(){
    const L = {};
    incomeLive().filter(e => e.cat === 'Loan received').forEach(e => { const k = (e.from || 'Loan').trim(); (L[k] = L[k] || {lender:k, borrowed:0, repaid:0}).borrowed += num(e.amount); });
    spendLive().filter(e => e.cat === 'Loan repayment').forEach(e => { const k = (e.to || 'Loan').trim(); (L[k] = L[k] || {lender:k, borrowed:0, repaid:0}).repaid += num(e.amount); });
    return Object.values(L).map(x => Object.assign(x, {left: Math.max(0, x.borrowed - x.repaid)}));
  }

  /* ---------- recording ---------- */
  const uid = () => 'sp' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  function saveEntry(e){
    const all = store.get('lhq_spend', {}) || {};
    e.at = Date.now(); if(!e.by) e.by = me().name;
    all[e.id] = e; store.set('lhq_spend', all);
  }
  function sheet(e, preset){
    const isNew = !e; e = e || Object.assign({id:uid(), date:today(), cat:'', amount:'', what:'', to:'', method:'', rep:''}, preset || {});
    const C = cats();
    openSheet(`<div class="hx"><h3>${isNew ? 'Record a payment' : 'Payment'}</h3><button class="ib" data-close>✕</button></div>
      <p class="sp lm">${isNew ? 'Any date works, so earlier payments can be added too.' : `Recorded by ${esc(e.by || '')}${e.editedBy && e.editedBy !== e.by ? `, changed by ${esc(e.editedBy)}` : ''}.`}</p>
      <label class="f"><span>Category</span></label><div class="chips" id="bzCats">${[...C, ...(e.cat && !C.includes(e.cat) ? [e.cat] : [])].map(c => `<button class="chip ${e.cat === c ? 'on' : ''}" data-c="${esc(c)}">${esc(c)}</button>`).join('')}<button class="chip" id="bzCatNew" type="button">+ New category</button></div>
      <div class="addrow" id="bzCatAdd" hidden style="margin:-6px 0 12px"><input class="in" id="bzCatName" placeholder="Name of the new category" autocomplete="off"><button class="btn sm" id="bzCatGo" type="button">Add</button></div>
      <label class="f" id="bzChanF" ${e.cat === 'Marketing' ? '' : 'hidden'}><span>Marketing channel <small style="font-weight:500">(matched with how new families heard about LHQ)</small></span><select class="in" id="bzChan"><option value="">Choose</option>${channels().map(x => `<option ${e.chan === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
      <div class="r2"><label class="f"><span>Amount <span class="seg sm" id="bzCur" style="margin-left:6px;vertical-align:1px">${[['mwk','MWK'],['usd','USD']].map(([v, l]) => `<button type="button" class="${(e.usd ? 'usd' : 'mwk') === v ? 'on' : ''}" data-cur="${v}" style="padding:2px 8px;font-size:11.5px">${l}</button>`).join('')}</span></span><input class="in" id="bzAmt" inputmode="decimal" value="${e.usd ? e.usd : e.amount ? Number(e.amount).toLocaleString('en-US') : ''}" placeholder="0"><small class="note" id="bzConv" style="display:block;margin-top:4px"></small></label><label class="f"><span>Date</span><input class="in" id="bzDate" type="date" value="${esc(e.date)}"></label></div>
      <label class="f"><span>What for</span><input class="in" id="bzWhat" value="${esc(e.what)}" placeholder="e.g. Printing SRA sheets" autocomplete="off"></label>${(() => { const PI = window.PLAN && PLAN.data() && PLAN.data().plan ? Object.values(PLAN.data().plan).filter(x => /^i:/.test(x.id) && x.status !== 'done') : []; return PI.length ? `<label class="f"><span>For a plan item (optional)</span><select class="in" id="bzPlan"><option value="">None</option>${PI.map(x => `<option value="${esc(x.id)}" ${e.plan === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>` : ''; })()}
      <label class="f lm"><span>Paid to (optional)</span><input class="in" id="bzTo" value="${esc(e.to || '')}" placeholder="e.g. ESCOM, landlord, printer" autocomplete="off" list="bzPayees"><datalist id="bzPayees">${payees().map(x => `<option value="${esc(x)}">`).join('')}</datalist></label>
      <div class="r2 lm"><label class="f"><span>Paid by</span><select class="in" id="bzMethod"><option value="">Choose</option>${methods().map(m => `<option ${e.method === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></label>
        <label class="f"><span>Repeats</span><select class="in" id="bzRep"><option value="">Once</option><option value="m" ${e.rep === 'm' ? 'selected' : ''}>Every month</option></select></label></div>
      ${window.BAL ? `<div class="r2"><label class="f"><span>From account</span><select class="in" id="bzAcct"><option value="">Choose</option>${BAL.accounts().map(a => `<option value="${esc(a.id)}" ${BAL.accFor(e.acct, e.method) === a.id ? 'selected' : ''}>${esc(a.n)}</option>`).join('')}</select></label>
        <label class="f"><span>Reference (optional)</span><input class="in" id="bzRef" value="${esc(e.ref || '')}" placeholder="e.g. 88231" autocomplete="off"></label></div>` : ''}
      <div id="bzWho" ${/^(tutor pay|salary|salaries)$/i.test(e.cat || '') ? '' : 'hidden'}><div class="r2"><label class="f"><span>Who</span><select class="in" id="bzPerson"><option value="">Choose</option>${HD.people().filter(p => ['tutor','admin','director','bdo'].includes(p.role) || p.tutor).map(p => `<option ${e.person === p.name ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
        <label class="f"><span>For the month</span><input class="in" type="month" id="bzMonth" value="${esc(e.month || (e.date || today()).slice(0, 7))}"></label></div><p class="note" style="margin:-4px 0 10px">Links the payment to their payslip for that month.</p></div>
      <button class="lean-more" type="button" data-leanmore>+ More</button><button class="btn n full" id="bzSave">Save</button>${isNew ? '' : `<a class="btn full" href="#activity/pay/${esc(e.id)}" data-close>History</a><button class="btn rd full" id="bzDel">${ic('bin',16)} Delete</button>`}`);
    const pickCat = b => { document.querySelectorAll('#bzCats .chip[data-c]').forEach(x => x.classList.toggle('on', x === b)); $('bzChanF').hidden = !b || b.dataset.c !== 'Marketing'; if(b && b.dataset.c === 'Marketing' && !$('bzChan').value) $('bzChan').value = guessChannel($('bzWhat').value); };
    document.querySelectorAll('#bzCats .chip[data-c]').forEach(b => b.onclick = () => pickCat(b));
    const whoT = () => { const c = document.querySelector('#bzCats .chip.on'); if($('bzWho')) $('bzWho').hidden = !(c && /^(tutor pay|salary|salaries)$/i.test(c.dataset.c)); };
    document.querySelectorAll('#bzCats .chip[data-c]').forEach(b => b.addEventListener('click', whoT));
    if($('bzAcct')) $('bzMethod').addEventListener('change', () => { if(!$('bzAcct').value || $('bzAcct').dataset.auto){ const a = BAL.accFor('', $('bzMethod').value); if(a){ $('bzAcct').value = a; $('bzAcct').dataset.auto = 1; } } });
    $('bzCatNew').onclick = () => { $('bzCatAdd').hidden = false; $('bzCatName').focus(); };
    $('bzCatGo').onclick = () => { const n = $('bzCatName').value.trim(); if(!n) return;
      let b = [...document.querySelectorAll('#bzCats .chip[data-c]')].find(x => x.dataset.c.toLowerCase() === n.toLowerCase());
      if(!b){ $('bzCatNew').insertAdjacentHTML('beforebegin', `<button class="chip" data-c="${esc(n)}">${esc(n)}</button>`); b = $('bzCatNew').previousElementSibling; b.onclick = () => pickCat(b); }
      pickCat(b); $('bzCatAdd').hidden = true; $('bzCatName').value = ''; };
    $('bzCatName').onkeydown = ev => { if(ev.key === 'Enter'){ ev.preventDefault(); $('bzCatGo').click(); } };
    $('bzWhat').addEventListener('change', () => { if(!$('bzChanF').hidden && !$('bzChan').value) $('bzChan').value = guessChannel($('bzWhat').value); });
    /* paid in dollars: the kwacha is worked out at that day's bank rate, so the books stay in kwacha and match the bank */
    let cur = e.usd ? 'usd' : 'mwk';
    const dayRate = () => window.FX ? FX.rateDay($('bzDate').value || today()) : null;
    const conv = () => { const el = $('bzConv'); if(!el) return; if(cur !== 'usd'){ el.textContent = ''; return; } const r = dayRate(), u = parseFloat(String($('bzAmt').value).replace(/,/g, '')) || 0;
      el.textContent = r ? `= MWK ${Math.round(u * r).toLocaleString('en-US')} at ${r.toFixed(2)} (bank rate, ${nice($('bzDate').value || today())})` : 'No bank rate yet: enter it in kwacha'; };
    document.querySelectorAll('#bzCur [data-cur]').forEach(b => b.onclick = () => { cur = b.dataset.cur; document.querySelectorAll('#bzCur [data-cur]').forEach(x => x.classList.toggle('on', x === b)); $('bzAmt').value = ''; conv(); $('bzAmt').focus(); });
    $('bzAmt').oninput = ev => { if(cur === 'usd'){ ev.target.value = ev.target.value.replace(/[^\d.]/g, ''); conv(); return; } const d = ev.target.value.replace(/[^\d]/g, ''); ev.target.value = d ? Number(d).toLocaleString('en-US') : ''; };
    $('bzDate').addEventListener('change', conv); conv();
    document.querySelectorAll('#sheet [data-close]').forEach(b => b.onclick = closeSheet);
    $('bzSave').onclick = () => {
      const c = (document.querySelector('#bzCats .chip.on') || {}).dataset, usdV = cur === 'usd' ? parseFloat(String($('bzAmt').value).replace(/,/g, '')) || 0 : 0, rt = usdV ? dayRate() : null, amt = usdV ? (rt ? Math.round(usdV * rt) : 0) : num($('bzAmt').value);
      if(usdV && !rt){ toast('No bank rate yet: enter it in kwacha'); return; }
      if(!c){ toast('Choose a category'); return; }
      if(!amt){ toast('Enter the amount'); $('bzAmt').focus(); return; }
      if(!$('bzDate').value){ toast('Choose the date'); return; }
      Object.assign(e, {cat:c.c, amount:amt, date:$('bzDate').value, what:$('bzWhat').value.trim(), to:$('bzTo').value.trim(), method:$('bzMethod').value, rep:$('bzRep').value}); if($('bzPlan')) e.plan = $('bzPlan').value || '';
      if($('bzAcct')){ e.acct = $('bzAcct').value || ''; e.ref = $('bzRef').value.trim(); }
      if(/^(tutor pay|salary|salaries)$/i.test(c.c) && $('bzPerson')){ e.person = $('bzPerson').value; e.month = $('bzMonth').value; if(!e.to && e.person) e.to = e.person; } else { delete e.person; delete e.month; }
      if(usdV){ e.usd = usdV; e.fx = rt; } else { delete e.usd; delete e.fx; }
      if(c.c === 'Marketing') e.chan = $('bzChan').value || guessChannel(e.what); else delete e.chan;
      if(!cats().some(x => x.toLowerCase() === c.c.toLowerCase())){   // a new category joins the list for everyone
        const st = Object.assign({}, store.get('lhq_settings', {})); st.spendCats = [...cats(), c.c].join('\n'); store.set('lhq_settings', st); }
      delete e.skip; saveEntry(e); closeSheet(); toast(isNew ? `Recorded: ${mk(amt)} for ${c.c}` : 'Saved');
      const p = ym(e.date); if(route.page === 'biz' && route.args[1] !== p && !String(route.args[1] || '').startsWith('fy')) hubGo(`#biz/spending/${p}`); else render();
    };
    if($('bzDel')) $('bzDel').onclick = () => { if(!confirm('Delete this payment?')) return; e.del = true; saveEntry(e); closeSheet(); toast('Deleted'); render(); };
  }
  function csv(period){
    const ms = months(period), rows = spendLive().filter(e => inPeriod(e, ms)).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const text = [['Date','Category','What for','Paid to','Paid by','Amount (MWK)','Amount (USD)','Rate (MWK per USD)','Paid in','Recorded by'].map(q).join(','), ...rows.map(e => { const r = e.fx || (window.FX ? FX.rateOn(e.date) : null); return [e.date, e.cat, e.what, e.to, e.method, num(e.amount), e.usd || (r ? (num(e.amount) / r).toFixed(2) : ''), r ? r.toFixed(2) : '', e.usd ? 'USD' : 'MWK', e.by].map(q).join(','); })].join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + text], {type:'text/csv'}));
    a.download = `LHQ-spending_${periodLabel(period).replace(/[^A-Za-z0-9–-]+/g, '-')}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  function budgetSheet(){
    const B = budget(), C = cats();
    openSheet(`<div class="hx"><h3>Monthly budgets</h3><button class="ib" data-close>✕</button></div><p class="sp">Monthly budget per category. Leave one-offs empty.</p>
      ${C.map(c => `<label class="f bz-bf"><span>${esc(c)}</span><input class="in" data-bud="${esc(c)}" inputmode="numeric" value="${B[c] ? Number(B[c]).toLocaleString('en-US') : ''}" placeholder="0"></label>`).join('')}
      <p class="note" id="bzBudTot"></p><button class="btn n full" id="bzBudSave">Save budgets</button>`);
    const tot = () => { let t = 0; document.querySelectorAll('[data-bud]').forEach(i => t += num(i.value)); $('bzBudTot').textContent = `Total ${mk(t)} a month · ${mk(t * 12)} a year`; };
    document.querySelectorAll('[data-bud]').forEach(i => i.oninput = () => { const d = i.value.replace(/[^\d]/g, ''); i.value = d ? Number(d).toLocaleString('en-US') : ''; tot(); });
    tot(); document.querySelectorAll('#sheet [data-close]').forEach(b => b.onclick = closeSheet);
    $('bzBudSave').onclick = () => { const m = {}; document.querySelectorAll('[data-bud]').forEach(i => { const v = num(i.value); if(v) m[i.dataset.bud] = v; }); store.set('lhq_budget', {m, by:me().name, at:Date.now()}); closeSheet(); toast('Budgets saved'); render(); };
  }
  function bind(){
    if(window.BAL) BAL.bind();
    const on = (sel, fn) => document.querySelectorAll(sel).forEach(el => el.onclick = ev => fn(el, ev));
    on('[data-bznew]', () => sheet());
    on('[data-bzin]', () => incomeSheet());
    if(route.args[1] === 'new' && can('spend')){ history.replaceState(null, '', '#biz/spending'); route.args[1] = ''; sheet(); }   /* + New › Payment */
    on('[data-inedit]', el => { const e = (store.get('lhq_income', {}) || {})[el.dataset.inedit]; if(e) incomeSheet(Object.assign({}, e)); });
    on('[data-inok]', el => { const [sid, date] = el.dataset.inok.split('|'), d = due('lhq_income').find(x => x.sid === sid && x.date === date); if(!d) return;
      const L = d.last, e = {id:uid(), sid, date, cat:L.cat, amount:L.amount, from:L.from || '', what:L.what || '', method:L.method || '', rep:'m', at:Date.now(), by:me().name};
      const all = store.get('lhq_income', {}) || {}; all[e.id] = e; store.set('lhq_income', all); toast(`Recorded: ${mk(num(e.amount), e.date)} · ${e.cat}`); render(); });
    if(window.INS) INS.bind();
    if(window.MIN) MIN.bind();
    on('[data-bzedit]', el => { const e = (store.get('lhq_spend', {}) || {})[el.dataset.bzedit]; if(e) sheet(Object.assign({}, e)); });
    on('[data-bzp]', el => { hubGo('#biz/' + el.dataset.bzp); });
    on('[data-bzcsv]', el => csv(el.dataset.bzcsv));
    on('[data-bzbud]', () => budgetSheet());
    const copyOf = (sid, date, extra) => { const d = due().find(x => x.sid === sid && x.date === date); if(!d) return null; const L = d.last;
      const from = MONL[+L.date.slice(5, 7) - 1], to = MONL[+date.slice(5, 7) - 1];
      return Object.assign({id:uid(), sid, date, cat:L.cat, amount:L.amount, what:String(L.what || '').replace(new RegExp('\\b' + from + '\\b', 'g'), to), to:L.to || '', method:L.method || '', rep:'m'}, extra || {}); };
    on('[data-bzok]', el => { const [sid, date] = el.dataset.bzok.split('|'), e = copyOf(sid, date); if(!e) return; saveEntry(e); toast(`Recorded: ${mk(num(e.amount), e.date)} for ${e.cat}`); render(); });
    on('[data-bzchg]', el => { const [sid, date] = el.dataset.bzchg.split('|'), e = copyOf(sid, date); if(e) sheet(null, e); });
    on('[data-bzskip]', el => { const [sid, date] = el.dataset.bzskip.split('|'), e = copyOf(sid, date, {skip:true, amount:0}); if(!e) return; saveEntry(e); toast('Skipped for this month. It comes back next month.'); render(); });
  }

  /* ---------- Home cards ---------- */
  function cardProfit(){
    const m = thisMonth(), f = figures([m]), p = figures([addMonth(m, -1)]);
    const tr = p.profit ? Math.round((f.profit - p.profit) / Math.abs(p.profit) * 100) : null;
    return `${L('#biz/pl', (f.profit < 0 ? '−' : '') + mkShort(Math.abs(f.profit)), 'v')}${L('#biz/money/' + m, `${mkShort(f.inc)} in`)}${L('#biz/spending/' + m, `${mkShort(f.exp)} spent`)}<div class="s">${f.inc ? pct(f.profit, f.inc) + '% margin' : 'Nothing received yet'}</div><div class="tr fl">So far this month</div>`;
  }
  function cardSpend(){
    const m = thisMonth(), f = figures([m]), B = budget(), b = Object.values(B).reduce((a, v) => a + num(v), 0), D = due().length;
    const top = Object.entries(f.byCat).sort((a, c) => c[1] - a[1])[0];
    return `${L('#biz/spending/' + m, `${mkShort(f.exp)} <small>spent</small>`, 'v')}${b && can('pl') ? `<div class="bar"><i style="width:${Math.min(100, pct(f.exp, b))}%"></i></div><div class="s">of ${mkShort(b)} budget</div>` : `<div class="s">${f.n} payment${f.n === 1 ? '' : 's'} recorded</div>`}${top ? L(`#biz/spending/${m}/${encodeURIComponent(top[0])}`, `Most on ${esc(top[0])}: ${mkShort(top[1])}`) : ''}${D ? L('#biz/spending/' + m, `${D} repeating cost${D === 1 ? '' : 's'} to confirm`, 's warn') : ''}`;
  }

  return {page, bind, cardProfit, cardSpend, figures, due, months, fyOf, thisMonth, monthName, monShort, addMonth, fyMonths, fyLabel, periodLabel, shift, lastYear,
    isM, isQ, isY, qOf, qMonths, cats, spendLive, incomeLive, budget, loans, ONEOFF, NOT_COST, NOT_INCOME, INCOME_TYPES, mayEdit, uid, saveEntry};
})();

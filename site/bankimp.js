/* LHQ Hub › Business › Bank statements (Mockup 34, approved 5 Dec 2026). The Director or the Accountant uploads NBM's PDF; the Hub
   reads it here (pdf.js, nothing leaves the phone until Add), checks every balance follows from the one before, drops reversals,
   adds up bank charges, sorts lines by the rules and suggests the student for each family payment. Only unclear lines need a
   decision; what's decided can be remembered (a rule, or "every payment from this payer is for this student").
   Add sends it to the server (POST bank): money out → Spending, money in → Money in (family payments as "Fees (from bank)",
   counted as fees by Business and the Advisor), month-end balances → Balances. Undo within 30 days. Reading: bankp.js. */
window.BANK = (function(){
  const e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const may = () => HD.isDir() || HD.can('acct');
  const re = () => { if(typeof render === 'function') render(); };
  const B = () => store.get('lhq_bank', {}) || {}, rules = () => (B().rules && B().rules.length ? B().rules : BANKP.START), payers = () => B().payers || {};
  const mkf = v => (v < 0 ? '−' : '') + Math.abs(v).toLocaleString('en-GB', {maximumFractionDigits: 2});
  const mk = v => { const a = Math.abs(v); return (v < 0 ? '−' : '') + 'MWK ' + (a >= 1e6 ? (a / 1e6).toFixed(1) + 'm' : a >= 1e3 ? Math.round(a / 1e3) + 'k' : Math.round(a)); };
  const dl = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'});
  const dS = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', {day: 'numeric', month: 'short'});
  const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const banks = () => (window.BAL ? BAL.accounts() : []).filter(a => a.k === 'bank');
  let ST = null;   // the statement being reviewed: {P, R, rows, file, acct, tab, more, rules, payers}
  let ACCT = null;

  /* ---------- reading the PDF ---------- */
  let PDFJS = null;
  async function pdfjs(){ if(PDFJS) return PDFJS; PDFJS = await import('/lib/pdfjs/pdf.min.mjs'); PDFJS.GlobalWorkerOptions.workerSrc = '/lib/pdfjs/pdf.worker.min.mjs'; return PDFJS; }
  async function read(file){
    const lib = await pdfjs(), doc = await lib.getDocument({data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false}).promise, pages = [];
    for(let i = 1; i <= doc.numPages; i++){ const c = await (await doc.getPage(i)).getTextContent(); pages.push(c.items.filter(t => t.str !== undefined).map(t => ({s: t.str, x: t.transform[4], y: t.transform[5]}))); }
    return BANKP.parse(pages);
  }
  function ctx(){ const docs = (HD.saved || []).filter(d => d && !d.del), R = docs.filter(d => d.type === 'receipt');
    const S = Object.values(store.get('lhq_spend', {}) || {}).filter(x => x && !x.del), I = Object.values(store.get('lhq_income', {}) || {}).filter(x => x && !x.del);
    return {names: [...new Set((HD.students() || []).map(s => s.name).filter(Boolean))], receipts: R.map(r => ({id: r.id, date: r.date, amount: +String(r.received || 0).replace(/[^\d.]/g, '') || 0})),
      since: R.map(r => r.date).filter(Boolean).sort()[0] || '', spend: S.filter(x => x.src !== 'bank').map(x => ({id: x.id, date: x.date, amount: +String(x.amount || 0).replace(/[^\d.]/g, '') || 0})),
      imported: new Set(S.concat(I).filter(x => x.src === 'bank').map(x => x.id)),
      slips: Object.entries(((store.get('lhq_pay', {}) || {}).slips) || {}).filter(([, v]) => v && ['confirmed', 'signed'].includes(v.st)).map(([k, v]) => ({id: k, name: k.split('|')[0], ym: k.split('|')[1], amount: +((v.snap || {}).total) || 0}))}; }
  async function upload(file){
    if(!file) return; if(!/pdf$/i.test(file.type || file.name)) return toast('Choose the PDF from NBM internet banking');
    ST = {busy: 1, file: file.name}; re();
    try{ const P = await read(file);
      if(!P.tx.length){ ST = {err: "No transactions found. This reads NBM's internet-banking PDF; a scanned or photographed statement can't be read."}; return re(); }
      const book = {rules: rules(), payers: Object.assign({}, payers())}, R = BANKP.prepare(P, book, ctx());
      ST = {P, R, rows: R.rows, file: file.name, acct: ACCT || ((banks().find(a => a.main) || banks()[0] || {}).id || ''), tab: R.stats.dec ? 'dec' : R.stats.fam ? 'fam' : 'auto', more: 0, rules: book.rules.slice(), payers: book.payers};
      location.hash = '#bank/new'; re();
    }catch(err){ ST = {err: 'Could not read this PDF: ' + (err && err.message || err)}; re(); }
  }

  /* ---------- the list ---------- */
  function cover(){ const I = Object.values(B().imp || {}).filter(x => !x.undone), now = HD.today().slice(0, 7), y0 = Math.min(2025, ...I.map(x => +x.from.slice(0, 4))), y1 = +now.slice(0, 4);
    const on = ym => I.some(x => x.from.slice(0, 7) <= ym && x.to.slice(0, 7) >= ym), out = [];
    for(let y = y0; y <= y1; y++) out.push(`<div class="bk-yl">${y}</div><div class="bk-cov">${MON.map((m, i) => { const ym = y + '-' + String(i + 1).padStart(2, '0'); return `<span class="${on(ym) ? 'on' : ''}${ym === now ? ' now' : ''}" title="${m} ${y}${on(ym) ? ' · read in' : ' · no statement yet'}">${m[0]}</span>`; }).join('')}</div>`);
    const n = []; for(let y = y0; y <= y1; y++) for(let i = 1; i <= 12; i++){ const ym = y + '-' + String(i).padStart(2, '0'); if(ym <= now) n.push(on(ym)); }
    return {html: out.join(''), got: n.filter(Boolean).length, all: n.length}; }
  function listPage(){
    if(!may()) return '<p class="empty">For the Director and the Accountant.</p>';
    const I = Object.values(B().imp || {}).sort((a, b) => b.at - a.at), C = cover(), A = banks();
    const busy = ST && ST.busy, err = ST && ST.err;
    return `<a class="crumb" href="#biz">‹ Business</a><div class="ph"><div class="tt"><h1>Bank statements</h1><p>Read NBM's PDF into the Hub: spending, money in and month-end balances</p></div></div>
      ${A.length > 1 ? `<div class="f"><span>Account</span></div><div class="chips">${A.map(a => `<button type="button" class="chip${(ACCT || (A.find(x => x.main) || A[0]).id) === a.id ? ' on' : ''}" data-bkacct="${e(a.id)}">${e(a.n)}</button>`).join('')}</div>` : ''}
      <label class="bk-drop${busy ? ' busy' : ''}"><input type="file" accept="application/pdf,.pdf" id="bkFile" hidden>${busy ? `<b>Reading ${e(ST.file)}…</b>Every line and balance is being checked` : '<b>Upload a statement</b>The PDF from NBM internet banking · any length · lines already in are skipped'}</label>
      ${err ? `<div class="card pad" style="border-color:var(--rd)"><b>That didn't work</b><p class="note" style="margin:4px 0 0">${e(err)}</p></div>` : ''}
      <div class="card pad"><div class="bk-row"><b>Months read in</b><span class="tag ${C.got ? 'ok' : ''}">${C.got} of ${C.all}</span></div>${C.html}<p class="note" style="margin:8px 0 0">Green: read in from a statement. The Advisor uses these months for the years before the Hub.</p></div>
      <div class="h2">Imported</div><div class="card">${I.map(x => `<a class="it" href="#bank/imp/${e(x.id)}"><span class="t"><b>${dl(x.from)} – ${dl(x.to)}</b><small>${x.lines} lines · ${x.nI} in, ${x.nS} out${x.skip ? ' · ' + x.skip + ' already in' : ''} · ${e(x.by)}, ${dl(new Date(x.at).toISOString().slice(0, 10))}</small></span>${x.undone ? '<span class="tag">undone</span>' : '<span class="tag ok">✓ added</span>'}</a>`).join('') || '<p class="empty">Nothing yet.</p>'}</div>
      <div class="card"><a class="it" href="#bank/rules"><span class="t"><b>Rules</b><small>${rules().length} rules · ${Object.keys(payers()).length} families known by who pays</small></span><span class="chev">›</span></a></div>
      <p class="note">The PDF is read on this device. Only the lines you add are saved, not the file.</p>`; }

  /* ---------- review ---------- */
  const isIn = r => r.amt > 0, famQ = r => !r.ok && r.fam, decQ = r => !r.ok && !r.fam;
  const cnt = () => ({dec: ST.rows.filter(decQ).length, fam: ST.rows.filter(famQ).length, auto: ST.rows.filter(r => r.ok).length, all: ST.rows.length});
  const alike = r => ST.rows.filter(z => !z.ok && !isIn(z) && BANKP.keyOut(z) === BANKP.keyOut(r)).length;
  function rowH(r){ const inn = isIn(r), f = inn && r.cat === 'Family payment', L = inn ? BANKP.IN : BANKP.OUT;
    const ru = r.rule && r.rule !== 'chg' ? ST.rules.find(x => x.id === r.rule) : null;
    const why = r.dup ? '<span class="tag">already in · skipped</span>' : r.match ? `<span class="tag ok">${inn ? 'matches a receipt' : /^pay:/.test(r.match) ? 'matches a payslip' : 'already in Spending'} · skipped</span>` : r.ok ? (ru ? `<span class="tag ok">rule: ${e(ru.w.split('|').slice(0, 3).join(', '))}</span>` : r.how === 'payer' ? '<span class="tag ok">known payer</span>' : r.rule === 'chg' ? '<span class="tag ok">added up</span>' : '<span class="tag ok">✓</span>') : `<span class="bk-why">${e(r.why || 'Check')}${r.norct ? ' · no receipt in the Hub' : ''}</span>`;
    let d = `<select class="in" data-bkcat="${e(r.id)}"${r.dup || r.match ? ' disabled' : ''}>${r.cat ? '' : '<option value="">Choose…</option>'}${L.map(c => `<option${c === r.cat ? ' selected' : ''}>${e(c)}</option>`).join('')}</select>`;
    if(f && !r.dup && !r.match) d += `<input class="in" data-bkstu="${e(r.id)}" list="bkStu" value="${e(r.stu || '')}" placeholder="Student">${r.ok ? '' : `<label class="bk-rem"><input type="checkbox" data-bkrem="${e(r.id)}" ${r.payer ? '' : 'disabled'}><span>${r.payer ? `Every payment from <b>${e(r.payer)}</b> is for this student` : 'No payer name to remember'}</span></label>`}`;
    else if(!r.ok && !inn) d += `<label class="bk-rem"><input type="checkbox" data-bkrem="${e(r.id)}" ${alike(r) > 1 ? 'checked' : ''}><span>Remember: “${e(BANKP.keyOut(r))}” → this${alike(r) > 1 ? ` · <b>${alike(r)} alike here</b>, decided at once` : ''}</span></label>`;
    if(!r.ok) d += `<button class="btn sm" data-bkok="${e(r.id)}">${f ? 'Confirm' : 'Done'}</button>`;
    return `<div class="bk-rw${r.ok ? ' bk-done' : ''}"><span class="dt">${dS(r.d)}</span><span class="nt">${e(r.n || '(no note)')}<small>${e(r.ty)}${r.payer ? ' · from ' + e(r.payer) : ''}${r.who ? ' · tutor ' + e(r.who) : ''}</small>${why}</span><span class="bk-am${inn ? ' bk-in' : ''}">${inn ? '+' : ''}${mkf(r.amt)}</span><span class="dec">${d}</span></div>`; }
  function reviewPage(){
    if(!ST || !ST.R) return listPage();
    const S = ST.R.stats, P = ST.P, c = cnt(), tab = ST.tab, rows = ST.rows.filter(r => tab === 'all' || (tab === 'auto' ? r.ok : tab === 'fam' ? famQ(r) : decQ(r))), lim = 120 + ST.more * 200;
    const live = ST.rows.filter(r => !r.dup && !r.match && r.cat !== 'Not LHQ money');
    const sum = f => live.filter(f).reduce((a, r) => a + r.amt, 0);
    const left = c.dec + c.fam, acc = banks().find(a => a.id === ST.acct);
    return `<a class="crumb" href="#bank">‹ Bank statements</a><div class="ph"><div class="tt"><h1>Review · ${dS(P.from)} – ${dl(P.to)}</h1><p>${e(ST.file)} · ${left ? left + ' left to decide' : 'all decided'} · nothing is saved until you press Add</p></div>
      <div class="acts"><button class="btn sm" data-bkacc>Accept all suggestions</button><button class="btn sm n" data-bkadd${left ? ' disabled' : ''}>Add to the Hub</button></div></div>
      <div class="card pad">
        <div class="bk-chk"><i class="${P.breaks.length ? 'w' : ''}">${P.breaks.length ? '!' : '✓'}</i><span><b>${S.lines} lines read${P.breaks.length ? ` · ${P.breaks.length} don't follow` : ''}</b><small>${P.breaks.length ? 'A balance doesn\'t follow from the one before at ' + P.breaks.slice(0, 4).map(i => dS(P.tx[i].d)).join(', ') + '. A page may be missing. Check the PDF before adding.' : 'Every balance follows from the one before: nothing missed or misread'}</small></span></div>
        <div class="bk-chk"><i class="${P.endOk ? '' : 'w'}">${P.endOk ? '✓' : '!'}</i><span><b>Opening MWK ${mkf(P.open)} → closing MWK ${mkf(P.close)}</b><small>${P.end == null ? 'No "Balance at Period End" on the last page' : P.endOk ? 'Matches "Balance at Period End"' : 'Doesn\'t match "Balance at Period End" (MWK ' + mkf(P.end) + ')'}</small></span></div>
        <div class="bk-chk"><i>✓</i><span><b>${S.rev} reversals dropped · ${S.chgN} bank charges added up</b><small>MWK ${mkf(S.chg)} in charges, one line a month</small></span></div>
        ${S.dup || S.matched ? `<div class="bk-chk"><i>✓</i><span><b>${S.dup + S.matched} already in the Hub</b><small>${S.dup ? S.dup + ' from an earlier statement' : ''}${S.dup && S.matched ? ' · ' : ''}${S.matched ? S.matched + ' match a receipt or payment already recorded' : ''}: skipped</small></span></div>` : ''}
        ${S.norct ? `<div class="bk-chk"><i class="w">!</i><span><b>${S.norct} family payments have no receipt in the Hub</b><small>They're added as fees from the bank; make receipts in Documents if you'd rather</small></span></div>` : ''}
        ${banks().length > 1 ? `<div class="bk-row" style="margin-top:6px"><span class="note" style="margin:0">Account</span><select class="in" data-bkacct2 style="max-width:220px">${banks().map(a => `<option value="${e(a.id)}"${a.id === ST.acct ? ' selected' : ''}>${e(a.n)}</option>`).join('')}</select></div>` : acc ? `<p class="note" style="margin:6px 0 0">Account: ${e(acc.n)}</p>` : ''}</div>
      <div class="bk-tot"><div><span>Family payments</span><b>${mk(sum(r => isIn(r) && r.cat === 'Family payment'))}</b></div><div><span>Other money in</span><b>${mk(sum(r => isIn(r) && r.cat !== 'Family payment'))}</b></div><div><span>LHQ costs</span><b>${mk(-sum(r => !isIn(r) && r.cat && r.cat !== 'Owner drawings' && r.cat !== 'Loan repayment'))}</b></div><div><span>Owner drawings</span><b>${mk(-sum(r => r.cat === 'Owner drawings'))}</b></div></div>
      <div class="chips">${[['dec', 'To decide', c.dec], ['fam', 'Families', c.fam], ['auto', 'Sorted', c.auto], ['all', 'All', c.all]].map(([k, l, n]) => `<button type="button" class="chip${tab === k ? ' on' : ''}" data-bktab="${k}">${l} <em>${n}</em></button>`).join('')}</div>
      ${!rows.length ? `<p class="empty">${tab === 'dec' ? 'Nothing left to decide. ✓' : tab === 'fam' ? 'Every family payment has a student. ✓' : 'Nothing here.'}</p>` : `<div class="card bk-list">${rows.slice(0, lim).map(rowH).join('')}</div>${rows.length > lim ? `<button class="btn full" data-bkmore>Show more (${rows.length - lim})</button>` : ''}`}
      <datalist id="bkStu">${[...new Set(ctx().names.concat(ST.rows.map(r => r.stu)).filter(Boolean))].sort().map(s => `<option value="${e(s)}">`).join('')}</datalist>
      ${left ? '' : '<button class="btn n full" data-bkadd style="margin-top:10px">Add to the Hub</button>'}`; }
  const rowOf = id => ST.rows.find(r => r.id === id);
  function decide(r){ const rem = document.querySelector(`[data-bkrem="${CSS.escape(r.id)}"]`), stu = document.querySelector(`[data-bkstu="${CSS.escape(r.id)}"]`);
    if(stu) r.stu = stu.value.trim();
    if(!r.cat) return toast('Choose a category');
    if(isIn(r) && r.cat === 'Family payment' && !r.stu) return toast('Which student?');
    r.ok = 1;
    if(rem && rem.checked){
      if(isIn(r) && r.payer){ ST.payers[BANKP.nk(r.payer)] = r.stu; ST.rows.forEach(z => { if(!z.ok && z.payer && BANKP.nk(z.payer) === BANKP.nk(r.payer) && z.cat === 'Family payment'){ z.stu = r.stu; z.ok = 1; z.how = 'payer'; } }); }
      else if(!isIn(r)){ const k = BANKP.keyOut(r), id = 'u' + Date.now().toString(36); ST.rules.unshift({id, w: k, on: 'key', c: r.cat, kind: 'out'}); ST.rows.forEach(z => { if(!isIn(z) && BANKP.keyOut(z) === k && (!z.ok || z === r)){ z.cat = r.cat; z.ok = 1; z.rule = id; } }); }
    }
    re(); }
  async function add(){ const left = cnt(); if(left.dec + left.fam) return toast('Decide the lines left first');
    const P = ST.P, S = ST.R.stats, rows = ST.rows.filter(r => !r.dup && !r.match).map(r => ({id: r.id, d: r.d, amt: r.amt, cat: r.cat, n: r.n, stu: r.stu || '', payer: r.payer || '', who: r.who || ''}));
    const btns = document.querySelectorAll('[data-bkadd]'); btns.forEach(b => { b.disabled = true; b.textContent = 'Adding…'; });
    try{ const j = await hub.api('bank', {method: 'POST', body: JSON.stringify({action: 'add', acct: ST.acct, imp: {from: P.from, to: P.to, open: P.open, close: P.close, lines: S.lines, rev: S.rev, chgN: S.chgN, file: ST.file, bank: 'NBM'}, rows, ends: ST.R.ends, rules: ST.rules, payers: ST.payers})});
      await hub.pull(); ST = null; toast(`Added · ${j.nI} in, ${j.nS} out${j.nB ? ', ' + j.nB + ' month-end balances' : ''}${j.skip ? ' · ' + j.skip + ' skipped' : ''}`); location.replace('#bank/imp/' + j.id);
    }catch(err){ toast(err.message); btns.forEach(b => { b.disabled = false; b.textContent = 'Add to the Hub'; }); } }

  /* ---------- an import ---------- */
  function impPage(id){ const x = (B().imp || {})[id]; if(!x) return '<a class="crumb" href="#bank">‹ Bank statements</a><p class="empty">Not found.</p>';
    const S = Object.values(store.get('lhq_spend', {}) || {}).filter(z => z && z.imp === id && !z.del), I = Object.values(store.get('lhq_income', {}) || {}).filter(z => z && z.imp === id && !z.del);
    const ms = [...new Set(S.concat(I).map(z => z.date.slice(0, 7)))].sort(), cost = z => !/owner drawings|loan repayment/i.test(z.cat);
    const fin = m => I.filter(z => z.date.startsWith(m) && z.cat === 'Fees (from bank)').reduce((a, z) => a + z.amount, 0), fout = m => S.filter(z => z.date.startsWith(m) && cost(z)).reduce((a, z) => a + z.amount, 0), mx = Math.max(1, ...ms.map(fin), ...ms.map(fout));
    const byC = {}; S.forEach(z => { byC[z.cat] = (byC[z.cat] || 0) + z.amount; }); const byI = {}; I.forEach(z => { byI[z.cat] = (byI[z.cat] || 0) + z.amount; });
    const canUndo = !x.undone && Date.now() - x.at < 30 * 864e5;
    return `<a class="crumb" href="#bank">‹ Bank statements</a><div class="ph"><div class="tt"><h1>${dS(x.from)} – ${dl(x.to)}</h1><p>${e(x.file || 'Statement')} · added by ${e(x.by)}, ${dl(new Date(x.at).toISOString().slice(0, 10))}${x.undone ? ' · undone by ' + e(x.undoneBy || '') : ''}</p></div></div>
      ${x.undone ? '<div class="card pad"><b>Undone</b><p class="note" style="margin:4px 0 0">Its lines were taken out of Spending, Money in and Balances.</p></div>' : `
      <div class="card pad"><b>By month</b>${ms.map(m => `<div style="margin-top:9px"><div class="bk-row" style="font-size:13px"><b>${MON[+m.slice(5) - 1]} ${m.slice(0, 4)}</b><span>fees ${mk(fin(m))} · costs ${mk(fout(m))}</span></div><div class="bk-bar"><i style="width:${fin(m) / mx * 100}%"></i></div><div class="bk-bar o"><i style="width:${fout(m) / mx * 100}%"></i></div></div>`).join('')}
        <div class="bk-lg"><span><i></i>family payments</span><span><i class="o"></i>LHQ costs</span></div></div>
      <div class="h2">Money in · ${I.length}</div><div class="card">${Object.entries(byI).sort((a, b) => b[1] - a[1]).map(([c, v]) => `<a class="it" href="#biz/money/fy${(+x.from.slice(5, 7) >= 9 ? +x.from.slice(0, 4) : +x.from.slice(0, 4) - 1)}"><span class="t"><b>${e(c)}</b><small>${I.filter(z => z.cat === c).length} payments</small></span><b>${mk(v)}</b></a>`).join('') || '<p class="empty">None.</p>'}</div>
      <div class="h2">Money out · ${S.length}</div><div class="card">${Object.entries(byC).sort((a, b) => b[1] - a[1]).map(([c, v]) => `<a class="it" href="#biz/spending"><span class="t"><b>${e(c)}</b><small>${S.filter(z => z.cat === c).length} payments${/owner drawings/i.test(c) ? ' · not an LHQ cost' : ''}</small></span><b>${mk(v)}</b></a>`).join('') || '<p class="empty">None.</p>'}</div>
      <p class="note">${x.nB ? x.nB + ' month-end balances went into Balances. ' : ''}${x.skip ? x.skip + ' lines were already in the Hub and were skipped. ' : ''}The Advisor counts these months from now on.</p>`}
      ${canUndo ? '<button class="btn full" data-bkundo="' + e(id) + '" style="margin-top:10px">Undo this import</button><p class="note">Undo takes its lines out of Spending, Money in and Balances. Possible for 30 days.</p>' : ''}`; }

  /* ---------- rules ---------- */
  function rulesPage(){ if(!may()) return '<p class="empty">For the Director and the Accountant.</p>';
    const L = rules(), Pm = payers(), cats = BANKP.OUT.concat(BANKP.IN.filter(c => c !== 'Family payment'));
    return `<a class="crumb" href="#bank">‹ Bank statements</a><div class="ph"><div class="tt"><h1>Rules</h1><p>Used on every statement · the first rule that fits wins · bank charges are always added up</p></div></div>
      <div class="card">${L.map((x, i) => `<div class="it"><span class="t"><b>${x.on === 'type' ? 'Type is ' : x.on === 'key' ? 'Note starts ' : 'Note has '}“${e(x.w.split('|').join('”, “'))}”${x.kind === 'in' ? ' · money in' : ''}</b><small>→ ${e(x.c)}${x.x ? ' · ' + e(x.x) : ''}</small></span><button class="ib" data-bkru="${i}" aria-label="Move up">↑</button><button class="ib" data-bkre="${i}" aria-label="Edit">✎</button><button class="ib" data-bkrd="${i}" aria-label="Remove">✕</button></div>`).join('')}</div>
      <button class="btn n full" data-bkre="new">+ Add a rule</button>
      <div class="h2">Families known by who pays · ${Object.keys(Pm).length}</div><div class="card">${Object.entries(Pm).sort().map(([p, s]) => `<div class="it"><span class="t"><b>${e(p.replace(/\b\w/g, c => c.toUpperCase()))}</b><small>→ ${e(s)}</small></span><button class="ib" data-bkpd="${e(p)}" aria-label="Remove">✕</button></div>`).join('') || '<p class="empty">Tick "every payment from…" when reviewing and the payer lands here.</p>'}</div>
      ${B().rules ? '' : '<p class="note">These are the starting rules from your NBM sample. Changing one saves your own list.</p>'}`; }
  async function saveBook(patch){ try{ await hub.api('bank', {method: 'POST', body: JSON.stringify(Object.assign({action: 'book'}, patch))}); await hub.pull(); re(); toast('Saved'); }catch(err){ toast(err.message); } }
  function ruleSheet(i){ const L = rules().slice(), x = i === 'new' ? {id: 'u' + Date.now().toString(36), w: '', on: 'note', c: 'Running costs', kind: 'out'} : Object.assign({}, L[+i]), cats = BANKP.OUT.concat(BANKP.IN.filter(c => c !== 'Family payment'));
    openSheet(`<div class="hx"><h3>${i === 'new' ? 'New rule' : 'Rule'}</h3><button class="ib" data-close>✕</button></div>
      <label class="f"><span>Look at</span><select class="in" id="brOn">${[['note', 'The note has'], ['key', 'The note starts with'], ['type', 'The type is']].map(([k, l]) => `<option value="${k}"${x.on === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="f"><span>Words (separate with |)</span><input class="in" id="brW" value="${e(x.w)}" placeholder="kate|tpt kate"></label>
      <label class="f"><span>Then it's</span><select class="in" id="brC">${cats.map(c => `<option${c === x.c ? ' selected' : ''}>${e(c)}</option>`).join('')}</select></label>
      <label class="f"><span>Note (optional)</span><input class="in" id="brX" value="${e(x.x || '')}"></label>
      <button class="btn n full" id="brGo" style="margin-top:10px">Save</button>`);
    document.getElementById('brGo').onclick = () => { x.on = document.getElementById('brOn').value; x.w = document.getElementById('brW').value.trim().toLowerCase(); x.c = document.getElementById('brC').value; x.x = document.getElementById('brX').value.trim(); x.kind = BANKP.IN.includes(x.c) ? 'in' : 'out';
      if(!x.w) return toast('Words to look for'); if(i === 'new') L.unshift(x); else L[+i] = x; closeSheet(); saveBook({rules: L}); }; }

  /* ---------- events ---------- */
  document.addEventListener('change', ev => { const t = ev.target;
    if(t.id === 'bkFile') return upload(t.files && t.files[0]);
    if(!ST || !ST.rows) return;
    if(t.dataset.bkcat){ const r = rowOf(t.dataset.bkcat); if(!r) return; r.cat = t.value; if(r.ok && r.cat === 'Family payment' && !r.stu) r.ok = 0; re(); }
    if(t.dataset.bkstu){ const r = rowOf(t.dataset.bkstu); if(r) r.stu = t.value.trim(); }
    if(t.hasAttribute('data-bkacct2')) ST.acct = t.value;
  });
  document.addEventListener('click', ev => { const t = ev.target.closest('[data-bkacct],[data-bktab],[data-bkok],[data-bkacc],[data-bkadd],[data-bkmore],[data-bkundo],[data-bkru],[data-bkrd],[data-bkre],[data-bkpd]'); if(!t) return; const x = t.dataset;
    if(x.bkacct){ ACCT = x.bkacct; return re(); }
    if(x.bktab){ ST.tab = x.bktab; ST.more = 0; return re(); }
    if(x.bkok){ const r = rowOf(x.bkok); if(r) decide(r); return; }
    if(x.bkacc !== undefined){ let n = 0; ST.rows.forEach(r => { if(!r.ok && r.cat && (!(isIn(r) && r.cat === 'Family payment') || r.stu)){ r.ok = 1; n++; } }); toast(n + ' accepted'); return re(); }
    if(x.bkadd !== undefined) return add();
    if(x.bkmore !== undefined){ ST.more++; return re(); }
    if(x.bkundo){ if(!confirm('Undo this import? Its lines come out of Spending, Money in and Balances.')) return; hub.api('bank', {method: 'POST', body: JSON.stringify({action: 'undo', id: x.bkundo})}).then(() => hub.pull()).then(() => { toast('Undone'); re(); }).catch(err => toast(err.message)); return; }
    if(x.bkru){ const i = +x.bkru; if(!i) return; const L = rules().slice(); [L[i - 1], L[i]] = [L[i], L[i - 1]]; return saveBook({rules: L}); }
    if(x.bkrd){ if(!confirm('Remove this rule?')) return; const L = rules().slice(); L.splice(+x.bkrd, 1); return saveBook({rules: L}); }
    if(x.bkre) return ruleSheet(x.bkre);
    if(x.bkpd){ const o = Object.assign({}, payers()); delete o[x.bkpd]; return saveBook({payers: o}); }
  });
  function route(a, b){ if(!may()) return '<p class="empty">For the Director and the Accountant.</p>'; return '<div class="mw">' + (a === 'new' ? reviewPage() : a === 'rules' ? rulesPage() : a === 'imp' ? impPage(b) : listPage()) + '</div>'; }
  return {may, route};
})();

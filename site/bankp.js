/* LHQ Hub › reading a bank statement (Mockup 34, approved 5 Dec 2026). Pure functions, no screen: used by the page (bankimp.js)
   and by the tests. Built around NBM's internet-banking PDF: one line per transaction with date, type, reference, value date,
   amount (− out) and running balance, then the note on the lines under it.
   parse(pages) → {tx, open, close, end, from, to, breaks}  ·  prepare(parsed, book, ctx) → {rows, stats}
   book = lhq_bank: {rules: [{id, w: 'tutor pay|part pay', c: 'Tutor pay', on: 'note'|'type'|'to', kind: 'in'|'out', x}], payers: {payer: student}} */
(function(root){
  const MO = {JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12};
  const DATE = /^(\d\d) ([A-Z]{3}) (\d\d)$/, NUM = /^-?[\d,]+\.\d\d$/;
  const iso = s => { const m = DATE.exec(s); return m && MO[m[2]] ? `20${m[3]}-${String(MO[m[2]]).padStart(2, '0')}-${m[1]}` : null; };
  const n = s => +String(s).replace(/,/g, '');
  const r2 = v => Math.round(v * 100) / 100;

  /* pages: [[{s, x, y}]] as pdf.js gives them (y grows upwards) */
  function parse(pages){
    const tx = []; let cur = null, end = null;
    pages.forEach(items => {
      const L = [];
      items.filter(i => i.s && i.s.trim()).sort((a, b) => b.y - a.y || a.x - b.x).forEach(i => { const l = L.find(l => Math.abs(l.y - i.y) < 4); if(l) l.t.push(i); else L.push({y: i.y, t: [i]}); });
      L.forEach(l => { const t = l.t.sort((a, b) => a.x - b.x).map(i => i.s.trim()), s = t.join(' ');
        if(/^Balance at Period End/i.test(s)){ const v = t.find(x => NUM.test(x)); if(v) end = n(v); return; }
        if(/^\d+ \w+ 20\d\d$/.test(s) || /^\d+:\d+:\d+$/.test(s) || /^Page \d+ of \d+$/.test(s)) return;
        if(DATE.test(t[0]) && t.length >= 5 && NUM.test(t[t.length - 1]) && NUM.test(t[t.length - 2])){
          cur = {d: iso(t[0]), ty: t[1], ref: String(t[2]).split('\\')[0], amt: n(t[t.length - 2]), bal: n(t[t.length - 1]), raw: [], i: tx.length}; tx.push(cur); return; }
        if(!cur) return;
        if(!cur.raw.length && /^[a-z0-9]{1,3}$/.test(s) && !cur.tyDone){ cur.ty += s; cur.tyDone = 1; return; }   // "Account Transfer Charge" + "s"
        cur.raw.push(s); });
    });
    const breaks = []; for(let i = 1; i < tx.length; i++) if(Math.abs(r2(tx[i - 1].bal + tx[i].amt) - tx[i].bal) > 0.01) breaks.push(i);
    tx.forEach(t => { t.n = note(t); delete t.tyDone; });
    const open = tx.length ? r2(tx[0].bal - tx[0].amt) : 0, close = tx.length ? tx[tx.length - 1].bal : 0;
    return {tx, open, close, end, from: tx.length ? tx[0].d : '', to: tx.length ? tx[tx.length - 1].d : '', breaks, endOk: end == null || Math.abs(end - close) < 0.01};
  }
  function note(t){
    let s = t.raw.join(''); s = s.replace(/AC-MWK\d+/g, ''); s = s.replace(/^[A-Z0-9]{16}(?=\S)/, '').replace(/^[A-Z0-9]{16}$/, '');
    s = s.replace(/\*?LEARN ?H ?Q[\s\S]*$/i, '').replace(/Page \d+ of \d+/g, '').replace(/\*{2,}/g, '*').replace(/^[*.\s]+|[*.\s]+$/g, '');
    return s;
  }
  const CHARGE = t => /^Account Transfer Charges?$/.test(t.ty) || /^(VAT CHARGE|CARDLESS CHARGE)$/i.test(t.ty) || /COMMISSION/i.test(t.raw.join('')) || (t.ty === 'E-Debit' && /service ?fee|servicefee|bnetvat|ebundle/i.test(t.raw.join('')));
  const CASH = t => /cash withdrawal/i.test(t.ty);

  /* the rules LHQ starts with (from the NBM sample, 5 Dec 2026); each can be edited or removed */
  const START = [
    {id: 'r1', w: 'tutor pay|part pay', c: 'Tutor pay', kind: 'out', x: 'tutor from the note'},
    {id: 'r3', w: 'tithe|hosp|hspt|meds|medicine|dad|bus fare', c: 'Owner drawings', kind: 'out', x: 'not an LHQ cost'},
    {id: 'r2', w: 'rental', c: 'Rentals', kind: 'out'},
    {id: 'r4', w: 'guard|admin', c: 'Salaries', kind: 'out'},
    {id: 'r5', w: 'tpt|transport', c: 'Transportation', kind: 'out'},
    {id: 'r6', w: 'data|airtime|phone', c: 'Communication', kind: 'out'},
    {id: 'r7', w: 'stationery|rim|toner|paper', c: 'Stationery', kind: 'out'},
    {id: 'r8', w: 'flyers|poster', c: 'Marketing', kind: 'out'},
    {id: 'r9', w: 'water|escom|electricity', c: 'Utilities', kind: 'out'},
    {id: 'r10', w: 'mgt', c: 'Running costs', kind: 'out'},
    {id: 'r11', w: '0995034808', c: 'Running costs', kind: 'out', x: 'spent through my wallet'},
    {id: 'r14', w: 'misc', c: 'Running costs', kind: 'out'},
    {id: 'r13', w: 'cash withdrawal', on: 'type', c: 'Running costs', kind: 'out', x: 'cash for the day-to-day'},
    {id: 'r15', w: 'airtime purchase', on: 'type', c: 'Communication', kind: 'out'},
    {id: 'r12', w: 'rentals', c: 'Sublet income (ended)', kind: 'in', x: 'we no longer sublet'}];
  const IN = ['Family payment', 'Sublet income (ended)', 'Owner money in', 'Loan received', 'Other income', 'Not LHQ money'];
  const OUT = ['Tutor pay', 'Salaries', 'Rentals', 'Running costs', 'Transportation', 'Stationery', 'Communication', 'Utilities', 'Marketing', 'Purchases', 'Maintenance', 'Bank charges', 'Owner drawings', 'Loan repayment', 'Not LHQ money'];
  const nk = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const keyOut = r => nk((r.n || '').split('*')[0]) || '(' + nk(r.ty) + ', no note)';
  const tc = s => String(s || '').toLowerCase().replace(/\b\w/g, c => c.toUpperCase());

  function ruleHit(rules, r){ const inn = r.amt > 0;
    return (rules || []).find(x => (x.kind || 'out') === (inn ? 'in' : 'out') && String(x.w || '').split('|').map(nk).filter(Boolean).some(w => {
      if(x.on === 'type') return nk(r.ty).includes(w);
      if(x.on === 'key') return keyOut(r) === w;
      return nk(r.n).includes(w); })); }
  /* who paid, and the student if the note says */
  function payerOf(r){ const s = r.n || '';
    const m = /\*([A-Z][A-Z .'`-]+?)(?:\*|$)/.exec(s) || /^([A-Z][A-Z .'`-]+)\//.exec(s) || /^([A-Z][A-Z .'`-]{3,})$/.exec(s) || /^FEES? - ([A-Z][A-Z .'`-]+)$/.exec(s);
    let p = m ? m[1].trim() : ''; if(/^(FEES? FOR|RBM MAIN)/i.test(p)) p = ''; return tc(p); }
  function studentOf(r, names){ const s = r.n || '', low = nk(s);
    const f = /(?:fees? for |payment for |fee for )([a-z][a-z'`]+(?: [a-z][a-z'`]+)?)/i.exec(s); if(f) return tc(f[1].replace('`', "'"));
    /* a known student whose first name, or first and last name, is in the note */
    const flat = low.replace(/[^a-z ]/g, ' ');
    const hit = (names || []).map(x => ({x, k: nk(x)})).filter(o => o.k && (flat.includes(o.k) || (o.k.split(' ')[0].length > 3 && new RegExp('\\b' + o.k.split(' ')[0] + '\\b').test(flat))));
    hit.sort((a, b) => b.k.length - a.k.length); return hit.length ? hit[0].x : ''; }

  /* ctx: {names: [students], receipts: [{date, amount, id}], spend: [{date, amount, id}], since: 'YYYY-MM-DD' first receipt in the Hub, imported: Set of row ids already in} */
  function prepare(P, book, ctx){ ctx = ctx || {}; const rules = (book && book.rules) || START, payers = (book && book.payers) || {};
    const tx = P.tx, by = {}; tx.forEach(t => { const k = t.ref + '|' + Math.abs(t.amt); (by[k] = by[k] || []).push(t); });
    const rev = new Set(); Object.values(by).forEach(v => { if(v.length >= 2 && Math.abs(v.reduce((a, t) => a + t.amt, 0)) < 0.01) v.forEach(t => rev.add(t)); });
    const rows = [], chg = {}; let chgN = 0;
    const usedR = new Set(), usedS = new Set(), near = (a, b, d) => Math.abs((new Date(a) - new Date(b)) / 864e5) <= d;
    tx.forEach(t => { if(rev.has(t)) return; const ym = t.d.slice(0, 7);
      if(CHARGE(t)){ chg[ym] = r2((chg[ym] || 0) - t.amt); chgN++; return; }
      const r = {id: 'bk' + t.ref + (t.amt < 0 ? 'o' : 'i') + Math.round(Math.abs(t.amt)), d: t.d, ty: t.ty, ref: t.ref, amt: t.amt, n: t.n, bal: t.bal};
      const hit = ruleHit(rules, r);
      if(t.amt > 0){
        if(hit){ r.cat = hit.c; r.rule = hit.id; r.ok = 1; }
        else { r.cat = 'Family payment'; r.payer = payerOf(r); r.stu = studentOf(r, ctx.names);
          const known = r.payer && payers[nk(r.payer)];
          if(known){ r.stu = known; r.ok = 1; r.how = 'payer'; }
          else if(/fees? for /i.test(r.n) && r.stu){ r.ok = 1; r.how = 'note'; }
          else { r.why = /telex/i.test(t.ty) ? 'From another bank: no name' : /wallet to bank/i.test(t.ty) ? 'From a wallet: whose?' : r.stu ? 'Check the student' : 'Which student?'; r.fam = 1; }
          /* from the day the Hub has receipts: the same payment already recorded is not added again */
          if(ctx.since && t.d >= ctx.since){ const m = (ctx.receipts || []).find(x => !usedR.has(x.id) && Math.abs(x.amount - t.amt) < 1 && near(x.date, t.d, 5)); if(m){ usedR.add(m.id); r.match = m.id; r.ok = 1; } else r.norct = 1; } }
      } else {
        if(hit){ r.cat = hit.c; r.rule = hit.id; r.ok = 1; } else { r.why = /bill payment/i.test(t.ty) && !t.n ? 'Bill payment: which bill?' : 'The note says too little'; }
        const tp = /(?:tutor|part) pay ([a-z][a-z .]*)/i.exec(t.n); if(tp) r.who = tc(tp[1].trim());
        if(ctx.spend){ const m = ctx.spend.find(x => !usedS.has(x.id) && Math.abs(x.amount + t.amt) < 1 && near(x.date, t.d, 3)); if(m){ usedS.add(m.id); r.match = m.id; r.ok = 1; } }
        /* tutor pay already in the Hub as a confirmed payslip (that month or the next): not counted twice */
        if(!r.match && r.cat === 'Tutor pay' && ctx.slips){ const ym = t.d.slice(0, 7), pm = (() => { const [y, m] = ym.split('-').map(Number); return m === 1 ? (y - 1) + '-12' : y + '-' + String(m - 1).padStart(2, '0'); })();
          const who = nk(r.who || '').split(' ')[0], m = ctx.slips.find(x => !usedS.has(x.id) && Math.abs(x.amount + t.amt) < 1 && (x.ym === ym || x.ym === pm) && (!who || nk(x.name).split(' ').some(w => w.startsWith(who))));
          if(m){ usedS.add(m.id); r.match = 'pay:' + m.id; r.ok = 1; } }
      }
      if(ctx.imported && ctx.imported.has(r.id)){ r.dup = 1; r.ok = 1; }
      rows.push(r); });
    Object.keys(chg).sort().forEach(ym => { const last = tx.filter(t => t.d.startsWith(ym)).map(t => t.d).sort().pop();
      const r = {id: 'bkchg' + ym, d: last, ty: 'Bank charges', amt: -chg[ym], n: 'Bank charges for the month, added up', cat: 'Bank charges', ok: 1, rule: 'chg'}; if(ctx.imported && ctx.imported.has(r.id)) r.dup = 1; rows.push(r); });
    rows.sort((a, b) => a.d.localeCompare(b.d));
    const ends = {}; tx.forEach(t => { ends[t.d.slice(0, 7)] = {d: t.d, v: t.bal}; });
    return {rows, ends, stats: {lines: tx.length, rev: rev.size, chgN, chg: r2(Object.values(chg).reduce((a, b) => a + b, 0)), auto: rows.filter(r => r.ok).length, fam: rows.filter(r => !r.ok && r.fam).length, dec: rows.filter(r => !r.ok && !r.fam).length, dup: rows.filter(r => r.dup).length, matched: rows.filter(r => r.match).length, norct: rows.filter(r => r.norct && !r.match).length}};
  }
  root.BANKP = {parse, prepare, START, IN, OUT, keyOut, ruleHit, payerOf, nk};
})(typeof window !== 'undefined' ? window : globalThis);

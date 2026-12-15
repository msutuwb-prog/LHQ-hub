/* LHQ Hub › Students overview (Mockups 57 and 57b, approved 15 Dec 2026).
   The Students page as one table: each person picks the columns and their order (kept on the account, any device);
   the Director sets each role's starting columns. Money columns only with money access.
   Computer and tablet: a table with as many columns as fit; the rest go on the line under the name, so nothing scrolls sideways.
   Phone: the list; the first 3 chosen columns are the line under the name, the 4th is the tag. Download: Excel or PDF of what is showing. */
window.STUL = (function(){
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const nk = x => String(x || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const g3 = n => Math.round(+n || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const short = n => { const p = String(n || '').trim().split(/\s+/); return p.length > 1 ? p[0] + ' ' + p[p.length - 1][0] + '.' : p[0] || ''; };
  const D0 = {v: '—', s: null, x: ''};

  /* ---------- the columns: label, group, width on a table (px), money? ---------- */
  const G = [['who', 'Who'], ['teach', 'Teaching'], ['money', 'Money']];
  const C = {
    year: {l: 'Year', g: 'who', w: 84}, school: {txt: 1, l: 'School', g: 'who', w: 150}, prog: {txt: 1, l: 'Programme', g: 'who', w: 120}, parent: {txt: 1, l: 'Parent', g: 'who', w: 150}, phone: {l: 'Phone', g: 'who', w: 130},
    subs: {txt: 1, l: 'Subjects', g: 'teach', w: 160}, tutors: {txt: 1, l: 'Tutors', g: 'teach', w: 160}, period: {l: 'Tuition period', g: 'teach', w: 150}, sess: {l: 'Sessions this period', h: 'This period', g: 'teach', w: 140},
    att: {l: 'Attendance %', h: 'Attendance', g: 'teach', w: 96, n: 1}, track: {l: 'On track', g: 'teach', w: 110}, sra: {l: 'SRA average', h: 'SRA avg', g: 'teach', w: 84, n: 1},
    lastw: {txt: 1, l: 'Last assessment', g: 'teach', w: 140}, drop: {txt: 1, l: 'Topics dropping', g: 'teach', w: 150, n: 1}, owed: {l: 'Sessions owed', h: 'Owed sessions', g: 'teach', w: 96, n: 1}, flag: {l: 'Flagged by tutor', h: 'Flagged', g: 'teach', w: 84, n: 1},
    pay: {txt: 1, l: 'Payment', g: 'money', w: 120, m: 1}, bal: {l: 'Owed (MWK)', g: 'money', w: 110, m: 1, n: 1, r: 1}, due: {l: 'Next payment due', h: 'Next due', g: 'money', w: 110, m: 1}, paidt: {l: 'Paid this term', h: 'Paid this term (MWK)', g: 'money', w: 130, m: 1, n: 1, r: 1}};
  const MAX = 16;
  /* each role's starting columns (Mockup 57: Admin has the payment columns, the Tuition Coordinator the teaching ones) */
  const DEF = {director: ['year', 'subs', 'sess', 'track', 'tutors', 'sra', 'pay', 'bal'], admin: ['year', 'subs', 'sess', 'track', 'tutors', 'pay', 'bal', 'due'],
    acct: ['year', 'parent', 'phone', 'pay', 'bal', 'due', 'paidt'], tc: ['year', 'subs', 'sess', 'track', 'tutors', 'att', 'sra', 'owed', 'flag'],
    lsc: ['year', 'subs', 'sess', 'att', 'sra', 'lastw', 'drop'], bdo: ['year', 'school', 'prog', 'parent', 'phone'], content: ['year', 'subs', 'tutors', 'sra', 'drop']};
  const moneyOK = () => can('money');
  const okKey = k => C[k] && (!C[k].m || moneyOK());
  const roleKey = () => { const m = me(); return m.role === 'director' ? 'director' : window.MENUS ? (MENUS.rolesOf(m)[0] || 'admin') : 'admin'; };
  const roleDef = rk => { const S = (settingsKV().scols || {})[rk]; return Array.isArray(S) && S.length ? S : DEF[rk] || DEF.admin; };
  function chosen(){ const m = (me().cards || {}).scols, L = Array.isArray(m) ? m : roleDef(roleKey()); return [...new Set(L)].filter(okKey).slice(0, MAX); }

  /* ---------- the numbers behind each row, worked out once per page ---------- */
  function ctx(){
    const R = new Map(); sessionRows().forEach(r => { const k = nk(r.it.st); if(!R.has(k)) R.set(k, []); R.get(k).push(r); });
    const E = new Map(); Object.values((store.get('lhq_logs', {e:{}}) || {}).e || {}).forEach(e => { if(!e || e.x) return; const k = String(e.k || '').split('|')[0]; if(!E.has(k)) E.set(k, []); E.get(k).push(e); });
    const F = new Map(); (typeof flagsOf === 'function' ? flagsOf() : []).forEach(r => { if(!r.flag.done){ const k = r.flag.st; F.set(k, (F.get(k) || 0) + 1); } });
    const t = today(), cal = SCHED.cal().cal, term = cal.filter(x => x.kind === 'term' && x.from <= t).pop() || null;
    return {R, E, F, t, term};
  }
  const tagH = (txt, cls) => `<span class="tag ${cls || ''}">${esc(txt)}</span>`;
  function cell(k, s, X){
    const card = s.card, rows = X.R.get(nk(s.name)) || [], logs = X.E.get(s.key) || [];
    const a = card ? card.periodStart || '' : '', b = card ? card.periodEnd || '9999' : '9999', inP = e => !card || (e.d >= a && e.d <= b);
    switch(k){
      case 'year': return s.level ? {v: esc(String(s.level).split(' · ')[0]), s: parseInt(String(s.level).replace(/\D/g, '')) || 0, x: s.level} : D0;
      case 'school': return s.school ? {v: esc(s.school), s: s.school, x: s.school} : D0;
      case 'prog': { const d = card || (s.cur && s.cur.inv); if(!d) return D0; const p = d.tt === 'fast' ? 'Fast Track' : d.tt === 'hol' ? 'Holiday' : 'Term to term'; return {v: p, s: p, x: p}; }
      case 'parent': return s.parent ? {v: esc(s.parent), s: s.parent, x: s.parent} : D0;
      case 'phone': return s.phone ? {v: esc(s.phone), s: s.phone, x: s.phone} : D0;
      case 'subs': { const v = subjectsOf(s); return v ? {v: esc(v), s: v, x: v} : D0; }
      case 'tutors': { const T = [...new Set(((card || {}).subjects || []).map(x => String(x.tutor || '').trim()).filter(Boolean))]; return T.length ? {v: esc(T.map(short).join(', ')), s: T.join(', '), x: T.join(', ')} : D0; }
      case 'period': return s.cur && s.cur.inv.periodStart ? {v: esc(range(s.cur.inv.periodStart, s.cur.inv.periodEnd)), s: s.cur.inv.periodStart, x: range(s.cur.inv.periodStart, s.cur.inv.periodEnd)} : D0;
      case 'sess': { if(!rows.length) return D0; const had = rows.reduce((m, r) => m + r.T.had, 0), pl = rows.reduce((m, r) => m + (r.T.planned || 0), 0), w = pl ? Math.min(100, Math.round(had / pl * 100)) : 0;
        return {v: `<span class="sl-bar"><i style="width:${w}%"></i></span>${had} of ${pl || '?'}`, s: pl ? had / pl : 0, x: `${had} of ${pl || '?'}`, t: `${had} of ${pl || '?'} sessions`}; }
      case 'track': { if(!rows.length) return s.status.k === 'quote' ? {v: tagH('Quote sent', 'bl'), s: -1, x: 'Quote sent', tag: ['Quote sent', 'bl']} : D0;
        const n = rows.reduce((m, r) => m + r.T.behind, 0); return n ? {v: tagH('Behind ' + n, 'am'), s: n, x: 'Behind ' + n, tag: ['Behind ' + n, 'am']} : {v: tagH('On track', 'ok'), s: 0, x: 'On track', tag: ['On track', 'ok']}; }
      case 'att': { const L = logs.filter(e => e.ty === 's' && !+e.mk && inP(e) && ['attended', 'present', 'late', 'absent'].includes(e.a)); if(!L.length) return D0;
        const p = Math.round(L.filter(e => e.a !== 'absent').length / L.length * 100); return {v: p + '%', s: p, x: p, t: p + '% attendance'}; }
      case 'sra': { const r = MARKS.fromEntries(logs.filter(inP)).r; if(!r.length) return D0; const p = Math.round(r.reduce((m, x) => m + x.p, 0) / r.length); return {v: p + '%', s: p, x: p, t: 'SRA ' + p + '%'}; }
      case 'lastw': { const w = MARKS.fromEntries(logs).w.sort((p, q) => p.d.localeCompare(q.d)).pop(); if(!w) return D0; const v = `${w.p}% ${w.sub} · ${nice(w.d)}`; return {v: esc(v), s: w.d, x: v}; }
      case 'drop': { const r = MARKS.fromEntries(logs).r, T = {}; r.sort((p, q) => p.d.localeCompare(q.d)).forEach(x => { (T[x.sub + '|' + x.tk] = T[x.sub + '|' + x.tk] || []).push(x.p); });
        const D = Object.entries(T).filter(([, a]) => a.length > 1 && a[a.length - 1] <= a[a.length - 2] - 10).map(([k]) => k.split('|')[1]); if(!D.length) return {v: '0', s: 0, x: 0};
        return {v: `${D.length} <small class="sl-m">${esc(D.slice(0, 2).join(', '))}${D.length > 2 ? '…' : ''}</small>`, s: D.length, x: D.length + ': ' + D.join(', '), t: `${D.length} topic${D.length > 1 ? 's' : ''} dropping`}; }
      case 'owed': { if(!rows.length) return D0; const n = rows.reduce((m, r) => m + r.T.owed, 0); return {v: n ? `<b>${n}</b>` : '0', s: n, x: n, t: n ? `${n} owed` : ''}; }
      case 'flag': { const n = X.F.get(s.key) || 0; return {v: n ? `<b style="color:var(--rd)">${n}</b>` : '0', s: n, x: n, t: n ? `${n} flagged` : ''}; }
      case 'pay': { const st = s.cur ? s.cur.st : null; if(!st) return s.openQuote ? {v: '<span class="sl-p c-bl">Quote sent</span>', s: 'Quote sent', x: 'Quote sent', tag: ['Quote sent', 'bl']} : D0;
        return {v: `<span class="sl-p c-${st.cls}">${esc(st.text)}</span>`, s: st.text, x: st.text, tag: [st.text, st.cls]}; }
      case 'bal': { const n = (s.periods || []).reduce((m, p) => m + Math.max(0, p.st.balance || 0), 0); return n > 0 ? {v: g3(n), s: n, x: Math.round(n), t: 'owes MWK ' + g3(n)} : {v: '—', s: 0, x: 0}; }
      case 'due': { const st = s.cur && s.cur.st; if(!st || st.paidUp) return D0; const d = st.next ? st.next.due : s.cur.inv.dueDate; return d ? {v: esc(nice(d)), s: d, x: nice(d), t: 'due ' + nice(d)} : D0; }
      case 'paidt': { if(!X.term) return D0; const n = s.docs.filter(d => d.type === 'receipt' && (d.date || '') >= X.term.from && (d.date || '') <= X.t).reduce((m, r) => m + (+r.received || 0), 0); return {v: n ? g3(n) : '—', s: n, x: Math.round(n)}; }
    }
    return D0;
  }

  /* ---------- page state ---------- */
  let sort = {k: 'name', d: 1}, fYear = '', fTutor = '', q = '', showF = false, mode0 = '';
  const W = () => { const m = document.getElementById('main'); return Math.max(320, (m ? m.clientWidth : innerWidth) - (innerWidth < 700 ? 32 : 48)); };
  const isPhone = () => innerWidth < 700;
  /* the columns that fit across; the rest go on the line under the name */
  function fit(L){ let w = W() - 200 - 30, n = 0; for(const k of L){ if(w - C[k].w < 0) break; w -= C[k].w; n++; } return n; }
  const tutorsOf = s => ((s.card || {}).subjects || []).map(x => String(x.tutor || '').trim()).filter(Boolean);
  function filtered(list, f){
    const qq = sk(q);
    return list.filter(S_F[f || 'all'][1]).filter(s => !fYear || s.level === fYear).filter(s => !fTutor || tutorsOf(s).some(t => nk(t) === nk(fTutor)))
      .filter(s => !qq || sk([s.name, s.parent, s.level, s.school, ...s.docs.map(d => d.number)].join(' ')).includes(qq));
  }
  function sorted(rows, X){
    if(sort.k === 'name' || !C[sort.k]) return rows.slice().sort((a, b) => sort.d * a.name.localeCompare(b.name));
    const V = new Map(rows.map(s => [s, cell(sort.k, s, X).s]));
    return rows.slice().sort((a, b) => { const p = V.get(a), r = V.get(b); if(p == null && r == null) return a.name.localeCompare(b.name); if(p == null) return 1; if(r == null) return -1;
      return (typeof p === 'number' && typeof r === 'number' ? (p - r) : String(p).localeCompare(String(r))) * sort.d || a.name.localeCompare(b.name); });
  }
  const sel = (attr, opts, v, label) => `<select class="in sl-sel" ${attr} aria-label="${esc(label)}">${opts.map(([k, l]) => `<option value="${esc(k)}"${k === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;

  /* ---------- the page ---------- */
  function page(f){
    const list = HD.students(); if(!S_F[f]) f = 'all';
    const L = chosen(), X = ctx(), rows = sorted(filtered(list, f), X), ph = isPhone();
    const cur = list.filter(S_F.current[1]).length;
    const years = [...new Set(list.map(s => s.level).filter(Boolean))].sort((a, b) => (parseInt(a.replace(/\D/g, '')) || 0) - (parseInt(b.replace(/\D/g, '')) || 0));
    const tutors = [...new Set(list.flatMap(tutorsOf))].sort();
    const stF = sel('data-slf', Object.entries(S_F).filter(([k]) => !S_HIDE.includes(k) || k === f).map(([k, [l, fn]]) => [k, `${l} (${list.filter(fn).length})`]), f, 'Which students');
    const yF = years.length > 1 ? sel('data-sly', [['', 'Any Year']].concat(years.map(y => [y, y])), fYear, 'Year') : '';
    const tF = tutors.length > 1 ? sel('data-slt', [['', 'Any tutor']].concat(tutors.map(t => [t, t])), fTutor, 'Tutor') : '';
    const cBtn = `<button type="button" class="btn sm" data-slcols>${ic('list', 14)} Columns · ${L.length + 1}</button>`, dBtn = rows.length ? `<button type="button" class="btn sm" data-sldl>${ic('down', 14, 2.2)} Download</button>` : '';
    const sortOpts = [['name', 'Student']].concat(L.map(k => [k, C[k].l])), sorter = sel('data-slsort', sortOpts, sort.k, 'Sort by');
    const bar = ph
      ? `<div class="sl-bar0">${stF}${yF || tF ? `<button type="button" class="btn sm${showF || fYear || fTutor ? ' n' : ''}" data-slflt>Filter</button>` : ''}${cBtn}${dBtn}</div>
         ${showF || fYear || fTutor ? `<div class="sl-bar0">${yF}${tF}</div>` : ''}<div class="sl-bar0"><span class="sl-lab">Sort</span>${sorter}</div>`
      : `<div class="sl-bar0"><input class="in sl-q" id="slq" placeholder="Search name, parent, school or number" value="${esc(q)}">${stF}${yF}${tF}${cBtn}${dBtn}</div>`;
    const empty = list.length ? '<p class="empty">No students match.</p>' : teachEmpty('students', 'No students yet', 'Students come from accepted quotes. Make a quote for a family, or add a student straight away.', can('quotes') ? `<a class="btn n" href="#new/quote">${ic('plus', 16, 2.2)} New quote</a>` : '');
    mode0 = ph ? 'p' : 't' + fit(L);
    return `${crumb(null, null, 'students')}<div class="ph"><div class="tt"><h1>Students</h1><p>${list.length} student${list.length === 1 ? '' : 's'}${cur ? ` · ${cur} in a tuition period` : ''}${sort.k !== 'name' && ph ? ` · sorted by ${esc(C[sort.k].l)}` : ''}</p></div>${can('students') || can('quotes') ? `<button class="btn" id="addStu">${ic('plus',16,2.2)} Add student</button>` : ''}</div>
      ${window.PC ? PC.block('students', {}, 'At a glance') : ''}
      ${bar}<div id="slist">${rows.length ? (ph ? phoneList(rows, L, X) : table(rows, L, X)) : empty}</div>`;
  }
  /* phone: the first 3 columns under the name, the 4th as the tag (Mockup 57b) */
  function phoneList(rows, L, X){
    return `<div class="card sl-ph">${rows.map(s => { const V = L.slice(0, 4).map(k => [k, cell(k, s, X)]);
      const line = V.slice(0, 3).map(([, c]) => c.t || (c.x == null ? '' : String(c.x))).filter(x => x !== '' && x !== '0').join(' · ');
      const t = V[3] ? V[3][1] : null, tag = t ? (t.tag ? tagH(t.tag[0], t.tag[1]) : t.x !== '' && t.x != null ? tagH(t.t || t.x, 'gr') : '') : tagH(s.status.text, s.status.cls);
      return `<a class="it" href="${stuLink(s.key)}"><span class="t"><b>${esc(s.name)}</b><small>${esc(line) || '&nbsp;'}</small></span>${tag}</a>`; }).join('')}</div>`;
  }
  function table(rows, L, X){
    const n = fit(L), shown = L.slice(0, n), under = L.slice(n);
    const th = (k, l, cls) => `<th class="${cls || ''}${sort.k === k ? ' on' : ''}"><button type="button" data-slh="${k}">${esc(l)}${sort.k === k ? (sort.d > 0 ? ' ▴' : ' ▾') : ''}</button></th>`;
    return `<div class="card sl-w"><table class="sl-t"><colgroup><col>${shown.map(k => `<col style="width:${C[k].w}px">`).join('')}<col style="width:30px"></colgroup><thead><tr>${th('name', 'Student')}${shown.map(k => th(k, C[k].h || C[k].l, C[k].r ? 'r' : '')).join('')}<th class="ch" aria-hidden="true"></th></tr></thead><tbody>
      ${rows.map(s => { const sub = (under.length ? under : ['subs', 'tutors'].filter(k => !shown.includes(k))).map(k => { const c = cell(k, s, X); return c.x === '' || c.x == null ? '' : (under.length ? (c.t || String(c.x)) : String(c.x)); }).filter(x => x && x !== '0').join(' · ');
        return `<tr data-go="${stuLink(s.key)}" tabindex="0"><td class="nm"><a href="${stuLink(s.key)}">${esc(s.name)}</a>${sub ? `<small>${esc(sub)}</small>` : ''}</td>${shown.map(k => `<td class="${C[k].r ? 'r' : C[k].txt ? 'w' : ''}">${C[k].txt ? `<div class="cl">${cell(k, s, X).v}</div>` : cell(k, s, X).v}</td>`).join('')}<td class="ch">›</td></tr>`; }).join('')}
      </tbody></table></div>${under.length ? `<p class="note">${esc(under.map(k => C[k].l).join(', '))} ${under.length === 1 ? 'is' : 'are'} on the line under each name: there isn’t room for more columns here.</p>` : ''}`;
  }

  /* ---------- Columns (bottom sheet on a phone, side sheet on a tablet or computer) ---------- */
  let ed = null;   // {who: 'me' | role, L}
  function colsSheet(){
    if(!ed) ed = {who: 'me', L: chosen()};
    const dir = isDir(), RN = window.MENUS ? MENUS.RN : {};
    const keys = Object.keys(C).filter(k => !C[k].m || moneyOK() || ed.who !== 'me');
    const box = k => { const on = ed.L.includes(k); return `<label class="sl-ck"><input type="checkbox" data-slck="${k}"${on ? ' checked' : ''}> ${esc(C[k].l)}</label>`; };
    const html = `<div class="hx"><h3>Columns</h3><button class="btn sm" data-close>Done</button></div>
      <p class="sp">${isPhone() ? 'The first 3 show under each name; the 4th is the tag.' : 'Student is always first. Columns that don’t fit go under the name.'}</p>
      ${dir && window.MENUS ? `<label class="f"><span>Choosing for</span>${sel('data-slwho', [['me', 'Me']].concat(MENUS.ROLES.map(r => [r, (RN[r] || r) + ' (their default)'])), ed.who, 'Choosing for')}</label>` : ''}
      ${G.filter(([g]) => keys.some(k => C[k].g === g)).map(([g, l]) => `<div class="cap">${l}</div><div class="sl-cks">${keys.filter(k => C[k].g === g).map(box).join('')}</div>`).join('')}
      ${ed.L.length ? `<div class="cap">Order</div><div class="card">${ed.L.map((k, i) => `<div class="it sl-or"><span class="t"><b>${esc(C[k].l)}</b></span><button type="button" class="ib" data-slmv="${i}:-1" aria-label="Move up"${i ? '' : ' disabled'}>↑</button><button type="button" class="ib" data-slmv="${i}:1" aria-label="Move down"${i < ed.L.length - 1 ? '' : ' disabled'}>↓</button></div>`).join('')}</div>` : ''}
      <button type="button" class="btn full" data-slreset style="margin-top:10px">Put back the default</button>
      ${ed.who !== 'me' ? '<p class="note">Everyone in this role starts with these. Each person can still change their own; money columns only show for people with money access.</p>' : '<p class="note">Your choice, on any device.</p>'}`;
    const sh = document.getElementById('sheet'), y = sh && !sh.hidden ? sh.scrollTop : 0;
    openSheet(html); sh.classList.toggle('sl-side', !isPhone()); sh.scrollTop = y; setTimeout(() => { if(document.activeElement && sh.contains(document.activeElement)) document.activeElement.blur(); sh.scrollTop = y; }, 70);
  }
  let saveT = 0;
  function commit(){
    const L = ed.L.filter(k => C[k]).slice(0, MAX);
    if(ed.who === 'me'){
      const s = hub.session(); if(s && s.me){ s.me.cards = Object.assign({}, s.me.cards || {}, {scols: L}); localStorage.setItem('lhq_session', JSON.stringify(s)); }
      clearTimeout(saveT); saveT = setTimeout(() => hub.api('people', {method: 'POST', body: JSON.stringify({action: 'cards', page: 'scols', cards: L})}).catch(() => toast('Couldn’t save your columns online. They look like this on this device.')), 700);
    } else { const all = Object.assign({}, settingsKV().scols || {}); all[ed.who] = L; saveSettings({scols: all}); }
    render(); colsSheet();
  }
  function reset(){
    if(ed.who === 'me'){ const s = hub.session(); if(s && s.me){ const c = Object.assign({}, s.me.cards || {}); delete c.scols; s.me.cards = c; localStorage.setItem('lhq_session', JSON.stringify(s)); }
      hub.api('people', {method: 'POST', body: JSON.stringify({action: 'cards', page: 'scols', cards: null})}).catch(() => {}); ed.L = chosen(); }
    else { const all = Object.assign({}, settingsKV().scols || {}); delete all[ed.who]; saveSettings({scols: all}); ed.L = DEF[ed.who].slice(); }
    render(); colsSheet(); toast('Back to the default');
  }

  /* ---------- Download: Excel, PDF or Share, of exactly what the filters and columns show ---------- */
  function data(){
    const f = S_F[route.args[0]] ? route.args[0] : 'all', L = chosen(), X = ctx(), rows = sorted(filtered(HD.students(), f), X);
    return {f, L, rows, head: ['Student'].concat(L.map(k => C[k].l)), body: rows.map(s => [s.name].concat(L.map(k => { const c = cell(k, s, X); return c.x == null ? '' : c.x; })))};
  }
  const fname = (D, ext) => `LHQ Students_ ${S_F[D.f][0]}_ ${today()}.${ext}`;
  function dlSheet(){
    const D = data();
    openSheet(`<div class="hx"><h3>Download</h3><button class="ib" data-close aria-label="Close">✕</button></div><p class="sp">${D.rows.length} student${D.rows.length === 1 ? '' : 's'} · ${esc(S_F[D.f][0])} · ${D.L.length + 1} columns</p>
      <div class="card"><button type="button" class="it" data-slx="xlsx"><span class="ico">${ic('list')}</span><span class="t"><b>Excel</b><small>Every column you chose, one row a student</small></span><span class="chev">›</span></button>
      <button type="button" class="it" data-slx="pdf"><span class="ico">${ic('down')}</span><span class="t"><b>PDF</b><small>A4 landscape, to print or send</small></span><span class="chev">›</span></button>
      <button type="button" class="it" data-slx="share"><span class="ico">${ic('wa')}</span><span class="t"><b>Share</b><small>WhatsApp or email with the PDF</small></span><span class="chev">›</span></button></div>`);
    document.getElementById('sheet').classList.remove('sl-side');
  }
  const give = (blob, name) => { const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30000); };
  /* a small .xlsx of its own (no library): one sheet, bold first row, numbers kept as numbers */
  function xlsx(head, body){
    const x = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
    const col = i => { let s = ''; i++; while(i){ const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
    const row = (r, ri, st) => `<row r="${ri}">${r.map((v, i) => typeof v === 'number' && isFinite(v) ? `<c r="${col(i)}${ri}"${st}><v>${v}</v></c>` : `<c r="${col(i)}${ri}" t="inlineStr"${st}><is><t xml:space="preserve">${x(v)}</t></is></c>`).join('')}</row>`;
    const widths = head.map((h, i) => Math.min(50, Math.max(8, ...[h].concat(body.map(r => r[i])).map(v => String(v).length + 2))));
    const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${row(head, 1, ' s="1"')}${body.map((r, i) => row(r, i + 2, '')).join('')}</sheetData></worksheet>`;
    const F = {'[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
      '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
      'xl/workbook.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Students" sheetId="1" r:id="rId1"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
      'xl/styles.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf xfId="0"/><xf fontId="1" applyFont="1" xfId="0"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
      'xl/worksheets/sheet1.xml': sheet};
    return new Blob([zip(F)], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  }
  /* a zip with the files stored as they are (Excel reads it) */
  let CRC = null;
  const crc32 = b => { if(!CRC){ CRC = new Uint32Array(256); for(let n = 0; n < 256; n++){ let c = n; for(let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; } }
    let c = 0xFFFFFFFF; for(let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(F){
    const te = new TextEncoder(), parts = [], cen = []; let off = 0;
    for(const [name, txt] of Object.entries(F)){
      const n = te.encode(name), d = te.encode(txt), c = crc32(d), h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(8, 0, true); h.setUint32(14, c, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, n.length, true);
      const z = new DataView(new ArrayBuffer(46)); z.setUint32(0, 0x02014b50, true); z.setUint16(4, 20, true); z.setUint16(6, 20, true); z.setUint32(16, c, true); z.setUint32(20, d.length, true); z.setUint32(24, d.length, true); z.setUint16(28, n.length, true); z.setUint32(42, off, true);
      parts.push(new Uint8Array(h.buffer), n, d); cen.push(new Uint8Array(z.buffer), n); off += 30 + n.length + d.length;
    }
    const cl = cen.reduce((m, a) => m + a.length, 0), e = new DataView(new ArrayBuffer(22)), cnt = Object.keys(F).length;
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, cnt, true); e.setUint16(10, cnt, true); e.setUint32(12, cl, true); e.setUint32(16, off, true);
    return new Blob(parts.concat(cen, [new Uint8Array(e.buffer)]));
  }
  async function pdf(D, share, btn){
    if(btn) btn.disabled = true; toast('Preparing the PDF…');
    const stage = document.createElement('div'); stage.style.cssText = 'position:fixed;left:-10000px;top:0;width:1120px';
    const num = D.L.map(k => !!C[k].r);
    stage.innerHTML = `<div style="width:1120px;padding:24px 28px;background:#fff;color:#0b1b2e;font:12px/1.35 Inter,system-ui,sans-serif"><div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:10px"><b style="font-size:18px;color:#073763">LHQ Students · ${esc(S_F[D.f][0])}</b><span style="color:#5b6b7f">${D.rows.length} students · ${esc(nice(today()))}</span></div>
      <table style="width:100%;border-collapse:collapse"><thead><tr>${D.head.map((h, i) => `<th style="text-align:${i && num[i - 1] ? 'right' : 'left'};padding:6px 6px;border-bottom:2px solid #073763;font-size:11px;text-transform:uppercase;letter-spacing:.03em;color:#5b6b7f">${esc(h)}</th>`).join('')}</tr></thead>
      <tbody>${D.body.map(r => `<tr style="page-break-inside:avoid">${r.map((v, i) => `<td style="padding:6px;border-bottom:1px solid #e3e8ef;text-align:${i && num[i - 1] ? 'right' : 'left'}${i ? '' : ';font-weight:700'}">${esc(typeof v === 'number' && i && num[i - 1] ? (v ? g3(v) : '—') : v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    document.body.appendChild(stage);
    try{
      if(document.fonts && document.fonts.ready) await document.fonts.ready;
      const el = stage.firstElementChild, w = el.offsetWidth;
      const blob = await (await lhqPdf())().set({margin: [8, 0, 10, 0], image: {type: 'jpeg', quality: 0.95}, html2canvas: {scale: 2, backgroundColor: '#ffffff', x: 0, y: 0, scrollX: 0, scrollY: 0, width: w, windowWidth: w},
        jsPDF: {unit: 'mm', format: 'a4', orientation: 'landscape'}, pagebreak: {mode: ['css'], avoid: ['tr']}}).from(el).outputPdf('blob');
      const name = fname(D, 'pdf'), f = share && window.File ? new File([blob], name, {type: 'application/pdf'}) : null;
      if(f && navigator.canShare && navigator.canShare({files: [f]})){ try{ await navigator.share({files: [f], title: name.replace(/\.pdf$/, '')}); toast('Shared'); }catch(e){ if(e && e.name !== 'AbortError') toast('Couldn’t share it. Download it instead.'); } }
      else { give(blob, name); toast(share ? 'PDF downloaded · attach it in WhatsApp' : 'PDF downloaded'); }
    }catch(e){ console.error(e); toast('Couldn’t make the PDF. Try again.'); }
    finally{ stage.remove(); if(btn) btn.disabled = false; }
  }

  /* ---------- events ---------- */
  const onStu = () => route.page === 'students';
  document.addEventListener('click', e => { const t = e.target.closest && e.target.closest('[data-slh],[data-slcols],[data-sldl],[data-slflt],[data-slmv],[data-slreset],[data-slx]'); if(!t) return; const d = t.dataset;
    if(d.slh){ const k = d.slh; sort = sort.k === k ? {k, d: -sort.d} : {k, d: C[k] && C[k].n ? -1 : 1}; return render(); }
    if(d.slcols != null){ ed = null; return colsSheet(); }
    if(d.sldl != null) return dlSheet();
    if(d.slflt != null){ showF = !showF; return render(); }
    if(d.slmv && ed){ const [i, s] = d.slmv.split(':').map(Number), j = i + s; if(j < 0 || j >= ed.L.length) return; [ed.L[i], ed.L[j]] = [ed.L[j], ed.L[i]]; return commit(); }
    if(d.slreset != null && ed) return reset();
    if(d.slx){ const D = data(); if(d.slx === 'xlsx'){ give(xlsx(D.head, D.body), fname(D, 'xlsx')); closeSheet(); toast('Excel file downloaded'); } else { closeSheet(); pdf(D, d.slx === 'share', null); } } });
  document.addEventListener('change', e => { const t = e.target, d = t.dataset || {};
    if(d.slf != null){ location.hash = '#students/' + t.value; return; }
    if(d.sly != null){ fYear = t.value; return render(); }
    if(d.slt != null){ fTutor = t.value; return render(); }
    if(d.slsort != null){ sort = {k: t.value, d: C[t.value] && C[t.value].n ? -1 : 1}; return render(); }
    if(d.slwho != null && ed){ ed = {who: t.value, L: t.value === 'me' ? chosen() : roleDef(t.value).filter(k => C[k])}; return colsSheet(); }
    if(d.slck != null && ed){ const k = d.slck; if(t.checked){ if(ed.L.length >= MAX){ t.checked = false; return toast(`Up to ${MAX} columns`); } ed.L.push(k); } else ed.L = ed.L.filter(x => x !== k); return commit(); } });
  document.addEventListener('input', e => { if(e.target.id !== 'slq') return; q = e.target.value; const box = document.getElementById('slist'); if(!box) return;
    const f = S_F[route.args[0]] ? route.args[0] : 'all', L = chosen(), X = ctx(), rows = sorted(filtered(HD.students(), f), X);
    box.innerHTML = rows.length ? (isPhone() ? phoneList(rows, L, X) : table(rows, L, X)) : '<p class="empty">No students match.</p>'; });
  /* a turn of the tablet or a wider window: draw again when a different number of columns fits */
  let rT = 0; addEventListener('resize', () => { clearTimeout(rT); rT = setTimeout(() => { if(!onStu() || !mode0) return; const m = isPhone() ? 'p' : 't' + fit(chosen()); if(m !== mode0) render(); }, 150); });

  return {page, C, DEF, chosen, xlsx, zip, cell, ctx};
})();

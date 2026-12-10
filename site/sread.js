/* LHQ Hub › reading each SRA and ARS score (Mockup 39, approved 9 Dec 2026). Fixed rules the Director can see and edit
   (Settings › SRAs, lhq_settings.sraRead): a band against the Secure mark, where the review falls, the trend, and ARS against SRA.
   A flagged score asks the tutor for an intervention (a Follow-up) or "None needed" with a reason. Families get plain words from the
   last 3 reviews. Shared by the page and the server. */
(function(G){
  const IV0 = [['reteach', 'Reteach', 'In the next session'], ['retest', 'Retest', 'A short test on it'], ['take', 'Take-home sheets', 'Practice to do at home'],
    ['recall', 'Recall practice', 'The ARS again, from memory'], ['qs', 'Practice questions', 'Applying it, exam style'], ['extra', 'Extra review', 'Another SRA on it within a week']];
  const CHIPS0 = ['Careless errors', 'Didn\'t finish', 'Rushed', 'Skipped questions', 'Misread questions', 'Great effort'];
  const FAM0 = [['Holding well', 80], ['Going well', 70], ['Getting there', 50], ['Needs another look', 0]];
  const ARSB0 = [['Strong recall', 80], ['Developing recall', 60], ['Weak recall', 40], ['Significant recall gaps', 0]];   // from LHQ's printed ARS Tracker (10 Dec)
  const DEF = {strong: 80, shaky: 50, drop: 10, early: 2, low: 60};
  let C = null;
  const secure = () => { try{ return (G.SRA && G.SRA.conf().secure) || 70; }catch(e){ return 70; } };
  function setConf(c){ c = c || {}; const n = (v, d) => v === 0 || +v > 0 ? +v : d;
    C = {strong: n(c.strong, DEF.strong), shaky: n(c.shaky, DEF.shaky), drop: n(c.drop, DEF.drop), early: n(c.early, DEF.early), low: n(c.low, DEF.low),
      iv: Array.isArray(c.iv) && c.iv.length ? c.iv : IV0.map(([k, l, d]) => ({k, l, d})), chips: Array.isArray(c.chips) ? c.chips : CHIPS0,
      fam: Array.isArray(c.fam) && c.fam.length ? c.fam : FAM0.map(([l, p]) => ({l, p})),
      arsB: Array.isArray(c.arsB) && c.arsB.length ? c.arsB : ARSB0.map(([l, p]) => ({l, p}))}; return C; }
  const conf = () => C || setConf();
  const BANDS = () => { const c = conf(), s = secure(); return [['strong', 'Strong', c.strong], ['ok', 'On track', s], ['shaky', 'Shaky', c.shaky], ['weak', 'Weak', 0]]; };
  const band = p => p == null ? null : BANDS().find(b => p >= b[2]) || BANDS()[3];
  /* the ARS's own bands (staff words); i = 0 strongest */
  const arsBand = p => { if(p == null) return null; const B = conf().arsB.slice().sort((x, y) => y.p - x.p), i = Math.max(0, B.findIndex(b => p >= b.p)); return {l: (B[i] || B[B.length - 1]).l, i: Math.min(3, i), c: ['strong', 'ok', 'shaky', 'weak'][Math.min(3, i)]}; };
  /* mark the ARS per objective? Settings › SRAs and ARS: a default plus one switch per subject (10 Dec); older settings: on + a list of subjects */
  function objOn(o, sub){ if(!sub) return false; o = o || {}; const k = nk(sub);
    if(o.by || o.def != null){ const v = (o.by || {})[k]; return v != null ? !!v : o.def !== false; }
    return !!o.on && (!(o.subs || []).length || o.subs.some(x => nk(x) === k)); }
  const pc = (a, b) => a != null && a !== '' && +b > 0 ? Math.round(+a / +b * 100) : null;
  const ivOf = k => { const L = conf().iv.filter(x => !x.off); return L.find(x => x.k === k) || (k === 'none' ? {k: 'none', l: 'None needed', d: 'Say why'} : null); };

  /* one score: p = SRA %, a = ARS %, stage (0 = Review 1), hist = earlier SRA % in order, flags {self, late, extra, runup} */
  function read(o){
    const c = conf(), s = secure(), p = o.p, a = o.a, H = (o.hist || []).filter(x => x != null), prev = H.length ? H[H.length - 1] : null, best = H.length ? Math.max(...H) : null;
    const b = band(p), L = [], cv = []; let sug = null, flag = false, kind = '';
    if(p == null) return null;
    const lab = o.runup ? 'the run-up review' : o.extra ? 'the extra review' : 'Review ' + (o.stage + 1);
    L.push(`${b[1]} at ${lab} (${p}%).`);
    if(prev != null && prev - p >= c.drop){ L.push(`Down ${prev - p} from the review before.`); flag = true; kind = kind || 'drop'; }
    if(p < s){ flag = true;
      if(a != null && a >= s && p < c.low){ L.push(`ARS ${a}%: remembers the ideas but can't apply them.`); sug = 'qs'; kind = 'apply'; }
      else if(o.stage < c.early && !o.extra && !o.runup){ L.push('Early in the reviews: the topic isn\'t learnt yet.'); sug = 'reteach'; kind = 'learn'; }
      else if(best != null && best >= s){ L.push(`Was ${best}% earlier: it is being forgotten.`); sug = a != null && a < c.low ? 'recall' : 'extra'; kind = 'forget'; }
      else { L.push('Not yet secure.'); sug = p < c.shaky ? 'reteach' : 'retest'; kind = kind || 'low'; } }
    else if(a != null && a < c.low){ L.push(`ARS ${a}%: recognises it on the SRA but can't recall it unprompted.`); sug = 'recall'; flag = true; kind = 'recall'; }
    if(flag && !sug) sug = p < c.shaky ? 'reteach' : 'retest';
    if(!flag) L.push('No action needed.');
    if(o.self) cv.push('self-marked'); if(o.late) cv.push('handed in late'); if(o.stage === 0 && !o.extra && !o.runup) cv.push('first review');
    if(sug && !ivOf(sug)) sug = (conf().iv.find(x => !x.off) || {}).k || null;
    return {p, a, band: b, lines: L, caveat: cv, sug, flag, kind};
  }
  /* plain words for families: the average of the last 3 reviews */
  function plain(list){ const L = (list || []).filter(x => x != null).slice(-3); if(!L.length) return null; const v = Math.round(L.reduce((x, y) => x + y, 0) / L.length);
    const F = conf().fam.slice().sort((x, y) => y.p - x.p); return (F.find(f => v >= f.p) || F[F.length - 1]).l; }
  const famClass = w => { const F = conf().fam.slice().sort((x, y) => y.p - x.p), i = F.findIndex(f => f.l === w); return ['strong', 'ok', 'shaky', 'weak'][Math.min(3, Math.max(0, i))]; };

  /* entries: the marks on a topic (ty 'r', v 2, not "moved"), in review order */
  const nk = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const marksOf = (E, k, tk) => E.filter(e => e && !e.x && e.ty === 'r' && e.k === k && nk(e.tk) === nk(tk) && e.h !== 'm' && pc(e.sc, e.mx) != null).sort((a, b) => (+a.rv || 0) - (+b.rv || 0) || String(a.d).localeCompare(String(b.d)) || (a.at || 0) - (b.at || 0));
  const LAST = () => (G.SRA && G.SRA.LAST) || 6, RUN = () => (G.SRA && G.SRA.RUN_N) || 90;
  function readEntry(E, e, extra){ const M = marksOf(E, e.k, e.tk), i = M.indexOf(e), before = (i >= 0 ? M.slice(0, i) : M.filter(x => (+x.rv || 0) < (+e.rv || 0))).map(x => pc(x.sc, x.mx));
    const rv = +e.rv || 0; return read(Object.assign({p: pc(e.sc, e.mx), a: e.na ? null : pc(e.ars, e.ao), stage: rv, hist: before, self: !!e.self, late: e.h === 'l', extra: rv > LAST() && rv !== RUN(), runup: rv === RUN()}, extra || {})); }
  /* each topic for a student: latest reading, the plain word, every review; fu = follow-ups list */
  function topics(E, key, fu){ const by = new Map();
    E.filter(e => e && !e.x && e.ty === 'r' && e.v === 2 && e.k && String(e.k).split('|')[0] === key && e.h !== 'm' && pc(e.sc, e.mx) != null).forEach(e => { const id = e.k + '\u0001' + nk(e.tk); if(!by.has(id)) by.set(id, {k: e.k, sub: e.sub, tk: e.tk}); });
    return [...by.values()].map(t => { const M = marksOf(E, t.k, t.tk), R = M.map(e => ({e, r: readEntry(E, e)})), last = R[R.length - 1];
      const F = (fu || []).filter(f => f && !f.x && f.k === t.k && nk(f.tk) === nk(t.tk)).sort((a, b) => (b.at || 0) - (a.at || 0));
      return Object.assign(t, {R, last, word: plain(M.map(e => pc(e.sc, e.mx))), fu: F[0] || null}); }).sort((a, b) => (a.last.r.flag === b.last.r.flag ? 0 : a.last.r.flag ? -1 : 1) || String(a.sub).localeCompare(String(b.sub)) || String(a.tk).localeCompare(String(b.tk))); }
  const rl = e => { const rv = +e.rv || 0; return rv === RUN() ? 'Run-up' : rv > LAST() ? 'Extra' : 'Review ' + (rv + 1); };

  /* HTML for LHQ's pages: a student's topics, and one topic's reviews (frame 2) */
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'], dl = d => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || '')); return m ? +m[3] + ' ' + MON[+m[2] - 1] : ''; };
  const ivLine = f => f ? `${esc(f.lab || (ivOf(f.act) || {}).l || f.act)} · by ${dl(f.by)}${f.foc ? ' · ' + esc(f.foc) : ''}` : '';
  function topicsHTML(E, key, fu, opt){ opt = opt || {}; const T = topics(E, key, fu).slice(0, opt.max || 40); if(!T.length) return '';
    return `<div class="h2">${opt.title || 'Topics · what the SRAs say'} <em>${T.length}</em></div><div class="card">${T.map(t => { const r = t.last.r;
      return `<button type="button" class="it" data-srtopic="${esc(t.k)}|${esc(t.tk)}"><span class="t"><b>${esc(t.tk)}</b><small style="white-space:normal">${esc(t.sub)} · ${esc(rl(t.last.e))} · ${esc(r.lines.slice(1).join(' ') || r.lines[0])}${t.fu ? ' · ' + ivLine(t.fu) : ''}</small></span><span class="band b-${r.band[0]}">${r.band[1]}</span></button>`; }).join('')}</div>`; }
  function topicHTML(E, k, tk, fu){ const t = topics(E, String(k).split('|')[0], fu).find(x => x.k === k && nk(x.tk) === nk(tk)); if(!t) return '<p class="note">No marks yet.</p>';
    return `<div class="card">${t.R.map(({e, r}) => `<div class="it" style="align-items:flex-start"><span class="t"><b>${esc(rl(e))} · ${dl(e.d)}</b><small style="white-space:normal">SRA ${r.p}%${r.a != null ? ' · ARS ' + r.a + '%' : ''} · ${esc(r.lines.join(' '))}${r.caveat.length ? ' · ' + esc(r.caveat.join(', ')) : ''}</small>
      ${e.iv ? `<small style="white-space:normal">${e.iv.act === 'none' ? 'None needed: ' + esc(e.iv.why || '') : 'Intervention: ' + esc((ivOf(e.iv.act) || {}).l || e.iv.act)}</small>` : ''}${e.cmt || (e.ch || []).length ? `<small style="white-space:normal">“${esc([...(e.ch || []), e.cmt].filter(Boolean).join(' · '))}” · ${e.sh ? 'shared with the family' : 'LHQ only'}</small>` : ''}</span><span class="band b-${r.band[0]}">${r.band[1]}</span></div>`).join('')}</div>
      ${t.fu ? `<div class="cap" style="margin-top:12px">Latest follow-up</div><div class="card"><div class="it"><span class="t"><b>${ivLine(t.fu)}</b><small>${esc(t.fu.tutor || '')}</small></span></div></div>` : ''}`; }
  setConf();
  G.SREAD = {topicsHTML, topicHTML, IV0, CHIPS0, FAM0, ARSB0, arsBand, objOn, DEF, setConf, conf, band, BANDS, read, readEntry, plain, famClass, topics, marksOf, ivOf, pc, rl};
})(typeof window !== 'undefined' ? window : globalThis);

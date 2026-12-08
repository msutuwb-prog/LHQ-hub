/* LHQ Hub › Content (Mockup 24, approved 1 Dec 2026). Browser and server (same file).
   Tutors write content for a syllabus; the Content Coordinator assigns pieces with due dates, reviews each against the
   topic's objectives and the content type's checklist, rates it and gives feedback; approved pieces are published (the
   files stay in Google Drive; finished content belongs to Xamable). Content counts in tutors' KPIs; tutors aren't paid for it.
   Settings (lhq_settings.content): {types: [{id, name, code, each: topic|chapter|paper|once, levels: [], with, obj, counts, chk: [{id, t, tick}]}],
     every: [{id, t, tick}] (checks for every type), ticks: [..], review: 3, remind: 2, board: false, dirView: true, tpl: {typeId: url}, style: url,
     tg: {ont: 90, qua: 4, first: 60, fix: 3}}
   kv lhq_content: {p: {id: {id, syl: "IGCSE|Chemistry", tk (topic or chapter), type, tutor, due, st: assigned|started|submitted|changes|approved,
     link, note, self: {o: [bool], c: {checkId: bool}}, tries, sub: [at...], rev: [{at, by, o: [y|p|n], c: {id: bool}, stars, ticks: [], fb, ok}], okAt, by, at}}} */
(function(G){
  const nk = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const chk = (id, t, tick) => ({id, t, tick: tick || ''});
  const TYPES = [
    {id: 'guide', name: 'Guide', code: 'G', each: 'topic', obj: true, counts: true, chk: [chk('g1', 'Covers every objective'), chk('g2', 'Worked examples for each objective', 'Too thin'), chk('g3', 'Exam tips and common mistakes'), chk('g4', 'Fits the style guide', 'Unclear'), chk('g5', 'Checked for errors', 'Errors'), chk('g6', 'Right level for the syllabus', 'Off syllabus')]},
    {id: 'sra', name: 'SRA', code: 'SRA', each: 'topic', obj: true, counts: true, chk: [chk('s1', "Covers the topic's objectives"), chk('s2', '12–15 questions, 3+ exam-style', 'Too thin'), chk('s3', 'Model answers ready for every question', 'Incomplete'), chk('s4', 'Doable in 20 minutes'), chk('s5', 'Clear wording', 'Unclear'), chk('s6', 'Labelled for its review (LD, R1–R5)')]},
    {id: 'sram', name: 'SRA model answers', code: 'SRA-A', each: 'topic', with: 'sra', obj: false, counts: true, chk: [chk('m1', 'An answer for every question', 'Incomplete'), chk('m2', 'Marks shown as in the exam'), chk('m3', 'Checked for errors', 'Errors'), chk('m4', 'Clear working', 'Unclear'), chk('m5', 'Matches the SRA it goes with')]},
    {id: 'ars', name: 'ARS', code: 'ARS', each: 'topic', obj: true, counts: true, chk: [chk('a1', 'Scored out of the topic objectives'), chk('a2', 'Exam-style questions', 'Too thin'), chk('a3', 'Mark scheme ready', 'Incomplete'), chk('a4', 'Clear wording', 'Unclear')]},
    {id: 'arsm', name: 'ARS mark scheme', code: 'ARS-M', each: 'topic', with: 'ars', obj: false, counts: true, chk: [chk('k1', 'A mark for every point', 'Incomplete'), chk('k2', 'Alternative answers allowed'), chk('k3', 'Checked for errors', 'Errors'), chk('k4', 'Matches the ARS it goes with')]},
    {id: 'flash', name: 'Flashcards', code: 'FC', each: 'topic', obj: false, counts: true, chk: [chk('f1', 'Every key term and definition', 'Incomplete'), chk('f2', 'One idea per card', 'Unclear'), chk('f3', 'Checked for errors', 'Errors'), chk('f4', 'Right level for the syllabus', 'Off syllabus')]},
  ];
  const EVERY = [chk('e1', 'Uses the template'), chk('e2', 'Spelling and grammar checked', 'Errors'), chk('e3', 'Fits the syllabus code and topic', 'Off syllabus'), chk('e4', 'Diagrams clear and labelled', 'Unclear'), chk('e5', 'No copied material', 'Errors'), chk('e6', 'Drive link opens for LHQ')];
  const TICKS = ['Unclear', 'Too thin', 'Incomplete', 'Errors', 'Off syllabus'];
  const conf = set => { const c = (set || {}).content || {}; return {types: Array.isArray(c.types) && c.types.length ? c.types : TYPES, every: Array.isArray(c.every) ? c.every : EVERY, ticks: Array.isArray(c.ticks) && c.ticks.length ? c.ticks : TICKS,
    review: +c.review || 3, remind: c.remind != null ? +c.remind : 2, board: !!c.board, dirView: c.dirView !== false, tpl: c.tpl || {}, style: c.style || '', tg: Object.assign({ont: 90, qua: 4, first: 60, fix: 3}, c.tg || {})}; };
  const ST = {assigned: 'Assigned', started: 'Started', submitted: 'To review', changes: 'Changes needed', approved: 'Approved'};

  /* the syllabuses and their topics (from the topic lists), and the objectives for a topic */
  function syllabi(){ const T = G.TOPICS || {}, out = []; Object.entries(T).forEach(([lv, subs]) => Object.entries(subs || {}).forEach(([sub, x]) => { if(Array.isArray(x)) return;
    const L = (x.topics || []); let ch = ''; const tks = []; L.forEach(t => { if(t && typeof t === 'object' && t.group){ ch = t.group; return; } if(t && typeof t === 'object' && t.t){ (t.sub || []).length ? t.sub.forEach(y => tks.push({tk: y.t || String(y), ch: t.t})) : tks.push({tk: t.t, ch: t.t}); return; } if(typeof t === 'string') tks.push({tk: t, ch}); });
    if(tks.length) out.push({id: lv + '|' + sub, lv, sub, code: x.code || '', tks, chs: [...new Set(tks.map(t => t.ch).filter(Boolean))]}); })); return out; }
  const objOf = (obj, sub, tk) => { const o = (obj || {})[nk(sub) + '|' + nk(tk)]; return o && Array.isArray(o.l) ? o.l : []; };
  /* the units a type is made for in a syllabus: each topic, each chapter, or once */
  const units = (s, ty) => ty.each === 'chapter' ? (s.chs.length ? s.chs : s.tks.map(t => t.tk)) : ty.each === 'once' ? ['Whole syllabus'] : ty.each === 'paper' ? ['Paper 1', 'Paper 2', 'Paper 3', 'Paper 4'] : s.tks.map(t => t.tk);
  const typeOk = (ty, s) => !(ty.levels || []).length || ty.levels.includes(s.lv);

  /* coverage: approved of all units, for a syllabus and type */
  function cover(P, s, ty){ const U = units(s, ty), A = new Set(Object.values(P || {}).filter(p => p && !p.del && p.syl === s.id && p.type === ty.id && p.st === 'approved').map(p => nk(p.tk)));
    const open = Object.values(P || {}).filter(p => p && !p.del && p.syl === s.id && p.type === ty.id && p.st !== 'approved').length; return {n: U.length, ok: U.filter(u => A.has(nk(u))).length, open}; }

  /* the content KPIs for a tutor in a range [a, b]: on time, quality, approved first time, fix speed (days) */
  const dayOf = at => at ? new Date(at + (globalThis.LHQ_TZ_MS || 7200000)).toISOString().slice(0, 10) : '';
  function kpis(P, tutor, a, b, t){ const L = Object.values(P || {}).filter(p => p && !p.del && nk(p.tutor) === nk(tutor));
    const due = L.filter(p => p.due && p.due >= a && p.due <= b && p.due <= t), onT = due.filter(p => (p.sub || []).length && dayOf(p.sub[0]) <= p.due);
    const ok = L.filter(p => p.st === 'approved' && p.okAt && dayOf(p.okAt) >= a && dayOf(p.okAt) <= b), stars = ok.map(p => +((p.rev || []).slice(-1)[0] || {}).stars || 0).filter(Boolean);
    const first = ok.filter(p => (p.tries || 1) === 1), fix = [];
    L.forEach(p => (p.rev || []).forEach((r, i) => { if(r.ok) return; const nx = (p.sub || []).find(s => s > r.at); if(nx && dayOf(nx) >= a && dayOf(nx) <= b) fix.push((nx - r.at) / 864e5); }));
    const open = L.filter(p => p.st !== 'approved').length;
    return {due: due.length, ont: due.length ? Math.round(onT.length / due.length * 100) : null, onN: onT.length, qua: stars.length ? Math.round(stars.reduce((s, x) => s + x, 0) / stars.length * 10) / 10 : null, okN: ok.length,
      first: ok.length ? Math.round(first.length / ok.length * 100) : null, fix: fix.length ? Math.round(fix.reduce((s, x) => s + x, 0) / fix.length * 10) / 10 : null, open, all: L.length}; }

  G.CONTENT = {TYPES, EVERY, TICKS, ST, conf, syllabi, objOf, units, typeOk, cover, kpis, dayOf, nk};
})(typeof window !== 'undefined' ? window : globalThis);

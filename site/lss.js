/* LHQ Hub › the Learn & Study System for every student, and LHQ's resources (Mockup 49, approved 11 Dec 2026).
   How it works: short card lessons, editable in Settings (lhq_settings.lessons). Resources: what LHQ sells to families
   (study guides, Review Packs with ARS + SRA, more later), priced per level, with delivery fees (lhq_settings.res, .deliv).
   Programmes from the Year (Year 6 Primary Checkpoint … Year 12–13 AS and A Level), matching the syllabus lists in topics.js.
   Shared by the page and the server. */
(function(G){
  /* programme: the label families see, the syllabus key in topics.js, and the price level */
  const PROGS = [{id: 'pri', l: 'Primary Checkpoint', key: 'Primary (Year 6)', lv: 'chk'}, {id: 'low', l: 'Lower Secondary Checkpoint', key: 'Lower Secondary (Years 7–9)', lv: 'chk'},
    {id: 'igcse', l: 'IGCSE', key: 'IGCSE', lv: 'igcse'}, {id: 'al', l: 'AS and A Level', key: 'A Level', lv: 'al'}];
  const LEVELS = [['chk', 'Checkpoint'], ['igcse', 'IGCSE'], ['al', 'A Level']];
  const YEARS = ['Year 6', 'Year 7', 'Year 8', 'Year 9', 'Year 10', 'Year 11', 'Year 12', 'Year 13'];
  const yN = y => { const m = /(\d{1,2})/.exec(String(y || '')); return m ? +m[1] : 0; };
  const progOfYear = y => { const n = yN(y); return n <= 6 && n > 0 ? 'pri' : n <= 9 && n > 0 ? 'low' : n <= 11 && n > 0 ? 'igcse' : n >= 12 ? 'al' : 'igcse'; };
  const prog = id => PROGS.find(p => p.id === id) || PROGS[2];
  /* the cards (Mockup 49 frame 1). Text: paragraphs separated by a blank line; lines starting "1." make a numbered list */
  const LESSONS = [
    {id: 'l1', t: 'Learn the topic first', k: 'Learn it', who: 'all', link: 'guide', x: 'Before you can review a topic, you need to understand it. Use what works for you: your class notes, your textbook, a study guide, or all three.\n\nMake short notes as you go: the key ideas, words and formulas, in your own words.'},
    {id: 'l2', t: 'Log the topic when you finish it', k: 'Log it', who: 'all', link: '', x: 'When your class finishes a topic, add it to your tracker the same day. Pick it from your syllabus so the name matches your resources.\n\nThat day is Review 1: do your first recall and questions that evening. The tracker plans every review after it.'},
    {id: 'l3', t: 'Review just before you forget', k: 'Space it', who: 'all', link: '', x: 'Review 1 is the day you finish the topic. Each review after it is further apart: 2 days, 5, 14 and 45 days later. Your programme sets the spacing; Fast Track reviews more often.\n\nReviewing just as a topic starts to fade makes it last much longer than rereading it the night before an exam.'},
    {id: 'l4', t: 'Active Recall Sheet (ARS)', k: 'The ARS', who: 'all', link: 'pack', x: 'Active recall means pulling what you know out of your memory, not reading it again. The ARS is a sheet of the topic’s objectives with space to write.\n\n1. Close your notes and book.\n2. Write everything you remember for each objective.\n3. Check against the ARS Marking guide and mark it.\n4. Fill the gaps in another colour.\n\nNo sheet? Write the topic’s objectives on a blank page and do the same.'},
    {id: 'l5', t: 'Spaced Repetition Assessment (SRA)', k: 'The SRA', who: 'all', link: 'pack', x: 'After recall, test yourself with questions on the topic. The SRA is a short set of exam-style questions for that topic.\n\n1. Answer without your notes.\n2. Mark it with the mark scheme or worked solutions.\n3. Note the questions you got wrong.\n\nNo SRA? Use past-paper or textbook questions on the topic.'},
    {id: 'l6', t: 'Hard? Do it again tomorrow', k: 'Be honest', who: 'all', link: '', x: 'After each review, say how it went: Easy, OK or Hard.\n\nHard keeps the topic where it is and brings it back tomorrow. Twice Hard in a row? Go back to your notes, your textbook or a guide, then try again.'}];
  const LINKS = {guide: ['Want a guide written for your syllabus?', 'Study guides', 'guide'], pack: ['ARS and SRA sheets for your subjects', 'Review packs', 'pack'], res: ['LHQ’s resources', 'Resources', '']};
  const WHO = {all: 'Everyone', lhq: 'LHQ students', trk: 'Study Tracker users'};
  const lessons = (set, isTrk) => { const L = set && Array.isArray(set.lessons) && set.lessons.length ? set.lessons : LESSONS; return L.filter(c => c && c.t && (c.who === 'all' || !c.who || (c.who === 'trk') === !!isTrk)); };
  /* resources (Mockup 49 frame 7): a price per level per subject; blank = not offered at that level */
  const TYPES = {pack: 'Review Pack', guide: 'Study Guide', other: 'Other'};
  const RES = [
    {id: 'guide', name: 'Study Guide pack', type: 'guide', inside: 'The topic explained for your syllabus, with worked examples. One per subject.', price: {chk: 0, igcse: 0, al: 0}, subs: [], ars: false},
    {id: 'pack', name: 'Review Pack · ARS + SRA', type: 'pack', inside: 'An Active Recall Sheet and an SRA for every topic, with marking guides. One per subject.', price: {chk: 0, igcse: 0, al: 0}, subs: [], ars: true}];
  const res = set => (set && Array.isArray(set.res) && set.res.length ? set.res : RES).map(r => Object.assign({}, r, {price: Object.assign({chk: 0, igcse: 0, al: 0}, r.price || {}), subs: Array.isArray(r.subs) ? r.subs : [], ars: r.ars != null ? !!r.ars : r.type === 'pack'}));
  const deliv = set => Object.assign({ll: 0, places: []}, (set && set.deliv) || {});
  const nk = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  /* what a student can ask for: priced at their level and ready for that subject (no subjects listed = all) */
  const offer = (set, lvId, subs) => res(set).filter(r => +r.price[lvId] > 0).map(r => ({id: r.id, name: r.name, type: r.type, inside: r.inside, ars: r.ars, subs: (subs || []).filter(s => !r.subs.length || r.subs.some(x => nk(x) === nk(s)))})).filter(r => r.subs.length);
  /* a resource request's state: quoted / paid from the documents (they carry rreq); prepared and out from the request */
  function rreqState(r, docs){ if(!r || r.st === 'x') return 'cancel'; const D = (docs || []).filter(d => d && !d.del && d.rreq === r.id);
    if(r.out) return r.out; if(D.some(d => d.type === 'receipt')) return (r.items || []).length && r.items.every(i => i.st === 'ready' || i.st === 'na') && r.items.some(i => i.st === 'ready') ? 'ready' : 'paid';
    if(D.some(d => ['quote', 'invoice'].includes(d.type || 'quote'))) return 'quoted'; if(r.st === 'link') return r.exp && r.exp < Date.now() ? 'exp' : 'link'; return 'new'; }
  const api = {PROGS, LEVELS, YEARS, progOfYear, prog, LESSONS, LINKS, WHO, lessons, TYPES, RES, res, deliv, offer, rreqState, nk};
  G.LSS = api; if(typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

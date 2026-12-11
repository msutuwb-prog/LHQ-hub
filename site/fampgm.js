/* LHQ Hub › LHQ Programmes for students and parents (Mockups 41, 42 and 44, approved 9–10 Dec 2026).
   The card on Home (one at a time, Not for me hides it for good), the list and each programme's page, Which programme fits?
   (3 questions, at most 2 suggestions), Free consultation (call or WhatsApp LHQ), and asking for a place: a student picks the
   cohort and subjects and sends it to a parent (a 7-day link) or adds the parent's details; a parent books with no forms.
   LHQ then sends a quote; the place is booked only when it's paid. Data: k.progs and k.preqs from /api/hub/family. */
window.FPGM = (function(){
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const day = d => { if(!d) return ''; const [y, m, x] = String(d).split('-').map(Number); return x + ' ' + MON[m - 1]; };
  const hm = v => { const m = /^(\d{1,2}):(\d{2})$/.exec(v || ''); if(!m) return ''; const h = +m[1]; return (h % 12 || 12) + (m[2] === '00' ? '' : ':' + m[2]); };
  const span = g => g.s && g.e ? hm(g.s) + '–' + hm(g.e) : '';
  const firstN = n => window.lhqFirst ? lhqFirst(n) : String(n || '').trim().split(/\s+/)[0];
  const me = () => ((window.hub && hub.session && hub.session()) || {}).me || {};
  const par = () => me().role === 'parent';
  const trk = () => (me().perms || []).includes('trk');
  const sub = n => String(n || '').replace(/^Mathematics$/i, 'Maths');
  const left = g => g.left <= 0 ? '<span class="tag rd">Full</span>' : `<span class="tag ${g.left <= 2 ? 'rd' : g.left <= 5 ? 'am' : 'ok'}">${g.left} of ${g.cap} left</span>`;
  const crumb = (h, l) => `<a class="crumb" href="${h}">‹ ${esc(l)}</a>`;
  const ph = (h, p) => `<div class="ph"><div class="tt"><h1>${esc(h)}</h1>${p ? `<p>${esc(p)}</p>` : ''}</div></div>`;
  const whenL = p => p.fam === 'own' ? 'Every weekend' : p.run ? `${day(p.run.from)} to ${day(p.run.to)}` : 'Dates to come';
  const forL = p => p.from === p.to ? p.from : `${p.from} to ${p.to}`;
  const who = k => par() ? firstN(k.name) : 'you';
  const reqsOf = (k, p) => (k.preqs || []).filter(r => p.run && r.prog === p.id && r.run === p.run.id);
  const reqOf = (k, p) => reqsOf(k, p)[0];
  const openReq = (k, p) => reqsOf(k, p).find(r => ['new', 'link', 'exp'].includes(r.st));
  /* subjects already quoted or booked for this run: not asked for again */
  const taken = (k, p) => { const T = {}; reqsOf(k, p).filter(r => ['quoted', 'paid'].includes(r.st)).forEach(r => r.subs.forEach(x => { T[SCHED.nk(x)] = r.st; })); return T; };
  /* what happened to their request, in a line */
  const reqLine = r => !r ? '' : ({link: par() ? 'A link was sent for you to look at' : 'Sent to your parent · waiting for them to send it', exp: 'The link to your parent has ended · send it again', new: 'Requested · LHQ sends a quote on WhatsApp, usually the same day', quoted: `Quote ${r.num} sent · the place is booked once it’s paid`, paid: 'Paid · the place is booked'})[r.st] || '';
  const reqTag = r => !r ? '' : r.st === 'paid' ? '<span class="tag ok">Booked</span>' : r.st === 'quoted' ? '<span class="tag am">Quote sent</span>' : r.st === 'exp' ? '<span class="tag rd">Link ended</span>' : '<span class="tag bl">Requested</span>';
  const css = () => { if(document.getElementById('fpgCss')) return; const st = document.createElement('style'); st.id = 'fpgCss';
    st.textContent = `.fp-sec{margin:0 0 10px}.fp-sec .cap{margin:0}.fp-sec div{font-size:14px;line-height:1.5}.fp-ck{width:26px;height:26px;border-radius:50%;border:2px solid var(--line);flex:none;display:grid;place-items:center;font-size:13px;font-weight:900;background:none;color:#fff;padding:0}.fp-ck.on{background:var(--ok,#12b76a);border-color:var(--ok,#12b76a)}.fp-ck:disabled{opacity:.4}.fp-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.fp-acts .btn{flex:1;justify-content:center}`;
    document.head.appendChild(st); };
  const A = {};   // answers to Which fits, by child
  let RQ = null;  // the request being made

  /* Home: the one programme card, with places for their subjects */
  function card(k, overdue){ css(); if(!k || !(k.progs || []).length) return ''; const p = k.progs.find(x => x.card); if(!p || (par() && overdue)) return '';
    const r = reqOf(k, p), weak = par() ? (k.topics || []).filter(t => ['weak', 'shaky'].includes(t.wc) && p.subs.some(s => SCHED.nk(s) === SCHED.nk(t.sub)))[0] : null;
    const G = p.groups.slice().sort((a, b) => a.left - b.left).slice(0, 3);
    return `<div class="card pad"><div class="cap">LHQ ${esc(p.name)} · ${esc(whenL(p))}</div><p style="margin:2px 0 6px;font-size:14px"><b>${esc(p.line || p.name)}</b></p>
      ${weak ? `<p class="note" style="margin:0 0 8px">${esc(sub(weak.sub))}: ${esc(String(weak.word || '').toLowerCase())} lately.</p>` : ''}
      ${r ? `<div class="it" style="padding-left:0;padding-right:0"><span class="t"><b>${esc(reqLine(r))}</b></span>${reqTag(r)}</div>` : G.map(g => `<div class="it" style="padding-left:0;padding-right:0"><span class="t"><b>${esc(sub(g.sub))} · ${esc(g.cohName)}</b><small>${esc(span(g))}</small></span>${left(g)}</div>`).join('')}
      <div class="fp-acts">${r ? `<a class="btn sm" href="#me/prog/${esc(p.id)}">See it</a>` : `<button type="button" class="btn sm" data-fpnot="${esc(p.id)}">Not for ${par() ? 'us' : 'me'}</button><a class="btn sm" href="#me/prog/${esc(p.id)}">What is it?</a><a class="btn sm n" href="#me/req/${esc(p.id)}">${par() ? 'Book for ' + esc(firstN(k.name)) : 'Request a place'}</a>`}</div></div>`; }

  /* More › LHQ Programmes */
  function list(k){ css(); const L = (k && k.progs) || [], N = who(k);
    return `${crumb('#me/more', 'More')}${ph('LHQ Programmes', par() ? `What each one is, and which fits ${firstN(k.name)}` : `For ${k.level || 'you'}`)}
      ${L.length ? `<a class="card pad" href="#me/fit" style="display:flex;gap:12px;align-items:center;text-decoration:none;color:inherit"><span style="flex:1"><b style="font-size:15px">Which programme fits ${esc(N)}?</b><small style="display:block;color:var(--muted);font-size:13px;margin-top:2px">3 quick questions</small></span><span class="btn sm n">Start</span></a>` : ''}
      ${L.map(p => { const r = reqOf(k, p); return `<a class="card pad" href="#me/prog/${esc(p.id)}" style="display:block;text-decoration:none;color:inherit"><div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline"><b style="font-size:15px">${esc(p.name)}</b>${r ? reqTag(r) : `<span class="tag${p.st === 'open' ? ' bl' : ''}">${esc(p.st === 'open' || p.fam === 'own' ? whenL(p) : p.run ? 'From ' + day(p.run.from) : 'Dates to come')}</span>`}</div><p style="margin:6px 0 4px;font-size:13.5px;color:var(--muted);line-height:1.5">${esc(p.line)}</p><div style="display:flex;justify-content:space-between;align-items:center"><small style="color:var(--muted)">For ${esc(forL(p))}</small><span class="lnk">More ›</span></div></a>`; }).join('') || '<p class="empty">No programmes for this Year right now.</p>'}
      <div class="card pad"><div class="cap">Not sure?</div><p style="margin:2px 0 10px;font-size:14px">Talk to LHQ about ${par() ? esc(firstN(k.name)) : 'what you need'}: a free consultation, in person or online.</p><a class="btn n full" href="#me/consult">Book a free consultation</a></div>`; }

  /* one programme's page: the words from Settings › Programmes, Your part at home, places for their subjects */
  function page(k, id){ css(); const p = ((k && k.progs) || []).find(x => x.id === id); if(!p) return `${crumb('#me/progs', 'LHQ Programmes')}<p class="empty">That programme isn't open to ${par() ? firstN(k.name) : 'you'}.</p>`;
    const r = reqOf(k, p), secs = window.PGM ? PGM.PAGE : [], N = firstN(k.name);
    const btn = p.fam === 'own' ? `<a class="btn n full" href="#me/mara">See the timetable</a>` : p.fam === 'call' || !p.run || p.st !== 'open' ? `<a class="btn n full" href="#me/consult">${p.st === 'soon' ? 'Ask LHQ about it' : 'Talk to LHQ'}</a>${p.st === 'soon' ? `<p class="note" style="text-align:center">Booking opens ${day(p.opens)}.</p>` : ''}`
      : reqsOf(k, p).length ? `${reqsOf(k, p).map(x => `<div class="card pad"><div style="display:flex;justify-content:space-between;gap:8px"><b>${esc(reqLine(x))}</b>${reqTag(x)}</div><small class="note">${x.subs.map(sub).join(', ')} · ${esc((p.run.coh.find(c => c.id === x.coh) || {}).name || '')}</small>${['new', 'link', 'exp'].includes(x.st) ? `<a class="lnk" href="#me/req/${esc(p.id)}" style="display:block;margin-top:8px">Change it</a>` : ''}</div>`).join('')}${!openReq(k, p) && p.groups.concat(p.more || []).some(g => !taken(k, p)[SCHED.nk(g.sub)]) ? `<a class="btn full" href="#me/req/${esc(p.id)}">${par() ? 'Book another subject' : 'Request another subject'}</a>` : ''}`
      : `<a class="btn n full" href="#me/req/${esc(p.id)}">${par() ? 'Book for ' + esc(N) : 'Request a place'}</a><p class="note" style="text-align:center">LHQ sends ${par() ? 'you' : 'your parent'} a quote; the place is booked once it’s paid.</p>`;
    const ask = trk() && p.fam !== 'own' ? `<a class="btn full" href="#me/interest/${esc(p.id)}" style="margin-top:8px">I’m interested · LHQ calls</a>` : '';
    return `${crumb('#me/progs', 'LHQ Programmes')}${ph(p.name, p.run ? `${p.run.name ? p.run.name + ' · ' : ''}${day(p.run.from)} to ${day(p.run.to)}` : p.fam === 'own' ? 'Every weekend' : '')}
      <div class="card pad">${secs.map(([s, l]) => [s, l, s === 'size' && !p.page.size && p.fam === 'req' ? p.cap + ' at most per subject and cohort.' : p.page[s]]).filter(x => x[2]).map(([s, l, v]) => `<div class="fp-sec"><div class="cap">${esc(l)}</div><div>${esc(s === 'who' ? forL(p) + '. ' + v : v)}</div></div>`).join('') || `<p style="margin:0">${esc(p.line)}</p>`}</div>
      ${p.ars && trk() ? `<div class="card pad"><div class="cap">How LHQ teaches</div><p style="margin:2px 0 8px;font-size:14px;line-height:1.5">Every LHQ programme follows the LHQ Learn & Study System: learn the topic, then spaced reviews with active recall and topic questions.</p><a class="lnk" href="#me/how">How it works ›</a></div>` : ''}${p.ars && !trk() ? `<div class="card pad"><div class="cap">Your part at home</div><p style="margin:2px 0 8px;font-size:14px;line-height:1.5">${par() ? `Reviews carry on after it ends. Check ${esc(N)} does each ARS and SRA on its day and hands it in.` : 'Reviews carry on after it ends. Do each ARS and SRA on its day and hand it in.'}</p><a class="lnk" href="#me/practice">How the LHQ Learn and Study System works ›</a></div>` : ''}
      ${p.groups.length && p.fam === 'req' ? `<div class="h2"><span>Places</span><em>for ${par() ? esc(N) + '’s' : 'your'} subjects</em></div><div class="card">${p.groups.map(g => `<div class="it"><span class="t"><b>${esc(sub(g.sub))} · ${esc(g.cohName)}</b><small>${esc(span(g))}</small></span>${left(g)}</div>`).join('')}</div>` : ''}${btn}${ask}`; }

  /* Which programme fits? Year and subjects come from the account; the goal and when they can come decide it */
  function fit(k){ css(); const N = par() ? firstN(k.name) : 'you', a = A[k.key] || (A[k.key] = {goal: '', when: '', done: false}), L = (k && k.progs) || [];
    const seg = (attr, opts, v) => `<div class="seg" style="display:flex;margin-bottom:12px">${opts.map(o => `<button type="button" class="${o === v ? 'on' : ''}" ${attr}="${esc(o)}">${esc(o)}</button>`).join('')}</div>`;
    const top = `${crumb('#me/progs', 'LHQ Programmes')}${ph(`Which programme fits ${N}?`, [k.level, (k.subjects || []).map(x => sub(x.sub)).join(', ')].filter(Boolean).join(' · '))}`;
    if(!a.done) return top + `<div class="card pad"><div class="cap">What’s the goal?</div>${seg('data-fpg', window.PGM ? PGM.GOALS : [], a.goal)}<div class="cap">When can ${par() ? 'they' : 'you'} come?</div>${seg('data-fpw', window.PGM ? PGM.WHEN : [], a.when)}<p class="note" style="margin:0">${par() ? esc(N) + '’s' : 'Your'} Year and subjects come from ${par() ? 'their' : 'your'} LHQ account.</p></div><button type="button" class="btn n full" data-fpfit${a.goal ? '' : ' disabled'}>See what fits</button>`;
    const F = window.PGM ? PGM.fits(L, a) : [];
    return top + (F.length ? F.map(f => { const p = L.find(x => x.id === f.id), w = par() ? (k.topics || []).filter(t => ['weak', 'shaky'].includes(t.wc) && (!p.subs.length || p.subs.some(s => SCHED.nk(s) === SCHED.nk(t.sub))))[0] : null;
      return `<div class="card pad"><div style="display:flex;justify-content:space-between;gap:8px"><b style="font-size:16px">${esc(p.name)}</b><span class="tag ${f.best ? 'ok' : ''}">${f.best ? 'Best fit' : 'Also good'}</span></div><p style="margin:6px 0 10px;font-size:14px;line-height:1.5">${esc(p.line)}${w ? ` ${esc(sub(w.sub))}: ${esc(String(w.word || '').toLowerCase())} lately.` : ''} ${esc(p.fam === 'own' ? '' : whenL(p) + '.')}</p><a class="btn sm${f.best ? ' n' : ''}" href="#me/prog/${esc(p.id)}">${p.fam === 'own' ? 'See the timetable' : 'See it'}</a></div>`; }).join('')
      : `<div class="card pad"><p style="margin:0;font-size:14px">Nothing fits that exactly right now.</p></div>`) + `<p class="note">Not sure? <a class="lnk" href="#me/consult">Book a free consultation</a> · <button type="button" class="lnk" data-fpagain>Answer again</button></p>`; }

  /* Free consultation (decided 10 Dec): call or WhatsApp Admin, who arranges it */
  let cMode = 'In person';
  function consult(k){ const d = window.FAM && FAM.data ? FAM.data() : {}, L = d.lhq || {}, ph0 = String(L.phone || '265 992 525 250').replace(/\D/g, ''), N = k ? firstN(k.name) : '';
    const msg = `Hello, I’d like a free consultation about ${par() ? `${k.name}${k.level ? ' (' + k.level + ')' : ''}` : `myself, ${me().name || ''}${k && k.level ? ' (' + k.level + ')' : ''}`}, ${cMode === 'Online' ? 'online' : 'in person'}.`;
    const H = L.hours || {}, hrs = ['Mo','Tu','We','Th','Fr','Sa','Su'].map(d => [d, H[d]]).filter(x => x[1] && x[1][0]);
    return `${crumb('#me/progs', 'LHQ Programmes')}${ph('Free consultation', par() ? `Talk to LHQ about ${N}` : 'Talk to LHQ')}
      <div class="card pad"><p style="margin:0 0 10px;font-size:14px;line-height:1.5">Call or message LHQ and we’ll find a time: at the centre in Area 47, or online.</p>
      <div class="seg" style="display:flex">${['In person', 'Online'].map(o => `<button type="button" class="${o === cMode ? 'on' : ''}" data-fpcm="${o}">${o}</button>`).join('')}</div>
      <a class="btn n full" href="tel:+${ph0}" style="margin-top:4px">Call LHQ</a><a class="btn full" href="https://wa.me/${ph0}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener" style="margin-top:8px">Message on WhatsApp</a>
      <p class="note" style="margin-top:10px">The message is written for you: “${esc(msg)}”</p></div>
      ${hrs.length ? `<p class="note">${hrs.map(([d, h]) => `${({Mo:'Mon',Tu:'Tue',We:'Wed',Th:'Thu',Fr:'Fri',Sa:'Sat',Su:'Sun'})[d]} ${esc(h[0])}–${esc(h[1])}`).join(' · ')}</p>` : '<p class="note">Mon to Sat 8–5, Sun 2–5.</p>'}`; }

  /* asking for a place: cohort, subjects with places left, and (a student) who pays */
  function req(k, id){ css(); const p = ((k && k.progs) || []).find(x => x.id === id), N = firstN(k.name);
    if(!p || p.fam !== 'req' || !p.run || p.st !== 'open') return `${crumb('#me/progs', 'LHQ Programmes')}<p class="empty">Requests for that programme aren't open.</p>`;
    const r = openReq(k, p), TK = taken(k, p); if(!RQ || RQ.id !== p.id || RQ.k !== k.key) RQ = {id: p.id, k: k.key, coh: (r && r.coh) || p.run.coh[0].id, subs: r ? r.subs.slice() : p.groups.filter(g => g.left > 0 && !TK[SCHED.nk(g.sub)]).map(g => g.sub).filter((s, i, L) => L.indexOf(s) === i).slice(0, 2), who: 'link', pn: '', pp: '', note: (r && r.note) || '', more: false};
    const G = p.groups.concat(p.more || []), allSubs = [...new Set(p.groups.map(g => g.sub))], moreSubs = [...new Set((p.more || []).map(g => g.sub))];
    const row = s => { if(TK[SCHED.nk(s)]) return `<div class="it"><span class="fp-ck on" style="opacity:.5">✓</span><span class="t"><b>${esc(sub(s))}</b><small>${TK[SCHED.nk(s)] === 'paid' ? 'Booked' : 'Quote sent'}</small></span></div>`;
      const g = G.find(x => x.sub === s && x.coh === RQ.coh) || {left: p.cap, cap: p.cap}, on = RQ.subs.includes(s), w = par() ? (k.topics || []).filter(t => SCHED.nk(t.sub) === SCHED.nk(s)).sort((a, b) => String(b.d).localeCompare(String(a.d)))[0] : null;
      return `<div class="it"><button type="button" class="fp-ck${on ? ' on' : ''}" data-fps="${esc(s)}"${g.left <= 0 && !on ? ' disabled' : ''} aria-label="${esc(s)}">${on ? '✓' : ''}</button><span class="t"><b>${esc(sub(s))}</b>${w ? `<small>${esc(N)} lately: ${esc(w.word || '')}</small>` : ''}</span>${left(g)}</div>`; };
    return `${crumb('#me/prog/' + p.id, p.name)}${ph(par() ? 'Book for ' + N : 'Request a place', `${day(p.run.from)} to ${day(p.run.to)}`)}
      <div class="card pad"><div class="cap">Cohort</div>${p.run.coh.length > 1 ? `<div class="seg" style="display:flex">${p.run.coh.map(c => `<button type="button" class="${c.id === RQ.coh ? 'on' : ''}" data-fpc="${esc(c.id)}">${esc(c.name)}${c.s ? ' ' + esc(hm(c.s) + '–' + hm(c.e)) : ''}</button>`).join('')}</div>` : `<p style="margin:2px 0 8px">${esc(p.run.coh[0].name)}</p>`}
        <div class="cap" style="margin-top:4px">Subjects</div>${allSubs.map(row).join('') || '<p class="note">Pick from the subjects below.</p>'}
        ${moreSubs.length ? (RQ.more || !allSubs.length ? moreSubs.map(row).join('') : `<button type="button" class="lnk" data-fpmore style="margin-top:6px">+ Another subject</button>`) : ''}</div>
      ${par() ? `<div class="card pad"><div class="cap">Anything LHQ should know?</div><label class="f"><textarea class="in" rows="2" id="fpNote" placeholder="Optional" maxlength="400">${esc(RQ.note)}</textarea></label></div>
        <button type="button" class="btn n full" data-fpsend>Request the places</button><p class="note" style="text-align:center">LHQ sends you a quote on WhatsApp, usually the same day. ${esc(N)}’s places are booked once it’s paid.</p>`
      : `<div class="card pad"><div class="cap">Who pays?</div><div class="seg" style="display:flex">${[['link', 'Send it to my parent'], ['det', 'Add their details']].map(([v, l]) => `<button type="button" class="${RQ.who === v ? 'on' : ''}" data-fpwho="${v}">${l}</button>`).join('')}</div>
        ${RQ.who === 'link' ? `<p class="note" style="margin-top:8px">Your parent gets a WhatsApp link to look it over and send the request. It works for 7 days.</p><button type="button" class="btn n full" data-fpsend style="margin-top:10px">Send to my parent</button>`
          : `<label class="f"><span>Parent or guardian</span><input class="in" id="fpPn" value="${esc(RQ.pn)}" maxlength="80"></label><label class="f"><span>Their phone (WhatsApp)</span><input class="in" id="fpPp" value="${esc(RQ.pp)}" inputmode="tel" maxlength="40"></label><p class="note">LHQ sends them a quote on WhatsApp. Your place is booked once it’s paid.</p><button type="button" class="btn n full" data-fpsend style="margin-top:10px">Send the request</button>`}</div>`}`; }

  /* I'm interested (Mockup 41 frame 5): an enquiry for the BDO, grades marked self-reported */
  let IN = null;
  function interest(k, id){ css(); const p = ((k && k.progs) || []).find(x => x.id === id); if(!p) return `${crumb('#me/progs', 'LHQ Programmes')}<p class="empty">That programme isn't open to you.</p>`;
    const mine = [...new Set((k.own || []).map(T => T.sub).filter(Boolean))], all = [...new Set(mine.concat(p.subs || []))];
    if(!IN || IN.id !== id) IN = {id, subs: all.filter(x => mine.includes(x)).slice(0, 2), gr: {}, from: 'Mock', pn: '', pp: '', time: 'Afternoon'};
    const seg = (attr, opts, v) => `<div class="seg" style="display:flex">${opts.map(o => `<button type="button" class="${o === v ? 'on' : ''}" ${attr}="${esc(o)}">${esc(o)}</button>`).join('')}</div>`;
    const G = ['A*', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'U', 'Not sure'];
    return `${crumb('#me/prog/' + p.id, p.name)}${ph('I’m interested', p.name + (p.run ? ' · starts ' + day(p.run.from) : ''))}
      <div class="card pad"><div class="cap">Subjects</div><div class="chips" style="margin:4px 0 8px">${all.map(x => `<button type="button" class="chip${IN.subs.includes(x) ? ' on' : ''}" data-fis="${esc(x)}">${esc(sub(x))}</button>`).join('')}</div>
        ${IN.subs.length ? `<div class="cap" style="margin-top:10px">Your latest grades</div>${IN.subs.map(x => `<label class="f"><span>${esc(sub(x))}</span><select class="in" data-fig="${esc(x)}">${G.map(g => `<option${(IN.gr[x] || 'Not sure') === g ? ' selected' : ''}>${g}</option>`).join('')}</select></label>`).join('')}<div class="cap">Grades are from</div>${seg('data-fif', ['School report', 'Mock', 'Test'], IN.from)}` : ''}</div>
      <div class="card pad"><div class="cap">Who should LHQ call?</div><label class="f"><span>Parent or guardian</span><input class="in" id="fiPn" value="${esc(IN.pn)}" maxlength="80"></label><label class="f"><span>Their phone (WhatsApp)</span><input class="in" id="fiPp" value="${esc(IN.pp)}" inputmode="tel" maxlength="40"></label>
        <div class="cap">Best time to call</div>${seg('data-fit', ['Morning', 'Afternoon', 'Evening'], IN.time)}<p class="note" style="margin:0">LHQ will call about ${esc(p.name)} only.</p></div>
      <button type="button" class="btn n full" data-fisend>Send</button>`; }
  /* Invite a friend (Mockup 41 frame 1): one personal link, no limit; it ends after 14 days unused */
  let INV = null, invAt = 0;
  function invite(){ css(); if(!INV || Date.now() - invAt > 60000){ invAt = Date.now(); hub.api('inv').then(j => { INV = j; redraw(); }).catch(e => { INV = {err: e.message}; redraw(); }); }
    if(!INV) return `${crumb('#me/more', 'More')}${ph('Invite a friend', 'LHQ Study Tracker · free for friends')}<p class="empty">Loading…</p>`;
    if(INV.err) return `${crumb('#me/more', 'More')}${ph('Invite a friend', '')}<p class="empty">${esc(INV.err)}</p>`;
    const url = location.origin + '/join.html#' + INV.code, msg = `Try this, it plans your revision for you: ${url}`;
    return `${crumb('#me/more', 'More')}${ph('Invite a friend', 'LHQ Study Tracker · free for friends')}
      <div class="card pad"><div class="cap">Your invite link</div><div style="display:flex;gap:8px;align-items:center;margin:4px 0 10px"><code style="flex:1;background:var(--hover,var(--line));padding:9px 10px;border-radius:10px;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(url.replace(/^https?:\/\//, ''))}</code><button type="button" class="btn sm" data-ficopy="${esc(url)}">Copy</button></div>
        <a class="btn n full" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">Share on WhatsApp</a>
        <p class="note">Invite as many friends as you like. If nobody uses it for 14 days it ends, and you get a new one here. Friends never see your work, and you never see theirs.</p></div>
      <div class="h2"><span>Your friends</span><em>${INV.friends.length}</em></div><div class="card">${INV.friends.map(f => `<div class="it"><span class="t"><b>${esc(f.name)}</b><small>Joined ${day(new Date(f.at + 2 * 3600e3).toISOString().slice(0, 10))}${f.year ? ' · ' + esc(f.year) : ''}</small></span><span class="tag ${f.lhq ? 'bl' : 'ok'}">${f.lhq ? 'LHQ student' : 'Joined'}</span></div>`).join('') || '<p class="empty">Nobody yet.</p>'}</div>`; }

  async function api(body){ const k = window.FAM && FAM.kid(); return hub.api('family', {method: 'POST', body: JSON.stringify(Object.assign({key: k && k.key}, body))}); }
  const redraw = () => { if(typeof render === 'function') render(); };
  document.addEventListener('click', async e => { const t = e.target.closest && e.target.closest('[data-fis],[data-fif],[data-fit],[data-fisend],[data-ficopy]'); if(!t) return; e.preventDefault();
    if(t.dataset.ficopy){ try{ await navigator.clipboard.writeText(t.dataset.ficopy); toast('Copied'); }catch(err){ toast('Copy it from the box'); } return; }
    if(!IN) return; const v = id => { const n = document.getElementById(id); return n ? n.value : null; }; if(v('fiPn') != null){ IN.pn = v('fiPn'); IN.pp = v('fiPp'); } document.querySelectorAll('[data-fig]').forEach(n => { IN.gr[n.dataset.fig] = n.value; });
    if(t.dataset.fis != null){ const i = IN.subs.indexOf(t.dataset.fis); if(i >= 0) IN.subs.splice(i, 1); else IN.subs.push(t.dataset.fis); return redraw(); }
    if(t.dataset.fif != null){ IN.from = t.dataset.fif; return redraw(); } if(t.dataset.fit != null){ IN.time = t.dataset.fit; return redraw(); }
    if(t.dataset.fisend != null){ if(!IN.subs.length) return toast('Pick at least one subject'); if(!IN.pn.trim() || IN.pp.replace(/\D/g, '').length < 9) return toast('Add who LHQ should call');
      t.disabled = true; try{ await api({action: 'interest', prog: IN.id, subs: IN.subs, grades: IN.gr, from: IN.from, pname: IN.pn, pphone: IN.pp, time: IN.time}); toast('Sent. LHQ will call ' + IN.pn.split(' ')[0] + '.'); const id = IN.id; IN = null; location.hash = '#me/prog/' + id; }catch(err){ toast(err.message); t.disabled = false; } } });
  document.addEventListener('click', async e => { const t = e.target.closest && e.target.closest('[data-fpnot],[data-fpg],[data-fpw],[data-fpfit],[data-fpagain],[data-fpcm],[data-fpc],[data-fps],[data-fpmore],[data-fpwho],[data-fpsend]'); if(!t) return;
    const k = window.FAM && FAM.kid(); if(!k) return; e.preventDefault();
    const keep = () => { const v = id => { const n = document.getElementById(id); return n ? n.value : null; }; if(!RQ) return; if(v('fpNote') != null) RQ.note = v('fpNote'); if(v('fpPn') != null) RQ.pn = v('fpPn'); if(v('fpPp') != null) RQ.pp = v('fpPp'); };
    const a = A[k.key] || (A[k.key] = {goal: '', when: '', done: false});
    if(t.dataset.fpnot != null){ try{ await api({action: 'pnot', id: t.dataset.fpnot}); toast('Hidden. It’s still under More › LHQ Programmes.'); await FAM.refresh(); }catch(err){ toast(err.message); } return; }
    if(t.dataset.fpg != null){ a.goal = t.dataset.fpg; return redraw(); } if(t.dataset.fpw != null){ a.when = t.dataset.fpw; return redraw(); }
    if(t.dataset.fpfit != null){ if(!a.goal) return toast('Pick the goal'); a.done = true; return redraw(); } if(t.dataset.fpagain != null){ a.done = false; return redraw(); }
    if(t.dataset.fpcm != null){ cMode = t.dataset.fpcm; return redraw(); }
    if(!RQ) return; keep();
    if(t.dataset.fpc != null){ RQ.coh = t.dataset.fpc; return redraw(); }
    if(t.dataset.fps != null){ const s = t.dataset.fps, i = RQ.subs.indexOf(s); if(i >= 0) RQ.subs.splice(i, 1); else RQ.subs.push(s); return redraw(); }
    if(t.dataset.fpmore != null){ RQ.more = true; return redraw(); } if(t.dataset.fpwho != null){ RQ.who = t.dataset.fpwho; return redraw(); }
    if(t.dataset.fpsend != null){ const p = (k.progs || []).find(x => x.id === RQ.id); if(!p) return; if(!RQ.subs.length) return toast('Pick at least one subject');
      const body = {action: 'preq', prog: p.id, run: p.run.id, coh: RQ.coh, subs: RQ.subs, note: RQ.note};
      if(!par()){ body.who = RQ.who; if(RQ.who === 'det'){ if(!RQ.pn.trim() || RQ.pp.replace(/\D/g, '').length < 9) return toast('Add their name and WhatsApp number'); body.par = {name: RQ.pn.trim(), phone: RQ.pp.trim()}; } }
      t.disabled = true;
      try{ const j = await api(body);
        if(j.code){ const url = location.origin + '/p.html#' + j.code, c = p.run.coh.find(x => x.id === RQ.coh) || {};
          const msg = `Can I do LHQ ${p.name} for ${RQ.subs.map(sub).join(' and ')} (${(c.name || '').toLowerCase()}s, ${day(p.run.from)} to ${day(p.run.to)})? Please look and send it to LHQ: ${url}`;
          const w = window.open('https://wa.me/?text=' + encodeURIComponent(msg), '_blank'); if(!w) location.href = 'https://wa.me/?text=' + encodeURIComponent(msg);
          toast('Pick your parent in WhatsApp and send it'); }
        else toast(par() ? 'Sent. LHQ will send you a quote.' : 'Sent. LHQ will send your parent a quote.');
        RQ = null; await FAM.refresh(); location.hash = '#me/prog/' + p.id; }
      catch(err){ toast(err.message); t.disabled = false; } } });
  return {card, list, page, fit, consult, req, interest, invite};
})();

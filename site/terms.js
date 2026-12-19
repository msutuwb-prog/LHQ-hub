/* Terms in the Hub (Mockup 78, approved 19 Dec 2026).
   Settings › Terms and conditions: the Director edits the sections (title, text, programmes, who sees it, where it also shows),
   then publishes a dated version. A published version never changes. Each quote names the live version; the parent accepts both.
   Parents and students see short cards of the sections for them, under More › Our terms, and a card at the moment a rule applies
   (reporting an absence). The Tuition Coordinator sees who accepted. Behind the "terms" switch. */
(function(){
  const e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const PROGS = [['t2t','Term to Term'],['fast','Fast Track'],['hol','Holiday'],['drill','Exam Drill'],['mara','Marathon']];
  const PN = Object.fromEntries(PROGS), WHO = [['parent','Parents'],['student','Students']];
  const CTX = [['absence','Reporting an absence'],['makeup','Booking a make-up'],['pay','Paying'],['stop','Stopping tuition'],['online','Online session']];
  const S = (id, t, w, c, x, p) => ({id, t, w, c: c || [], x, p: p || []});
  /* LHQ's draft terms of 19 Dec, as the starting text */
  const DEF = [
    S('about', 'About these terms', ['parent'], [], 'These terms apply to every LHQ tuition programme. Where a programme works differently, its note says so.\n- **Agreeing.** A family agrees to these terms when they accept LHQ’s quote. The quote names the version, and the Hub records the acceptance.\n- **Changes.** LHQ may update these terms. Parents are told in the Hub, with what changed. Changes apply from the next quote, never to a period already paid for.'),
    S('fees', 'Fees and payment', ['parent'], ['pay'], 'Fees come from LHQ’s rate card and are set out on the quote. Payments are due on the quote’s dates; the first is due before sessions start.\n- **Fixed for the period.** Prices don’t change during a period that is paid for.\n- **Late payment.** A reminder comes first. If a payment is 5 days late, sessions pause until it’s paid. Sessions missed during a pause are not made up.\n- **Extra sessions** outside the quote are charged at the rate card price and booked through LHQ.'),
    S('missed', 'Missed, late and cancelled sessions', ['parent','student'], ['absence','makeup'], '- **6 hours’ notice or more:** a make-up session, used within 4 weeks. After 4 weeks it counts as taught.\n- **Less than 6 hours’ notice, or none:** it counts as taught. No make-up.\n- **Arriving late:** the session ends at its usual time.\n- **LHQ or the tutor cancels:** a make-up at a time that suits you. If none can be found, the session is carried forward or refunded.\nTell LHQ about an absence through the Hub or by calling LHQ. Make-ups are arranged through LHQ, not directly with the tutor.'),
    S('stop', 'Stopping tuition and refunds', ['parent'], ['stop'], 'A family can stop tuition with 1 week’s notice. Sessions in the notice week are taught, or count as taught.\nLHQ refunds only in these cases, by bank transfer within 30 days:\n- the family stops with notice: unused paid sessions after the notice week are carried over or refunded;\n- LHQ cancels and can’t make up a session;\n- Holiday sessions the tutor couldn’t catch up;\n- LHQ stops tuition for a lack of commitment or for misconduct.\nSessions the student misses are made up as above, not refunded.'),
    S('lhqstop', 'When LHQ stops tuition', ['parent','student'], [], '- **Commitment.** The Hub records hand-ins, attendance and lateness. If a student misses 3 SRAs or ARS in 4 weeks, misses 2 sessions or assessments in a month without notice, or is late 3 times in a month, LHQ tells the parent with the record. A 2 to 4 week improvement plan follows. If its targets aren’t met, a final warning, then tuition stops.\n- **Misconduct.** Disruption, disrespect to tutors or staff, or breaking the online rules: a warning, a final warning, then tuition stops. Cheating on an SRA or ARS goes straight to a final warning.\n- **At once.** Violence or threats, harassment or bullying, sexual or explicit content, theft or deliberate damage, or sharing someone’s private information.\nGrades alone are never the reason: LHQ acts on effort and conduct.'),
    S('commit', 'What LHQ commits to', ['parent'], [], 'LHQ teaches through the LHQ Learn & Study System: learn and complete a topic, then ARS and SRA reviews until it’s Secure.\n- A plan for each subject, checked after the first week and at 4 weeks.\n- Tutors who teach the LHQ way, observed by LHQ.\n- Progress you can see in the Hub, and the reports set out for each programme.\nLHQ doesn’t guarantee exam grades: they depend on the student’s own work too. LHQ reports progress honestly and acts when a student falls behind.'),
    S('ask', 'What we ask of students', ['parent','student'], ['online'], '- Hand in SRAs and ARS on time. They are part of the tuition, not extra.\n- Come to every session on time and prepared, with books and past work.\n- Respect tutors, staff and other students.\n- **Online:** camera on, a quiet place, LHQ’s links only. Sessions are not recorded, by LHQ or by the family.'),
    S('other', 'Changes, materials, privacy and complaints', ['parent','student'], [], '- **Tutor.** LHQ may change a tutor, and tells the family first.\n- **Timetable.** Changes are agreed in the Hub. The family can ask for a change too.\n- **Contact.** Contact with tutors goes through LHQ. Meetings with a tutor are by appointment.\n- **Materials.** LHQ’s SRAs, ARS sheets and guides are for the student’s own use: not to be copied, sold or shared.\n- **Photos and names** are used in marketing only with the parent’s written consent.\n- **Privacy.** LHQ keeps the family’s details in the Hub, as its privacy notice says.\n- **Complaints.** Through Who to ask, or the Tuition Coordinator. LHQ replies within 3 working days; if it isn’t settled, it goes to the Director.'),
    S('n_t2t', 'Term to Term', ['parent','student'], [], '- The first 3 sessions are a Learn & Study session, an English assessment and a Maths assessment.\n- The tutor recommends sessions a week; the Tuition Coordinator approves. The plan is checked after the first week and at 4 weeks.\n- Tuition pauses in school holidays. Holiday Tuition has its own quote.\n- A monthly report, then a call from the tutor.', ['t2t']),
    S('n_fast', 'Fast Track', ['parent','student'], [], 'The whole syllabus in 4 months.\n- Groups of up to 10. Extra sessions are paid. A make-up is one-to-one.\n- LHQ advises on exam registration; the family registers.\n- Exam Drill is a separate booking.', ['fast']),
    S('n_hol', 'Holiday Tuition', ['parent','student'], [], 'LHQ sets each group’s topics. Parents get a final report. Make-ups happen before the holiday ends; sessions that can’t be caught up are pushed to the next tuition period or refunded.', ['hol']),
    S('n_drill', 'Exam Drill', ['parent','student'], [], 'Timed past papers in the last school holiday before the exams. No new topics.\n- Up to 20 students per cohort.\n- Worked solutions right after each paper; grades in the Hub within 2 days.', ['drill']),
    S('n_mara', 'Marathon', ['parent','student'], [], 'Single topics at weekends: Saturday 8:00 to 15:00, Sunday 10:00 to 15:00, 50-minute sessions.\n- Book before Friday 18:00. One payment covers a month’s weekends.\n- A missed in-person session can move to a later weekend in the month paid for, or to the online session on the same topic.\n- No tests. Review packs are sold separately.', ['mara'])];

  /* **bold**, lines starting "- " make a list */
  function md(x){ const L = String(x || '').split('\n'); let h = '', ul = false;
    const il = s => e(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
    L.forEach(l => { const m = /^\s*-\s+(.*)$/.exec(l); if(m){ if(!ul){ h += '<ul>'; ul = true; } h += `<li>${il(m[1])}</li>`; } else { if(ul){ h += '</ul>'; ul = false; } if(l.trim()) h += `<p>${il(l)}</p>`; } });
    return h + (ul ? '</ul>' : ''); }
  const nice = ms => { const d = new Date(ms); return d.toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'}); };
  const niceT = ms => { const d = new Date(ms); return nice(ms) + ' · ' + d.toLocaleTimeString('en-GB', {hour: '2-digit', minute: '2-digit'}); };
  /* the same check the server makes: what changed between two versions */
  function changes(a, b){ const A = new Map((a || []).map(s => [s.id, s])), B = new Map((b || []).map(s => [s.id, s])), out = [], j = v => (v || []).join();
    (b || []).forEach(s => { const o = A.get(s.id); if(!o) out.push({k: 'new', t: s.t}); else if(o.t !== s.t || o.x !== s.x || j(o.p) !== j(s.p) || j(o.w) !== j(s.w) || j(o.c) !== j(s.c)) out.push({k: 'chg', t: s.t}); });
    (a || []).forEach(s => { if(!B.has(s.id)) out.push({k: 'gone', t: s.t}); }); return out; }
  const CHL = {new: 'Added', chg: 'Changed', gone: 'Removed'};

  /* ---------- data ---------- */
  let D = null, loading = false, failAt = 0, E = null;
  const on = () => !window.GATE || GATE.on('terms', HD.me());
  async function load(force){ if(loading || (!force && D) || Date.now() - failAt < 15000) return; loading = true;
    try{ D = await hub.api('terms'); }catch(x){ failAt = Date.now(); }
    loading = false; if(typeof render === 'function') render(); }
  const reset = () => { D = null; E = null; };
  const css = `<style>.tm-x p{margin:6px 0}.tm-x ul{margin:6px 0;padding-left:20px}.tm-x li{margin:3px 0}.tm-card{border:1px solid var(--line);border-radius:14px;background:var(--card,var(--surface));padding:12px 14px;margin-top:10px}
.tm-card h3{display:flex;gap:8px;align-items:center;margin:0;font-size:15px}.tm-card h3 small{margin-left:auto;color:var(--muted);font-weight:700;font-size:12px;white-space:nowrap}.tm-card .tm-x{font-size:14px;line-height:1.45}
.tm-ed{display:grid;gap:14px;grid-template-columns:minmax(0,1fr)}.tm-ed>*{min-width:0}@media (min-width:900px){.tm-ed{grid-template-columns:300px minmax(0,1fr)}}.tm-li .it{cursor:pointer}.tm-li .it.on{background:var(--hover,rgba(0,0,0,.05))}.tm-li .it .t{min-width:0}
.tm-ta{min-height:220px;resize:vertical;font:inherit;line-height:1.45}.tm-tag{display:inline-block;font-size:11px;font-weight:800;border-radius:20px;padding:2px 8px;background:var(--hover,rgba(0,0,0,.06));color:var(--muted)}
.tm-acc{display:flex;gap:10px;align-items:flex-start;margin:12px 0;font-size:14px;cursor:pointer}.tm-acc input{width:20px;height:20px;margin:0;flex:none}.tm-ok{color:var(--ok,#1f8a5b);font-weight:800}
.tm-ctx{border:1.5px solid #f0b429;border-radius:12px;padding:10px 12px;margin:10px 0;font-size:13.5px}.tm-ctx b{display:block;margin-bottom:3px}.tm-ctx.g{border-color:var(--ok,#1f8a5b)}
.tm-pills{display:flex;gap:6px;flex-wrap:wrap;margin:4px 0 12px}.tm-tb{width:100%;border-collapse:collapse;font-size:13.5px}.tm-tb th{text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:var(--muted);padding:6px;border-bottom:1px solid var(--line)}.tm-tb td{padding:8px 6px;border-bottom:1px solid var(--line2,var(--line))}</style>`;

  /* ---------- the cards a family sees ---------- */
  const forRole = (secs, role, progs) => (secs || []).filter(s => (s.w || []).includes(role) && (!(s.p || []).length || !(progs || []).length || s.p.some(p => progs.includes(p))));
  const card = (s, mine) => `<div class="tm-card"><h3>${e(s.t)}${(s.p || []).length ? `<small>${mine ? 'Your programme' : e(s.p.map(p => PN[p]).join(', '))}</small>` : ''}</h3><div class="tm-x">${md(s.x)}</div></div>`;
  function pdfHtml(V, who){ const L = (V.secs || []);
    return `<div class="fd"><div class="fd-hd"><img src="logo.png" alt="LHQ"><div class="fd-ttl"><b>TUITION TERMS</b><span>Version ${V.v} · ${nice(V.at)}</span></div></div><div class="fd-rule"></div>
      ${who ? `<span class="fd-stamp">${e(who)}</span>` : ''}${L.map(s => `<h3>${e(s.t)}</h3><div class="fd-p">${md(s.x)}</div>`).join('')}
      <div class="fd-ft">LHQ Learning Solutions · 0992 525 250 · learnhqes@gmail.com</div></div>`; }
  async function downloadPdf(V, who){ if(!window.FDOC) return toast('The PDF maker isn\'t loaded.'); toast('Preparing the PDF…');
    try{ await FDOC.pdf(pdfHtml(V, who), `LHQ Tuition terms_ version ${V.v}`); toast('PDF downloaded'); }catch(x){ console.error(x); toast('Couldn\'t make the PDF. Try again.'); } }
  /* the version a family accepted most recently, else the live one */
  function famVer(){ if(!D || !D.cur) return null; const A = Object.values(D.acc || {}).sort((a, b) => b.at - a.at)[0];
    return A && A.v !== D.cur.v && (D.old || {})[A.v] ? D.old[A.v] : D.cur; }
  function famPage(){ if(!on()) return ''; if(!D){ load(); return '<p class="empty">Loading…</p>'; }
    const parent = HD.me().role === 'parent', V = famVer();
    if(!V) return `${css}<div class="ph"><div class="tt"><h1>Our terms</h1></div></div><p class="empty">LHQ hasn't published its terms yet.</p>`;
    const A = Object.values(D.acc || {}).sort((a, b) => b.at - a.at)[0];
    const sub = parent ? (A ? `Version ${A.v} · accepted by ${e(A.by)} on ${nice(A.at)}` : `Version ${V.v} · ${nice(V.at)}`) : 'What LHQ asks of you, and how it works';
    const newer = parent && A && D.cur && A.v !== D.cur.v ? `<div class="tm-ctx"><b>Version ${D.cur.v} applies from your next quote</b>You'll see it, and accept it, with the quote.</div>` : '';
    return `${css}<div class="ph"><div class="tt"><h1>Our terms</h1><p>${sub}</p></div></div>${newer}
      ${parent ? `<button class="btn" type="button" data-tmpdf="fam">Download PDF</button>` : ''}
      ${V.secs.map(s => card(s, (s.p || []).length)).join('') || '<p class="empty">Nothing here yet.</p>'}`; }
  const moreRow = () => on() ? `<a class="it" href="#me/terms"><span class="t"><b>Our terms</b><small>${HD.me().role === 'parent' ? 'Fees, missed sessions, refunds' : 'What we ask of you'}</small></span><span class="chev">›</span></a>` : '';

  /* a parent's open quotes: the terms named, read, download, accept */
  function quoteBox(Q){ if(!on() || !Q.length || HD.me().role !== 'parent') return ''; if(!D){ load(); return ''; }
    if(!D.cur) return '';
    return css + Q.map(q => { const a = (D.acc || {})[q.id];
      if(a) return `<div class="card pad"><b>Quote ${e(q.number || '')}${q.kid ? ' · ' + e(q.kid) : ''}</b><p class="note tm-ok" style="margin:4px 0 0">✓ Accepted by ${e(a.by)} on ${niceT(a.at)} · terms version ${a.v}</p><p class="note" style="margin:2px 0 0">LHQ will send the invoice.</p></div>`;
      return `<div class="card pad" data-tmq="${e(q.id)}"><b>Quote ${e(q.number || '')}${q.kid ? ' · ' + e(q.kid) : ''}</b>${q.total ? `<p class="note" style="margin:2px 0 0">MWK ${Math.round(q.total).toLocaleString('en-GB')}${q.ps ? ' · from ' + e(q.ps) : ''}</p>` : ''}
        <div class="tm-card" style="margin-top:8px"><h3>LHQ Tuition terms<small>Version ${D.cur.v} · ${nice(D.cur.at)}</small></h3><p class="note" style="margin:4px 0 0">${e(D.cur.secs.slice(0, 4).map(s => s.t).join(' · '))}</p>
          <div class="acts" style="margin-top:8px"><a class="btn sm" href="#me/terms">Read</a><button class="btn sm" type="button" data-tmpdf="cur">Download PDF</button></div></div>
        <label class="tm-acc"><input type="checkbox" data-tmtick="${e(q.id)}"><span>I accept this quote and LHQ's terms (version ${D.cur.v}).</span></label>
        <button class="btn n full" type="button" data-tmacc="${e(q.id)}" disabled>Accept quote</button></div>`; }).join(''); }

  /* the rule at the moment it matters: reporting an absence (hours before the session; null = several days) */
  function ctx(kind, hrs){ if(!on() || !D || !D.cur) return ''; const s = D.cur.secs.find(x => (x.c || []).includes(kind)); if(!s || kind !== 'absence') return '';
    if(hrs != null && hrs < 6){ const h = Math.max(0, Math.floor(hrs)), m = Math.max(0, Math.round((hrs - h) * 60));
      return `<div class="tm-ctx"><b>Less than 6 hours’ notice</b>The session starts in ${h ? h + ' h ' : ''}${m} min, so this counts as taught. No make-up. Tell us 6 hours ahead next time and you get one. <a href="#me/terms">Our terms</a></div>`; }
    return `<div class="tm-ctx g"><b>You'll get a make-up</b>With 6 hours’ notice or more, LHQ offers a make-up session, used within 4 weeks. <a href="#me/terms">Our terms</a></div>`; }

  /* ---------- Settings › Terms and conditions ---------- */
  const vers = () => (D && D.vers) || [];
  const liveV = () => vers().slice(-1)[0] || null;
  function startE(){ const src = D.draft && D.draft.secs ? D.draft.secs : liveV() ? liveV().secs : DEF;
    E = {secs: JSON.parse(JSON.stringify(src)), i: 0, dirty: false, fresh: !(D.draft && D.draft.secs) && !liveV()}; }
  const chip = (attr, on_, l) => `<button type="button" class="chip${on_ ? ' on' : ''}" ${attr}>${e(l)}</button>`;
  function setPage(sub){ if(!on()) return ''; if(!D){ load(); return '<p class="empty">Loading…</p>'; }
    if(D.error) return `<p class="empty">${e(D.error)}</p>`;
    const L = liveV(), head = t => `${css}<h2 class="sec-h">Terms and conditions</h2><p class="sec-p">${t}</p>`;
    const pills = cur => `<div class="tm-pills">${D.edit ? `<a class="chip${cur === 'draft' ? ' on' : ''}" href="#set/tcs">${L ? `Version ${L.v + 1} · draft` : 'Draft'}</a>` : ''}${vers().slice().reverse().map(v => `<a class="chip${cur === 'v' + v.v ? ' on' : ''}" href="#set/tcs/v${v.v}">Version ${v.v}${v === L ? ' · live since ' + nice(v.at) : ''}</a>`).join('')}<a class="chip${cur === 'who' ? ' on' : ''}" href="#set/tcs/who">Who accepted</a></div>`;
    if(sub === 'who') return head('Who accepted, by version') + pills('who') + whoPage();
    if(sub && /^v\d+$/.test(sub)){ const V = vers().find(v => 'v' + v.v === sub); if(!V) return head('') + '<p class="empty">Not there.</p>';
      const P = vers()[vers().indexOf(V) - 1];
      return head(`Version ${V.v} · published ${niceT(V.at)} by ${e(V.by)} · can't be changed`) + pills(sub) + `<div class="acts"><button class="btn" type="button" data-tmpdf="v${V.v}">Download PDF</button></div>`
        + (P ? `<div class="h2">Changes from version ${P.v}</div><div class="card pad">${(V.ch || changes(P.secs, V.secs)).map(c => `<p style="margin:3px 0"><span class="tm-tag">${CHL[c.k]}</span> ${e(c.t)}</p>`).join('') || 'None'}</div>` : '')
        + `<div class="h2">Sections</div>` + V.secs.map(s => card(s)).join(''); }
    if(!D.edit){ return head('Only the Director changes the terms.') + pills('') + (L ? L.secs.map(s => card(s)).join('') : '<p class="empty">Nothing published yet.</p>'); }
    if(sub === 'preview'){ if(!E) startE(); return head('As a parent on every programme sees it') + `<a class="crumb" href="#set/tcs">‹ Back to editing</a>` + forRole(E.secs, 'parent', []).map(s => card(s)).join(''); }
    if(!E) startE(); const s = E.secs[E.i] || null, ch = changes(L ? L.secs : [], E.secs);
    const list = E.secs.map((x, i) => `<div class="it${i === E.i ? ' on' : ''}" data-tmsel="${i}"><span class="t"><b>${e(x.t || 'Untitled')}</b><small>${(x.p || []).length ? e(x.p.map(p => PN[p]).join(', ')) : 'All programmes'} · ${(x.w || []).map(w => w === 'parent' ? 'P' : 'S').join('+') || 'nobody'}</small></span>
      <button type="button" class="ib" data-tmmv="${i}|-1" ${i ? '' : 'disabled'} aria-label="Up">↑</button><button type="button" class="ib" data-tmmv="${i}|1" ${i < E.secs.length - 1 ? '' : 'disabled'} aria-label="Down">↓</button></div>`).join('');
    const ed = s ? `<div class="card pad"><label class="f"><span>Section title</span><input class="in" data-tmf="t" value="${e(s.t)}" maxlength="90"></label>
        <label class="f"><span>Text · **bold** · lines starting "- " make a list</span><textarea class="in tm-ta" data-tmf="x" maxlength="6000">${e(s.x)}</textarea></label>
        <div class="f"><span>Applies to</span><div class="chips">${chip('data-tmc="p|"', !(s.p || []).length, 'All programmes')}${PROGS.map(([k, l]) => chip(`data-tmc="p|${k}"`, (s.p || []).includes(k), l)).join('')}</div></div>
        <div class="f"><span>Who sees it as a card</span><div class="chips">${WHO.map(([k, l]) => chip(`data-tmc="w|${k}"`, (s.w || []).includes(k), l)).join('')}</div></div>
        <div class="f"><span>Also show it when</span><div class="chips">${CTX.map(([k, l]) => chip(`data-tmc="c|${k}"`, (s.c || []).includes(k), l)).join('')}</div><small class="note">Reporting an absence shows the notice rule worked out for that session. The others are kept for later.</small></div>
        <div class="acts"><button type="button" class="btn" data-tmdel style="color:var(--rd)">Delete section</button></div></div>` : '<p class="empty">Add a section.</p>';
    return head(L ? `Version ${L.v} is live since ${nice(L.at)}. Changes here become version ${L.v + 1}; families keep the version they accepted until their next quote.` : 'Nothing published yet. Check LHQ’s text, then publish version 1.')
      + pills('draft')
      + `<div class="acts"><button type="button" class="btn" data-tmsave ${E.dirty || E.fresh ? '' : 'disabled'}>Save draft</button><button type="button" class="btn n" data-tmpub ${L && !ch.length ? 'disabled' : ''}>Publish version ${L ? L.v + 1 : 1}</button><a class="btn" href="#set/tcs/preview">Preview as a parent</a></div>
      ${L ? `<p class="note">${ch.length ? `Changes from version ${L.v}: ` + ch.map(c => `${CHL[c.k].toLowerCase()} ${e(c.t)}`).join(' · ') : `No changes from version ${L.v}.`}</p>` : ''}
      <div class="tm-ed"><div class="card tm-li">${list}<a class="it" href="javascript:void 0" data-tmadd><span class="t"><b style="color:var(--accent)">+ Add a section</b></span></a></div>${ed}</div>`; }
  function whoPage(){ const A = D.acc || [], W = D.waiting || [], L = liveV(), onL = L ? A.filter(a => a.v === L.v).length : 0;
    return `<div class="card pad"><div class="r2"><div><b style="font-size:22px">${A.length}</b><small style="display:block;color:var(--muted)">quotes accepted with the terms</small></div><div><b style="font-size:22px">${W.length}</b><small style="display:block;color:var(--muted)">quotes not accepted yet</small></div></div>${L ? `<p class="note" style="margin:8px 0 0">${onL} on version ${L.v}, the live one.</p>` : ''}</div>
      <div class="h2">Accepted</div><div class="card pad" style="overflow-x:auto">${A.length ? `<table class="tm-tb"><tr><th>Student</th><th>Quote</th><th>By</th><th>Version</th><th>When</th></tr>${A.map(a => `<tr><td>${e(a.kid)}</td><td>${e(a.num)}</td><td>${e(a.by)}</td><td>${a.v}</td><td>${niceT(a.at)}</td></tr>`).join('')}</table>` : '<p class="empty">None yet.</p>'}</div>
      <div class="h2">Waiting</div><div class="card">${W.map(w => `<div class="it"><span class="t"><b>${e(w.kid || '')} · ${e(w.num || '')}</b><small>Quote of ${e(w.date || '')} · not accepted in the Hub</small></span></div>`).join('') || '<p class="empty">None.</p>'}</div>`; }

  /* ---------- clicks and typing ---------- */
  const cur = () => E && E.secs[E.i];
  document.addEventListener('input', ev => { const f = ev.target.dataset && ev.target.dataset.tmf; if(!f || !cur()) return; cur()[f] = ev.target.value; if(!E.dirty){ E.dirty = true; const b = document.querySelector('[data-tmsave]'); if(b) b.disabled = false; } });
  document.addEventListener('change', ev => { const q = ev.target.dataset && ev.target.dataset.tmtick; if(q == null) return; const b = document.querySelector(`[data-tmacc="${CSS.escape(q)}"]`); if(b) b.disabled = !ev.target.checked; });
  document.addEventListener('click', async ev => { const t = ev.target.closest && ev.target.closest('[data-tmsel],[data-tmmv],[data-tmc],[data-tmadd],[data-tmdel],[data-tmsave],[data-tmpub],[data-tmpubgo],[data-tmpdf],[data-tmacc]'); if(!t) return;
    const d = t.dataset;
    if(d.tmsel != null && !ev.target.closest('[data-tmmv]')){ E.i = +d.tmsel; return render(); }
    if(d.tmmv){ const [i, s] = d.tmmv.split('|').map(Number), j = i + s; if(j < 0 || j >= E.secs.length) return; const L = E.secs; [L[i], L[j]] = [L[j], L[i]]; if(E.i === i) E.i = j; else if(E.i === j) E.i = i; E.dirty = true; return render(); }
    if(d.tmc){ const [k, v] = d.tmc.split('|'), s = cur(); if(!s) return; s[k] = s[k] || [];
      if(k === 'p' && !v) s.p = []; else s[k] = s[k].includes(v) ? s[k].filter(x => x !== v) : s[k].concat(v);
      E.dirty = true; return render(); }
    if(d.tmadd != null){ ev.preventDefault(); E.secs.push({id: 's' + Date.now().toString(36), t: 'New section', x: '', p: [], w: ['parent'], c: []}); E.i = E.secs.length - 1; E.dirty = true; return render(); }
    if(d.tmdel != null){ E.secs.splice(E.i, 1); E.i = Math.max(0, E.i - 1); E.dirty = true; return render(); }
    if(d.tmsave != null){ t.disabled = true; try{ await hub.api('terms', {method: 'POST', body: JSON.stringify({action: 'save', secs: E.secs})}); E.dirty = false; E.fresh = false; D.draft = {secs: JSON.parse(JSON.stringify(E.secs))}; toast('Draft saved'); }catch(x){ t.disabled = false; toast(x.message || 'Couldn\'t save.'); } return render(); }
    if(d.tmpub != null){ const L = liveV(), ch = changes(L ? L.secs : [], E.secs);
      return openSheet(`<div class="hx"><h3>Publish version ${L ? L.v + 1 : 1}?</h3><button class="ib" data-close>✕</button></div>
        <p class="note">Once published it can't be changed: you'd make a new version. ${L ? 'It applies from each family\'s next quote. Parents get a notification with what changed.' : 'New quotes will name it, and parents accept it with the quote.'}</p>
        ${L ? `<div class="card pad">${ch.map(c => `<p style="margin:3px 0"><span class="tm-tag">${CHL[c.k]}</span> ${e(c.t)}</p>`).join('')}</div>` : ''}
        <button class="btn n full" type="button" data-tmpubgo style="margin-top:10px">Publish</button>`); }
    if(d.tmpubgo != null){ t.disabled = true;
      try{ await hub.api('terms', {method: 'POST', body: JSON.stringify({action: 'save', secs: E.secs})}); const j = await hub.api('terms', {method: 'POST', body: JSON.stringify({action: 'publish'})});
        if(typeof closeSheet === 'function') closeSheet(); toast(`Version ${j.v} published`); E = null; D = null; load(true); }
      catch(x){ t.disabled = false; toast(x.message || 'Couldn\'t publish.'); } return; }
    if(d.tmpdf){ const v = d.tmpdf, who = (HD.me() || {}).name || '';
      if(v === 'fam'){ const V = famVer(), A = Object.values(D.acc || {}).sort((a, b) => b.at - a.at)[0]; return V && downloadPdf(V, A ? `Accepted by ${A.by} on ${nice(A.at)}` : ''); }
      if(v === 'cur') return D.cur && downloadPdf(D.cur, '');
      const V = vers().find(x => 'v' + x.v === v); return V && downloadPdf(V, ''); }
    if(d.tmacc){ t.disabled = true;
      try{ const j = await hub.api('terms', {method: 'POST', body: JSON.stringify({action: 'accept', q: d.tmacc})}); D.acc = Object.assign({}, D.acc, {[d.tmacc]: j.rec}); toast('Quote accepted · LHQ will send the invoice'); render(); }
      catch(x){ t.disabled = false; toast(x.message || 'Couldn\'t accept.'); } }
  });

  window.TERMS = {DEF, md, changes, forRole, on, load, reset, famPage, moreRow, quoteBox, ctx, setPage, pdfHtml};
})();

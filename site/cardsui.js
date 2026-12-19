/* Card sets in the Hub (card text doc, 18–19 Dec 2026; looks from Mockups 62c, 63d and 71). Behind the "cards" switch.
   Staff: Onboarding (#cards) shows the everyone set, the tutor set and their role's set, then the end prompts; the Tuition
   Coordinator and Director are told when someone finishes, and see the answers (Settings › Cards › Staff progress).
   Families: About LHQ and the programme cards (#me/cards), with a public link for each programme to send on WhatsApp.
   The Director edits every card, question and prompt in Settings › Cards; "Put back LHQ's text" restores the agreed wording. */
(function(){
  const e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const S = () => CARDSETS.SETS, ME = () => HD.me() || {}, isDir = () => ME().role === 'director';
  const on = () => !window.GATE || GATE.on('cards', ME());
  let D = null, loading = false, failAt = 0, ED = null;
  async function load(force){ if(loading || (!force && D) || Date.now() - failAt < 15000) return; loading = true;
    try{ D = await hub.api('cards'); CARDV.over = D.sets || {}; }catch(x){ failAt = Date.now(); }
    loading = false; if(typeof render === 'function') render(); }
  const reset = () => { D = null; ED = null; };
  /* which onboarding sets a person reads */
  function setsFor(p){ if(!p) return []; if(p.role === 'director') return ['staff', 'tutor', 'tc', 'lsc', 'content', 'admin', 'accountant', 'bdo'];
    const P = p.perms || [], L = ['staff'];
    if(p.role === 'tutor' || p.tutor) L.push('tutor'); if(P.includes('tcoord')) L.push('tc'); if(P.includes('lsc')) L.push('lsc'); if(P.includes('content')) L.push('content');
    if(p.role === 'admin') L.push('admin'); if(p.role === 'accountant') L.push('accountant'); if(p.role === 'bdo' || P.includes('bdo')) L.push('bdo');
    return L; }
  const short = x => { const t = String(x || '').replace('Staff onboarding · ', ''); return t.charAt(0).toUpperCase() + t.slice(1); };
  const n = id => (CARDV.cardsOf(CARDV.set(id) || {cards: []}) || []).length;
  const pr = id => ((D && D.mine) || {})[id] || {};
  const css = `<style>.cd-pl .it small{white-space:normal}.cd-done{color:var(--ok,#1f8a5b);font-weight:800}.cd-pr textarea{min-height:70px}.cd-ed{display:grid;gap:14px;grid-template-columns:minmax(0,1fr)}@media (min-width:700px){.cd-ed{grid-template-columns:repeat(auto-fit,minmax(280px,1fr))}}.cd-ed>*{min-width:0}
.cd-li .it{cursor:pointer}.cd-li .it.on{background:var(--hover,rgba(0,0,0,.05))}.cd-li .it .t{min-width:0}.cd-prev .cv-card{flex:none;width:100%;min-height:300px}.cd-q{border-top:1px solid var(--line);padding:10px 0}.cd-q:first-child{border-top:0}</style>`;

  /* seeing a card: remember how far a staff member got (once a card is newly reached) */
  let seenT = null; const seenQ = {};
  CARDV.onSeen = (id, i) => { if(!D || ['parent', 'student'].includes(ME().role)) return; const m = pr(id); if((m.seen || 0) >= i + 1 || (seenQ[id] || 0) >= i + 1) return; seenQ[id] = i + 1;
    clearTimeout(seenT); seenT = setTimeout(() => Object.entries(seenQ).forEach(([k, v]) => { hub.api('cards', {method: 'POST', body: JSON.stringify({action: 'seen', id: k, n: v})}).then(() => { D.mine[k] = Object.assign({}, D.mine[k], {seen: v}); }).catch(() => {}); }), 1500); };

  /* ---------- staff: Onboarding ---------- */
  function page(id){ if(!on()) return ''; if(!D){ load(); return '<p class="empty">Loading…</p>'; }
    const mine = setsFor(ME()), mara = ME().role === 'tutor' && (ME().perms || []).includes('maraonly');
    if(id && S()[id]){ const s = CARDV.set(id), m = pr(id), P = s.prompts || [];
      return `${css}<a class="crumb" href="#cards">‹ Onboarding</a><div class="ph"><div class="tt"><h1>${e(short(s.n))}</h1><p>${n(id)} cards${s.aud === 'staff' ? ' · read them in your first week' : ''}</p></div></div>
        ${CARDV.view(id, {who: S()[id].aud === 'staff' ? 'Staff' : 'Parent', mara})}
        ${s.aud === 'staff' ? (m.done ? `<div class="card pad"><p class="cd-done" style="margin:0">✓ Finished ${new Date(m.done).toLocaleDateString('en-GB', {day: 'numeric', month: 'short'})}</p>${(m.ans || []).filter(Boolean).length ? P.map((q, i) => m.ans[i] ? `<p class="note" style="margin:6px 0 0"><b>${e(q)}</b> ${e(m.ans[i])}</p>` : '').join('') : ''}<p class="note" style="margin:6px 0 0">Next: a meeting with the Tuition Coordinator.</p></div>`
          : `<div class="h2">When you've read them</div><div class="card pad cd-pr">${P.map((q, i) => `<label class="f"><span>${e(q)}</span><textarea class="in" data-cdans="${i}" maxlength="1200"></textarea></label>`).join('')}<button type="button" class="btn n full" data-cddone="${e(id)}">I've read these cards</button></div>`) : ''}`; }
    const L = (isDir() ? mine : mine).map(k => { const m = pr(k), t = n(k);
      return `<a class="it" href="#cards/${k}"><span class="t"><b>${e(short(S()[k].n))}</b><small>${m.done ? '<span class="cd-done">✓ Finished</span>' : `${Math.min(m.seen || 0, t)} of ${t} cards`}</small></span><span class="chev">›</span></a>`; }).join('');
    return `${css}<div class="ph"><div class="tt"><h1>Onboarding</h1><p>How LHQ works and what we expect. Read them in your first week, then meet the Tuition Coordinator.</p></div></div>
      <div class="card cd-pl">${L}</div><div class="h2">Also</div><div class="card cd-pl"><a class="it" href="#cards/about"><span class="t"><b>About LHQ</b><small>Our story, vision, mission and values</small></span><span class="chev">›</span></a>${['t2t', 'fast', 'hol', 'drill', 'mara'].map(k => `<a class="it" href="#cards/${k}"><span class="t"><b>${e(S()[k].n)}</b><small>The cards families see</small></span><span class="chev">›</span></a>`).join('')}</div>`; }

  /* ---------- families ---------- */
  const PROGS = ['t2t', 'fast', 'hol', 'drill', 'mara'];
  function famPage(id){ if(!on()) return ''; if(!D){ load(); return '<p class="empty">Loading…</p>'; } const who = ME().role === 'student' ? 'Student' : 'Parent';
    if(id && (id === 'about' || PROGS.includes(id))){ const s = CARDV.set(id);
      return `<a class="crumb" href="#me/cards">‹ LHQ</a><div class="ph"><div class="tt"><h1>${e(s.n)}</h1><p>${n(id)} cards${(s.qs || []).length ? ' · questions below' : ''}</p></div>${id !== 'about' ? `<div class="acts"><button type="button" class="btn sm" data-cdshare="${id}">Share</button></div>` : ''}</div>${CARDV.view(id, {who})}`; }
    return `${css}<a class="crumb" href="#me/more">‹ More</a><div class="ph"><div class="tt"><h1>LHQ</h1><p>Who we are, and how each programme works</p></div></div>
      <div class="card cd-pl"><a class="it" href="#me/cards/about"><span class="t"><b>About LHQ</b><small>Our story, vision, mission and values</small></span><span class="chev">›</span></a>${PROGS.map(k => `<a class="it" href="#me/cards/${k}"><span class="t"><b>${e(S()[k].n)}</b><small>${n(k)} cards</small></span><span class="chev">›</span></a>`).join('')}</div>`; }
  const moreRow = () => on() ? `<a class="it" href="#me/cards"><span class="t"><b>About LHQ and our programmes</b><small>How each programme works</small></span><span class="chev">›</span></a>` : '';
  const pubUrl = id => location.origin + '/cards.html#' + id;

  /* ---------- Settings › Cards ---------- */
  const raw = id => { const d = S()[id], o = (D.sets || {})[id]; return JSON.parse(JSON.stringify(o ? {cards: o.cards, qs: o.qs, prompts: o.prompts && o.prompts.length ? o.prompts : d.prompts || [], story: o.story || d.story || ''} : {cards: d.cards, qs: d.qs || [], prompts: d.prompts || [], story: d.story || ''})); };
  const ICS = ['settings', 'mfocus', 'mprac', 'activity', 'calendar', 'learn', 'how', 'students', 'tutors', 'teach', 'tc', 'lsc', 'docs', 'tsra', 'trk', 'mprog', 'reports', 'mrep', 'mcal', 'tcal', 'calendar', 'home', 'ask', 'privacy', 'mpay', 'pgm', 'res'];
  function setPage(sub){ if(!on()) return ''; if(!D){ load(); return '<p class="empty">Loading…</p>'; }
    if(sub === 'staff') return staffPage();
    if(sub && S()[sub]){ if(!isDir()) return '<p class="empty">Only the Director edits cards.</p>'; return editor(sub); }
    return `${css}<h2 class="sec-h">Cards</h2><p class="sec-p">Programme cards, About LHQ and staff onboarding. Families see the programme cards and About LHQ; staff read their onboarding sets in the first week.</p>
      ${isDir() || (ME().perms || []).includes('tcoord') ? `<div class="card cd-pl"><a class="it" href="#set/cards/staff"><span class="t"><b>Staff progress</b><small>Who has finished onboarding, and their answers</small></span><span class="chev">›</span></a></div>` : ''}
      <div class="h2">Sets</div><div class="card cd-pl">${CARDSETS.ORDER.map(k => { const o = (D.sets || {})[k];
        return `<a class="it" href="${isDir() ? '#set/cards/' + k : '#cards/' + k}"><span class="t"><b>${e(S()[k].n)}</b><small>${n(k)} cards · ${(CARDV.set(k).qs || []).length} questions · ${o ? 'edited ' + new Date(o.at).toLocaleDateString('en-GB', {day: 'numeric', month: 'short'}) + ' by ' + e(o.by) : 'LHQ’s text'}</small></span><span class="chev">›</span></a>`; }).join('')}</div>`; }
  function staffPage(){ const P = D.staff || [];
    const rows = P.map(p => { const L = setsFor(p), done = L.filter(k => (p.prog[k] || {}).done).length;
      return `<div class="it" style="align-items:flex-start"><span class="t"><b>${e(p.name)}</b><small>${done} of ${L.length} sets finished · ${L.map(k => `${e(short(S()[k].n))} ${(p.prog[k] || {}).done ? '✓' : `${Math.min((p.prog[k] || {}).seen || 0, n(k))}/${n(k)}`}`).join(' · ')}</small>
        ${L.filter(k => ((p.prog[k] || {}).ans || []).some(Boolean)).map(k => `<small><b>${e(short(S()[k].n))}:</b> ${(CARDV.set(k).prompts || []).map((q, i) => (p.prog[k].ans[i] ? `${e(q)} <i>${e(p.prog[k].ans[i])}</i>` : '')).filter(Boolean).join(' · ')}</small>`).join('')}</span></div>`; }).join('');
    return `${css}<a class="crumb" href="#set/cards">‹ Cards</a><h2 class="sec-h">Staff progress</h2><p class="sec-p">Each set's cards seen, finished, and the answers to the end prompts. Then the meeting with the Tuition Coordinator.</p><div class="card">${rows || '<p class="empty">No staff yet.</p>'}</div>`; }
  function editor(id){ if(!ED || ED.id !== id) ED = {id, s: raw(id), i: 0, dirty: false}; const s = ED.s, c = s.cards[ED.i], d = S()[id];
    const lab = x => x.look === 'set' ? `${e(S()[x.set].n)} cards (placed here)` : e(x.t || 'Untitled');
    const list = s.cards.map((x, i) => `<div class="it${i === ED.i ? ' on' : ''}" data-cdsel="${i}"><span class="t"><b>${lab(x)}</b><small>${x.look === 'set' ? 'Edit them in their own set' : 'Look ' + x.look.toUpperCase() + (x.tone && x.tone !== 'navy' ? ' · ' + x.tone : '')}</small></span><button type="button" class="ib" data-cdmv="${i}|-1" ${i ? '' : 'disabled'} aria-label="Up">↑</button><button type="button" class="ib" data-cdmv="${i}|1" ${i < s.cards.length - 1 ? '' : 'disabled'} aria-label="Down">↓</button></div>`).join('');
    const pill = (attr, cur, v, l) => `<button type="button" class="chip${cur === v ? ' on' : ''}" ${attr}="${v}">${l}</button>`;
    const fields = !c ? '<p class="empty">Add a card.</p>' : c.look === 'set' ? `<div class="card pad"><p class="note">The ${e(S()[c.set].n)} cards show here. Edit them in <a href="#set/cards/${c.set}">their own set</a>.</p><button type="button" class="btn" data-cddel style="color:var(--rd)">Remove from this set</button></div>`
      : `<div class="card pad"><div class="f"><span>Look</span><div class="chips">${pill('data-cdlook', c.look, 'a', 'A · bright')}${pill('data-cdlook', c.look, 'b', 'B · bold')}${pill('data-cdlook', c.look, 'c', 'C · drawn')}</div></div>
        ${c.look === 'b' ? `<div class="f"><span>Colour</span><div class="chips">${pill('data-cdtone', c.tone || 'navy', 'navy', 'Navy')}${pill('data-cdtone', c.tone || 'navy', 'cream', 'Cream')}${pill('data-cdtone', c.tone || 'navy', 'gold', 'Gold')}</div></div>` : ''}
        <label class="f"><span>Small heading</span><input class="in" data-cdf="k" value="${e(c.k)}" maxlength="60"></label>
        <label class="f"><span>Title</span><input class="in" data-cdf="t" value="${e(c.t)}" maxlength="220"></label>
        <div class="r2"><label class="f"><span>Big figure</span><input class="in" data-cdf="big" value="${e(c.big || '')}" maxlength="12" placeholder="e.g. 50"></label><label class="f"><span>Its unit</span><input class="in" data-cdf="u" value="${e(c.u || '')}" maxlength="12" placeholder="e.g. min"></label></div>
        ${c.look !== 'a' ? `<label class="f"><span>Picture</span><select class="in" data-cdf="ic"><option value="">None</option>${ICS.map(k => `<option${c.ic === k ? ' selected' : ''}>${k}</option>`).join('')}</select></label>` : ''}
        ${c.kind === 'org' ? '<p class="note">Who’s who is drawn from People & access.</p>' : `<label class="f"><span>Text · "- " ticks · "1. " steps · **bold**</span><textarea class="in" data-cdf="x" rows="7" maxlength="1500">${e(c.x)}</textarea></label>`}
        <div class="acts"><button type="button" class="btn" data-cddel style="color:var(--rd)">Delete card</button></div></div>`;
    const qs = s.qs.map((q, i) => `<div class="cd-q"><label class="f"><span>Question ${i + 1}</span><input class="in" data-cdq="${i}|q" value="${e(q.q)}" maxlength="200"></label><label class="f"><span>LHQ's answer · **bold** shows gold</span><textarea class="in" data-cdq="${i}|a" rows="3" maxlength="800">${e(q.a)}</textarea></label><button type="button" class="btn sm" data-cdqdel="${i}" style="color:var(--rd)">Delete</button></div>`).join('');
    return `${css}<a class="crumb" href="#set/cards">‹ Cards</a><h2 class="sec-h">${e(d.n)}</h2><p class="sec-p">${(D.sets || {})[id] ? 'Your version' : 'LHQ’s text'} · ${d.aud === 'fam' ? 'families and staff' : d.aud === 'all' ? 'everyone' : 'staff'}</p>
      <div class="acts"><button type="button" class="btn n" data-cdsave ${ED.dirty ? '' : 'disabled'}>Save</button>${(D.sets || {})[id] ? '<button type="button" class="btn" data-cdreset>Put back LHQ’s text</button>' : ''}<a class="btn" href="#cards/${id}">See the set</a>${PROGS.includes(id) || id === 'about' ? `<button type="button" class="btn" data-cdshare="${id}">Public link</button>` : ''}</div>
      <div class="cd-ed"><div class="card cd-li">${list}<a class="it" href="javascript:void 0" data-cdadd><span class="t"><b style="color:var(--accent)">+ Add a card</b></span></a></div>${fields}<div class="cd-prev" id="cdPrev">${c && c.look !== 'set' ? CARDV.CSS + CARDV.card(c, ED.i, s.cards.length) : ''}</div></div>
      ${d.aud === 'staff' ? `<div class="h2">End prompts</div><div class="card pad"><label class="f"><span>One per line</span><textarea class="in" data-cdpr rows="3">${e(s.prompts.join('\n'))}</textarea></label></div>` : ''}
      ${id === 'about' ? `<div class="h2">The full story</div><div class="card pad"><label class="f"><span>Opens from the story card · a blank line starts a paragraph</span><textarea class="in" data-cdstory rows="10">${e(s.story)}</textarea></label></div>` : ''}
      ${d.aud !== 'staff' && id !== 'about' ? `<div class="h2">Questions · look D</div><div class="card pad">${qs || '<p class="empty">No questions.</p>'}<button type="button" class="btn sm" data-cdqadd>+ Add a question</button></div>` : ''}`; }

  /* ---------- typing and clicks ---------- */
  const dirty = () => { ED.dirty = true; const b = document.querySelector('[data-cdsave]'); if(b) b.disabled = false; };
  const prev = () => { const p = document.getElementById('cdPrev'), c = ED && ED.s.cards[ED.i]; if(p && c) p.innerHTML = CARDV.CSS + CARDV.card(c, ED.i, ED.s.cards.length); };
  document.addEventListener('input', ev => { const t = ev.target, d = t.dataset || {}; if(!ED) return;
    if(d.cdf){ const c = ED.s.cards[ED.i]; if(!c) return; if(t.value) c[d.cdf] = t.value; else delete c[d.cdf]; if(d.cdf === 't' || d.cdf === 'x') c[d.cdf] = t.value; dirty(); return prev(); }
    if(d.cdq){ const [i, k] = d.cdq.split('|'); ED.s.qs[+i][k] = t.value; return dirty(); }
    if(d.cdpr != null){ ED.s.prompts = t.value.split('\n').map(x => x.trim()).filter(Boolean); return dirty(); }
    if(d.cdstory != null){ ED.s.story = t.value; return dirty(); } });
  document.addEventListener('change', ev => { if(ev.target.dataset && ev.target.dataset.cdf === 'ic'){ const c = ED.s.cards[ED.i]; if(ev.target.value) c.ic = ev.target.value; else delete c.ic; dirty(); prev(); } });
  document.addEventListener('click', async ev => { const t = ev.target.closest && ev.target.closest('[data-cdsel],[data-cdmv],[data-cdlook],[data-cdtone],[data-cdadd],[data-cddel],[data-cdqadd],[data-cdqdel],[data-cdsave],[data-cdreset],[data-cddone],[data-cdshare]'); if(!t) return; const d = t.dataset;
    if(d.cdshare){ const u = pubUrl(d.cdshare), txt = `${S()[d.cdshare].n} at LHQ: ${u}`;
      if(navigator.share) return navigator.share({title: S()[d.cdshare].n, text: txt}).catch(() => {});
      try{ await navigator.clipboard.writeText(u); toast('Link copied · paste it into WhatsApp'); }catch(x){ toast(u); } return; }
    if(d.cddone){ const ans = [...document.querySelectorAll('[data-cdans]')].map(x => x.value.trim()); t.disabled = true;
      try{ await hub.api('cards', {method: 'POST', body: JSON.stringify({action: 'done', id: d.cddone, ans})}); D.mine[d.cddone] = Object.assign({}, D.mine[d.cddone], {done: Date.now(), ans}); toast('Done · the Tuition Coordinator will book your meeting'); render(); }
      catch(x){ t.disabled = false; toast(x.message || 'Couldn\'t save.'); } return; }
    if(!ED) return; const s = ED.s;
    if(d.cdsel != null && !ev.target.closest('[data-cdmv]')){ ED.i = +d.cdsel; return render(); }
    if(d.cdmv){ const [i, k] = d.cdmv.split('|').map(Number), j = i + k; if(j < 0 || j >= s.cards.length) return; [s.cards[i], s.cards[j]] = [s.cards[j], s.cards[i]]; ED.i = ED.i === i ? j : ED.i === j ? i : ED.i; dirty(); return render(); }
    if(d.cdlook){ const c = s.cards[ED.i]; c.look = d.cdlook; if(c.look === 'b' && !c.tone) c.tone = 'navy'; if(c.look === 'c' && !c.ic) c.ic = 'learn'; dirty(); return render(); }
    if(d.cdtone){ s.cards[ED.i].tone = d.cdtone; dirty(); return render(); }
    if(d.cdadd != null){ ev.preventDefault(); s.cards.push({look: 'a', k: '', t: 'New card', x: ''}); ED.i = s.cards.length - 1; dirty(); return render(); }
    if(d.cddel != null){ s.cards.splice(ED.i, 1); ED.i = Math.max(0, ED.i - 1); dirty(); return render(); }
    if(d.cdqadd != null){ s.qs.push({q: '', a: ''}); dirty(); return render(); }
    if(d.cdqdel != null){ s.qs.splice(+d.cdqdel, 1); dirty(); return render(); }
    if(d.cdsave != null){ t.disabled = true; try{ await hub.api('cards', {method: 'POST', body: JSON.stringify({action: 'save', id: ED.id, set: s})}); toast('Saved'); const id = ED.id; ED = null; D = null; await load(true); location.hash = '#set/cards/' + id; }catch(x){ t.disabled = false; toast(x.message || 'Couldn\'t save.'); } return; }
    if(d.cdreset != null){ if(!confirm('Put back LHQ’s text for this set? Your changes to it go.')) return; try{ await hub.api('cards', {method: 'POST', body: JSON.stringify({action: 'reset', id: ED.id})}); toast('LHQ’s text is back'); ED = null; D = null; await load(true); }catch(x){ toast(x.message || 'Couldn\'t.'); } }
  });
  /* not finished yet: a line on Home for staff, a banner for tutors */
  const left = () => { const m = ME(); if(!on() || !m.id || m.role === 'director' || ['parent', 'student'].includes(m.role)) return null; if(!D){ load(); return null; }
    const L = setsFor(m), done = L.filter(k => pr(k).done).length; return done < L.length ? {done, all: L.length} : null; };
  const lines = () => { const x = left(); return x && ME().role !== 'tutor' ? [{w: -1, s: {name: `Onboarding · ${x.done} of ${x.all} sets read`}, href: '#cards', ico: 'clock', col: '--am', sub: 'How LHQ works and what we expect, in your first week'}] : []; };
  const banner = () => { const x = left(); return x ? `<a class="t-banner" href="#cards"><span><b>Onboarding · ${x.done} of ${x.all} sets read</b>How LHQ works and what we expect. Read them in your first week.</span></a>` : ''; };
  window.CARDUI = {lines, banner, on, load, reset, page, famPage, moreRow, setPage, setsFor};
})();

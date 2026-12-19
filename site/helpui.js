/* Help on screen (Mockup 37d): Welcome to LHQ on first sign-in, the welcome tour (started from Home when ready), the Getting
   started card on Home, the ? beside each page title, Settings › Help, Settings › Help content (the Director edits; the
   L&S and Tuition Coordinators suggest) and Settings › Getting started (who has done what). Text lives in help.js. */
window.HELPUI = (function(){
  const H = window.HELP, CK = 'lhq_helpc', WA = '265992525250';
  const e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const ME = () => (window.HD && HD.me && HD.me()) || {}, kind = () => H.kindOf(ME()), isDir = () => ME().role === 'director';
  const sug = () => !isDir() && ((ME().perms || []).includes('lsc') || (ME().perms || []).includes('tcoord'));
  const first = n => String(n || '').trim().split(/\s+/)[0] || '';
  const KL = k => (H.KINDS.find(x => x[0] === k) || [k, k])[1];
  const t0 = () => new Date(Date.now() + ((window.LHQ_TZ_MS != null ? LHQ_TZ_MS : 2 * 3600e3))).toISOString().slice(0, 10);
  const day = at => { try{ return new Date(at).toLocaleDateString('en-GB', {day: 'numeric', month: 'short'}); }catch(x){ return ''; } };
  const TOAST = m => window.toast && toast(m);
  let S = (() => { try{ const o = JSON.parse(localStorage.getItem(CK) || 'null'); if(o && o.id === (ME().id || o.id)) return o; }catch(x){} return {c: {}, me: {}, sg: [], at: 0}; })();
  let busy = false, tourI = -1, edK = null, prog = null, progAll = false, sent = {}, lastFocus = null;
  const save = () => { try{ localStorage.setItem(CK, JSON.stringify(Object.assign({}, S, {id: ME().id}))); }catch(x){} };
  const C = () => H.content(S.c);
  const settings = () => { try{ return (typeof settingsKV === 'function' ? settingsKV() : (window.HD && HD.settings) || {}) || {}; }catch(x){ return {}; } };
  const ctx = () => { const s = settings(), t = s.trk || {}, c = window.SRA && SRA.conf ? SRA.conf() : {};
    let child = ''; try{ const k = window.FAM && FAM.kid && FAM.kid(); child = k ? first(k.name) : ''; }catch(x){}
    return {rev: c.seq && c.seq.term ? c.seq.term : Array.isArray(t.rev) && t.rev.length ? t.rev : (window.TRK && TRK.DEF), cap: t.cap || 3, secure: c.secure, arsSecure: c.arsSecure, reasons: c.reasons, excused: c.excused, child}; };
  const F = t => H.fill(t, ctx());
  const api = (body, q) => hub.api('help' + (q || ''), body ? {method: 'POST', body: JSON.stringify(body)} : {});

  async function load(force){
    if(!window.hub || !hub.session || !hub.session() || busy) return; if(!force && Date.now() - S.at < 120e3) return;
    busy = true; try{ const j = await api(); const was = JSON.stringify([S.c, S.me, S.sg]); S = Object.assign({}, j, {at: Date.now()}); save();
      if(was !== JSON.stringify([S.c, S.me, S.sg]) && window.lhqRender) lhqRender(); }catch(x){} busy = false; }
  const mine = () => S.me || {};
  const ver = () => H.version(C(), kind());
  const accepts = () => H.ACCEPT.includes(kind());
  const needs = () => { const a = mine().ack; return !a || +a.v < ver(); };
  const autoShow = () => S.at > 0 && needs() && !(mine().later && +mine().later.v >= ver());
  const homeHash = () => { const r = ME().role; return r === 'tutor' ? '#teach' : ['student', 'parent'].includes(r) ? '#me' : '#home'; };
  const onHome = () => { const h = (location.hash || '#home').replace(/^#/, ''); return ['home', 'teach', 'me', 'lsc', 'adv', ''].includes(h); };

  /* ---------- Welcome to LHQ ---------- */
  let openSys = -1, ticked = false;
  function partHTML(k, P){ const L = (P || C().part[k] || {}).items || [];
    if(L.some(x => x.s)) return `<div class="card">${L.map((x, i) => `<div class="it hw-w" style="cursor:default"><span class="hw-n on">${i + 1}</span><span class="t"><b>${e(F(x.t))}</b>${x.s ? `<small>${e(F(x.s))}</small>` : ''}</span></div>`).join('')}</div>`;
    return `<div class="card pad"><ul class="hw-l">${L.map(x => `<li>${e(F(x.t))}</li>`).join('')}</ul></div>`; }
  function sysHTML(){ return `<div class="card">${C().sys.items.map((x, i) => `<button type="button" class="it hw-w" data-hsys="${i}"><span class="hw-n">${i + 1}</span><span class="t"><b>${e(F(x.t))}</b><small>${e(F(x.s))}</small>${openSys === i && x.m ? `<span class="hw-m">${e(F(x.m))}</span>` : ''}</span><span class="chev">${openSys === i ? '–' : '+'}</span></button>`).join('')}</div>`; }
  function welcome(){ load(); const k = kind(), a = mine().ack, done = a && +a.v >= ver(), who = ME().name || '';
    const hi = /^(Mr|Mrs|Ms|Miss|Dr)\b/.test(who) ? who : first(window.PROF && PROF.myName ? PROF.myName() : who);
    return `<div class="hw"><div class="ph"><div class="tt"><p class="hw-hi">Hi ${e(hi)},</p><h1>Welcome to LHQ</h1><p>${accepts() ? (done ? `Accepted ${day(a.at)} · v${ver()}` : `v${ver()}`) : 'Shown to staff · in Help any time'}</p></div></div>
      <div class="h2"><span>The LHQ Learn and Study System</span></div>${sysHTML()}
      <div class="h2"><span>Your part</span><span class="hw-k">${e(KL(k))}</span></div>${partHTML(k)}
      ${accepts() && !done ? `<button type="button" class="hw-acc${ticked ? ' on' : ''}" data-hacc><span class="bx">${ticked ? '✓' : ''}</span><span>I understand my part</span></button>
        <button type="button" class="btn n full" data-hgo ${ticked ? '' : 'disabled'}>Continue</button><button type="button" class="btn full hw-later" data-hlater>Later</button>`
      : `<button type="button" class="btn n full" data-hgo>${done ? 'Close' : 'Got it'}</button>`}</div>`; }

  /* ---------- the tour ---------- */
  const ICO = {home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>', log: '<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9"/>', sra: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>', cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14"/><circle cx="12" cy="17.5" r=".6"/>', rep: '<path d="M4 19V5M4 19h16M8 15v-4M12 15V8M16 15v-6"/>', pay: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h4"/>', msg: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>', plan: '<path d="M4 6h16M4 12h10M4 18h7"/><circle cx="18" cy="16" r="3"/>', team: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14c2.8 0 5 2.2 5 5"/>'};
  const NAVK = [['new','New (computer sidebar)'],['home','Home (staff)'],['teach','Home (tutor)'],['me','Home (student, parent)'],['students','Students'],['docs','Documents'],['business','Business'],['reports','Reports'],['calendar','Calendar'],['tutors','Tutors'],['trk','Trackers'],['tc','Tuition'],['lsc','Learn & Study'],['tcal','Calendar (tutor)'],['tsra','SRAs (tutor)'],['trep','Report (tutor)'],['mprac','Practice'],['mcal','Calendar (family)'],['mprog','Progress or Sessions'],['mpay','Payments'],['more','More'],['settings','Settings'],['edit','Edit Home pencil'],['help','A closing card (nothing lit)']];
  const icon = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICO[k] || ICO.help}</svg>`;
  /* the menu tour (Mockup 40): lights up the real items on the bar (phone) or the sidebar (computer), then the Edit Home pencil */
  const shown = el => { if(!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
  const navEl = k => { if(k === 'help') return null;
    if(k === 'edit') return [...document.querySelectorAll('[href="#edithome"],[data-tedit="teach"],[data-hedit]')].find(shown) || null;
    return [...document.querySelectorAll(`#hnSide [data-nk="${k}"], #hnBar [data-nk="${k}"]`)].find(shown) || null; };
  const stops = () => (C().tour[kind()] || []).filter(t => t[0] === 'help' || navEl(t[0]));
  function tour(i){ const L = stops(); tourI = i; window.HWTOUR = i >= 0; let box = document.getElementById('hwTour');
    if(i < 0 || i >= L.length){ if(box) box.remove(); tourI = -1; window.HWTOUR = false; return; }
    if(!box){ box = document.createElement('div'); box.id = 'hwTour'; document.body.appendChild(box); }
    const t = L[i], last = i === L.length - 1, el = navEl(t[0]);
    const card = `<h3>${e(F(t[1]))}</h3><p>${e(F(t[2]))}</p><div class="hw-dots">${L.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('')}</div>
      <div class="hw-tr"><button type="button" class="lnk" data-htx>${i ? 'Back' : 'Skip'}</button><button type="button" class="btn n" data-htn>${last ? 'Done' : 'Next'}</button></div>`;
    if(!el){ box.className = 'hw-tour'; box.innerHTML = `<div class="hw-tc" role="dialog" aria-label="Tour"><div class="hw-ti">${icon('help')}</div>${card}</div>`; }
    else { box.className = 'hw-tour lit'; const r = el.getBoundingClientRect(), pad = 4, side = !!el.closest('#hnSide'), up = !side && r.top > innerHeight / 2;
      box.innerHTML = `<div class="hw-spot" style="left:${r.left - pad}px;top:${r.top - pad}px;width:${r.width + pad * 2}px;height:${r.height + pad * 2}px"></div><div class="hw-tc hw-tip ${side ? 'lf' : up ? 'up' : 'dn'}" role="dialog" aria-label="Tour">${card}</div>`;
      const tip = box.querySelector('.hw-tip');
      if(side){ tip.style.left = (r.right + 16) + 'px'; tip.style.top = Math.max(10, Math.min(innerHeight - 220, r.top - 12)) + 'px'; }
      else { if(up) tip.style.bottom = (innerHeight - r.top + 14) + 'px'; else tip.style.top = (r.bottom + 14) + 'px';
        const tr = tip.getBoundingClientRect(); tip.style.setProperty('--ax', Math.min(tr.width - 24, Math.max(24, r.left + r.width / 2 - tr.left)) + 'px'); } }
    box.querySelector('[data-htn]').onclick = () => { if(last){ tour(-1); did('tour'); } else tour(i + 1); };
    box.querySelector('[data-htx]').onclick = () => { if(i) tour(i - 1); else { tour(-1); did('tour'); } };
  }
  addEventListener('resize', () => { if(tourI >= 0) tour(tourI); });

  /* ---------- page tips (Mockup 40): once per main page, up to 3 numbered pointers; never during the tour or over a sheet ---------- */
  const tipsOn = () => !mine().tipsOff && !mine().dirOff;
  function tipNow(m){ const key = keyNow(); if(!m || !tipsOn() || window.HWTOUR || window.VIEWAS) return;
    if(!H.tipsFor(kind()).includes(key) || (mine().tips || {})[key]) return;
    const sh = document.getElementById('sheet'); if(sh && !sh.hidden) return; if(onHome() && m.querySelector('.hw-gs')) return;   // Getting started first
    const p = H.pageFor(C(), key, kind()); if(!p) return; const L = (p.how || []).slice(0, 3); if(!L.length) return;
    document.getElementById('hwTip') && document.getElementById('hwTip').remove();
    const box = document.createElement('div'); box.id = 'hwTip'; box.className = 'hw-tipw'; document.body.appendChild(box);
    const pins = (H.PINS[key] || []).map((sel, i) => { if(!sel || i >= L.length) return ''; const el = [...m.querySelectorAll(sel)].find(shown); if(!el) return '';
      const r = el.getBoundingClientRect(); return `<span class="hw-pin" style="left:${Math.max(4, r.left - 8)}px;top:${Math.max(4, r.top - 8)}px">${i + 1}</span>`; }).join('');
    box.innerHTML = `<div class="hw-dim"></div>${pins}<div class="hw-pt" role="dialog" aria-label="Tip"><h3>${e(F(p.t))}</h3><ol>${L.map(x => `<li>${e(F(x))}</li>`).join('')}</ol>
      <div class="hw-ptr"><small>Again any time from <b>?</b> beside the title</small><button type="button" class="btn n" data-htip>Got it</button></div></div>`;
    const close = () => { box.remove(); S.me = Object.assign({}, S.me, {tips: Object.assign({}, (S.me || {}).tips, {[key]: Date.now()})}); save(); api({action: 'tip', k: key}).catch(() => {}); };
    box.querySelector('[data-htip]').onclick = close; box.querySelector('.hw-dim').onclick = close; }

  /* a tip belongs to its page: it goes when the page changes (back button, a notification, a link) and comes back next time
     that page opens; its numbered pins go when the page scrolls, since they no longer point at anything */
  addEventListener('hashchange', () => { const b = document.getElementById('hwTip'); if(b) b.remove(); if(tourI >= 0) tour(-1); });   /* the tour ends when the page changes (16 Dec review) */
  addEventListener('scroll', () => document.querySelectorAll('#hwTip .hw-pin').forEach(x => x.remove()), {passive: true, capture: true});

  /* ---------- Getting started ---------- */
  const NOTI = () => { try{ return 'Notification' in window && Notification.permission === 'granted'; }catch(x){ return false; } };
  const INST = () => { try{ return (window.lhqInstalled && lhqInstalled()) || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; }catch(x){ return false; } };
  const logs = () => { try{ return Object.values(((store.get('lhq_logs', {e: {}}) || {}).e) || {}).filter(x => x && !x.x); }catch(x){ return []; } };
  const docs = () => { try{ return typeof saved !== 'undefined' ? saved : []; }catch(x){ return []; } };
  const byMe = d => (d.log || []).some(a => a.a === 'created' && a.by === ME().name);
  const DET = {
    welcome: () => !!mine().ack, tour: () => false, push: NOTI, install: INST,
    how: () => { try{ return localStorage.getItem('lhq_how_done') === '1'; }catch(x){ return false; } }, slog: () => { try{ return ((FAM.kid() || {}).own || []).some(T => (T.topics || []).length); }catch(x){ return false; } },
    tlog: () => logs().some(x => x.ty === 's' && x.tutor === ME().name), tmark: () => logs().some(x => x.ty === 'r' && x.tutor === ME().name),
    ssra: () => { try{ return ((FAM.kid() || {}).sras || []).some(x => x.done || x.handed); }catch(x){ return false; } },
    aquote: () => docs().some(d => d && d.type === 'quote' && byMe(d)), arcpt: () => docs().some(d => d && d.type === 'receipt' && byMe(d))
  };
  const done = k => !!(mine().gs || {})[k] || (DET[k] ? DET[k]() : false);
  function did(k){ if(sent[k] || (mine().gs || {})[k]) return; sent[k] = 1; S.me = Object.assign({}, S.me, {gs: Object.assign({}, (S.me || {}).gs, {[k]: Date.now()})}); save();
    api({action: 'gs', k}).catch(() => { sent[k] = 0; }); }
  const isTrkU = () => ME().role === 'student' && (ME().perms || []).includes('trk');
  const steps = () => isTrkU() ? ['tour', 'how', 'slog', 'push', 'install'].map(k => Object.assign({k}, H.STEP[k])) : H.stepsFor(C(), kind());   // a Study Tracker account: no LHQ sheets (Mockup 49)
  /* a computer (Mockup 55): one line at the top of Needs attention, the next step and Show all; phones keep the full card */
  let gsAll = false; const gsWide = () => innerWidth >= 1100;
  function gsCard(){ const k = kind(); if(!H.isOn(C(), k, 'steps') || (mine().gs || {}).hide) return '';
    const L = steps(); if(!L.length) return ''; const n = L.filter(x => done(x.k)).length; if(n === L.length) return '';
    /* one line on a computer; on a tutor's phone too once their first session is logged, so the day's work comes first (16 Dec review) */
    if((gsWide() || (k === 'tutor' && done('tlog'))) && !gsAll){ const nx = L.find(x => !done(x.k)), pc = Math.round(n / L.length * 100);
      return `<div class="card hw-gs hw-gsc"><div class="it"><span class="hw-ring" style="--p:${pc}%"><i>${n}/${L.length}</i></span><span class="t"><b>Getting started</b><small>Next: ${e(F(nx.t))}</small></span>${nx.go ? `<button type="button" class="btn sm${nx.k === 'tour' ? ' n' : ''}" data-hstep="${nx.k}">${{tour: 'Start', welcome: 'Read'}[nx.k] || 'Go'}</button>` : ''}<button type="button" class="lnk" data-hgsall>Show all</button></div></div>`; }
    return `<div class="card hw-gs" data-full><div class="hw-gh"><b>Getting started</b><span>${n} of ${L.length}</span></div><div class="hw-bar"><i style="width:${Math.round(n / L.length * 100)}%"></i></div>
      ${L.map(x => { const d = done(x.k), sub = {tour: 'The menu, one item at a time · about a minute', cards: 'Add, move or remove cards'}[x.k], need = x.k === 'welcome' && accepts() && !d;
        return `<div class="it${d ? ' dn' : ''}"><span class="hw-ck${d ? ' ok' : ''}">${d ? '✓' : ''}</span><span class="t"><b>${e(F(x.t))}${need ? ' <span class="hw-need">Needed</span>' : ''}</b>${sub && !d ? `<small>${e(sub)}</small>` : ''}</span>${d ? '' : x.go ? `<button type="button" class="btn sm${x.k === 'tour' ? ' n' : ''}" data-hstep="${x.k}">${{tour: 'Start', welcome: 'Read'}[x.k] || 'Go'}</button>` : ''}</div>`; }).join('')}
      <div class="it hw-gf"><span></span><button type="button" class="lnk" data-hhide>Hide</button></div></div>`; }
  function remindCard(){ if(!accepts() || !needs() || gsCard()) return '';
    return `<a class="card it hw-rem" href="#welcome" data-full><span class="hw-n on">!</span><span class="t"><b>Welcome to LHQ</b><small>${kind() === 'student' ? 'Your L&S Coordinator goes through it with you' : 'Read it and tick “I understand my part”'}</small></span></a>`; }

  /* ---------- the ? beside a page title ---------- */
  const keyNow = () => (location.hash || '#home').replace(/^#/, '').split('?')[0];
  function qBtn(m){ const key = keyNow(); if(!key || /^(welcome|new|makeups)/.test(key)) return;
    const h = m.querySelector('.ph .tt h1') || m.querySelector('h2.sec-h'); if(!h || h.querySelector('.hw-q')) return;
    const p = H.pageFor(C(), key, kind()); if(!p && !isDir() && !sug()) return;
    h.insertAdjacentHTML('beforeend', `<button type="button" class="hw-q${p ? '' : ' none'}" data-hq="${e(key)}" aria-label="Help for this page">?</button>`); }
  const askHref = t => `https://wa.me/${WA}?text=${encodeURIComponent('LHQ Hub' + (t ? ' · ' + t : '') + ': ')}`;
  function pageSheet(key, id){ const p = id ? C().pages.find(x => x.id === id) : H.pageFor(C(), key, kind());
    if(!p){ openSheet(`<div class="hx"><h3>This page</h3><button class="ib" data-close>✕</button></div><p class="sp">No help yet</p><button type="button" class="btn n full" data-hpnew="${e(key)}">${isDir() ? 'Add help for this page' : 'Suggest help for this page'}</button>`); bindAll(document.getElementById('sheet')); return; }
    openSheet(`<div class="hx"><h3>${e(F(p.t))}</h3><button class="ib" data-close>✕</button></div><p class="hw-p">${e(F(p.what))}</p>
      ${(p.how || []).length ? `<div class="cap">How to</div><ol class="hw-o">${p.how.map(x => `<li>${e(F(x))}</li>`).join('')}</ol>` : ''}
      ${p.more ? `<div class="cap">More in Help</div><p class="hw-p">${e(F(p.more))}</p>` : ''}
      <div class="hw-r2"><a class="btn" href="#set/help" data-close>Open Help</a><a class="btn" target="_blank" rel="noopener" href="${askHref(F(p.t))}">Ask LHQ</a></div>
      ${isDir() || sug() ? `<button type="button" class="btn full" style="margin-top:8px" data-hped="${e(p.id)}">${isDir() ? 'Edit' : 'Suggest a change'}</button>` : ''}`);
    bindAll(document.getElementById('sheet')); }

  /* ---------- Settings › Help ---------- */
  let q = '';
  function helpPage(){ load(); const k = kind(), Cc = C(), L = steps(), n = L.filter(x => done(x.k)).length, a = mine().ack;
    const hit = t => !q || F(t).toLowerCase().includes(q.toLowerCase());
    const FQ = H.faqFor(Cc, k).filter(x => hit(x.q) || hit(x.a)), W = Cc.words.filter(x => hit(x.w) || hit(x.d)), PG = Cc.pages.filter(x => (!x.for || !x.for.length || x.for.includes(k)) && (hit(x.t) || hit(x.what) || (x.how || []).some(hit)));
    return `<h2 class="sec-h">Help</h2><p class="sec-p">For ${e(KL(k).toLowerCase())}</p>
      <input class="in hw-srch" id="hwSrch" placeholder="Search help" value="${e(q)}" autocomplete="off">
      ${q ? '' : `<div class="card"><a class="it" href="#welcome"><span class="t"><b>Welcome to LHQ</b><small>${accepts() ? (a && +a.v >= ver() ? `Accepted ${day(a.at)} · v${ver()}` : 'Not ticked yet') : 'The LHQ Learn and Study System, and your part'}</small></span></a>
        ${(Cc.tour[k] || []).length ? `<button type="button" class="it" data-htour><span class="t"><b>Take the tour again</b><small>The menu, one item at a time</small></span><span class="chev">›</span></button>` : ''}
        ${L.length ? `<a class="it" href="${homeHash()}" data-hshow><span class="t"><b>Getting started</b><small>${n} of ${L.length} done</small></span></a>` : ''}</div>`}
      ${q || mine().dirOff ? '' : `<div class="card pad"><div class="cap">Tips</div><div class="toggle" style="border-top:0;padding-top:4px"><div class="t" style="flex:1"><b>Page tips</b><small>A short tip the first time you open a main page</small></div><button type="button" class="sw-t ${tipsOn() ? 'on' : ''}" role="switch" aria-checked="${tipsOn()}" data-htips></button></div>
        <div class="toggle"><div class="t" style="flex:1"><b>See page tips again</b><small>Each tip shows once more</small></div><button type="button" class="btn sm" data-htipsreset>Reset</button></div></div>`}
      <div class="h2"><span>Questions</span><span>${FQ.length}</span></div><div class="card">${FQ.length ? FQ.map(x => `<details class="hw-d"><summary>${e(F(x.q))}</summary><div>${e(F(x.a))}</div></details>`).join('') : '<p class="note">Nothing found.</p>'}</div>
      ${W.length ? `<div class="h2"><span>Words we use</span><span>${W.length}</span></div><div class="card">${W.map(x => `<details class="hw-d"><summary>${e(F(x.w))}</summary><div>${e(F(x.d))}</div></details>`).join('')}</div>` : ''}
      ${PG.length ? `<div class="h2"><span>Pages</span></div><div class="card">${PG.map(x => `<button type="button" class="it" data-hpg="${e(x.id)}"><span class="t"><b>${e(F(x.t))}</b></span><span class="chev">›</span></button>`).join('')}</div>` : ''}
      <a class="btn n full" target="_blank" rel="noopener" href="${askHref('Help')}">Ask LHQ</a>
      ${isDir() || sug() ? `<div class="card" style="margin-top:16px"><a class="it" href="#set/helped"><span class="t"><b>Help content</b><small>${isDir() ? 'Edit' : 'Suggest changes'}</small></span></a></div>` : ''}`; }

  /* ---------- Settings › Help content ---------- */
  const row = (t, s, attrs) => `<button type="button" class="it hw-w" ${attrs}><span class="t"><b>${e(t)}</b>${s ? `<small>${e(s)}</small>` : ''}</span><span class="chev">›</span></button>`;
  const sw = (on, attr, l) => `<div class="toggle"><div class="t"><b>${l}</b></div><button class="sw-t ${on ? 'on' : ''}" ${attr} role="switch" aria-checked="${on}" aria-label="${e(l)}"></button></div>`;
  function editPage(){ load(); if(!isDir() && !sug()) return '<p class="empty">Not available.</p>';
    if(isDir() && !prog){ prog = []; api(null, '?prog=all').then(j => { prog = j.prog || []; if(window.lhqRender) lhqRender(); }).catch(() => {}); }
    const Cc = C(), k = edK || 'student', P = Cc.part[k] || {items: []}, pk = (prog || []).filter(x => x.kind === k), acc = pk.filter(x => x.ack && +x.ack.v >= x.v).length;
    const W = (S.sg || []).filter(x => x.st === 'wait'), Mine = sug() ? (S.sg || []) : [];
    const pages = Cc.pages.filter(x => !x.for || !x.for.length || x.for.includes(k)), faq = H.faqFor(Cc, k), steps = H.stepsFor(Cc, k), tour = Cc.tour[k] || [];
    const reset = (sec, key) => isDir() && (sec === 'sys' ? S.c.sys : (S.c[sec] || {})[key] !== undefined && !Array.isArray(S.c[sec])) ? `<button type="button" class="lnk hw-rs" data-hreset="${sec}|${key || ''}">Reset to LHQ's text</button>` : '';
    return `<h2 class="sec-h">Help content</h2><p class="sec-p">${isDir() ? `${H.KINDS.length} accounts · ${Cc.pages.length} pages · ${Cc.faq.length} questions` : 'You suggest; the Director approves'}</p>
      ${isDir() && W.length ? `<div class="h2"><span>Suggested</span><span>${W.length}</span></div>${W.map(sgCard).join('')}` : ''}
      ${Mine.length ? `<div class="h2"><span>Your suggestions</span></div><div class="card">${Mine.slice(0, 12).map(x => `<div class="it" style="cursor:default"><span class="t"><b>${e(x.label || x.sec)}</b><small>${day(x.at)} · ${x.st === 'wait' ? 'waiting' : x.st === 'ok' ? 'approved' : 'declined' + (x.dec && x.dec.note ? ': ' + e(x.dec.note) : '')}</small></span></div>`).join('')}</div>` : ''}
      <label class="f"><span>Account</span><select class="in" data-hk>${H.KINDS.map(([v, l]) => `<option value="${v}"${v === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      <div class="h2"><span>Your part · ${e(KL(k).toLowerCase())}</span><button type="button" class="btn sm" data-hpart="new">+ Add</button></div>
      <div class="card">${(P.items || []).map((x, i) => row(F(x.t), x.s ? F(x.s) : '', `data-hpart="${i}"`)).join('') || '<p class="note">No lines.</p>'}
        <div class="it hw-meta" style="cursor:default"><span class="t"><small>v${H.version(Cc, k)}${H.ACCEPT.includes(k) ? (prog && pk.length ? ` · ticked by ${acc} of ${pk.length}` : '') : ' · shown, not ticked'}</small></span>${reset('part', k)}</div></div>
      <div class="h2"><span>The LHQ Learn and Study System</span><span>same for everyone</span></div>
      <div class="card">${Cc.sys.items.map((x, i) => row(F(x.t), F(x.s), `data-hsysed="${i}"`)).join('')}<div class="it hw-meta" style="cursor:default"><span class="t"><small>Changes reach every account</small></span>${reset('sys')}${isDir() ? '<button type="button" class="btn sm" data-hsysed="new">+ Add</button>' : ''}</div></div>
      <div class="h2"><span>Welcome tour</span><button type="button" class="btn sm" data-htc="new">+ Add</button></div>
      <div class="card pad">${sw(H.isOn(Cc, k, 'tour'), `data-hon="tour"`, 'Shown to ' + KL(k).toLowerCase())}</div>
      <div class="card">${tour.map((x, i) => row(F(x[1]), F(x[2]), `data-htc="${i}"`)).join('') || '<p class="note">No cards.</p>'}<div class="it hw-meta" style="cursor:default"><span class="t"></span>${reset('tour', k)}</div></div>
      <div class="h2"><span>Getting started</span><button type="button" class="btn sm" data-hgs="new">+ Add</button></div>
      <div class="card pad">${sw(H.isOn(Cc, k, 'steps'), `data-hon="steps"`, 'Shown to ' + KL(k).toLowerCase())}</div>
      <div class="card">${steps.map(x => row(F(x.t), H.SETUP.includes(x.k) ? 'Setup · Go opens it' : x.see ? 'Ticks when they open it' : 'Ticks when it first happens', `data-hgs="${x.k}"`)).join('')}<div class="it hw-meta" style="cursor:default"><span class="t"></span>${reset('steps', k)}</div></div>
      <div class="h2"><span>Page help</span><button type="button" class="btn sm" data-hped="new">+ Add</button></div>
      <div class="card">${pages.map(x => row(F(x.t), '#' + x.key + (x.for && x.for.length ? ' · ' + x.for.map(KL).join(', ') : ' · everyone'), `data-hped="${e(x.id)}"`)).join('') || '<p class="note">None.</p>'}</div>
      <div class="h2"><span>Questions</span><button type="button" class="btn sm" data-hfq="new">+ Add</button></div>
      <div class="card">${faq.map(x => row(F(x.q), x.for && x.for.length ? x.for.map(KL).join(', ') : 'everyone', `data-hfq="${e(x.id)}"`)).join('') || '<p class="note">None.</p>'}</div>
      <div class="h2"><span>Words we use</span><button type="button" class="btn sm" data-hwd="new">+ Add</button></div>
      <div class="card">${Cc.words.map(x => row(F(x.w), F(x.d), `data-hwd="${e(x.id)}"`)).join('')}</div>`; }
  function sgCard(x){ const show = v => { if(v == null) return '(removed)'; if(typeof v === 'string') return F(v); if(Array.isArray(v)) return v.map(y => Array.isArray(y) ? y.slice(1).join(': ') : typeof y === 'object' ? [y.t, y.s].filter(Boolean).join(': ') : y).join(' · ');
      if(v.items) return v.items.map(y => [y.t, y.s].filter(Boolean).join(': ')).join(' · '); return [v.t, v.q, v.w, v.what, v.a, v.d, (v.how || []).join(' · ')].filter(Boolean).map(F).join(' · '); };
    return `<div class="card pad hw-sg"><b>${e(x.label || x.sec)}</b><p class="note" style="margin:2px 0 8px">From ${e(x.by)} · ${day(x.at)}${x.why ? ' · ' + e(x.why) : ''}</p>
      <p class="hw-was">${e(show(x.was))}</p><p class="hw-now">${e(x.del ? '(remove it)' : show(x.val))}</p>
      <div class="hw-r3"><button type="button" class="btn sm" data-hsgno="${x.id}">Decline</button>${x.sec === 'part' ? `<button type="button" class="btn sm" data-hsgok="${x.id}|v">Approve · new version</button>` : ''}<button type="button" class="btn n sm" data-hsgok="${x.id}">Approve</button></div></div>`; }

  /* the editor sheet: one form for every kind of item; the Director saves, a coordinator suggests (with why) */
  const FILLS = () => `<div class="cap">Fill-ins · tap to add</div><div class="chips hw-fills">${H.FILLS.map(f => `<button type="button" class="chip" data-hfill="${f}">${f}</button>`).join('')}</div>`;
  const foot = (canDel, extra) => `${sug() ? '<label class="f"><span>Why</span><input class="in" id="hwWhy" placeholder="Optional"></label>' : ''}${extra || ''}
    <div class="hw-r2">${canDel ? `<button type="button" class="btn" data-hdel>${sug() ? 'Suggest removing' : 'Remove'}</button>` : '<span></span>'}<button type="button" class="btn n" data-hsave>${sug() ? 'Suggest' : 'Save'}</button></div>`;
  const kChips = (on, id) => `<div class="chips" id="${id}">${H.KINDS.map(([v, l]) => `<button type="button" class="chip${on.includes(v) ? ' on' : ''}" data-hkc="${v}">${l}</button>`).join('')}</div>`;
  const val = id => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
  const chipsOn = id => [...document.querySelectorAll('#' + id + ' .chip.on')].map(b => b.dataset.hkc);
  async function send(body, label){ try{ if(sug()){ await api(Object.assign({action: 'suggest', why: val('hwWhy'), label}, body)); TOAST('Suggested · the Director decides'); }
      else { await api(Object.assign({action: 'save'}, body)); TOAST('Saved'); } closeSheet(); await load(true); if(window.lhqRender) lhqRender(); }catch(x){ TOAST(x.message); } }
  function sheet(html, onSave, onDel){ openSheet(html); const sh = document.getElementById('sheet');
    sh.querySelectorAll('textarea,input').forEach(el => el.addEventListener('focus', () => { lastFocus = el; }));
    sh.querySelectorAll('[data-hfill]').forEach(b => b.onclick = () => { const el = lastFocus || sh.querySelector('textarea'); if(!el) return; const p = el.selectionStart == null ? el.value.length : el.selectionStart; el.value = el.value.slice(0, p) + b.dataset.hfill + el.value.slice(el.selectionEnd == null ? p : el.selectionEnd); el.focus(); });
    sh.querySelectorAll('[data-hkc]').forEach(b => b.onclick = () => b.classList.toggle('on'));
    sh.querySelectorAll('[data-hm]').forEach(b => b.onclick = () => sh.querySelectorAll('[data-hm]').forEach(x => x.classList.toggle('on', x === b)));
    const s = sh.querySelector('[data-hsave]'); if(s) s.onclick = onSave; const d = sh.querySelector('[data-hdel]'); if(d) d.onclick = onDel; }
  const verPick = (k) => `<div class="cap">This change is</div><button type="button" class="hw-opt on" data-hm="fix"><b>A small fix</b><small>Spelling or wording. Nobody ticks again.</small></button>
    <button type="button" class="hw-opt" data-hm="new"><b>A new version (v${H.version(C(), k) + 1})</b><small>${k === 'sys' ? 'Everyone sees it again; students and parents tick it again.' : H.ACCEPT.includes(k) ? 'Every ' + KL(k).toLowerCase().replace(/s$/, '') + ' ticks it again.' : 'Shown again to ' + KL(k).toLowerCase() + '.'}</small></button>`;
  const isNew = () => !!document.querySelector('#sheet [data-hm="new"].on');

  function partSheet(k, i){ const P = JSON.parse(JSON.stringify(C().part[k] || {items: []})), L = P.items || [], steps = L.some(x => x.s) || (!L.length && k === 'tutor'), x = i === 'new' ? {t: '', s: ''} : L[+i];
    sheet(`<div class="hx"><h3>${i === 'new' ? 'Add a line' : 'Edit line'}</h3><button class="ib" data-close>✕</button></div><p class="sp">Your part · ${e(KL(k).toLowerCase())}</p>
      <label class="f"><span>${steps ? 'Step' : 'Line'}</span><textarea class="in" id="hwT" rows="2">${e(x.t)}</textarea></label>${steps ? `<label class="f"><span>What it means</span><textarea class="in" id="hwS" rows="4">${e(x.s || '')}</textarea></label>` : ''}
      ${i === 'new' ? '' : `<div class="hw-r2" style="margin-bottom:10px"><button type="button" class="btn sm" data-hmv="-1">Move up</button><button type="button" class="btn sm" data-hmv="1">Move down</button></div>`}
      ${FILLS()}${verPick(k)}${foot(i !== 'new')}`,
      () => { const t = val('hwT'); if(!t) return TOAST('Write the line'); const it = steps ? {t, s: val('hwS')} : {t}; if(i === 'new') L.push(it); else L[+i] = it; send({sec: 'part', key: k, val: {items: L}, ver: isNew()}, 'Your part · ' + KL(k)); },
      () => { L.splice(+i, 1); send({sec: 'part', key: k, val: {items: L}, ver: isNew()}, 'Your part · ' + KL(k) + ' · remove a line'); });
    document.querySelectorAll('#sheet [data-hmv]').forEach(b => b.onclick = () => { const j = +i + +b.dataset.hmv; if(j < 0 || j >= L.length) return; [L[+i], L[j]] = [L[j], L[+i]]; send({sec: 'part', key: k, val: {items: L}}, 'Your part · ' + KL(k) + ' · order'); }); }
  function sysSheet(i){ const Sy = JSON.parse(JSON.stringify(C().sys)), x = i === 'new' ? {t: '', s: '', m: ''} : Sy.items[+i];
    sheet(`<div class="hx"><h3>The LHQ Learn and Study System</h3><button class="ib" data-close>✕</button></div><p class="sp">Same for every account</p>
      <label class="f"><span>Step</span><input class="in" id="hwT" value="${e(x.t)}"></label><label class="f"><span>In one line</span><textarea class="in" id="hwS" rows="3">${e(x.s)}</textarea></label><label class="f"><span>When opened</span><textarea class="in" id="hwM" rows="6">${e(x.m || '')}</textarea></label>
      ${i === 'new' ? '' : `<div class="hw-r2" style="margin-bottom:10px"><button type="button" class="btn sm" data-hmv="-1">Move up</button><button type="button" class="btn sm" data-hmv="1">Move down</button></div>`}
      <div class="cap">Readers see</div><p class="hw-p hw-prev" id="hwPrev"></p>${FILLS()}${verPick('sys')}${foot(i !== 'new')}`,
      () => { const it = {t: val('hwT'), s: val('hwS'), m: val('hwM')}; if(!it.t || !it.s) return TOAST('Write the step'); if(i === 'new') Sy.items.push(it); else Sy.items[+i] = it; send({sec: 'sys', val: Sy, ver: isNew()}, 'The LHQ Learn and Study System · ' + it.t); },
      () => { Sy.items.splice(+i, 1); send({sec: 'sys', val: Sy, ver: isNew()}, 'The LHQ Learn and Study System · remove ' + x.t); });
    const pv = () => { const p = document.getElementById('hwPrev'); if(p) p.textContent = F(val('hwS')); }; ['hwS'].forEach(id => document.getElementById(id).addEventListener('input', pv)); pv();
    document.querySelectorAll('#sheet [data-hmv]').forEach(b => b.onclick = () => { const j = +i + +b.dataset.hmv; if(j < 0 || j >= Sy.items.length) return; [Sy.items[+i], Sy.items[j]] = [Sy.items[j], Sy.items[+i]]; send({sec: 'sys', val: Sy}, 'The LHQ Learn and Study System · order'); }); }
  function tourSheet(k, i){ const L = JSON.parse(JSON.stringify(C().tour[k] || [])), x = i === 'new' ? ['help', '', ''] : L[+i];
    sheet(`<div class="hx"><h3>Tour card</h3><button class="ib" data-close>✕</button></div><p class="sp">${e(KL(k))}</p>
      <label class="f"><span>Menu item it lights up</span><select class="in" id="hwI">${NAVK.map(([c, l]) => `<option value="${c}"${c === x[0] ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="f"><span>Title</span><input class="in" id="hwT" value="${e(x[1])}"></label><label class="f"><span>Text</span><textarea class="in" id="hwS" rows="3">${e(x[2])}</textarea></label>
      ${i === 'new' ? '' : `<div class="hw-r2" style="margin-bottom:10px"><button type="button" class="btn sm" data-hmv="-1">Move up</button><button type="button" class="btn sm" data-hmv="1">Move down</button></div>`}${FILLS()}${foot(i !== 'new')}`,
      () => { const it = [val('hwI'), val('hwT'), val('hwS')]; if(!it[1]) return TOAST('Give it a title'); if(i === 'new') L.push(it); else L[+i] = it; send({sec: 'tour', key: k, val: L}, 'Tour · ' + KL(k)); },
      () => { L.splice(+i, 1); send({sec: 'tour', key: k, val: L}, 'Tour · ' + KL(k) + ' · remove a card'); });
    document.querySelectorAll('#sheet [data-hmv]').forEach(b => b.onclick = () => { const j = +i + +b.dataset.hmv; if(j < 0 || j >= L.length) return; [L[+i], L[j]] = [L[j], L[+i]]; send({sec: 'tour', key: k, val: L}, 'Tour · ' + KL(k) + ' · order'); }); }
  function stepSheet(k, sk){ const L = (C().steps[k] || []).slice(), have = new Set(L), Cc = C();
    if(sk === 'new'){ const opts = Object.keys(H.STEP).filter(x => !have.has(x)); if(!opts.length) return TOAST('Every step is in');
      sheet(`<div class="hx"><h3>Add a step</h3><button class="ib" data-close>✕</button></div><p class="sp">Getting started · ${e(KL(k))}</p><label class="f"><span>Step</span><select class="in" id="hwK">${opts.map(x => `<option value="${x}">${e(F(((Cc.stepT || {})[x]) || H.STEP[x].t))}</option>`).join('')}</select></label>${foot(false)}`,
        () => { L.push(val('hwK')); send({sec: 'steps', key: k, val: L}, 'Getting started · ' + KL(k)); }); return; }
    const i = L.indexOf(sk), t = ((Cc.stepT || {})[sk]) || H.STEP[sk].t;
    sheet(`<div class="hx"><h3>Getting started step</h3><button class="ib" data-close>✕</button></div><p class="sp">${H.SETUP.includes(sk) ? 'Setup · Go opens it' : H.STEP[sk].see ? 'Ticks when they open the page' : 'Ticks the first time it happens'}</p>
      <label class="f"><span>Wording · every account</span><input class="in" id="hwT" value="${e(t)}"></label>
      <div class="hw-r2" style="margin-bottom:10px"><button type="button" class="btn sm" data-hmv="-1">Move up</button><button type="button" class="btn sm" data-hmv="1">Move down</button></div>${foot(true)}`,
      () => { const v = val('hwT'); if(!v) return TOAST('Write the step'); send({sec: 'stepT', key: sk, val: v === H.STEP[sk].t ? null : v}, 'Getting started · ' + v); },
      () => { L.splice(i, 1); send({sec: 'steps', key: k, val: L}, 'Getting started · ' + KL(k) + ' · remove ' + t); });
    document.querySelectorAll('#sheet [data-hmv]').forEach(b => b.onclick = () => { const j = i + +b.dataset.hmv; if(j < 0 || j >= L.length) return; [L[i], L[j]] = [L[j], L[i]]; send({sec: 'steps', key: k, val: L}, 'Getting started · ' + KL(k) + ' · order'); }); }
  function pageEd(id, key){ const Cc = C(), x = id === 'new' ? {key: key || '', for: [edK || kind()], t: '', what: '', how: [], more: ''} : Cc.pages.find(p => p.id === id); if(!x) return;
    sheet(`<div class="hx"><h3>Page help</h3><button class="ib" data-close>✕</button></div><p class="sp">The ? beside the page title</p>
      <label class="f"><span>Page address</span><input class="in" id="hwKey" value="${e(x.key)}" placeholder="e.g. teach/sra"></label>
      <div class="cap">Shown to · none ticked: everyone</div>${kChips(x.for || [], 'hwFor')}
      <label class="f"><span>Title</span><input class="in" id="hwT" value="${e(x.t)}"></label><label class="f"><span>What it is</span><textarea class="in" id="hwW" rows="4">${e(x.what)}</textarea></label>
      <div class="cap">Readers see</div><p class="hw-p hw-prev" id="hwPrev"></p>
      <label class="f"><span>How to · one step a line</span><textarea class="in" id="hwH" rows="6">${e((x.how || []).join('\n'))}</textarea></label>
      <label class="f"><span>More in Help</span><input class="in" id="hwM" value="${e(x.more || '')}"></label>${FILLS()}${foot(id !== 'new')}`,
      () => { const k2 = val('hwKey').replace(/^#/, ''); if(!k2 || !val('hwT')) return TOAST('Add the page and a title'); const fr = chipsOn('hwFor');
        const v = {key: k2, for: fr, t: val('hwT'), what: val('hwW'), how: val('hwH').split('\n').map(s => s.trim()).filter(Boolean), more: val('hwM')}; send({sec: 'pages', key: id === 'new' ? k2 + ':' + (fr.join('.') || 'all') + ':' + Date.now().toString(36) : id, val: v}, 'Page help · ' + v.t); },
      () => send({sec: 'pages', key: id, val: null, del: true}, 'Page help · remove ' + x.t));
    const pv = () => { const p = document.getElementById('hwPrev'); if(p) p.textContent = F(val('hwW')); }; document.getElementById('hwW').addEventListener('input', pv); pv(); }
  function faqEd(id){ const x = id === 'new' ? {q: '', a: '', for: [edK || kind()]} : C().faq.find(p => p.id === id); if(!x) return;
    sheet(`<div class="hx"><h3>${id === 'new' ? 'Add a question' : 'Edit question'}</h3><button class="ib" data-close>✕</button></div>
      <label class="f"><span>Question</span><input class="in" id="hwT" value="${e(x.q)}"></label><label class="f"><span>Answer</span><textarea class="in" id="hwS" rows="5">${e(x.a)}</textarea></label>
      <div class="cap">Shown to · none ticked: everyone</div>${kChips(x.for || [], 'hwFor')}${FILLS()}${foot(id !== 'new')}`,
      () => { const v = {q: val('hwT'), a: val('hwS'), for: chipsOn('hwFor')}; if(!v.q || !v.a) return TOAST('Write the question and the answer'); send({sec: 'faq', key: id === 'new' ? 'q' + Date.now().toString(36) : id, val: v}, 'Question · ' + v.q); },
      () => send({sec: 'faq', key: id, val: null, del: true}, 'Question · remove ' + x.q)); }
  function wordEd(id){ const x = id === 'new' ? {w: '', d: ''} : C().words.find(p => p.id === id); if(!x) return;
    sheet(`<div class="hx"><h3>Words we use</h3><button class="ib" data-close>✕</button></div>
      <label class="f"><span>Word</span><input class="in" id="hwT" value="${e(x.w)}"></label><label class="f"><span>What it means</span><textarea class="in" id="hwS" rows="4">${e(x.d)}</textarea></label>${FILLS()}${foot(id !== 'new')}`,
      () => { const v = {w: val('hwT'), d: val('hwS')}; if(!v.w || !v.d) return TOAST('Write the word and its meaning'); send({sec: 'words', key: id === 'new' ? 'w' + Date.now().toString(36) : id, val: v}, 'Word · ' + v.w); },
      () => send({sec: 'words', key: id, val: null, del: true}, 'Word · remove ' + x.w)); }

  /* ---------- Settings › Getting started: who has done what ---------- */
  function progPage(){ load(); if(!prog || prog.all !== progAll){ prog = []; prog.all = progAll; api(null, '?prog=' + (progAll ? 'all' : '1')).then(j => { prog = j.prog || []; prog.all = progAll; if(window.lhqRender) lhqRender(); }).catch(() => {}); }
    const L = prog || [], dn = L.filter(x => x.done >= x.steps).length, notIn = L.filter(x => !x.seen).length;
    return `<h2 class="sec-h">Getting started</h2><p class="sec-p">${progAll ? 'Everyone' : 'Added in the last 30 days'}</p>
      <div class="seg"><button type="button" class="${progAll ? '' : 'on'}" data-hpa="0">Last 30 days</button><button type="button" class="${progAll ? 'on' : ''}" data-hpa="1">Everyone</button></div>
      <div class="hw-tm"><div><small>People</small><b>${L.length}</b></div><div><small>Done</small><b>${dn}</b></div><div><small>Going</small><b>${L.length - dn - notIn}</b></div><div><small>Not signed in</small><b>${notIn}</b></div></div>
      <div class="card">${L.length ? L.map(x => { const ok = x.done >= x.steps, acc = x.ack && +x.ack.v >= x.v;
        return `<a class="it" href="#person/${e(x.id)}"><span class="t"><b>${e(x.name)}</b><small>${e(KL(x.kind).replace(/s$/, ''))} · ${x.added ? 'added ' + day(x.added) : ''}${x.seen ? '' : ' · not signed in'} · Welcome ${acc ? (x.acc ? 'ticked ' : 'seen ') + day(x.ack.at) : 'not yet'}</small></span><span class="hw-pill ${ok ? 'ok' : x.done ? 'go' : 'no'}">${ok ? '✓ ' : ''}${x.done}/${x.steps}</span></a>`; }).join('') : '<p class="note">Nobody here.</p>'}</div>`; }

  /* ---------- binding ---------- */
  function bindAll(root){ root = root || document;
    root.querySelectorAll('[data-hsys]').forEach(b => b.onclick = () => { const n = +b.dataset.hsys; openSys = openSys === n ? -1 : n; window.lhqRender && lhqRender(); });
    root.querySelectorAll('[data-hacc]').forEach(b => b.onclick = () => { ticked = !ticked; window.lhqRender && lhqRender(); });
    root.querySelectorAll('[data-hgo]').forEach(b => b.onclick = async () => { const a = mine().ack;
      if(!(a && +a.v >= ver())){ if(accepts() && !ticked) return; try{ const j = await api({action: 'ack'}); S.me = Object.assign({}, S.me, {ack: j.ack, gs: Object.assign({}, (S.me || {}).gs, {welcome: Date.now()})}); save(); }catch(x){ return TOAST(x.message); } }
      try{ sessionStorage.setItem('lhq_hw_seen', '1'); }catch(x){} location.hash = homeHash(); });
    root.querySelectorAll('[data-hlater]').forEach(b => b.onclick = async () => { try{ sessionStorage.setItem('lhq_hw_seen', '1'); }catch(x){} S.me = Object.assign({}, S.me, {later: {v: ver(), at: Date.now()}}); save(); api({action: 'later'}).catch(() => {}); location.hash = homeHash(); });
    root.querySelectorAll('[data-htour]').forEach(b => b.onclick = ev => { ev.preventDefault(); if(document.getElementById('sheet') && !document.getElementById('sheet').hidden) closeSheet(); if(!onHome()) location.hash = homeHash(); setTimeout(() => tour(0), 60); });
    root.querySelectorAll('[data-hhide]').forEach(b => b.onclick = () => { did('hide'); window.lhqRender && lhqRender(); });
    root.querySelectorAll('[data-hgsall]').forEach(b => b.onclick = () => { gsAll = true; if(typeof render === 'function') render(); });
    root.querySelectorAll('[data-hstep]').forEach(b => b.onclick = () => { const s = H.STEP[b.dataset.hstep]; if(!s) return; if(s.go === 'tour'){ tour(0); return; }
      if(s.go === 'cards'){ const t = document.querySelector('[data-tedit="teach"]'); if(t){ did('cards'); t.click(); } else location.hash = '#edithome'; return; } location.hash = s.go; });
    root.querySelectorAll('[data-htips]').forEach(b => b.onclick = () => { const on = !tipsOn(); S.me = Object.assign({}, S.me, {tipsOff: !on}); save(); api({action: 'tips', on}).catch(x => TOAST(x.message)); window.lhqRender && lhqRender(); });
    root.querySelectorAll('[data-htipsreset]').forEach(b => b.onclick = () => { S.me = Object.assign({}, S.me, {tips: {}}); save(); api({action: 'tipsreset'}).catch(() => {}); TOAST('Page tips will show once more'); });
    root.querySelectorAll('[data-hq]').forEach(b => b.onclick = ev => { ev.preventDefault(); ev.stopPropagation(); pageSheet(b.dataset.hq); });
    root.querySelectorAll('[data-hpg]').forEach(b => b.onclick = () => pageSheet(null, b.dataset.hpg));
    root.querySelectorAll('[data-hpnew]').forEach(b => b.onclick = () => pageEd('new', b.dataset.hpnew));
    root.querySelectorAll('[data-hped]').forEach(b => b.onclick = () => pageEd(b.dataset.hped));
    root.querySelectorAll('[data-hfq]').forEach(b => b.onclick = () => faqEd(b.dataset.hfq));
    root.querySelectorAll('[data-hwd]').forEach(b => b.onclick = () => wordEd(b.dataset.hwd));
    root.querySelectorAll('[data-hpart]').forEach(b => b.onclick = () => partSheet(edK || 'student', b.dataset.hpart));
    root.querySelectorAll('[data-hsysed]').forEach(b => b.onclick = () => sysSheet(b.dataset.hsysed));
    root.querySelectorAll('[data-htc]').forEach(b => b.onclick = () => tourSheet(edK || 'student', b.dataset.htc));
    root.querySelectorAll('[data-hgs]').forEach(b => b.onclick = () => stepSheet(edK || 'student', b.dataset.hgs));
    root.querySelectorAll('[data-hk]').forEach(s => s.onchange = () => { edK = s.value; window.lhqRender && lhqRender(); });
    root.querySelectorAll('[data-hon]').forEach(b => b.onclick = () => { const k = edK || 'student', w = b.dataset.hon, on = Object.assign({}, C().on[k] || {}); on[w] = !H.isOn(C(), k, w); send({sec: 'on', key: k, val: on}, (w === 'tour' ? 'Tour' : 'Getting started') + ' · ' + KL(k) + (on[w] ? ' on' : ' off')); });
    root.querySelectorAll('[data-hreset]').forEach(b => b.onclick = () => { const [sec, key] = b.dataset.hreset.split('|'); if(!confirm('Put back LHQ\'s own text here?')) return; send({sec, key, val: null}, 'Reset · ' + sec); });
    root.querySelectorAll('[data-hsgok]').forEach(b => b.onclick = async () => { const [id, v] = b.dataset.hsgok.split('|'); try{ await api({action: 'decide', id, ok: true, ver: v === 'v'}); TOAST('Approved'); await load(true); }catch(x){ TOAST(x.message); } });
    root.querySelectorAll('[data-hsgno]').forEach(b => b.onclick = () => { openSheet(`<div class="hx"><h3>Decline</h3><button class="ib" data-close>✕</button></div><label class="f"><span>Why not</span><textarea class="in" id="hwNo" rows="3"></textarea></label><button type="button" class="btn n full" id="hwNoGo">Decline</button>`);
      document.getElementById('hwNoGo').onclick = async () => { try{ await api({action: 'decide', id: b.dataset.hsgno, ok: false, note: val('hwNo')}); closeSheet(); TOAST('Declined'); await load(true); }catch(x){ TOAST(x.message); } }; });
    root.querySelectorAll('[data-hpa]').forEach(b => b.onclick = () => { progAll = b.dataset.hpa === '1'; prog = null; window.lhqRender && lhqRender(); });
    const sr = root.querySelector('#hwSrch'); if(sr) sr.oninput = () => { q = sr.value; const p = sr.selectionStart; window.lhqRender && lhqRender(); const n = document.getElementById('hwSrch'); if(n){ n.focus(); try{ n.setSelectionRange(p, p); }catch(x){} } };
  }

  /* after every page: Welcome on first sign-in, the Home cards, the ?, steps that tick on a visit */
  function after(m){ load();
    if(!window.hub || !hub.session || !hub.session() || window.VIEWAS) return;
    const h = location.hash || '#home';
    let seen = false; try{ seen = sessionStorage.getItem('lhq_hw_seen') === '1'; }catch(x){}
    /* first sign-in lands on Home with Getting started open; the Learn and Study System is its second step (Mockup 40) */
    Object.entries(H.STEP).forEach(([k, s]) => { if(s.see && s.see.test(h) && steps().some(x => x.k === k)) did(k); });
    steps().forEach(x => { if(!(mine().gs || {})[x.k] && DET[x.k] && x.k !== 'welcome' && DET[x.k]()) did(x.k); });
    if(onHome() && m && !m.querySelector('.hw-gs,.hw-rem')){ const html = remindCard() + gsCard(); if(html){ const col = gsWide() && !gsAll ? m.querySelector('.h3c > div:nth-child(2)') : null, ph = m.querySelector('.ph');
      if(col) col.insertAdjacentHTML('afterbegin', html); else if(ph) ph.insertAdjacentHTML('afterend', html); else m.insertAdjacentHTML('afterbegin', html); } }
    if(m) qBtn(m);
    bindAll(m || document);
    if(m) setTimeout(() => tipNow(m), 400);
  }

  /* styles: one place for everything here */
  const css = `.hw-hi{margin:0;font-weight:800;color:var(--muted)}.hw .ph h1{margin-top:0}
.hw-n{flex:none;width:24px;height:24px;border-radius:50%;border:2px solid var(--accent);color:var(--accent);display:grid;place-items:center;font-size:11px;font-weight:800}.hw-n.on{background:var(--accent);color:var(--onaccent)}
.card .it.hw-w .t b,.card .it.hw-w .t small{white-space:normal;overflow:visible;text-decoration:none}.hw-m{display:block;margin-top:6px;font-size:13.5px;line-height:1.5;color:var(--ink)}
.hw-l{margin:6px 0;padding-left:20px;line-height:1.55}.hw-l li{margin:5px 0}
.hw-k{font-weight:600;color:var(--muted)}
.hw-acc{display:flex;align-items:center;gap:10px;width:100%;background:var(--surface);border:1.5px solid var(--line);border-radius:12px;padding:12px 14px;margin:4px 0 10px;font:inherit;font-weight:700;color:var(--ink);cursor:pointer}
.hw-acc .bx{width:22px;height:22px;border:2px solid var(--line);border-radius:6px;display:grid;place-items:center;font-size:13px;flex:none}.hw-acc.on{border-color:var(--accent)}.hw-acc.on .bx{background:var(--accent);border-color:var(--accent);color:var(--onaccent)}
.hw-later{margin-top:8px}
.hw-tour.lit{background:none;display:block;padding:0}.hw-spot{position:fixed;border-radius:14px;box-shadow:0 0 0 3px var(--gold),0 0 0 9999px rgba(8,14,24,.55);pointer-events:none;transition:all .2s ease}
.hw-tip{position:fixed;left:12px;right:12px;max-width:380px;margin:0 auto;padding:16px 18px 12px}.hw-tip h3{margin:0 0 4px}
.hw-tip::after{content:"";position:absolute;left:var(--ax,50%);width:16px;height:16px;background:var(--surface);transform:rotate(45deg);margin-left:-8px}.hw-tip.up::after{bottom:-7px}.hw-tip.dn::after{top:-7px}
.hw-tip.lf{right:auto;width:340px;margin:0}.hw-tip.lf::after{left:-7px;top:24px;margin-left:0}
.hw-tipw .hw-dim{position:fixed;inset:0;background:rgba(8,14,24,.35);z-index:88}.hw-pin{position:fixed;z-index:89;width:24px;height:24px;border-radius:50%;background:var(--gold);color:#14213d;font-weight:800;font-size:12.5px;display:grid;place-items:center;box-shadow:0 0 0 3px var(--surface);pointer-events:none}
.hw-pt{position:fixed;z-index:89;left:12px;right:12px;bottom:calc(84px + env(safe-area-inset-bottom));max-width:400px;margin:0 auto;background:var(--surface);color:var(--ink);border-radius:20px;padding:18px 18px 14px;box-shadow:0 12px 40px rgba(0,0,0,.3)}
.hw-pt h3{margin:0 0 6px;font-size:17px}.hw-pt ol{margin:0 0 12px;padding:0;list-style:none;counter-reset:n}.hw-pt li{counter-increment:n;display:flex;gap:10px;margin:8px 0;line-height:1.45;font-size:14px}
.hw-pt li::before{content:counter(n);flex:none;width:22px;height:22px;border-radius:50%;background:var(--gold);color:#14213d;font-weight:800;font-size:12px;display:grid;place-items:center}
.hw-ptr{display:flex;align-items:center;gap:8px}.hw-ptr small{flex:1;color:var(--muted);font-size:12.5px}
.hw-need{font-size:10.5px;font-weight:800;color:var(--rd,#c0392b);background:color-mix(in srgb,var(--rd,#c0392b) 12%,transparent);border-radius:6px;padding:1px 6px;margin-left:6px;vertical-align:1px}
.hw-gs ~ .f-status,.hw-gs + * .f-status{display:none}
.hw-gsc{margin:0 0 12px}.hw-gsc .it{gap:12px}.hw-ring{width:42px;height:42px;border-radius:50%;flex:none;display:grid;place-items:center;background:conic-gradient(var(--accent) 0 var(--p),var(--line2) 0)}.hw-ring i{width:33px;height:33px;border-radius:50%;background:var(--surface);display:grid;place-items:center;font-style:normal;font-weight:800;font-size:11.5px}
#main:has(.hw-gs) .f-status{display:none}   /* the status line comes after Getting started */
.hw-gs .it .t small{display:block;color:var(--muted);font-size:12px;font-weight:500}
.hw-tour{position:fixed;inset:0;background:rgba(8,14,24,.55);z-index:90;display:grid;place-items:end center;padding:16px}
@media (min-width:700px){.hw-tour{place-items:center}}
.hw-tc{background:var(--surface);color:var(--ink);border-radius:20px;padding:22px 20px 16px;width:100%;max-width:380px;box-shadow:0 12px 40px rgba(0,0,0,.3)}
.hw-tc h3{margin:12px 0 6px;font-size:18px}.hw-tc p{margin:0;color:var(--muted);line-height:1.5}
.hw-ti{width:44px;height:44px;border-radius:12px;background:var(--hover);display:grid;place-items:center;color:var(--accent)}.hw-ti svg{width:24px;height:24px}
.hw-dots{display:flex;gap:6px;margin:16px 0 12px}.hw-dots i{width:7px;height:7px;border-radius:50%;background:var(--line)}.hw-dots i.on{background:var(--accent);width:18px;border-radius:4px}
.hw-tr{display:flex;justify-content:space-between;align-items:center}
.lnk{background:none;border:0;color:var(--muted);font:inherit;font-weight:700;cursor:pointer;padding:8px 0}
.hw-gh{display:flex;justify-content:space-between;align-items:baseline;padding:12px 0 6px}.hw-gh span{color:var(--muted);font-size:12.5px;font-weight:700}
.hw-bar{height:6px;background:var(--line2);border-radius:4px;overflow:hidden;margin-bottom:4px}.hw-bar i{display:block;height:100%;background:var(--accent)}
.hw-ck{flex:none;width:22px;height:22px;border-radius:50%;border:2px solid var(--line);display:grid;place-items:center;font-size:12px}.hw-ck.ok{background:var(--accent);border-color:var(--accent);color:var(--onaccent)}
.hw-gs .it.dn .t b{color:var(--muted);text-decoration:line-through}
.hw-gf{justify-content:space-between}
.hw-rem{border-left:3px solid var(--gold);padding:12px 16px;margin-bottom:16px}
.hw-q{display:inline-grid;place-items:center;width:24px;height:24px;border-radius:50%;border:1.5px solid var(--line);background:var(--surface);color:var(--muted);font-size:13px;font-weight:800;margin-left:8px;vertical-align:middle;cursor:pointer;padding:0;line-height:1}
.hw-q.none{border-style:dashed}
.hw-p{margin:0 0 10px;line-height:1.55}.hw-o{margin:0 0 10px;padding-left:20px;line-height:1.55}.hw-o li{margin:4px 0}
.hw-r2{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px}.hw-r3{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.hw-srch{margin-bottom:14px}
.hw-d{border-top:1px solid var(--line2);padding:12px 0}.hw-d:first-child{border-top:0}.hw-d summary{font-weight:700;cursor:pointer;list-style:none;display:flex;justify-content:space-between;gap:10px}.hw-d summary::after{content:"+";color:var(--muted)}.hw-d[open] summary::after{content:"–"}.hw-d div{margin-top:6px;color:var(--muted);line-height:1.5}
.hw-meta{padding:8px 0}.hw-rs{font-size:12.5px}
.hw-opt{display:block;width:100%;text-align:left;background:var(--surface);border:1.5px solid var(--line);border-radius:12px;padding:10px 12px;margin-bottom:8px;font:inherit;color:var(--ink);cursor:pointer}.hw-opt b{display:block}.hw-opt small{color:var(--muted)}.hw-opt.on{border-color:var(--accent)}
.hw-fills{margin-bottom:10px}.hw-prev{background:var(--surface2);border-radius:10px;padding:8px 10px;font-size:13.5px}
.hw-sg{border-left:3px solid var(--gold)}.hw-was{margin:0 0 4px;font-size:13.5px;color:var(--muted);text-decoration:line-through}.hw-now{margin:0 0 10px;font-size:13.5px}
.hw-tm{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-bottom:14px}.hw-tm div{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:8px 10px}.hw-tm small{display:block;color:var(--muted);font-size:11.5px}.hw-tm b{font-size:18px}
.hw-pill{flex:none;font-size:12px;font-weight:800;border-radius:99px;padding:3px 9px;background:var(--line2);color:var(--muted)}.hw-pill.ok{background:rgba(31,122,77,.14);color:#1f7a4d}.hw-pill.go{background:rgba(244,178,35,.18);color:#8a5a00}
[data-theme=dark] .hw-pill.ok{color:#6ee7a8}[data-theme=dark] .hw-pill.go{color:#f4b223}`;
  if(typeof document !== 'undefined' && !document.getElementById('hwCss')){ const st = document.createElement('style'); st.id = 'hwCss'; st.textContent = css; document.head.appendChild(st); }

  /* the Director, on a person's page: page tips Their choice / Off, and Getting started from the start */
  async function personCard(id, box){ if(!isDir() || !box) return; let P = {};
    try{ P = (await api(null, '?person=' + encodeURIComponent(id))).person || {}; }catch(x){ return; }
    const g = Object.keys(P.gs || {}).filter(k => k !== 'hide').length;
    box.innerHTML = `<div class="card pad"><div class="cap">Help</div><div style="font-weight:700;margin:2px 0 8px">Page tips</div><div class="seg"><button type="button" class="${P.dirOff ? '' : 'on'}" data-hpt="0">Their choice</button><button type="button" class="${P.dirOff ? 'on' : ''}" data-hpt="1">Off</button></div>
      <p class="note" style="margin:8px 0 0">${P.dirOff ? 'Off: no page tips, and no switch for them.' : P.tipsOff ? 'Their choice: they have switched them off.' : 'Their choice: on.'}</p>
      <div class="toggle" style="margin-top:10px"><div class="t" style="flex:1"><b>Getting started</b><small>${g} step${g === 1 ? '' : 's'} done${(P.gs || {}).tour ? ' · tour taken' : ''}</small></div><button type="button" class="btn sm" data-hgsr>Start again</button></div></div>`;
    box.querySelectorAll('[data-hpt]').forEach(b => b.onclick = async () => { try{ await api({action: 'tipsfor', id, off: b.dataset.hpt === '1'}); personCard(id, box); }catch(x){ TOAST(x.message); } });
    box.querySelector('[data-hgsr]').onclick = async () => { if(!confirm('Clear their Getting started and tour ticks?')) return; try{ await api({action: 'gsreset', id}); TOAST('Getting started starts again'); personCard(id, box); }catch(x){ TOAST(x.message); } }; }

  return {load, after, welcome, helpPage, editPage, progPage, tour, did, pageSheet, gsCard, personCard, tipNow, state: () => S, _ctx: ctx};
})();

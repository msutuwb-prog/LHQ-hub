/* LHQ Hub navigation: the top bar, the bottom bar and the sidebar, the same on every page.
   Each page calls LHQNav.mount('home' | 'students' | 'docs' | 'business' | 'reports' | 'settings'). */
(function(){
  const KEY = 'lhq_layout';
  const P = {learn:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9.5v5l4.5-2.5z"/>', how:'<path d="M4 5.5A2 2 0 0 1 6 4h5v15H6a2 2 0 0 0-2 2z"/><path d="M20 5.5A2 2 0 0 0 18 4h-5v15h5a2 2 0 0 1 2 2z"/>', privacy:'<path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/>', ask:'<path d="M4 5h16v11H9l-5 4z"/><path d="M10 9a2 2 0 1 1 2.5 1.9c-.4.1-.5.4-.5.8M12 13.2v.1"/>', home:'<path d="M4 11l8-7 8 7v9H4z"/>', students:'<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.5 3-6 6-6s6 2.5 6 6"/><path d="M16 4.5a3.5 3.5 0 010 7M18 14c2 .8 3 3 3 6"/>',
    docs:'<path d="M8 3h8l4 4v12H8z"/><path d="M16 3v4h4"/><path d="M4 7v14h12"/>', reports:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', tsra:'<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><path d="M12 8v4l3 2"/>', trep:'<path d="M8 3h8l4 4v14H4V3z"/><path d="M8 12h8M8 16h5"/>', teach:'<path d="M3 7l9-4 9 4-9 4z"/><path d="M7 9v5c0 1.7 2.2 3 5 3s5-1.3 5-3V9"/><path d="M21 7v6"/>', business:'<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6.5 9.5v.01M17.5 14.5v.01"/>',
    settings:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>', plus:'<path d="M12 5v14M5 12h14"/>', adv:'<path d="M4 11l8-7 8 7v9H4z"/>', advplan:'<path d="M3 20h18M6 16v-5M11 16V8M16 16v-9"/>', advrep:'<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>', advcmt:'<path d="M4 5h16v11H9l-5 4z"/>', lsc:'<path d="M4 19V6l8-3 8 3v13"/><path d="M9 21v-6h6v6"/>', strk:'<path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v4h-4"/><path d="M8.5 12.5l2.5 2.5 4.5-5"/>',res:'<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5V21h16"/>',pgm:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M8 14h3M8 17h6"/>',trk:'<rect x="4" y="4" width="16" height="17" rx="2"/><path d="M4 9h16M9 4v17"/>', activity:'<path d="M3 12h4l2-6 4 12 2-6h6"/>', me:'<path d="M4 11l8-7 8 7v9H4z"/>', mprac:'<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9"/>', mcal:'<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>', mprog:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', mfocus:'<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/>', mrep:'<path d="M8 3h8l4 4v14H4V3z"/><path d="M8 12h8M8 16h5"/>', mpay:'<rect x="2" y="6" width="20" height="13" rx="2"/><circle cx="12" cy="12.5" r="2.5"/>', more:'<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>', tutors:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>', tcal:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', tc:'<path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/>'};
  Object.assign(P, {enq: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h4"/>', ptn: P.students, cnt: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>', syl: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    paid: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/>', school: '<path d="M3 21h18M5 21V10l7-5 7 5v11"/><path d="M10 21v-5h4v5M12 9v2"/>', box: '<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8M12 13v8"/>'});
  const icK = k => k === 'onb' ? 'how' : k === 'trk' && who().role === 'student' ? 'strk' : window.MENUS && MENUS.PAGES[k] ? MENUS.PAGES[k][2] : k;   // the student's own Tracker uses the Study Tracker icon (15 Dec)
  /* small icons in the Hub's line style, in place of emoji (16 Dec review: the Hub never shows emoji) */
  const X = {lock:'<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', unlock:'<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>',
    eye:'<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', flame:'<path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.4 1.2-3.8 2.4-5 .2 1.6 1 2.6 2.1 3 0-3-.5-5.5.5-8z"/>',
    cake:'<path d="M4 21h16M5 21v-7h14v7"/><path d="M5 17c2.3 1.3 4.2 1.3 7 0s4.7-1.3 7 0"/><path d="M12 14v-3M12 7.5v.5"/>', edit:'<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    tool:'<path d="M14.5 5.5a4 4 0 0 0 5 5L11 19a2.1 2.1 0 0 1-3-3z"/>', pin:'<path d="M12 21s-6-5.6-6-11a6 6 0 0 1 12 0c0 5.4-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/>',
    book:'<path d="M4 5.5A2 2 0 0 1 6 4h5v15H6a2 2 0 0 0-2 2z"/><path d="M20 5.5A2 2 0 0 0 18 4h-5v15h5a2 2 0 0 1 2 2z"/>', cap:'<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2.5 9 2.5 12 0v-5"/>',
    link:'<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>', users:'<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.5 3-6 6-6s6 2.5 6 6"/><path d="M16 4.5a3.5 3.5 0 010 7M18 14c2 .8 3 3 3 6"/>',
    growth:'<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>'};
  window.ICX = (n, s = 14) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;flex:none">${X[n] || X.pin}</svg>`;
  const ic = (n, s = 20, w = 1.8) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${P[n] || P.students}</svg>`;
  const ALL = [['home','Home','index.html#home'],['students','Students','index.html#students'],['docs','Documents','index.html#docs'],['business','Business','index.html#biz'],['reports','Reports','index.html#reports'],['settings','Settings','index.html#settings']];
  /* Business shows for the Director, and for an admin given spending or profit and loss */
  function bizOK(){ try{ const m = (JSON.parse(localStorage.getItem('lhq_session') || 'null') || {}).me || {}; return m.role === 'director' || (m.role === 'admin' && (m.perms || []).some(k => k === 'spend' || k === 'pl')); }catch(e){ return false; } }
  const who = () => { if(window.VIEWAS) return window.VIEWAS; let m = {}; try{ m = (JSON.parse(localStorage.getItem('lhq_session') || 'null') || {}).me || {}; }catch(e){}
    /* the Director working as a role (19 Dec): the side bar is that role's, as its holder sees it; Director is one tap away in the switcher */
    const w = m.role === 'director' && window.COVER && COVER.wearing(), r = w && COVER.RK[w]; return r ? Object.assign({}, m, {role: 'admin', perms: [r.perm]}) : m; };
  /* tutors see Teaching and Settings; staff who also teach get Teaching beside Home */
  const gate = L => L.filter(x => !window.GATEUI || GATEUI.okHref('#' + String(x[2]).split('#')[1]));
  const items = () => gate(items0());
  const items0 = () => { const m = who();
    if(m.role === 'student' && (m.perms || []).includes('trk')) return [['me','Home','index.html#me'],['trk','Tracker','index.html#me/own'],['mfocus','Focus','index.html#me/focus'],['mprog','Progress','index.html#me/progress'],['more','More','index.html#me/more']];   // a Study Tracker account: 5 places (Mockup 41)
    if(m.role === 'student'){ const C = window.SX ? SX.CHOICE : [['mcal','Calendar','index.html#me/calendar'],['mprog','Progress','index.html#me/progress']], P = window.SX ? SX.barPicks() : ['mcal','mprog'];
      return [['me','Home','index.html#me'],['mprac','Practice','index.html#me/practice']].concat(P.map(k => C.find(c => c[0] === k)).filter(Boolean), [['more','More','index.html#me/more']]); }
    if(m.role === 'parent') return [['me','Home','index.html#me'],['mprog','Progress','index.html#me/progress'],['mpay','Payments','index.html#me/payments'],['mcal','Calendar','index.html#me/calendar'],['more','More','index.html#me/more']];
    if(m.role !== 'director' && (m.perms || []).includes('advisor')) return [['adv','Home','index.html#adv'],['advplan','Plan','index.html#adv/plan'],['advrep','Reports','index.html#adv/reports'],['advcmt','Comments','index.html#adv/comments'],['settings','Settings','index.html#settings']];
    if(m.role === 'tutor') return [['teach','Home','index.html#teach'],['tcal','Calendar','index.html#teach/cal'],['tsra','SRAs','index.html#teach/sra'],['trep','Report','index.html#teach/report'],['settings','Settings','index.html#settings']];
    return [HOME].concat(chosen(), moreItems().length ? [['more','More','index.html#more']] : []); };
  /* Lean (the default) or Full: each person chooses in Settings › Appearance. */
  const lean = () => who().view !== 'full';
  /* every place a member of staff can open from the menu, in menu order */
  const HOME = ['home','Home','index.html#home'];
  /* a fixed menu per staff role (Mockup 50): MENUS decides; the Director's own menu stays as it was */
  const setts = () => { try{ return (typeof settingsKV === 'function' ? settingsKV() : null) || JSON.parse(localStorage.getItem('lhq_settings') || 'null') || {}; }catch(e){ return {}; } };
  const okPage = k => k !== 'business' || bizOK();
  const roleMenu = () => { const m = who(); return window.MENUS && m.role !== 'director' && m.role !== 'tutor' && !(m.perms || []).includes('advisor') ? MENUS.menuFor(m, setts(), okPage) : null; };
  const asItem = k => { const p = MENUS.PAGES[k]; return [k, p[0], 'index.html' + p[1]]; };
  const privOn = () => false;   // the privacy notice is shelved (19 Dec)
  const privOn0 = () => { try{ const P = (JSON.parse(localStorage.getItem('lhq_settings') || '{}') || {}).privacy; return !(P && P.on === false); }catch(e){ return true; } };
  const HOWASK0 = [['how','How LHQ works','index.html#how'], ['ask','Who to ask','index.html#ask']];   // D4: every staff account
  const howask = () => (window.LEARN && LEARN.on() ? [['learn','Learning','index.html#learn']] : []).concat(window.CARDUI && CARDUI.on() ? [['onb','Onboarding','index.html#cards']] : []).concat(HOWASK0, privOn() ? [['privacy','Privacy','privacy.html']] : []);   // Learning (Mockup 61) when switched on   // + the privacy notice when on (15 Dec)
  const pool = () => { const R = roleMenu(); if(R) return (R.teach ? [['teach','Teaching','index.html#teach']] : []).concat(R.bar.map(asItem), R.more.map(asItem), howask(), [['settings','Settings','index.html#settings']]);
    return pool0(); };
  const pool0 = () => { const m = who(), L = [];
    if(m.tutor) L.push(['teach','Teaching','index.html#teach']);
    L.push(['students','Students','index.html#students'], ['docs','Documents','index.html#docs']);
    if(bizOK()) L.push(['business','Business','index.html#biz']);
    L.push(['reports','Reports','index.html#reports'], ['calendar','Calendar','index.html#calendar'], ['tutors','Tutors','index.html#tutors']);
    if(m.role === 'director') L.push(['activity','History','index.html#activity']);
    if(m.role === 'director') L.push(['team','Team','index.html#team']);
    if(m.role === 'director' || (m.perms || []).includes('acct')) L.push(['adv','Advisor','index.html#adv']);
    if(m.role === 'director' || (m.perms || []).includes('lsc')) L.push(['lsc','Learn & Study','index.html#lsc']);
    if(m.role === 'director' || (m.perms || []).includes('quotes')) L.push(['pgm','Programmes','index.html#pgm'], ['res','Resource requests','index.html#res']);
    if(m.role === 'director' || m.role === 'bdo' || (m.perms || []).includes('bdo')) L.push(['strk','Study Tracker','index.html#strk']);
    if(m.role === 'director' || (m.perms || []).some(k => ['lsc','tutors','students','tcoord'].includes(k))) L.push(['trk','Trackers','index.html#trk']);
    if(m.role === 'director' || (m.perms || []).includes('tcoord')) L.push(['tc','Tuition','index.html#tc']);
    L.push(...howask(), ['settings','Settings','index.html#settings']); return L; };
  const DEF = () => (who().perms || []).includes('lsc') && who().role !== 'director' ? ['trk', 'students', 'calendar'] : (who().perms || []).includes('tcoord') && who().role !== 'director' ? ['tc', 'students', 'calendar'] : ['students', 'docs', bizOK() ? 'business' : 'reports'];
  /* the 3 places after Home in the bar and sidebar */
  /* fixed per role (Batch A3, decided 9 Dec): everyone in a role sees the same menu, so the tour, help and training match */
  const chosenKeys = () => { const R = roleMenu(); if(R) return (R.teach ? ['teach'] : []).concat(R.bar).slice(0, 3); const P = pool().map(x => x[0]); return DEF().filter(k => P.includes(k)).slice(0, 3); };
  const chosen = () => { const P = pool(); return chosenKeys().map(k => P.find(x => x[0] === k)); };
  /* the rest, under More */
  const moreItems = () => { const c = chosenKeys(); return pool().filter(x => !c.includes(x[0])); };
  /* the sidebar has room: in Full it lists every place, in Lean the same as the bar */
  const sideItems = () => { const m = who(); if(['tutor','student','parent'].includes(m.role) || (m.role !== 'director' && (m.perms || []).includes('advisor'))) return items(); return lean() ? items() : [HOME].concat(chosen(), moreItems()); };
  /* the bar on a phone, the sidebar on a computer: set by the screen, not chosen (Batch A3) */
  function layout(){ return 'bottom'; }
  function setLayout(v){ try{ localStorage.setItem(KEY, v); }catch(e){} apply(); }
  function apply(){ document.body.classList.toggle('hn-L-side', layout() === 'side'); document.body.classList.toggle('hn-L-bottom', layout() !== 'side'); }
  let current = '';
  /* the Director working as a role (19 Dec): Home is that role's Home, not listed twice */
  const wornHome = () => { const w = window.COVER && COVER.wearing && who().role === 'admin' && COVER.wearing(); return w && COVER.RK[w] ? COVER.RK[w].home.slice(1) : ''; };
  const wfix = L => { const wh = wornHome(); return wh ? L.filter(x => x[0] !== wh).map(x => x[0] === 'home' ? ['home', 'Home', 'index.html#' + wh] : x) : L; };
  const onKey = L => { if(wornHome() && current === wornHome()) return 'home'; if(L.some(x => x[0] === current) || ['tutor','student','parent'].includes(who().role)) return current; return moreItems().some(x => x[0] === current) ? 'more' : current; };
  function draw(){
    { const sb = document.getElementById('hnSearch'); if(sb) sb.hidden = !who().role; }
    const logo = window.lhqTheme ? lhqTheme.logo() : 'logo.png';
    const side = document.getElementById('hnSide'), bar = document.getElementById('hnBar');
    if(side) side.innerHTML = `<a class="hn-logo" href="index.html#${{tutor:'teach', student:'me', parent:'me'}[who().role] || 'home'}"><img class="lhq-logo" src="${logo}" alt="LHQ Learning Solutions"></a>
      ${['tutor','student','parent'].includes(who().role) ? '' : `<a class="hn-new" data-nk="new" href="index.html#new">${ic('plus',18,2.4)}<span>New</span></a>`}
      ${(SL => SL.map(([k,l,h]) => `<a class="hn-i ${onKey(SL)===k?'on':''}" data-nk="${k}" href="${h}">${ic(l === 'Home' ? 'home' : icK(k),20)}<span>${l}</span></a>`).join(''))(wfix(sideItems()))}`;
    const BL = wfix(items()); if(bar) bar.innerHTML = BL.map(([k,l,h]) => `<a class="${onKey(BL)===k?'on':''}" data-nk="${k}" href="${h}">${ic(l === 'Home' ? 'home' : icK(k),22)}<span class="hn-l">${l}</span></a>`).join('');
  }
  function mount(section){
    current = section;
    if(!document.getElementById('hnTop')){
      const logo = window.lhqTheme ? lhqTheme.logo() : 'logo.png';
      document.body.insertAdjacentHTML('afterbegin', `<header class="topbar hn-top" id="hnTop"><a class="hn-logo" href="index.html#${{tutor:'teach', student:'me', parent:'me'}[who().role] || 'home'}"><img class="lhq-logo" src="${logo}" alt="LHQ Learning Solutions"></a><div class="actions"><button class="hn-bellb" id="hnSearch" type="button" aria-label="Search" title="Search (/ or Ctrl+K)" onclick="window.LHQSearch && LHQSearch.open(window.LHQSearchScope ? LHQSearchScope() : '')"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg></button><button class="hn-bellb" id="hnBell" type="button" aria-label="Notifications" title="Notifications" hidden><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg><span class="hn-bn" hidden></span></button><button class="hn-bellb" id="hnFx" type="button" hidden aria-label="Show money in dollars">MK</button><button class="theme-btn" type="button"></button></div></header><aside class="hn-side" id="hnSide"></aside>`);
      document.body.insertAdjacentHTML('beforeend', '<nav class="hn-bar" id="hnBar" aria-label="Sections"></nav>');
    }
    apply(); draw();
    if(window.lhqTheme) lhqTheme.apply(lhqTheme.get());
  }
  /* coming back to a page from the browser's back button shows it as it was left */
  /* where you came from, so a page's back link can say "‹ Home" or "‹ Documents" instead of always its parent.
     A trail of pages in this tab: going back to a page already in it cuts the trail there. */
  const TK = 'lhq_trail';
  const here = () => location.pathname.replace(/^.*\//, '').replace(/^$/, 'index.html') + location.hash;
  const norm = u => String(u || '').replace(/^index\.html#?$/, 'index.html#home').replace(/^#/, 'index.html#');
  /* going somewhere from code: a filter, tab or period on the same page replaces the address, so Back leaves the page (24 Nov) */
  /* the phone's history, numbered (24 Nov): each step remembers its place, so a back link can jump to the page you came from
     however many steps ago, and the phone's Back then carries on from there */
  const SG = (k, d) => { try{ return JSON.parse(sessionStorage.getItem(k)) ?? d; }catch(e){ return d; } }, SS = (k, v) => { try{ sessionStorage.setItem(k, JSON.stringify(v)); }catch(e){} };
  const hashOf = u => '#' + (String(u || '').split('#')[1] || 'home');
  function stamp(){ const H = SG('lhq_hist', []), st = history.state;
    let i; if(st && typeof st.hi === 'number') i = st.hi; else { i = SG('lhq_hcur', -1) + 1; H.length = i; try{ history.replaceState(Object.assign({}, st || {}, {hi: i}), ''); }catch(e){} }
    H[i] = hashOf(location.href); SS('lhq_hist', H); SS('lhq_hcur', i); }
  stamp(); window.addEventListener('hashchange', stamp); window.addEventListener('popstate', stamp);
  /* change the address without a new step (a filter, tab or period on the same page) */
  function replaceHash(h){ const i = SG('lhq_hcur', 0); try{ history.replaceState({hi: i}, '', h); }catch(e){ return location.replace(h); } const H = SG('lhq_hist', []); H[i] = hashOf(h); SS('lhq_hist', H); window.dispatchEvent(new HashChangeEvent('hashchange')); }
  /* a back link: if the page is in the steps behind, go back to it there; otherwise false (the link opens it as usual) */
  function backTo(h){ const H = SG('lhq_hist', []), i = SG('lhq_hcur', 0), t = hashOf(h); for(let j = i - 1; j >= 0; j--) if(H[j] === t){ history.go(j - i); return true; } return false; }
  window.hubGo = h => { h = String(h || ''); const cur = location.hash || '#home'; if(h === cur) return; if(pageOf(h) === pageOf(cur)) replaceHash(h); else location.hash = h; };
  /* "the same page": the same first two parts of the address; the Plan's tabs (Overview, Streams, Costs…) count as one page */
  const PLAN_TABS = new Set(['', 'streams', 'costs', 'five', 'planner', 'partners', 'schools', 'who']);
  const pageOf = u => { const a = String(u || '').replace(/^[^#]*#?/, '').split('/'); return a[0] === 'plan' && PLAN_TABS.has(a[1] || '') ? 'plan' : a.slice(0, 2).join('/'); };
  function trail(){ try{ return JSON.parse(sessionStorage.getItem(TK) || '[]'); }catch(e){ return []; } }
  function visit(label){
    const u = norm(here()); let t = trail();
    const i = t.findIndex(x => x.u === u), last = t[t.length - 1];
    /* a filter, tab or period on the same page (the same first two parts of the address) replaces its entry instead of adding one,
       so Back leaves the page rather than stepping through every filter (fixed 24 Nov) */
    if(i >= 0) t = t.slice(0, i + 1); else if(last && pageOf(last.u) === pageOf(u)) t[t.length - 1] = {u, l: label || last.l}; else t.push({u, l: label || ''});
    t[t.length - 1].l = label || t[t.length - 1].l;
    try{ sessionStorage.setItem(TK, JSON.stringify(t.slice(-30))); }catch(e){}
  }
  /* the page before this one, or the fallback when there isn't one (a link opened fresh) */
  function back(fbHref, fbLabel, skip){
    const u = norm(here()), t = trail().filter(x => x.u !== u && x.l && !(skip && skip(x.u)));
    const p = t[t.length - 1];
    return p ? {href: p.u, label: p.l} : {href: fbHref, label: fbLabel};
  }
  /* a section opened from the menu starts a fresh trail, so it shows no back link */
  document.addEventListener('click', e => { if(e.target.closest && e.target.closest('#hnSide a, #hnBar a, .hn-top .hn-logo')){ try{ sessionStorage.setItem(TK, '[]'); }catch(err){} } }, true);
  window.LHQNav = {pageOf, replaceHash, backTo, mount, refresh: () => draw(), layout, setLayout, lean, moreItems, pool, chosenKeys, DEF, section: s => { current = s; draw(); }, ic, icK, roleMenu, visit, back, trail};
})();

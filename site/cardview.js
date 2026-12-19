/* Drawing LHQ's card sets in looks A, B, C and D (Mockups 62c, 63d, 71): used in the Hub and on the public programme page.
   Cards swipe one at a time on a phone and sit side by side on a computer. Colours are the cards' own, in light and dark. */
(function(){
  const G = typeof window !== 'undefined' ? window : globalThis;
  const e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const il = s => e(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  const ic = (n, z) => G.LHQNav && LHQNav.ic ? LHQNav.ic(n, z) : '';
  const set = id => { const S = (G.CARDSETS || {}).SETS || {}, d = S[id]; if(!d) return null; const o = (G.CARDV && CARDV.over && CARDV.over[id]) || null;
    return Object.assign({id}, d, o ? {cards: o.cards, qs: o.qs, prompts: o.prompts && o.prompts.length ? o.prompts : d.prompts, story: o.story || d.story} : {}); };
  /* a set's cards, with About LHQ placed where the staff set asks for it, and cards hidden for Marathon-only tutors */
  const cardsOf = (s, o) => (s.cards || []).flatMap(c => c.look === 'set' ? ((set(c.set) || {}).cards || []).map(x => Object.assign({}, x, {from: c.set})) : [c]).filter(c => !(o && o.mara && c.hide === 'mara'));
  /* text: "- " ticks, "1. " steps, the rest paragraphs */
  function body(x, look){ const L = String(x || '').split('\n'); let h = '', mode = '', n = 0;
    const close = () => { if(mode) h += '</div>'; mode = ''; };
    L.forEach(l => { const b = /^\s*-\s+(.*)$/.exec(l), o = /^\s*\d+\.\s+(.*)$/.exec(l);
      if(b){ if(mode !== 'b'){ close(); h += '<div class="cv-l">'; mode = 'b'; } h += `<div class="cv-li"><i class="cv-tk">✓</i><span>${il(b[1])}</span></div>`; }
      else if(o){ if(mode !== 'o'){ close(); h += '<div class="cv-l cv-o">'; mode = 'o'; n = 0; } n++; h += `<div class="cv-li"><i class="cv-n n${(n - 1) % 4}">${n}</i><span>${il(o[1])}</span></div>`; }
      else { close(); if(l.trim()) h += `<p>${il(l)}</p>`; } });
    close(); return h; }
  const squig = '<svg class="cv-sq" viewBox="0 0 120 14" preserveAspectRatio="none"><path d="M2 9 C 20 1, 30 14, 50 7 S 80 1, 98 8 S 112 10, 118 5" fill="none" stroke="#f0b429" stroke-width="4" stroke-linecap="round"/></svg>';
  function org(){ const P = (G.HD && HD.people ? HD.people() : []) || [], who = perm => { const p = P.find(x => x && x.active !== false && (x.perms || []).includes(perm) && x.role !== 'director'); return p ? p.name : 'Director (covering)'; };
    const role = r => { const p = P.find(x => x && x.active !== false && x.role === r); return p ? p.name : 'Director (covering)'; };
    const d = P.find(x => x && x.role === 'director'), box = (r, n) => `<div class="cv-ob"><b>${e(r)}</b><small>${e(n)}</small></div>`;
    return `<div class="cv-org">${box('Board', 'Oversight')}<i></i>${box('Director', d ? d.name : '')}<i></i><div class="cv-og">${box('Tuition Coordinator', who('tcoord'))}${box('L&S Coordinator', who('lsc'))}${box('Content Coordinator', who('content'))}${box('Admin', role('admin'))}${box('Accountant', role('accountant'))}${box('BDO', role('bdo'))}</div><small class="cv-on">Tutors report to the Tuition Coordinator.</small></div>`; }
  function path(x){ const L = String(x || '').split('\n').map(l => l.replace(/^\s*\d+\.\s*/, '')).filter(Boolean);
    return `<div class="cv-path">${L.map((l, i) => `<div class="cv-ps${i === L.length - 1 ? ' end' : ''}"><i>${i < L.length - 1 ? i + 1 : '★'}</i><span>${il(l)}</span></div>`).join('')}</div>`; }
  function card(c, i, n){ const lk = c.look || 'a', tone = lk === 'b' ? (c.tone || 'navy') : '';
    const big = c.big && !c.quote ? (lk === 'b' && /^\d$/.test(c.big) && c.ic ? `<span class="cv-num">${e(c.big)}</span>` : `<div class="cv-big">${e(c.big)}${c.u ? `<small>${e(c.u)}</small>` : ''}${lk === 'a' ? squig : ''}</div>`) : '';
    const icon = c.ic && (lk === 'c' || lk === 'b') ? `<span class="cv-ic">${ic(c.ic, lk === 'c' ? 40 : 30)}</span>` : '';
    const inner = c.kind === 'org' ? org() : c.kind === 'path' ? path(c.x) : body(c.x, lk);
    return `<article class="cv-card cv-${lk}${tone ? ' cv-' + tone : ''}${c.quote ? ' cv-q' : ''}" data-cvi="${i}">${lk === 'a' ? '<span class="cv-blob"></span>' : ''}${c.quote ? '<span class="cv-qm">“</span>' : ''}
      ${lk === 'c' ? icon : ''}${c.k ? `<div class="cv-k">${lk === 'b' && c.ic ? icon : ''}${e(c.k)}</div>` : ''}${lk === 'a' && big ? big : ''}<h3>${e(c.t)}</h3>${lk !== 'a' && big && !/cv-num/.test(big) ? big : ''}<div class="cv-x">${inner}</div>
      ${c.more === 'story' ? '<button type="button" class="cv-more" data-cvstory>Read the full story ›</button>' : ''}${/cv-num/.test(big) ? big : ''}<span class="cv-of">${i + 1} / ${n}</span></article>`; }
  function qa(q, who){ return `<div class="cv-qa"><small>${e(who)}</small><div class="cv-bq">${il(q.q)}</div><small class="r">LHQ</small><div class="cv-ba">${body(q.a)}</div></div>`; }
  /* the whole set: cards (swipe), then its questions */
  function view(id, o){ o = o || {}; const s = set(id); if(!s) return '<p class="empty">Not there.</p>'; const L = cardsOf(s, o);
    return `${CSS}<div class="cv" data-cvset="${e(id)}"><div class="cv-row" data-cvrow>${L.map((c, i) => card(c, i, L.length)).join('')}</div>
      <div class="cv-nav"><button type="button" class="btn" data-cvgo="-1" aria-label="Back">‹ Back</button><div class="cv-dots">${L.map((c, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div><button type="button" class="btn n" data-cvgo="1">Next ›</button></div>
      ${(s.qs || []).length ? `<div class="h2 cv-qh">Questions</div><div class="cv-qs">${s.qs.map(q => qa(q, o.who || 'Parent')).join('')}</div>` : ''}</div>`; }
  /* swipe: dots follow the scroll; Back/Next move a card; tell the host which card is showing */
  if(typeof document !== 'undefined'){
    document.addEventListener('scroll', ev => { const r = ev.target; if(!r.matches || !r.matches('[data-cvrow]')) return; const w = r.firstElementChild ? r.firstElementChild.getBoundingClientRect().width + 12 : 1, i = Math.round(r.scrollLeft / w);
      r.parentElement.querySelectorAll('.cv-dots i').forEach((d, j) => d.classList.toggle('on', j === i)); if(G.CARDV && CARDV.onSeen) CARDV.onSeen(r.closest('[data-cvset]').dataset.cvset, i); }, true);
    document.addEventListener('click', ev => { const b = ev.target.closest && ev.target.closest('[data-cvgo],[data-cvstory]'); if(!b) return;
      if(b.hasAttribute('data-cvstory')){ const s = set('about'), x = `<div class="cv-story">${String(s.story || '').split(/\n\s*\n/).map(p => `<p>${e(p)}</p>`).join('')}</div>`;
        if(typeof openSheet === 'function') return openSheet(`<div class="hx"><h3>Our story</h3><button class="ib" data-close>✕</button></div>${x}`);
        const d = document.createElement('div'); d.className = 'cv-modal'; d.innerHTML = `<div>${x}<button type="button" class="btn n" onclick="this.closest('.cv-modal').remove()">Close</button></div>`; return document.body.appendChild(d); }
      const r = b.closest('.cv').querySelector('[data-cvrow]'), w = r.firstElementChild.getBoundingClientRect().width + 12; r.scrollBy({left: w * +b.dataset.cvgo, behavior: 'smooth'}); });
  }
  const CSS = `<style>.cv{margin:4px 0 14px}.cv-row{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;padding:4px 2px 8px;scrollbar-width:none}.cv-row::-webkit-scrollbar{display:none}
.cv-card{flex:0 0 calc(100% - 28px);scroll-snap-align:center;min-height:380px;box-sizing:border-box;border-radius:22px;padding:22px 20px 34px;position:relative;overflow:hidden;display:flex;flex-direction:column;gap:6px;font-size:14.5px;line-height:1.45}
@media (min-width:900px){.cv-row{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));overflow:visible}.cv-card{min-height:340px}.cv-nav{display:none!important}}
.cv-card h3{margin:2px 0 4px;font-size:23px;line-height:1.15;font-weight:900;letter-spacing:-.01em;position:relative}.cv-k{font-size:11.5px;font-weight:900;letter-spacing:.08em;text-transform:uppercase;display:flex;align-items:center;gap:8px;position:relative}
.cv-x{position:relative}.cv-x p{margin:6px 0}.cv-of{position:absolute;left:20px;bottom:12px;font-size:11px;font-weight:800;opacity:.55}
.cv-l{display:flex;flex-direction:column;gap:7px;margin:8px 0}.cv-li{display:flex;gap:10px;align-items:flex-start;border-radius:12px;padding:9px 11px;font-weight:700;font-size:14px}.cv-li i{font-style:normal;flex:none;width:22px;height:22px;border-radius:7px;display:grid;place-items:center;font-size:12px;font-weight:900}
.cv-a{background:#fff6dc;color:#14213d}.cv-a .cv-k{color:#e5603f}.cv-a h3{color:#073763}.cv-a .cv-li{background:#fff;box-shadow:0 1px 3px rgba(7,55,99,.08)}.cv-a .cv-tk{background:#1f9d74;color:#fff}.cv-a .n0{background:#e5603f;color:#fff}.cv-a .n1{background:#3b82c4;color:#fff}.cv-a .n2{background:#1f9d74;color:#fff}.cv-a .n3{background:#f0b429;color:#3b2c00}
.cv-blob{position:absolute;right:-50px;top:-50px;width:170px;height:170px;border-radius:50%;background:#f7d77a;opacity:.55}
.cv-big{font-size:86px;font-weight:900;line-height:.95;color:#073763;letter-spacing:-.04em;position:relative;margin-top:6px}.cv-big small{font-size:26px;letter-spacing:0;margin-left:6px}.cv-sq{display:block;width:150px;height:14px;margin-top:-4px}
.cv-b{background:#073763;color:#fff}.cv-b .cv-k{color:#f0b429}.cv-b h3{font-size:27px}.cv-b .cv-li{background:rgba(255,255,255,.08);border-left:3px solid #f0b429;border-radius:6px}.cv-b .cv-li i{background:#f0b429;color:#073763}.cv-b .cv-big{color:#f0b429;font-size:110px}
.cv-cream{background:#f3ead6;color:#073763}.cv-cream .cv-k{color:#9c7a2e}.cv-cream .cv-li{background:#fff;border-left-color:#f0b429}.cv-cream .cv-big{color:#073763}
.cv-gold{background:#f0b429;color:#073763}.cv-gold .cv-k{color:#073763;opacity:.75}.cv-gold .cv-li{background:rgba(255,255,255,.35);border-left-color:#073763}.cv-gold .cv-li i{background:#073763;color:#f0b429}.cv-gold .cv-big{color:#073763}
.cv-num{position:absolute;right:14px;bottom:-18px;font-size:120px;font-weight:900;opacity:.14;line-height:1}.cv-b .cv-ic{width:40px;height:40px;border-radius:11px;background:rgba(255,255,255,.14);display:grid;place-items:center}.cv-cream .cv-ic,.cv-gold .cv-ic{background:rgba(255,255,255,.6)}
.cv-q h3{font-size:21px;margin-top:auto}.cv-qm{position:absolute;right:16px;top:-14px;font-size:150px;font-weight:900;color:#f0b429;opacity:.35;line-height:1}
.cv-c{background:linear-gradient(180deg,#eef5ff,#fff 60%);color:#33405a;border:1px solid #dbe5f2}.cv-c h3{color:#073763}.cv-c .cv-ic{width:76px;height:76px;border-radius:20px;background:#fff;box-shadow:0 4px 14px rgba(7,55,99,.12);display:grid;place-items:center;color:#073763;margin:4px 0 8px;position:relative}.cv-c .cv-ic::after{content:"";position:absolute;right:-5px;bottom:-5px;width:18px;height:18px;border-radius:50%;background:#f0b429}
.cv-c .cv-li{padding:4px 0;font-weight:700}.cv-c .cv-tk{background:none;color:#1f9d74;font-size:15px}.cv-c .cv-n{background:#073763;color:#fff}.cv-c .cv-big{color:#073763;font-size:64px}
.cv-more{margin-top:auto;align-self:flex-start;background:none;border:0;padding:0;font:inherit;font-weight:900;color:#9c7a2e;cursor:pointer}
.cv-path{display:flex;flex-direction:column;gap:0;margin:6px 0}.cv-ps{display:flex;gap:12px;align-items:center;position:relative;padding:6px 0;font-weight:800}.cv-ps i{font-style:normal;width:28px;height:28px;border-radius:50%;background:#073763;color:#fff;display:grid;place-items:center;font-size:12px;flex:none;position:relative;z-index:1}.cv-ps:not(:last-child)::before{content:"";position:absolute;left:13px;top:22px;height:100%;width:2px;background:#c9d7ea}.cv-ps.end i{background:#f0b429;color:#073763}
.cv-org{display:flex;flex-direction:column;align-items:center;gap:0;margin-top:4px}.cv-org>i{width:2px;height:12px;background:#c9d7ea}.cv-ob{background:#fff;border:1px solid #dbe5f2;border-radius:10px;padding:6px 10px;text-align:center;min-width:120px}.cv-ob b{display:block;font-size:12.5px;color:#073763}.cv-ob small{font-size:11.5px;color:#5f6b7d}
.cv-og{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:8px;width:100%}.cv-og .cv-ob{min-width:0}.cv-on{margin-top:8px;color:#5f6b7d;font-size:12px}
.cv-nav{display:flex;align-items:center;gap:10px;margin-top:4px}.cv-dots{flex:1;display:flex;gap:5px;justify-content:center;flex-wrap:wrap}.cv-dots i{width:7px;height:7px;border-radius:50%;background:var(--line,#d5dbe5)}.cv-dots i.on{background:var(--accent,#073763);width:18px;border-radius:9px}
.cv-qs{display:grid;gap:10px}@media (min-width:900px){.cv-qs{grid-template-columns:repeat(auto-fill,minmax(300px,1fr))}}.cv-qa{background:#e9eef6;border-radius:18px;padding:14px;display:flex;flex-direction:column;gap:5px}.cv-qa small{font-size:11px;font-weight:800;color:#5f6b7d}.cv-qa small.r{align-self:flex-end}
.cv-bq{align-self:flex-start;background:#fff;color:#14213d;border-radius:16px 16px 16px 4px;padding:9px 13px;font-weight:700;max-width:85%}.cv-ba{align-self:flex-end;background:#073763;color:#fff;border-radius:16px 16px 4px 16px;padding:9px 13px;max-width:88%;font-size:14px}.cv-ba b{color:#f0b429}.cv-ba p{margin:2px 0}.cv-ba .cv-li{padding:2px 0;background:none;box-shadow:none;font-weight:600}.cv-ba .cv-li i{background:none;color:#f0b429;width:auto}
[data-theme=dark] .cv-qa{background:#1b2638}.cv-story p{margin:0 0 12px;line-height:1.6}.cv-modal{position:fixed;inset:0;background:rgba(0,0,0,.5);display:grid;place-items:center;z-index:99;padding:16px}.cv-modal>div{background:#fff;border-radius:16px;padding:20px;max-width:640px;max-height:85vh;overflow:auto}</style>`;
  G.CARDV = Object.assign(G.CARDV || {}, {view, card, cardsOf, set, body, CSS, over: (G.CARDV || {}).over || {}});
})();

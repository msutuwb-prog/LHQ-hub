/* LHQ Hub › Learning (Mockups 61 and 61b). One switch: Settings › Features › Learning.
   Staff: More › Learning. Students and parents: More › Learning (and Required items on a student's Home).
   Items: a video, a set of videos (in order, with suggested dates) or a course on another platform (sections to tick).
   Videos play in the Hub, which counts how much was played; if one can't play here it opens on YouTube and the questions
   are the only check. Prompts once at the end; a follow-up after 2–4 weeks; certificates uploaded when a course gives one.
   The Director adds items and reviews the answers. Served by /api/hub/learn. */
window.LEARN = (function(){
  const e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const on = () => { try{ return !!window.GATE && GATE.on('learning', HD.me()); }catch(err){ return false; } };
  const fam = () => ['student', 'parent'].includes((HD.me() || {}).role);
  const base = () => fam() ? '#me/learn' : '#learn';
  const say = m => (window.toast ? toast(m) : window.hubToast ? hubToast(m) : alert(m));
  const api = (b) => hub.api('learn', b ? {method: 'POST', body: JSON.stringify(b)} : {});
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dl = d => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || '')); return m ? +m[3] + ' ' + MON[+m[2] - 1] : ''; };
  const dw = d => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || '')); return m ? DAY[new Date(+m[1], +m[2] - 1, +m[3]).getDay()] + ' ' + dl(d) : ''; };
  const add = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const days = (a, b) => Math.round((new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / 864e5);
  const IC = {video: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9.5v5l4.5-2.5z"/>', set: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>', course: '<path d="M4 5.5A2 2 0 0 1 6 4h5v15H6a2 2 0 0 0-2 2z"/><path d="M20 5.5A2 2 0 0 0 18 4h-5v15h5a2 2 0 0 1 2 2z"/>',
    tick: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.5 12l2.5 2.5 4.5-5"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', play: '<path d="M8 5.5v13l11-6.5z"/>', lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', ok: '<circle cx="12" cy="12" r="9"/><path d="M8.5 12l2.5 2.5 4.5-5"/>'};
  const ic = (k, s, st) => `<svg viewBox="0 0 24 24" width="${s || 20}" height="${s || 20}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none;${st || ''}">${IC[k] || ''}</svg>`;
  const KIND = {video: 'Video', set: 'Set', course: 'Course', tick: 'Checklist'};
  const COST = {free: 'Free', lhq: 'Paid by LHQ', paid: 'Paid'};
  const PR = {staff: [['stood', 'What stood out for you?', 'text'], ['unl', 'What are you unlearning?', 'text', 'Something you’ll stop doing'], ['three', '3 things you’ll do differently', 'three'], ['by', 'By when', 'by'], ['q', 'A question for your coordinator', 'text', 'Optional']],
    student: [['main', 'The main idea, in one line', 'text'], ['try', 'One thing you’ll try this week', 'text'], ['useful', 'How useful was it?', 'scale']]};
  let D = null, loading = false, failed = '';
  let failAt = 0;
  function load(force){ if(loading || (D && !force) || (!force && failAt && Date.now() - failAt < 60e3)) return; loading = true;
    api().then(j => { D = j; D._at = Date.now(); failed = ''; failAt = 0; }).catch(err => { failed = err.message || 'Learning can’t load.'; failAt = Date.now(); }).then(() => { loading = false; try{ if(window.render) render(); }catch(err){} }); }
  const items = () => (D && D.items) || [], P = id => ((D && D.prog) || {})[id] || {};
  const itemOf = id => items().find(x => x.id === id) || ((D && D.all) || []).find(x => x.id === id);
  /* where I am with an item (mirrors the server's stateOf) */
  function st(it, p, t){ p = p || {}; t = t || (D && D.t) || HD.today(); const start = p.st || t, due = it.req ? add(start, it.within) : null, V = it.vids || [], S = it.secs || [];
    const vd = V.filter(v => ((p.v || {})[v.id] || {}).done).length, sd = S.filter((s, i) => (p.s || {})[i]).length, N = V.length || S.length, Dn = V.length ? vd : sd;
    const sugg = V.length && it.sugg && it.req ? V.map((v, i) => add(start, Math.max(1, Math.round(it.within * (i + 1) / V.length)))) : [];
    const behind = sugg.filter((d, i) => d < t && !((p.v || {})[V[i].id] || {}).done).length, fuDue = p.fuDue && !p.fua ? p.fuDue : null;
    return {start, due, done: !!p.done, late: !p.done && due && t > due, N, Dn, all: N ? Dn >= N : true, sugg, behind, fuDue, fuNow: !!(fuDue && fuDue <= t)}; }
  const dueTxt = s => s.done ? '' : !s.due ? '' : s.late ? `<b style="color:var(--rd)">${days(s.due, (D || {}).t || HD.today())} day${days(s.due, (D || {}).t) === 1 ? '' : 's'} late</b>` : `<b style="color:var(--am)">Due ${dl(s.due)}</b>`;
  const tagRow = it => `<span class="ln-k">${KIND[it.kind] || ''}${it.kind === 'set' ? ' · ' + it.vids.length + ' videos' : ''}</span>${[it.plat || (it.kind === 'video' || it.kind === 'set' ? 'YouTube' : ''), it.len || (it.kind === 'video' && it.vids[0] ? it.vids[0].len : ''), it.kind === 'course' ? COST[it.cost] : ''].filter(Boolean).map(e).join(' · ')}`;
  const row = (it, s, right) => `<a class="it" href="${base()}/i/${e(it.id)}"><span class="ico" style="color:var(--accent)">${ic(it.kind, 20)}</span><span class="t"><b style="white-space:normal">${e(it.t)}</b><small>${tagRow(it)}</small>${s && s.N > 1 && !s.done ? `<span class="ln-bar"><i style="width:${Math.round(s.Dn / s.N * 100)}%"></i></span><small>${s.Dn} of ${s.N}${s.behind ? ' · behind' : s.sugg.length ? ' · next due ' + dw(s.sugg[s.Dn] || '').split(' ')[0] : ''}</small>` : ''}</span>${right || ''}</a>`;
  const head = (t, sub, crumb) => `${crumb ? `<a class="crumb" href="${crumb[0]}">‹ ${e(crumb[1])}</a>` : ''}<div class="ph"><div class="tt"><h1>${e(t)}</h1>${sub ? `<p>${sub}</p>` : ''}</div></div>`;
  const wait = t => head(t || 'Learning') + `<div class="card"><p class="empty">${failed ? e(failed) : 'Loading…'}</p></div>`;

  /* ---------- the list ---------- */
  function list(){ if(!D){ load(); return wait(); }
    const I = items().map(it => ({it, s: st(it, P(it.id))})), todo = I.filter(x => x.it.req && !x.s.done).sort((a, b) => String(a.s.due).localeCompare(String(b.s.due))),
      fu = I.filter(x => x.s.fuNow), rec = I.filter(x => !x.it.req && !x.s.done), done = I.filter(x => x.s.done).sort((a, b) => (P(b.it.id).done || 0) - (P(a.it.id).done || 0)), late = todo.filter(x => x.s.late).length;
    if((HD.me() || {}).role === 'parent') return parentList(I);
    const sec = (t, L, f) => L.length ? `<div class="h2">${t}</div><div class="card">${L.map(f).join('')}</div>` : '';
    return head('Learning', [todo.length ? todo.length + ' to do' : 'Nothing to do', late ? `<span style="color:var(--rd)">${late} overdue</span>` : ''].filter(Boolean).join(' · ')) +
      (D.rev ? `<div class="acts" style="gap:8px;margin:0 0 12px"><a class="btn n sm" href="#learn/add">Add to Learning</a><a class="btn sm" href="#learn/review">Review${revCount() ? ' · ' + revCount() : ''}</a></div>` : '') +
      (!I.length ? `<div class="card"><p class="empty">Nothing here yet. ${D.rev ? 'Add a video, a set or a course.' : 'LHQ adds courses and videos here.'}</p></div>` : '') +
      sec('To do', todo, x => row(x.it, x.s, dueTxt(x.s))) +
      sec('Follow-up', fu, x => `<a class="it" href="${base()}/i/${e(x.it.id)}/fu"><span class="ico" style="color:var(--accent)">${ic('clock', 20)}</span><span class="t"><b style="white-space:normal">Did you do your 3 things?</b><small><span class="ln-k">Check-in</span>From “${e(x.it.t)}”</small></span><b style="color:var(--am)">${x.s.fuDue <= D.t ? 'Today' : dl(x.s.fuDue)}</b></a>`) +
      sec('Recommended', rec, x => row(x.it, x.s)) +
      sec('Done', done, x => { const p = P(x.it.id), ontime = !x.s.due || new Date(p.done).toISOString().slice(0, 10) <= x.s.due; return row(x.it, null, `<b style="color:${ontime ? 'var(--gr)' : 'var(--am)'}">${ontime ? 'On time' : 'Late'}</b>`); }); }
  function parentList(I){ const K = (D && D.kids) || [];
    return head('Learning', 'For parents') + (I.length ? `<div class="card">${I.map(x => `<label class="it" style="cursor:pointer"><input type="checkbox" data-lntick="${e(x.it.id)}"${x.s.done ? ' checked' : ''} style="width:20px;height:20px;accent-color:var(--gr)"><span class="t"><b style="white-space:normal">${e(x.it.t)}</b><small>${tagRow(x.it)}</small></span><a href="${base()}/i/${e(x.it.id)}" class="chev" aria-label="Open">›</a></label>`).join('')}</div>` : `<div class="card"><p class="empty">Nothing here yet.</p></div>`) +
      K.filter(k => k.items.length).map(k => { const d = k.items.filter(x => x.done).length; return `<div class="h2">${e(k.name.split(' ')[0])}’s required learning</div><div class="card pad"><b>${d} of ${k.items.length} done</b><p class="note" style="margin:4px 0 0">${k.items.map(x => e(x.t) + (x.done ? ' ✓' : x.late ? ' · late' : x.due ? ' · due ' + dl(x.due) : '')).join(' · ')}</p></div>`; }).join('') +
      `<div class="card"><a class="it" href="#ask"><span class="t"><b>Anything to ask LHQ?</b><small>Goes to Who to ask</small></span><span class="chev">›</span></a></div>`; }

  /* ---------- an item ---------- */
  function item(id){ if(!D){ load(); return wait(); } const it = itemOf(id);
    if(!it){ if(Date.now() - (D._at || 0) > 5000){ load(true); return wait(); } return head('Learning', '', [base(), 'Learning']) + '<div class="card"><p class="empty">That isn’t in your Learning.</p></div>'; }
    if(it.kind === 'video') return video(id, it.vids[0] && it.vids[0].id);
    const p = P(id), s = st(it, p), crumb = [base(), 'Learning'];
    const sub = [KIND[it.kind] + (it.kind === 'set' ? ' · ' + it.vids.length + ' videos' : it.plat ? ' · ' + e(it.plat) : ''), it.req ? 'Required' : 'Recommended', s.due && !s.done ? 'due ' + dl(s.due) : s.done ? 'done ' + dl(new Date(p.done).toISOString().slice(0, 10)) : ''].filter(Boolean).join(' · ');
    let h = head(it.t, sub, crumb);
    if(s.N) h += `<div class="ln-bar big"><i style="width:${Math.round(s.Dn / s.N * 100)}%"></i></div><p class="note" style="margin:4px 0 12px">${s.Dn} of ${s.N} done${s.done ? '' : s.behind ? ' · behind the suggested dates' : s.sugg.length ? ' · on track' : ''}</p>`;
    if(it.d) h += `<p class="note" style="margin:0 0 12px">${e(it.d)}</p>`;
    if(it.kind === 'course' && it.link) h += `<a class="btn n" style="display:block;text-align:center;margin:0 0 12px" target="_blank" rel="noopener" href="${e(it.link)}">Open the course ›</a>${it.cost === 'lhq' ? '<p class="note" style="margin:-6px 0 12px">Paid by LHQ: sign in with LHQ’s account. Ask the Director for the details.</p>' : ''}`;
    if(it.kind === 'set'){ h += `<div class="card">${it.vids.map((v, i) => { const x = (p.v || {})[v.id] || {}, open = !it.order || i === 0 || ((p.v || {})[it.vids[i - 1].id] || {}).done;
        const mark = x.done ? `<span style="color:var(--gr)">${ic('ok', 24)}</span>` : open ? `<span class="ln-n on">${i + 1}</span>` : `<span class="ln-n">${i + 1}</span>`;
        const small = x.done ? `${e(v.len)}${v.len ? ' · ' : ''}Done ${dl(new Date(x.done).toISOString().slice(0, 10))}` : open ? `${e(v.len)}${s.sugg[i] ? (v.len ? ' · ' : '') + 'Suggested by ' + dw(s.sugg[i]) : ''}` : `${e(v.len)}${v.len ? ' · ' : ''}Opens after ${i}`;
        return open ? `<a class="it" href="${base()}/i/${e(id)}/v/${e(v.id)}">${mark}<span class="t"><b style="white-space:normal">${e(v.t)}</b><small>${small}</small></span></a>` : `<div class="it" style="opacity:.5;cursor:default">${mark}<span class="t"><b style="white-space:normal">${e(v.t)}</b><small>${small}</small></span></div>`; }).join('')}</div>`; }
    if(it.kind === 'course' && it.secs.length) h += `<div class="card">${it.secs.map((t0, i) => `<label class="it" style="cursor:pointer"><input type="checkbox" data-lnsec="${e(id)}|${i}"${(p.s || {})[i] ? ' checked' : ''} style="width:20px;height:20px;accent-color:var(--gr)"${p.done ? ' disabled' : ''}><span class="t"><b style="white-space:normal">${i + 1} · ${e(t0)}</b><small>${(p.s || {})[i] ? 'Ticked' : 'Tick when done'}</small></span></label>`).join('')}</div><p class="note">The Hub can’t see the platform’s progress, so tick each section when you finish it.</p>`;
    if(it.pr === 'none'){ h += `<div class="card"><label class="it" style="cursor:pointer"><input type="checkbox" data-lntick="${e(id)}"${p.done ? ' checked' : ''} style="width:20px;height:20px;accent-color:var(--gr)"><span class="t"><b>Done</b><small>Tick when you’ve finished it</small></span></label></div>`; }
    else if(p.done) h += answers(it, p);
    else h += s.all ? `<a class="btn n" style="display:block;text-align:center" href="${base()}/i/${e(id)}/p">${it.kind === 'set' ? 'Your thoughts on the set' : 'Your thoughts'} ›</a>` : `<div class="card"><div class="it" style="cursor:default;opacity:.6"><span class="t"><b>Your thoughts${it.kind === 'set' ? ' on the set' : ''}</b><small>Opens when ${it.kind === 'set' ? 'all ' + s.N + ' are done' : 'every section is ticked'}</small></span></div></div>`;
    return h; }
  function answers(it, p){ const a = p.p || {}, L = [];
    if(a.stood) L.push(['What stood out', a.stood]); if(a.unl) L.push(['Unlearning', a.unl]); if((a.three || []).filter(Boolean).length) L.push(['3 things', a.three.filter(Boolean).join(' · ') + (a.by ? ' · by ' + dl(a.by) : '')]);
    if(a.main) L.push(['The main idea', a.main]); if(a.try) L.push(['One thing to try', a.try]); if(a.useful) L.push(['How useful', a.useful + ' of 5']); if(a.extra) L.push([it.extra || 'Extra', a.extra]); if(a.q) L.push(['Your question', a.q]);
    return `<div class="h2">Your answers</div><div class="card">${L.map(([k, v]) => `<div class="it" style="cursor:default"><span class="t"><b>${e(k)}</b><small style="white-space:normal">${e(v)}</small></span></div>`).join('')}${p.cert ? '<div class="it" style="cursor:default"><span class="t"><b>Certificate</b><small>Uploaded</small></span></div>' : ''}
      ${p.reply ? `<div class="it" style="cursor:default"><span class="t"><b>Reply from ${e(p.reply.by)}</b><small style="white-space:normal">${e(p.reply.text)}</small></span></div>` : p.rev ? `<div class="it" style="cursor:default"><span class="t"><b>Reviewed</b><small>by ${e(p.rev.by)}</small></span></div>` : ''}
      ${p.fuDue ? `<div class="it" style="cursor:default"><span class="t"><b>Follow-up</b><small>${p.fua ? 'Sent ' + dl(new Date(p.fua.at).toISOString().slice(0, 10)) : dw(p.fuDue)}</small></span></div>` : ''}</div>`; }

  /* ---------- a video: plays in the Hub, which counts how much was played ---------- */
  const ytId = u => { const m = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/.exec(String(u || '')); return m ? m[1] : ''; };
  let PL = null;
  function video(id, vidId){ if(!D){ load(); return wait(); } const it = itemOf(id); if(!it) return item(id); const v = it.vids.find(x => x.id === vidId) || it.vids[0]; if(!v) return item(id);
    const p = P(id), x = (p.v || {})[v.id] || {}, s = st(it, p), i = it.vids.indexOf(v), set = it.kind === 'set', yid = ytId(v.url);
    const crumb = set ? [`${base()}/i/${e(id)}`, it.t] : [base(), 'Learning'], last = i === it.vids.length - 1;
    const sub = [set ? '' : 'Video', e(v.len), set ? (s.sugg[i] ? 'suggested by ' + dw(s.sugg[i]) : '') : [it.req ? 'Required' : 'Recommended', s.due && !s.done ? 'due ' + dl(s.due) : ''].filter(Boolean).join(' · ')].filter(Boolean).join(' · ');
    const nextLab = x.done ? '' : set && !last ? 'Done · next video' : it.pr !== 'none' ? 'Next: your thoughts' : 'Done';
    setTimeout(() => mount(id, v, yid, x), 0);
    return head(set ? (i + 1) + ' · ' + v.t : it.t, sub, crumb) + (v.d ? `<p class="note" style="margin:0 0 10px">${e(v.d)}</p>` : '') +
      `<div class="ln-vid" id="lnVid">${yid ? '' : `<a class="ln-out" target="_blank" rel="noopener" href="${e(v.url)}">${ic('play', 40)}<span>Open the video</span></a>`}</div>
      <div class="ln-w"><span id="lnW">${x.noemb || !yid ? 'Opens outside the Hub: the questions are the check' : 'Watched ' + (x.w || 0) + '%'}</span><span id="lnW2">${x.done ? 'Done' : x.noemb || !yid ? '' : 'Done unlocks at ' + it.watch + '%'}</span></div>
      ${v.q.length ? `<div class="h2">${set ? '' : 'About the video'}</div>` : ''}${v.q.map((q, n) => `<label class="f"><span>${v.q.length > 1 ? (n + 1) + '. ' : ''}${e(q)}</span><input class="in" data-lnq="${n}" placeholder="Your answer" value="${e((x.ans || [])[n] || '')}"${x.done ? ' disabled' : ''}></label>`).join('')}
      ${v.use ? `<label class="f"><span>One thing you’ll use <em style="font-weight:600;color:var(--muted)">· optional</em></span><input class="in" data-lnuse value="${e(x.use || '')}" placeholder="Your answer"${x.done ? ' disabled' : ''}></label>` : ''}
      ${x.done ? (set && !last ? `<a class="btn n" style="display:block;text-align:center" href="${base()}/i/${e(id)}/v/${e(it.vids[i + 1].id)}">Next video ›</a>` : set ? `<a class="btn n" style="display:block;text-align:center" href="${base()}/i/${e(id)}">Back to the set</a>` : p.done ? answers(it, p) : it.pr !== 'none' ? `<a class="btn n" style="display:block;text-align:center" href="${base()}/i/${e(id)}/p">Next: your thoughts ›</a>` : '')
        : `<button class="btn n" style="width:100%" data-lnvdone="${e(id)}|${e(v.id)}">${nextLab}</button>`}`; }
  /* the YouTube player: counts each second played once; reports the share now and then */
  function ytReady(){ return new Promise((res, rej) => { if(window.YT && YT.Player) return res(); const prev = window.onYouTubeIframeAPIReady; window.onYouTubeIframeAPIReady = () => { if(prev) try{ prev(); }catch(err){} res(); };
    if(!document.getElementById('ytApi')){ const sc = document.createElement('script'); sc.id = 'ytApi'; sc.src = 'https://www.youtube.com/iframe_api'; sc.onerror = rej; document.head.appendChild(sc); } setTimeout(() => rej(new Error('slow')), 9000); }); }
  function mount(id, v, yid, x){ const box = document.getElementById('lnVid'); if(!box || !yid) return; if(PL && PL.t) clearInterval(PL.t);
    const fallback = () => { const b2 = document.getElementById('lnVid'); if(!b2) return; b2.innerHTML = `<a class="ln-out" target="_blank" rel="noopener" href="https://www.youtube.com/watch?v=${e(yid)}">${ic('play', 40)}<span>This video can’t play here. Open it on YouTube</span></a>`; const w = document.getElementById('lnW'), w2 = document.getElementById('lnW2'); if(w) w.textContent = 'Opens on YouTube: the questions are the check'; if(w2) w2.textContent = '';
      api({action: 'watch', id, vid: v.id, w: 0, noemb: 1}).then(() => { const r = P(id); r.v = Object.assign({}, r.v); r.v[v.id] = Object.assign({}, r.v[v.id], {noemb: 1}); }).catch(() => {}); };
    box.innerHTML = '<div id="lnYT"></div>';
    ytReady().then(() => { if(!document.getElementById('lnYT')) return; const seen = new Set(), st0 = {w: x.w || 0, sent: x.w || 0};
      const pl = new YT.Player('lnYT', {videoId: yid, width: '100%', height: '100%', playerVars: {rel: 0, modestbranding: 1, playsinline: 1}, events: {onError: fallback}});
      PL = {pl, t: setInterval(() => { try{ if(!document.getElementById('lnVid')){ clearInterval(PL.t); return; } if(pl.getPlayerState && pl.getPlayerState() === 1){ const d = pl.getDuration() || 0, c = Math.floor(pl.getCurrentTime() || 0); if(d > 0){ seen.add(c); const w = Math.min(100, Math.round(seen.size / Math.ceil(d) * 100)); st0.w = Math.max(st0.w, w);
        const el = document.getElementById('lnW'); if(el) el.textContent = 'Watched ' + st0.w + '%'; if(st0.w >= st0.sent + 5 || (st0.w >= 90 && st0.sent < 90)){ st0.sent = st0.w; api({action: 'watch', id, vid: v.id, w: st0.w}).then(() => { const r = P(id); r.v = Object.assign({}, r.v); r.v[v.id] = Object.assign({}, r.v[v.id], {w: Math.max((r.v[v.id] || {}).w || 0, st0.w)}); }).catch(() => {}); } } } }catch(err){} }, 1000)}; }).catch(fallback); }

  /* ---------- prompts, once at the end ---------- */
  function prompts(id){ if(!D){ load(); return wait(); } const it = itemOf(id); if(!it) return item(id); const p = P(id), s = st(it, p);
    if(p.done) return item(id); if(!s.all) return item(id);
    const L = (PR[it.pr] || []).slice(), t = D.t;
    const f = ([k, q, ty, ph]) => ty === 'three' ? `<label class="f"><span>${e(q)}</span></label>${[0, 1, 2].map(n => `<input class="in" data-lnp3="${n}" placeholder="${n + 1}" style="margin-bottom:8px">`).join('')}`
      : ty === 'by' ? `<div class="r2"><label class="f"><span>By when</span><input class="in" type="date" data-lnp="by" value="${add(t, 21)}"></label>${it.fu ? `<label class="f"><span>Follow-up in</span><select class="in" data-lnp="fu">${[2, 3, 4].map(w => `<option value="${w}"${w === 3 ? ' selected' : ''}>${w} weeks</option>`).join('')}</select></label>` : '<div></div>'}</div>`
      : ty === 'scale' ? `<label class="f"><span>${e(q)}</span></label><div class="chips ln-sc">${[1, 2, 3, 4, 5].map(n => `<button type="button" class="chip" data-lnsc="${n}">${n}</button>`).join('')}</div>`
      : `<label class="f"><span>${e(q)}</span><textarea class="in ln-ta" rows="2" data-lnp="${k}" placeholder="${e(ph || 'Your answer')}"></textarea></label>`;
    return head(it.kind === 'set' ? 'Your thoughts on the set' : 'Your thoughts', `${KIND[it.kind]}${it.plat ? ' · ' + e(it.plat) : ''} · ${s.N ? 'all ' + s.N + ' done' : 'done'}`, [`${base()}/i/${e(id)}`, it.t]) +
      `<div class="card pad">${L.map(f).join('')}${it.extra ? `<label class="f"><span>${e(it.extra)}</span><textarea class="in ln-ta" rows="2" data-lnp="extra"></textarea></label>` : ''}
      ${it.cert ? `<label class="ln-up" for="lnCert" id="lnCertL">+ Upload your certificate or statement (PDF or photo)</label><input type="file" id="lnCert" accept="image/*,application/pdf" hidden>` : ''}
      <button class="btn n" style="width:100%;margin-top:8px" data-lnsend="${e(id)}">Send</button></div>`; }
  function followUp(id){ if(!D){ load(); return wait(); } const it = itemOf(id), p = P(id); if(!it || !p.fuDue) return item(id); if(p.fua) return item(id);
    const T = ((p.p || {}).three || []).filter(Boolean);
    return head('Did you do your 3 things?', `From “${e(it.t)}” · ${dl(new Date(p.done).toISOString().slice(0, 10))}`, [base(), 'Learning']) +
      `<div class="card pad">${T.map((t0, n) => `<label class="f"><span>${e(t0)}</span></label><div class="chips ln-fu">${[['y', 'Yes'], ['p', 'Partly'], ['n', 'No']].map(([k, l]) => `<button type="button" class="chip" data-lnfu="${n}|${k}">${l}</button>`).join('')}</div>`).join('')}
      <label class="f" style="margin-top:8px"><span>What changed?</span><textarea class="in ln-ta" rows="3" data-lnch></textarea></label><button class="btn n" style="width:100%" data-lnfus="${e(id)}">Send</button></div>`; }

  /* ---------- the Director: adding an item ---------- */
  let F = null;
  const blank = () => ({kind: 'video', t: '', d: '', link: '', plat: '', len: '', cost: 'free', for: 'role:tutor', req: true, within: 14, kpi: true, order: true, sugg: true, links: '', vids: [], secs: '', pr: 'staff', extra: '', fu: true, cert: false});
  function editor(id){ if(!D){ load(); return wait(); } if(!D.rev) return head('Learning') + '<div class="card"><p class="empty">Only the Director adds to Learning.</p></div>';
    if(!F || F._id !== (id || null)){ const it = id && itemOf(id); F = it ? Object.assign(blank(), JSON.parse(JSON.stringify(it)), {secs: (it.secs || []).join('\n'), links: (it.vids || []).map(v => v.url).join('\n')}) : blank(); F._id = id || null; }
    const k = F.kind, FOR = D.FOR || [], sel = (a, L, v) => `<select class="in" data-lnf="${a}">${L.map(([x, l]) => `<option value="${e(x)}"${String(x) === String(v) ? ' selected' : ''}>${e(l)}</option>`).join('')}</select>`;
    const pills = (a, L, v) => `<div class="chips" style="margin:0 0 10px">${L.map(([x, l]) => `<button type="button" class="chip${String(x) === String(v) ? ' on' : ''}" data-lnfp="${a}|${x}">${l}</button>`).join('')}</div>`;
    const sw = (a, t, sm) => `<div class="toggle"><div class="t"><b>${t}</b>${sm ? `<small>${sm}</small>` : ''}</div><button type="button" class="sw-t ${F[a] ? 'on' : ''}" data-lnfc="${a}" role="switch" aria-checked="${!!F[a]}" aria-label="${e(t)}"></button></div>`;
    const vrow = (v, n) => `<div class="card pad" style="margin:0 0 8px"><div class="r2"><label class="f"><span>${n + 1} · Title</span><input class="in" data-lnv="${n}|t" value="${e(v.t)}"></label><label class="f"><span>Length</span><input class="in" data-lnv="${n}|len" value="${e(v.len)}" placeholder="12 min"></label></div>
      <label class="f"><span>Description (optional)</span><input class="in" data-lnv="${n}|d" value="${e(v.d)}"></label><label class="f"><span>Question 1 · only someone who watched can answer</span><input class="in" data-lnv="${n}|q0" value="${e((v.q || [])[0] || '')}"></label><label class="f"><span>Question 2 (optional)</span><input class="in" data-lnv="${n}|q1" value="${e((v.q || [])[1] || '')}"></label>
      <label class="it" style="cursor:pointer;padding:6px 0 0"><span class="t"><b style="font-size:13.5px">Ask “One thing you’ll use”</b></span><input type="checkbox" data-lnv="${n}|use"${v.use ? ' checked' : ''}></label></div>`;
    return head(F._id ? 'Change ' + (F.t || 'item') : 'Add to Learning', '', ['#learn', 'Learning']) + `<div class="card pad">
      ${pills('kind', [['video', 'Video'], ['set', 'Set of videos'], ['course', 'Course']], k)}
      <label class="f"><span>Title</span><input class="in" data-lnf="t" value="${e(F.t)}"></label>
      ${k === 'course' ? `<label class="f"><span>Link</span><input class="in" data-lnf="link" value="${e(F.link)}" placeholder="https://"></label><div class="r2"><label class="f"><span>Platform</span><input class="in" data-lnf="plat" value="${e(F.plat)}" placeholder="OpenLearn"></label><label class="f"><span>Length</span><input class="in" data-lnf="len" value="${e(F.len)}" placeholder="6 h"></label></div>
        <label class="f"><span>Cost</span>${sel('cost', [['free', 'Free'], ['lhq', 'Paid by LHQ'], ['paid', 'Paid by the person']], F.cost)}</label><label class="f"><span>Sections to tick, one per line (optional)</span><textarea class="in" rows="4" data-lnf="secs">${e(F.secs)}</textarea></label>${sw('cert', 'Certificate needed', 'Uploaded with the answers')}`
        : `<label class="f"><span>${k === 'set' ? 'Video links, one per line' : 'YouTube link'}</span>${k === 'set' ? `<textarea class="in" rows="4" data-lnf="links" placeholder="youtube.com/watch?v=…">${e(F.links)}</textarea>` : `<input class="in" data-lnf="links" value="${e(F.links)}" placeholder="youtube.com/watch?v=…">`}</label><button type="button" class="btn sm" data-lnfill style="margin:0 0 10px">${F.vids.length ? 'Update the list' : 'Fill in from the links'}</button>
          ${F.vids.map(vrow).join('')}${k === 'set' ? sw('order', 'In order', 'Next video opens when the last is done') + sw('sugg', 'Suggested dates', 'Spread over the time frame') : ''}`}
      <label class="f"><span>Description (optional)</span><textarea class="in ln-ta" rows="2" data-lnf="d">${e(F.d)}</textarea></label>
      <label class="f"><span>For</span>${sel('for', FOR, F.for)}</label>
      ${sw('req', 'Required', 'With a deadline; otherwise Recommended')}
      ${F.req ? `<div class="r2"><label class="f"><span>Done within</span>${sel('within', [7, 14, 21, 28, 42, 60, 90].map(n => [n, n % 7 ? n + ' days' : n / 7 + ' week' + (n === 7 ? '' : 's')]), F.within)}</label><label class="f"><span>Counts for KPIs</span>${sel('kpi', [['1', 'Yes'], ['', 'No']], F.kpi ? '1' : '')}</label></div>` : ''}
      ${F.for === 'par:all' ? '<p class="note">Parents get a checklist: tick when done, no prompts.</p>' : `<label class="f"><span>Prompts at the end</span>${sel('pr', [['staff', 'Staff (what stood out, unlearning, 3 things, by when)'], ['student', 'Student (main idea, one thing to try, how useful)'], ['none', 'None: a tick when done']], F.pr)}</label>
        ${F.pr !== 'none' ? `<label class="f"><span>An extra question (optional)</span><input class="in" data-lnf="extra" value="${e(F.extra)}"></label>` : ''}${F.pr === 'staff' ? sw('fu', 'Follow-up', 'Comes back after the time they choose (2–4 weeks)') : ''}`}
      <button class="btn n" style="width:100%;margin-top:6px" data-lnfsave>${F._id ? 'Save' : 'Add · tell them'}</button>${F._id ? `<button class="btn g" style="width:100%;margin-top:8px" data-lnfdel="${e(F._id)}">Remove from Learning</button>` : ''}</div>`; }
  const readF = () => { document.querySelectorAll('[data-lnf]').forEach(i => { const k = i.dataset.lnf; F[k] = k === 'within' ? +i.value : k === 'kpi' ? !!i.value : i.value; });
    document.querySelectorAll('[data-lnv]').forEach(i => { const [n, k] = i.dataset.lnv.split('|'), v = F.vids[+n]; if(!v) return; if(k === 'use') v.use = i.checked; else if(k === 'q0' || k === 'q1'){ v.q = v.q || []; v.q[+k.slice(1)] = i.value; } else v[k] = i.value; }); };
  function fill(){ readF(); const L = String(F.links || '').split(/\s*\n\s*|\s+/).map(x => x.trim()).filter(Boolean).slice(0, F.kind === 'set' ? 40 : 1), old = F.vids;
    F.vids = L.map((u, n) => old.find(v => v.url === u) || {url: u, t: '', len: '', d: '', q: [], use: F.kind === 'set'});
    /* titles from YouTube where it allows (no key needed); lengths are typed */
    F.vids.forEach(v => { if(v.t || !ytId(v.url)) return; fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + ytId(v.url))).then(r => r.ok ? r.json() : null).then(j => { if(j && j.title && !v.t){ v.t = j.title; if(location.hash.startsWith('#learn/')) render(); } }).catch(() => {}); });
    render(); }

  /* ---------- the Director: reviewing ---------- */
  const spotPick = (pid, id) => { let h = 0; for(const c of pid + id) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h) % 3 === 0; };
  function queue(){ if(!D || !D.rev) return []; const out = [], PA = D.progAll || {}, ppl = D.people || [];
    Object.entries(PA).forEach(([pid, m]) => Object.entries(m || {}).forEach(([id, r]) => { const it = (D.all || []).find(x => x.id === id); if(!it || !r) return; const who = ppl.find(p => p.id === pid) || {name: 'Someone'};
      if(r.p && !r.rev && it.pr !== 'none' && (!D.spot || spotPick(pid, id))) out.push({pid, id, it, r, who, what: 'p'});
      if(r.fua && !r.fuRev && (r.fua.r || []).some((x, n) => n < ((r.p || {}).three || []).filter(Boolean).length && x !== 'y')) out.push({pid, id, it, r, who, what: 'fu'}); }));
    return out.sort((a, b) => ((b.what === 'fu' ? b.r.fua.at : b.r.done) || 0) - ((a.what === 'fu' ? a.r.fua.at : a.r.done) || 0)); }
  const revCount = () => queue().length;
  function review(tab){ if(!D){ load(); return wait(); } if(!D.rev) return head('Learning') + '<div class="card"><p class="empty">Only the Director reviews Learning.</p></div>';
    tab = ['person', 'item'].includes(tab) ? tab : 'rev'; const Q = queue(), PA = D.progAll || {}, t = D.t, recs = [];
    Object.entries(PA).forEach(([pid, m]) => Object.entries(m || {}).forEach(([id, r]) => { const it = (D.all || []).find(x => x.id === id); if(it && r) recs.push({pid, it, r, s: st(it, r, t)}); }));
    const od = recs.filter(x => x.s.late).length, dn = recs.filter(x => x.s.done && x.s.due), ot = dn.length ? Math.round(dn.filter(x => new Date(x.r.done).toISOString().slice(0, 10) <= x.s.due).length / dn.length * 100) : null;
    const nm = pid => ((D.people || []).find(p => p.id === pid) || {}).name || 'Someone';
    let h = head('Learning', 'Staff · students · parents', ['#learn', 'Learning']) + `<div class="ln-seg">${[['rev', 'To review'], ['person', 'By person'], ['item', 'By item']].map(([k, l]) => `<a class="${tab === k ? 'on' : ''}" href="#learn/review${k === 'rev' ? '' : '/' + k}">${l}</a>`).join('')}</div>
      <div class="ln-st"><div><b>${Q.length}</b><small>to review</small></div><div><b>${od}</b><small>overdue</small></div><div><b>${ot == null ? '–' : ot + '%'}</b><small>on time</small></div></div>`;
    if(tab === 'rev') h += (Q.length ? Q.map(x => { const a = x.r.p || {};
        const body = x.what === 'fu' ? (a.three || []).filter(Boolean).map((t0, n) => `${e(t0)}: <b style="color:${(x.r.fua.r || [])[n] === 'n' ? 'var(--rd)' : (x.r.fua.r || [])[n] === 'p' ? 'var(--am)' : (x.r.fua.r || [])[n] === 'y' ? 'var(--gr)' : 'var(--muted)'}">${({y: 'Yes', p: 'Partly', n: 'No'})[(x.r.fua.r || [])[n]] || 'Blank'}</b>`).join('<br>') + (x.r.fua.ch ? `<br><small>What changed: ${e(x.r.fua.ch)}</small>` : '')
          : [a.stood && ['What stood out', a.stood], a.unl && ['Unlearning', a.unl], (a.three || []).filter(Boolean).length && ['3 things', a.three.filter(Boolean).join(' · ')], a.main && ['The main idea', a.main], a.try && ['One thing to try', a.try], a.useful && ['How useful', a.useful + ' of 5'], a.extra && [x.it.extra || 'Extra', a.extra], a.q && ['Question', a.q]].filter(Boolean).map(([k, v]) => `<small style="display:block;font-weight:800;margin-top:6px">${e(k)}</small>${e(v)}`).join('');
        return `<div class="card pad"><div style="display:flex;justify-content:space-between;gap:8px"><b>${e(x.who.name)}</b><small class="note" style="margin:0">${e(x.it.t)} · ${x.what === 'fu' ? 'Follow-up' : dl(new Date(x.r.done).toISOString().slice(0, 10))}</small></div><div style="font-size:14px;margin-top:4px">${body}</div>
          ${x.r.cert ? `<button class="btn sm" style="margin-top:8px" data-lncert="${e(x.pid)}|${e(x.id)}">Open the certificate</button>` : ''}
          <div class="acts" style="gap:8px;margin-top:10px"><button class="btn n sm" data-lnrev="${e(x.pid)}|${e(x.id)}|${x.what}">Reviewed</button><button class="btn sm" data-lnreply="${e(x.pid)}|${e(x.id)}|${x.what}">Reply</button></div><div data-lnrbox="${e(x.pid)}|${e(x.id)}|${x.what}"></div></div>`; }).join('') : `<div class="card"><p class="empty">Nothing to review.</p></div>`) +
        `<div class="card pad"><div class="toggle"><div class="t"><b>Spot-check</b><small>Read about 1 in 3; the rest are marked seen</small></div><button type="button" class="sw-t ${D.spot ? 'on' : ''}" data-lnspot role="switch" aria-checked="${!!D.spot}" aria-label="Spot-check"></button></div></div>`;
    if(tab === 'person'){ const by = {}; recs.forEach(x => { (by[x.pid] = by[x.pid] || []).push(x); });
      h += `<div class="card">${Object.entries(by).sort((a, b) => nm(a[0]).localeCompare(nm(b[0]))).map(([pid, L]) => { const d = L.filter(x => x.s.done).length, l = L.filter(x => x.s.late).length; return `<div class="it" style="cursor:default"><span class="t"><b>${e(nm(pid))}</b><small style="white-space:normal">${L.map(x => e(x.it.t) + (x.s.done ? ' ✓' : x.s.late ? ' · late' : '')).join(' · ')}</small></span><b style="color:${l ? 'var(--rd)' : 'var(--gr)'}">${d} of ${L.length}</b></div>`; }).join('') || '<p class="empty">No one has started yet.</p>'}</div>`; }
    if(tab === 'item') h += `<div class="card">${(D.all || []).map(it => { const L = recs.filter(x => x.it.id === it.id), d = L.filter(x => x.s.done).length, l = L.filter(x => x.s.late).length;
        return `<a class="it" href="#learn/edit/${e(it.id)}"><span class="ico" style="color:var(--accent)">${ic(it.kind, 20)}</span><span class="t"><b style="white-space:normal">${e(it.t)}</b><small>${e(((D.FOR || []).find(f => f[0] === it.for) || [0, ''])[1])} · ${it.req ? 'Required · ' + it.within + ' days' : 'Recommended'}</small></span><b style="color:${l ? 'var(--rd)' : 'var(--ink)'}">${d} of ${L.length} done${l ? ' · ' + l + ' late' : ''}</b></a>`; }).join('') || '<p class="empty">Nothing added yet.</p>'}</div><p class="note">Counts start when an item reaches someone: the first time they open the Hub after it’s added.</p>`;
    return h; }

  /* ---------- routes ---------- */
  function route(a, b, c, d){ if(!on()) return head('Learning') + '<div class="card"><p class="empty">Learning isn’t switched on yet.</p></div>';
    /* fresh each time a list opens after a while (items added since, replies) */
    if(D && (!a || a === 'review') && Date.now() - (D._at || 0) > (a === 'review' ? 3000 : 20000)) setTimeout(() => load(true), 0);
    if(!a) return list(); if(a === 'add') return editor(null); if(a === 'edit') return editor(b); if(a === 'review') return review(b);
    if(a === 'i'){ if(c === 'v') return video(b, d); if(c === 'p') return prompts(b); if(c === 'fu') return followUp(b); return item(b); }
    return list(); }

  /* ---------- taps ---------- */
  const upd = (id, f) => { const r = (D.prog[id] = Object.assign({}, D.prog[id])); f(r); };
  document.addEventListener('click', ev => { const t = ev.target.closest && ev.target.closest('[data-lnvdone],[data-lnsend],[data-lnfu],[data-lnfus],[data-lnsc],[data-lnfp],[data-lnfill],[data-lnfsave],[data-lnfdel],[data-lnrev],[data-lnreply],[data-lnrsend],[data-lncert],[data-lnfc],[data-lnspot]'); if(!t || !D) return; const x = t.dataset;
    if(x.lnvdone){ const [id, vid] = x.lnvdone.split('|'), it = itemOf(id), v = it && it.vids.find(y => y.id === vid); if(!v) return; const ans = [...document.querySelectorAll('[data-lnq]')].map(i => i.value.trim()), use = (document.querySelector('[data-lnuse]') || {}).value || '';
      t.disabled = true; api({action: 'vdone', id, vid, ans, use}).then(() => { upd(id, r => { r.v = Object.assign({}, r.v); r.v[vid] = Object.assign({}, r.v[vid], {done: Date.now(), ans, use}); });
        const i = it.vids.indexOf(v), last = i === it.vids.length - 1; if(it.pr === 'none' && it.vids.every(y => ((P(id).v || {})[y.id] || {}).done)) upd(id, r => { r.done = Date.now(); });
        location.hash = it.kind === 'set' && !last ? `${base()}/i/${id}/v/${it.vids[i + 1].id}` : it.pr !== 'none' && !P(id).done ? `${base()}/i/${id}/p` : `${base()}/i/${id}`; if(it.pr === 'none') render(); }).catch(err => { t.disabled = false; say(err.message); }); return; }
    if(x.lnsc){ document.querySelectorAll('[data-lnsc]').forEach(b => b.classList.toggle('on', b === t)); return; }
    if(x.lnfu){ const [n] = x.lnfu.split('|'); document.querySelectorAll(`[data-lnfu^="${n}|"]`).forEach(b => b.classList.toggle('on', b === t)); return; }
    if(x.lnsend){ const id = x.lnsend, p = {}; document.querySelectorAll('[data-lnp]').forEach(i => { p[i.dataset.lnp] = i.value.trim(); }); p.three = [...document.querySelectorAll('[data-lnp3]')].map(i => i.value.trim()); const sc = document.querySelector('[data-lnsc].on'); if(sc) p.useful = +sc.dataset.lnsc;
      t.disabled = true; api({action: 'prompts', id, p, cert: CERT || ''}).then(() => { CERT = ''; upd(id, r => { r.p = p; r.done = Date.now(); const it = itemOf(id); if(it.fu && p.three.filter(Boolean).length) r.fuDue = add(D.t, (+p.fu || 3) * 7); }); say('Sent'); D._at = 0; location.hash = base(); }).catch(err => { t.disabled = false; say(err.message); }); return; }
    if(x.lnfus){ const id = x.lnfus, n = ((P(id).p || {}).three || []).filter(Boolean).length, r0 = Array.from({length: n}, (_, i) => { const b = document.querySelector(`[data-lnfu^="${i}|"].on`); return b ? b.dataset.lnfu.split('|')[1] : ''; }), ch = (document.querySelector('[data-lnch]') || {}).value || '';
      t.disabled = true; api({action: 'fu', id, r: r0, ch}).then(() => { upd(id, r => { r.fua = {r: r0, ch, at: Date.now()}; }); say('Sent'); D._at = 0; location.hash = base(); }).catch(err => { t.disabled = false; say(err.message); }); return; }
    if(x.lnfc){ readF(); F[x.lnfc] = !F[x.lnfc]; if(x.lnfc === 'req' && !F.req) F.kpi = false; render(); return; }
    if(x.lnspot !== undefined){ const v = !D.spot; api({action: 'spot', on: v}).then(() => { D.spot = v; render(); }).catch(err => say(err.message)); return; }
    if(x.lnfp){ readF(); const [k, v] = x.lnfp.split('|'); F[k] = v; if(k === 'kind'){ F.vids = F.vids.slice(0, v === 'video' ? 1 : 40); } render(); return; }
    if(x.lnfill !== undefined){ fill(); return; }
    if(x.lnfsave !== undefined){ readF(); if(F.kind !== 'course' && !F.vids.length) fill(); readF(); const b = Object.assign({}, F, {action: 'save', id: F._id || undefined, vids: F.vids.map(v => Object.assign({}, v, {q: (v.q || []).filter(Boolean)}))});
      t.disabled = true; api(b).then(j => { say(F._id ? 'Saved' : j.told ? `Added · told ${j.told}` : 'Added'); F = null; D = null; location.hash = '#learn'; load(true); }).catch(err => { t.disabled = false; say(err.message); }); return; }
    if(x.lnfdel){ if(!confirm('Remove this from Learning? Answers already sent are kept.')) return; api({action: 'del', id: x.lnfdel}).then(() => { F = null; D = null; location.hash = '#learn'; load(true); }).catch(err => say(err.message)); return; }
    if(x.lnrev){ const [pid, id, what] = x.lnrev.split('|'); t.disabled = true; api({action: 'rev', pid, id, what}).then(() => { const r = D.progAll[pid][id]; r[what === 'fu' ? 'fuRev' : 'rev'] = {by: HD.me().name, at: Date.now()}; render(); }).catch(err => { t.disabled = false; say(err.message); }); return; }
    if(x.lnreply){ const box = document.querySelector(`[data-lnrbox="${x.lnreply}"]`); if(box) box.innerHTML = `<textarea class="in ln-ta" rows="2" style="margin-top:8px" data-lnrt placeholder="Your reply"></textarea><button class="btn sm" style="margin-top:6px" data-lnrsend="${e(x.lnreply)}">Send the reply</button>`; return; }
    if(x.lnrsend){ const [pid, id, what] = x.lnrsend.split('|'), text = (t.parentNode.querySelector('[data-lnrt]') || {}).value || ''; t.disabled = true;
      api({action: 'reply', pid, id, what, text}).then(() => { const r = D.progAll[pid][id]; r.reply = {by: HD.me().name, at: Date.now(), text}; r[what === 'fu' ? 'fuRev' : 'rev'] = {by: HD.me().name, at: Date.now()}; say('Reply sent'); render(); }).catch(err => { t.disabled = false; say(err.message); }); return; }
    if(x.lncert){ const [pid, id] = x.lncert.split('|'); hub.api('learncert?pid=' + encodeURIComponent(pid) + '&id=' + encodeURIComponent(id)).then(r => { const m = /^data:([^;]+);base64,(.*)$/.exec(r.d || ''); if(!m) return; const b = atob(m[2]), u8 = new Uint8Array(b.length); for(let i = 0; i < b.length; i++) u8[i] = b.charCodeAt(i); window.open(URL.createObjectURL(new Blob([u8], {type: m[1]})), '_blank', 'noopener'); }).catch(err => say(err.message)); return; }
  });
  let CERT = '';
  document.addEventListener('change', ev => { const t = ev.target; if(!D) return; const x = t.dataset || {};
    if(x.lntick){ const id = x.lntick, onn = t.checked; api({action: 'tick', id, on: onn}).then(() => { upd(id, r => { if(onn) r.done = Date.now(); else delete r.done; }); render(); }).catch(err => { t.checked = !onn; say(err.message); }); return; }
    if(x.lnsec){ const [id, i] = x.lnsec.split('|'), onn = t.checked; api({action: 'sec', id, i: +i, on: onn}).then(() => { upd(id, r => { r.s = Object.assign({}, r.s); if(onn) r.s[i] = Date.now(); else delete r.s[i]; }); render(); }).catch(err => { t.checked = !onn; say(err.message); }); return; }
    if(x.lnf === 'for' || x.lnf === 'pr' || x.lnf === 'within'){ readF(); if(F.for === 'par:all') F.pr = 'none'; else if(/^stu:/.test(F.for) && x.lnf === 'for') F.pr = 'student'; else if(x.lnf === 'for' && F.pr === 'student') F.pr = 'staff'; render(); return; }
    if(t.id === 'lnCert' && t.files[0]){ const f = t.files[0], L = document.getElementById('lnCertL'), done = d => { CERT = d; if(L){ L.textContent = '✓ ' + f.name + ' · change'; L.classList.add('has'); } };
      if(f.type === 'application/pdf'){ if(f.size > 650000) return say('That PDF is too large. Take a photo instead.'); const r = new FileReader(); r.onload = () => done(r.result); r.readAsDataURL(f); return; }
      const img = new Image(), u = URL.createObjectURL(f); img.onload = () => { const k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); done(c.toDataURL('image/jpeg', .72)); }; img.src = u; } });

  /* ---------- elsewhere: Needs attention, a student's Home, the More pages ---------- */
  function lines(){ if(!on()) return []; if(!D){ load(); return []; } const out = [], I = items().map(it => ({it, s: st(it, P(it.id))})), late = I.filter(x => x.it.req && x.s.late), q = revCount();
    if(late.length) out.push({w: 0, g: 'learnlate', s: {name: `Learning · ${late.length} overdue`}, sub: late.slice(0, 3).map(x => x.it.t).join(', '), href: '#learn', ico: 'clock', col: '--rd'});
    if(q) out.push({w: -1, g: 'learnrev', s: {name: `${q} Learning answer${q === 1 ? '' : 's'} to review`}, sub: 'Staff, students and parents', href: '#learn/review', ico: 'docs', col: '--am'});
    return out; }
  function homeCard(){ if(!on() || (HD.me() || {}).role !== 'student') return ''; if(!D){ load(); return ''; } const L = items().map(it => ({it, s: st(it, P(it.id))})).filter(x => x.it.req && !x.s.done); if(!L.length) return '';
    return `<div class="h2">To learn</div><div class="card">${L.slice(0, 3).map(x => row(x.it, x.s, dueTxt(x.s))).join('')}</div>`; }
  const moreRow = () => on() ? `<a class="it" href="${base()}"><span class="t"><b>Learning</b><small>${D ? (items().filter(it => it.req && !st(it, P(it.id)).done).length || 'Nothing') + ' to do' : 'Courses and videos'}</small></span><span class="chev">›</span></a>` : '';
  const CSS = `.ln-k{display:inline-block;font-size:10px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;background:var(--surface2,#eef3fa);color:var(--accent);border-radius:5px;padding:1px 6px;margin-right:6px}
.ln-bar{display:block;height:6px;border-radius:4px;background:var(--line);margin:6px 0 2px;overflow:hidden}.ln-bar i{display:block;height:100%;background:var(--accent);border-radius:4px}.ln-bar.big{height:8px;margin:0 0 0}
.ln-n{display:inline-grid;place-items:center;width:24px;height:24px;border-radius:50%;border:2px solid var(--line);font-size:12px;font-weight:800;color:var(--muted);flex:none}.ln-n.on{border-color:var(--accent);color:var(--accent)}
.ln-vid{position:relative;width:100%;aspect-ratio:16/9;background:#0b1b33;border-radius:14px;overflow:hidden;margin:0 0 6px}.ln-vid iframe,#lnYT{position:absolute;inset:0;width:100%;height:100%;border:0}
.ln-out{position:absolute;inset:0;display:flex;flex-direction:column;gap:8px;align-items:center;justify-content:center;color:#fff;text-decoration:none;font-weight:700;text-align:center;padding:12px}
.ln-ta{min-height:64px!important;height:auto}
.ln-w{display:flex;justify-content:space-between;gap:8px;font-size:12.5px;font-weight:700;color:var(--muted);margin:0 0 12px}
.ln-up{display:block;border:1.5px dashed var(--line);border-radius:12px;padding:14px;text-align:center;color:var(--muted);font-size:13px;font-weight:700;cursor:pointer;margin:8px 0}.ln-up.has{border-style:solid;border-color:var(--gr);color:var(--gr)}
.ln-sc .chip,.ln-fu .chip{flex:1;justify-content:center;text-align:center}.ln-sc,.ln-fu{display:flex;gap:6px;margin:0 0 10px}
.ln-seg{display:flex;gap:4px;background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:3px;margin:0 0 12px}.ln-seg a{flex:1;text-align:center;padding:8px 4px;border-radius:9px;font-weight:700;font-size:13.5px;color:var(--ink);text-decoration:none}.ln-seg a.on{background:var(--accent);color:var(--on,#fff)}
.ln-st{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:0 0 12px}.ln-st>div{background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:10px 12px}.ln-st b{display:block;font-size:22px}.ln-st small{color:var(--muted);font-size:12px}`;
  if(typeof document !== 'undefined' && !document.getElementById('lnCss')){ const s0 = document.createElement('style'); s0.id = 'lnCss'; s0.textContent = CSS; document.head.appendChild(s0); }
  return {on, route, load, lines, homeCard, moreRow, st, ytId, reset: () => { D = null; F = null; }};
})();

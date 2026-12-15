/* Cambridge schools in Malawi, from "Cambridge Schools Malawi – LHQ Working Directory" (25 Oct 2026).
   Used for the School dropdowns. n = name shown, a = area, k = other names (found by search). Edit freely. */
(typeof window !== 'undefined' ? window : globalThis).SCHOOLS = [
 {a:'Lilongwe', n:'The Lilongwe Academy International School', k:'Lilongwe Academy'},
 {a:'Lilongwe', n:'Lilongwe Private School'},
 {a:'Lilongwe', n:'Sapitwa International School', k:'Sapitwa International Academy'},
 {a:'Lilongwe', n:'Paramount International Academy'},
 {a:'Lilongwe', n:'Mount Sinai International School'},
 {a:'Lilongwe', n:"Eagle's Nest Christian Academy", k:'Eagles Nest'},
 {a:'Lilongwe', n:'Bambino Private Primary School', k:'Bambino Schools'},
 {a:'Lilongwe', n:'Bambino Private Secondary School', k:'Bambino Schools'},
 {a:'Lilongwe', n:'Bedir Star International High School', k:'Bedir Schools'},
 {a:'Lilongwe', n:'Good Shepherd International Schools'},
 {a:'Lilongwe', n:"Lili's International School", k:"Lili's Montessori School Lilis"},
 {a:'Lilongwe', n:'Sparrows Christian Academy'},
 {a:'Lilongwe', n:'Edge View International Academy', k:'Edgeview'},
 {a:'Lilongwe', n:'Dominion International High School'},
 {a:'Lilongwe', n:'Acacia International School', k:'Acacia Academy'},
 {a:'Blantyre & Limbe', n:'Central High International School'},
 {a:'Blantyre & Limbe', n:"St Patrick's International School", k:'Saint Patricks'},
 {a:'Blantyre & Limbe', n:'Hillview International School'},
 {a:'Blantyre & Limbe', n:"St Andrew's International High School", k:'Saint Andrews'},
 {a:'Blantyre & Limbe', n:'Blantyre Baptist Academy'},
 {a:'Blantyre & Limbe', n:'Joyce Banda Foundation Schools'},
 {a:'Blantyre & Limbe', n:'Kalibu Academy'},
 {a:'Blantyre & Limbe', n:"God's Grace Academy", k:'Gods Grace'},
 {a:'Blantyre & Limbe', n:'Growing Star Montessori'},
 {a:'Blantyre & Limbe', n:'Jill Schools International'},
 {a:'Blantyre & Limbe', n:"St Patrick's Academy", k:'Saint Patricks'},
 {a:'Blantyre & Limbe', n:'Phoenix International School', k:'Phoenix International Primary School'},
 {a:'Kasungu', n:'Kamuzu Academy'},
 {a:'Mzuzu', n:'Mzuzu Academy'},
 {a:'Zomba', n:'Sir Harry Johnston International School'},
 {a:'Zomba', n:'Zomba Private Primary and Secondary School'},
 {a:'Other', n:'Lady Bird International'},
 {a:'Other', n:'Riverside School'},
 {a:'Other', n:'Beehive Primary School'},
 {a:'Other', n:'Nyasa International Academy'},
 {a:'Other', n:'Kasasa Primary'},
 {a:'Other', n:'Maranatha School'},
 {a:'Other', n:'Jamia Islamia Secondary School (Boys)'},
 {a:'Other', n:'Jamia Islamia Secondary School (Girls)'}
];
(typeof window !== 'undefined' ? window : globalThis).schoolMatch = (s, q) => { const t = (s.n + ' ' + (s.k||'') + ' ' + s.a).toLowerCase().replace(/[’']/g,'');
  return String(q||'').toLowerCase().replace(/[’']/g,'').split(/\s+/).filter(Boolean).every(w=>t.includes(w)); };

/* One school list for the whole Hub (Mockup 56 frame 4, approved 15 Dec 2026): the Director's list in Settings › Lists › Schools
   (lhq_settings.schools.L), or the built-in list above until it is first edited. Every school field suggests from it; a school typed
   that isn't on it waits for the Director to add it, or to mark it as the same as one on the list (the records then follow). */
(function(G){
  const nk = s => String(s || '').trim().toLowerCase().replace(/[’']/g, '').replace(/\s+/g, ' ');
  const list = set => ((set && set.schools && Array.isArray(set.schools.L)) ? set.schools.L : G.SCHOOLS || []).filter(x => x && x.n);
  const names = set => list(set).map(x => x.n);
  const known = (set, name) => { const k = nk(name); return !k || list(set).some(x => nk(x.n) === k || (x.k && nk(x.k).split(/\s*,\s*/).includes(k))); };
  /* typed schools not on the list: [{n, k, from: [{who, where}]}], from the given records ({school, who, where}) */
  function pending(set, recs){ const ign = new Set(((set && set.schools) || {}).ign || []), by = new Map();
    (recs || []).forEach(r => { const n = String(r.school || '').trim(), k = nk(n); if(!k || ign.has(k) || known(set, n)) return; if(!by.has(k)) by.set(k, {n, k, from: []}); by.get(k).from.push({who: r.who || '', where: r.where || ''}); });
    return [...by.values()].sort((a, b) => b.from.length - a.from.length || a.n.localeCompare(b.n)); }
  G.SCHOOLLIST = {nk, list, names, known, pending};
})(typeof window !== 'undefined' ? window : globalThis);

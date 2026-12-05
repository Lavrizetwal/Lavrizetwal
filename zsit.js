/* ══════════════════════════════════════════════════════════════
   ZETWAL — SITIYASYON JOUNEN AN : pastille + carte d'accueil
   Une situation par jour à 10 h (Port-au-Prince). Ce script ne montre qu'un rappel discret qui mène à sitiyasyon.html :
   - carte dans #zs-card (accueil) ; - pastille en bas à droite sur les autres pages (fermable pour la journée).
   Aucun jeu ici ; réponse et statistiques sont gérées par sitiyasyon.html et le serveur (zs_get / zs_answer).
   ══════════════════════════════════════════════════════════════ */
(function(){
'use strict';
if(window.__zsit) return; window.__zsit = 1;
if(/sitiyasyon\.html/.test(location.pathname)) return;
var SB = 'https://mzwibzvdcwapqrtbhxox.supabase.co';
var ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im16d2lienZkY3dhcHFydGJoeG94Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYxNzcxNTIsImV4cCI6MjA5MTc1MzE1Mn0.utazGnMswFOiArB66kfok7n2ds1Zr2wyVBRYVOFRT6c';
var T = {
  ht:{ t:'Sitiyasyon jounen an', lv:'Nivo', go:'Jwe kounye a', done:'Ou deja reponn jodi a. Tounen a 10 è pou yon nouvo.', seen:' moun te deja reponn', tmr:'Demen : nivo', pill:'Sitiyasyon jounen an', x:'Fèmen', rw:'Bon repons = {n} jeton jwèt', more:'Jwe lòt sitiyasyon nan Edu' },
  fr:{ t:'La situation du jour', lv:'Niveau', go:'Jouer maintenant', done:'Tu as déjà répondu aujourd\'hui. Reviens à 10 h pour une nouvelle.', seen:' personnes ont déjà répondu', tmr:'Demain : niveau', pill:'Situation du jour', x:'Fermer', rw:'Bonne réponse = {n} jetons de jeu', more:'Jouer d\'autres situations dans Edu' },
  en:{ t:'Today\'s situation', lv:'Level', go:'Play now', done:'You already answered today. Come back at 10 am for a new one.', seen:' people already answered', tmr:'Tomorrow: level', pill:'Today\'s situation', x:'Close', rw:'Right answer = {n} game tokens', more:'Play more situations in Edu' }
};
var LG = (document.documentElement.lang || 'ht').slice(0,2).toLowerCase(); if(!T[LG]) LG = 'en';
function tt(k){ return T[LG][k]; }
function sget(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
function sset(k,v){ try{ localStorage.setItem(k,v); }catch(e){} }
function seed(){ var s = sget('zs:seed'); if(!s){ s = Math.random().toString(36).slice(2,14) + Date.now().toString(36); sset('zs:seed', s); } return s; }
function el(t, c, x){ var e = document.createElement(t); if(c) e.className = c; if(x != null) e.textContent = x; return e; }
function css(){
  if(document.getElementById('zs-css')) return;
  var s = document.createElement('style'); s.id = 'zs-css';
  s.textContent =
  '.zs-c{max-width:760px;margin:28px auto;padding:18px 20px;border:1px solid rgba(212,175,55,.5);border-radius:16px;background:rgba(20,35,79,.55);color:inherit;text-align:center}'+
  '.zs-c h3{font:600 1.5rem/1.15 "Cormorant Garamond",Georgia,serif;margin:0 0 6px}'+
  '.zs-c p{margin:6px 0;font-size:.88rem;opacity:.85}'+
  '.zs-b{display:inline-block;margin-top:10px;font:700 .85rem system-ui,sans-serif;padding:10px 20px;border-radius:12px;background:#D4AF37;color:#1b1503;text-decoration:none}'+
  '.zs-b:focus-visible{outline:2px solid #fff;outline-offset:2px}'+
  '.zs-p{position:fixed;right:max(12px,env(safe-area-inset-right,0px));bottom:max(14px,env(safe-area-inset-bottom,0px));z-index:2147480900;display:inline-flex;align-items:center;gap:4px;border-radius:99px;border:1px solid #D4AF37;background:#14234F;color:#F0D98A;box-shadow:0 8px 24px rgba(0,0,0,.45)}'+
  '.zs-p a{display:inline-flex;gap:8px;align-items:center;font:700 13px system-ui,sans-serif;padding:9px 6px 9px 14px;color:inherit;text-decoration:none}'+
  '.zs-p button{border:0;background:transparent;color:inherit;font:700 16px system-ui,sans-serif;padding:6px 12px 6px 6px;cursor:pointer}'+
  '.zs-p a:focus-visible,.zs-p button:focus-visible{outline:2px solid #fff;outline-offset:2px;border-radius:99px}';
  document.head.appendChild(s);
}
async function run(){
  var g;
  try{
    var r = await fetch(SB + '/rest/v1/rpc/zs_get', { method:'POST', headers:{ 'Content-Type':'application/json', 'apikey':ANON, 'Authorization':'Bearer ' + ANON }, body:JSON.stringify({ p_seed:seed() }) });
    if(!r.ok) return; g = await r.json();
  }catch(e){ return; }
  if(!g || !g.on) return;
  if(g.answered) sset('zs:done', g.day);
  var done = sget('zs:done') === g.day, stars = '★'.repeat(g.lv) + '☆'.repeat(5 - g.lv);
  css();
  var card = document.getElementById('zs-card');
  if(card){
    card.textContent = ''; var c = el('div', 'zs-c');
    c.appendChild(el('h3', '', '🕵️ ' + tt('t'))); c.appendChild(el('p', '', tt('lv') + ' ' + g.lv + '/5 · ' + stars));
    if(done){ c.appendChild(el('p', '', tt('done'))); if(g.next_lv) c.appendChild(el('p', '', tt('tmr') + ' ' + g.next_lv)); }
    else {
      if(g.reward && g.earn && g.earn !== 'no') c.appendChild(el('p', '', '🎟️ ' + tt('rw').replace('{n}', g.reward)));
      var n = g.stats && g.stats.n; if(n >= 5) c.appendChild(el('p', '', n + tt('seen')));
      var a = el('a', 'zs-b', tt('go')); a.href = 'sitiyasyon.html'; c.appendChild(a);
    }
    var m = el('a', 'zs-m', tt('more')); m.href = 'edu.html#/e/s'; m.style.cssText = 'display:block;margin-top:12px;font-size:.8rem;opacity:.8;color:inherit'; c.appendChild(m);
    card.appendChild(c); card.hidden = false; return;
  }
  if(done || sget('zs:hide') === g.day) return;
  var p = el('div', 'zs-p'), a2 = el('a', '', '🕵️ ' + tt('pill') + ' · ' + tt('lv') + ' ' + g.lv); a2.href = 'sitiyasyon.html';
  var x = el('button', '', '×'); x.type = 'button'; x.setAttribute('aria-label', tt('x')); x.onclick = function(){ sset('zs:hide', g.day); p.remove(); };
  p.appendChild(a2); p.appendChild(x); document.body.appendChild(p);
}
function boot(){ setTimeout(function(){ run().catch(function(){}); }, 3500); }
if(document.readyState === 'complete') boot(); else window.addEventListener('load', boot);
})();

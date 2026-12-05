/* ══════════════════════════════════════════════════════════════
   ZETWAL — « LE SAVAIS-TU ? » (fenêtre de 4 heures)
   6 fois par jour (fenêtres 00-04, 04-08, 08-12, 12-16, 16-20, 20-24, heure de Port-au-Prince),
   une petite fenêtre s'affiche sur la page ouverte : une phrase de connaissance tirée d'un article
   Zetwal Edu, ou (fenêtres 08-12 et 20-24) un paradoxe. Aucun gain, aucun compte requis, rien à envoyer au serveur.
   Le même contenu est proposé sur toutes les pages pendant une même fenêtre ; une seule apparition par fenêtre.
   Textes : edu-savais-<langue>.json (phrases) et edu-enigmes*.js (paradoxes), chargés à la demande.
   <script src="zsavais.js" defer></script>  ·  data-mode="pill" = pastille discrète au lieu de la fenêtre
   (pages de jeu en cours).
   ══════════════════════════════════════════════════════════════ */
(function(){
'use strict';
if(window.__zs) return; window.__zs = 1;

var ME = document.currentScript, PILL_ONLY = !!(ME && ME.getAttribute('data-mode') === 'pill');
var BASE = (ME && ME.src) ? ME.src.replace(/[^\/]*$/, '') : '';
var LI = { ht:0, fr:1, en:2, ru:3 };
var PARADOX_SLOTS = { 2:1, 5:1 };
var T = {
  ht:{ fact:'Èske w te konnen ?', par:'Paradòks', sub:'Zetwal Edu', read:'Li atik la', more:'Plis paradòks', reveal:'Wè eksplikasyon an', why:'Eksplikasyon',
       close:'Fèmen', note:'Yon fenèt chak 4 è (6 fwa pa jou). Pa gen jeton nan sa a : se sèlman pou aprann.', pill:'Èske w te konnen ?', pillp:'Yon paradòks' },
  fr:{ fact:'Le savais-tu ?', par:'Paradoxe', sub:'Zetwal Edu', read:"Lire l'article", more:'Plus de paradoxes', reveal:"Voir l'explication", why:'Explication',
       close:'Fermer', note:'Une fenêtre toutes les 4 h (6 par jour). Pas de jetons ici : juste pour apprendre.', pill:'Le savais-tu ?', pillp:'Un paradoxe' },
  en:{ fact:'Did you know?', par:'Paradox', sub:'Zetwal Edu', read:'Read the article', more:'More paradoxes', reveal:'Show the explanation', why:'Explanation',
       close:'Close', note:'A window every 4 h (6 a day). No tokens here: just for learning.', pill:'Did you know?', pillp:'A paradox' },
  ru:{ fact:'А ты знал?', par:'Парадокс', sub:'Zetwal Edu', read:'Читать статью', more:'Больше парадоксов', reveal:'Показать пояснение', why:'Пояснение',
       close:'Закрыть', note:'Окно каждые 4 ч (6 раз в день). Жетонов здесь нет: только чтобы узнавать новое.', pill:'А ты знал?', pillp:'Парадокс' }
};
function lg(){ var l = (document.documentElement.lang || '').slice(0,2).toLowerCase(); return LI[l] != null ? l : 'ht'; }
function tt(k){ return (T[lg()] || T.ht)[k]; }
function sget(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
function sset(k,v){ try{ localStorage.setItem(k,v); }catch(e){} }
function pickL(x){ return Array.isArray(x) ? (x[LI[lg()]] || x[0]) : x; }
function loadScript(src){ return new Promise(function(res,rej){ var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }

/* ── Fenêtre courante (heure de Port-au-Prince) ─────────────── */
function winNow(){
  var f = new Intl.DateTimeFormat('en-GB', { timeZone:'America/Port-au-Prince', hourCycle:'h23', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', second:'2-digit' });
  var o = {}; f.formatToParts(new Date()).forEach(function(p){ o[p.type] = p.value; });
  var h = +o.hour, m = +o.minute, s = +o.second, slot = Math.floor(h / 4);
  var left = ((slot + 1) * 4 * 3600) - (h * 3600 + m * 60 + s);
  return { key:o.year + '-' + o.month + '-' + o.day, slot:slot, num:Math.floor(Date.UTC(+o.year, +o.month - 1, +o.day) / 864e5), ms:left * 1000 };
}
function gcd(a,b){ while(b){ var t = a % b; a = b; b = t; } return a; }
function pickIndex(win, n){ /* même contenu sur toutes les pages, change à chaque fenêtre, sans répétition proche */
  var stride = 31; while(gcd(stride, n) !== 1) stride++;
  return ((win.num * 6 + win.slot) * stride) % n;
}

/* ── Interface ─────────────────────────────────────────────── */
var MODAL = null, PILL = null, TIMER = null, CUR = null;
function css(){
  if(document.getElementById('zs-css')) return;
  var s = document.createElement('style'); s.id = 'zs-css';
  s.textContent =
  '.zs-mask{position:fixed;inset:0;z-index:2147481500;display:grid;place-items:center;padding:16px;background:rgba(5,9,22,.55);backdrop-filter:blur(3px);font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}'+
  '.zs-box{width:min(540px,100%);max-height:calc(100dvh - 32px);overflow:auto;border-radius:18px;background:#0E1B33;color:#F2F4FA;border:1px solid rgba(125,211,252,.55);box-shadow:0 30px 70px -20px rgba(0,0,0,.8);padding:20px 20px 16px;animation:zsin .28s ease-out}'+
  '@keyframes zsin{from{opacity:0;transform:translateY(14px) scale(.98)}to{opacity:1;transform:none}}'+
  '@media(prefers-reduced-motion:reduce){.zs-box{animation:none}}'+
  '.zs-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px}'+
  '.zs-h{font:700 18px/1.2 Georgia,"Times New Roman",serif;margin:0;color:#7DD3FC}'+
  '.zs-chip{font-size:12px;font-weight:600;padding:3px 10px;border-radius:99px;background:rgba(125,211,252,.14);color:#BAE6FD;border:1px solid rgba(125,211,252,.35)}'+
  '.zs-t{font:700 15px/1.4 system-ui,sans-serif;margin:10px 0 6px;color:#E0F2FE}'+
  '.zs-x{font:500 17px/1.6 Georgia,"Times New Roman",serif;margin:4px 0 6px;color:#fff}'+
  '.zs-r{margin:10px 0 0;padding:12px 14px;border-radius:12px;background:rgba(125,211,252,.1);border:1px solid rgba(125,211,252,.3);font-size:15px;line-height:1.6;color:#E6EEFB}'+
  '.zs-r strong{color:#BAE6FD}'+
  '.zs-foot{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-top:14px}'+
  '.zs-note{font-size:12px;color:#9AA4C2;flex:1 1 220px}.zs-btns{display:flex;gap:8px;flex-wrap:wrap}'+
  '.zs-b{font:700 14px system-ui,sans-serif;padding:9px 16px;border-radius:10px;border:1px solid #7DD3FC;background:#7DD3FC;color:#06233A;cursor:pointer;text-decoration:none;display:inline-block}'+
  '.zs-b.s{background:transparent;color:#BAE6FD}.zs-b:focus-visible{outline:2px solid #fff;outline-offset:2px}'+
  '.zs-pill{position:fixed;left:max(12px,env(safe-area-inset-left,0px));bottom:max(14px,env(safe-area-inset-bottom,0px));z-index:2147480900;display:inline-flex;gap:8px;align-items:center;font:700 13px system-ui,sans-serif;padding:9px 14px;border-radius:99px;border:1px solid #7DD3FC;background:#0E1B33;color:#BAE6FD;cursor:pointer;box-shadow:0 10px 26px -8px rgba(0,0,0,.6)}'+
  '.zs-pill:hover{background:#15305A}.zs-pill:focus-visible{outline:2px solid #fff;outline-offset:2px}';
  document.head.appendChild(s);
}
function el(tag, cls, txt){ var e = document.createElement(tag); if(cls) e.className = cls; if(txt != null) e.textContent = txt; return e; }
function hidePill(){ if(PILL){ PILL.remove(); PILL = null; } }
function onKey(e){ if(e.key === 'Escape'){ e.stopPropagation(); closeModal(); } }
function closeModal(){ if(MODAL){ MODAL.remove(); MODAL = null; } document.removeEventListener('keydown', onKey, true); }

function openModal(){
  if(!CUR || MODAL) return; hidePill(); css();
  sset('zs:seen', CUR.win.key + ':' + CUR.win.slot);
  var mask = el('div', 'zs-mask'), box = el('div', 'zs-box'), isP = CUR.kind === 'par';
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'zs-h');
  var top = el('div', 'zs-top'), h = el('h2', 'zs-h', (isP ? '♾️ ' : '💡 ') + tt(isP ? 'par' : 'fact')); h.id = 'zs-h'; top.appendChild(h);
  top.appendChild(el('span', 'zs-chip', isP ? tt('sub') : (CUR.u || tt('sub'))));
  box.appendChild(top);
  box.appendChild(el('div', 'zs-t', (isP && CUR.ic ? CUR.ic + ' ' : '') + CUR.t));
  box.appendChild(el('p', 'zs-x', CUR.x));
  var revealBtn = null;
  if(isP){
    var rv = el('div', 'zs-r'); rv.hidden = true; rv.appendChild(el('strong', '', tt('why') + ' : ')); rv.appendChild(document.createTextNode(CUR.r)); box.appendChild(rv);
    revealBtn = el('button', 'zs-b', tt('reveal')); revealBtn.type = 'button';
    revealBtn.onclick = function(){ rv.hidden = false; revealBtn.hidden = true; };
  }
  var foot = el('div', 'zs-foot'); foot.appendChild(el('span', 'zs-note', tt('note')));
  var btns = el('div', 'zs-btns');
  if(revealBtn) btns.appendChild(revealBtn);
  var a = el('a', 'zs-b s', isP ? tt('more') : tt('read')); a.href = BASE + 'edu.html#/' + (isP ? 'e/p' : 'a/' + CUR.id);
  btns.appendChild(a);
  var cl = el('button', 'zs-b s', tt('close')); cl.type = 'button'; cl.onclick = closeModal; btns.appendChild(cl);
  foot.appendChild(btns); box.appendChild(foot); mask.appendChild(box);
  mask.addEventListener('click', function(e){ if(e.target === mask) closeModal(); });
  document.body.appendChild(mask); MODAL = mask;
  document.addEventListener('keydown', onKey, true); setTimeout(function(){ (revealBtn || cl).focus(); }, 60);
}
function showPill(){
  if(PILL || !CUR) return; css();
  PILL = el('button', 'zs-pill'); PILL.type = 'button';
  PILL.appendChild(el('span', '', CUR.kind === 'par' ? '♾️' : '💡')); PILL.appendChild(el('span', '', tt(CUR.kind === 'par' ? 'pillp' : 'pill')));
  PILL.onclick = openModal; document.body.appendChild(PILL);
}

/* ── Contenu ───────────────────────────────────────────────── */
async function content(win){
  if(PARADOX_SLOTS[win.slot]){
    if(!(window.ZE_ENIG && ZE_ENIG.P && ZE_ENIG.P.length > 20)){
      try{ await loadScript(BASE + 'edu-enigmes.js'); await loadScript(BASE + 'edu-enigmes2.js'); await loadScript(BASE + 'edu-enigmes3.js'); }catch(e){}
    }
    var P = (window.ZE_ENIG && ZE_ENIG.P) || [];
    if(P.length){ var p = P[pickIndex(win, P.length)]; return { kind:'par', ic:p.ic, t:pickL(p.t), x:pickL(p.s), r:pickL(p.r) }; }
  }
  var r = await fetch(BASE + 'edu-savais-' + lg() + '.json', { cache:'force-cache' });
  if(!r.ok) return null;
  var j = await r.json(), L = j && j.items; if(!L || !L.length) return null;
  var it = L[pickIndex(win, L.length)];
  return { kind:'fact', id:it.i, t:it.t, x:it.x, u:it.u };
}

/* ── Démarrage : une fois par chargement de page, puis à chaque fin de fenêtre ── */
function busy(){ var nt = document.documentElement.getAttribute('data-nt'); return !!document.querySelector('.zr-mask, #panel.open') || nt === 'wait' || nt === 'run'; } /* ne pas se superposer à l'énigme */
async function start(){
  clearTimeout(TIMER);
  var win = winNow();
  TIMER = setTimeout(function(){ closeModal(); hidePill(); start(); }, win.ms + 2500);
  if(sget('zs:seen') === win.key + ':' + win.slot) return;
  var c = null; try{ c = await content(win); }catch(e){}
  if(!c) return;
  c.win = win; CUR = c;
  if(PILL_ONLY){ showPill(); return; }
  var tries = 0;
  (function go(){
    if(MODAL) return;
    if(busy() && tries++ < 24){ setTimeout(go, 5000); return; }
    if(busy()){ showPill(); return; }
    openModal();
  })();
}
function boot(){ setTimeout(function(){ start().catch(function(){}); }, 9000); }
if(document.readyState === 'complete') boot(); else window.addEventListener('load', boot);
})();

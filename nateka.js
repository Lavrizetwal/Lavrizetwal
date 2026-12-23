/* ═══ ZETWAL — Nateka, l'assistante (accueil, Lavri, Shop, Taxi) ═══════════════════════════
   · Visiteur sans compte : Nateka (la coureuse de « La course vers la mort ») entre en marchant,
     se présente, demande le prénom, explique ce qu'on peut faire et guide la création du compte.
   · Panneau « Asistan » (pour tout le monde) : moteur 100 % local, sans IA et sans réseau :
     il connaît le contexte (connecté ou non, prénom, points, heure d'Haïti, mode enfant, historique),
     comprend le créole / français / anglais avec fautes de frappe, retient le sujet précédent
     (« e pri a ? »), propose lui-même les prochaines questions et les boutons d'action.
   · Rien n'est envoyé à un serveur. Mémoire locale : prénom, sujets demandés (localStorage).
   ► TOUS LES TEXTES SONT EN CRÉOLE, regroupés dans SAY (dialogue d'accueil) et INTENTS (réponses). */
(function(){
'use strict';
if(window.ZNat) return;
var D = document;
var PG = (function(){ var p = (location.pathname.split('/').pop() || '').replace(/\.html$/i, '').toLowerCase(); return (p === '' || p === 'index') ? 'index' : (/^(lavri|shop|taxi|edu|travay|games)$/.test(p) ? p : ''); })();
if(!PG) return;
var INJ = !D.getElementById('panel');   /* edu, travay, games : pas de panneau → Nateka le construit */
if(INJ && !D.body) return;
var HOME = PG === 'index';
var root = D.documentElement;

/* ── utilitaires ─────────────────────────────────────────────────────────── */
function lsg(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
function lss(k, v){ try{ localStorage.setItem(k, v); }catch(e){} }
function ssg(k){ try{ return sessionStorage.getItem(k); }catch(e){ return null; } }
function sss(k, v){ try{ sessionStorage.setItem(k, v); }catch(e){} }
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]; }); }
function $(s, r){ return (r || D).querySelector(s); }
var CALM = false; try{ CALM = matchMedia('(prefers-reduced-motion: reduce)').matches; }catch(e){}
function hhour(){ try{ if(window.ZHT && ZHT.hour) return ZHT.hour(); }catch(e){} return new Date(Date.now() - 5 * 3600e3).getUTCHours(); }
function minor(){ try{ if(window.ZMinor && ZMinor.active) return !!ZMinor.active(); }catch(e){} return lsg('zmin:b') === '1'; }
function salut(){ var h = hhour(); return h < 12 ? 'Bonjou' : (h < 18 ? 'Bon aprèmidi' : 'Bonswa'); }
function cleanName(v){
  v = String(v || '').replace(/\s+/g, ' ').trim();
  if(!v || v.length > 24 || /[0-9@\/\\:;<>{}\[\]()_=+*#$%^&|~`"]/.test(v) || /https?|www\./i.test(v)) return '';
  v = v.split(' ')[0];
  return v.charAt(0).toUpperCase() + v.slice(1);
}
function domAuth(){
  var wb = $('#who-btn'); if(!wb) return undefined;
  if(wb.style.display === 'none') return null;
  var nm = ($('#who-nm') || {}).textContent || '', pt = parseFloat((($('#who-pt') || {}).textContent || '').replace(',', '.')) || 0;
  return { user: { first: nm.trim() }, pts: pt, status: (($('#a-st') || {}).textContent || '').trim() };
}
function authState(){ if(!HOME) return domAuth(); var a = window.__zAuth; return a === undefined ? undefined : (a && a.user ? a : null); }
function myName(){ var a = authState(); if(a && a.user && cleanName(a.user.first)) return cleanName(a.user.first); return cleanName(lsg('zt-nat-name') || ''); }
function fmtPts(n){ n = Number(n) || 0; return (Math.round(n * 10) / 10).toFixed(1).replace(/\.0$/, ''); }
function badgeTxt(){ var t = $('#badge-t'); var s = t ? t.textContent.trim() : ''; if(!t && !HOME){ var o = storeOpen(); return o === true ? 'Magazen nou yo ouvri' : (o === false ? 'Magazen nou yo fèmen kounye a' : ''); } return /chajman/i.test(s) ? '' : s; }
function storeOpen(){ var K = window.ZPageKB; if(!HOME && K && typeof K.open === 'function'){ try{ return !!K.open(); }catch(e){} } var b = $('#badge'); if(!b) return null; var c = b.className || ''; if(/\bshut\b/.test(c)) return false; if(/\bopen\b/.test(c)) return true; return null; }

/* ── styles ──────────────────────────────────────────────────────────────── */
var css = ''
 + '.nt-stage{position:fixed;left:max(8px,env(safe-area-inset-left));bottom:calc(10px + env(safe-area-inset-bottom));z-index:955;width:min(94vw,360px);height:300px;pointer-events:none}'
 + '.nt-walker{position:absolute;left:48px;bottom:0;width:100px;height:200px;transform:translateX(-220px);pointer-events:auto;cursor:pointer;filter:drop-shadow(0 6px 8px rgba(0,0,0,.35))}'
 + '.nt-walker.go{transition:transform 3.6s linear}'
 + '.nt-walker.go.back{transition-duration:2.6s}'
 + '.nt-sprite{width:100px;height:200px;background:url(nateka-front-v2.png) 0 0/400px 200px no-repeat}'
 + '.nt-sprite.walk{background-image:url(nateka-walk-v2.png);background-size:800px 200px;animation:ntw .95s steps(8) infinite}'
 + '.nt-sprite.flip{transform:scaleX(-1)}'
 + '.nt-sprite.f1{background-position:-100px 0}.nt-sprite.f2{background-position:-200px 0}.nt-sprite.f3{background-position:-300px 0}'
 + '.nt-sprite.talk{animation:ntb .5s ease-in-out infinite alternate}'
 + '@keyframes ntw{to{background-position:-800px 0}}@keyframes ntb{to{transform:translateY(-3px)}}'
 + '.nt-bub{position:absolute;left:78px;bottom:178px;width:min(calc(94vw - 90px),290px);padding:12px 14px;border-radius:16px 16px 16px 4px;background:var(--surface,#fff);color:var(--ink,#111);'
 + 'border:1px solid var(--line-2,#ccc);box-shadow:0 10px 30px rgba(0,0,0,.28);font:500 .93rem/1.5 var(--sans,system-ui,sans-serif);pointer-events:auto;opacity:0;transform:translateY(8px) scale(.97);transition:opacity .25s,transform .25s}'
 + '.nt-bub.on{opacity:1;transform:none}'
 + '.nt-bub:after{content:"";position:absolute;left:18px;bottom:-8px;width:14px;height:14px;background:inherit;border-right:1px solid var(--line-2,#ccc);border-bottom:1px solid var(--line-2,#ccc);transform:rotate(45deg)}'
 + '.nt-who{font-size:.68rem;letter-spacing:.1em;text-transform:uppercase;color:var(--gold-ink,#a8791b);margin-bottom:4px;font-weight:700}'
 + '.nt-x{position:absolute;right:6px;top:4px;width:26px;height:26px;border:0;background:none;color:var(--ink-3,#777);font-size:18px;line-height:1;cursor:pointer;border-radius:50%}'
 + '.nt-x:hover{color:var(--ink,#000)}'
 + '.nt-txt{min-height:1.5em;padding-right:14px;white-space:pre-line}'
 + '.nt-row{display:flex;flex-wrap:wrap;gap:7px;margin-top:10px}'
 + '.nt-row button,.nt-row a,.nt-act{font:600 .8rem/1 var(--sans,system-ui,sans-serif);padding:10px 14px;border-radius:99px;border:1px solid var(--line-2,#bbb);background:none;color:var(--ink-2,#333);cursor:pointer;min-height:40px;text-decoration:none;display:inline-flex;align-items:center}'
 + '.nt-row .pri,.nt-act.pri{background:linear-gradient(135deg,#f0c14b,#d4a017);border-color:#b8860b;color:#1c1400}'
 + '.nt-row input{flex:1;min-width:0;padding:10px 12px;border-radius:10px;border:1px solid var(--line-2,#aaa);background:var(--bg,#fff);color:var(--ink,#111);font:inherit;font-size:16px}'
 + '.nt-av{width:40px;height:40px;border-radius:50%;flex-shrink:0;border:1.5px solid var(--gold,#d4a017);background:#f2e2c8 url(nateka-face.png) center top/cover no-repeat}'
 + '#ai-btn.nt-face{background:#f2e2c8 url(nateka-face.png) center top/cover no-repeat;border-color:var(--gold,#d4a017)}'
 + '#ai-btn.nt-face svg{opacity:0}'
 + '#ai-btn.nt-ping:after{content:"";position:absolute;inset:-5px;border-radius:50%;border:2px solid var(--gold,#d4a017);animation:ntp 1.6s ease-out 3}'
 + '@keyframes ntp{from{transform:scale(.85);opacity:1}to{transform:scale(1.4);opacity:0}}'
 + '.msg .nt-row{margin-top:8px}.msg .nt-act{min-height:36px;padding:8px 12px}'
 + '.msg.typing{opacity:.7}.msg.typing i{display:inline-block;width:6px;height:6px;margin:0 2px;border-radius:50%;background:currentColor;animation:ntd 1s infinite}'
 + '.msg.typing i:nth-child(2){animation-delay:.15s}.msg.typing i:nth-child(3){animation-delay:.3s}@keyframes ntd{50%{transform:translateY(-4px);opacity:.4}}'
 + '.nt3{position:fixed;z-index:1012;right:calc(min(410px,94vw) + 4px);bottom:env(safe-area-inset-bottom,0px);width:min(400px,calc(100vw - min(410px,94vw) - 8px));height:min(580px,80vh);pointer-events:none;opacity:0;visibility:hidden;transform:scale(.12) translateY(30px);'
 + 'transition:transform .62s cubic-bezier(.2,1.45,.4,1),opacity .28s ease,visibility 0s linear .62s}'
 + '.nt3.on{opacity:1;visibility:visible;transform:none;transition:transform .62s cubic-bezier(.2,1.45,.4,1),opacity .28s ease,visibility 0s}'
 + '.nt3-h{position:absolute;inset:0;cursor:pointer;pointer-events:auto;filter:drop-shadow(0 10px 14px rgba(0,0,0,.4));-webkit-tap-highlight-color:transparent}'
 + '.nt3-h.fb{background:url(nateka-front-v2.png) 0 0/auto 100% no-repeat;background-size:400% 100%;background-position:0 0;max-width:150px;margin:auto;left:0;right:0}'
 + '.nt3-h.fb.wv{animation:ntfb .7s steps(1) infinite}@keyframes ntfb{0%{background-position:33.33% 0}50%{background-position:66.66% 0}}'
 + '.nt3-h.ld:after{content:"";position:absolute;left:50%;bottom:30%;width:26px;height:26px;margin-left:-13px;border-radius:50%;border:3px solid rgba(255,255,255,.35);border-top-color:var(--gold,#d4a017);animation:nts .8s linear infinite}@keyframes nts{to{transform:rotate(360deg)}}'
 + '@media (max-width:640px){html.nt3-on .panel{height:min(76dvh,calc(100dvh - 210px))}'
 + '.nt3{right:auto;left:max(4px,env(safe-area-inset-left));bottom:min(76dvh,calc(100dvh - 210px));width:min(230px,62vw);height:190px}.nt3-h{filter:drop-shadow(0 -2px 8px rgba(0,0,0,.3))}}'
 + 'html.nt3-on .zp-bell,html.nt3-on .zxm-btn{opacity:0!important;pointer-events:none!important}'
 + '@media (prefers-reduced-motion:reduce){.nt3,.nt3.on{transition:opacity .2s;transform:none}.nt3-h.fb.wv{animation:none}}'
 + '@media (prefers-reduced-motion:reduce){.nt-walker.go{transition:none}.nt-sprite.walk,.nt-sprite.talk{animation:none}.nt-bub{transition:none}}'
 + '@media (max-width:520px){.nt-bub{font-size:.88rem}}';
var st = D.createElement('style'); st.textContent = css; D.head.appendChild(st);

/* ══ A. DIALOGUE D'ACCUEIL (visiteur sans compte) ═══════════════════════════ */
var SAY = {
  hello:  'Bonjou nouvo zanmi mwen, byenvini sou Zetwal !',
  me:     'Non mwen se Nateka, mwen se asistan ou.',
  ask:    'E ou menm, kijan w rele ?',
  nice:   function(n){ return 'Ravi di fè konesans ou, ' + n + ' !'; },
  noname: 'Pa gen pwoblèm, nou ka kontinye.',
  what:   'Kisa w vle fè jodi a ?',
  l1:     'Isit la ou ka achte epi peye anliy, kòmande manje, osinon yon taxi depi lakay ou.',
  l2:     'Oubyen tou, ou ka kòmande yon lesiv.',
  gate:   'Gen anpil bagay nou ka fè, men pou sa, ou dwe konekte.',
  later:  function(n){ return 'Pa gen pwoblèm' + (n ? ', ' + n : '') + ' ! Mwen la si w bezwen m : klike sou foto m anba adwat la.'; },
  go:     function(n){ return 'Bon chans' + (n ? ', ' + n : '') + ' ! Si w bloke, mwen la.'; }
};
var stage = null, walker = null, sprite = null, bub = null, txtEl = null, rowEl = null, dead = false, timers = [];
function later(f, ms){ var t = setTimeout(f, ms); timers.push(t); return t; }
function clearAll(){ timers.forEach(clearTimeout); timers = []; }

function buildStage(){
  stage = D.createElement('div'); stage.className = 'nt-stage'; stage.setAttribute('role', 'region'); stage.setAttribute('aria-label', 'Nateka, asistan Zetwal');
  stage.innerHTML = '<div class="nt-bub" aria-live="polite"><button class="nt-x" type="button" aria-label="Fèmen">×</button><div class="nt-who">Nateka · asistan</div><div class="nt-txt"></div><div class="nt-row"></div></div>'
    + '<div class="nt-walker"><div class="nt-sprite"></div></div>';
  D.body.appendChild(stage);
  walker = $('.nt-walker', stage); sprite = $('.nt-sprite', stage); bub = $('.nt-bub', stage); txtEl = $('.nt-txt', stage); rowEl = $('.nt-row', stage);
  $('.nt-x', stage).addEventListener('click', function(){ dismiss(false); });
  walker.addEventListener('click', function(){ if(!rowEl.children.length) skip(); });
}
var typing = null, onDone = null, fullTxt = '';
function typeText(text, cb){
  bub.classList.add('on'); rowEl.innerHTML = ''; txtEl.textContent = ''; onDone = cb;
  if(CALM){ txtEl.textContent = text; sprite.classList.remove('talk'); later(cb, 900); return; }
  sprite.classList.add('talk');
  var i = 0; fullTxt = text; typing = setInterval(function(){
    i++; txtEl.textContent = text.slice(0, i);
    if(i >= text.length){ clearInterval(typing); typing = null; sprite.classList.remove('talk'); later(function(){ var f = onDone; onDone = null; if(f) f(); }, 700 + Math.min(1400, text.length * 22)); }
  }, 28);
}
function skip(){
  if(typing){ clearInterval(typing); txtEl.textContent = fullTxt; typing = null; sprite.classList.remove('talk'); return; }
  if(onDone){ var f = onDone; onDone = null; clearAll(); f(); }
}
bubClick();
function bubClick(){ D.addEventListener('click', function(e){ if(stage && bub && bub.contains(e.target) && !e.target.closest('button,a,input')) skip(); }); }
function btn(label, cls, fn){ var b = D.createElement('button'); b.type = 'button'; b.textContent = label; if(cls) b.className = cls; b.addEventListener('click', fn); rowEl.appendChild(b); return b; }
function frame(n){ sprite.classList.remove('f1', 'f2', 'f3'); if(n) sprite.classList.add('f' + n); }

function walkIn(cb){
  sprite.classList.add('walk');
  if(CALM){ walker.style.transform = 'translateX(0)'; sprite.classList.remove('walk'); frame(0); return cb(); }
  void walker.offsetWidth; walker.classList.add('go'); walker.style.transform = 'translateX(0)';
  later(function(){ sprite.classList.remove('walk'); frame(1); later(function(){ frame(2); }, 350); later(function(){ frame(1); }, 700); later(function(){ frame(0); cb(); }, 1050); }, 3650);
}
function walkOut(cb){
  if(CALM){ cb(); return; }
  bub.classList.remove('on'); sprite.classList.add('flip', 'walk'); frame(0);
  walker.classList.add('back'); walker.style.transform = 'translateX(-220px)';
  later(cb, 2700);
}
function dismiss(opened){
  if(dead) return; dead = true; clearAll(); if(typing){ clearInterval(typing); typing = null; }
  sss('zt-nat-off', '1'); lss('zt-nat-ts', String(Date.now()));
  var n = myName();
  if(!stage) return;
  walkOut(function(){ try{ stage.remove(); }catch(e){} stage = null; natFlag(''); var ai = $('#ai-btn'); if(ai && !opened) ai.classList.add('nt-ping'); });
}

function seq(steps, done){
  var i = 0;
  (function next(){
    if(dead) return;
    if(i >= steps.length) return done && done();
    var s = steps[i++]; typeText(typeof s === 'function' ? s() : s, next);
  })();
}

function askName(cb){
  typeText(SAY.ask, function(){
    rowEl.innerHTML = '';
    var inp = D.createElement('input'); inp.type = 'text'; inp.maxLength = 24; inp.autocomplete = 'given-name'; inp.placeholder = 'Non ou…'; inp.setAttribute('aria-label', 'Non ou');
    rowEl.appendChild(inp);
    var ok = btn('OK', 'pri', function(){ fin(cleanName(inp.value)); });
    btn('Pito m pa di', '', function(){ fin(''); });
    inp.addEventListener('keydown', function(e){ if(e.key === 'Enter'){ e.preventDefault(); fin(cleanName(inp.value)); } });
    if(!/Mobi|Android|iPhone/i.test(navigator.userAgent)) setTimeout(function(){ try{ inp.focus(); }catch(e){} }, 50);
    var fired = false;
    function fin(n){ if(fired) return; fired = true; if(n) lss('zt-nat-name', n); cb(n); }
  });
}

function ctas(){
  var n = myName();
  bub.classList.add('on'); frame(1); later(function(){ frame(0); }, 700);
  rowEl.innerHTML = '';
  btn('Kreye kont mwen', 'pri', function(){ openAuthWith('up', n); });
  btn('Mwen gen kont deja', '', function(){ openAuthWith('in', n); });
  btn('Kesyon ?', '', function(){ dismiss(true); openPanel(); });
  btn('Pita', '', function(){ typeText(SAY.later(n), function(){ dismiss(false); }); });
}
function openAuthWith(tab, n){
  try{ if(window.zOpenAuth) zOpenAuth(tab); }catch(e){}
  if(tab === 'up' && n){ setTimeout(function(){ var f = $('#m-name'); if(f && !f.value) f.value = n; }, 350); }
  typeText(SAY.go(n), function(){ dismiss(true); });
}

function startGuest(){
  if(dead || stage) return;
  buildStage();
  walkIn(function(){
    seq([SAY.hello, SAY.me], function(){
      askName(function(n){
        var steps = [n ? SAY.nice(n) : SAY.noname, SAY.what, SAY.l1, SAY.l2, SAY.gate];
        seq(steps, ctas);
      });
    });
  });
}

/* ── quand lancer l'accueil ── */
function guestEligible(){
  if(ssg('zt-nat-off')) return false;
  if(/#konekte/.test(location.hash)) return false;
  var ts = Number(lsg('zt-nat-ts') || 0);
  if(ts && Date.now() - ts < 6 * 3600e3) return false;
  return true;
}
var launched = false;
function natFlag(v){ if(v) root.setAttribute('data-nt', v); else root.removeAttribute('data-nt'); }
/* visiteur probablement nouveau : les autres fenêtres (énigme, « Èske w te konnen ») attendent que Nateka ait parlé */
if(HOME && !lsg('zt-was-in') && guestEligible()){ natFlag('wait'); setTimeout(function(){ if(root.getAttribute('data-nt') === 'wait') natFlag(''); }, 9000); }
function onAuth(){
  var a = authState();
  if(a === undefined) return;
  if(a){ lss('zt-was-in', '1'); natFlag(''); if(stage){ dead = true; clearAll(); try{ stage.remove(); }catch(e){} stage = null; } return; }
  if(!HOME || launched) return;
  if(!guestEligible()){ natFlag(''); return; }
  launched = true; natFlag('run'); setTimeout(startGuest, 900);
}

/* ══ KB locales (pages sans KB propre) : Edu, Travay, Jeux ══════════════════════════════════════════ */
var LOCAL = {
  edu: { hello: 'Mwen ka ede w jwenn yon atik, konprann kijan Edu mache, epi di w kijan pou genyen jeton jwèt.',
    sugg: ['Kisa Edu ofri ?', 'Ki lang ki disponib ?', 'Kijan pou m genyen jeton ?'],
    KB: [
      { k: ['lang', 'lang*', 'kreyol', 'kreyòl', 'fransè', 'franse', 'anglè', 'angle', 'ris', 'russe', 'language', 'langue'], a: function(){ return 'Edu disponib nan <b>4 lang</b> : kreyòl, fransè, anglè ak ris. Chwazi lang ou nan meni Edu a : atik yo, kesyon yo ak labo a swiv lang ou chwazi a.'; } },
      { k: ['atik', 'leson', 'aprann', 'matyè', 'matye', 'li', 'ki sa edu', 'kisa edu', 'edu ofri', 'ofri', 'kontni', 'sa pou m li'], a: function(){ return 'Edu gen plis pase <b>500 atik</b> gratis, chak ak kesyon pou teste w ak, pafwa, yon ti laboratwa pou eksperimante. Chwazi yon matyè nan lis la epi kòmanse li.'; } },
      { k: ['xp', 'badj', 'nivo', 'niveau', 'rekonpans', 'pwogrè', 'pwogre', 'sètifika', 'setifika'], a: function(){ return 'Chak atik fini ak chak bon repons ba w <b>XP</b>, epi w debloke <b>badj</b>. XP ak badj pa jeton ni pwen : se yon mezi pwogrè w nan Edu.'; } },
      { k: ['enigm', 'enigme', 'paradòks', 'paradoks', 'sitasyon', 'citation', 'devine', 'ankèt', 'anket', 'sitiyasyon lib', 'rejwe'], a: function(){ return 'Edu gen tou <b>Enigm</b>, <b>Paradòks</b>, <b>Sitiyasyon</b> (5 kalite, 7 nivo) ak <b>Sitasyon</b>. Ou ka rejwe yo lib otan ou vle : sa ba w XP, men <b>pa jeton</b>. Jeton yo jwenn nan jwèt yo, nan enigm 6è a ak nan sitiyasyon jounen an sou paj akèy la.'; } }
    ] },
  travay: { hello: 'Mwen ka ede w chèche travay, pibliye yon anons, epi di w kijan pou rete an sekirite.',
    sugg: ['Kijan pou m chèche travay ?', 'Kijan pou m pibliye yon anons ?', 'Kijan pou m evite arnak ?'],
    KB: [
      { k: ['chèche travay', 'cheche travay', 'jwenn travay', 'aplike', 'aplikasyon', 'kandida', 'mwen chèche', 'job', 'emploi', 'travay'], a: function(){ return 'Pou <b>chèche travay</b> : klike <b>« Wè anons yo »</b>, filtre selon domèn, tip travay oswa mo kle, epi aplike an kèk minit. Chak anons verifye pa yon administratè Zetwal anvan li parèt. Pou kounye a, se travay nan <b>Gonayiv</b> sèlman.'; } },
      { k: ['pibliye', 'pibliye*', 'bay travay', 'anons', 'anplwayè', 'anplwaye', 'kay', 'antrepriz', 'mwen vle bay travay', 'poste'], a: function(){ return 'Pou <b>bay travay</b> : klike <b>« Pibliye yon anons »</b> epi di ki travay la ye, ki kote li ye nan Gonayiv, sa w mande ak ki salè w ofri. <b>Pibliye l gratis.</b> Yon administratè li l : li ka aksepte l, oswa refize l ak yon rezon klè pou w korije. Apre sa kandida yo ekri w dirèkteman nan espas ou a.'; } },
      { k: ['rekritman', 'rekritman asiste', 'rekrite', 'pa gen tan', 'ede m jwenn', 'asiste'], a: function(){ return 'Si w pa gen tan, mande yon <b>rekritman asiste</b> : ekip Zetwal ede w jwenn bon kandida. Pa gen pri fiks : administratè a kontakte w epi ba w yon <b>pri klè anvan nenpòt peman</b>.'; } },
      { k: ['arnak', 'sekirite', 'sekirite*', 'danje', 'peye pou travay', 'lajan', 'siyale', 'siyalman', 'fo anons', 'swen', 'prive', 'rankont', 'rankontre'], a: function(){ return '<b>Rete an sekirite :</b>\n• <b>Pa janm peye</b> pou jwenn yon travay. Si yon moun mande w lajan, siyale anons lan.\n• Pa voye kopi kat idantite, nimewo kont labank oswa modpas nan yon mesaj.\n• Nimewo telefòn ou rete prive : anplwayè a wè l sèlman si ou chwazi pataje l.\n• Rankontre nan yon kote piblik epi prevni yon moun ou konnen.\n• Bouton <b>« Siyale »</b> sou chak anons : apre 3 siyalman, anons lan kache epi yon administratè revize l.'; } },
      { k: ['chofè', 'chofe', 'livrè', 'livre', 'motè', 'moto', 'machin', 'vin chofè', 'dosye', 'kondwi'], a: function(){ return 'Ou gen yon motè oswa yon machin ? Ou ka <b>depoze dosye w</b> pou vin <b>livrè oswa chofè Zetwal</b> (seksyon « Vin chofè » nan paj la). Yon administratè gade dosye a epi rele w anvan ou kòmanse.'; } },
      { k: ['lavri', 'travay nan lavri', 'zetwal rekrite', 'ofisyèl'], a: function(){ return 'Zetwal angaje dirèkteman pou sèvis li yo nan Gonayiv. Ou ka wè anons <b>ofisyèl Lavri Zetwal</b> yo nan paj la epi aplike dirèkteman la a.'; } }
    ] },
  games: { hello: 'Mwen ka esplike chak jwèt, konbyen antre a koute, epi kijan pou w genyen jeton.',
    sugg: ['Kijan pou m genyen jeton ?', 'Konbyen antre a koute ?', 'Ki règ yo ?'],
    KB: [
      { k: ['sudoku'], a: function(){ return '<b>Sudoku</b> : yon grid 9×9 pou ranpli anvan tan an fini. <b>Twa erè = pèdi.</b> 5 nivo (Facile → Mythique). Antre a : <b>1 jeton</b>, gen : <b>1 a 100 jeton</b>. Pa gen poz.'; } },
      { k: ['duel', 'duel mental', 'mental', 'kesyon', 'kalkil'], a: function(){ return '<b>Duel Mental</b> : 10 kesyon, 10 segonn pou chak. Ou chwazi yon nivo (10 nivo), yon kategori (Kalkil, Ayiti, Memwa, Kilti jeneral, Filozofi), oswa tou de. Antre a : <b>10 jeton</b>.'; } },
      { k: ['course', 'la course', 'kous', 'kouri', 'koureuz', 'coureuse', 'obstak', 'destinasyon'], a: function(){ return '<b>La course vers la mort</b> : kouri, eskive, sote, bese w. Yon sèl erè = pèdi. 5 destinasyon, 5 nivo. Antre a : <b>25 a 50 jeton</b>, gen : <b>antre a + 10 × nivo</b>.'; } },
      { k: ['regarder', 'regade', 'spectateur', 'direct'], a: function(){ return 'Ou kapab <b>gade yon pati an dirèk</b> (Ludo ak Gomoku) lè li gratis oswa kont òdinatè a : ale sou paj <a href="regarder.html">Regarder en direct</a>. Ou ka bloke lòt yo pou yo pa gade ou nan menm paj la.'; } },
      { k: ['ludo', 'ludo*'], a: function(){ return '<b>Ludo</b> : lanse dé a, mennen 4 pyon ou lakay anvan lòt yo. 5 nivo kont òdinatè a (mize <b>5 a 5 000 jeton</b>, gany = doub mize a), oswa sou entènèt ak zanmi, 2 a 4 jwè. <b>Nivo 1 gen dé ekitab; depi nivo 2, dé yo favorize òdinatè a</b> (nivo 4 ak 5 pa rekòmande). Sou entènèt : <b>5 %</b> frè sou mize chak jwè.'; } },
      { k: ['gomoku', 'gomoku*', 'senk wòch', 'pyè', 'aliyen', 'goat', 'mize', 'mise'], a: function(){ return '<b>Gomoku</b> : aliyen 5 wòch anvan advèsè a. 7 nivo (Amatè → GOAT) kont òdinatè a, oswa sou entènèt kont yon lòt jwè. Mize : <b>1 a 1 000 jeton</b>. Sou entènèt : <b>5 %</b> frè sou mize chak jwè.'; } },
      { k: ['boutik', 'boutik jwèt', 'mayo', 'chapo', 'bòt', 'bot', 'atik zetwal', 'maillot'], a: function(){ return 'Nan <b>Boutik Zetwal</b> (jwèt la), ou achte atik Zetwal (mayo, chapo, bòt…) <b>sèlman ak jeton jwèt</b>. Atik yo rete andedan jwèt la.'; } },
      { k: ['règ', 'reg', 'regleman', 'règleman', 'pèdi', 'pedi', 'risk', 'laj', '18 an', 'majè', 'konsantman', 'antre', 'konbyen antre', 'koute', 'frè', 'fre', 'franse', 'lang'], a: function(){ return '<b>Règ yo :</b>\n• Jwèt yo pou moun ki gen <b>18 an oswa plis</b>. Nou mande dat nesans ou yon sèl fwa.\n• Yo sèlman an <b>fransè</b>.\n• Antre a <b>toujou pèdi</b> ; gen a ajoute si w genyen. Ou ka pèdi jeton ou yo : jwe sèlman sa w ka pèdi.\n• Jeton yo <b>pa chanje an lajan</b>.\n• Ou dwe aksepte règ yo anvan chak jwèt.'; } }
    ] }
};
if(!window.ZPageKB && LOCAL[PG]) window.ZPageKB = LOCAL[PG];

/* ══ Interface de Nateka pour les pages sans panneau (Edu, Travay, Jeux) ═══════════════════════════ */
function injectUI(){
  var ic = '<svg viewBox="0 0 24 24"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z"/></svg>';
  var h = '<div class="veil" id="veil"></div>'
   + '<aside class="panel" id="panel" aria-hidden="true" role="dialog" aria-label="Nateka"><div class="p-head"><span class="ic">' + ic + '</span><div><div class="p-ttl">Nateka</div><div class="p-sub">Asistan Zetwal</div></div>'
   + '<button class="p-x" id="p-x" type="button" aria-label="Fèmen"><svg viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg></button></div>'
   + '<div class="p-body" id="p-body"></div><div class="p-chips" id="p-chips"></div>'
   + '<div class="p-ask"><input id="p-in" type="text" placeholder="Poze m yon kesyon…" autocomplete="off"><button id="p-go" type="button" aria-label="Voye"><svg viewBox="0 0 24 24"><path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7Z"/></svg></button></div></aside>'
   + '<div class="dock"><button class="dk" id="ai-btn" type="button" aria-label="Nateka">' + ic + '<span class="dk-tip">Nateka</span></button></div>';
  var w = D.createElement('div'); w.innerHTML = h; while(w.firstChild) D.body.appendChild(w.firstChild);
  if(PG !== 'edu') return;
  root.classList.add('nx-edu');
  var E = function(r){ return 'html.nx-edu ' + r; };
  var css2 = [
   'html.nx-edu{--nx-s:var(--surface,#fff);--nx-i:var(--ink,#14234F);--nx-i2:var(--ink-2,#3A4768);--nx-i3:var(--mut,#566079);--nx-l:var(--line,rgba(20,35,79,.16));--nx-g:var(--gold,#D4AF37);--nx-b:var(--bg-2,#FBF9F4)}',
   E('.dock{position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:960;display:flex}'),
   E('.dk{position:relative;width:50px;height:50px;border-radius:50%;display:grid;place-items:center;cursor:pointer;background:var(--nx-s);border:1px solid var(--nx-g);color:var(--nx-i);box-shadow:0 4px 14px rgba(0,0,0,.25);padding:0}'),
   E('.dk svg{width:21px;height:21px;stroke:currentColor;stroke-width:1.5;fill:none}'),
   E('.dk-tip{display:none}'),
   E('.veil{position:fixed;inset:0;z-index:1005;background:rgba(10,20,45,.5);opacity:0;visibility:hidden;transition:opacity .25s,visibility .25s}'),
   E('.veil.open{opacity:1;visibility:visible}'),
   E('.panel{position:fixed;top:0;right:0;bottom:0;left:auto;width:410px;max-width:94vw;height:auto;z-index:1010;display:flex;flex-direction:column;background:var(--nx-s);border:0;border-left:1px solid var(--nx-l);border-radius:0;padding:0;box-shadow:-8px 0 30px rgba(0,0,0,.25);transform:translateX(102%);transition:transform .3s}'),
   E('.panel.open{transform:none}'),
   E('.p-head{display:flex;align-items:center;gap:12px;padding:18px 18px 14px;border-bottom:1px solid var(--nx-l);border-top:2px solid var(--nx-g)}'),
   E('.p-head .ic{width:36px;height:36px;border-radius:50%;display:grid;place-items:center;flex-shrink:0}'),
   E('.p-ttl{font:600 1.2rem/1.2 var(--serif,Georgia,serif);color:var(--nx-i)}'),
   E('.p-sub{font-size:.72rem;letter-spacing:.1em;text-transform:uppercase;color:var(--nx-i3)}'),
   E('.p-x{margin-left:auto;width:34px;height:34px;border-radius:50%;border:1px solid var(--nx-l);background:none;color:var(--nx-i3);cursor:pointer;display:grid;place-items:center;padding:0}'),
   E('.p-x svg{width:14px;height:14px;stroke:currentColor;stroke-width:1.8;fill:none}'),
   E('.p-body{flex:1;overflow-y:auto;padding:16px 18px;display:flex;flex-direction:column;gap:12px}'),
   E('.msg{max-width:90%;margin:0;padding:12px 14px;border-radius:12px;font:400 .9rem/1.65 var(--sans,system-ui,sans-serif);white-space:pre-line}'),
   E('.msg.me{align-self:flex-end;background:var(--nx-i);color:var(--nx-s);border-bottom-right-radius:3px}'),
   E('.msg.ai{align-self:flex-start;background:var(--nx-b);border:1px solid var(--nx-l);color:var(--nx-i2);border-bottom-left-radius:3px}'),
   E('.msg.ai b{color:var(--nx-i);font-weight:700}'),
   E('.p-chips{display:flex;flex-wrap:wrap;gap:7px;padding:0 18px 12px}'),
   E('.p-chips button{font:500 .78rem/1.2 var(--sans,system-ui,sans-serif);padding:8px 13px;border-radius:99px;background:none;cursor:pointer;min-height:36px;border:1px solid var(--nx-l);color:var(--nx-i2);text-align:left}'),
   E('.p-ask{display:flex;gap:9px;padding:14px 18px calc(16px + env(safe-area-inset-bottom));border-top:1px solid var(--nx-l)}'),
   E('.p-ask input{flex:1;min-width:0;background:var(--nx-s);border:1px solid var(--nx-l);border-radius:8px;padding:12px 14px;color:var(--nx-i);font:400 16px var(--sans,system-ui,sans-serif);min-height:46px}'),
   E('.p-ask button{width:46px;border-radius:8px;border:0;background:var(--nx-g);color:#1c1400;cursor:pointer;display:grid;place-items:center;padding:0}'),
   E('.p-ask button svg{width:17px;height:17px;stroke:currentColor;stroke-width:1.8;fill:none}'),
   '@media (max-width:860px){html.nx-edu .dock{bottom:calc(78px + env(safe-area-inset-bottom))}}',
   '@media (max-width:640px){html.nx-edu .panel{top:auto;left:0;width:100%;max-width:none;height:84dvh;border-left:0;border-top:2px solid var(--nx-g);border-radius:16px 16px 0 0;transform:translateY(102%)}html.nx-edu .panel.open{transform:none}}'
  ].join('\n');
  var st2 = D.createElement('style'); st2.textContent = css2; D.head.appendChild(st2);
}
injectUI_pending();
function injectUI_pending(){ if(INJ) injectUI(); }


/* ══ B. PANNEAU « ASISTAN » — cerveau local ═════════════════════════════════ */
var pan = $('#panel'), veil = $('#veil'), body = $('#p-body', pan), chips = $('#p-chips', pan), inp = $('#p-in', pan), aiBtn = $('#ai-btn');
var MEM = (function(){ try{ return JSON.parse(lsg('zt-nat-mem') || '{}') || {}; }catch(e){ return {}; } })();
MEM.t = MEM.t || {}; MEM.last = MEM.last || '';
function saveMem(){ lss('zt-nat-mem', JSON.stringify(MEM)); }
var SESSION = { asked: {}, last: '', n: 0 };

/* prix en direct de Lavri (même source que talk.js) */
var LP = null;
(function(){ try{
  fetch('https://mzwibzvdcwapqrtbhxox.supabase.co/rest/v1/site_settings?key=eq.lavri_prices&select=value', { headers: { apikey: 'sb_publishable_2kZsCCv5jrAce6XIH8oxew_tTH2uL85' } })
    .then(function(r){ return r.ok ? r.json() : null; }).then(function(rows){
      var p = rows && rows[0] && rows[0].value ? JSON.parse(rows[0].value) : null; if(p && p.perKg) LP = { perKg: p.perKg };
    }).catch(function(){});
}catch(e){} })();

function normKw(k){ var n = norm(k); return /\*$/.test(String(k)) ? n + '*' : n; }
function norm(t){ return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim(); }
function lev(a, b){
  if(Math.abs(a.length - b.length) > 2) return 3;
  var p = [], i, j; for(j = 0; j <= b.length; j++) p[j] = j;
  for(i = 1; i <= a.length; i++){ var c = [i]; for(j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; }
  return p[b.length];
}
function tokHit(tok, kw){
  if(tok === kw) return 1;
  if(kw.charAt(kw.length - 1) === '*'){ var st = kw.slice(0, -1); return tok.indexOf(st) === 0 && tok.length >= st.length ? .95 : 0; }
  if(kw.length >= 5 && tok.length >= 5 && lev(tok, kw) <= (kw.length >= 8 ? 2 : 1)) return .8;
  return 0;
}
function score(q, tokens, kws){
  var s = 0, padded = ' ' + q + ' ';
  kws.forEach(function(k){
    if(k.indexOf(' ') !== -1){ if(padded.indexOf(' ' + k + ' ') !== -1) s += 1.7; return; }
    var best = 0; tokens.forEach(function(t){ var h = tokHit(t, k); if(h > best) best = h; }); s += best;
  });
  return s;
}
function aspectOf(q){
  var p = ' ' + q + ' ';
  if(/ (pri|konbyen|koute|tarif|price|prix|combien|cost|how much|kob) /.test(p)) return 'price';
  if(/ (kilè|kile|ki le|ki lè|when|quand|heure|ouvri|louvri|fenmen|fèmen|lè) /.test(p)) return 'when';
  if(/ (kijan|ki jan|kouman|how|comment|etap|fason|procedure) /.test(p)) return 'how';
  if(/ (kote|where|ou|adres|adrès) /.test(p) && / (kote|where) /.test(p)) return 'where';
  return '';
}

/* actions réutilisables */
function A(l, href, pri){ return { l: l, href: href, pri: pri }; }
function F(l, fn, pri){ return { l: l, fn: fn, pri: pri }; }
function Q(l, q){ return { l: l, q: q || l }; }
function signup(){ return F('Kreye kont mwen', function(){ openAuthWith2('up'); }, true); }
function signin(){ return F('Mwen gen kont deja', function(){ openAuthWith2('in'); }); }
function openAuthWith2(tab){ shut(); if(!window.zOpenAuth){ location.href = 'index.html#konekte'; return; } try{ zOpenAuth(tab); }catch(e){} var n = myName(); if(tab === 'up' && n) setTimeout(function(){ var f = $('#m-name'); if(f && !f.value) f.value = n; }, 350); }
function needLogin(txt, go){
  var a = authState();
  if(a || (a === undefined && !HOME)) return { t: txt, acts: go ? [A(go[0], go[1], true)] : [] };
  return { t: txt + '\n\n<b>Pou sa, ou dwe konekte.</b> Kreye kont lan pran mwens pase yon minit.', acts: [signup(), signin()].concat(go ? [A('Gade sèvis la', go[1])] : []) };
}
function kidBlock(){ return { t: 'Mòd timoun aktif sou telefòn sa a : kòmand, peman ak jwèt bloke. Mande yon granmoun pou l ede w.', chips: [Q('Ki sa mwen ka fè ?', 'sa mwen ka fè')] }; }

/* ── LES INTENTIONS ──────────────────────────────────────────────────────── */
var INTENTS = [
  { id: 'salut', kw: ['bonjou', 'bonswa', 'alo', 'salut', 'hello', 'hi', 'hey', 'bonjour', 'bonsoir', 'sak pase', 'kouman ou ye', 'konman ou ye', 'sava', 'sa va'], w: .9,
    a: function(c){ return { t: salut() + (c.name ? ', <b>' + esc(c.name) + '</b>' : '') + ' ! Kijan mwen ka ede w jodi a ?', chips: smartChips(c, 4) }; } },
  { id: 'mesi', kw: ['mesi', 'mèsi', 'merci', 'thanks', 'thank you', 'ok mesi', 'dakò', 'dako'], w: .9,
    a: function(c){ return { t: 'Pa gen pwoblèm' + (c.name ? ', ' + esc(c.name) : '') + ' ! Mwen toujou la si w bezwen m.', chips: smartChips(c, 3) }; } },
  { id: 'orevwa', kw: ['orevwa', 'babay', 'bye', 'au revoir', 'a pita'], w: 1,
    a: function(c){ return { t: 'Orevwa' + (c.name ? ', ' + esc(c.name) : '') + ' ! Pase wè nou lè w vle.' }; } },
  { id: 'ki_moun', kw: ['ki moun ou ye', 'ki moun ou', 'ki non ou', 'ou se ki moun', 'nateka', 'qui es tu', 'who are you', 'ou se moun', 'robo', 'robot', 'ia', 'ai', 'chatgpt', 'moun vre', 'ou se yon moun', 'es tu humain', 'are you human', 'se yon moun', 'yon moun'], w: 1.2,
    a: function(c){ return { t: 'Mwen se <b>Nateka</b>, asistan Zetwal la. Mwen se yon asistan otomatik, <b>pa yon moun</b> : mwen konnen paj akèy la, sèvis yo, orè a, kont ou ak pwen ou. Pou yon bagay mwen pa konnen, ekip la la sou WhatsApp.', chips: [Q('Kijan pou m kontakte nou ?', 'kontak'), Q('Ki sèvis nou genyen ?', 'sevis')] }; } },
  { id: 'sevis', kw: ['sevis', 'sèvis', 'kisa ou ofri', 'kisa w ka fè', 'kisa ou ka fè', 'sa w ka fè', 'sa ou ka fè', 'ki sa ou ka fè', 'ede m', 'ede mwen', 'bezwen èd', 'sa mwen ka fè', 'sa nou ofri', 'ofri', 'service', 'services', 'what can i do', 'kisa mwen ka fè', 'kisa nou fè', 'ki sa nou fè', 'kisa zetwal', 'zetwal ye', 'pwezante', 'prezante'], w: 1,
    a: function(c){
      var t = 'Zetwal gen sis sèvis :\n\n• <b>Kòmand</b> — manje, taxi, pake, ak swiv an dirèk.\n• <b>Lavri</b> — lave rad ou nan mwens pase 24è.\n• <b>Shop</b> — pwodwi lokal ak entènasyonal.\n• <b>Jwèt</b> — jwèt ak jeton jwèt.\n• <b>Travay</b> — chèche oswa bay travay nan Gonayiv.\n• <b>Edu</b> — aprann gratis nan 4 lang.';
      return { t: t, acts: c.auth ? [] : [signup()], chips: [Q('Kòmande manje', 'manje'), Q('Pran yon taxi', 'taxi'), Q('Lave rad mwen', 'lavri'), Q('Jwe ak aprann', 'edu')] };
    } },
  { id: 'kont', kw: ['kont', 'kreye kont', 'enskri', 'enskripsyon', 'konekte', 'login', 'sign up', 'signup', 'sign in', 'register', 'inscription', 'creer compte', 'cree compte', 'mwen pa gen kont', 'google', 'konekte ak google', 'imel', 'email', 'modpas', 'mot de passe', 'password', 'bliye', 'konekte*', 'kreye*'], w: 1,
    a: function(c, q){
      if(/bliye|oublie|forgot|modpas|password|mot de passe/.test(q)) return { t: 'Si w bliye modpas ou : klike <b>Konekte</b>, apre sa <b>« Ou bliye modpas ou ? »</b> anba fòm lan. Ekri imèl ou, epi w ap resevwa yon lyen pou chwazi yon nouvo modpas. Verifye tou nan « spam ».', acts: c.auth ? [] : [signin()] };
      if(c.unknown) return { t: 'Pou konekte oswa kreye kont ou, ale sou <b>paj akèy la</b> : klike <b>Konekte</b> anlè adwat. Sa pran mwens pase yon minit (imèl + modpas, oswa Google).', acts: [A('Konekte / Kreye kont', 'index.html#konekte', true)] };
      if(c.auth) return { t: 'Ou deja konekte, <b>' + esc(c.name || 'zanmi') + '</b> ✔\nOu gen <b>' + fmtPts(c.pts) + ' pwen</b>. Pou dekonekte, louvri meni kont ou (anlè adwat).', chips: smartChips(c, 3) };
      return { t: 'Pou kreye kont ou, sa pran mwens pase yon minit :\n\n1. Klike <b>Kreye kont mwen</b> anba a.\n2. Ekri non ou, imèl ou ak yon modpas — oswa chwazi <b>Google</b>.\n3. Ou prè : kòmand, taxi, lesiv, jwèt… tout louvri pou ou.\n\nSi w gen kont deja, klike « Mwen gen kont deja ».', acts: [signup(), signin()] };
    } },
  { id: 'manje', kw: ['manje', 'manje*', 'grangou', 'restoran', 'restaurant', 'food', 'faim', 'manger', 'dine', 'dejene', 'lunch', 'dinner', 'repa', 'pizza', 'pen', 'bwason'], w: 1,
    a: function(c, q, asp){
      if(c.minor) return kidBlock();
      var r = needLogin('Ou ka <b>kòmande manje</b> nan Zetwal Kòmand : chwazi yon restoran oswa yon magazen, mete atik yo nan panye, epi chwazi livrezon oswa ale pran l. Ou ka swiv kòmand lan an dirèk sou kat la.' + hoursHint(c), ['Ale nan Kòmand', 'taxi.html']);
      if(asp === 'price') r.t = 'Pri a depann de restoran an ak atik yo — chak atik gen pri l klè nan Kòmand, epi livrezon an parèt avan w konfime. Ou pa peye anyen avan w wè total la.\n\n' + (c.auth ? '' : '<b>Pou kòmande, ou dwe konekte.</b>');
      return r;
    }, next: ['peman', 'orè', 'taxi'] },
  { id: 'taxi', kw: ['taxi', 'taksi', 'taksi*', 'kous', 'moto', 'transpo', 'transport', 'ride', 'voiture', 'machin', 'chofè', 'chofe', 'chauffeur', 'driver', 'pran yon taksi', 'rele yon taksi', 'deplase', 'vwayaj', 'atant', 'attente', 'wait', 'rete tann'], w: 1,
    a: function(c, q, asp){
      if(c.minor) return kidBlock();
      var base = 'Pou <b>pran yon taxi</b> : louvri <b>Kòmand</b>, chwazi taxi, mete kote w ye ak kote w prale, epi swiv chofè a sou kat la. Pri kous la ak pri atik la (si gen) parèt <b>separe</b> avan w konfime. Si chofè a rive epi w pa la, ou gen <b>5 minit atant gratis</b>, apre sa atant la koute <b>10 G pa minit</b> (maksimòm 10 minit apre li rive).';
      if(asp === 'price') base = 'Pri kous la depann de distans lan, epi li parèt <b>klè sou ekran an avan w konfime</b> : ou pa peye anyen san w pa wè l. Kous la peye depi w kòmande. Atant la : 5 minit gratis, apre sa 10 G pa minit.';
      if(/atant|attente|wait/.test(q)) base = 'Lè chofè a rive, ou gen <b>5 minit atant gratis</b>. Apre sa, atant la koute <b>10 G pa minit</b>, jiska 10 minit apre li rive. Se sèlman atant APRÈ chofè a rive ki konte.';
      return needLogin(base, ['Ale nan Taxi', 'taxi.html']);
    }, next: ['peman', 'anile', 'manje'] },
  { id: 'pake', kw: ['pake', 'livrezon', 'livrezon*', 'livre', 'colis', 'delivery', 'voye', 'voye yon pake', 'kourye', 'courrier', 'komisyon'], w: 1,
    a: function(c){ if(c.minor) return kidBlock(); return needLogin('Pou <b>voye oswa resevwa yon pake</b>, ale nan <b>Kòmand</b> : chwazi livrezon, make adrès la sou kat la, epi swiv chofè a an dirèk. Lè w chwazi « livrezon » yon seleksyon pozisyon louvri pou w make kote pou livre a.', ['Ale nan Kòmand', 'taxi.html']); }, next: ['peman', 'anile'] },
  { id: 'shop', kw: ['shop', 'achte', 'achte*', 'pwodwi', 'boutik', 'magazen', 'mall', 'acheter', 'produit', 'buy', 'store', 'machandiz', 'katalòg', 'katalog'], w: 1,
    a: function(c){ if(c.minor) return kidBlock(); return needLogin('<b>Shop Zetwal</b> gen pwodwi lokal ak entènasyonal. Ou ka tou ouvri pwòp magazen ou pou vann sou Zetwal. Yon kòmand pase atravè <b>Kòmand</b> epi ou ka peye anliy.', ['Ale nan Shop', 'shop.html']); }, next: ['peman', 'orè'] },
  { id: 'lavri', kw: ['lavri', 'lesiv', 'lave', 'lave*', 'rad', 'blanchisserie', 'laundry', 'linge', 'lessive', 'sechaj', 'pliyaj', 'inifom', 'inifòm', 'lavage', 'lavaj', 'laver', 'wash', 'nettoyage'], w: 1,
    a: function(c, q, asp){
      var p = LP && LP.perKg ? '\n\nTarif aktyèl : <b>' + LP.perKg + ' HTG pa kilo</b> (gade tarif konplè yo sou paj Lavri a).' : '';
      if(asp === 'price') return { t: (LP && LP.perKg ? 'Lavri lave pou <b>' + LP.perKg + ' HTG pa kilo</b>.' : 'Pri a depann de kantite rad la.') + ' Tarif konplè ak kalkilatè a nan paj Lavri a.', acts: [A('Louvri Lavri', 'lavri.html', true), A('Tarif yo', 'tarifs.html')] };
      return needLogin('<b>Lavri Zetwal</b> lave rad ou ak teknoloji ekolojik, nan mwens pase 24è. Ou kòmande yon lesiv, nou pran rad la, lave l, epi nou remèt ou l pwòp, pare.' + p, ['Ale nan Lavri', 'lavri.html']);
    }, next: ['peman', 'orè'] },
  { id: 'peman', kw: ['peye', 'peye*', 'peman', 'payer', 'paiement', 'pay', 'payment', 'kach', 'cash', 'anliy', 'online', 'en ligne', 'moncash', 'natcash', 'lajan', 'argent'], w: 1,
    a: function(c){ if(c.minor) return kidBlock(); return { t: '<b>Peman :</b> anpil kòmand ka peye anliy ak <b>pwen Zetwal</b> ou. Lè opsyon an disponib, ou ka peye tou kach. Ou toujou wè total la (atik + livrezon) <b>avan</b> w konfime — epi w pa dwe bay pèsonn nimewo kat oswa modpas.' + (c.auth ? '\n\nOu gen <b>' + fmtPts(c.pts) + ' pwen</b> kounye a.' : '\n\nPou peye, ou dwe gen yon kont.'), acts: c.auth ? [] : [signup()], chips: [Q('Kijan pou m jwenn pwen ?', 'pwen'), Q('Si kòmand lan anile ?', 'anile')] }; } },
  { id: 'pwen', kw: ['pwen', 'pwen*', 'point', 'points', 'solde', 'balans', 'konbyen pwen', 'pwen mwen', 'jwenn pwen'], w: 1.1,
    a: function(c, q, asp){
      var how = 'Pwen Zetwal yo sèvi pou peye kòmand. Ou jwenn yo <b>sèlman de fason</b> : lè w <b>achte nan magazen nou yo</b>, oswa lè w <b>pale ak ekip nou an</b>. Jwèt yo pa bay pwen : yo bay <b>jeton jwèt</b>.';
      var wa = A('Pale ak ekip la (WhatsApp)', 'https://wa.me/50937148195', true);
      if(c.auth) return { t: 'Ou gen <b>' + fmtPts(c.pts) + ' pwen</b> sou kont ou, ' + esc(c.name || 'zanmi') + '.\n\n' + how, acts: [wa], chips: [Q('Kijan pou m genyen jeton jwèt ?', 'jeton'), Q('Kijan pou m peye ?', 'peye')] };
      if(c.unknown) return { t: how, acts: [wa], chips: [Q('Kijan pou m genyen jeton jwèt ?', 'jeton')] };
      return { t: how + '\n\n<b>Kreye yon kont</b> pou w ka wè pwen ou yo ak peye kòmand ou yo.', acts: [signup(), signin(), wa], chips: [Q('Kijan pou m genyen jeton jwèt ?', 'jeton')] };
    } },
  { id: 'jeton', kw: ['jeton', 'jeton*', 'jetons', 'jeton jwèt', 'jeton jwet', 'token', 'tokens', 'genyen jeton', 'gagne jeton', 'jwenn jeton', 'gagner jetons', 'jetons de jeu', 'konbyen jeton', 'jeton mwen'], w: 1.2,
    a: function(c){
      if(c.minor) return { t: 'Jeton jwèt yo bloke nan <b>mòd timoun</b> (yo pou moun ki gen 18 an ak plis).', acts: [A('Louvri Edu', 'edu.html', true)] };
      var t = 'Ou jwenn <b>jeton jwèt</b> konsa :\n\n• <b>Jwe</b> : Course, Sudoku, Duel, Gomoku… antre a koute jeton epi ou ka pèdi l ; ou genyen si w genyen pati a.\n• <b>Enigm</b> : yon enigm parèt jiska 4 fwa pa jou (chak 6è), sou nenpòt paj. Bon repons = <b>nivo × 5 jeton</b>.\n• <b>Sitiyasyon jounen an</b> (akèy) : bon repons = <b>nivo × 5 jeton</b>, yon fwa pa jou.\n\nPou sa : <b>kont konekte</b>, <b>imèl verifye</b> ak <b>18 an oswa plis</b>. Jeton yo pa chanje an lajan : yo rete nan jwèt yo ak boutik jwèt la. Gen yon limit chak jou.\n\nPa konfonn ak <b>pwen</b> : pwen yo jwenn nan magazen nou yo oswa ak ekip la.';
      return { t: t, acts: [A('Louvri Jwèt', 'games.html', true), A('Sitiyasyon jounen an', 'sitiyasyon.html')].concat(c.auth ? [] : [signup()]), chips: [Q('Kisa se pwen yo ?', 'pwen'), Q('Enigm jodi a', 'sitiyasyon')], g: 'cheer' };
    } },
  { id: 'anile', kw: ['anile', 'anile*', 'anilasyon', 'annuler', 'annulation', 'cancel', 'rembouse', 'rembousman', 'remboursement', 'refund', 'retounen pwen', 'pwen retounen'], w: 1.2,
    a: function(c){ return { t: 'Si yon kòmand ou peye ak pwen anile, <b>pwen yo retounen sou kont ou</b> (sa ka pran jiska 24è pou konfime). Si yon chofè te deja pran kòmand lan, li touche pou kous li, epi rès la retounen ba ou.\n\nPou yon ka espesyal, ekri ekip la sou WhatsApp.', chips: [Q('Kijan pou m kontakte nou ?', 'kontak')] }; } },
  { id: 'absan', kw: ['absan', 'absans', 'pa la', 'kolis', 'kolis gade', 'colis garde', 'absent', 'pa t la', 'pa rive pran', '7 jou', 'rete kay zetwal'], w: 1.2,
    a: function(c){ return { t: 'Si chofè a rive epi w <b>absan plis pase 10 minit</b>, li make w absan : kolis la rete kay Zetwal pandan <b>7 jou</b> pou w pase pran l. Si w vini, w pèdi sèlman taxi ki te deja peye a ; ou ka tou kòmande yon taxi pou livre kolis la.\n\nSi w pa vini nan 7 jou yo, patnè a pran kolis li an dèyè epi w pèdi <b>5 %</b> sou sa w te peye a.', chips: [Q('Kijan atant la mache ?', 'atant'), Q('Kijan pou m kontakte nou ?', 'kontak')] }; } },
  { id: 'ore', kw: ['ore', 'orè', 'ouvri', 'ouvri*', 'louvri', 'fenmen', 'fèmen', 'ferme', 'ouvert', 'horaire', 'hours', 'open', 'closed', 'kilè', 'ki lè', 'ki le', 'lè ou ouvri', 'jiska ki lè', 'pwograme'], w: 1,
    a: function(c){
      var b = badgeTxt();
      return { t: (b ? 'Kounye a : <b>' + esc(b) + '</b>.\n\n' : '') + 'Orè nòmal la se <b>8:00 nan maten rive 8:00 nan aswè</b>, lè Ayiti. Si yon magazen fèmen oswa prèt pou fèmen, ou ka toujou <b>pwograme yon kòmand</b> pou lè l ouvè (chwazi dat ak lè resepsyon).', chips: [Q('Kòmande manje', 'manje'), Q('Pran yon taxi', 'taxi')] };
    } },
  { id: 'kontak', kw: ['kontak', 'kontakte', 'whatsapp', 'telegram', 'telefon', 'nimewo', 'adres', 'adrès', 'kote nou ye', 'kote nou', 'contact', 'phone', 'address', 'rele nou', 'ekri nou', 'ekip', 'sipò', 'sipo', 'support', 'èd', 'ed', 'help', 'aide', 'pwoblèm', 'pwoblem', 'problem'], w: 1,
    a: function(c){ return { t: 'Ou jwenn nou konsa :\n\n• <b>WhatsApp</b> : +509 37 14 8195\n• <b>Telegram</b> : @MikeNestor14\n• <b>Adrès</b> : Wout Nasyonal #1, nan antre ri Jean Pierre a, zòn Pont-Gaudin, Gonayiv, Ayiti.\n\nSeksyon « Kontak » anba paj la gen tout lyen yo.', acts: [A('Ekri sou WhatsApp', 'https://wa.me/50937148195', true)] }; } },
  { id: 'regle', kw: ['regleman', 'règ', 'reg', 'entèdi', 'entedi', 'pa gen dwa', 'bloke', 'mesaj bloke', 'bay nimewo', 'pataje', 'regle', 'rules', 'interdit', 'pwoblèm mesaj'], w: 1,
    a: function(c){ return { t: 'Pou pwoteje tout moun, mesaj, kòmantè ak deskripsyon <b>pa dwe gen</b> nimewo telefòn, imèl, lyen oswa rezo sosyal — sistèm nan bloke yo otomatikman. Tout kòmand pase atravè Zetwal.', chips: [Q('Kijan pou m kontakte nou ?', 'kontak')] }; } },
  { id: 'edu', kw: ['edu', 'aprann', 'aprann*', 'leson', 'lekòl', 'lekol', 'etid', 'etidye', 'matyè', 'matye', 'atik', 'learn', 'cours', 'apprendre', 'gratis', 'gratuit', 'free'], w: 1,
    a: function(c){ return { t: '<b>Zetwal Edu</b> se espas aprantisaj gratis la : plis pase 500 atik nan 4 lang (kreyòl, fransè, anglè, ris), ak kesyon pou teste w, enigm ak badj.', acts: [A('Louvri Edu', 'edu.html', true)], chips: [Q('Sitiyasyon jodi a', 'sitiyasyon'), Q('Jwèt ak jeton', 'jwet')] }; } },
  { id: 'jwet', kw: ['jwet', 'jwèt', 'jwe', 'jwe*', 'duel', 'game', 'games', 'jeu', 'jouer', 'amize', 'sudoku', 'gomoku', 'ludo', 'course', 'amizman'], w: 1,
    a: function(c){ if(c.minor) return { t: 'Jwèt yo bloke nan mòd timoun. Edu rete louvri : ou ka aprann la.', acts: [A('Louvri Edu', 'edu.html', true)] }; return { t: '<b>Jwèt Zetwal</b> : Duel Mantal, Sudoku, Gomoku, la course vers la mort… Lè w jwe ou ka genyen <b>jeton jwèt</b> (pa pwen), pou moun ki gen 18 an ak plis.' + (c.auth ? '' : '\n\nKreye yon kont pou kòmanse jwe.'), acts: [A('Louvri Jwèt', 'games.html', true)].concat(c.auth ? [] : [signup()]), chips: [Q('Kijan pou m genyen jeton ?', 'jeton')] }; } },
  { id: 'sitiyasyon', kw: ['sitiyasyon', 'enigm', 'enigme', 'devine', 'puzzle', 'jounen an', 'detektiv', 'detektif', 'riddle', 'detective'], w: 1.1,
    a: function(c){ return { t: '<b>Sitiyasyon jounen an</b> se yon ti ankèt chak jou : ou li yon sitiyasyon epi ou jwenn sa k pase. Pi plis ou rezoud, pi plis ou jwenn badj Edu. Bon repons sitiyasyon jounen an sou akèy la ba w <b>nivo × 5 jeton jwèt</b> (yon fwa pa jou, 18 an ak plis, imèl verifye).', acts: [A('Gade Sitiyasyon an', 'sitiyasyon.html', true)] }; } },
  { id: 'travay', kw: ['travay', 'travay*', 'job', 'emploi', 'travail', 'work', 'anplwa', 'chomaj', 'recrite', 'rekritman', 'chèche travay', 'cheche travay'], w: 1,
    a: function(c){ return { t: 'Paj <b>Travay</b> sèvi pou <b>chèche</b> oswa <b>bay</b> travay nan Gonayiv. Ou ka gade òf yo oswa pibliye pa w.', acts: [A('Louvri Travay', 'travay.html', true)] }; } },
  { id: 'ijans', kw: ['ijans', 'ijans*', 'urgence', 'emergency', 'swen', 'dokte', 'doktè', 'medikal', 'maladi', 'lopital', 'sos', 'sante', 'santé', 'blese', 'malad'], w: 1.1,
    a: function(c){ return { t: '<b>Si se yon ijans grav</b> (pa respire, san k ap koule anpil, pèdi konesans) : <b>pa pèdi tan</b>, ale lopital pi pre a oswa mande yon moun toupre ede w kounye a.\n\nPaj ijans Zetwal la gen premye swen ak enfòmasyon itil, men li pa ranplase yon doktè.', acts: [A('Louvri paj Ijans', 'urgence.html', true)] }; } },
  { id: 'sitasyon', kw: ['sitasyon', 'pawol', 'pawòl', 'quote', 'citation'], w: 1,
    a: function(c){ var q = window.zQuote ? zQuote() : null; return { t: q ? 'Sitasyon jodi a :\n\n<b>« ' + esc(q.text) + ' »</b>' + (q.author ? '\n— ' + esc(q.author) : '') + '\n\nNou chanje l chak semèn.' : 'Sitasyon an ap chaje : li parèt pi ba nan paj la, anba seksyon sèvis yo.' }; } },
  { id: 'anbyans', kw: ['anbyans', 'efe', 'nej', 'lapli', 'etwal', 'animasyon', 'fon', 'ambiance', 'theme', 'tem', 'mode nwa', 'dark'], w: 1,
    a: function(c){ return { t: 'Bouton anba adwat la chanje anbyans paj la : <b>Etwal</b>, <b>Nèj</b>, <b>Lapli</b> oswa <b>Anyen</b>. Si telefòn ou mande mwens mouvman, nou koupe animasyon yo otomatikman.' }; } },
  { id: 'swiv', kw: ['swiv', 'swiv*', 'kote kòmand mwen', 'kote kòmand', 'kote kous', 'kòmand mwen yo', 'komand mwen yo', 'track', 'suivre', 'ki eta', 'eta kòmand', 'chofè a rive', 'kilè chofè', 'ki lè chofè', 'kote chofè'], w: 1.15,
    a: function(c){
      if(c.minor) return kidBlock();
      if(!c.auth) return needLogin('Pou swiv yon kòmand an dirèk, ou dwe konekte : kat la montre chofè a ak eta kòmand lan.');
      return { t: 'Ou ka swiv kòmand ou nan <b>« Kòmand mwen yo »</b> : w ap wè eta l (annatant, aksepte, an wout, livre) ak chofè a sou kat la.', acts: [F('Louvri kòmand mwen yo', function(){ shut(); var b = $('#a-rides') || $('#a-orders') || $('#dr-rides') || $('#dr-orders'); if(b) b.click(); else location.href = 'taxi.html'; }, true)], chips: [Q('Si kòmand lan anile ?', 'anile'), Q('Si m absan ?', 'absan')] };
    } },
  { id: 'problem', kw: ['pwoblèm koneksyon', 'pwoblem koneksyon', 'koneksyon', 'entenet', 'entènèt', 'pa gen entènèt', 'pa mache', 'pa fonksyone', 'erè', 'ere', 'erreur', 'error', 'bug', 'pa chaje', 'paj la pa', 'bloke', 'bloke*', 'pa ka konekte', 'pa kapab', 'pa ka antre', 'pa ka voye', 'ap tann', 'frize', 'fige', 'lant', 'lent', 'slow'], w: 1.1,
    a: function(c){ return { t: 'Eseye sa yo, nan lòd la :\n\n<b>1.</b> Tann 10 segonn epi <b>rechaje paj la</b> (tire anba pou rechaje sou telefòn).\n<b>2.</b> Verifye <b>entènèt ou</b> (wifi oswa done).\n<b>3.</b> Fèmen paj la nèt epi louvri l ankò.\n<b>4.</b> Si w pa ka konekte : itilize « Ou bliye modpas ou ? » oswa Google.\n\nSi pwoblèm nan rete, ekri ekip la — di nou sa w te ap fè, nou ap ede w vit.', acts: [A('Ekri ekip la sou WhatsApp', 'https://wa.me/50937148195', true)], g: 'think' }; } },
  { id: 'notif', kw: ['notifikasyon', 'notifikasyon*', 'notification', 'notifications', 'alèt', 'alert', 'push', 'avètisman', 'avertissement', 'rapèl', 'rappel'], w: 1,
    a: function(c){ return { t: 'Pou resevwa <b>notifikasyon</b> (kòmand ou, enigm jounen an…), aksepte notifikasyon yo lè navigatè a mande w, epi kenbe sit la enstale sou telefòn ou. Si ou te refize, ou ka reaktive yo nan paramèt sit la nan navigatè a.' + (c.auth ? '' : '\n\nNotifikasyon kòmand yo mache sèlman ak yon <b>kont</b>.'), acts: c.auth ? [] : [signup()] }; } },
  { id: 'zetwal', kw: ['zetwal', 'konpayi', 'organisation', 'oganizasyon', 'nou ye', 'ki moun ki fè', 'fondatè', 'fondate', 'mike', 'about', 'apropo'], w: .9,
    a: function(c){ return { t: '<b>ZETWAL ORGANISATION</b> se yon òganizasyon ayisyen ki nan Gonayiv : kòmand, lavri, boutik, jwèt, travay ak edikasyon, tout anba yon sèl non. Deviz la : inovasyon ak ekselans.', chips: [Q('Ki sèvis nou genyen ?', 'sevis')] }; } }
];
var BYID = {}; INTENTS.forEach(function(i){ BYID[i.id] = i; });
/* suite probable après chaque sujet (pour proposer avant qu'on demande) */
var NEXT = { jeton: ['jwet', 'sitiyasyon'], swiv: ['anile', 'absan'], problem: ['kontak'], notif: ['kont'], manje: ['peman', 'ore', 'taxi'], taxi: ['peman', 'anile', 'manje'], pake: ['peman', 'anile'], shop: ['peman', 'ore'], lavri: ['peman', 'ore'], peman: ['pwen', 'anile'], pwen: ['jeton', 'peman'], anile: ['kontak'], kont: ['sevis'], ore: ['manje', 'taxi'], edu: ['sitiyasyon', 'jwet'], jwet: ['jeton', 'edu'], sevis: ['manje', 'taxi', 'lavri'], kontak: ['ore'], travay: ['kont'], ijans: ['kontak'] };
var LABEL = { jeton: 'Jeton jwèt', swiv: 'Swiv kòmand mwen', problem: 'Mwen gen yon pwoblèm', notif: 'Notifikasyon', absan: 'Si m absan ?', manje: 'Kòmande manje', taxi: 'Pran yon taxi', pake: 'Voye yon pake', shop: 'Achte nan Shop', lavri: 'Lave rad mwen', peman: 'Kijan pou m peye ?', pwen: 'Konbyen pwen mwen genyen ?', anile: 'Si kòmand lan anile ?', ore: 'Ki lè nou ouvri ?', kontak: 'Kijan pou m kontakte nou ?', edu: 'Aprann nan Edu', jwet: 'Jwe ak genyen jeton', sitiyasyon: 'Sitiyasyon jodi a', travay: 'Chèche travay', kont: 'Kijan pou m kreye kont ?', sevis: 'Ki sèvis nou genyen ?', ijans: 'Espas ijans', sitasyon: 'Sitasyon jodi a' };
var QOF = { jeton: 'jeton', swiv: 'swiv kòmand mwen', problem: 'pa mache', notif: 'notifikasyon', absan: 'absan', manje: 'manje', taxi: 'taxi', pake: 'pake', shop: 'shop', lavri: 'lavri', peman: 'peye', pwen: 'pwen', anile: 'anile', ore: 'ore', kontak: 'kontak', edu: 'edu', jwet: 'jwet', sitiyasyon: 'sitiyasyon', travay: 'travay', kont: 'kreye kont', sevis: 'sevis', ijans: 'ijans', sitasyon: 'sitasyon' };

function hoursHint(c){ var o = storeOpen(); return o === false ? '\n\nMagazen an fèmen kounye a : ou ka <b>pwograme</b> kòmand lan pou lè nou ouvri.' : ''; }

function ctxNow(){
  var a = authState();
  return { unknown: a === undefined && !HOME, auth: !!a, name: myName(), pts: a ? a.pts : 0, status: a ? a.status : '', hour: hhour(), minor: minor(), last: SESSION.last };
}

/* Propositions prédictives : ce que la personne va probablement demander */
function smartChips(c, n){
  var out = [], seen = {};
  function add(id){ if(!id || seen[id] || !BYID[id] || !LABEL[id]) return; if(c.minor && /^(manje|taxi|pake|shop|lavri|peman|jwet)$/.test(id)) return; seen[id] = 1; out.push(Q(LABEL[id], QOF[id])); }
  var h = c.hour, byHour;
  if(h >= 5 && h <= 9) byHour = ['manje', 'taxi', 'sitiyasyon'];
  else if(h >= 10 && h <= 13) byHour = ['manje', 'lavri', 'taxi'];
  else if(h >= 14 && h <= 17) byHour = ['lavri', 'shop', 'taxi'];
  else if(h >= 18 && h <= 22) byHour = ['manje', 'taxi', 'jwet'];
  else byHour = ['ore', 'edu', 'sitiyasyon'];
  if(!c.auth){ add('kont'); }
  var top = Object.keys(MEM.t).sort(function(a, b){ return MEM.t[b] - MEM.t[a]; }).filter(function(k){ return MEM.t[k] >= 2; });
  if(top[0]) add(top[0]);
  if(c.last && NEXT[c.last]) NEXT[c.last].forEach(add);
  byHour.forEach(add);
  if(c.auth) add('pwen');
  ['sevis', 'ore', 'kontak'].forEach(add);
  return out.slice(0, n || 4);
}

var FU = { manje: 1, taxi: 1, lavri: 1, shop: 1, pake: 1, peman: 1 };
function interpret(q){
  var qn = norm(q), tokens = qn.split(' ').filter(Boolean), c = ctxNow(), asp = aspectOf(qn);
  var scored = INTENTS.map(function(it){ return { it: it, s: score(qn, tokens, it.kwn || (it.kwn = it.kw.map(normKw))) * (it.w || 1) }; }).sort(function(a, b){ return b.s - a.s; });
  var top = scored[0], second = scored[1];
  /* suivi de conversation : « e pri a ? », « kijan ? », « kote ? »… */
  if((!top || top.s < 1) && SESSION.last && FU[SESSION.last] && tokens.length <= 4 && asp){ return { it: asp === 'when' ? BYID.ore : BYID[SESSION.last], asp: asp, q: qn, c: c, follow: true }; }
  if(top && top.s >= .85) return { it: top.it, asp: asp, q: qn, c: c, alt: second && second.s >= 1 && top.s - second.s < .5 ? second.it : null };
  /* rien de sûr : on propose les 3 plus proches */
  var near = scored.filter(function(x){ return x.s >= .5; }).slice(0, 3).map(function(x){ return x.it; });
  return { it: null, near: near, c: c, q: qn };
}

/* ── intelligence des pages : KB propre à la page (Lavri, Shop, Taxi) + calculs + recherche de produits ── */
var SOCIAL = { jeton: 1, pwen: 1, salut: 1, mesi: 1, orevwa: 1, ki_moun: 1, kont: 1, absan: 1, anile: 1, ijans: 1, regle: 1, problem: 1, kontak: 1, swiv: 1 };
var GEST = { salut: 'hello', mesi: 'bow', orevwa: 'bye', ki_moun: 'twirl', kont: 'offer', sevis: 'offer', edu: 'offer', jwet: 'cheer', sitiyasyon: 'think', jeton: 'cheer', ijans: 'point', kontak: 'point', anile: 'shrug', absan: 'shrug', problem: 'think', swiv: 'point', pwen: 'cheer', ore: 'offer' };
function pageMatch(q){
  var K = window.ZPageKB; if(HOME || !K || !K.KB) return null;
  var qn = norm(q), tk = qn.split(' ').filter(Boolean), best = null, bs = 0;
  K.KB.forEach(function(e){ var kw = e.kwn || (e.kwn = e.k.map(normKw)), sc = score(qn, tk, kw); if(sc > bs){ bs = sc; best = e; } });
  return best && bs >= 1 ? { e: best, s: bs } : null;
}
function scrollTo(sel){ try{ var el = $(sel); if(el) el.scrollIntoView({ behavior: CALM ? 'auto' : 'smooth', block: 'center' }); }catch(e){} }
function pageActs(){
  var K = window.ZPageKB; if(HOME || !K) return [];
  if(PG === 'lavri') return [F('Ale nan kalkilatè a', function(){ shut(); scrollTo('#kg'); })];
  if(PG === 'shop') return [F('Gade katalòg la', function(){ shut(); scrollTo('#grid'); })];
  if(PG === 'taxi') return [F('Louvri Taksi', function(){ svc('taksi'); }), F('Manje', function(){ svc('manje'); }), F('Pake', function(){ svc('pake'); })];
  return [];
}
function svc(k){ shut(); var b = $('#svc .sv[data-s="' + k + '"]'); if(b){ b.click(); setTimeout(function(){ scrollTo('#svc'); }, 150); } }
function pageChips(){ var K = window.ZPageKB; return (K && K.sugg ? K.sugg : []).slice(0, 3).map(function(x){ return Q(x.replace(/\s*\?$/, ' ?'), x); }); }
function money(n){ return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
function laundryQuote(kg, c){
  var K = window.ZPageKB, tot, plan = '', opts = '', real = false;
  if(PG === 'lavri' && K && K.quote){ try{ var r = K.quote(kg); tot = r.total; plan = r.plan; real = true;
    opts = '\n\nOpsyon : Sechaj ' + (r.opts.sechaj === 0 ? '<b>gratis</b>' : '+200 HTG') + ' · Pliyaj +150 HTG · Dra +100 HTG · Ekspres +200 HTG.'; }catch(e){} }
  if(tot == null){ var pk = (LP && LP.perKg) || 80; tot = kg <= 8 ? 650 : Math.round(kg * pk); plan = kg <= 8 ? 'Le Petit' : (kg <= 14 ? 'Le Malin' : 'Le Géant'); }
  var acts = [];
  if(PG === 'lavri' && K && K.setKg) acts.push(F('Mete ' + kg + ' kg nan kalkilatè a', function(){ K.setKg(kg); shut(); scrollTo('#kg'); }, true));
  else acts.push(A('Louvri Lavri', 'lavri.html', true));
  return { t: 'Pou <b>' + kg + ' kg</b> rad : fòmil <b>' + plan + '</b> → <b>' + money(tot) + ' HTG</b>' + (real ? '' : ' (estimasyon)') + '.' + opts + '\n\nRad ou prè nan mwens pase 24è.', acts: acts, chips: [Q('Konbyen tan sa pran ?', 'lavri tan'), Q('Kijan pou m peye ?', 'peye')], g: 'offer' };
}
function reply(q){
  var qn0 = norm(q), c0 = ctxNow(), K = window.ZPageKB, res = null;
  /* 1. le prénom : « mwen rele Jean » */
  var mn = String(q).match(/(?:mwen rele|m rele|non mwen se|non mwen|my name is|je m'?appelle)\s+([A-Za-zÀ-ÿ'’-]{2,20})\b/i);
  if(mn && !/^(yon|nan|pa|ak|un|une|a|an|ki|kreyòl|ayisyen|kliyan)$/i.test(mn[1]) && cleanName(mn[1])){
    var nm = cleanName(mn[1]); lss('zt-nat-name', nm);
    return { t: 'Ravi di fè konesans ou, <b>' + esc(nm) + '</b> ! Mwen pral rele w konsa. Kisa mwen ka fè pou ou ?', chips: smartChips(ctxNow(), 4), g: 'hello' };
  }
  /* 2. calcul Lavri : « 12 kilo », « 8 kg » */
  var mk = qn0.match(/\b(\d{1,3}(?:[.,]\d)?) ?(kg|kilo|kilos|kilogram|kilogramme)\b/);
  if(mk && (PG === 'lavri' || /lav|rad|lesiv|linge|laundry|lessive|pri|koute|konbyen|combien|price|sechaj|pliyaj/.test(qn0))){
    var kg = Math.round(parseFloat(mk[1].replace(',', '.')));
    if(kg >= 1 && kg <= 200){ SESSION.last = 'lavri'; MEM.t.lavri = (MEM.t.lavri || 0) + 1; saveMem(); return laundryQuote(kg, c0); }
  }
  var r = interpret(q), pm = pageMatch(q);
  /* 3. Shop : un produit précis ? */
  if(PG === 'shop' && K && K.find && !(r.it && SOCIAL[r.it.id]) && !(pm && pm.s >= 1.7)){
    var fp = K.find(q);
    if(fp.length){
      var words = qn0.split(' ').filter(function(w){ return w.length > 2; }).join(' ');
      return { t: 'Mwen jwenn <b>' + fp.length + ' pwodwi</b> :\n\n' + fp.map(function(p){ return '• <b>' + esc(p.name) + '</b> — ' + money(p.price) + ' HTG' + (p.st === 'ok' ? '' : (p.st === 'coming' ? ' (byento)' : ' (pa disponib)')); }).join('\n'),
        acts: [F('Montre yo nan katalòg la', function(){ var i = $('#q'); if(i){ i.value = words; i.dispatchEvent(new Event('input', { bubbles: true })); } shut(); scrollTo('#grid'); }, true)], chips: [Q('Kijan pou m kòmande ?', 'kijan pou m kòmande')], g: 'offer' };
    }
  }
  /* 4. KB de la page, sauf si la question est « sociale » (salut, compte, annulation…) */
  if(pm && !(r.it && SOCIAL[r.it.id] && !r.follow && r.it.id !== 'kontak' && !(PG === 'games' && r.it.id === 'regle'))){
    res = { t: pm.e.a(), acts: pageActs(), chips: pageChips(), g: 'talk' };
    SESSION.last = ''; return res;
  }
  if(r.it){
    res = r.it.a(r.c, r.q, r.asp);
    if(!res.chips || !res.chips.length){
      var nx = (NEXT[r.it.id] || []).filter(function(x){ return !(r.c.minor && /^(manje|taxi|pake|shop|lavri|peman|jwet)$/.test(x)); }).map(function(x){ return Q(LABEL[x], QOF[x]); });
      res.chips = nx.length ? nx : smartChips(r.c, 3);
    }
    if(r.alt && LABEL[r.alt.id]) res.chips = [Q('Ou vle di : ' + LABEL[r.alt.id], QOF[r.alt.id])].concat(res.chips).slice(0, 4);
    if(!res.g) res.g = (r.it.id === 'pwen' && !r.c.auth) ? 'offer' : (GEST[r.it.id] || 'talk');
    /* sur la page du service lui-même, on ne renvoie pas vers soi-même */
    if(!HOME && res.acts) res.acts = res.acts.filter(function(a){ return !(a.href && a.href.replace(/^\/?/, '') === PG + '.html'); });
    SESSION.last = r.it.id; MEM.last = r.it.id; MEM.t[r.it.id] = (MEM.t[r.it.id] || 0) + 1; saveMem();
  } else {
    var sug = r.near.map(function(x){ return Q(LABEL[x.id] || x.id, QOF[x.id] || x.id); });
    res = { t: 'Mwen pa sèten mwen konprann ' + (r.c.name ? esc(r.c.name) : 'ou') + '. Mwen pa vle ba w yon move enfòmasyon.\n\n' + (sug.length ? 'Èske w vle di youn nan sa yo ?' : 'Men sa mwen ka fè pou ou :'), chips: sug.length ? sug : (pageChips().length ? pageChips() : smartChips(r.c, 4)), acts: [A('Ekri ekip la sou WhatsApp', 'https://wa.me/50937148195')], g: 'shrug' };
  }
  return res;
}

/* ── affichage dans le panneau ── */
function msg(html, who){
  var d = D.createElement('div'); d.className = 'msg ' + who;
  if(who === 'ai') d.innerHTML = html; else d.textContent = html;
  body.appendChild(d); body.scrollTop = body.scrollHeight; return d;
}
function setChips(list){
  chips.innerHTML = '';
  if(PG === 'lavri' && list && list.length && !LV.on_busy) list = [{ l: 'Ede m fè yon lesiv', fn: function(){ lvStart(false); } }].concat(list.filter(function(x){ return !x.fn; }));
  (list || []).slice(0, 4).forEach(function(c){
    var b = D.createElement('button'); b.type = 'button'; b.textContent = c.l;
    b.addEventListener('click', function(){ if(c.fn){ msg(c.l, 'me'); chips.innerHTML = ''; c.fn(); } else if(c.href){ location.href = c.href; } else ask(c.q || c.l, c.l); });
    chips.appendChild(b);
  });
}
function addActs(el, acts){
  if(!acts || !acts.length) return;
  var row = D.createElement('div'); row.className = 'nt-row';
  acts.forEach(function(a){
    var e;
    if(a.href){ e = D.createElement('a'); e.href = a.href; if(/^https?:/.test(a.href)){ e.target = '_blank'; e.rel = 'noopener'; } }
    else { e = D.createElement('button'); e.type = 'button'; e.addEventListener('click', a.fn); }
    e.className = 'nt-act' + (a.pri ? ' pri' : ''); e.textContent = a.l; row.appendChild(e);
  });
  el.appendChild(row);
}
function ask(q, label){
  q = String(q || '').trim(); if(!q) return;
  if(lvTake(q)) return;
  msg(label || q, 'me'); inp.value = ''; setChips([]);
  var t = msg('<i></i><i></i><i></i>', 'ai'); t.classList.add('typing');
  G3('think');
  var res = reply(q);
  setTimeout(function(){
    t.classList.remove('typing'); t.innerHTML = res.t; addActs(t, res.acts); setChips(res.chips); body.scrollTop = body.scrollHeight;
    react(res);
  }, CALM ? 0 : 420 + Math.min(500, (res.t || '').length * 3));
}

/* ══ C. NATEKA EN 3D — apparaît quand on appuie sur elle, gestes en direct ═══════════════════════════ */
var S3 = { st: null, host: null, ctl: null, open: false, fail: false, loading: null, tm: 0, last: '', mq: null };
function use3d(){
  try{
    if(/[?&]nt3d=off/.test(location.search) || lsg('zt-nt3d') === 'off') return false;
    var cn = navigator.connection; if(cn && (cn.saveData || /(^|-)2g$/.test(cn.effectiveType || ''))) return false;
    if(navigator.deviceMemory && navigator.deviceMemory <= 1) return false;
  }catch(e){}
  return true;
}
function load3d(){
  if(window.ZNat3D) return Promise.resolve();
  if(S3.loading) return S3.loading;
  S3.loading = new Promise(function(ok, ko){ var sc = D.createElement('script'); sc.src = '/nateka3d.js?v=195'; sc.onload = ok; sc.onerror = ko; D.head.appendChild(sc); });
  S3.loading.catch(function(){ S3.loading = null; });
  return S3.loading;
}
function frameName(){ try{ return matchMedia('(max-width:640px)').matches ? 'bust' : 'full'; }catch(e){ return 'full'; } }
function stage3(){
  if(S3.st) return S3.st;
  var st = D.createElement('div'); st.className = 'nt3'; st.setAttribute('aria-hidden', 'true');
  st.innerHTML = '<div class="nt3-h fb"></div>'; D.body.appendChild(st);
  S3.st = st; S3.host = st.firstChild;
  S3.host.addEventListener('click', tap3);
  D.addEventListener('pointermove', function(e){
    if(!S3.open || !S3.ctl) return; var r = S3.host.getBoundingClientRect(); if(!r.width) return;
    S3.ctl.look((e.clientX - (r.left + r.width / 2)) / (innerWidth * .6), ((r.top + r.height * .25) - e.clientY) / (innerHeight * .6));
  }, { passive: true });
  addEventListener('resize', function(){ if(S3.ctl && S3.open) S3.ctl.setFrame(frameName()); });
  return st;
}
/* geste : 3D si disponible, sinon petite animation du sprite */
function G3(name, o){
  if(!S3.open) return;
  if(S3.ctl){ S3.ctl.play(name, o); return; }
  if(S3.host && S3.host.classList.contains('fb')){ S3.host.classList.toggle('wv', /hello|bye|cheer|talk|offer|twirl/.test(name)); }
}
function talkFor(ms){
  if(!S3.open) return; clearTimeout(S3.tm);
  G3('talk'); S3.tm = setTimeout(function(){ G3('idle'); }, ms);
}
function react(res){
  if(!S3.open || !res) return;
  var g = res.g || 'talk', len = String(res.t || '').replace(/<[^>]+>/g, '').length, ms = Math.min(6500, 1400 + len * 26);
  clearTimeout(S3.tm);
  if(g === 'talk'){ talkFor(ms); return; }
  G3(g, { then: 'talk' });
  S3.tm = setTimeout(function(){ G3('idle'); }, Math.max(2600, ms));
}
function tap3(){
  if(!S3.open) return;
  var all = ['twirl', 'hello', 'cheer', 'nod', 'offer', 'point', 'bow'], pick; do{ pick = all[Math.floor(Math.random() * all.length)]; }while(pick === S3.last);
  S3.last = pick; clearTimeout(S3.tm); G3(pick); S3.tm = setTimeout(function(){ G3('idle'); }, 2600);
}
function open3(){
  clearTimeout(S3.closing); S3.closing = 0; var st = stage3(); S3.open = true; root.classList.add('nt3-on');
  var r = aiBtn ? aiBtn.getBoundingClientRect() : null, sr = st.getBoundingClientRect();
  if(r && sr) st.style.transformOrigin = Math.round(r.left + r.width / 2 - sr.left) + 'px ' + Math.round(r.top + r.height / 2 - sr.top) + 'px';
  requestAnimationFrame(function(){ st.classList.add('on'); });
  if(S3.ctl){ S3.ctl.setFrame(frameName()); S3.ctl.resume(); S3.ctl.play('hello'); S3.tm = setTimeout(function(){ G3('idle'); }, 2600); return; }
  if(S3.fail || !use3d()){ S3.host.className = 'nt3-h fb wv'; setTimeout(function(){ if(S3.host) S3.host.classList.remove('wv'); }, 2600); return; }
  S3.host.className = 'nt3-h fb ld';
  load3d().then(function(){
    return ZNat3D.mount(S3.host, { frame: frameName(), still: CALM, outfit: 'assistante', onLost: function(){ S3.fail = true; S3.ctl = null; if(S3.host){ S3.host.innerHTML = ''; S3.host.className = 'nt3-h fb'; } } });
  }).then(function(c){
    S3.ctl = c; S3.host.className = 'nt3-h';
    if(!S3.open){ c.pause(); return; }
    c.play('hello'); S3.tm = setTimeout(function(){ G3('idle'); }, 2600);
  }).catch(function(){ S3.fail = true; if(S3.host) S3.host.className = 'nt3-h fb wv'; });
}
function close3(){
  if(!S3.st || !S3.open || S3.closing) return;
  G3('bye'); clearTimeout(S3.tm);
  S3.closing = setTimeout(function(){
    S3.closing = 0; S3.open = false; S3.st.classList.remove('on'); root.classList.remove('nt3-on');
    setTimeout(function(){ if(!S3.open && S3.ctl) S3.ctl.pause(); }, 750);
  }, CALM ? 0 : 700);
}

var started = false;
function decorate(){
  var ic = $('.p-head .ic', pan); if(ic){ ic.innerHTML = '<div class="nt-av" role="img" aria-label="Nateka"></div>'; ic.style.cssText = 'width:44px;height:44px;border:0;background:none'; }
  var tt = $('.p-ttl', pan); if(tt) tt.textContent = 'Nateka';
  var sb = $('.p-sub', pan); if(sb) sb.textContent = 'Asistan Zetwal';
  inp.placeholder = 'Poze m yon kesyon…';
  if(aiBtn){ aiBtn.classList.add('nt-face'); var tip = $('.dk-tip', aiBtn); if(tip) tip.textContent = 'Nateka'; aiBtn.setAttribute('aria-label', 'Nateka, asistan Zetwal'); }
}
function openingText(c){
  var K = window.ZPageKB;
  var t = salut() + (c.name ? ', <b>' + esc(c.name) + '</b>' : '') + ' ! Mwen se <b>Nateka</b>, asistan Zetwal la (yon asistan otomatik, pa yon moun).';
  var b = badgeTxt();
  if(!HOME && K && K.hello) t += ' ' + K.hello;
  if(c.auth) t += '\n\nOu gen <b>' + fmtPts(c.pts) + ' pwen</b>.' + (b ? ' <b>' + esc(b) + '</b>.' : '');
  else if(!c.unknown) t += '\n\nMwen ka reponn kesyon w yo epi ede w <b>kreye kont ou nan mwens pase yon minit</b>.' + (b ? ' <b>' + esc(b) + '</b>.' : '');
  return t + '\n\nKisa w vle fè ?';
}
function openPanel(){
  pan.classList.add('open'); veil.classList.add('open'); pan.setAttribute('aria-hidden', 'false');
  if(aiBtn) aiBtn.classList.remove('nt-ping');
  var c = ctxNow();
  if(!started){
    started = true;
    var m = msg(openingText(c), 'ai'); if(!c.auth && !c.unknown) addActs(m, [signup(), signin()]);
    var first = !HOME ? pageChips().slice(0, 2).concat(smartChips(c, 3)) : smartChips(c, 4);
    if(PG === 'lavri') first = [{ l: 'Ede m fè yon lesiv', fn: function(){ lvStart(false); } }].concat(first);
    var seen = {}; setChips(first.filter(function(x){ var k = x.l; if(seen[k]) return false; seen[k] = 1; return true; }));
  }
  open3();
  setTimeout(function(){ try{ if(!/Mobi|Android|iPhone/i.test(navigator.userAgent)) inp.focus(); }catch(e){} }, 320);
}
function shut(){ pan.classList.remove('open'); veil.classList.remove('open'); pan.setAttribute('aria-hidden', 'true'); close3(); }

/* ══ D. PARCOURS GUIDÉ « LESIV » (page Lavri) ═══════════════════════════════════════════════════════
   Nateka accompagne la personne : séparation des couleurs → kilos → prix (avec / sans remise) →
   ramassage à domicile (carte + adresse) ou dépôt à Lavri. Démarre seule à la 1re ouverture de la
   page (par personne), puis via le bouton « Ede m fè yon lesiv » du panneau. 100 % local. */
var LV = { order: null, on: false, step: '', kg: 0, q: null, pendingGuide: false, pos: null, addr: '', map: null, mk: null };
var LV_ADDR = 'Wout Nasyonal #1, nan antre ri Jean Pierre a, zòn Pont-Gaudin, Gonayiv, Ayiti W.I';
var LV_WA = '50937148195';
function lvChips(list){
  chips.innerHTML = '';
  list.forEach(function(c){
    var b = D.createElement('button'); b.type = 'button'; b.textContent = c.l;
    b.addEventListener('click', function(){ if(c.show !== false) msg(c.l, 'me'); chips.innerHTML = ''; c.fn(); });
    chips.appendChild(b);
  });
}
function lvSay(html, g, cb, acts){
  chips.innerHTML = '';
  var t = msg('<i></i><i></i><i></i>', 'ai'); t.classList.add('typing'); G3('think');
  setTimeout(function(){
    t.classList.remove('typing'); t.innerHTML = html; if(acts) addActs(t, acts); body.scrollTop = body.scrollHeight;
    react({ t: html, g: g || 'talk' });
    if(cb) cb(t);
  }, CALM ? 0 : 500 + Math.min(700, html.length * 4));
}
function lvName(){ var n = myName(); return n ? ', ' + esc(n) : ''; }
function lvOpen(){ if(!pan.classList.contains('open')){ started = true; openPanel(); } }
function lvInputHint(txt){ try{ inp.placeholder = txt || 'Poze m yon kesyon…'; }catch(e){} }
function lvStart(auto){
  if(PG !== 'lavri') return;
  LV.on = true; LV.step = 'q1'; LV.kg = 0; LV.q = null;
  var hadChat = started; started = true;
  if(auto && !hadChat){ body.innerHTML = ''; }
  lvOpen();
  var n = myName();
  lvSay('Oh ' + (n ? '<b>' + esc(n) + '</b>, ' : '') + 'pi bon zanmi mwen an, ou vle lave ? Mwen pral edew.. ou gentan fè <b>separasyon koulè yo</b> ?', 'hello', function(){
    lvChips([
      { l: 'Wi', fn: function(){ lvYes(); } },
      { l: 'Non', fn: function(){ lvNo(); } },
      { l: 'Mwen pa konn Kijan poum separe koulè yo', fn: function(){ lvTeach(); } }
    ]);
  });
}
function lvYes(){ LV.step = 'kg'; lvSay('Konbyen <b>Kilogram</b> rad ou genyen ?', 'talk', function(){
  lvInputHint('Egzanp : 12 (kilo)');
  lvChips([5, 8, 12, 15, 20].map(function(k){ return { l: k + ' kg', fn: function(){ lvKg(k); } }; }).concat([{ l: 'Mwen pa konnen pwa a', fn: function(){ lvNoIdea(); } }]).slice(0, 4));
}); }
function lvNoIdea(){ LV.step = 'kg'; lvSay('Pa gen pwoblèm ! Yon sak mwayen plen = apeprè <b>8 a 10 kg</b>. Si ou gen yon bascule, peze l. Si non, di m apeprè konbyen sak ou genyen epi nap kalkile ansanm.', 'offer', function(){ lvChips([8, 10, 15].map(function(k){ return { l: 'Apeprè ' + k + ' kg', fn: function(){ lvKg(k); } }; })); }); }
function lvNo(){ LV.step = 'wait'; lvSay('Ok, Map tann ou fè sa.', 'nod', function(){
  lvChips([
    { l: 'Mwen fini, ann kontinye', fn: function(){ lvYes(); } },
    { l: 'Montre m kijan pou m triye', fn: function(){ lvTeach(); } }
  ]);
}); }
function lvTeach(){
  LV.step = 'guide';
  lvSay('Ann aprann Kijan pou nou triye rad yo.', 'point', function(){
    LV.pendingGuide = true;
    setTimeout(function(){
      var b = $('[data-open-guide]', D); shut();
      if(b){ setTimeout(function(){ try{ b.click(); }catch(e){} }, 250); }
    }, CALM ? 0 : 900);
  });
}
function lvAfterGuide(){
  if(!LV.pendingGuide) return; LV.pendingGuide = false;
  lvOpen();
  lvSay('Ou fin gade prezantasyon an ! Kounye a ou gentan <b>separe koulè yo</b> ?', 'cheer', function(){
    lvChips([
      { l: 'Wi, mwen fini', fn: function(){ lvYes(); } },
      { l: 'Gade prezantasyon an ankò', fn: function(){ lvTeach(); } }
    ]);
  });
}
function lvParseKg(q){ var m = String(q).replace(',', '.').match(/(\d+(?:\.\d+)?)/); if(!m) return 0; var v = parseFloat(m[1]); return (v >= 1 && v <= 300) ? Math.round(v * 10) / 10 : 0; }
function lvQuote(kg){
  var K = window.ZPageKB, r = null;
  try{ if(K && K.quote) r = K.quote(Math.max(1, Math.round(kg))); }catch(e){}
  if(!r){ var pk = (LP && LP.perKg) || 80; r = { total: kg <= 8 ? 650 : Math.round(kg * pk), plan: kg <= 8 ? 'Le Petit' : (kg <= 14 ? 'Le Malin' : 'Le Géant'), base: kg <= 8 ? 650 : Math.round(kg * pk), extra: 0, perKg: kg <= 8 ? 0 : pk, uni: 0, opts: {} }; }
  return r;
}
function lvKg(kg){
  LV.kg = kg; LV.step = 'calc'; lvInputHint();
  var r = lvQuote(kg), base = r.base + r.extra, L = [];
  L.push('Pou <b>' + kg + ' kg</b> rad, fòmil <b>' + esc(r.plan) + '</b> :');
  var calc = r.perKg ? kg + ' kg × ' + money(r.perKg) + ' HTG = <b>' + money(base) + ' HTG</b>' : 'Forfè <b>' + money(base) + ' HTG</b> (jiska ' + (r.max || 8) + ' kg)';
  if(r.perKg && r.base !== Math.round(kg * r.perKg)) calc += ' <i>(minimòm aplike)</i>';
  if(r.extra) calc += ' + ' + money(r.extra) + ' HTG pou pwa anplis';
  L.push('\n• <b>Kalkil la</b> : ' + calc);
  L.push('• <b>San remiz</b> : <b>' + money(base) + ' HTG</b>');
  var cps = []; try{ cps = (window.ZCoupon && ZCoupon.active()) || []; }catch(e){}
  var wh = cps.filter(function(c){ return c.kind === 'wheel'; }).sort(function(a, b){ return b.pct - a.pct; })[0];
  var uniKd = cps.filter(function(c){ return c.kind === 'uniform'; })[0];
  var up = r.uni || 0;
  function disc(p){ var d = Math.round(base * p / 100); return base + ' − ' + d; }
  function line(lbl, p){ var d = Math.round(base * p / 100); return '• ' + lbl + ' (−' + p + ' %) : ' + money(base) + ' − ' + money(d) + ' = <b>' + money(base - d) + ' HTG</b>'; }
  if(wh) L.push(line('Ak kòd wou ou a <b>' + esc(wh.code) + '</b>', wh.pct));
  if(up) L.push(line('Si se <b>inifòm lekòl</b>', up));
  if(up && wh) L.push(line('Inifòm lekòl + kòd wou a', Math.min(100, up + wh.pct)));
  if(!wh && !up) L.push('• Pa gen remiz aktif kounye a.');
  var sech = r.opts && r.opts.sechaj;
  L.push('\n• <b>Sechaj</b> : ' + (sech === 0 ? 'gratis (enkli apati 15 kg)' : '+200 HTG si ou vle l') + ' · Pliyaj +150 · Dra +100 · Ekspres +200.');
  L.push('\n<i>Se yon estimasyon : pri final la konfime lè nou pran rad yo.</i>');
  lvSay(L.join('\n'), 'offer', function(el){
    addActs(el, [F('Mete ' + kg + ' kg nan kalkilatè a', function(){ var K = window.ZPageKB; if(K && K.setKg) K.setKg(Math.round(kg)); shut(); scrollTo('#kg'); })]);
    lvWhere();
  });
}
function lvWhere(){
  LV.step = 'where';
  setTimeout(function(){
    lvSay('Ou vle yo <b>vin chèche rad yo lakay ou</b> oswa <b>wap pote yo nan Lavri a</b> ?', 'talk', function(){
      lvChips([
        { l: 'Vin chèche yo lakay mwen', fn: function(){ lvHome(); } },
        { l: 'M ap pote yo nan Lavri a', fn: function(){ lvBring(); } }
      ]);
    });
  }, CALM ? 0 : 700);
}
function lvMapLink(){ return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('Pont-Gaudin, Gonaïves, Haïti'); }
function lvRoute(){
  function go(){ try{ window.ZRoute.open(); }catch(e){ window.open(lvMapLink(), '_blank'); } }
  if(window.ZRoute) return go();
  var sc = D.createElement('script'); sc.src = 'zroute.js'; sc.onload = go; sc.onerror = function(){ window.open(lvMapLink(), '_blank'); }; D.head.appendChild(sc);
}
function lvBring(){
  LV.step = 'done';
  lvSay('Ok, adrès nou se <b>' + esc(LV_ADDR) + '</b>. Nap tann ou..\nSi w vle, aktive GPS telefòn ou pou m montre w <b>wout la soti kote w ye</b> jouk rive nan magazen an.', 'bow', function(el){
    addActs(el, [F('Ale nan magazen an (GPS)', function(){ lvRoute(); }, true), A('Wè l sou kat', lvMapLink()), A('Ekri nou sou WhatsApp', 'https://wa.me/' + LV_WA + '?text=' + encodeURIComponent('Bonjou Lavri Zetwal, mwen pral pote ' + LV.kg + ' kg rad.'))]);
    lvChips([{ l: 'Ede m fè yon lòt lesiv', fn: function(){ lvStart(false); } }]);
  });
}
/* — ramassage à domicile : carte (MapLibre + OpenFreeMap, comme Kòmand) + adresse écrite — */
var LV_MAP = { js: 'https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.0/dist/maplibre-gl.js', css: 'https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.0/dist/maplibre-gl.css' };
function lvLoadMap(){
  return new Promise(function(ok, ko){
    if(window.maplibregl) return ok();
    var c = D.createElement('link'); c.rel = 'stylesheet'; c.href = LV_MAP.css; D.head.appendChild(c);
    var s = D.createElement('script'); s.src = LV_MAP.js; s.onload = ok; s.onerror = ko; D.head.appendChild(s);
  });
}
function lvHome(){
  LV.step = 'trip'; LV.trips = 0;
  var fee = lvQuote(LV.kg || 1).tripFee; fee = (fee == null || isNaN(fee)) ? 100 : fee;
  LV.fee = fee;
  lvSay('Ki jan ou vle sa fèt ?\n• <b>Sèlman pote rad yo ale</b> : chofè a vin pran rad yo lakay ou, epi ou vin pran yo nan Lavri a apre. <b>1 trajè = ' + money(fee) + ' HTG</b>.\n• <b>Pote rad yo ale epi pote yo tounen</b> : chofè a pran yo epi li pote yo tounen lakay ou lè yo pwòp. <b>2 trajè = ' + money(fee * 2) + ' HTG</b> (doub).', 'offer', function(){
    lvChips([
      { l: 'Sèlman pote rad yo ale', fn: function(){ lvTripPick(1); } },
      { l: 'Pote rad yo ale epi pote yo tounen', fn: function(){ lvTripPick(2); } }
    ]);
  });
}
function lvTripPick(n){
  LV.trips = n; LV.step = 'addr'; LV.pos = null; LV.addr = '';
  lvAddrForm();
}
function lvAddrForm(){
  lvSay('Pafè ! Di m <b>kote w ye</b> : make adrès ou, bay pozisyon w, oswa mete pen an sou kat la, epi nimewo telefòn ou. Map anrejistre kòmand lan pou ou.', 'point', function(el){
    var box = D.createElement('div'); box.style.cssText = 'margin-top:10px;display:grid;gap:8px';
    box.innerHTML = '<div class="nt-row" style="margin:0"><input type="text" id="lv-ad" placeholder="Adrès ou (ri, zòn, pwen repè)" autocomplete="street-address" aria-label="Adrès ou"><button type="button" class="nt-act" id="lv-go">Chèche</button></div>'
      + '<div class="nt-row" style="margin:0"><button type="button" class="nt-act" id="lv-gps">📍 Itilize pozisyon mwen</button></div>'
      + '<div id="lv-map" style="height:210px;border-radius:12px;overflow:hidden;border:1px solid var(--line-2,#bbb);background:#e9e4d8" aria-label="Kat pou chwazi pozisyon w"></div>'
      + '<small id="lv-st" style="color:var(--ink-3,#777)">Pyize sou kat la pou mete pen an, oswa glise l.</small>'
      + '<div class="nt-row" style="margin:0"><input type="tel" id="lv-ph" placeholder="Telefòn ou (pou chofè a rele w)" autocomplete="tel" aria-label="Telefòn ou"></div>'
      + '<div class="nt-row" style="margin:0"><button type="button" class="nt-act pri" id="lv-ok">Voye kòmand koleksyon an</button></div>';
    el.appendChild(box); body.scrollTop = body.scrollHeight;
    var pp = $('#lv-ph', box); if(pp) pp.value = lsg('zt-lv-phone') || '';
    lvMapInit(box);
  });
}
function lvSetPos(lng, lat, fly){
  LV.pos = { lat: lat, lng: lng };
  if(LV.map && window.maplibregl){
    if(!LV.mk){ LV.mk = new maplibregl.Marker({ draggable: true, color: '#d4a017' }).setLngLat([lng, lat]).addTo(LV.map); LV.mk.on('dragend', function(){ var p = LV.mk.getLngLat(); lvSetPos(p.lng, p.lat, false); lvRev(p.lng, p.lat); }); }
    else LV.mk.setLngLat([lng, lat]);
    if(fly) LV.map.easeTo({ center: [lng, lat], zoom: Math.max(LV.map.getZoom(), 16), duration: CALM ? 0 : 600 });
  }
  var st = $('#lv-st'); if(st) st.textContent = 'Pozisyon mete ✓ (' + lat.toFixed(5) + ', ' + lng.toFixed(5) + ')';
}
function lvRev(lng, lat){
  try{ fetch('https://photon.komoot.io/reverse?lon=' + lng + '&lat=' + lat + '&lang=fr').then(function(r){ return r.json(); }).then(function(j){
    var f = j && j.features && j.features[0], p = f && f.properties; if(!p) return;
    var a = [p.name, p.street, p.district || p.suburb, p.city || p.county].filter(Boolean).filter(function(x, i, arr){ return arr.indexOf(x) === i; }).join(', ');
    var i = $('#lv-ad'); if(a && i && !i.value) i.value = a;
  }).catch(function(){}); }catch(e){}
}
function lvMapInit(box){
  var mapEl = $('#lv-map', box), st = $('#lv-st', box);
  lvLoadMap().then(function(){
    var dark = root.getAttribute('data-theme') === 'dark';
    LV.mk = null;
    LV.map = new maplibregl.Map({ container: mapEl, style: 'https://tiles.openfreemap.org/styles/' + (dark ? 'dark' : 'positron'), center: [-72.661991, 19.440369], zoom: 14, cooperativeGestures: false, attributionControl: { compact: true } });
    LV.map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    try{ var zd = document.createElement('div'); zd.style.cssText = 'display:flex;flex-direction:column;align-items:center;pointer-events:none;font:700 11px/1.1 system-ui,sans-serif'; zd.innerHTML = '<svg width="26" height="33" viewBox="0 0 24 30"><path d="M12 29S2 19.5 2 11.5a10 10 0 0 1 20 0C22 19.5 12 29 12 29Z" fill="#D4AF37" stroke="#fff" stroke-width="1.6"/><circle cx="12" cy="11.5" r="4" fill="#161a2c"/></svg><span style="padding:2px 6px;border-radius:99px;background:#fff;color:#161a2c;box-shadow:0 1px 5px rgba(0,0,0,.3);white-space:nowrap">Zetwal Organisation</span>'; new maplibregl.Marker({ element: zd, anchor: 'bottom' }).setLngLat([-72.661991, 19.440369]).addTo(LV.map); }catch(e){}
    LV.map.on('click', function(e){ lvSetPos(e.lngLat.lng, e.lngLat.lat, false); lvRev(e.lngLat.lng, e.lngLat.lat); });
  }).catch(function(){ mapEl.style.display = 'none'; if(st) st.textContent = 'Kat la pa chaje. Ekri adrès ou nan bwat la epi konfime.'; });
  $('#lv-gps', box).addEventListener('click', function(){
    if(!navigator.geolocation){ st.textContent = 'Telefòn lan pa bay pozisyon. Ekri adrès ou.'; return; }
    st.textContent = 'Map chèche pozisyon w…';
    navigator.geolocation.getCurrentPosition(function(p){ lvSetPos(p.coords.longitude, p.coords.latitude, true); lvRev(p.coords.longitude, p.coords.latitude); },
      function(){ st.textContent = 'Mwen pa rive jwenn pozisyon w. Pèmèt aksè a oswa ekri adrès ou.'; }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
  });
  function find(){
    var v = ($('#lv-ad', box).value || '').trim(); if(!v) return;
    st.textContent = 'Map chèche…';
    fetch('https://photon.komoot.io/api/?limit=1&lang=fr&bbox=-74.75,17.6,-71.3,20.3&q=' + encodeURIComponent(v + ' Gonaïves')).then(function(r){ return r.json(); }).then(function(j){
      var f = j && j.features && j.features[0];
      if(f){ var c = f.geometry.coordinates; lvSetPos(c[0], c[1], true); }
      else st.textContent = 'Mwen pa jwenn adrès sa a sou kat la. Mete pen an ak dwèt ou, oswa konfime adrès ou ekri a.';
    }).catch(function(){ st.textContent = 'Rechèch la pa mache kounye a. Mete pen an sou kat la oswa konfime adrès ou ekri a.'; });
  }
  $('#lv-go', box).addEventListener('click', find);
  $('#lv-ad', box).addEventListener('keydown', function(e){ if(e.key === 'Enter'){ e.preventDefault(); find(); } });
  $('#lv-ok', box).addEventListener('click', function(){
    var ad = ($('#lv-ad', box).value || '').trim();
    if(!ad && !LV.pos){ st.textContent = 'Make adrès ou oswa mete pen an sou kat la anvan.'; return; }
    LV.addr = ad; lvPickupDone(box);
  });
}
function lvPickupDone(box){
  var r = lvQuote(LV.kg || 1), tot = r.base + r.extra;
  var ph = box ? ($('#lv-ph', box).value || '').replace(/[^\d+]/g, '') : '';
  if(box){
    if(ph.replace(/\D/g, '').length < 8){ var st = $('#lv-st', box); if(st) st.textContent = 'Mete nimewo telefòn ou (chofè a pral rele w).'; return; }
    lss('zt-lv-phone', ph);
    var ok = $('#lv-ok', box); if(ok){ ok.disabled = true; ok.textContent = 'Map voye kòmand lan…'; }
  }
  LV.order = { kg: LV.kg, total: tot, plan: r.plan, trips: LV.trips === 2 ? 2 : 1, fee: LV.fee == null ? 100 : LV.fee, addr: LV.addr, lat: LV.pos ? LV.pos.lat : null, lng: LV.pos ? LV.pos.lng : null, phone: ph || LV.order && LV.order.phone || '', name: myName() };
  lvSubmit();
}
function lvAskSant(next){
  var Z = window.ZSant;
  function step(kind, q, after){
    lvSay(q, 'point', function(){
      var ch = Z.lists[kind].map(function(i){ return { l: i.n, fn: function(){ Z.set(kind, i.id); after(); } }; });
      ch.push({ l: 'San sant', fn: function(){ Z.set(kind, null); after(); } });
      lvChips(ch);
    });
  }
  step('boost', 'Anvan m voye kòmand lan : sant lan <b>enkli nan lesiv ou a</b> (gratis). Ki <b>pèl sant</b> ou prefere nou kite sou rad ou yo ?', function(){
    step('soft', 'Epi ki <b>adousisan</b> pou rense a ?', next);
  });
}
function lvSubmit(){
  var o = LV.order; if(!o) return;
  if(window.ZSant && ZSant.lists && !LV.santAsked){ LV.santAsked = true; return lvAskSant(function(){ lvSubmit(); }); }
  if(authState() === null || !window.ZLavriOrder){
    LV.step = 'login';
    lvSay('Pou m anrejistre kòmand lan, ou dwe <b>konekte</b> (oswa kreye yon kont). Mwen kenbe tout enfòmasyon w yo, w ap jis bezwen konekte.', 'point', function(el){
      addActs(el, [F('Konekte / Kreye kont', function(){ openAuthWith2('in'); }, true)]);
    });
    return;
  }
  LV.step = 'sending';
  window.ZLavriOrder(o).then(function(res){
    if(res && res.ok){
      LV.step = 'done'; LV.order = null; LV.santAsked = false; try{ localStorage.removeItem('zt-lv-pickup'); }catch(e){}
      lvSay('✅ <b>Kòmand ou anrejistre !</b> Koleksyon <b>' + o.kg + ' kg</b> (lesiv ≈ ' + money(o.total) + ' HTG + ' + (o.trips === 2 ? '2 trajè ' + money(o.fee * 2) : '1 trajè ' + money(o.fee)) + ' HTG = <b>≈ ' + money(o.total + o.fee * o.trips) + ' HTG</b>)' + (o.addr ? ' nan <b>' + esc(o.addr) + '</b>' : '') + '. Ekip Zetwal ap konfime l epi yon chofè ap rele w nan <b>' + esc(o.phone) + '</b>. ' + (o.trips === 2 ? 'Nap pote rad yo tounen lakay ou lè yo pwòp. ' : 'Ou vin pran rad yo nan Lavri a lè yo pare. ') + 'Ou ka swiv li nan lis kòmand ou yo.', 'cheer', function(el){
        addActs(el, [A('Swiv kòmand lan', 'taxi.html?swiv=' + encodeURIComponent(res.id) + '&t=order', true)]);
        lvChips([{ l: 'Ede m fè yon lòt lesiv', fn: function(){ lvStart(false); } }]);
      });
    } else if(res && res.login){
      LV.step = 'login'; lvSay('Ou dwe <b>konekte</b> anvan m anrejistre kòmand lan.', 'point', function(el){ addActs(el, [F('Konekte / Kreye kont', function(){ openAuthWith2('in'); }, true)]); });
    } else {
      LV.step = 'addr';
      lvSay('Padon, kòmand lan pa pase kounye a' + (res && res.err ? ' (' + esc(String(res.err).slice(0, 120)) + ')' : '') + '. Verifye koneksyon ou epi eseye ankò.', 'shrug', function(){
        lvChips([{ l: 'Eseye ankò', fn: function(){ lvSubmit(); } }]);
      });
    }
  });
}
D.addEventListener('zauth', function(){ if(LV.step === 'login' && LV.order && authState()){ setTimeout(function(){ lvOpen(); lvSubmit(); }, 400); } });
/* réponses libres pendant le parcours */
function lvTake(q){
  if(PG !== 'lavri') return false;
  var n = norm(q);
  if(/\b(ede m|ede mwen|ede-m|aide moi|aidez moi|help me)\b.*\b(lesiv|lave|lessive|lav)\b|^(lesiv|lessive)$/.test(n)){ msg(q, 'me'); inp.value = ''; lvStart(false); return true; }
  if(!LV.on) return false;
  if(LV.step === 'q1'){
    if(/^(wi|oui|yes|wi m|wi mwen)\b/.test(n)){ msg(q, 'me'); inp.value = ''; lvYes(); return true; }
    if(/^(non|nan|no|pa)\b/.test(n) && !/konn|konnen/.test(n)){ msg(q, 'me'); inp.value = ''; lvNo(); return true; }
    if(/pa konn|pa konnen|montre|aprann|ki jan|kijan/.test(n)){ msg(q, 'me'); inp.value = ''; lvTeach(); return true; }
  }
  if(LV.step === 'wait' && /^(fini|mwen fini|ok|wi)\b/.test(n)){ msg(q, 'me'); inp.value = ''; lvYes(); return true; }
  if(LV.step === 'kg'){ var kg = lvParseKg(q); if(kg){ msg(q, 'me'); inp.value = ''; lvKg(kg); return true; } }
  if(LV.step === 'trip'){
    if(/tounen|retou|retounen|epi/.test(n)){ msg(q, 'me'); inp.value = ''; lvTripPick(2); return true; }
    if(/selman|sèlman|ale/.test(n)){ msg(q, 'me'); inp.value = ''; lvTripPick(1); return true; }
  }
  if(LV.step === 'where'){
    if(/lakay|chech|vin |pran|domisil/.test(n)){ msg(q, 'me'); inp.value = ''; lvHome(); return true; }
    if(/pote|lavri|vini|mwen menm|m ap|map/.test(n)){ msg(q, 'me'); inp.value = ''; lvBring(); return true; }
  }
  return false;
}
/* fin de la présentation → Nateka reprend la parole */
(function(){
  if(PG !== 'lavri') return;
  var g = $('#guide'); if(!g || !window.MutationObserver) return;
  new MutationObserver(function(){ if(g.getAttribute('aria-hidden') === 'true' && LV.pendingGuide) setTimeout(lvAfterGuide, 500); }).observe(g, { attributes: true, attributeFilter: ['aria-hidden'] });
})();
/* démarrage automatique : 1re ouverture de la page, par personne (et par appareil) */
function lvKey(){ var a = authState(), u = a && a.user ? (a.user.uid || a.user.id || a.user.email || a.user.first || 'in') : 'anon'; return 'zt-lv-flow:' + u; }
function lvSeen(){ var k = lvKey(); return lsg(k) === '1' || (k !== 'zt-lv-flow:anon' && lsg('zt-lv-flow:anon') === '1'); }
if(PG === 'lavri'){
  var lvTry = 0, lvIv = setInterval(function(){
    lvTry++;
    if(authState() === undefined && lvTry < 8) return;      /* on attend la connexion (≈ 3 s max) */
    clearInterval(lvIv);
    try{
      if(lvSeen() || LV.on || pan.classList.contains('open')) return;
      if(D.body.classList.contains('lock')) return;          /* présentation ou fenêtre déjà ouverte */
      lss(lvKey(), '1'); lvStart(true);
    }catch(e){}
  }, 450);
}

decorate();
if(aiBtn){
  aiBtn.addEventListener('click', function(){ if(stage){ dismiss(true); } openPanel(); });
  var pre = function(){ if(use3d() && !S3.fail) load3d(); }; aiBtn.addEventListener('pointerdown', pre, { passive: true }); aiBtn.addEventListener('mouseenter', pre, { passive: true });
}
$('#p-x', pan).addEventListener('click', shut); veil.addEventListener('click', shut);
$('#p-go', pan).addEventListener('click', function(){ ask(inp.value); });
inp.addEventListener('keydown', function(e){ if(e.key === 'Enter') ask(inp.value); });
D.addEventListener('keydown', function(e){ if(e.key === 'Escape') shut(); });
/* pages sans événement zauth : on observe le DOM (connexion, prénom, points) */
if(!HOME && window.MutationObserver){
  var zt = 0, fire = function(){ clearTimeout(zt); zt = setTimeout(function(){ try{ D.dispatchEvent(new CustomEvent('zauth')); }catch(e){} }, 60); };
  var mo = new MutationObserver(fire);
  ['#who-btn', '#who-pt', '#who-nm', '#a-st'].forEach(function(sel){ var el = $(sel); if(el) mo.observe(el, { attributes: true, childList: true, characterData: true, subtree: true }); });
}
/* quand la connexion change, le panneau se remet à zéro pour reparler au bon interlocuteur */
var lastKey = null;
D.addEventListener('zauth', function(){
  var a = authState(), k = a ? 'in' : (a === null ? 'out' : '?');
  if(k !== lastKey && lastKey !== null && started){ started = false; body.innerHTML = ''; setChips([]); SESSION.last = ''; }
  lastKey = k; onAuth();
});
/* Au cas où l'événement est déjà passé, ou si l'authentification ne répond pas */
setTimeout(function(){ if(authState() !== undefined) onAuth(); }, 1500);

window.ZNat = { s3: S3, pg: PG, explain: function(q){ var qn = norm(q), tk = qn.split(' ').filter(Boolean); return INTENTS.map(function(it){ return [it.id, +(score(qn, tk, it.kwn || (it.kwn = it.kw.map(normKw))) * (it.w || 1)).toFixed(2)]; }).sort(function(a, b){ return b[1] - a[1]; }).slice(0, 4); }, ask: ask, open: openPanel, reply: reply, start: function(){ sss('zt-nat-off', ''); lss('zt-nat-ts', '0'); dead = false; launched = true; startGuest(); } };
})();

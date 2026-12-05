/* ══════════════════════════════════════════════════════════════
   ZETWAL — ÉNIGME DE 6 HEURES
   4 fois par jour (fenêtres 00-06, 06-12, 12-18, 18-24, heure de Port-au-Prince),
   une énigme s'affiche sur la page ouverte. Bonne réponse = niveau × 5 jetons de jeu.
   Mauvaise réponse = aucune perte. La réponse est vérifiée et les jetons crédités
   par le serveur (RPC zr_get / zr_answer) ; un seul essai par fenêtre et par compte.
   Les textes des énigmes viennent de edu-enigmes*.js (chargés à la demande).
   <script src="zenigme.js" defer></script>  ·  data-mode="pill" = pas de fenêtre
   automatique (pages de jeu en cours) : seulement une pastille discrète.
   ══════════════════════════════════════════════════════════════ */
(function(){
'use strict';
if(window.__zr) return; window.__zr = 1;

var SB = 'https://mzwibzvdcwapqrtbhxox.supabase.co';
var ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im16d2lienZkY3dhcHFydGJoeG94Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYxNzcxNTIsImV4cCI6MjA5MTc1MzE1Mn0.utazGnMswFOiArB66kfok7n2ds1Zr2wyVBRYVOFRT6c';
var FNKEY = 'sb_publishable_2kZsCCv5jrAce6XIH8oxew_tTH2uL85';
var FBCFG = { apiKey:'AIzaSyAjCnmtvu0tqlsNDEtKraKBG79y12qYeCQ', authDomain:'lavrizetwal.firebaseapp.com', projectId:'lavrizetwal',
  storageBucket:'lavrizetwal.firebasestorage.app', messagingSenderId:'291921316186', appId:'1:291921316186:web:f55e8b34526960df394b63' };

var ME = document.currentScript, PILL_ONLY = !!(ME && ME.getAttribute('data-mode') === 'pill');
var LI = { ht:0, fr:1, en:2, ru:3 };
var T = {
  ht:{ t:'Enigm', lv:'Nivo', win:'Ou ka genyen', coin:'jeton', later:'Pita', close:'Fèmen', ok:'Bon repons ! Bravo.', no:'Pa bon pou fwa sa a. Pa gen pèt.',
       right:'Bon repons lan :', total:'Total jeton ou :', login:'Konekte nan kont ou (Akèy) pou genyen jeton yo.', verify:'Verifye imèl ou pou ka genyen jeton yo.',
       minor:'Mòd timoun : ou jwe pou aprann, san jeton.', note:'4 enigm chak jou (chak 6 è). Si repons lan pa bon, ou pa pèdi anyen.',
       err:'Pa ka verifye kounye a. Eseye ankò pita.', expire:'Fenèt 6 è sa a fini. Yon nouvo enigm ap vini.', done:'Ou deja reponn enigm sa a.', pill:'Enigm disponib', why:'Eksplikasyon' },
  fr:{ t:'Énigme', lv:'Niveau', win:'Tu peux gagner', coin:'jetons', later:'Plus tard', close:'Fermer', ok:'Bonne réponse ! Bravo.', no:'Raté cette fois. Aucune perte.',
       right:'La bonne réponse :', total:'Ton total de jetons :', login:'Connecte-toi (Accueil) pour gagner les jetons.', verify:'Vérifie ton e-mail pour pouvoir gagner les jetons.',
       minor:'Mode enfant : tu joues pour apprendre, sans jetons.', note:'4 énigmes par jour (toutes les 6 h). Une mauvaise réponse ne fait rien perdre.',
       err:'Vérification impossible pour le moment. Réessaie plus tard.', expire:'Cette fenêtre de 6 h est terminée. Une nouvelle énigme arrive.', done:'Tu as déjà répondu à cette énigme.', pill:'Énigme disponible', why:'Explication' },
  en:{ t:'Riddle', lv:'Level', win:'You can win', coin:'tokens', later:'Later', close:'Close', ok:'Correct! Well done.', no:'Not this time. You lose nothing.',
       right:'The right answer:', total:'Your token total:', login:'Sign in (Home) to win tokens.', verify:'Verify your e-mail to be able to win tokens.',
       minor:'Kids mode: you play to learn, without tokens.', note:'4 riddles a day (every 6 h). A wrong answer costs nothing.',
       err:'Cannot verify right now. Try again later.', expire:'This 6-hour window is over. A new riddle is coming.', done:'You already answered this riddle.', pill:'Riddle available', why:'Explanation' },
  ru:{ t:'Загадка', lv:'Уровень', win:'Можно выиграть', coin:'жетонов', later:'Позже', close:'Закрыть', ok:'Верно! Молодец.', no:'В этот раз не вышло. Ничего не теряется.',
       right:'Правильный ответ:', total:'Всего жетонов:', login:'Войди в аккаунт (Главная), чтобы получать жетоны.', verify:'Подтверди e-mail, чтобы получать жетоны.',
       minor:'Детский режим: играешь, чтобы учиться, без жетонов.', note:'4 загадки в день (каждые 6 ч). За неверный ответ ничего не теряется.',
       err:'Сейчас проверить нельзя. Попробуй позже.', expire:'Это 6-часовое окно закончилось. Скоро будет новая загадка.', done:'Ты уже ответил на эту загадку.', pill:'Есть загадка', why:'Пояснение' }
};
function lg(){ var l = (document.documentElement.lang || '').slice(0,2).toLowerCase(); return LI[l] != null ? l : 'ht'; }
function tt(k){ return (T[lg()] || T.ht)[k]; }
function sget(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
function sset(k,v){ try{ localStorage.setItem(k,v); }catch(e){} }
function minorMode(){ try{ return localStorage.getItem('zmin:b') === '1' || !!JSON.parse(localStorage.getItem('zmin') || 'null'); }catch(e){ return false; } }
function seed(){ var s = sget('zr:seed'); if(!s){ s = Math.random().toString(36).slice(2,14) + Date.now().toString(36); sset('zr:seed', s); } return s; }

/* ── Identité : Firebase → jeton « pont » Supabase ─────────── */
function loadScript(src){ return new Promise(function(res,rej){ var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }
async function ensureFirebase(){
  if(window.firebase && firebase.auth) return true;
  try{
    var B = 'https://www.gstatic.com/firebasejs/9.22.1/';
    if(!window.firebase){ await loadScript(B + 'firebase-app-compat.js'); }
    if(!firebase.auth){ await loadScript(B + 'firebase-auth-compat.js'); }
    if(!firebase.firestore){ await loadScript(B + 'firebase-firestore-compat.js'); }
    return !!(window.firebase && firebase.auth);
  }catch(e){ return false; }
}
function authUser(){
  return new Promise(function(res){
    var done = false, tm = setTimeout(function(){ if(!done){ done = true; res(null); } }, 6000);
    ensureFirebase().then(function(ok){
      if(!ok){ if(!done){ done = true; clearTimeout(tm); res(null); } return; }
      try{
        if(!firebase.apps.length) firebase.initializeApp(FBCFG);
        var un = firebase.auth().onAuthStateChanged(function(u){ try{ un(); }catch(e){} if(!done){ done = true; clearTimeout(tm); res(u || null); } });
      }catch(e){ if(!done){ done = true; clearTimeout(tm); res(null); } }
    });
  });
}
var TOK = null;
async function bridgeToken(u){
  if(window.ZB && typeof ZB.token === 'function'){ try{ var t0 = await ZB.token(); if(t0) return t0; }catch(e){} }
  if(TOK && TOK.uid === u.uid && TOK.exp - Date.now() > 120000) return TOK.tok;
  try{
    var idt = await u.getIdToken();
    var r = await fetch(SB + '/functions/v1/fb-exchange', { method:'POST', headers:{ 'Content-Type':'application/json', 'Authorization':'Bearer ' + idt, 'apikey':FNKEY }, body:'{}' });
    if(!r.ok) return null;
    var j = await r.json(); if(!j || !j.token) return null;
    TOK = { uid:u.uid, tok:j.token, exp:Date.now() + (j.expires_in || 3600) * 1000 };
    return j.token;
  }catch(e){ return null; }
}
async function rpc(name, args, tok){
  var r = await fetch(SB + '/rest/v1/rpc/' + name, { method:'POST', headers:{ 'Content-Type':'application/json', 'apikey':ANON, 'Authorization':'Bearer ' + (tok || ANON) }, body:JSON.stringify(args || {}) });
  var j = null; try{ j = await r.json(); }catch(e){}
  if(!r.ok) throw new Error((j && (j.message || j.error)) || ('http ' + r.status));
  return j;
}

/* ── Banque d'énigmes (textes) chargée à la demande ─────────── */
async function bank(){
  if(!(window.ZE_ENIG && ZE_ENIG.R && ZE_ENIG.R.length > 100)){
    var base = (ME && ME.src) ? ME.src.replace(/[^\/]*$/, '') : '';
    try{ await loadScript(base + 'edu-enigmes.js'); await loadScript(base + 'edu-enigmes2.js'); await loadScript(base + 'edu-enigmes3.js'); }catch(e){}
  }
  return (window.ZE_ENIG && ZE_ENIG.R) || [];
}
function pickL(x){ return Array.isArray(x) ? (x[LI[lg()]] || x[0]) : x; }

/* ── Interface ─────────────────────────────────────────────── */
var ST = null, TOKEN = null, MODAL = null, PILL = null, TIMER = null;
function css(){
  if(document.getElementById('zr-css')) return;
  var s = document.createElement('style'); s.id = 'zr-css';
  s.textContent =
  '.zr-mask{position:fixed;inset:0;z-index:2147482000;display:grid;place-items:center;padding:16px;background:rgba(5,9,22,.62);backdrop-filter:blur(3px);font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}'+
  '.zr-box{width:min(560px,100%);max-height:calc(100dvh - 32px);overflow:auto;border-radius:18px;background:#0F1A38;color:#F2F4FA;border:1px solid rgba(231,198,90,.55);box-shadow:0 30px 70px -20px rgba(0,0,0,.8);padding:20px 20px 16px;animation:zrin .28s ease-out}'+
  '@keyframes zrin{from{opacity:0;transform:translateY(14px) scale(.98)}to{opacity:1;transform:none}}'+
  '@media(prefers-reduced-motion:reduce){.zr-box{animation:none}}'+
  '.zr-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px}'+
  '.zr-h{font:700 18px/1.2 Georgia,"Times New Roman",serif;margin:0;color:#E7C65A}'+
  '.zr-chip{font-size:12px;font-weight:700;padding:3px 10px;border-radius:99px;background:rgba(231,198,90,.16);color:#F5DE8C;border:1px solid rgba(231,198,90,.4)}'+
  '.zr-q{font:600 18px/1.5 Georgia,"Times New Roman",serif;margin:6px 0 14px;color:#fff}'+
  '.zr-opts{display:grid;gap:8px}'+
  '.zr-o{display:flex;gap:10px;align-items:flex-start;text-align:left;width:100%;font:500 15px/1.4 inherit;padding:11px 13px;border-radius:12px;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.06);color:#F2F4FA;cursor:pointer;transition:background .15s,border-color .15s}'+
  '.zr-o:hover:not(:disabled),.zr-o:focus-visible{background:rgba(231,198,90,.14);border-color:#E7C65A;outline:none}'+
  '.zr-o b{flex:none;width:22px;height:22px;border-radius:50%;display:grid;place-items:center;font-size:12px;background:rgba(255,255,255,.14)}'+
  '.zr-o:disabled{cursor:default}.zr-o.ok{background:rgba(52,211,153,.2);border-color:#34D399}.zr-o.bad{background:rgba(255,138,128,.18);border-color:#FF8A80}'+
  '.zr-msg{margin:14px 0 4px;font-size:15px;line-height:1.5}.zr-msg strong{color:#F5DE8C}.zr-why{margin:8px 0 0;font-size:14px;color:#C9D0E4;line-height:1.55}'+
  '.zr-pop{display:inline-block;font:800 26px/1 Georgia,serif;color:#E7C65A;animation:zrpop .6s ease-out}'+
  '@keyframes zrpop{0%{transform:scale(.5);opacity:0}60%{transform:scale(1.2);opacity:1}100%{transform:scale(1)}}'+
  '.zr-foot{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-top:14px}'+
  '.zr-note{font-size:12px;color:#9AA4C2;flex:1 1 220px}.zr-b{font:700 14px inherit;padding:9px 16px;border-radius:10px;border:1px solid #E7C65A;background:#E7C65A;color:#1B1503;cursor:pointer}'+
  '.zr-b.s{background:transparent;color:#F5DE8C}.zr-b:focus-visible{outline:2px solid #fff;outline-offset:2px}'+
  '.zr-a{color:#F5DE8C}'+
  '.zr-pill{position:fixed;left:50%;transform:translateX(-50%);bottom:max(14px,env(safe-area-inset-bottom,0px));z-index:2147481000;display:inline-flex;gap:8px;align-items:center;font:700 13px system-ui,sans-serif;padding:9px 14px;border-radius:99px;border:1px solid #E7C65A;background:#0F1A38;color:#F5DE8C;cursor:pointer;box-shadow:0 10px 26px -8px rgba(0,0,0,.6)}'+
  '.zr-pill:hover{background:#17265A}.zr-pill:focus-visible{outline:2px solid #fff;outline-offset:2px}';
  document.head.appendChild(s);
}
function el(tag, cls, txt){ var e = document.createElement(tag); if(cls) e.className = cls; if(txt != null) e.textContent = txt; return e; }
function hidePill(){ if(PILL){ PILL.remove(); PILL = null; } }
function showPill(){
  if(PILL || !ST || ST.answered) return; css();
  PILL = el('button', 'zr-pill'); PILL.type = 'button';
  PILL.appendChild(el('span', '', '🧩')); PILL.appendChild(el('span', '', tt('pill') + (ST.reward ? ' · +' + ST.reward + ' ' + tt('coin') : '')));
  PILL.onclick = function(){ openModal(); };
  document.body.appendChild(PILL);
}
function closeModal(skip){
  if(MODAL){ MODAL.remove(); MODAL = null; }
  document.removeEventListener('keydown', onKey, true);
  if(skip && ST && !ST.answered){ sset('zr:skip', ST.day + ':' + ST.slot); showPill(); }
}
function onKey(e){ if(e.key === 'Escape'){ e.stopPropagation(); closeModal(true); } }
function cacheState(){ if(ST) sset('zr:st', JSON.stringify({ end:ST.endMs, day:ST.day, slot:ST.slot, answered:!!ST.answered, who:ST.who, riddle:ST.riddle, lv:ST.lv, reward:ST.reward })); }

async function openModal(){
  if(!ST || MODAL) return; hidePill(); css();
  var R = await bank(), q = null;
  for(var i = 0; i < R.length; i++){ if(R[i].id === ST.riddle){ q = R[i]; break; } }
  if(!q){ return; }
  var mask = el('div', 'zr-mask'), box = el('div', 'zr-box');
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'zr-h');
  var top = el('div', 'zr-top'), h = el('h2', 'zr-h', '🧩 ' + tt('t')); h.id = 'zr-h'; top.appendChild(h);
  top.appendChild(el('span', 'zr-chip', tt('lv') + ' ' + ST.lv + ' · ' + '★'.repeat(ST.lv)));
  if(ST.reward > 0) top.appendChild(el('span', 'zr-chip', tt('win') + ' +' + ST.reward + ' ' + tt('coin')));
  box.appendChild(top);
  box.appendChild(el('p', 'zr-q', pickL(q.q)));
  var opts = el('div', 'zr-opts'), btns = [], msg = el('div', 'zr-msg'); msg.setAttribute('aria-live', 'polite');
  q.o.forEach(function(o, idx){
    var b = el('button', 'zr-o'); b.type = 'button'; b.appendChild(el('b', '', 'ABCD'.charAt(idx))); b.appendChild(el('span', '', pickL(o)));
    b.onclick = function(){ answer(idx); }; opts.appendChild(b); btns.push(b);
  });
  box.appendChild(opts); box.appendChild(msg);
  var foot = el('div', 'zr-foot'); foot.appendChild(el('span', 'zr-note', tt('note')));
  var later = el('button', 'zr-b s', tt('later')); later.type = 'button'; later.onclick = function(){ closeModal(true); }; foot.appendChild(later);
  box.appendChild(foot); mask.appendChild(box); document.body.appendChild(mask); MODAL = mask;
  document.addEventListener('keydown', onKey, true); setTimeout(function(){ if(btns[0]) btns[0].focus(); }, 60);

  var busy = false;
  async function answer(idx){
    if(busy) return; busy = true; btns.forEach(function(b){ b.disabled = true; });
    var res;
    try{ res = await rpc('zr_answer', { p_slot:ST.slot, p_riddle:ST.riddle, p_pick:idx, p_seed:seed() }, TOKEN); }
    catch(e){ msg.textContent = tt('err'); btns.forEach(function(b){ b.disabled = false; }); busy = false; return; }
    if(!res || !res.ok){
      var er = res && res.error; msg.textContent = er === 'expire' || er === 'changed' ? tt('expire') : er === 'deja' ? tt('done') : tt('err');
      if(er === 'deja'){ ST.answered = true; cacheState(); } if(er === 'expire' || er === 'changed'){ sset('zr:st', ''); }
      foot.replaceChild(closeBtn(), later); return;
    }
    btns.forEach(function(b, k){ if(k === res.answer) b.classList.add('ok'); else if(k === idx) b.classList.add('bad'); });
    msg.textContent = '';
    if(res.correct){
      var line = el('div', '', ''); line.appendChild(el('strong', '', tt('ok'))); msg.appendChild(line);
      if(res.reward > 0){ var p = el('div', 'zr-pop', '+' + res.reward + ' 🪙'); msg.appendChild(p);
        if(res.balance != null){ msg.appendChild(el('div', 'zr-why', tt('total') + ' ' + res.balance)); }
        try{ window.dispatchEvent(new CustomEvent('zenigme:reward', { detail:{ reward:res.reward, balance:res.balance } })); }catch(e){} }
    } else {
      msg.appendChild(el('div', '', tt('no'))); var ra = el('div', 'zr-why'); ra.appendChild(document.createTextNode(tt('right') + ' ')); ra.appendChild(el('span', 'zr-a', 'ABCD'.charAt(res.answer) + ' — ' + pickL(q.o[res.answer]))); msg.appendChild(ra);
    }
    if(q.w){ var w = pickL(q.w); if(w){ var wd = el('p', 'zr-why'); wd.appendChild(el('strong', '', tt('why') + ' : ')); wd.appendChild(document.createTextNode(w)); msg.appendChild(wd); } }
    if(res.minor){ msg.appendChild(el('div', 'zr-why', tt('minor'))); }
    else if(!res.logged){ var lg1 = el('div', 'zr-why'); lg1.appendChild(document.createTextNode(tt('login') + ' ')); var a = el('a', 'zr-a', 'zetwal.org'); a.href = 'index.html'; lg1.appendChild(a); msg.appendChild(lg1); }
    else if(!res.verified){ msg.appendChild(el('div', 'zr-why', tt('verify'))); }
    ST.answered = true; cacheState(); hidePill(); if(!res.logged) sset('zr:anon', ST.day + ':' + ST.slot);
    foot.replaceChild(closeBtn(), later);
  }
  function closeBtn(){ var b = el('button', 'zr-b', tt('close')); b.type = 'button'; b.onclick = function(){ closeModal(false); }; setTimeout(function(){ b.focus(); }, 30); return b; }
}

/* ── Démarrage : une fois par chargement de page, puis à chaque fin de fenêtre ── */
async function start(){
  clearTimeout(TIMER);
  var c = null; try{ c = JSON.parse(sget('zr:st') || 'null'); }catch(e){}
  if(c && c.end > Date.now() && c.answered && c.who !== 'anon'){ schedule(c.end); return; }
  var u = null, tok = null, minor = minorMode();
  if(!minor){ u = await authUser(); if(u) tok = await bridgeToken(u); }
  TOKEN = tok;
  var g;
  try{ g = await rpc('zr_get', { p_seed:seed() }, tok); }catch(e){ return; }
  if(!g || !g.on) return;
  var endMs = new Date(g.ends_at).getTime();
  ST = { day:g.day, slot:g.slot, endMs:endMs, riddle:g.riddle, lv:g.lv, reward:g.reward, answered:!!g.answered, who:tok ? 'user' : 'anon' };
  if(ST.answered){ cacheState(); schedule(endMs); return; }
  schedule(endMs);
  if(!tok && sget('zr:anon') === (ST.day + ':' + ST.slot)) return;
  if(/[?&]zp=enigme\b/.test(location.search)) sset('zr:skip', ''); /* arrivée depuis la notification */
  var skipped = sget('zr:skip') === (ST.day + ':' + ST.slot);
  if(PILL_ONLY || skipped){ showPill(); return; }
  var nt = document.documentElement.getAttribute('data-nt'); if(nt === 'wait' || nt === 'run'){ TIMER = setTimeout(start, 3000); return; } /* Nateka parle d'abord */
  openModal();
}
function schedule(endMs){ var ms = endMs - Date.now() + 2500; if(ms > 0 && ms < 7 * 3600 * 1000) TIMER = setTimeout(function(){ closeModal(false); hidePill(); sset('zr:st', ''); start(); }, ms); }

function boot(){ setTimeout(function(){ start().catch(function(){}); }, 2800); }
if(document.readyState === 'complete') boot(); else window.addEventListener('load', boot);
})();

/* ════════════════════════════════════════════════════════════════
   ZETWAL — Fiche de reçu automatique + petit son au prélèvement
   Après un achat, une commande, une course ou une transaction (points
   ou jetons), une fiche monte toute seule avec tous les détails (et la
   photo des articles s'il y en a). Un petit son accompagne chaque
   prélèvement. Rien n'est stocké : tout vient du serveur (z_recent_tx).
   Langue : français sur les pages en « fr », créole sur « ht ».
   ════════════════════════════════════════════════════════════════ */
(function(){
'use strict';
if(window.__zrecu) return; window.__zrecu = 1;

var LANG = String(document.documentElement.lang || 'fr').slice(0,2) === 'ht' ? 'ht' : 'fr';
var TX = {
  fr:{ close:'Fermer', copy:'Copier la référence', copied:'Référence copiée', sound:'Son', soundOn:'Son activé', soundOff:'Son coupé', date:'Date', ref:'Référence', status:'Statut', total:'Total', subtotal:'Sous-total', cardDisc:'Remise carte Zetwal', service:'Frais de service', delivery:'Livraison',
    paidWith:'Payé avec', before:'Solde avant', after:'Solde après', address:'Adresse', partner:'Boutique / partenaire', mode:'Mode', pickup:'Retrait sur place', deliv:'Livraison à domicile', counter:'Avec', note:'Note', from:'Départ', to:'Arrivée', dist:'Distance', dur:'Durée', driver:'Chauffeur', vehicle:'Véhicule', qty:'Quantité', items:'Articles',
    points:'points', jetons:'jetons', pointsOne:'point', jetonOne:'jeton', cash:'Espèces', pts:'Points', toPay:'À payer', unpaid:'Paiement en attente', paid:'Payé',
    tOrder:'Commande enregistrée', tManje:'Commande de repas', tPake:'Commande de colis', tLavri:'Collecte de linge (Lavri)', tShopO:'Achat à la boutique Zetwal', sched:'Livraison / retrait prévu', nbItems:'Articles',  tIncoming:'Nouvelle commande reçue', client:'Client', phone:'Téléphone', prep:'À préparer', tOrderPaid:'Achat payé', tRide:'Course commandée', tShop:'Achat à la boutique Zetwal', tTransferOut:'Transfert envoyé', tTransferIn:'Transfert reçu', tCredit:'Points ajoutés', tDebit:'Paiement', tRefund:'Remboursement', tPayout:'Paiement reçu', tWithdraw:'Retrait', tReward:'Récompense',
    gEntry:'Mise prélevée', gWin:'Gain reçu', gBuy:'Achat dans la boutique de jeux', gItem:'Objet acheté', gFee:'Pénalité', gCredit:'Jetons reçus', gDebit:'Jetons dépensés', gDaily:'Récompense du jour', gGeneric:'Mouvement de jetons',
    st:{ done:'Terminé', pending:'En attente', paid:'Payé', accepted:'Accepté', new:'Nouvelle', open:'Ouverte', cancelled:'Annulée', refused:'Refusée', assigned:'Chauffeur assigné', ongoing:'En cours', delivered:'Livré' } },
  ht:{ close:'Fèmen', copy:'Kopye referans lan', copied:'Referans kopye', sound:'Son', soundOn:'Son limen', soundOff:'Son koupe', date:'Dat', ref:'Referans', status:'Estati', total:'Total', subtotal:'Sou-total', cardDisc:'Rabè kat Zetwal', service:'Frè sèvis', delivery:'Livrezon',
    paidWith:'Peye ak', before:'Balans anvan', after:'Balans apre', address:'Adrès', partner:'Boutik / patnè', mode:'Mòd', pickup:'Pran nan boutik la', deliv:'Livrezon lakay', counter:'Ak', note:'Nòt', from:'Depa', to:'Destinasyon', dist:'Distans', dur:'Dire', driver:'Chofè', vehicle:'Veyikil', qty:'Kantite', items:'Atik',
    points:'pwen', jetons:'jeton', pointsOne:'pwen', jetonOne:'jeton', cash:'Kach', pts:'Pwen', toPay:'Pou peye', unpaid:'Peman annatant', paid:'Peye',
    tOrder:'Kòmand anrejistre', tManje:'Kòmand manje', tPake:'Kòmand pake', tLavri:'Koleksyon lesiv (Lavri)', tShopO:'Acha nan Zetwal Shop', sched:'Livrezon / retrè prevwa', nbItems:'Atik',  tIncoming:'Nouvo kòmand resevwa', client:'Kliyan', phone:'Telefòn', prep:'Pou prepare', tOrderPaid:'Acha peye', tRide:'Kous kòmande', tShop:'Acha nan Zetwal Shop', tTransferOut:'Transfè voye', tTransferIn:'Transfè resevwa', tCredit:'Pwen ajoute', tDebit:'Peman', tRefund:'Ranbousman', tPayout:'Peman resevwa', tWithdraw:'Retrè', tReward:'Rekonpans',
    gEntry:'Mize pran', gWin:'Genyen resevwa', gBuy:'Acha nan boutik jwèt yo', gItem:'Objè achte', gFee:'Penalite', gCredit:'Jeton resevwa', gDebit:'Jeton depanse', gDaily:'Rekonpans jou a', gGeneric:'Mouvman jeton',
    st:{ done:'Fini', pending:'Annatant', paid:'Peye', accepted:'Aksepte', new:'Nouvo', open:'Ouvè', cancelled:'Anile', refused:'Refize', assigned:'Chofè asiyen', ongoing:'Ap fèt', delivered:'Livre' } }
}[LANG];

/* ── petits outils ── */
function $(s, r){ return (r || document).querySelector(s); }
function el(t, cls, txt){ var e = document.createElement(t); if(cls) e.className = cls; if(txt != null) e.textContent = txt; return e; }
function num(v){ var n = Number(v); return isFinite(n) ? n : null; }
function fmt(v, max){ var n = num(v); if(n == null) return '—'; return n.toLocaleString('fr-FR', { maximumFractionDigits: max == null ? 2 : max }).replace(/[  ]/g, ' '); }
function when(t){ try{ return new Date(t).toLocaleString('fr-FR', { timeZone:'America/Port-au-Prince', day:'numeric', month:'long', year:'numeric', hour:'2-digit', minute:'2-digit' }); }catch(e){ return String(t || ''); } }
function shortRef(s){ s = String(s || ''); return s.length > 13 ? s.slice(0, 8).toUpperCase() : s.toUpperCase(); }
function okUrl(u){ return typeof u === 'string' && /^(https?:\/\/|\/|[\w-]+\/)/i.test(u) && !/^javascript:/i.test(u); }
var OWN = null, ALT = 0;
var SB_URL = 'https://mzwibzvdcwapqrtbhxox.supabase.co', SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im16d2lienZkY3dhcHFydGJoeG94Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYxNzcxNTIsImV4cCI6MjA5MTc1MzE1Mn0.utazGnMswFOiArB66kfok7n2ds1Zr2wyVBRYVOFRT6c';
function globalClient(){
  try{ if(typeof sb !== 'undefined' && sb && typeof sb.rpc === 'function') return sb; }catch(e){}
  try{ if(typeof db !== 'undefined' && db && typeof db.rpc === 'function') return db; }catch(e){}
  return null;
}
/* Beaucoup de pages gardent leur client dans une fonction privée : on crée donc notre propre client.
   Le pont d'identité (zb-bridge) enveloppe createClient et ajoute le jeton de la personne connectée. */
function ownClient(){
  if(OWN) return OWN;
  try{
    if(window.supabase && typeof window.supabase.createClient === 'function'){
      OWN = window.supabase.createClient(SB_URL, SB_KEY, { auth:{ persistSession:false, autoRefreshToken:false, detectSessionInUrl:false } });
    }
  }catch(e){ OWN = null; }
  return OWN;
}
function client(){
  var g = globalClient(), o = ownClient();
  if(ALT % 2 === 0) return o || g;
  return g || o;
}
function store(k, v){ try{ if(v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); }catch(e){} return null; }

/* ── son : fichiers audio générés (jouent même en mode silencieux de l'iPhone) + WebAudio en secours ── */
var AC = null;
try{ if(navigator.audioSession) navigator.audioSession.type = 'playback'; }catch(e){}
function ctx(){ if(!AC){ try{ AC = new (window.AudioContext || window.webkitAudioContext)(); }catch(e){} } return AC; }
function pack(pcm){
  var len = pcm.length, i, buf = new ArrayBuffer(44 + len * 2), dv = new DataView(buf);
  function ws(o, s2){ for(var q = 0; q < s2.length; q++) dv.setUint8(o + q, s2.charCodeAt(q)); }
  ws(0, 'RIFF'); dv.setUint32(4, 36 + len * 2, true); ws(8, 'WAVE'); ws(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, 22050, true); dv.setUint32(28, 22050 * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); ws(36, 'data'); dv.setUint32(40, len * 2, true);
  for(i = 0; i < len; i++) dv.setInt16(44 + i * 2, Math.max(-32767, Math.min(32767, pcm[i])), true);
  return URL.createObjectURL(new Blob([buf], { type:'audio/wav' }));
}
/* Son de caisse enregistreuse : déclic mécanique + « ka » grave + « tching » de clochette + petites pièces */
function cashWav(){
  var sr = 22050, len = Math.ceil(1.5 * sr), pcm = new Float32Array(len), i, seed = 7;
  function rnd(){ seed = (seed * 16807) % 2147483647; return seed / 2147483647 * 2 - 1; }
  function ping(f, t0, d, amp, inh){ var s0 = Math.floor(t0 * sr), n = Math.floor(d * sr);
    for(var k = 0; k < n && s0 + k < len; k++){ var t = k / sr, e = Math.min(1, k / (sr * .004)) * Math.exp(-5 * k / n);
      pcm[s0 + k] += amp * e * (Math.sin(2 * Math.PI * f * t) + (inh ? .45 * Math.sin(2 * Math.PI * f * 2.76 * t) + .2 * Math.sin(2 * Math.PI * f * 5.4 * t) : 0)); } }
  var n1 = Math.floor(.05 * sr), lp = 0;                                  /* « cha » : déclic de tiroir */
  for(i = 0; i < n1; i++){ lp += (rnd() - lp) * .35; pcm[i] += lp * 9000 * Math.exp(-6 * i / n1); }
  ping(170, .045, .09, 9000, false);                                       /* « ka » : tiroir qui s'ouvre */
  ping(2093, .13, .9, 5200, true); ping(2637, .21, .8, 3600, true);        /* « tching » : clochette */
  ping(3136, .52, .16, 2200, false); ping(3520, .6, .16, 2000, false); ping(4186, .68, .22, 2000, false);  /* pièces */
  var mx = 1; for(i = 0; i < len; i++) mx = Math.max(mx, Math.abs(pcm[i]));
  var out = new Int16Array(len); for(i = 0; i < len; i++) out[i] = pcm[i] * 22000 / mx; return pack(out);
}
var SND = {};
function snd(name){
  if(SND[name]) return SND[name];
  try{
    if(name !== 'coin') return null;
    var url = cashWav();
    var a = new Audio(url); a.preload = 'auto'; a.setAttribute('playsinline', ''); SND[name] = a;
  }catch(e){ SND[name] = null; }
  return SND[name];
}
var unlocked = false;
function unlock(){
  var a = ctx(); if(a && a.state === 'suspended'){ try{ a.resume(); }catch(e){} }
  if(unlocked) return; unlocked = true;
  ['coin'].forEach(function(n){
    var el = snd(n); if(!el) return;
    try{ el.muted = true; var p = el.play(); var done = function(){ try{ el.pause(); el.currentTime = 0; el.muted = false; }catch(e){} }; if(p && p.then) p.then(done, function(){ el.muted = false; unlocked = false; }); else done(); }catch(e){ unlocked = false; }
  });
}
['pointerdown','touchstart','touchend','keydown','click'].forEach(function(ev){ addEventListener(ev, unlock, { passive:true, capture:true }); });
function muted(){ try{ return localStorage.getItem('zr-snd') === '0' || localStorage.getItem('zj-snd') === '0'; }catch(e){ return false; } }
function webBeep(notes, type){
  var a = ctx(); if(!a) return;
  try{ if(a.state === 'suspended') a.resume(); }catch(e){}
  var t0 = a.currentTime + .02;
  notes.forEach(function(n){
    var o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(n[0], t0 + n[1]);
    g.gain.setValueAtTime(0.0001, t0 + n[1]); g.gain.exponentialRampToValueAtTime(.18, t0 + n[1] + .02); g.gain.exponentialRampToValueAtTime(.0001, t0 + n[1] + n[2]);
    o.connect(g); g.connect(a.destination); o.start(t0 + n[1]); o.stop(t0 + n[1] + n[2] + .02);
  });
}
function play(name){
  if(name !== 'coin' || muted()) return;
  var el = snd('coin'), ok = false;
  if(el){ try{ el.muted = false; el.currentTime = 0; var p = el.play(); if(p && p.catch) p.catch(function(){ webBeep([[2093, 0, .5], [2637, .1, .5]], 'sine'); }); ok = true; }catch(e){} }
  if(!ok) webBeep([[2093, 0, .5], [2637, .1, .5]], 'sine');
}
function coin(){ play('coin'); }
function chime(){ /* sons retirés : seul le son de dépense est conservé */ }
window.addEventListener('pageshow', function(){ try{ snd('coin'); }catch(e){} });

/* ── style ── */
var css = [
'#zr-root{position:fixed;inset:0;z-index:2147483100;pointer-events:none;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}',
'#zr-root *{box-sizing:border-box}',
'.zr-mask{position:absolute;inset:0;background:rgba(6,8,16,.55);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);opacity:0;transition:opacity .25s;pointer-events:auto}',
'.zr-mask.on{opacity:1}',
'.zr-sheet{position:absolute;left:50%;bottom:0;width:min(100%,460px);max-height:92vh;overflow:auto;transform:translate(-50%,105%);transition:transform .38s cubic-bezier(.2,.9,.25,1);background:#15130d;color:#f6f1e1;border:1px solid rgba(201,168,76,.45);border-bottom:0;border-radius:22px 22px 0 0;padding:20px 20px calc(18px + env(safe-area-inset-bottom,0px));box-shadow:0 -18px 60px rgba(0,0,0,.55);pointer-events:auto}',
'.zr-sheet.on{transform:translate(-50%,0)}',
'.zr-grip{width:44px;height:4px;border-radius:4px;background:rgba(246,241,225,.25);margin:0 auto 12px}',
'.zr-head{display:flex;align-items:center;gap:12px;margin-bottom:4px}',
'.zr-ic{flex:none;width:44px;height:44px;border-radius:50%;display:grid;place-items:center;font-size:1.3rem;background:rgba(201,168,76,.16);border:1px solid rgba(201,168,76,.5)}',
'.zr-ic.cr{background:rgba(70,190,120,.15);border-color:rgba(70,190,120,.55)}',
'.zr-ttl{font-size:1.12rem;font-weight:700;line-height:1.25}',
'.zr-sub{font-size:.8rem;opacity:.7;margin-top:2px}',
'.zr-big{font-size:2rem;font-weight:800;letter-spacing:-.01em;margin:10px 0 2px;color:#f0d060}',
'.zr-big.cr{color:#5fd39a}',
'.zr-unit{font-size:.9rem;font-weight:600;opacity:.8;margin-left:6px}',
'.zr-items{margin:12px 0 6px;display:grid;gap:8px}',
'.zr-it{display:grid;grid-template-columns:56px 1fr auto;gap:10px;align-items:center;padding:8px;border-radius:14px;background:rgba(255,255,255,.05)}',
'.zr-it.np{grid-template-columns:1fr auto}',
'.zr-ph{width:56px;height:56px;border-radius:12px;object-fit:cover;background:rgba(255,255,255,.08)}',
'.zr-it b{display:block;font-size:.92rem;line-height:1.3;overflow-wrap:anywhere}',
'.zr-it small{opacity:.7;font-size:.78rem}',
'.zr-it .pr{font-weight:700;font-size:.9rem;white-space:nowrap}',
'.zr-rows{margin:10px 0 0;border-top:1px solid rgba(255,255,255,.1)}',
'.zr-row{display:flex;justify-content:space-between;gap:16px;padding:9px 0;border-bottom:1px solid rgba(255,255,255,.07);font-size:.88rem}',
'.zr-row span:first-child{opacity:.65;flex:none}',
'.zr-row span:last-child{text-align:right;overflow-wrap:anywhere;font-weight:600}',
'.zr-row.tot span:last-child{color:#f0d060;font-size:1rem}',
'.zr-acts{display:flex;gap:8px;margin-top:16px;flex-wrap:wrap}',
'.zr-btn{flex:1 1 auto;padding:13px 16px;border-radius:99px;border:1px solid rgba(201,168,76,.7);background:#c9a84c;color:#1a1405;font:700 .92rem inherit;cursor:pointer}',
'.zr-btn.q{background:transparent;color:#f6f1e1;border-color:rgba(246,241,225,.3);font-weight:600}',
'a.zr-btn{display:inline-block;text-align:center;text-decoration:none}',
'.zr-btn:focus-visible{outline:3px solid #fff;outline-offset:2px}',
'.zr-toasts{position:absolute;left:50%;bottom:calc(14px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);width:min(94vw,380px);display:grid;gap:8px;pointer-events:none}',
'.zr-toast{display:grid;grid-template-columns:auto 1fr auto;gap:10px;align-items:center;padding:10px 14px;border-radius:16px;background:#15130d;color:#f6f1e1;border:1px solid rgba(201,168,76,.5);box-shadow:0 10px 30px rgba(0,0,0,.45);pointer-events:auto;cursor:pointer;opacity:0;transform:translateY(16px);transition:opacity .3s,transform .3s;text-align:left;font:inherit}',
'.zr-toast.on{opacity:1;transform:none}',
'.zr-toast .zr-ic{width:34px;height:34px;font-size:1rem}',
'.zr-toast b{display:block;font-size:.88rem}.zr-toast small{display:block;opacity:.7;font-size:.76rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
'.zr-toast .am{font-weight:800;color:#f0d060;white-space:nowrap}.zr-toast .am.cr{color:#5fd39a}',
'@media (prefers-reduced-motion:reduce){.zr-sheet,.zr-mask,.zr-toast{transition:none}}'
].join('\n');
var st = document.createElement('style'); st.id = 'zr-css'; st.textContent = css; (document.head || document.documentElement).appendChild(st);

var root = null, toasts = null;
function ensureRoot(){
  if(root && root.isConnected) return;
  root = el('div'); root.id = 'zr-root'; root.setAttribute('aria-live', 'polite');
  toasts = el('div', 'zr-toasts'); root.appendChild(toasts);
  document.body.appendChild(root);
}

/* ── libellés ── */
var GAME_RX = /(_entry|_win|_gain|_settle|_error|_serie|_streak|^enigme|^daily|^sitiyasyon|^reward)/;
function unitOf(src, n){ var one = Math.abs(n) === 1; return src === 'jetons' ? (one ? TX.jetonOne : TX.jetons) : (one ? TX.pointsOne : TX.points); }
function orderTitle(o){
  if(!o) return TX.tOrder;
  if(o.type === 'ride') return TX.tRide;
  if(o.kind === 'manje') return TX.tManje;
  if(o.kind === 'pake') return TX.tPake;
  if(o.kind === 'lavri') return TX.tLavri || TX.tOrder;
  if(o.kind === 'shop') return TX.tShopO;
  return TX.tOrder;
}
function titleFor(ev){
  var k = String(ev.kind || '');
  if(ev.src === 'incoming') return TX.tIncoming + (ev.order && ev.order.kind === 'manje' ? ' · ' + TX.tManje.toLowerCase() : '');
  if(ev.src === 'order') return orderTitle(ev.order);
  if(ev.src === 'ride') return TX.tRide;
  if(ev.src === 'points'){
    if(ev.order) return orderTitle(ev.order);
    if(k === 'charge') return /shop/i.test(ev.reason || '') ? TX.tShop : TX.tDebit;
    if(k === 'transfer_out') return TX.tTransferOut;
    if(k === 'transfer_in') return TX.tTransferIn;
    if(/refund|rembours/i.test(k)) return TX.tRefund;
    if(/payout|partner/i.test(k)) return TX.tPayout;
    if(/withdraw|retrait/i.test(k)) return TX.tWithdraw;
    if(/reward|bonus|cashback/i.test(k)) return TX.tReward;
    if(/credit/i.test(k) || ev.delta > 0) return TX.tCredit;
    return TX.tDebit;
  }
  if(/_entry$/.test(k)) return TX.gEntry;
  if(/_win$|_gain$|_settle$/.test(k)) return ev.delta >= 0 ? TX.gWin : TX.gEntry;
  if(k === 'boutique') return TX.gBuy;
  if(/item/.test(k)) return TX.gItem;
  if(/error|penal/.test(k)) return TX.gFee;
  if(/^daily|serie|streak/.test(k)) return TX.gDaily;
  return ev.delta > 0 ? TX.gCredit : (ev.delta < 0 ? TX.gDebit : TX.gGeneric);
}
function iconFor(ev){
  if(ev.src === 'incoming') return '🔔';
  if(ev.src === 'ride' || (ev.order && ev.order.type === 'ride')) return '🚕';
  if(ev.src === 'order' || ev.order) return '🛍️';
  if(ev.src === 'jetons') return /_entry|_win|_settle|_gain/.test(ev.kind || '') ? '🎮' : (/boutique|item/.test(ev.kind || '') ? '🛒' : '🪙');
  if(/transfer/.test(ev.kind || '')) return '🔁';
  return ev.delta > 0 ? '💰' : '🧾';
}
function stLabel(s){ return TX.st[String(s || '').toLowerCase()] || (s ? String(s) : ''); }

function fichUrl(ev){
  var sc = ev.src, id = '';
  if(sc === 'points') id = String(ev.id).replace(/^p:/, '');
  else if(sc === 'jetons') id = String(ev.id).replace(/^j:/, '');
  else if(sc === 'ride') { id = String((ev.order && ev.order.id) || ev.rid || ''); }
  else { id = String((ev.order && ev.order.id) || ev.rid || ''); sc = 'order'; }
  if(!id) return '';
  return 'recu.html?s=' + encodeURIComponent(sc) + '&id=' + encodeURIComponent(id) + '&l=' + LANG;
}
/* ── fiche complète ── */
var openSheet = null, sheetQueue = [];
function row(parent, k, v, cls){ if(v == null || v === '') return; var r = el('div', 'zr-row' + (cls ? ' ' + cls : '')); r.appendChild(el('span', '', k)); r.appendChild(el('span', '', v)); parent.appendChild(r); }
function money(v){ var n = num(v); return n == null ? '' : fmt(n) + ' HTG'; }

function buildBody(ev, box){
  var o = ev.order, rows = el('div', 'zr-rows');
  if(o && o.type === 'order' && o.items && o.items.length){
    var list = el('div', 'zr-items');
    o.items.forEach(function(it){
      var has = okUrl(it.img), li = el('div', 'zr-it' + (has ? '' : ' np'));
      if(has){ var im = el('img', 'zr-ph'); im.alt = ''; im.loading = 'lazy'; im.decoding = 'async'; im.referrerPolicy = 'no-referrer'; im.src = it.img; im.onerror = function(){ li.classList.add('np'); if(im.parentNode) im.parentNode.removeChild(im); }; li.appendChild(im); }
      var tx = el('div'); tx.appendChild(el('b', '', it.name || '—')); tx.appendChild(el('small', '', TX.qty + ' : ' + (it.q || it.qty || 1) + (it.price != null ? ' × ' + fmt(it.price) + ' HTG' : ''))); li.appendChild(tx);
      var tot = num(it.price) != null ? num(it.price) * (num(it.q || it.qty) || 1) : null; li.appendChild(el('div', 'pr', tot != null ? fmt(tot) + ' HTG' : ''));
      list.appendChild(li);
    });
    box.appendChild(list);
  }
  if(o && o.type === 'ride'){
    var pics = [o.driver_photo, o.vehicle_photo].filter(okUrl);
    if(pics.length){ var l2 = el('div', 'zr-items'); pics.forEach(function(p, i){ var li = el('div', 'zr-it'); var im = el('img', 'zr-ph'); im.alt = ''; im.loading = 'lazy'; im.referrerPolicy = 'no-referrer'; im.src = p; im.onerror = function(){ li.style.display = 'none'; }; li.appendChild(im); var tx = el('div'); tx.appendChild(el('b', '', i === 0 ? (o.driver || TX.driver) : TX.vehicle)); li.appendChild(tx); li.appendChild(el('div')); l2.appendChild(li); }); box.appendChild(l2); }
  }
  row(rows, TX.date, when(ev.t));
  row(rows, TX.ref, shortRef((o && o.id) || ev.ref || ev.rid));
  if(o && o.type === 'order'){
    if(o.incoming){ row(rows, TX.client, o.client_name); row(rows, TX.phone, o.client_phone); }
    row(rows, TX.partner, o.partner);
    if(o.items && o.items.length) row(rows, TX.nbItems, String(o.items.reduce(function(a, it){ return a + (num(it.q || it.qty) || 1); }, 0)));
    row(rows, TX.mode, o.mode === 'pickup' ? TX.pickup : (o.mode === 'delivery' ? TX.deliv : o.mode));
    row(rows, TX.address, o.address);
    if(o.scheduled_for) row(rows, TX.sched, when(o.scheduled_for));
    row(rows, TX.driver, o.driver);
    if(num(o.subtotal)) row(rows, TX.subtotal, money(o.subtotal));
    if(num(o.card_discount) > 0) row(rows, TX.cardDisc + (num(o.card_pct) ? ' (' + fmt(o.card_pct) + ' %)' : ''), '− ' + money(o.card_discount));
    if(num(o.service_fee)) row(rows, TX.service, money(o.service_fee));
    if(num(o.delivery_fee)) row(rows, TX.delivery, money(o.delivery_fee));
    row(rows, TX.total, money(o.total), 'tot');
    var pw = String(o.paid_with || '').toLowerCase();
    row(rows, TX.paidWith, /pwen|point/.test(pw) ? TX.pts + (num(o.points_used) ? ' (' + fmt(o.points_used) + ')' : '') : (/cash|kach/.test(pw) ? TX.cash : o.paid_with));
    if(/cash|kach/.test(pw) && String(o.pay_status || '') !== 'paid' && String(o.pay_status || '') !== 'confirmed') row(rows, TX.status, TX.unpaid);
    else row(rows, TX.status, stLabel(o.status));
    row(rows, TX.note, o.notes);
  } else if(o && o.type === 'ride'){
    row(rows, TX.from, o.from || o.from_zone);
    row(rows, TX.to, o.to || o.to_zone);
    if(num(o.distance_km)) row(rows, TX.dist, fmt(o.distance_km, 1) + ' km');
    if(num(o.duration_min)) row(rows, TX.dur, fmt(o.duration_min, 0) + ' min');
    row(rows, TX.vehicle, o.vehicle || o.mode);
    row(rows, TX.driver, o.driver);
    row(rows, TX.total, num(o.price) != null ? fmt(o.price) + ' HTG' : '', 'tot');
    var pw2 = String(o.paid_with || '').toLowerCase();
    row(rows, TX.paidWith, /pwen|point/.test(pw2) ? TX.pts + (num(o.points_used) ? ' (' + fmt(o.points_used) + ')' : '') : (/cash|kach/.test(pw2) ? TX.cash : o.paid_with));
    row(rows, TX.status, stLabel(o.status));
  } else {
    row(rows, TX.counter, ev.counter);
    row(rows, TX.note, ev.note);
    row(rows, TX.status, stLabel(ev.status));
  }
  if(ev.before != null && num(ev.before) != null) row(rows, TX.before, fmt(ev.before) + ' ' + unitOf(ev.src, 2));
  if(ev.after != null && num(ev.after) != null) row(rows, TX.after, fmt(ev.after) + ' ' + unitOf(ev.src, 2), 'tot');
  box.appendChild(rows);
}

function showSheet(ev){
  ensureRoot();
  var prev = document.activeElement;
  var mask = el('div', 'zr-mask'), sh = el('div', 'zr-sheet'); sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true');
  var tid = 'zr-t' + Date.now(); sh.setAttribute('aria-labelledby', tid);
  sh.appendChild(el('div', 'zr-grip'));
  var head = el('div', 'zr-head'), cr = ev.delta > 0;
  head.appendChild(el('div', 'zr-ic' + (cr ? ' cr' : ''), iconFor(ev)));
  var hd = el('div'); var tt = el('div', 'zr-ttl', titleFor(ev)); tt.id = tid; hd.appendChild(tt);
  var sub = ev.order && ev.order.partner ? ev.order.partner : (ev.note || ''); if(sub) hd.appendChild(el('div', 'zr-sub', sub));
  head.appendChild(hd); sh.appendChild(head);
  if(ev.delta != null && ev.delta !== 0){
    var big = el('div', 'zr-big' + (cr ? ' cr' : ''), (cr ? '+' : '−') + fmt(Math.abs(ev.delta))); big.appendChild(el('span', 'zr-unit', unitOf(ev.src, ev.delta)));
    sh.appendChild(big);
  } else if(ev.order && num(ev.order.total) != null){
    var big2 = el('div', 'zr-big', fmt(ev.order.total)); big2.appendChild(el('span', 'zr-unit', 'HTG')); sh.appendChild(big2);
  } else if(ev.order && num(ev.order.price) != null){
    var big3 = el('div', 'zr-big', fmt(ev.order.price)); big3.appendChild(el('span', 'zr-unit', 'HTG')); sh.appendChild(big3);
  }
  buildBody(ev, sh);
  var acts = el('div', 'zr-acts');
  var full = el('a', 'zr-btn q', LANG === 'ht' ? 'Fich konplè / PDF' : 'Fiche complète / PDF'); full.href = fichUrl(ev); full.target = '_self';
  var ok = el('button', 'zr-btn', TX.close); ok.type = 'button';
  var cp = el('button', 'zr-btn q', TX.copy); cp.type = 'button';
  var sd = el('button', 'zr-btn q', muted() ? TX.soundOff : TX.soundOn); sd.type = 'button';
  acts.appendChild(ok); if(full.href && /recu\.html/.test(full.href)) acts.appendChild(full); acts.appendChild(cp); acts.appendChild(sd); sh.appendChild(acts);
  root.insertBefore(mask, toasts); root.insertBefore(sh, toasts);
  requestAnimationFrame(function(){ mask.classList.add('on'); sh.classList.add('on'); });
  function close(){
    document.removeEventListener('keydown', key, true);
    mask.classList.remove('on'); sh.classList.remove('on');
    setTimeout(function(){ if(mask.parentNode) mask.parentNode.removeChild(mask); if(sh.parentNode) sh.parentNode.removeChild(sh); }, 400);
    openSheet = null; try{ if(prev && prev.focus) prev.focus({ preventScroll:true }); }catch(e){}
    try{ document.dispatchEvent(new CustomEvent('zr-closed', { detail:{ ev:ev } })); }catch(e){}
    setTimeout(nextSheet, 450);
  }
  function key(e){ if(e.key === 'Escape'){ e.stopPropagation(); close(); } }
  ok.addEventListener('click', close); mask.addEventListener('click', close); document.addEventListener('keydown', key, true);
  cp.addEventListener('click', function(){ var t = shortRef((ev.order && ev.order.id) || ev.ref || ev.rid); try{ navigator.clipboard.writeText(t).then(function(){ cp.textContent = TX.copied; }, function(){}); }catch(e){} });
  sd.addEventListener('click', function(){ var on = muted(); try{ localStorage.setItem('zr-snd', on ? '1' : '0'); if(on) localStorage.removeItem('zj-snd'); }catch(e){} sd.textContent = muted() ? TX.soundOff : TX.soundOn; if(!muted()) coin(); });
  openSheet = { close:close };
  setTimeout(function(){ try{ ok.focus({ preventScroll:true }); }catch(e){} }, 380);
}
function nextSheet(){ if(openSheet || !sheetQueue.length) return; showSheet(sheetQueue.shift()); }

/* ── petite carte (jeux, micro-mouvements) ── */
function showToast(ev){
  ensureRoot();
  var cr = ev.delta > 0;
  var t = el('button', 'zr-toast'); t.type = 'button';
  t.appendChild(el('div', 'zr-ic' + (cr ? ' cr' : ''), iconFor(ev)));
  var mid = el('div'); mid.appendChild(el('b', '', titleFor(ev))); if(ev.note) mid.appendChild(el('small', '', ev.note)); t.appendChild(mid);
  t.appendChild(el('div', 'am' + (cr ? ' cr' : ''), (cr ? '+' : '−') + fmt(Math.abs(ev.delta)) + ' ' + unitOf(ev.src, ev.delta)));
  toasts.appendChild(t);
  while(toasts.children.length > 3) toasts.removeChild(toasts.firstChild);
  requestAnimationFrame(function(){ t.classList.add('on'); });
  var gone = false;
  function bye(){ if(gone) return; gone = true; t.classList.remove('on'); setTimeout(function(){ if(t.parentNode) t.parentNode.removeChild(t); }, 350); }
  t.addEventListener('click', function(){ bye(); sheetQueue.unshift(ev); nextSheet(); });
  setTimeout(bye, 6500);
}

/* ── affichage d'un événement ── */
function seenSet(){ var a = store('zr-seen'); return Array.isArray(a) ? a : []; }
function markSeen(id){ var a = seenSet(); a.push(id); if(a.length > 300) a = a.slice(-300); store('zr-seen', a); }
function display(ev){
  if(seenSet().indexOf(ev.id) >= 0) return; markSeen(ev.id);
  /* jeux : pas de fiche au prélèvement (mises, gains…) — ils restent dans l'historique des jetons ; seuls les achats d'objets de la boutique ont une fiche */
  if(ev.src === 'jetons' && !/^(boutique|shop)/.test(String(ev.kind || ''))) return;
  if(ev.delta != null && ev.delta < 0) coin(); else if(ev.src === 'incoming') chime(); else if(ev.src === 'order' || ev.src === 'ride') chime();
  sheetQueue.push(ev); nextSheet();
}

/* ── collecte auprès du serveur ── */
var pending = {}, shownOrders = {}, state = store('zr-state') || null, busy = false, backoff = 0, last = 0, flushT = 0;
function evFromPoints(p){
  return { id:'p:' + p.id, src:'points', t:p.created_at, kind:p.kind, reason:p.reason, delta:num(p.delta), before:p.balance_before, after:p.balance_after, ref:p.ref, note:p.note, counter:p.counter_name, status:p.status, order:p.order || null };
}
function evFromJeton(j){ return { id:'j:' + j.id, src:'jetons', t:j.created_at, kind:j.kind, delta:num(j.delta), after:j.balance_after, ref:j.ref, note:j.note }; }
function evFromOrder(o){
  var pw = String(o.paid_with || '').toLowerCase(), used = /pwen|point/.test(pw) ? num(o.points_used) : null;
  return { id:'o:' + o.id, src:o.type === 'ride' ? 'ride' : 'order', t:o.created_at, kind:o.type, delta:used ? -Math.abs(used) : null, ref:o.id, rid:o.id, order:o, status:o.status };
}
function handle(d){
  var evs = [], i;
  (d.points || []).forEach(function(p){ var e = evFromPoints(p); if(e.order) shownOrders[e.order.id] = 1; evs.push(e); });
  (d.jetons || []).forEach(function(j){ evs.push(evFromJeton(j)); });
  var orders = (d.orders || []).concat(d.rides || []);
  orders.forEach(function(o){
    if(!o || shownOrders[o.id]) return;
    var e = evFromOrder(o), merged = false;
    /* commande payée en points : rattacher au prélèvement correspondant (sinon deux fiches) */
    if(e.delta){
      for(i = 0; i < evs.length; i++){
        var c = evs[i];
        if(c.src === 'points' && !c.order && c.kind === 'charge' && c.delta != null && Math.abs(c.delta - e.delta) < 0.01){ c.order = o; shownOrders[o.id] = 1; merged = true; break; }
      }
    }
    if(!merged){ shownOrders[o.id] = 1; evs.push(e); }
  });
  (d.incoming || []).forEach(function(o){ if(!o || shownOrders[o.id]) return; shownOrders[o.id] = 1; evs.push({ id:'i:' + o.id, src:'incoming', t:o.created_at, kind:'incoming', delta:null, ref:o.id, rid:o.id, order:o, status:o.status }); });
  var now = Date.now();
  evs.forEach(function(e){
    if(seenSet().indexOf(e.id) >= 0) return;
    var p = pending[e.id]; if(p){ e.firstSeen = p.firstSeen; if(!e.order && p.order) e.order = p.order; } else e.firstSeen = now;
    pending[e.id] = e;
  });
  flush();
}
function ready(e){
  /* un prélèvement « charge » sans commande liée : on attend un instant que le lien arrive */
  if(e.src === 'points' && e.kind === 'charge' && !e.order) return Date.now() - e.firstSeen > 2600;
  return true;
}
function flush(){
  var ids = Object.keys(pending), wait = false, list = [];
  ids.forEach(function(id){ var e = pending[id]; if(ready(e)){ list.push(e); delete pending[id]; } else wait = true; });
  list.sort(function(a, b){ return String(a.t).localeCompare(String(b.t)); });
  if(list.length > 4) list = list.slice(-4);
  list.forEach(display);
  clearTimeout(flushT); if(wait) flushT = setTimeout(function(){ tick(true); }, 1700);
}
function tick(force){
  if(busy || Date.now() < backoff) return;
  if(document.hidden && !force) return;
  var c = client(); if(!c) return;
  busy = true; last = Date.now();
  var since = state && state.t ? state.t : null;
  var p;
  try{ p = c.rpc('z_recent_tx', { p_since:since }); }catch(e){ busy = false; return; }
  Promise.resolve(p).then(function(r){
    busy = false;
    if(!r || r.error){ var m = String((r && r.error && r.error.message) || ''); if(/auth|login|jwt|permission/i.test(m)){ backoff = Date.now() + 8000; ALT++; } return; }
    var d = r.data; if(!d || !d.now) return;
    var nxt = new Date(Date.parse(d.now) - 12000).toISOString();
    if(!state || state.u !== d.u){ state = { u:d.u, t:nxt }; store('zr-state', state); return; }   /* première fois / autre compte : on repart de maintenant */
    state = { u:d.u, t:nxt }; store('zr-state', state);
    handle(d);
  }, function(){ busy = false; });
}
function soon(ms){ setTimeout(function(){ tick(true); }, ms); }

/* ── déclencheurs : minuteur + après chaque clic (achat, commande…) ── */
setInterval(function(){ if(!document.hidden) tick(false); }, 6000);
document.addEventListener('visibilitychange', function(){ if(!document.hidden) soon(400); });
addEventListener('online', function(){ soon(800); });
document.addEventListener('click', function(){ if(Date.now() - last > 900){ soon(900); soon(2800); } }, true);
setTimeout(function(){ tick(true); }, 1800);
window.ZRecu = { check:function(){ tick(true); }, test:function(ev){ display(Object.assign({ id:'t:' + Date.now(), src:'points', t:new Date().toISOString(), delta:-100, kind:'charge' }, ev || {})); } };
})();

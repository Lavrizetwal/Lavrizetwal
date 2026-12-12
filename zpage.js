/* ZETWAL — noyau commun des pages Historique / Fiche / Objets.
   Connexion Firebase + client Supabase (le pont d'identité zb-bridge enveloppe createClient),
   textes FR / créole, et modèle de fiche partagé par l'écran et le PDF. */
(function(){
'use strict';
var CONFIG = {
  supabaseUrl: 'https://mzwibzvdcwapqrtbhxox.supabase.co',
  supabaseKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im16d2lienZkY3dhcHFydGJoeG94Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYxNzcxNTIsImV4cCI6MjA5MTc1MzE1Mn0.utazGnMswFOiArB66kfok7n2ds1Zr2wyVBRYVOFRT6c',
  firebase: { apiKey:'AIzaSyAjCnmtvu0tqlsNDEtKraKBG79y12qYeCQ', authDomain:'lavrizetwal.firebaseapp.com', projectId:'lavrizetwal', storageBucket:'lavrizetwal.firebasestorage.app', messagingSenderId:'291921316186', appId:'1:291921316186:web:f55e8b34526960df394b63' }
};
var ZP = window.ZP = { user:null, ready:false, cbs:[], sb:null, auth:null };
try{ if(!firebase.apps.length) firebase.initializeApp(CONFIG.firebase); ZP.auth = firebase.auth(); }catch(e){ console.warn('Firebase', e && e.message); }
try{ ZP.sb = supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey); }catch(e){ console.warn('Supabase', e && e.message); }
ZP.onUser = function(f){ if(ZP.ready) f(ZP.user); else ZP.cbs.push(f); };
function fire(){ ZP.ready = true; var c = ZP.cbs; ZP.cbs = []; c.forEach(function(f){ try{ f(ZP.user); }catch(e){ console.error(e); } }); }
if(ZP.auth) ZP.auth.onAuthStateChanged(function(u){ var first = !ZP.ready; var same = ZP.user && u && ZP.user.uid === u.uid; ZP.user = u || null; if(first) fire(); else if(!same) { var c = ZP.onChange; if(c) c(u); } });
else setTimeout(fire, 0);
ZP.rpc = function(name, args){
  if(!ZP.sb) return Promise.reject({ error:'offline' });
  return ZP.sb.rpc(name, args || {}).then(function(r){
    if(r.error){ var m = String(r.error.message || ''); throw { error:/auth|login|jwt/i.test(m) ? 'login' : 'rpc', msg:m }; }
    return r.data;
  }, function(e){ throw { error:'offline', msg:String(e && e.message || e) }; });
};
ZP.goLogin = function(){ try{ sessionStorage.setItem('zt-next', location.pathname.split('/').pop() + location.search); }catch(e){} location.href = 'index.html#konekte'; };

/* ── langue ── */
var q = new URLSearchParams(location.search), L = q.get('l');
if(L !== 'fr' && L !== 'ht'){ try{ L = localStorage.getItem('zr-lang'); }catch(e){} }
if(L !== 'fr' && L !== 'ht') L = String(document.documentElement.lang || 'fr').slice(0, 2) === 'ht' ? 'ht' : 'fr';
ZP.lang = L;
ZP.setLang = function(l){ try{ localStorage.setItem('zr-lang', l); }catch(e){} var u = new URL(location.href); u.searchParams.set('l', l); location.href = u.toString(); };

var T = {
  fr:{
    back:'Retour', hist:'Historique', receipt:'Reçu', points:'Points', jetons:'Jetons', orders:'Commandes et courses', more:'Voir plus', empty:'Rien à afficher pour le moment.', login:'Connectez-vous pour voir vos transactions.', loginBtn:'Se connecter', err:'Impossible de charger. Réessayez dans un instant.',
    pdf:'Télécharger en PDF', print:'Imprimer', copy:'Copier la référence', copied:'Référence copiée', notfound:'Cette fiche est introuvable ou ne vous appartient pas.', gen:'Fiche générée le', site:'zetwal.org — Zetwal Organisation, Gonaïves, Haïti',
    date:'Date et heure', ref:'Référence', status:'Statut', type:'Type', total:'Total', subtotal:'Sous-total', service:'Frais de service', delivery:'Livraison', paidWith:'Payé avec', before:'Solde avant', after:'Solde après', address:'Adresse', partner:'Boutique / partenaire', mode:'Mode', pickup:'Retrait sur place', deliv:'Livraison à domicile',
    counter:'Avec', note:'Note', from:'Départ', to:'Arrivée', dist:'Distance', dur:'Durée', driver:'Chauffeur', vehicle:'Véhicule', qty:'Qté', items:'Articles', client:'Client', phone:'Téléphone', sched:'Livraison / retrait prévu', nbItems:'Nombre d’articles', cash:'Espèces', pts:'Points', unpaid:'Paiement en attente', reason:'Motif',
    points1:'point', pointsN:'points', jeton1:'jeton', jetonN:'jetons', unitPts:'points', unitJet:'jetons',
    tOrder:'Commande', tManje:'Commande de repas', tPake:'Commande de colis', tShop:'Achat à la boutique Zetwal', tRide:'Course', tIncoming:'Commande reçue',
    pCharge:'Paiement en points', pRefund:'Remboursement', pOut:'Transfert envoyé', pIn:'Transfert reçu', pCredit:'Points ajoutés', pOther:'Mouvement de points',
    gEntry:'Mise', gWin:'Gain', gShop:'Achat dans la boutique d’objets', gItem:'Objet de partie', gDaily:'Récompense du jour', gAdmin:'Ajustement par l’équipe', gOther:'Mouvement de jetons',
    games:{ course:'La course vers la mort', duel:'Duel Mental', gomoku:'Gomoku', ludo:'Ludo', sudoku:'Sudoku', enigme:'Énigme du jour', sitiyasyon:'Situation du jour' },
    st:{ done:'Terminé', pending:'En attente', paid:'Payé', accepted:'Accepté', requested:'Demande envoyée', new:'Nouvelle', open:'Ouverte', cancelled:'Annulée', refused:'Refusée', assigned:'Chauffeur assigné', on_way:'En route', arrived:'Chauffeur arrivé', picked:'Pris en charge', ongoing:'En cours', delivered:'Livré', ready:'Prête', absent:'Client absent', confirmed:'Confirmé' },
    shopT:'Objets de la boutique', shopLead:'Achetez des objets Zetwal (maillot, chapeau, bottes, avantages…) uniquement avec vos jetons de jeu. Ces objets restent à l’intérieur du jeu.', buy:'Acheter', again:'En acheter un autre', owned:'Déjà acheté', equip:'Équiper', unequip:'Retirer', equipped:'Équipé', possessed:'Possédé', max:'Maximum atteint', soldout:'Épuisé', left:'restant', youHave:'Vous en avez', myBal:'Vos jetons', histJ:'Historique de mes jetons', confirmBuy:'Confirmer l’achat', price:'Prix', after2:'Après l’achat', cancel:'Annuler', confirmChk:'Je confirme cet achat avec mes jetons de jeu.', needLogin:'Connectez-vous pour acheter dans la boutique.', soon:'La boutique ouvrira bientôt.', boughtOk:'Achat effectué :', noFunds:'Solde insuffisant : il vous faut', gamesBack:'Salle de jeux'
  },
  ht:{
    back:'Retounen', hist:'Istwa', receipt:'Resi', points:'Pwen', jetons:'Jeton', orders:'Kòmand ak kous', more:'Wè plis', empty:'Anyen pou montre kounye a.', login:'Konekte pou wè tranzaksyon ou yo.', loginBtn:'Konekte', err:'Pa ka chaje. Eseye ankò talè.',
    pdf:'Telechaje an PDF', print:'Enprime', copy:'Kopye referans lan', copied:'Referans kopye', notfound:'Fich sa a pa egziste oswa li pa pou ou.', gen:'Fich fèt le', site:'zetwal.org — Zetwal Organisation, Gonayiv, Ayiti',
    date:'Dat ak lè', ref:'Referans', status:'Estati', type:'Kalite', total:'Total', subtotal:'Sou-total', service:'Frè sèvis', delivery:'Livrezon', paidWith:'Peye ak', before:'Balans anvan', after:'Balans apre', address:'Adrès', partner:'Boutik / patnè', mode:'Mòd', pickup:'Pran nan boutik la', deliv:'Livrezon lakay',
    counter:'Ak', note:'Nòt', from:'Depa', to:'Destinasyon', dist:'Distans', dur:'Dire', driver:'Chofè', vehicle:'Veyikil', qty:'Kantite', items:'Atik', client:'Kliyan', phone:'Telefòn', sched:'Livrezon / retrè prevwa', nbItems:'Kantite atik', cash:'Kach', pts:'Pwen', unpaid:'Peman annatant', reason:'Rezon',
    points1:'pwen', pointsN:'pwen', jeton1:'jeton', jetonN:'jeton', unitPts:'pwen', unitJet:'jeton',
    tOrder:'Kòmand', tManje:'Kòmand manje', tPake:'Kòmand pake', tShop:'Acha nan Zetwal Shop', tRide:'Kous', tIncoming:'Kòmand resevwa',
    pCharge:'Peman ak pwen', pRefund:'Ranbousman', pOut:'Transfè voye', pIn:'Transfè resevwa', pCredit:'Pwen ajoute', pOther:'Mouvman pwen',
    gEntry:'Mize', gWin:'Genyen', gShop:'Acha nan boutik objè yo', gItem:'Objè pati', gDaily:'Rekonpans jou a', gAdmin:'Ajisteman ekip la', gOther:'Mouvman jeton',
    games:{ course:'Kous kont lanmò', duel:'Duel Mantal', gomoku:'Gomoku', ludo:'Ludo', sudoku:'Sudoku', enigme:'Devinèt jou a', sitiyasyon:'Sitiyasyon jou a' },
    st:{ done:'Fini', pending:'Annatant', paid:'Peye', accepted:'Aksepte', requested:'Demann voye', new:'Nouvo', open:'Ouvè', cancelled:'Anile', refused:'Refize', assigned:'Chofè asiyen', on_way:'Sou wout', arrived:'Chofè rive', picked:'Pran an chaj', ongoing:'Ap fèt', delivered:'Livre', ready:'Pare', absent:'Kliyan absan', confirmed:'Konfime' },
    shopT:'Objè boutik la', shopLead:'Achte objè Zetwal (mayo, chapo, bòt, avantaj…) ak jeton jwèt ou sèlman. Objè sa yo rete andedan jwèt la.', buy:'Achte', again:'Achte yon lòt', owned:'Deja achte', equip:'Mete l', unequip:'Retire', equipped:'Mete', possessed:'Posede', max:'Maksimòm rive', soldout:'Fini', left:'rete', youHave:'Ou gen', myBal:'Jeton ou yo', histJ:'Istwa jeton mwen yo', confirmBuy:'Konfime acha a', price:'Pri', after2:'Apre acha a', cancel:'Anile', confirmChk:'Mwen konfime acha sa a ak jeton jwèt mwen yo.', needLogin:'Konekte pou achte nan boutik la.', soon:'Boutik la ap louvri talè.', boughtOk:'Acha fèt :', noFunds:'Pa gen ase jeton : ou bezwen', gamesBack:'Sal jwèt la'
  }
}[L];
ZP.T = T;

/* ── formats ── */
ZP.num = function(v){ var n = Number(v); return isFinite(n) ? n : null; };
ZP.fmt = function(v, max){ var n = ZP.num(v); if(n == null) return '—'; return n.toLocaleString('fr-FR', { maximumFractionDigits: max == null ? 2 : max }).replace(/[  ]/g, ' '); };
ZP.when = function(t){ try{ return new Date(t).toLocaleString('fr-FR', { timeZone:'America/Port-au-Prince', day:'numeric', month:'long', year:'numeric', hour:'2-digit', minute:'2-digit' }); }catch(e){ return String(t || ''); } };
ZP.whenShort = function(t){ try{ return new Date(t).toLocaleString('fr-FR', { timeZone:'America/Port-au-Prince', day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit' }); }catch(e){ return String(t || ''); } };
ZP.esc = function(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]; }); };
ZP.okUrl = function(u){ return typeof u === 'string' && /^(https?:\/\/|\/|[\w-]+\/)/i.test(u) && !/^javascript:/i.test(u); };
ZP.shortRef = function(s){ s = String(s || ''); return s.length > 13 ? s.slice(0, 8).toUpperCase() : s.toUpperCase(); };
ZP.unit = function(src, n){ var one = Math.abs(n) === 1; return src === 'jetons' ? (one ? T.jeton1 : T.jetonN) : (one ? T.points1 : T.pointsN); };
function stLabel(s){ return T.st[String(s || '').toLowerCase()] || (s ? String(s) : ''); }

/* ── libellés de transaction (historique + fiche) ── */
var GAME_KEYS = { course:'course', duel:'duel', gomoku:'gomoku', ludo:'ludo', sudoku:'sudoku', enigme:'enigme', sitiyasyon:'sitiyasyon' };
ZP.gameOf = function(kind){ var k = String(kind || '').split('_')[0]; return GAME_KEYS[k] ? T.games[GAME_KEYS[k]] : ''; };
ZP.orderTitle = function(o, kind){
  var k = (o && o.kind) || kind;
  if(o && o.type === 'ride' || k === 'ride') return T.tRide;
  if(k === 'manje') return T.tManje; if(k === 'pake') return T.tPake; if(k === 'shop') return T.tShop;
  return T.tOrder;
};
ZP.title = function(ev){
  var k = String(ev.kind || ''), src = ev.src;
  if(src === 'order' || src === 'ride') return ZP.orderTitle(ev.order, ev.kind);
  if(src === 'points'){
    if(ev.order) return ZP.orderTitle(ev.order);
    if(ev.order_kind) return ZP.orderTitle(null, ev.order_kind);
    if(ev.is_ride) return T.tRide;
    if(k === 'charge') return /shop/i.test(ev.reason || '') ? T.tShop : T.pCharge;
    if(k === 'transfer_out') return T.pOut; if(k === 'transfer_in') return T.pIn;
    if(/refund|rembours/i.test(k)) return T.pRefund;
    if(/credit/i.test(k) || Number(ev.delta) > 0) return T.pCredit;
    return T.pOther;
  }
  /* jetons */
  var g = ZP.gameOf(k), d = Number(ev.delta);
  if(/^boutique|^shop/.test(k)) return T.gShop;
  if(/_item$/.test(k)) return (T.gItem + (g ? ' · ' + g : ''));
  if(/_entry$/.test(k)) return T.gEntry + (g ? ' · ' + g : '');
  if(/_win$|_gain$|_settle$|_serie$/.test(k)) return (d >= 0 ? T.gWin : T.gEntry) + (g ? ' · ' + g : '');
  if(/^daily|^reward/.test(k)) return T.gDaily;
  if(/^admin/.test(k)) return T.gAdmin;
  if(g) return g;
  return d > 0 ? T.gWin : (d < 0 ? T.gEntry : T.gOther);
};
ZP.icon = function(ev){
  if(ev.src === 'ride' || (ev.order && ev.order.type === 'ride') || ev.is_ride) return '🚕';
  if(ev.src === 'order' || ev.order || ev.order_kind) return '🛍️';
  if(ev.src === 'jetons') return /^boutique|^shop/.test(String(ev.kind || '')) ? '🛒' : '🎮';
  if(/transfer/.test(String(ev.kind || ''))) return '🔁';
  return Number(ev.delta) > 0 ? '💰' : '🧾';
};

/* ── modèle de fiche : même contenu à l'écran et dans le PDF ── */
ZP.model = function(ev){
  var o = ev.order, m = { title:ZP.title(ev), icon:ZP.icon(ev), sub:'', amount:null, unit:'', credit:false, date:ZP.when(ev.created_at || (o && o.created_at)), ref:'', status:'', items:[], rows:[], photos:[], bal:[] };
  var delta = ZP.num(ev.delta);
  if(delta != null && delta !== 0){ m.amount = (delta > 0 ? '+' : '−') + ZP.fmt(Math.abs(delta)); m.unit = ZP.unit(ev.src === 'jetons' ? 'jetons' : 'points', delta); m.credit = delta > 0; }
  else if(o && ZP.num(o.total) != null){ m.amount = ZP.fmt(o.total); m.unit = 'HTG'; }
  else if(o && ZP.num(o.price) != null){ m.amount = ZP.fmt(o.price); m.unit = 'HTG'; }
  m.ref = ZP.shortRef((o && o.id) || ev.ref || ev.id);
  m.fullRef = String((o && o.id) || ev.id || '');
  var R = function(k, v, cls){ if(v == null || v === '') return; m.rows.push([k, String(v), cls || '']); };
  var money = function(v){ var n = ZP.num(v); return n == null ? '' : ZP.fmt(n) + ' HTG'; };
  if(o && o.type === 'order'){
    m.sub = o.partner || '';
    (o.items || []).forEach(function(it){ var q = ZP.num(it.q || it.qty) || 1, p = ZP.num(it.price); m.items.push({ name:it.name || '—', q:q, price:p, total:p != null ? p * q : null, img:ZP.okUrl(it.img) ? it.img : '' }); });
    R(T.type, ZP.orderTitle(o));
    R(T.client, o.client_name); R(T.phone, o.client_phone);
    R(T.partner, o.partner);
    if(o.items && o.items.length) R(T.nbItems, o.items.reduce(function(a, it){ return a + (ZP.num(it.q || it.qty) || 1); }, 0));
    R(T.mode, o.mode === 'pickup' ? T.pickup : (o.mode === 'delivery' ? T.deliv : o.mode));
    R(T.address, o.address);
    if(o.scheduled_for) R(T.sched, ZP.when(o.scheduled_for));
    R(T.driver, o.driver);
    if(ZP.num(o.subtotal)) R(T.subtotal, money(o.subtotal));
    if(ZP.num(o.service_fee)) R(T.service, money(o.service_fee));
    if(ZP.num(o.delivery_fee)) R(T.delivery, money(o.delivery_fee));
    R(T.total, money(o.total), 'tot');
    var pw = String(o.paid_with || '').toLowerCase();
    R(T.paidWith, /pwen|point/.test(pw) ? T.pts + (ZP.num(o.points_used) ? ' (' + ZP.fmt(o.points_used) + ')' : '') : (/cash|kach/.test(pw) ? T.cash : o.paid_with));
    var paid = /paid|confirmed/.test(String(o.pay_status || ''));
    m.status = (/cash|kach/.test(pw) && !paid) ? T.unpaid : stLabel(o.status);
    R(T.note, o.notes);
  } else if(o && o.type === 'ride'){
    m.sub = (o.from || o.from_zone || '') + (o.to || o.to_zone ? ' → ' + (o.to || o.to_zone) : '');
    R(T.type, T.tRide);
    R(T.from, o.from || o.from_zone); R(T.to, o.to || o.to_zone);
    if(ZP.num(o.distance_km)) R(T.dist, ZP.fmt(o.distance_km, 1) + ' km');
    if(ZP.num(o.duration_min)) R(T.dur, ZP.fmt(o.duration_min, 0) + ' min');
    R(T.vehicle, o.vehicle || o.mode); R(T.driver, o.driver);
    R(T.total, ZP.num(o.price) != null ? ZP.fmt(o.price) + ' HTG' : '', 'tot');
    var pw2 = String(o.paid_with || '').toLowerCase();
    R(T.paidWith, /pwen|point/.test(pw2) ? T.pts + (ZP.num(o.points_used) ? ' (' + ZP.fmt(o.points_used) + ')' : '') : (/cash|kach/.test(pw2) ? T.cash : o.paid_with));
    m.status = stLabel(o.status);
    [[o.driver_photo, T.driver], [o.vehicle_photo, T.vehicle]].forEach(function(p){ if(ZP.okUrl(p[0])) m.photos.push({ url:p[0], label:p[1] }); });
  } else {
    m.sub = ev.note || '';
    R(T.type, m.title);
    R(T.counter, ev.counter_name); R(T.reason, ev.reason && ev.reason !== 'shop' ? ev.reason : ''); R(T.note, ev.note);
    m.status = stLabel(ev.status);
  }
  var unit = ZP.unit(ev.src === 'jetons' ? 'jetons' : 'points', 2);
  if(ZP.num(ev.balance_before) != null) m.bal.push([T.before, ZP.fmt(ev.balance_before) + ' ' + unit]);
  if(ZP.num(ev.balance_after) != null) m.bal.push([T.after, ZP.fmt(ev.balance_after) + ' ' + unit]);
  return m;
};
})();

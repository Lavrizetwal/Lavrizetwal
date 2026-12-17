/* ══════════════════════════════════════════════════════════════
   ZETWAL — NOTIFICATIONS PUSH (web)
   <script src="zpush.js" defer></script>
   - Invite douce (une seule fois / 14 jours) à activer les notifications.
   - Abonnement Web Push (VAPID) enregistré côté serveur (RPC push_subscribe).
   - Si le compte est connecté, l'appareil est lié au compte (notifs ciblées :
     linge prêt, course, commande…). Sinon il reçoit les notifs générales.
   - API : ZPush.supported() / enable() / disable() / open() ; tout élément
     avec l'attribut data-zpush ouvre le panneau des préférences.
   Les énigmes / « Le savais-tu ? » : la notification ne montre JAMAIS le contenu.
   ══════════════════════════════════════════════════════════════ */
(function(){
'use strict';
if(window.ZPush) return;

var SB = 'https://mzwibzvdcwapqrtbhxox.supabase.co';
var ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im16d2lienZkY3dhcHFydGJoeG94Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYxNzcxNTIsImV4cCI6MjA5MTc1MzE1Mn0.utazGnMswFOiArB66kfok7n2ds1Zr2wyVBRYVOFRT6c';
var FNKEY = 'sb_publishable_2kZsCCv5jrAce6XIH8oxew_tTH2uL85';

var LI = { ht:1, fr:1, en:1, ru:1 };
var T = {
  ht:{ ask:'Resevwa notifikasyon Zetwal (rad pare, kous, nouvo enigm…)', yes:'Aktive', no:'Pita', title:'Notifikasyon', close:'Fèmen', off:'Dezaktive notifikasyon sou aparèy sa a',
       enigme:'Nouvo enigm', savais:'Èske ou te konnen ?', citation:'Sitasyon jou a', service:'Sèvis mwen (rad, kous, kòmand)', msg:'Mesaj Zetwal', pub:'Pwodui nan Shop la (3 fwa pa jou)', sitiyasyon:'Sitiyasyon jounen an (10 è nan maten)',
       ok:'Notifikasyon aktive.', denied:'Notifikasyon bloke nan navigatè a. Ouvri paramèt sit la pou otorize yo.', ios:'Sou iPhone : ouvri meni Pataje, chwazi « Sou ekran akèy », epi louvri Zetwal depi ekran akèy la.', fail:'Pa t ka aktive. Eseye ankò.', unsup:'Aparèy sa a pa sipòte notifikasyon.' },
  fr:{ ask:'Recevoir les notifications Zetwal (linge prêt, course, nouvelle énigme…)', yes:'Activer', no:'Plus tard', title:'Notifications', close:'Fermer', off:'Désactiver les notifications sur cet appareil',
       enigme:'Nouvelle énigme', savais:'Le savais-tu ?', citation:'Citation du jour', service:'Mes services (linge, course, commande)', msg:'Messages de Zetwal', pub:'Produits du Shop (3 par jour)', sitiyasyon:'La situation du jour (10 h du matin)',
       ok:'Notifications activées.', denied:'Notifications bloquées dans le navigateur. Ouvre les réglages du site pour les autoriser.', ios:'Sur iPhone : ouvre le menu Partager, choisis « Sur l’écran d’accueil », puis lance Zetwal depuis l’écran d’accueil.', fail:'Activation impossible. Réessaie.', unsup:'Cet appareil ne gère pas les notifications.' },
  en:{ ask:'Get Zetwal notifications (laundry ready, rides, new riddle…)', yes:'Turn on', no:'Later', title:'Notifications', close:'Close', off:'Turn off notifications on this device',
       enigme:'New riddle', savais:'Did you know?', citation:'Quote of the day', service:'My services (laundry, rides, orders)', msg:'Zetwal messages', pub:'Shop products (3 a day)', sitiyasyon:'Today\u2019s situation (10 am)',
       ok:'Notifications on.', denied:'Notifications are blocked in your browser. Open the site settings to allow them.', ios:'On iPhone: open the Share menu, choose “Add to Home Screen”, then open Zetwal from the home screen.', fail:'Could not turn on. Try again.', unsup:'This device does not support notifications.' },
  ru:{ ask:'Получать уведомления Zetwal (бельё готово, поездки, новая загадка…)', yes:'Включить', no:'Позже', title:'Уведомления', close:'Закрыть', off:'Отключить уведомления на этом устройстве',
       enigme:'Новая загадка', savais:'А ты знал?', citation:'Цитата дня', service:'Мои услуги (бельё, поездки, заказы)', msg:'Сообщения Zetwal', pub:'Товары магазина (3 в день)', sitiyasyon:'Ситуация дня (10:00)',
       ok:'Уведомления включены.', denied:'Уведомления заблокированы в браузере. Разреши их в настройках сайта.', ios:'На iPhone: открой «Поделиться», выбери «На экран Домой» и запусти Zetwal с главного экрана.', fail:'Не удалось включить. Попробуй ещё раз.', unsup:'Это устройство не поддерживает уведомления.' }
};
function lg(){ var l = (document.documentElement.lang || '').slice(0,2).toLowerCase(); return LI[l] ? l : 'ht'; }
function tt(k){ return (T[lg()] || T.ht)[k]; }
function sget(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
function sset(k,v){ try{ localStorage.setItem(k,v); }catch(e){} }
function minorMode(){ try{ return localStorage.getItem('zmin:b') === '1' || !!JSON.parse(localStorage.getItem('zmin') || 'null'); }catch(e){ return false; } }

function swOk(){ return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; }
function isIOS(){ return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
function standalone(){ return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; }
function supported(){ return swOk(); }

/* ── Identité (facultative) : jeton « pont » Supabase si le compte est connecté ── */
var TOK = null;
async function token(){
  try{
    if(window.ZB && typeof ZB.token === 'function'){ var t0 = await ZB.token(); if(t0) return t0; }
    if(!(window.firebase && firebase.apps && firebase.apps.length && firebase.auth)) return null;
    var u = firebase.auth().currentUser; if(!u) return null;
    if(TOK && TOK.uid === u.uid && TOK.exp - Date.now() > 120000) return TOK.tok;
    var idt = await u.getIdToken();
    var r = await fetch(SB + '/functions/v1/fb-exchange', { method:'POST', headers:{ 'Content-Type':'application/json', 'Authorization':'Bearer ' + idt, 'apikey':FNKEY }, body:'{}' });
    if(!r.ok) return null;
    var j = await r.json(); if(!j || !j.token) return null;
    TOK = { uid:u.uid, tok:j.token, exp:Date.now() + (j.expires_in || 3600) * 1000 };
    return j.token;
  }catch(e){ return null; }
}
async function rpc(name, body, tok){
  var r = await fetch(SB + '/rest/v1/rpc/' + name, { method:'POST', headers:{ 'apikey':ANON, 'Authorization':'Bearer ' + (tok || ANON), 'Content-Type':'application/json' }, body:JSON.stringify(body || {}) });
  if(!r.ok) throw new Error('rpc ' + r.status);
  return r.json();
}
function b64u(s){ var p = '='.repeat((4 - s.length % 4) % 4), b = (s + p).replace(/-/g, '+').replace(/_/g, '/'), raw = atob(b), a = new Uint8Array(raw.length); for(var i = 0; i < raw.length; i++) a[i] = raw.charCodeAt(i); return a; }

async function reg(){ try{ return await navigator.serviceWorker.ready; }catch(e){ return null; } }
async function currentSub(){ var r = await reg(); return r ? r.pushManager.getSubscription() : null; }

async function sync(sub, prefs){
  var j = sub.toJSON(), k = j.keys || {};
  var tok = await token();
  var res = await rpc('push_subscribe', { p_endpoint:j.endpoint, p_p256dh:k.p256dh, p_auth:k.auth, p_lang:lg(), p_prefs:prefs || null, p_ua:navigator.userAgent.slice(0,160) }, tok);
  sset('zp:sync', String(Date.now()));
  return res;
}

async function enable(prefs){
  if(!swOk()) return { ok:false, error:'unsupported' };
  if(isIOS() && !standalone()) return { ok:false, error:'ios' };
  var perm = Notification.permission;
  if(perm === 'denied') return { ok:false, error:'denied' };
  if(perm !== 'granted'){ perm = await Notification.requestPermission(); if(perm !== 'granted') return { ok:false, error:perm === 'denied' ? 'denied' : 'dismissed' }; }
  var r = await reg(); if(!r) return { ok:false, error:'fail' };
  var sub = await r.pushManager.getSubscription();
  if(!sub){
    var key = await rpc('push_public_key', {});
    if(!key) return { ok:false, error:'fail' };
    sub = await r.pushManager.subscribe({ userVisibleOnly:true, applicationServerKey:b64u(key) });
  }
  var res = await sync(sub, prefs);
  if(!res || !res.ok) return { ok:false, error:'fail' };
  sset('zp:on', '1'); if(BELL) BELL.classList.add('on');
  return { ok:true, prefs:res.prefs };
}
async function disable(){
  try{ var sub = await currentSub(); if(sub){ var ep = sub.endpoint; await sub.unsubscribe(); try{ await rpc('push_unsubscribe', { p_endpoint:ep }); }catch(e){} } }catch(e){}
  sset('zp:on', '0'); if(BELL) BELL.classList.remove('on'); return { ok:true };
}
async function getPrefs(){ var s = await currentSub(); if(!s) return null; try{ var g = await rpc('push_get', { p_endpoint:s.endpoint }); return g && g.ok ? g.prefs : null; }catch(e){ return null; } }
async function setPrefs(p){ var s = await currentSub(); if(!s) return null; try{ var g = await rpc('push_set_prefs', { p_endpoint:s.endpoint, p_prefs:p, p_lang:lg() }); return g && g.ok ? g.prefs : null; }catch(e){ return null; } }

/* ── Interface ─────────────────────────────────────────────── */
var CSS = '.zp-bar{position:fixed;left:max(12px,env(safe-area-inset-left,0px));right:max(12px,env(safe-area-inset-right,0px));bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:99990;max-width:460px;margin:0 auto;background:#14213d;color:#fff;border-radius:14px;padding:12px 14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;box-shadow:0 8px 28px rgba(0,0,0,.35);font:14px/1.35 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}' +
  '.zp-bar span{flex:1 1 200px;min-width:0}.zp-b{border:0;border-radius:10px;padding:9px 14px;font:600 14px system-ui,sans-serif;cursor:pointer;background:#fca311;color:#14213d}.zp-b.g{background:transparent;color:#fff;border:1px solid rgba(255,255,255,.4)}' +
  '.zp-b:focus-visible{outline:3px solid #fff;outline-offset:2px}' +
  '.zp-bell{position:fixed;left:max(10px,env(safe-area-inset-left,0px));bottom:calc(76px + env(safe-area-inset-bottom,0px));z-index:99980;width:40px;height:40px;border-radius:50%;border:0;background:#14213d;color:#fff;box-shadow:0 4px 14px rgba(0,0,0,.3);cursor:pointer;font-size:19px;line-height:40px;padding:0;opacity:.9}.zp-bell.on{background:#2a6f4a}.zp-bell:focus-visible{outline:3px solid #fca311;outline-offset:2px}' +
  '.zp-mask{position:fixed;inset:0;z-index:99995;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:16px}' +
  '.zp-box{background:#fff;color:#14213d;border-radius:16px;max-width:380px;width:100%;padding:18px;font:15px/1.4 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-height:90vh;overflow:auto}' +
  '.zp-box h3{margin:0 0 10px;font-size:18px}.zp-row{display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid #e5e7eb}.zp-row label{flex:1}.zp-row input{width:20px;height:20px}' +
  '.zp-msg{margin:10px 0;font-size:14px}.zp-box .zp-b.g{color:#14213d;border-color:#9ca3af}.zp-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}';
function css(){ if(document.getElementById('zp-css')) return; var s = document.createElement('style'); s.id = 'zp-css'; s.textContent = CSS; document.head.appendChild(s); }
function el(tag, cls, txt){ var e = document.createElement(tag); if(cls) e.className = cls; if(txt != null) e.textContent = txt; return e; }
function btn(txt, cls, fn){ var b = el('button', 'zp-b' + (cls ? ' ' + cls : ''), txt); b.type = 'button'; b.onclick = fn; return b; }

function msgFor(err){ return err === 'ios' ? tt('ios') : err === 'denied' ? tt('denied') : err === 'unsupported' ? tt('unsup') : err === 'dismissed' ? '' : tt('fail'); }

var BAR = null, MASK = null;
function hideBar(){ if(BAR){ BAR.remove(); BAR = null; } }
function showBar(){
  if(BAR || MASK) return; css();
  BAR = el('div', 'zp-bar'); BAR.setAttribute('role', 'region'); BAR.setAttribute('aria-label', tt('title'));
  BAR.appendChild(el('span', '', tt('ask')));
  BAR.appendChild(btn(tt('yes'), '', async function(){ hideBar(); sset('zp:ask', String(Date.now())); await openPanel(true); }));
  BAR.appendChild(btn(tt('no'), 'g', function(){ sset('zp:ask', String(Date.now())); hideBar(); }));
  document.body.appendChild(BAR);
}
async function openPanel(enableFirst){
  css(); if(MASK) return;
  MASK = el('div', 'zp-mask'); var box = el('div', 'zp-box'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', tt('title'));
  MASK.appendChild(box); document.body.appendChild(MASK);
  function close(){ if(MASK){ MASK.remove(); MASK = null; } document.removeEventListener('keydown', onKey, true); }
  function onKey(e){ if(e.key === 'Escape') close(); }
  document.addEventListener('keydown', onKey, true);
  MASK.addEventListener('click', function(e){ if(e.target === MASK) close(); });
  async function render(note){
    box.textContent = ''; box.appendChild(el('h3', '', tt('title')));
    var sub = swOk() ? await currentSub() : null, perm = swOk() ? Notification.permission : 'denied';
    if(note) box.appendChild(el('p', 'zp-msg', note));
    if(sub && perm === 'granted'){
      var pr = (await getPrefs()) || { enigme:true, savais:true, citation:true, service:true, msg:true, sitiyasyon:false, pub:true };
      ['enigme', 'savais', 'citation', 'service', 'msg', 'pub', 'sitiyasyon'].forEach(function(k){
        var row = el('div', 'zp-row'), id = 'zp-' + k, cb = el('input'); cb.type = 'checkbox'; cb.id = id; cb.checked = k === 'sitiyasyon' ? pr[k] === true : pr[k] !== false;
        var lb = el('label', '', tt(k)); lb.htmlFor = id;
        cb.onchange = async function(){ pr[k] = cb.checked; var r = await setPrefs(pr); if(r) pr = r; };
        row.appendChild(cb); row.appendChild(lb); box.appendChild(row);
      });
      var acts = el('div', 'zp-acts');
      acts.appendChild(btn(tt('close'), '', close));
      acts.appendChild(btn(tt('off'), 'g', async function(){ await disable(); render(''); }));
      box.appendChild(acts);
    }else{
      var acts2 = el('div', 'zp-acts');
      acts2.appendChild(btn(tt('yes'), '', async function(){ var r = await enable(); if(r.ok) render(tt('ok')); else render(msgFor(r.error)); }));
      acts2.appendChild(btn(tt('close'), 'g', close));
      if(isIOS() && !standalone()) box.appendChild(el('p', 'zp-msg', tt('ios')));
      box.appendChild(acts2);
    }
  }
  if(enableFirst){
    var r = await enable();
    await render(r.ok ? tt('ok') : msgFor(r.error));
  }else await render('');
  var f = box.querySelector('button, input'); if(f) f.focus();
}


var BELL = null;
function showBell(){
  if(BELL || !swOk() || minorMode()) return; css();
  BELL = el('button', 'zp-bell', '\uD83D\uDD14'); BELL.type = 'button'; BELL.setAttribute('aria-label', tt('title'));
  if(Notification.permission === 'granted' && sget('zp:on') === '1') BELL.classList.add('on');
  BELL.onclick = function(){ hideBar(); openPanel(false); };
  document.body.appendChild(BELL);
}

window.ZPush = { supported:supported, enable:enable, disable:disable, open:function(){ return openPanel(false); }, prefs:getPrefs };
document.addEventListener('click', function(e){ var t = e.target && e.target.closest && e.target.closest('[data-zpush]'); if(t){ e.preventDefault(); openPanel(false); } });

/* ── Démarrage ─────────────────────────────────────────────── */
if('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', function(e){ if(e.data && e.data.zp === 'resub' && sget('zp:on') === '1'){ sset('zp:sync', '0'); enable().catch(function(){}); } });
async function boot(){
  if(!swOk() || minorMode()) return;
  showBell();
  var perm = Notification.permission;
  if(perm === 'granted'){
    /* appareil déjà abonné : on resynchronise (lie le compte si connecté, rafraîchit la langue) */
    try{
      var s = await currentSub();
      if(!s){ if(sget('zp:on') === '1') await enable(); return; }
      var last = parseInt(sget('zp:sync') || '0', 10);
      if(Date.now() - last >= 6 * 3600 * 1000) await sync(s, null);
    }catch(e){}
    return;
  }
  if(perm === 'denied') return;
  if(isIOS() && !standalone()) return;           /* iOS : seulement dans la PWA installée */
  var asked = parseInt(sget('zp:ask') || '0', 10);
  if(Date.now() - asked < 14 * 86400 * 1000) return;
  setTimeout(function(){ if(!document.querySelector('.zr-mask, .zs-mask')) showBar(); }, 25000);
}
if(document.readyState === 'complete') setTimeout(boot, 3500); else window.addEventListener('load', function(){ setTimeout(boot, 3500); });
})();

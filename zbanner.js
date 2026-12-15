/* Zetwal — bannière « compte / points » sur les pages publiques.
   - Visiteur sans compte : « Ou dwe kreye yon kont osinon konekte… » + bouton.
   - Compte connecté avec moins de 500 points : « Ou pa genyen asez pwen… kijan’w ka ajoute pwen sou kont ou » ;
     le lien ouvre une fenêtre avec 2 choix : aller au magasin (carte ouverte) ou écrire sur WhatsApp.
   Les points viennent de Firestore (users/{uid}.points), comme sur l'accueil. Fermable pour la session. */
(function () {
  'use strict';
  if (window.__zbanner) return; window.__zbanner = 1;
  try { if (window.top !== window.self) return; } catch (e) { return; }

  var MIN_PTS = 500;
  var WA = 'https://wa.me/79961103506?text=' + encodeURIComponent('Bonjou Zetwal, mwen vle ajoute pwen sou kont mwen.');
  var MAP = 'https://www.google.com/maps/dir/?api=1&destination=19.440369,-72.661991';
  var FB_CFG = { apiKey: 'AIzaSyAjCnmtvu0tqlsNDEtKraKBG79y12qYeCQ', authDomain: 'lavrizetwal.firebaseapp.com', projectId: 'lavrizetwal', storageBucket: 'lavrizetwal.firebasestorage.app', messagingSenderId: '291921316186', appId: '1:291921316186:web:f55e8b34526960df394b63' };
  var DISMISS = 'zt_banner_x';

  var state = { ready: false, user: null, pts: null };
  var unsub = null, bar = null;

  function ssGet() { try { return sessionStorage.getItem(DISMISS) === '1'; } catch (e) { return false; } }
  function ssSet() { try { sessionStorage.setItem(DISMISS, '1'); } catch (e) {} }

  function css() {
    if (document.getElementById('zbn-css')) return;
    var s = document.createElement('style'); s.id = 'zbn-css';
    s.textContent = '#zbn{position:fixed;left:50%;bottom:max(12px,env(safe-area-inset-bottom,0px));z-index:2147482300;width:min(560px,calc(100vw - 24px));display:flex;gap:10px;align-items:center;background:#101D43;color:#fff;border:1px solid rgba(212,175,55,.6);border-radius:16px;padding:11px 12px 11px 14px;box-shadow:0 12px 36px rgba(0,0,0,.45);font-family:var(--sans,Montserrat,system-ui,sans-serif);font-size:.8rem;line-height:1.45;transform:translate(-50%,160%);transition:transform .45s cubic-bezier(.2,.8,.2,1)}'
      + '#zbn.on{transform:translate(-50%,0)}'
      + '#zbn .zt{flex:1;min-width:0}'
      + '#zbn .zl{background:none;border:0;padding:0;margin:0;font:inherit;color:#D4AF37;font-weight:700;text-decoration:underline;cursor:pointer}'
      + '#zbn .zb{flex:0 0 auto;min-height:38px;padding:0 14px;border-radius:99px;border:0;background:#D4AF37;color:#111;font:700 .74rem/1 var(--sans,Montserrat,system-ui,sans-serif);cursor:pointer;white-space:nowrap}'
      + '#zbn .zx{flex:0 0 auto;width:30px;height:30px;border-radius:50%;border:1px solid rgba(255,255,255,.3);background:transparent;color:#fff;font-size:15px;line-height:1;cursor:pointer}'
      + '#zbn-md{position:fixed;inset:0;z-index:2147483200;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(10,16,38,.8);font-family:var(--sans,Montserrat,system-ui,sans-serif)}'
      + '#zbn-md .zc{width:min(420px,100%);background:#101D43;color:#fff;border:1px solid rgba(212,175,55,.6);border-radius:20px;padding:22px 18px 18px;box-shadow:0 20px 60px rgba(0,0,0,.55)}'
      + '#zbn-md h3{margin:0 0 6px;font-size:1.05rem;color:#D4AF37}'
      + '#zbn-md p{margin:0 0 14px;font-size:.82rem;line-height:1.5;color:rgba(255,255,255,.8)}'
      + '#zbn-md a.zo{display:flex;flex-direction:column;gap:3px;margin-bottom:10px;padding:14px;border-radius:14px;border:1px solid rgba(212,175,55,.45);background:rgba(255,255,255,.05);color:#fff;text-decoration:none;font-weight:700;font-size:.9rem}'
      + '#zbn-md a.zo small{font-weight:500;font-size:.74rem;color:rgba(255,255,255,.7)}'
      + '#zbn-md a.zo:hover,#zbn-md a.zo:focus-visible{border-color:#D4AF37;background:rgba(212,175,55,.12);outline:none}'
      + '#zbn-md button.zc2{width:100%;min-height:42px;margin-top:2px;border-radius:99px;border:1px solid rgba(255,255,255,.3);background:none;color:#fff;font:600 .78rem var(--sans,Montserrat,system-ui,sans-serif);cursor:pointer}'
      + '@media (prefers-reduced-motion:reduce){#zbn{transition:opacity .2s}}';
    document.head.appendChild(s);
  }

  function login() {
    var b = document.getElementById('login-btn');
    if (b && b.offsetParent !== null) { b.click(); return; }
    location.href = 'index.html#konekte';
  }

  function openHow() {
    if (document.getElementById('zbn-md')) return;
    css();
    var m = document.createElement('div'); m.id = 'zbn-md'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
    m.innerHTML = '<div class="zc">'
      + '<h3>Kijan pou w ajoute pwen sou kont ou</h3>'
      + '<p>Chwazi sa ki pi fasil pou ou.</p>'
      + '<a class="zo" href="' + MAP + '" target="_blank" rel="noopener">Ale nan magazen an<small>Wout Nasyonal #1, Pont-Gaudin, Gonayiv. Kat la ap louvri.</small></a>'
      + '<a class="zo" href="' + WA + '" target="_blank" rel="noopener">Ekri nou sou WhatsApp si’w pa swete deplase<small>+7 996 110 35 06</small></a>'
      + '<button class="zc2" type="button">Fèmen</button></div>';
    document.body.appendChild(m);
    function close() { m.remove(); document.removeEventListener('keydown', onKey); }
    function onKey(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', onKey);
    m.addEventListener('click', function (e) { if (e.target === m || (e.target.className || '') === 'zc2') close(); });
    var first = m.querySelector('a.zo'); if (first) first.focus();
  }

  function remove() { if (bar) { var b = bar; bar = null; b.classList.remove('on'); setTimeout(function () { b.remove(); }, 500); } }

  function render() {
    if (!state.ready || ssGet()) { remove(); return; }
    var mode = null;
    if (!state.user) mode = 'out';
    else if (state.pts != null && state.pts < MIN_PTS) mode = 'low';
    if (!mode) { remove(); return; }
    if (bar && bar.getAttribute('data-m') === mode) return;
    if (bar) { bar.remove(); bar = null; }
    css();
    var a = document.createElement('div'); a.id = 'zbn'; a.setAttribute('data-m', mode); a.setAttribute('role', 'status');
    if (mode === 'out') {
      a.innerHTML = '<span class="zt">Ou dwe kreye yon kont osinon konekte si’w deja genyen yon kont pou’w itilize sèvis nou yo.</span>'
        + '<button class="zb" type="button">Konekte</button><button class="zx" type="button" aria-label="Fèmen">×</button>';
      a.querySelector('.zb').addEventListener('click', login);
    } else {
      a.innerHTML = '<span class="zt">Ou pa genyen asez pwen pou’w fè yon kòmand, pa enkyetew, men <button class="zl" type="button">kijan’w ka ajoute pwen sou kont ou</button>.</span>'
        + '<button class="zx" type="button" aria-label="Fèmen">×</button>';
      a.querySelector('.zl').addEventListener('click', openHow);
    }
    a.querySelector('.zx').addEventListener('click', function () { ssSet(); remove(); });
    document.body.appendChild(a); bar = a;
    requestAnimationFrame(function () { requestAnimationFrame(function () { a.classList.add('on'); }); });
  }

  /* ── Firebase : réutilise celui de la page, charge ce qui manque ── */
  function loadScript(src, cb) { var s = document.createElement('script'); s.src = src; s.onload = cb; s.onerror = function () { cb(true); }; document.head.appendChild(s); }
  function ensure(cb) {
    var tries = 0;
    (function wait() {
      var fb = window.firebase;
      if (fb && fb.apps && fb.apps.length) return needParts(cb);
      tries++;
      if (fb && tries >= 16) return needParts(cb);
      if (!fb && tries >= 4) { /* la page n'a pas Firebase : on le charge */
        return loadScript('https://www.gstatic.com/firebasejs/8.10.1/firebase-app.js', function (e) { if (e) return; needParts(cb); });
      }
      setTimeout(wait, 500);
    })();
  }
  function needParts(cb) {
    var fb = window.firebase; if (!fb) return;
    var ver = fb.SDK_VERSION || '8.10.1', major = parseInt(ver, 10), B = 'https://www.gstatic.com/firebasejs/' + ver + '/', sfx = major >= 9 ? '-compat' : '';
    var todo = [];
    if (!fb.auth) todo.push('firebase-auth' + sfx + '.js');
    if (!fb.firestore) todo.push('firebase-firestore' + sfx + '.js');
    (function next() {
      if (todo.length) return loadScript(B + todo.shift(), function (e) { if (e) return; next(); });
      try { if (!fb.apps.length) fb.initializeApp(FB_CFG); } catch (e) {}
      cb();
    })();
  }

  function start() {
    ensure(function () {
      var fb = window.firebase, auth, fs;
      try { auth = fb.auth(); fs = fb.firestore(); } catch (e) { return; }
      auth.onAuthStateChanged(function (u) {
        if (unsub) { try { unsub(); } catch (e) {} unsub = null; }
        state.ready = true; state.user = u || null; state.pts = null;
        if (!u) { render(); return; }
        render();
        unsub = fs.collection('users').doc(u.uid).onSnapshot(function (d) {
          state.pts = Number((d.exists && d.data().points) || 0) || 0; render();
        }, function () { /* lecture impossible : on n'affiche rien */ });
      });
    });
  }

  window.ZBanner = { openHow: openHow };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

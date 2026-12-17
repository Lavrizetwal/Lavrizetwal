/* Zetwal — alerte « Gade siw renmen pwodui sa a » : un produit du Shop proposé en petite alerte en haut de l'écran,
   3 fois par jour au maximum par utilisateur (appareil). Mêmes pages que zads.js. Jamais par-dessus une fenêtre ouverte ni la carte pub. */
(function () {
  'use strict';
  if (window.__zalert) return; window.__zalert = 1;
  var MAX = 24, GAP_MS = 30 * 60 * 1000, DELAY_MS = 45000, SHOW_MS = 9000;
  var URL_ = 'https://mzwibzvdcwapqrtbhxox.supabase.co/rest/v1/';
  var KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im16d2lienZkY3dhcHFydGJoeG94Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYxNzcxNTIsImV4cCI6MjA5MTc1MzE1Mn0.utazGnMswFOiArB66kfok7n2ds1Zr2wyVBRYVOFRT6c';
  var LS = 'zt_alert_v1', LSADS = 'zt_ads_v1';
  function today() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function load() { try { var o = JSON.parse(localStorage.getItem(LS) || '{}'); if (o.day !== today()) o = { day: today(), n: 0, last: 0, seen: o.seen || [] }; return o; } catch (e) { return { day: today(), n: 0, last: 0, seen: [] }; } }
  function save(o) { try { localStorage.setItem(LS, JSON.stringify(o)); } catch (e) {} }
  function adsSeen() { try { return JSON.parse(localStorage.getItem(LSADS) || '{}').seen || []; } catch (e) { return []; } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
  function get(path) { return fetch(URL_ + path, { headers: { apikey: KEY, Authorization: 'Bearer ' + KEY } }).then(function (r) { return r.ok ? r.json() : []; }); }

  var st = load();
  if (st.n >= MAX) return;
  if (document.documentElement.getAttribute('data-noads') != null) return;

  function busy() {
    if (document.hidden || document.getElementById('zads')) return true;
    var m = document.querySelectorAll('[role="dialog"],.modal.open,.modal.show,#zl-md,.overlay.open');
    for (var i = 0; i < m.length; i++) { var r = m[i].getBoundingClientRect(), c = getComputedStyle(m[i]); if (r.width > 200 && r.height > 200 && c.display !== 'none' && c.visibility !== 'hidden' && parseFloat(c.opacity) > 0.05 && m[i].getAttribute('aria-hidden') !== 'true' && !m[i].hasAttribute('hidden')) return true; }
    return false;
  }
  function css() {
    if (document.getElementById('zalert-css')) return;
    var s = document.createElement('style'); s.id = 'zalert-css';
    s.textContent = '#zalert{position:fixed;left:50%;top:max(12px,env(safe-area-inset-top,0px));z-index:2147482500;width:min(420px,calc(100vw - 24px));display:flex;gap:12px;align-items:center;background:#101D43;color:#fff;text-decoration:none;border:1px solid rgba(212,175,55,.6);border-radius:16px;padding:10px 12px;box-shadow:0 12px 36px rgba(0,0,0,.45);font-family:var(--sans,Montserrat,system-ui,sans-serif);transform:translate(-50%,-160%);transition:transform .5s cubic-bezier(.2,.8,.2,1)}'
      + '#zalert.on{transform:translate(-50%,0)}'
      + '#zalert img{width:54px;height:54px;border-radius:11px;object-fit:cover;flex:0 0 54px;background:#0B1536}'
      + '#zalert .za{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}'
      + '#zalert .zq{font-size:.8rem;font-weight:700;color:#D4AF37;line-height:1.3}'
      + '#zalert .zn{font-size:.78rem;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
      + '#zalert .zp{font-size:.72rem;color:rgba(255,255,255,.7)}'
      + '#zalert .zx{flex:0 0 auto;width:28px;height:28px;border-radius:50%;border:1px solid rgba(255,255,255,.3);background:transparent;color:#fff;font-size:15px;line-height:1;cursor:pointer}'
      + '@media (prefers-reduced-motion:reduce){#zalert{transition:opacity .2s}}';
    document.head.appendChild(s);
  }
  function show(p, rate) {
    var s2 = load(); if (s2.n >= MAX) return; css();
    var usd = String(p.currency || '').toUpperCase() === 'USD';
    var price = usd ? '$' + fmt(p.price / rate) + ' (≈ ' + fmt(p.price) + ' HTG)' : fmt(p.price) + ' HTG';
    var a = document.createElement('a'); a.id = 'zalert'; a.href = 'shop.html?p=' + encodeURIComponent(p.id);
    a.setAttribute('role', 'status'); a.setAttribute('aria-live', 'polite');
    a.innerHTML = '<img src="' + esc(p.image_url) + '" alt="">'
      + '<span class="za"><span class="zq">Gade siw renmen pwodui sa a</span><span class="zn">' + esc(p.name) + '</span><span class="zp">' + price + '</span></span>'
      + '<button class="zx" type="button" aria-label="Fèmen">×</button>';
    document.body.appendChild(a);
    function close() { a.classList.remove('on'); setTimeout(function () { a.remove(); }, 600); }
    a.querySelector('.zx').addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); close(); });
    requestAnimationFrame(function () { requestAnimationFrame(function () { a.classList.add('on'); }); });
    s2.n++; s2.last = Date.now(); s2.seen = (s2.seen || []).concat(p.id).slice(-10); save(s2);
    setTimeout(function () { if (a.parentNode) close(); }, SHOW_MS);
  }
  function go() {
    if (busy()) { setTimeout(go, 8000); return; }
    Promise.all([
      get('products?select=id,name,price,currency,image_url&status=eq.available&stock_quantity=gt.0&image_url=not.is.null&limit=60'),
      get('site_settings?select=value&key=eq.rate_usd')
    ]).then(function (r) {
      var list = (r[0] || []).filter(function (p) { return p.image_url && p.price > 0 && /^https:/.test(p.image_url); });
      if (!list.length) { next(); return; }
      var avoid = (load().seen || []).concat(adsSeen());
      var fresh = list.filter(function (p) { return avoid.indexOf(p.id) < 0; });
      var pool = fresh.length ? fresh : list;
      var rate = parseFloat(r[1] && r[1][0] && r[1][0].value) || 130.5;
      show(pool[Math.floor(Math.random() * pool.length)], rate);
      next();
    }).catch(function () { next(); });
  }
  /* Une nouvelle bande toutes les 30 minutes tant que la page reste ouverte (et au plus 30 min après la précédente, même d'une page à l'autre). */
  function next() { if (load().n < MAX) setTimeout(go, GAP_MS); }
  setTimeout(go, Math.max(DELAY_MS, GAP_MS - (Date.now() - st.last)));
})();

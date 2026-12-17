/* Zetwal — carte « pub » : un produit du Shop affiché sur les autres pages, 2 fois par jour au maximum par utilisateur (appareil).
   Pas sur le Shop, l'admin, les jeux, l'urgence ni le taxi. Ne s'affiche jamais par-dessus une fenêtre ouverte. */
(function () {
  'use strict';
  if (window.__zads) return; window.__zads = 1;
  var MAX_PER_DAY = 2, GAP_MS = 4 * 60 * 1000, DELAY_MS = 14000;
  var URL_ = 'https://mzwibzvdcwapqrtbhxox.supabase.co/rest/v1/';
  var KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im16d2lienZkY3dhcHFydGJoeG94Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYxNzcxNTIsImV4cCI6MjA5MTc1MzE1Mn0.utazGnMswFOiArB66kfok7n2ds1Zr2wyVBRYVOFRT6c';
  var LS = 'zt_ads_v1';
  function today() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function load() { try { var o = JSON.parse(localStorage.getItem(LS) || '{}'); if (o.day !== today()) o = { day: today(), n: 0, last: 0, seen: o.seen || [] }; return o; } catch (e) { return { day: today(), n: 0, last: 0, seen: [] }; } }
  function save(o) { try { localStorage.setItem(LS, JSON.stringify(o)); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function get(path) { return fetch(URL_ + path, { headers: { apikey: KEY, Authorization: 'Bearer ' + KEY } }).then(function (r) { return r.ok ? r.json() : []; }); }
  function fmt(n) { return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }

  var st = load();
  if (st.n >= MAX_PER_DAY || Date.now() - st.last < GAP_MS) return;
  if (document.documentElement.getAttribute('data-noads') != null) return;

  function busy() {
    if (document.hidden) return true;
    var m = document.querySelectorAll('[role="dialog"],.modal.open,.modal.show,#zl-md,.overlay.open');
    for (var i = 0; i < m.length; i++) { var r = m[i].getBoundingClientRect(), c = getComputedStyle(m[i]); if (r.width > 200 && r.height > 200 && c.display !== 'none' && c.visibility !== 'hidden' && parseFloat(c.opacity) > 0.05 && m[i].getAttribute('aria-hidden') !== 'true' && !m[i].hasAttribute('hidden')) return true; }
    return false;
  }

  function css() {
    if (document.getElementById('zads-css')) return;
    var s = document.createElement('style'); s.id = 'zads-css';
    s.textContent = '#zads{position:fixed;right:max(14px,env(safe-area-inset-right,0px));bottom:max(14px,env(safe-area-inset-bottom,0px));z-index:2147482000;width:min(330px,calc(100vw - 28px));display:flex;gap:12px;align-items:stretch;background:#101D43;color:#fff;border:1px solid rgba(212,175,55,.55);border-radius:16px;padding:10px;box-shadow:0 14px 40px rgba(0,0,0,.45);font-family:var(--sans,Montserrat,system-ui,sans-serif);transform:translateY(130%);opacity:0;transition:transform .5s cubic-bezier(.2,.8,.2,1),opacity .4s}'
      + '#zads.on{transform:none;opacity:1}'
      + '#zads a.zi{flex:0 0 76px;border-radius:11px;overflow:hidden;background:#0B1536;display:block}#zads a.zi img{width:100%;height:100%;object-fit:cover;display:block;min-height:96px}'
      + '#zads .zb{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}'
      + '#zads .zt{font-size:.58rem;letter-spacing:1.2px;color:#D4AF37;text-transform:uppercase}'
      + '#zads .zn{font-size:.84rem;font-weight:600;line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}'
      + '#zads .zp{font-size:.95rem;font-weight:700;color:#D4AF37}#zads .zp small{display:block;font-size:.62rem;font-weight:500;color:rgba(255,255,255,.6)}'
      + '#zads .zg{margin-top:auto;align-self:flex-start;padding:7px 14px;border-radius:99px;background:#D4AF37;color:#111;font-size:.68rem;font-weight:700;letter-spacing:.8px;text-decoration:none}'
      + '#zads .zx{position:absolute;top:-10px;right:-6px;width:26px;height:26px;border-radius:50%;border:1px solid rgba(255,255,255,.3);background:#0B1536;color:#fff;font-size:14px;line-height:1;cursor:pointer}'
      + '@media (prefers-reduced-motion:reduce){#zads{transition:opacity .2s;transform:none}}';
    document.head.appendChild(s);
  }

  function show(p, rate) {
    var s2 = load();
    if (s2.n >= MAX_PER_DAY) return;
    css();
    var usd = String(p.currency || '').toUpperCase() === 'USD';
    var price = usd ? '$' + fmt(p.price / rate) + '<small>≈ ' + fmt(p.price) + ' HTG</small>' : fmt(p.price) + ' HTG';
    var href = 'shop.html?p=' + encodeURIComponent(p.id);
    var d = document.createElement('aside'); d.id = 'zads'; d.setAttribute('aria-label', 'Piblisite Zetwal Shop');
    d.innerHTML = '<button class="zx" type="button" aria-label="Fèmen">×</button>'
      + '<a class="zi" href="' + href + '"><img src="' + esc(p.image_url) + '" alt="' + esc(p.name) + '" loading="lazy"></a>'
      + '<div class="zb"><span class="zt">Nan Shop Zetwal</span><span class="zn">' + esc(p.name) + '</span><span class="zp">' + price + '</span><a class="zg" href="' + href + '">Gade pwodwi a</a></div>';
    document.body.appendChild(d);
    d.querySelector('.zx').addEventListener('click', function () { d.classList.remove('on'); setTimeout(function () { d.remove(); }, 500); });
    requestAnimationFrame(function () { requestAnimationFrame(function () { d.classList.add('on'); }); });
    s2.n++; s2.last = Date.now(); s2.seen = (s2.seen || []).concat(p.id).slice(-8); save(s2);
    setTimeout(function () { if (d.parentNode) { d.classList.remove('on'); setTimeout(function () { d.remove(); }, 600); } }, 20000);
  }

  function go() {
    if (busy()) { setTimeout(go, 6000); return; }
    Promise.all([
      get('products?select=id,name,price,currency,image_url&status=eq.available&stock_quantity=gt.0&image_url=not.is.null&limit=60'),
      get('site_settings?select=value&key=eq.rate_usd')
    ]).then(function (r) {
      var list = (r[0] || []).filter(function (p) { return p.image_url && p.price > 0 && /^https:/.test(p.image_url); });
      if (!list.length) return;
      var seen = load().seen || [];
      var fresh = list.filter(function (p) { return seen.indexOf(p.id) < 0; });
      var pool = fresh.length ? fresh : list;
      var rate = parseFloat(r[1] && r[1][0] && r[1][0].value) || 130.5;
      show(pool[Math.floor(Math.random() * pool.length)], rate);
    }).catch(function () {});
  }
  setTimeout(go, DELAY_MS);
})();

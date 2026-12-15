/* Zetwal — « Ale nan magazen an » : itinéraire depuis la position GPS du client jusqu'à la laverie (Lavri Zetwal, Gonaïves).
   La position reste dans le navigateur (jamais envoyée). Carte MapLibre + OpenFreeMap, route OSRM, repli Google Maps.
   Utilisation : ZRoute.open()  — ou n'importe quel élément avec [data-zroute]. */
(function () {
  'use strict';
  if (window.ZRoute) return;
  var STORE = { lat: 19.440369, lng: -72.661991, name: 'Zetwal Organisation · Lavri' };
  var MAPJS = 'https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.0/dist/maplibre-gl.js', MAPCSS = 'https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.0/dist/maplibre-gl.css';
  var ROUTERS = { car: ['https://routing.openstreetmap.de/routed-car/route/v1/driving/', 'https://router.project-osrm.org/route/v1/driving/'], foot: ['https://routing.openstreetmap.de/routed-foot/route/v1/foot/'] };
  var S = null;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function gmaps(me, mode) {
    return 'https://www.google.com/maps/dir/?api=1' + (me ? '&origin=' + me.lat + ',' + me.lng : '') + '&destination=' + STORE.lat + ',' + STORE.lng + '&travelmode=' + (mode === 'foot' ? 'walking' : 'driving');
  }
  function hav(a, b, c, d) { var R = 6371, r = Math.PI / 180, x = (c - a) * r, y = (d - b) * r, h = Math.sin(x / 2) * Math.sin(x / 2) + Math.cos(a * r) * Math.cos(c * r) * Math.sin(y / 2) * Math.sin(y / 2); return 2 * R * Math.asin(Math.sqrt(h)); }
  function css() {
    if (document.getElementById('zrt-css')) return;
    var s = document.createElement('style'); s.id = 'zrt-css';
    s.textContent = '#zrt{position:fixed;inset:0;z-index:2147483200;background:#0B1536;color:#fff;font-family:var(--sans,Montserrat,system-ui,sans-serif);display:flex;flex-direction:column}'
      + '#zrt .zh{flex:0 0 auto;display:flex;align-items:center;gap:10px;padding:max(12px,env(safe-area-inset-top,0px)) 14px 10px;background:#101D43;border-bottom:1px solid rgba(212,175,55,.4)}'
      + '#zrt .zh b{flex:1;font-size:.95rem;font-weight:700}#zrt .zh button{width:34px;height:34px;border-radius:50%;border:1px solid rgba(255,255,255,.3);background:transparent;color:#fff;font-size:18px;cursor:pointer}'
      + '#zrt-map{flex:1;min-height:0;background:#1a2547}'
      + '#zrt .zs{flex:0 0 auto;padding:16px 16px max(16px,env(safe-area-inset-bottom,0px));background:#101D43;border-top:1px solid rgba(212,175,55,.4);display:flex;flex-direction:column;gap:10px}'
      + '#zrt .zs p{margin:0;font-size:.84rem;line-height:1.55;color:rgba(255,255,255,.82)}#zrt .zs h3{margin:0;font-size:1.05rem}'
      + '#zrt .zb{display:block;text-align:center;padding:13px 16px;border-radius:99px;border:1px solid #D4AF37;background:#D4AF37;color:#111;font:700 .78rem var(--sans,system-ui);letter-spacing:.8px;text-decoration:none;cursor:pointer}'
      + '#zrt .zb.o{background:transparent;color:#fff;border-color:rgba(255,255,255,.3)}'
      + '#zrt .zm{display:flex;gap:8px}#zrt .zm button{flex:1;padding:9px;border-radius:12px;border:1px solid rgba(255,255,255,.25);background:transparent;color:#fff;font:600 .74rem var(--sans,system-ui);cursor:pointer}#zrt .zm button.on{background:rgba(212,175,55,.2);border-color:#D4AF37;color:#D4AF37}'
      + '#zrt .zk{display:flex;gap:18px;align-items:baseline}#zrt .zk b{font-size:1.35rem;color:#D4AF37}#zrt .zk span{font-size:.78rem;color:rgba(255,255,255,.7)}'
      + '#zrt .zw{color:#FF9A9A;font-size:.8rem}'
      + '.zrt-me{width:18px;height:18px;border-radius:50%;background:#2F7BFF;border:3px solid #fff;box-shadow:0 0 0 6px rgba(47,123,255,.25)}';
    document.head.appendChild(s);
  }
  function loadLib() {
    return new Promise(function (ok, ko) {
      if (window.maplibregl) return ok();
      var c = document.createElement('link'); c.rel = 'stylesheet'; c.href = MAPCSS; document.head.appendChild(c);
      var s = document.createElement('script'); s.src = MAPJS; s.onload = ok; s.onerror = ko; document.head.appendChild(s);
    });
  }
  function sheet(html) { S.sheet.innerHTML = html; }
  function intro() {
    sheet('<h3>Wè wout la soti kote w ye</h3><p>Aktive GPS telefòn ou pou nou montre w chemen ki pi kout pou rive nan magazen an. Pozisyon w rete sou telefòn ou sèlman, nou pa voye l okenn kote.</p>'
      + '<button class="zb" type="button" id="zrt-go">Aktive GPS mwen</button>'
      + '<a class="zb o" href="' + gmaps(null) + '" target="_blank" rel="noopener">Louvri magazen an nan Google Maps</a>');
    S.sheet.querySelector('#zrt-go').addEventListener('click', locate);
  }
  function locate() {
    if (!navigator.geolocation) { fail('Navigatè sa a pa sipòte GPS.'); return; }
    sheet('<p>N ap chèche pozisyon w… Si telefòn ou mande w pèmisyon, tanpri aksepte.</p>');
    navigator.geolocation.getCurrentPosition(function (p) {
      S.me = { lat: p.coords.latitude, lng: p.coords.longitude };
      show();
      try { S.wid = navigator.geolocation.watchPosition(function (q) { S.me = { lat: q.coords.latitude, lng: q.coords.longitude }; moveMe(); }, function () {}, { enableHighAccuracy: true, maximumAge: 3000 }); } catch (e) {}
    }, function (e) {
      fail(e && e.code === 1 ? 'GPS la bloke. Ale nan paramèt telefòn/navigatè a, otorize pozisyon pou sit sa a, epi eseye ankò.' : 'Nou pa rive jwenn pozisyon w. Tcheke si GPS la limen, epi eseye ankò.');
    }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 10000 });
  }
  function fail(msg) {
    sheet('<p class="zw">' + esc(msg) + '</p><button class="zb" type="button" id="zrt-re">Eseye ankò</button><a class="zb o" href="' + gmaps(null) + '" target="_blank" rel="noopener">Louvri magazen an nan Google Maps</a>');
    S.sheet.querySelector('#zrt-re').addEventListener('click', locate);
  }
  async function route(mode) {
    var from = S.me, list = ROUTERS[mode] || ROUTERS.car;
    for (var i = 0; i < list.length; i++) {
      try {
        var r = await fetch(list[i] + from.lng + ',' + from.lat + ';' + STORE.lng + ',' + STORE.lat + '?overview=full&geometries=geojson'); var j = await r.json();
        if (j.code === 'Ok' && j.routes && j.routes[0]) return { km: j.routes[0].distance / 1000, min: j.routes[0].duration / 60, geo: j.routes[0].geometry, real: true };
      } catch (e) {}
    }
    var km = hav(from.lat, from.lng, STORE.lat, STORE.lng) * 1.35;
    return { km: km, min: km / (mode === 'foot' ? 5 : 30) * 60, geo: { type: 'LineString', coordinates: [[from.lng, from.lat], [STORE.lng, STORE.lat]] }, real: false };
  }
  function fmtMin(m) { m = Math.round(m); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60 ? String(m % 60).padStart(2, '0') : ''); }
  function moveMe() { if (S && S.meMk && S.me) S.meMk.setLngLat([S.me.lng, S.me.lat]); }
  async function show() {
    sheet('<p>N ap trase wout la…</p>');
    try { await loadLib(); } catch (e) { fail('Kat la pa ka chaje kounye a, men ou ka louvri Google Maps.'); return; }
    var rt = await route(S.mode);
    if (!S.map) {
      var dark = false; try { dark = (document.documentElement.getAttribute('data-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : '')) === 'dark'; } catch (e) {}
      S.map = new maplibregl.Map({ container: 'zrt-map', style: 'https://tiles.openfreemap.org/styles/' + (dark ? 'dark' : 'bright'), center: [STORE.lng, STORE.lat], zoom: 13, attributionControl: { compact: true } });
      var st = document.createElement('div'); st.innerHTML = '<svg width="30" height="38" viewBox="0 0 24 30"><path d="M12 29S2 19.5 2 11.5a10 10 0 0 1 20 0C22 19.5 12 29 12 29Z" fill="#D4AF37" stroke="#fff" stroke-width="1.6"/><circle cx="12" cy="11.5" r="4" fill="#161a2c"/></svg>';
      new maplibregl.Marker({ element: st, anchor: 'bottom' }).setLngLat([STORE.lng, STORE.lat]).addTo(S.map);
    }
    var map = S.map;
    if (!map.loaded()) await new Promise(function (ok) { map.once('load', ok); setTimeout(ok, 6000); });
    if (!S) return;
    if (!S.meMk) { var me = document.createElement('div'); me.className = 'zrt-me'; S.meMk = new maplibregl.Marker({ element: me }).setLngLat([S.me.lng, S.me.lat]).addTo(map); }
    try {
      if (map.getSource('zrt-r')) map.getSource('zrt-r').setData({ type: 'Feature', geometry: rt.geo });
      else {
        map.addSource('zrt-r', { type: 'geojson', data: { type: 'Feature', geometry: rt.geo } });
        map.addLayer({ id: 'zrt-rc', type: 'line', source: 'zrt-r', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-width': 9 } });
        map.addLayer({ id: 'zrt-rl', type: 'line', source: 'zrt-r', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#2F7BFF', 'line-width': 5 } });
      }
      var b = new maplibregl.LngLatBounds([S.me.lng, S.me.lat], [S.me.lng, S.me.lat]); rt.geo.coordinates.forEach(function (c) { b.extend(c); }); b.extend([STORE.lng, STORE.lat]);
      map.fitBounds(b, { padding: { top: 60, bottom: 40, left: 40, right: 40 }, maxZoom: 16, duration: 700 });
    } catch (e) {}
    sheet('<div class="zm"><button type="button" data-m="car" class="' + (S.mode === 'car' ? 'on' : '') + '">En machin</button><button type="button" data-m="foot" class="' + (S.mode === 'foot' ? 'on' : '') + '">A pye</button></div>'
      + '<div class="zk"><b>' + fmtMin(rt.min) + '</b><span>' + rt.km.toFixed(rt.km < 10 ? 1 : 0) + ' km' + (rt.real ? '' : ' (apwoksimatif)') + '</span></div>'
      + '<p>Soti kote w ye kounye a pou rive nan Zetwal Organisation, Wout Nasyonal #1, Pont-Gaudin, Gonayiv.</p>'
      + '<a class="zb" href="' + gmaps(S.me, S.mode) + '" target="_blank" rel="noopener">Kòmanse navigasyon (Google Maps)</a>');
    S.sheet.querySelectorAll('[data-m]').forEach(function (b2) { b2.addEventListener('click', function () { S.mode = b2.getAttribute('data-m'); show(); }); });
  }
  function close() {
    if (!S) return;
    try { if (S.wid != null) navigator.geolocation.clearWatch(S.wid); } catch (e) {}
    try { if (S.map) S.map.remove(); } catch (e) {}
    S.el.remove(); S = null; document.documentElement.style.overflow = '';
  }
  function open() {
    if (S) return; css();
    var el = document.createElement('div'); el.id = 'zrt'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Ale nan magazen an');
    el.innerHTML = '<div class="zh"><b>Ale nan magazen an</b><button type="button" aria-label="Fèmen">×</button></div><div id="zrt-map"></div><div class="zs"></div>';
    document.body.appendChild(el); document.documentElement.style.overflow = 'hidden';
    S = { el: el, sheet: el.querySelector('.zs'), mode: 'car', me: null, map: null };
    el.querySelector('.zh button').addEventListener('click', close);
    document.addEventListener('keydown', function esc2(e) { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', esc2); } });
    intro();
    /* la carte montre déjà le magasin avant le GPS */
    loadLib().then(function () {
      if (!S || S.map) return;
      S.map = new maplibregl.Map({ container: 'zrt-map', style: 'https://tiles.openfreemap.org/styles/bright', center: [STORE.lng, STORE.lat], zoom: 14, attributionControl: { compact: true } });
      var st = document.createElement('div'); st.innerHTML = '<svg width="30" height="38" viewBox="0 0 24 30"><path d="M12 29S2 19.5 2 11.5a10 10 0 0 1 20 0C22 19.5 12 29 12 29Z" fill="#D4AF37" stroke="#fff" stroke-width="1.6"/><circle cx="12" cy="11.5" r="4" fill="#161a2c"/></svg>';
      new maplibregl.Marker({ element: st, anchor: 'bottom' }).setLngLat([STORE.lng, STORE.lat]).addTo(S.map);
      S.preMap = true;
    }).catch(function () {});
  }
  document.addEventListener('click', function (e) { var t = e.target.closest && e.target.closest('[data-zroute]'); if (t) { e.preventDefault(); open(); } });
  window.ZRoute = { open: open, close: close, store: STORE };
})();

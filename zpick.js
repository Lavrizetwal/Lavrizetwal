/* Zetwal — carte plein écran partagée.
   ZPick.open({ title, onDone(pos,label), start:{lat,lng} })  : choisir une adresse (pin au centre, recherche, GPS).
   ZPick.route({ onClose })                                    : montrer le chemin jusqu'au magasin (« m ap vin chèche l »).
   Carte MapLibre + OpenFreeMap, recherche Photon puis Nominatim, itinéraire OSRM. Aucun secret. */
(function () {
  'use strict';
  if (window.ZPick) return;
  var ZET = { lat: 19.440369, lng: -72.661991, name: 'Zetwal Organisation', addr: 'Wout Nasyonal #1, nan antre ri Jean Pierre a, zòn Pont-Gaudin, Gonayiv' };
  var LIB = { js: 'https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.0/dist/maplibre-gl.js', css: 'https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.0/dist/maplibre-gl.css' };
  var PHOTON = 'https://photon.komoot.io', BBOX = '-74.75,17.6,-71.3,20.3';
  var ROUTERS = ['https://routing.openstreetmap.de/routed-car/route/v1/driving/', 'https://router.project-osrm.org/route/v1/driving/'];
  var RK = 'zt-pick-recent';
  var cur = null; /* écran ouvert */

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function dark() { return document.documentElement.getAttribute('data-theme') === 'dark'; }
  function toast(t) {
    var d = document.createElement('div'); d.textContent = t;
    d.style.cssText = 'position:fixed;left:50%;bottom:110px;transform:translateX(-50%);max-width:88vw;background:#161a2c;color:#fff;padding:11px 16px;border-radius:12px;font:600 .85rem system-ui,sans-serif;z-index:2147483647;box-shadow:0 8px 30px rgba(0,0,0,.4)';
    document.body.appendChild(d); setTimeout(function () { d.remove(); }, 3200);
  }
  function recents() { try { return JSON.parse(localStorage.getItem(RK) || '[]').slice(0, 4); } catch (e) { return []; } }
  function saveRecent(pos, lab) {
    try { var l = recents().filter(function (x) { return x.t !== lab; }); l.unshift({ t: lab, lat: pos.lat, lng: pos.lng }); localStorage.setItem(RK, JSON.stringify(l.slice(0, 6))); } catch (e) {}
  }
  function loadLib() {
    return new Promise(function (res, rej) {
      if (window.maplibregl) return res();
      if (!document.getElementById('zp2-lib-css')) { var c = document.createElement('link'); c.id = 'zp2-lib-css'; c.rel = 'stylesheet'; c.href = LIB.css; document.head.appendChild(c); }
      var s = document.createElement('script'); s.src = LIB.js; s.onload = res; s.onerror = rej; document.head.appendChild(s);
    });
  }
  function css() {
    if (document.getElementById('zp2-css')) return;
    var s = document.createElement('style'); s.id = 'zp2-css';
    s.textContent = '.zp2{position:fixed;left:0;right:0;top:0;height:100%;z-index:2147483600;display:flex;flex-direction:column;background:#f4f1ec;color:#161a2c;font:500 16px/1.35 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;overflow:hidden}'
      + '.zp2-top{flex:none;display:flex;align-items:center;gap:12px;padding:calc(10px + env(safe-area-inset-top,0px)) 14px 10px;background:#fff;box-shadow:0 2px 10px rgba(0,0,0,.12);z-index:3}'
      + '.zp2-x{flex:none;width:42px;height:42px;border-radius:50%;border:0;background:#eceef5;font-size:1.1rem;color:#161a2c;cursor:pointer}'
      + '.zp2-ad{flex:1;min-width:0}.zp2-ad small{display:block;font-size:.8rem;color:#4a4f66}.zp2-ad b{display:block;font-size:1.02rem;line-height:1.2;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
      + '.zp2-mp{position:relative;flex:1;min-height:120px}.zp2-map{position:absolute;inset:0}'
      + '.zp2-pin{position:absolute;left:50%;top:50%;width:0;height:0;z-index:2;pointer-events:none}'
      + '.zp2-pin i{position:absolute;left:-17px;top:-48px;width:34px;height:34px;border-radius:50% 50% 50% 0;background:#1b1bff;border:3px solid #fff;box-shadow:0 4px 14px rgba(0,0,40,.4);transform:rotate(-45deg)}'
      + '.zp2-pin i::after{content:"";position:absolute;left:8px;top:8px;width:12px;height:12px;border-radius:50%;background:#fff}'
      + '.zp2-pin em{position:absolute;left:-7px;top:-4px;width:14px;height:6px;border-radius:50%;background:rgba(0,0,0,.3)}'
      + '.zp2.mv .zp2-pin i{top:-58px}'
      + '.zp2-me{position:absolute;right:14px;bottom:14px;z-index:3;width:52px;height:52px;border-radius:50%;border:0;background:#fff;box-shadow:0 3px 14px rgba(0,0,0,.25);cursor:pointer;display:flex;align-items:center;justify-content:center}'
      + '.zp2-sh{flex:none;background:#fff;border-radius:20px 20px 0 0;padding:12px 14px calc(14px + env(safe-area-inset-bottom,0px));box-shadow:0 -6px 30px rgba(0,0,0,.16);max-width:640px;width:100%;margin:0 auto;z-index:3}'
      + '.zp2-bar{display:flex;align-items:center;gap:10px;background:#eceef5;border-radius:14px;padding:0 12px}'
      + '.zp2-bar input{flex:1;min-width:0;border:0;background:none;outline:0;font:600 16px/1.2 system-ui,sans-serif;color:#161a2c;padding:14px 0}'
      + '.zp2-ls{max-height:26vh;overflow-y:auto;margin-top:6px;overscroll-behavior:contain}'
      + '.zp2.typing .zp2-ls{max-height:34vh}.zp2.typing:not(.nomap) .zp2-ok{display:none}'
      + '.zp2-r{display:flex;align-items:center;gap:12px;width:100%;padding:10px 4px;border:0;border-bottom:1px solid #e6e7ee;background:none;text-align:left;cursor:pointer;color:inherit;font:inherit}'
      + '.zp2-r .i{flex:none;width:38px;height:38px;border-radius:50%;background:#eceef5;display:flex;align-items:center;justify-content:center}'
      + '.zp2-r .t{flex:1;min-width:0}.zp2-r b{display:block;font-size:.98rem;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.zp2-r small{display:block;color:#7b7f93;font-size:.82rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
      + '.zp2-none{padding:10px 4px;color:#7b7f93;font-size:.88rem}'
      + '.zp2-ok,.zp2-btn{display:block;width:100%;min-height:50px;margin-top:10px;border:0;border-radius:14px;background:#161a2c;color:#fff;font:700 1rem/1 system-ui,sans-serif;cursor:pointer;text-align:center;text-decoration:none;padding:17px 10px;box-sizing:border-box}'
      + '.zp2-btn.alt{background:#eceef5;color:#161a2c}'
      + '.zp2-info{font-size:.9rem;color:#4a4f66;margin:2px 0 0;line-height:1.45}.zp2-info b{color:#161a2c}'
      + '.zp2-big{font-size:1.15rem;font-weight:700;margin:0 0 4px}'
      + 'html[data-theme=dark] .zp2{background:#12151f;color:#eef0f8}html[data-theme=dark] .zp2-top,html[data-theme=dark] .zp2-sh,html[data-theme=dark] .zp2-me{background:#1c2030;color:#eef0f8}'
      + 'html[data-theme=dark] .zp2-x,html[data-theme=dark] .zp2-bar,html[data-theme=dark] .zp2-r .i,html[data-theme=dark] .zp2-btn.alt{background:#2a2f45;color:#eef0f8}'
      + 'html[data-theme=dark] .zp2-bar input,html[data-theme=dark] .zp2-ad b,html[data-theme=dark] .zp2-info b{color:#eef0f8}html[data-theme=dark] .zp2-r{border-color:#2a2f45}html[data-theme=dark] .zp2-ok{background:#D4AF37;color:#111}'
      + '.zp2-zet{display:flex;flex-direction:column;align-items:center;font:700 11px/1.1 system-ui,sans-serif;pointer-events:none}'
      + '.zp2-zet span{margin-top:2px;padding:2px 7px;border-radius:99px;background:#fff;color:#161a2c;box-shadow:0 1px 6px rgba(0,0,0,.3);white-space:nowrap}'
      + '.zp2-me2{width:18px;height:18px;border-radius:50%;background:#1b6cff;border:3px solid #fff;box-shadow:0 0 0 6px rgba(27,108,255,.25)}';
    document.head.appendChild(s);
  }
  function label(p) {
    p = p || {};
    var t = p.name || [p.housenumber, p.street].filter(Boolean).join(' ') || p.street || p.district || p.locality || p.city || '';
    var parts = []; [p.district, p.locality, p.city, p.county, p.state].forEach(function (x) { if (x && x !== t && parts.indexOf(x) < 0) parts.push(x); });
    return { t: t || 'Pozisyon sou kat', s: parts.slice(0, 3).join(', ') };
  }
  function search(q, signal) {
    return fetch(PHOTON + '/api/?q=' + encodeURIComponent(q) + '&limit=7&lang=fr&bbox=' + BBOX + '&lat=' + ZET.lat + '&lon=' + ZET.lng, { signal: signal })
      .then(function (r) { if (!r.ok) throw new Error('p'); return r.json(); })
      .then(function (j) { return (j.features || []).map(function (f) { var l = label(f.properties); return { lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0], t: l.t, s: l.s }; }); })
      .catch(function (e) {
        if (e && e.name === 'AbortError') throw e;
        return fetch('https://nominatim.openstreetmap.org/search?format=json&limit=6&accept-language=fr&countrycodes=ht&q=' + encodeURIComponent(q), { signal: signal })
          .then(function (r) { return r.json(); })
          .then(function (j) { return (j || []).map(function (x) { var p = x.display_name.split(','); return { lat: parseFloat(x.lat), lng: parseFloat(x.lon), t: p[0].trim(), s: p.slice(1, 3).join(',').trim() }; }); });
      });
  }
  function zetMarker(map) {
    var d = document.createElement('div'); d.className = 'zp2-zet';
    d.innerHTML = '<svg width="30" height="38" viewBox="0 0 24 30" aria-hidden="true"><path d="M12 29S2 19.5 2 11.5a10 10 0 0 1 20 0C22 19.5 12 29 12 29Z" fill="#D4AF37" stroke="#fff" stroke-width="1.6"/><circle cx="12" cy="11.5" r="3.6" fill="#fff"/></svg><span>' + ZET.name + '</span>';
    return new maplibregl.Marker({ element: d, anchor: 'bottom' }).setLngLat([ZET.lng, ZET.lat]).addTo(map);
  }
  function newMap(box, center, zoom) {
    return new maplibregl.Map({ container: box, style: dark() ? 'https://tiles.openfreemap.org/styles/dark' : 'https://tiles.openfreemap.org/styles/bright', center: [center.lng, center.lat], zoom: zoom, attributionControl: { compact: true }, pixelRatio: Math.min(window.devicePixelRatio || 1, 2) });
  }
  function shut() {
    if (!cur) return; var c = cur; cur = null;
    try { if (c.map) c.map.remove(); } catch (e) {}
    try { if (c.ctl) c.ctl.abort(); } catch (e) {}
    c.el.remove(); document.documentElement.style.overflow = c.ov || '';
    window.removeEventListener('resize', c.fit); if (window.visualViewport) window.visualViewport.removeEventListener('resize', c.fit);
    document.removeEventListener('keydown', c.key);
  }
  function shell(html, ariaLabel) {
    css(); if (cur) shut();
    var el = document.createElement('div'); el.className = 'zp2'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', ariaLabel);
    el.innerHTML = html;
    var c = { el: el, ov: document.documentElement.style.overflow };
    c.fit = function () {
      var vv = window.visualViewport; el.style.top = (vv ? vv.offsetTop : 0) + 'px'; el.style.height = (vv ? vv.height : window.innerHeight) + 'px';
      if (c.map) { try { c.map.resize(); } catch (e) {} }
    };
    c.key = function (e) { if (e.key === 'Escape') shut(); };
    cur = c; document.body.appendChild(el); document.documentElement.style.overflow = 'hidden';
    window.addEventListener('resize', c.fit); if (window.visualViewport) window.visualViewport.addEventListener('resize', c.fit);
    document.addEventListener('keydown', c.key); c.fit();
    el.querySelector('.zp2-x').onclick = shut;
    return c;
  }
  var ICON_ME = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#161a2c" stroke-width="2" stroke-linejoin="round"><path d="M3 11l18-8-8 18-2-8z"/></svg>';

  /* ── 1. Choisir une adresse ── */
  function open(o) {
    o = o || {};
    var c = shell('<div class="zp2-top"><button type="button" class="zp2-x" aria-label="Fèmen">✕</button><div class="zp2-ad"><small>' + esc(o.title || 'Kote pou nou livre') + '</small><b id="zp2-l">Bouje kat la oswa chèche yon adrès</b></div></div>'
      + '<div class="zp2-mp"><div class="zp2-map" id="zp2-map"></div><div class="zp2-pin"><i></i><em></em></div><button type="button" class="zp2-me" id="zp2-me" aria-label="Pozisyon mwen">' + ICON_ME + '</button></div>'
      + '<div class="zp2-sh"><div class="zp2-bar"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#161a2c" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input type="text" id="zp2-q" placeholder="Chèche yon adrès, yon kote, yon repè" autocomplete="off" spellcheck="false" aria-label="Chèche yon adrès"></div>'
      + '<div class="zp2-ls" id="zp2-ls"></div><button type="button" class="zp2-ok" id="zp2-ok">Konfime adrès sa a</button></div>', 'Chwazi adrès livrezon');
    var el = c.el, pos = null, lab = '', timer = null, hasMap = false;
    var start = (o.start && o.start.lat) ? o.start : ZET;
    function setLab(t) { lab = t; el.querySelector('#zp2-l').textContent = t || 'Bouje kat la oswa chèche yon adrès'; }
    function reverse() {
      if (!pos) return; var la = pos.lat, ln = pos.lng; setLab('N ap chèche adrès la…'); clearTimeout(timer);
      timer = setTimeout(function () {
        fetch(PHOTON + '/reverse?lon=' + ln + '&lat=' + la + '&lang=fr').then(function (r) { return r.json(); }).then(function (j) {
          if (!cur || cur !== c || !pos || pos.lat !== la || pos.lng !== ln) return;
          var f = j.features && j.features[0]; var l = f ? label(f.properties) : null;
          setLab(l ? (l.s ? l.t + ', ' + l.s.split(',')[0] : l.t) : (la.toFixed(5) + ', ' + ln.toFixed(5)));
        }).catch(function () { if (cur === c && pos && pos.lat === la) setLab(la.toFixed(5) + ', ' + ln.toFixed(5)); });
      }, 350);
    }
    function moveTo(la, ln, z, fixed) {
      pos = { lat: la, lng: ln };
      if (fixed) setLab(fixed);
      if (c.map) { c.map.__skip = !!fixed; c.map.easeTo({ center: [ln, la], zoom: z || 17, duration: 450 }); } else if (!fixed) reverse();
    }
    function gps(quiet) {
      if (!navigator.geolocation) { if (!quiet) toast('Telefòn ou pa bay pozisyon'); return; }
      navigator.geolocation.getCurrentPosition(function (p) { if (cur === c) moveTo(p.coords.latitude, p.coords.longitude, 17); },
        function () { if (!quiet) toast('Nou pa ka jwenn pozisyon ou. Bouje kat la oswa chèche adrès la.'); }, { enableHighAccuracy: true, timeout: 15000 });
    }
    function list(items, empty) {
      var box = el.querySelector('#zp2-ls');
      if (!items.length) { box.innerHTML = empty ? '<div class="zp2-none">' + esc(empty) + '</div>' : ''; return; }
      box.innerHTML = items.map(function (x, i) { return '<button type="button" class="zp2-r" data-i="' + i + '"><span class="i">' + (x.ic || '📍') + '</span><span class="t"><b>' + esc(x.t) + '</b>' + (x.s ? '<small>' + esc(x.s) + '</small>' : '') + '</span></button>'; }).join('');
      Array.prototype.forEach.call(box.querySelectorAll('.zp2-r'), function (b) {
        b.onclick = function () {
          var x = items[+b.getAttribute('data-i')]; if (!x) return;
          if (x.gps) { gps(false); return; }
          var q = el.querySelector('#zp2-q'); q.value = ''; defaultList(); try { q.blur(); } catch (e) {}
          moveTo(x.lat, x.lng, 17, x.lab || (x.s ? x.t + ', ' + x.s.split(',')[0] : x.t));
        };
      });
    }
    function defaultList() {
      var it = [{ gps: true, ic: '🎯', t: 'Pozisyon mwen', s: 'Itilize GPS telefòn mwen' }];
      recents().forEach(function (x) { var p = String(x.t).split(','); it.push({ lat: x.lat, lng: x.lng, t: p[0].trim(), s: p.slice(1).join(',').trim(), lab: x.t, ic: '🕘' }); });
      list(it);
    }
    defaultList();
    var q = el.querySelector('#zp2-q'), tm = null;
    q.addEventListener('focus', function () { el.classList.add('typing'); setTimeout(c.fit, 150); setTimeout(c.fit, 450); });
    q.addEventListener('blur', function () { el.classList.remove('typing'); setTimeout(c.fit, 150); });
    q.addEventListener('input', function () {
      clearTimeout(tm); var v = q.value.trim(); if (v.length < 2) { defaultList(); return; }
      tm = setTimeout(function () {
        if (c.ctl) try { c.ctl.abort(); } catch (e) {} c.ctl = new AbortController();
        search(v, c.ctl.signal).then(function (r) { if (q.value.trim() === v) list(r.map(function (x) { return { lat: x.lat, lng: x.lng, t: x.t, s: x.s }; }), 'Nou pa jwenn adrès sa a. Eseye yon lòt mo, oswa bouje kat la.'); })
          .catch(function (e) { if (!e || e.name !== 'AbortError') list([], 'Rechèch la pa disponib. Bouje kat la pou chwazi kote a.'); });
      }, 280);
    });
    el.querySelector('#zp2-me').onclick = function () { gps(false); };
    el.querySelector('#zp2-ok').onclick = function () {
      var typed = q.value.trim();
      if (!pos && typed) { shut(); if (o.onDone) o.onDone(null, typed); return; }
      if (!pos) { toast('Make pozisyon an sou kat la'); return; }
      var out = { lat: pos.lat, lng: pos.lng }, l = lab && lab.indexOf('N ap chèche') !== 0 ? lab : (out.lat.toFixed(5) + ', ' + out.lng.toFixed(5));
      saveRecent(out, l); shut(); if (o.onDone) o.onDone(out, l);
    };
    loadLib().then(function () {
      if (cur !== c) return;
      c.map = newMap(el.querySelector('#zp2-map'), start, 14); hasMap = true;
      zetMarker(c.map);
      c.map.on('movestart', function (e) { if (e.originalEvent) { el.classList.add('mv'); c.map.__skip = false; } });
      c.map.on('moveend', function (e) {
        el.classList.remove('mv'); var ct = c.map.getCenter(); pos = { lat: ct.lat, lng: ct.lng };
        if (c.map.__skip) { c.map.__skip = false; return; }
        reverse();
      });
      pos = { lat: start.lat, lng: start.lng }; if (o.start && o.start.label) setLab(o.start.label); else reverse();
      setTimeout(c.fit, 200);
      gps(true); /* demande la position tout de suite : le pin se place sur le client */
    }).catch(function () { el.classList.add('nomap'); toast('Kat la pa ka chaje. Ekri adrès ou nan ba rechèch la.'); });
  }

  /* ── 2. Chemin jusqu'au magasin ── */
  function route(o) {
    o = o || {};
    var gmaps = 'https://www.google.com/maps/dir/?api=1&destination=' + ZET.lat + ',' + ZET.lng + '&travelmode=driving';
    var c = shell('<div class="zp2-top"><button type="button" class="zp2-x" aria-label="Fèmen">✕</button><div class="zp2-ad"><small>Wout pou rive nan magazen an</small><b>' + esc(ZET.name) + '</b></div></div>'
      + '<div class="zp2-mp"><div class="zp2-map" id="zp2-map"></div></div>'
      + '<div class="zp2-sh"><p class="zp2-big" id="zp2-eta">Kòmand ou a anrejistre ✓</p><p class="zp2-info" id="zp2-in">N ap chèche wout la depi kote ou ye a…</p><p class="zp2-info"><b>Adrès :</b> ' + esc(ZET.addr) + '</p>'
      + '<a class="zp2-btn" href="' + gmaps + '" target="_blank" rel="noopener">Louvri nan Google Maps</a><button type="button" class="zp2-btn alt" id="zp2-done">Fèmen</button></div>', 'Wout pou rive nan magazen an');
    var el = c.el, closed = false;
    function done() { if (closed) return; closed = true; shut(); if (o.onClose) o.onClose(); }
    el.querySelector('.zp2-x').onclick = done; el.querySelector('#zp2-done').onclick = done;
    loadLib().then(function () {
      if (cur !== c) return;
      c.map = newMap(el.querySelector('#zp2-map'), ZET, 15); zetMarker(c.map); c.map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
      if (!navigator.geolocation) { el.querySelector('#zp2-in').textContent = 'Louvri Google Maps pou wè wout la depi kote ou ye a.'; return; }
      navigator.geolocation.getCurrentPosition(function (p) {
        if (cur !== c) return; var me = { lat: p.coords.latitude, lng: p.coords.longitude };
        var d = document.createElement('div'); d.className = 'zp2-me2'; new maplibregl.Marker({ element: d }).setLngLat([me.lng, me.lat]).addTo(c.map);
        (function tryR(i) {
          if (i >= ROUTERS.length) { el.querySelector('#zp2-in').textContent = 'Nou pa ka trase wout la kounye a. Itilize bouton Google Maps anba a.'; return; }
          fetch(ROUTERS[i] + me.lng + ',' + me.lat + ';' + ZET.lng + ',' + ZET.lat + '?overview=full&geometries=geojson').then(function (r) { return r.json(); }).then(function (j) {
            var rt = j.routes && j.routes[0]; if (!rt) throw new Error('none'); if (cur !== c) return;
            var draw = function () {
              c.map.addSource('zp2r', { type: 'geojson', data: { type: 'Feature', geometry: rt.geometry } });
              c.map.addLayer({ id: 'zp2r-c', type: 'line', source: 'zp2r', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-width': 9 } });
              c.map.addLayer({ id: 'zp2r-l', type: 'line', source: 'zp2r', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#1b1bff', 'line-width': 5 } });
              var b = new maplibregl.LngLatBounds(); rt.geometry.coordinates.forEach(function (q) { b.extend(q); }); c.map.fitBounds(b, { padding: 60, duration: 600 });
            };
            if (c.map.isStyleLoaded()) draw(); else c.map.once('load', draw);
            var km = rt.distance / 1000, mn = Math.max(1, Math.round(rt.duration / 60));
            el.querySelector('#zp2-eta').textContent = km.toFixed(1) + ' km · anviwon ' + mn + ' min an machin';
            el.querySelector('#zp2-in').textContent = 'Swiv liy ble a jiska magazen an.';
          }).catch(function () { tryR(i + 1); });
        })(0);
      }, function () { if (cur === c) el.querySelector('#zp2-in').textContent = 'Pa gen pozisyon ou. Louvri Google Maps pou wè wout la depi kote ou ye a.'; }, { enableHighAccuracy: true, timeout: 15000 });
    }).catch(function () { el.querySelector('#zp2-in').textContent = 'Kat la pa ka chaje. Itilize bouton Google Maps anba a.'; });
  }

  window.ZPick = { open: open, route: route, close: shut, store: ZET };
})();

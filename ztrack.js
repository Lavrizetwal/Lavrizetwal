/* ZETWAL — suivi en direct de la commande / de la course, sur toutes les pages (style carte plein écran).
   • Après la fiche d'une commande ou d'une course : la carte en direct s'ouvre toute seule.
   • Dans Kòmand (taxi.html) : elle s'ouvre dès qu'on entre dans une commande/course en cours.
   • Sur toute page, une pastille « Kòmand #… » (en haut sur l'accueil) rouvre la carte, même après fermeture de l'app.
   • Position du client + chauffeur rafraîchis toutes les 3 s. Tout vient du serveur (RLS). */
(function(){
'use strict';
if(window.__ztrack) return; window.__ztrack = 1;
var PATH = (location.pathname.split('/').pop() || '').replace(/\.html$/i, '').toLowerCase();
if(/^(admin|ludo|duel|gomoku|sudoku|course|regarder)$/.test(PATH)) return;   /* jeux en plein écran : pas de suivi */
var HOME = (PATH === '' || PATH === 'index');
var SB_URL = 'https://mzwibzvdcwapqrtbhxox.supabase.co', SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im16d2lienZkY3dhcHFydGJoeG94Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYxNzcxNTIsImV4cCI6MjA5MTc1MzE1Mn0.utazGnMswFOiArB66kfok7n2ds1Zr2wyVBRYVOFRT6c';
var ACT_ORD = ['requested', 'accepted', 'on_way', 'arrived', 'picked'], ACT_RIDE = ['requested', 'accepted', 'on_way', 'arrived', 'picked'];
var MAPJS = 'https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.0/dist/maplibre-gl.js', MAPCSS = 'https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.0/dist/maplibre-gl.css';
var ROUTERS = ['https://routing.openstreetmap.de/routed-car/route/v1/driving/', 'https://router.project-osrm.org/route/v1/driving/'];
var MARGIN = 2, EVERY = 3000;
var OWN = null, UID = null, JOBS = [], JOB = null, pill = null, fs = null, M = null, tm = 0, busy = false, shopCache = {}, rt = { key: '', at: 0, data: null }, isOpen = false, autoDone = false;
var ME = null, wid = null, geoCache = {}, geoKey = '', prevDrv = null, hd = 0, tween = null;
function client(){
  if(OWN) return OWN;
  try{ if(window.supabase && supabase.createClient) OWN = supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }); }catch(e){}
  return OWN;
}
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function hav(a, b, c, d){ var R = 6371, r = Math.PI / 180, x = (c - a) * r, y = (d - b) * r, h = Math.sin(x / 2) * Math.sin(x / 2) + Math.cos(a * r) * Math.cos(c * r) * Math.sin(y / 2) * Math.sin(y / 2); return 2 * R * Math.asin(Math.sqrt(h)); }
function bearing(a, b){ var r = Math.PI / 180, y = Math.sin((b.lng - a.lng) * r) * Math.cos(b.lat * r), x = Math.cos(a.lat * r) * Math.sin(b.lat * r) - Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos((b.lng - a.lng) * r); return (Math.atan2(y, x) / r + 360) % 360; }
function num(v){ return v == null || v === '' || isNaN(+v) ? null : +v; }
function ref(id){ return String(id || '').slice(0, 8).toUpperCase(); }
function css(){
  if(document.getElementById('zt-trk-css')) return;
  var s = document.createElement('style'); s.id = 'zt-trk-css';
  s.textContent = '.ztk-pill{position:fixed;left:max(12px,env(safe-area-inset-left));bottom:calc(14px + env(safe-area-inset-bottom));z-index:2147482000;display:flex;align-items:center;gap:9px;max-width:calc(100vw - 96px);padding:11px 16px;border-radius:99px;border:1px solid #D4AF37;background:#14234F;color:#fff;font:600 .84rem/1.25 system-ui,-apple-system,sans-serif;box-shadow:0 8px 26px rgba(0,0,0,.4);cursor:pointer;text-align:left}'
   + '.ztk-pill.top{left:12px;right:12px;bottom:auto;top:calc(10px + env(safe-area-inset-top));max-width:none;justify-content:center;border-radius:16px}'
   + '.ztk-pill[hidden]{display:none}.ztk-pill i{width:9px;height:9px;border-radius:50%;background:#46d68a;flex:none;animation:ztkp 1.6s infinite}@keyframes ztkp{0%{box-shadow:0 0 0 0 rgba(70,214,138,.7)}100%{box-shadow:0 0 0 10px rgba(70,214,138,0)}}'
   + '.ztk-fs{position:fixed;inset:0;z-index:2147482100;display:none;background:#f4f1ec;color:#161a2c;font:500 16px/1.35 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-tap-highlight-color:transparent}.ztk-fs.on{display:block}'
   + '#ztk-map{position:absolute;inset:0}'
   + '.ztk-top{position:absolute;top:0;left:0;right:0;z-index:3;padding:calc(12px + env(safe-area-inset-top)) 18px 26px;display:flex;gap:12px;align-items:flex-start;pointer-events:none;background:linear-gradient(#f4f1ec 0,rgba(244,241,236,.9) 55%,rgba(244,241,236,0))}'
   + '.ztk-bk{pointer-events:auto;flex:none;width:44px;height:44px;border-radius:50%;border:0;background:#fff;box-shadow:0 2px 10px rgba(0,0,0,.18);font-size:1.15rem;color:#161a2c;cursor:pointer;position:relative}'
   + '.ztk-ad{flex:1;min-width:0;text-align:center;padding-right:44px}.ztk-ad small{display:block;font-size:1rem;color:#4a4f66;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ztk-ad b{display:block;font-size:1.32rem;line-height:1.15;font-weight:600;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}'
   + '.ztk-sh2{position:absolute;left:0;right:0;bottom:0;z-index:3;background:#fff;border-radius:22px 22px 0 0;padding:8px 16px calc(14px + env(safe-area-inset-bottom));box-shadow:0 -6px 30px rgba(0,0,0,.18);max-width:640px;margin:0 auto}'
   + '.ztk-gr{width:46px;height:5px;border-radius:5px;background:#d3d3d8;margin:0 auto 12px}'
   + '.ztk-loc{position:absolute;right:16px;top:-72px;width:56px;height:56px;border-radius:50%;border:0;background:#fff;box-shadow:0 3px 14px rgba(0,0,0,.25);display:flex;align-items:center;justify-content:center;cursor:pointer}'
   + '.ztk-stbar{display:flex;align-items:center;gap:12px;background:#eceef5;border-radius:16px;padding:16px 16px;font-size:1.15rem;font-weight:600}.ztk-stbar span{flex:1;text-align:center}'
   + '.ztk-stbar b{flex:none;width:28px;height:28px;border-radius:50%;background:#161a2c;color:#fff;display:flex;align-items:center;justify-content:center;font-size:.8rem}'
   + '.ztk-rw{display:flex;align-items:center;gap:14px;padding:13px 4px;border-bottom:1px solid #e6e7ee}.ztk-rw:last-of-type{border-bottom:0}'
   + '.ztk-ic{flex:none;width:44px;height:44px;border-radius:50%;background:#eceef5;color:#6d7188;display:flex;align-items:center;justify-content:center;font-size:1.25rem;background-size:cover;background-position:center}'
   + '.ztk-rw div{flex:1;min-width:0}.ztk-rw b{display:block;font-size:1.08rem;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ztk-rw small{display:block;color:#7b7f93;font-size:.9rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
   + '.ztk-rw em{flex:none;font-style:normal;color:#7b7f93;font-size:1rem}.ztk-call{flex:none;padding:10px 16px;border-radius:99px;background:#161a2c;color:#fff;font-weight:600;text-decoration:none;font-size:.95rem}'
   + '.ztk-warn{margin:6px 4px 0;color:#b3261e;font-size:.86rem;font-weight:600}.ztk-live{margin:6px 4px 0;color:#7b7f93;font-size:.8rem}'
   + '.ztk-me{width:84px;display:flex;flex-direction:column;align-items:center;pointer-events:none}.ztk-sq{width:80px;height:68px;border-radius:14px;background:#1b1bff;box-shadow:0 4px 16px rgba(0,0,40,.35);border:3px solid #fff;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;font-weight:700;line-height:1}'
   + '.ztk-sq b{font-size:1.5rem}.ztk-sq small{font-size:.72rem;font-weight:600;opacity:.9}.ztk-stem{width:3px;height:26px;background:#111}'
   + '.ztk-spin{width:34px;height:34px;animation:ztkr 1s linear infinite}@keyframes ztkr{to{transform:rotate(360deg)}}'
   + '.ztk-car{width:44px;height:44px;transition:transform .6s linear;filter:drop-shadow(0 3px 4px rgba(0,0,0,.45))}'
   + '.ztk-tg{width:38px;height:38px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#161a2c;border:3px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,.4)}.ztk-tg span{display:block;transform:rotate(45deg);text-align:center;line-height:32px;font-size:1rem}';
  s.textContent += 'html.ztk-open .zxm-rib,html.ztk-open .zxm-glow,html.ztk-open .zxm-btn,html.ztk-open .zxm-cv,html.ztk-open .zxm-chip,html.ztk-open .zp-bell{display:none!important}';
  document.head.appendChild(s);
}
var SPIN = '<svg class="ztk-spin" viewBox="0 0 40 40" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"><path d="M8 20a12 12 0 0 1 12-12"/><path d="M32 20a12 12 0 0 1-12 12" opacity=".9"/></svg>';
var CARSVG = '<svg class="ztk-car" id="ztk-carsvg" viewBox="0 0 44 44"><rect x="12" y="4" width="20" height="36" rx="9" fill="#fff" stroke="#c9ccd8" stroke-width="1"/><rect x="15" y="11" width="14" height="8" rx="3" fill="#252a42"/><rect x="15" y="27" width="14" height="6" rx="3" fill="#3a4060"/><circle cx="12" cy="13" r="2" fill="#252a42"/><circle cx="32" cy="13" r="2" fill="#252a42"/></svg>';
function ui(){
  if(pill) return;
  css();
  pill = document.createElement('button'); pill.type = 'button'; pill.className = 'ztk-pill' + (HOME ? ' top' : ''); pill.hidden = true; pill.setAttribute('aria-label', 'Swiv kòmand la an dirèk');
  pill.innerHTML = '<i></i><span id="ztk-pt">Kòmand</span>';
  pill.addEventListener('click', function(){ openView(); });
  document.body.appendChild(pill);
  fs = document.createElement('div'); fs.className = 'ztk-fs'; fs.setAttribute('role', 'dialog'); fs.setAttribute('aria-modal', 'true'); fs.setAttribute('aria-label', 'Swivi kòmand lan an dirèk');
  fs.innerHTML = '<div id="ztk-map"></div>'
    + '<div class="ztk-top"><button type="button" class="ztk-bk" id="ztk-x" aria-label="Fèmen">✕</button><div class="ztk-ad"><small id="ztk-a1">Kote ou ye ›</small><b id="ztk-a2">Ap chèche pozisyon ou…</b></div></div>'
    + '<div class="ztk-sh2"><button type="button" class="ztk-loc" id="ztk-loc" aria-label="Santre sou mwen"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#161a2c" stroke-width="2" stroke-linejoin="round"><path d="M3 11l18-8-8 18-2-8z"/></svg></button><div class="ztk-gr"></div>'
    + '<div class="ztk-stbar" id="ztk-bar"></div><div id="ztk-rows"></div><div id="ztk-notes"></div></div>';
  document.body.appendChild(fs);
  fs.querySelector('#ztk-x').addEventListener('click', closeView);
  fs.querySelector('#ztk-loc').addEventListener('click', function(){ recenter(true); });
  document.addEventListener('keydown', function(e){ if(e.key === 'Escape' && isOpen) closeView(); });
}
function loadMapLib(){
  return new Promise(function(ok, ko){
    if(window.maplibregl) return ok();
    var c = document.createElement('link'); c.rel = 'stylesheet'; c.href = MAPCSS; document.head.appendChild(c);
    var s = document.createElement('script'); s.src = MAPJS; s.onload = ok; s.onerror = ko; document.head.appendChild(s);
  });
}
function startGeo(){
  if(wid != null || !navigator.geolocation) return;
  try{ wid = navigator.geolocation.watchPosition(function(p){ ME = { lat: p.coords.latitude, lng: p.coords.longitude }; if(isOpen){ drawMe(); if(!M || !M.fitted) recenter(false); addrFor(); } }, function(){}, { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 }); }catch(e){}
}
function stopGeo(){ if(wid != null && navigator.geolocation){ try{ navigator.geolocation.clearWatch(wid); }catch(e){} wid = null; } }
function myPos(){ return ME || (JOB && JOB.dest) || null; }
function openView(id){
  ui(); if(id){ var f = JOBS.filter(function(j){ return j.id === id; })[0]; if(f) JOB = f; }
  if(!JOB && JOBS.length) JOB = JOBS[0];
  if(!JOB) return;
  isOpen = true; fs.classList.add('on'); document.documentElement.classList.add('ztk-open'); document.documentElement.style.overflow = 'hidden'; startGeo();
  if(!M){
    M = { map: null, ready: false, mk: {}, fitted: false };
    loadMapLib().then(function(){
      var dark = document.documentElement.getAttribute('data-theme') === 'dark';
      var c = myPos() || { lat: 19.45, lng: -72.69 };
      M.map = new maplibregl.Map({ container: 'ztk-map', style: 'https://tiles.openfreemap.org/styles/' + (dark ? 'dark' : 'bright'), center: [c.lng, c.lat], zoom: 15.2, attributionControl: { compact: true }, pixelRatio: Math.min(window.devicePixelRatio || 1, 2) });
      M.map.on('load', function(){
        M.map.addSource('rt', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        M.map.addLayer({ id: 'rt-c', type: 'line', source: 'rt', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#0d0d2b', 'line-width': 9, 'line-opacity': .9 } });
        M.map.addLayer({ id: 'rt-l', type: 'line', source: 'rt', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#4d6bff', 'line-width': 5 } });
        M.ready = true; draw();
      });
    }).catch(function(){ var m = document.getElementById('ztk-map'); if(m) m.innerHTML = '<div style="padding:120px 24px;text-align:center;color:#4a4f66">Kat la pa ka chaje kounye a, men enfòmasyon yo anba a ap kontinye mete ajou.</div>'; });
  } else { try{ M.map && M.map.resize(); }catch(e){} draw(); }
  paintView(); addrFor(); poll(true);
}
function closeView(){ isOpen = false; if(fs) fs.classList.remove('on'); document.documentElement.classList.remove('ztk-open'); document.documentElement.style.overflow = ''; stopGeo(); schedule(); }
function el(cls, html){ var d = document.createElement('div'); d.className = cls; d.innerHTML = html; return d; }
function meEl(){ var d = el('ztk-me', '<div class="ztk-sq" id="ztk-sq">' + SPIN + '</div><i class="ztk-stem"></i>'); return d; }
function setMk(k, pos, make, anchor){
  if(!M || !M.map) return;
  if(!pos){ if(M.mk[k]){ M.mk[k].remove(); delete M.mk[k]; } return; }
  if(!M.mk[k]) M.mk[k] = new maplibregl.Marker({ element: make(), anchor: anchor || 'center' }).setLngLat([pos.lng, pos.lat]).addTo(M.map);
  else M.mk[k].setLngLat([pos.lng, pos.lat]);
}
function drawMe(){ if(!M || !M.ready) return; setMk('me', myPos(), meEl, 'bottom'); paintSq(); }
function paintSq(){
  var sq = document.getElementById('ztk-sq'); if(!sq || !JOB) return;
  var m = etaMin(JOB);
  sq.innerHTML = (JOB.drv && m) ? '<b>' + m + '</b><small>min</small>' : SPIN;
}
function moveCar(pos){
  if(!M.mk.d){ setMk('d', pos, function(){ return el('', CARSVG); }, 'center'); return; }
  var from = M.mk.d.getLngLat(), t0 = performance.now(), dur = 900;
  if(tween) cancelAnimationFrame(tween);
  (function step(t){ var k = Math.min(1, (t - t0) / dur); M.mk.d.setLngLat([from.lng + (pos.lng - from.lng) * k, from.lat + (pos.lat - from.lat) * k]); if(k < 1) tween = requestAnimationFrame(step); })(t0);
}
function recenter(force){
  if(!M || !M.ready || !M.map) return; var j = JOB, me = myPos();
  var pts = [me, j && j.drv, j && j.tgt].filter(Boolean);
  if(force && me && !(j && j.drv)){ M.map.easeTo({ center: [me.lng, me.lat], zoom: 16, duration: 500 }); return; }
  if(!pts.length) return;
  M.fitted = true;
  if(pts.length > 1){ var b = new maplibregl.LngLatBounds([pts[0].lng, pts[0].lat], [pts[0].lng, pts[0].lat]); pts.forEach(function(p){ b.extend([p.lng, p.lat]); }); M.map.fitBounds(b, { padding: { top: 170, bottom: 360, left: 50, right: 50 }, maxZoom: 16.5, duration: 600 }); }
  else M.map.easeTo({ center: [pts[0].lng, pts[0].lat], zoom: 16, duration: 500 });
}
async function route(from, to){
  var key = from.lat.toFixed(3) + ',' + from.lng.toFixed(3) + ':' + to.lat.toFixed(4) + ',' + to.lng.toFixed(4);
  if(rt.data && (key === rt.key || Date.now() - rt.at < 12000)) return rt.data;
  rt.at = Date.now(); rt.key = key;
  var got = null;
  for(var i = 0; i < ROUTERS.length && !got; i++){
    try{ var r = await fetch(ROUTERS[i] + from.lng + ',' + from.lat + ';' + to.lng + ',' + to.lat + '?overview=full&geometries=geojson'); var j = await r.json();
      if(j.code === 'Ok' && j.routes && j.routes[0]) got = { km: j.routes[0].distance / 1000, min: j.routes[0].duration / 60, geo: j.routes[0].geometry }; }catch(e){}
  }
  if(!got){ var km = hav(from.lat, from.lng, to.lat, to.lng) * 1.35; got = { km: km, min: km / 22 * 60, geo: { type: 'LineString', coordinates: [[from.lng, from.lat], [to.lng, to.lat]] } }; }
  rt.data = got; return got;
}
async function draw(){
  if(!JOB || !M || !M.ready || !M.map) return; var j = JOB;
  drawMe();
  if(j.drv){ moveCar(j.drv); var sv = document.getElementById('ztk-carsvg'); if(sv) sv.style.transform = 'rotate(' + Math.round(j.hd || 0) + 'deg)'; } else setMk('d', null);
  var tgtIsMe = j.tgt && myPos() && hav(j.tgt.lat, j.tgt.lng, myPos().lat, myPos().lng) < 0.05;
  setMk('t', (j.tgt && !tgtIsMe) ? j.tgt : null, function(){ return el('ztk-tg', '<span>' + (j.phase === 'shop' ? '🏪' : '📍') + '</span>'); }, 'bottom');
  if(!M.fitted) recenter(false);
  if(j.drv && j.tgt){
    var r = await route(j.drv, j.tgt);
    try{ M.map.getSource('rt').setData({ type: 'Feature', geometry: r.geo }); }catch(e){}
    j.routeMin = r.min; j.routeKm = r.km; paintView(); paintPill();
  } else { try{ M.map.getSource('rt').setData({ type: 'FeatureCollection', features: [] }); }catch(e){} }
}
function etaMin(j){
  if(j.etaSrv != null) return Math.max(1, Math.round(j.etaSrv));
  var m = j.routeMin;
  if(m == null && j.drv && j.tgt) m = hav(j.drv.lat, j.drv.lng, j.tgt.lat, j.tgt.lng) * 1.35 / 22 * 60;
  return m == null ? null : Math.max(1, Math.round(m + MARGIN));
}
function addrFor(){
  if(!fs || !JOB) return; var a2 = document.getElementById('ztk-a2');
  if(JOB.address){ a2.textContent = JOB.address; return; }
  var p = ME; if(!p){ a2.textContent = JOB.destLabel || 'Pozisyon ou'; return; }
  var k = p.lat.toFixed(4) + ',' + p.lng.toFixed(4); if(k === geoKey) return; geoKey = k;
  if(geoCache[k]){ a2.textContent = geoCache[k]; return; }
  try{ fetch('https://photon.komoot.io/reverse?lon=' + p.lng + '&lat=' + p.lat + '&lang=fr').then(function(r){ return r.json(); }).then(function(j){
    var f = j && j.features && j.features[0], q = f && f.properties; if(!q) return;
    var t = [q.name || q.street, q.district || q.suburb, q.city].filter(Boolean).join(', '); if(t){ geoCache[k] = t; a2.textContent = t; }
  }).catch(function(){}); }catch(e){}
}
function statusLabel(s){ return { requested: 'Voye', accepted: 'Aksepte', on_way: 'Sou wout', arrived: 'Rive', picked: 'Ranmase' }[s] || s; }
function paintPill(){
  if(!pill) return;
  if(!JOBS.length){ pill.hidden = true; return; }
  pill.hidden = false; var j = JOB || JOBS[0], m = etaMin(j);
  var more = JOBS.length > 1 ? ' (+' + (JOBS.length - 1) + ')' : '';
  document.getElementById('ztk-pt').textContent = 'Kòmand #' + ref(j.id) + more + ' · ' + j.pillTxt + (m && j.drv ? ' · ≈ ' + m + ' min' : '');
}
function paintView(){
  if(!JOB || !fs) return; var j = JOB, m = etaMin(j);
  document.getElementById('ztk-bar').innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#161a2c" stroke-width="2.2" stroke-linecap="round"><path d="M5 17h14M7 17l1.5-6h7L17 17M9 11V8h6v3"/><circle cx="8" cy="18.5" r="1.5"/><circle cx="16" cy="18.5" r="1.5"/></svg><span>' + esc(j.phaseTxt) + (m && j.drv ? ' · ≈ ' + m + ' min' : '') + '</span><b>›</b>';
  var car = [j.vehicle, j.plate].filter(Boolean).join(' · ');
  var av = j.photo ? ' style="background-image:url(\'' + esc(j.photo) + '\')"' : '';
  var rows = '';
  if(j.driverName || j.drv) rows += '<div class="ztk-rw"><span class="ztk-ic"' + av + '>' + (j.photo ? '' : '🚗') + '</span><div><b>' + esc(j.driverName || 'Chofè a') + '</b><small>' + esc(car || 'Chofè Zetwal') + '</small></div>' + (j.phone ? '<a class="ztk-call" href="tel:' + esc(String(j.phone).replace(/[^\d+]/g, '')) + '">Rele</a>' : '') + '</div>';
  else rows += '<div class="ztk-rw"><span class="ztk-ic">⏳</span><div><b>Ap chèche yon chofè pou ou…</b><small>Ou pral wè l sou kat la dès li aksepte</small></div></div>';
  rows += '<div class="ztk-rw"><span class="ztk-ic">📍</span><div><b>' + esc(j.tgtLabel || 'Destinasyon') + '</b><small>' + esc(j.tgtAddr || '') + '</small></div>' + ((j.routeKm != null || j.kmLeft != null) && j.drv ? '<em>' + (j.kmLeft != null ? j.kmLeft : j.routeKm).toFixed(1) + ' km</em>' : '') + '</div>';
  rows += '<div class="ztk-rw"><span class="ztk-ic">🧾</span><div><b>Kòmand #' + esc(ref(j.id)) + '</b><small>' + esc(j.title) + (j.total != null ? ' · ' + Math.round(j.total).toLocaleString('fr-FR') + ' HTG' : '') + '</small></div><em>' + esc(statusLabel(j.status)) + '</em></div>';
  document.getElementById('ztk-rows').innerHTML = rows;
  var age = j.age, n = document.getElementById('ztk-notes');
  if(!j.drv) n.innerHTML = '';
  else if(age != null && age > 60) n.innerHTML = '<div class="ztk-warn">Dènye pozisyon chofè a gen ' + (age >= 3600 ? Math.round(age / 3600) + ' èdtan' : Math.round(age / 60) + ' min') + '. Li ka gen pwoblèm rezo.</div>';
  else n.innerHTML = '<div class="ztk-live">● An dirèk · mete ajou chak 3 segonn</div>';
  paintSq();
}
/* ── lecture serveur ── */
async function shopPos(pid){
  if(!pid) return null; if(shopCache[pid] !== undefined) return shopCache[pid];
  try{ var r = await client().from('partners').select('lat,lng,name,address').eq('id', pid).maybeSingle(); var d = r && r.data;
    shopCache[pid] = d && num(d.lat) != null && num(d.lng) != null ? { lat: +d.lat, lng: +d.lng, name: d.name, address: d.address } : null; }catch(e){ shopCache[pid] = null; }
  return shopCache[pid];
}
function ageOf(iso){ if(!iso) return null; var s = (Date.now() - new Date(iso).getTime()) / 1000; return s < 0 ? 0 : s; }
function pt(la, ln){ return (num(la) != null && num(ln) != null) ? { lat: +la, lng: +ln } : null; }
async function buildOrder(o){
  var cl = pt(o.lat, o.lng), drv = pt(o.driver_lat, o.driver_lng), lav = o.kind === 'lavri', toShop = o.status === 'accepted' && !lav, searching = !o.driver_uid;
  var tgt = null, phase, pillTxt, tgtLabel, tgtAddr = '', shop = null;
  if(searching){ phase = 'wait'; pillTxt = 'Ap chèche chofè'; tgt = cl; tgtLabel = 'Adrès ou'; tgtAddr = o.address || ''; }
  else if(lav){
    if(o.status === 'accepted'){ tgt = cl; phase = 'pickup'; pillTxt = 'Chofè a ap vin pran rad yo'; tgtLabel = 'Adrès ou'; tgtAddr = o.address || ''; }
    else { tgt = { lat: 19.440369, lng: -72.661991 }; phase = 'lavri'; pillTxt = 'Chofè a ap mennen rad yo Lavri'; tgtLabel = 'Lavri Zetwal'; tgtAddr = 'Pont-Gaudin, Gonayiv'; }
  } else if(toShop){ shop = await shopPos(o.partner_id); tgt = shop; phase = 'shop'; pillTxt = 'Chofè a ap pran kòmand ou'; tgtLabel = o.partner_name || 'Magazen'; tgtAddr = (shop && shop.address) || ''; }
  else { tgt = cl; phase = 'dest'; pillTxt = 'Chofè a ap vini lakay ou'; tgtLabel = 'Adrès livrezon'; tgtAddr = o.address || ''; }
  var phaseTxt = searching ? 'Nap chèche yon chofè pou ou…' : lav ? (o.status === 'accepted' ? 'Chofè a ap vin pran rad ou yo' : 'Chofè a ap mennen rad yo nan Lavri') : (toShop ? 'Chofè a ap al pran kòmand ou' : (o.status === 'arrived' ? 'Chofè a rive' : 'Chofè a ap vin lakay ou'));
  return { t: 'order', id: o.id, status: o.status, drv: drv, tgt: tgt, dest: cl, address: (o.address && o.order_mode !== 'pickup') ? o.address : '', phase: phase, pillTxt: pillTxt, title: o.kind === 'lavri' ? 'Koleksyon Lavri' : 'Kòmand ' + (o.partner_name || ''), phaseTxt: phaseTxt, tgtLabel: tgtLabel, tgtAddr: tgtAddr, total: num(o.total),
    age: ageOf(o.driver_updated_at), driverName: o.driver_name, phone: o.driver_phone, photo: o.driver_photo_url, plate: o.vehicle_plate, vehicle: [o.vehicle_make, o.vehicle_color].filter(Boolean).join(' '), etaSrv: null, kmLeft: null };
}
async function buildRide(r){
  var live = null; try{ var x = await client().rpc('taxi_live', { p_ride: r.id }); live = x && x.data && x.data.ok ? x.data : null; }catch(e){}
  var d = live && live.driver ? { lat: +live.driver.lat, lng: +live.driver.lng } : pt(r.driver_lat, r.driver_lng), searching = !r.driver_uid;
  var pickup = ['requested', 'accepted', 'on_way', 'arrived'].indexOf(r.status) >= 0 || (live && live.phase !== 'trip');
  var from = pt(r.from_lat, r.from_lng), to = pt(r.to_lat, r.to_lng), wait = r.status === 'arrived';
  return { t: 'ride', id: r.id, status: r.status, drv: searching ? null : d, tgt: pickup ? from : to, dest: from, address: r.from_addr || '', phase: pickup ? 'pickup' : 'trip',
    pillTxt: searching ? 'Ap chèche chofè' : wait ? 'Chofè a rive' : (pickup ? 'Chofè a ap vin pran ou' : 'Kous la ap fèt'),
    title: r.ride_mode === 'object' ? 'Livrezon objè' : (r.ride_mode === 'child' ? 'Kous timoun' : 'Kous taksi'),
    phaseTxt: searching ? 'Nap chèche yon chofè pou ou…' : wait ? 'Chofè a rive kote w ye a' : (pickup ? 'Chofè a ap vin pran ou' : 'Nap woule nan destinasyon an'),
    tgtLabel: pickup ? 'Pwen ranmasaj' : 'Destinasyon', tgtAddr: pickup ? (r.from_addr || '') : (r.to_addr || ''), total: num(r.price || r.total),
    age: live && live.driver ? live.driver.age_s : ageOf(r.driver_updated_at), driverName: r.driver_name, phone: r.driver_phone, photo: r.driver_photo_url, plate: r.vehicle_plate, vehicle: [r.vehicle_make, r.vehicle_color].filter(Boolean).join(' '),
    etaSrv: live && live.eta_min != null ? live.eta_min : null, kmLeft: live && live.km_left != null ? +live.km_left : null };
}
async function poll(now){
  if(busy) return; busy = true;
  try{
    var c = client(), fu = window.firebase && firebase.auth && firebase.apps && firebase.apps.length ? firebase.auth().currentUser : null;
    UID = fu ? fu.uid : null;
    if(!c || !UID){ JOBS = []; JOB = null; paintPill(); return; }
    var res = await Promise.all([
      c.from('move_orders').select('*').eq('client_uid', UID).in('status', ACT_ORD).order('created_at', { ascending: false }).limit(5),
      c.from('rides').select('*').eq('client_uid', UID).in('status', ACT_RIDE).order('created_at', { ascending: false }).limit(3)
    ]);
    var ords = ((res[0] && res[0].data) || []).filter(function(o){ return o.order_mode !== 'pickup'; });
    var rides = (res[1] && res[1].data) || [];
    var all = ords.map(function(o){ return { k: 'o', r: o, at: new Date(o.created_at || 0).getTime() }; }).concat(rides.map(function(r){ return { k: 'r', r: r, at: new Date(r.created_at || 0).getTime() }; })).sort(function(a, b){ return b.at - a.at; });
    if(!all.length){ JOBS = []; JOB = null; paintPill(); if(isOpen) closeView(); return; }
    ui();
    var built = await Promise.all(all.map(function(x){ return x.k === 'o' ? buildOrder(x.r) : buildRide(x.r); }));
    var cur = JOB && built.filter(function(b){ return b.id === JOB.id; })[0];
    var prev = JOB; JOBS = built; JOB = cur || built[0];
    if(prev && prev.id === JOB.id){
      JOB.routeMin = prev.routeMin; JOB.routeKm = prev.routeKm; JOB.hd = prev.hd || 0;
      if(JOB.drv && prev.drv && hav(prev.drv.lat, prev.drv.lng, JOB.drv.lat, JOB.drv.lng) > 0.004) JOB.hd = bearing(prev.drv, JOB.drv);
      if(prev.phase !== JOB.phase){ rt = { key: '', at: 0, data: null }; if(M) M.fitted = false; }
    } else { rt = { key: '', at: 0, data: null }; if(M) M.fitted = false; }
    paintPill(); if(isOpen){ paintView(); draw(); addrFor(); }
    if(!autoDone && PATH === 'taxi'){ autoDone = true; setTimeout(function(){ openView(); }, 500); }   /* on entre dans Kòmand avec une commande/course en cours */
    if(window.__ztOpenId){ var want = window.__ztOpenId; if(built.filter(function(b){ return b.id === want; })[0]){ window.__ztOpenId = null; openView(want); } }
  }catch(e){} finally { busy = false; schedule(); }
}
function schedule(){
  clearTimeout(tm);
  tm = setTimeout(function(){ if(document.hidden && !isOpen){ schedule(); return; } poll(); }, isOpen ? EVERY : (JOBS.length ? 5000 : 25000));
}
/* après la fiche d'une commande / course qui vient d'être faite : ouvrir directement la carte */
document.addEventListener('zr-closed', function(e){
  try{
    var ev = e.detail && e.detail.ev, o = ev && ev.order;
    if(!o || !(ev.src === 'order' || ev.src === 'ride')) return;
    if(['requested', 'accepted', 'on_way', 'arrived', 'picked'].indexOf(String(o.status || '').toLowerCase()) < 0) return;
    if(o.order_mode === 'pickup') return;
    window.__ztOpenId = o.id; poll(true); setTimeout(function(){ poll(true); }, 1500); setTimeout(function(){ poll(true); }, 4000);
  }catch(x){}
});
function boot(){
  var w = 0, iv = setInterval(function(){ w++;
    try{ if(window.firebase && firebase.apps && firebase.apps.length){ clearInterval(iv); firebase.auth().onAuthStateChanged(function(){ poll(); }); poll(); } }catch(e){}
    if(w > 80) clearInterval(iv);
  }, 250);
  document.addEventListener('visibilitychange', function(){ if(!document.hidden) poll(); });
}
if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
window.ZTrack = { poll: poll, open: function(id){ if(id) window.__ztOpenId = id; poll(true); openView(id); }, job: function(){ return JOB; } };
})();

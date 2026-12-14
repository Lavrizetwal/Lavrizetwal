/* ZETWAL — suivi en direct du chauffeur, partout sur le site.
   Dès qu'une commande (manje, pake, Shop, collecte Lavri…) ou une course a un chauffeur, une pastille
   « Chofè a ap vini » apparaît sur toutes les pages ; elle ouvre une carte avec sa position en direct,
   le temps d'arrivée, son nom, son véhicule et un bouton pour l'appeler. Tout vient du serveur (RLS). */
(function(){
'use strict';
if(window.__ztrack) return; window.__ztrack = 1;
var PATH = (location.pathname.split('/').pop() || '').replace(/\.html$/i, '').toLowerCase();
if(/^(admin|taxi|ludo|duel|gomoku|sudoku|course|regarder)$/.test(PATH)) return;   /* taxi.html a déjà sa carte ; jeux en plein écran : pas de pastille */
var SB_URL = 'https://mzwibzvdcwapqrtbhxox.supabase.co', SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im16d2lienZkY3dhcHFydGJoeG94Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYxNzcxNTIsImV4cCI6MjA5MTc1MzE1Mn0.utazGnMswFOiArB66kfok7n2ds1Zr2wyVBRYVOFRT6c';
var ACTIVE = ['accepted', 'on_way', 'arrived', 'picked'];
var MAPJS = 'https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.0/dist/maplibre-gl.js', MAPCSS = 'https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.0/dist/maplibre-gl.css';
var ROUTERS = ['https://routing.openstreetmap.de/routed-car/route/v1/driving/', 'https://router.project-osrm.org/route/v1/driving/'];
var MARGIN = 2;   /* même marge cachée que « taxi_live » côté client */
var OWN = null, UID = null, JOB = null, pill = null, sheet = null, M = null, tm = 0, busy = false, shopCache = {}, rt = { key: '', at: 0, data: null }, open = false;

function client(){
  if(OWN) return OWN;
  try{ if(window.supabase && supabase.createClient) OWN = supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }); }catch(e){}
  return OWN;
}
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function hav(a, b, c, d){ var R = 6371, r = Math.PI / 180, x = (c - a) * r, y = (d - b) * r, h = Math.sin(x / 2) * Math.sin(x / 2) + Math.cos(a * r) * Math.cos(c * r) * Math.sin(y / 2) * Math.sin(y / 2); return 2 * R * Math.asin(Math.sqrt(h)); }
function num(v){ return v == null || v === '' || isNaN(+v) ? null : +v; }
function css(){
  if(document.getElementById('zt-trk-css')) return;
  var s = document.createElement('style'); s.id = 'zt-trk-css';
  s.textContent = '.ztk-pill{position:fixed;left:max(12px,env(safe-area-inset-left));bottom:calc(14px + env(safe-area-inset-bottom));z-index:2147482000;display:flex;align-items:center;gap:9px;max-width:calc(100vw - 96px);padding:11px 16px;border-radius:99px;border:1px solid #D4AF37;background:#14234F;color:#fff;font:600 .86rem/1.2 system-ui,-apple-system,sans-serif;box-shadow:0 8px 26px rgba(0,0,0,.4);cursor:pointer}'
   + '.ztk-pill[hidden]{display:none}.ztk-pill i{width:9px;height:9px;border-radius:50%;background:#46d68a;flex:none;animation:ztkp 1.6s infinite}@keyframes ztkp{0%{box-shadow:0 0 0 0 rgba(70,214,138,.7)}100%{box-shadow:0 0 0 10px rgba(70,214,138,0)}}'
   + '.ztk-sh{position:fixed;inset:0;z-index:2147482100;display:none;background:rgba(5,8,20,.55)}.ztk-sh.on{display:block}'
   + '.ztk-bx{position:absolute;left:0;right:0;bottom:0;max-width:560px;margin:0 auto;height:min(82vh,640px);display:flex;flex-direction:column;background:#fff;color:#14234F;border-radius:22px 22px 0 0;padding:16px 16px calc(14px + env(safe-area-inset-bottom));box-shadow:0 -10px 40px rgba(0,0,0,.4);font:500 .92rem/1.45 system-ui,-apple-system,sans-serif}'
   + '.ztk-hd{display:flex;align-items:center;gap:10px;margin-bottom:8px}.ztk-hd b{flex:1;font-size:1.02rem}.ztk-x{border:0;background:#eef0f6;width:36px;height:36px;border-radius:50%;font-size:1.1rem;cursor:pointer;color:#14234F}'
   + '.ztk-dr{display:flex;align-items:center;gap:10px;padding:8px 0}.ztk-av{width:46px;height:46px;border-radius:50%;background:#14234F center/cover;color:#D4AF37;display:flex;align-items:center;justify-content:center;font-size:1.3rem;flex:none}'
   + '.ztk-dr div{flex:1;min-width:0}.ztk-dr small{display:block;color:#5b6486}.ztk-call{flex:none;padding:10px 14px;border-radius:99px;background:#D4AF37;color:#1c1400;font-weight:700;text-decoration:none}'
   + '.ztk-eta{font-weight:700;font-size:1.05rem;margin:2px 0}.ztk-st{color:#5b6486;font-size:.8rem;margin:2px 0 8px}.ztk-st.warn{color:#b3261e;font-weight:600}'
   + '.ztk-map{flex:1;min-height:220px;border-radius:14px;overflow:hidden;background:#e9e4d8;border:1px solid #d9dcea}'
   + '.ztk-car{font-size:26px;filter:drop-shadow(0 2px 3px rgba(0,0,0,.5))}.ztk-pin{font-size:26px;filter:drop-shadow(0 2px 3px rgba(0,0,0,.4))}';
  document.head.appendChild(s);
}
function ui(){
  if(pill) return;
  css();
  pill = document.createElement('button'); pill.type = 'button'; pill.className = 'ztk-pill'; pill.hidden = true; pill.setAttribute('aria-label', 'Swiv chofè a sou kat');
  pill.innerHTML = '<i></i><span id="ztk-pt">Chofè a ap vini</span>';
  pill.addEventListener('click', openSheet);
  document.body.appendChild(pill);
  sheet = document.createElement('div'); sheet.className = 'ztk-sh'; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-label', 'Swivi chofè a an dirèk');
  sheet.innerHTML = '<div class="ztk-bx"><div class="ztk-hd"><b id="ztk-t">Chofè a an dirèk</b><button type="button" class="ztk-x" id="ztk-x" aria-label="Fèmen">✕</button></div>'
    + '<div class="ztk-dr" id="ztk-dr"></div><div class="ztk-eta" id="ztk-eta"></div><div class="ztk-st" id="ztk-st"></div><div class="ztk-map" id="ztk-map"></div></div>';
  document.body.appendChild(sheet);
  sheet.addEventListener('click', function(e){ if(e.target === sheet) closeSheet(); });
  sheet.querySelector('#ztk-x').addEventListener('click', closeSheet);
  document.addEventListener('keydown', function(e){ if(e.key === 'Escape' && open) closeSheet(); });
}
function loadMapLib(){
  return new Promise(function(ok, ko){
    if(window.maplibregl) return ok();
    var c = document.createElement('link'); c.rel = 'stylesheet'; c.href = MAPCSS; document.head.appendChild(c);
    var s = document.createElement('script'); s.src = MAPJS; s.onload = ok; s.onerror = ko; document.head.appendChild(s);
  });
}
function openSheet(){
  ui(); open = true; sheet.classList.add('on'); document.documentElement.style.overflow = 'hidden';
  if(!M){
    M = { map: null, ready: false, mk: {}, fit: '' };
    loadMapLib().then(function(){
      var dark = document.documentElement.getAttribute('data-theme') === 'dark';
      M.map = new maplibregl.Map({ container: 'ztk-map', style: 'https://tiles.openfreemap.org/styles/' + (dark ? 'dark' : 'positron'), center: [-72.69, 19.45], zoom: 13, attributionControl: { compact: true }, cooperativeGestures: true });
      M.map.on('load', function(){
        M.map.addSource('rt', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        M.map.addLayer({ id: 'rt-c', type: 'line', source: 'rt', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#14234F', 'line-width': 8, 'line-opacity': .85 } });
        M.map.addLayer({ id: 'rt-l', type: 'line', source: 'rt', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#D4AF37', 'line-width': 4 } });
        M.ready = true; draw();
      });
    }).catch(function(){ var m = document.getElementById('ztk-map'); if(m) m.textContent = 'Kat la pa ka chaje, men chofè a toujou ap vini. Gade tan an anlè a.'; });
  } else { try{ M.map && M.map.resize(); }catch(e){} draw(); }
  paintSheet(); poll();
}
function closeSheet(){ open = false; if(sheet) sheet.classList.remove('on'); document.documentElement.style.overflow = ''; schedule(); }
function pin(k, pos, emoji, cls){
  if(!M || !M.map) return;
  if(!pos){ if(M.mk[k]){ M.mk[k].remove(); delete M.mk[k]; } return; }
  if(!M.mk[k]){ var d = document.createElement('div'); d.className = cls; d.textContent = emoji; M.mk[k] = new maplibregl.Marker({ element: d }).setLngLat([pos.lng, pos.lat]).addTo(M.map); }
  else M.mk[k].setLngLat([pos.lng, pos.lat]);
}
async function route(from, to){
  var key = from.lat.toFixed(3) + ',' + from.lng.toFixed(3) + ':' + to.lat.toFixed(4) + ',' + to.lng.toFixed(4);
  if(key === rt.key && rt.data) return rt.data;
  if(Date.now() - rt.at < 15000 && rt.data) return rt.data;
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
  if(!JOB || !M || !M.ready || !M.map) return;
  var j = JOB;
  pin('d', j.drv, '🚗', 'ztk-car'); pin('t', j.tgt, '📍', 'ztk-pin');
  var pts = [j.drv, j.tgt].filter(Boolean);
  var fk = (j.tgt ? 't' : 'n') + (j.drv ? 'd' : 'n') + j.phase;
  if(M.fit !== fk && pts.length){
    M.fit = fk;
    if(pts.length > 1){ var b = new maplibregl.LngLatBounds([pts[0].lng, pts[0].lat], [pts[0].lng, pts[0].lat]); pts.forEach(function(p){ b.extend([p.lng, p.lat]); }); M.map.fitBounds(b, { padding: 60, maxZoom: 16, duration: 500 }); }
    else M.map.easeTo({ center: [pts[0].lng, pts[0].lat], zoom: 15, duration: 500 });
  }
  if(j.drv && j.tgt){
    var r = await route(j.drv, j.tgt);
    try{ M.map.getSource('rt').setData({ type: 'Feature', geometry: r.geo }); }catch(e){}
    j.routeMin = r.min; j.routeKm = r.km; paintSheet();
  } else { try{ M.map.getSource('rt').setData({ type: 'FeatureCollection', features: [] }); }catch(e){} }
}
function etaMin(j){
  if(j.etaSrv != null) return Math.max(1, Math.round(j.etaSrv));
  var m = j.routeMin;
  if(m == null && j.drv && j.tgt) m = hav(j.drv.lat, j.drv.lng, j.tgt.lat, j.tgt.lng) * 1.35 / 22 * 60;
  return m == null ? null : Math.max(1, Math.round(m + MARGIN));
}
function paintPill(){
  if(!pill) return;
  if(!JOB){ pill.hidden = true; return; }
  pill.hidden = false;
  var m = etaMin(JOB);
  document.getElementById('ztk-pt').textContent = JOB.pillTxt + (m ? ' · ≈ ' + m + ' min' : '');
}
function paintSheet(){
  if(!JOB || !sheet) return; var j = JOB;
  document.getElementById('ztk-t').textContent = j.title;
  var av = j.photo ? 'style="background-image:url(\'' + esc(j.photo) + '\')"' : '';
  var car = [j.vehicle, j.plate].filter(Boolean).join(' · ');
  document.getElementById('ztk-dr').innerHTML = '<div class="ztk-av" ' + av + '>' + (j.photo ? '' : '🚗') + '</div><div><b>' + esc(j.driverName || 'Chofè a') + '</b><small>' + esc(car || 'Chofè Zetwal') + '</small></div>'
    + (j.phone ? '<a class="ztk-call" href="tel:' + esc(String(j.phone).replace(/[^\d+]/g, '')) + '">Rele l</a>' : '');
  var m = etaMin(j);
  document.getElementById('ztk-eta').textContent = j.phaseTxt + (m ? ' — ≈ ' + m + ' min' + (j.kmLeft != null ? ' · ' + j.kmLeft.toFixed(1) + ' km' : (j.routeKm != null ? ' · ' + j.routeKm.toFixed(1) + ' km' : '')) : '');
  var st = document.getElementById('ztk-st'), age = j.age;
  if(!j.drv){ st.className = 'ztk-st warn'; st.textContent = 'Chofè a poko voye pozisyon l. Li pral parèt sou kat la dès li ouvri telefòn li.'; }
  else if(age != null && age > 120){ st.className = 'ztk-st warn'; st.textContent = 'Dènye pozisyon chofè a gen ' + (age >= 3600 ? Math.round(age / 3600) + ' èdtan' : Math.round(age / 60) + ' min') + '. Li ka gen pwoblèm rezo.'; }
  else { st.className = 'ztk-st'; st.textContent = 'Pozisyon an dirèk' + (age != null ? ' · mete ajou ' + (age < 10 ? 'kounye a' : 'depi ' + Math.round(age) + ' s') : '') + '.'; }
}
/* ── lecture serveur ── */
async function shopPos(pid){
  if(!pid) return null; if(shopCache[pid] !== undefined) return shopCache[pid];
  try{ var r = await client().from('partners').select('lat,lng,name').eq('id', pid).maybeSingle(); var d = r && r.data;
    shopCache[pid] = d && num(d.lat) != null && num(d.lng) != null ? { lat: +d.lat, lng: +d.lng, name: d.name } : null; }catch(e){ shopCache[pid] = null; }
  return shopCache[pid];
}
function ageOf(iso){ if(!iso) return null; var s = (Date.now() - new Date(iso).getTime()) / 1000; return s < 0 ? 0 : s; }
async function buildOrder(o){
  var cl = (num(o.lat) != null && num(o.lng) != null) ? { lat: +o.lat, lng: +o.lng } : null;
  var drv = (num(o.driver_lat) != null && num(o.driver_lng) != null) ? { lat: +o.driver_lat, lng: +o.driver_lng } : null;
  var lav = o.kind === 'lavri', toShop = o.status === 'accepted', tgt = null, phase, pillTxt, title;
  if(lav){
    if(toShop){ tgt = cl; phase = 'pickup'; pillTxt = 'Chofè a ap vin pran rad yo'; title = 'Koleksyon Lavri'; }
    else { tgt = null; phase = 'lavri'; pillTxt = 'Chofè a ap mennen rad yo Lavri'; title = 'Koleksyon Lavri'; }
  } else if(toShop){ tgt = await shopPos(o.partner_id); phase = 'shop'; pillTxt = 'Chofè a ap pran kòmand ou'; title = 'Kòmand ' + (o.partner_name || ''); }
  else { tgt = cl; phase = 'dest'; pillTxt = 'Chofè a ap vini lakay ou'; title = 'Kòmand ' + (o.partner_name || ''); }
  var phaseTxt = lav ? (toShop ? 'Chofè a ap vin pran rad ou yo' : 'Chofè a ap mennen rad yo nan Lavri') : (toShop ? 'Chofè a ap al pran kòmand ou' : (o.status === 'arrived' ? 'Chofè a rive' : 'Chofè a ap vin lakay ou'));
  return { t: 'order', id: o.id, drv: drv, tgt: tgt, phase: phase, pillTxt: pillTxt, title: title, phaseTxt: phaseTxt, age: ageOf(o.driver_updated_at),
    driverName: o.driver_name, phone: o.driver_phone, photo: o.driver_photo_url, plate: o.vehicle_plate, vehicle: [o.vehicle_make, o.vehicle_color].filter(Boolean).join(' '), etaSrv: null, kmLeft: null };
}
async function buildRide(r){
  var live = null; try{ var x = await client().rpc('taxi_live', { p_ride: r.id }); live = x && x.data && x.data.ok ? x.data : null; }catch(e){}
  var d = live && live.driver ? { lat: +live.driver.lat, lng: +live.driver.lng } : ((num(r.driver_lat) != null) ? { lat: +r.driver_lat, lng: +r.driver_lng } : null);
  var pickup = !live || live.phase === 'pickup' || live.phase === 'wait' || ['accepted', 'on_way', 'arrived'].indexOf(r.status) >= 0;
  var tgt = pickup ? (num(r.from_lat) != null ? { lat: +r.from_lat, lng: +r.from_lng } : null) : (num(r.to_lat) != null ? { lat: +r.to_lat, lng: +r.to_lng } : null);
  var wait = r.status === 'arrived';
  return { t: 'ride', id: r.id, drv: d, tgt: tgt, phase: pickup ? 'pickup' : 'trip', pillTxt: wait ? 'Chofè a rive' : (pickup ? 'Chofè a ap vin pran ou' : 'Kous la ap fèt'), title: r.ride_mode === 'object' ? 'Livrezon objè' : (r.ride_mode === 'child' ? 'Kous timoun' : 'Kous taksi'),
    phaseTxt: wait ? 'Chofè a rive kote w ye a' : (pickup ? 'Chofè a ap vin pran ou' : 'Nap woule nan destinasyon an'), age: live && live.driver ? live.driver.age_s : ageOf(r.driver_updated_at),
    driverName: r.driver_name, phone: r.driver_phone, photo: r.driver_photo_url, plate: r.vehicle_plate, vehicle: [r.vehicle_make, r.vehicle_color].filter(Boolean).join(' '),
    etaSrv: live && live.eta_min != null ? live.eta_min : null, kmLeft: live && live.km_left != null ? +live.km_left : null };
}
async function poll(){
  if(busy) return; busy = true;
  try{
    var c = client(), fu = window.firebase && firebase.auth && firebase.apps && firebase.apps.length ? firebase.auth().currentUser : null;
    UID = fu ? fu.uid : null;
    if(!c || !UID){ JOB = null; paintPill(); return; }
    var res = await Promise.all([
      c.from('move_orders').select('*').eq('client_uid', UID).in('status', ACTIVE).not('driver_uid', 'is', null).order('updated_at', { ascending: false }).limit(5),
      c.from('rides').select('*').eq('client_uid', UID).in('status', ACTIVE).not('driver_uid', 'is', null).order('updated_at', { ascending: false }).limit(3)
    ]);
    var ords = ((res[0] && res[0].data) || []).filter(function(o){ return o.order_mode !== 'pickup'; });
    var rides = (res[1] && res[1].data) || [];
    var all = ords.map(function(o){ return { k: 'o', r: o, at: new Date(o.updated_at || o.created_at || 0).getTime() }; }).concat(rides.map(function(r){ return { k: 'r', r: r, at: new Date(r.updated_at || r.created_at || 0).getTime() }; })).sort(function(a, b){ return b.at - a.at; });
    if(!all.length){ JOB = null; paintPill(); if(open){ closeSheet(); } return; }
    ui();
    var pick = all[0], keep = JOB && all.filter(function(x){ return x.r.id === JOB.id; })[0];
    if(keep) pick = keep;
    var prev = JOB; JOB = pick.k === 'o' ? await buildOrder(pick.r) : await buildRide(pick.r);
    if(prev && prev.id === JOB.id){ JOB.routeMin = prev.routeMin; JOB.routeKm = prev.routeKm; } else { rt = { key: '', at: 0, data: null }; if(M) M.fit = ''; }
    paintPill(); if(open){ paintSheet(); draw(); }
  }catch(e){} finally { busy = false; schedule(); }
}
function schedule(){
  clearTimeout(tm);
  tm = setTimeout(function(){ if(document.hidden){ schedule(); return; } poll(); }, (open ? 4000 : (JOB ? 8000 : 25000)));
}
function boot(){
  var w = 0, iv = setInterval(function(){ w++;
    try{ if(window.firebase && firebase.apps && firebase.apps.length){ clearInterval(iv); firebase.auth().onAuthStateChanged(function(){ poll(); }); poll(); } }catch(e){}
    if(w > 80) clearInterval(iv);
  }, 250);
  document.addEventListener('visibilitychange', function(){ if(!document.hidden) poll(); });
}
if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
window.ZTrack = { poll: poll, open: openSheet, job: function(){ return JOB; } };
})();

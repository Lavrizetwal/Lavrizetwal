/* ZETWAL — « Rabè mwen yo » sur la page Lavri : codes de remise actifs (24 h), compte à rebours
   et numéro d'activation à 12 chiffres à donner à l'administrateur. Tout vient du serveur. */
(function(){
'use strict';
if(window.__zcoupon) return; window.__zcoupon = 1;
var SB_URL = 'https://mzwibzvdcwapqrtbhxox.supabase.co', SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im16d2lienZkY3dhcHFydGJoeG94Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYxNzcxNTIsImV4cCI6MjA5MTc1MzE1Mn0.utazGnMswFOiArB66kfok7n2ds1Zr2wyVBRYVOFRT6c';
var OWN = null, host = null, timer = null, tick = null, MINE = null, ACT = null, ENDS = [];
function client(){
  if(OWN) return OWN;
  try{ if(window.supabase && supabase.createClient) OWN = supabase.createClient(SB_URL, SB_KEY, { auth:{ persistSession:false, autoRefreshToken:false, detectSessionInUrl:false } }); }catch(e){}
  return OWN;
}
function el(t, c, x){ var e = document.createElement(t); if(c) e.className = c; if(x != null) e.textContent = x; return e; }
function css(){
  if(document.getElementById('zcp-css')) return;
  var s = document.createElement('style'); s.id = 'zcp-css';
  s.textContent = '.zcp{max-width:1100px;margin:0 auto;padding:26px 20px}.zcp-b{border:1px solid rgba(212,175,55,.45);border-radius:18px;padding:20px;background:rgba(10,16,40,.78);color:#f4f1e8}'
   + '.zcp h2{margin:0 0 6px;font:600 1.7rem/1.1 "Cormorant Garamond",Georgia,serif;color:#fff}.zcp p{margin:6px 0;font-size:.9rem;color:#cdd3e8}'
   + '.zcp-c{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;padding:12px 0;border-top:1px solid rgba(255,255,255,.1)}'
   + '.zcp-code{font:700 1.4rem ui-monospace,Menlo,monospace;letter-spacing:.16em;color:#fff}.zcp-p{font:700 1.1rem Inter,sans-serif;color:#F0D98A}'
   + '.zcp-n{font:700 clamp(1.4rem,6vw,2.1rem) ui-monospace,Menlo,monospace;letter-spacing:.14em;color:#fff;background:#101a3d;border:2px dashed #D4AF37;border-radius:14px;padding:14px;text-align:center;margin:10px 0}'
   + '.zcp-ok{color:#5fd39a;font-weight:700}.zcp small{color:#9aa4c6}.zcp a{color:#F0D98A}';
  document.head.appendChild(s);
}
function left(iso){
  var ms = new Date(iso) - Date.now(); if(ms <= 0) return null;
  var h = Math.floor(ms / 36e5), m = Math.floor(ms % 36e5 / 6e4);
  return (h ? h + ' h ' : '') + m + ' min';
}
function grp(n){ return String(n || '').replace(/(\d{4})(?=\d)/g, '$1 '); }
function paint(){
  if(!host) return;
  var cs = ((MINE && MINE.coupons) || []).filter(function(c){ return !c.used && new Date(c.valid_until) > new Date(); });
  var act = ACT && (ACT.status === 'pending' || ACT.status === 'approved') ? ACT : null;
  if(!cs.length && !act){ host.hidden = true; return; }
  host.hidden = false; host.textContent = '';
  var b = el('div', 'zcp-b'); host.appendChild(b);
  b.appendChild(el('h2', null, 'Rabè mwen yo'));
  b.appendChild(el('p', null, 'Chak kòd valab 24 èdtan, yon sèl fwa. Rabè wou a ak rabè inifòm yo ajoute youn sou lòt (egzanp : 50 % + 10 % = 60 % si w lave sèlman inifòm).'));
  cs.forEach(function(c){
    var r = el('div', 'zcp-c'), l = el('div');
    l.appendChild(el('div', 'zcp-code', c.code));
    l.appendChild(el('small', null, (c.kind === 'wheel' ? 'Wou a' : 'Inifòm') + ' · rete ' + (left(c.valid_until) || '0 min')));
    r.appendChild(l); r.appendChild(el('div', 'zcp-p', '-' + c.pct + ' %')); b.appendChild(r);
  });
  if(act && act.status === 'pending'){
    b.appendChild(el('p', null, 'Administratè a mande aktivasyon. Di l nimewo sa a pou l ka otorize rabè a :'));
    b.appendChild(el('div', 'zcp-n', grp(act.number)));
    b.appendChild(el('small', null, 'Pa bay nimewo sa a bay pèsonn lòt. Li sèvi pou pèsonn pa itilize kòd ou.'));
  } else if(act && act.status === 'approved'){
    b.appendChild(el('p', 'zcp-ok', 'Rabè a otorize ✓ Administratè a ka aplike l kounye a.'));
  } else {
    b.appendChild(el('p', null, 'Pou peye nan kès la, bay administratè a kòd ou. Li pral ba w yon nimewo aktivasyon 12 chif pou w di l.'));
  }
}
window.ZCoupon = { active:function(){ return ((MINE && MINE.coupons) || []).filter(function(c){ return !c.used && new Date(c.valid_until) > new Date(); }).map(function(c){ return { code:c.code, pct:Number(c.pct)||0, kind:c.kind }; }); } };
async function load(){
  var c = client(); if(!c) return;
  try{
    var m = await c.rpc('wheel_mine'); MINE = m && m.data;
    if(!MINE || !MINE.authed){ MINE = null; ACT = null; paint(); return; }
    var a = await c.rpc('my_activation'); ACT = a && a.data;
  }catch(e){ return; }
  paint();
}
function boot(){
  css();
  var anchor = document.getElementById('machin'); if(!anchor || !anchor.parentNode) return;
  host = el('section', 'zcp'); host.id = 'rabe'; host.hidden = true; anchor.parentNode.insertBefore(host, anchor);
  load(); timer = setInterval(function(){ if(!document.hidden) load(); }, 8000); tick = setInterval(paint, 30000);
  document.addEventListener('visibilitychange', function(){ if(!document.hidden) load(); });
  var w = 0, iv = setInterval(function(){ w++; try{ if(window.firebase && firebase.apps && firebase.apps.length){ firebase.auth().onAuthStateChanged(function(){ load(); }); clearInterval(iv); } }catch(e){} if(w > 60) clearInterval(iv); }, 250);
}
if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();

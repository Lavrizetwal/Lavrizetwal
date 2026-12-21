/* Zetwal — fenêtre d'ouverture de la laverie (affiche) : s'affiche à l'arrivée sur l'accueil, 1 fois par jour et par appareil,
   jusqu'au 10 janvier 2027. Boutons : « Fè yon lesiv » (lavri.html), « Pwofite pwomosyon an » (promo.html), fermer. */
(function () {
  'use strict';
  if (window.__zopen) return; window.__zopen = 1;
  var END = new Date(2027, 0, 10, 23, 59, 59).getTime(), LS = 'zt_open_v1';
  if (Date.now() > END) return;
  var p = location.pathname.replace(/\/+$/, '');
  if (!(p === '' || /(^|\/)index(\.html)?$/.test(p))) return;
  if (location.hash && location.hash.length > 1) return;
  function today() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  try { if (localStorage.getItem(LS) === today()) return; } catch (e) {}
  function busy() {
    if (document.hidden) return true;
    var m = document.querySelectorAll('[role="dialog"],.modal.open,.modal.show,#zl-md,.overlay.open');
    for (var i = 0; i < m.length; i++) { var r = m[i].getBoundingClientRect(), c = getComputedStyle(m[i]); if (r.width > 200 && r.height > 200 && c.display !== 'none' && c.visibility !== 'hidden' && c.opacity !== '0' && m[i].getAttribute('aria-hidden') !== 'true' && !m[i].hidden) return true; }
    return false;
  }
  function show() {
    if (document.getElementById('zopen')) return;
    try { localStorage.setItem(LS, today()); } catch (e) {}
    var st = document.createElement('style');
    st.textContent = '#zopen{position:fixed;inset:0;z-index:2147483647;background:rgba(3,8,28,.82);display:flex;align-items:center;justify-content:center;padding:max(10px,env(safe-area-inset-top)) 12px max(10px,env(safe-area-inset-bottom));animation:zo-in .25s ease}' +
      '@keyframes zo-in{from{opacity:0}to{opacity:1}}@media (prefers-reduced-motion:reduce){#zopen{animation:none}}' +
      '#zopen .zo-c{position:relative;width:min(440px,100%);max-height:100%;display:flex;flex-direction:column;background:#06102e;border:1px solid #D4AF37;border-radius:16px;overflow:hidden;box-shadow:0 18px 60px rgba(0,0,0,.6)}' +
      '#zopen img{display:block;width:100%;height:auto;max-height:calc(100vh - 170px);max-height:calc(100dvh - 170px);object-fit:contain;background:#06102e}' +
      '#zopen .zo-x{position:absolute;top:8px;right:8px;width:40px;height:40px;border-radius:50%;border:1px solid #D4AF37;background:rgba(6,16,46,.85);color:#FFF1B8;font-size:24px;line-height:1;cursor:pointer;display:flex;align-items:center;justify-content:center}' +
      '#zopen .zo-b{display:flex;flex-direction:column;gap:8px;padding:10px 12px 12px;background:#06102e}' +
      '#zopen .zo-b a,#zopen .zo-b button{display:block;text-align:center;text-decoration:none;font:700 16px/1.2 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;padding:13px 10px;border-radius:12px;cursor:pointer;min-height:48px}' +
      '#zopen .zo-1{background:linear-gradient(180deg,#FFF1B8,#D4AF37);color:#06102e;border:0}' +
      '#zopen .zo-2{background:transparent;color:#FFF1B8;border:1.5px solid #D4AF37}' +
      '#zopen .zo-3{background:none;border:0;color:#b9c3e6;font:600 14px system-ui,sans-serif;padding:6px;min-height:0}' +
      '#zopen :focus-visible{outline:3px solid #fff;outline-offset:2px}';
    document.head.appendChild(st);
    var o = document.createElement('div'); o.id = 'zopen'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', 'Gran ouvèti Lavri Zetwal');
    o.innerHTML = '<div class="zo-c"><button class="zo-x" type="button" aria-label="Fèmen">×</button>' +
      '<img src="affiche-ouverture.webp" alt="Gran ouvèti Lavri Zetwal, 25 Desanm 2026. Rabè 3 % rive 50 % ak woulèt la." width="1032" height="1460">' +
      '<div class="zo-b"><a class="zo-1" href="lavri.html">Fè yon lesiv</a><a class="zo-2" href="promo.html#laverie">Pwofite pwomosyon an</a><button class="zo-3" type="button">Fèmen</button></div></div>';
    document.body.appendChild(o);
    var prev = document.activeElement;
    function close() { document.removeEventListener('keydown', key); if (o.parentNode) o.parentNode.removeChild(o); st.remove(); try { prev && prev.focus && prev.focus(); } catch (e) {} }
    function key(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', key);
    o.addEventListener('click', function (e) { if (e.target === o) close(); });
    o.querySelector('.zo-x').addEventListener('click', close);
    o.querySelector('.zo-3').addEventListener('click', close);
    o.querySelector('.zo-x').focus();
  }
  var tries = 0;
  function go() { if (busy() && tries++ < 10) return setTimeout(go, 1500); if (!busy()) show(); }
  if (document.readyState === 'complete') setTimeout(go, 1200); else window.addEventListener('load', function () { setTimeout(go, 1200); });
})();

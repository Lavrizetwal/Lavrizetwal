/* Zetwal — Lavri : choix du parfum du linge (haut de lavri.html). Deux groupes : perles de parfum (dans le tambour, avec le linge)
   et adoucissants (au rinçage). Le choix est gardé sur l'appareil (localStorage zl_sant_v1) et joint à la fiche / à la commande (window.ZSant). */
(function () {
  'use strict';
  if (window.ZSant) return;
  var LS = 'zl_sant_v1';
  var BOOST = [
    { id: 'b-odor', n: 'Unstopables · Odor Defense', t: 'Sant « Daybreak + Clean » : maten klè ak pwòp', pos: '50% 50%', f: ['Sant ki sot sou etikèt la : « Daybreak + Clean » (maten fre, pwòp)', 'Pa gen fwi ni flè sou etikèt la : se yon sant fre, ble, pwòp', 'Pwoteje kont move sant (etikèt la : OdorBLOCKER 24 è)'] },
    { id: 'b-lush', n: 'Unstopables · Lush', t: 'Flè vyolèt, dous ak parfen', pos: '50% 50%', f: ['Etikèt la montre fèy flè vyolèt : sant flè dous ak parfen', 'Frèchè ki dire tout jounen (etikèt la)'] },
    { id: 'b-april', n: 'April Fresh', t: 'Woz : sant klasik Downy', pos: '50% 50%', f: ['Etikèt la montre bèl woz woz : sant woz fre ak dous', 'Etikèt la di : 6X frèchè ki dire pi lontan'] },
    { id: 'b-fresh', n: 'Unstopables · Fresh', t: 'Klè, vivan, lè fre', pos: '50% 50%', f: ['Pa gen fwi ni flè sou etikèt la : se yon sant vèt-ble, fre ak ayerik', 'Frèchè ki dire tout jounen (etikèt la)'] }
  ];
  var SOFT = [
    { id: 's-floral', n: 'Intense · Floral', t: 'Gwo flè woz ak wouj, dous', pos: '50% 50%', f: ['Etikèt la montre gwo flè woz ak wouj (kalite ouyè / pivwan) : sant flè dous ak ranpli', 'Fwote twal la pou lage sant lan'] },
    { id: 's-orange', n: 'Intense · Pèch ak Flè', t: 'Pèch ak flè jòn-òranj', pos: '50% 50%', f: ['Etikèt la montre tranch pèch ak flè òranj, jòn ak woz : sant fwi dous ak flè', 'Fwote twal la pou lage sant lan'] },
    { id: 's-blue', n: 'Intense · Òkide ak Lanmè', t: 'Òkide ak briz lanmè', pos: '50% 50%', f: ['Etikèt la montre òkide vyolèt ak yon solèy kouche sou lanmè : sant flè egzotik ak briz lanmè', 'Fwote twal la pou lage sant lan'] },
    { id: 's-pureza', n: 'Intense · Pureza', t: 'Flè jòn ak zèb vèt', pos: '50% 50%', f: ['Etikèt la montre flè jòn ak zèb vèt (aromat) : sant flè fre, vèt ak pwòp', 'Fwote twal la pou lage sant lan'] }
  ];
  function find(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function load() { try { var o = JSON.parse(localStorage.getItem(LS) || '{}'); return { boost: find(BOOST, o.boost) ? o.boost : null, soft: find(SOFT, o.soft) ? o.soft : null }; } catch (e) { return { boost: null, soft: null }; } }
  var S = load();
  function save() { try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) {} }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var API = window.ZSant = {
    get: function () { return { boost: find(BOOST, S.boost), soft: find(SOFT, S.soft) }; },
    any: function () { return !!(S.boost || S.soft); },
    text: function () {
      var g = API.get(), p = [];
      if (g.boost) p.push('Pèl sant : ' + g.boost.n);
      if (g.soft) p.push('Adousisan : ' + g.soft.n);
      return p.join(' · ');
    },
    lists: { boost: BOOST.map(function (i) { return { id: i.id, n: i.n }; }), soft: SOFT.map(function (i) { return { id: i.id, n: i.n }; }) },
    set: function (kind, id) { S[kind] = (find(kind === 'boost' ? BOOST : SOFT, id) ? id : null); save(); paint(); document.dispatchEvent(new CustomEvent('zsant-change')); },
    pick: function (kind, id) { S[kind] = (S[kind] === id ? null : id); save(); paint(); document.dispatchEvent(new CustomEvent('zsant-change')); }
  };

  function card(kind, it) {
    var on = S[kind] === it.id;
    return '<article class="zs-c' + (on ? ' on' : '') + '" data-k="' + kind + '" data-id="' + it.id + '">' +
      '<div class="zs-ph"><img src="sant/' + it.id + '.webp" alt="' + esc(it.n) + '" loading="lazy" width="600" height="1066" style="object-position:' + it.pos + '"><span class="zs-ck" aria-hidden="true">✓</span></div>' +
      '<div class="zs-b"><h3>' + esc(it.n) + '</h3><p class="zs-t">' + esc(it.t) + '</p><ul>' + it.f.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' +
      '<button type="button" class="zs-pick" aria-pressed="' + on + '">' + (on ? 'Chwazi ✓ · Retire' : 'Chwazi sant sa a') + '</button></div></article>';
  }
  function html() {
    return '<div class="wrap"><div class="zs-head"><div class="eyebrow">Sant lesiv ou</div>' +
      '<h2 class="h2">Ki sant ou prefere nou kite sou lesiv ou a pou ou?</h2>' +
      '<p class="zs-sub">Sant lan fè pati sèvis lesiv ou a : li enkli, ou pa peye anyen anplis. Chwazi yon sant nan chak gwoup, oswa pa chwazi anyen. Chwa ou a swiv fich ou ak kòmand ou.</p></div>' +
      '<div class="zs-grp"><h3 class="zs-gh"><span>1</span> Ki odè ou vle pou rad ou yo ? <em>· pèl sant, nan machin nan</em></h3>' +
      '<p class="zs-gp">Nou mete yo nan tanbou a anvan rad yo. Yo kite yon sant ki rete sou rad la apre lavaj (selon fabrikan an, bon pou tout koulè ak tout twal).</p>' +
      '<div class="zs-grid">' + BOOST.map(function (i) { return card('boost', i); }).join('') + '</div></div>' +
      '<div class="zs-grp"><h3 class="zs-gh"><span>2</span> Ak ki pafen ou ta renmen nou lave rad ou yo ? <em>· adousisan, pou rense a</em></h3>' +
      '<p class="zs-gp">Nou mete l nan rense a pou rad la vin dous epi santi bon. Konsantre, etikèt la di « 24/7 oliendo rico » : fwote twal la pou lage sant lan.</p>' +
      '<div class="zs-grid">' + SOFT.map(function (i) { return card('soft', i); }).join('') + '</div></div>' +
      '<div class="zs-bar" id="zs-bar" role="status" aria-live="polite"></div></div>';
  }
  function bar() {
    var b = document.getElementById('zs-bar'); if (!b) return;
    var t = API.text();
    b.innerHTML = t ? '<span>Sant ou chwazi (enkli) : <b>' + esc(t) + '</b></span><a class="zs-go" href="#kalkile">Kalkile pri mwen</a>' : '<span>Pa gen sant chwazi pou kounye a. Sant lan enkli nan lesiv ou a.</span>';
  }
  function paint() {
    var cs = document.querySelectorAll('#sant .zs-c');
    for (var i = 0; i < cs.length; i++) {
      var k = cs[i].getAttribute('data-k'), id = cs[i].getAttribute('data-id'), on = S[k] === id;
      cs[i].classList.toggle('on', on);
      var b = cs[i].querySelector('.zs-pick'); b.setAttribute('aria-pressed', on); b.textContent = on ? 'Chwazi ✓ · Retire' : 'Chwazi sant sa a';
    }
    bar(); sum();
  }
  /* Résumé dans la calculette (au moment de commander) */
  function sum() {
    var s = document.getElementById('zs-sum'); if (!s) return;
    var t = API.text();
    s.querySelector('.zs-st').innerHTML = t ? '<b>' + esc(t) + '</b>' : 'Pa gen sant chwazi';
    s.querySelector('a').textContent = t ? 'Chanje' : 'Chwazi yon sant';
  }
  function css() {
    var st = document.createElement('style'); st.id = 'zsant-css';
    st.textContent = '#sant{padding:72px 0 56px;background:var(--bg-2)}' +
      '#sant .zs-head{margin-bottom:30px;max-width:760px}#sant .zs-sub{margin-top:12px;color:var(--ink-3);font-size:1rem;line-height:1.55}' +
      '#sant .zs-grp{margin-top:34px}#sant .zs-gh{font-family:var(--serif);font-size:1.75rem;line-height:1.2;font-weight:600;color:var(--ink);display:flex;align-items:center;gap:10px;flex-wrap:wrap}' +
      '#sant .zs-gh span{display:inline-flex;width:30px;height:30px;border-radius:50%;background:var(--gold);color:var(--on-gold);font:700 .95rem var(--sans);align-items:center;justify-content:center}' +
      '#sant .zs-gh em{font:500 .95rem var(--sans);color:var(--ink-3);font-style:normal}#sant .zs-gp{margin:8px 0 16px;color:var(--ink-2);font-size:.95rem;line-height:1.55;max-width:760px}' +
      '#sant .zs-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px}' +
      '#sant .zs-c{background:var(--surface);border:1.5px solid var(--line-2);border-radius:16px;overflow:hidden;display:flex;flex-direction:column;box-shadow:var(--shadow);transition:border-color var(--fast),box-shadow var(--fast)}' +
      '#sant .zs-c.on{border-color:var(--gold);box-shadow:0 0 0 3px var(--g-24),var(--shadow)}' +
      '#sant .zs-ph{position:relative;aspect-ratio:9/14;background:var(--bg-3)}#sant .zs-ph img{width:100%;height:100%;object-fit:cover;display:block}' +
      '#sant .zs-ck{position:absolute;top:10px;right:10px;width:34px;height:34px;border-radius:50%;background:var(--gold);color:var(--on-gold);font:700 1.1rem var(--sans);display:none;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(0,0,0,.3)}#sant .zs-c.on .zs-ck{display:flex}' +
      '#sant .zs-b{padding:14px 14px 16px;display:flex;flex-direction:column;gap:6px;flex:1}#sant .zs-b h3{font-family:var(--serif);font-size:1.3rem;font-weight:700;color:var(--ink);line-height:1.15}' +
      '#sant .zs-t{color:var(--gold-ink);font-weight:600;font-size:.9rem}#sant .zs-b ul{margin:2px 0 8px;padding-left:18px;color:var(--ink-2);font-size:.86rem;line-height:1.45;flex:1}' +
      '#sant .zs-pick{min-height:46px;border-radius:12px;border:1.5px solid var(--gold);background:transparent;color:var(--ink);font:700 .92rem var(--sans);cursor:pointer;padding:10px}#sant .zs-c.on .zs-pick{background:var(--gold);color:var(--on-gold)}' +
      '#sant .zs-pick:focus-visible,#sant .zs-go:focus-visible{outline:3px solid var(--gold-dp);outline-offset:2px}' +
      '#sant .zs-bar{margin-top:26px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:14px 16px;border-radius:14px;background:var(--band);color:var(--on-band);font-size:.95rem}' +
      '#sant .zs-go{background:var(--gold);color:var(--on-gold);font-weight:700;text-decoration:none;padding:10px 16px;border-radius:10px;min-height:44px;display:inline-flex;align-items:center}' +
      '#zs-sum{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:12px 14px;border:1.5px dashed var(--g-45);border-radius:12px;color:var(--ink-2);font-size:.92rem}' +
      '#zs-sum .zs-st b{color:var(--ink)}#zs-sum a{color:var(--gold-ink);font-weight:700}' +
      '@media (max-width:900px){#sant .zs-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media (max-width:420px){#sant .zs-grid{gap:10px}#sant .zs-b{padding:10px}#sant .zs-b h3{font-size:1.1rem}#sant{padding:56px 0 40px}}';
    document.head.appendChild(st);
  }
  function init() {
    var sec = document.getElementById('sant'); if (!sec) return;
    css(); sec.innerHTML = html();
    sec.addEventListener('click', function (e) {
      var c = e.target.closest ? e.target.closest('.zs-c') : null; if (!c) return;
      if (e.target.closest('.zs-pick') || e.target.closest('.zs-ph')) API.pick(c.getAttribute('data-k'), c.getAttribute('data-id'));
    });
    var box = document.querySelector('#kalkile .cbox');
    if (box && !document.getElementById('zs-sum')) {
      var d = document.createElement('div'); d.className = 'fld'; d.id = 'zs-sum';
      d.innerHTML = '<span><span class="cap" style="display:block;margin-bottom:2px">Sant lesiv ou</span><span class="zs-st"></span></span><a href="#sant"></a>';
      var nm = document.getElementById('cli-name'); var fl = nm && nm.closest ? nm.closest('.fld') : null;
      if (fl && fl.parentNode === box) box.insertBefore(d, fl); else box.appendChild(d);
    }
    paint();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

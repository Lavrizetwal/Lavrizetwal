/* ZETWAL — Kat fidelite Polaris / Vega / Sirius (Shop).
   · Dessin de la carte en SVG (3 directions × 6 couleurs, logo officiel du site, or sur chaque niveau).
   · Achat avec les points (débit « charge » raison « carte », puis RPC card_buy qui revérifie le débit).
   · Remise : calculée par le serveur (card_quote / contrôle à l'insertion de la commande). Ce fichier n'invente aucun montant.
   · Impression : proposée après l'achat (débit « carte-impression », puis card_print_request).
   Dépend de shop.html : window.sb (client Supabase), window._me, window.ZB (pont points), toast(). */
(function (G) {
  'use strict';
  if (G.ZCard) return;

  var LOGO = 'logo-card.webp';
  var COLORS = {
    bleu:     { n: 'Ble nwit',      a: '#071638', b: '#1D4AA6', sw: '#1D3F94' },
    grenat:   { n: 'Grena',         a: '#3C0A18', b: '#8E2040', sw: '#7B1A36' },
    emeraude: { n: 'Emwod',         a: '#042A25', b: '#117A61', sw: '#0E6A54' },
    violet:   { n: 'Vyolèt wayal',  a: '#220C4A', b: '#6532B3', sw: '#552A9A' },
    onyx:     { n: 'Onis',          a: '#08080A', b: '#34343C', sw: '#26262C' },
    nacre:    { n: 'Nakre',         a: '#F4EFE6', b: '#CBBFA5', sw: '#D9CFB8', light: true }
  };
  var DESIGNS = { nuit: 'Nwit wayal', etoile: 'Etwal lò', couronne: 'Kouwòn' };
  /* Fonds photo réalistes (dossier kat/) : choix groupés par famille */
  var PH = {
    citadelle: ['Sitadèl Laferyè', 'Ayiti'], sanssouci: ['Palè Sansousi', 'Ayiti'], marron: ['Nèg Mawon', 'Ayiti'], gonaives: ['Gonayiv nan solèy kouche', 'Ayiti'],
    marbre: ['Mab wayal', 'Liks'], artdeco: ['Art dekò nwa ak lò', 'Liks'], cristal: ['Kristal ak lò', 'Liks'],
    baie: ['Baz Karayib', 'Lanati'], bassin: ['Basen Ble', 'Lanati'], montagnes: ['Mòn ak bwouya', 'Lanati'],
    ciel: ['Syèl Karayib', 'Espas'], nebuleuse: ['Nebilez ak planèt', 'Espas']
  };
  var PH_DIM = { marbre: .42, baie: .16, bassin: .16, montagnes: .12, gonaives: .1, cristal: .08, artdeco: .06 };
  var PH_GROUPS = ['Ayiti', 'Liks', 'Lanati', 'Espas'];
  var PH_DEF = 'citadelle';
  var TIERS = { polaris: { stars: 1 }, vega: { stars: 2 }, sirius: { stars: 3 } };
  var DEF_INFO = { open: false, cap: 5, months: 12, print_price: 750, print_replace_price: 300, photo_price: 500, rate: 1, tiers: [
    { id: 'polaris', name: 'Polaris', price: 350, pct: 0.5 }, { id: 'vega', name: 'Vega', price: 2500, pct: 1.5 }, { id: 'sirius', name: 'Sirius', price: 11000, pct: 3 } ] };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return (Math.round(Number(n) * 100) / 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 }).replace(/[\u202f\u00a0]/g, ' '); }
  function rng(seed) { var a = seed >>> 0; return function () { a += 0x6D2B79F5; var t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function star(cx, cy, R, r, n) {
    var p = [], a = -Math.PI / 2;
    for (var i = 0; i < n * 2; i++) { var rad = i % 2 ? r : R; p.push((cx + Math.cos(a) * rad).toFixed(1) + ',' + (cy + Math.sin(a) * rad).toFixed(1)); a += Math.PI / n; }
    return 'M' + p.join('L') + 'Z';
  }
  function grp(num) { return String(num || '0000000000000000').replace(/\D/g, '').padEnd(16, '0').slice(0, 16).replace(/(\d{4})(?=\d)/g, '$1 '); }
  function expTxt(iso, months) {
    var d = iso ? new Date(iso) : new Date(Date.now() + (months || 12) * 30.4375 * 864e5);
    if (isNaN(d)) return 'MM/AA';
    return ('0' + (d.getMonth() + 1)).slice(-2) + '/' + String(d.getFullYear()).slice(-2);
  }

  /* ───────── Dessin ───────── */
  var CONST = {
    polaris: { pts: [[250, 238], [292, 218], [328, 202], [362, 172], [398, 156], [432, 190], [406, 226]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]], big: 4 },
    vega:    { pts: [[340, 132], [318, 188], [366, 182], [378, 230], [330, 238]], lines: [[0, 1], [0, 2], [1, 2], [2, 3], [3, 4], [4, 1]], big: 0 },
    sirius:  { pts: [[330, 150], [298, 202], [350, 206], [384, 170], [332, 252], [290, 242], [402, 236]], lines: [[0, 1], [1, 2], [2, 3], [2, 4], [4, 5], [4, 6], [0, 3]], big: 0 }
  };
  var seq = 0;
  /* ───────── Kat GOLD (admins seulement) : or pur, aucune remise ───────── */
  function svgGold(o) {
    var id = 'zkg' + (++seq), holder = String(o.holder || 'ADMIN ZETWAL').toUpperCase();
    var s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 404" role="img" aria-label="Kat Gold Zetwal (admin)" font-family="\'Cormorant Garamond\',Georgia,serif"><defs>'
      + '<linearGradient id="' + id + 'a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8C6612"/><stop offset=".16" stop-color="#E9C95A"/><stop offset=".3" stop-color="#FFF3B8"/><stop offset=".46" stop-color="#D4AF37"/><stop offset=".62" stop-color="#9C7418"/><stop offset=".78" stop-color="#EBCB62"/><stop offset=".9" stop-color="#FFF0A8"/><stop offset="1" stop-color="#A67C14"/></linearGradient>'
      + '<linearGradient id="' + id + 'h" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".34"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>'
      + '<linearGradient id="' + id + 'g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF1B8"/><stop offset=".4" stop-color="#E6C25E"/><stop offset=".7" stop-color="#A8841F"/><stop offset="1" stop-color="#FFF1B8"/></linearGradient>'
      + '<pattern id="' + id + 'l" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(32)"><line x1="0" y1="0" x2="0" y2="4" stroke="#5a3f05" stroke-opacity=".10" stroke-width="1"/></pattern>'
      + '<clipPath id="' + id + 'c"><rect width="640" height="404" rx="26"/></clipPath></defs>'
      + '<g clip-path="url(#' + id + 'c)"><rect width="640" height="404" fill="url(#' + id + 'a)"/><rect width="640" height="404" fill="url(#' + id + 'l)"/>'
      + '<g transform="rotate(-18 320 202)"><rect x="140" y="-60" width="120" height="520" fill="url(#' + id + 'h)"/></g></g>'
      + '<rect x="13" y="13" width="614" height="378" rx="17" fill="none" stroke="#4A3304" stroke-opacity=".75" stroke-width="2"/>'
      + '<rect x="19" y="19" width="602" height="366" rx="12" fill="none" stroke="#FFF6CF" stroke-opacity=".8" stroke-width="1"/>';
    s += '<rect x="26" y="26" width="140" height="172" rx="16" fill="#0B1F4D" stroke="#4A3304" stroke-width="1.6"/><image href="' + LOGO + '" x="33" y="32" width="126" height="154" preserveAspectRatio="xMidYMid meet"/>';
    s += '<text x="606" y="70" text-anchor="end" font-size="40" font-weight="700" letter-spacing="9" fill="#2E1F02">GOLD</text>';
    s += '<text x="606" y="94" text-anchor="end" font-family="Montserrat,system-ui,sans-serif" font-size="12.5" font-weight="700" letter-spacing="4.4" fill="#4A3304">KAT ZETWAL</text>';
    for (var k = 0; k < 4; k++) s += '<path d="' + star(598 - k * 22, 116, 8.5, 3.4, 5) + '" fill="#2E1F02"/>';
    s += '<text x="606" y="186" text-anchor="end" font-size="76" font-weight="700" letter-spacing="12" fill="#2E1F02">CEO</text>';
    s += '<text x="606" y="214" text-anchor="end" font-family="Montserrat,system-ui,sans-serif" font-size="12.5" font-weight="700" letter-spacing="3" fill="#4A3304">CHIEF EXECUTIVE OFFICER</text>';
    s += '<rect x="26" y="248" width="588" height="130" rx="14" fill="#1A1000" fill-opacity=".68" stroke="#FFF1B8" stroke-opacity=".6" stroke-width=".8"/>';
    s += '<text x="44" y="296" font-size="42" font-weight="700" letter-spacing="3" fill="url(#' + id + 'g)">' + esc(grp(o.number)) + '</text>';
    s += '<text x="596" y="276" text-anchor="end" font-family="Montserrat,system-ui,sans-serif" font-size="10.5" font-weight="600" letter-spacing="2.4" fill="#E8C763">VALAB</text>';
    s += '<text x="596" y="296" text-anchor="end" font-family="Montserrat,system-ui,sans-serif" font-size="15" font-weight="600" letter-spacing="2" fill="#FFF1B8">TOUT TAN</text>';
    /* Nom complet (jusqu'à 45 lettres) : toute la largeur, la taille s'adapte */
    var hl = holder.length, hs = hl > 30 ? 15 : (hl > 22 ? 17 : 20), ls = hl > 30 ? 1.4 : 2.4;
    s += '<text x="44" y="352" font-family="Montserrat,system-ui,sans-serif" font-size="' + hs + '" font-weight="600" letter-spacing="' + ls + '" fill="#FFF1B8"' + (hl > 36 ? ' textLength="552" lengthAdjust="spacingAndGlyphs"' : '') + '>' + esc(holder) + '</text>';
    s += '<text x="44" y="370" font-family="Montserrat,system-ui,sans-serif" font-size="10" font-weight="600" letter-spacing="2.4" fill="#E8C763" opacity=".85">CEO · ZETWAL</text>';
    return s + '</svg>';
  }
  function svgBackGold(o) {
    var id = 'zkgb' + (++seq), num = String(o.number || '').replace(/\D/g, ''), qp = num ? qrPath('ZETWAL|GOLD|' + num, 52, 142, 146) : '';
    var s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 404" role="img" aria-label="Dèyè kat Gold Zetwal" font-family="\'Cormorant Garamond\',Georgia,serif"><defs>'
      + '<linearGradient id="' + id + 'a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8C6612"/><stop offset=".25" stop-color="#E9C95A"/><stop offset=".5" stop-color="#FFF3B8"/><stop offset=".75" stop-color="#C9A227"/><stop offset="1" stop-color="#8C6612"/></linearGradient>'
      + '<clipPath id="' + id + 'c"><rect width="640" height="404" rx="26"/></clipPath></defs>'
      + '<g clip-path="url(#' + id + 'c)"><rect width="640" height="404" fill="url(#' + id + 'a)"/><rect y="38" width="640" height="52" fill="#1A1000" opacity=".78"/></g>'
      + '<rect x="13" y="13" width="614" height="378" rx="17" fill="none" stroke="#4A3304" stroke-opacity=".75" stroke-width="2"/>'
      + '<text x="40" y="72" font-size="26" font-weight="700" letter-spacing="6" fill="#FFF1B8">ZETWAL</text>'
      + '<text x="600" y="70" text-anchor="end" font-family="Montserrat,system-ui,sans-serif" font-size="12.5" font-weight="700" letter-spacing="3.6" fill="#FFF1B8">CEO · KAT GOLD</text>';
    s += '<rect x="40" y="130" width="170" height="170" rx="14" fill="#fff" stroke="#4A3304" stroke-width="2"/>';
    s += qp ? '<path d="' + qp + '" fill="#0B1F4D"/>' : '<text x="125" y="222" text-anchor="middle" font-size="14" fill="#0B1F4D">QR</text>';
    var L = ['Kat Gold: CEO Zetwal.', 'Pa gen rabè, pa gen achte.', 'Pa pase l bay pesonn.'];
    s += '<g font-family="Montserrat,system-ui,sans-serif" fill="#2E1F02" font-size="13.5" font-weight="600">';
    L.forEach(function (t, i) { s += '<text x="240" y="' + (156 + i * 20) + '"' + (i === 0 ? ' font-weight="700"' : '') + '>' + esc(t) + '</text>'; });
    s += '<text x="240" y="262" font-weight="700" letter-spacing="2">zetwal.org</text></g>';
    s += '<rect x="476" y="100" width="128" height="150" rx="14" fill="#0B1F4D" stroke="#4A3304" stroke-width="1.6"/><image href="' + LOGO + '" x="484" y="106" width="112" height="137" preserveAspectRatio="xMidYMid meet"/>';
    s += '<text x="40" y="344" font-size="26" font-weight="700" letter-spacing="3" fill="#2E1F02">' + esc(grp(o.number)) + '</text>';
    s += '<text x="40" y="372" font-family="Montserrat,system-ui,sans-serif" font-size="12" font-weight="700" letter-spacing="1.6" fill="#2E1F02" textLength="' + Math.min(560, Math.max(60, String(o.holder || '').length * 12.5)) + '" lengthAdjust="spacingAndGlyphs">' + esc(String(o.holder || '').toUpperCase()) + '</text>';
    return s + '</svg>';
  }

  function svg(o) {
    o = o || {};
    if (o.tier === 'gold') return svgGold(o);
    var id = 'zk' + (++seq), ph = o.photo ? 'perso' : (PH[o.design] ? o.design : ''), c = COLORS[o.color] || COLORS.bleu, light = !ph && !!c.light, d = ph ? 'photo' : (DESIGNS[o.design] ? o.design : 'nuit'), t = TIERS[o.tier] ? o.tier : 'polaris';
    var g1 = light ? '#8A6914' : '#FFF1B8', g2 = light ? '#A9822A' : '#E6C25E', g3 = light ? '#5E440A' : '#A8841F', gl = light ? '#7A5A10' : '#E8C763';
    var name = String(o.name || t).toUpperCase(), pct = Number(o.pct);
    var pctTxt = isFinite(pct) && pct > 0 ? (Math.round(pct * 100) / 100).toLocaleString('fr-FR') + ' %' : '';
    var holder = String(o.holder || 'NON SOU KAT LA').toUpperCase();
    var s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 404" role="img" aria-label="Kat fidelite Zetwal ' + esc(name) + '" font-family="\'Cormorant Garamond\',Georgia,serif">';
    s += '<defs>'
      + '<linearGradient id="' + id + 'b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + c.a + '"/><stop offset="1" stop-color="' + c.b + '"/></linearGradient>'
      + '<radialGradient id="' + id + 'h" cx=".22" cy=".12" r=".9"><stop offset="0" stop-color="#fff" stop-opacity="' + (light ? '.55' : '.16') + '"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>'
      + '<linearGradient id="' + id + 'g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + g1 + '"/><stop offset=".38" stop-color="' + g2 + '"/><stop offset=".62" stop-color="' + g3 + '"/><stop offset="1" stop-color="' + g1 + '"/></linearGradient>'
      + '<clipPath id="' + id + 'c"><rect width="640" height="404" rx="26"/></clipPath>'
      + '<linearGradient id="' + id + 'v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".58"/><stop offset=".34" stop-color="#000" stop-opacity=".10"/><stop offset=".56" stop-color="#000" stop-opacity=".10"/><stop offset="1" stop-color="#000" stop-opacity=".72"/></linearGradient>'
      + '<linearGradient id="' + id + 'n" x1="0" y1="0" x2="0" y2="1"><stop offset=".38" stop-color="#0B1F4D" stop-opacity="0"/><stop offset=".72" stop-color="#0B1F4D" stop-opacity=".62"/><stop offset="1" stop-color="#07133A" stop-opacity=".94"/></linearGradient>'
      + '<radialGradient id="' + id + 'r" cx=".86" cy=".5" r=".5"><stop offset="0" stop-color="#000" stop-opacity=".42"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>'
      + '<filter id="' + id + 'd" x="-10%" y="-20%" width="120%" height="150%"><feDropShadow dx="0" dy="1.6" stdDeviation="2.2" flood-color="#000" flood-opacity=".75"/></filter>'
      + '<pattern id="' + id + 'p" width="44" height="44" patternUnits="userSpaceOnUse"><path d="M0 44 Q22 -4 44 44" fill="none" stroke="' + gl + '" stroke-width=".9" opacity=".32"/><path d="M-22 44 Q0 -4 22 44" fill="none" stroke="' + gl + '" stroke-width=".9" opacity=".32"/><circle cx="22" cy="13" r="1.7" fill="' + gl + '" opacity=".5"/></pattern>'
      + '</defs>';
    if (ph) s += '<g clip-path="url(#' + id + 'c)"><rect width="640" height="404" fill="#0B1020"/><image href="' + (o.photo ? esc(o.photo) : 'kat/' + ph + '.webp') + '" width="640" height="404" preserveAspectRatio="xMidYMid slice"/><rect width="640" height="404" fill="#000" opacity="' + (o.photo ? .1 : (PH_DIM[ph] || 0)) + '"/><rect width="640" height="404" fill="url(#' + id + 'v)"/><rect width="640" height="404" fill="url(#' + id + 'r)"/>';
    else s += '<g clip-path="url(#' + id + 'c)"><rect width="640" height="404" fill="url(#' + id + 'b)"/><rect width="640" height="404" fill="url(#' + id + 'h)"/>';

    if (d === 'nuit') {
      var r = rng(t === 'polaris' ? 11 : t === 'vega' ? 23 : 37), i, x, y, rr;
      for (i = 0; i < 58; i++) {
        x = r() * 640; y = r() * 404; rr = 0.5 + r() * 1.2;
        s += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + rr.toFixed(2) + '" fill="' + (light ? '#8A6914' : '#FFF4C8') + '" opacity="' + (0.25 + r() * 0.6).toFixed(2) + '"/>';
      }
      var K = CONST[t];
      s += '<g stroke="' + gl + '" stroke-width="1" opacity="' + (light ? '.55' : '.42') + '" fill="none">';
      K.lines.forEach(function (l) { s += '<line x1="' + K.pts[l[0]][0] + '" y1="' + K.pts[l[0]][1] + '" x2="' + K.pts[l[1]][0] + '" y2="' + K.pts[l[1]][1] + '"/>'; });
      s += '</g>';
      K.pts.forEach(function (p, k) {
        s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (k === K.big ? 4.2 : 2.4) + '" fill="' + (light ? '#7A5A10' : '#FFF1B8') + '" opacity=".9"/>';
        if (k === K.big) s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="11" fill="none" stroke="' + gl + '" opacity=".4"/>';
      });
      s += '<path d="M-20 404 Q320 250 660 404Z" fill="#000" opacity="' + (light ? '.04' : '.16') + '"/>';
    } else if (d === 'etoile') {
      s += '<g stroke="url(#' + id + 'g)" fill="none" opacity="' + (light ? '.34' : '.28') + '">';
      for (var a = 0; a < 24; a++) {
        var an = a * Math.PI / 12, long = a % 2 === 0;
        s += '<line x1="' + (500 + Math.cos(an) * 46).toFixed(1) + '" y1="' + (212 + Math.sin(an) * 46).toFixed(1) + '" x2="' + (500 + Math.cos(an) * (long ? 360 : 230)).toFixed(1) + '" y2="' + (212 + Math.sin(an) * (long ? 360 : 230)).toFixed(1) + '" stroke-width="' + (long ? 1.2 : .6) + '"/>';
      }
      s += '<circle cx="500" cy="212" r="92" stroke-width=".8"/><circle cx="500" cy="212" r="150" stroke-width=".6"/>';
      s += '<path d="' + star(500, 212, 86, 34, 8) + '" stroke-width="1.2"/></g>';
    } else if (d === 'couronne') {
      s += '<rect width="640" height="404" fill="url(#' + id + 'p)"/>';
      s += '<g transform="translate(196 92) scale(1.2)" opacity="' + (light ? '.3' : '.22') + '"><g fill="none" stroke="url(#' + id + 'g)" stroke-width="1.4"><path d="M0 162 L18 32 L58 98 L108 4 L158 98 L198 32 L216 162Z"/><path d="M0 162 H216 M4 184 H212"/></g>'
        + '<g fill="url(#' + id + 'g)"><circle cx="18" cy="30" r="6"/><circle cx="108" cy="0" r="7"/><circle cx="198" cy="30" r="6"/></g></g>';
    }
    s += '<rect width="640" height="404" fill="url(#' + id + 'n)"/>';
    s += '</g>';

    /* Bordures : plus riches à chaque niveau */
    s += '<rect x="13" y="13" width="614" height="378" rx="17" fill="none" stroke="url(#' + id + 'g)" stroke-width="' + (t === 'polaris' ? 1.4 : 1.8) + '"/>';
    if (t !== 'polaris') s += '<rect x="21" y="21" width="598" height="362" rx="12" fill="none" stroke="url(#' + id + 'g)" stroke-width=".8" opacity=".85"/>';
    if (t === 'sirius') {
      [[30, 30], [610, 30], [30, 374], [610, 374]].forEach(function (p) { s += '<path transform="translate(' + p[0] + ' ' + p[1] + ')" d="M0 -7 L7 0 L0 7 L-7 0Z" fill="url(#' + id + 'g)"/>'; });
      s += '<path d="' + star(560, 33, 8, 3, 4) + '" fill="url(#' + id + 'g)" opacity=".9"/><path d="' + star(586, 35, 5, 2, 4) + '" fill="url(#' + id + 'g)" opacity=".7"/>';
    }

    /* Logo : le logo actuel du site, tel quel. Sur la couleur claire il est posé sur une plaque bleu nuit. */
    if (light) s += '<rect x="22" y="20" width="142" height="172" rx="18" fill="#0B1F4D" stroke="url(#' + id + 'g)" stroke-width="1.4"/>';
    s += '<image href="' + LOGO + '" x="' + (light ? 30 : 28) + '" y="' + (light ? 28 : 24) + '" width="' + (light ? 126 : 126) + '" height="' + (light ? 154 : 154) + '" preserveAspectRatio="xMidYMid meet"/>';

    /* Textes */
    if (ph) s += '<g filter="url(#' + id + 'd)">';
    s += '<text x="606" y="74" text-anchor="end" font-size="36" font-weight="700" letter-spacing="7" fill="url(#' + id + 'g)">' + esc(name) + '</text>';
    s += '<text x="606" y="98" text-anchor="end" font-family="Montserrat,system-ui,sans-serif" font-size="12.5" font-weight="600" letter-spacing="4.6" fill="' + gl + '" opacity=".95">KAT FIDELITE</text>';
    for (var k = 0; k < TIERS[t].stars; k++) s += '<path d="' + star(598 - k * 22, 120, 8.5, 3.4, 5) + '" fill="url(#' + id + 'g)"/>';
    if (pctTxt) {
      s += '<text x="606" y="206" text-anchor="end" font-size="66" font-weight="700" fill="url(#' + id + 'g)">' + esc(pctTxt) + '</text>';
      s += '<text x="606" y="232" text-anchor="end" font-family="Montserrat,system-ui,sans-serif" font-size="12.5" font-weight="600" letter-spacing="3.2" fill="' + gl + '" opacity=".95">REMIZ SOU SHOP</text>';
    }
    /* Infos personnelles : panneau sombre semi-transparent, numéro sur toute la largeur */
    s += '<rect x="26" y="262" width="588" height="116" rx="14" fill="#040A1F" fill-opacity=".62" stroke="url(#' + id + 'g)" stroke-opacity=".55" stroke-width=".8"/>';
    s += '<text x="44" y="318" font-size="42" font-weight="700" letter-spacing="3" fill="url(#' + id + 'g)" stroke="#000" stroke-opacity=".35" stroke-width=".7" paint-order="stroke">' + esc(grp(o.number)) + '</text>';
    s += '<text x="44" y="360" font-family="Montserrat,system-ui,sans-serif" font-size="19" font-weight="600" letter-spacing="2.6" fill="#F6E9B5">' + esc(holder) + '</text>';
    s += '<text x="596" y="341" text-anchor="end" font-family="Montserrat,system-ui,sans-serif" font-size="11" font-weight="600" letter-spacing="2.4" fill="#E8C763">VALAB JIS</text>';
    s += '<text x="596" y="363" text-anchor="end" font-family="Montserrat,system-ui,sans-serif" font-size="20" font-weight="600" letter-spacing="2" fill="#F6E9B5">' + esc(expTxt(o.exp, o.months)) + '</text>';
    if (ph) s += '</g>';
    return s + '</svg>';
  }

  function qrPath(text, x, y, size) {
    if (typeof G.qrcode !== 'function') return '';
    try {
      var q = G.qrcode(0, 'M'); q.addData(text); q.make();
      var n = q.getModuleCount(), cs = size / n, d = '', r, c;
      for (r = 0; r < n; r++) for (c = 0; c < n; c++) if (q.isDark(r, c)) d += 'M' + (x + c * cs).toFixed(2) + ' ' + (y + r * cs).toFixed(2) + 'h' + cs.toFixed(2) + 'v' + cs.toFixed(2) + 'h-' + cs.toFixed(2) + 'z';
      return d;
    } catch (e) { return ''; }
  }
  /* Dos de la carte : QR (numéro de carte, aucun secret), rappel des conditions */
  function svgBack(o) {
    if (o && o.tier === 'gold') return svgBackGold(o);
    var id = 'zkb' + (++seq), ph = PH[o.design] ? o.design : '', c = ph ? { a: '#070B18', b: '#101A38' } : (COLORS[o.color] || COLORS.bleu), light = !ph && !!c.light, t = TIERS[o.tier] ? o.tier : 'polaris';
    var g1 = light ? '#8A6914' : '#FFF1B8', g2 = light ? '#A9822A' : '#E6C25E', g3 = light ? '#5E440A' : '#A8841F', gl = light ? '#7A5A10' : '#E8C763', ink = light ? '#3a2c08' : '#F6E9B5';
    var num = String(o.number || '').replace(/\D/g, ''), qp = num ? qrPath('ZETWAL|KAT|' + num, 52, 142, 146) : '';
    var s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 404" role="img" aria-label="Dèyè kat Zetwal" font-family="\'Cormorant Garamond\',Georgia,serif"><defs>'
      + '<linearGradient id="' + id + 'b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + c.a + '"/><stop offset="1" stop-color="' + c.b + '"/></linearGradient>'
      + '<linearGradient id="' + id + 'g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + g1 + '"/><stop offset=".38" stop-color="' + g2 + '"/><stop offset=".62" stop-color="' + g3 + '"/><stop offset="1" stop-color="' + g1 + '"/></linearGradient>'
      + '<filter id="' + id + 'z"><feGaussianBlur stdDeviation="5"/></filter><clipPath id="' + id + 'c"><rect width="640" height="404" rx="26"/></clipPath></defs>'
      + '<g clip-path="url(#' + id + 'c)"><rect width="640" height="404" fill="url(#' + id + 'b)"/>' + (ph ? '<image href="kat/' + ph + '.webp" width="640" height="404" preserveAspectRatio="xMidYMid slice" opacity=".34" filter="url(#' + id + 'z)"/><rect width="640" height="404" fill="#050813" opacity=".5"/>' : '') + '<rect y="38" width="640" height="52" fill="#000" opacity="' + (light ? '.1' : '.32') + '"/></g>'
      + '<rect x="13" y="13" width="614" height="378" rx="17" fill="none" stroke="url(#' + id + 'g)" stroke-width="1.6"/>'
      + '<text x="40" y="72" font-size="26" font-weight="700" letter-spacing="6" fill="url(#' + id + 'g)">ZETWAL</text>'
      + '<text x="600" y="70" text-anchor="end" font-family="Montserrat,system-ui,sans-serif" font-size="12.5" font-weight="600" letter-spacing="3.6" fill="' + gl + '">KAT FIDELITE</text>';
    s += '<rect x="40" y="130" width="170" height="170" rx="14" fill="#fff" stroke="url(#' + id + 'g)" stroke-width="2"/>';
    s += qp ? '<path d="' + qp + '" fill="#0B1F4D"/>' : '<text x="125" y="222" text-anchor="middle" font-size="14" fill="#0B1F4D">QR</text>';
    var L = ['Kat fidelite pa yon kat bankè.', 'Ou pa ka retire, ni transfere', 'lajan avèk li.', 'Ou ka itilize l jis pou w achte', 'nan magazen an oswa sou sit nou', 'an an liy.', 'L ap garanti w yon rabè a chak', 'fwa ou achte.'];
    s += '<g font-family="Montserrat,system-ui,sans-serif" fill="' + ink + '" font-size="13.5" font-weight="500">';
    L.forEach(function (t, i) { s += '<text x="240" y="' + (148 + i * 18) + '"' + (i === 0 ? ' font-weight="700"' : '') + '>' + esc(t) + '</text>'; });
    s += '<text x="240" y="306" font-weight="700" fill="' + gl + '" letter-spacing="2">zetwal.org</text></g>';
    s += '<image href="' + LOGO + '" x="484" y="104" width="112" height="137" preserveAspectRatio="xMidYMid meet"/>';
    s += '<text x="40" y="344" font-size="26" font-weight="700" letter-spacing="3" fill="url(#' + id + 'g)">' + esc(grp(o.number)) + '</text>';
    s += '<text x="40" y="372" font-family="Montserrat,system-ui,sans-serif" font-size="12" font-weight="600" letter-spacing="2" fill="' + ink + '">' + esc(String(o.holder || '').toUpperCase()) + '</text>';
    return s + '</svg>';
  }
  function cardHtml(o, cls, back) {
    if (!back) return '<div class="zk-card ' + (cls || '') + '"><div class="zk-in">' + svg(o) + '<i class="zk-gl"></i><i class="zk-sw"></i></div></div>';
    return '<div class="zk-card zk-flipable ' + (cls || '') + '" tabindex="0" role="button" aria-label="Vire kat la pou wè QR la"><div class="zk-in"><div class="zk-fl"><div class="zk-f">' + svg(o) + '</div><div class="zk-b">' + svgBack(o) + '</div></div><i class="zk-gl"></i><i class="zk-sw"></i></div></div>';
  }
  /* Aperçu : face, dos, ou les deux en même temps (choix du client, mémorisé) */
  var VIEW = 'face'; try { var sv = G.localStorage.getItem('zk_view'); if (sv === 'dos' || sv === 'tou') VIEW = sv; } catch (e) {}
  var PVM = null;
  function backOnly(o) { return '<div class="zk-card"><div class="zk-in">' + svgBack(o) + '</div></div>'; }
  function pvHtml(o, flip) {
    if (VIEW === 'dos') return backOnly(o);
    if (VIEW === 'tou') return '<div class="zk-two">' + cardHtml(o, 'zk-tilt') + backOnly(o) + '</div>';
    return cardHtml(o, 'zk-tilt', !!flip);
  }
  function viewBar() {
    return '<div class="zk-vw" role="group" aria-label="Ki bò kat la">' + [['face', 'Devan'], ['dos', 'Dèyè'], ['tou', 'De bò yo']].map(function (x) {
      return '<button type="button" data-v="' + x[0] + '"' + (x[0] === VIEW ? ' class="on"' : '') + '>' + x[1] + '</button>';
    }).join('') + '</div>';
  }
  function mountPv(b, getO, flip) {
    PVM = { b: b, getO: getO, flip: flip };
    var pv = b.querySelector('#zk-pv'); if (!pv) return;
    pv.innerHTML = pvHtml(getO(), flip); wireTilt(pv); wireFlip(pv);
    Array.prototype.forEach.call(b.querySelectorAll('.zk-vw button'), function (x) {
      x.classList.toggle('on', x.getAttribute('data-v') === VIEW);
      if (x._w) return; x._w = 1;
      x.addEventListener('click', function () {
        VIEW = x.getAttribute('data-v'); try { G.localStorage.setItem('zk_view', VIEW); } catch (e) {}
        if (PVM) mountPv(PVM.b, PVM.getO, PVM.flip);
      });
    });
  }

  function wireFlip(root) {
    Array.prototype.forEach.call(root.querySelectorAll('.zk-flipable'), function (el) {
      if (el._f) return; el._f = 1;
      function tg() { el.classList.toggle('zk-flipped'); }
      el.addEventListener('click', tg);
      el.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tg(); } });
    });
  }
  var CALM = false; try { CALM = G.matchMedia && G.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
  function wireTilt(root) {
    if (CALM) return;
    Array.prototype.forEach.call(root.querySelectorAll('.zk-card.zk-tilt'), function (el) {
      if (el._t) return; el._t = 1;
      var inn = el.querySelector('.zk-in');
      function mv(e) {
        var b = el.getBoundingClientRect(), x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height;
        inn.style.setProperty('--ry', ((x - .5) * 16).toFixed(1) + 'deg'); inn.style.setProperty('--rx', ((.5 - y) * 12).toFixed(1) + 'deg');
        inn.style.setProperty('--gx', (x * 100).toFixed(0) + '%'); inn.style.setProperty('--gy', (y * 100).toFixed(0) + '%'); el.classList.add('zk-live');
      }
      function lv() { inn.style.setProperty('--ry', '0deg'); inn.style.setProperty('--rx', '0deg'); el.classList.remove('zk-live'); }
      el.addEventListener('pointermove', mv); el.addEventListener('pointerleave', lv); el.addEventListener('pointercancel', lv);
    });
  }

  var CSS = '.zk-card{position:relative;width:100%;aspect-ratio:640/404;perspective:900px;border-radius:4.06%/6.44%}'
    + '.zk-in{position:absolute;inset:0;border-radius:4.06%/6.44%;overflow:hidden;transform:rotateX(var(--rx,0deg)) rotateY(var(--ry,0deg));transition:transform .18s ease-out;box-shadow:0 18px 40px rgba(0,0,0,.45),0 0 0 1px rgba(212,175,55,.25);will-change:transform}'
    + '.zk-in svg{display:block;width:100%;height:100%}'
    + '.zk-gl{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .2s;background:radial-gradient(circle at var(--gx,30%) var(--gy,20%),rgba(255,255,255,.34),transparent 46%);mix-blend-mode:screen}'
    + '.zk-live .zk-gl{opacity:1}'
    + '.zk-sw{position:absolute;inset:-20% 0;pointer-events:none;background:linear-gradient(105deg,transparent 40%,rgba(255,255,255,.2) 50%,transparent 60%);transform:translateX(-120%);animation:zksw 7s ease-in-out 1.4s infinite}'
    + '.zk-flipable{cursor:pointer}.zk-fl{position:absolute;inset:0;transform-style:preserve-3d;-webkit-transform-style:preserve-3d;transition:transform .6s cubic-bezier(.22,1,.36,1)}'
    + '.zk-flipped .zk-fl{transform:rotateY(180deg)}.zk-f,.zk-b{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden}.zk-b{transform:rotateY(180deg)}'
    + '.zk-f svg,.zk-b svg{display:block;width:100%;height:100%}.zk-flipped .zk-sw,.zk-flipped .zk-gl{display:none}'
    + '@keyframes zksw{0%,62%{transform:translateX(-120%)}100%{transform:translateX(120%)}}'
    + '@media (prefers-reduced-motion:reduce){.zk-sw{animation:none;display:none}.zk-in,.zk-fl{transition:none}}'
    /* section de la page */
    + '.zk-sec{max-width:1100px;margin:34px auto;padding:0 16px}'
    + '.zk-ban{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:28px;align-items:center;padding:26px;border-radius:22px;border:1px solid rgba(212,175,55,.45);background:linear-gradient(135deg,#0b1535,#101d43 60%,#0b1535);color:#fff}'
    + '.zk-ban h2{font:600 clamp(1.9rem,5vw,2.6rem)/1.05 "Cormorant Garamond",Georgia,serif;margin:0 0 8px;color:#F0D98A}'
    + '.zk-ban p{margin:0 0 12px;font-size:.92rem;line-height:1.6;color:rgba(255,255,255,.82)}'
    + '.zk-pills{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 16px}.zk-pills span{padding:6px 12px;border-radius:99px;border:1px solid rgba(212,175,55,.5);font-size:.74rem;font-weight:600;color:#F0D98A;background:rgba(212,175,55,.08)}'
    + '.zk-btn{display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:0 24px;border-radius:99px;border:1px solid #D4AF37;background:linear-gradient(180deg,#F0D98A,#D4AF37);color:#13203f;font:700 .78rem Montserrat,system-ui,sans-serif;letter-spacing:1.2px;text-transform:uppercase;cursor:pointer}'
    + '.zk-btn[disabled]{opacity:.5;cursor:default}.zk-btn.zk-2{background:transparent;color:#F0D98A}'
    + '.zk-pill{display:inline-flex;align-items:center;gap:6px;margin:12px 0 0;padding:8px 16px;border-radius:99px;border:1px solid rgba(212,175,55,.6);background:rgba(212,175,55,.1);color:#F0D98A;font:600 .74rem Montserrat,system-ui,sans-serif;letter-spacing:1px;cursor:pointer;text-decoration:none}'
    + '@media (max-width:720px){.zk-ban{grid-template-columns:1fr;padding:18px}}'
    /* fenêtre */
    + '#zk-ov{position:fixed;inset:0;z-index:2147483100;background:rgba(6,10,24,.78);-webkit-backdrop-filter:blur(5px);backdrop-filter:blur(5px);display:flex;align-items:flex-start;justify-content:center;overflow-y:auto;padding:max(12px,env(safe-area-inset-top,0px)) 12px max(12px,env(safe-area-inset-bottom,0px));font-family:Montserrat,system-ui,sans-serif}'
    + '.zk-box{position:relative;width:100%;max-width:560px;margin:auto;background:#0d1634;color:#fff;border:1px solid rgba(212,175,55,.55);border-radius:20px;padding:22px 18px 20px;box-shadow:0 24px 70px rgba(0,0,0,.6)}'
    + '.zk-x{position:absolute;top:10px;right:10px;width:38px;height:38px;border-radius:50%;border:1px solid rgba(255,255,255,.3);background:transparent;color:#fff;font-size:16px;cursor:pointer}'
    + '.zk-box h3{margin:0 40px 4px 0;font:600 1.7rem/1.1 "Cormorant Garamond",Georgia,serif;color:#F0D98A}'
    + '.zk-box .zk-lead{margin:0 0 14px;font-size:.84rem;line-height:1.55;color:rgba(255,255,255,.78)}'
    + '.zk-lab{margin:16px 0 7px;font-size:.7rem;font-weight:700;letter-spacing:1.6px;text-transform:uppercase;color:#D4AF37}'
    + '.zk-tiers{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}'
    + '.zk-tier{padding:10px 6px;border-radius:14px;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.04);color:#fff;cursor:pointer;text-align:center;font:inherit}'
    + '.zk-tier b{display:block;font:700 1.05rem "Cormorant Garamond",Georgia,serif;letter-spacing:2px;text-transform:uppercase;color:#F0D98A}'
    + '.zk-tier span{display:block;font-size:.72rem;margin-top:2px;color:rgba(255,255,255,.8)}.zk-tier em{display:block;font-style:normal;font-size:.95rem;font-weight:700;margin-top:3px}'
    + '.zk-tier.on{border-color:#D4AF37;background:rgba(212,175,55,.16);box-shadow:0 0 0 1px #D4AF37}'
    + '.zk-dz{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.zk-dz button{padding:10px 4px;border-radius:12px;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.04);color:#fff;font:600 .76rem Montserrat,system-ui,sans-serif;cursor:pointer}'
    + '.zk-dz button.on{border-color:#D4AF37;background:rgba(212,175,55,.16);color:#F0D98A}'
    + '.zk-grp{margin:10px 0 6px;font-size:.72rem;font-weight:600;color:rgba(255,255,255,.7)}'
    + '.zk-ph{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}@media(min-width:520px){.zk-ph{grid-template-columns:repeat(3,minmax(0,1fr))}}'
    + '.zk-ph button{position:relative;aspect-ratio:640/404;border-radius:10px;border:2px solid rgba(255,255,255,.22);background-size:cover;background-position:center;cursor:pointer;padding:0;overflow:hidden;color:#fff}'
    + '.zk-ph button span{position:absolute;left:0;right:0;bottom:0;padding:14px 6px 5px;font-size:.66rem;font-weight:600;text-align:left;background:linear-gradient(transparent,rgba(0,0,0,.78))}'
    + '.zk-ph button.on{border-color:#F0D98A;box-shadow:0 0 0 2px #0d1634,0 0 0 4px #D4AF37}'
    + '.zk-sws{display:flex;flex-wrap:wrap;gap:10px}.zk-sws button{width:44px;height:44px;border-radius:50%;border:2px solid rgba(255,255,255,.3);cursor:pointer;padding:0;position:relative}'
    + '.zk-sws button.on{border-color:#F0D98A;box-shadow:0 0 0 2px #0d1634,0 0 0 4px #D4AF37}'
    + '.zk-in2{width:100%;box-sizing:border-box;min-height:46px;padding:10px 12px;border-radius:12px;border:1px solid rgba(255,255,255,.3);background:rgba(255,255,255,.06);color:#fff;font:600 .95rem Montserrat,system-ui,sans-serif;letter-spacing:1px}'
    + '.zk-in2::placeholder{color:rgba(255,255,255,.45)}'
    + '.zk-sum{margin:16px 0 0;padding:12px 14px;border-radius:14px;background:rgba(212,175,55,.09);border:1px solid rgba(212,175,55,.35);font-size:.84rem;line-height:1.6}'
    + '.zk-sum b{color:#F0D98A}.zk-sum small{display:block;margin-top:4px;color:rgba(255,255,255,.65);font-size:.74rem}'
    + '.zk-cond{margin:14px 0 0;padding:12px 14px;border-radius:14px;border:1px solid rgba(255,255,255,.18);font-size:.76rem;line-height:1.55;color:rgba(255,255,255,.8)}'
    + '.zk-cond ul{margin:6px 0 0;padding-left:18px}.zk-cond li{margin:3px 0}'
    + '.zk-ck{display:flex;gap:10px;align-items:flex-start;margin:12px 0 0;padding:12px;border:1px solid rgba(255,255,255,.28);border-radius:12px;font-size:.8rem;line-height:1.5;cursor:pointer}'
    + '.zk-ck input{width:20px;height:20px;flex:none;margin-top:1px;accent-color:#D4AF37}'
    + '.zk-act{display:flex;flex-direction:column;gap:10px;margin-top:16px}.zk-act .zk-btn{width:100%}'
    + '.zk-note{margin:10px 0 0;font-size:.74rem;line-height:1.5;color:rgba(255,255,255,.65)}.zk-err{margin:10px 0 0;font-size:.82rem;color:#ff9b9b}'
    + '.zk-kv{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;margin:14px 0 0;font-size:.84rem}.zk-kv dt{color:rgba(255,255,255,.62)}.zk-kv dd{margin:0;font-weight:600;text-align:right}'
    + '.zk-two{display:grid;grid-template-columns:1fr;gap:12px}@media(min-width:760px){.zk-two{grid-template-columns:1fr 1fr}}'
    + '.zk-vw{display:flex;gap:6px;margin:12px 0 0;justify-content:center}.zk-vw button{flex:1;max-width:130px;min-height:38px;border-radius:99px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.06);color:#fff;font:600 .76rem Montserrat,system-ui,sans-serif;cursor:pointer}.zk-vw button.on{border-color:#D4AF37;background:rgba(212,175,55,.18);color:#F0D98A}'
    + '.zk-big{margin:14px 0}.zk-ok{color:#7fe3b0;font-weight:700}';
  function css() { if (document.getElementById('zk-css')) return; var s = document.createElement('style'); s.id = 'zk-css'; s.textContent = CSS; document.head.appendChild(s); }

  /* ───────── État et serveur ───────── */
  var S = { info: null, mine: null, admin: false, uid: null, p: null };
  function sbc() { return G.sb || null; }
  function me() {
    if (G._me && G._me.uid) return G._me;
    try { var u = G.firebase && G.firebase.apps && G.firebase.apps.length && G.firebase.auth().currentUser; if (u) return { uid: u.uid, email: u.email, displayName: u.displayName }; } catch (e) {}
    return null;
  }
  function meUid() { var m = me(); return m && m.uid || null; }
  function tierOf(id) { var t = (S.info || DEF_INFO).tiers; for (var i = 0; i < t.length; i++) if (t[i].id === id) return t[i]; return t[0]; }
  async function load() {
    var c = sbc();
    if (!c) { S.info = S.info || DEF_INFO; return; }
    try { var i = await c.rpc('card_info'); if (i && i.data && i.data.tiers) S.info = i.data; } catch (e) {}
    if (!S.info) S.info = DEF_INFO;
    S.uid = meUid(); S.mine = null; S.admin = false;
    if (S.uid) {
      try { var m = await c.rpc('card_mine'); if (m && m.data && m.data.ok) S.mine = m.data; } catch (e) {}
      try { var a = await c.rpc('is_admin'); S.admin = !!(a && a.data === true); } catch (e) {}
      S.gold = null; S.photoUrl = null;
      var cc = S.mine && S.mine.card;
      if (cc && cc.photo_path && (cc.photo_status === 'pending' || cc.photo_status === 'approved')) { try { var su = await c.storage.from('card-photos').createSignedUrl(cc.photo_path, 3600); if (su && su.data && su.data.signedUrl) S.photoUrl = su.data.signedUrl; } catch (e) {} }
      if (S.admin) { try { var gd = await c.rpc('gold_card_mine'); if (gd && gd.data && gd.data.ok) S.gold = gd.data.card; } catch (e) {} }
    }
  }
  function reload() { S.p = load(); return S.p; }
  function card() { return S.mine && S.mine.card || null; }
  function pts(price) { var r = Number((S.info || DEF_INFO).rate) || 1; return Math.round(price / r * 100) / 100; }
  function toast(t) { try { if (typeof G.toast === 'function') G.toast(t); } catch (e) {} }

  /* Devis de remise (serveur). Renvoie {discount, card_id, pct}. Sans carte active : remise 0. */
  async function quote(items) {
    try {
      if (!sbc() || !meUid()) return { discount: 0 };
      if (S.p) await S.p;
      if (S.uid !== meUid()) await reload();
      var c = card(); if (!c || c.status !== 'active') return { discount: 0 };
      var r = await sbc().rpc('card_quote', { p_items: (items || []).map(function (x) { return { id: x.id, q: x.q }; }) });
      var d = r && r.data || {};
      return { discount: Number(d.discount) || 0, card_id: d.card_id || null, pct: Number(d.pct) || 0, name: c.name };
    } catch (e) { return { discount: 0 }; }
  }

  /* ───────── Fenêtre ───────── */
  var ov = null, prevFocus = null;
  function closeModal() {
    if (!ov) return; document.removeEventListener('keydown', onKey, true);
    if (ov.parentNode) ov.parentNode.removeChild(ov); ov = null; document.body.style.overflow = '';
    try { if (prevFocus && prevFocus.focus) prevFocus.focus(); } catch (e) {}
  }
  function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); closeModal(); } }
  function shell() {
    css(); closeModal(); prevFocus = document.activeElement;
    ov = document.createElement('div'); ov.id = 'zk-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Kat Zetwal');
    ov.innerHTML = '<div class="zk-box"><button type="button" class="zk-x" aria-label="Fèmen">✕</button><div id="zk-b"></div></div>';
    ov.addEventListener('click', function (e) { if (e.target === ov) closeModal(); });
    ov.querySelector('.zk-x').addEventListener('click', closeModal);
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(ov); document.body.style.overflow = 'hidden';
    return ov.querySelector('#zk-b');
  }
  function body() { return ov && ov.querySelector('#zk-b'); }

  function conditions(t, info) {
    var m = info.months || 12;
    return '<div class="zk-cond"><b>Kondisyon kat la</b><ul>'
      + '<li>Kat fidelite Zetwal la <b>pa yon kat bankè</b>. Ou pa ka retire, ni transfere lajan avèk li.</li>'
      + '<li>Li <b>pa remèt lajan</b> (non remboursable) epi li pa ka bay yon lòt moun. Yon sèl kat pou chak kont.</li>'
      + '<li>Li valab <b>' + m + ' mwa</b> apati jou ou achte l la, sèlman pou achte nan magazen an oswa sou sit nou an an liy (pwodwi Zetwal yo, pa pwodwi patnè yo). Livrezon pa gen rabè.</li>'
      + '<li>Rabè a se <b>' + fmt(t.pct) + ' %</b> sou pri pwodwi yo. Rabè total pa janm depase <b>' + fmt(info.cap) + ' %</b> epi yo pa kimile ak lòt pwomosyon : se pi gwo a ki aplike.</li>'
      + '<li>Si w anile yon kòmand, rabè kòmand sa a pa konte.</li>'
      + '<li>Zetwal ka sispann yon kat si gen fwod.</li></ul></div>';
  }
  function breakEven(t) { return t.pct > 0 ? Math.round(t.price / (t.pct / 100)) : 0; }

  /* Sélecteur de fonds : miniatures par famille + (fonds classiques) couleurs */
  function pickerHtml(st) {
    var h = '<div class="zk-lab">Dizay (chwazi yon background)</div>';
    PH_GROUPS.forEach(function (g) {
      h += '<div class="zk-grp">' + g + '</div><div class="zk-ph">';
      Object.keys(PH).forEach(function (k) {
        if (PH[k][1] !== g) return;
        h += '<button type="button" data-d="' + k + '" aria-label="' + esc(PH[k][0]) + '" title="' + esc(PH[k][0]) + '" style="background-image:url(kat/t-' + k + '.webp)"><span>' + esc(PH[k][0]) + '</span></button>';
      });
      h += '</div>';
    });
    h += '<div class="zk-grp">Klasik</div><div class="zk-dz">' + Object.keys(DESIGNS).map(function (k) { return '<button type="button" data-d="' + k + '">' + DESIGNS[k] + '</button>'; }).join('') + '</div>';
    h += '<div id="zk-colw"' + (PH[st.design] ? ' hidden' : '') + '><div class="zk-lab">Koulè</div><div class="zk-sws">' + Object.keys(COLORS).map(function (k) {
      return '<button type="button" data-c="' + k + '" aria-label="' + COLORS[k].n + '" title="' + COLORS[k].n + '" style="background:linear-gradient(135deg,' + COLORS[k].a + ',' + COLORS[k].b + ')"></button>';
    }).join('') + '</div></div>';
    return h;
  }
  function syncColors(b, st) { var w = b.querySelector('#zk-colw'); if (w) w.hidden = !!PH[st.design]; }

  function viewBuy(st) {
    var b = body(), info = S.info || DEF_INFO, t = tierOf(st.tier), logged = !!meUid();
    var closed = !info.open && !S.admin;
    var defName = ((me() || {}).displayName || '').toUpperCase().replace(/[^A-ZÀ-ÖØ-Ý' .-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 26);
    if (st.holder == null) st.holder = defName;
    b.innerHTML = '<h3>Kat Zetwal</h3><p class="zk-lead">Chwazi nivo, dizay ak koulè kat ou. Chak achat nan Shop la ba w yon rabè otomatik.</p>'
      + viewBar() + '<div class="zk-big" id="zk-pv"></div>'
      + '<div class="zk-lab">Nivo</div><div class="zk-tiers">' + info.tiers.map(function (x) {
        return '<button type="button" class="zk-tier' + (x.id === st.tier ? ' on' : '') + '" data-t="' + x.id + '"><b>' + esc(x.name) + '</b><span>−' + fmt(x.pct) + ' %</span><em>' + fmt(x.price) + ' pwen</em></button>';
      }).join('') + '</div>'
      + pickerHtml(st)
      + '<div class="zk-lab">Non sou kat la</div><input id="zk-h" class="zk-in2" maxlength="26" autocomplete="name" placeholder="NON OU" value="' + esc(st.holder) + '">'
      + '<div class="zk-sum" id="zk-sm"></div>'
      + '<div id="zk-cd"></div>'
      + '<label class="zk-ck"><input type="checkbox" id="zk-ack"><span>Mwen li kondisyon yo epi mwen dakò. Mwen konprann pwen yo ap soti nan kont mwen epi kat la pa remèt lajan.</span></label>'
      + '<div class="zk-act"><button type="button" class="zk-btn" id="zk-go" disabled></button></div><div class="zk-err" id="zk-er"></div>'
      + '<p class="zk-note">Apre w fin achte l, n ap mande w si w vle enprime kat la.</p>';
    function paint() {
      t = tierOf(st.tier);
      mountPv(b, function () { return { tier: st.tier, design: st.design, color: st.color, name: t.name, holder: st.holder || 'NON OU', number: '0000000000000000', pct: t.pct, months: info.months }; }, false);
      b.querySelector('#zk-sm').innerHTML = 'Kat <b>' + esc(t.name) + '</b> · <b>' + fmt(t.price) + ' pwen</b> · rabè <b>' + fmt(t.pct) + ' %</b> · valab ' + (info.months || 12) + ' mwa'
        + '<small>Kat la peye tèt li apre apeprè ' + fmt(breakEven(t)) + ' G achat nan Shop la.</small>';
      b.querySelector('#zk-cd').innerHTML = conditions(t, info);
      var go = b.querySelector('#zk-go'), ack = b.querySelector('#zk-ack').checked;
      if (!logged) { go.textContent = 'Konekte pou w achte'; go.disabled = false; }
      else if (closed) { go.textContent = 'Vant lan poko louvri'; go.disabled = true; }
      else { go.textContent = 'Achte kat la — ' + fmt(t.price) + ' pwen'; go.disabled = !ack || !(st.holder || '').trim(); }
      Array.prototype.forEach.call(b.querySelectorAll('[data-t]'), function (x) { x.classList.toggle('on', x.getAttribute('data-t') === st.tier); });
      Array.prototype.forEach.call(b.querySelectorAll('[data-d]'), function (x) { x.classList.toggle('on', x.getAttribute('data-d') === st.design); });
      Array.prototype.forEach.call(b.querySelectorAll('[data-c]'), function (x) { x.classList.toggle('on', x.getAttribute('data-c') === st.color); });
      syncColors(b, st);
    }
    paint();
    if (closed) b.querySelector('#zk-er').textContent = 'Kat yo poko louvri pou vant. Tounen byento.';
    else if (!info.open && S.admin) b.querySelector('#zk-er').textContent = 'Vant lan fèmen pou piblik la. Ou kapab achte pou fè yon tès (administratè).';
    Array.prototype.forEach.call(b.querySelectorAll('[data-t]'), function (x) { x.addEventListener('click', function () { st.tier = x.getAttribute('data-t'); paint(); }); });
    Array.prototype.forEach.call(b.querySelectorAll('[data-d]'), function (x) { x.addEventListener('click', function () { st.design = x.getAttribute('data-d'); paint(); }); });
    Array.prototype.forEach.call(b.querySelectorAll('[data-c]'), function (x) { x.addEventListener('click', function () { st.color = x.getAttribute('data-c'); paint(); }); });
    var hi = b.querySelector('#zk-h');
    hi.addEventListener('input', function () {
      var v = hi.value.toUpperCase().replace(/[^A-ZÀ-ÖØ-Ý' .-]/g, ''); if (v !== hi.value) hi.value = v; st.holder = v.replace(/\s+/g, ' ');
      if (PVM) mountPv(PVM.b, PVM.getO, PVM.flip);
      var go = b.querySelector('#zk-go'); if (logged && !closed) go.disabled = !b.querySelector('#zk-ack').checked || !st.holder.trim();
    });
    b.querySelector('#zk-ack').addEventListener('change', paint);
    b.querySelector('#zk-go').addEventListener('click', function () {
      if (!logged) { closeModal(); try { if (G.zOpenAuth) G.zOpenAuth('in'); } catch (e) {} return; }
      buy(st);
    });
  }

  var busy = false;
  function errTxt(e) {
    return { login: 'Konekte anvan.', closed: 'Vant lan poko louvri.', already: 'Ou gen deja yon kat aktif.', terms: 'Dakò ak kondisyon yo anvan.', holder: 'Non an dwe gen 2 a 26 lèt.',
      no_debit: 'Pwen yo pa t retire. Eseye ankò.', duplicate: 'Achte sa a deja anrejistre.', busy: 'Sèvè a okipe. Eseye ankò.', price: 'Pri a pa disponib.', tier: 'Nivo pa bon.',
      contact: 'Ekri non, nimewo telefòn ak kote pou nou livre l.', nocard: 'Ou pa gen kat aktif.', pending: 'Yon demann enpresyon deja ap trete.', locked: 'Kat la bloke apre demann enpresyon an.', path: 'Foto a pa valid. Eseye ankò.', note: 'Ekri yon rezon.' }[e] || 'Pa ka fini kounye a. Eseye ankò.';
  }
  async function spendPts(amount, reason, note) {
    if (!G.ZB || !G.ZB.pts) return { err: 'Sèvè pwen yo pa disponib kounye a.' };
    var d = await G.ZB.pts('charge', { amount: amount, reason: reason, note: note });
    if (d === null) return { err: 'Sèvè pwen yo pa disponib kounye a.' };
    if (d.error === 'annule') return { err: 'Operasyon an anile. Pa gen pwen ki retire.' };
    if (!d.ok || !d.txn) return { err: d.error === 'insufficient' ? 'Ou pa gen ase pwen. Achte pwen nan magazen an epi eseye ankò.' : 'Pwen yo pa t retire. Eseye ankò.' };
    return { txn: d.txn };
  }
  async function buy(st) {
    if (busy) return; busy = true;
    var b = body(), go = b.querySelector('#zk-go'), er = b.querySelector('#zk-er'), t = tierOf(st.tier);
    go.disabled = true; er.textContent = '';
    try {
      var sp = await spendPts(pts(t.price), 'carte', 'Kat ' + t.name);
      if (sp.err) { er.textContent = sp.err; go.disabled = false; return; }
      var r = null;
      try { r = (await sbc().rpc('card_buy', { p_tier: st.tier, p_design: st.design, p_color: st.color, p_holder: st.holder, p_txn: sp.txn, p_terms: { ack: true, v: 1, via: 'web' } })).data; } catch (e) {}
      if (!r || !r.ok) {
        try { await G.ZB.pts('refund', { txn: sp.txn }); } catch (e) {}
        er.textContent = errTxt(r && r.error) + (r && r.error !== 'no_debit' ? ' Pwen yo tounen sou kont ou.' : '');
        go.disabled = false; return;
      }
      await reload(); paintSection();
      viewDone();
    } finally { busy = false; }
  }

  function cardOf() { var c = card(); return c ? { tier: c.tier, design: c.design, color: c.color, name: c.name, holder: c.holder, number: c.number, pct: c.pct, exp: c.expires_at, photo: S.photoUrl || '' } : null; }

  function viewDone() {
    var b = body(), c = card(); if (!b || !c) return;
    b.innerHTML = '<h3>Kat ou prè ✓</h3><p class="zk-lead">Kat <b>' + esc(c.name) + '</b> aktif touswit. Rabè a aplike otomatikman sou pwodwi Zetwal nan Shop la.</p>'
      + viewBar() + '<div class="zk-big" id="zk-pv"></div>'
      + '<div class="zk-lab">Enprime kat la ?</div><p class="zk-lead">Ou ka resevwa kat la enprime (' + fmt((S.info || DEF_INFO).print_price) + ' pwen). Si w pa vle, kat vityèl la ase : ou toujou jwenn li nan Shop la.</p>'
      + '<div class="zk-act"><button type="button" class="zk-btn" id="zk-pr">Wi, mwen vle l enprime</button><button type="button" class="zk-btn zk-2" id="zk-ph">Mete foto pa m (+' + fmt((S.info || DEF_INFO).photo_price) + ' pwen)</button><button type="button" class="zk-btn zk-2" id="zk-no">Non, kat vityèl la ase</button></div>';
    mountPv(b, cardOf, true);
    b.querySelector('#zk-ph').addEventListener('click', viewPhoto);
    b.querySelector('#zk-pr').addEventListener('click', viewPrint);
    b.querySelector('#zk-no').addEventListener('click', function () { viewHome(); });
  }

  function viewPrint() {
    var b = body(), c = card(), info = S.info || DEF_INFO; if (!b || !c) return;
    var replace = c.print_status === 'delivered', price = replace ? info.print_replace_price : info.print_price;
    var nm = ((me() || {}).displayName || '').slice(0, 60);
    b.innerHTML = '<h3>Enprime kat la</h3><p class="zk-lead">' + (replace ? 'Yon lòt kopi enprime : ' : 'Enprime kat la : ') + '<b>' + fmt(price) + ' pwen</b>. Nou kontakte w pou konfime livrezon an. Apre demann nan, dizay an pa ka chanje ankò.</p>'
      + viewBar() + '<div class="zk-big" id="zk-pv"></div>'
      + '<div class="zk-lab">Non</div><input id="zk-n" class="zk-in2" maxlength="60" autocomplete="name" value="' + esc(nm) + '">'
      + '<div class="zk-lab">Telefòn</div><input id="zk-p" class="zk-in2" maxlength="30" inputmode="tel" autocomplete="tel" placeholder="+509…">'
      + '<div class="zk-lab">Kote pou nou livre l (oswa « M ap pran l nan magazen an »)</div><input id="zk-w" class="zk-in2" maxlength="160" autocomplete="street-address">'
      + '<div class="zk-act"><button type="button" class="zk-btn" id="zk-pg">Konfime — ' + fmt(price) + ' pwen</button><button type="button" class="zk-btn zk-2" id="zk-bk">Retounen</button></div><div class="zk-err" id="zk-er"></div>';
    mountPv(b, cardOf, false);
    b.querySelector('#zk-bk').addEventListener('click', viewHome);
    b.querySelector('#zk-pg').addEventListener('click', async function () {
      if (busy) return; var er = b.querySelector('#zk-er'), btn = this;
      var n = b.querySelector('#zk-n').value.trim(), p = b.querySelector('#zk-p').value.trim(), w = b.querySelector('#zk-w').value.trim();
      if (n.length < 2 || p.length < 6 || w.length < 2) { er.textContent = errTxt('contact'); return; }
      busy = true; btn.disabled = true; er.textContent = '';
      try {
        var sp = await spendPts(pts(price), 'carte-impression', 'Enpresyon kat');
        if (sp.err) { er.textContent = sp.err; btn.disabled = false; return; }
        var r = null;
        try { r = (await sbc().rpc('card_print_request', { p_txn: sp.txn, p_name: n, p_phone: p, p_where: w })).data; } catch (e) {}
        if (!r || !r.ok) {
          try { await G.ZB.pts('refund', { txn: sp.txn }); } catch (e) {}
          er.textContent = errTxt(r && r.error) + ' Pwen yo tounen sou kont ou.'; btn.disabled = false; return;
        }
        await reload(); paintSection(); viewHome(true);
      } finally { busy = false; }
    });
  }

  /* ───────── Photo personnelle (supplément payant, validation par l'admin) ───────── */
  function viewPhoto() {
    var b = body(), c = card(), info = S.info || DEF_INFO; if (!b || !c) return;
    if (c.print_status === 'requested' || c.print_status === 'ready') { viewHome(); return; }
    var needPay = c.photo_status === 'none' || c.photo_status === 'approved' || !c.photo_status, price = Number(info.photo_price) || 500;
    var W = 1280, H = 808, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    var im = null, st = { z: 1, x: .5, y: .5 }, dataUrl = '';
    b.innerHTML = '<h3>Foto pa m sou kat la</h3><p class="zk-lead">Mete yon foto ou (ou menm, fanmi, yon bèl kote…). ' + (needPay ? 'Sa koute <b>' + fmt(price) + ' pwen</b> anplis.' : 'Ou deja peye : voye yon lòt foto gratis.') + ' Zetwal verifye foto a anvan li parèt sou kat la ; si li pa apwouve, ou voye yon lòt gratis.</p>'
      + '<ul class="zk-lead" style="margin:0 0 6px 18px;padding:0"><li>Foto klè, san foto moun ki pa ou ak sa ki vulgè, vyolan oswa ki pa pou tout moun.</li><li>Foto a dwe pou ou oswa ou gen dwa itilize l.</li><li>Non ak nimewo kat la parèt sou foto a : pran yon foto ki gen espas nan anba.</li></ul>'
      + '<div class="zk-act"><label class="zk-btn" style="text-align:center;cursor:pointer">Chwazi yon foto<input type="file" id="zk-f" accept="image/*" hidden></label></div>'
      + viewBar() + '<div class="zk-big" id="zk-pv"></div>'
      + '<div id="zk-ctl" hidden><div class="zk-lab">Zoom</div><input type="range" id="zk-z" min="100" max="300" value="100" style="width:100%"><div class="zk-lab">Pozisyon orizontal</div><input type="range" id="zk-px" min="0" max="100" value="50" style="width:100%"><div class="zk-lab">Pozisyon vètikal</div><input type="range" id="zk-py" min="0" max="100" value="50" style="width:100%"></div>'
      + '<div class="zk-act"><button type="button" class="zk-btn" id="zk-sd" disabled>Voye pou validasyon' + (needPay ? ' — ' + fmt(price) + ' pwen' : '') + '</button><button type="button" class="zk-btn zk-2" id="zk-bk">Retounen</button></div><div class="zk-err" id="zk-er"></div>';
    function paintPv() { var o = cardOf(); o.photo = dataUrl || ''; mountPv(b, function () { return o; }, false); }
    function draw() {
      if (!im) return; var g = cv.getContext('2d'), iw = im.naturalWidth, ih = im.naturalHeight, sc = Math.max(W / iw, H / ih) * st.z, vw = W / sc, vh = H / sc;
      var sx = Math.max(0, Math.min(iw - vw, (iw - vw) * st.x)), sy = Math.max(0, Math.min(ih - vh, (ih - vh) * st.y));
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.drawImage(im, sx, sy, vw, vh, 0, 0, W, H);
      dataUrl = cv.toDataURL('image/jpeg', .86); paintPv();
    }
    paintPv();
    b.querySelector('#zk-f').addEventListener('change', function () {
      var f = this.files && this.files[0], er = b.querySelector('#zk-er'); er.textContent = '';
      if (!f) return; if (!/^image\//.test(f.type)) { er.textContent = 'Chwazi yon imaj.'; return; } if (f.size > 25 * 1024 * 1024) { er.textContent = 'Foto a two gwo.'; return; }
      var u = URL.createObjectURL(f), i = new Image();
      i.onload = function () { im = i; st = { z: 1, x: .5, y: .5 }; b.querySelector('#zk-z').value = 100; b.querySelector('#zk-px').value = 50; b.querySelector('#zk-py').value = 50; b.querySelector('#zk-ctl').hidden = false; b.querySelector('#zk-sd').disabled = false; draw(); URL.revokeObjectURL(u); };
      i.onerror = function () { er.textContent = 'Pa ka li foto sa a.'; };
      i.src = u;
    });
    [['#zk-z', 'z', 100], ['#zk-px', 'x', 100], ['#zk-py', 'y', 100]].forEach(function (a) { b.querySelector(a[0]).addEventListener('input', function () { st[a[1]] = Number(this.value) / a[2]; draw(); }); });
    b.querySelector('#zk-bk').addEventListener('click', viewHome);
    b.querySelector('#zk-sd').addEventListener('click', async function () {
      if (busy || !dataUrl) return; busy = true; var er = b.querySelector('#zk-er'), btn = this; btn.disabled = true; er.textContent = '';
      var path = '', sp = null;
      try {
        var uid = meUid(); if (!uid) { er.textContent = errTxt('login'); btn.disabled = false; return; }
        var blob = await new Promise(function (res) { cv.toBlob(res, 'image/jpeg', .86); }); if (!blob) { er.textContent = 'Pa ka prepare foto a.'; btn.disabled = false; return; }
        path = uid + '/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg';
        var up = await sbc().storage.from('card-photos').upload(path, blob, { contentType: 'image/jpeg', upsert: false });
        if (up.error) { er.textContent = 'Foto a pa t voye. Eseye ankò.'; btn.disabled = false; return; }
        var txn = null;
        if (needPay) { sp = await spendPts(pts(price), 'carte-photo', 'Foto pèsonèl sou kat'); if (sp.err) { er.textContent = sp.err; btn.disabled = false; try { await sbc().storage.from('card-photos').remove([path]); } catch (e) {} return; } txn = sp.txn; }
        var r = null; try { r = (await sbc().rpc('card_photo_submit', { p_txn: txn, p_path: path })).data; } catch (e) {}
        if (!r || !r.ok) {
          if (sp) { try { await G.ZB.pts('refund', { txn: sp.txn }); } catch (e) {} }
          try { await sbc().storage.from('card-photos').remove([path]); } catch (e) {}
          er.textContent = errTxt(r && r.error) + (sp && r && r.error !== 'no_debit' ? ' Pwen yo tounen sou kont ou.' : ''); btn.disabled = false; return;
        }
        await reload(); paintSection(); viewHome(); var h = body(); if (h) { var p = document.createElement('p'); p.className = 'zk-lead zk-ok'; p.textContent = 'Foto a voye ✓ Zetwal ap verifye l.'; var hh = h.querySelector('h3'); if (hh) hh.insertAdjacentElement('afterend', p); }
      } finally { busy = false; }
    });
  }

  function viewEdit() {
    var b = body(), c = card(); if (!b || !c) return;
    var st = { design: c.design, color: c.color };
    b.innerHTML = '<h3>Chanje dizay</h3><p class="zk-lead">Ou ka chanje dizay ak koulè gratis jiskaske ou mande enprime kat la.</p>' + viewBar() + '<div class="zk-big" id="zk-pv"></div>'
      + pickerHtml(st)
      + '<div class="zk-act"><button type="button" class="zk-btn" id="zk-sv">Sove</button><button type="button" class="zk-btn zk-2" id="zk-bk">Retounen</button></div><div class="zk-err" id="zk-er"></div>';
    function paint() {
      var o = cardOf(); o.design = st.design; o.color = st.color;
      mountPv(b, function () { return o; }, false);
      Array.prototype.forEach.call(b.querySelectorAll('[data-d]'), function (x) { x.classList.toggle('on', x.getAttribute('data-d') === st.design); });
      Array.prototype.forEach.call(b.querySelectorAll('[data-c]'), function (x) { x.classList.toggle('on', x.getAttribute('data-c') === st.color); });
      syncColors(b, st);
    }
    paint();
    Array.prototype.forEach.call(b.querySelectorAll('[data-d]'), function (x) { x.addEventListener('click', function () { st.design = x.getAttribute('data-d'); paint(); }); });
    Array.prototype.forEach.call(b.querySelectorAll('[data-c]'), function (x) { x.addEventListener('click', function () { st.color = x.getAttribute('data-c'); paint(); }); });
    b.querySelector('#zk-bk').addEventListener('click', viewHome);
    b.querySelector('#zk-sv').addEventListener('click', async function () {
      var er = b.querySelector('#zk-er'); this.disabled = true;
      var r = null; try { r = (await sbc().rpc('card_design', { p_design: st.design, p_color: st.color })).data; } catch (e) {}
      if (!r || !r.ok) { er.textContent = r && r.error === 'locked' ? 'Dizay an pa ka chanje ankò.' : 'Pa ka sove kounye a.'; this.disabled = false; return; }
      await reload(); paintSection(); viewHome();
    });
  }

  function viewHome(justPrinted) {
    var b = body(), c = card(); if (!b) return;
    if (!c) { viewBuy({ tier: 'vega', design: 'citadelle', color: 'bleu' }); return; }
    var info = S.info || DEF_INFO, sav = Number(S.mine.savings) || 0, n = Number(S.mine.orders) || 0;
    var exp = ''; try { exp = new Date(c.expires_at).toLocaleDateString('fr-FR', { timeZone: 'America/Port-au-Prince', day: '2-digit', month: '2-digit', year: 'numeric' }); } catch (e) { exp = c.expires_at; }
    var ps = c.print_status, pr = '';
    if (ps === 'requested') pr = '<p class="zk-lead zk-ok">Demann enpresyon ou resevwa. N ap kontakte w.</p>';
    else if (ps === 'ready') pr = '<p class="zk-lead zk-ok">Kat enprime ou prè. N ap kontakte w pou livrezon an.</p>';
    else if (ps === 'delivered') pr = '<p class="zk-lead">Kat enprime a livre.</p>';
    var pst = c.photo_status, phTxt = '';
    if (pst === 'pending') phTxt = '<p class="zk-lead zk-ok">Foto ou a ap tann validasyon Zetwal. Ou pral resevwa yon mesaj.</p>';
    else if (pst === 'approved') phTxt = '<p class="zk-lead zk-ok">Foto ou a apwouve ✓ Li sou kat la.</p>';
    else if (pst === 'rejected') phTxt = '<p class="zk-err">Foto a pa apwouve' + (c.photo_note ? ' : ' + esc(c.photo_note) : '') + '. Ou ka voye yon lòt gratis.</p>';
    b.innerHTML = '<h3>Kat mwen</h3>' + (justPrinted === true ? '<p class="zk-lead zk-ok">Demann enpresyon an anrejistre ✓</p>' : '')
      + viewBar() + '<div class="zk-big" id="zk-pv"></div>'
      + (c.status === 'suspended' ? '<p class="zk-err">Kat sa a sispann pou kounye a. Kontakte Zetwal.</p>' : '')
      + '<dl class="zk-kv"><dt>Nivo</dt><dd>' + esc(c.name) + ' · −' + fmt(c.applied_pct) + ' %</dd><dt>Valab jiska</dt><dd>' + esc(exp) + '</dd>'
      + '<dt>Ou ekonomize</dt><dd>' + fmt(sav) + ' G' + (n ? ' sou ' + n + ' kòmand' : '') + '</dd>'
      + '<dt>7 dènye jou</dt><dd>' + fmt(Number(S.mine.savings_week) || 0) + ' G</dd></dl><p class="zk-note">Touche kat la pou vire l epi wè QR a. Chak lendi ou resevwa yon mesaj ak sa w ekonomize.</p>' + pr + phTxt
      + '<div class="zk-act">'
      + (ps === 'none' ? '<button type="button" class="zk-btn zk-2" id="zk-ed">Chanje dizay / koulè</button>' : '')
      + (ps === 'none' || ps === 'delivered' ? '<button type="button" class="zk-btn zk-2" id="zk-ph">' + (pst === 'none' || !pst ? 'Mete foto pa m sou kat la — +' + fmt(info.photo_price) + ' pwen' : pst === 'approved' ? 'Chanje foto — +' + fmt(info.photo_price) + ' pwen' : 'Voye yon lòt foto (gratis)') + '</button>' : '')
      + (ps === 'none' || ps === 'delivered' ? '<button type="button" class="zk-btn" id="zk-pr">' + (ps === 'delivered' ? 'Yon lòt kopi enprime — ' + fmt(info.print_replace_price) + ' pwen' : 'Enprime kat la — ' + fmt(info.print_price) + ' pwen') + '</button>' : '')
      + '</div><p class="zk-note">Rabè a aplike otomatikman lè w peye nan Shop la (sèlman pwodwi Zetwal). Kat fidelite, pa yon kat bankè.</p>';
    mountPv(b, cardOf, true);
    var ed = b.querySelector('#zk-ed'); if (ed) ed.addEventListener('click', viewEdit);
    var phb = b.querySelector('#zk-ph'); if (phb) phb.addEventListener('click', viewPhoto);
    var pb = b.querySelector('#zk-pr'); if (pb) pb.addEventListener('click', viewPrint);
  }

  function viewGold() {
    var b = body(), g = S.gold; if (!b || !g) return;
    b.innerHTML = '<h3>Kat Gold mwen</h3><p class="zk-lead">Kat sa a rezève pou admin Zetwal yo. Li pa bay rabè epi li pa sèvi pou achte.</p>'
      + viewBar() + '<div class="zk-big" id="zk-pv"></div>'
      + '<label class="zk-lab" for="zk-gh">Non konplè ki sou kat la (45 lèt maksimòm)</label><input id="zk-gh" class="zk-in2" maxlength="45" autocomplete="off" value="' + esc(g.holder) + '"><p class="zk-note" id="zk-gm"></p>'
      + '<dl class="zk-kv"><dt>Nimewo</dt><dd>' + esc(grp(g.number)) + '</dd><dt>Valab</dt><dd>Tout tan</dd></dl>'
      + '<div class="zk-act"><button type="button" class="zk-btn zk-2" id="zk-nm">Kat fidelite nòmal</button></div>';
    mountPv(b, function () { return S.gold; }, true);
    var gh = b.querySelector('#zk-gh'), gm = b.querySelector('#zk-gm'), gt = null;
    gh.addEventListener('input', function () {
      var v = gh.value.toUpperCase().replace(/[^A-ZÀ-ÖØ-Ý' .-]/g, '').replace(/\s+/g, ' ');
      S.gold = Object.assign({}, S.gold, { holder: v || 'ADMIN ZETWAL' }); mountPv(b, function () { return S.gold; }, true);
      clearTimeout(gt); gt = setTimeout(async function () {
        var t = v.trim(); if (t.length < 2) { gm.textContent = 'Non an two kout.'; return; }
        try { var r = await sbc().rpc('gold_card_set_holder', { p_holder: t }); gm.textContent = r && r.data && r.data.ok ? 'Non an anrejistre ✓' : 'Non an pa valid (lèt, espas, apostwòf, tirè sèlman).'; } catch (e) { gm.textContent = 'Erè rezo.'; }
      }, 700);
    });
    b.querySelector('#zk-nm').addEventListener('click', function () { if (card()) viewHome(); else viewBuy({ tier: 'vega', design: 'citadelle', color: 'bleu' }); });
  }

  async function open() {
    var b = shell(); b.innerHTML = '<h3>Kat Zetwal</h3><p class="zk-lead">Chajman…</p>';
    await reload();
    if (!ov) return;
    if (S.admin && S.gold) viewGold(); else if (card()) viewHome(); else viewBuy({ tier: 'vega', design: 'citadelle', color: 'bleu' });
  }

  /* ───────── Section dans la page Shop ───────── */
  var sec = null, cyc = null;
  var SHOW = [['sirius', 'citadelle', 'bleu'], ['vega', 'nebuleuse', 'grenat'], ['polaris', 'marbre', 'emeraude'], ['sirius', 'marron', 'violet'], ['vega', 'baie', 'onyx'], ['polaris', 'artdeco', 'nacre'], ['sirius', 'cristal', 'bleu'], ['vega', 'ciel', 'grenat']];
  function paintSection() {
    if (!sec) return; var info = S.info || DEF_INFO, c = card(), idx = sec._i || 0;
    var host = sec.querySelector('.zk-prev'); if (!host) return;
    var o;
    if (c) o = cardOf(); else { var sh = SHOW[idx % SHOW.length], t = tierOf(sh[0]); o = { tier: sh[0], design: sh[1], color: sh[2], name: t.name, holder: 'NON OU', number: '0000000000000000', pct: t.pct, months: info.months }; }
    host.innerHTML = cardHtml(o, 'zk-tilt'); wireTilt(host);
    sec.querySelector('.zk-pills').innerHTML = info.tiers.map(function (x) { return '<span>' + esc(x.name) + ' · −' + fmt(x.pct) + ' %</span>'; }).join('');
    sec.querySelector('.zk-open').textContent = c ? 'Wè kat mwen' : (info.open ? 'Chwazi kat mwen' : 'Wè kat yo');
    sec.querySelector('.zk-sub').textContent = c ? 'Kat ' + c.name + ' aktif : rabè ' + fmt(c.applied_pct) + ' % sou pwodwi Zetwal yo.'
      : 'Achte yon kat yon sèl fwa, epi chak achat nan Shop la ba w yon rabè otomatik pandan ' + (info.months || 12) + ' mwa. Twa nivo, dizay wayal, ou chwazi koulè a.';
  }
  function mountSection() {
    css();
    if (document.getElementById('kat')) return;
    var anchor = document.getElementById('mande') || document.getElementById('zs-card'); if (!anchor || !anchor.parentNode) return;
    sec = document.createElement('section'); sec.className = 'zk-sec'; sec.id = 'kat';
    sec.innerHTML = '<div class="zk-ban"><div><h2>Kat Zetwal</h2><p class="zk-sub"></p><div class="zk-pills"></div><button type="button" class="zk-btn zk-open"></button></div><div class="zk-prev" aria-hidden="true"></div></div>';
    anchor.parentNode.insertBefore(sec, anchor);
    sec.querySelector('.zk-open').addEventListener('click', open);
    paintSection();
    if (!CALM) cyc = setInterval(function () { if (document.hidden || card() || !sec.isConnected) return; sec._i = (sec._i || 0) + 1; paintSection(); }, 4200);
    var hero = document.querySelector('#hero .tag');
    if (hero && !document.getElementById('zk-hero')) {
      var a = document.createElement('a'); a.id = 'zk-hero'; a.className = 'zk-pill'; a.href = '#kat'; a.textContent = '✦ Kat Zetwal : rabè sou chak achat';
      a.addEventListener('click', function (e) { var t = document.getElementById('kat'); if (t) { e.preventDefault(); t.scrollIntoView({ behavior: CALM ? 'auto' : 'smooth', block: 'center' }); } });
      hero.parentNode.insertBefore(a, hero.nextSibling);
    }
  }
  async function boot() {
    mountSection(); await reload(); paintSection();
    var last = meUid();
    setInterval(function () { var u = meUid(); if (u !== last) { last = u; reload().then(paintSection); } }, 2500);
    if (/[?&]kat=1\b/.test(location.search) || location.hash === '#kat-open') setTimeout(open, 600);
  }
  G.ZCard = { svg: svg, html: cardHtml, open: open, quote: quote, reload: reload, mine: function () { return card(); }, colors: COLORS, designs: DESIGNS };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(window);

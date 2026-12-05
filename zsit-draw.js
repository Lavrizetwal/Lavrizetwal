/* ══════════════════════════════════════════════════════════════
   ZETWAL — SITIYASYON JOUNEN AN : dessin (SVG) + explication
   Décode la situation compacte (zs_sit.spec) et dessine la scène de la caméra et la rangée de suspects.
   Aucun appel réseau. Les listes ci-dessous DOIVENT rester identiques à tools/gen_sitiyasyon.py.
   ══════════════════════════════════════════════════════════════ */
(function(){
'use strict';
var COL = ['red','white','black','green','yellow','blue','orange'];
var COLHEX = { red:'#d62828', white:'#f3f3f3', black:'#222', green:'#2a9d4a', yellow:'#f2c318', blue:'#2f6fd1', orange:'#f08a1c' };
var TYPES = ['sneaker','boot','sandal'];
var SKIN = ['#F1C7A0','#D9A06F','#B87848','#8A5530','#5E3A20'];
var HAIRS = ['short','long','bald','curly','bun'];
var HAIRC = ['#1b1b1b','#5a3a1e','#d9b45a','#8d8d8d'];
var TOPC = ['#3b6fb6','#c0392b','#2e8b57','#e0b100','#7d3c98','#f0f0f0','#e67e22','#16a085'];
var PANTS = ['#2c4a78','#3a3a3a','#8a7a55','#5b3f2a'];
var THEMES = ['bijou','phone','market','pharma'];
var KEYS = ['h','build','shoes','band','watch','tat'];
var SIDE = [null,'L','R'], BUILD = ['S','M','H'];
var P = 1.5;               /* pixels par cm */

function dec(a){
  return { skin:SKIN[a[0]], hair:HAIRS[a[1]], hairc:HAIRC[a[2]], topc:TOPC[a[3]], pants:PANTS[a[4]], glasses:!!a[5], h:a[6],
           build:BUILD[a[7]], shoes:[COL[a[8]], TYPES[a[9]]], band:SIDE[a[10]], watch:SIDE[a[11]], tat:SIDE[a[12]] };
}
function decode(sp){
  return { theme:THEMES[sp.t], clues:sp.k.map(function(i){ return KEYS[i]; }), culprit:dec(sp.p), suspects:sp.s.map(dec) };
}

function r1(x){ return Math.round(x * 10) / 10; }
function shade(hex, f){
  var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  function c(v){ return Math.max(0, Math.min(255, Math.round(v * f))); }
  return '#' + ((1 << 24) | (c(r) << 16) | (c(g) << 8) | c(b)).toString(16).slice(1);
}

/* Une personne, debout, de face. cx = centre, base = sol (y). culprit = cagoule + sweat noir (manches relevées). */
function fig(a, cx, base, culprit){
  var H = a.h * P, r = .0665 * H, top = base - H, cy = top + r, chin = top + 2 * r;
  var ysh = chin + .028 * H, yhip = base - .47 * H;
  var bw = a.build === 'S' ? .88 : a.build === 'H' ? 1.3 : 1;
  var Ws = .225 * H * bw, Wb = Ws * (1 + (bw - 1) * .35);
  var aw = .05 * H * (a.build === 'H' ? 1.1 : 1), yw = ysh + .34 * H;
  var lw = .085 * H * (.5 + .5 * bw);
  var s = '', skin = a.skin, topc = culprit ? '#15151a' : a.topc;
  var shoeH = a.shoes[1] === 'boot' ? .09 * H : a.shoes[1] === 'sandal' ? .03 * H : .05 * H;
  var sc = COLHEX[a.shoes[0]];
  /* cheveux longs derrière */
  if(!culprit && a.hair === 'long') s += '<rect x="' + r1(cx - r - 2) + '" y="' + r1(cy - r * .4) + '" width="' + r1(2 * r + 4) + '" height="' + r1(r * 2.6) + '" rx="' + r1(r * .5) + '" fill="' + a.hairc + '"/>';
  /* jambes */
  [-1, 1].forEach(function(sd){
    var x = sd < 0 ? cx - lw - 1 : cx + 1;
    s += '<rect x="' + r1(x) + '" y="' + r1(yhip - 2) + '" width="' + r1(lw) + '" height="' + r1(base - shoeH - yhip + 4) + '" fill="' + (culprit ? '#1d1d22' : a.pants) + '"/>';
  });
  /* chaussures */
  [-1, 1].forEach(function(sd){
    var sw = lw * 1.4, x = sd < 0 ? cx - lw - 1 - (sw - lw) * .7 : cx + 1 - (sw - lw) * .3, y = base - shoeH;
    if(a.shoes[1] === 'sandal'){
      s += '<rect x="' + r1(x) + '" y="' + r1(base - .013 * H) + '" width="' + r1(sw) + '" height="' + r1(.013 * H) + '" rx="2" fill="#4a3a2a"/>'
         + '<rect x="' + r1(x + 2) + '" y="' + r1(y + .006 * H) + '" width="' + r1(sw - 4) + '" height="' + r1(.02 * H) + '" rx="3" fill="' + skin + '"/>'
         + '<rect x="' + r1(x + sw * .25) + '" y="' + r1(y) + '" width="' + r1(sw * .14) + '" height="' + r1(.03 * H) + '" fill="' + sc + '"/>'
         + '<rect x="' + r1(x + sw * .6) + '" y="' + r1(y) + '" width="' + r1(sw * .14) + '" height="' + r1(.03 * H) + '" fill="' + sc + '"/>';
    } else if(a.shoes[1] === 'boot'){
      s += '<rect x="' + r1(x + 1) + '" y="' + r1(y) + '" width="' + r1(sw - 2) + '" height="' + r1(shoeH) + '" rx="4" fill="' + sc + '"/>'
         + '<rect x="' + r1(x - 1) + '" y="' + r1(base - .016 * H) + '" width="' + r1(sw + 2) + '" height="' + r1(.016 * H) + '" rx="2" fill="#2a2018"/>'
         + '<rect x="' + r1(x + 1) + '" y="' + r1(y) + '" width="' + r1(sw - 2) + '" height="' + r1(.012 * H) + '" fill="' + shade(sc, .7) + '"/>'
         + '<path d="M' + r1(cx + (sd < 0 ? -lw * .5 : lw * .5) - 1) + ' ' + r1(y + .02 * H) + 'h2M' + r1(cx + (sd < 0 ? -lw * .5 : lw * .5) - 1) + ' ' + r1(y + .04 * H) + 'h2" stroke="' + shade(sc, .55) + '" stroke-width="1.6"/>';
    } else {
      s += '<rect x="' + r1(x) + '" y="' + r1(y) + '" width="' + r1(sw) + '" height="' + r1(shoeH) + '" rx="' + r1(shoeH * .5) + '" fill="' + sc + '" stroke="' + shade(sc, .6) + '" stroke-width=".8"/>'
         + '<rect x="' + r1(x - .5) + '" y="' + r1(base - .014 * H) + '" width="' + r1(sw + 1) + '" height="' + r1(.014 * H) + '" rx="2" fill="' + (a.shoes[0] === 'white' ? '#d4d4d4' : '#f7f7f7') + '"/>'
         + '<path d="M' + r1(x + sw * .3) + ' ' + r1(y + shoeH * .25) + 'l' + r1(sw * .16) + ' 0M' + r1(x + sw * .3) + ' ' + r1(y + shoeH * .5) + 'l' + r1(sw * .16) + ' 0" stroke="' + shade(sc, .55) + '" stroke-width="1.2"/>';
    }
  });
  /* bras (peau) + manches */
  var sleeveEnd = ysh + (culprit ? .19 : .11) * H;
  [['L', cx - Ws / 2 - aw + 2], ['R', cx + Ws / 2 - 2]].forEach(function(A){
    var x = A[1];
    s += '<rect x="' + r1(x) + '" y="' + r1(ysh) + '" width="' + r1(aw) + '" height="' + r1(yw - ysh) + '" rx="' + r1(aw * .4) + '" fill="' + skin + '"/>'
       + '<circle cx="' + r1(x + aw / 2) + '" cy="' + r1(yw + .028 * H) + '" r="' + r1(.03 * H) + '" fill="' + skin + '"/>'
       + '<rect x="' + r1(x - 1) + '" y="' + r1(ysh) + '" width="' + r1(aw + 2) + '" height="' + r1(sleeveEnd - ysh) + '" rx="' + r1(aw * .4) + '" fill="' + topc + '"/>';
  });
  /* torse */
  s += '<path d="M' + r1(cx - Ws / 2) + ' ' + r1(ysh + 5) + 'q0 -5 5 -5h' + r1(Ws - 10) + 'q5 0 5 5L' + r1(cx + Wb / 2) + ' ' + r1(yhip) + 'L' + r1(cx - Wb / 2) + ' ' + r1(yhip) + 'Z" fill="' + topc + '"/>';
  if(culprit){
    s += '<path d="M' + r1(cx - Ws * .55) + ' ' + r1(ysh + 3) + 'q' + r1(Ws * .55) + ' ' + r1(-.09 * H) + ' ' + r1(Ws * 1.1) + ' 0q' + r1(-Ws * .55) + ' ' + r1(.045 * H) + ' ' + r1(-Ws * 1.1) + ' 0Z" fill="#101014"/>'
       + '<rect x="' + r1(cx - Ws * .3) + '" y="' + r1(yhip - .12 * H) + '" width="' + r1(Ws * .6) + '" height="' + r1(.07 * H) + '" rx="4" fill="#0d0d11"/>';
  } else {
    s += '<rect x="' + r1(cx - .018 * H) + '" y="' + r1(chin - 1) + '" width="' + r1(.036 * H) + '" height="' + r1(ysh - chin + 5) + '" fill="' + skin + '"/>';
  }
  /* indices sur les avant-bras */
  [['L', cx - Ws / 2 - aw + 2], ['R', cx + Ws / 2 - 2]].forEach(function(A){
    var sd = A[0], x = A[1];
    if(a.band === sd){
      var y0 = yw - .075 * H, hh = .1 * H;
      s += '<rect x="' + r1(x - 1.6) + '" y="' + r1(y0) + '" width="' + r1(aw + 3.2) + '" height="' + r1(hh) + '" rx="2" fill="#fbfbf6" stroke="#bdbdb2" stroke-width=".8"/>'
         + '<path d="M' + r1(x - 1.6) + ' ' + r1(y0 + hh * .3) + 'l' + r1(aw + 3.2) + ' ' + r1(-hh * .12) + 'M' + r1(x - 1.6) + ' ' + r1(y0 + hh * .62) + 'l' + r1(aw + 3.2) + ' ' + r1(-hh * .12) + '" stroke="#c9c9bd" stroke-width="1"/>';
    }
    if(a.watch === sd){
      var yy = yw - .03 * H;
      s += '<rect x="' + r1(x - 1) + '" y="' + r1(yy) + '" width="' + r1(aw + 2) + '" height="' + r1(.026 * H) + '" rx="2" fill="#1f2328"/>'
         + '<circle cx="' + r1(x + aw / 2) + '" cy="' + r1(yy + .013 * H) + '" r="' + r1(.016 * H) + '" fill="#e8e3c9" stroke="#444" stroke-width="1"/>';
    }
    if(a.tat === sd){
      var t0 = yw - .15 * H, zz = '', i;
      for(i = 0; i < 6; i++){ zz += (i ? 'L' : 'M') + r1(x + (i % 2 ? aw * .2 : aw * .8)) + ' ' + r1(t0 + i * .014 * H); }
      s += '<path d="' + zz + '" fill="none" stroke="#1d3557" stroke-width="2" stroke-linejoin="round"/>'
         + '<circle cx="' + r1(x + aw / 2) + '" cy="' + r1(t0 + .09 * H) + '" r="' + r1(aw * .22) + '" fill="#1d3557"/>';
    }
  });
  /* tête */
  if(culprit){
    s += '<circle cx="' + r1(cx) + '" cy="' + r1(cy) + '" r="' + r1(r + 1.5) + '" fill="#101014"/>'
       + '<rect x="' + r1(cx - r * .78) + '" y="' + r1(cy - r * .22) + '" width="' + r1(r * 1.56) + '" height="' + r1(r * .5) + '" rx="' + r1(r * .25) + '" fill="' + skin + '"/>'
       + '<circle cx="' + r1(cx - r * .33) + '" cy="' + r1(cy + r * .03) + '" r="' + r1(r * .11) + '" fill="#fff"/><circle cx="' + r1(cx + r * .33) + '" cy="' + r1(cy + r * .03) + '" r="' + r1(r * .11) + '" fill="#fff"/>'
       + '<circle cx="' + r1(cx - r * .31) + '" cy="' + r1(cy + r * .05) + '" r="' + r1(r * .055) + '" fill="#111"/><circle cx="' + r1(cx + r * .35) + '" cy="' + r1(cy + r * .05) + '" r="' + r1(r * .055) + '" fill="#111"/>'
       + '<path d="M' + r1(cx - r * .6) + ' ' + r1(cy - r * .22) + 'L' + r1(cx - r * .12) + ' ' + r1(cy - r * .08) + 'M' + r1(cx + r * .6) + ' ' + r1(cy - r * .22) + 'L' + r1(cx + r * .12) + ' ' + r1(cy - r * .08) + '" stroke="#111" stroke-width="1.6"/>';
  } else {
    s += '<circle cx="' + r1(cx - r) + '" cy="' + r1(cy + r * .1) + '" r="' + r1(r * .2) + '" fill="' + skin + '"/><circle cx="' + r1(cx + r) + '" cy="' + r1(cy + r * .1) + '" r="' + r1(r * .2) + '" fill="' + skin + '"/>'
       + '<circle cx="' + r1(cx) + '" cy="' + r1(cy) + '" r="' + r1(r) + '" fill="' + skin + '"/>';
    var hc = a.hairc;
    if(a.hair !== 'bald'){
      s += '<path d="M' + r1(cx - r - 1) + ' ' + r1(cy + r * .12) + 'A' + r1(r + 1) + ' ' + r1(r + 1) + ' 0 0 1 ' + r1(cx + r + 1) + ' ' + r1(cy + r * .12) + 'Q' + r1(cx) + ' ' + r1(cy - r * .62) + ' ' + r1(cx - r - 1) + ' ' + r1(cy + r * .12) + 'Z" fill="' + hc + '"/>';
      if(a.hair === 'curly'){ var q; for(q = 0; q < 6; q++){ s += '<circle cx="' + r1(cx - r + q * (2 * r / 5)) + '" cy="' + r1(cy - r * (q % 2 ? .95 : .8)) + '" r="' + r1(r * .26) + '" fill="' + hc + '"/>'; } }
      if(a.hair === 'bun'){ s += '<circle cx="' + r1(cx) + '" cy="' + r1(cy - r * 1.15) + '" r="' + r1(r * .36) + '" fill="' + hc + '"/>'; }
    }
    s += '<circle cx="' + r1(cx - r * .36) + '" cy="' + r1(cy + r * .1) + '" r="' + r1(r * .085) + '" fill="#222"/><circle cx="' + r1(cx + r * .36) + '" cy="' + r1(cy + r * .1) + '" r="' + r1(r * .085) + '" fill="#222"/>'
       + '<path d="M' + r1(cx - r * .3) + ' ' + r1(cy + r * .52) + 'q' + r1(r * .3) + ' ' + r1(r * .26) + ' ' + r1(r * .6) + ' 0" fill="none" stroke="#7a3b2a" stroke-width="1.4" stroke-linecap="round"/>';
    if(a.glasses){ s += '<circle cx="' + r1(cx - r * .36) + '" cy="' + r1(cy + r * .1) + '" r="' + r1(r * .3) + '" fill="none" stroke="#222" stroke-width="1.3"/><circle cx="' + r1(cx + r * .36) + '" cy="' + r1(cy + r * .1) + '" r="' + r1(r * .3) + '" fill="none" stroke="#222" stroke-width="1.3"/><path d="M' + r1(cx - r * .06) + ' ' + r1(cy + r * .1) + 'h' + r1(r * .12) + '" stroke="#222" stroke-width="1.3"/>'; }
  }
  return s;
}

function backdrop(theme){
  var s = '';
  if(theme === 'bijou'){
    s += '<rect x="26" y="228" width="190" height="124" fill="#2a3144"/><rect x="26" y="228" width="190" height="14" fill="#394058"/>'
       + '<path d="M26 228 L26 190 L216 190 L216 228Z" fill="#9fc3d433" stroke="#b9dbe9" stroke-width="2"/>'
       + '<path d="M70 190 l22 22 l-8 16 M150 190 l-14 24 l18 14 M110 190 l6 30" stroke="#e8f6fb" stroke-width="1.2" fill="none"/>'
       + '<ellipse cx="66" cy="214" rx="7" ry="13" fill="#15151c"/><ellipse cx="116" cy="214" rx="7" ry="13" fill="#15151c"/><ellipse cx="170" cy="214" rx="7" ry="13" fill="#15151c"/>'
       + '<circle cx="66" cy="204" r="3.4" fill="#f5e27a"/><circle cx="116" cy="203" r="3.4" fill="#dfe8f5"/><circle cx="170" cy="204" r="3.4" fill="#f5e27a"/>'
       + '<text x="121" y="300" fill="#8e98b4" font-size="15" text-anchor="middle" font-family="Georgia,serif" letter-spacing="3">BIJOUTERIE</text>';
  } else if(theme === 'phone'){
    s += '<rect x="26" y="172" width="196" height="6" fill="#394058"/><rect x="26" y="250" width="196" height="6" fill="#394058"/>';
    var i; for(i = 0; i < 5; i++){ s += '<rect x="' + (38 + i * 38) + '" y="132" width="22" height="40" rx="3" fill="#0e1118" stroke="#6f7ea6"/><rect x="' + (38 + i * 38) + '" y="210" width="22" height="40" rx="3" fill="#0e1118" stroke="#6f7ea6"/>'; }
    s += '<path d="M30 258 L120 300 L214 262" stroke="#e8f6fb" stroke-width="1.2" fill="none"/><text x="124" y="330" fill="#8e98b4" font-size="15" text-anchor="middle" font-family="Georgia,serif" letter-spacing="3">TELEFÒN</text>';
  } else if(theme === 'market'){
    s += '<path d="M20 150h210l-14 36H34Z" fill="#c0392b"/><path d="M52 150l-10 36M92 150l-6 36M132 150l-2 36M172 150l2 36M210 150l6 36" stroke="#f3e9d0" stroke-width="7"/>'
       + '<rect x="34" y="260" width="180" height="90" fill="#5a4630"/><rect x="34" y="260" width="180" height="10" fill="#7a6040"/>'
       + '<circle cx="70" cy="252" r="9" fill="#e67e22"/><circle cx="94" cy="250" r="9" fill="#e67e22"/><circle cx="130" cy="252" r="9" fill="#f2c318"/><circle cx="156" cy="250" r="9" fill="#2a9d4a"/><circle cx="182" cy="252" r="9" fill="#d62828"/>';
  } else {
    s += '<rect x="26" y="150" width="196" height="6" fill="#394058"/><rect x="26" y="226" width="196" height="6" fill="#394058"/>';
    var j; for(j = 0; j < 6; j++){ s += '<rect x="' + (36 + j * 30) + '" y="' + (112 + (j % 2) * 4) + '" width="14" height="38" rx="3" fill="' + (j % 2 ? '#3b6fb6' : '#e0b100') + '"/><rect x="' + (36 + j * 30) + '" y="' + (188 + (j % 3) * 2) + '" width="14" height="38" rx="3" fill="' + (j % 2 ? '#d62828' : '#2a9d4a') + '"/>'; }
    s += '<rect x="82" y="60" width="84" height="40" rx="8" fill="#0f5132"/><path d="M124 66v28M110 80h28" stroke="#9bf0b9" stroke-width="7"/>';
  }
  return s;
}

/* Scène caméra. sp = spec décodée. */
function scene(d, seed){
  var W = 620, Hh = 400, base = 372, c = d.culprit;
  function yy(h){ return base - h * P; }
  var s = '<svg viewBox="0 0 ' + W + ' ' + Hh + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Kamera sekirite" style="display:block;width:100%;height:auto;background:#0b111f;border-radius:10px">'
    + '<defs><linearGradient id="zsw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3d4864"/><stop offset="1" stop-color="#202a42"/></linearGradient>'
    + '<radialGradient id="zsv" cx=".5" cy=".5" r=".75"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient></defs>'
    + '<rect width="' + W + '" height="' + base + '" fill="url(#zsw)"/><rect y="' + base + '" width="' + W + '" height="' + (Hh - base) + '" fill="#161c2c"/>';
  s += backdrop(d.theme);
  /* règle murale */
  var h;
  for(h = 150; h <= 190; h += 5){
    var y = r1(yy(h)), big = (h % 10 === 0);
    s += '<line x1="' + (big ? 470 : 500) + '" y1="' + y + '" x2="600" y2="' + y + '" stroke="#dfe6f5" stroke-opacity="' + (big ? .85 : .5) + '" stroke-width="' + (big ? 1.4 : 1) + '"/>';
    if(h % 20 === 10 || h === 150){ s += ''; }
  }
  [150, 170, 190].forEach(function(v){ s += '<text x="462" y="' + r1(yy(v) + 4) + '" fill="#e6ecfa" font-size="14" text-anchor="end" font-family="system-ui,sans-serif">' + v + ' cm</text>'; });
  for(h = 150; h <= 190; h += 10){ s += '<line x1="236" y1="' + r1(yy(h)) + '" x2="470" y2="' + r1(yy(h)) + '" stroke="#dfe6f5" stroke-opacity=".16" stroke-dasharray="3 5"/>'; }
  s += fig(c, 320, base, true);
  /* éclats de verre au sol */
  s += '<path d="M60 384l22-5 8 7zM110 388l14-6 10 6zM180 382l12-4 6 7z" fill="#bfe3f0" fill-opacity=".7"/>';
  /* surimpression caméra */
  var hh = 2 + (seed % 3), mm = 10 + (seed * 7) % 50, ss = 5 + (seed * 13) % 54;
  function z(n){ return (n < 10 ? '0' : '') + n; }
  s += '<rect width="' + W + '" height="' + Hh + '" fill="url(#zsv)"/>'
     + '<circle cx="34" cy="34" r="9" fill="#e11d2e"/><text x="52" y="42" fill="#fff" font-size="26" font-weight="700" font-family="system-ui,sans-serif">REC</text>'
     + '<text x="34" y="74" fill="#fff" font-size="24" font-family="ui-monospace,Menlo,monospace">' + z(hh) + ':' + z(mm) + ':' + z(ss) + '</text>'
     + '<path d="M10 54V10h44M' + (W - 54) + ' 10h44v44M10 ' + (Hh - 54) + 'v44h44M' + (W - 54) + ' ' + (Hh - 10) + 'h44v-44" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="3"/></svg>';
  return s;
}

/* Rangée de suspects. opts: { sel, ok, bad, line (hauteur du coupable à tracer) } */
function lineup(d, opts){
  opts = opts || {};
  var n = d.suspects.length, SW = 112, L = 44, base = 316, top = 14, Wd = L + n * SW + 8, Hd = base + 44;
  function yy(h){ return base - h * P; }
  var s = '<svg viewBox="0 0 ' + Wd + ' ' + Hd + '" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="Suspè yo" style="display:block;width:100%;max-width:' + Wd + 'px;min-width:' + Math.min(Wd, 78 * n + 40) + 'px;height:auto;background:#1a2340;border-radius:10px">'
    + '<rect x="0" y="' + base + '" width="' + Wd + '" height="' + (Hd - base) + '" fill="#121a31"/>';
  var h;
  for(h = 150; h <= 190; h += 5){
    var big = (h % 10 === 0), y = r1(yy(h));
    s += '<line x1="' + L + '" y1="' + y + '" x2="' + (Wd - 6) + '" y2="' + y + '" stroke="#dfe6f5" stroke-opacity="' + (big ? .38 : .16) + '" stroke-width="1"/>';
  }
  [150, 170, 190].forEach(function(v){ s += '<text x="' + (L - 6) + '" y="' + r1(yy(v) + 4) + '" fill="#cfd7ee" font-size="12" text-anchor="end" font-family="system-ui,sans-serif">' + v + '</text>'; });
  if(opts.line){ s += '<line x1="' + L + '" y1="' + r1(yy(opts.line)) + '" x2="' + (Wd - 6) + '" y2="' + r1(yy(opts.line)) + '" stroke="#f0d98a" stroke-width="2" stroke-dasharray="7 5"/>'; }
  d.suspects.forEach(function(p, i){
    var cx = L + i * SW + SW / 2, st = '';
    if(opts.ok === i) st = '<rect x="' + (cx - SW / 2 + 4) + '" y="' + (top - 6) + '" width="' + (SW - 8) + '" height="' + (Hd - top - 4) + '" rx="10" fill="#2a9d4a" fill-opacity=".22" stroke="#34d399" stroke-width="2.5"/>';
    else if(opts.bad === i) st = '<rect x="' + (cx - SW / 2 + 4) + '" y="' + (top - 6) + '" width="' + (SW - 8) + '" height="' + (Hd - top - 4) + '" rx="10" fill="#d62828" fill-opacity=".18" stroke="#ff8a80" stroke-width="2.5"/>';
    else if(opts.sel === i) st = '<rect x="' + (cx - SW / 2 + 4) + '" y="' + (top - 6) + '" width="' + (SW - 8) + '" height="' + (Hd - top - 4) + '" rx="10" fill="#f0d98a" fill-opacity=".14" stroke="#f0d98a" stroke-width="2.5"/>';
    s += '<g data-i="' + i + '" style="cursor:pointer">' + st + fig(p, cx, base, false)
       + '<rect x="' + (cx - SW / 2) + '" y="0" width="' + SW + '" height="' + Hd + '" fill="transparent"/>'
       + '<circle cx="' + cx + '" cy="' + (base + 24) + '" r="14" fill="#dfe6f5"/><text x="' + cx + '" y="' + (base + 30) + '" text-anchor="middle" font-size="17" font-weight="700" fill="#1a2340" font-family="system-ui,sans-serif">' + String.fromCharCode(65 + i) + '</text></g>';
  });
  return s + '</svg>';
}

/* ── Textes ─────────────────────────────────────────────────── */
var TX = {
  ht:{ h:'wotè', build:'kò', shoes:'soulye', band:'pansman', watch:'mont', tat:'tatwaj',
       S:'mens', M:'nòmal', H:'gwo', L:'sou bò goch imaj la', R:'sou bò dwat imaj la', none:'pa gen',
       red:'wouj', white:'blan', black:'nwa', green:'vèt', yellow:'jòn', blue:'ble', orange:'zoranj', sneaker:'tenis', boot:'bòt', sandal:'sandal',
       isT:'Vòlè a se', has:'Li gen', but:'men', diff:'diferan', s0:'Rad yo ka chanje : se sa ki rete sou kò a ki konte.' },
  fr:{ h:'taille', build:'corpulence', shoes:'chaussures', band:'pansement', watch:'montre', tat:'tatouage',
       S:'mince', M:'moyenne', H:'forte', L:'côté gauche de l\'image', R:'côté droit de l\'image', none:'aucun',
       red:'rouges', white:'blanches', black:'noires', green:'vertes', yellow:'jaunes', blue:'bleues', orange:'orange', sneaker:'baskets', boot:'bottes', sandal:'sandales',
       isT:'Le voleur est', has:'Il a', but:'mais', diff:'différent', s0:'Les vêtements peuvent changer : seul ce qui reste sur le corps compte.' },
  en:{ h:'height', build:'build', shoes:'shoes', band:'bandage', watch:'watch', tat:'tattoo',
       S:'slim', M:'average', H:'heavy', L:'left side of the image', R:'right side of the image', none:'none',
       red:'red', white:'white', black:'black', green:'green', yellow:'yellow', blue:'blue', orange:'orange', sneaker:'sneakers', boot:'boots', sandal:'sandals',
       isT:'The thief is', has:'They have', but:'but', diff:'different', s0:'Clothes can change: only what stays on the body counts.' }
};
function tx(lang){ return TX[lang] || TX.en; }
function val(T, k, v){
  if(k === 'h') return v + ' cm';
  if(k === 'build') return T[v];
  if(k === 'shoes') return T[v[1]] + ' ' + T[v[0]];
  return v ? T[v] : T.none;
}
function same(k, a, b){ return k === 'shoes' ? (a[0] === b[0] && a[1] === b[1]) : a === b; }
/* Explication : indices du coupable + pourquoi chaque autre suspect est écarté. */
function explain(d, ans, lang){
  var T = tx(lang), c = d.culprit, out = { hint:T.s0, lines:[], head:'' };
  out.head = T.isT + ' ' + String.fromCharCode(65 + ans) + ' — ' + d.clues.map(function(k){ return T[k] + ' : ' + val(T, k, c[k]); }).join(' · ');
  d.suspects.forEach(function(p, i){
    if(i === ans) return;
    var k = d.clues.filter(function(kk){ return !same(kk, p[kk], c[kk]); })[0];
    if(k) out.lines.push(String.fromCharCode(65 + i) + ' : ' + T[k] + ' ' + T.diff + ' (' + val(T, k, p[k]) + ')');
  });
  return out;
}
function hintKeys(d, lang){ var T = tx(lang); return d.clues.map(function(k){ return T[k]; }).join(', '); }


/* ══════════════ Autres types de situations ══════════════ */
var NAMES = ['Jan','Mari','Pòl','Rozmina','Lukas','Fedlin','Wilner','Ketlin'];
var AVC = ['#3b6fb6','#c0392b','#2e8b57','#e0b100','#7d3c98','#e67e22','#16a085','#d35476'];
var OCOL = ['#d62828','#2f6fd1','#2a9d4a','#f2c318','#7d3c98','#f08a1c'];
var DCOL = ['#d62828','#f08a1c','#2f6fd1','#1fa3a3','#2a9d4a','#9acd32','#7d3c98','#e75480'];
var TT = {
  ht:{ oddQ:'Ki sa ki pa menm ak lòt yo ?', oddT:'Gade byen fòm yo', liarT:'Istwa a', rankT:'Endis yo', diffT:'Avan ak apre', diffQ:'Ki objè ki chanje ?',
       liarRule:function(T,n){ return 'Egzakteman ' + T + ' sou ' + n + ' deklarasyon yo vre. Lòt yo se manti.'; },
       th:['Yon vaz kraze nan salon an.','Gato a disparèt sou tab la.','Limyè a rete limen nan lanwit.','Pòt galeri a rete louvri.','Boutèy dlo a vide nan frijidè a.','Kaye a gen yon dechire.'],
       thq:['Ki moun ki kraze l ?','Ki moun ki manje l ?','Ki moun ki bliye etenn li ?','Ki moun ki bliye fèmen l ?','Ki moun ki bwè l ?','Ki moun ki dechire l ?'],
       isIt:function(N){ return 'Se ' + N + ' ki fè l.'; }, notIt:function(N){ return 'Se pa ' + N + ' ki fè l.'; }, notMe:'Se pa mwen ki fè l.',
       rth:['Se yon liy devan labank la.','Se yon kous nan lari a.','Se yon liy nan mache a.','Se yon ranje sou ban an.'],
       rq:function(k){ return 'Ki moun ki nan pozisyon ' + k + ' (1 = premye) ?'; },
       cl:[function(a,b){ return a + ' pi devan ' + b + '.'; }, function(a,b){ return a + ' dirèkteman devan ' + b + '.'; }, function(a,k){ return a + ' nan pozisyon ' + k + '.'; },
           function(a){ return a + ' pa premye.'; }, function(a){ return a + ' pa dènye.'; }, function(a,b){ return a + ' ak ' + b + ' pa kole.'; },
           function(a,b){ return 'Gen egzakteman yon moun ant ' + a + ' ak ' + b + ', ' + a + ' devan.'; }],
       at:['fòm','koulè','ranpli','oryantasyon','kantite pwen'], cn:['wouj','ble','vèt','jòn','mòv','zoranj'], fl:['plen','vid'], rt:['0°','90°','180°','270°'],
       mk:function(n){ return n + ' pwen'; }, sh:['triyang','flèch','demi-wonn','ègzat L','etwal','kare koupe'],
       odd:function(L,at,v,w){ return 'Tout lòt yo gen ' + at + ' : ' + v + '. ' + L + ' gen ' + at + ' : ' + w + '.'; },
       liarH:function(X,T){ return 'Si ' + X + ' se koupab la, egzakteman ' + T + ' deklarasyon vre.'; }, vre:' vre',
       rankH:function(X,k){ return X + ' nan pozisyon ' + k + ' nan tout lòd posib yo.'; }, rankEx:'Yon lòd posib :',
       dm:'dispari', dc:'chanje koulè', ds:'chanje fòm', dz:'pi piti', dh:function(i,w){ return 'Objè ' + i + ' ' + w + '.'; }, av:'Avan', ap:'Apre' },
  fr:{ oddQ:'Lequel n\'est pas comme les autres ?', oddT:'Observe bien les formes', liarT:'L\'histoire', rankT:'Les indices', diffT:'Avant et après', diffQ:'Quel objet a changé ?',
       liarRule:function(T,n){ return 'Exactement ' + T + ' déclaration(s) sur ' + n + ' sont vraies. Les autres sont des mensonges.'; },
       th:['Un vase est cassé dans le salon.','Le gâteau a disparu de la table.','La lumière est restée allumée toute la nuit.','La porte de la véranda est restée ouverte.','La bouteille d\'eau est vide dans le frigo.','Le cahier est déchiré.'],
       thq:['Qui l\'a cassé ?','Qui l\'a mangé ?','Qui a oublié de l\'éteindre ?','Qui a oublié de la fermer ?','Qui l\'a bue ?','Qui l\'a déchiré ?'],
       isIt:function(N){ return 'C\'est ' + N + '.'; }, notIt:function(N){ return 'Ce n\'est pas ' + N + '.'; }, notMe:'Ce n\'est pas moi.',
       rth:['C\'est une file devant la banque.','C\'est une course dans la rue.','C\'est une file au marché.','C\'est une rangée sur le banc.'],
       rq:function(k){ return 'Qui est à la position ' + k + ' (1 = premier) ?'; },
       cl:[function(a,b){ return a + ' est devant ' + b + '.'; }, function(a,b){ return a + ' est juste devant ' + b + '.'; }, function(a,k){ return a + ' est à la position ' + k + '.'; },
           function(a){ return a + ' n\'est pas premier.'; }, function(a){ return a + ' n\'est pas dernier.'; }, function(a,b){ return a + ' et ' + b + ' ne sont pas côte à côte.'; },
           function(a,b){ return 'Il y a exactement une personne entre ' + a + ' et ' + b + ', ' + a + ' devant.'; }],
       at:['forme','couleur','remplissage','orientation','nombre de points'], cn:['rouge','bleu','vert','jaune','violet','orange'], fl:['plein','vide'], rt:['0°','90°','180°','270°'],
       mk:function(n){ return n + ' point(s)'; }, sh:['triangle','flèche','demi-disque','équerre L','étoile','carré à encoche'],
       odd:function(L,at,v,w){ return 'Tous les autres ont ' + at + ' : ' + v + '. ' + L + ' a ' + at + ' : ' + w + '.'; },
       liarH:function(X,T){ return 'Si ' + X + ' est le coupable, exactement ' + T + ' déclaration(s) sont vraies.'; }, vre:' vraie(s)',
       rankH:function(X,k){ return X + ' est à la position ' + k + ' dans tous les ordres possibles.'; }, rankEx:'Un ordre possible :',
       dm:'a disparu', dc:'a changé de couleur', ds:'a changé de forme', dz:'est plus petit', dh:function(i,w){ return 'L\'objet ' + i + ' ' + w + '.'; }, av:'Avant', ap:'Après' },
  en:{ oddQ:'Which one is not like the others?', oddT:'Look closely at the shapes', liarT:'The story', rankT:'The clues', diffT:'Before and after', diffQ:'Which object changed?',
       liarRule:function(T,n){ return 'Exactly ' + T + ' of the ' + n + ' statements are true. The others are lies.'; },
       th:['A vase is broken in the living room.','The cake vanished from the table.','The light stayed on all night.','The porch door was left open.','The water bottle in the fridge is empty.','The notebook is torn.'],
       thq:['Who broke it?','Who ate it?','Who forgot to turn it off?','Who forgot to close it?','Who drank it?','Who tore it?'],
       isIt:function(N){ return 'It was ' + N + '.'; }, notIt:function(N){ return 'It was not ' + N + '.'; }, notMe:'It was not me.',
       rth:['A line in front of the bank.','A race down the street.','A line at the market.','A row on the bench.'],
       rq:function(k){ return 'Who is in position ' + k + ' (1 = first)?'; },
       cl:[function(a,b){ return a + ' is ahead of ' + b + '.'; }, function(a,b){ return a + ' is right in front of ' + b + '.'; }, function(a,k){ return a + ' is in position ' + k + '.'; },
           function(a){ return a + ' is not first.'; }, function(a){ return a + ' is not last.'; }, function(a,b){ return a + ' and ' + b + ' are not next to each other.'; },
           function(a,b){ return 'Exactly one person stands between ' + a + ' and ' + b + ', with ' + a + ' in front.'; }],
       at:['shape','color','fill','orientation','number of dots'], cn:['red','blue','green','yellow','purple','orange'], fl:['solid','hollow'], rt:['0°','90°','180°','270°'],
       mk:function(n){ return n + ' dot(s)'; }, sh:['triangle','arrow','half disc','L bracket','star','notched square'],
       odd:function(L,at,v,w){ return 'All the others have ' + at + ': ' + v + '. ' + L + ' has ' + at + ': ' + w + '.'; },
       liarH:function(X,T){ return 'If ' + X + ' is guilty, exactly ' + T + ' statement(s) are true.'; }, vre:' true',
       rankH:function(X,k){ return X + ' is in position ' + k + ' in every possible order.'; }, rankEx:'One possible order:',
       dm:'is missing', dc:'changed color', ds:'changed shape', dz:'is smaller', dh:function(i,w){ return 'Object ' + i + ' ' + w + '.'; }, av:'Before', ap:'After' }
};
function T2(l){ return TT[l] || TT.en; }
function rotp(deg){ return 'rotate(' + deg + ')'; }

/* Intrus : formes. a = [shape,color,fill,rot,marks] */
function glyph(a, cx, cy, k){
  var P = ['M0 -20L18 16L-18 16Z','M-18 -6H2V-16L20 0L2 16V6H-18Z','M-18 10A18 18 0 0 1 18 10Z','M-16 -18H-4V6H16V18H-16Z','','M-16 -16H4V-4H16V16H-16Z'][a[0]], col = OCOL[a[1]];
  if(a[0] === 4){ var i, d = ''; for(i = 0; i < 10; i++){ var rr = i % 2 ? 9 : 20, an = -Math.PI / 2 + i * Math.PI / 5; d += (i ? 'L' : 'M') + r1(rr * Math.cos(an)) + ' ' + r1(rr * Math.sin(an)); } P = d + 'Z'; }
  var s = '<g transform="translate(' + cx + ' ' + cy + ') scale(' + k + ') ' + rotp(a[3] * 90) + '">'
        + '<path d="' + P + '" fill="' + (a[2] ? 'none' : col) + '" stroke="' + col + '" stroke-width="' + (a[2] ? 4 : 1.5) + '" stroke-linejoin="round"/>';
  var m = a[4] + 1, j;
  for(j = 0; j < m; j++){ s += '<circle cx="' + r1((j - (m - 1) / 2) * 8) + '" cy="2" r="2.6" fill="' + (a[2] ? col : '#fff') + '" stroke="#111" stroke-opacity=".5" stroke-width=".7"/>'; }
  return s + '</g>';
}
function optsSvgGrid(d, o, cell, cols, cellFn, aria){
  var n = d.n, rows = Math.ceil(n / cols), W = cols * cell + 16, H = rows * (cell + 26) + 10;
  var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="' + aria + '" style="display:block;width:100%;max-width:' + W + 'px;height:auto;background:#1a2340;border-radius:10px">', i;
  for(i = 0; i < n; i++){
    var cx = 8 + (i % cols) * cell + cell / 2, cy = 8 + Math.floor(i / cols) * (cell + 26) + cell / 2, st = '', x0 = cx - cell / 2 + 3, y0 = cy - cell / 2 + 1;
    var fillc = o.ok === i ? ['#2a9d4a', '#34d399'] : o.bad === i ? ['#d62828', '#ff8a80'] : o.sel === i ? ['#f0d98a', '#f0d98a'] : null;
    if(fillc) st = '<rect x="' + x0 + '" y="' + y0 + '" width="' + (cell - 6) + '" height="' + (cell + 22) + '" rx="10" fill="' + fillc[0] + '" fill-opacity=".2" stroke="' + fillc[1] + '" stroke-width="2.5"/>';
    s += '<g data-i="' + i + '" style="cursor:pointer">' + st + cellFn(i, cx, cy)
       + '<circle cx="' + cx + '" cy="' + (cy + cell / 2 + 10) + '" r="12" fill="#dfe6f5"/><text x="' + cx + '" y="' + (cy + cell / 2 + 15) + '" text-anchor="middle" font-size="14" font-weight="700" fill="#1a2340" font-family="system-ui,sans-serif">' + (i + 1) + '</text>'
       + '<rect x="' + x0 + '" y="' + y0 + '" width="' + (cell - 6) + '" height="' + (cell + 22) + '" fill="transparent"/></g>';
  }
  return s + '</svg>';
}

/* Changement : objets sur une étagère. it = [icon, color, size(1|0)] */
function item(it, cx, base){
  var c = DCOL[it[1]], k = it[2] ? 1 : .68, s = '<g transform="translate(' + cx + ' ' + base + ') scale(' + k + ')">';
  switch(it[0]){
    case 0: s += '<circle cx="0" cy="-20" r="19" fill="' + c + '"/><path d="M0 -38q2 -9 10 -10" stroke="#2a6a2a" stroke-width="3" fill="none"/>'; break;
    case 1: s += '<rect x="-9" y="-50" width="18" height="50" rx="5" fill="' + c + '"/><rect x="-4" y="-62" width="8" height="14" fill="' + c + '"/><rect x="-5" y="-66" width="10" height="5" fill="#ddd"/>'; break;
    case 2: s += '<path d="M-17 -34H17L13 0H-13Z" fill="' + c + '"/><path d="M17 -28q16 2 12 16q-3 8 -14 6" fill="none" stroke="' + c + '" stroke-width="4"/>'; break;
    case 3: s += '<rect x="-22" y="-34" width="44" height="34" fill="' + c + '"/><path d="M-22 -34L-14 -42H30L22 -34M0 -34V0" stroke="#0003" stroke-width="2" fill="none"/>'; break;
    case 4: s += '<path d="M0 -58L18 0H-18Z" fill="' + c + '"/><path d="M-8 -22H8" stroke="#0003" stroke-width="3"/>'; break;
    default: s += '<rect x="-16" y="-44" width="32" height="44" rx="8" fill="' + c + '" fill-opacity=".85"/><rect x="-12" y="-52" width="24" height="9" rx="2" fill="#bbb"/>';
  }
  return s + '</g>';
}
function shelf(arr, W, withNums, o){
  var n = arr.length, step = (W - 20) / n, base = 86, s = '<svg viewBox="0 0 ' + W + ' 112" xmlns="http://www.w3.org/2000/svg" style="display:block;width:100%;height:auto;background:#1a2340;border-radius:10px">'
    + '<rect x="6" y="' + base + '" width="' + (W - 12) + '" height="8" rx="3" fill="#7a6040"/>', i;
  for(i = 0; i < n; i++){
    var cx = 10 + step * i + step / 2;
    if(withNums){
      var st = '', col = o && (o.ok === i ? ['#2a9d4a', '#34d399'] : o.bad === i ? ['#d62828', '#ff8a80'] : o.sel === i ? ['#f0d98a', '#f0d98a'] : null);
      if(col) st = '<rect x="' + r1(cx - step / 2 + 2) + '" y="2" width="' + r1(step - 4) + '" height="108" rx="8" fill="' + col[0] + '" fill-opacity=".2" stroke="' + col[1] + '" stroke-width="2.5"/>';
      s += '<g data-i="' + i + '" style="cursor:pointer">' + st + (arr[i] ? item(arr[i], cx, base) : '')
         + '<text x="' + r1(cx) + '" y="108" text-anchor="middle" font-size="12" font-weight="700" fill="#dfe6f5" font-family="system-ui,sans-serif">' + (i + 1) + '</text>'
         + '<rect x="' + r1(cx - step / 2) + '" y="0" width="' + r1(step) + '" height="112" fill="transparent"/></g>';
    } else if(arr[i]) s += item(arr[i], cx, base);
  }
  return s + '</svg>';
}

function rkTrue(order, c){
  var k = c[0], a = c[1], b = c[2], pa = order.indexOf(a), n = order.length;
  if(k === 0) return pa < order.indexOf(b);
  if(k === 1) return order.indexOf(b) - pa === 1;
  if(k === 2) return pa === b;
  if(k === 3) return pa !== 0;
  if(k === 4) return pa !== n - 1;
  if(k === 5) return Math.abs(pa - order.indexOf(b)) !== 1;
  return order.indexOf(b) - pa === 2;
}
function perms(n){ var out = [], a = []; function rec(u){ if(a.length === n){ out.push(a.slice()); return; } for(var i = 0; i < n; i++){ if(!u[i]){ u[i] = 1; a.push(i); rec(u); a.pop(); u[i] = 0; } } } rec([]); return out; }

function avatar(i, nmIdx, sel, ok, bad){
  var col = AVC[nmIdx % AVC.length], ring = ok ? '#34d399' : bad ? '#ff8a80' : sel ? '#f0d98a' : 'transparent';
  return '<span style="display:inline-flex;width:44px;height:44px;border-radius:50%;align-items:center;justify-content:center;background:' + col + ';color:#fff;font:700 18px system-ui,sans-serif;box-shadow:0 0 0 3px ' + ring + '">' + NAMES[nmIdx].charAt(0) + '</span>';
}
function cardHtml(i, nmIdx, text, o){
  var ok = o.ok === i, bad = o.bad === i, sel = o.sel === i;
  return '<div data-i="' + i + '" role="button" tabindex="0" style="cursor:pointer;display:flex;gap:12px;align-items:center;padding:10px 12px;margin:8px 0;border-radius:12px;border:1px solid ' + (ok ? '#34d399' : bad ? '#ff8a80' : sel ? '#f0d98a' : 'rgba(255,255,255,.18)') + ';background:' + (ok ? 'rgba(52,211,153,.15)' : bad ? 'rgba(255,138,128,.14)' : sel ? 'rgba(240,217,138,.12)' : 'rgba(255,255,255,.04)') + '">'
    + avatar(i, nmIdx, sel, ok, bad) + '<div><b>' + NAMES[nmIdx] + '</b>' + (text ? '<div style="font-size:.9rem;opacity:.92">« ' + text + ' »</div>' : '') + '</div></div>';
}

/* Fabrique l'objet utilisé par la page : make(spec, jourSeed, langue) */
function make(sp, seedN, lang){
  var T = T2(lang), y = sp.y || 0, K = { y:y, n:0, labels:[], title:'', scene:'', q:'', look:'', ruler:false };
  if(y === 0){
    var d = decode(sp), L = tx(lang);
    K.d = d; K.n = d.suspects.length; K.ruler = true; K.rulerLine = d.culprit.h;
    K.labels = d.suspects.map(function(_, i){ return String.fromCharCode(65 + i); });
    K.title = { ht:'Sa kamera a anrejistre', fr:'Ce que la caméra a enregistré', en:'What the camera recorded' }[lang] || 'What the camera recorded';
    K.q = { ht:'Ki moun ki vòlè a ?', fr:'Qui est le voleur ?', en:'Who is the thief?' }[lang] || 'Who is the thief?';
    K.scene = scene(d, seedN);
    K.look = hintKeys(d, lang);
    K.options = function(o){ return lineup(d, o); };
    K.explain = function(ans){ return explain(d, ans, lang); };
  } else if(y === 1){
    var it = sp.i; K.n = sp.n; K.labels = it.map(function(_, i){ return String(i + 1); });
    K.title = T.oddT; K.q = T.oddQ;
    K.options = function(o){ return optsSvgGrid(sp, o, 92, Math.min(4, sp.n), function(i, cx, cy){ return glyph(it[i], cx, cy, 1.25); }, T.oddQ); };
    K.explain = function(ans){
      var res = { head:'', lines:[], hint:'' }, k, best = null;
      for(k = 0; k < 5; k++){
        var others = it.filter(function(_, i){ return i !== ans; }).map(function(a){ return a[k]; });
        if(others.every(function(v){ return v === others[0]; }) && it[ans][k] !== others[0]) best = k;
      }
      function nm(k, v){ return k === 0 ? T.sh[v] : k === 1 ? T.cn[v] : k === 2 ? T.fl[v] : k === 3 ? T.rt[v] : T.mk(v + 1); }
      if(best != null){ var o0 = it.filter(function(_, i){ return i !== ans; })[0][best]; res.head = T.odd(String(ans + 1), T.at[best], nm(best, o0), nm(best, it[ans][best])); }
      return res;
    };
  } else if(y === 2){
    K.n = sp.n; K.labels = sp.nm.map(function(i){ return NAMES[i]; });
    K.title = T.liarT; K.q = T.thq[sp.th];
    K.scene = '<p style="font-size:1.05rem">' + T.th[sp.th] + '</p><p style="margin-top:8px;opacity:.85">' + T.liarRule(sp.t, sp.n) + '</p>';
    K.text = function(i){ var s = sp.st[i], N = NAMES[sp.nm[s[1]]]; return s[0] === 0 ? T.isIt(N) : (s[1] === i ? T.notMe : T.notIt(N)); };
    K.options = function(o){ return sp.nm.map(function(nmI, i){ return cardHtml(i, nmI, K.text(i), o); }).join(''); };
    K.explain = function(ans){
      var res = { head:T.liarH(NAMES[sp.nm[ans]], sp.t), lines:[], hint:'' };
      sp.nm.forEach(function(nmI, c){ var tr = 0; sp.st.forEach(function(s){ if(s[0] === 0 ? c === s[1] : c !== s[1]) tr++; }); res.lines.push(NAMES[nmI] + ' : ' + tr + T.vre); });
      return res;
    };
  } else if(y === 3){
    K.n = sp.n; K.labels = sp.nm.map(function(i){ return NAMES[i]; });
    K.title = T.rankT; K.q = T.rq(sp.q + 1);
    K.scene = '<p style="margin-bottom:8px">' + T.rth[sp.th] + '</p><ul style="margin-left:18px">' + sp.cl.map(function(c){
      var a = NAMES[sp.nm[c[1]]], b = c[0] === 2 ? c[2] + 1 : NAMES[sp.nm[c[2]]]; return '<li style="margin:4px 0">' + T.cl[c[0]](a, b) + '</li>'; }).join('') + '</ul>';
    K.options = function(o){ return sp.nm.map(function(nmI, i){ return cardHtml(i, nmI, '', o); }).join(''); };
    K.explain = function(ans){
      var ok = perms(sp.n).filter(function(p){ return sp.cl.every(function(c){ return rkTrue(p, c); }); });
      var res = { head:T.rankH(NAMES[sp.nm[ans]], sp.q + 1), lines:[], hint:'' };
      if(ok.length) res.lines.push(T.rankEx + ' ' + ok[0].map(function(i){ return NAMES[sp.nm[i]]; }).join(' → '));
      return res;
    };
  } else {
    K.n = sp.n; K.labels = sp.a.map(function(_, i){ return String(i + 1); });
    K.title = T.diffT; K.q = T.diffQ;
    K.scene = '<p style="font-size:.8rem;opacity:.8;margin:0 0 4px">' + T.av + '</p>' + shelf(sp.a, 60 * sp.n + 20, false);
    K.options = function(o){ return '<p style="font-size:.8rem;opacity:.8;margin:0 0 4px">' + T.ap + '</p>' + shelf(sp.b, 60 * sp.n + 20, true, o); };
    K.sceneNoOpts = true;
    K.explain = function(ans){
      var a = sp.a[ans], b = sp.b[ans], w = !b ? T.dm : a[0] !== b[0] ? T.ds : a[1] !== b[1] ? T.dc : T.dz;
      return { head:T.dh(ans + 1, w), lines:[], hint:'' };
    };
  }
  return K;
}

window.ZSitDraw = { make:make, decode:decode, scene:scene, lineup:lineup, explain:explain, hintKeys:hintKeys, KEYS:KEYS };
})();

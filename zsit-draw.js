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

window.ZSitDraw = { decode:decode, scene:scene, lineup:lineup, explain:explain, hintKeys:hintKeys, KEYS:KEYS };
})();

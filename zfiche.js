/* zfiche.js : fiches Zetwal en vrai PDF (sans bibliothèque), même modèle que les reçus.
   Utilisé par admin.html pour imprimer / envoyer sur WhatsApp la fiche d'une lessive enregistrée.
   Dépend (facultatif) de window.qrcode pour le QR du pied de page. */
(function(){
'use strict';
if(window.ZFiche) return;
/* ── Reçu PDF (sans bibliothèque, tout reste dans le navigateur) ─────────────
   Polices standard du PDF (Helvetica / Times), codage WinAnsi : é è ò ç etc. passent. */
var ZR_WH = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,761,556,278,222,556,333,1000,556,556,333,1000,667,333,1000,278,611,278,278,222,222,333,333,350,556,1000,333,1000,500,333,944,278,500,667,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,333,400,584,333,333,333,556,537,278,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,584,611,556,556,556,556,500,556,500];
var ZR_WB = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,761,556,278,278,556,500,1000,556,556,333,1000,667,333,1000,278,611,278,278,278,278,500,500,350,556,1000,333,1000,556,333,944,278,500,667,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,333,400,584,333,333,333,611,556,278,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,584,611,611,611,611,611,556,611,556];
var ZR_WT = [250,333,555,500,500,1000,833,278,333,333,500,570,250,333,250,278,500,500,500,500,500,500,500,500,500,500,333,333,570,570,570,500,930,722,667,722,722,667,611,778,778,389,500,778,667,944,722,778,611,778,722,556,667,722,722,1000,722,722,667,333,278,333,581,500,333,500,556,444,556,444,333,500,556,278,333,556,278,833,556,500,556,556,444,389,333,556,500,722,500,500,444,394,220,394,520,761,500,250,333,500,500,1000,500,500,333,1000,556,333,1000,250,667,250,250,333,333,500,500,350,500,1000,333,1000,389,333,722,250,444,722,250,333,500,500,500,500,220,500,333,747,300,500,570,333,747,333,400,570,300,300,333,556,540,250,333,300,330,500,750,750,750,500,722,722,722,722,722,722,1000,722,667,667,667,667,389,389,389,389,722,722,778,778,778,778,778,570,778,722,722,722,722,722,611,556,500,500,500,500,500,500,722,444,444,444,444,444,278,278,278,278,500,556,500,500,500,500,500,570,500,556,556,556,556,500,556,500];
function zrEnc(s){
  var map = {8364:128,8218:130,402:131,8222:132,8230:133,8224:134,8225:135,710:136,8240:137,352:138,8249:139,338:140,381:142,8216:145,8217:146,8220:147,8221:148,8226:149,8211:150,8212:151,732:152,8482:153,353:154,8250:155,339:156,382:158,376:159};
  s = String(s == null ? '' : s);
  try{ s = s.normalize('NFC'); }catch(e){}
  var out = '';
  for(var i = 0; i < s.length; i++){
    var c = s.charCodeAt(i);
    if(c >= 0xD800 && c <= 0xDBFF){ i++; continue; }          /* emoji : on les saute */
    if(c === 0xFE0F || c === 0x200D || c === 0x200B) continue;
    if(c === 10 || c === 13 || c === 9) out += ' ';
    else if(c >= 32 && c <= 126) out += s.charAt(i);
    else if(c >= 160 && c <= 255) out += s.charAt(i);
    else if(c >= 128 && c <= 159) out += s.charAt(i);   /* déjà codé WinAnsi (le texte repasse par zrEnc) */
    else if(map[c]) out += String.fromCharCode(map[c]);
    else if(c === 0x2212) out += '-';
    else if(c === 0x2192) out += '>';
    else if(c === 0x2022) out += String.fromCharCode(149);
    else out += '?';
  }
  return out;
}
function zrEsc(b){ return b.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)'); }
function zrW(b, f, size){
  var T = f === 'b' ? ZR_WB : (f === 't' ? ZR_WT : ZR_WH), w = 0;
  for(var i = 0; i < b.length; i++){ var c = b.charCodeAt(i) - 32; w += (T[c] != null ? T[c] : 556); }
  return w * size / 1000;
}
function zrWrap(b, f, size, maxW){
  var words = b.split(' '), lines = [], cur = '';
  words.forEach(function(w){
    var t = cur ? cur + ' ' + w : w;
    if(zrW(t, f, size) <= maxW || !cur){
      if(zrW(t, f, size) > maxW && !cur){            /* mot trop long : on coupe */
        var piece = '';
        for(var k = 0; k < t.length; k++){
          if(zrW(piece + t.charAt(k), f, size) > maxW && piece){ lines.push(piece); piece = ''; }
          piece += t.charAt(k);
        }
        cur = piece;
      } else cur = t;
    } else { lines.push(cur); cur = w; }
  });
  if(cur) lines.push(cur);
  return lines.length ? lines : [''];
}
/* rec = { ref, title, amount, unit, status, tone('ok'|'wait'|'bad'|'gold'), when, whenTxt, rows:[[kr,fr,val]], steps:[{l,t,s}], qr:{n,dark:function(r,c)}, payload, genTxt } */
function zrBuild(rec){
  var W = 595, H = 842, M = 44, CW = W - 2 * M;
  var C = { gold:[.831,.686,.216], ink:[.07,.07,.07], grey:[.45,.45,.45], line:[.87,.87,.87], white:[1,1,1], black:[.02,.02,.02],
            ok:[0,.55,.34], wait:[.78,.5,0], bad:[.8,.2,.2], soft:[.965,.955,.93] };
  var pages = [], ops, y;
  function col(c){ return c[0] + ' ' + c[1] + ' ' + c[2]; }
  function fx(n){ return (Math.round(n * 100) / 100).toString(); }
  function rect(x, yy, w, h, c){ ops.push(col(c) + ' rg ' + fx(x) + ' ' + fx(H - yy - h) + ' ' + fx(w) + ' ' + fx(h) + ' re f'); }
  function line(x1, y1, x2, y2, c, wd){ ops.push(col(c) + ' RG ' + (wd || .6) + ' w ' + fx(x1) + ' ' + fx(H - y1) + ' m ' + fx(x2) + ' ' + fx(H - y2) + ' l S'); }
  function txt(x, yy, s, f, size, c, align){
    var b = zrEnc(s), w = zrW(b, f, size);
    if(align === 'r') x = x - w; else if(align === 'c') x = x - w / 2;
    ops.push('BT /' + (f === 'b' ? 'F2' : f === 't' ? 'F3' : 'F1') + ' ' + size + ' Tf ' + col(c) + ' rg ' + fx(x) + ' ' + fx(H - yy) + ' Td (' + zrEsc(b) + ') Tj ET');
    return w;
  }
  function newPage(first){
    ops = []; pages.push(ops);
    if(first){
      rect(0, 0, W, 118, C.black);
      rect(0, 118, W, 3, C.gold);
      txt(M, 62, 'ZETWAL', 't', 34, C.gold);
      txt(M, 82, rec.tag || 'ORGANISATION  -  AYITI', 'a', 8.5, [.75,.75,.75]);
      txt(W - M, 52, rec.head || 'REKI  /  REÇU', 'b', 13, C.white, 'r');
      txt(W - M, 72, rec.ref, 'b', 11, C.gold, 'r');
      txt(W - M, 90, rec.genTxt || '', 'a', 8.5, [.75,.75,.75], 'r');
      y = 156;
    } else {
      rect(0, 0, W, 40, C.black);
      txt(M, 26, 'ZETWAL', 't', 16, C.gold);
      txt(W - M, 26, rec.ref, 'b', 9.5, C.gold, 'r');
      y = 74;
    }
  }
  function need(h){ if(y + h > H - 56){ newPage(false); } }

  newPage(true);

  /* bloc montant */
  rect(M, y - 18, CW, 88, C.soft);
  rect(M, y - 18, 4, 88, C.gold);
  txt(M + 20, y + 2, rec.amtLabel || 'MONTAN  /  MONTANT', 'b', 8, C.grey);
  var aw = txt(M + 20, y + 40, rec.amount, 'b', 30, C.ink);
  txt(M + 20 + aw + 8, y + 40, rec.unit, 'b', 13, C.gold);
  var tc = rec.tone === 'ok' ? C.ok : rec.tone === 'bad' ? C.bad : rec.tone === 'wait' ? C.wait : C.gold;
  var sb = zrEnc(rec.status), sw = zrW(sb, 'b', 9.5) + 22;
  rect(W - M - 14 - sw, y + 6, sw, 22, tc);
  txt(W - M - 14 - sw / 2, y + 21, rec.status, 'b', 9.5, C.white, 'c');
  txt(M + 20, y + 62, rec.whenTxt, 'a', 9.5, C.grey);
  y += 92;

  /* titre */
  zrWrap(zrEnc(rec.title), 'b', 15, CW).forEach(function(l){ txt(M, y, l, 'b', 15, C.ink); y += 19; });
  y += 6;

  /* détails */
  function section(kr, fr){ need(40); txt(M, y, kr + '  /  ' + fr, 'b', 8.5, C.gold); y += 8; line(M, y, W - M, y, C.gold, .8); y += 16; }
  section('DETAY', 'DÉTAILS');
  (rec.rows || []).forEach(function(r){
    var lab1 = zrEnc(r[0]), lab2 = zrEnc(r[1]);
    var vl = zrWrap(zrEnc(r[2]), 'b', 10.5, CW - 190);
    var h = Math.max(vl.length * 13.5, 22) + 2;
    need(h);
    txt(M, y, lab1, 'a', 9.5, C.grey);
    if(lab2 && lab2 !== lab1) txt(M, y + 11, lab2, 'a', 8, [.65,.65,.65]);
    vl.forEach(function(l, i){ txt(W - M, y + i * 14, l, 'b', 10.5, C.ink, 'r'); });
    y += h - 2;
    line(M, y, W - M, y, C.line, .5);
    y += 10;
  });

  /* suivi */
  if(rec.steps && rec.steps.length){
    y += 4; section(rec.stepsKr || 'SUIVI', rec.stepsFr || 'SUIVI');
    rec.steps.forEach(function(s, i){
      need(28);
      var c = s.s === 'bad' ? C.bad : (s.s === 'now' ? C.ok : (s.s === 'todo' ? [.78,.78,.78] : C.gold));
      rect(M + 2, y - 8, 9, 9, c);
      if(i < rec.steps.length - 1) line(M + 6.5, y + 2, M + 6.5, y + 19, C.line, 1);
      txt(M + 24, y, s.l, 'b', 10.5, C.ink);
      if(s.t) txt(W - M, y, s.t, 'a', 9.5, C.grey, 'r');
      y += 18;
    });
  }

  /* pied : QR + mentions (dernière page) */
  if(y > H - 132) newPage(false);                 /* le pied (QR + mentions) a besoin de place */
  var fy = H - 112;
  line(M, fy - 14, W - M, fy - 14, C.line, .6);
  var qrx = M, qs = 0;
  if(rec.qr && rec.qr.n){
    var cell = 2.4; qs = rec.qr.n * cell;
    rect(qrx - 4, fy - 6, qs + 8, qs + 8, C.white);
    for(var r = 0; r < rec.qr.n; r++) for(var c2 = 0; c2 < rec.qr.n; c2++){
      if(rec.qr.dark(r, c2)) rect(qrx + c2 * cell, fy - 2 + r * cell, cell + .05, cell + .05, C.black);
    }
  }
  var tx = qrx + (qs ? qs + 20 : 0);
  txt(tx, fy + 8, 'Referans  /  Référence', 'b', 8.5, C.gold);
  txt(tx, fy + 24, rec.ref, 'b', 13, C.ink);
  var note = rec.note || 'Rekò sa a te jenere otomatikman pa aplikasyon Zetwal la. Li sèvi kòm prèv enfòmasyon sou tranzaksyon an, li pa ranplase yon fakti ofisyèl. / Ce reçu est généré automatiquement par l\'application Zetwal. Il est informatif et ne remplace pas une facture officielle.';
  var ny = fy + 42;
  zrWrap(zrEnc(note), 'a', 7.6, W - M - tx).slice(0, 5).forEach(function(l){ txt(tx, ny, l, 'a', 7.6, C.grey); ny += 10; });
  txt(W - M, H - 24, 'zetwal.org', 'b', 8.5, C.gold, 'r');
  pages.forEach(function(p, i){ p.push('BT /F1 7.5 Tf .6 .6 .6 rg ' + fx(M) + ' 22 Td (' + zrEsc(zrEnc('Paj ' + (i + 1) + ' / ' + pages.length)) + ') Tj ET'); });

  /* assemblage du fichier */
  var objs = [];
  function add(s){ objs.push(s); return objs.length; }
  add('<< /Type /Catalog /Pages 2 0 R >>');
  add('');
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold /Encoding /WinAnsiEncoding >>');
  var kids = [];
  pages.forEach(function(p){
    var content = p.join('\n');
    var cid = add('<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream');
    var pid = add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ' + cid + ' 0 R >>');
    kids.push(pid + ' 0 R');
  });
  var iid = add('<< /Title (' + zrEsc(zrEnc((rec.docTitle || 'Reçu Zetwal') + ' ' + rec.ref)) + ') /Producer (Zetwal) >>');
  objs[1] = '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + kids.length + ' >>';
  var out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', offs = [];
  objs.forEach(function(o, i){ offs.push(out.length); out += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
  var xr = out.length;
  out += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n';
  offs.forEach(function(o){ out += ('0000000000' + o).slice(-10) + ' 00000 n \n'; });
  out += 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R /Info ' + iid + ' 0 R >>\nstartxref\n' + xr + '\n%%EOF\n';
  var u8 = new Uint8Array(out.length);
  for(var i = 0; i < out.length; i++) u8[i] = out.charCodeAt(i) & 255;
  return u8;
}

function qr(text){ try{ var q = window.qrcode(0, 'M'); q.addData(text); q.make(); return { n:q.getModuleCount(), dark:function(r, c){ return q.isDark(r, c); } }; }catch(e){ return null; } }
function nowTxt(d){
  try{ return (d || new Date()).toLocaleString('fr-FR', { timeZone:'America/Port-au-Prince', day:'numeric', month:'long', year:'numeric', hour:'2-digit', minute:'2-digit' }); }
  catch(e){ return (d || new Date()).toLocaleString('fr-FR'); }
}
function money(n){ return Number(n || 0).toLocaleString('fr-FR').replace(/[\u202f]/g, '\u00a0'); }
var SVC = { standard:'Lavage standard', express:'Express', dry:'Lavage et séchage', folding:'Complet (plié)', draps:'Draps', uniformes:'Uniformes' };
/* r = ligne de wash_records */
function fromWash(r){
  var d = r.details || {}, st = r.status || d.status || 'pending';
  var svc = r.service_type || d.service_type || 'standard', kg = r.weight_kg != null ? r.weight_kg : d.weight_kg;
  var code = r.job_code || d.job_code || ('LZ-' + String(r.id || '').slice(0, 6).toUpperCase());
  var rows = [['Kliyan', 'Client', r.customer_name || 'Compte 14'], ['Telefòn', 'Téléphone', r.phone || d.phone || '—'], ['Nimewo lesiv', 'N° de lessive', code]];
  if(kg != null && kg !== '') rows.push(['Pwa rad yo', 'Poids du linge', kg + ' kg']);
  rows.push(['Sèvis', 'Service', SVC[svc] || svc]);
  if(r.discount_pct > 0){
    if(r.amount_before != null) rows.push(['Pri avan remiz', 'Prix avant remise', money(r.amount_before) + ' HTG']);
    rows.push(['Remiz', 'Remise', r.discount_pct + ' %' + (r.coupon_code ? '  (' + r.coupon_code + ')' : '')]);
  }
  var sa = d.sant || {};
  if(sa.boost) rows.push(['Pèl sant', 'Perles de parfum', sa.boost]);
  if(sa.soft) rows.push(['Adousisan', 'Adoucissant', sa.soft]);
  if(r.notes) rows.push(['Nòt', 'Notes', r.notes]);
  rows.push(['Dat depo', 'Date de dépôt', nowTxt(new Date(r.created_at))]);
  var tone = st === 'delivered' ? 'ok' : st === 'ready' ? 'ok' : 'wait';
  var label = st === 'delivered' ? 'LIVRE / LIVRÉ' : st === 'ready' ? 'PRÈ / PRÊT' : 'AN KOU / EN COURS';
  var steps = [{ l:'Rad resevwa e anrejistre', t:'Fèt', s:'ok' },
    { l:'Lavaj ak sechaj', s: st === 'pending' ? 'now' : 'ok', t: st === 'pending' ? 'An kou' : 'Fèt' },
    { l:'Rad prè pou w pran yo', s: st === 'ready' ? 'now' : (st === 'delivered' ? 'ok' : 'todo'), t: st === 'delivered' ? 'Fèt' : '' },
    { l:'Rad yo livre', s: st === 'delivered' ? 'ok' : 'todo', t: st === 'delivered' ? 'Fèt' : '' }];
  var when = nowTxt();
  return {
    ref: code, head:'FICH LESIV', tag:'LAVRI ZETWAL  -  GONAYIV', amtLabel:'MONTAN  /  MONTANT', docTitle:'Fich lesiv Zetwal',
    title:'Fich lesiv — ' + (r.customer_name || 'Compte 14'), amount: money(r.amount_htg != null ? r.amount_htg : d.amount_htg), unit:'HTG',
    status: label, tone: tone, whenTxt: when, genTxt: when, rows: rows, stepsKr:'SIVI LESIV LA', stepsFr:'SUIVI DE LA LESSIVE', steps: steps,
    qr: qr('https://zetwal.org/lavri.html'),
    note:'Fich sa a pwouve depo rad ou nan lavri Zetwal. Kenbe nimewo lesiv la (' + code + ') pou w swiv rad ou sou zetwal.org/lavri.html. / Ce document atteste le dépôt de votre linge. Il ne remplace pas une facture officielle. Lavri Zetwal : Wout Nasyonal #1, Pont-Gaudin, Gonayiv. WhatsApp +509 3714 8195. Chak jou 8è - 20è.'
  };
}
function blobOf(rec){ return new Blob([zrBuild(rec)], { type:'application/pdf' }); }
function fname(rec){ return 'Zetwal-fich-' + String(rec.ref).replace(/[^A-Za-z0-9_-]/g, '') + '.pdf'; }
function save(blob, name){
  var url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click();
  setTimeout(function(){ a.remove(); URL.revokeObjectURL(url); }, 8000);
}
/* Imprimer / enregistrer : ouvre le PDF (boutons Imprimer + Enregistrer du navigateur) ; sinon le télécharge. Renvoie 'open' ou 'download'. */
function print(rec){
  var blob = blobOf(rec), url = URL.createObjectURL(blob), w = null;
  try{ w = window.open(url, '_blank'); }catch(e){}
  if(w){ setTimeout(function(){ URL.revokeObjectURL(url); }, 120000); return 'open'; }
  URL.revokeObjectURL(url); save(blob, fname(rec)); return 'download';
}
/* WhatsApp : fichier PDF via la feuille de partage (téléphone) ; sinon téléchargement + ouverture de la conversation. Renvoie 'shared' | 'cancel' | 'download'. */
async function whats(rec, phone, text){
  var blob = blobOf(rec), file = null, digits = String(phone || '').replace(/\D/g, '');
  if(digits.length === 8) digits = '509' + digits;
  if(digits.length < 11) digits = '';
  try{ file = new File([blob], fname(rec), { type:'application/pdf' }); }catch(e){}
  try{
    if(file && navigator.canShare && navigator.canShare({ files:[file] })){ await navigator.share({ files:[file], title:'Fich Zetwal', text:text }); return 'shared'; }
  }catch(e){ if(e && e.name === 'AbortError') return 'cancel'; }
  save(blob, fname(rec));
  window.open('https://wa.me/' + digits + '?text=' + encodeURIComponent(text), '_blank');
  return 'download';
}
window.ZRPdf = window.ZRPdf || { build: zrBuild, qr: qr };
window.ZFiche = { fromWash: fromWash, print: print, whats: whats, build: zrBuild };
})();

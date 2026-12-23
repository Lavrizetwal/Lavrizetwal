/* Zetwal — Admin : lettre d'invitation pour les partenaires (marketplace).
   Formulaire + aperçu en direct + impression / PDF (A4). Rien n'est envoyé au serveur : les noms des deux CEO et les
   réglages sont gardés sur l'appareil (localStorage zi_invit_v1). window.ZInvit.render(root). */
(function () {
  'use strict';
  if (window.ZInvit) return;
  var LS = 'zi_invit_v1', CNT = 'zi_invit_cnt_v1';
  var NAVY = '#0F1C44', GOLD = '#D4AF37';
  var TYPES = [
    { id: 'taxi', fr: 'Chauffeur (taxi / voiture)', kr: 'Chofè (taksi / machin)' },
    { id: 'manje', fr: 'Restaurant', kr: 'Restoran' },
    { id: 'pake', fr: 'Magasin', kr: 'Magazen' },
    { id: 'objet', fr: 'Vendeur d\'objets neufs (sans magasin)', kr: 'Vandè objè nèf (san magazen)' },
    { id: 'service', fr: 'Prestataire de services', kr: 'Founisè sèvis' }
  ];
  var MONTHS = {
    kr: ['Janvye', 'Fevriye', 'Mas', 'Avril', 'Me', 'Jen', 'Jiyè', 'Out', 'Septanm', 'Oktòb', 'Novanm', 'Desanm'],
    fr: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
  };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  var DEF = { name: '', nif: '', types: ['manje'], lang: 'kr', theme: 'royal', date: '', contact: 'WhatsApp +509 37 14 8195 · zetwal.org', service: '', sig1: true, sig2: true, ceo1: 'Duterval Mike Nestor Sanders', ceo2: 'Derice Schnayderna', note: '' };
  var S = load();
  function load() {
    try { var o = JSON.parse(localStorage.getItem(LS) || '{}'); var s = {}; for (var k in DEF) s[k] = (o[k] != null ? o[k] : DEF[k]); if (!Array.isArray(s.types)) s.types = DEF.types; s.date = ''; if (!s.ceo1) s.ceo1 = DEF.ceo1; if (!s.ceo2) s.ceo2 = DEF.ceo2; return s; }
    catch (e) { var s2 = {}; for (var k2 in DEF) s2[k2] = DEF[k2]; return s2; }
  }
  /* Signatures : stockées dans Supabase (table privée, lisible seulement par un admin connecté). Rien n'est publié sur le site. */
  var SIG = { 1: '', 2: '' }, SIGSTATE = 'idle';
  function loadSigs(done) {
    if (SIGSTATE !== 'idle') { if (done) done(); return; }
    SIGSTATE = 'loading';
    var client = null; try { client = (typeof db !== 'undefined') ? db : null; } catch (e) {}
    if (!client || !client.rpc) { SIGSTATE = 'none'; if (done) done(); return; }
    var n = 2, fin = function () { if (--n === 0) { SIGSTATE = (SIG[1] || SIG[2]) ? 'ok' : 'none'; if (done) done(); } };
    [1, 2].forEach(function (i) {
      client.rpc('admin_signature_get', { p_key: 'ceo' + i }).then(function (r) { if (r && r.data) SIG[i] = 'data:image/webp;base64,' + r.data; fin(); }, fin);
    });
  }
  function save() { try { localStorage.setItem(LS, JSON.stringify({ types: S.types, lang: S.lang, theme: S.theme, contact: S.contact, ceo1: S.ceo1, ceo2: S.ceo2, sig1: S.sig1, sig2: S.sig2 })); } catch (e) {} }
  function fmtDate(iso, lang) {
    var p = (iso || today()).split('-'); var y = +p[0], m = +p[1] - 1, d = +p[2];
    return lang === 'kr' ? (d + ' ' + MONTHS.kr[m] + ' ' + y) : ((d === 1 ? '1er' : d) + ' ' + MONTHS.fr[m] + ' ' + y);
  }
  function refNo(n) { return 'ZW-' + (S.date || today()).replace(/-/g, '') + '-' + ('00' + n).slice(-3); }
  function nextCount() { try { return (parseInt(localStorage.getItem(CNT) || '0', 10) || 0) + 1; } catch (e) { return 1; } }
  function bumpCount() { try { localStorage.setItem(CNT, String(nextCount())); } catch (e) {} }

  /* ---------- Texte de la lettre ---------- */
  var T = {
    kr: {
      title: 'ENVITASYON PATNÈ', sub: 'Zetwal Organisation · Gonayiv, Ayiti', to: 'Pou', nif: 'NIF', ref: 'Ref.',
      hello: 'Mesye, Madam,',
      intro: 'Zetwal Organisation, ki baze nan Gonayiv, louvri mache an liy li a (marketplace) sou zetwal.org, kote moun ak biznis ka vann, livre epi swiv kòmand yo nan yon sèl kote. Se avèk anpil plezi n ap envite w vin patnè nou.',
      lead: 'Nou envite w pou :',
      t: {
        taxi: ['Chofè · Taxi / Move', 'Ou gen yon taksi oswa yon machin ? Antre nan pati Taxi nou an : kliyan yo mande kous sou sit la epi w resevwa yo dirèkteman.'],
        manje: ['Restoran · Manje', 'Mete restoran w lan sou platfòm nou an : meni w, pri w ak foto w yo parèt sou sit la, epi kliyan yo kòmande dirèkteman.'],
        pake: ['Magazen · Pake', 'Mete magazen w lan ak pwodwi w yo sou platfòm nou an pou kliyan yo ka achte yo.'],
        objet: ['Objè nèf', 'Ou pa gen magazen men ou gen bagay nèf pou w vann (ki poko janm sèvi) ? Ou ka vann yo sou sit la, pa patikilye, san w pa bezwen yon magazen.'],
        service: ['Founisè sèvis', 'Ou ofri yon sèvis{S} ? Mete sèvis ou a sou platfòm nou an : kliyan yo wè l sou sit la epi yo kontakte w oswa mande w li dirèkteman.']
      },
      shows: 'Tout sa w pibliye ap parèt egzakteman nan Shop Zetwal la, e tou nan espas kòmand lan (Kòmand / Pake) kote kliyan yo pase kòmand epi chofè nou yo livre yo. Pwodwi yo verifye anvan yo parèt sou sit la.',
      how: 'Kijan pou w antre',
      steps: ['Ouvri paj patnè a : zetwal.org/patne.html, epi konekte oswa kreye kont ou.', 'Chwazi kategori w epi ranpli enskripsyon an (etap 1).', 'Apre apwobasyon, fè premye piblikasyon w (etap 2).', 'Swiv magazen w oswa sèvis ou nan menm paj la (etap 3).'],
      link: 'Enskripsyon ak swivi : zetwal.org/patne.html',
      close: 'Nou ta kontan akeyi w nan fanmi Zetwal la. Pou nenpòt kesyon : ',
      legal: 'Lèt sa a se yon envitasyon, se pa yon kontra. Kontra patnè a siyen sou sit la.',
      regards: 'Avèk respè,', ceo: 'CEO', partner: 'Mwen resevwa envitasyon sa a', sign: 'Siyati', dateL: 'Dat', nameL: 'Non'
    },
    fr: {
      title: 'INVITATION PARTENAIRE', sub: 'Zetwal Organisation · Gonaïves, Haïti', to: 'À l\'attention de', nif: 'NIF', ref: 'Réf.',
      hello: 'Madame, Monsieur,',
      intro: 'Zetwal Organisation, basée aux Gonaïves, ouvre sa place de marché en ligne (marketplace) sur zetwal.org, où particuliers et entreprises peuvent vendre, faire livrer et suivre leurs commandes au même endroit. C\'est avec grand plaisir que nous vous invitons à devenir notre partenaire.',
      lead: 'Nous vous invitons à :',
      t: {
        taxi: ['Chauffeur · Taxi / Move', 'Vous possédez un taxi ou une voiture ? Rejoignez notre partie Taxi : les clients demandent une course sur le site et vous les recevez directement.'],
        manje: ['Restaurant · Manje', 'Mettez votre restaurant sur notre plateforme : votre menu, vos prix et vos photos apparaissent sur le site, et les clients commandent directement.'],
        pake: ['Magasin · Pake', 'Mettez votre magasin et vos produits sur notre plateforme pour que les clients puissent les acheter.'],
        objet: ['Objets neufs', 'Vous n\'avez pas de magasin mais vous avez des objets neufs (jamais utilisés) à vendre ? Vous pouvez les vendre sur le site, en tant que particulier, sans avoir besoin d\'un magasin.'],
        service: ['Prestataire de services', 'Vous proposez un service{S} ? Présentez votre service sur notre plateforme : les clients le découvrent sur le site, puis vous contactent ou le commandent directement.']
      },
      shows: 'Tout ce que vous publiez apparaît exactement dans le Shop Zetwal, ainsi que dans l\'espace de commande (Kòmand / Pake) où les clients passent commande et où nos chauffeurs livrent. Les produits sont vérifiés avant d\'apparaître sur le site.',
      how: 'Comment nous rejoindre',
      steps: ['Ouvrez la page partenaire : zetwal.org/patne.html, puis connectez-vous ou créez votre compte.', 'Choisissez votre catégorie et remplissez l\'inscription (étape 1).', 'Après validation, faites votre première publication (étape 2).', 'Suivez votre magasin ou service sur la même page (étape 3).'],
      link: 'Inscription et suivi : zetwal.org/patne.html',
      close: 'Nous serions heureux de vous accueillir dans la famille Zetwal. Pour toute question : ',
      legal: 'Cette lettre est une invitation, pas un contrat. Le contrat partenaire se signe sur le site.',
      regards: 'Avec respect,', ceo: 'CEO', partner: 'Je reçois cette invitation', sign: 'Signature', dateL: 'Date', nameL: 'Nom'
    }
  };

  /* ---------- Étoiles (déterministes, couleurs pleines : pas de transparence pour un PDF propre) ---------- */
  function mix(a, b, t) {
    var A = [1, 3, 5].map(function (i) { return parseInt(a.substr(i, 2), 16); }), B = [1, 3, 5].map(function (i) { return parseInt(b.substr(i, 2), 16); });
    return '#' + A.map(function (v, i) { return ('0' + Math.round(v + (B[i] - v) * t).toString(16)).slice(-2); }).join('');
  }
  function stars(theme) {
    var bg = theme === 'royal' ? NAVY : '#FBF6E6', fg = theme === 'royal' ? GOLD : '#C9A227';
    var seed = 20261225, out = '';
    function rnd() { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }
    for (var i = 0; i < 110; i++) {
      var x = rnd() * 210, y = rnd() * 297, big = rnd() < .16 && !(x > 18 && x < 192 && y > 60 && y < 272), r = big ? 1.1 + rnd() * 1.5 : .22 + rnd() * .4;
      var col = mix(bg, fg, big ? .28 + rnd() * .4 : .2 + rnd() * .4);
      if (theme !== 'royal') col = mix(bg, fg, big ? .2 + rnd() * .25 : .1 + rnd() * .25);
      if (big) {
        var q = r * .22;
        out += '<polygon fill="' + col + '" points="' + [x, y - r, x + q, y - q, x + r, y, x + q, y + q, x, y + r, x - q, y + q, x - r, y, x - q, y - q].map(function (n) { return n.toFixed(2); }).join(' ') + '"/>';
      } else out += '<circle fill="' + col + '" cx="' + x.toFixed(2) + '" cy="' + y.toFixed(2) + '" r="' + r.toFixed(2) + '"/>';
    }
    return '<svg class="zi-stars" viewBox="0 0 210 297" preserveAspectRatio="none" aria-hidden="true">' + out + '</svg>';
  }

  function tx(L, st, id) {
    var a = L.t[id], sv = (st.service || '').trim();
    return [a[0], a[1].replace('{S}', sv ? ' (' + sv + ')' : '')];
  }

  /* ---------- Lettre (HTML d'une page A4) ---------- */
  function letter(st, n) {
    var L = T[st.lang], lang = st.lang;
    var types = TYPES.filter(function (t) { return st.types.indexOf(t.id) >= 0; });
    var items = types.map(function (t) { var a = tx(L, st, t.id); return '<li><b>' + esc(a[0]) + '</b><span>' + esc(a[1]) + '</span></li>'; }).join('');
    var showShop = types.some(function (t) { return t.id !== 'taxi'; });
    var name = st.name.trim() || (lang === 'kr' ? '………………………………' : '………………………………');
    var h = '<div class="zi-page zi-' + st.theme + '" style="--fs:10.4pt">' + stars(st.theme) +
      '<div class="zi-frame"></div><div class="zi-frame2"></div><i class="zi-c zi-c1"></i><i class="zi-c zi-c2"></i><i class="zi-c zi-c3"></i><i class="zi-c zi-c4"></i>' +
      '<div class="zi-in">' +
      '<div class="zi-top"><img class="zi-logo" src="logo-royal.webp" alt="Zetwal"><h1>' + esc(L.title) + '</h1><p class="zi-sub">' + esc(L.sub) + '</p><div class="zi-rule"><i></i><b>✦</b><i></i></div></div>' +
      '<div class="zi-meta"><div><span>' + esc(L.to) + '</span><b>' + esc(name) + '</b>' + (st.nif.trim() ? '<small>' + esc(L.nif) + ' : ' + esc(st.nif.trim()) + '</small>' : '') + '</div>' +
      '<div class="zi-r"><span>' + esc(fmtDate(st.date, lang)) + '</span><small>' + esc(L.ref) + ' ' + esc(refNo(n)) + '</small></div></div>' +
      '<div class="zi-body"><p>' + esc(L.hello) + '</p><p>' + esc(L.intro) + '</p>' +
      (items ? '<p class="zi-lead">' + esc(L.lead) + '</p><ul class="zi-list">' + items + '</ul>' : '') +
      (showShop ? '<p>' + esc(L.shows) + '</p>' : '') +
      '<p class="zi-lead">' + esc(L.how) + '</p><ol class="zi-steps">' + L.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
      '<p class="zi-lead zi-url" style="text-align:center;margin-top:1.2mm">' + esc(L.link) + '</p>' +
      (st.note.trim() ? '<p class="zi-note">' + esc(st.note.trim()).replace(/\n/g, '<br>') + '</p>' : '') +
      '<p>' + esc(L.close) + '<b>' + esc(st.contact) + '</b>.</p></div>' +
      '<div class="zi-sig"><p class="zi-reg">' + esc(L.regards) + '</p><div class="zi-sg">' +
      [st.ceo1, st.ceo2].map(function (c, ix) { var on = ix === 0 ? st.sig1 : st.sig2, src = SIG[ix + 1]; return '<div class="zi-s"><i>' + (on && src ? '<img class="zi-simg" src="' + src + '" alt="">' : '') + '</i><b>' + esc((c || '').trim() || ' ') + '</b><span>' + esc(L.ceo) + ' · Zetwal Organisation</span></div>'; }).join('') +
      '</div></div>' +
      '<div class="zi-acc"><p>' + esc(L.partner) + '</p><div class="zi-sg"><div class="zi-s"><i></i><b>' + (st.name.trim() ? esc(st.name.trim()) : esc(L.nameL)) + '</b><span>' + esc(L.sign) + '</span></div><div class="zi-s zi-sd"><i></i><b> </b><span>' + esc(L.dateL) + '</span></div></div></div>' +
      '<p class="zi-legal">' + esc(L.legal) + '</p>' +
      '</div></div>';
    return h;
  }

  function plainText(st) {
    var L = T[st.lang], types = TYPES.filter(function (t) { return st.types.indexOf(t.id) >= 0; }), r = [];
    r.push(L.title, '', L.to + ' : ' + (st.name.trim() || '…') + (st.nif.trim() ? ' (' + L.nif + ' ' + st.nif.trim() + ')' : ''), '', L.hello, '', L.intro, '');
    if (types.length) { r.push(L.lead); types.forEach(function (t) { var a = tx(L, st, t.id); r.push('• ' + a[0] + ' — ' + a[1]); }); r.push(''); }
    if (types.some(function (t) { return t.id !== 'taxi'; })) r.push(L.shows, '');
    r.push(L.how + ' :'); L.steps.forEach(function (s, i) { r.push((i + 1) + '. ' + s); });
    if (st.note.trim()) r.push('', st.note.trim());
    r.push('', L.close + st.contact + '.', '', L.regards, [st.ceo1, st.ceo2].filter(Boolean).map(function (c) { return c + ' (' + L.ceo + ')'; }).join(' · ') || 'Zetwal Organisation');
    return r.join('\n');
  }

  /* ---------- CSS (aperçu + impression) ---------- */
  function css() {
    if (document.getElementById('zinvit-css')) return;
    var st = document.createElement('style'); st.id = 'zinvit-css';
    st.textContent =
      '.zi-wrap{display:grid;grid-template-columns:minmax(300px,420px) minmax(0,1fr);gap:18px;align-items:start}@media (max-width:980px){.zi-wrap{grid-template-columns:minmax(0,1fr)}}' +
      '.zi-form{display:flex;flex-direction:column;gap:12px}.zi-form label{display:flex;flex-direction:column;gap:5px;font-size:.82rem;color:var(--muted,#666)}' +
      '.zi-form .input,.zi-form textarea{width:100%}.zi-chk{display:flex;flex-direction:column;gap:8px}.zi-chk label{flex-direction:row;align-items:center;gap:9px;font-size:.92rem;color:inherit}' +
      '.zi-chk input{width:20px;height:20px}.zi-row{display:grid;grid-template-columns:1fr 1fr;gap:10px}.zi-act{display:flex;gap:8px;flex-wrap:wrap}' +
      '.zi-prev{position:sticky;top:12px;overflow:hidden;border-radius:10px;background:#8a8f9c33;padding:10px}.zi-scale{transform-origin:top left}' +
      /* page */
      '.zi-page{position:relative;width:210mm;height:297mm;overflow:hidden;box-sizing:border-box;font-family:Georgia,"Times New Roman",serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
      '.zi-royal{background:' + NAVY + ';color:#F4EBCB;--gd:' + GOLD + ';--tx:#F4EBCB;--mt:#CFC08A}.zi-clair{background:#FBF6E6;color:#14234F;--gd:#A9841C;--tx:#14234F;--mt:#6B5A22}' +
      '.zi-stars{position:absolute;inset:0;width:100%;height:100%}.zi-frame{position:absolute;inset:6mm;border:.5mm solid var(--gd)}.zi-frame2{position:absolute;inset:8.2mm;border:.2mm solid var(--gd)}' +
      '.zi-c{position:absolute;width:3mm;height:3mm;background:var(--gd);transform:rotate(45deg)}.zi-c1{left:4.5mm;top:4.5mm}.zi-c2{right:4.5mm;top:4.5mm}.zi-c3{left:4.5mm;bottom:4.5mm}.zi-c4{right:4.5mm;bottom:4.5mm}' +
      '.zi-in{position:absolute;inset:12mm 17mm 12mm;display:flex;flex-direction:column;font-size:var(--fs);line-height:1.42}' +
      '.zi-top{text-align:center}.zi-logo{height:30mm;width:auto;display:block;margin:0 auto}.zi-top h1{margin:1.5mm 0 0;font-size:19pt;letter-spacing:.9mm;font-weight:700;color:var(--gd)}' +
      '.zi-sub{margin:.8mm 0 0;font-size:9pt;letter-spacing:.5mm;color:var(--mt)}.zi-rule{display:flex;align-items:center;gap:3mm;margin:2.5mm auto 0;width:70mm;color:var(--gd)}.zi-rule i{flex:1;height:.25mm;background:var(--gd)}.zi-rule b{font-size:9pt}' +
      '.zi-meta{display:flex;justify-content:space-between;gap:8mm;margin:4mm 0 2.5mm;font-size:.95em}.zi-meta span{display:block;font-size:.72em;letter-spacing:.35mm;text-transform:uppercase;color:var(--mt)}' +
      '.zi-meta b{font-size:1.18em;color:var(--gd)}.zi-meta small{display:block;color:var(--mt);margin-top:.5mm}.zi-r{text-align:right}.zi-r span{font-size:1em;letter-spacing:0;text-transform:none;color:var(--tx)}' +
      '.zi-body{flex:1;min-height:0;overflow:hidden}.zi-body p{margin:0 0 2mm}.zi-lead{font-weight:700;color:var(--gd);margin-top:2.2mm!important}' +
      '.zi-list{list-style:none;margin:0 0 2.2mm;padding:0;display:flex;flex-direction:column;gap:1.6mm}.zi-list li{padding-left:5mm;position:relative}.zi-list li:before{content:"✦";position:absolute;left:0;color:var(--gd);font-size:.85em;top:.2em}' +
      '.zi-list b{display:block;color:var(--tx)}.zi-list span{color:var(--tx)}.zi-steps{margin:0 0 2.2mm;padding-left:6mm}.zi-steps li{margin-bottom:.6mm}.zi-note{font-style:italic;color:var(--mt)}' +
      '.zi-sig{margin-top:1mm}.zi-reg{margin:0 0 1mm;color:var(--mt)}.zi-sg{display:flex;gap:10mm}.zi-s{flex:1;display:flex;flex-direction:column;gap:.6mm;font-size:.92em;min-width:0}' +
      '.zi-s i{display:block;height:11mm;border-bottom:.3mm solid var(--gd)}.zi-s b{color:var(--tx);font-weight:700;min-height:1.2em;overflow-wrap:anywhere}.zi-s span{font-size:.78em;letter-spacing:.3mm;text-transform:uppercase;color:var(--mt)}' +
      '.zi-s i{position:relative}.zi-sg .zi-s i{height:18mm}.zi-acc .zi-s i{height:10mm}.zi-simg{position:absolute;left:2mm;bottom:.4mm;height:17.5mm;width:auto;max-width:90%;object-fit:contain}.zi-sg .zi-s:nth-child(2) .zi-simg{height:24mm;left:0}.zi-royal .zi-simg{filter:drop-shadow(0 0 .6mm rgba(212,175,55,.35))}.zi-clair .zi-simg{filter:brightness(.72) saturate(1.3)}' +
      '.zi-acc{margin-top:3.5mm;padding-top:2.5mm;border-top:.25mm solid var(--gd)}.zi-acc p{margin:0 0 0;color:var(--gd);font-weight:700}.zi-acc .zi-s i{height:10mm}' +
      '.zi-legal{margin:2.5mm 0 0;text-align:center;font-size:.76em;color:var(--mt)}' +
      'body.printing-invit #print-root{display:block;position:fixed;left:-300mm;top:0}' +
      '@media print{@page{size:A4;margin:0}body.printing-invit>*:not(#print-root){display:none!important}body.printing-invit{background:#fff!important;margin:0!important;padding:0!important}body.printing-invit #print-root{display:block!important;position:static!important;left:auto!important}body.printing-invit #print-root .zi-page{break-after:avoid}}';
    document.head.appendChild(st);
  }

  /* Réduit la taille du texte jusqu'à ce que tout tienne sur la page. */
  function fit(page) {
    var inn = page.querySelector('.zi-in'), bd = page.querySelector('.zi-body'); if (!inn || !bd) return;
    var fs = 10.6; page.style.setProperty('--fs', fs + 'pt');
    while (fs > 7.4 && (bd.scrollHeight > bd.clientHeight + 1 || inn.scrollHeight > inn.clientHeight + 1)) { fs -= .2; page.style.setProperty('--fs', fs.toFixed(1) + 'pt'); }
    page.setAttribute('data-fs', fs.toFixed(1));
  }

  /* ---------- Interface ---------- */
  var root = null;
  function render(el) {
    css(); root = el; if (!S.date) S.date = today();
    var chk = TYPES.map(function (t) { return '<label><input type="checkbox" data-t="' + t.id + '"' + (S.types.indexOf(t.id) >= 0 ? ' checked' : '') + '> ' + esc(t.fr) + '</label>'; }).join('');
    el.innerHTML = '<div class="card"><div class="card-head"><h3>Invitation partenaire</h3></div>' +
      '<p class="card-sub">Remplissez le nom et choisissez pourquoi vous invitez la personne : la lettre s\'écrit toute seule. Imprimez-la ou enregistrez-la en PDF pour l\'envoyer.</p>' +
      '<div class="zi-wrap"><div class="zi-form">' +
      '<label>Nom de la personne ou de l\'entreprise<input class="input" id="zi-name" type="text" placeholder="Ex. Restaurant Chez Marie" value="' + esc(S.name) + '"></label>' +
      '<label>Numéro NIF (facultatif)<input class="input" id="zi-nif" type="text" value="' + esc(S.nif) + '"></label>' +
      '<div><div style="font-size:.82rem;color:var(--muted,#666);margin-bottom:6px">Invitée pour (plusieurs choix possibles)</div><div class="zi-chk" id="zi-types">' + chk + '</div></div>' +
      '<label>Service proposé (si prestataire de services)<input class="input" id="zi-service" type="text" placeholder="Ex. plomberie, coiffure, mécanique, électricité" value="' + esc(S.service) + '"></label>' +
      '<div class="zi-row"><label>Langue de la lettre<select class="input" id="zi-lang"><option value="kr"' + (S.lang === 'kr' ? ' selected' : '') + '>Kreyòl</option><option value="fr"' + (S.lang === 'fr' ? ' selected' : '') + '>Français</option></select></label>' +
      '<label>Style<select class="input" id="zi-theme"><option value="royal"' + (S.theme === 'royal' ? ' selected' : '') + '>Royal (bleu nuit et étoiles)</option><option value="clair"' + (S.theme === 'clair' ? ' selected' : '') + '>Clair (économise l\'encre)</option></select></label></div>' +
      '<div class="zi-row"><label>Date<input class="input" id="zi-date" type="date" value="' + esc(S.date) + '"></label>' +
      '<label>Contact écrit dans la lettre<input class="input" id="zi-contact" type="text" value="' + esc(S.contact) + '"></label></div>' +
      '<div class="zi-row"><label>Nom du 1er CEO<input class="input" id="zi-ceo1" type="text" value="' + esc(S.ceo1) + '"></label><label>Nom du 2e CEO<input class="input" id="zi-ceo2" type="text" value="' + esc(S.ceo2) + '"></label></div>' +
      '<div class="zi-chk"><label><input type="checkbox" id="zi-sig1"' + (S.sig1 ? ' checked' : '') + '> Signature en or du 1er CEO</label><label><input type="checkbox" id="zi-sig2"' + (S.sig2 ? ' checked' : '') + '> Signature en or du 2e CEO</label></div><p class="card-sub" id="zi-sigmsg" style="margin:0">Signatures : chargement…</p>' +
      '<label>Message personnel (facultatif)<textarea class="input" id="zi-note" rows="3" placeholder="Une phrase en plus, ajoutée avant la fin de la lettre">' + esc(S.note) + '</textarea></label>' +
      '<div class="zi-act"><button class="btn btn-gold" id="zi-png" type="button">Télécharger PNG</button><button class="btn btn-gold" id="zi-pdf" type="button">Télécharger PDF</button><button class="btn btn-ghost" id="zi-print" type="button">Imprimer</button><button class="btn btn-ghost" id="zi-copy" type="button">Copier le texte</button></div>' +
      '<p class="card-sub" style="margin:0">Le PNG et le PDF se téléchargent directement (une seule page A4), sans passer par l\'impression. Le PDF est une image de la lettre : le texte n\'est pas sélectionnable.</p>' +
      '</div><div class="zi-prev" id="zi-prev"><div class="zi-scale" id="zi-scale"></div></div></div></div>';
    bind(); paint();
    loadSigs(function () { var m = document.getElementById('zi-sigmsg'); if (m) m.textContent = SIGSTATE === 'ok' ? 'Signatures chargées (privées, visibles seulement par les admins).' : 'Signatures indisponibles : reconnectez-vous en tant qu\'admin et rouvrez cet onglet.'; if (SIGSTATE !== 'ok') SIGSTATE = 'idle'; paint(); });
    window.addEventListener('resize', scale);
  }
  function read() {
    var g = function (id) { var e = document.getElementById(id); return e ? e.value : ''; };
    S.name = g('zi-name'); S.nif = g('zi-nif'); S.service = g('zi-service'); S.lang = g('zi-lang') || 'kr'; S.theme = g('zi-theme') || 'royal'; S.date = g('zi-date') || today();
    S.contact = g('zi-contact'); S.ceo1 = g('zi-ceo1'); S.ceo2 = g('zi-ceo2'); S.note = g('zi-note'); var sg = document.getElementById('zi-sig1'), sg2 = document.getElementById('zi-sig2'); S.sig1 = sg ? sg.checked : S.sig1; S.sig2 = sg2 ? sg2.checked : S.sig2;
    S.types = Array.prototype.map.call(document.querySelectorAll('#zi-types input:checked'), function (i) { return i.getAttribute('data-t'); });
  }
  function scale() {
    var p = document.getElementById('zi-prev'), s = document.getElementById('zi-scale'); if (!p || !s) return;
    var w = p.clientWidth - 20, k = Math.min(1, w / (210 * 3.7795)); s.style.transform = 'scale(' + k + ')'; s.style.width = '210mm'; s.style.height = (297 * 3.7795 * k) + 'px';
    var pg = s.firstChild; if (pg) { s.style.height = '297mm'; p.style.height = (297 * 3.7795 * k + 20) + 'px'; }
  }
  function paint() {
    var s = document.getElementById('zi-scale'); if (!s) return;
    s.innerHTML = letter(S, nextCount());
    var imgs = s.querySelectorAll('img'), go = function () { fit(s.querySelector('.zi-page')); };
    go(); Array.prototype.forEach.call(imgs, function (im) { if (!im.complete) im.addEventListener('load', go); });
    scale();
  }
  function bind() {
    var upd = function () { read(); save(); paint(); };
    ['zi-name', 'zi-nif', 'zi-service', 'zi-lang', 'zi-theme', 'zi-date', 'zi-contact', 'zi-ceo1', 'zi-ceo2', 'zi-note', 'zi-sig1', 'zi-sig2'].forEach(function (id) { var e = document.getElementById(id); if (e) { e.addEventListener('input', upd); e.addEventListener('change', upd); } });
    document.getElementById('zi-types').addEventListener('change', upd);
    document.getElementById('zi-print').addEventListener('click', print);
    document.getElementById('zi-png').addEventListener('click', function () { exportFile('png', this); });
    document.getElementById('zi-pdf').addEventListener('click', function () { exportFile('pdf', this); });
    document.getElementById('zi-copy').addEventListener('click', function () {
      read(); var t = plainText(S), ok = function () { if (window.toast) toast('Texte copié', 'success'); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, function () { window.prompt('Copiez le texte :', t); }); else window.prompt('Copiez le texte :', t);
    });
  }
  function print() {
    read(); save();
    if (!S.name.trim()) { if (window.toast) toast('Écrivez d\'abord le nom de la personne', 'info'); var e = document.getElementById('zi-name'); if (e) e.focus(); return; }
    if (!S.types.length) { if (window.toast) toast('Choisissez au moins un type d\'invitation', 'info'); return; }
    var pr = document.getElementById('print-root');
    if (!pr) { pr = document.createElement('div'); pr.id = 'print-root'; document.body.appendChild(pr); }
    pr.innerHTML = letter(S, nextCount());
    var page = pr.querySelector('.zi-page');
    document.body.classList.add('printing-invit');
    var done = function () { document.body.classList.remove('printing-invit'); pr.innerHTML = ''; window.removeEventListener('afterprint', done); bumpCount(); paint(); };
    window.addEventListener('afterprint', done);
    var imgs = pr.querySelectorAll('img'), go = function () { fit(page); setTimeout(function () { window.print(); }, 150); };
    if (imgs[0] && !imgs[0].complete) imgs[0].addEventListener('load', go); else go();
  }

  /* ---------- Export direct PNG / PDF (sans passer par l'impression) ---------- */
  var LIBS = {};
  function loadLib(url, test) {
    if (test()) return Promise.resolve();
    if (LIBS[url]) return LIBS[url];
    LIBS[url] = new Promise(function (ok, ko) { var sc = document.createElement('script'); sc.src = url; sc.onload = function () { test() ? ok() : ko(new Error('lib')); }; sc.onerror = function () { delete LIBS[url]; ko(new Error('net')); }; document.head.appendChild(sc); });
    return LIBS[url];
  }
  function fileName(ext) {
    var n = (S.name || 'invitation').trim().replace(/[^\w\u00C0-\u024F]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'invitation';
    return 'Invitation-Zetwal-' + n + '.' + ext;
  }
  function saveBlob(blob, name) {
    var u = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = u; a.download = name; a.rel = 'noopener'; document.body.appendChild(a); a.click();
    setTimeout(function () { a.remove(); URL.revokeObjectURL(u); }, 4000);
  }
  function renderCanvas() {
    return loadLib('https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js', function () { return !!window.html2canvas; }).then(function () {
      var host = document.createElement('div');
      host.style.cssText = 'position:fixed;left:-12000px;top:0;width:210mm;height:297mm;pointer-events:none';
      host.innerHTML = letter(S, nextCount()); document.body.appendChild(host);
      var page = host.querySelector('.zi-page');
      var imgs = Array.prototype.slice.call(host.querySelectorAll('img'));
      return Promise.all(imgs.map(function (im) { return im.complete ? 0 : new Promise(function (r) { im.onload = im.onerror = r; }); })).then(function () {
        return (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve());
      }).then(function () {
        fit(page);
        return window.html2canvas(page, { scale: 2.5, backgroundColor: null, useCORS: true, logging: false, width: page.offsetWidth, height: page.offsetHeight, windowWidth: page.offsetWidth + 40 });
      }).then(function (cv) { host.remove(); return cv; }, function (e) { host.remove(); throw e; });
    });
  }
  function checkForm() {
    read(); save();
    if (!S.name.trim()) { if (window.toast) toast('Écrivez d\'abord le nom de la personne', 'info'); var e = document.getElementById('zi-name'); if (e) e.focus(); return false; }
    if (!S.types.length) { if (window.toast) toast('Choisissez au moins un type d\'invitation', 'info'); return false; }
    return true;
  }
  function exportFile(kind, btn) {
    if (!checkForm()) return;
    var old = btn.textContent; btn.disabled = true; btn.textContent = 'Préparation…';
    var finish = function () { btn.disabled = false; btn.textContent = old; };
    renderCanvas().then(function (cv) {
      if (kind === 'png') {
        return new Promise(function (ok) { cv.toBlob(ok, 'image/png'); }).then(function (b) { saveBlob(b, fileName('png')); });
      }
      return loadLib('https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js', function () { return !!(window.jspdf && window.jspdf.jsPDF); }).then(function () {
        var pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
        pdf.addImage(cv.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, 210, 297);
        saveBlob(pdf.output('blob'), fileName('pdf'));
      });
    }).then(function () { bumpCount(); paint(); if (window.toast) toast(kind === 'png' ? 'Image PNG prête' : 'PDF prêt', 'success'); finish(); },
      function () { finish(); if (window.toast) toast('Export impossible (connexion ?). Réessayez.', 'error'); });
  }

  window.ZInvit = { render: render, build: function (st, n) { return letter(st, n || 1); }, text: plainText, defaults: DEF };
})();

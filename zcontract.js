/* Zetwal — contrat partenaire : texte, signature à l'écran, affichage et impression.
   Utilisé par taxi.html (inscription), shop.html (Magazen mwen) et admin.html (consultation).
   Rien n'est envoyé hors de la base Zetwal : la signature est un PNG transparent stocké avec le contrat. */
(function (G) {
  'use strict';
  var VERSION = '2026-12-v1';
  var PCT = 10;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* Clauses : [titre, [paragraphes]] — le texte exact signé est celui-ci (son empreinte est enregistrée). */
  function clauses() {
    return [
      ['1. Objet', ['Le présent contrat lie Zetwal (zetwal.org, Gonaïves, Haïti) et le Partenaire signataire. Il fixe les règles pour vendre des produits ou des services sur Zetwal (Kòmand, Shop et autres espaces).']],
      ['2. Inscription', ['Le Partenaire garantit que les informations et les pièces fournies sont exactes. Zetwal vérifie le dossier et peut le refuser ou demander des compléments.']],
      ['3. Produits et services interdits', ['Le Partenaire n’a pas le droit de vendre de la drogue, des armes, des munitions, des explosifs, ni aucune autre chose qui s’y rattache (accessoires, pièces, services liés).']],
      ['4. Surveillance et sanctions', ['L’intelligence artificielle de Zetwal analyse les publications, et un administrateur les examine aussi.', 'À la découverte d’une vente potentielle de ces produits, le Partenaire est banni de Zetwal et Zetwal rapporte ces informations aux autorités concernées dans les plus brefs délais.']],
      ['5. Objets sexuels', ['Le Partenaire qui souhaite vendre un objet sexuel (sextoy, etc.) doit déposer une requête. L’avocat de Zetwal examine si l’objet est vendable dans le pays. Une restriction d’âge pouvant aller jusqu’à 21 ans et plus peut être exigée. Aucun objet de ce type n’est publié sans accord.']],
      ['6. Alcool, cigarettes et tabac', ['Zetwal s’abstient de s’associer aux boissons alcoolisées, aux cigarettes et au tabac. Les seules exceptions sont le champagne, le vin et certains rhums. Seul l’administrateur décide si un rhum est acceptable ou non.']],
      ['7. Photos et contenus sensibles', ['Les préservatifs sont acceptés, mais toute photo à caractère sexuel est floutée. L’administrateur peut flouter n’importe quelle photo du Partenaire.']],
      ['8. Politique', ['Le Partenaire ne publie aucun produit qui évoque une personne, un groupement ou un parti politique (par exemple le maillot d’un président ou d’un candidat), ni aucun produit qui fait la propagande d’un système politique (nazisme, communisme, capitalisme, etc.).']],
      ['9. Respect des personnes', ['Le Partenaire ne publie aucun produit qui rabaisse un genre (homme ou femme) ou une race, ni aucun produit qui encourage la violence ou le sexe.']],
      ['10. Prix affiché et part de Zetwal', ['Le Partenaire fixe le prix de son produit ou de son service. Sur le site, Zetwal affiche ce prix augmenté de ' + PCT + ' %.', 'Exemple : un service à 100 gourdes est affiché 110 gourdes. Si un client le paie, 100 points sont envoyés au Partenaire et 10 points reviennent à Zetwal.', 'Les ventes payées en espèces suivent les règles propres à leur espace ; la part de Zetwal reste de ' + PCT + ' % du prix du Partenaire.']],
      ['11. Jetons de jeu', ['Chaque vente rapporte au Partenaire ' + PCT + ' % du prix qu’il a fixé, sous forme de jetons de jeu. L’acheteur reçoit lui aussi ' + PCT + ' % du montant de son achat en jetons de jeu. Les conditions d’usage des jetons sont fixées par Zetwal.']],
      ['12. Suspension et résiliation', ['Zetwal peut retirer une publication, suspendre ou bannir un Partenaire qui ne respecte pas ce contrat. Le Partenaire peut cesser son activité à tout moment, en réglant les commandes en cours.']],
      ['13. Signature électronique', ['La signature dessinée à l’écran, accompagnée du nom saisi, de la date et de l’identifiant du compte, vaut acceptation de ce contrat. Une copie reste consultable par le Partenaire et par l’administration.']]
    ];
  }

  function plainText() {
    return clauses().map(function (c) { return c[0] + '\n' + c[1].join('\n'); }).join('\n\n');
  }
  function sha(text) {
    try {
      var data = new TextEncoder().encode(text);
      return crypto.subtle.digest('SHA-256', data).then(function (b) {
        return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
      });
    } catch (e) { return Promise.resolve(''); }
  }

  var KIND_LABEL = { manje: 'Restaurant', pake: 'Magasin', driver: 'Chauffeur', shop: 'Boutique' };
  function fmtDate(d) {
    try { return new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }); } catch (e) { return String(d || ''); }
  }

  /* Document complet (lecture + impression). c : { signer_name, biz_name, biz_address, kind, signed_at, signature, version } */
  function docHtml(c) {
    c = c || {};
    var body = clauses().map(function (cl) {
      return '<h3>' + esc(cl[0]) + '</h3>' + cl[1].map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('');
    }).join('');
    var sig = c.signature && /^data:image\/png;base64,[A-Za-z0-9+\/=]+$/.test(c.signature)
      ? '<img class="zc-sig" alt="Signature" src="' + c.signature + '">' : '<div class="zc-sig zc-sigempty">Signature à venir</div>';
    return '<div class="zc-doc">'
      + '<div class="zc-head"><div class="zc-brand">ZETWAL</div><div class="zc-title">Contrat de partenariat</div>'
      + '<div class="zc-sub">Version ' + esc(c.version || VERSION) + '</div></div>'
      + '<p class="zc-parties"><b>Partenaire :</b> ' + esc(c.signer_name || '…………………') + (c.biz_name ? ' — ' + esc(c.biz_name) : '')
      + (KIND_LABEL[c.kind] ? ' (' + esc(KIND_LABEL[c.kind]) + ')' : '') + (c.biz_address ? '<br><b>Adresse :</b> ' + esc(c.biz_address) : '') + '</p>'
      + body
      + '<div class="zc-sigrow">'
      + '<div class="zc-sigbox"><div class="zc-sigtitle">Le Partenaire</div>' + sig
      + '<div class="zc-signame">' + esc(c.signer_name || '') + '</div><div class="zc-sigdate">' + (c.signed_at ? 'Signé le ' + esc(fmtDate(c.signed_at)) : '') + '</div></div>'
      + '<div class="zc-sigbox"><div class="zc-sigtitle">Zetwal</div><div class="zc-seal">ZETWAL</div><div class="zc-signame">L’administration de Zetwal</div>'
      + '<div class="zc-sigdate">Accord donné par la validation du dossier</div></div>'
      + '</div></div>';
  }

  var CSS = '.zc-mask{position:fixed;inset:0;z-index:99999;background:rgba(5,8,18,.78);display:flex;align-items:flex-end;justify-content:center;-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px)}'
    + '.zc-panel{width:100%;max-width:640px;max-height:94vh;display:flex;flex-direction:column;background:#0f1424;color:#eef0f7;border:1px solid rgba(212,175,55,.35);border-radius:18px 18px 0 0;box-shadow:0 -10px 40px rgba(0,0,0,.5);font:15px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}'
    + '@media(min-width:700px){.zc-mask{align-items:center}.zc-panel{border-radius:18px}}'
    + '.zc-top{display:flex;align-items:center;justify-content:space-between;padding:14px 18px;border-bottom:1px solid rgba(255,255,255,.08)}'
    + '.zc-top b{font-size:16px;color:#e6c35c}.zc-x{background:none;border:0;color:#aab;font-size:24px;line-height:1;cursor:pointer;padding:4px 8px}'
    + '.zc-scroll{overflow:auto;padding:14px 18px;-webkit-overflow-scrolling:touch}'
    + '.zc-sum{background:rgba(212,175,55,.09);border:1px solid rgba(212,175,55,.3);border-radius:12px;padding:10px 12px;font-size:13.5px;margin-bottom:12px}'
    + '.zc-doc{background:#fffdf7;color:#1a1a1a;border-radius:10px;padding:18px 18px 14px;font-family:Georgia,"Times New Roman",serif;font-size:14px;line-height:1.55}'
    + '.zc-head{text-align:center;border-bottom:2px solid #b8962e;padding-bottom:8px;margin-bottom:10px}'
    + '.zc-brand{letter-spacing:.35em;font-weight:700;color:#b8962e;font-size:15px}.zc-title{font-size:19px;font-weight:700}.zc-sub{font-size:11px;color:#777}'
    + '.zc-doc h3{font-size:14px;margin:12px 0 2px;color:#7a5f10}.zc-doc p{margin:3px 0}'
    + '.zc-parties{background:#f6f0dc;padding:8px 10px;border-radius:6px}'
    + '.zc-sigrow{display:flex;gap:14px;margin-top:18px;flex-wrap:wrap}.zc-sigbox{flex:1 1 220px;border-top:1px solid #333;padding-top:6px;min-height:120px}'
    + '.zc-sigtitle{font-size:12px;font-weight:700;text-transform:none;color:#7a5f10}.zc-sig{display:block;max-width:100%;height:80px;object-fit:contain;margin:4px 0}'
    + '.zc-sigempty{height:80px;display:flex;align-items:center;color:#aaa;font-style:italic;font-size:13px}'
    + '.zc-signame{font-weight:700;font-size:13px}.zc-sigdate{font-size:11.5px;color:#666}'
    + '.zc-seal{height:80px;display:flex;align-items:center;justify-content:center;font-weight:700;letter-spacing:.3em;color:#b8962e;border:2px solid #b8962e;border-radius:50%;width:80px;font-size:11px;margin:4px 0}'
    + '.zc-form{padding:14px 0 6px;margin-top:12px;border-top:1px solid rgba(255,255,255,.1)}.zc-foot{padding:10px 18px calc(12px + env(safe-area-inset-bottom,0px));border-top:1px solid rgba(255,255,255,.08);background:#0b0f1d}'
    + '.zc-form label{display:block;font-size:12.5px;color:#aab;margin:8px 0 3px}'
    + '.zc-form input[type=text]{width:100%;box-sizing:border-box;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.18);background:#141a2e;color:#fff;font-size:16px}'
    + '.zc-pad{position:relative;border:1.5px dashed rgba(212,175,55,.6);border-radius:10px;background:#fffdf7;margin-top:2px}'
    + '.zc-pad canvas{display:block;width:100%;height:150px;touch-action:none;cursor:crosshair}'
    + '.zc-hint{position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);text-align:center;color:#bbb;font:13px system-ui;pointer-events:none}'
    + '.zc-row{display:flex;gap:8px;align-items:center;justify-content:space-between;margin-top:6px}'
    + '.zc-link{background:none;border:0;color:#e6c35c;text-decoration:underline;cursor:pointer;font-size:13px;padding:4px}'
    + '.zc-chk{display:flex;gap:8px;align-items:flex-start;margin:10px 0 2px;font-size:13.5px}.zc-chk input{margin-top:3px;width:18px;height:18px}'
    + '.zc-btn{width:100%;margin:0;padding:13px;border:0;border-radius:12px;background:linear-gradient(180deg,#e6c35c,#b8962e);color:#1a1405;font-weight:700;font-size:16px;cursor:pointer}'
    + '.zc-btn[disabled]{opacity:.5;cursor:not-allowed}.zc-err{color:#ff8a8a;font-size:13px;min-height:18px;margin-top:6px}'
    + '@media print{body *{visibility:hidden}.zc-print,.zc-print *{visibility:visible}.zc-print{position:absolute;left:0;top:0;width:100%}}';

  function injectCss() {
    if (document.getElementById('zc-css')) return;
    var s = document.createElement('style'); s.id = 'zc-css'; s.textContent = CSS; document.head.appendChild(s);
  }
  function mk(html) { var d = document.createElement('div'); d.innerHTML = html; return d.firstChild; }
  function lock(on) { try { document.body.classList.toggle('lock', on); } catch (e) {} }

  /* Fenêtre de signature. opts : { sb, kind, name, biz, addr, partnerId } → Promise<{id, signer_name}|null> */
  function open(opts) {
    opts = opts || {};
    injectCss();
    return new Promise(function (resolve) {
      var done = false;
      var draft = { version: VERSION, kind: opts.kind, signer_name: opts.name || '', biz_name: opts.biz || '', biz_address: opts.addr || '' };
      var mask = mk('<div class="zc-mask" role="dialog" aria-modal="true" aria-label="Contrat de partenariat"><div class="zc-panel">'
        + '<div class="zc-top"><b>Contrat de partenariat</b><button class="zc-x" type="button" aria-label="Fermer">×</button></div>'
        + '<div class="zc-scroll"><div class="zc-sum"><b>An kreyòl :</b> Ou pa gen dwa vann dwòg, zam oswa lòt bagay ki gen rapò ak yo. IA a ak yon administratè gade tout piblikasyon. Si nou jwenn sa, nou bani w epi nou rapòte l bay lotorite yo. Pri w la + 10 % se sa kliyan an wè. Ou resevwa tout pri w la an pwen, Zetwal pran 10 %. Ou resevwa 10 % an jeton tou. Li kontra a anba a, epi siyen.</div>'
        + '<div class="zc-docwrap"></div>'
        + '<div class="zc-form">'
        + '<label for="zc-name">Nom complet du signataire</label><input type="text" id="zc-name" autocomplete="name" maxlength="80">'
        + '<label>Votre signature (dessinez avec le doigt ou la souris)</label>'
        + '<div class="zc-pad"><canvas width="900" height="300"></canvas><div class="zc-hint">Signez ici</div></div>'
        + '<div class="zc-row"><button type="button" class="zc-link zc-clear">Effacer la signature</button></div>'
        + '<label class="zc-chk"><input type="checkbox" id="zc-ok"><span>J’ai lu ce contrat en entier et je l’accepte.</span></label>'
        + '<div class="zc-err" role="alert"></div>'
        + '</div></div>'
        + '<div class="zc-foot"><button type="button" class="zc-btn" disabled>Signer le contrat</button></div>'
        + '</div></div>');
      document.body.appendChild(mask); lock(true);
      var wrap = mask.querySelector('.zc-docwrap'), nameI = mask.querySelector('#zc-name'), ok = mask.querySelector('#zc-ok'),
          btn = mask.querySelector('.zc-btn'), err = mask.querySelector('.zc-err'), cv = mask.querySelector('canvas'),
          hint = mask.querySelector('.zc-hint'), ctx = cv.getContext('2d');
      nameI.value = opts.name || '';
      var ink = 0, drawing = false, lx = 0, ly = 0;
      function render() { draft.signer_name = nameI.value.trim() || '…………………'; wrap.innerHTML = docHtml(draft); }
      function check() { btn.disabled = !(ok.checked && ink >= 20 && nameI.value.trim().length >= 3); }
      render();
      ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#10172f';
      function pos(e) { var r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; }
      cv.addEventListener('pointerdown', function (e) { drawing = true; var p = pos(e); lx = p[0]; ly = p[1]; try { cv.setPointerCapture(e.pointerId); } catch (x) {} hint.style.display = 'none'; ctx.beginPath(); ctx.arc(lx, ly, 2.5, 0, 6.3); ctx.fillStyle = '#10172f'; ctx.fill(); ink += 2; check(); e.preventDefault(); });
      cv.addEventListener('pointermove', function (e) { if (!drawing) return; var p = pos(e); ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(p[0], p[1]); ctx.stroke(); ink += Math.max(1, Math.round(Math.hypot(p[0] - lx, p[1] - ly) / 6)); lx = p[0]; ly = p[1]; check(); e.preventDefault(); });
      function up() { drawing = false; }
      cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', up);
      mask.querySelector('.zc-clear').addEventListener('click', function () { ctx.clearRect(0, 0, cv.width, cv.height); ink = 0; hint.style.display = ''; check(); });
      nameI.addEventListener('input', function () { render(); check(); });
      ok.addEventListener('change', check);
      function close(v) { if (done) return; done = true; try { mask.remove(); } catch (e) {} lock(false); resolve(v); }
      mask.querySelector('.zc-x').addEventListener('click', function () { close(null); });
      mask.addEventListener('click', function (e) { if (e.target === mask) close(null); });
      btn.addEventListener('click', function () {
        err.textContent = ''; btn.disabled = true; btn.textContent = 'Signature en cours…';
        var png = cv.toDataURL('image/png');
        sha(plainText()).then(function (h) {
          return opts.sb.rpc('contract_sign', {
            p_version: VERSION, p_hash: h, p_name: nameI.value.trim(), p_kind: opts.kind || '', p_biz: opts.biz || '', p_addr: opts.addr || '',
            p_signature: png, p_partner: opts.partnerId || null
          });
        }).then(function (r) {
          if (r.error || !r.data) {
            var m = (r.error && (r.error.message || '')) || '';
            err.textContent = /connexion_requise/.test(m) ? 'Connectez-vous pour signer.' : /signature_invalide/.test(m) ? 'La signature est trop simple : dessinez-la plus grande.' : /trop_de_signatures/.test(m) ? 'Trop de signatures aujourd’hui. Réessayez demain.' : 'La signature n’a pas pu être enregistrée. Réessayez.';
            btn.textContent = 'Signer le contrat'; check(); return;
          }
          close({ id: r.data, signer_name: nameI.value.trim() });
        }).catch(function () { err.textContent = 'Connexion impossible. Réessayez.'; btn.textContent = 'Signer le contrat'; check(); });
      });
    });
  }

  /* Affichage d'un contrat déjà signé, avec impression. */
  function show(c) {
    injectCss();
    var mask = mk('<div class="zc-mask" role="dialog" aria-modal="true"><div class="zc-panel">'
      + '<div class="zc-top"><b>Contrat signé</b><span><button class="zc-link zc-prt" type="button">Imprimer / PDF</button><button class="zc-x" type="button" aria-label="Fermer">×</button></span></div>'
      + '<div class="zc-scroll"><div class="zc-print">' + docHtml(c) + '</div></div></div></div>');
    document.body.appendChild(mask); lock(true);
    function close() { try { mask.remove(); } catch (e) {} lock(false); }
    mask.querySelector('.zc-x').addEventListener('click', close);
    mask.addEventListener('click', function (e) { if (e.target === mask) close(); });
    mask.querySelector('.zc-prt').addEventListener('click', function () { try { window.print(); } catch (e) {} });
  }

  G.ZContract = { VERSION: VERSION, open: open, show: show, html: docHtml, text: plainText, hash: function () { return sha(plainText()); }, css: CSS };
})(window);

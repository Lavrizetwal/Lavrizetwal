/* Zetwal — profil des boutiques partenaires : photo de profil, couverture, avis, tableau de bord.
   Utilisé par shop.html et taxi.html. Tout passe par des RPC Supabase (voir zetwal-profils-avis.sql).
   API : ZStore.publicHTML(sb, id) · ZStore.dashboard({sb, partner, uid, el}) · ZStore.promptPending(sb) */
(function () {
  'use strict';
  var BASE = 'https://mzwibzvdcwapqrtbhxox.supabase.co/storage/v1/object/public/partner-items/';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(n) { n = Number(n); return isFinite(n) ? n : 0; }
  function fmt(n) { return Math.round(num(n)).toLocaleString('fr-FR'); }
  function safe(u) { return /^https:\/\/[^\s"'<>]+$/i.test(u || '') ? u : ''; }
  function toast(m) { try { if (window.toast) return window.toast(m); } catch (e) {} }
  function stars(r, big) {
    var n = Math.round(num(r)), s = '';
    for (var i = 1; i <= 5; i++) s += '<span style="color:' + (i <= n ? '#D4AF37' : 'rgba(128,128,128,.4)') + '">★</span>';
    return '<span class="zs-stars"' + (big ? ' style="font-size:1.3rem"' : '') + ' aria-label="' + n + ' sou 5">' + s + '</span>';
  }
  function ago(iso) {
    var d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
    return d <= 0 ? 'jodi a' : d === 1 ? 'yè' : d < 30 ? d + ' jou de sa' : d < 365 ? Math.floor(d / 30) + ' mwa de sa' : Math.floor(d / 365) + ' an de sa';
  }

  var CSS = '.zs{font-family:inherit;color:inherit}'
    + '.zs-cover{position:relative;height:150px;border-radius:14px;background:var(--fill-2,rgba(128,128,128,.18)) center/cover no-repeat;overflow:hidden}'
    + '.zs-av{position:relative;width:78px;height:78px;margin:-39px 0 0 14px;border-radius:50%;border:3px solid var(--surface,var(--bg,#fff));background:var(--fill-2,rgba(128,128,128,.25)) center/cover no-repeat;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:1.6rem;color:var(--gold-ink,#D4AF37);overflow:hidden}'
    + '.zs-ed{position:absolute;right:8px;bottom:8px;font-weight:600;font-size:.66rem;padding:6px 10px;border-radius:99px;border:0;background:rgba(0,0,0,.6);color:#fff;cursor:pointer}'
    + '.zs-av .zs-ed{right:auto;bottom:0;left:0;width:100%;border-radius:0;padding:4px 0;text-align:center}'
    + '.zs-h{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:8px 4px 0}.zs-h b{font-size:1.05rem}'
    + '.zs-sec{margin:16px 0 0}.zs-t{font-size:.72rem;font-weight:700;letter-spacing:.4px;margin:0 0 8px;opacity:.75}'
    + '.zs-kpis{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}'
    + '.zs-k{border:1px solid var(--line,rgba(128,128,128,.25));border-radius:12px;padding:10px 12px;min-width:0}'
    + '.zs-k small{display:block;font-size:.62rem;opacity:.7;margin-bottom:2px}.zs-k b{font-size:1.1rem;overflow-wrap:anywhere}.zs-k i{display:block;font-style:normal;font-size:.6rem;opacity:.6;margin-top:2px}'
    + '.zs-bar{display:flex;align-items:center;gap:8px;margin:6px 0;font-size:.74rem}.zs-bar .n{flex:0 0 36%;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
    + '.zs-bar .b{flex:1;height:9px;border-radius:5px;background:var(--fill-2,rgba(128,128,128,.18));overflow:hidden}.zs-bar .b>i{display:block;height:100%;background:var(--gold,#D4AF37);border-radius:5px}.zs-bar .v{flex:0 0 auto;font-weight:600}'
    + '.zs-days{display:flex;align-items:flex-end;gap:3px;height:70px}.zs-days>div{flex:1;background:var(--gold,#D4AF37);border-radius:3px 3px 0 0;min-height:2px;opacity:.85}'
    + '.zs-it{display:flex;align-items:center;gap:10px;padding:7px 0;border-top:1px solid var(--line,rgba(128,128,128,.25));font-size:.78rem}.zs-it .im{width:42px;height:42px;border-radius:10px;background:var(--fill-2,rgba(128,128,128,.18)) center/cover;flex-shrink:0}.zs-it .nm{flex:1;min-width:0;display:flex;flex-direction:column}.zs-it .nm b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.zs-it .nm i{font-style:normal;opacity:.7;font-size:.72rem}.zs-it .nm em{font-style:normal;color:#ff6b6b;font-size:.7rem}.zs-it .st{font-size:.68rem;font-weight:700;padding:3px 8px;border-radius:99px;white-space:nowrap}.zs-it .st.ok{background:rgba(0,224,138,.15);color:#00b36e}.zs-it .st.wt{background:rgba(212,175,55,.18);color:#b8941f}.zs-it .st.no{background:rgba(255,107,107,.15);color:#e04848}'
    + '.zs-rv{border-top:1px solid var(--line,rgba(128,128,128,.25));padding:10px 0;font-size:.78rem}.zs-rv .m{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:.68rem;opacity:.85}'
    + '.zs-rv p{margin:4px 0 0;overflow-wrap:anywhere}.zs-rp{margin:6px 0 0 10px;padding:6px 10px;border-left:3px solid var(--gold,#D4AF37);font-size:.74rem;background:var(--fill,rgba(128,128,128,.08));border-radius:0 8px 8px 0}'
    + '.zs-btn{font-weight:600;font-size:.72rem;font-family:inherit;padding:8px 12px;border-radius:99px;border:1px solid var(--line-2,rgba(128,128,128,.4));background:none;color:inherit;cursor:pointer}'
    + '.zs-btn.on{background:var(--gold,#D4AF37);color:#14234F;border-color:transparent}'
    + '.zs-per{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 10px}'
    + '.zs-ta{width:100%;min-height:64px;border-radius:10px;border:1px solid var(--line-2,rgba(128,128,128,.4));background:transparent;color:inherit;padding:8px;font:inherit;font-size:.8rem}'
    + '.zs-mask{position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:16px}'
    + '.zs-box{width:min(420px,100%);max-height:90vh;overflow:auto;border-radius:16px;background:var(--surface,var(--bg,#fff));color:var(--ink,inherit);padding:18px;border:1px solid var(--line,rgba(128,128,128,.3))}'
    + '.zs-st{display:flex;gap:4px;justify-content:center;margin:12px 0}.zs-st button{background:none;border:0;font-size:2rem;cursor:pointer;color:rgba(128,128,128,.5);padding:0 2px}.zs-st button.on{color:#D4AF37}'
    + '.zs-note{font-size:.7rem;opacity:.7;margin:6px 0 0}';
  function css() { if (document.getElementById('zs-css')) return; var s = document.createElement('style'); s.id = 'zs-css'; s.textContent = CSS; document.head.appendChild(s); }

  /* ── image : recadrage + compression avant envoi ── */
  function prep(file, w, h) {
    return new Promise(function (res, rej) {
      if (!file || file.size > 25 * 1024 * 1024) return rej(new Error('big'));
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var iw = im.naturalWidth, ih = im.naturalHeight; if (!iw || !ih) { URL.revokeObjectURL(url); return rej(new Error('decode')); }
        var k = Math.max(w / iw, h / ih), sw = w / k, sh = h / k, c = document.createElement('canvas'); c.width = w; c.height = h;
        var cx = c.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.drawImage(im, (iw - sw) / 2, (ih - sh) / 2, sw, sh, 0, 0, w, h);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { b ? res(b) : rej(new Error('blob')); }, 'image/jpeg', 0.84);
      };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('decode')); };
      im.src = url;
    });
  }
  function pick(cb) {
    var i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*';
    i.onchange = function () { if (i.files && i.files[0]) cb(i.files[0]); }; i.click();
  }

  /* ── bloc public : note, chiffres, avis (page publique d'une boutique) ── */
  async function publicHTML(sb, pid) {
    css();
    var st = null, rv = [];
    try { st = (await sb.rpc('partner_public', { p_partner: pid })).data; } catch (e) {}
    try { rv = (await sb.rpc('review_list', { p_partner: pid, p_limit: 30 })).data || []; } catch (e) {}
    st = st || {};
    var head = '<div class="zs-h">' + (st.reviews ? stars(st.rating) + ' <b>' + num(st.rating).toFixed(1) + '</b> <span style="font-size:.72rem;opacity:.75">(' + st.reviews + ' avi)</span>' : '<span style="font-size:.74rem;opacity:.75">Poko gen avi</span>')
      + (st.sales ? '<span style="font-size:.72rem;opacity:.75">· ' + st.sales + ' vant</span>' : '') + '</div>';
    var list = rv.length ? rv.map(function (r) {
      return '<div class="zs-rv"><div class="m">' + stars(r.rating) + '<b>' + esc(r.name) + '</b><span>' + ago(r.created_at) + '</span></div>'
        + (r.comment ? '<p>' + esc(r.comment) + '</p>' : '') + (r.reply ? '<div class="zs-rp"><b>Repons vandè a :</b> ' + esc(r.reply) + '</div>' : '') + '</div>';
    }).join('') : '';
    return '<div class="zs zs-pub">' + head + (list ? '<div class="zs-sec"><div class="zs-t">Avi kliyan yo</div>' + list + '</div>' : '') + '</div>';
  }

  /* ── fenêtre pour noter une commande ── */
  function rateModal(sb, p, done) {
    css();
    var m = document.createElement('div'); m.className = 'zs-mask'; var v = 0;
    m.innerHTML = '<div class="zs-box" role="dialog" aria-modal="true"><b>Kijan sa te pase ak ' + esc(p.partner_name || 'magazen an') + ' ?</b>'
      + '<div class="zs-st">' + [1, 2, 3, 4, 5].map(function (i) { return '<button type="button" data-v="' + i + '" aria-label="' + i + ' etwal">★</button>'; }).join('') + '</div>'
      + '<textarea class="zs-ta" maxlength="600" placeholder="Kòmantè ou (opsyonèl)"></textarea>'
      + '<p class="zs-note">Se sèlman moun ki achte ki ka bay yon avi. Non ou parèt, men pa non fanmi ou.</p>'
      + '<div style="display:flex;gap:8px;margin-top:12px"><button type="button" class="zs-btn" data-x>Pita</button><button type="button" class="zs-btn on" data-go style="flex:1">Voye avi a</button></div></div>';
    document.body.appendChild(m);
    function close() { try { m.remove(); } catch (e) {} }
    m.querySelectorAll('[data-v]').forEach(function (b) { b.addEventListener('click', function () {
      v = parseInt(b.getAttribute('data-v'), 10); m.querySelectorAll('[data-v]').forEach(function (x) { x.classList.toggle('on', parseInt(x.getAttribute('data-v'), 10) <= v); }); }); });
    m.querySelector('[data-x]').addEventListener('click', function () { close(); if (done) done(false); });
    m.querySelector('[data-go]').addEventListener('click', async function () {
      if (!v) { toast('Chwazi yon nòt'); return; }
      this.disabled = true;
      var r = await sb.rpc('review_add', { p_order: p.order_id, p_rating: v, p_comment: m.querySelector('textarea').value });
      if (r.error && !/deja_note/.test(r.error.message || '')) { toast('Avi a pa pase — eseye ankò'); this.disabled = false; return; }
      toast('Mèsi pou avi ou !'); close(); if (done) done(true);
    });
  }
  /* Une seule invitation par visite : « Bay yon avi » après une commande terminée. */
  async function promptPending(sb) {
    try {
      if (!sb || sessionStorage.getItem('zs_prompted')) return;
      var r = await sb.rpc('review_pending'); var l = r.data || []; if (!l.length) return;
      sessionStorage.setItem('zs_prompted', '1');
      css();
      var bar = document.createElement('div'); bar.className = 'zs';
      bar.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:99998;max-width:420px;margin:0 auto;padding:10px 12px;border-radius:14px;background:var(--surface,#fff);color:var(--ink,#14234F);border:1px solid var(--gold,#D4AF37);box-shadow:0 10px 30px rgba(0,0,0,.3);display:flex;gap:10px;align-items:center;font-size:.78rem';
      bar.innerHTML = '<span style="flex:1;min-width:0">Kòmand ou nan <b>' + esc(l[0].partner_name || 'magazen an') + '</b> fini. Bay yon avi ?</span><button type="button" class="zs-btn on" data-a>Avi</button><button type="button" class="zs-btn" data-x aria-label="Fèmen">×</button>';
      document.body.appendChild(bar);
      bar.querySelector('[data-x]').addEventListener('click', function () { bar.remove(); });
      bar.querySelector('[data-a]').addEventListener('click', function () { bar.remove(); rateModal(sb, l[0], function () { sessionStorage.removeItem('zs_prompted'); }); });
    } catch (e) {}
  }

  /* ── Magazen mwen : mur (profil + couverture), chiffres, meilleures ventes, avis ── */
  async function dashboard(o) {
    css();
    var sb = o.sb, p = o.partner, el = o.el, days = o.days == null ? 30 : o.days;
    if (!sb || !p || !el) return;
    el.innerHTML = '<p class="zs-note">K ap chaje…</p>';
    var d = null, rv = [], due = null, full = null;
    try { var r = await sb.rpc('partner_dashboard', { p_partner: p.id, p_days: days }); if (r.error) throw r.error; d = r.data; } catch (e) { el.innerHTML = '<p class="zs-note">Pa ka chaje estatistik yo kounye a.</p>'; return; }
    try { rv = (await sb.rpc('review_list', { p_partner: p.id, p_limit: 30 })).data || []; } catch (e) {}
    try { due = (await sb.rpc('partner_due')).data; } catch (e) {}
    try { var f = await sb.from('partners').select('id,name,description,logo_url,cover_url').eq('id', p.id).limit(1); full = f.data && f.data[0]; } catch (e) {}
    full = full || p;
    var items = [];
    try { var ri = await sb.from('partner_items').select('id,name,price,image_url,status,available,admin_note,ai_status,created_at').eq('partner_id', p.id).order('created_at', { ascending: false }).limit(200); items = ri.data || []; } catch (e) {}
    var cov = safe(full.cover_url), logo = safe(full.logo_url);
    var top = d.top_items || [], mx = top.reduce(function (a, t) { return Math.max(a, num(t.qty)); }, 1);
    var bd = d.by_day || [], bmx = bd.reduce(function (a, t) { return Math.max(a, num(t.earned)); }, 1);
    var stars5 = [5, 4, 3, 2, 1].map(function (k) { var n = num((d.stars || {})[k]); return '<div class="zs-bar"><span class="n" style="flex-basis:14%">' + k + ' ★</span><span class="b"><i style="width:' + (d.reviews ? Math.round(n * 100 / d.reviews) : 0) + '%"></i></span><span class="v">' + n + '</span></div>'; }).join('');
    function kpi(t, v, s) { return '<div class="zs-k"><small>' + t + '</small><b>' + v + '</b>' + (s ? '<i>' + s + '</i>' : '') + '</div>'; }
    var per = [[7, '7 jou'], [30, '30 jou'], [90, '90 jou'], [0, 'Tout']].map(function (x) { return '<button type="button" class="zs-btn' + (x[0] === (d.days || 0) ? ' on' : '') + '" data-per="' + x[0] + '">' + x[1] + '</button>'; }).join('');
    function itemRow(x) {
      var st = x.status === 'approved' ? (x.available ? ['Pibliye', 'ok'] : ['Pibliye · kache', 'ok']) : x.status === 'rejected' ? ['Refize', 'no'] : ['Ap tann verifikasyon', 'wt'];
      var im = safe(x.image_url);
      return '<div class="zs-it"><span class="im"' + (im ? ' style="background-image:url(' + esc(im) + ')"' : '') + '></span><span class="nm"><b>' + esc(x.name || '') + '</b><i>' + fmt(x.price) + ' HTG</i>'
        + (x.status === 'rejected' && x.admin_note ? '<em>' + esc(x.admin_note) + '</em>' : '') + '</span><span class="st ' + st[1] + '">' + st[0] + '</span></div>';
    }
    var live = items.filter(function (x) { return x.status === 'approved'; }), wait = items.filter(function (x) { return x.status !== 'approved' && x.status !== 'rejected'; }), refused = items.filter(function (x) { return x.status === 'rejected'; });
    function grp(t, l) { return l.length ? '<div class="zs-t" style="margin-top:10px">' + t + ' (' + l.length + ')</div>' + l.map(itemRow).join('') : ''; }
    var prodHTML = '<div class="zs-sec"><div class="zs-t">Pwodwi magazen mwen</div>' + (items.length ? grp('Pibliye — kliyan yo wè yo', live) + grp('Ap tann verifikasyon — se ou menm sèlman ki wè yo', wait) + grp('Refize — se ou menm sèlman ki wè yo', refused) : '<p class="zs-note">Ou poko gen pwodwi. Ajoute premye a nan "Pwodwi".</p>') + '</div>';
    el.innerHTML = '<div class="zs">'
      + '<div class="zs-cover"' + (cov ? ' style="background-image:url(' + esc(cov) + ')"' : '') + '><button type="button" class="zs-ed" data-ed="cover">Chanje kouvèti</button></div>'
      + '<div class="zs-av"' + (logo ? ' style="background-image:url(' + esc(logo) + ')"' : '') + '>' + (logo ? '' : esc((full.name || '?').charAt(0).toUpperCase())) + '<button type="button" class="zs-ed" data-ed="logo">Foto</button></div>'
      + '<div class="zs-h"><b>' + esc(full.name || '') + '</b>' + (d.reviews ? stars(d.rating) + ' <span style="font-size:.74rem">' + num(d.rating).toFixed(1) + ' (' + d.reviews + ')</span>' : '<span style="font-size:.72rem;opacity:.7">Poko gen avi</span>') + '</div>'
      + '<div class="zs-sec"><textarea class="zs-ta" id="zs-desc" maxlength="600" placeholder="Deskripsyon magazen an (sa kliyan yo wè sou paj ou a)">' + esc(full.description || '') + '</textarea>'
      + '<div style="display:flex;gap:8px;margin-top:6px;flex-wrap:wrap"><button type="button" class="zs-btn" id="zs-sd">Anrejistre deskripsyon</button><a class="zs-btn" href="shop.html#vande=' + esc(p.id) + '" target="_blank" rel="noopener" style="text-decoration:none">Wè paj piblik la</a></div>'
      + '<p class="zs-note">Foto yo parèt piblikman. Kenbe yo dan lalwa : pa gen kò timoun, vyolans oswa kontni seksyèl.</p></div>'
      + '<div class="zs-sec"><div class="zs-t">Peryòd</div><div class="zs-per">' + per + '</div>'
      + '<div class="zs-kpis">'
        + kpi('Lajan w (pri baz ou)', fmt(d.earned) + ' HTG', d.commission_on ? 'Ou resevwa tout pri w la' : '')
        + kpi('Kòmand fini', fmt(d.orders_done), d.orders_open + ' an kou · ' + d.orders_lost + ' pèdi')
        + kpi('Total kliyan peye', fmt(d.gross) + ' HTG', 'Panye mwayen ' + fmt(d.avg_basket) + ' HTG')
        + kpi('Kliyan', fmt(d.clients), d.repeat_clients + ' ki tounen')
        + kpi('Peman', d.paid_points + ' an pwen', d.paid_cash + ' lajan kach')
        + kpi('Pwodwi', d.items_live + ' pibliye', d.items_wait + ' ap tann · ' + d.items_refused + ' refize')
        + kpi('Jeton jwèt resevwa', fmt(d.tokens), 'Rekonpans 10 % sou vant')
        + kpi('Pwen ou deja resevwa', fmt(d.points_paid), due && num(due.points) > 0 ? fmt(due.points) + ' pwen ap tann ou' : 'Anyen ap tann')
      + '</div></div>'
      + prodHTML
      + '<div class="zs-sec"><div class="zs-t">Pwodwi ki pi vann</div>' + (top.length ? top.map(function (t) {
          return '<div class="zs-bar"><span class="n">' + esc(t.name || '') + '</span><span class="b"><i style="width:' + Math.max(4, Math.round(num(t.qty) * 100 / mx)) + '%"></i></span><span class="v">' + fmt(t.qty) + ' · ' + fmt(t.revenue) + ' HTG</span></div>'; }).join('') : '<p class="zs-note">Pa gen vant fini nan peryòd sa a.</p>') + '</div>'
      + '<div class="zs-sec"><div class="zs-t">14 dènye jou (lajan w pa jou)</div>' + (bd.length ? '<div class="zs-days">' + bd.map(function (x) { return '<div title="' + esc(x.day) + ' : ' + fmt(x.earned) + ' HTG" style="height:' + Math.max(4, Math.round(num(x.earned) * 100 / bmx)) + '%"></div>'; }).join('') + '</div>' : '<p class="zs-note">Pa gen vant nan 14 dènye jou yo.</p>') + '</div>'
      + '<div class="zs-sec"><div class="zs-t">Avi ak kòmantè</div>' + (d.reviews ? stars5 : '') + (rv.length ? rv.map(function (r) {
          return '<div class="zs-rv"><div class="m">' + stars(r.rating) + '<b>' + esc(r.name) + '</b><span>' + ago(r.created_at) + '</span></div>' + (r.comment ? '<p>' + esc(r.comment) + '</p>' : '')
            + (r.reply ? '<div class="zs-rp"><b>Repons ou :</b> ' + esc(r.reply) + '</div>' : '')
            + '<button type="button" class="zs-btn" style="margin-top:6px" data-rp="' + esc(r.id) + '">' + (r.reply ? 'Chanje repons' : 'Reponn') + '</button></div>'; }).join('') : '<p class="zs-note">Poko gen avi. Kliyan ki achte ka kite youn apre kòmand lan fini.</p>') + '</div>'
      + '</div>';
    el.querySelectorAll('[data-per]').forEach(function (b) { b.addEventListener('click', function () { o.days = parseInt(b.getAttribute('data-per'), 10); dashboard(o); }); });
    el.querySelector('#zs-sd').addEventListener('click', async function () {
      var r = await sb.rpc('partner_set_profile', { p_partner: p.id, p_logo: null, p_cover: null, p_description: el.querySelector('#zs-desc').value });
      toast(r.error ? 'Pa t anrejistre' : 'Deskripsyon an anrejistre');
    });
    el.querySelectorAll('[data-ed]').forEach(function (b) { b.addEventListener('click', function () {
      var kind = b.getAttribute('data-ed'); if (!o.uid) { toast('Konekte anvan'); return; }
      pick(async function (file) {
        try {
          b.disabled = true; b.textContent = '…';
          var blob = await prep(file, kind === 'logo' ? 512 : 1280, kind === 'logo' ? 512 : 480);
          var path = o.uid + '/profil/' + p.id + '-' + kind + '-' + Date.now() + '.jpg';
          var up = await sb.storage.from('partner-items').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
          if (up.error) throw up.error;
          var url = BASE + path.split('/').map(encodeURIComponent).join('/');
          var r = await sb.rpc('partner_set_profile', { p_partner: p.id, p_logo: kind === 'logo' ? url : null, p_cover: kind === 'cover' ? url : null });
          if (r.error) throw r.error;
          toast(kind === 'logo' ? 'Foto pwofil la chanje' : 'Kouvèti a chanje'); dashboard(o);
          if (o.onChange) o.onChange();
        } catch (e) { toast('Foto a pa t ka voye — eseye yon lòt'); dashboard(o); }
      });
    }); });
    el.querySelectorAll('[data-rp]').forEach(function (b) { b.addEventListener('click', function () {
      var id = b.getAttribute('data-rp'), cur = (rv.filter(function (x) { return x.id === id; })[0] || {}).reply || '';
      var m = document.createElement('div'); m.className = 'zs-mask';
      m.innerHTML = '<div class="zs-box"><b>Repons ou bay kliyan an</b><textarea class="zs-ta" maxlength="400" style="margin-top:10px">' + esc(cur) + '</textarea>'
        + '<div style="display:flex;gap:8px;margin-top:12px"><button type="button" class="zs-btn" data-x>Anile</button><button type="button" class="zs-btn on" data-go style="flex:1">Voye</button></div></div>';
      document.body.appendChild(m);
      m.querySelector('[data-x]').addEventListener('click', function () { m.remove(); });
      m.querySelector('[data-go]').addEventListener('click', async function () {
        var r = await sb.rpc('review_reply', { p_review: id, p_text: m.querySelector('textarea').value });
        toast(r.error ? 'Repons lan pa pase' : 'Repons lan voye'); m.remove(); dashboard(o);
      });
    }); });
  }

  window.ZStore = { publicHTML: publicHTML, dashboard: dashboard, promptPending: promptPending, rateModal: rateModal, stars: stars };
})();

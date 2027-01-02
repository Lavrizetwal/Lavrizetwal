/* Zetwal — horaires des magasins, disponibilité des articles, avertissements avant commande,
   choix de la date/heure de réception, filtre de contacts.
   Utilisé par taxi.html (Kòmand), shop.html (Shop, Magazen mwen) et admin.html.
   Le serveur refait les mêmes contrôles (trigger z_mo_hours) : ce module sert à guider le client. */
(function (G) {
  'use strict';
  var TZ = 'America/Port-au-Prince', TV = '2026-12-v1';

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function hp(d) {
    var o = {};
    try {
      new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
        .formatToParts(d).forEach(function (p) { o[p.type] = p.value; });
    } catch (e) { return { h: d.getUTCHours() - 5 < 0 ? d.getUTCHours() + 19 : d.getUTCHours() - 5, mi: d.getUTCMinutes(), key: d.toISOString().slice(0, 10) }; }
    return { h: parseInt(o.hour, 10) % 24, mi: parseInt(o.minute, 10), key: o.year + '-' + o.month + '-' + o.day };
  }
  function whenTxt(ms, withDay) {
    try {
      return new Date(ms).toLocaleString('fr-FR', Object.assign({ timeZone: TZ, hour: '2-digit', minute: '2-digit' }, withDay ? { weekday: 'long', day: '2-digit', month: 'long' } : {}));
    } catch (e) { return new Date(ms).toISOString(); }
  }

  /* même logique que z_open_state (SQL) ; v = { open_from, open_to, is_open } */
  function state(v, at) {
    var d = at ? new Date(at) : new Date(), p = hp(d), hh = p.h + p.mi / 60, cur = p.h * 60 + p.mi;
    var f = v && v.open_from != null ? Number(v.open_from) : null, t = v && v.open_to != null ? Number(v.open_to) : null;
    var inh = true, closesIn = null, nextIn = null;
    if (f != null && t != null && f !== t) {
      inh = f < t ? (hh >= f && hh < t) : (hh >= f || hh < t);
      if (inh) closesIn = f < t ? (t * 60 - cur) : (hh >= f ? (24 * 60 - cur + t * 60) : (t * 60 - cur));
      nextIn = f * 60 - cur; if (nextIn <= 0) nextIn += 1440;
    }
    var manualClosed = !!(v && v.is_open === false), st;
    if (manualClosed || !inh) st = 'closed';
    else if (closesIn != null && closesIn <= 60) st = 'closing';
    else st = 'open';
    var base = Math.floor(d.getTime() / 60000) * 60000;
    return { state: st, manual: manualClosed, closesIn: closesIn, nextOpen: nextIn == null ? null : base + nextIn * 60000, hasHours: f != null && t != null && f !== t };
  }
  function badge(v) {
    var s = state(v);
    if (s.state === 'open') return { cls: 'open', text: 'Ouvè kounye a', s: s };
    if (s.state === 'closing') return { cls: 'closing', text: 'Ap fèmen nan ' + s.closesIn + ' min', s: s };
    return { cls: 'closed', text: 'Fèmen' + (s.manual ? ' pa patnè a' : '') + (s.nextOpen ? ' — ouvè ankò ' + whenTxt(s.nextOpen, true) : ''), s: s };
  }
  function availTxt(x) {
    if (!x) return '';
    if (x.available === false) {
      var m = x.available_at ? Math.round((new Date(x.available_at).getTime() - Date.now()) / 60000) : null;
      if (m != null && m > 0) return 'Pa disponib — disponib nan ' + (m >= 2880 ? Math.round(m / 1440) + ' jou' : m >= 120 ? Math.round(m / 60) + ' è' : m + ' min');
      return 'Pa disponib';
    }
    return 'Disponib ✓';
  }
  function slots(v, max) {
    var s0 = state(v), out = [], now = Date.now(), t = Math.ceil((now + 15 * 60000) / 1800000) * 1800000, end = now + 7 * 86400000;
    for (; t <= end && out.length < (max || 400); t += 1800000) {
      if (s0.state !== 'open' && s0.nextOpen && t < s0.nextOpen) continue;
      if (state({ open_from: v && v.open_from, open_to: v && v.open_to, is_open: true }, t).state === 'open') out.push(t);
    }
    return out;
  }

  /* ── Zetwal lui-même : heures dans site_settings (zshop_open_*) ── */
  var zCache = null;
  async function zshop(sb) {
    if (zCache && Date.now() - zCache.t < 60000) return zCache.v;
    var v = { open_from: null, open_to: null, is_open: true };
    try {
      var r = await sb.rpc('z_shop_hours');
      if (r && r.data) v = { open_from: r.data.from, open_to: r.data.to, is_open: r.data.open !== false };
    } catch (e) {}
    zCache = { t: Date.now(), v: v }; return v;
  }

  /* ── fenêtre « avant de commander » : avertissements + date/heure + acceptation ── */
  var CSS = '.zw-m{position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.65);display:flex;align-items:flex-end;justify-content:center}'
    + '.zw-b{background:#fff;color:#111;width:100%;max-width:560px;max-height:92vh;overflow:auto;border-radius:16px 16px 0 0;padding:18px 18px 22px;font:15px/1.45 system-ui,sans-serif}'
    + '.zw-b h3{margin:0 0 6px;font-size:18px}.zw-b ul{margin:8px 0 12px;padding-left:20px}.zw-b li{margin:5px 0}'
    + '.zw-warn{border:1px solid #d9a400;background:#fff6d6;border-radius:10px;padding:10px;margin:10px 0;font-size:14px}'
    + '.zw-b select,.zw-b label.zw-ck{font:inherit}.zw-b select{padding:8px;border-radius:8px;border:1px solid #999;margin:4px 6px 4px 0;max-width:100%}'
    + '.zw-ck{display:flex;gap:8px;align-items:flex-start;margin:10px 0;cursor:pointer}.zw-ck input{margin-top:4px;flex:none}'
    + '.zw-act{display:flex;gap:10px;margin-top:14px}.zw-act button{flex:1;padding:12px;border-radius:10px;border:0;font:inherit;font-weight:700;cursor:pointer}'
    + '.zw-go{background:#e0a800;color:#111}.zw-go[disabled]{opacity:.45}.zw-no{background:#eee;color:#111}.zw-av{font-size:13px;opacity:.85}.zw-err{color:#c00;font-size:13px;min-height:1em}';
  function css() {
    if (document.getElementById('zw-css')) return;
    var s = document.createElement('style'); s.id = 'zw-css'; s.textContent = CSS; document.head.appendChild(s);
  }

  /* o = { venue:{open_from,open_to,is_open,name}, items:[{name,q,available,available_at,is_service}], mode:'delivery'|'pickup', title? }
     renvoie { terms_ack, scheduled_for (ISO ou null), late_ack } ou null si le client annule */
  function order(o) {
    css(); o = o || {};
    return new Promise(function (resolve) {
      var v = o.venue || {}, items = o.items || [], hasSvc = items.some(function (x) { return x.is_service || x.svc; });
      var allSvc = items.length > 0 && items.every(function (x) { return x.is_service || x.svc; });
      var b = allSvc ? { state: 'open' } : state(v), mustSched = !allSvc && b.state !== 'open';
      var sl = allSvc ? [] : slots(v, 400), days = [], byDay = {};
      sl.forEach(function (t) { var k = hp(new Date(t)).key; if (!byDay[k]) { byDay[k] = []; days.push(k); } byDay[k].push(t); });
      var mask = document.createElement('div'); mask.className = 'zw-m'; mask.setAttribute('role', 'dialog'); mask.setAttribute('aria-modal', 'true');
      var h = '<div class="zw-b"><h3>Anvan w kòmande, li sa yo</h3>';
      if (items.length) h += '<div class="zw-av">' + items.map(function (x) { return esc(x.name || 'Atik') + (x.q ? ' ×' + x.q : '') + ' — ' + esc(availTxt(x)); }).join('<br>') + '</div>';
      if (!allSvc && o.venue !== undefined) {
        if (b.state === 'closing') h += '<div class="zw-warn"><b>Magazen an ap fèmen nan ' + b.closesIn + ' min.</b> Ou pa ka achte kounye a. Ou ka kòmande sèlman si w chwazi yon dat ak yon lè pou resevwa kòmand lan, omwen yon èdtan anvan magazen an fèmen.</div>';
        else if (b.state === 'closed') h += '<div class="zw-warn"><b>Magazen an fèmen' + (b.manual ? ' (patnè a fèmen l)' : '') + '.</b>' + (b.nextOpen ? ' Pwochen ouvèti : <b>' + esc(whenTxt(b.nextOpen, true)) + '</b>.' : '') + ' Chwazi yon dat ak yon lè pou resevwa kòmand lan. N ap avize w lè magazen an ouvri : ou ka vin pran l oswa kòmande yon taksi.</div>';
      }
      h += '<ul>'
        + '<li>Pri taksi a ak pri atik la afiche separe. Ou peye taksi a depi kòmand lan ; chofè a touche kèlkeswa sa ki rive.</li>'
        + '<li>Si chofè a rive, ou gen <b>5 minit gratis</b>. Apre sa : <b>10 G pa minit</b> (1 G chak 6 segonn), maksimòm 10 minit. Ou wè minitè a.</li>'
        + '<li>Si w pa prezante apre 10 minit, kolis la rete nan Zetwal pandan <b>7 jou</b>. Si w vin pran l, ou pèdi sèlman taksi ou te deja peye a. Si w pa janm vini, ou pèdi <b>5 %</b> nan sa w te peye a.</li>'
        + '<li>Si patnè a pa livre oswa anile, li rembouse w kous la + 1 % nan pri ou te wè a.</li>'
        + '<li>Si w resevwa yon lòt bagay ke sa w te kòmande, patnè a peye chofè a.</li>'
        + '<li><b>Pa pataje kontak</b> (telefòn, imèl, lyen, rezo sosyal). Sit la bloke yo.</li>';
      if (hasSvc) h += '<li><b>Sèvis (foto, elatriye) :</b> pri a fiks sou sit la, men dat sèvis la regle ant ou ak prestatè a. Si w regle l deyò Zetwal, Zetwal pa responsab okenn konfli oswa litij.</li>';
      h += '</ul>';
      if (!allSvc && (mustSched || days.length)) {
        h += '<div id="zw-sch">' + (mustSched ? '' : '<label class="zw-ck"><input type="checkbox" id="zw-want"> <span>Mwen vle chwazi dat ak lè mwen vle resevwa kòmand lan.</span></label>')
          + '<div id="zw-pick"' + (mustSched ? '' : ' style="display:none"') + '><select id="zw-d" aria-label="Dat"></select><select id="zw-t" aria-label="Lè"></select>'
          + (days.length ? '' : '<div class="zw-err">Pa gen lè disponib nan 7 jou kap vini yo.</div>') + '</div></div>';
      }
      if (mustSched) h += '<label class="zw-ck"><input type="checkbox" id="zw-late"> <span>Mwen aksepte resevwa kòmand mwen nan dat ak lè mwen chwazi a.</span></label>';
      if (hasSvc) h += '<label class="zw-ck"><input type="checkbox" id="zw-svc"> <span>Mwen konprann dat sèvis la regle ant mwen ak prestatè a, e Zetwal pa responsab si nou regle l deyò sit la.</span></label>';
      h += '<label class="zw-ck"><input type="checkbox" id="zw-ok"> <span>Mwen li epi mwen aksepte retire sa yo si m pa respekte yo. Si m pa dakò, m pa kòmande.</span></label>'
        + '<div class="zw-err" id="zw-e"></div><div class="zw-act"><button type="button" class="zw-no" id="zw-x">Anile</button><button type="button" class="zw-go" id="zw-go" disabled>Kontinye</button></div></div>';
      mask.innerHTML = h; document.body.appendChild(mask);
      var $ = function (id) { return mask.querySelector('#' + id); };
      function done(r) { try { document.body.removeChild(mask); } catch (e) {} resolve(r); }
      function fillTimes() {
        var d = $('zw-d'), tt = $('zw-t'); if (!d || !tt) return;
        tt.innerHTML = (byDay[d.value] || []).map(function (t) { return '<option value="' + t + '">' + esc(whenTxt(t, false)) + '</option>'; }).join('');
      }
      if ($('zw-d')) {
        $('zw-d').innerHTML = days.map(function (k) { return '<option value="' + k + '">' + esc(whenTxt(byDay[k][0], true)) + '</option>'; }).join('');
        $('zw-d').addEventListener('change', fillTimes); fillTimes();
      }
      if ($('zw-want')) $('zw-want').addEventListener('change', function () { $('zw-pick').style.display = this.checked ? '' : 'none'; sync(); });
      function wantSched() { return mustSched || ($('zw-want') && $('zw-want').checked); }
      function sync() {
        var ok = $('zw-ok').checked && (!$('zw-late') || $('zw-late').checked) && (!$('zw-svc') || $('zw-svc').checked) && (!wantSched() || ($('zw-t') && $('zw-t').value));
        $('zw-go').disabled = !ok;
      }
      mask.addEventListener('change', sync);
      $('zw-x').addEventListener('click', function () { done(null); });
      mask.addEventListener('click', function (e) { if (e.target === mask) done(null); });
      $('zw-go').addEventListener('click', function () {
        var r = { terms_ack: { v: TV, at: new Date().toISOString(), via: 'web' }, scheduled_for: null, late_ack: false };
        if (hasSvc) r.terms_ack.svc = 'true';
        if (wantSched()) { r.scheduled_for = new Date(parseInt($('zw-t').value, 10)).toISOString(); r.late_ack = !!($('zw-late') && $('zw-late').checked); }
        done(r);
      });
      sync(); try { $('zw-ok').focus(); } catch (e) {}
    });
  }

  /* Avertissement avant une course taxi : même fenêtre, version TV, renvoie { terms_ack } ou null */
  function ride(o) {
    css(); o = o || {};
    return new Promise(function (resolve) {
      var mask = document.createElement('div'); mask.className = 'zw-m'; mask.setAttribute('role', 'dialog'); mask.setAttribute('aria-modal', 'true');
      mask.innerHTML = '<div class="zw-b"><h3>Anvan w kòmande kous la, li sa yo</h3><ul>'
        + '<li>Pri a se yon <b>estimasyon</b>. Chofè a touche kèlkeswa sa ki rive.</li>'
        + '<li>Lè chofè a rive, ou wè minitè a. Si w pa prezante, yon penalite ka aplike e ou ka pèdi kous la.</li>'
        + '<li>Si w anile apre chofè a fin aksepte, yon penalite ka aplike.</li>'
        + '<li>Bay vre non ou ak vre nimewo w. Yon objè oswa yon timoun ap voye sèlman ak enfòmasyon konplè.</li>'
        + '<li><b>Pa pataje kontak</b> (telefòn, imèl, lyen, rezo sosyal) nan nòt yo. Sit la bloke yo.</li>'
        + '</ul><label class="zw-ck"><input type="checkbox" id="zw-ok"> <span>Mwen li epi mwen aksepte règ sa yo. Si m pa dakò, m pa kòmande.</span></label>'
        + '<div class="zw-act"><button type="button" class="zw-no" id="zw-x">Anile</button><button type="button" class="zw-go" id="zw-go" disabled>Kontinye</button></div></div>';
      document.body.appendChild(mask);
      var $ = function (id) { return mask.querySelector('#' + id); };
      function done(r) { try { document.body.removeChild(mask); } catch (e) {} resolve(r); }
      $('zw-ok').addEventListener('change', function () { $('zw-go').disabled = !this.checked; });
      $('zw-x').addEventListener('click', function () { done(null); });
      mask.addEventListener('click', function (e) { if (e.target === mask) done(null); });
      $('zw-go').addEventListener('click', function () { done({ terms_ack: { v: TV, at: new Date().toISOString(), via: 'web', doc: 'passager' } }); });
      try { $('zw-ok').focus(); } catch (e) {}
    });
  }

  /* ── panneau partenaire : bouton ouvert/fermé + heures automatiques ── */
  function partnerPanel(el, o) {
    css(); var sb = o.sb, p = o.partner || {};
    function paint() {
      var bd = badge(p), hrs = '';
      for (var i = 0; i <= 24; i++) hrs += '<option value="' + i + '">' + i + 'h</option>';
      el.innerHTML = '<div style="border:1px solid rgba(128,128,128,.35);border-radius:12px;padding:12px;margin:0 0 14px">'
        + '<b>Orè ak ouvèti magazen an</b>'
        + '<div style="margin:6px 0;font-size:13.5px">Eta kounye a : <b style="color:' + (bd.cls === 'open' ? '#0a8' : bd.cls === 'closing' ? '#c80' : '#c33') + '">' + esc(bd.text) + '</b></div>'
        + '<div style="font-size:12.5px;opacity:.8;margin-bottom:8px">Magazen an ouvri ak fèmen otomatikman nan orè sa a. Yon èdtan anvan fèmti, kliyan yo pa ka achte kounye a : yo chwazi yon dat ak lè pou resevwa kòmand lan.</div>'
        + '<div><label>Ouvri a <select id="zh-f">' + hrs + '</select></label> <label>Fèmen a <select id="zh-t">' + hrs + '</select></label> '
        + '<button type="button" id="zh-save" style="padding:8px 12px;border-radius:8px;border:0;background:#e0a800;font-weight:700;cursor:pointer">Anrejistre orè a</button></div>'
        + '<button type="button" id="zh-tog" style="margin-top:10px;width:100%;padding:10px;border-radius:9px;border:1px solid rgba(128,128,128,.5);background:transparent;color:inherit;font:inherit;font-weight:700;cursor:pointer">'
        + (p.is_open === false ? 'Ouvri magazen an' : 'Fèmen magazen an') + '</button><div id="zh-msg" style="font-size:13px;margin-top:6px"></div></div>';
      var f = el.querySelector('#zh-f'), t = el.querySelector('#zh-t'), msg = el.querySelector('#zh-msg');
      f.value = p.open_from != null ? p.open_from : 8; t.value = p.open_to != null ? p.open_to : 18;
      if (p.open_from == null || p.open_to == null) msg.textContent = 'Orè otomatik la obligatwa. Chwazi l epi anrejistre l.';
      el.querySelector('#zh-save').addEventListener('click', async function () {
        var a = parseInt(f.value, 10), z = parseInt(t.value, 10);
        if (!(a >= 0 && a <= 23 && z >= 1 && z <= 24)) { msg.textContent = 'Orè a pa bon.'; return; }
        var r = (await sb.rpc('partner_set_hours', { p_partner: p.id, p_from: a, p_to: z })).data || {};
        if (r.ok) { p.open_from = a; p.open_to = z; if (o.onChange) o.onChange(p); paint(); } else msg.textContent = 'Pa ka anrejistre.';
      });
      el.querySelector('#zh-tog').addEventListener('click', async function () {
        var want = p.is_open === false;
        var r = (await sb.rpc('partner_set_open', { p_partner: p.id, p_open: want })).data || {};
        if (r.ok) { p.is_open = want; if (o.onChange) o.onChange(p); paint(); } else msg.textContent = 'Pa ka chanje eta a.';
      });
    }
    paint();
  }

  /* ── contact : même règles que z_has_contact (SQL) ── */
  function hasContact(t) {
    if (!t) return false;
    var s = String(t).toLowerCase().replace(/[éèêë]/g, 'e').replace(/[àâä]/g, 'a').replace(/[îï]/g, 'i').replace(/[ôö]/g, 'o').replace(/[ùûü]/g, 'u').replace(/ç/g, 'c').replace(/zetwal\.org/g, '');
    var q = s.replace(/[^a-z0-9]/g, '');
    if (/@/.test(s) || /\(\s*at\s*\)|\[\s*at\s*\]/.test(s)) return true;
    if (/(https?:|www\.|[a-z0-9-]+\.(com|net|org|ht|me|io|app|co|info|fr|us|link|ly|gl|gg)([^a-z]|$))/.test(s)) return true;
    if (/(whatsapp|whatsap|watsap|watsapp|telegram|instagram|facebook|tiktok|snapchat|messenger|viber|wechat|wame)/.test(q)) return true;
    if (/(^|[^a-z])(insta|imo|signal|snap|fb|ig|wa)([^a-z]|$)/.test(s) && /(contact|appel|ecri|joint|numero|nimewo|rele|kontakt|mesaj|message|dm|inbox)/.test(s)) return true;
    if (/([0-9][ .\-()_/]*){8,}/.test(s)) return true;
    if (/((zero|zewo|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|youn|twa|kat|senk|sis|set|uit|nef)[ ,.\-]*){7,}/.test(s)) return true;
    return false;
  }
  var CONTACT_MSG = 'Pa pataje kontak (telefòn, imèl, lyen, rezo sosyal). Itilize Zetwal sèlman.';
  /* branche un champ texte : avertit tout de suite et bloque l'envoi */
  function guard(inp) {
    if (!inp || inp.__zg) return; inp.__zg = 1;
    var w = document.createElement('div'); w.style.cssText = 'color:#c33;font-size:12.5px;min-height:0'; inp.parentNode.insertBefore(w, inp.nextSibling);
    inp.addEventListener('input', function () { var bad = hasContact(inp.value); w.textContent = bad ? CONTACT_MSG : ''; inp.setAttribute('aria-invalid', bad ? 'true' : 'false'); });
  }

  /* Catégories proposées pour un restaurant (ordre d'affichage) */
  var MENU_CATS = ['Dejene', 'Dine', 'Soupe aswè', 'Ti goute', 'Fritay', 'Griyo ak vyann', 'Pwason ak fwidmè', 'Diri ak pwa', 'Soup', 'Salad ak legim', 'Sandwich ak burger', 'Pizza', 'Pen ak patisri', 'Manje vejetaryen', 'Akonpayman', 'Ofri espesyal', 'Desè', 'Bwason', 'Bwason tradisyonèl', 'Ji fre', 'Kafe ak te'];
  G.ZMenuCats = MENU_CATS;
  G.ZHours = { state: state, badge: badge, availTxt: availTxt, slots: slots, zshop: zshop, partnerPanel: partnerPanel, when: whenTxt, VERSION: TV };
  G.ZWarn = { order: order, ride: ride, VERSION: TV };
  G.ZGuard = { hasContact: hasContact, guard: guard, MSG: CONTACT_MSG };
})(window);

/* Zetwal — rapò 22 è (kliyan ak patnè). Rann yon rapò pwòp, enprimab. Pa gen okenn done kliyan nan rapò patnè a. */
(function (G) {
  'use strict';
  var TZ = 'America/Port-au-Prince';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function n2(v) { var x = Math.round(Number(v || 0) * 100) / 100; return x.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 2 }); }
  function sg(v) { var x = Number(v || 0); return (x > 0 ? '+' : x < 0 ? '−' : '') + n2(Math.abs(x)); }
  function hm(t) { try { return new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: TZ }); } catch (e) { return ''; } }
  function dm(t) { try { return new Date(t).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', timeZone: TZ }); } catch (e) { return ''; } }
  function dayLong(d) { try { return new Date(d + 'T12:00:00Z').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); } catch (e) { return d; } }

  var KIND = {
    wait_fee: 'Frè datant', wait_share: 'Pati datant', parcel_refund: 'Ranbouseman kolis', parcel_penalty: 'Penalite kolis', parcel_gain: 'Konpansasyon kolis',
    charge: 'Peman ak pwen', transfer_in: 'Pwen resevwa', transfer_out: 'Pwen voye', payout: 'Peman patnè', refund: 'Ranbouseman', topup: 'Rechaj', bonus: 'Bonis',
    cancel_comp: 'Konpansasyon anilasyon', cancel_fee: 'Frè anilasyon', game: 'Jwèt', reward: 'Rekonpans'
  };
  var ST = {
    requested: 'Demann', accepted: 'Aksepte', preparing: 'Ap prepare', ready: 'Pare', picked: 'Nan wout', arrived: 'Rive', done: 'Fini', cancelled: 'Anile', absent: 'Kliyan absan',
    pending: 'Ap tann', approved: 'Otorize', hold: 'Bloke', running: 'Ap fèt', insufficient: 'Pa gen ase pwen', held: 'Kolis ap tann', redelivery: 'Livrezon an kou', paid: 'Peye', waiting: 'Ap tann'
  };
  function kind(k) { return KIND[k] || String(k || '').replace(/_/g, ' '); }
  function st(s) { return ST[s] || s || ''; }

  var CSS = '.zr{--zr-ink:#1d2433;--zr-mut:#6b7385;--zr-line:#e3e6ee;--zr-bg:#fff;--zr-ok:#17794a;--zr-no:#b3341f;--zr-acc:#1f4fa8;color:var(--zr-ink);background:var(--zr-bg);border:1px solid var(--zr-line);border-radius:14px;padding:18px;max-width:760px;margin:0 auto;font:15px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}'
    + '@media(prefers-color-scheme:dark){.zr{--zr-ink:#e9ecf4;--zr-mut:#98a1b5;--zr-line:#2c3347;--zr-bg:#141a28;--zr-ok:#4fd08c;--zr-no:#ff8a73;--zr-acc:#8fb3ff}}'
    + '.zr h3{margin:0;font-size:19px}.zr h4{margin:20px 0 8px;font-size:14px;color:var(--zr-mut);font-weight:700;letter-spacing:.02em}.zr small,.zr .mut{color:var(--zr-mut)}'
    + '.zr-head{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:flex-end;border-bottom:2px solid var(--zr-ink);padding-bottom:10px;margin-bottom:14px}'
    + '.zr-sum{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin:0 0 6px}.zr-sum div{border:1px solid var(--zr-line);border-radius:10px;padding:10px 12px}'
    + '.zr-sum b{display:block;font-size:22px;font-variant-numeric:tabular-nums}.zr-sum span{font-size:12px;color:var(--zr-mut)}'
    + '.zr table{width:100%;border-collapse:collapse;font-size:14px}.zr th{text-align:left;font-weight:600;color:var(--zr-mut);font-size:12px;border-bottom:1px solid var(--zr-line);padding:6px 6px}'
    + '.zr td{padding:7px 6px;border-bottom:1px solid var(--zr-line);vertical-align:top}.zr td.r,.zr th.r{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}'
    + '.zr .pos{color:var(--zr-ok);font-weight:700}.zr .neg{color:var(--zr-no);font-weight:700}.zr .empty{color:var(--zr-mut);font-style:italic;padding:6px 0}'
    + '.zr-note{margin-top:18px;padding:10px 12px;border-radius:10px;background:rgba(31,79,168,.08);font-size:13px}'
    + '@media print{.zr{border:0;max-width:none;padding:0}.zr-noprint{display:none!important}}';
  var inj = false;
  function css() { if (inj) return; inj = true; var s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); }

  function table(cols, rows, empty) {
    if (!rows.length) return '<div class="empty">' + esc(empty) + '</div>';
    return '<div style="overflow-x:auto"><table><thead><tr>' + cols.map(function (c) { return '<th' + (c.r ? ' class="r"' : '') + '>' + esc(c.h) + '</th>'; }).join('') + '</tr></thead><tbody>'
      + rows.map(function (r) { return '<tr>' + r.map(function (c, i) { return '<td' + (cols[i].r ? ' class="r"' : '') + '>' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
  }
  function pendingBlock(list) {
    return table([{ h: 'Aksyon' }, { h: 'Pwen', r: 1 }, { h: 'Egzekisyon' }],
      (list || []).map(function (p) { var d = Number(p.delta || 0); return [esc(p.title), '<span class="' + (d >= 0 ? 'pos' : 'neg') + '">' + sg(d) + ' G</span>', p.status === 'hold' ? 'Bloke pa Zetwal' : p.status === 'insufficient' ? 'Pa gen ase pwen' : 'Anvan ' + esc(dm(p.release_at) + ' ' + hm(p.release_at)) + ' (48 è maks)']; }),
      'Pa gen mouvman pwen ki ap tann.');
  }

  function userHtml(d) {
    var h = '<h4>Rezime pwen</h4><div class="zr-sum"><div><b>' + n2(d.balance) + ' G</b><span>Solde ou kounye a</span></div><div><b class="pos">+' + n2(d['in']) + '</b><span>Antre jodi a</span></div><div><b class="neg">−' + n2(d.out) + '</b><span>Sòti jodi a</span></div></div>';
    h += '<h4>Mouvman jodi a</h4>' + table([{ h: 'Lè' }, { h: 'Sa' }, { h: 'Detay' }, { h: 'Pwen', r: 1 }, { h: 'Solde', r: 1 }],
      (d.lines || []).map(function (l) { var x = Number(l.delta || 0); return [esc(hm(l.at)), esc(kind(l.kind)), esc([l.reason, l.note, l['with']].filter(Boolean).join(' · ')), '<span class="' + (x >= 0 ? 'pos' : 'neg') + '">' + sg(x) + '</span>', l.after == null ? '' : n2(l.after)]; }), 'Okenn mouvman pwen jodi a.');
    h += '<h4>Pwen ki ap tann otorizasyon</h4>' + pendingBlock(d.pending);
    h += '<h4>Kòmand</h4>' + table([{ h: 'Lè' }, { h: 'Patnè' }, { h: 'Eta' }, { h: 'Total', r: 1 }],
      (d.orders || []).map(function (o) { return [esc(hm(o.at)), esc(o.partner || ''), esc(st(o.status)), n2(o.total) + ' G']; }), 'Okenn kòmand.');
    h += '<h4>Taksi</h4>' + table([{ h: 'Lè' }, { h: 'Trajè' }, { h: 'Eta' }, { h: 'Pri', r: 1 }],
      (d.rides || []).map(function (r) { return [esc(hm(r.at)), esc((r.from || '') + (r.to ? ' → ' + r.to : '')), esc(st(r.status)), n2(r.price) + ' G']; }), 'Okenn kous.');
    h += '<h4>Kolis ki nan men Zetwal</h4>' + table([{ h: 'Kòmand' }, { h: 'Patnè' }, { h: 'Jou ki rete', r: 1 }],
      (d.parcels || []).map(function (p) { return ['#' + esc(p.order), esc(p.partner || ''), esc(String(p.days_left)) + ' jou (jiska ' + esc(dm(p.expires_at)) + ')']; }), 'Okenn kolis ap tann.');
    var w = d.waits || [];
    if (w.length) h += '<h4>Frè datant</h4>' + table([{ h: 'Lè' }, { h: 'Minit' }, { h: 'Frè', r: 1 }, { h: 'Peye' }],
      w.map(function (x) { return [esc(hm(x.at)), Math.floor((x.sec || 0) / 60) + ':' + ('0' + ((x.sec || 0) % 60)).slice(-2), n2(x.fee) + ' G', x.charged ? 'Wi' : 'Ap tann']; }), '');
    return h;
  }
  function partnerHtml(d) {
    var p = d.partner || {};
    var rn = d.rate_notice, h0 = rn ? '<div class="zr-note" style="margin:0 0 12px"><b>Chanjman to Zetwal</b> : patnè ' + n2(rn.partner) + ' %, achtè ' + n2(rn.markup) + ' % a pati de ' + esc(dm(rn.effective_at)) + ' (anvan : ' + n2(rn.old_partner) + ' % / ' + n2(rn.old_markup) + ' %). Zetwal ap kontakte w pou eksplike.</div>' : '';
    var h = h0 + '<h4>Rezime ' + esc(p.name || 'patnè') + '</h4><div class="zr-sum"><div><b>' + esc(String(d.received_today || 0)) + '</b><span>Kòmand resevwa jodi a</span></div><div><b>' + esc(String(d.open_orders || 0)) + '</b><span>Kòmand ouvè</span></div><div><b>' + n2(d.sold_today) + ' G</b><span>Vann fini jodi a</span></div></div>';
    h += '<h4>Kòmand</h4>' + table([{ h: 'Lè' }, { h: 'Kliyan' }, { h: 'Eta' }, { h: 'Total', r: 1 }],
      (d.orders || []).map(function (o) { return [esc(hm(o.at)), esc(o.client || ''), esc(st(o.status)), n2(o.total) + ' G']; }), 'Okenn kòmand.');
    h += '<h4>Kolis kliyan absan (nan men Zetwal)</h4>' + table([{ h: 'Kòmand' }, { h: 'Jou ki rete', r: 1 }],
      (d.parcels || []).map(function (x) { return ['#' + esc(x.order), esc(String(x.days_left)) + ' jou (jiska ' + esc(dm(x.expires_at)) + ')']; }), 'Okenn kolis.');
    h += '<h4>Retrè lajan</h4>' + table([{ h: 'Montan', r: 1 }, { h: 'Metòd' }, { h: 'Eta' }],
      (d.withdrawals || []).map(function (x) { return [n2(x.amount) + ' G', esc(x.method || ''), esc(st(x.status)) + (x.pay_after ? ' · apre ' + esc(dm(x.pay_after)) : '')]; }), 'Okenn retrè.');
    var it = d.items || {};
    h += '<h4>Pwodui</h4><div>' + esc(String(it.total || 0)) + ' pwodui' + (it.unavailable ? ' · ' + esc(String(it.unavailable)) + ' endisponib' : '') + '</div>';
    h += '<h4>Pwen ki ap tann otorizasyon</h4>' + pendingBlock(d.pending);
    return h;
  }

  function render(d, role, opts) {
    css(); opts = opts || {};
    if (!d) return '<div class="zr"><div class="empty">Pa gen rapò pou jou sa a.</div></div>';
    var title = role === 'partner' ? 'Rapò patnè' : 'Rapò mwen';
    return '<div class="zr"><div class="zr-head"><div><h3>' + title + '</h3><small>' + esc(dayLong(d.day)) + ' · rapò 22 è (lè Ayiti)</small></div>'
      + '<div class="zr-noprint"><button type="button" class="zr-print" onclick="window.print()" style="min-height:40px;padding:0 14px;border-radius:99px;border:1px solid currentColor;background:none;color:inherit;font-weight:700;cursor:pointer">Enprime</button></div></div>'
      + (role === 'partner' ? partnerHtml(d) : userHtml(d))
      + '<div class="zr-note">Ranbouseman ak konpansasyon fèt nan 48 è maksimòm : Zetwal gen 24 è pou verifye, epi si pa gen okenn desizyon, mouvman an fèt otomatikman.</div></div>';
  }


  /* Montre le rapport de l'utilisateur connecté dans un conteneur (onglet « Rapò » du profil). */
  var cur = null;
  async function mount(box, sb, day) {
    css(); if (!box) return;
    box.innerHTML = '<div class="zr"><div class="empty">Ap chaje rapò a…</div></div>';
    var r = null;
    try { r = await sb.rpc('report_mine', { p_day: day || null }); } catch (e) { r = null; }
    var d = r && r.data;
    if (!d || !d.ok) { box.innerHTML = '<div class="zr"><div class="empty">Rapò a pa disponib kounye a. Eseye ankò nan kèk minit.</div></div>'; return; }
    if (!d.day) { box.innerHTML = '<div class="zr"><h3>Rapò 22 è</h3><div class="empty">Poko gen rapò. Chak swa a 22 è (lè Ayiti), si w te gen aktivite, ou resevwa rapò w la isit la.</div></div>'; return; }
    var sel = '<div class="zr-noprint" style="max-width:760px;margin:0 auto 10px"><label style="font-size:13px;color:inherit">Jou : <select id="zr-day" style="min-height:40px;border-radius:10px;padding:0 10px">'
      + (d.days || []).map(function (x) { return '<option value="' + esc(x) + '"' + (x === d.day ? ' selected' : '') + '>' + esc(dayLong(x)) + '</option>'; }).join('') + '</select></label></div>';
    var html = sel;
    if (d.user) html += render(Object.assign({ day: d.day }, d.user), 'user');
    (d.partners || []).forEach(function (p) { html += '<div style="height:14px"></div>' + render(Object.assign({ day: d.day }, p), 'partner'); });
    if (!d.user && !(d.partners || []).length) html += '<div class="zr"><div class="empty">Pa gen rapò pou jou sa a.</div></div>';
    box.innerHTML = html;
    var se = box.querySelector('#zr-day'); if (se) se.onchange = function () { mount(box, sb, se.value); };
  }

  G.ZRap = { render: render, css: css, mount: mount };
})(window);

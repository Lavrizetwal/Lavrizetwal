/* Zetwal — retrait en argent du partenaire (shop.html « Magazen mwen », taxi.html « Patnè »).
   Règles : minimum 50 G, aucun frais, demande 24 h à l'avance, paiement du lundi au jeudi
   (demande faite à partir du vendredi : lundi à partir de midi), code qui change chaque minute.
   Les points sont débités par l'opération « charge » (raison « retrait ») avant la création de la demande. */
(function (G) {
  'use strict';
  var MODES = { especes: 'Lajan kach (siyen lè w resevwa)', moncash: 'MonCash', virement: 'Vireman bank' };
  var ERR = {
    auth: 'Konekte w anvan.', not_partner: 'Kont sa a pa patnè aktif.', method: 'Chwazi yon mòd peman.', min: 'Minimòm retrè a se 50 G.',
    max: 'Montan an twò gwo.', too_many: 'Ou gen 3 demann ki poko peye. Tann youn peye.', account: 'Antre nimewo MonCash la oswa kont bank la.',
    no_debit: 'Pwen yo pa t retire. Eseye ankò.', duplicate: 'Demann sa a deja anrejistre.', insufficient: 'Ou pa gen ase pwen.'
  };
  var CSS = '.zr{border:1px solid rgba(128,128,128,.35);border-radius:12px;padding:12px;margin:0 0 14px}.zr h4{margin:0 0 6px;font-size:15px}'
    + '.zr small,.zr .zr-n{display:block;opacity:.8;font-size:12.5px;line-height:1.45}.zr label{display:block;margin:8px 0 3px;font-size:13px}'
    + '.zr input,.zr select{width:100%;box-sizing:border-box;padding:9px;border-radius:8px;border:1px solid rgba(128,128,128,.5);background:transparent;color:inherit;font:inherit}'
    + '.zr button{margin-top:10px;width:100%;padding:10px;border-radius:9px;border:0;font:inherit;font-weight:700;cursor:pointer;background:#e0a800;color:#111}'
    + '.zr button[disabled]{opacity:.5}.zr button.zr-s{background:transparent;color:inherit;border:1px solid rgba(128,128,128,.5);font-weight:500}'
    + '.zr .zr-row{border-top:1px solid rgba(128,128,128,.25);padding:9px 0;font-size:13.5px}.zr .zr-code{font-size:30px;letter-spacing:6px;font-weight:800;text-align:center;margin:6px 0}'
    + '.zr .zr-err{color:#d33;font-size:13px;margin-top:6px}';

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return (Math.round(Number(n) * 100) / 100).toLocaleString('fr-FR'); }
  function when(t) {
    try { return new Date(t).toLocaleString('fr-FR', { timeZone: 'America/Port-au-Prince', weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (e) { return String(t); }
  }
  function css() {
    if (document.getElementById('zr-css')) return;
    var s = document.createElement('style'); s.id = 'zr-css'; s.textContent = CSS; document.head.appendChild(s);
  }

  function render(el, o) {
    css();
    var sb = o.sb, timer = null, busy = false;
    function stop() { if (timer) { clearTimeout(timer); timer = null; } }
    async function load() {
      stop();
      if (!document.body.contains(el)) return;
      var list = [];
      try { list = (await sb.rpc('withdrawal_mine')).data || []; } catch (e) {}
      var h = '<div class="zr"><h4>Retire lajan</h4>'
        + '<span class="zr-n">Minimòm 50 G, pa gen frè. Mande 24 è davans. Peman fèt lendi rive jedi. Demann ki fèt depi vandredi resevwa lendi apati midi. '
        + 'Pou peye w, Zetwal mande yon kòd 6 chif ki chanje chak minit, ki parèt sèlman nan kont ou.</span>'
        + '<label>Montan (pwen = goud)</label><input id="zr-amt" type="number" min="50" step="1" inputmode="numeric">'
        + '<label>Kijan pou n peye w</label><select id="zr-mode">' + Object.keys(MODES).map(function (k) { return '<option value="' + k + '">' + MODES[k] + '</option>'; }).join('') + '</select>'
        + '<div id="zr-accw" style="display:none"><label>Nimewo MonCash / kont bank</label><input id="zr-acc" maxlength="80"></div>'
        + '<button id="zr-go" type="button">Mande retrè a</button><div class="zr-err" id="zr-err"></div>';
      h += list.map(function (w) {
        var st = w.status === 'paid' ? 'Peye ✓ ' + when(w.paid_at) : w.status === 'cancelled' ? 'Anile' : (w.ready ? 'Prè — pran kòd la anba' : 'Ap tann ' + when(w.pay_after));
        var rec = w.status === 'requested' && Date.now() - new Date(w.requested_at).getTime() < 14 * 60000;
        return '<div class="zr-row" data-id="' + esc(w.id) + '"><b>' + fmt(w.amount) + ' G</b> · ' + esc(MODES[w.method] || w.method) + '<br><span class="zr-n">' + esc(st) + '</span>'
          + (w.status === 'requested' && w.ready ? '<button class="zr-code-b" type="button">Wè kòd retrè a</button><div class="zr-codebox"></div>' : '')
          + (rec ? '<button class="zr-s zr-cancel" type="button">Anile (15 minit)</button>' : '') + '</div>';
      }).join('') + '</div>';
      el.innerHTML = h;
      var mode = el.querySelector('#zr-mode'), aw = el.querySelector('#zr-accw');
      function sync() { aw.style.display = mode.value === 'especes' ? 'none' : ''; }
      mode.addEventListener('change', sync); sync();
      el.querySelector('#zr-go').addEventListener('click', request);
      Array.prototype.forEach.call(el.querySelectorAll('.zr-code-b'), function (b) {
        b.addEventListener('click', function () { showCode(b.parentNode.getAttribute('data-id'), b.parentNode.querySelector('.zr-codebox'), b); });
      });
      Array.prototype.forEach.call(el.querySelectorAll('.zr-cancel'), function (b) {
        b.addEventListener('click', function () { cancel(b.parentNode.getAttribute('data-id'), b); });
      });
    }
    function say(m) { var e = el.querySelector('#zr-err'); if (e) e.textContent = m || ''; }
    async function request() {
      if (busy) return; busy = true;
      var btn = el.querySelector('#zr-go'); btn.disabled = true; say('');
      try {
        var amt = Math.round(Number(el.querySelector('#zr-amt').value) * 100) / 100, mode = el.querySelector('#zr-mode').value, acc = (el.querySelector('#zr-acc').value || '').trim();
        var q = (await sb.rpc('withdrawal_quote', { p_amount: amt, p_method: mode })).data || {};
        if (!q.ok) { say(ERR[q.error] || 'Nou pa ka pran demann lan kounye a.'); return; }
        if (mode !== 'especes' && acc.length < 3) { say(ERR.account); return; }
        if (!G.ZB) { say('Sèvè pwen yo pa disponib kounye a.'); return; }
        var d = await G.ZB.pts('charge', { amount: amt, reason: 'retrait', note: 'Retrè lajan ' + mode });
        if (d && d.error === 'annule') return;
        if (!d || !d.ok || !d.txn) { say(d && d.error === 'insufficient' ? ERR.insufficient : 'Pwen yo pa t retire. Eseye ankò.'); return; }
        var r = (await sb.rpc('withdrawal_request', { p_amount: amt, p_method: mode, p_account: acc || null, p_txn: d.txn })).data || {};
        if (!r.ok) {
          try { await G.ZB.pts('refund', { txn: d.txn }); } catch (e) {}
          say((ERR[r.error] || 'Demann lan pa pase.') + ' Pwen yo tounen.'); return;
        }
        busy = false; await load(); return;
      } catch (e) { say('Erè rezo. Verifye pwen ou anvan w eseye ankò.'); }
      finally { busy = false; var b = el.querySelector('#zr-go'); if (b) b.disabled = false; }
    }
    async function cancel(id, b) {
      b.disabled = true;
      try {
        var w = ((await sb.rpc('withdrawal_mine')).data || []).filter(function (x) { return x.id === id; })[0];
        var txn = w && w.txn;
        if (!txn) { say('Pa ka anile.'); return; }
        var rf = await G.ZB.pts('refund', { txn: txn });
        if (!rf || !rf.ok) { say('Pa ka anile ankò (15 minit pase).'); return; }
        await sb.rpc('withdrawal_cancel', { p_id: id });
      } catch (e) { say('Erè rezo.'); }
      load();
    }
    async function showCode(id, box, b) {
      stop();
      async function tick() {
        if (!document.body.contains(box)) return;
        var r = (await sb.rpc('withdrawal_code', { p_id: id })).data || {};
        if (!r.ok) { box.innerHTML = '<div class="zr-err">' + (r.error === 'closed' ? 'Peman fèt lendi rive jedi sèlman.' : r.error === 'too_early' ? 'Poko lè.' : 'Kòd la pa disponib.') + '</div>'; return; }
        box.innerHTML = '<div class="zr-code">' + esc(r.code) + '</div><span class="zr-n">Kòd la chanje nan <b>' + esc(r.secs) + '</b> segonn. Montre l bay ajan Zetwal la sèlman lè w la.</span>';
        timer = setTimeout(tick, Math.max(1, Number(r.secs)) * 1000 + 300);
      }
      b.style.display = 'none'; tick();
    }
    load();
    return { reload: load, stop: stop };
  }

  G.ZRetrait = { render: render, VERSION: '2026-12-v1' };
})(window);

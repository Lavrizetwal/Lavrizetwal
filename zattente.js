/* Zetwal — minuteur d'attente (5 min gratuites, puis 1 G / 6 s, plafond 10 min) et colis gardé 7 jours.
   Tout est calculé par le serveur (RPC wait_state / parcel_status) ; ce module ne fait qu'afficher et compter les secondes.
   Utilisation : ZWait.html('order'|'ride', id, 'client'|'driver') dans une carte, puis ZWait.scan(). */
(function (G) {
  if (G.ZWait) return;
  var CSS = '.zw{margin:10px 0;padding:12px 14px;border-radius:14px;border:1px solid rgba(255,184,77,.35);background:rgba(255,184,77,.07);font-family:inherit}'
    + '.zw.bad{border-color:rgba(255,107,107,.4);background:rgba(255,107,107,.08)}.zw.ok{border-color:rgba(0,224,138,.3);background:rgba(0,224,138,.07)}'
    + '.zw b{display:block;font-size:.95rem}.zw .zw-t{font-size:1.9rem;font-weight:700;font-variant-numeric:tabular-nums;line-height:1.15;margin:4px 0}'
    + '.zw small{display:block;font-size:.76rem;opacity:.75;line-height:1.45;margin-top:4px}'
    + '.zw .zw-bar{height:6px;border-radius:99px;background:rgba(255,255,255,.12);overflow:hidden;margin-top:8px}.zw .zw-bar i{display:block;height:100%;background:#FFB84D;border-radius:99px;transition:width .9s linear}'
    + '.zw button{margin-top:10px;min-height:44px;padding:0 16px;border-radius:99px;border:1px solid currentColor;background:none;color:inherit;font-weight:700;cursor:pointer}';
  function css() { if (document.getElementById('zw-css')) return; var s = document.createElement('style'); s.id = 'zw-css'; s.textContent = CSS; document.head.appendChild(s); }
  function S() { return G.sb || G.db || null; }
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function mmss(s) { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function fee(sec) { return Math.floor(Math.max(0, Math.min(sec, 600) - 300) / 6); }
  function dstr(iso) { try { return new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'America/Port-au-Prince' }); } catch (e) { return ''; } }

  function html(kind, id, role) { return '<div class="zw" data-zw="' + esc(kind) + ':' + esc(id) + '" data-role="' + esc(role || 'client') + '" hidden></div>'; }

  async function bind(el) {
    if (el._zw) return; el._zw = 1;
    css();
    var parts = el.getAttribute('data-zw').split(':'), kind = parts[0], id = parts.slice(1).join(':'), role = el.getAttribute('data-role') || 'client';
    var st = null, got = 0, off = 0, tm = null, stop = false;
    async function pull() {
      var sb = S(); if (!sb) return;
      try {
        if (kind === 'parcel') { var r = await sb.rpc('parcel_status', { p_order: id }); st = r && r.data; }
        else { var r2 = await sb.rpc('wait_state', { p_kind: kind, p_id: id }); st = r2 && r2.data; if (st && st.now) off = new Date(st.now).getTime() - Date.now(); }
        got = Date.now();
      } catch (e) { /* on garde l'état précédent */ }
    }
    function draw() {
      if (stop || !document.body.contains(el)) { stop = true; if (tm) clearInterval(tm); return; }
      if (!st || !st.ok) { el.hidden = true; return; }
      if (kind === 'parcel') { drawParcel(); return; }
      if (!st.started) { el.hidden = true; return; }
      var arr = new Date(st.arrived_at).getTime();
      var raw = st.running ? Math.max(0, (Date.now() + off - arr) / 1000) : st.elapsed_sec;
      var sc = Math.min(raw, 600), f = st.running ? fee(sc) : st.fee;
      var cl = role === 'client', h = '', cls = '';
      if (st.running && sc < 300) {
        h = '<b>' + (cl ? 'Chofè a rive — ou gen 5 minit gratis' : 'Ou rive — kliyan an gen 5 minit gratis') + '</b><div class="zw-t">' + mmss(300 - sc) + '</div>'
          + '<div class="zw-bar"><i style="width:' + Math.round(sc / 3) + '%"></i></div>'
          + '<small>Apre sa : 10 G chak minit (1 G chak 6 segonn), jiska 10 minit apre rive a (maksimòm 50 G).</small>';
      } else if (st.running && sc < 600) {
        cls = 'bad'; h = '<b>' + (cl ? 'Frè datant ap kouri' : 'Kliyan an ap peye datant') + '</b><div class="zw-t">' + f + ' G</div>'
          + '<small>Plafon an rive nan ' + mmss(600 - sc) + '. ' + (cl ? 'Rive vit : chak 6 segonn koute 1 G.' : 'Pati pa w : ' + (Math.round(f * 0.3 * 100) / 100) + ' G.') + '</small>';
      } else if (st.running) {
        cls = 'bad'; h = '<b>' + (cl ? 'Plafon datant rive : 50 G' : 'Plafon rive — 10 minit pase') + '</b>'
          + '<small>' + (cl ? 'Chofè a ka deklare w absan kounye a. Kolis la ap rete nan men Zetwal 7 jou.' : 'Ou ka deklare kliyan an absan.') + '</small>'
          + (!cl && st.can_declare_absent ? '<button type="button" data-zw-abs>Kliyan an absan</button>' : '');
      } else if (f > 0) {
        cls = st.charged ? 'ok' : 'bad';
        h = '<b>Frè datant : ' + f + ' G</b><small>' + (st.charged ? 'Peye.' : (cl ? 'Pwen yo ap retire nan kont ou.' : 'Kliyan an poko peye.')) + '</small>';
      } else { el.hidden = true; return; }
      el.className = 'zw ' + cls; el.hidden = false; el.innerHTML = h;
      var bt = el.querySelector('[data-zw-abs]');
      if (bt) bt.onclick = async function () {
        bt.disabled = true;
        try { var r = await S().rpc('wait_mark_absent', { p_kind: kind, p_id: id }); if (r && r.data && r.data.ok) { await pull(); draw(); if (G.loadJobs) G.loadJobs(); } else bt.disabled = false; } catch (e) { bt.disabled = false; }
      };
      if (!st.running && tm) { clearInterval(tm); tm = null; }
    }
    function drawParcel() {
      if (!st.held) { el.hidden = !(st.status === 'expired'); if (st.status === 'expired') { el.className = 'zw bad'; el.hidden = false; el.innerHTML = '<b>Delè 7 jou a pase</b><small>Pati partenè a reprann kolis la. Kliyan an pèdi 5 % pri atik la.</small>'; } return; }
      var left = st.days_left, cl = role === 'client', pt = role === 'partner';
      var msg = cl ? 'Ou pa t la lè chofè a rive. Kolis ou a rete nan men Zetwal ; ou gen ' + left + ' jou pou vin pran li (jiska ' + dstr(st.expires_at) + '). Si ou vini, ou pèdi sèlman taksi a ki te peye deja. Ou ka kòmande yon lòt taksi pou yo livre l ba ou.'
        : pt ? 'Kliyan an te absan. Kolis la nan men Zetwal pou ' + left + ' jou. Si kliyan an pa vini, ou reprann pwodui a epi ou touche 2 % pri ou a.'
        : 'Kolis la nan men Zetwal pou ' + left + ' jou (jiska ' + dstr(st.expires_at) + ').';
      el.className = 'zw'; el.hidden = false;
      el.innerHTML = '<b>📦 Kolis ap tann' + (st.status === 'redelivery' ? ' — livrezon an kou' : '') + '</b><div class="zw-t">' + left + ' jou</div><small>' + esc(msg) + '</small>';
    }
    await pull(); draw();
    if (!stop && st && st.ok && (kind === 'parcel' || st.running)) {
      tm = setInterval(function () { if (Date.now() - got > 20000) pull().then(draw); else draw(); }, 1000);
    }
  }
  function scan(root) { var l = (root || document).querySelectorAll('.zw[data-zw]'); for (var i = 0; i < l.length; i++) bind(l[i]); }

  /* Frais d'attente dus : le client les paie (opération « charge ») puis le serveur vérifie le débit. */
  var busy = false, last = 0;
  async function consumeDue() {
    if (busy || Date.now() - last < 300000 || !S() || !G.ZB || !G.ZB.pts) return; busy = true; last = Date.now();
    try {
      var r = await S().rpc('wait_mine_due'); var due = (r && r.data) || [];
      for (var i = 0; i < due.length; i++) {
        var w = due[i];
        var d = await G.ZB.pts('charge', { amount: Number(w.fee), reason: 'attente', note: 'Frè datant ' + Number(w.fee) + ' G' });
        if (d && d.error === 'annule') break;
        if (d && d.ok && d.txn) await S().rpc('wait_charged', { p_wait: w.id, p_txn: d.txn });
        else break;   /* solde insuffisant : on réessaiera plus tard */
      }
    } catch (e) { /* silencieux */ } finally { busy = false; }
  }

  G.ZWait = { html: html, scan: scan, consumeDue: consumeDue };
})(window);

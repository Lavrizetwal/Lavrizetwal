/* Zetwal — conversation client / Zetwal / partenaire.
   Un seul fil par (client, partenaire, commande) ; le relais est automatique côté base de données.
   Un message avec contact ou produit interdit est retenu : seul son auteur et Zetwal le voient. */
(function (G) {
  'use strict';
  var CSS = '.zc-m{position:fixed;inset:0;z-index:99998;background:rgba(0,0,0,.6);display:flex;align-items:flex-end;justify-content:center}'
    + '.zc-b{background:#fff;color:#111;width:100%;max-width:560px;height:86vh;display:flex;flex-direction:column;border-radius:16px 16px 0 0;font:15px/1.4 system-ui,sans-serif}'
    + '.zc-h{display:flex;justify-content:space-between;align-items:center;padding:12px 14px;border-bottom:1px solid #ddd}.zc-h b{font-size:16px}'
    + '.zc-h button{border:0;background:#eee;border-radius:8px;padding:6px 10px;cursor:pointer;font:inherit}'
    + '.zc-n{font-size:12.5px;padding:8px 14px;background:#fff6d6;border-bottom:1px solid #ecd480}'
    + '.zc-l{flex:1;overflow:auto;padding:12px 14px;display:flex;flex-direction:column;gap:8px}'
    + '.zc-g{max-width:82%;padding:8px 11px;border-radius:12px;background:#f0f0f0;word-wrap:break-word;white-space:pre-wrap}'
    + '.zc-g.me{align-self:flex-end;background:#ffe9a8}.zc-g small{display:block;opacity:.65;font-size:11.5px;margin-bottom:2px}'
    + '.zc-g.held{background:#fde0e0;border:1px dashed #c33}.zc-g button{margin:6px 6px 0 0;padding:4px 8px;border-radius:6px;border:0;cursor:pointer}'
    + '.zc-f{display:flex;gap:8px;padding:10px 14px;border-top:1px solid #ddd}.zc-f textarea{flex:1;resize:none;height:44px;padding:8px;border-radius:8px;border:1px solid #999;font:inherit}'
    + '.zc-f button{padding:0 16px;border-radius:8px;border:0;background:#e0a800;font-weight:700;cursor:pointer}.zc-e{color:#c33;font-size:12.5px;padding:0 14px 6px;min-height:1em}'
    + '.zc-i{border:1px solid rgba(128,128,128,.35);border-radius:12px;padding:10px;margin:0 0 14px}.zc-i .row{padding:8px 0;border-top:1px solid rgba(128,128,128,.25);cursor:pointer;font-size:13.5px}'
    + '.zc-i .row:first-of-type{border-top:0}.zc-i .u{background:#c33;color:#fff;border-radius:10px;padding:1px 7px;font-size:12px;margin-left:6px}';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function css() { if (document.getElementById('zc-css')) return; var s = document.createElement('style'); s.id = 'zc-css'; s.textContent = CSS; document.head.appendChild(s); }
  function sbOf(o) { return (o && o.sb) || G.sb; }
  function tm(t) { try { return new Date(t).toLocaleString('fr-FR', { timeZone: 'America/Port-au-Prince', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } }

  function view(sb, id, title) {
    css();
    var mask = document.createElement('div'); mask.className = 'zc-m'; mask.setAttribute('role', 'dialog'); mask.setAttribute('aria-modal', 'true');
    mask.innerHTML = '<div class="zc-b"><div class="zc-h"><b id="zc-t">' + esc(title || 'Mesaj') + '</b><button type="button" id="zc-x">Fèmen</button></div>'
      + '<div class="zc-n">Mesaj yo pase pa Zetwal. Pa pataje kontak (telefòn, imèl, lyen, rezo sosyal) ni pwodwi entèdi : mesaj la ap bloke.</div>'
      + '<div class="zc-l" id="zc-l" aria-live="polite"></div><div class="zc-e" id="zc-e"></div>'
      + '<div class="zc-f"><textarea id="zc-i" maxlength="1000" placeholder="Ekri mesaj ou…"></textarea><button type="button" id="zc-s">Voye</button></div></div>';
    document.body.appendChild(mask);
    var $ = function (k) { return mask.querySelector('#' + k); }, timer = null, last = '', role = null, closed = false;
    function stop() { closed = true; if (timer) clearTimeout(timer); try { document.body.removeChild(mask); } catch (e) {} }
    async function load() {
      if (closed) return;
      var r = {}; try { r = (await sb.rpc('thread_get', { p_thread: id })).data || {}; } catch (e) {}
      if (r.ok) {
        role = r.role;
        var t = (r.partner ? r.partner : 'Zetwal') + (r.client ? ' · ' + r.client : '') + (r.topic ? ' — ' + r.topic : '');
        $('zc-t').textContent = title || t;
        var sig = JSON.stringify(r.messages.map(function (m) { return [m.id, m.held]; }));
        if (sig !== last) {
          last = sig; var l = $('zc-l'), near = l.scrollHeight - l.scrollTop - l.clientHeight < 80;
          l.innerHTML = r.messages.map(function (m) {
            return '<div class="zc-g' + (m.mine ? ' me' : '') + (m.held ? ' held' : '') + '"><small>' + esc(m.name) + ' · ' + esc(tm(m.at)) + '</small>' + esc(m.body)
              + (m.held ? '<br><small>' + (role === 'staff' ? 'Retenu (' + esc(m.reason || '') + ')' : 'Mesaj la bloke : Zetwal ap gade l anvan l voye l.') + '</small>' : '')
              + (m.held && role === 'staff' ? '<br><button data-r="1" data-id="' + m.id + '">Voye l</button><button data-r="0" data-id="' + m.id + '">Efase l</button>' : '') + '</div>';
          }).join('') || '<div class="zc-n" style="background:none;border:0">Ekri premye mesaj la.</div>';
          if (near || !l.__seen) l.scrollTop = l.scrollHeight; l.__seen = 1;
        }
      }
      timer = setTimeout(load, 7000);
    }
    $('zc-x').addEventListener('click', stop);
    mask.addEventListener('click', function (e) { if (e.target === mask) stop(); });
    mask.addEventListener('click', async function (e) {
      var b = e.target.closest && e.target.closest('button[data-r]'); if (!b) return;
      b.disabled = true; await sb.rpc('thread_review', { p_msg: parseInt(b.getAttribute('data-id'), 10), p_release: b.getAttribute('data-r') === '1' }); last = ''; load();
    });
    async function send() {
      var i = $('zc-i'), v = i.value.trim(); if (!v) return; $('zc-e').textContent = '';
      if (G.ZGuard && ZGuard.hasContact(v)) { $('zc-e').textContent = ZGuard.MSG; return; }
      $('zc-s').disabled = true;
      try {
        var r = (await sb.rpc('thread_send', { p_thread: id, p_body: v })).data || {};
        if (r.ok) { i.value = ''; $('zc-e').textContent = r.held ? 'Mesaj la bloke : Zetwal ap gade l anvan l voye l.' : ''; last = ''; if (timer) clearTimeout(timer); load(); }
        else $('zc-e').textContent = { rate: 'Twò vit. Tann yon ti moman.', closed: 'Konvèsasyon sa a fèmen.', length: 'Mesaj la twò long.' }[r.error] || 'Mesaj la pa pati.';
      } catch (e) { $('zc-e').textContent = 'Erè rezo.'; }
      $('zc-s').disabled = false;
    }
    $('zc-s').addEventListener('click', send);
    $('zc-i').addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
    load(); try { $('zc-i').focus(); } catch (e) {}
    return { close: stop };
  }

  /* client : ouvre (ou retrouve) la conversation avec un partenaire / Zetwal */
  async function open(o) {
    o = o || {}; var sb = sbOf(o); if (!sb) return;
    if (!G._me && o.needLogin) { o.needLogin(); return; }
    var r = {}; try { r = (await sb.rpc('thread_open', { p_partner: o.partnerId || null, p_order: o.orderId || null, p_topic: o.topic || null })).data || {}; } catch (e) {}
    if (!r.ok) { alert(r.error === 'auth' ? 'Konekte pou w voye yon mesaj.' : r.error === 'too_many' ? 'Twòp konvèsasyon jodi a.' : 'Nou pa ka louvri konvèsasyon an.'); return; }
    return view(sb, r.id, o.title || null);
  }
  function openThread(o) { var sb = sbOf(o); if (sb && o.id) return view(sb, o.id, o.title || null); }

  /* boîte de réception (partenaire ou Zetwal) */
  function inbox(el, o) {
    css(); o = o || {}; var sb = sbOf(o), alive = true;
    async function paint() {
      if (!alive || !document.body.contains(el)) return;
      var list = []; try { list = (await sb.rpc('thread_list')).data || []; } catch (e) {}
      var unread = list.reduce(function (n, t) { return n + (t.unread || 0); }, 0), held = list.reduce(function (n, t) { return n + (t.held || 0); }, 0);
      el.innerHTML = '<div class="zc-i"><b>Mesaj</b>' + (unread ? '<span class="u">' + unread + '</span>' : '') + (o.staff && held ? '<span class="u" style="background:#a60">' + held + ' retni</span>' : '')
        + (list.length ? list.map(function (t) {
          var who = o.staff ? (esc(t.client_name_staff || 'Kliyan') + (t.partner_name ? ' ↔ ' + esc(t.partner_name) : ' ↔ Zetwal')) : (t.partner_name ? esc(t.partner_name) : 'Zetwal');
          return '<div class="row" data-id="' + esc(t.id) + '"><b>' + who + '</b>' + (t.unread ? '<span class="u">' + t.unread + '</span>' : '') + (o.staff && t.held ? '<span class="u" style="background:#a60">retni</span>' : '')
            + '<br><span style="opacity:.75">' + esc(t.last_body || '') + '</span></div>';
        }).join('') : '<div style="font-size:13px;opacity:.75;margin-top:6px">Pa gen konvèsasyon pou kounye a.</div>') + '</div>';
      Array.prototype.forEach.call(el.querySelectorAll('.row'), function (r) { r.addEventListener('click', function () { var v = openThread({ sb: sb, id: r.getAttribute('data-id') }); setTimeout(paint, 500); }); });
      setTimeout(paint, 30000);
    }
    paint(); return { stop: function () { alive = false; }, reload: paint };
  }

  /* bouton « Mesaj » dans le détail d'une commande : <button data-zchat-order="uuid" data-zchat-partner="uuid"> */
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-zchat-order],[data-zchat-partner],[data-zchat-zetwal]'); if (!b) return;
    e.preventDefault();
    open({ partnerId: b.getAttribute('data-zchat-partner') || null, orderId: b.getAttribute('data-zchat-order') || null, topic: b.getAttribute('data-zchat-topic') || null });
  });

  G.ZChat = { open: open, openThread: openThread, inbox: inbox, VERSION: '2026-12-v1' };
})(window);

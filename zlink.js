/* Zetwal — « Approuver depuis mon téléphone » (sans QR code ni Bluetooth).
   Ordinateur : sur l'écran de verrouillage, un bouton affiche un code à 4 chiffres.
   Téléphone (déjà connecté au même compte) : une fenêtre apparaît ; on saisit le code puis on présente le visage / l'empreinte
   sur le téléphone. Le serveur (fonction zmfalink) vérifie la signature de la clé d'accès et ouvre la session de l'ordinateur.
   Ni visage ni empreinte ne quittent le téléphone. */
(function () {
  'use strict';
  if (window.ZLink) return;
  var ENR_KEY = 'zt_mfa_enr';
  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fbUser() { try { return (window.firebase && firebase.apps && firebase.apps.length && firebase.auth().currentUser) || null; } catch (e) { return null; } }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function api(body) { return window.ZB && ZB.call ? ZB.call('zmfalink', body) : Promise.resolve({ unavailable: true }); }
  function u8(s) { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); s += '='.repeat((4 - s.length % 4) % 4); var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  function b64(buf) { var a = new Uint8Array(buf), s = ''; for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function toGet(o) {
    return { challenge: u8(o.challenge), rpId: o.rpId, timeout: o.timeout, userVerification: o.userVerification,
      allowCredentials: (o.allowCredentials || []).map(function (c) { return { id: u8(c.id), type: 'public-key', transports: c.transports }; }) };
  }
  function assJson(c) {
    var r = c.response;
    return { id: c.id, rawId: b64(c.rawId), type: c.type, clientExtensionResults: (c.getClientExtensionResults ? c.getClientExtensionResults() : {}),
      authenticatorAttachment: c.authenticatorAttachment || undefined,
      response: { clientDataJSON: b64(r.clientDataJSON), authenticatorData: b64(r.authenticatorData), signature: b64(r.signature), userHandle: r.userHandle ? b64(r.userHandle) : null } };
  }
  function css() {
    if ($('#zl-css')) return; var s = document.createElement('style'); s.id = 'zl-css';
    s.textContent = '#zl-md{position:fixed;inset:0;z-index:2147483100;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(20,35,79,.92);color:#fff;font-family:var(--sans,Montserrat,system-ui,sans-serif)}'
      + '.zl-card{width:100%;max-width:400px;background:#101D43;border:1px solid rgba(212,175,55,.45);border-radius:20px;padding:24px 22px;text-align:center}'
      + '.zl-card h2{font-family:var(--serif,Georgia,serif);font-weight:600;font-size:1.5rem;margin:0 0 8px}.zl-card p{color:rgba(255,255,255,.75);font-size:.84rem;line-height:1.6;margin:8px 0}'
      + '.zl-code{font:700 2.6rem/1 var(--sans,system-ui);letter-spacing:.35em;color:#D4AF37;margin:14px 0;padding-left:.35em}'
      + '.zl-in{width:100%;text-align:center;font:700 1.8rem var(--sans,system-ui);letter-spacing:.35em;padding:12px;border-radius:14px;border:1px solid rgba(255,255,255,.25);background:#0B1536;color:#fff;margin:10px 0}'
      + '.zl-btn{display:block;width:100%;margin-top:10px;padding:14px 16px;border-radius:99px;border:1px solid #D4AF37;background:#D4AF37;color:#111;font:600 .74rem var(--sans,system-ui);letter-spacing:1.2px;cursor:pointer}'
      + '.zl-btn.o{background:transparent;color:#fff;border-color:rgba(255,255,255,.25)}.zl-btn:disabled{opacity:.4;cursor:not-allowed}'
      + '.zl-err{color:#FF8A8A;font-size:.8rem;min-height:1.2em;margin-top:8px}.zl-ok{color:#00E08A}.zl-sm{font-size:.7rem!important;color:rgba(255,255,255,.5)!important}';
    document.head.appendChild(s);
  }

  /* ───── ORDINATEUR : bouton sur l'écran de verrouillage ───── */
  var busy = false;
  function injectButton() {
    var go = $('#zm-go'); if (!go || $('#zl-ph') || busy) return;
    var b = document.createElement('button'); b.type = 'button'; b.id = 'zl-ph'; b.className = go.className.replace(/\bo\b/, '') + ' o';
    b.textContent = 'Apwouve depi telefòn mwen (san QR, san Bluetooth)';
    go.parentNode.insertBefore(b, go.nextSibling);
    b.addEventListener('click', startRemote);
  }
  async function startRemote() {
    var card = $('#zm-ov .zm-card'); if (!card || busy) return; busy = true;
    var saved = card.innerHTML;
    card.innerHTML = '<h2>Apwobasyon sou telefòn</h2><p>K ap kreye demann nan…</p>';
    var r = await api({ op: 'start' });
    if (!r || !r.ok) {
      var m = r && r.error === 'rate' ? 'Twòp demann. Tann yon ti moman.' : r && r.error === 'not_enrolled' ? 'Ou poko aktive sekirite sa a.' : 'Pa ka kòmanse kounye a. Eseye ankò.';
      card.innerHTML = '<h2>Apwobasyon sou telefòn</h2><p class="zl-err" style="color:#FF8A8A">' + esc(m) + '</p><button type="button" class="zm-btn o" id="zl-back">Retounen</button>';
      $('#zl-back').addEventListener('click', function () { try { location.reload(); } catch (e) {} }); busy = false; return;
    }
    var left = r.expires_in || 180, stop = false;
    card.innerHTML = '<h2>Apwouve sou telefòn ou</h2>'
      + '<p>1. Sou telefòn ou, louvri <b>zetwal.org</b> (menm kont lan).<br>2. Yon fenèt ap parèt : antre kòd sa a.<br>3. Verifye ak vizaj oswa anprent ou.</p>'
      + '<div class="zl-code" style="font:700 2.6rem/1 sans-serif;letter-spacing:.35em;color:#D4AF37;margin:14px 0">' + esc(r.code) + '</div>'
      + '<p class="zl-sm" id="zl-t"></p><div class="zl-err" id="zl-e" role="alert"></div>'
      + '<button type="button" class="zm-btn o" id="zl-x">Anile</button>'
      + '<p class="zl-sm">Pa gen QR kòd, pa gen Bluetooth. Zetwal pa janm wè vizaj ou : se telefòn nan ki verifye l.</p>';
    function tick() { var t = $('#zl-t'); if (t) t.textContent = 'Kòd la ekspire nan ' + left + ' segonn'; }
    tick();
    var cd = setInterval(function () { left--; if (left <= 0) { fin('Kòd la ekspire. Eseye ankò.'); } else tick(); }, 1000);
    var pl = setInterval(async function () {
      if (stop) return;
      var s = await api({ op: 'poll', id: r.id });
      if (!s || !s.ok) return;
      if (s.state === 'approved') { stop = true; clearInterval(cd); clearInterval(pl); card.innerHTML = '<h2>Apwouve ✓</h2><p>Ou konekte. Ap chaje…</p>'; if (window.ZB && ZB.drop) ZB.drop(); setTimeout(function () { try { location.reload(); } catch (e) {} }, 400); }
      else if (s.state === 'denied') fin('Telefòn nan refize demann nan.');
      else if (s.state === 'expired' || s.state === 'cancelled' || s.state === 'none' || s.state === 'used') fin('Demann nan fini. Eseye ankò.');
    }, 2000);
    function fin(msg) {
      if (stop) return; stop = true; clearInterval(cd); clearInterval(pl);
      card.innerHTML = '<h2>Apwobasyon sou telefòn</h2><p style="color:#FF8A8A">' + esc(msg) + '</p><button type="button" class="zm-btn" id="zl-again">Eseye ankò</button><button type="button" class="zm-btn o" id="zl-back2">Retounen</button>';
      $('#zl-again').addEventListener('click', function () { busy = false; card.innerHTML = saved; startRemote(); });
      $('#zl-back2').addEventListener('click', function () { try { location.reload(); } catch (e) {} });
    }
    $('#zl-x').addEventListener('click', function () { api({ op: 'cancel', id: r.id }); stop = true; clearInterval(cd); clearInterval(pl); try { location.reload(); } catch (e) {} });
  }

  /* ───── TÉLÉPHONE : fenêtre d'approbation ───── */
  var watching = null, showing = false;
  function place(p) { return p ? ' · ' + esc(p) : ''; }
  function showApprove(rq) {
    if (showing) return; showing = true; css();
    var m = document.createElement('div'); m.id = 'zl-md'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
    m.innerHTML = '<div class="zl-card"><h2>Yon òdinatè vle konekte</h2>'
      + '<p><b>' + esc(rq.device || 'Òdinatè') + '</b>' + place(rq.place) + '<br><span class="zl-sm">Demann lan fèt sa gen ' + Math.max(1, Math.round(rq.ago / 60)) + ' minit</span></p>'
      + '<p>Si se ou, antre kòd 4 chif ki sou ekran òdinatè a. <b>Si se pa ou, refize.</b></p>'
      + '<input class="zl-in" id="zl-c" inputmode="numeric" autocomplete="one-time-code" maxlength="4" placeholder="••••" aria-label="Kòd 4 chif">'
      + '<button type="button" class="zl-btn" id="zl-go" disabled>Apwouve ak vizaj / anprent</button>'
      + '<button type="button" class="zl-btn o" id="zl-no">Refize</button><div class="zl-err" id="zl-e" role="alert"></div></div>';
    document.body.appendChild(m);
    var inp = $('#zl-c', m), go = $('#zl-go', m), err = $('#zl-e', m);
    function close() { showing = false; try { m.remove(); } catch (e) {} }
    inp.addEventListener('input', function () { inp.value = inp.value.replace(/\D/g, '').slice(0, 4); go.disabled = inp.value.length !== 4; });
    $('#zl-no', m).addEventListener('click', async function () { await api({ op: 'deny', id: rq.id }); close(); });
    go.addEventListener('click', async function () {
      go.disabled = true; err.textContent = ''; err.className = 'zl-err';
      try {
        var o = await api({ op: 'approve_options', id: rq.id, code: inp.value });
        if (!o || !o.ok) {
          err.textContent = o && o.error === 'bad_code' ? 'Kòd la pa bon. ' + o.left + ' esè ki rete.' : o && o.error === 'denied' ? 'Twòp esè : demann nan bloke.' : 'Demann nan fini. Tounen sou òdinatè a epi rekòmanse.';
          if (o && o.error === 'bad_code') { go.disabled = false; inp.value = ''; inp.focus(); } else setTimeout(close, 2500); return;
        }
        var cred = await navigator.credentials.get({ publicKey: toGet(o.options) });
        var v = await api({ op: 'approve_verify', id: rq.id, response: assJson(cred) });
        if (!v || !v.ok) { err.textContent = 'Verifikasyon an echwe. Eseye ankò.'; go.disabled = false; return; }
        err.className = 'zl-err zl-ok'; err.textContent = 'Apwouve ✓ — òdinatè a ap louvri.'; setTimeout(close, 1800);
      } catch (e) { err.textContent = e && e.name === 'NotAllowedError' ? 'Ou anile oswa verifikasyon an pa pase. Eseye ankò.' : 'Verifikasyon an pa mache. Eseye ankò.'; go.disabled = false; }
    });
    try { inp.focus(); } catch (e) {}
  }
  async function check() {
    if (showing || document.visibilityState !== 'visible' || $('#zm-ov')) return;
    var u = fbUser(); if (!u || lsGet(ENR_KEY) !== u.uid) return;
    var r = await api({ op: 'pending' });
    if (r && r.ok && r.requests && r.requests.length) showApprove(r.requests[0]);
  }
  function startWatch() { if (watching) return; watching = setInterval(check, 6000); setTimeout(check, 2500); document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') check(); }); }

  function init() {
    css();
    new MutationObserver(injectButton).observe(document.body, { childList: true, subtree: true });
    injectButton(); startWatch();
  }
  if (document.body) init(); else document.addEventListener('DOMContentLoaded', init);
  window.ZLink = { check: check };
})();

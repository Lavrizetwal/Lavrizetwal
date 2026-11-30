/* Heure officielle d'Ayiti (America/Port-au-Prince : UTC-5 l'hiver, UTC-4 en heure d'été).
   Utilisée pour l'ouverture 8:00 / fermeture 20:00 des magasins.
   Sécurité : si le gouvernement change la règle, l'admin peut forcer le décalage via
   site_settings.haiti_utc_offset = -4 ou -5 (« auto » = règle du fuseau, par défaut). */
(function(){
  var KEY = 'zht:off', URL = 'https://mzwibzvdcwapqrtbhxox.supabase.co/rest/v1/site_settings?select=value&key=eq.haiti_utc_offset',
      PK = 'sb_publishable_2kZsCCv5jrAce6XIH8oxew_tTH2uL85';
  function ov(){
    try{ var c = JSON.parse(localStorage.getItem(KEY) || 'null'); if(c && Date.now() - c.t < 6*3600e3 && typeof c.v === 'number') return c.v; }catch(e){}
    return null;
  }
  function parts(){
    var o = ov();
    if(o !== null){
      var d = new Date(Date.now() + o*3600e3);
      return [d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()];
    }
    try{
      var p = new Intl.DateTimeFormat('en-GB', { timeZone:'America/Port-au-Prince', hourCycle:'h23', hour:'2-digit', minute:'2-digit', second:'2-digit' }).formatToParts(new Date()), x = {};
      p.forEach(function(q){ x[q.type] = +q.value; });
      if(isFinite(x.hour) && isFinite(x.minute) && isFinite(x.second)) return [x.hour % 24, x.minute, x.second];
    }catch(e){}
    var d2 = new Date(Date.now() - 5*3600e3);
    return [d2.getUTCHours(), d2.getUTCMinutes(), d2.getUTCSeconds()];
  }
  window.ZHT = { parts: parts, hour: function(){ return parts()[0]; } };
  /* lit le réglage admin (rafraîchi toutes les 6 h) */
  try{
    var c0 = JSON.parse(localStorage.getItem(KEY) || 'null');
    if(!c0 || Date.now() - c0.t > 6*3600e3){
      fetch(URL, { headers:{ apikey:PK, Authorization:'Bearer ' + PK } }).then(function(r){ return r.ok ? r.json() : []; }).then(function(a){
        var v = a && a[0] ? parseFloat(a[0].value) : NaN;
        try{ localStorage.setItem(KEY, JSON.stringify({ t:Date.now(), v:(v === -4 || v === -5) ? v : null })); }catch(e){}
      }).catch(function(){});
    }
  }catch(e){}
})();

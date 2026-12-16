/* Zetwal — freins anti-triche côté page (jeux). Ce ne sont que des freins : la vraie vérification est faite par le serveur. */
(function(){
  if(window.__zshield) return; window.__zshield=1;
  var st=document.createElement('style');
  st.textContent='body,.gm-modal,main{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}input,textarea,[contenteditable]{-webkit-user-select:text;user-select:text}';
  document.head.appendChild(st);
  function ok(e){ var t=e.target; return t&&t.closest&&t.closest('input,textarea,[contenteditable]'); }
  ['contextmenu','copy','cut','dragstart','selectstart'].forEach(function(n){
    document.addEventListener(n,function(e){ if(!ok(e)) e.preventDefault(); },true);
  });
})();

/* Détection de comportement automatisé (clics de robot / agent). Signalé au serveur, qui applique les sanctions. */
(function(){
  if(window.__zbot) return; window.__zbot=1;
  var moves=[], clicks=[], teleports=0, sent=0, lastSend=0;
  function toast(msg,hard){
    var d=document.getElementById('zbot-toast'); if(d) d.remove();
    d=document.createElement('div'); d.id='zbot-toast'; d.setAttribute('role','alert');
    d.style.cssText='position:fixed;left:12px;right:12px;top:12px;z-index:99999;background:#3a0d0d;color:#fff;border:1px solid #ff6b6b;border-radius:12px;padding:14px 16px;font:600 14px/1.45 system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.5)';
    d.textContent=msg; document.body.appendChild(d);
    setTimeout(function(){ if(d.parentNode) d.remove(); }, hard?20000:9000);
  }
  function report(kind,detail){
    var now=Date.now(); if(now-lastSend<20000||sent>=5) return; lastSend=now; sent++;
    var sb=window.sb; if(!sb||!sb.rpc){ toast('Comportement automatisé détecté. Les jeux Zetwal sont réservés aux joueurs humains.'); return; }
    sb.rpc('zj_bot_signal',{p_kind:kind,p_detail:detail||{}}).then(function(r){
      var d=r&&r.data; if(!d||d.exempt) return;
      if(d.strike===1) toast('Avertissement : un comportement automatisé (robot, IA ou clics automatiques) a été détecté. Jouer avec un outil automatique est interdit. À la prochaine détection, votre partie sera perdue et vos jeux suspendus.');
      else if(d.strike===2) toast('Sanction : comportement automatisé détecté. Votre partie en cours est perdue et vos jeux sont suspendus 1 heure.',true);
      else toast('Sanction : comportement automatisé répété. Vos jeux sont suspendus ('+(d.strike>=5?'7 jours':'24 heures')+').',true);
    },function(){});
  }
  try{ if(navigator.webdriver) setTimeout(function(){ report('webdriver',{}); },3000); }catch(e){}
  document.addEventListener('pointermove',function(e){
    if(e.pointerType!=='mouse') return; moves.push(Date.now()); if(moves.length>60) moves.shift();
  },true);
  document.addEventListener('pointerdown',function(e){
    var t=Date.now();
    if(!e.isTrusted){ report('synthetic',{type:e.type}); return; }
    var b=e.target&&e.target.closest&&e.target.closest('button,[role=button],a,.cell,[data-i],canvas,[onclick]'); if(!b) return;
    clicks.push(t); if(clicks.length>14) clicks.shift();
    if(e.pointerType==='mouse'){
      var near=0; for(var i=moves.length-1;i>=0&&t-moves[i]<1500;i--) near++;
      if(near<=1) teleports++; else teleports=Math.max(0,teleports-2);
      if(teleports>=10){ teleports=0; report('teleport',{}); }
    }
    if(clicks.length>=12){
      var g=[]; for(var j=1;j<clicks.length;j++) g.push(clicks[j]-clicks[j-1]);
      var m=g.reduce(function(a,c){return a+c;},0)/g.length;
      if(m>0&&m<4000){ var v=Math.sqrt(g.reduce(function(a,c){return a+(c-m)*(c-m);},0)/g.length)/m; if(v<0.06){ clicks=[]; report('metronome',{mean:Math.round(m),cv:+v.toFixed(3)}); } }
    }
  },true);
})();

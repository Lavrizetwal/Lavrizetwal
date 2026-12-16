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

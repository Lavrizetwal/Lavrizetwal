/* Zetwal — alerte « Mesaj IA » sur l'écran d'accueil de l'administrateur.
   Appelée par index.html une fois l'admin reconnu : zAlert(sb).
   Le serveur (zmod_admin_count, is_admin()) refuse tout autre compte : ce script n'expose rien. */
(function(){
  if(window.zAlert) return;
  var timer=null, box=null;
  function ensure(){
    if(box) return box;
    if(!document.getElementById('zal-css')){
      var st=document.createElement('style'); st.id='zal-css';
      st.textContent='#zalert{position:fixed;left:50%;transform:translateX(-50%);bottom:max(16px,env(safe-area-inset-bottom,0px));z-index:9000;max-width:min(560px,calc(100vw - 24px));width:max-content;'
        +'display:flex;gap:10px;align-items:center;padding:12px 14px;border-radius:14px;background:#1b1f2e;color:#fff;border:2px solid #f0b429;box-shadow:0 10px 30px rgba(0,0,0,.35);font:600 14px/1.35 system-ui,sans-serif}'
        +'#zalert[hidden]{display:none}#zalert.risk{border-color:#ff5a4d}#zalert a{color:#1b1f2e;background:#f0b429;padding:8px 12px;border-radius:10px;text-decoration:none;white-space:nowrap}'
        +'#zalert button{background:none;border:0;color:#fff;font-size:20px;line-height:1;cursor:pointer;padding:4px 6px}';
      document.head.appendChild(st);
    }
    box=document.createElement('div'); box.id='zalert'; box.setAttribute('role','status'); box.hidden=true;
    document.body.appendChild(box); return box;
  }
  function show(c){
    var b=ensure(), n=(c&&c.pending)||0;
    if(!n){ b.hidden=true; return; }
    var risk=(c.risk||0)>0;
    b.className=risk?'risk':'';
    b.textContent='';
    var t=document.createElement('span');
    t.textContent='Mesaj IA : '+n+' piblikasyon pou verifye'+(risk?' (risk legal)':'');
    var a=document.createElement('a'); a.href='admin.html#shopmod'; a.textContent='Louvri';
    var x=document.createElement('button'); x.type='button'; x.setAttribute('aria-label','Fèmen'); x.textContent='×';
    x.onclick=function(){ b.hidden=true; try{ sessionStorage.setItem('zal-x',String(n)); }catch(e){} };
    b.appendChild(t); b.appendChild(a); b.appendChild(x);
    var seen=null; try{ seen=sessionStorage.getItem('zal-x'); }catch(e){}
    b.hidden=(seen!==null && +seen>=n);
  }
  window.zAlert=function(sb){
    if(!sb||timer) return;
    function tick(){
      if(document.hidden) return;
      sb.rpc('zmod_admin_count').then(function(r){ if(r&&!r.error) show(r.data); }, function(){});
    }
    tick(); timer=setInterval(tick,90000);
  };
})();

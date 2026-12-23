/* ════════════════════════════════════════════════════════════════
   ZETWAL — Service worker
   Li kenbe paj yo nan telefòn nan pou sit la louvri menm ak yon
   move koneksyon. Li PA JANM kenbe done : pri, kòmand, pwen ak
   machin yo toujou soti dirèk nan sèvè a.
   ════════════════════════════════════════════════════════════════ */
const VERSION = 'zetwal-v267';

/* Paj ak fichye ki chaje depi telefòn nan */
const SHELL = [
  '/',
  '/index.html',
  '/lavri.html',
  '/taxi.html',
  '/shop.html',
  '/legal.html',
  '/games.html',
  '/scenes.js',
  '/talk.js',
  '/nateka.js',
  '/nateka-walk-v2.png',
  '/nateka-front-v2.png',
  '/nateka-face.png',
  '/haiti-time.js',
  '/promo.js',
  '/adrese.js',
  '/zalert.js',
  '/minor.js',
  '/zrecu.js',
  '/zcoupon.js',
  '/ztrack.js',
  '/zpage.js',
  '/zcontract.js',
  '/zretrait.js',
  '/zcard.js',
  '/logo-card.webp',
  '/zhours.js',
  '/zattente.js',
  '/zrapport.js',
  '/zchat.js',
  '/zstore.js',
  '/zlink.js',
  '/zads.js',
  '/zopen.js',
  '/zsant.js',
  '/affiche-ouverture.webp',
  '/zbanner.js',
  '/zshield.js',
  '/zpick.js',
  '/zroute.js',
  '/zalert.js',
  '/zetwal.html',
  '/noel.js',
  '/zenigme.js',
  '/zsavais.js',
  '/zsit.js',
  '/zsit-draw.js',
  '/edu-sitiyasyon.json',
  '/sitiyasyon.html',
  '/zpush.js',
  '/edu-enigmes.js',
  '/edu-enigmes2.js',
  '/edu-enigmes3.js',
  '/manifest.json',
  '/logo-s.png',
  '/logo-192.png',
  '/logo-512.png',
  '/apple-touch-icon.png'
];

/* Jwèt yo : yo antre nan kach la sèlman lè jwè a louvri yo yon fwa */
const GAMES = ['objets.html','historique.html','recu.html','sudoku.html','duel.html','course.html','gomoku.html','ludo.html','regarder.html'];

self.addEventListener('install', function(e){
  e.waitUntil(
    caches.open(VERSION).then(function(c){
      /* addAll echwe nèt si yon sèl fichye manke : nou ajoute yonn pa yonn */
      return Promise.all(SHELL.map(function(u){
        return c.add(u).catch(function(){ /* fichye sa pa la, se pa grav */ });
      }));
    }).then(function(){ return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function(e){
  e.waitUntil(
    caches.keys().then(function(keys){
      return Promise.all(keys.map(function(k){
        if(k !== VERSION) return caches.delete(k);
      }));
    }).then(function(){ return self.clients.claim(); })
  );
});

/* Sa nou pa janm kenbe : tout sa ki soti nan Supabase, Firebase oswa
   yon lòt sèvè. Done yo dwe toujou fre. */
function isData(url){
  return url.hostname.indexOf('supabase.co') >= 0
      || url.hostname.indexOf('firebase') >= 0
      || url.hostname.indexOf('googleapis.com') >= 0
      || url.hostname.indexOf('gstatic.com') >= 0
      || url.hostname.indexOf('qrserver.com') >= 0
      || url.pathname === '/edu-index.json'
      || url.pathname.indexOf('/rest/v1/') >= 0
      || url.pathname.indexOf('/storage/v1/') >= 0;   /* images et vidéos de pub : directement du réseau (Range des vidéos) */
}

self.addEventListener('fetch', function(e){
  const req = e.request;
  if(req.method !== 'GET') return;

  const url = new URL(req.url);
  if(isData(url)) return;                    /* rezo sèlman */

  /* Paj HTML : nou eseye rezo a anvan, konsa yon mizajou parèt tousuit.
     Si rezo a tonbe, nou bay vèsyon ki nan telefòn nan. */
  const isPage = req.mode === 'navigate'
              || (req.headers.get('accept') || '').indexOf('text/html') >= 0;

  if(isPage){
    e.respondWith(
      fetch(req).then(function(res){
        const copy = res.clone();
        caches.open(VERSION).then(function(c){ c.put(req, copy); });
        return res;
      }).catch(function(){
        return caches.match(req).then(function(hit){
          return hit || caches.match('/index.html');
        });
      })
    );
    return;
  }

  /* Rès la — imaj, polis, fichye : kach anvan, rezo apre */
  e.respondWith(
    caches.match(req).then(function(hit){
      if(hit) return hit;
      return fetch(req).then(function(res){
        if(res && res.status === 200 && res.type === 'basic'){
          const copy = res.clone();
          caches.open(VERSION).then(function(c){ c.put(req, copy); });
        }
        return res;
      });
    })
  );
});

/* Lè ou mete yon nouvo vèsyon sou sèvè a, chanje VERSION anwo a :
   ansyen kach la efase pou kont li nan pwochen vizit la. */

/* ── Notifikasyon push ─────────────────────────────────────────
   Sèvè a voye { title, body, url, tag }. Pou enigm / « èske ou te
   konnen » pa gen kontni nan notifikasyon an : li louvri sit la sèlman. */
self.addEventListener('push', function(e){
  var d = {};
  try{ d = e.data ? e.data.json() : {}; }catch(err){ d = { title:'Zetwal', body: e.data ? e.data.text() : '' }; }
  var title = String(d.title || 'Zetwal').slice(0, 90);
  var url = (typeof d.url === 'string' && d.url.charAt(0) === '/' && d.url.charAt(1) !== '/') ? d.url : '/';
  e.waitUntil(self.registration.showNotification(title, {
    body: String(d.body || '').slice(0, 200),
    icon: '/logo-192.png',
    badge: '/logo-192.png',
    image: (typeof d.image === 'string' && /^https:\/\//.test(d.image)) ? d.image : undefined,
    tag: String(d.tag || 'zetwal'),
    renotify: true,
    requireInteraction: !!d.urgent,
    vibrate: d.urgent ? [400,150,400,150,400] : undefined,
    data: { url: url }
  }));
});
self.addEventListener('notificationclick', function(e){
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || '/';
  var full = new URL(url, self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type:'window', includeUncontrolled:true }).then(function(list){
    for(var i = 0; i < list.length; i++){
      var c = list[i];
      if(c.url.indexOf(self.location.origin) === 0 && 'focus' in c){
        return c.focus().then(function(w){ return (w && 'navigate' in w) ? w.navigate(full) : null; });
      }
    }
    return self.clients.openWindow(full);
  }));
});
self.addEventListener('pushsubscriptionchange', function(e){
  /* L'abonnement a expiré : la page se réabonne au prochain chargement (zpush.js). */
  e.waitUntil(self.clients.matchAll({ type:'window' }).then(function(list){ list.forEach(function(c){ c.postMessage({ zp:'resub' }); }); }));
});

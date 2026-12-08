/* Nateka en 3D, en direct : modèle models/fille1.glb, squelette du jeu (rig.js), poses de human.js.
   Chargé à la demande par nateka.js quand on appuie sur elle. Fond transparent, caméra orthographique.
   Build : voir LISEZMOI.md (section Nateka). Sortie : /nateka3d.js (IIFE, définit window.ZNat3D).
   API : ZNat3D.mount(hostEl, { outfit:'assistante'|'coureuse'|'glacial' (ou url), frame:'full'|'bust', still:boolean, fps }) → Promise<ctrl>
         ctrl.play(nom, { loop }) · ctrl.say(true|false) · ctrl.look(x01, y01) · ctrl.setFrame(f) · ctrl.resize() · ctrl.pause() · ctrl.resume() · ctrl.destroy()
   Gestes : hello, talk, think, point, offer, cheer, shrug, bow, nod, twirl, bye, idle */
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { rigFromMesh, SPEC_FILLE1, SPEC_NATEKA } from './rig.js';
import { applyPose, P, KEYS } from './human.js';

const BASE = { hL: .03, hR: .03, kL: .05, kR: .05, pL: 0, pR: 0, sL: .06, sR: .06, eL: .28, eR: .28, lean: .02, tw: 0, ctw: 0, hp: 0, hy: 0, roll: 0, ab: .07, bnk: 0 };
const YAW = .42;
const sin = Math.sin, cos = Math.cos, PI = Math.PI;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (t) => t * t * (3 - 2 * t);

/* chaque geste : (t secondes depuis le début, ctx) → surcharge de la pose de base (+ y = petit saut, ry = rotation du corps) */
const G = {
  idle: (t) => ({ lean: .02 + .012 * sin(t * 1.6), ab: .07 + .02 * sin(t * 1.6), sL: .06 + .02 * sin(t * 1.3), sR: .06 + .02 * sin(t * 1.3 + 1), hy: .08 * sin(t * .5), roll: .012 * sin(t * .9) }),
  hello: (t) => ({ sR: 2.55, ab: .22, eR: .55 + .38 * sin(t * 9), eL: .3, lean: -.02, hy: -.12 + .06 * sin(t * 2), hp: -.04, roll: -.03, sL: .1 }),
  bye: (t) => ({ sR: 2.55, ab: .22, eR: .6 + .45 * sin(t * 8), eL: .3, lean: .04, hp: .05, hy: .1 * sin(t * 2.2) }),
  talk: (t) => ({ sL: .55 + .3 * sin(t * 3.1), sR: .7 + .3 * sin(t * 2.6 + 1.2), eL: 1.15 + .3 * sin(t * 3.1 + .6), eR: 1.25 + .3 * sin(t * 2.6 + 1.9), ab: .22, hp: -.02 + .05 * sin(t * 5.2), hy: .1 * sin(t * 1.1), lean: .03 + .01 * sin(t * 2), roll: .02 * sin(t * 1.4) }),
  think: (t) => ({ sR: 1.0, eR: 2.35, ab: .06, sL: .35, eL: 1.55, hp: .1, hy: .32 + .04 * sin(t * 1.5), roll: -.07, lean: .05, tw: -.04 }),
  point: (t) => ({ sR: 1.55 + .04 * sin(t * 6), eR: .12, ab: .52, sL: .08, eL: .3, hy: -.28, hp: -.03, lean: .04, tw: -.12, ctw: .1 }),
  offer: (t) => ({ sR: 1.05, eR: 1.05, sL: 1.0, eL: 1.1, ab: .55, hp: .05, hy: .06 * sin(t * 1.5), lean: .06 }),
  cheer: (t) => ({ sL: 2.65 + .1 * sin(t * 10), sR: 2.65 + .1 * sin(t * 10 + 1), eL: .2, eR: .2, ab: .55 + .12 * sin(t * 10), hp: -.12, lean: -.05, roll: .04 * sin(t * 8), y: .05 * Math.abs(sin(t * 8)), kL: .1 + .25 * Math.abs(sin(t * 8)), kR: .1 + .25 * Math.abs(sin(t * 8)) }),
  shrug: (t) => { const k = ease(clamp(t / .35, 0, 1)); return { sL: .55 * k, sR: .55 * k, eL: 1.7 * k, eR: 1.7 * k, ab: .75 * k, hp: .1 * k, roll: .14 * k, hy: .06 * k, lean: -.02 * k }; },
  bow: (t) => { const k = sin(clamp(t / 1.2, 0, 1) * PI); return { lean: .02 + .55 * k, hp: .25 * k, sL: .1, sR: .1, eL: .6 * k + .28, eR: .6 * k + .28 }; },
  nod: (t) => ({ hp: .16 * sin(t * 9) * (1 - clamp(t / 1.1, 0, 1) * .6), sL: .5, sR: .5, eL: 1.3, eR: 1.3, ab: .2 }),
  twirl: (t) => ({ sL: 1.4, sR: 1.4, eL: .9, eR: .9, ab: .8, lean: -.03, ry: YAW + ease(clamp(t / 1.15, 0, 1)) * PI * 2, hp: -.05 })
};
const DUR = { hello: 2.6, bye: 1.8, talk: 99, think: 99, point: 2.4, offer: 2.4, cheer: 2.2, shrug: 1.7, bow: 1.4, nod: 1.1, twirl: 1.3, idle: 99 };

const FRAMES = {                /* [gauche, droite, haut, bas] en mètres */
  full: [-.86, .86, 2.05, -.06],
  bust: [-.8, .8, 2.02, .6]
};

function webgl(){ try{ const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); }catch(e){ return false; } }
const SHARED = {};               /* géométries chargées une seule fois par fichier */
const OUTFITS = { assistante: '/models/nateka_assistante.glb?v=2', coureuse: '/models/nateka_coureuse.glb?v=2', glacial: '/models/nateka_glacial.glb?v=2' };
function loadModel(url){
  if(SHARED[url]) return SHARED[url];
  const p = SHARED[url] = new Promise((ok, ko) => new GLTFLoader().load(url, (g) => { let mesh; g.scene.traverse((n) => { if(n.isMesh && !mesh) mesh = n; }); mesh ? ok(mesh) : ko(new Error('mesh')); }, undefined, ko));
  p.catch(() => { delete SHARED[url]; });
  return p;
}

async function mount(host, opts){
  opts = opts || {};
  if(!webgl()) throw new Error('nowebgl');
  const url = opts.url || OUTFITS[opts.outfit || 'assistante'];
  const mesh = await loadModel(url);
  const h = rigFromMesh(mesh, /fille1/.test(url) ? SPEC_FILLE1 : SPEC_NATEKA);
  const scene = new T.Scene(); scene.add(h.root);
  scene.add(new T.HemisphereLight(0xffffff, 0x886644, 1.7));
  const d = new T.DirectionalLight(0xffffff, 2.2); d.position.set(2, 3, 4); scene.add(d);
  const rim = new T.DirectionalLight(0xffd9a0, .9); rim.position.set(-3, 2, -2); scene.add(rim);
  let frame = opts.frame || 'full';
  const cam = new T.OrthographicCamera(-.5, .5, 1, 0, .1, 20); cam.position.set(0, 0, 6); cam.lookAt(0, 0, 0);
  const R = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power", preserveDrawingBuffer: !!(opts.keep) });
  R.setClearColor(0, 0); R.outputColorSpace = T.SRGBColorSpace;
  const cv = R.domElement; cv.style.cssText = 'width:100%;height:100%;display:block;touch-action:manipulation'; cv.setAttribute('aria-hidden', 'true');
  host.appendChild(cv);
  const DPR = Math.min(window.devicePixelRatio || 1, opts.maxDpr || 2);
  let W = 0, Hh = 0;
  function fit(){
    const r = host.getBoundingClientRect(); if(!r.width || !r.height) return;
    W = Math.round(r.width); Hh = Math.round(r.height); R.setPixelRatio(DPR); R.setSize(W, Hh, false);
    const f = FRAMES[frame], asp = W / Hh, wantAsp = (f[1] - f[0]) / (f[2] - f[3]);
    let l = f[0], rr = f[1], t = f[2], b = f[3];
    if(asp > wantAsp){ const w = (t - b) * asp, c = (l + rr) / 2; l = c - w / 2; rr = c + w / 2; }      /* canvas plus large : on élargit */
    else { const hh = (rr - l) / asp, c = (t + b) / 2; t = c + hh / 2; b = c - hh / 2; }                  /* canvas plus étroit : on garde la largeur */
    cam.left = l; cam.right = rr; cam.top = t; cam.bottom = b; cam.updateProjectionMatrix();
    dirty = true;
  }
  let dirty = true;

  /* état d'animation */
  const cur = P(BASE).slice(); const tgt = cur.slice();
  let g = 'idle', g0 = 0, loop = false, next = 'idle', talking = false, ry = 0, y = 0;
  let lookX = 0, lookY = 0, lx = 0, ly = 0, clock = 0, run = false, raf = 0, last = 0, acc = 0, destroyed = false;
  const step = 1 / (opts.fps || 40);
  const still = !!opts.still, manual = !!opts.manual;

  function targetFor(t){
    const base = Object.assign({}, BASE, G.idle(clock));
    const o = G[g](Math.max(0, t));
    if(talking && g === 'idle') Object.assign(o, G.talk(clock));
    const m = Object.assign({}, base, o);
    m.hy = (m.hy || 0) + lx * .55; m.hp = (m.hp || 0) + ly * .25;
    return m;
  }
  function update(dt){
    clock += dt;
    let t = clock - g0;
    if(g !== 'idle' && g !== 'talk' && g !== 'think' && t > DUR[g]){ g = next === g ? 'idle' : next; g0 = clock; t = 0; }
    lx += (lookX - lx) * Math.min(1, dt * 5); ly += (lookY - ly) * Math.min(1, dt * 5);
    const m = targetFor(t); const arr = P(m); for(let i = 0; i < arr.length; i++) tgt[i] = arr[i];
    const k = still ? 1 : 1 - Math.exp(-dt * 11);
    for(let i = 0; i < cur.length; i++) cur[i] += (tgt[i] - cur[i]) * k;
    ry = m.ry == null ? YAW : m.ry; y = m.y || 0;
    applyPose(h, cur); h.root.rotation.y = ry; h.root.position.y = y; dirty = true;
  }
  function draw(){ if(!dirty) return; R.render(scene, cam); dirty = false; }
  function loopFn(ts){
    if(!run || destroyed) return;
    raf = requestAnimationFrame(loopFn);
    if(!last) last = ts; let dt = Math.min(.1, (ts - last) / 1000); last = ts; acc += dt;
    if(acc < step) return; dt = acc; acc = 0; update(dt); draw();
  }
  function resume(){ if(still || destroyed || run) return; run = true; last = 0; raf = requestAnimationFrame(loopFn); }
  function pause(){ run = false; cancelAnimationFrame(raf); }
  function play(name, o){
    if(!G[name]) name = 'idle'; o = o || {};
    g = name; g0 = clock; next = o.then || (name === 'talk' || name === 'think' ? name : 'idle');
    if(still && !manual){ update(Math.min(DUR[name], .9) * (name === 'hello' ? .35 : 1)); draw(); }
  }
  const vis = () => { if(document.hidden) pause(); else if(host.isConnected && host.offsetParent !== null) resume(); };
  document.addEventListener('visibilitychange', vis);
  const ro = (typeof ResizeObserver === 'function') ? new ResizeObserver(() => { fit(); if(still) { update(.001); draw(); } }) : null; if(ro) ro.observe(host);
  addEventListener('resize', fit);
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); pause(); if(opts.onLost) opts.onLost(); });
  fit(); update(.001); draw();
  if(!still) resume();

  return {
    play,
    say(on){ talking = !!on; if(on && g === 'idle') { g = 'idle'; } },
    look(x, y2){ lookX = clamp(x, -1, 1); lookY = clamp(y2, -1, 1); },
    setFrame(f){ if(FRAMES[f]){ frame = f; fit(); if(still){ draw(); } } },
    resize: fit, pause, resume,
    get current(){ return g; },
    destroy(){ destroyed = true; pause(); document.removeEventListener('visibilitychange', vis); removeEventListener('resize', fit); if(ro) ro.disconnect(); try{ R.dispose(); R.forceContextLoss(); }catch(e){} try{ cv.remove(); }catch(e){} },
    _h: h, _R: R, _scene: scene, _cam: cam, _draw: () => { dirty = true; draw(); }, _update: update
  };
}
window.ZNat3D = { mount, gestures: Object.keys(G), webgl, outfits: Object.keys(OUTFITS) };

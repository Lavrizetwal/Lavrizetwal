/* Rendu des images de Nateka (accueil) : cycle de marche de profil + poses de face, fond transparent.
   Page de rendu : tools/course3d/nateka.html (voir LISEZMOI). Sortie : nateka-walk.png, nateka-front.png */
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { rigFromMesh, SPEC_FILLE1 } from './rig.js';
import { applyPose, P } from './human.js';

const W = 220, H = 440;
function walk(ph){
  const s = Math.sin(ph), s2 = Math.sin(ph + Math.PI), c = Math.cos(ph);
  const kn = (p) => Math.max(0, Math.sin(p + 1.9)) * .9 + .08;
  return P({ hL: .45 * s, hR: .45 * s2, kL: kn(ph), kR: kn(ph + Math.PI), pL: -.12 * s, pR: -.12 * s2,
    sL: -.55 * s, sR: -.55 * s2, eL: .35 + .12 * (1 - s), eR: .35 + .12 * (1 - s2), lean: .05, tw: .1 * s, ctw: -.14 * s, hp: 0, hy: 0, roll: .02 * s, ab: .06, bnk: 0 });
}
function stand(a){ return P({ hL: .02, hR: .02, kL: .05, kR: .05, pL: 0, pR: 0, sL: .05, sR: .05, eL: .25, eR: .25, lean: .02, tw: 0, ctw: 0, hp: 0, hy: 0, roll: 0, ab: .1, bnk: 0 }); }
function wave(t){ return P({ hL: .02, hR: .02, kL: .05, kR: .05, pL: 0, pR: 0, sL: .05, sR: 2.5, eL: .25, eR: .9 + .35 * Math.sin(t), lean: .02, tw: 0, ctw: 0, hp: 0, hy: 0, roll: 0, ab: .1, bnk: 0 }); }

window.renderAll = async function(){
  const loader = new GLTFLoader();
  const g = await new Promise((ok, ko) => loader.load('/models/fille1.glb?v=3', ok, undefined, ko));
  let mesh; g.scene.traverse(n => { if(n.isMesh && !mesh) mesh = n; });
  const h = rigFromMesh(mesh, SPEC_FILLE1);
  const scene = new T.Scene();
  scene.add(h.root);
  scene.add(new T.HemisphereLight(0xffffff, 0x886644, 1.7));
  const d = new T.DirectionalLight(0xffffff, 2.2); d.position.set(2, 3, 4); scene.add(d);
  const cam = new T.OrthographicCamera(-.5, .5, 1.88, -.12, .1, 20); cam.position.set(0, 0, 6); cam.lookAt(0, 0, 0);
  const R = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); R.setSize(W, H); R.setClearColor(0, 0);
  R.outputColorSpace = T.SRGBColorSpace;
  const out = { walk: [], front: [] };
  const shot = (pose, ry) => { applyPose(h, pose); h.root.rotation.y = ry; R.render(scene, cam); return R.domElement.toDataURL('image/png'); };
  for(let i = 0; i < 8; i++) out.walk.push(shot(walk(i / 8 * Math.PI * 2), Math.PI / 2));
  out.front.push(shot(stand(), -.0));
  out.front.push(shot(wave(0), -.0));
  out.front.push(shot(wave(1.6), -.0));
  out.front.push(shot(stand(), .5));
  return out;
};

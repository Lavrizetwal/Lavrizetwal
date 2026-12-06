# course3d.js — personnages et animaux 3D de « La course vers la mort »
Sources de `/course3d.js` (Three.js 0.170, rendu hors écran composé dans le canvas 2D du jeu).
Build : `npm i three@0.170.0 esbuild && npx esbuild src/main.js --bundle --minify --format=iife --target=es2019 --outfile=../../course3d.js`
Le jeu charge ce fichier à la demande ; sans lui (appareil faible, WebGL absent, trop lent) l'ancien rendu 2D reste actif. Aucune règle de jeu n'en dépend.
`?q3d=off` force le 2D, `?q3d=mid` / `?q3d=high` force la qualité.

## Ajouter un coureur
1. Déposer le modèle dans `models/` (GLB humanoïde, une seule maille, T-pose, ~5 000 triangles, texture 512 px).
2. Ajouter une ligne dans `runners.json` : `{ "id": "fille2", "name": "Nom affiché", "desc": "Description courte", "url": "models/fille2.glb?v=1" }`
   (id : minuscules, chiffres, - ou _ ; si les membres sont mal placés, ajouter `"spec": { ... }` pour corriger les proportions comme dans `SPEC_FILLE1` de `src/rig.js`).
3. Le sélecteur « Coureur » de course.html l'affiche tout seul. Le hub utilise `hub/runner-<id>-0.png` et `-1.png` (deux poses de course) ; sans ces images, il montre le coureur par défaut.
4. Incrémenter la version dans `sw.js`.

## Route 3D réelle (road3d.js)
`src/road3d.js` dessine la route en vrai 3D (second rendu WebGL plein écran recopié dans le canvas 2D) : tracé en droites + quarts de cercle (vrais coudes à 90°), caméra qui suit le tracé, créatures, obstacles, portique de carrefour et coureur posés sur la route.
Tout est calculé à partir de l'instant de course (vitesse fixe 16 m/s) : le moteur de jeu et le serveur ne changent pas. Activé par défaut ; `?road3d=off` ou l'interrupteur « Route en 3D » du résumé coupent ; si le 3D est lent ou indisponible, l'ancien rendu 2D reprend automatiquement.

## Nateka (assistante de l'accueil)
`src/nateka.js` rend les images de l'accueil depuis `models/fille1.glb` (cycle de marche de profil + poses de face, fond transparent) → `nateka-walk.png` (8 images de 150×300) et `nateka-front.png` (4 images). Le rendu se fait dans Chromium (Playwright, WebGL logiciel) avec une page qui charge le bundle esbuild de ce fichier, puis `renderAll()` renvoie les PNG. Le comportement de Nateka (dialogue, cerveau de l'assistant) est dans `/nateka.js`.

### Nateka 3D en direct (nateka3d.js)
`src/nateka3d.js` charge `models/fille1.glb`, la rigge (`rig.js`) et l'anime avec les poses de `human.js` : gestes `hello, bye, talk, think, point, offer, cheer, shrug, bow, nod, twirl, idle` (fonctions du temps, lissées). Caméra orthographique, fond transparent, 40 i/s, pause quand l'onglet est caché.
Build : `NODE_PATH=<dossier avec three@0.170 et esbuild>/node_modules esbuild src/nateka3d.js --bundle --minify --format=iife --target=es2019 --outfile=../../nateka3d.js` (≈ 560 Ko, 145 Ko gzip). Chargé **seulement quand on appuie sur Nateka** (`/nateka3d.js?v=NNN`, incrémenter `v` dans `nateka.js` à chaque rebuild).
Sans WebGL, avec économiseur de données, 2G ou ≤ 1 Go de RAM (ou `?nt3d=off`, `localStorage zt-nt3d=off`) : repli sur `nateka-front.png` animé. Pages : accueil, Lavri, Shop, Taxi (`nateka.js`, qui lit `window.ZPageKB` exposé par chaque page).
Ajouter un geste : une entrée dans `G` (+ durée dans `DUR`) puis le mapper dans `GEST` de `nateka.js`.

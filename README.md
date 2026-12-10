# Revision Runner

Jeu web de révision d'algorithmique façon endless runner, pour les étudiants d'aivancity.
Le héros court sur 3 voies ; chaque voie correspond à une réponse. Bonne réponse : on continue. Mauvaise réponse : on perd une vie (3 vies).

Stack : [Three.js](https://threejs.org/) (3D) + [Vite](https://vite.dev/) (serveur de dev et build).

## Lancer le projet

Prérequis : [Node.js](https://nodejs.org/) 20 ou plus récent.

```bash
git clone https://github.com/Malonejoker/Temple_run.git
cd Temple_run
npm install      # une seule fois, installe Three.js et Vite
npm run dev      # lance le jeu
```

Ouvrir ensuite le lien affiché dans le terminal (en général http://localhost:5173). La page se recharge toute seule à chaque modification.

Autres commandes :

- `npm run build` : produit la version finale dans `dist/`.
- `npm run preview` : lance cette version finale en local pour la tester.
- `npm test` : lance les tests automatiques (dossier `tests/`).

## Commandes du jeu

- **← / →** (ou **Q / D** en AZERTY, **A / D** en QWERTY, ou glisser à gauche / à droite) : changer de voie.
- **↓** (ou **S**, ou glisser vers le bas) : roulade.
- **Espace** : marcher / courir (test des animations, provisoire).
- Le saut est mis de côté pour l'instant (logique prête dans `src/game/moves.js`).

Personnage : **Nova Scout** par défaut. Pour tester le robot blanc, ajouter `?heros=robot` à l'adresse (http://localhost:5173/?heros=robot).

La luminosité des néons, de leurs reflets et du halo se règle en un seul endroit : `LIGHT_LEVEL` dans `src/theme.js`.

## Arborescence

```
index.html            page du jeu
src/
  main.js             point d'entrée : crée le monde, charge le héros, boucle d'animation
  theme.js            charte graphique : couleurs et polices (ne rien coder en dur ailleurs)
  style.css           styles de l'interface (variables CSS de la charte)
  scene/              3D : monde, caméra, lumières, halo (world.js), ciel (sky.js),
                      piste (track.js), ville (city.js), textures (textures.js), héros (hero.js)
  game/               règles du jeu : changement de voie (lanes.js), commandes (input.js),
                      puis questions, vies, score
  ui/                 interface : menu, HUD, Game Over
public/               fichiers servis tels quels (accessibles depuis /...)
  assets/hero/        personnages (robot.fbx, nova.fbx : rig Mixamo, 30 fps, animations
                      Running, Walking, Saut, Roulade, Gauche, Droite)
  assets/decor/       décor (street.glb : tronçons de rue faits dans Blender)
  assets/audio/       sons et musique
  data/               questions (JSON)
docs/                 documents du projet (charte-graphique.md, notes)
tools/blender/        script qui génère les tronçons de rue (street_modules.py)
assets-src/           fichiers sources des modèles (.blend)
tests/                tests automatiques (npm test)
```

Les fichiers à charger dans le jeu (modèles 3D, sons, questions) vont dans `public/` : `public/assets/hero/robot.fbx` se charge avec l'URL `/assets/hero/robot.fbx`.

## Liens

- Maquette Figma : https://www.figma.com/design/uuKRWSwahz3ifNUCoZJeKX
- Charte graphique : [docs/charte-graphique.md](docs/charte-graphique.md)
- Tableau Trello : https://trello.com/b/OhWCviqF

## Travailler à deux

- Avant de commencer : `git pull`.
- Une fonctionnalité = une branche (`git switch -c sprint1-deplacements`), puis une pull request sur GitHub que l'autre relit.
- Ne jamais pousser `node_modules/` ni `dist/` (déjà exclus par le `.gitignore`).

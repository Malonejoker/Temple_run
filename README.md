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

## Comment on joue

Une question d'algorithmique s'affiche en haut de l'écran avec 3 réponses : **gauche**, **milieu**, **droite**. Un portique arrive au fond de la piste avec les mêmes réponses au-dessus de chaque voie. Il faut être dans la voie de la bonne réponse quand on passe dessous.

- Bonne réponse : +100 points, +50 par bonne réponse d'affilée (bonus plafonné), et la course accélère un peu.
- Mauvaise réponse : une vie en moins et la correction s'affiche. 3 vies.
- Fin de partie : score, nombre de bonnes réponses et liste des questions à revoir. **Rejouer** (ou Entrée) ou **Menu**.

Réglages (temps de lecture, points, vitesse) en haut de `src/game/quiz.js`.

### Ajouter des questions

Dans `public/data/questions.json`. Pour chaque question, **la première réponse est la bonne** (le jeu mélange les voies). 3 réponses de 25 caractères au plus ; `explanation` (facultatif) s'affiche après une erreur. `npm test` vérifie le fichier.

Les questions sont tirées des cours et des tests du semestre 1. `chapitre` indique le cours d'origine (il servira à choisir un chapitre depuis le menu) ; la question doit faire 70 caractères au plus pour être lisible en courant.

```json
{
  "chapitre": "7 – Complexité et examen final",
  "question": "Complexité de la recherche dichotomique ?",
  "answers": ["O(log n)", "O(n)", "O(n log n)"],
  "explanation": "On divise la zone de recherche par 2 à chaque étape."
}
```

## Commandes du jeu

- **← / →** (ou **Q / D** en AZERTY, **A / D** en QWERTY, ou glisser à gauche / à droite) : changer de voie, donc choisir la réponse.
- **Échap** : pause (reprendre, couper le son, revenir au menu).
- **Entrée** : rejouer après une partie perdue.
- La roulade a été retirée (elle ne servait à rien). Le saut est mis de côté pour l'instant (logique prête dans `src/game/moves.js`).

## Menu, points et boutique

Le jeu s'ouvre sur un menu : **Jouer**, **Boutique**, **Musique** et **Effets sonores** (activés ou désactivés), **Vitesse du jeu** et **Comment jouer ?**.

- **Tutoriel** : la toute première partie est un entraînement de 3 questions faciles, plus lent, sans vie perdue ni point gagné. Une grosse flèche indique la voie de la bonne réponse et la touche à utiliser. On peut le refaire avec « Comment jouer ? ». Questions du tutoriel : `TUTORIAL` dans `src/main.js`.
- **Vitesse du jeu** : lente (11 s pour lire chaque question), normale (8 s) ou rapide (6 s), aussi réglable pendant la pause. Durées : `READ_TIMES` dans `src/game/quiz.js`.

- Chaque bonne réponse rapporte des points (100, plus un bonus de série). Ils s'ajoutent à la cagnotte, même si on quitte la partie en cours.
- Dans la boutique, on clique sur un skin pour le voir tourner, puis on l'achète ou on l'équipe. Le **robot blanc** est le skin de départ. À acheter : **Nova Scout** (rare, tenue noire, 1 000 points), **Neon Sentinel** (épique, violet, 2 500 points), **Halo Sentinel** (légendaire, or, 5 000 points).
- Points, skins achetés, skin équipé et réglages du son sont gardés dans le navigateur (`localStorage`). Pour repartir de zéro : effacer les données du site dans le navigateur.
- Prix et skins : `SKINS` dans `src/game/profile.js`.

La musique et les effets sonores sont synthétisés par le navigateur (`src/audio/sound.js`) : aucun fichier audio, aucune question de droits.

La luminosité des néons, de leurs reflets et du halo se règle en un seul endroit : `LIGHT_LEVEL` dans `src/theme.js`.

## Arborescence

```
index.html            page du jeu
src/
  main.js             point d'entrée : états du jeu (menu, boutique, partie, pause), boucle d'animation
  theme.js            charte graphique : couleurs et polices (ne rien coder en dur ailleurs)
  style.css           styles de l'interface (variables CSS de la charte)
  scene/              3D : portiques de réponses (gates.js), monde, caméra, lumières, halo (world.js), ciel (sky.js),
                      piste (track.js), rue (street.js), ville de fond et passerelles (city.js),
                      voitures volantes, pluie et brume (atmosphere.js), modèles Kenney (kenney.js),
                      halos et faisceaux (glow.js), devantures de boutiques (shopfront.js), retouche de l'image (postfx.js),
                      textures (textures.js, decorTextures.js), héros (hero.js)
  game/               règles du jeu : changement de voie (lanes.js), commandes (input.js),
                      questions, vies, score (quiz.js), points et skins (profile.js)
  audio/              musique et effets sonores synthétisés (sound.js)
  ui/                 interface : menu, boutique, pause (menu.js), HUD et fin de partie (hud.js)
public/               fichiers servis tels quels (accessibles depuis /...)
  assets/hero/        personnages (robot, nova, neon, halo .glb, ~3 Mo chacun : Meshy, rig Mixamo, 30 fps, animations
                      Running, Walking, Saut, Roulade, Gauche, Droite ; Saut et Roulade inutilisés)
  assets/kenney/      modèles 3D de Kenney (immeubles, mobilier urbain, voitures ; licence CC0)
  data/               questions (questions.json)
assets-src/hero/      FBX d'origine des personnages (~11 Mo chacun), non chargés par le jeu
tools/fbx-vers-glb.html  convertit un FBX de personnage en GLB léger (voir ci-dessous)
docs/                 documents du projet (charte-graphique.md, notes)
tests/                tests automatiques (npm test)
```

Les fichiers à charger dans le jeu (modèles 3D, sons, questions) vont dans `public/` : `public/assets/hero/robot.glb` se charge avec l'URL `/assets/hero/robot.glb`.

### Ajouter un skin

1. Exporter le personnage de Meshy en FBX avec ses animations Mixamo (au moins Running et Walking) et le ranger dans `assets-src/hero/`.
2. `npm run dev`, ouvrir http://localhost:5173/tools/fbx-vers-glb.html et choisir le FBX : un GLB environ 3 fois plus léger est téléchargé (textures WebP 2048 px, matériau du jeu).
3. Mettre le GLB dans `public/assets/hero/`, l'ajouter à `HEROES` (`src/scene/hero.js`) et à `SKINS` avec sa rareté et son prix (`src/game/profile.js`). Si ses liserés colorés doivent briller : `GLOW` dans `src/scene/hero.js`.

## Crédits

- Personnages : générés avec Meshy AI, squelette et animations Mixamo.
- Immeubles, lampadaires, climatiseurs et voitures : packs « City Kit Commercial », « City Kit Roads », « Modular Buildings » et « Car Kit » de [Kenney](https://www.kenney.nl) (licence CC0, domaine public).

## Liens

- Maquette Figma : https://www.figma.com/design/uuKRWSwahz3ifNUCoZJeKX
- Charte graphique : [docs/charte-graphique.md](docs/charte-graphique.md)
- Tableau Trello : https://trello.com/b/OhWCviqF

## Travailler à deux

- Avant de commencer : `git pull`.
- Une fonctionnalité = une branche (`git switch -c sprint1-deplacements`), puis une pull request sur GitHub que l'autre relit.
- Ne jamais pousser `node_modules/` ni `dist/` (déjà exclus par le `.gitignore`).

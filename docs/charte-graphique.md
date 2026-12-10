# Charte graphique — « Circuit néon »

Choisie par le binôme le 2026-12-10 : **proposition B** de la page « Charte graphique (US-14) » du [Figma](https://www.figma.com/design/uuKRWSwahz3ifNUCoZJeKX?node-id=19-154), **en version plus réaliste**.

Une ville numérique, la nuit. Le héros robot court sur une avenue mouillée qui reflète les néons, entre des tours aux fenêtres allumées. Ambiance arcade, énergique et futuriste, mais crédible : matières réelles (asphalte, métal, béton), lumière qui se reflète, brouillard au loin.

## Couleurs

Dans le code : `src/theme.js` (3D) et les variables CSS de `src/style.css` (interface). Ne pas écrire de couleur en dur ailleurs.

| Rôle | Nom | Code |
|---|---|---|
| Fond, haut du ciel | Nuit | `#0B0820` |
| Ciel près de l'horizon | Ciel violet | `#3B1E6E` |
| Néon principal (pointillés, joints du sol, enseignes) | Néon rose | `#FF2E97` |
| Néon secondaire (bords de piste, arches) | Néon cyan | `#22D3EE` |
| Chaussée | Piste | `#141233` |
| Accent : pièces, score, soleil | Jaune | `#FDE047` |
| Bonne réponse | Vert | `#34D399` |
| Erreur, cœurs | Rouge | `#F43F5E` |
| Texte | Blanc lavande | `#F5F3FF` |
| Texte secondaire | Lavande | `#A8A2D0` |
| Panneaux d'interface | Panneau | `#16123A` |

## Polices

Installées avec npm (`@fontsource/orbitron`, `@fontsource/exo-2`), donc disponibles hors ligne.

- **Orbitron Bold** : titres, logo, score. Jamais pour une phrase longue.
- **Exo 2** (Regular, Bold, ExtraBold) : questions, réponses, menus, messages.

## Logo (piste)

Pictogramme double chevron (cyan puis rose) + « REVISION » en Exo 2 ExtraBold espacé, en jaune, au-dessus de « RUNNER » en Orbitron Bold. Version de travail dans le Figma, à finaliser.

## Décor défilant v1 (US-10)

| Élément | Fichier | Contenu |
|---|---|---|
| Ciel | `src/scene/sky.js` | dégradé nuit → violet → lueur de la ville, étoiles, soleil rétro rayé |
| Sol | `src/scene/track.js` | asphalte mouillé (flaques qui reflètent), pointillés roses, dalles aux joints roses discrets |
| Bords de piste | `src/scene/track.js` | bordures, bandes cyan lumineuses |
| Rue cyberpunk | `src/scene/street.js` | immeubles Kenney le long des trottoirs, vitrines, enseignes, néons, lampadaires, câbles (voir ci-dessous) |
| Modèles 3D | `src/scene/kenney.js` + `public/assets/kenney/` | chargement des modèles Kenney et matériau « nuit » (murs sombres, fenêtres allumées) |
| Matières de la rue | `src/scene/decorTextures.js` | dalles mouillées, enseignes et publicités |
| Ville au loin | `src/scene/city.js` | deux rangées de gratte-ciel, enseignes géantes, passerelles au-dessus de la piste |
| Devantures | `src/scene/shopfront.js` | boutiques en relief avec intérieur en profondeur (épicerie, ramen, laverie, arcade), rideaux métalliques tagués, distributeurs, poubelles et sacs |
| Lumière | `src/scene/glow.js`, `src/scene/street.js` | halos des enseignes sur les murs et le trottoir, faisceaux des lampadaires (toujours allumés, rien ne s'allume à l'approche) |
| Sol mouillé | `src/scene/track.js` | reflet de la rue dans la chaussée (net dans les flaques, ondulé ailleurs) |
| Ambiance | `src/scene/atmosphere.js`, `src/scene/world.js` | voitures volantes, pluie fine, nappes de brume colorée, brouillard violet, halo lumineux (bloom) |
| Image | `src/scene/postfx.js` | anticrénelage, aberration chromatique sur les bords, ombres bleutées, vignettage, grain |

Tout ce qui défile avance à la vitesse du héros : `world.update(delta, vitesse)`.

### Rue cyberpunk

![Aperçu de la rue cyberpunk](apercu-decor-cyberpunk.png)

Inspiration : rue de ville cyberpunk la nuit, dense et verticale, éclairée surtout par les enseignes.

- **Immeubles** : modèles de Kenney (packs « City Kit », licence CC0), tirés au hasard et alignés sur la façade (x = ±9 m). Leur palette claire d'origine est remplacée par un matériau « nuit » (`cyberMaterial` dans `kenney.js`) : murs gris-bleu sombres, vitres lisses dont une partie s'allume au hasard en jaune chaud, blanc froid, cyan, rose ou violet.
- **Rez-de-chaussée** : devanture en relief (soubassement, piliers, montants, porte, bandeau d'enseigne). La vitre montre une vraie pièce qui bouge avec le point de vue (fond, sol carrelé, plafond à rampes lumineuses) : épicerie de nuit, bar à ramen, laverie, salle d'arcade. Environ une boutique sur cinq est fermée par un rideau métallique tagué (404, NULL, GOTO…).
- **Murs** : salissure, coulures de pluie et zones mouillées plus brillantes, calculées dans le matériau des immeubles.
- **Étages** : enseignes verticales en saillie (HÔTEL, BAR, TAXI, LOOP), bandeaux néon à hauteur d'étage ou néon vertical à l'angle, grands panneaux publicitaires sur les façades hautes.
- **Au-dessus de la rue** : câbles qui pendent d'une façade à l'autre (certains avec des ampoules), passerelles fermées tous les 70 m, voitures volantes dans les deux sens, pluie fine.
- **Trottoirs** : dalles mouillées, lampadaires, distributeurs de boissons éclairés, poubelles et sacs-poubelle contre les murs (jamais sur la chaussée). Tout objet doit se reconnaître au premier coup d'œil.
- **Enseignes** : quelques clins d'œil au cours (LA PILE, FIFO BAR, O(1) CAFÉ, BIG O, TANT QUE…) ; les publicités affichent le logo du jeu, « O(log n) », « PILE OU FILE ? ».

### Modifier la rue

- Mots des enseignes, publicités : `src/scene/decorTextures.js` ; intérieurs des boutiques, tags, distributeurs : `src/scene/shopfront.js`.
- Choix des immeubles et fréquence de tirage, densité des enseignes, câbles, lampadaires : `src/scene/street.js` (constantes en haut du fichier).
- Gratte-ciel du fond et passerelles : `src/scene/city.js` ; voitures volantes et pluie : `src/scene/atmosphere.js`.
- Luminosité des murs et proportion de fenêtres allumées : options `wall` et `lit` passées à `loadKit`.
- Ajouter un modèle Kenney : copier son `.glb` dans `public/assets/kenney/<pack>/` (avec `Textures/colormap.png` du pack), puis l'ajouter à la liste du fichier qui l'utilise.

### Ce qui fait la qualité de l'image

- **La lumière vient des néons** : murs sombres (béton de nuit), et tout ce qui est éclairé l'est par une enseigne, une vitrine ou un lampadaire (halos peints + quelques vraies lampes).
- **Le sol mouillé reflète** : le reflet ne redessine que ce qui brille (calque 1 : lumières, néons, enseignes, vitrines, halos, héros, voitures volantes), pas les murs ni le ciel.
- **L'air est humide** : faisceaux sous les lampes, nappes de brume rose et violette, pluie fine.
- **Un seul matériau par sorte de lumière** : halos et néons portent leur couleur dans la géométrie (`glowPlane`, `neonMesh`) ; les éléments d'un immeuble sont fusionnés (`mergeByMaterial`).

Contraintes : rien au sol entre x = -4,4 et x = 4,4 (chaussée), rien au-dessus de la piste sous 7 m, pas de surface lumineuse tournée vers le bas au-dessus de la piste (elle se refléterait comme une tache), environ 1 100 appels de dessin par image au plus, reflet compris (mesurés avec `renderer.info`).

## Règles de lisibilité

- Texte des questions et réponses : contraste d'au moins **4,5:1** avec son fond. Blanc lavande sur Piste ≈ 16:1.
- Les néons et le halo restent sur le décor : jamais derrière le texte d'une réponse.
- Les trois voies doivent rester visibles d'un coup d'œil : pas de décor sur la chaussée.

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
| Bords de piste | `src/scene/track.js` | trottoirs, bandes cyan lumineuses, lampadaires |
| Ville | `src/scene/city.js` | tours aux fenêtres allumées, enseignes néon, arches au-dessus de la piste |
| Ambiance | `src/scene/world.js` | brouillard violet, reflets néon, halo lumineux (bloom) |

Tout ce qui défile avance à la vitesse du héros : `world.update(delta, vitesse)`.

## Règles de lisibilité

- Texte des questions et réponses : contraste d'au moins **4,5:1** avec son fond. Blanc lavande sur Piste ≈ 16:1.
- Les néons et le halo restent sur le décor : jamais derrière le texte d'une réponse.
- Les trois voies doivent rester visibles d'un coup d'œil : pas de décor sur la chaussée.

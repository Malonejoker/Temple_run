// Charte graphique « Circuit néon » (proposition B retenue, version plus réaliste).
// Référence : docs/charte-graphique.md et la page « Charte graphique (US-14) » du Figma.
// Toute couleur du jeu doit venir d'ici : ne pas écrire de code couleur en dur ailleurs.

export const COLORS = {
  night: 0x0b0820, // fond, haut du ciel
  skyViolet: 0x3b1e6e, // ciel près de l'horizon
  horizonGlow: 0x7a2c8f, // lueur de la ville à l'horizon
  neonPink: 0xff2e97, // néon principal : grille, pointillés
  neonCyan: 0x22d3ee, // néon secondaire : bords de piste
  track: 0x141233, // chaussée
  accent: 0xfde047, // jaune : pièces, score, soleil
  success: 0x34d399, // bonne réponse
  error: 0xf43f5e, // erreur, cœurs
  text: 0xf5f3ff, // texte clair
  facade: 0x120f2a, // murs des tours
  fog: 0x3a1a5c, // brouillard : se fond dans le bas du ciel
};

// Mêmes couleurs en CSS (pour l'interface HTML).
export const css = (hex) => `#${hex.toString(16).padStart(6, '0')}`;

// Luminosité des néons, de leurs reflets et du halo (1 = réglage d'origine).
// Un seul bouton pour toutes les lumières du décor : baisser pour adoucir, monter pour éclairer.
export const LIGHT_LEVEL = 0.85;

export const FONTS = {
  title: "'Orbitron', sans-serif", // titres, logo, score
  body: "'Exo 2', sans-serif", // questions, réponses, menus
};

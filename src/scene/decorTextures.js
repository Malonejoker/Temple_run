import * as THREE from 'three';
import { COLORS, FONTS, LIGHT_LEVEL, css } from '../theme.js';
import { random } from './textures.js';

// Matières de la rue, dessinées ici dans des <canvas> (utilisées par street.js et city.js) :
//   - Trottoir : matière « au mètre » (1 unité d'UV = 1 m, la texture se répète) ;
//   - atlas (Enseignes, Pubs…) : grille de cases, une case par élément (voir atlasPlane dans street.js).
// Les vitrines (intérieurs de boutiques) sont dans shopfront.js.

const NEON = [css(COLORS.neonPink), css(COLORS.neonCyan), css(COLORS.accent), '#a78bfa', '#4ade80'];

// ---------------------------------------------------------------- outils

function makeCanvas(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  return canvas;
}

/** Texture prête pour le glTF (pas de retournement vertical, comme les textures du fichier). */
function toTexture(canvas, { color = true, tile = 0 } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.flipY = false;
  t.anisotropy = 8;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  if (tile) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1 / tile, 1 / tile); // UV en mètres : une répétition tous les `tile` mètres
  }
  return t;
}

/** Carte de relief (normal map) calculée à partir d'une carte de hauteur en niveaux de gris. */
function normalFromHeight(heightCanvas, strength = 2) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const src = heightCanvas.getContext('2d').getImageData(0, 0, w, h).data;
  const H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  return makeCanvas(w, h, (ctx) => {
    const img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = (H(x + 1, y) - H(x - 1, y)) * strength;
        const dy = (H(x, y + 1) - H(x, y - 1)) * strength;
        const len = Math.hypot(dx, dy, 1);
        const i = (y * w + x) * 4;
        img.data[i] = (-dx / len) * 127.5 + 127.5;
        img.data[i + 1] = (-dy / len) * 127.5 + 127.5;
        img.data[i + 2] = (1 / len) * 127.5 + 127.5;
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  });
}

/** Petits points de grain. */
function grain(ctx, w, h, rand, count, alpha, light = 255) {
  for (let i = 0; i < count; i++) {
    const v = rand() < 0.5 ? 0 : light;
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha * rand()})`;
    ctx.fillRect(rand() * w, rand() * h, 1 + rand() * 2, 1 + rand() * 2);
  }
}

/** Taches douces (salissures, variations de teinte). */
function blotches(ctx, w, h, rand, count, color, maxAlpha, minR = 20, maxR = 90) {
  for (let i = 0; i < count; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = minR + rand() * (maxR - minR);
    for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) {
      const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      g.addColorStop(0, color(maxAlpha * rand()));
      g.addColorStop(1, color(0));
      ctx.fillStyle = g;
      ctx.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  }
}

/** Matière « au mètre » : couleur + relief + rugosité dessinés par trois fonctions. */
function tiledMaterial({ size = 512, tile, seed, color, height, roughness, normal = 2, params = {} }) {
  const rand = () => random(seed);
  const map = toTexture(makeCanvas(size, size, (ctx, w, h) => color(ctx, w, h, rand())), { tile });
  const heightCanvas = makeCanvas(size, size, (ctx, w, h) => height(ctx, w, h, rand()));
  const normalMap = toTexture(normalFromHeight(heightCanvas, normal), { color: false, tile });
  const roughnessMap = toTexture(makeCanvas(size, size, (ctx, w, h) => roughness(ctx, w, h, rand())), { color: false, tile });
  return new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap, roughness: 1, ...params });
}

// ---------------------------------------------------------------- matières au mètre

/** Dalles de trottoir mouillées (50 cm). 2 m de côté. */
function paving() {
  const S = 128;
  return tiledMaterial({
    tile: 2,
    seed: 505,
    color(ctx, w, h, rand) {
      for (let x = 0; x < w; x += S) {
        for (let y = 0; y < h; y += S) {
          const l = 22 + rand() * 7;
          ctx.fillStyle = `hsl(${245 + rand() * 15}, 14%, ${l}%)`;
          ctx.fillRect(x, y, S, S);
        }
      }
      grain(ctx, w, h, rand, 12000, 0.14);
      blotches(ctx, w, h, rand, 12, (a) => `rgba(8,6,18,${a})`, 0.4, 15, 60);
      ctx.fillStyle = 'rgba(12,10,22,0.85)';
      for (let x = 0; x < w; x += S) ctx.fillRect(x, 0, 3, h);
      for (let y = 0; y < h; y += S) ctx.fillRect(0, y, w, 3);
    },
    height(ctx, w, h, rand) {
      ctx.fillStyle = '#c0c0c0';
      ctx.fillRect(0, 0, w, h);
      grain(ctx, w, h, rand, 8000, 0.25);
      ctx.fillStyle = '#202020';
      for (let x = 0; x < w; x += S) ctx.fillRect(x, 0, 3, h);
      for (let y = 0; y < h; y += S) ctx.fillRect(0, y, w, 3);
    },
    roughness(ctx, w, h, rand) {
      ctx.fillStyle = 'rgb(170,170,170)';
      ctx.fillRect(0, 0, w, h);
      blotches(ctx, w, h, rand, 10, (a) => `rgba(25,25,25,${a})`, 0.9, 25, 80); // flaques
    },
  });
}

// ---------------------------------------------------------------- atlas

/** Dessine chaque case d'un atlas : draw(ctx, index, x, y, largeur, hauteur). */
function atlas(cols, rows, cellW, cellH, draw) {
  return makeCanvas(cols * cellW, rows * cellH, (ctx) => {
    for (let i = 0; i < cols * rows; i++) {
      const x = (i % cols) * cellW;
      const y = Math.floor(i / cols) * cellH;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, cellW, cellH);
      ctx.clip();
      ctx.translate(x, y);
      draw(ctx, i, cellW, cellH);
      ctx.restore();
    }
  });
}

function vGradient(ctx, w, h, stops) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

/** Texte néon : tube coloré lumineux avec un cœur clair. */
function neonText(ctx, text, x, y, font, color) {
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = color;
  ctx.lineJoin = 'round';
  for (const [blur, width] of [[28, 10], [14, 6]]) {
    ctx.shadowBlur = blur;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.strokeText(text, x, y);
  }
  ctx.shadowBlur = 6;
  ctx.fillStyle = '#fff6fb';
  ctx.fillText(text, x, y);
  ctx.shadowBlur = 0;
}

function signFrame(ctx, w, h, color) {
  vGradient(ctx, w, h, ['#160e2c', '#0a0618']);
  ctx.shadowColor = color;
  ctx.shadowBlur = 16;
  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.shadowBlur = 0;
}

// Enseignes des commerces (2 × 8 cases de 512 × 128) : quelques clins d'œil au cours d'algo.
const SIGN_WORDS = [
  'RAMEN', 'O(1) CAFÉ', 'LA PILE', 'FIFO BAR', 'PIXEL', 'HÔTEL', 'ARCADE', '24/7',
  'BIG O', 'NOODLES', 'LAVERIE', 'KARAOKÉ', 'BINAIRE', 'SUSHI', 'TANT QUE', 'CYBER',
];

function signs() {
  const canvas = atlas(2, 8, 512, 128, (ctx, i, w, h) => {
    const color = NEON[i % 3 === 0 ? 0 : i % 3 === 1 ? 1 : (i % 2) + 2];
    signFrame(ctx, w, h, color);
    neonText(ctx, SIGN_WORDS[i], w / 2, h / 2 + 4, `800 ${SIGN_WORDS[i].length > 7 ? 54 : 64}px ${FONTS.body}`, color);
  });
  return new THREE.MeshBasicMaterial({ map: toTexture(canvas), color: new THREE.Color().setScalar(LIGHT_LEVEL) });
}

// Enseignes verticales (4 cases de 128 × 1024) : lettres empilées.
const VERTICAL_WORDS = ['HÔTEL', 'BAR', 'TAXI', 'LOOP'];

function verticalSigns() {
  const canvas = atlas(4, 1, 128, 1024, (ctx, i, w, h) => {
    const color = [css(COLORS.neonCyan), css(COLORS.neonPink), css(COLORS.accent), '#a78bfa'][i];
    signFrame(ctx, w, h, color);
    const letters = [...VERTICAL_WORDS[i]];
    const step = (h - 120) / letters.length;
    letters.forEach((l, k) => neonText(ctx, l, w / 2, 60 + step * (k + 0.5), `800 86px ${FONTS.body}`, color));
  });
  return new THREE.MeshBasicMaterial({ map: toTexture(canvas), color: new THREE.Color().setScalar(LIGHT_LEVEL) });
}

/** Chevrons du logo (cyan puis rose). */
function chevrons(ctx, x, y, size) {
  ctx.lineWidth = size * 0.22;
  ctx.lineJoin = 'miter';
  [css(COLORS.neonCyan), css(COLORS.neonPink)].forEach((color, k) => {
    ctx.strokeStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.moveTo(x + k * size * 0.6, y - size / 2);
    ctx.lineTo(x + k * size * 0.6 + size / 2, y);
    ctx.lineTo(x + k * size * 0.6, y + size / 2);
    ctx.stroke();
  });
  ctx.shadowBlur = 0;
}

/** Panneaux publicitaires (2 × 2 cases de 512 × 256). */
function billboards() {
  const canvas = atlas(2, 2, 512, 256, (ctx, i, w, h) => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (i === 0) {
      // le jeu lui-même
      vGradient(ctx, w, h, ['#2a1458', css(COLORS.night)]);
      chevrons(ctx, w * 0.12, h / 2, 70);
      ctx.textAlign = 'left';
      ctx.fillStyle = css(COLORS.accent);
      ctx.font = `800 30px ${FONTS.body}`;
      ctx.fillText('R E V I S I O N', w * 0.36, h * 0.36);
      neonText(ctx, 'RUNNER', w * 0.62, h * 0.62, `700 64px ${FONTS.title}`, css(COLORS.neonCyan));
    } else if (i === 1) {
      vGradient(ctx, w, h, ['#0d2a6e', '#5a1a7a']);
      neonText(ctx, 'O(log n)', w / 2, h * 0.42, `700 78px ${FONTS.title}`, css(COLORS.neonCyan));
      ctx.fillStyle = css(COLORS.text);
      ctx.font = `700 28px ${FONTS.body}`;
      ctx.fillText('Cherchez malin.', w / 2, h * 0.78);
    } else if (i === 2) {
      vGradient(ctx, w, h, [css(COLORS.neonPink), '#7a2c8f']);
      ctx.fillStyle = css(COLORS.night);
      ctx.font = `800 62px ${FONTS.body}`;
      ctx.fillText('PILE OU FILE ?', w / 2, h * 0.42);
      ctx.font = `700 26px ${FONTS.body}`;
      ctx.fillText('D.E.P.S.  ·  P.E.P.S.', w / 2, h * 0.75);
    } else {
      vGradient(ctx, w, h, ['#22d3ee', '#1a6aa0']);
      ctx.fillStyle = css(COLORS.night);
      ctx.font = `700 70px ${FONTS.title}`;
      ctx.fillText('ZÉRO BUG', w / 2, h * 0.45);
      ctx.font = `700 26px ${FONTS.body}`;
      ctx.fillText('Testez vos algorithmes.', w / 2, h * 0.78);
    }
  });
  return new THREE.MeshBasicMaterial({ map: toTexture(canvas), color: new THREE.Color().setScalar(0.8 * LIGHT_LEVEL) });
}

// ---------------------------------------------------------------- point d'entrée

let cache = null;

/**
 * Matériaux de la rue (créés une seule fois, partagés). À appeler une fois les polices chargées
 * (les enseignes et les publicités contiennent du texte).
 */
export function createDecorMaterials() {
  cache ??= {
    Trottoir: paving(),
    Enseignes: signs(),
    Enseignes_V: verticalSigns(),
    Pubs: billboards(),
  };
  return cache;
}

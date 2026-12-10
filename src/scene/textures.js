import * as THREE from 'three';
import { COLORS, css } from '../theme.js';

// Textures générées dans un <canvas> : pas d'image à télécharger, et on peut ajuster la charte ici.

// Générateur pseudo-aléatoire déterministe : le décor est le même à chaque lancement.
export function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function canvasTexture(width, height, draw, { color = true } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  if (color) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Chaussée mouillée : couleur (grain de l'asphalte) + rugosité (flaques = zones lisses qui reflètent).
 */
export function asphaltTextures() {
  const rand = random(7);
  const puddles = Array.from({ length: 14 }, () => [rand() * 512, rand() * 512, 20 + rand() * 60]);

  const map = canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = css(COLORS.track);
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      const v = 20 + rand() * 40;
      ctx.fillStyle = `rgba(${v},${v},${v + 25},${0.25 + rand() * 0.3})`;
      ctx.fillRect(rand() * w, rand() * h, 1 + rand() * 2, 1 + rand() * 2);
    }
    // Flaques un peu plus sombres.
    for (const [x, y, r] of puddles) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(5,4,15,0.22)');
      g.addColorStop(1, 'rgba(5,4,15,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  });

  const roughnessMap = canvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = 'rgb(150,150,150)';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 4000; i++) {
        const v = 110 + rand() * 90;
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(rand() * w, rand() * h, 2, 2);
      }
      for (const [x, y, r] of puddles) {
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(40,40,40,0.9)');
        g.addColorStop(1, 'rgba(40,40,40,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
    },
    { color: false },
  );

  return { map, roughnessMap };
}

/**
 * Dalles du trottoir et du sol de la ville : joints roses lumineux, discrets.
 */
export function gridTexture() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = css(COLORS.neonPink);
    ctx.lineWidth = 3;
    ctx.strokeRect(0, 0, w, h);
  });
}

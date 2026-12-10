import * as THREE from 'three';
import { COLORS, FONTS, css } from '../theme.js';
import { LANES, LANE_WIDTH, neon } from './track.js';

// Portiques de réponses : un panneau par voie, au-dessus de la tête du héros (il passe dessous).
// La position est donnée par quiz.js (gate.ahead = distance devant le héros, en mètres).

const PANEL_W = LANE_WIDTH - 0.25;
const PANEL_H = 1.05;
const PANEL_Y = 2.75; // centre du panneau : le bas est à ~2,2 m, au-dessus du héros (1,8 m)
const POST_H = PANEL_Y + PANEL_H / 2;
const TEX_W = 512;
const TEX_H = Math.round((TEX_W * PANEL_H) / PANEL_W);
// Le texte reste sous le seuil du halo (bloom) : sinon il bave et devient illisible.
const TEXT_DIM = 0.82;
const REMOVE_Z = 12; // un portique passé derrière la caméra est retiré

const STYLES = {
  idle: { bg: '#16123a', border: css(COLORS.neonCyan), text: css(COLORS.text) },
  right: { bg: css(COLORS.success), border: css(COLORS.text), text: css(COLORS.night) },
  wrong: { bg: css(COLORS.error), border: css(COLORS.text), text: css(COLORS.night) },
  faded: { bg: '#0e0b26', border: '#3b1e6e', text: '#6c6694' },
};

/** Découpe `text` en lignes qui tiennent dans `width` pixels. */
function wrap(ctx, text, width) {
  const lines = [];
  let line = '';
  for (const word of text.split(' ')) {
    const test = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(test).width > width) {
      lines.push(line);
      line = word;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

function drawPanel(canvas, text, style) {
  const ctx = canvas.getContext('2d');
  const { bg, border, text: color } = STYLES[style];
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, TEX_W, TEX_H);
  ctx.lineWidth = 10;
  ctx.strokeStyle = border;
  ctx.strokeRect(5, 5, TEX_W - 10, TEX_H - 10);

  // Plus grande taille de police où le texte tient sur 2 lignes au plus.
  const pad = 36;
  let size = 92;
  let lines;
  for (; size > 30; size -= 4) {
    ctx.font = `700 ${size}px ${FONTS.body}`;
    lines = wrap(ctx, text, TEX_W - pad * 2);
    if (lines.length <= 2 && lines.every((l) => ctx.measureText(l).width <= TEX_W - pad * 2)) break;
  }
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lineH = size * 1.1;
  lines.forEach((l, i) => ctx.fillText(l, TEX_W / 2, TEX_H / 2 + (i - (lines.length - 1) / 2) * lineH));
}

export function createGates() {
  const group = new THREE.Group();
  group.name = 'Portiques';
  const postMaterial = neon(COLORS.neonCyan, 2.5);
  const postGeometry = new THREE.BoxGeometry(0.1, POST_H, 0.1);
  const panelGeometry = new THREE.PlaneGeometry(PANEL_W, PANEL_H);
  const gates = new Set();

  /** Crée le portique d'une question (`gate` vient de quiz.js). */
  function spawn(gate) {
    const object = new THREE.Group();
    const panels = gate.answers.map((answer, lane) => {
      const canvas = document.createElement('canvas');
      canvas.width = TEX_W;
      canvas.height = TEX_H;
      drawPanel(canvas, answer, 'idle');
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      const material = new THREE.MeshBasicMaterial({ map: texture, color: new THREE.Color().setScalar(TEXT_DIM) });
      const mesh = new THREE.Mesh(panelGeometry, material);
      mesh.position.set(LANES[lane], PANEL_Y, 0);
      object.add(mesh);
      return { canvas, texture, material, answer };
    });
    // Montants entre les voies et sur les bords.
    for (let i = 0; i <= LANES.length; i++) {
      const post = new THREE.Mesh(postGeometry, postMaterial);
      post.position.set((i - LANES.length / 2) * LANE_WIDTH, POST_H / 2, 0);
      object.add(post);
    }
    object.position.z = -gate.ahead;
    group.add(object);
    const entry = { gate, object, panels };
    gates.add(entry);
    return entry;
  }

  /** Colore les panneaux après le passage : bonne réponse en vert, mauvais choix en rouge. */
  function reveal(gate, chosenLane) {
    const entry = [...gates].find((e) => e.gate === gate);
    if (!entry) return;
    entry.panels.forEach((panel, lane) => {
      const style = lane === gate.correct ? 'right' : lane === chosenLane ? 'wrong' : 'faded';
      drawPanel(panel.canvas, panel.answer, style);
      panel.texture.needsUpdate = true;
    });
  }

  function remove(entry) {
    group.remove(entry.object);
    for (const panel of entry.panels) {
      panel.texture.dispose();
      panel.material.dispose();
    }
    gates.delete(entry);
  }

  /** Fait avancer les portiques de `distance` mètres vers la caméra. */
  function update(distance) {
    for (const entry of gates) {
      entry.object.position.z += distance;
      if (entry.object.position.z > REMOVE_Z) remove(entry);
    }
  }

  function clear() {
    for (const entry of gates) remove(entry);
  }

  return { group, spawn, reveal, update, clear };
}

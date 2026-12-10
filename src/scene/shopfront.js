import * as THREE from 'three';
import { COLORS, FONTS, LIGHT_LEVEL, css } from '../theme.js';
import { random } from './textures.js';
import { glowPlane, neonMesh } from './glow.js';
import { atlasPlane } from './street.js';

// Devantures de boutiques en relief (cadre, soubassement, montants, bandeau d'enseigne) avec un
// intérieur « en profondeur » : la vitre affiche une vraie pièce (fond, sol, plafond lumineux, côtés)
// calculée selon l'angle de vue (technique de l'interior mapping). Aussi : rideaux métalliques tagués,
// distributeurs de boissons, poubelles et sacs-poubelle.

export const SHOP_KINDS = 4; // 0 épicerie, 1 ramen, 2 laverie, 3 salle d'arcade
export const SHOP_LIGHT = [0xcfe6ff, 0xffa560, 0xa8f0ff, 0xff5ad0]; // lumière de chaque boutique

const CELL_W = 1024;
const CELL_H = 512;
const BACK_WIDTH = 6; // le décor du fond se répète tous les 6 m

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function glowDot(ctx, x, y, r, color, alpha = 1) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
}

function label(ctx, text, x, y, size, color, glow = true) {
  ctx.font = `800 ${size}px ${FONTS.body}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (glow) {
    ctx.shadowColor = color;
    ctx.shadowBlur = size * 0.5;
  }
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.shadowBlur = 0;
}

// ---------------------------------------------------------------- fonds des boutiques (mur du fond)

/** Épicerie de nuit : rayons pleins de produits, frigos à boissons éclairés, affiches. */
function drawKonbini(ctx, w, h, rand) {
  ctx.fillStyle = '#d9e2ef';
  ctx.fillRect(0, 0, w, h);
  // Frigos à droite : portes vitrées éclairées, bouteilles.
  const fridgeX = w * 0.62;
  ctx.fillStyle = '#9fb0c8';
  ctx.fillRect(fridgeX, h * 0.08, w - fridgeX, h * 0.92);
  for (let d = 0; d < 3; d++) {
    const x0 = fridgeX + 10 + d * ((w - fridgeX - 20) / 3);
    const dw = (w - fridgeX - 20) / 3 - 10;
    ctx.fillStyle = '#e8f6ff';
    ctx.fillRect(x0, h * 0.12, dw, h * 0.84);
    for (let r = 0; r < 5; r++) {
      const y = h * (0.2 + r * 0.155);
      ctx.fillStyle = '#7d8ba3';
      ctx.fillRect(x0, y + h * 0.1, dw, 3);
      for (let x = x0 + 6; x < x0 + dw - 10; x += 13) {
        ctx.fillStyle = `hsl(${rand() * 360}, ${60 + rand() * 30}%, ${40 + rand() * 25}%)`;
        ctx.fillRect(x, y + h * 0.1 - h * 0.085, 9, h * 0.085);
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.fillRect(x + 1, y + h * 0.1 - h * 0.085, 2, h * 0.07);
      }
    }
    ctx.fillStyle = '#5d6b84';
    ctx.fillRect(x0 + dw - 6, h * 0.45, 3, h * 0.15); // poignée
  }
  // Rayons à gauche.
  for (let r = 0; r < 5; r++) {
    const y = h * (0.18 + r * 0.16);
    ctx.fillStyle = '#8a96ad';
    ctx.fillRect(0, y + h * 0.11, fridgeX - 20, 6);
    let x = 4;
    while (x < fridgeX - 30) {
      const bw = 14 + rand() * 26;
      const bh = h * (0.06 + rand() * 0.05);
      ctx.fillStyle = `hsl(${rand() * 360}, ${55 + rand() * 35}%, ${38 + rand() * 30}%)`;
      ctx.fillRect(x, y + h * 0.11 - bh, bw - 3, bh);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(x + 2, y + h * 0.11 - bh + 3, bw - 7, 4);
      x += bw;
    }
  }
  // Affiches promo en haut.
  const promos = [['PROMO', '#ff2e97'], ['ONIGIRI 2€', '#f59e0b'], ['24/7', '#22d3ee']];
  promos.forEach(([t, c], i) => {
    const x = 30 + i * 190;
    ctx.fillStyle = c;
    ctx.fillRect(x, 10, 170, 46);
    label(ctx, t, x + 85, 34, 26, '#ffffff', false);
  });
}

/** Bar à ramen : comptoir en bois, lanternes rouges, menu lumineux, vapeur. */
function drawRamen(ctx, w, h, rand) {
  const wall = ctx.createLinearGradient(0, 0, 0, h);
  wall.addColorStop(0, '#5a2a14');
  wall.addColorStop(1, '#2a1208');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, w, h);
  // Lattes de bois verticales.
  for (let x = 0; x < w; x += 22) {
    ctx.fillStyle = `rgba(255,190,120,${0.04 + rand() * 0.05})`;
    ctx.fillRect(x, 0, 3, h * 0.62);
  }
  // Menus lumineux.
  const items = ['RAMEN 9€', 'GYOZA 5€', 'MISO 8€', 'UDON 9€'];
  items.forEach((t, i) => {
    const x = 40 + i * 245;
    ctx.fillStyle = '#f7e7c8';
    ctx.fillRect(x, 40, 210, 120);
    ctx.fillStyle = `hsl(${20 + rand() * 30}, 60%, ${45 + rand() * 15}%)`;
    ctx.beginPath();
    ctx.ellipse(x + 105, 92, 70, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3b1a0a';
    ctx.font = `800 26px ${FONTS.body}`;
    ctx.textAlign = 'center';
    ctx.fillText(t, x + 105, 145);
  });
  // Lanternes rouges.
  for (let i = 0; i < 6; i++) {
    const x = 80 + i * 175;
    glowDot(ctx, x, 210, 70, 'rgba(255,90,40,0.6)');
    ctx.fillStyle = '#e0412a';
    ctx.beginPath();
    ctx.ellipse(x, 210, 26, 36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffb08a';
    ctx.fillRect(x - 26, 205, 52, 4);
  }
  // Comptoir et tabourets.
  ctx.fillStyle = '#8a5a34';
  ctx.fillRect(0, h * 0.66, w, h * 0.06);
  ctx.fillStyle = '#4a2a14';
  ctx.fillRect(0, h * 0.72, w, h * 0.28);
  for (let x = 40; x < w; x += 120) {
    ctx.fillStyle = '#1c0d05';
    ctx.fillRect(x, h * 0.8, 50, 10);
    ctx.fillRect(x + 22, h * 0.8, 6, h * 0.2);
  }
  // Bols et vapeur sur le comptoir.
  for (let x = 70; x < w; x += 160 + rand() * 60) {
    ctx.fillStyle = '#f2e6d2';
    ctx.beginPath();
    ctx.ellipse(x, h * 0.655, 26, 10, 0, 0, Math.PI);
    ctx.fill();
    glowDot(ctx, x, h * 0.58, 40, 'rgba(255,240,220,0.25)');
  }
}

/** Laverie : rangée de lave-linge à hublot, sèche-linge au-dessus, carrelage, néons. */
function drawLaundry(ctx, w, h, rand) {
  ctx.fillStyle = '#bfe3ea';
  ctx.fillRect(0, 0, w, h);
  // Carrelage.
  ctx.strokeStyle = 'rgba(70,110,120,0.35)';
  ctx.lineWidth = 2;
  for (let x = 0; x < w; x += 32) ctx.strokeRect(x, 0, 32, h * 0.2);
  label(ctx, 'LAVAGE · SÉCHAGE', w * 0.3, 40, 30, '#0e7490', false);
  label(ctx, 'OUVERT 24H/24', w * 0.78, 40, 26, '#be185d', false);
  // Deux rangées de machines.
  const machine = (x, y, s, dryer) => {
    ctx.fillStyle = dryer ? '#d7dde6' : '#eef2f7';
    ctx.fillRect(x, y, s, s);
    ctx.fillStyle = '#9aa6b8';
    ctx.fillRect(x, y, s, s * 0.14);
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(x + s * 0.65, y + s * 0.04, s * 0.25, s * 0.06);
    const cx = x + s / 2;
    const cy = y + s * 0.58;
    ctx.fillStyle = '#7b8798';
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = dryer ? '#2b3446' : `hsl(${190 + rand() * 40}, 40%, ${25 + rand() * 20}%)`;
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.27, 0, Math.PI * 2);
    ctx.fill();
    if (!dryer && rand() < 0.6) {
      // linge qui tourne
      ctx.fillStyle = `hsla(${rand() * 360}, 70%, 60%, 0.7)`;
      ctx.beginPath();
      ctx.arc(cx - s * 0.06, cy + s * 0.08, s * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.arc(cx - s * 0.1, cy - s * 0.1, s * 0.06, 0, Math.PI * 2);
    ctx.fill();
  };
  const s = 150;
  for (let x = 10; x < w; x += s + 12) {
    machine(x, h - s - 6, s, false);
    machine(x, h - 2 * s - 18, s, true);
  }
}

/** Salle d'arcade : pièce sombre, bornes aux écrans colorés, néons roses et violets. */
function drawArcade(ctx, w, h, rand) {
  ctx.fillStyle = '#12061f';
  ctx.fillRect(0, 0, w, h);
  glowDot(ctx, w * 0.3, h * 0.2, 400, 'rgba(160,60,220,0.35)');
  glowDot(ctx, w * 0.8, h * 0.3, 380, 'rgba(255,46,151,0.3)');
  ctx.strokeStyle = css(COLORS.neonPink);
  ctx.lineWidth = 5;
  ctx.shadowColor = css(COLORS.neonPink);
  ctx.shadowBlur = 20;
  ctx.beginPath();
  ctx.moveTo(0, 30);
  ctx.lineTo(w, 30);
  ctx.stroke();
  ctx.shadowBlur = 0;
  label(ctx, 'GAME OVER ? REJOUEZ !', w / 2, 70, 34, css(COLORS.neonCyan));
  for (let x = 20; x < w; x += 140) {
    const cw = 110;
    ctx.fillStyle = '#1d0f2e';
    ctx.fillRect(x, h * 0.3, cw, h * 0.7);
    ctx.fillStyle = '#2c1746';
    ctx.fillRect(x + 8, h * 0.28, cw - 16, 34);
    const hue = rand() * 360;
    ctx.fillStyle = `hsl(${hue}, 90%, 60%)`;
    ctx.fillRect(x + 14, h * 0.29, cw - 28, 20);
    // écran
    const scr = ctx.createLinearGradient(0, h * 0.4, 0, h * 0.62);
    scr.addColorStop(0, `hsl(${hue}, 80%, 55%)`);
    scr.addColorStop(1, `hsl(${(hue + 60) % 360}, 80%, 35%)`);
    ctx.fillStyle = scr;
    ctx.fillRect(x + 14, h * 0.4, cw - 28, h * 0.22);
    for (let k = 0; k < 6; k++) {
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.fillRect(x + 20 + rand() * (cw - 50), h * 0.42 + rand() * h * 0.17, 8, 8);
    }
    glowDot(ctx, x + cw / 2, h * 0.5, 90, `hsla(${hue}, 90%, 60%, 0.35)`);
    ctx.fillStyle = '#3a2255';
    ctx.fillRect(x + 4, h * 0.66, cw - 8, 26);
    ctx.fillStyle = '#ff4d6d';
    ctx.beginPath();
    ctx.arc(x + 35, h * 0.68, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.arc(x + 60, h * 0.68, 7, 0, Math.PI * 2);
    ctx.fill();
  }
}

let backdrop = null;

/** Atlas des fonds (2 × 2 cases de 1024 × 512). */
function backdropTexture() {
  if (backdrop) return backdrop;
  const c = canvas(CELL_W * 2, CELL_H * 2);
  const ctx = c.getContext('2d');
  const draws = [drawKonbini, drawRamen, drawLaundry, drawArcade];
  draws.forEach((draw, i) => {
    ctx.save();
    ctx.translate((i % 2) * CELL_W, Math.floor(i / 2) * CELL_H);
    ctx.beginPath();
    ctx.rect(0, 0, CELL_W, CELL_H);
    ctx.clip();
    draw(ctx, CELL_W, CELL_H, random(100 + i));
    ctx.restore();
  });
  backdrop = new THREE.CanvasTexture(c);
  backdrop.colorSpace = THREE.SRGBColorSpace;
  backdrop.anisotropy = 8;
  return backdrop;
}

// ---------------------------------------------------------------- vitre « intérieur en profondeur »

let interiorMat = null;

/**
 * Matériau des vitrines. La géométrie porte, pour chaque sommet, la taille de la pièce et le type de
 * boutique (attribut aRoom = largeur, hauteur, profondeur, type) : un seul matériau pour toutes.
 */
function interiorMaterial() {
  if (interiorMat) return interiorMat;
  const tints = [
    [1.0, 1.04, 1.1],
    [1.25, 0.85, 0.6],
    [0.95, 1.1, 1.15],
    [1.05, 0.65, 1.25],
  ];
  interiorMat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      { backdrop: { value: null }, light: { value: 0.62 * LIGHT_LEVEL } },
    ]),
    fog: true,
    vertexShader: /* glsl */ `
      attribute vec4 aRoom;
      varying vec3 vPos;
      varying vec3 vCam;
      varying vec4 vRoom;
      #include <fog_pars_vertex>
      void main() {
        vPos = position;
        vRoom = aRoom;
        vCam = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
        vec4 mvPosition = viewMatrix * modelMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D backdrop;
      uniform float light;
      varying vec3 vPos;
      varying vec3 vCam;
      varying vec4 vRoom;
      #include <fog_pars_fragment>

      vec3 cell(int kind, float u, float v) {
        float col = float(kind - (kind / 2) * 2);
        float row = float(kind / 2);
        u = 0.005 + fract(u) * 0.99;
        v = clamp(v, 0.01, 0.99);
        return texture2D(backdrop, vec2((col + u) * 0.5, 1.0 - (row + 1.0 - v) * 0.5)).rgb;
      }

      void main() {
        float w = vRoom.x;
        float h = vRoom.y;
        float d = vRoom.z;
        int kind = int(vRoom.w + 0.5);
        vec3 p = vPos;
        vec3 v = normalize(p - vCam);
        v.z = min(v.z, -0.001);
        float tBack = (-d - p.z) / v.z;
        float tSide = abs(v.x) < 1e-4 ? 1e6 : ((v.x > 0.0 ? w * 0.5 : -w * 0.5) - p.x) / v.x;
        float tFlat = abs(v.y) < 1e-4 ? 1e6 : ((v.y > 0.0 ? h : 0.0) - p.y) / v.y;
        float t = min(tBack, min(tSide, tFlat));
        vec3 hit = p + v * t;
        float depth = clamp(-hit.z / d, 0.0, 1.0);
        vec3 c;
        if (t == tBack) {
          c = cell(kind, (hit.x + w * 0.5) / ${BACK_WIDTH.toFixed(1)}, hit.y / h);
        } else if (t == tSide) {
          c = cell(kind, -hit.z / ${BACK_WIDTH.toFixed(1)} + 0.37, hit.y / h) * 0.55;
        } else if (v.y < 0.0) {
          // sol carrelé qui reflète un peu le plafond
          float checker = mod(floor(hit.x * 2.0) + floor(hit.z * 2.0), 2.0);
          c = mix(vec3(0.07, 0.07, 0.08), vec3(0.11, 0.11, 0.12), checker);
          c += 0.12 * (1.0 - smoothstep(0.0, 0.12, abs(fract(-hit.z / 1.2 + 0.5) - 0.5)));
        } else {
          // plafond sombre avec des rampes lumineuses parallèles à la vitrine
          float strip = 1.0 - smoothstep(0.03, 0.08, abs(fract(-hit.z / 1.2 + 0.5) - 0.5));
          c = mix(vec3(0.08), vec3(2.2), strip);
        }
        vec3 tint = kind == 0 ? vec3(${tints[0].join(', ')}) : kind == 1 ? vec3(${tints[1].join(', ')}) : kind == 2 ? vec3(${tints[2].join(', ')}) : vec3(${tints[3].join(', ')});
        c *= tint * mix(1.0, 0.7, depth) * light;
        // Vitre : reflet bleuté sur les bords, et un reflet en biais.
        float fresnel = pow(1.0 - abs(v.z), 3.0);
        c = mix(c, vec3(0.05, 0.07, 0.14), fresnel * 0.6);
        float streak = smoothstep(0.92, 1.0, sin((p.x * 0.9 + p.y * 1.4) * 1.3) * 0.5 + 0.5);
        c += vec3(0.06, 0.08, 0.12) * streak;
        gl_FragColor = vec4(c, 1.0);
        #include <fog_fragment>
      }`,
  });
  interiorMat.uniforms.backdrop.value = backdropTexture();
  return interiorMat;
}

/** Vitre de w × h mètres (bas à y = 0, face +z) donnant sur une pièce de profondeur d. */
function interiorGlass(w, h, d, kind) {
  const geometry = new THREE.PlaneGeometry(w, h);
  geometry.translate(0, h / 2, 0);
  const room = new Float32Array(geometry.attributes.position.count * 4);
  for (let i = 0; i < room.length; i += 4) room.set([w, h, d, kind], i);
  geometry.setAttribute('aRoom', new THREE.BufferAttribute(room, 4));
  const mesh = new THREE.Mesh(geometry, interiorMaterial());
  mesh.userData.keep = true; // calcul en coordonnées locales : jamais fusionné
  return mesh;
}

// ---------------------------------------------------------------- rideau métallique tagué

let shutterMat = null;
const TAGS = ['404', 'BUG', 'NULL', 'GOTO', 'O(n²)', 'SEGFAULT', 'NaN', 'LOOP'];

function shutterMaterial() {
  if (shutterMat) return shutterMat;
  const rand = random(555);
  const c = canvas(1024, 512);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#5b6170';
  ctx.fillRect(0, 0, 1024, 512);
  for (let y = 0; y < 512; y += 22) {
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(0, y, 1024, 5);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, y + 15, 1024, 6);
  }
  // rouille et saleté
  for (let i = 0; i < 40; i++) {
    const x = rand() * 1024;
    const y = rand() * 512;
    const g = ctx.createRadialGradient(x, y, 0, x, y, 20 + rand() * 80);
    g.addColorStop(0, `rgba(${90 + rand() * 40},${50 + rand() * 20},30,0.35)`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - 100, y - 100, 200, 200);
  }
  // tags
  const colors = ['#ff2e97', '#22d3ee', '#fde047', '#a78bfa', '#4ade80', '#ffffff'];
  for (let i = 0; i < 5; i++) {
    const t = TAGS[Math.floor(rand() * TAGS.length)];
    const size = 34 + rand() * 40;
    ctx.save();
    ctx.translate(40 + rand() * 900, 90 + rand() * 360);
    ctx.rotate((rand() - 0.5) * 0.4);
    ctx.font = `800 ${size}px ${FONTS.title}`;
    ctx.lineJoin = 'round';
    ctx.lineWidth = size * 0.16;
    ctx.strokeStyle = '#111';
    ctx.strokeText(t, 0, 0);
    ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
    ctx.fillText(t, 0, 0);
    ctx.restore();
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.wrapS = THREE.RepeatWrapping;
  shutterMat = new THREE.MeshStandardMaterial({ map, roughness: 0.45, metalness: 0.3, color: 0xd8dae6 });
  return shutterMat;
}

// ---------------------------------------------------------------- devanture complète

/**
 * Devanture de `width` mètres, posée contre un mur (le mur est à z = 0, la rue vers +z).
 * Renvoie un groupe (bas au niveau du trottoir). open = false : rideau métallique baissé.
 */
export function createShopfront(width, kind, word, { open = true, dark, signs }) {
  const group = new THREE.Group();
  const box = (w, h, d, x, y, z, material = dark) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    m.position.set(x, y, z);
    group.add(m);
    return m;
  };
  const glassBottom = 0.45;
  const glassTop = 2.65;
  const glassH = glassTop - glassBottom;

  // Cadre : soubassement, piliers, bandeau d'enseigne, imposte.
  box(width, glassBottom, 0.32, 0, glassBottom / 2, 0.16);
  box(0.24, 3.4, 0.4, -width / 2 + 0.12, 1.7, 0.2);
  box(0.24, 3.4, 0.4, width / 2 - 0.12, 1.7, 0.2);
  box(width, 0.78, 0.44, 0, 3.05, 0.22);
  box(width - 0.4, 0.06, 0.1, 0, glassTop - 0.02, 0.1);

  const inner = width - 0.48;
  if (open) {
    const glass = interiorGlass(inner, glassH, 3.2, kind);
    glass.position.set(0, glassBottom, 0.04);
    group.add(glass);
    // Montants verticaux : une vitre tous les 1,4 m environ, une porte avec sa poignée.
    const panes = Math.max(2, Math.round(inner / 1.4));
    for (let i = 1; i < panes; i++) box(0.07, glassH, 0.1, -inner / 2 + (i * inner) / panes, glassBottom + glassH / 2, 0.08);
    const door = Math.floor(panes / 2);
    const doorX = -inner / 2 + ((door + 0.85) * inner) / panes;
    box(0.04, 0.6, 0.06, doorX, 1.35, 0.15, signs.metal);
    // Petite rampe lumineuse sous le bandeau, couleur de la boutique.
    const strip = neonMesh(new THREE.BoxGeometry(inner, 0.04, 0.04), SHOP_LIGHT[kind], 2.2);
    strip.position.set(0, 2.64, 0.38);
    group.add(strip);
  } else {
    // Rideau : le motif (lames, tags) garde sa taille réelle, une répétition tous les 4 m.
    const shutterGeometry = new THREE.PlaneGeometry(inner, glassH + 0.2);
    const uv = shutterGeometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (inner / 4));
    const shutter = new THREE.Mesh(shutterGeometry, shutterMaterial());
    shutter.position.set(0, glassBottom + glassH / 2 - 0.1, 0.1);
    group.add(shutter);
    box(inner, 0.22, 0.3, 0, glassTop + 0.05, 0.15); // coffre du rideau
  }

  // Enseigne sur le bandeau, avec un halo sur le mur autour.
  const signW = Math.min(width * 0.72, 0.6 * 4);
  const sign = new THREE.Mesh(atlasPlane(2, 8, word, signW, signW / 4), signs.material);
  sign.position.set(0, 3.05, 0.45);
  group.add(sign);
  if (open) {
    const halo = glowPlane(signW * 1.8, 1.8, signs.color, 0.35);
    halo.position.set(0, 3.05, 0.445);
    group.add(halo);
  }
  return group;
}

// ---------------------------------------------------------------- mobilier de trottoir

let vendingMat = null;
const DRINKS = ['BIT COLA', 'NEON', 'BOOL', 'JAVA'];

function vendingMaterial() {
  if (vendingMat) return vendingMat;
  const rand = random(777);
  const c = canvas(256, 512);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#e8f4ff');
  g.addColorStop(1, '#a9c4e6');
  ctx.fillStyle = '#c81e5a';
  ctx.fillRect(0, 0, 256, 512);
  ctx.fillStyle = g;
  ctx.fillRect(14, 60, 228, 300);
  label(ctx, DRINKS[0], 128, 32, 30, '#ffffff', false);
  for (let r = 0; r < 4; r++) {
    for (let k = 0; k < 6; k++) {
      const x = 24 + k * 36;
      const y = 80 + r * 72;
      ctx.fillStyle = `hsl(${rand() * 360}, 75%, 50%)`;
      ctx.fillRect(x, y, 24, 46);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillRect(x + 3, y + 4, 5, 36);
      ctx.fillStyle = '#334';
      ctx.fillRect(x, y + 52, 24, 8);
    }
  }
  ctx.fillStyle = '#1a1020';
  ctx.fillRect(30, 400, 120, 60);
  ctx.fillStyle = '#22d3ee';
  ctx.fillRect(176, 392, 50, 26);
  ctx.fillStyle = '#111';
  ctx.fillRect(176, 430, 50, 40);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  vendingMat = new THREE.MeshBasicMaterial({ map, color: new THREE.Color().setScalar(0.75 * LIGHT_LEVEL) });
  return vendingMat;
}

/** Distributeur de boissons éclairé (dos au mur, face +z). */
export function createVendingMachine(dark) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.95, 0.8), dark);
  body.position.set(0, 0.975, 0.4);
  const front = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 1.7), vendingMaterial());
  front.position.set(0, 1.0, 0.805);
  const pool = glowPlane(1.8, 1.6, 0xbfe0ff, 0.3);
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, 0.015, 1.4);
  group.add(body, front, pool);
  return group;
}

let binMats = null;

/** Poubelle de rue et sacs-poubelle mouillés à côté. */
export function createTrash(rand) {
  binMats ??= {
    bin: new THREE.MeshStandardMaterial({ color: 0x1f3a2c, roughness: 0.5, metalness: 0.4 }),
    bag: new THREE.MeshStandardMaterial({ color: 0x08080c, roughness: 0.18, metalness: 0.1 }),
  };
  const group = new THREE.Group();
  const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.95, 14), binMats.bin);
  bin.position.set(0, 0.475, 0.4);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.06, 14), binMats.bin);
  lid.position.set(0, 0.98, 0.4);
  group.add(bin, lid);
  const bags = 1 + Math.floor(rand() * 3);
  for (let i = 0; i < bags; i++) {
    const bag = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 1), binMats.bag);
    bag.scale.set(1, 0.7 + rand() * 0.2, 0.9);
    bag.position.set(0.6 + i * 0.5, 0.24, 0.35 + rand() * 0.3);
    bag.rotation.y = rand() * Math.PI;
    // nœud du sac
    const knot = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.18, 6), binMats.bag);
    knot.position.set(bag.position.x, 0.5, bag.position.z);
    group.add(bag, knot);
  }
  return group;
}

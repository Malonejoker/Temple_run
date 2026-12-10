import * as THREE from 'three';
import { COLORS, FONTS } from '../theme.js';
import { random } from './textures.js';
import { loadKit, instance, mergeByMaterial } from './kenney.js';
import { createDecorMaterials } from './decorTextures.js';
import { neonMesh } from './glow.js';
import { atlasPlane } from './street.js';

// Ville de fond derrière les immeubles de la rue : gratte-ciel Kenney (deux rangées de chaque côté),
// enseignes géantes, liserés néon sur les toits, et passerelles suspendues au-dessus de la piste.

const Z_START = 40;
const SPAN = 210;
const Z_RECYCLE = 30; // un objet qui passe derrière ce z repart au fond
const BRIDGE_PERIOD = 70; // une passerelle tous les 70 m (repère de vitesse)
const NEONS = [COLORS.neonPink, COLORS.neonCyan, 0xa78bfa, COLORS.accent];

const TOWERS = ['building-skyscraper-a', 'building-skyscraper-b', 'building-skyscraper-c', 'building-skyscraper-d', 'building-skyscraper-e'];
const FAR_TOWERS = 'abcdefghijlm'.split('').map((l) => `low-detail-building-${l}`);

/**
 * Charge les gratte-ciel et construit la ville de fond. update(distance) la fait défiler.
 */
export function createCity() {
  const group = new THREE.Group();
  group.name = 'Ville';
  const movers = [];
  const rand = random(42);

  const ready = Promise.all([
    loadKit('city-kit-commercial', [...TOWERS, ...FAR_TOWERS], {
      default: { glass: 'lowDetail', wall: 0.16, lit: 0.6, windowSize: [0.04, 0.05] },
      ...Object.fromEntries(TOWERS.map((t) => [t, { glass: 'detailed', wall: 0.18, lit: 0.6 }])),
    }),
    document.fonts.load(`800 40px ${FONTS.body}`),
    document.fonts.load(`700 40px ${FONTS.title}`),
  ]).then(([models]) => {
    const mats = createDecorMaterials();
    const dark = new THREE.MeshStandardMaterial({ color: 0x0c0b18, roughness: 0.5, metalness: 0.6 });
    const randomColor = () => NEONS[Math.floor(rand() * NEONS.length)];

    // Deux rangées par côté : gratte-ciel détaillés devant, tours simplifiées plus hautes derrière.
    const rows = [
      { names: TOWERS, x: 27, scale: [10, 13], stretch: [1, 1.5], gap: [1, 6] },
      { names: FAR_TOWERS, x: 50, scale: [26, 34], stretch: [1, 1.6], gap: [2, 10] },
    ];
    for (const side of [-1, 1]) {
      for (const row of rows) {
        const entries = [];
        let z = Z_START;
        while (z > Z_START - SPAN) {
          const model = models[row.names[Math.floor(rand() * row.names.length)]];
          const s = row.scale[0] + rand() * (row.scale[1] - row.scale[0]);
          const sy = s * (row.stretch[0] + rand() * (row.stretch[1] - row.stretch[0]));
          const { min, max } = model.box;
          const length = (max.x - min.x) * s;
          const depth = (max.z - min.z) * s;
          const height = max.y * sy;

          const holder = new THREE.Group();
          holder.position.z = z;
          const tower = instance(model);
          tower.scale.set(s, sy, s);
          const x = side * (row.x + rand() * 10 + depth / 2);
          tower.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
          tower.position.set(x, 0, -length / 2);
          holder.add(tower);

          const face = x - side * (depth / 2) + -side * 0.15; // façade tournée vers la piste
          // Liseré néon en haut de la façade.
          if (rand() < 0.6) {
            const rim = neonMesh(new THREE.BoxGeometry(0.25, 0.25, length * 0.9), randomColor(), 2.5);
            rim.position.set(face, height * 0.97, -length / 2);
            holder.add(rim);
          }
          // Enseigne verticale géante ou panneau publicitaire.
          const r = rand();
          if (r < 0.35) {
            const h = 10 + rand() * 14;
            const sign = neonMesh(new THREE.BoxGeometry(0.3, h, 1.4), randomColor(), 2.5);
            sign.position.set(face - side * 0.2, height * 0.35 + h / 2, -length * (0.2 + rand() * 0.6));
            holder.add(sign);
          } else if (r < 0.6 && height > 40) {
            const w = Math.min(length * 0.8, 16);
            const board = new THREE.Mesh(atlasPlane(2, 2, Math.floor(rand() * 4), w, w / 2), mats.Pubs);
            board.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
            board.position.set(face - side * 0.3, height * (0.5 + rand() * 0.3), -length / 2);
            holder.add(board);
          }

          const gap = row.gap[0] + rand() * (row.gap[1] - row.gap[0]);
          mergeByMaterial(holder);
          entries.push({ object: holder, length: length + gap });
          group.add(holder);
          z -= length + gap;
        }
        for (const e of entries) e.span = Z_START - z;
        movers.push(...entries);
      }
    }

    // Passerelles fermées au-dessus de la piste, d'une façade à l'autre.
    for (let z = Z_START - 30; z > Z_START - 30 - SPAN; z -= BRIDGE_PERIOD) {
      const holder = new THREE.Group();
      holder.position.z = z;
      const y = 13 + rand() * 9;
      const body = new THREE.Mesh(new THREE.BoxGeometry(20, 3, 4), dark);
      body.position.y = y;
      const glow = randomColor();
      // Bande de fenêtres éclairées sur les deux côtés seulement (le dessous reste sombre, sinon il se
      // refléterait comme un grand rectangle clair dans les flaques).
      const windowColor = rand() < 0.5 ? 0x9fe8ff : 0xffc98a;
      const windows = neonMesh(new THREE.PlaneGeometry(17, 1.1), windowColor, 1.2);
      windows.position.set(0, y + 0.2, 2.03);
      const windowsBack = neonMesh(new THREE.PlaneGeometry(17, 1.1), windowColor, 1.2);
      windowsBack.position.set(0, y + 0.2, -2.03);
      windowsBack.rotation.y = Math.PI;
      const under = neonMesh(new THREE.BoxGeometry(20, 0.08, 0.08), glow, 2.5);
      under.position.set(0, y - 1.55, 2.0);
      const top = neonMesh(new THREE.BoxGeometry(20, 0.08, 0.08), glow, 2.5);
      top.position.set(0, y + 1.55, 2.0);
      const sign = new THREE.Mesh(atlasPlane(2, 8, Math.floor(rand() * 16), 5, 1.25), mats.Enseignes);
      sign.position.set((rand() - 0.5) * 8, y + 2.25, 1.9);
      const signBack = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.4, 0.1), dark);
      signBack.position.set(sign.position.x, y + 2.25, 1.82);
      holder.add(body, windows, windowsBack, under, top, sign, signBack);
      mergeByMaterial(holder);
      group.add(holder);
      movers.push({ object: holder, length: 2, span: SPAN });
    }
  });

  function update(distance) {
    for (const m of movers) {
      m.object.position.z += distance;
      if (m.object.position.z - m.length > Z_RECYCLE) m.object.position.z -= m.span;
    }
  }

  return { group, update, ready };
}

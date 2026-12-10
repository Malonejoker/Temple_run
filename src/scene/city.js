import * as THREE from 'three';
import { COLORS } from '../theme.js';
import { facadeTextures, random } from './textures.js';
import { neon } from './track.js';

const Z_RECYCLE = 30; // un objet qui passe derrière ce z repart au fond
const CITY_SPAN = 240; // profondeur de ville générée de chaque côté
const ARCH_PERIOD = 60; // une arche lumineuse au-dessus de la piste tous les 60 m

/**
 * Tours de part et d'autre de la piste (fenêtres allumées, enseignes néon) et arches lumineuses.
 * Les tours sont recyclées : quand une tour passe derrière la caméra, elle repart au fond.
 */
export function createCity() {
  const group = new THREE.Group();
  group.name = 'Ville';
  const rand = random(42);

  const facades = [11, 23, 37, 51].map(facadeTextures);
  const buildings = [];

  for (const side of [-1, 1]) {
    const first = buildings.length;
    let z = Z_RECYCLE;
    while (z > Z_RECYCLE - CITY_SPAN) {
      const width = 6 + rand() * 8;
      const depth = 7 + rand() * 9;
      const height = 30 + rand() * rand() * 90;
      const gap = 1 + rand() * 4;
      const x = side * (27 + rand() * 14 + width / 2);

      // Chaque tour a sa propre copie de texture, répétée selon sa taille (fenêtres de taille constante).
      const set = facades[Math.floor(rand() * facades.length)];
      const map = set.map.clone();
      const emissiveMap = set.emissiveMap.clone();
      for (const t of [map, emissiveMap]) t.repeat.set(Math.max(1, Math.round(depth / 8)), Math.max(1, Math.round(height / 16)));
      const material = new THREE.MeshStandardMaterial({
        map,
        emissiveMap,
        emissive: 0xffffff,
        emissiveIntensity: 0.85,
        roughness: 0.45,
        metalness: 0.3,
      });
      const tower = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
      tower.position.set(x, height / 2, z - depth / 2);
      tower.castShadow = false;
      tower.receiveShadow = true;
      group.add(tower);
      buildings.push({ object: tower, depth, span: 0 });

      // Une tour sur trois porte une enseigne néon verticale tournée vers la piste.
      if (rand() < 0.35) {
        const color = rand() < 0.5 ? COLORS.neonPink : COLORS.neonCyan;
        const signHeight = Math.min(height * 0.5, 4 + rand() * 10);
        const sign = new THREE.Mesh(new THREE.BoxGeometry(0.25, signHeight, 1.2), neon(color, 3.5));
        const bottom = Math.min(height * 0.35 + 3, height - signHeight - 1);
        sign.position.set(-side * (width / 2 + 0.15), bottom + signHeight / 2 - height / 2, (rand() - 0.5) * depth * 0.5);
        tower.add(sign);
      }
      // Liseré lumineux sur le toit des tours hautes.
      if (height > 35) {
        const rim = new THREE.Mesh(new THREE.BoxGeometry(width + 0.2, 0.25, depth + 0.2), neon(rand() < 0.5 ? COLORS.neonPink : COLORS.neonCyan, 2.5));
        rim.position.y = height / 2;
        tower.add(rim);
      }
      z -= depth + gap;
    }
    // Longueur exacte de cette rangée : une tour recyclée repart pile derrière la dernière.
    for (const b of buildings.slice(first)) b.span = Z_RECYCLE - z;
  }

  // Arches lumineuses au-dessus de la piste : repères qui rendent la vitesse visible.
  const arches = new THREE.Group();
  const frame = new THREE.MeshStandardMaterial({ color: 0x1d1a3f, roughness: 0.5, metalness: 0.6 });
  for (let z = -20; z > -20 - CITY_SPAN; z -= ARCH_PERIOD) {
    const arch = new THREE.Group();
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.4, 7, 0.4), frame);
      post.position.set(side * 5.2, 3.5, 0);
      const tube = new THREE.Mesh(new THREE.BoxGeometry(0.12, 6.6, 0.12), neon(COLORS.neonCyan, 4));
      tube.position.set(side * 4.95, 3.5, 0);
      arch.add(post, tube);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.5, 0.5), frame);
    beam.position.y = 7;
    const beamTube = new THREE.Mesh(new THREE.BoxGeometry(10, 0.14, 0.14), neon(COLORS.neonPink, 4));
    beamTube.position.set(0, 6.7, 0.2);
    arch.add(beam, beamTube);
    arch.position.z = z;
    arches.add(arch);
  }
  group.add(arches);

  function update(distance) {
    for (const b of buildings) {
      b.object.position.z += distance;
      if (b.object.position.z - b.depth / 2 > Z_RECYCLE) b.object.position.z -= b.span;
    }
    for (const arch of arches.children) {
      arch.position.z += distance;
      if (arch.position.z > Z_RECYCLE) arch.position.z -= CITY_SPAN;
    }
  }

  return { group, update };
}

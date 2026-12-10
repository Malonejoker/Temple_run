import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { LIGHT_LEVEL } from '../theme.js';
import { random } from './textures.js';

// Tronçons de rue modélisés dans Blender (tools/blender/street_modules.py → street.glb).
// Chaque tronçon fait 20 m (de z = 0 à z = -20) et contient les deux trottoirs et leurs immeubles.
const STREET_URL = '/assets/decor/street.glb';
const MODULE_LENGTH = 20;
const COUNT = 13; // 13 × 20 m = 260 m de rue, le brouillard cache le bout
const Z_START = 40; // le premier tronçon commence derrière la caméra
const Z_RECYCLE = 12; // un tronçon entièrement passé derrière ce z repart au fond

/**
 * Charge les tronçons et les enchaîne au hasard. Le groupe est vide tant que le fichier charge.
 * update(distance) fait avancer la rue vers la caméra.
 */
export function createStreet() {
  const group = new THREE.Group();
  group.name = 'Rue (Blender)';
  const modules = [];
  const rand = random(5);

  const ready = new GLTFLoader().loadAsync(STREET_URL).then((gltf) => {
    const variants = gltf.scene.children.filter((o) => o.name.startsWith('Rue_'));
    for (const variant of variants) {
      variant.position.set(0, 0, 0);
      variant.traverse((o) => {
        if (!o.isMesh) return;
        o.receiveShadow = true;
        // Même réglage de luminosité que les néons du code (theme.js).
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          if (!m.userData.dimmed) {
            m.emissiveIntensity *= LIGHT_LEVEL;
            m.userData.dimmed = true;
          }
        }
      });
    }
    for (let i = 0; i < COUNT; i++) {
      const module = variants[Math.floor(rand() * variants.length)].clone();
      module.position.z = Z_START - i * MODULE_LENGTH;
      group.add(module);
      modules.push(module);
    }
  });

  function update(distance) {
    for (const module of modules) {
      module.position.z += distance;
      if (module.position.z - MODULE_LENGTH > Z_RECYCLE) module.position.z -= COUNT * MODULE_LENGTH;
    }
  }

  return { group, update, ready };
}

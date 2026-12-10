import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LIGHT_LEVEL } from '../theme.js';

// Modèles 3D de Kenney (www.kenney.nl, licence CC0) copiés dans public/assets/kenney/<pack>/.
// Leur palette d'origine est claire et colorée : le matériau « cyberpunk » ci-dessous l'assombrit
// (béton de nuit) et allume les vitres une par une, au hasard, en jaune chaud, cyan, rose ou blanc.

const BASE = '/assets/kenney';

// Cases de la palette (16 × 16 cases, numérotées depuis le haut à gauche) qui servent de vitres.
// Immeubles détaillés : la colonne bleu clair. Tours simplifiées : la colonne gris-bleu.
const GLASS = {
  none: [0, 0, 0, 0],
  detailed: [10, 12, 4, 8], // u min, u max, v min, v max (en cases)
  lowDetail: [0, 2, 8, 12],
};

// Couleurs des fenêtres allumées (linéaires, avant tone mapping).
const WINDOW_LIGHTS = [
  [1.0, 0.62, 0.3], // lampe chaude
  [1.0, 0.75, 0.45],
  [0.55, 0.85, 1.0], // néon froid de bureau
  [0.13, 0.83, 0.93], // cyan
  [1.0, 0.18, 0.59], // rose
  [0.66, 0.55, 0.98], // violet
];

/**
 * Matériau nuit pour un modèle Kenney : murs sombres (on garde un peu de la couleur d'origine),
 * vitres lisses et allumées au hasard. Le tirage dépend de la position x de l'objet dans le monde
 * (constante pendant le défilement) : chaque immeuble a son propre motif de fenêtres.
 *
 * glass : 'detailed', 'lowDetail' ou 'none'. wall : facteur de luminosité des murs.
 * windowSize : taille d'une fenêtre dans les unités du modèle (avant mise à l'échelle).
 */
export function cyberMaterial(source, { glass = 'detailed', wall = 0.3, tint = 0x8a90c8, lit = 0.6, windowSize = [0.12, 0.2] } = {}) {
  const material = new THREE.MeshStandardMaterial({
    map: source.map,
    roughness: 0.75,
    metalness: 0.15,
  });
  const [u0, u1, v0, v1] = GLASS[glass];
  const tintColor = new THREE.Color(tint);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWall = { value: wall };
    shader.uniforms.uTint = { value: tintColor };
    shader.uniforms.uLit = { value: lit };
    shader.uniforms.uLight = { value: LIGHT_LEVEL };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vLocal;
        varying float vSeed;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vLocal = position;
        vSeed = fract(sin(modelMatrix[3].x * 12.9898 + modelMatrix[3].y * 4.1414) * 43758.5453);`,
      );
    const lights = WINDOW_LIGHTS.map((c) => `vec3(${c.map((v) => v.toFixed(3)).join(', ')})`).join(', ');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vLocal;
        varying float vSeed;
        uniform float uWall;
        uniform vec3 uTint;
        uniform float uLit;
        uniform float uLight;
        float cyberGlass;
        vec3 cyberGlow;
        float cyberWet;
        float hash13(vec3 p) {
          p = fract(p * 0.1031);
          p += dot(p, p.zyx + 31.32);
          return fract((p.x + p.y) * p.z);
        }
        // Bruit doux (valeurs interpolées) pour la salissure des murs.
        float vnoise(vec3 p) {
          vec3 i = floor(p);
          vec3 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), f.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), f.x), f.y),
            mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), f.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), f.x), f.y),
            f.z);
        }`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec2 cell = vMapUv * 16.0;
        cyberGlass = step(${u0}.0, cell.x) * step(cell.x, ${u1}.0) * step(${v0}.0, cell.y) * step(cell.y, ${v1}.0);
        float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        vec3 wallColor = mix(vec3(lum) * uTint, diffuseColor.rgb, 0.35) * uWall;
        // Salissure : taches, coulures verticales (pluie), zones mouillées plus sombres et plus lisses.
        float grime = vnoise(vLocal * 14.0 + vSeed * 50.0) * 0.6 + vnoise(vLocal * 45.0) * 0.4;
        float drips = vnoise(vec3(vLocal.x * 70.0, vLocal.y * 2.5, vLocal.z * 70.0) + vSeed * 20.0);
        cyberWet = smoothstep(0.55, 0.8, vnoise(vLocal * 6.0 + 3.7));
        wallColor *= mix(0.55, 1.2, grime) * mix(1.0, 0.65, smoothstep(0.55, 0.85, drips)) * mix(1.0, 0.75, cyberWet);
        // Une fenêtre = une case de ${windowSize[0]} × ${windowSize[1]} unités sur la façade.
        vec3 win = vec3(floor((vLocal.x + vLocal.z) / ${windowSize[0]}), floor(vLocal.y / ${windowSize[1]}), vSeed * 977.0);
        float on = step(1.0 - uLit, hash13(win));
        int pick = int(hash13(win + 17.0) * 6.0);
        vec3 lights[6] = vec3[6](${lights});
        float flicker = 0.55 + 0.45 * hash13(win + 41.0);
        cyberGlow = cyberGlass * on * lights[pick] * flicker * uLight;
        diffuseColor.rgb = mix(wallColor, vec3(0.02, 0.025, 0.06), cyberGlass);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(mix(roughnessFactor, 0.35, cyberWet), 0.12, cyberGlass);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += cyberGlow * 1.6;`,
      );
  };
  // Un programme par réglage (sinon three.js réutiliserait le premier shader compilé).
  material.customProgramCacheKey = () => `cyber-${glass}-${wall}-${tint}-${lit}-${windowSize}`;
  return material;
}

/** Copie d'une géométrie en nombres à virgule (certains modèles Kenney sont compressés en entiers). */
function toFloat(source) {
  const geometry = source.clone();
  for (const [name, attr] of Object.entries(geometry.attributes)) {
    if (attr.array instanceof Float32Array && !attr.isInterleavedBufferAttribute) continue;
    const array = new Float32Array(attr.count * attr.itemSize);
    for (let i = 0; i < attr.count; i++) {
      for (let k = 0; k < attr.itemSize; k++) array[i * attr.itemSize + k] = attr.getComponent(i, k);
    }
    geometry.setAttribute(name, new THREE.BufferAttribute(array, attr.itemSize));
  }
  return geometry;
}

/**
 * Charge des modèles d'un pack : renvoie { nom: { geometry, box, material } } avec un matériau cyberpunk
 * partagé par tout le pack. Les modèles Kenney n'ont qu'un maillage (les voitures ont aussi des roues,
 * gardées à part dans `parts`).
 */
export async function loadKit(kit, names, options = {}) {
  const loader = new GLTFLoader();
  const models = {};
  const materials = {};
  await Promise.all(
    names.map(async (name) => {
      const gltf = await loader.loadAsync(`${BASE}/${kit}/${name}.glb`);
      const meshes = [];
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse((o) => o.isMesh && meshes.push(o));
      const settings = options[name] ?? options.default ?? {};
      const key = JSON.stringify(settings);
      materials[key] ??= cyberMaterial(meshes[0].material, settings);
      const material = materials[key];
      const parts = meshes.map((m) => ({ name: m.name || '', geometry: toFloat(m.geometry).applyMatrix4(m.matrixWorld) }));
      const box = new THREE.Box3();
      for (const p of parts) {
        p.geometry.computeBoundingBox();
        box.union(p.geometry.boundingBox);
      }
      models[name] = { parts, box, material };
    }),
  );
  return models;
}

/** Crée l'objet 3D d'un modèle chargé (un seul maillage, ou un groupe pour les voitures). */
export function instance(model, { skip = () => false, material = model.material } = {}) {
  const parts = model.parts.filter((p) => !skip(p.name));
  const meshes = parts.map((p) => {
    const mesh = new THREE.Mesh(p.geometry, material);
    mesh.userData.keep = true; // jamais fusionné (voir mergeByMaterial)
    return mesh;
  });
  if (meshes.length === 1) return meshes[0];
  const group = new THREE.Group();
  group.add(...meshes);
  return group;
}

/**
 * Fusionne les petits éléments d'un groupe (boîtes, panneaux, câbles…) en un maillage par matériau :
 * beaucoup moins d'appels de dessin. Les maillages marqués userData.keep (immeubles, modèles Kenney)
 * restent à part : leurs fenêtres dépendent de leur position.
 */
export function mergeByMaterial(group) {
  group.updateMatrixWorld(true);
  const inverse = group.matrixWorld.clone().invert();
  const buckets = new Map();
  const meshes = [];
  group.traverse((o) => {
    if (o.isMesh && !o.userData.keep && o.geometry.index) meshes.push(o);
  });
  for (const child of meshes) {
    const geometry = child.geometry.clone();
    geometry.applyMatrix4(inverse.clone().multiply(child.matrixWorld));
    if (!buckets.has(child.material)) buckets.set(child.material, []);
    buckets.get(child.material).push(geometry);
    child.parent.remove(child);
  }
  for (const [material, geometries] of buckets) {
    const mesh = new THREE.Mesh(mergeGeometries(geometries), material);
    mesh.receiveShadow = true;
    group.add(mesh);
    for (const g of geometries) g.dispose();
  }
  return group;
}

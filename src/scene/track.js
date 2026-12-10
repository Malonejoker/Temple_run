import * as THREE from 'three';
import { COLORS, LIGHT_LEVEL } from '../theme.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { asphaltTextures, gridTexture } from './textures.js';

// Largeur d'une voie, en mètres. Les 3 voies sont centrées sur x = -LANE_WIDTH, 0, +LANE_WIDTH.
export const LANE_WIDTH = 2.2;
export const LANES = [-LANE_WIDTH, 0, LANE_WIDTH];

const ROAD_HALF = LANE_WIDTH * 1.5 + 0.6; // demi-largeur de la chaussée
const LENGTH = 260; // longueur de piste modélisée (le brouillard cache le bout)
const Z_NEAR = 20; // la piste commence derrière la caméra
const TILE = 8; // un motif d'asphalte = 8 m
const DASH_PERIOD = 4; // un pointillé tous les 4 m
const EDGE_PERIOD = 5; // un segment de bordure lumineuse tous les 5 m
const LIGHT_PERIOD = 15; // un reflet (lumière) tous les 15 m de chaque côté

const zCenter = Z_NEAR - LENGTH / 2;

/** Matériau « néon » : lumineux, il déclenche le halo (bloom). */
export function neon(color, intensity = 3) {
  return new THREE.MeshStandardMaterial({ color: 0x000000, emissive: color, emissiveIntensity: intensity * LIGHT_LEVEL });
}

/**
 * Reflet de la chaussée mouillée : la scène vue « dans un miroir » sous la route, ajoutée par-dessus
 * l'asphalte. Net dans les flaques, faible et ondulé ailleurs (la carte de rugosité sert de carte des flaques).
 */
const WetReflectionShader = {
  name: 'WetReflection',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    puddles: { value: null },
    repeat: { value: new THREE.Vector2(1, 1) },
    offset: { value: new THREE.Vector2() },
    strength: { value: 0.6 },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vProj;
    varying vec2 vUv;
    varying vec3 vView;
    void main() {
      vUv = uv;
      vProj = textureMatrix * vec4(position, 1.0);
      vec4 world = modelMatrix * vec4(position, 1.0);
      vView = cameraPosition - world.xyz;
      gl_Position = projectionMatrix * viewMatrix * world;
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform sampler2D puddles;
    uniform vec2 repeat;
    uniform vec2 offset;
    uniform float strength;
    varying vec4 vProj;
    varying vec2 vUv;
    varying vec3 vView;
    void main() {
      vec2 p = vUv * repeat + offset;
      float rough = texture2D(puddles, p).g;
      float wet = 1.0 - smoothstep(0.22, 0.62, rough);            // 1 dans les flaques (bornes dans l’ordre : sinon résultat indéfini sur GPU)
      // Ondulation : la surface n'est pas un vrai miroir, sauf dans les flaques.
      vec2 wobble = vec2(texture2D(puddles, p * 3.1).g, texture2D(puddles, p * 2.3 + 0.5).g) - 0.5;
      vec4 proj = vProj;
      proj.xy += wobble * mix(0.07, 0.012, wet) * proj.w;
      vec3 reflection = texture2DProj(tDiffuse, proj).rgb;
      // Reflet plus fort quand on regarde en rasant (effet de Fresnel).
      float grazing = 1.0 - clamp(normalize(vView).y, 0.0, 1.0);
      float fresnel = 0.25 + 0.75 * pow(grazing, 3.0);
      gl_FragColor = vec4(reflection * strength * fresnel * mix(0.22, 1.0, wet), 1.0);
    }`,
};

/**
 * Chaussée mouillée à 3 voies, pointillés roses, bordures cyan lumineuses, trottoirs et sol de la ville.
 * update(distance) fait avancer le décor de `distance` mètres vers la caméra.
 */
export function createTrack() {
  const group = new THREE.Group();
  group.name = 'Piste';

  // Chaussée : asphalte mouillé (les flaques sont lisses et reflètent les néons).
  const asphalt = asphaltTextures();
  for (const t of [asphalt.map, asphalt.roughnessMap]) t.repeat.set(1, LENGTH / TILE);
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(ROAD_HALF * 2, LENGTH),
    new THREE.MeshStandardMaterial({
      map: asphalt.map,
      roughnessMap: asphalt.roughnessMap,
      roughness: 1,
      metalness: 0.15,
      envMapIntensity: 1.4,
    }),
  );
  road.rotation.x = -Math.PI / 2;
  road.position.z = zCenter;
  road.receiveShadow = true;
  group.add(road);

  // Reflet mouillé posé juste au-dessus de l'asphalte (même taille, mêmes flaques).
  const reflection = new Reflector(new THREE.PlaneGeometry(ROAD_HALF * 2, LENGTH), {
    shader: WetReflectionShader,
    textureWidth: 1024,
    textureHeight: 576,
    multisample: 0,
    clipBias: 0.003,
  });
  Object.assign(reflection.material, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  reflection.material.uniforms.puddles.value = asphalt.roughnessMap;
  reflection.material.uniforms.repeat.value.set(1, LENGTH / TILE);
  reflection.rotation.x = -Math.PI / 2;
  reflection.position.set(0, 0.004, zCenter);
  group.add(reflection);

  // Sol de la ville de part et d'autre : dalles sombres aux joints roses discrets.
  const grid = gridTexture();
  const SIDE = 60;
  grid.repeat.set(SIDE / 4, LENGTH / 4);
  const groundMaterial = new THREE.MeshStandardMaterial({
    color: 0x0e0b26,
    roughness: 0.55,
    metalness: 0.1,
    emissive: COLORS.neonPink,
    emissiveMap: grid,
    emissiveIntensity: 0.16,
  });
  for (const side of [-1, 1]) {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(SIDE, LENGTH), groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(side * (ROAD_HALF + 0.5 + SIDE / 2), -0.02, zCenter);
    ground.receiveShadow = true;
    group.add(ground);
  }

  // Bordures : trottoir surélevé + bande cyan lumineuse en segments (on voit qu'ils défilent).
  const curbMaterial = new THREE.MeshStandardMaterial({ color: 0x1d1a3f, roughness: 0.6 });
  for (const side of [-1, 1]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, LENGTH), curbMaterial);
    curb.position.set(side * (ROAD_HALF + 0.25), 0.09, zCenter);
    curb.receiveShadow = true;
    group.add(curb);
  }

  const moving = new THREE.Group(); // tout ce qui défile par motif régulier
  group.add(moving);

  const dashes = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.1, 0.02, 1.6),
    neon(COLORS.neonPink, 2.2),
    Math.ceil(LENGTH / DASH_PERIOD) * 2,
  );
  const edges = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.08, 0.06, EDGE_PERIOD - 0.6),
    neon(COLORS.neonCyan, 4),
    Math.ceil(LENGTH / EDGE_PERIOD) * 2,
  );
  const m = new THREE.Matrix4();
  let i = 0;
  for (const x of [-LANE_WIDTH / 2, LANE_WIDTH / 2]) {
    for (let z = Z_NEAR; z > Z_NEAR - LENGTH; z -= DASH_PERIOD) dashes.setMatrixAt(i++, m.makeTranslation(x, 0.012, z));
  }
  i = 0;
  for (const side of [-1, 1]) {
    for (let z = Z_NEAR; z > Z_NEAR - LENGTH; z -= EDGE_PERIOD) {
      edges.setMatrixAt(i++, m.makeTranslation(side * (ROAD_HALF + 0.04), 0.2, z));
    }
  }
  moving.add(dashes, edges);

  // Lumières le long des bordures : elles font briller la chaussée mouillée et défilent avec elle.
  const lights = new THREE.Group();
  for (const side of [-1, 1]) {
    for (let z = Z_NEAR; z > -55; z -= LIGHT_PERIOD) {
      const light = new THREE.PointLight(side < 0 ? COLORS.neonCyan : COLORS.neonPink, 18 * LIGHT_LEVEL, 16, 1.6);
      light.position.set(side * (ROAD_HALF - 0.2), 0.8, z + (side > 0 ? LIGHT_PERIOD / 2 : 0));
      lights.add(light);
    }
  }
  group.add(lights);

  let travelled = 0;
  function update(distance) {
    travelled += distance;
    asphalt.map.offset.y = asphalt.roughnessMap.offset.y = travelled / TILE;
    reflection.material.uniforms.offset.value.y = travelled / TILE;
    grid.offset.y = travelled / 4;
    moving.position.z = travelled % (DASH_PERIOD * EDGE_PERIOD);
    lights.position.z = travelled % LIGHT_PERIOD;
    // Fondu au loin : les reflets colorés s'éteignent doucement vers le fond au lieu de s'arrêter net.
    for (const light of lights.children) {
      const z = light.position.z + lights.position.z;
      light.intensity = 18 * LIGHT_LEVEL * THREE.MathUtils.smoothstep(z, -55, -30);
    }
  }

  return { group, update, reflection };
}

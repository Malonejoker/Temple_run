import * as THREE from 'three';
import { LIGHT_LEVEL } from '../theme.js';

// Lumière « peinte » : halos colorés sur les murs et le sol, cônes sous les lampadaires, nappes de brume.
// Ce sont des surfaces additives (elles ajoutent de la lumière sans rien cacher) : beaucoup moins chères
// que de vraies lampes, et elles donnent l'impression que les néons éclairent la rue.

let radial = null;

/** Tache de lumière ronde et douce (dégradé radial), partagée par tous les halos. */
function radialTexture() {
  if (radial) return radial;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  g.addColorStop(0.7, 'rgba(255,255,255,0.1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  radial = new THREE.CanvasTexture(canvas);
  return radial;
}

/** Peint une géométrie d'une couleur (attribut de sommet), multipliée par une intensité. */
function painted(geometry, color, intensity) {
  const c = new THREE.Color(color).multiplyScalar(intensity * LIGHT_LEVEL);
  const colors = new Float32Array(geometry.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) colors.set([c.r, c.g, c.b], i);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

// Un seul matériau pour tous les halos, un seul pour tous les néons : la couleur est dans la géométrie.
// Une fois fusionnés (mergeByMaterial), tous les halos d'un immeuble se dessinent en un seul appel.
let glowShared = null;
let neonShared = null;

/** Halo coloré (surface additive, tache de lumière douce) de w × h mètres, tourné vers +z. */
export function glowPlane(w, h, color, strength = 1) {
  glowShared ??= new THREE.MeshBasicMaterial({
    map: radialTexture(),
    vertexColors: true,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false, // additif : le brouillard ajouterait du violet au lieu d'effacer le halo
  });
  return new THREE.Mesh(painted(new THREE.PlaneGeometry(w, h), color, strength), glowShared);
}

/** Tube ou boîte néon (lumineux : il déclenche le halo de l'image). */
export function neonMesh(geometry, color, intensity = 3) {
  neonShared ??= new THREE.MeshBasicMaterial({ vertexColors: true });
  return new THREE.Mesh(painted(geometry, color, intensity), neonShared);
}

/**
 * Cône de lumière sous une lampe (faisceau visible dans l'air humide) : plus fort près de la lampe,
 * transparent sur les bords du cône.
 */
export function beamMaterial(color, strength = 0.25) {
  return new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(color).multiplyScalar(strength * LIGHT_LEVEL) } },
    vertexShader: /* glsl */ `
      varying float vHeight;
      varying float vEdge;
      void main() {
        vHeight = uv.y;
        vec3 n = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vEdge = abs(dot(n, normalize(-mv.xyz)));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 color;
      varying float vHeight;
      varying float vEdge;
      void main() {
        float a = pow(vHeight, 1.6) * pow(vEdge, 2.0);
        gl_FragColor = vec4(color * a, 1.0);
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/**
 * Nappe de brume verticale (en travers de la rue) : bruit doux, plus dense en bas, qui s'efface
 * quand la caméra s'approche (on ne voit jamais le bord de la nappe).
 */
export function hazeMaterial(color, strength = 0.08) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, size, size);
  let seed = 11;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 90; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 20 + rand() * 60;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255,255,255,${0.12 + rand() * 0.15})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    for (const dx of [-size, 0, size]) {
      ctx.save();
      ctx.translate(dx, 0);
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
      ctx.restore();
    }
  }
  const noise = new THREE.CanvasTexture(canvas);
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  const material = new THREE.ShaderMaterial({
    uniforms: {
      noise: { value: noise },
      color: { value: new THREE.Color(color).multiplyScalar(strength * LIGHT_LEVEL) },
      time: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vDist;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vDist = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D noise;
      uniform vec3 color;
      uniform float time;
      varying vec2 vUv;
      varying float vDist;
      void main() {
        float n = texture2D(noise, vec2(vUv.x * 1.5 + time * 0.01, vUv.y * 0.8)).r;
        n += texture2D(noise, vec2(vUv.x * 0.7 - time * 0.006, vUv.y * 0.5 + 0.3)).r;
        float ground = pow(1.0 - vUv.y, 1.8);                  // plus dense en bas
        float sides = smoothstep(0.0, 0.2, vUv.x) * (1.0 - smoothstep(0.8, 1.0, vUv.x));
        float near = smoothstep(6.0, 30.0, vDist) * (1.0 - smoothstep(150.0, 220.0, vDist));
        gl_FragColor = vec4(color * n * ground * sides * near, 1.0);
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  material.userData.noReflection = true; // pas de brume dans les flaques
  return material;
}

import * as THREE from 'three';
import { COLORS } from '../theme.js';
import { random } from './textures.js';

/**
 * Ciel de nuit : dégradé violet, étoiles et grand soleil rétro rayé à l'horizon.
 * Le ciel ne défile pas (il est « à l'infini »), seul le décor au sol défile.
 */
export function createSky() {
  const group = new THREE.Group();
  group.name = 'Ciel';

  // Dôme avec dégradé : lueur de la ville à l'horizon, violet, puis nuit en haut.
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(450, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        top: { value: new THREE.Color(COLORS.night) },
        middle: { value: new THREE.Color(COLORS.skyViolet) },
        horizon: { value: new THREE.Color(COLORS.horizonGlow) },
        fogColor: { value: new THREE.Color(COLORS.fog) },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 top; uniform vec3 middle; uniform vec3 horizon; uniform vec3 fogColor;
        varying vec3 vDir;
        void main() {
          float h = max(vDir.y, 0.0);
          vec3 c = mix(fogColor, horizon, smoothstep(0.0, 0.03, h));
          c = mix(c, middle, smoothstep(0.03, 0.14, h));
          c = mix(c, top, smoothstep(0.12, 0.55, h));
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  dome.renderOrder = -2;
  group.add(dome);

  // Étoiles, seulement dans le haut du ciel.
  const rand = random(3);
  const positions = [];
  for (let i = 0; i < 500; i++) {
    const theta = rand() * Math.PI * 2;
    const y = 0.18 + rand() * 0.82;
    const r = Math.sqrt(1 - y * y);
    positions.push(Math.cos(theta) * r * 420, y * 420, Math.sin(theta) * r * 420);
  }
  const stars = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)),
    new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.75, fog: false }),
  );
  group.add(stars);

  // Soleil rétro : disque jaune → rose, avec des bandes horizontales dans sa moitié basse.
  const sun = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      uniforms: {
        top: { value: new THREE.Color(COLORS.accent) },
        bottom: { value: new THREE.Color(COLORS.neonPink) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform vec3 top; uniform vec3 bottom;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv - 0.5;
          float d = length(p);
          float disc = 1.0 - smoothstep(0.48, 0.5, d);
          // Bandes : de plus en plus larges vers le bas.
          float y = vUv.y;
          float stripe = 1.0;
          if (y < 0.62) {
            float band = fract(y * 14.0);
            stripe = step(mix(0.6, 0.06, y / 0.62), band);
          }
          vec3 c = mix(bottom, top, smoothstep(0.1, 0.9, y)) * 1.05;
          gl_FragColor = vec4(c, disc * stripe);
          #include <colorspace_fragment>
        }`,
    }),
  );
  sun.scale.setScalar(150);
  sun.position.set(0, 50, -400);
  sun.renderOrder = -1;
  group.add(sun);

  return group;
}

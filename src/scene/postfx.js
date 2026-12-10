import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

/**
 * Dernière retouche de l'image, façon film (appliquée après le tone mapping) :
 * - aberration chromatique légère sur les bords (les néons se dédoublent en rouge et bleu) ;
 * - étalonnage : ombres bleu-violet, contraste un peu plus fort ;
 * - vignettage (bords assombris) et grain fin qui bouge.
 * Le centre de l'écran (le héros, les panneaux de réponse) n'est presque pas touché.
 */
export function createFilmPass() {
  const pass = new ShaderPass({
    name: 'FilmGrade',
    uniforms: {
      tDiffuse: { value: null },
      time: { value: 0 },
      aberration: { value: 0.0025 },
      vignette: { value: 0.45 },
      grain: { value: 0.035 },
      shadowTint: { value: new THREE.Vector3(0.008, 0.0, 0.022) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform float time;
      uniform float aberration;
      uniform float vignette;
      uniform float grain;
      uniform vec3 shadowTint;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
      }

      void main() {
        vec2 fromCenter = vUv - 0.5;
        float edge = dot(fromCenter, fromCenter);
        vec2 shift = fromCenter * edge * aberration * 8.0;
        vec3 c;
        c.r = texture2D(tDiffuse, vUv + shift).r;
        c.g = texture2D(tDiffuse, vUv).g;
        c.b = texture2D(tDiffuse, vUv - shift).b;

        // Ombres teintées bleu-violet, contraste en S doux.
        float l = dot(c, vec3(0.299, 0.587, 0.114));
        c += shadowTint * (1.0 - smoothstep(0.0, 0.35, l));
        c = mix(c, c * c * (3.0 - 2.0 * c), 0.4);

        // Vignettage.
        c *= 1.0 - vignette * smoothstep(0.1, 0.55, edge * 1.6);

        // Grain (change à chaque image).
        c += (hash(vUv * 1000.0 + time) - 0.5) * grain;

        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  return pass;
}

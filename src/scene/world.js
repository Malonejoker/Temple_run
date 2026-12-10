import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { COLORS, LIGHT_LEVEL } from '../theme.js';
import { createSky } from './sky.js';
import { createTrack } from './track.js';
import { createCity } from './city.js';
import { createStreet } from './street.js';
import { createAtmosphere } from './atmosphere.js';
import { createFilmPass } from './postfx.js';

export { LANE_WIDTH, LANES } from './track.js';

/**
 * Environnement pour les reflets : une « pièce » sombre avec des panneaux rose et cyan.
 * Les surfaces lisses (flaques, robot) y prennent des reflets néon.
 */
function neonEnvironment(renderer) {
  const env = new THREE.Scene();
  env.background = new THREE.Color(COLORS.night);
  const panel = (color, x, y, z, w, h) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    env.add(mesh);
  };
  panel(new THREE.Color(COLORS.neonPink).multiplyScalar(2), -6, 2, -4, 4, 1.2);
  panel(new THREE.Color(COLORS.neonCyan).multiplyScalar(2), 6, 2, -4, 4, 1.2);
  panel(new THREE.Color(COLORS.skyViolet).multiplyScalar(1.5), 0, 8, 0, 14, 14);
  panel(new THREE.Color(COLORS.accent).multiplyScalar(1.2), 0, 1, -9, 5, 2);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const texture = pmrem.fromScene(env, 0.04).texture;
  pmrem.dispose();
  return texture;
}

/**
 * Crée le renderer, la caméra, les lumières, le décor (ciel, piste, ville) et le halo des néons.
 * update(delta, speed) fait défiler le décor ; render() dessine l'image.
 */
export function createWorld(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COLORS.night);
  scene.fog = new THREE.FogExp2(COLORS.fog, 0.0105);
  scene.environment = neonEnvironment(renderer);
  scene.environmentIntensity = 0.55;

  // Caméra derrière et au-dessus du héros, comme dans un endless runner.
  const camera = new THREE.PerspectiveCamera(55, container.clientWidth / container.clientHeight, 0.1, 1000);
  camera.position.set(0, 4.2, 7.5);
  camera.lookAt(0, 1.2, -6);

  // Lumières : ambiance violette, « lune » froide qui donne l'ombre du héros, contre-jour rose.
  scene.add(new THREE.HemisphereLight(0x6a5acd, 0x120a24, 0.4));
  const moon = new THREE.DirectionalLight(0xbcd2ff, 1.4);
  moon.position.set(5, 12, 8);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  Object.assign(moon.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 });
  moon.shadow.bias = -0.0005;
  scene.add(moon);
  const rim = new THREE.DirectionalLight(COLORS.neonPink, 0.22);
  rim.position.set(0, 4, -12);
  scene.add(rim);

  const sky = createSky();
  const track = createTrack();
  const city = createCity();
  const street = createStreet();
  const atmosphere = createAtmosphere();
  for (const [part, name] of [[city, 'Ville'], [street, 'Rue'], [atmosphere, 'Ambiance']]) {
    part.ready.catch((error) => console.error(`${name} : modèles non chargés`, error));
  }
  scene.add(sky, track.group, city.group, street.group, atmosphere.group);

  // Le reflet de la chaussée ne redessine que ce qui se voit dans une flaque (calque REFLECT) :
  // lumières, néons, enseignes, vitrines, halos, héros, voitures volantes. Pas les murs ni le ciel.
  const REFLECT = 1;
  track.reflection.getReflectionCamera(camera).layers.set(REFLECT);
  const shines = (m) =>
    m.isMeshBasicMaterial || m.blending === THREE.AdditiveBlending || (m.emissive && m.emissiveIntensity > 0 && m.emissive.getHex() !== 0);
  const tagReflective = (root) =>
    root.traverse((o) => {
      if (o.isLight || (o.isMesh && shines(o.material) && !o.material.userData.noReflection)) o.layers.enable(REFLECT);
    });
  const reflect = (root) => root.traverse((o) => o.layers.enable(REFLECT));
  tagReflective(scene);
  Promise.allSettled([city.ready, street.ready, atmosphere.ready]).then(() => tagReflective(scene));
  atmosphere.ready.then(() => reflect(atmosphere.cars));

  // Halo autour des néons et des fenêtres (bloom), tone mapping et couleurs sRGB, puis retouche « film ».
  // Image de travail en HDR. Pas d'anticrénelage MSAA (samples) ici : avec le halo, il donnait un écran
  // noir sur certaines cartes graphiques (vu sur le PC de l'équipe, pas dans le rendu logiciel).
  const target = new THREE.WebGLRenderTarget(container.clientWidth, container.clientHeight, { type: THREE.HalfFloatType });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(container.clientWidth, container.clientHeight), 0.85 * LIGHT_LEVEL, 0.65, 0.88);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const film = createFilmPass();
  composer.addPass(film);

  function update(delta, speed) {
    const distance = speed * delta;
    film.uniforms.time.value = (film.uniforms.time.value + delta) % 100;
    track.update(distance);
    city.update(distance);
    street.update(distance);
    atmosphere.update(delta, distance);
  }

  function render() {
    composer.render();
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = container;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    composer.setSize(w, h);
  }
  window.addEventListener('resize', resize);

  return { renderer, scene, camera, update, render, reflect };
}

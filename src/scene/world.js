import * as THREE from 'three';

// Largeur d'une voie, en mètres. Les 3 voies sont centrées sur x = -LANE_WIDTH, 0, +LANE_WIDTH.
export const LANE_WIDTH = 2.2;
export const LANES = [-LANE_WIDTH, 0, LANE_WIDTH];

const TRACK_LENGTH = 120;
const DASH_LENGTH = 1.5;
const DASH_GAP = 2.5;

/**
 * Crée le renderer, la scène, la caméra, les lumières et la piste à 3 voies.
 * Renvoie aussi update(delta, speed) pour faire défiler la piste.
 */
export function createWorld(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0f1420);
  scene.fog = new THREE.Fog(0x0f1420, 25, 70);

  // Caméra derrière et au-dessus du héros, comme dans un endless runner.
  const camera = new THREE.PerspectiveCamera(
    55,
    container.clientWidth / container.clientHeight,
    0.1,
    200,
  );
  camera.position.set(0, 4.2, 7.5);
  camera.lookAt(0, 1.2, -6);

  scene.add(new THREE.HemisphereLight(0xbfd4ff, 0x20242e, 1.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(4, 10, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 30 });
  scene.add(sun);

  // Sol de la piste.
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(LANE_WIDTH * 3 + 1, TRACK_LENGTH),
    new THREE.MeshStandardMaterial({ color: 0x2a3142, roughness: 0.9 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.z = -TRACK_LENGTH / 2 + 10;
  ground.receiveShadow = true;
  scene.add(ground);

  // Pointillés entre les voies : ils défilent pour donner l'impression de courir.
  const dashes = new THREE.Group();
  const dashGeometry = new THREE.PlaneGeometry(0.12, DASH_LENGTH);
  const dashMaterial = new THREE.MeshBasicMaterial({ color: 0xf2c94c });
  const period = DASH_LENGTH + DASH_GAP;
  for (const x of [-LANE_WIDTH / 2, LANE_WIDTH / 2]) {
    for (let z = 10; z > -TRACK_LENGTH + 10; z -= period) {
      const dash = new THREE.Mesh(dashGeometry, dashMaterial);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(x, 0.01, z);
      dashes.add(dash);
    }
  }
  scene.add(dashes);

  function update(delta, speed) {
    dashes.position.z = (dashes.position.z + speed * delta) % period;
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = container;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }
  window.addEventListener('resize', resize);

  return { renderer, scene, camera, update };
}

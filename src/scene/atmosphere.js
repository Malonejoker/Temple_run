import * as THREE from 'three';
import { COLORS, LIGHT_LEVEL } from '../theme.js';
import { random } from './textures.js';
import { neon } from './track.js';
import { loadKit, instance } from './kenney.js';
import { hazeMaterial } from './glow.js';

// Ambiance cyberpunk : voitures volantes (pack « Car Kit » de Kenney, sans les roues) qui circulent
// au-dessus de la rue dans les deux sens, et une pluie fine.

const CARS = ['taxi', 'sedan', 'van', 'police', 'hatchback-sports'];
const CAR_COUNT = 14;
const Z_NEAR = 25; // une voiture qui dépasse ce z repart au fond…
const Z_FAR = -260; // …et inversement
const RAIN_DROPS = 900;
const RAIN_BOX = { x: 22, y: 26, zNear: 12, zFar: -70 };
const HAZE_PERIOD = 35; // une nappe de brume tous les 35 m
const HAZE_SPAN = 280;

export function createAtmosphere() {
  const group = new THREE.Group();
  group.name = 'Ambiance';
  const rand = random(99);
  const cars = [];
  const carGroup = new THREE.Group(); // les voitures (pour les montrer dans le reflet de la chaussée)
  group.add(carGroup);

  const ready = loadKit('car-kit', CARS, { default: { glass: 'none', wall: 1.0, tint: 0xb0b4e0 } }).then((models) => {
    const head = neon(0xe8f4ff, 4);
    const tail = neon(COLORS.error, 4);
    const glows = [COLORS.neonCyan, COLORS.neonPink, 0xa78bfa].map((c) =>
      new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(0.9 * LIGHT_LEVEL), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    for (let i = 0; i < CAR_COUNT; i++) {
      const car = new THREE.Group();
      const body = instance(models[CARS[Math.floor(rand() * CARS.length)]], { skip: (name) => name.startsWith('wheel') });
      body.scale.setScalar(1.7);
      car.add(body);
      // Phares à l'avant (+z), feux rouges à l'arrière, halo coloré sous la caisse.
      for (const x of [-0.45, 0.45]) {
        const h = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.05), head);
        h.position.set(x, 0.55, 2.3);
        const t = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.1, 0.05), tail);
        t.position.set(x, 0.6, -2.3);
        car.add(h, t);
      }
      const under = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 3.6), glows[i % glows.length]);
      under.rotation.x = -Math.PI / 2;
      under.position.y = -0.05;
      car.add(under);

      // Voies de circulation : au-dessus de la rue (hautes) ou entre les tours (plus loin).
      const towardCamera = rand() < 0.5;
      const overStreet = rand() < 0.6;
      const x = overStreet ? (towardCamera ? -1 : 1) * (2 + rand() * 4) : (rand() < 0.5 ? -1 : 1) * (18 + rand() * 10);
      car.position.set(x, 9 + rand() * 16, Z_NEAR - rand() * (Z_NEAR - Z_FAR));
      car.rotation.y = towardCamera ? 0 : Math.PI;
      carGroup.add(car);
      cars.push({ car, speed: (towardCamera ? 1 : -1) * (14 + rand() * 16), phase: rand() * 10, y: car.position.y });
    }
  });

  // Nappes de brume colorée en travers de la rue : elles donnent de la profondeur (l'air humide
  // s'éclaire de rose et de violet au loin) et s'effacent quand la caméra s'en approche.
  const hazes = [];
  const hazeMats = [hazeMaterial(COLORS.neonPink, 0.045), hazeMaterial(0x7c5cff, 0.05)];
  for (let z = 0; z > -HAZE_SPAN; z -= HAZE_PERIOD) {
    const haze = new THREE.Mesh(new THREE.PlaneGeometry(46, 34), hazeMats[hazes.length % 2]);
    haze.position.set((rand() - 0.5) * 6, 17, z);
    haze.renderOrder = 2;
    group.add(haze);
    hazes.push(haze);
  }

  // Pluie : des traits fins qui tombent en biais, dans une boîte autour de la caméra.
  const positions = new Float32Array(RAIN_DROPS * 6);
  const drops = [];
  for (let i = 0; i < RAIN_DROPS; i++) {
    drops.push({
      x: (rand() * 2 - 1) * RAIN_BOX.x,
      y: rand() * RAIN_BOX.y,
      z: RAIN_BOX.zNear - rand() * (RAIN_BOX.zNear - RAIN_BOX.zFar),
      v: 18 + rand() * 8,
    });
  }
  const rainGeometry = new THREE.BufferGeometry();
  rainGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const rain = new THREE.LineSegments(
    rainGeometry,
    new THREE.LineBasicMaterial({ color: 0x9fb4ff, transparent: true, opacity: 0.22, depthWrite: false }),
  );
  rain.frustumCulled = false;
  group.add(rain);

  let time = 0;
  function update(delta, distance) {
    time += delta;
    for (const m of hazeMats) m.uniforms.time.value = time;
    for (const h of hazes) {
      h.position.z += distance;
      if (h.position.z > 10) h.position.z -= HAZE_SPAN;
    }
    for (const c of cars) {
      c.car.position.z += distance + c.speed * delta;
      c.car.position.y = c.y + Math.sin(time * 0.8 + c.phase) * 0.4;
      if (c.car.position.z > Z_NEAR) c.car.position.z -= Z_NEAR - Z_FAR;
      if (c.car.position.z < Z_FAR) c.car.position.z += Z_NEAR - Z_FAR;
    }
    for (let i = 0; i < RAIN_DROPS; i++) {
      const d = drops[i];
      d.y -= d.v * delta;
      d.z += distance;
      if (d.y < 0) d.y += RAIN_BOX.y;
      if (d.z > RAIN_BOX.zNear) d.z -= RAIN_BOX.zNear - RAIN_BOX.zFar;
      const k = i * 6;
      positions[k] = d.x;
      positions[k + 1] = d.y;
      positions[k + 2] = d.z;
      positions[k + 3] = d.x + 0.05;
      positions[k + 4] = d.y + 0.7;
      positions[k + 5] = d.z - 0.15;
    }
    rainGeometry.attributes.position.needsUpdate = true;
  }
  update(0, 0);

  return { group, update, ready, cars: carGroup };
}

import * as THREE from 'three';
import { createWorld } from './scene/world.js';
import { loadHero } from './scene/hero.js';

const RUN_SPEED = 12; // vitesse de défilement de la piste en course, en m/s
const WALK_SPEED = 3;

const container = document.getElementById('app');
const status = document.getElementById('status');
const world = createWorld(container);
const clock = new THREE.Clock();

let hero = null;
let speed = RUN_SPEED;

try {
  hero = await loadHero();
  world.scene.add(hero.object);
  hero.play('Running');
  status.textContent = 'Espace : marcher / courir';
} catch (error) {
  console.error(error);
  status.textContent = 'Impossible de charger le personnage (voir la console).';
}

// Petit test des deux animations du robot, en attendant les vraies commandes (sprint 1).
window.addEventListener('keydown', (event) => {
  if (event.code !== 'Space' || !hero) return;
  event.preventDefault();
  const running = speed === RUN_SPEED;
  speed = running ? WALK_SPEED : RUN_SPEED;
  hero.play(running ? 'Walking' : 'Running');
});

world.renderer.setAnimationLoop(() => {
  const delta = Math.min(clock.getDelta(), 0.1);
  hero?.update(delta);
  world.update(delta, speed);
  world.renderer.render(world.scene, world.camera);
});

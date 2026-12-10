import * as THREE from 'three';
import { createWorld, LANES } from './scene/world.js';
import { loadHero } from './scene/hero.js';
import { createLaneController } from './game/lanes.js';
import { createMoveController } from './game/moves.js';
import { listenControls } from './game/input.js';

const RUN_SPEED = 12; // vitesse de défilement de la piste en course, en m/s
const WALK_SPEED = 3;
const CAMERA_FOLLOW = 0.4; // la caméra suit 40 % du déplacement latéral du héros

const container = document.getElementById('app');
const status = document.getElementById('status');
const world = createWorld(container);
const timer = new THREE.Timer();
timer.connect(document); // pas de saut de temps quand on revient sur l'onglet

// Le « joueur » est un groupe qui porte le héros : on le déplace et on l'incline sans toucher
// au modèle lui-même (hero.js reste libre pour les animations et les skins).
const player = new THREE.Group();
player.name = 'Joueur';
player.rotation.order = 'YXZ'; // d'abord l'inclinaison, puis l'orientation
world.scene.add(player);

const lanes = createLaneController(LANES);
const moves = createMoveController();
let hero = null;
let speed = RUN_SPEED;

try {
  hero = await loadHero();
  player.add(hero.object);
  hero.play('Running');
  status.textContent = '← → ou Q D : changer de voie · ↑ ou Z : sauter · ↓ ou S : roulade · Espace : marcher / courir';
} catch (error) {
  console.error(error);
  status.textContent = 'Impossible de charger le personnage (voir la console).';
}

listenControls(
  {
    onMove(direction) {
      // Pas de côté animé seulement en pleine course (pendant un saut ou une roulade, on glisse).
      if (lanes.move(direction) && !moves.current) hero?.playOnce(direction < 0 ? 'Gauche' : 'Droite');
    },
    onJump() {
      if (moves.jump()) hero?.playOnce('Saut');
    },
    onRoll() {
      if (moves.roll()) hero?.playOnce('Roulade');
    },
  },
  world.renderer.domElement,
);

// Espace : passer de la course à la marche et inversement.
window.addEventListener('keydown', (event) => {
  if (event.code !== 'Space' || event.repeat || !hero) return;
  event.preventDefault();
  const running = speed === RUN_SPEED;
  speed = running ? WALK_SPEED : RUN_SPEED;
  hero.play(running ? 'Walking' : 'Running');
});

const { camera } = world;
const cameraBase = camera.position.clone();

world.renderer.setAnimationLoop((time) => {
  timer.update(time);
  const delta = Math.min(timer.getDelta(), 0.1);

  lanes.update(delta);
  moves.update(delta);
  player.position.x = lanes.x;
  player.position.y = moves.height;
  player.rotation.z = lanes.lean;
  player.rotation.y = lanes.yaw;

  camera.position.x = cameraBase.x + lanes.x * CAMERA_FOLLOW;
  camera.lookAt(lanes.x * CAMERA_FOLLOW * 0.5, 1.2, -6);

  hero?.update(delta);
  world.update(delta, speed);
  world.render();
});

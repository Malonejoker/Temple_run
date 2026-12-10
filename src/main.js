import * as THREE from 'three';
import { createWorld, LANES } from './scene/world.js';
import { loadHero } from './scene/hero.js';
import { createLaneController } from './game/lanes.js';
import { createMoveController, JUMP_TIME, ROLL_TIME } from './game/moves.js';
import { listenControls } from './game/input.js';

const RUN_SPEED = 12; // vitesse de défilement de la piste, en m/s
const CAMERA_FOLLOW = 0.4; // la caméra suit 40 % du déplacement latéral du héros
const SIDESTEP_TIME = 0.45; // durée de l'animation de pas de côté (Gauche / Droite)

const container = document.getElementById('app');
const status = document.getElementById('status');
const world = createWorld(container);
const timer = new THREE.Timer();
timer.connect(document); // pas de saut de temps quand on revient sur l'onglet

// Le « joueur » est un groupe qui porte le héros : on le déplace, le fait sauter et l'incline
// sans toucher au modèle lui-même (hero.js reste libre pour les animations et les skins).
const player = new THREE.Group();
player.name = 'Joueur';
player.rotation.order = 'YXZ'; // d'abord l'inclinaison, puis l'orientation
world.scene.add(player);

const lanes = createLaneController(LANES);
const moves = createMoveController();
let hero = null;

try {
  hero = await loadHero();
  player.add(hero.object);
  hero.play('Running');
  status.textContent = '← → : changer de voie · ↑ ou Espace : sauter · ↓ : roulade (ou Q D Z S, ou glisser)';
} catch (error) {
  console.error(error);
  status.textContent = 'Impossible de charger le personnage (voir la console).';
}

listenControls(
  {
    onMove(direction) {
      // Le pas de côté ne s'anime qu'en pleine course : en l'air ou en roulade, on glisse simplement.
      if (lanes.move(direction) && moves.state === 'run') {
        hero?.playOnce(direction < 0 ? 'Gauche' : 'Droite', SIDESTEP_TIME);
      }
    },
    onJump() {
      if (moves.jump()) hero?.playOnce('Saut', JUMP_TIME);
    },
    onRoll() {
      if (moves.roll()) hero?.playOnce('Roulade', ROLL_TIME);
    },
  },
  world.renderer.domElement,
);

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
  world.update(delta, RUN_SPEED);
  world.render();
});

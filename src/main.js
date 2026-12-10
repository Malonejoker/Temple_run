import * as THREE from 'three';
import { createWorld, LANES } from './scene/world.js';
import { loadHero, HEROES } from './scene/hero.js';
import { createGates } from './scene/gates.js';
import { createLaneController } from './game/lanes.js';
import { createMoveController } from './game/moves.js';
import { listenControls } from './game/input.js';
import { createQuizRun, speedFor, LIVES, READ_TIMES } from './game/quiz.js';
import { createProfile } from './game/profile.js';
import { createSound } from './audio/sound.js';
import { createHud } from './ui/hud.js';
import { createMenu } from './ui/menu.js';
import { FONTS } from './theme.js';

const WALK_SPEED = 3; // menu et fin de partie : le héros marche, la ville défile doucement
const PLAY_HINT = '← → : choisir la voie de la bonne réponse · Échap : pause';

// Tutoriel (première partie, ou « Comment jouer ? » dans le menu) : 3 questions faciles, plus lentes,
// sans vie perdue ni point gagné. `lane` place la bonne réponse : il faut aller à droite, à gauche,
// puis revenir au milieu.
const TUTORIAL = [
  { question: 'Entraînement : combien font 2 + 3 ?', answers: ['5', '6', '23'], lane: 2 },
  { question: 'À quoi sert une boucle ?', answers: ['Répéter', 'Décider', 'Stocker'], lane: 0, explanation: 'Une boucle répète des instructions.' },
  { question: 'VRAI et FAUX sont des valeurs de type…', answers: ['booléen', 'entier', 'chaîne'], lane: 1 },
];
const TUTORIAL_READ_TIME = 12;
const TUTORIAL_SPEED = 9;
const TUTORIAL_INTRO = 'Une question va s’afficher en haut. Ses 3 réponses arrivent sur un portique, une par voie : cours dans la voie de la bonne réponse.';

// Cadrages de la caméra : derrière le héros en jeu ; de face et de près dans la boutique, le héros
// centré dans l'espace libre à droite du panneau (calculé à chaque image, voir shopView()).
const VIEWS = {
  game: { position: new THREE.Vector3(0, 4.2, 7.5), target: new THREE.Vector3(0, 1.2, -6) },
  shop: { position: new THREE.Vector3(), target: new THREE.Vector3() },
};
const SHOP_DISTANCE = 2.6; // distance caméra-héros dans la boutique : le héros (1,8 m) remplit ~70 % de la hauteur
const SHOP_HEIGHT = 0.92; // hauteur visée : le milieu du héros

const container = document.getElementById('app');
const status = document.getElementById('status');
const world = createWorld(container);
const timer = new THREE.Timer();
timer.connect(document); // pas de saut de temps quand on revient sur l'onglet

// Le « joueur » est un groupe qui porte le héros : on le déplace et l'incline sans toucher
// au modèle lui-même (hero.js reste libre pour les animations et les skins).
const player = new THREE.Group();
player.name = 'Joueur';
player.rotation.order = 'YXZ'; // d'abord l'inclinaison, puis l'orientation
world.scene.add(player);

const gates = createGates();
world.scene.add(gates.group);

const profile = createProfile(globalThis.localStorage ?? null);
const sound = createSound();
sound.setMusic(profile.music);
sound.setSfx(profile.sfx);

const lanes = createLaneController(LANES);
const moves = createMoveController();
let state = 'loading'; // 'loading' | 'menu' | 'shop' | 'play' | 'pause' | 'over'
let questions = [];
let run = null;
let earned = 0; // points gagnés pendant la partie en cours
let tutorial = false; // la partie en cours est le tutoriel
// Boutique : le héros tourne doucement tout seul ; on peut aussi le faire pivoter en le faisant
// glisser (souris ou doigt), avec un peu d'élan quand on lâche.
const SPIN_AUTO = 0.35; // rotation automatique, en radians par seconde
const SPIN_DRAG = 0.012; // radians par pixel glissé
const showcase = { yaw: 0, velocity: 0, dragging: false, lastX: 0, lastTime: 0, touched: false };

// ---------- Héros et skins ----------

const heroes = new Map(); // skin → promesse du héros chargé (chaque skin n'est chargé qu'une fois)
let hero = null;
let heroSkin = null;
let heroRequest = 0;

function getHero(skin) {
  if (!heroes.has(skin)) {
    const loading = loadHero(skin).then((loaded) => {
      world.reflect(loaded.object); // le héros se voit dans les flaques
      return loaded;
    });
    loading.catch(() => heroes.delete(skin)); // on pourra réessayer
    heroes.set(skin, loading);
  }
  return heroes.get(skin);
}

/** Animation en boucle qui va avec l'état du jeu. */
const loopFor = () => (state === 'play' ? 'Running' : 'Walking');

/** Met le skin `skin` sur le joueur (chargé à la demande). */
async function wear(skin) {
  const request = ++heroRequest;
  if (skin === heroSkin) return;
  if (hero && !heroes.has(skin)) status.textContent = 'Chargement du skin…';
  let next;
  try {
    next = await getHero(skin);
  } catch (error) {
    console.error(error);
    if (request === heroRequest && state !== 'loading') {
      status.hidden = false;
      status.textContent = 'Impossible de charger ce skin (voir la console).';
    }
    return;
  }
  if (request !== heroRequest) return; // le joueur a demandé un autre skin entre-temps
  if (hero) player.remove(hero.object);
  hero = next;
  heroSkin = skin;
  player.add(hero.object);
  hero.play(loopFor());
  updateStatus();
}

// ---------- Interface ----------

const hud = createHud(document.getElementById('hud'), {
  onRestart: startRun,
  onMenu: () => goMenu(),
});
hud.setVisible(false);

const menu = createMenu(document.getElementById('menu'), profile, {
  onPlay: () => (profile.tutorialDone ? startRun() : startRun({ tutorial: true })),
  onTutorial: () => startRun({ tutorial: true }),
  onShop: () => setState('shop'),
  onBack: () => goMenu(),
  onResume: () => setState('play'),
  onQuit: () => goMenu(),
  onPreview: (skin) => wear(skin),
  onBuy(skin) {
    const result = profile.buy(skin);
    sound.play(result === 'ok' ? 'buy' : 'denied');
    if (result === 'ok') wear(skin);
    return result;
  },
  onEquip(skin) {
    profile.equip(skin);
    wear(skin);
  },
  onPace(pace) {
    profile.setPace(pace);
    if (run && !tutorial) run.readTime = READ_TIMES[pace]; // vaut dès la question suivante
  },
  onMusic(on) {
    profile.setMusic(on);
    sound.setMusic(on);
  },
  onSfx(on) {
    profile.setSfx(on);
    sound.setSfx(on);
  },
  onClick: () => sound.play('click'),
});

function updateStatus() {
  if (state === 'loading') return;
  status.hidden = state !== 'play';
  status.textContent = PLAY_HINT;
}

function setState(next) {
  state = next;
  menu.show({ menu: 'home', shop: 'shop', pause: 'pause' }[next] ?? null);
  hud.setVisible(next === 'play' || next === 'pause' || next === 'over');
  hero?.play(loopFor());
  // Les autres skins (~11 Mo chacun) ne se chargent qu'à la première visite de la boutique.
  if (next === 'shop') for (const skin of Object.keys(HEROES)) getHero(skin).catch(() => {});
  if (next === 'shop') Object.assign(showcase, { yaw: 0, velocity: 0, dragging: false, touched: false });
  world.renderer.domElement.classList.toggle('is-showcase', next === 'shop');
  updateStatus();
}

function goMenu() {
  run = null;
  gates.clear();
  hud.reset();
  setState('menu');
  wear(profile.skin); // en sortant de la boutique : on remet le skin équipé, pas celui essayé
}

function startRun({ tutorial: isTutorial = false } = {}) {
  if (!questions.length) return;
  tutorial = isTutorial;
  run = tutorial
    ? createQuizRun(TUTORIAL, {
        ordered: true,
        lives: Infinity,
        limit: TUTORIAL.length,
        readTime: TUTORIAL_READ_TIME,
        startDelay: 5, // le temps de lire la consigne d'introduction
      })
    : createQuizRun(questions, { readTime: READ_TIMES[profile.pace] });
  earned = 0;
  hud.setTutorial(tutorial);
  gates.clear();
  moves.reset();
  hud.reset();
  if (!tutorial) hud.setLives(run.lives, LIVES);
  hud.setScore(0, 0);
  setState('play');
  wear(profile.skin);
}

function currentSpeed() {
  if (state === 'play') return tutorial ? TUTORIAL_SPEED : speedFor(run?.correct ?? 0);
  if (state === 'menu' || state === 'over' || state === 'loading') return WALK_SPEED;
  return 0; // boutique et pause : la ville s'arrête
}

function onQuizEvent(event, scoreBefore) {
  if (event.type === 'question') {
    world.reflect(gates.spawn(event.gate).object);
    hud.showQuestion(event.gate);
    sound.play('question');
    return;
  }
  const points = tutorial ? 0 : run.score - scoreBefore;
  gates.reveal(event.gate, event.lane);
  hud.showAnswer(event, points);
  sound.play(event.ok ? 'right' : 'wrong');
  if (tutorial) {
    if (event.done) {
      profile.finishTutorial();
      setState('over');
      hud.showTutorialDone(() => startRun());
    }
    return;
  }
  hud.setLives(run.lives, LIVES);
  hud.setScore(run.score, run.streak);
  if (event.ok) {
    profile.addPoints(points); // gardés pour la boutique, même si la partie est abandonnée
    earned += points;
  }
  if (event.over) {
    sound.play('over');
    setState('over');
    hud.showGameOver(run, { earned, total: profile.points });
  }
}

// ---------- Commandes ----------

listenControls(
  {
    // Changement de voie : le héros continue de courir, il se penche et se tourne dans le virage.
    onMove(direction) {
      if (state !== 'play') return;
      if (lanes.move(direction)) sound.play('lane');
    },
    onJump() {}, // saut mis de côté pour l'instant (la logique est prête dans moves.js)
  },
  world.renderer.domElement,
);

window.addEventListener('keydown', (event) => {
  if (event.code === 'Escape') {
    if (state === 'play') setState('pause');
    else if (state === 'pause') setState('play');
    else if (state === 'shop') goMenu();
    else return;
    event.preventDefault();
  } else if (event.code === 'Enter' && state === 'over') {
    event.preventDefault();
    startRun();
  }
});

// Boutique : faire tourner le héros en glissant sur la scène.
const canvas = world.renderer.domElement;
canvas.addEventListener('pointerdown', (event) => {
  if (state !== 'shop') return;
  Object.assign(showcase, { dragging: true, touched: true, velocity: 0, lastX: event.clientX, lastTime: event.timeStamp });
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', (event) => {
  if (!showcase.dragging) return;
  const turn = (event.clientX - showcase.lastX) * SPIN_DRAG;
  const dt = Math.max((event.timeStamp - showcase.lastTime) / 1000, 1 / 120);
  showcase.yaw += turn;
  showcase.velocity = THREE.MathUtils.clamp(turn / dt, -12, 12);
  showcase.lastX = event.clientX;
  showcase.lastTime = event.timeStamp;
});
const stopDrag = (event) => {
  if (!showcase.dragging) return;
  showcase.dragging = false;
  if (event.timeStamp - showcase.lastTime > 80) showcase.velocity = 0; // doigt resté immobile : pas d'élan
};
canvas.addEventListener('pointerup', stopDrag);
canvas.addEventListener('pointercancel', stopDrag);

// Les navigateurs n'autorisent le son qu'après un geste du joueur.
for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => sound.unlock(), { capture: true });

// Si l'onglet passe en arrière-plan pendant une partie : pause automatique.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state === 'play') setState('pause');
});

// ---------- Chargement ----------

try {
  // Les panneaux des portiques sont dessinés avec la police Exo 2 : on attend qu'elle soit prête.
  const [, data] = await Promise.all([
    wear(profile.skin),
    fetch('/data/questions.json').then((r) => {
      if (!r.ok) throw new Error(`questions.json : ${r.status}`);
      return r.json();
    }),
    document.fonts.load(`700 40px ${FONTS.body}`),
  ]);
  if (!hero) throw new Error('Personnage non chargé.');
  questions = data.questions;
  setState('menu');
} catch (error) {
  console.error(error);
  status.hidden = false;
  status.textContent = 'Impossible de charger le jeu (voir la console).';
}

// ---------- Boucle ----------

/** Cadrage de la boutique : on décale la caméra pour que le héros tombe au milieu de l'espace libre. */
function shopView() {
  const { innerWidth: w } = window;
  const panel = document.querySelector('.menu-shop')?.getBoundingClientRect();
  // Écran large : panneau à gauche, héros au milieu de ce qui reste. Écran étroit : panneau en bas, héros centré.
  const centerX = panel && panel.right < w * 0.6 ? (panel.right + w) / 2 : w / 2;
  const ndc = (centerX / w) * 2 - 1;
  const camera = world.camera;
  const halfWidth = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * SHOP_DISTANCE * camera.aspect;
  const offset = ndc * halfWidth;
  VIEWS.shop.position.set(-offset, SHOP_HEIGHT + 0.25, SHOP_DISTANCE);
  VIEWS.shop.target.set(-offset, SHOP_HEIGHT, 0);
  return VIEWS.shop;
}

const cameraPosition = VIEWS.game.position.clone();
const cameraTarget = VIEWS.game.target.clone();

world.renderer.setAnimationLoop((time) => {
  timer.update(time);
  const delta = Math.min(timer.getDelta(), 0.1);
  const speed = currentSpeed();
  const paused = state === 'pause';

  if (!paused) {
    lanes.update(delta);
    moves.update(delta);
  }
  player.position.x = lanes.x;
  player.position.y = moves.height;
  player.rotation.z = lanes.lean;
  if (state === 'shop') {
    // Boutique : le héros se tourne vers la caméra. Il pivote tout seul tant qu'on n'y a pas touché,
    // sinon il garde l'élan du dernier glissement, qui s'amortit.
    if (!showcase.dragging) {
      if (showcase.touched) {
        showcase.yaw += showcase.velocity * delta;
        showcase.velocity *= Math.exp(-3 * delta);
      } else {
        showcase.yaw += SPIN_AUTO * delta;
      }
    }
    player.position.x = 0;
    player.rotation.z = 0;
    player.rotation.y = Math.PI + showcase.yaw;
  } else {
    player.rotation.y = lanes.yaw;
  }

  // La caméra glisse vers le cadrage de l'état en cours.
  const view = state === 'shop' ? shopView() : VIEWS.game;
  const follow = 1 - Math.exp(-5 * delta);
  cameraPosition.lerp(view.position, follow);
  cameraTarget.lerp(view.target, follow);
  world.camera.position.copy(cameraPosition);
  world.camera.lookAt(cameraTarget);

  // Tutoriel : flèche vers la voie de la bonne réponse tant que le portique arrive.
  if (tutorial && state === 'play') {
    if (run.gate) hud.setCoach(Math.sign(run.gate.correct - lanes.lane));
    else hud.setCoach(null, run.answered === 0 ? TUTORIAL_INTRO : '');
  }

  if (run && state === 'play') {
    const scoreBefore = run.score;
    const event = run.update(delta, speed, lanes.lane);
    if (event) onQuizEvent(event, scoreBefore);
  }

  if (!paused) hero?.update(delta);
  gates.update(speed * delta);
  world.update(paused ? 0 : delta, speed);
  world.render();
});

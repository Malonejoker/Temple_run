import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { MOVE_DURATIONS } from '../game/moves.js';

// Le robot de Clément (rig Mixamo) est exporté en centimètres : 190 unités de haut.
const HERO_URL = '/assets/hero/robot.fbx';
const HERO_HEIGHT = 1.8; // en mètres
const FADE = 0.25; // fondu entre deux animations en boucle (marche ↔ course), en secondes
const FADE_ONCE = 0.08; // fondu court vers une action : le héros réagit tout de suite
const FPS = 30; // cadence des animations du FBX

// Actions jouées une seule fois. Les animations du FBX durent ~2 s et partent d'une pose debout :
// on n'en garde que le cœur (images `from` à `to` du FBX, comptées à partir de 0)
// et on l'accélère pour qu'elle dure `duration` secondes en jeu.
const ONE_SHOTS = {
  Saut: { from: 16, to: 46, duration: MOVE_DURATIONS.jump }, // fin de l'accroupi → réception
  Roulade: { from: 0, to: 52, duration: MOVE_DURATIONS.roll },
  Gauche: { from: 0, to: 22, duration: 0.25 }, // le pas de côté seulement (≈ temps d'un changement de voie)
  Droite: { from: 0, to: 22, duration: 0.25 },
};

/**
 * Supprime le déplacement du bassin au sol (root motion) : la roulade avance de 4,4 m et les pas
 * de côté décalent de 0,6 m dans le FBX. C'est le jeu qui place le héros ; l'animation ne garde
 * que le mouvement vertical (saut, roulade près du sol).
 */
function removeRootMotion(clip) {
  const track = clip.tracks.find((t) => /Hips\.position$/.test(t.name));
  if (!track) return;
  const v = track.values;
  // L'axe vertical est celui où le bassin est le plus haut au départ (~95 cm).
  const up = [0, 1, 2].reduce((best, axis) => (Math.abs(v[axis]) > Math.abs(v[best]) ? axis : best), 0);
  for (let i = 0; i < v.length; i += 3) {
    for (let axis = 0; axis < 3; axis++) if (axis !== up) v[i + axis] = v[axis];
  }
}

/**
 * Charge le héros et ses animations.
 * En boucle : "Running", "Walking". Une seule fois : "Saut", "Roulade", "Gauche", "Droite".
 * Renvoie { object, play(name), playOnce(name), update(delta) }.
 */
export async function loadHero() {
  const object = await new FBXLoader().loadAsync(HERO_URL);

  const size = new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3());
  object.scale.setScalar(HERO_HEIGHT / size.y);
  object.rotation.y = Math.PI; // le héros court vers le fond de l'écran
  object.traverse((child) => {
    if (child.isMesh) child.castShadow = true;
  });

  const mixer = new THREE.AnimationMixer(object);
  const actions = {};
  for (const clip of object.animations) {
    const shot = ONE_SHOTS[clip.name];
    if (!shot) {
      actions[clip.name] = mixer.clipAction(clip);
      continue;
    }
    removeRootMotion(clip);
    const part = THREE.AnimationUtils.subclip(clip, clip.name, shot.from, shot.to, FPS);
    const action = mixer.clipAction(part);
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.timeScale = part.duration / shot.duration;
    actions[clip.name] = action;
  }

  let current = null;
  let loop = null; // animation en boucle à reprendre après une action

  function fadeTo(next, fade) {
    if (!next || next === current) return;
    next.reset().play();
    if (current) current.crossFadeTo(next, fade, false);
    current = next;
  }

  /** Joue une animation en boucle ("Running", "Walking"). */
  function play(name) {
    loop = actions[name] ?? loop;
    fadeTo(actions[name], FADE);
  }

  /** Joue une action une fois ("Saut", "Roulade", "Gauche", "Droite"), puis reprend la boucle. */
  function playOnce(name) {
    const action = actions[name];
    if (!action) return;
    if (action === current) action.reset(); // même action relancée : on repart du début
    fadeTo(action, FADE_ONCE);
  }

  mixer.addEventListener('finished', (event) => {
    if (event.action === current && loop) fadeTo(loop, FADE_ONCE * 2);
  });

  return {
    object,
    animations: Object.keys(actions),
    play,
    playOnce,
    update: (delta) => mixer.update(delta),
  };
}

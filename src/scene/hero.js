import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';

// Le robot de Clément (rig Mixamo) est exporté en centimètres : 190 unités de haut.
const HERO_URL = '/assets/hero/robot.fbx';
const HERO_HEIGHT = 1.8; // en mètres
const FADE = 0.25; // durée du fondu entre deux animations, en secondes
const FADE_ONCE = 0.1; // fondu plus court pour les mouvements brefs (saut, roulade, pas de côté)

// Ces animations ont été exportées sans « In Place » : le bassin avance ou se décale tout seul
// (jusqu'à 4,4 m pour la roulade). C'est le jeu qui déplace le héros, donc on retire ce
// déplacement horizontal et on ne garde que la hauteur (le saut monte, la roulade descend).
const REMOVE_ROOT_MOTION = ['Saut', 'Roulade', 'Gauche', 'Droite'];

function removeRootMotion(clip) {
  const track = clip.tracks.find((t) => t.name.endsWith('Hips.position'));
  if (!track) return;
  // Dans ce rig (exporté de Blender), x = côté, y = avant/arrière, z = hauteur.
  for (let i = 0; i < track.values.length; i += 3) {
    track.values[i] = 0;
    track.values[i + 1] = 0;
  }
}

/**
 * Charge le héros et ses animations (Running, Walking, Saut, Roulade, Gauche, Droite dans le FBX).
 * Renvoie { object, play(name), playOnce(name, duration), update(delta) }.
 */
export async function loadHero() {
  const object = await new FBXLoader().loadAsync(HERO_URL);

  const size = new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3());
  object.scale.setScalar(HERO_HEIGHT / size.y);
  object.rotation.y = Math.PI; // le héros court vers le fond de l'écran
  object.traverse((child) => {
    if (child.isMesh) child.castShadow = true;
  });

  for (const clip of object.animations) {
    if (REMOVE_ROOT_MOTION.includes(clip.name)) removeRootMotion(clip);
  }

  const mixer = new THREE.AnimationMixer(object);
  const actions = Object.fromEntries(
    object.animations.map((clip) => [clip.name, mixer.clipAction(clip)]),
  );
  let current = null;
  let loopName = null; // animation en boucle à reprendre après un mouvement bref

  function fadeTo(next, fade) {
    next.reset().play();
    if (current && current !== next) current.crossFadeTo(next, fade, false);
    current = next;
  }

  /** Animation en boucle (course, marche). */
  function play(name) {
    const next = actions[name];
    if (!next) return;
    loopName = name;
    if (next === current) return;
    next.setLoop(THREE.LoopRepeat, Infinity);
    next.timeScale = 1;
    fadeTo(next, FADE);
  }

  /** Mouvement joué une fois, accéléré pour durer `duration` secondes, puis retour à la boucle. */
  function playOnce(name, duration) {
    const next = actions[name];
    if (!next) return;
    next.setLoop(THREE.LoopOnce, 1);
    next.clampWhenFinished = true;
    next.timeScale = duration ? next.getClip().duration / duration : 1;
    fadeTo(next, FADE_ONCE);
  }

  mixer.addEventListener('finished', (event) => {
    if (event.action === current && loopName) {
      const loop = actions[loopName];
      loop.setLoop(THREE.LoopRepeat, Infinity);
      loop.timeScale = 1;
      fadeTo(loop, FADE);
    }
  });

  return {
    object,
    animations: Object.keys(actions),
    play,
    playOnce,
    update: (delta) => mixer.update(delta),
  };
}

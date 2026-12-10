import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';

// Le robot de Clément (rig Mixamo) est exporté en centimètres : 190 unités de haut.
const HERO_URL = '/assets/hero/robot.fbx';
const HERO_HEIGHT = 1.8; // en mètres
const FADE = 0.25; // durée du fondu entre deux animations, en secondes

/**
 * Charge le héros et ses animations (Running, Walking, Saut, Roulade, Gauche, Droite dans le FBX).
 * Renvoie { object, play(name), update(delta) }.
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
  const actions = Object.fromEntries(
    object.animations.map((clip) => [clip.name, mixer.clipAction(clip)]),
  );
  let current = null;

  function play(name) {
    const next = actions[name];
    if (!next || next === current) return;
    next.reset().play();
    if (current) current.crossFadeTo(next, FADE, false);
    current = next;
  }

  return {
    object,
    animations: Object.keys(actions),
    play,
    update: (delta) => mixer.update(delta),
  };
}

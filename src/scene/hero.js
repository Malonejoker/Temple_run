import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';

// Personnages de Clément (rig Mixamo, mêmes animations) : robot blanc et Nova Scout (skin sombre
// aux touches cyan, retenu par défaut car il colle à la charte « Circuit néon »).
export const HEROES = {
  nova: '/assets/hero/nova.fbx',
  robot: '/assets/hero/robot.fbx',
};
export const DEFAULT_HERO = 'nova';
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
 * @param {keyof HEROES} name personnage à charger (nova par défaut)
 * Renvoie { object, play(name), playOnce(name, duration), update(delta) }.
 */
export async function loadHero(name = DEFAULT_HERO) {
  const object = await new FBXLoader().loadAsync(HEROES[name] ?? HEROES[DEFAULT_HERO]);

  const size = new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3());
  object.scale.setScalar(HERO_HEIGHT / size.y);
  object.rotation.y = Math.PI; // le héros court vers le fond de l'écran
  object.traverse((child) => {
    if (!child.isMesh) return;
    child.castShadow = true;
    // Le FBX arrive avec un matériau « Phong » au reflet blanc très fort : le skin sombre de Nova
    // paraissait gris clair. On passe à un matériau PBR qui garde la texture et la carte de relief,
    // et prend les reflets néon de la ville.
    const old = child.material;
    if (old?.isMeshPhongMaterial) {
      child.material = new THREE.MeshStandardMaterial({
        name: old.name,
        map: old.map,
        normalMap: old.normalMap,
        roughness: 0.5,
        metalness: 0.35,
      });
      old.dispose();
    }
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

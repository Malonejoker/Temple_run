import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// Personnages (Meshy, rig Mixamo, animations Running et Walking au moins) : robot blanc (skin de
// départ), Nova Scout (rare), Neon Sentinel (épique, violet), Halo Sentinel (légendaire, or).
// Les skins s'achètent dans la boutique ; noms, raretés et prix sont dans game/profile.js.
// Le jeu charge des GLB légers (~3 Mo) convertis depuis les FBX d'origine (~11 Mo, rangés dans
// assets-src/hero/) avec tools/fbx-vers-glb.html : textures en WebP 2048 px, matériau PBR du jeu.
export const HEROES = {
  robot: '/assets/hero/robot.glb',
  nova: '/assets/hero/nova.glb',
  neon: '/assets/hero/neon.glb',
  halo: '/assets/hero/halo.glb',
};
export const DEFAULT_HERO = 'robot';
const HERO_HEIGHT = 1.8; // en mètres

// Les liserés colorés des armures (violet, or, cyan) brillent comme des néons. Le robot blanc,
// sans couleur vive, ne change pas.
// strength : intensité ; saturation : à partir de quelle saturation une couleur brille (début, plein).
// Halo : son blanc tire sur le crème doré, donc seuls les liserés d'or bien saturés brillent,
// sinon des taches du blanc s'allument et l'armure paraît abîmée.
const GLOW = {
  nova: { strength: 1.2, saturation: [0.18, 0.4] },
  neon: { strength: 2.2, saturation: [0.18, 0.4] },
  halo: { strength: 4.0, saturation: [0.4, 0.6] },
};

/**
 * Fait briller les zones vives et saturées de la texture (liserés, gravures, auréole) :
 * la couleur de la texture y est ajoutée en émission. Les zones blanches, grises ou noires restent mates.
 */
function glowColoredParts(material, glow) {
  const strength = glow?.strength ?? 0;
  const [from, to] = glow?.saturation ?? [0.18, 0.4];
  if (!strength || !material.map) return;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.glowStrength = { value: strength };
    shader.uniforms.glowSaturation = { value: new THREE.Vector2(from, to) };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float glowStrength;\nuniform vec2 glowSaturation;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          vec3 c = diffuseColor.rgb;
          float hi = max(c.r, max(c.g, c.b));
          float saturation = hi - min(c.r, min(c.g, c.b));
          float mask = smoothstep(glowSaturation.x, glowSaturation.y, saturation) * smoothstep(0.25, 0.55, hi);
          totalEmissiveRadiance += c * mask * glowStrength;
        }`,
      );
  };
  material.customProgramCacheKey = () => 'hero-glow';
}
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
 * Charge le héros et ses animations (Running et Walking ; Saut, Roulade, Gauche, Droite pour certains).
 * @param {keyof HEROES} name personnage à charger (robot par défaut)
 * Renvoie { object, play(name), playOnce(name, duration), update(delta) }.
 */
export async function loadHero(name = DEFAULT_HERO) {
  const gltf = await new GLTFLoader().loadAsync(HEROES[name] ?? HEROES[DEFAULT_HERO]);
  const object = gltf.scene;
  object.animations = gltf.animations;

  const size = new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3());
  object.scale.setScalar(HERO_HEIGHT / size.y);
  object.rotation.y = Math.PI; // le héros court vers le fond de l'écran
  object.traverse((child) => {
    if (!child.isMesh) return;
    child.castShadow = true;
    // Matériau PBR (réglé à la conversion : rugosité 0,5, métal 0,35) : il prend les reflets néon
    // de la ville. Les liserés colorés brillent en plus.
    glowColoredParts(child.material, GLOW[name]);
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

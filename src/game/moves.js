// Saut et roulade du joueur : logique pure, sans Three.js ni DOM (testable avec `npm test`).
//
// Une seule action à la fois : on ne peut pas sauter pendant une roulade, ni l'inverse.
// Le changement de voie reste possible pendant l'action (c'est lanes.js qui s'en occupe).

/** Durées par défaut, en secondes (hero.js règle les animations sur les mêmes valeurs). */
export const MOVE_DURATIONS = { jump: 0.75, roll: 1.1 };

/** Hauteur du saut : de combien le héros entier monte au sommet, en mètres (en plus de l'animation). */
export const JUMP_HEIGHT = 1.1;
// Phase en l'air dans l'animation de saut (fraction de sa durée) : avant, il s'accroupit ; après, il amortit.
const AIR_START = 0.2; // décollage : image 23 du FBX
const AIR_END = 0.75; // réception : image 39 du FBX
// Phase au ras du sol dans la roulade (tête sous ~1 m) : c'est là qu'il passe sous un obstacle.
const LOW_START = 0.19; // image 11 du FBX
const LOW_END = 0.73; // image 39 du FBX

/**
 * @param {{ jump?: number, roll?: number }} [durations] durée de chaque action, en secondes
 */
export function createMoveController(durations = {}) {
  const length = { ...MOVE_DURATIONS, ...durations };
  let current = null; // 'jump', 'roll' ou null
  let elapsed = 0;

  /** Lance une action. Renvoie false si une action est déjà en cours. */
  function start(name) {
    if (current) return false;
    current = name;
    elapsed = 0;
    return true;
  }

  /** Avance de `delta` secondes. Renvoie le nom de l'action qui vient de se terminer, sinon null. */
  function update(delta) {
    if (!current) return null;
    elapsed += delta;
    if (elapsed < length[current]) return null;
    const ended = current;
    current = null;
    elapsed = 0;
    return ended;
  }

  return {
    jump: () => start('jump'),
    roll: () => start('roll'),
    update,
    /** Action en cours : 'jump', 'roll' ou null. */
    get current() {
      return current;
    },
    /**
     * Hauteur du héros au-dessus de la piste, en mètres : arc de parabole pendant la phase en l'air
     * du saut, 0 le reste du temps. Servira aussi à savoir si le héros passe au-dessus d'un obstacle.
     */
    get height() {
      if (current !== 'jump') return 0;
      const u = (elapsed / length.jump - AIR_START) / (AIR_END - AIR_START);
      return u > 0 && u < 1 ? 4 * JUMP_HEIGHT * u * (1 - u) : 0;
    },
    /** Vrai quand le héros est au ras du sol pendant la roulade (il passe sous un obstacle). */
    get low() {
      if (current !== 'roll') return false;
      const p = elapsed / length.roll;
      return p >= LOW_START && p <= LOW_END;
    },
    /** Avancement de l'action en cours, de 0 à 1 (0 si aucune action). */
    get progress() {
      return current ? Math.min(1, elapsed / length[current]) : 0;
    },
  };
}

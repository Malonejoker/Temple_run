// Saut et roulade du joueur : logique pure, sans Three.js ni DOM (testable avec `npm test`).
//
// Une seule action à la fois : on ne peut pas sauter pendant une roulade, ni l'inverse.
// Le changement de voie reste possible pendant l'action (c'est lanes.js qui s'en occupe).

/** Durées par défaut, en secondes (hero.js les règle sur les mêmes valeurs). */
export const MOVE_DURATIONS = { jump: 0.6, roll: 0.7 };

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
    /** Avancement de l'action en cours, de 0 à 1 (0 si aucune action). */
    get progress() {
      return current ? Math.min(1, elapsed / length[current]) : 0;
    },
  };
}

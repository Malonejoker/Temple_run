// Saut : logique pure, sans Three.js ni DOM (testable avec `npm test`).
// Le saut est mis de côté pour l'instant (pas d'obstacle à sauter), mais la logique est prête.
// La roulade a été retirée : elle ne servait à rien dans le jeu.

export const JUMP_TIME = 0.85; // durée d'un saut, en secondes
export const JUMP_HEIGHT = 1.1; // hauteur du saut, en mètres

/** États : 'run' (course), 'jump' (saut). On ne saute que depuis la course. */
export function createMoveController() {
  let state = 'run';
  let t = 0; // temps écoulé dans le saut

  const jumpHeight = (time) => {
    const p = Math.min(time / JUMP_TIME, 1);
    return 4 * JUMP_HEIGHT * p * (1 - p); // parabole : 0 → JUMP_HEIGHT → 0
  };

  function jump() {
    if (state !== 'run') return false;
    state = 'jump';
    t = 0;
    return true;
  }

  /** Avance de `delta` secondes. Renvoie true au moment où le héros revient à la course. */
  function update(delta) {
    if (state === 'run') return false;
    t += delta;
    if (t >= JUMP_TIME) {
      state = 'run';
      t = 0;
      return true;
    }
    return false;
  }

  /** Remet le héros au sol, en course (nouvelle partie). */
  function reset() {
    state = 'run';
    t = 0;
  }

  return {
    jump,
    update,
    reset,
    get state() {
      return state;
    },
    /** Hauteur du héros au-dessus de la piste, en mètres. */
    get height() {
      return state === 'jump' ? jumpHeight(t) : 0;
    },
  };
}

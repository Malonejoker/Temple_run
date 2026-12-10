// Saut et roulade : logique pure, sans Three.js ni DOM (testable avec `npm test`).

export const JUMP_TIME = 0.85; // durée d'un saut, en secondes
export const JUMP_HEIGHT = 1.1; // hauteur du saut, en mètres
export const ROLL_TIME = 0.8; // durée d'une roulade
const DROP_TIME = 0.12; // une roulade lancée en l'air ramène le héros au sol en 0,12 s

/**
 * États : 'run' (course), 'jump' (saut), 'roll' (roulade).
 * On ne saute que depuis la course ; une roulade pendant un saut fait redescendre tout de suite
 * (comme dans la plupart des runners).
 */
export function createMoveController() {
  let state = 'run';
  let t = 0; // temps écoulé dans l'état courant
  let dropFrom = 0; // hauteur au moment d'une roulade lancée en l'air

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

  function roll() {
    if (state === 'roll') return false;
    dropFrom = state === 'jump' ? jumpHeight(t) : 0;
    state = 'roll';
    t = 0;
    return true;
  }

  /** Avance de `delta` secondes. Renvoie true au moment où le héros revient à la course. */
  function update(delta) {
    if (state === 'run') return false;
    t += delta;
    const duration = state === 'jump' ? JUMP_TIME : ROLL_TIME;
    if (t >= duration) {
      state = 'run';
      t = 0;
      return true;
    }
    return false;
  }

  return {
    jump,
    roll,
    update,
    get state() {
      return state;
    },
    /** Hauteur du héros au-dessus de la piste, en mètres. */
    get height() {
      if (state === 'jump') return jumpHeight(t);
      if (state === 'roll') return dropFrom * Math.max(0, 1 - t / DROP_TIME);
      return 0;
    },
  };
}

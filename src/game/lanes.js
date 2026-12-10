// Changement de voie du joueur : logique pure, sans Three.js ni DOM (testable avec `npm test`).
//
// Le contrôleur ne connaît que des nombres : la voie visée, la position x, l'inclinaison.
// main.js recopie ensuite ces valeurs sur le héros et la caméra.

const FOLLOW = 14; // vitesse à laquelle le héros rejoint sa voie (plus grand = plus vif)
const MAX_LEAN = 0.32; // inclinaison maximale dans un virage, en radians (~18°)
const MAX_YAW = 0.22; // le héros se tourne un peu vers sa nouvelle voie
const BUMP_TIME = 0.18; // durée de la secousse quand on bute contre le bord, en secondes
const BUMP_DISTANCE = 0.35; // amplitude de la secousse, en mètres

/**
 * @param {number[]} lanes positions x des voies, de gauche à droite (ex. [-2.2, 0, 2.2])
 * @param {number} [start] index de la voie de départ (par défaut celle du milieu)
 */
export function createLaneController(lanes, start = Math.floor(lanes.length / 2)) {
  let lane = start;
  let x = lanes[lane];
  let lean = 0;
  let yaw = 0;
  let bump = 0; // temps restant de la secousse
  let bumpDir = 0;

  /** Demande à changer de voie : -1 = à gauche, +1 = à droite. Renvoie false si on est déjà au bord. */
  function move(direction) {
    const next = lane + direction;
    if (next < 0 || next >= lanes.length) {
      bump = BUMP_TIME;
      bumpDir = direction;
      return false;
    }
    lane = next;
    return true;
  }

  /** Avance la simulation de `delta` secondes. */
  function update(delta) {
    const previous = x;
    x += (lanes[lane] - x) * (1 - Math.exp(-FOLLOW * delta));
    if (Math.abs(lanes[lane] - x) < 1e-3) x = lanes[lane];
    const velocity = delta > 0 ? (x - previous) / delta : 0;

    // Le héros se penche et se tourne du côté où il va, proportionnellement à sa vitesse.
    const clamp = (v, m) => Math.max(-m, Math.min(m, v));
    const smooth = 1 - Math.exp(-12 * delta);
    lean += (clamp(-velocity * 0.03, MAX_LEAN) - lean) * smooth;
    yaw += (clamp(-velocity * 0.02, MAX_YAW) - yaw) * smooth;

    if (bump > 0) bump = Math.max(0, bump - delta);
  }

  return {
    move,
    update,
    get lane() {
      return lane;
    },
    /** Position x affichée (secousse de bord comprise). */
    get x() {
      const t = bump / BUMP_TIME; // 1 → 0
      return x + bumpDir * BUMP_DISTANCE * Math.sin(Math.PI * t) * t;
    },
    get lean() {
      return lean;
    },
    get yaw() {
      return yaw;
    },
  };
}

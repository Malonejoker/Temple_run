// Commandes du joueur : clavier et glissement du doigt (téléphone, tablette).
//
// On utilise event.code (position physique de la touche) : sur un clavier AZERTY, KeyW, KeyA,
// KeyS et KeyD tombent sur Z, Q, S et D ; sur un clavier QWERTY, sur W, A, S et D.
//
//   Gauche  : ← ou Q          Droite  : → ou D
//   Sauter  : ↑, Z ou Espace  Roulade : ↓ ou S
//   Au doigt : glisser à gauche, à droite, vers le haut (saut) ou vers le bas (roulade).

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const JUMP = new Set(['ArrowUp', 'KeyW', 'Space']);
const ROLL = new Set(['ArrowDown', 'KeyS']);
const SWIPE_MIN = 40; // distance minimale d'un glissement, en pixels

/**
 * @param {{ onMove: (direction: -1 | 1) => void, onJump?: () => void, onRoll?: () => void }} handlers
 * @param {HTMLElement} surface élément qui reçoit les glissements (le canvas du jeu)
 * @returns {() => void} fonction qui retire les écouteurs
 */
export function listenControls({ onMove, onJump = () => {}, onRoll = () => {} }, surface) {
  function onKeyDown(event) {
    if (event.repeat) return; // garder la touche enfoncée ne répète pas l'action
    let action = null;
    if (LEFT.has(event.code)) action = () => onMove(-1);
    else if (RIGHT.has(event.code)) action = () => onMove(1);
    else if (JUMP.has(event.code)) action = onJump;
    else if (ROLL.has(event.code)) action = onRoll;
    if (!action) return;
    event.preventDefault(); // pas de défilement de la page avec les flèches ou Espace
    action();
  }

  let start = null;
  function onPointerDown(event) {
    start = { x: event.clientX, y: event.clientY };
  }
  function onPointerUp(event) {
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    start = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_MIN) return;
    if (Math.abs(dx) > Math.abs(dy)) onMove(dx < 0 ? -1 : 1);
    else if (dy < 0) onJump();
    else onRoll();
  }

  window.addEventListener('keydown', onKeyDown);
  surface.addEventListener('pointerdown', onPointerDown);
  surface.addEventListener('pointerup', onPointerUp);
  surface.style.touchAction = 'none'; // le navigateur ne fait pas défiler la page pendant un glissement

  return () => {
    window.removeEventListener('keydown', onKeyDown);
    surface.removeEventListener('pointerdown', onPointerDown);
    surface.removeEventListener('pointerup', onPointerUp);
  };
}

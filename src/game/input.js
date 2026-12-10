// Commandes du joueur : clavier et glissement du doigt (téléphone, tablette).
//
// On utilise event.code (position physique de la touche) : KeyA, KeyD, KeyW et KeyS tombent sur
// Q, D, Z et S d'un clavier AZERTY et sur A, D, W et S d'un clavier QWERTY.

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']); // Espace est réservé au test marcher / courir
const DOWN = new Set(['ArrowDown', 'KeyS']);
const SWIPE_MIN = 40; // distance minimale d'un glissement, en pixels

/**
 * @param {{ onMove: (direction: -1 | 1) => void, onJump: () => void, onRoll: () => void }} handlers
 * @param {HTMLElement} surface élément qui reçoit les glissements (le canvas du jeu)
 * @returns {() => void} fonction qui retire les écouteurs
 */
export function listenControls({ onMove, onJump, onRoll }, surface) {
  function onKeyDown(event) {
    if (event.repeat) return; // garder la touche enfoncée ne fait pas traverser toute la piste
    if (LEFT.has(event.code)) {
      event.preventDefault();
      onMove(-1);
    } else if (RIGHT.has(event.code)) {
      event.preventDefault();
      onMove(1);
    } else if (UP.has(event.code)) {
      event.preventDefault();
      onJump();
    } else if (DOWN.has(event.code)) {
      event.preventDefault();
      onRoll();
    }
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

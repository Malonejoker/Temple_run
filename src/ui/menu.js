// Menus : écran d'accueil (Jouer, Boutique, musique, effets sonores), boutique des skins, pause.
// Le décor 3D reste visible derrière. Tout le texte passe par textContent (jamais innerHTML).

import { SKINS, RARITIES, PACES } from '../game/profile.js';
import { READ_TIMES } from '../game/quiz.js';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(label, className, onClick) {
  const b = el('button', className, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

const formatPoints = (n) => `${n.toLocaleString('fr-FR')} point${n > 1 ? 's' : ''}`;

/**
 * @param {HTMLElement} root
 * @param {object} profile profil du joueur (game/profile.js)
 * @param {{ onPlay, onTutorial, onShop, onBack, onResume, onQuit, onPreview(id), onBuy(id), onEquip(id),
 *           onMusic(on), onSfx(on), onPace(pace), onClick }} handlers
 */
export function createMenu(root, profile, handlers) {
  root.replaceChildren();

  // Bouton à bascule (musique, effets) : l'état est lu dans le profil à chaque affichage.
  function toggle(label, get, set) {
    const b = el('button', 'menu-toggle');
    b.type = 'button';
    const refresh = () => {
      const on = get();
      b.setAttribute('aria-pressed', String(on));
      b.replaceChildren(el('span', 'menu-toggle-label', label), el('span', 'menu-toggle-state', on ? 'Activé' : 'Désactivé'));
    };
    b.addEventListener('click', () => {
      set(!get());
      refresh();
    });
    refresh();
    return { node: b, refresh };
  }

  // Vitesse du jeu : trois choix côte à côte (Lente, Normale, Rapide), celui en cours est allumé.
  // Plus c'est rapide, moins on a de temps pour lire chaque question (durées : READ_TIMES, quiz.js).
  const PACE_NAMES = { lent: 'Lente', normal: 'Normale', rapide: 'Rapide' };
  const PACE_ICONS = { lent: '›', normal: '››', rapide: '›››' };
  function paceButton() {
    const group = el('div', 'menu-pace');
    group.setAttribute('role', 'radiogroup');
    group.setAttribute('aria-label', 'Vitesse du jeu');
    const title = el('span', 'menu-pace-title', 'Vitesse du jeu');
    const options = el('div', 'menu-pace-options');
    const detail = el('span', 'menu-pace-detail');
    const buttons = PACES.map((id) => {
      const b = el('button', 'menu-pace-option');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.append(el('span', 'menu-pace-icon', PACE_ICONS[id]), el('span', '', PACE_NAMES[id]));
      b.addEventListener('click', () => {
        handlers.onPace(id);
        refresh();
      });
      options.append(b);
      return [id, b];
    });
    group.append(title, options, detail);
    function refresh() {
      for (const [id, b] of buttons) {
        const on = profile.pace === id;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-checked', String(on));
        b.tabIndex = on ? 0 : -1;
      }
      detail.textContent = `${READ_TIMES[profile.pace]} secondes pour lire chaque question`;
    }
    // Flèches gauche / droite pour changer de choix au clavier (comportement d'un groupe radio).
    options.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      event.stopPropagation();
      const index = PACES.indexOf(profile.pace) + (event.key === 'ArrowRight' ? 1 : -1);
      const next = PACES[Math.max(0, Math.min(PACES.length - 1, index))];
      handlers.onPace(next);
      refresh();
      buttons.find(([id]) => id === next)[1].focus();
    });
    refresh();
    return { node: group, refresh };
  }

  const wallet = () => {
    const node = el('p', 'menu-wallet');
    node.append(el('span', 'menu-wallet-icon', '◆'), el('span', 'menu-wallet-value'));
    return node;
  };
  const setWallet = (node) => {
    node.querySelector('.menu-wallet-value').textContent = formatPoints(profile.points);
  };

  // ---------- Accueil ----------
  const home = el('section', 'menu-screen menu-home');
  home.setAttribute('aria-label', 'Menu principal');
  const logo = el('h1', 'menu-logo');
  logo.append(el('span', 'menu-logo-top', 'Revision'), el('span', 'menu-logo-bottom', 'Runner'));
  const tagline = el('p', 'menu-tagline', 'Révise l’algo en courant : prends la voie de la bonne réponse.');
  const homeWallet = wallet();
  const play = button('Jouer', 'menu-button menu-button-main', handlers.onPlay);
  const shop = button('Boutique', 'menu-button', handlers.onShop);
  const music = toggle('Musique', () => profile.music, handlers.onMusic);
  const sfx = toggle('Effets sonores', () => profile.sfx, handlers.onSfx);
  const pace = paceButton();
  const toggles = el('div', 'menu-toggles');
  toggles.append(music.node, sfx.node, pace.node);
  const tutorial = button('Comment jouer ?', 'menu-link', handlers.onTutorial);
  const help = el('p', 'menu-help', '← → ou Q D : changer de voie · Échap : pause');
  home.append(logo, tagline, homeWallet, play, shop, toggles, tutorial, help);

  // ---------- Boutique ----------
  const store = el('section', 'menu-screen menu-shop');
  store.setAttribute('aria-label', 'Boutique');
  const storeTitle = el('h2', 'menu-title', 'Boutique');
  const storeWallet = wallet();
  const storeHint = el('p', 'menu-hint', 'Clique sur un skin pour l’essayer, fais glisser le personnage pour le tourner.');
  const cards = el('ul', 'shop-list');
  const storeMessage = el('p', 'shop-message');
  storeMessage.setAttribute('aria-live', 'polite');
  const back = button('Retour', 'menu-button', handlers.onBack);
  store.append(storeTitle, storeWallet, storeHint, cards, storeMessage, back);
  let previewed = null;

  function renderShop() {
    setWallet(storeWallet);
    cards.replaceChildren(
      ...Object.entries(SKINS).map(([id, skin]) => {
        const owned = profile.owns(id);
        const equipped = profile.skin === id;
        const card = el('li', `shop-card rarity-${skin.rarity}${previewed === id ? ' is-previewed' : ''}${equipped ? ' is-equipped' : ''}`);
        const pick = el('button', 'shop-pick');
        pick.type = 'button';
        pick.setAttribute('aria-pressed', String(previewed === id));
        pick.append(
          el('span', 'shop-rarity', RARITIES[skin.rarity]),
          el('span', 'shop-name', skin.name),
        );
        if (previewed === id) pick.append(el('span', 'shop-description', skin.description));
        pick.addEventListener('click', () => {
          handlers.onClick();
          previewed = id;
          handlers.onPreview(id);
          renderShop();
        });

        let action;
        if (equipped) {
          action = el('span', 'shop-status', 'Équipé');
        } else if (owned) {
          action = button('Équiper', 'shop-action', () => {
            handlers.onEquip(id);
            storeMessage.textContent = `${skin.name} est équipé.`;
            renderShop();
          });
        } else {
          const missing = skin.price - profile.points;
          action = button(`◆ ${skin.price.toLocaleString('fr-FR')}`, `shop-action shop-buy${missing > 0 ? ' is-locked' : ''}`, () => {
            const result = handlers.onBuy(id);
            storeMessage.textContent =
              result === 'ok'
                ? `${skin.name} est à toi ! Il est équipé.`
                : `Il te manque ${formatPoints(skin.price - profile.points)} : continue à répondre juste !`;
            renderShop();
          });
          action.setAttribute('aria-label', `Acheter ${skin.name} pour ${formatPoints(skin.price)}`);
          if (missing > 0) action.setAttribute('aria-describedby', 'shop-missing-' + id);
        }
        card.append(pick, action);
        if (!owned && skin.price > profile.points) {
          const progress = el('div', 'shop-progress');
          progress.id = 'shop-missing-' + id;
          const bar = el('span', 'shop-progress-bar');
          bar.style.width = `${Math.min(100, (profile.points / skin.price) * 100)}%`;
          progress.append(bar, el('span', 'shop-progress-text', `encore ${formatPoints(skin.price - profile.points)}`));
          card.append(progress);
        }
        return card;
      }),
    );
  }

  // ---------- Pause ----------
  const pause = el('section', 'menu-screen menu-pause');
  pause.setAttribute('aria-label', 'Pause');
  const pauseMusic = toggle('Musique', () => profile.music, handlers.onMusic);
  const pauseSfx = toggle('Effets sonores', () => profile.sfx, handlers.onSfx);
  const pausePace = paceButton();
  const pauseToggles = el('div', 'menu-toggles');
  pauseToggles.append(pauseMusic.node, pauseSfx.node, pausePace.node);
  const resume = button('Reprendre', 'menu-button menu-button-main', handlers.onResume);
  pause.append(
    el('h2', 'menu-title', 'Pause'),
    resume,
    pauseToggles,
    button('Quitter vers le menu', 'menu-button', handlers.onQuit),
    el('p', 'menu-help', 'Les points déjà gagnés sont gardés.'),
  );

  root.append(home, store, pause);
  const screens = { home, shop: store, pause };

  // Un clic sur n'importe quel bouton des menus fait un petit son.
  root.addEventListener('click', (event) => {
    if (event.target.closest('.menu-button, .menu-toggle, .menu-link, .menu-pace-option, .shop-action:not(.shop-buy)')) handlers.onClick();
  });

  /** Affiche un écran ('home', 'shop', 'pause') ou aucun (null). */
  function show(name) {
    root.hidden = !name;
    for (const [key, screen] of Object.entries(screens)) screen.hidden = key !== name;
    if (name === 'home') {
      setWallet(homeWallet);
      music.refresh();
      sfx.refresh();
      pace.refresh();
      play.focus();
    } else if (name === 'shop') {
      previewed = profile.skin;
      storeMessage.textContent = '';
      renderShop();
      back.focus();
    } else if (name === 'pause') {
      pauseMusic.refresh();
      pauseSfx.refresh();
      pausePace.refresh();
      resume.focus();
    }
  }

  return { show };
}

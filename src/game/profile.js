// Profil du joueur : points, skins achetés et équipé, réglages du son. Logique pure, sans DOM
// (testable avec `npm test`) ; la sauvegarde passe par un `storage` (localStorage dans le jeu).
//
// Les points se gagnent à chaque bonne réponse (les mêmes que le score de la partie) et
// s'accumulent d'une partie à l'autre. Ils servent à acheter les skins de la boutique.

// Rareté : 'base' (offert), 'rare', 'epique', 'legendaire'. L'ordre ici est l'ordre de la boutique.
export const RARITIES = {
  base: 'De base',
  rare: 'Rare',
  epique: 'Épique',
  legendaire: 'Légendaire',
};
export const SKINS = {
  robot: { name: 'Robot', rarity: 'base', description: 'Le coureur de départ : carrosserie blanche.', price: 0 },
  nova: { name: 'Nova Scout', rarity: 'rare', description: 'Tenue noire aux touches cyan, faite pour la ville néon.', price: 1000 },
  neon: { name: 'Neon Sentinel', rarity: 'epique', description: 'Armure violette lumineuse et cape de rôdeur.', price: 2500 },
  halo: { name: 'Halo Sentinel', rarity: 'legendaire', description: 'Armure blanche veinée d’or, cape et auréole.', price: 5000 },
};
export const DEFAULT_SKIN = 'robot';
const KEY = 'revision-runner/profil';
// Temps de lecture des questions (durées dans game/quiz.js, READ_TIMES).
export const PACES = ['lent', 'normal', 'rapide'];

function fresh() {
  return { points: 0, owned: [DEFAULT_SKIN], skin: DEFAULT_SKIN, music: true, sfx: true, pace: 'normal', tutorialDone: false };
}

/** Relit une sauvegarde en ignorant ce qui n'est pas valide (ancienne version, modification à la main). */
function parse(text) {
  const data = fresh();
  let saved;
  try {
    saved = JSON.parse(text ?? 'null');
  } catch {
    return data;
  }
  if (!saved || typeof saved !== 'object') return data;
  if (Number.isFinite(saved.points) && saved.points > 0) data.points = Math.floor(saved.points);
  if (Array.isArray(saved.owned)) {
    for (const id of saved.owned) if (SKINS[id] && !data.owned.includes(id)) data.owned.push(id);
  }
  if (data.owned.includes(saved.skin)) data.skin = saved.skin;
  if (typeof saved.music === 'boolean') data.music = saved.music;
  if (typeof saved.sfx === 'boolean') data.sfx = saved.sfx;
  if (PACES.includes(saved.pace)) data.pace = saved.pace;
  if (saved.tutorialDone === true) data.tutorialDone = true;
  return data;
}

/**
 * @param {{ getItem(key: string): string | null, setItem(key: string, value: string): void } | null} storage
 */
export function createProfile(storage = null) {
  let data;
  try {
    data = parse(storage?.getItem(KEY));
  } catch {
    data = fresh(); // stockage refusé (navigation privée stricte) : on joue sans sauvegarde
  }

  function save() {
    try {
      storage?.setItem(KEY, JSON.stringify(data));
    } catch {
      // stockage plein ou refusé : la partie continue, seule la sauvegarde est perdue
    }
  }

  /** Ajoute des points gagnés (bonne réponse). */
  function addPoints(amount) {
    if (!(amount > 0)) return;
    data.points += Math.floor(amount);
    save();
  }

  const owns = (id) => data.owned.includes(id);

  /**
   * Achète un skin. Renvoie 'ok', 'owned' (déjà acheté), 'poor' (pas assez de points) ou 'unknown'.
   * Un skin acheté est équipé tout de suite.
   */
  function buy(id) {
    const skin = SKINS[id];
    if (!skin) return 'unknown';
    if (owns(id)) return 'owned';
    if (data.points < skin.price) return 'poor';
    data.points -= skin.price;
    data.owned.push(id);
    data.skin = id;
    save();
    return 'ok';
  }

  /** Équipe un skin déjà acheté. */
  function equip(id) {
    if (!owns(id)) return false;
    data.skin = id;
    save();
    return true;
  }

  function setMusic(on) {
    data.music = Boolean(on);
    save();
  }

  function setSfx(on) {
    data.sfx = Boolean(on);
    save();
  }

  function setPace(pace) {
    if (!PACES.includes(pace)) return;
    data.pace = pace;
    save();
  }

  function finishTutorial() {
    data.tutorialDone = true;
    save();
  }

  return {
    addPoints,
    buy,
    equip,
    owns,
    setMusic,
    setSfx,
    setPace,
    finishTutorial,
    get points() {
      return data.points;
    },
    get skin() {
      return data.skin;
    },
    get music() {
      return data.music;
    },
    get sfx() {
      return data.sfx;
    },
    get pace() {
      return data.pace;
    },
    get tutorialDone() {
      return data.tutorialDone;
    },
  };
}

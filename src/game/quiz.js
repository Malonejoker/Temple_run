// Boucle de révision : questions, portiques, vies, score. Logique pure, sans Three.js ni DOM
// (testable avec `npm test`). main.js affiche ce qu'elle décide (portique 3D, HUD).
//
// Déroulé : une question apparaît, son portique (une réponse par voie) arrive du fond de la piste
// en READ_TIME secondes. Quand il atteint le héros, la voie où il court est sa réponse.
// Bonne réponse : +points et la course accélère un peu. Mauvaise : une vie en moins. 0 vie : fin.

export const LIVES = 3;
export const READ_TIME = 8; // secondes entre l'apparition d'une question et le passage du portique
// Temps de lecture au choix du joueur (menu) : lent, normal, rapide.
export const READ_TIMES = { lent: 11, normal: READ_TIME, rapide: 6 };
export const BREAK_TIME = 1.6; // secondes de répit après un portique, avant la question suivante
export const MISTAKE_BREAK_TIME = 3.5; // répit plus long après une erreur : le temps de lire la correction
export const POINTS = 100; // points par bonne réponse
export const STREAK_BONUS = 50; // points en plus par bonne réponse d'affilée (plafonné)
const MAX_STREAK_BONUS = 4;

export const BASE_SPEED = 12; // vitesse de course au départ, en m/s
const SPEED_STEP = 0.4; // m/s de plus par bonne réponse
const MAX_SPEED = 20;

/** Vitesse de course après `correct` bonnes réponses. */
export function speedFor(correct) {
  return Math.min(BASE_SPEED + correct * SPEED_STEP, MAX_SPEED);
}

/** Mélange de Fisher-Yates (renvoie une copie). */
export function shuffle(items, random = Math.random) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Pioche les questions sans répétition, puis remélange quand le paquet est vide.
 * Dans le JSON, la première réponse est la bonne ; ici les réponses sont mélangées
 * et `correct` donne l'index (= la voie) de la bonne réponse.
 * ordered = true (tutoriel) : questions dans l'ordre du tableau ; si une question a un champ `lane`,
 * la bonne réponse est placée dans cette voie (0 = gauche, 1 = milieu, 2 = droite).
 */
export function createDeck(questions, random = Math.random, { ordered = false } = {}) {
  if (!questions.length) throw new Error('Aucune question.');
  let pile = [];
  let last = null;
  return function draw() {
    if (!pile.length) {
      pile = ordered ? [...questions].reverse() : shuffle(questions, random);
      // Pas deux fois la même question de suite quand on remélange.
      if (pile.length > 1 && pile[pile.length - 1] === last) pile.unshift(pile.pop());
    }
    const q = pile.pop();
    last = q;
    let order = shuffle([0, 1, 2], random);
    if (Number.isInteger(q.lane)) {
      order = order.filter((i) => i !== 0);
      order.splice(q.lane, 0, 0); // la bonne réponse (index 0 du JSON) dans la voie demandée
    }
    return {
      question: q.question,
      answers: order.map((i) => q.answers[i]),
      correct: order.indexOf(0),
      explanation: q.explanation ?? '',
    };
  };
}

/**
 * Une partie. Appeler update(delta, speed, lane) à chaque image ; la fonction renvoie un
 * événement quand il se passe quelque chose, sinon null :
 *   { type: 'question', gate }          nouvelle question, gate.ahead = distance du portique
 *   { type: 'answer', gate, lane, ok, over, done }  le portique vient de passer le héros
 *        (over = true : c'était la dernière vie ; done = true : c'était la dernière question de `limit`)
 * Options : readTime (secondes de lecture, modifiable en cours de partie avec run.readTime),
 * startDelay (attente avant la 1re question), lives (Infinity pour le tutoriel), ordered et limit (le tutoriel pose ses questions dans l'ordre
 * et s'arrête après `limit` réponses).
 */
export function createQuizRun(
  questions,
  { random = Math.random, readTime = READ_TIME, lives: startLives = LIVES, ordered = false, limit = Infinity, startDelay = BREAK_TIME / 2 } = {},
) {
  const draw = createDeck(questions, random, { ordered });
  let lives = startLives;
  let score = 0;
  let streak = 0;
  let correct = 0;
  let answered = 0;
  let gate = null; // portique en approche
  let wait = startDelay; // temps avant la prochaine question
  const mistakes = []; // pour l'écran de fin : ce qu'il faut revoir

  function update(delta, speed, lane) {
    if (lives <= 0 || answered >= limit) return null;

    if (!gate) {
      wait -= delta;
      if (wait > 0) return null;
      gate = { ...draw(), ahead: speed * readTime };
      return { type: 'question', gate };
    }

    gate.ahead -= speed * delta;
    if (gate.ahead > 0) return null;

    const passed = gate;
    const ok = lane === passed.correct;
    gate = null;
    wait = ok ? BREAK_TIME : MISTAKE_BREAK_TIME;
    answered++;
    if (ok) {
      correct++;
      score += POINTS + STREAK_BONUS * Math.min(streak, MAX_STREAK_BONUS);
      streak++;
    } else {
      lives--;
      streak = 0;
      mistakes.push({ question: passed.question, chosen: passed.answers[lane], answer: passed.answers[passed.correct], explanation: passed.explanation });
    }
    return { type: 'answer', gate: passed, lane, ok, over: lives <= 0, done: answered >= limit };
  }

  return {
    update,
    get lives() {
      return lives;
    },
    get score() {
      return score;
    },
    get streak() {
      return streak;
    },
    get correct() {
      return correct;
    },
    get answered() {
      return answered;
    },
    get over() {
      return lives <= 0;
    },
    /** Toutes les questions prévues (limit) ont eu leur réponse. */
    get done() {
      return answered >= limit;
    },
    /** Temps de lecture des prochaines questions, en secondes. */
    get readTime() {
      return readTime;
    },
    set readTime(seconds) {
      readTime = seconds;
    },
    get gate() {
      return gate;
    },
    get mistakes() {
      return mistakes;
    },
  };
}

// Interface en jeu : score, vies, question en cours avec ses 3 réponses (une par voie),
// message après chaque portique, et écran de fin avec les questions à revoir.
// Tout le texte passe par textContent : les questions viennent d'un fichier, jamais d'innerHTML.

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const LANE_NAMES = ['Gauche', 'Milieu', 'Droite'];

/**
 * @param {HTMLElement} root conteneur de l'interface (au-dessus du canvas)
 * @param {{ onRestart: () => void, onMenu: () => void }} handlers
 */
export function createHud(root, { onRestart, onMenu }) {
  root.replaceChildren();

  // Haut de l'écran : score à gauche, vies à droite.
  const bar = el('div', 'hud-bar');
  const scoreBox = el('div', 'hud-score');
  const score = el('span', 'hud-score-value', '0');
  const streak = el('span', 'hud-streak');
  scoreBox.append(score, streak);
  const lives = el('div', 'hud-lives');
  lives.setAttribute('aria-label', 'Vies');
  bar.append(scoreBox, lives);

  // Carte de la question.
  const card = el('section', 'hud-card');
  card.hidden = true;
  card.setAttribute('aria-live', 'polite');
  const question = el('p', 'hud-question');
  const answers = el('ol', 'hud-answers');
  const answerItems = LANE_NAMES.map((lane) => {
    const li = el('li', 'hud-answer');
    li.append(el('span', 'hud-lane', lane), el('span', 'hud-answer-text'));
    answers.append(li);
    return li;
  });
  const feedback = el('p', 'hud-feedback');
  feedback.hidden = true;
  card.append(question, answers, feedback);

  const flash = el('div', 'hud-flash');

  // Tutoriel : grosse flèche vers la bonne voie et consigne, au-dessus du héros.
  const coach = el('div', 'hud-coach');
  coach.hidden = true;
  coach.setAttribute('aria-live', 'polite');
  const coachArrow = el('span', 'hud-coach-arrow');
  const coachText = el('p', 'hud-coach-text');
  coach.append(coachArrow, coachText);
  let coachKey = null;

  // Écran de fin.
  const over = el('section', 'hud-over');
  over.hidden = true;
  over.setAttribute('role', 'dialog');
  over.setAttribute('aria-label', 'Partie terminée');
  const overPanel = el('div', 'hud-over-panel');
  over.append(overPanel);

  root.append(flash, bar, card, coach, over);

  function setLives(count, max) {
    lives.replaceChildren(
      ...Array.from({ length: max }, (_, i) => el('span', i < count ? 'heart' : 'heart heart-lost', '♥')),
    );
    lives.setAttribute('aria-label', `${count} vie${count > 1 ? 's' : ''} sur ${max}`);
  }

  function setScore(value, streakCount) {
    score.textContent = value.toLocaleString('fr-FR');
    streak.textContent = streakCount >= 2 ? `série ×${streakCount}` : '';
  }

  function showQuestion(gate) {
    card.hidden = false;
    card.className = 'hud-card';
    feedback.hidden = true;
    question.textContent = gate.question;
    answerItems.forEach((li, i) => {
      li.className = 'hud-answer';
      li.lastChild.textContent = gate.answers[i];
    });
  }

  function showAnswer({ gate, lane, ok }, points) {
    card.className = `hud-card ${ok ? 'is-right' : 'is-wrong'}`;
    answerItems.forEach((li, i) => {
      li.className = `hud-answer ${i === gate.correct ? 'is-right' : i === lane ? 'is-wrong' : 'is-faded'}`;
    });
    feedback.hidden = false;
    feedback.replaceChildren();
    if (ok) {
      feedback.append(el('strong', '', points ? `Bonne réponse ! +${points}` : 'Bonne réponse !'));
    } else {
      feedback.append(el('strong', '', `Raté : c'était « ${gate.answers[gate.correct]} ».`));
      if (gate.explanation) feedback.append(' ', gate.explanation);
      flash.classList.remove('is-on');
      void flash.offsetWidth; // relance l'animation
      flash.classList.add('is-on');
    }
  }

  /** `wallet` : { earned, total } points gagnés pendant la partie et total pour la boutique. */
  function showGameOver(run, wallet) {
    card.hidden = true;
    const title = el('h2', 'hud-over-title', 'Partie terminée');
    const finalScore = el('p', 'hud-over-score', run.score.toLocaleString('fr-FR'));
    const summary = el('p', 'hud-over-summary', `${run.correct} bonne${run.correct > 1 ? 's' : ''} réponse${run.correct > 1 ? 's' : ''} sur ${run.answered}`);
    const review = el('div', 'hud-review');
    if (run.mistakes.length) {
      review.append(el('h3', '', 'À revoir'));
      const list = el('ul');
      for (const m of run.mistakes) {
        const item = el('li');
        item.append(
          el('p', 'hud-review-question', m.question),
          el('p', 'hud-review-answer', `Réponse : ${m.answer}`),
        );
        if (m.explanation) item.append(el('p', 'hud-review-explanation', m.explanation));
        list.append(item);
      }
      review.append(list);
    }
    const earned = el('p', 'hud-over-points');
    earned.append(
      el('strong', '', `+${wallet.earned.toLocaleString('fr-FR')} points`),
      ` pour la boutique · total ${wallet.total.toLocaleString('fr-FR')}`,
    );
    const button = el('button', 'hud-button', 'Rejouer');
    button.type = 'button';
    button.addEventListener('click', onRestart);
    const menu = el('button', 'hud-button hud-button-secondary', 'Menu');
    menu.type = 'button';
    menu.addEventListener('click', onMenu);
    const actions = el('div', 'hud-over-actions');
    actions.append(button, menu);
    overPanel.replaceChildren(title, finalScore, summary, earned, review, actions);
    over.hidden = false;
    button.focus();
  }

  /**
   * Consigne du tutoriel. `direction` : -1 (aller à gauche), 1 (à droite), 0 (bonne voie),
   * null (pas de consigne). `intro` : texte affiché sans flèche (entre deux questions).
   */
  function setCoach(direction, intro = '') {
    const key = `${direction}|${intro}`;
    if (key === coachKey) return; // le DOM ne change que si la consigne change
    coachKey = key;
    if (direction === null && !intro) {
      coach.hidden = true;
      return;
    }
    coach.hidden = false;
    coach.className = `hud-coach${direction === 0 ? ' is-good' : ''}`;
    if (direction === null) {
      coachArrow.textContent = '';
      coachText.textContent = intro;
    } else if (direction === 0) {
      coachArrow.textContent = '✓';
      coachText.textContent = 'Tu es dans la voie de la bonne réponse : restes-y jusqu’au portique.';
    } else {
      const left = direction < 0;
      coachArrow.textContent = left ? '←' : '→';
      coachText.textContent = left
        ? 'La bonne réponse est à gauche : appuie sur ← (ou Q), ou glisse vers la gauche.'
        : 'La bonne réponse est à droite : appuie sur → (ou D), ou glisse vers la droite.';
    }
  }

  /** Tutoriel : pas de score ni de vies à l'écran. */
  function setTutorial(on) {
    bar.hidden = on;
    if (!on) setCoach(null);
  }

  /** Fin du tutoriel : on propose de lancer une vraie partie. */
  function showTutorialDone(onPlay) {
    card.hidden = true;
    setCoach(null);
    const title = el('h2', 'hud-over-title', 'Tu es prêt !');
    const text = el('p', 'hud-over-summary', 'Une question, trois voies : cours dans celle de la bonne réponse. Chaque bonne réponse rapporte des points pour la boutique ; une erreur coûte une vie (3 vies).');
    const button = el('button', 'hud-button', 'Lancer une partie');
    button.type = 'button';
    button.addEventListener('click', onPlay);
    const menu = el('button', 'hud-button hud-button-secondary', 'Menu');
    menu.type = 'button';
    menu.addEventListener('click', onMenu);
    const actions = el('div', 'hud-over-actions');
    actions.append(button, menu);
    overPanel.replaceChildren(title, text, actions);
    over.hidden = false;
    button.focus();
  }

  function reset() {
    over.hidden = true;
    card.hidden = true;
    setCoach(null);
  }

  /** Cache toute l'interface de jeu (menus). */
  function setVisible(visible) {
    root.hidden = !visible;
  }

  return { setLives, setScore, showQuestion, showAnswer, showGameOver, reset, setVisible, setCoach, setTutorial, showTutorialDone };
}

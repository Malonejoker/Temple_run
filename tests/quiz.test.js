import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createDeck, createQuizRun, speedFor, LIVES, POINTS, STREAK_BONUS, READ_TIME, READ_TIMES, BASE_SPEED } from '../src/game/quiz.js';

const QUESTIONS = [
  { question: 'Q1', answers: ['bon1', 'faux1a', 'faux1b'] },
  { question: 'Q2', answers: ['bon2', 'faux2a', 'faux2b'] },
  { question: 'Q3', answers: ['bon3', 'faux3a', 'faux3b'] },
];
const STEP = 1 / 60;

/** Fait courir la partie jusqu'au prochain événement ; `pickLane(gate)` choisit la voie. */
function nextEvent(run, pickLane = () => 1, speed = BASE_SPEED) {
  for (let i = 0; i < 60 * 30; i++) {
    const lane = run.gate ? pickLane(run.gate) : 1;
    const event = run.update(STEP, speed, lane);
    if (event) return event;
  }
  throw new Error('aucun événement en 30 s');
}
const answerRight = (run) => nextEvent(run, (g) => g.correct);
const answerWrong = (run) => nextEvent(run, (g) => (g.correct + 1) % 3);
const toGate = (run) => {
  const e = nextEvent(run);
  assert.equal(e.type, 'question');
  return e.gate;
};

test('le paquet mélange les réponses et retrouve la bonne', () => {
  const draw = createDeck(QUESTIONS);
  for (let i = 0; i < 30; i++) {
    const q = draw();
    assert.equal(q.answers.length, 3);
    assert.match(q.answers[q.correct], /^bon/);
  }
});

test('chaque question sort une fois avant de revenir, jamais deux fois de suite', () => {
  const draw = createDeck(QUESTIONS);
  const first = [draw(), draw(), draw()].map((q) => q.question).sort();
  assert.deepEqual(first, ['Q1', 'Q2', 'Q3']);
  let previous = null;
  for (let i = 0; i < 60; i++) {
    const q = draw().question;
    assert.notEqual(q, previous);
    previous = q;
  }
});

test('le portique arrive en READ_TIME secondes', () => {
  const run = createQuizRun(QUESTIONS);
  const gate = toGate(run);
  assert.equal(gate.ahead, BASE_SPEED * READ_TIME);
  const event = answerRight(run);
  assert.equal(event.type, 'answer');
});

test('bonne réponse : des points, bonus de série, pas de vie perdue', () => {
  const run = createQuizRun(QUESTIONS);
  toGate(run);
  assert.equal(answerRight(run).ok, true);
  assert.equal(run.score, POINTS);
  toGate(run);
  answerRight(run);
  assert.equal(run.score, POINTS * 2 + STREAK_BONUS);
  assert.equal(run.lives, LIVES);
  assert.equal(run.correct, 2);
});

test('mauvaise réponse : une vie en moins, série remise à zéro, erreur notée', () => {
  const run = createQuizRun(QUESTIONS);
  toGate(run);
  answerRight(run);
  toGate(run);
  const event = answerWrong(run);
  assert.equal(event.ok, false);
  assert.equal(run.lives, LIVES - 1);
  assert.equal(run.streak, 0);
  assert.equal(run.mistakes.length, 1);
  assert.match(run.mistakes[0].answer, /^bon/);
  assert.match(run.mistakes[0].chosen, /^faux/);
});

test('trois erreurs : partie terminée, plus aucune question', () => {
  const run = createQuizRun(QUESTIONS);
  let event;
  for (let i = 0; i < LIVES; i++) {
    toGate(run);
    event = answerWrong(run);
  }
  assert.equal(event.over, true);
  assert.equal(run.over, true);
  for (let i = 0; i < 600; i++) assert.equal(run.update(STEP, BASE_SPEED, 1), null);
});

test('la course accélère avec les bonnes réponses, sans dépasser un plafond', () => {
  assert.equal(speedFor(0), BASE_SPEED);
  assert.ok(speedFor(5) > speedFor(0));
  assert.equal(speedFor(1000), speedFor(2000));
});

test('le fichier de questions est valide', () => {
  const data = JSON.parse(readFileSync(new URL('../public/data/questions.json', import.meta.url), 'utf8'));
  assert.ok(data.questions.length >= 10);
  const seen = new Set();
  for (const q of data.questions) {
    assert.equal(typeof q.question, 'string');
    // Lisible en courant : la question doit tenir en 8 secondes de lecture.
    assert.ok(q.question.length <= 70, `question trop longue (${q.question.length} caractères) : « ${q.question} »`);
    const key = `${q.question}|${q.answers[0]}`;
    assert.ok(!seen.has(key), `question en double : ${q.question}`);
    seen.add(key);
    assert.equal(q.answers.length, 3, q.question);
    assert.equal(new Set(q.answers).size, 3, `réponses en double : ${q.question}`);
    for (const a of q.answers) assert.ok(a.length <= 25, `réponse trop longue : « ${a} »`);
  }
});

test('le temps de lecture règle la distance du portique', () => {
  const slow = createQuizRun(QUESTIONS, { readTime: READ_TIMES.lent });
  assert.ok(Math.abs(toGate(slow).ahead - BASE_SPEED * READ_TIMES.lent) < BASE_SPEED * 0.1);
  const run = createQuizRun(QUESTIONS);
  run.readTime = READ_TIMES.rapide; // changé en cours de partie (pause) : vaut pour la question suivante
  assert.ok(Math.abs(toGate(run).ahead - BASE_SPEED * READ_TIMES.rapide) < BASE_SPEED * 0.1);
  assert.ok(READ_TIMES.lent > READ_TIMES.normal && READ_TIMES.normal > READ_TIMES.rapide);
});

test('mode tutoriel : questions dans l’ordre, bonne réponse dans la voie choisie, pas de vie perdue, fin après limit', () => {
  const tutorial = [
    { question: 'T1', answers: ['ok1', 'x', 'y'], lane: 2 },
    { question: 'T2', answers: ['ok2', 'x', 'y'], lane: 0 },
  ];
  const run = createQuizRun(tutorial, { ordered: true, lives: Infinity, limit: 2 });
  const g1 = toGate(run);
  assert.equal(g1.question, 'T1');
  assert.equal(g1.correct, 2);
  assert.equal(g1.answers[2], 'ok1');
  const wrong = answerWrong(run);
  assert.equal(wrong.over, false, 'une erreur ne termine pas le tutoriel');
  assert.equal(wrong.done, false);
  const g2 = toGate(run);
  assert.equal(g2.question, 'T2');
  assert.equal(g2.correct, 0);
  const last = answerRight(run);
  assert.equal(last.done, true);
  assert.equal(run.done, true);
  assert.equal(run.update(1, BASE_SPEED, 1), null, 'plus rien après la dernière question');
});

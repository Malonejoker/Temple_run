import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLaneController } from '../src/game/lanes.js';

const LANES = [-2.2, 0, 2.2];
const run = (controller, seconds, step = 1 / 60) => {
  for (let t = 0; t < seconds; t += step) controller.update(step);
};

test('le joueur démarre sur la voie du milieu', () => {
  const c = createLaneController(LANES);
  assert.equal(c.lane, 1);
  assert.equal(c.x, 0);
});

test('une flèche change de voie et le héros rejoint la nouvelle voie', () => {
  const c = createLaneController(LANES);
  assert.equal(c.move(1), true);
  assert.equal(c.lane, 2);
  run(c, 0.05);
  assert.ok(c.x > 0 && c.x < 2.2, 'le déplacement est progressif');
  run(c, 1);
  assert.equal(c.x, 2.2);
});

test('on ne sort pas de la piste', () => {
  const c = createLaneController(LANES);
  c.move(-1);
  assert.equal(c.move(-1), false);
  assert.equal(c.lane, 0);
  run(c, 1);
  assert.equal(c.x, -2.2, 'après la secousse, le héros revient exactement sur sa voie');
});

test('deux appuis rapides traversent deux voies', () => {
  const c = createLaneController(LANES, 0);
  c.move(1);
  c.move(1);
  assert.equal(c.lane, 2);
});

test('le héros se penche du côté où il va, puis se redresse', () => {
  const c = createLaneController(LANES);
  c.move(1);
  run(c, 0.08);
  assert.ok(c.lean < -0.05, 'penché à droite pendant le virage');
  run(c, 1.5);
  assert.ok(Math.abs(c.lean) < 0.01, 'redressé une fois arrivé');
});

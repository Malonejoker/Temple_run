import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMoveController, JUMP_TIME, JUMP_HEIGHT, ROLL_TIME } from '../src/game/moves.js';

const run = (c, seconds, step = 1 / 60) => {
  let landed = false;
  for (let t = 0; t < seconds; t += step) landed = c.update(step) || landed;
  return landed;
};

test('le héros court au sol au départ', () => {
  const c = createMoveController();
  assert.equal(c.state, 'run');
  assert.equal(c.height, 0);
});

test('un saut monte jusqu’à JUMP_HEIGHT puis retombe', () => {
  const c = createMoveController();
  assert.equal(c.jump(), true);
  run(c, JUMP_TIME / 2);
  assert.ok(Math.abs(c.height - JUMP_HEIGHT) < 0.05, 'au sommet à mi-saut');
  assert.equal(run(c, JUMP_TIME), true, 'signale le retour à la course');
  assert.equal(c.state, 'run');
  assert.equal(c.height, 0);
});

test('pas de double saut', () => {
  const c = createMoveController();
  c.jump();
  run(c, 0.2);
  assert.equal(c.jump(), false);
});

test('la roulade dure ROLL_TIME puis le héros recourt', () => {
  const c = createMoveController();
  assert.equal(c.roll(), true);
  assert.equal(c.roll(), false, 'pas de roulade pendant une roulade');
  run(c, ROLL_TIME * 0.9);
  assert.equal(c.state, 'roll');
  run(c, ROLL_TIME * 0.2);
  assert.equal(c.state, 'run');
});

test('une roulade en plein saut ramène vite au sol', () => {
  const c = createMoveController();
  c.jump();
  run(c, JUMP_TIME / 2);
  assert.equal(c.roll(), true);
  assert.ok(c.height > 1, 'part de la hauteur du saut');
  run(c, 0.15);
  assert.equal(c.height, 0);
  assert.equal(c.state, 'roll');
});

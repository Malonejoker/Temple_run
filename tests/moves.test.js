import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMoveController, JUMP_HEIGHT } from '../src/game/moves.js';

const run = (controller, seconds, step = 1 / 60) => {
  let ended = null;
  for (let t = 0; t < seconds; t += step) ended = controller.update(step) ?? ended;
  return ended;
};

test('au départ, aucune action', () => {
  const m = createMoveController();
  assert.equal(m.current, null);
  assert.equal(m.progress, 0);
});

test('un saut dure le temps prévu, puis le héros recourt', () => {
  const m = createMoveController({ jump: 0.6 });
  assert.equal(m.jump(), true);
  assert.equal(m.current, 'jump');
  run(m, 0.3);
  assert.ok(m.progress > 0.4 && m.progress < 0.6, 'à mi-saut');
  assert.equal(run(m, 0.35), 'jump', 'la fin du saut est signalée');
  assert.equal(m.current, null);
});

test('pas de saut pendant une roulade, ni de roulade pendant un saut', () => {
  const m = createMoveController({ jump: 0.6, roll: 0.7 });
  m.roll();
  assert.equal(m.jump(), false);
  assert.equal(m.current, 'roll');
  run(m, 1);
  assert.equal(m.jump(), true);
  assert.equal(m.roll(), false);
  assert.equal(m.current, 'jump');
});

test('on peut ressauter dès la réception', () => {
  const m = createMoveController({ jump: 0.6 });
  m.jump();
  run(m, 0.61);
  assert.equal(m.jump(), true);
});

test('le saut monte jusqu\'à JUMP_HEIGHT au milieu, et redescend au sol', () => {
  const m = createMoveController({ jump: 0.75 });
  assert.equal(m.height, 0);
  m.jump();
  run(m, 0.05);
  assert.equal(m.height, 0, 'encore accroupi : pas encore décollé');
  run(m, 0.75 / 2 - 0.05);
  assert.ok(Math.abs(m.height - JUMP_HEIGHT) < 0.02, 'au sommet');
  run(m, 0.75 / 2);
  assert.equal(m.height, 0, 'retombé');
});

test('la roulade reste au sol', () => {
  const m = createMoveController();
  m.roll();
  run(m, 0.3);
  assert.equal(m.height, 0);
});

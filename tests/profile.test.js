import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProfile, SKINS, DEFAULT_SKIN } from '../src/game/profile.js';

/** Faux localStorage en mémoire. */
function memoryStorage(initial = {}) {
  const items = { ...initial };
  return {
    items,
    getItem: (key) => items[key] ?? null,
    setItem: (key, value) => {
      items[key] = value;
    },
  };
}

test('un nouveau joueur a 0 point, le skin de départ et le son activé', () => {
  const p = createProfile(memoryStorage());
  assert.equal(p.points, 0);
  assert.equal(p.skin, DEFAULT_SKIN);
  assert.equal(p.owns(DEFAULT_SKIN), true);
  assert.equal(p.owns('nova'), false);
  assert.equal(p.music, true);
  assert.equal(p.sfx, true);
});

test('les points s’accumulent et sont sauvegardés', () => {
  const storage = memoryStorage();
  const p = createProfile(storage);
  p.addPoints(100);
  p.addPoints(250);
  p.addPoints(-50); // ignoré
  assert.equal(p.points, 350);
  assert.equal(createProfile(storage).points, 350, 'relu depuis la sauvegarde');
});

test('acheter Nova : refusé sans assez de points, puis acheté et équipé', () => {
  const storage = memoryStorage();
  const p = createProfile(storage);
  p.addPoints(SKINS.nova.price - 1);
  assert.equal(p.buy('nova'), 'poor');
  assert.equal(p.owns('nova'), false);
  p.addPoints(1);
  assert.equal(p.buy('nova'), 'ok');
  assert.equal(p.points, 0, 'le prix est retiré');
  assert.equal(p.skin, 'nova', 'équipé tout de suite');
  assert.equal(p.buy('nova'), 'owned', 'pas de second achat');
  assert.equal(p.buy('licorne'), 'unknown');
  const reloaded = createProfile(storage);
  assert.equal(reloaded.owns('nova'), true);
  assert.equal(reloaded.skin, 'nova');
});

test('on ne peut équiper qu’un skin acheté', () => {
  const p = createProfile(memoryStorage());
  assert.equal(p.equip('nova'), false);
  assert.equal(p.skin, DEFAULT_SKIN);
  assert.equal(p.equip(DEFAULT_SKIN), true);
});

test('les réglages du son sont gardés', () => {
  const storage = memoryStorage();
  const p = createProfile(storage);
  p.setMusic(false);
  p.setSfx(false);
  const reloaded = createProfile(storage);
  assert.equal(reloaded.music, false);
  assert.equal(reloaded.sfx, false);
});

test('une sauvegarde abîmée ou trichée ne casse rien', () => {
  const key = 'revision-runner/profil';
  assert.equal(createProfile(memoryStorage({ [key]: '{pas du json' })).points, 0);
  const p = createProfile(memoryStorage({ [key]: JSON.stringify({ points: -5, owned: ['licorne'], skin: 'nova' }) }));
  assert.equal(p.points, 0);
  assert.equal(p.skin, DEFAULT_SKIN, 'skin non acheté : retour au skin de départ');
  assert.equal(p.owns('licorne'), false);
});

test('sans stockage (ou stockage refusé), le jeu fonctionne quand même', () => {
  const p = createProfile(null);
  p.addPoints(10);
  assert.equal(p.points, 10);
  const broken = { getItem: () => { throw new Error('refusé'); }, setItem: () => { throw new Error('refusé'); } };
  const q = createProfile(broken);
  q.addPoints(10);
  assert.equal(q.points, 10);
});

test('temps de lecture et tutoriel sont gardés', () => {
  const storage = memoryStorage();
  const p = createProfile(storage);
  assert.equal(p.pace, 'normal');
  assert.equal(p.tutorialDone, false);
  p.setPace('lent');
  p.setPace('turbo'); // ignoré
  p.finishTutorial();
  const reloaded = createProfile(storage);
  assert.equal(reloaded.pace, 'lent');
  assert.equal(reloaded.tutorialDone, true);
});

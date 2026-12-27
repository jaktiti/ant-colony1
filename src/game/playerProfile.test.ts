import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizePseudoInput,
  validatePseudo,
  getEffectiveSoloPseudo,
  MAX_PSEUDO_LENGTH,
} from './playerProfile';

test('sanitizePseudoInput removes control chars, collapses spaces, and caps at 16 chars', () => {
  assert.equal(sanitizePseudoInput('  Reine   Noire  ', true), 'Reine Noire');
  assert.equal(sanitizePseudoInput('Ant\u0000Colony\nKing', true), 'AntColonyKing');
  assert.equal(
    sanitizePseudoInput('ABCDEFGHIJKLMNOPQRSTUVWXYZ', true).length,
    MAX_PSEUDO_LENGTH
  );
});

test('validatePseudo requires at least 2 visible characters for public multiplayer', () => {
  assert.equal(validatePseudo('').valid, false);
  assert.equal(validatePseudo('   ').valid, false);
  assert.equal(validatePseudo('A').valid, false);

  const ok = validatePseudo('  Kerrigan  ');
  assert.equal(ok.valid, true);
  assert.equal(ok.cleaned, 'Kerrigan');
});

test('getEffectiveSoloPseudo falls back gracefully when solo player leaves pseudo blank', () => {
  assert.equal(getEffectiveSoloPseudo(''), 'Commandant');
  assert.equal(getEffectiveSoloPseudo('Zerg'), 'Zerg');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidEmail,
  normalizeEmail,
  validatePasswordInput,
  validateRegistrationInput,
} from './authValidation';

test('normalizeEmail trims and lowercases email', () => {
  assert.equal(normalizeEmail('  Alice@Example.COM '), 'alice@example.com');
});

test('isValidEmail accepts standard emails and rejects malformed input', () => {
  assert.equal(isValidEmail('user@domain.com'), true);
  assert.equal(isValidEmail('bad-email'), false);
  assert.equal(isValidEmail('user@'), false);
});

test('validateRegistrationInput validates name, email, and password length', () => {
  const ok = validateRegistrationInput('Alice Smith', 'Alice@Example.com', 'securepass123');
  assert.equal(ok.valid, true);
  assert.equal(ok.name, 'Alice Smith');
  assert.equal(ok.email, 'alice@example.com');

  const shortPass = validateRegistrationInput('Alice', 'alice@example.com', '12345');
  assert.equal(shortPass.valid, false);

  const shortName = validateRegistrationInput('A', 'alice@example.com', 'securepass123');
  assert.equal(shortName.valid, false);
});

test('validatePasswordInput enforces minimum 8 character length', () => {
  assert.equal(validatePasswordInput('short'), 'Passcode must be between 8 and 128 characters.');
  assert.equal(validatePasswordInput('longenough1'), null);
});

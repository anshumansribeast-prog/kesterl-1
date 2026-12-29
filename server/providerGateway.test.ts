import assert from 'node:assert/strict';
import { test } from 'node:test';
import { estimateTokens } from './providerGateway.ts';

test('estimateTokens produces a conservative non-zero estimate', () => {
  assert.equal(estimateTokens(''), 1);
  assert.equal(estimateTokens('abcd'), 1);
  assert.equal(estimateTokens('abcde'), 2);
});

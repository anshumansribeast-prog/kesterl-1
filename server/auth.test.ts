import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { issueSessionToken, revokeSessionToken, verifySessionToken } from './auth.ts';

describe('server/auth session persistence', () => {
  it('issues, verifies, and revokes signed session tokens cleanly', () => {
    const token = issueSessionToken({
      id: 'usr-test-123',
      name: 'Test User',
      email: 'test@example.com',
      role: 'user',
      authProvider: 'local',
      createdAt: '2026-12-02T00:00:00.000Z',
    });

    const verified = verifySessionToken(token);
    assert.ok(verified);
    assert.equal(verified.user.id, 'usr-test-123');
    assert.equal(verified.user.email, 'test@example.com');
    assert.equal(verified.user.role, 'user');

    revokeSessionToken(token);
    assert.equal(verifySessionToken(token), null);
  });
});

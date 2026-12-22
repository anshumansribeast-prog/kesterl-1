import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractConversationIdFromPathname,
  normalizeLegacyPathnameToHash,
  pathForView,
  resolveViewFromPathname,
} from './routes';

test('pathForView maps workspace views and encodes conversation ids cleanly', () => {
  assert.equal(pathForView('knowledge'), '/knowledge');
  assert.equal(pathForView('chat'), '/chat');
  assert.equal(pathForView('chat', 'conv-123'), '/chat/conv-123');
  assert.equal(pathForView('chat', 'conv with space'), '/chat/conv%20with%20space');
  assert.equal(pathForView('memory'), '/memory');
  assert.equal(pathForView('projects'), '/projects');
  assert.equal(pathForView('audits'), '/audits');
  assert.equal(pathForView('greetings'), '/greetings');
  assert.equal(pathForView('studio'), '/studio');
  assert.equal(pathForView('settings'), '/settings');
});

test('resolveViewFromPathname defaults to knowledge center and enforces admin gating', () => {
  assert.equal(resolveViewFromPathname('/', false), 'knowledge');
  assert.equal(resolveViewFromPathname('/knowledge', false), 'knowledge');
  assert.equal(resolveViewFromPathname('/chat', false), 'chat');
  assert.equal(resolveViewFromPathname('/chat/conv-abc', false), 'chat');
  assert.equal(resolveViewFromPathname('/memory/', false), 'memory');
  assert.equal(resolveViewFromPathname('/studio', false), 'studio');
  assert.equal(resolveViewFromPathname('/video', false), 'studio');
  assert.equal(resolveViewFromPathname('/audits', false), 'knowledge');
  assert.equal(resolveViewFromPathname('/audits', true), 'audits');
  assert.equal(resolveViewFromPathname('/greetings', false), 'knowledge');
  assert.equal(resolveViewFromPathname('/greetings/', true), 'greetings');
  assert.equal(resolveViewFromPathname('/unknown-path', true), 'knowledge');
});

test('extractConversationIdFromPathname extracts and decodes chat id', () => {
  assert.equal(extractConversationIdFromPathname('/chat/conv-123'), 'conv-123');
  assert.equal(extractConversationIdFromPathname('/chat/conv%20abc/'), 'conv abc');
  assert.equal(extractConversationIdFromPathname('/chat'), null);
  assert.equal(extractConversationIdFromPathname('/memory'), null);
});

test('normalizeLegacyPathnameToHash upgrades non-hash workspace paths to hash URLs', () => {
  assert.equal(normalizeLegacyPathnameToHash('/memory', ''), '/#/memory');
  assert.equal(normalizeLegacyPathnameToHash('/knowledge', ''), '/#/knowledge');
  assert.equal(normalizeLegacyPathnameToHash('/audits/', ''), '/#/audits');
  assert.equal(normalizeLegacyPathnameToHash('/chat/conv-1', ''), '/#/chat/conv-1');
  assert.equal(normalizeLegacyPathnameToHash('/login', ''), '/#/auth');
  assert.equal(normalizeLegacyPathnameToHash('/', ''), null);
  assert.equal(normalizeLegacyPathnameToHash('/memory', '#/chat'), null);
});

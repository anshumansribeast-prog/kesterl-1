import test from 'node:test';
import assert from 'node:assert/strict';
import type { ChatMessage } from '../src/types/assistant.ts';
import {
  isAuthorizedForTrainingChatCommand,
  shouldTreatAsWebsiteFollowUpEdit,
} from './chatRoutingGuards.ts';

function makeMsg(
  role: 'user' | 'assistant',
  content: string,
  withArtifact = false,
): ChatMessage {
  return {
    id: `m-${Math.random().toString(36).slice(2, 8)}`,
    role,
    content,
    createdAt: new Date().toISOString(),
    ...(withArtifact
      ? {
          artifact: {
            id: 'site-1',
            title: 'Test Site',
            html: '<!DOCTYPE html><html><body>Hello</body></html>',
            createdAt: new Date().toISOString(),
          },
        }
      : {}),
  };
}

test('shouldTreatAsWebsiteFollowUpEdit captures styling edits right after an artifact', () => {
  const history = [
    makeMsg('user', 'Build a bakery website'),
    makeMsg('assistant', 'Built your bakery website.', true),
  ];
  assert.equal(
    shouldTreatAsWebsiteFollowUpEdit({
      trimmed: 'Make it darker and change the button color',
      history,
    }),
    true,
  );
});

test('shouldTreatAsWebsiteFollowUpEdit ignores unrelated follow-up coding or account questions', () => {
  const history = [
    makeMsg('user', 'Build a bakery website'),
    makeMsg('assistant', 'Built your bakery website.', true),
    makeMsg('user', 'Explain HTTP headers'),
    makeMsg('assistant', 'HTTP headers carry metadata.', false),
  ];

  assert.equal(
    shouldTreatAsWebsiteFollowUpEdit({
      trimmed: 'How does header compression work in HTTP/2?',
      history,
    }),
    false,
  );

  assert.equal(
    shouldTreatAsWebsiteFollowUpEdit({
      trimmed: 'Update Python package using pip without breaking dependencies',
      history,
    }),
    false,
  );

  assert.equal(
    shouldTreatAsWebsiteFollowUpEdit({
      trimmed: 'Change my password settings in Linux',
      history,
    }),
    false,
  );
});

test('shouldTreatAsWebsiteFollowUpEdit still allows explicit website edit later in thread', () => {
  const history = [
    makeMsg('user', 'Build a bakery website'),
    makeMsg('assistant', 'Built your bakery website.', true),
    makeMsg('user', 'Thanks! Also what is yeast?'),
    makeMsg('assistant', 'Yeast is a microorganism.', false),
  ];

  assert.equal(
    shouldTreatAsWebsiteFollowUpEdit({
      trimmed: 'Update the website template navbar and hero section',
      history,
    }),
    true,
  );
});

test('isAuthorizedForTrainingChatCommand restricts training chat commands strictly to admins', () => {
  assert.equal(isAuthorizedForTrainingChatCommand(false), false);
  assert.equal(isAuthorizedForTrainingChatCommand(true), true);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  HTML_REMOVE_FOLLOWUP_DELAY_MS,
  isConfirmRemoveHtmlReply,
  isDeclineRemoveHtmlReply,
} from './htmlArtifactRemoval.ts';

test('HTML_REMOVE_FOLLOWUP_DELAY_MS is exactly 10 seconds', () => {
  assert.equal(HTML_REMOVE_FOLLOWUP_DELAY_MS, 10_000);
});

test('isConfirmRemoveHtmlReply matches clear affirmative replies and rejects unrelated text', () => {
  for (const reply of [
    'yes',
    'Yes!',
    'yeah please',
    'yes remove it',
    'remove the html file',
    'delete it',
    'haan hata do',
    'sure remove',
  ]) {
    assert.equal(isConfirmRemoveHtmlReply(reply), true, `Expected "${reply}" to confirm`);
  }

  for (const reply of [
    '',
    'no',
    'keep it',
    'ok',
    'build a website about space',
    'yes, please explain how HTML tables work in detail',
  ]) {
    assert.equal(isConfirmRemoveHtmlReply(reply), false, `Expected "${reply}" NOT to confirm`);
  }
});

test('isDeclineRemoveHtmlReply matches decline replies cleanly', () => {
  for (const reply of ['no', 'Nope!', 'keep it', "don't remove", 'cancel', 'nahi', 'mat hatao']) {
    assert.equal(isDeclineRemoveHtmlReply(reply), true, `Expected "${reply}" to decline`);
  }
  assert.equal(isDeclineRemoveHtmlReply('yes'), false);
  assert.equal(isDeclineRemoveHtmlReply('explain CSS flexbox'), false);
});

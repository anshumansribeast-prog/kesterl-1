import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTO_SCROLL_NEAR_BOTTOM_PX,
  distanceFromBottom,
  isNearBottom,
  resolveAutoScrollOnScroll,
  shouldAutoFollowStream,
} from './streamScroll.ts';

test('distanceFromBottom clamps negative overscroll values to 0', () => {
  assert.equal(
    distanceFromBottom({ scrollTop: 950, scrollHeight: 1000, clientHeight: 100 }),
    0,
  );
  assert.equal(
    distanceFromBottom({ scrollTop: 400, scrollHeight: 1000, clientHeight: 400 }),
    200,
  );
});

test('isNearBottom respects threshold for smart detach', () => {
  assert.equal(
    isNearBottom({
      scrollTop: 1000 - 400 - AUTO_SCROLL_NEAR_BOTTOM_PX,
      scrollHeight: 1000,
      clientHeight: 400,
    }),
    true,
  );
  assert.equal(
    isNearBottom({
      scrollTop: 1000 - 400 - (AUTO_SCROLL_NEAR_BOTTOM_PX + 1),
      scrollHeight: 1000,
      clientHeight: 400,
    }),
    false,
  );
});

test('resolveAutoScrollOnScroll detaches on scroll-up and re-attaches near bottom', () => {
  const scrolledUp = resolveAutoScrollOnScroll(
    { scrollTop: 200, scrollHeight: 1200, clientHeight: 500 },
    true,
  );
  assert.equal(scrolledUp.nearBottom, false);
  assert.equal(scrolledUp.userDetached, true);
  assert.equal(scrolledUp.shouldFollow, false);

  const returnedBottom = resolveAutoScrollOnScroll(
    { scrollTop: 680, scrollHeight: 1200, clientHeight: 500 },
    true,
  );
  assert.equal(returnedBottom.nearBottom, true);
  assert.equal(returnedBottom.userDetached, false);
  assert.equal(returnedBottom.shouldFollow, true);

  const unlockedAtBottom = resolveAutoScrollOnScroll(
    { scrollTop: 690, scrollHeight: 1200, clientHeight: 500 },
    false,
  );
  assert.equal(unlockedAtBottom.shouldFollow, false);
});

test('shouldAutoFollowStream requires both lock enabled and user not detached', () => {
  assert.equal(shouldAutoFollowStream({ autoScrollLocked: true, userDetached: false }), true);
  assert.equal(shouldAutoFollowStream({ autoScrollLocked: true, userDetached: true }), false);
  assert.equal(shouldAutoFollowStream({ autoScrollLocked: false, userDetached: false }), false);
});

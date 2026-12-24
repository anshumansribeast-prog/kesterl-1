import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePlanChargeUsd,
  detectCardBrand,
  evaluateTurnEntitlements,
  isValidLuhn,
  isValidUpiId,
  sanitizeAndTokenizePaymentMethod,
  validateExpiry,
} from './billingValidation';

test('isValidLuhn validates well-formed PANs and rejects bad check digits', () => {
  assert.equal(isValidLuhn('4242 4242 4242 4242'), true);
  assert.equal(isValidLuhn('4242 4242 4242 4243'), false);
  assert.equal(isValidLuhn('12345'), false);
  assert.equal(detectCardBrand('4242424242424242'), 'Visa');
  assert.equal(detectCardBrand('5555555555554444'), 'Mastercard');
});

test('validateExpiry enforces valid month/year and blocks past cards', () => {
  const refDate = new Date('2026-06-15T00:00:00Z');
  assert.equal(validateExpiry(12, 2028, refDate).valid, true);
  assert.equal(validateExpiry(6, 2026, refDate).valid, true);
  assert.equal(validateExpiry(5, 2026, refDate).valid, false);
  assert.equal(validateExpiry(13, 2028, refDate).valid, false);
});

test('isValidUpiId validates strict name@bank handles', () => {
  assert.equal(isValidUpiId('anshuman.vesper@okicici'), true);
  assert.equal(isValidUpiId('bad upi handle'), false);
  assert.equal(isValidUpiId('nohandle@'), false);
});

test('sanitizeAndTokenizePaymentMethod never retains raw card number or CVV', () => {
  const refDate = new Date('2026-06-15T00:00:00Z');
  const res = sanitizeAndTokenizePaymentMethod(
    'user-1',
    {
      type: 'card',
      cardNumber: '4242 4242 4242 4242',
      expiryMonth: '12',
      expiryYear: '2029',
      cvv: '739',
      holderName: 'Anshuman',
    },
    { isDefault: true, now: refDate },
  );

  assert.equal(res.ok, true);
  if (!res.ok) return;

  assert.equal(res.record.brand, 'Visa');
  assert.equal(res.record.last4, '4242');
  assert.equal(res.record.isDefault, true);
  const serialized = JSON.stringify(res.record);
  assert.equal(serialized.includes('4242424242424242'), false);
  assert.equal(serialized.includes('739'), false);
  assert.equal('cardNumber' in res.record, false);
  assert.equal('cvv' in res.record, false);
});

test('sanitizeAndTokenizePaymentMethod validates UPI & Wallet entries cleanly', () => {
  const upiRes = sanitizeAndTokenizePaymentMethod('user-2', {
    type: 'upi',
    upiId: 'Vesper.Pay@okaxis',
  });
  assert.equal(upiRes.ok, true);
  if (upiRes.ok) {
    assert.equal(upiRes.record.upiId, 'vesper.pay@okaxis');
    assert.equal(upiRes.record.label, 'UPI · vesper.pay@okaxis');
  }

  const badWallet = sanitizeAndTokenizePaymentMethod('user-2', {
    type: 'wallet',
    walletProvider: 'UnknownPay',
  });
  assert.equal(badWallet.ok, false);
});

test('computePlanChargeUsd returns exact monthly and annual tier prices', () => {
  assert.equal(computePlanChargeUsd('free', 'monthly'), 0);
  assert.equal(computePlanChargeUsd('pro', 'monthly'), 9);
  assert.equal(computePlanChargeUsd('pro', 'annual'), 86);
  assert.equal(computePlanChargeUsd('max', 'monthly'), 24);
  assert.equal(computePlanChargeUsd('max', 'annual'), 228);
});

test('evaluateTurnEntitlements gates Deep Think, non-1:1 ratios, and 2K HD export on Free', () => {
  const freeDeep = evaluateTurnEntitlements({
    planId: 'free',
    isAdmin: false,
    reasoningMode: 'deep',
  });
  assert.equal(freeDeep.allowed, false);
  assert.equal(freeDeep.code, 'PLAN_UPGRADE_REQUIRED');

  const freeWideImg = evaluateTurnEntitlements({
    planId: 'free',
    isAdmin: false,
    isImageRequest: true,
    aspectRatio: '16:9',
  });
  assert.equal(freeWideImg.allowed, false);
  assert.equal(freeWideImg.code, 'PLAN_UPGRADE_REQUIRED');

  const freeSquareImg = evaluateTurnEntitlements({
    planId: 'free',
    isAdmin: false,
    isImageRequest: true,
    aspectRatio: '1:1',
    quality: 'standard',
  });
  assert.equal(freeSquareImg.allowed, true);

  const proDeepWide = evaluateTurnEntitlements({
    planId: 'pro',
    isAdmin: false,
    reasoningMode: 'deep',
    isImageRequest: true,
    aspectRatio: '16:9',
    quality: 'hd',
  });
  assert.equal(proDeepWide.allowed, true);
});

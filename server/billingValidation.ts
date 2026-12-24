import crypto from 'node:crypto';
import type {
  BillingCycle,
  ImageAspectRatio,
  PaymentMethodRecord,
  PaymentMethodType,
  ReasoningEffort,
  SubscriptionTierId,
} from '../src/types/assistant.ts';
import { getSubscriptionPlanById } from '../src/utils/subscriptionPlans.ts';

export interface NewPaymentMethodInput {
  type: PaymentMethodType;
  cardNumber?: string;
  expiryMonth?: number | string;
  expiryYear?: number | string;
  cvv?: string;
  holderName?: string;
  upiId?: string;
  walletProvider?: 'Apple Pay' | 'Google Pay' | string;
}

export function normalizeDigits(raw: string): string {
  return raw.replace(/[\s-]+/g, '').trim();
}

export function isValidLuhn(cardNumber: string): boolean {
  const digits = normalizeDigits(cardNumber);
  if (!/^\d{13,19}$/.test(digits)) return false;
  let sum = 0;
  let alternate = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = Number(digits[i]);
    if (alternate) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alternate = !alternate;
  }
  return sum % 10 === 0;
}

export function detectCardBrand(cardNumber: string): string {
  const digits = normalizeDigits(cardNumber);
  if (/^4\d{12,18}$/.test(digits)) return 'Visa';
  if (/^(5[1-5]\d{14}|2(22[1-9]|2[3-9]\d|[3-6]\d{2}|7[01]\d|720)\d{12})$/.test(digits)) {
    return 'Mastercard';
  }
  if (/^3[47]\d{13}$/.test(digits)) return 'Amex';
  if (/^(60|65|81|82|508)\d+$/.test(digits)) return 'RuPay';
  if (/^6(?:011|5\d{2})\d{12}$/.test(digits)) return 'Discover';
  return 'Card';
}

export function validateExpiry(
  rawMonth: number | string | undefined,
  rawYear: number | string | undefined,
  nowDate: Date = new Date(),
): { valid: boolean; month?: number; year?: number; error?: string } {
  const month = Number(String(rawMonth ?? '').trim());
  let year = Number(String(rawYear ?? '').trim());
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    return { valid: false, error: 'Enter a valid expiry month (01–12).' };
  }
  if (!Number.isInteger(year) || year < 0) {
    return { valid: false, error: 'Enter a valid expiry year.' };
  }
  if (year < 100) {
    year += 2000;
  }
  if (year < 2024 || year > 2099) {
    return { valid: false, error: 'Enter a valid 4-digit expiry year.' };
  }
  const currentYear = nowDate.getUTCFullYear();
  const currentMonth = nowDate.getUTCMonth() + 1;
  if (year < currentYear || (year === currentYear && month < currentMonth)) {
    return { valid: false, error: 'This card has expired.' };
  }
  return { valid: true, month, year };
}

export function isValidUpiId(rawUpi: string): boolean {
  const trimmed = rawUpi.trim();
  return /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z]{2,32}$/.test(trimmed);
}

/**
 * Validates raw payment input in memory and produces a tokenized record.
 * Security contract: full card numbers (PAN) and CVV codes are NEVER retained.
 */
export function sanitizeAndTokenizePaymentMethod(
  userId: string,
  input: NewPaymentMethodInput,
  options?: { isDefault?: boolean; now?: Date },
): { ok: true; record: PaymentMethodRecord } | { ok: false; error: string } {
  const now = options?.now ?? new Date();
  const nowIso = now.toISOString();
  const type = input.type;

  if (type === 'card') {
    const digits = normalizeDigits(String(input.cardNumber || ''));
    if (!isValidLuhn(digits)) {
      return { ok: false, error: 'Card number failed validation. Check digits and try again.' };
    }
    const cvv = String(input.cvv || '').trim();
    const expectedCvvLen = detectCardBrand(digits) === 'Amex' ? 4 : 3;
    if (!new RegExp(`^\\d{${expectedCvvLen},4}$`).test(cvv)) {
      return { ok: false, error: `Enter a valid ${expectedCvvLen}-digit security code (CVV).` };
    }
    const expiry = validateExpiry(input.expiryMonth, input.expiryYear, now);
    if (!expiry.valid || !expiry.month || !expiry.year) {
      return { ok: false, error: expiry.error || 'Invalid card expiry.' };
    }
    const holderName = String(input.holderName || '').trim().slice(0, 80);
    if (holderName.length < 2) {
      return { ok: false, error: 'Cardholder name is required.' };
    }
    const brand = detectCardBrand(digits);
    const last4 = digits.slice(-4);
    const mm = String(expiry.month).padStart(2, '0');
    const yy = String(expiry.year).slice(-2);

    return {
      ok: true,
      record: {
        id: `pm-${crypto.randomUUID().slice(0, 10)}`,
        userId,
        type: 'card',
        label: `${brand} •••• ${last4} (${mm}/${yy})`,
        brand,
        last4,
        expiryMonth: expiry.month,
        expiryYear: expiry.year,
        holderName,
        isDefault: Boolean(options?.isDefault),
        createdAt: nowIso,
      },
    };
  }

  if (type === 'upi') {
    const upi = String(input.upiId || '').trim().toLowerCase();
    if (!isValidUpiId(upi)) {
      return { ok: false, error: 'Enter a valid UPI ID (for example, name@okicici).' };
    }
    const holderName = String(input.holderName || '').trim().slice(0, 80) || undefined;
    return {
      ok: true,
      record: {
        id: `pm-${crypto.randomUUID().slice(0, 10)}`,
        userId,
        type: 'upi',
        label: `UPI · ${upi}`,
        upiId: upi,
        ...(holderName ? { holderName } : {}),
        isDefault: Boolean(options?.isDefault),
        createdAt: nowIso,
      },
    };
  }

  if (type === 'wallet') {
    const rawProvider = String(input.walletProvider || '').trim();
    const walletProvider: 'Apple Pay' | 'Google Pay' =
      rawProvider === 'Apple Pay' ? 'Apple Pay' : rawProvider === 'Google Pay' ? 'Google Pay' : (null as never);
    if (!walletProvider) {
      return { ok: false, error: 'Select Apple Pay or Google Pay.' };
    }
    const holderName = String(input.holderName || '').trim().slice(0, 80) || undefined;
    return {
      ok: true,
      record: {
        id: `pm-${crypto.randomUUID().slice(0, 10)}`,
        userId,
        type: 'wallet',
        label: `${walletProvider} Wallet`,
        walletProvider,
        ...(holderName ? { holderName } : {}),
        isDefault: Boolean(options?.isDefault),
        createdAt: nowIso,
      },
    };
  }

  return { ok: false, error: 'Unsupported payment method type.' };
}

export function computePlanChargeUsd(
  planId: SubscriptionTierId,
  billingCycle: BillingCycle,
): number {
  const plan = getSubscriptionPlanById(planId);
  return billingCycle === 'annual' ? plan.priceAnnualUsd : plan.priceMonthlyUsd;
}

export interface EntitlementEvaluationInput {
  planId: SubscriptionTierId;
  isAdmin: boolean;
  reasoningMode?: ReasoningEffort;
  aspectRatio?: ImageAspectRatio;
  isImageRequest?: boolean;
  quality?: 'standard' | 'hd';
}

export interface EntitlementEvaluationResult {
  allowed: boolean;
  code?: 'PLAN_UPGRADE_REQUIRED';
  requiredPlan?: 'pro' | 'max';
  error?: string;
}

export function evaluateTurnEntitlements(
  input: EntitlementEvaluationInput,
): EntitlementEvaluationResult {
  if (input.isAdmin) {
    return { allowed: true };
  }
  const plan = getSubscriptionPlanById(input.planId);

  if (input.reasoningMode === 'deep' && !plan.allowDeepReasoning) {
    return {
      allowed: false,
      code: 'PLAN_UPGRADE_REQUIRED',
      requiredPlan: 'pro',
      error: 'Deep Think reasoning requires Pro ($9/mo) or Max ($24/mo). Switch to Fast/Balanced or upgrade your plan.',
    };
  }

  if (
    input.isImageRequest &&
    input.aspectRatio &&
    input.aspectRatio !== '1:1' &&
    !plan.allowAllAspectRatios
  ) {
    return {
      allowed: false,
      code: 'PLAN_UPGRADE_REQUIRED',
      requiredPlan: 'pro',
      error: `Custom aspect ratio ${input.aspectRatio} is included in Pro ($9/mo) and Max ($24/mo). Free supports 1:1 square artwork.`,
    };
  }

  if (input.isImageRequest && input.quality === 'hd' && !plan.allowHdExport) {
    return {
      allowed: false,
      code: 'PLAN_UPGRADE_REQUIRED',
      requiredPlan: 'pro',
      error: '2K HD Studio export requires Pro ($9/mo) or Max ($24/mo).',
    };
  }

  return { allowed: true };
}

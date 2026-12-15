import type {
  MaintenanceCoupon,
  MaintenanceRedemptionMode,
  ReferralRecord,
  SubscriptionRecord,
} from '../types';

export const REFERRAL_CODE_REGEX = /^[A-Z0-9-]{4,24}$/;

export function normalizeReferralCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 24);
}

export function isValidReferralCodeFormat(raw: string): boolean {
  const normalized = normalizeReferralCode(raw);
  return REFERRAL_CODE_REGEX.test(normalized);
}

/**
 * Generates a client's personal referral code using their First & Last initials
 * followed by the last 4 digits of the phone number they used to sign up.
 * Example: "Marley Aubain" + "(801) 555-1900" => "MA1900".
 */
export function generateClientReferralCode(
  fullName: string,
  phoneOrFallback: string,
  fallbackSeed = ''
): string {
  const cleanedWords = fullName
    .replace(/\(demo\)/gi, '')
    .trim()
    .split(/\s+/)
    .map((w) => w.replace(/[^a-zA-Z]/g, '').toUpperCase())
    .filter(Boolean);

  let initials = 'AD';
  if (cleanedWords.length >= 2) {
    initials = `${cleanedWords[0][0]}${cleanedWords[cleanedWords.length - 1][0]}`;
  } else if (cleanedWords.length === 1) {
    initials = cleanedWords[0].slice(0, 2).padEnd(2, 'X');
  }

  const phoneDigits = (phoneOrFallback || '').replace(/\D/g, '');
  let last4: string;
  if (phoneDigits.length >= 4) {
    last4 = phoneDigits.slice(-4);
  } else {
    // Deterministic 4-digit numeric fallback if signup phone hasn't been entered yet
    const seedStr = `${fullName}:${phoneOrFallback}:${fallbackSeed}`;
    let hash = 0;
    for (let i = 0; i < seedStr.length; i += 1) {
      hash = (hash * 31 + seedStr.charCodeAt(i)) % 10000;
    }
    last4 = String(Math.abs(hash)).padStart(4, '0');
  }

  return `${initials}${last4}`;
}

/**
 * A referral ONLY unlocks a free month of maintenance coupon once BOTH:
 * 1) The referred customer used the code on a quote and signed up (`signedUp`), AND
 * 2) Their website build has been accepted (`buildAccepted`).
 */
export function canUnlockReferralCoupon(referral: Pick<ReferralRecord, 'signedUp' | 'buildAccepted' | 'couponIssued'>): boolean {
  return Boolean(referral.signedUp && referral.buildAccepted && !referral.couponIssued);
}

export function determineRedemptionMode(
  subscription: SubscriptionRecord | null
): MaintenanceRedemptionMode {
  const hasActiveMaintenance = Boolean(
    subscription &&
      subscription.status === 'active' &&
      subscription.maintenanceStatus !== 'canceled'
  );
  return hasActiveMaintenance ? 'subscription_month_credit' : 'standalone_one_time_pass';
}

export function computeOneMonthExpiryDate(fromDate = new Date()): string {
  const expiry = new Date(fromDate.getTime());
  expiry.setDate(expiry.getDate() + 30);
  return expiry.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function redeemMaintenanceCouponRecord(params: {
  coupon: MaintenanceCoupon;
  subscription: SubscriptionRecord | null;
  requestNote?: string;
  now?: Date;
}): { ok: true; updated: MaintenanceCoupon } | { ok: false; error: string } {
  const { coupon, subscription, requestNote, now = new Date() } = params;
  if (coupon.status !== 'available') {
    return { ok: false, error: 'This maintenance coupon has already been redeemed.' };
  }

  const redemptionMode = determineRedemptionMode(subscription);
  const redeemedAt = now.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const validUntil = computeOneMonthExpiryDate(now);

  return {
    ok: true,
    updated: {
      ...coupon,
      status: 'redeemed',
      redemptionMode,
      requestNote: (requestNote || '').trim().slice(0, 300) || undefined,
      redeemedAt,
      validUntil,
    },
  };
}

export function computeRewardsSummary(
  referrals: ReferralRecord[],
  coupons: MaintenanceCoupon[]
) {
  const availableCoupons = coupons.filter((c) => c.status === 'available').length;
  const redeemedCoupons = coupons.filter((c) => c.status === 'redeemed').length;
  const pendingReferrals = referrals.filter((r) => r.status !== 'build_accepted').length;
  const acceptedReferrals = referrals.filter((r) => r.status === 'build_accepted').length;

  return {
    availableCoupons,
    redeemedCoupons,
    totalMonthsEarned: coupons.length,
    pendingReferrals,
    acceptedReferrals,
    totalReferrals: referrals.length,
  };
}

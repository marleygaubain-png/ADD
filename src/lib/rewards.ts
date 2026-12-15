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
 * Generates a deterministic, human-shareable referral code for a client account
 * based on their business name (or display name) and UID.
 */
export function generateClientReferralCode(
  businessOrDisplayName: string,
  uid: string
): string {
  const cleanedName = businessOrDisplayName
    .replace(/\(demo\)/gi, '')
    .replace(/[^a-zA-Z0-9]+/g, '')
    .toUpperCase()
    .slice(0, 6);
  const prefix = cleanedName.length >= 2 ? cleanedName : 'CLIENT';
  const cleanedUid = uid.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const suffix = cleanedUid.slice(-4).padStart(2, '0');
  return `ADD-${prefix}-${suffix}`.slice(0, 24);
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

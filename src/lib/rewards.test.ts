import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canUnlockReferralCoupon,
  computeRewardsSummary,
  determineRedemptionMode,
  generateClientReferralCode,
  isValidReferralCodeFormat,
  normalizeReferralCode,
  redeemMaintenanceCouponRecord,
} from './rewards';
import type { MaintenanceCoupon, ReferralRecord, SubscriptionRecord } from '../types';

test('generateClientReferralCode creates XX#### code from first/last initials and last 4 phone digits', () => {
  assert.equal(generateClientReferralCode('Marley Aubain', '(801) 555-1900'), 'MA1900');
  assert.equal(generateClientReferralCode('Alex Mercer', '801-555-4821'), 'AM4821');
  assert.equal(generateClientReferralCode('Jordan', '+1 (385) 555-7742'), 'JO7742');
  // Deterministic 4-digit fallback when phone is not provided yet
  const fallbackCode = generateClientReferralCode('Alex Mercer', '', 'demo_client_01');
  assert.match(fallbackCode, /^AM\d{4}$/);
  assert.equal(isValidReferralCodeFormat('MA1900'), true);
  assert.equal(normalizeReferralCode('  ma1900! '), 'MA1900');
  assert.equal(isValidReferralCodeFormat('ab'), false);
});

test('canUnlockReferralCoupon requires BOTH customer signup AND accepted site build', () => {
  assert.equal(
    canUnlockReferralCoupon({ signedUp: false, buildAccepted: false, couponIssued: false }),
    false
  );
  assert.equal(
    canUnlockReferralCoupon({ signedUp: true, buildAccepted: false, couponIssued: false }),
    false
  );
  assert.equal(
    canUnlockReferralCoupon({ signedUp: false, buildAccepted: true, couponIssued: false }),
    false
  );
  assert.equal(
    canUnlockReferralCoupon({ signedUp: true, buildAccepted: true, couponIssued: false }),
    true
  );
  // Prevent duplicate issuance
  assert.equal(
    canUnlockReferralCoupon({ signedUp: true, buildAccepted: true, couponIssued: true }),
    false
  );
});

test('redeemMaintenanceCouponRecord works both for subscribed clients and non-subscribed one-time coupon users', () => {
  const baseCoupon: MaintenanceCoupon = {
    id: 'cpn_01',
    ownerId: 'u1',
    code: 'FREE-MAINT-8821',
    referralCode: 'ADD-APEX-01',
    referredBusinessName: 'RidgeLine Exterior Co.',
    status: 'available',
    redemptionMode: 'none',
    createdAt: 'Dec 12, 2026',
  };

  // Case 1: Client has NO subscription (or canceled maintenance) -> One-time 30-day standalone coupon
  assert.equal(determineRedemptionMode(null), 'standalone_one_time_pass');
  const unsubscribedRedeem = redeemMaintenanceCouponRecord({
    coupon: baseCoupon,
    subscription: null,
    requestNote: 'Update holiday hours and seasonal pricing banner',
    now: new Date('2026-12-15T12:00:00Z'),
  });
  assert.equal(unsubscribedRedeem.ok, true);
  if (unsubscribedRedeem.ok) {
    assert.equal(unsubscribedRedeem.updated.status, 'redeemed');
    assert.equal(unsubscribedRedeem.updated.redemptionMode, 'standalone_one_time_pass');
    assert.ok(unsubscribedRedeem.updated.validUntil);
    assert.equal(
      unsubscribedRedeem.updated.requestNote,
      'Update holiday hours and seasonal pricing banner'
    );

    // Re-redeeming an already redeemed coupon is blocked
    const duplicate = redeemMaintenanceCouponRecord({
      coupon: unsubscribedRedeem.updated,
      subscription: null,
    });
    assert.equal(duplicate.ok, false);
  }

  // Case 2: Client has active maintenance subscription -> Credits 1 month of subscription billing
  const activeSub: SubscriptionRecord = {
    ownerId: 'u1',
    planId: 'outright_build',
    planName: 'The Outright Build',
    status: 'active',
    setupFee: 600,
    monthlyAmount: 100,
    maintenanceStatus: 'active',
    maintenanceMonthlyAmount: 100,
    billingEmail: 'test@example.com',
    cardBrand: 'Visa',
    cardLast4: '4242',
    gatewayMode: 'sandbox',
    sessionRef: 'ref_1',
    nextBillingDate: 'Jan 15, 2027',
  };
  assert.equal(determineRedemptionMode(activeSub), 'subscription_month_credit');
  const subscribedRedeem = redeemMaintenanceCouponRecord({
    coupon: baseCoupon,
    subscription: activeSub,
    now: new Date('2026-12-15T12:00:00Z'),
  });
  assert.equal(subscribedRedeem.ok, true);
  if (subscribedRedeem.ok) {
    assert.equal(subscribedRedeem.updated.redemptionMode, 'subscription_month_credit');
  }
});

test('computeRewardsSummary accurately tallies available, redeemed, and pending referral rewards', () => {
  const referrals: ReferralRecord[] = [
    {
      id: 'ref_1',
      referrerUid: 'u1',
      referralCode: 'ADD-APEX-01',
      referredBusinessName: 'Wasatch Detailing',
      status: 'build_accepted',
      signedUp: true,
      buildAccepted: true,
      couponIssued: true,
      createdAt: 'Dec 5, 2026',
    },
    {
      id: 'ref_2',
      referrerUid: 'u1',
      referralCode: 'ADD-APEX-01',
      referredBusinessName: 'Peak Roof Wash',
      status: 'signed_up',
      signedUp: true,
      buildAccepted: false,
      couponIssued: false,
      createdAt: 'Dec 14, 2026',
    },
  ];
  const coupons: MaintenanceCoupon[] = [
    {
      id: 'cpn_1',
      ownerId: 'u1',
      code: 'FREE-MAINT-1001',
      referralCode: 'ADD-APEX-01',
      referredBusinessName: 'Wasatch Detailing',
      status: 'available',
      redemptionMode: 'none',
      createdAt: 'Dec 10, 2026',
    },
  ];
  const summary = computeRewardsSummary(referrals, coupons);
  assert.equal(summary.availableCoupons, 1);
  assert.equal(summary.redeemedCoupons, 0);
  assert.equal(summary.totalMonthsEarned, 1);
  assert.equal(summary.pendingReferrals, 1);
  assert.equal(summary.acceptedReferrals, 1);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAINTENANCE_REWARD_DISCOUNTED_PRICE,
  MAINTENANCE_REWARD_DISCOUNT_PERCENT,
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
  assert.equal(
    canUnlockReferralCoupon({ signedUp: true, buildAccepted: true, couponIssued: true }),
    false
  );
});

test('redeemMaintenanceCouponRecord applies 50% off ($25 instead of $50/mo) for both subscribed and non-subscribed clients', () => {
  assert.equal(MAINTENANCE_REWARD_DISCOUNT_PERCENT, 50);
  assert.equal(MAINTENANCE_REWARD_DISCOUNTED_PRICE, 25);

  const baseCoupon: MaintenanceCoupon = {
    id: 'cpn_01',
    ownerId: 'u1',
    code: 'MAINT50-8821',
    referralCode: 'AM4821',
    referredBusinessName: 'RidgeLine Exterior Co.',
    discountPercent: 50,
    discountedPrice: 25,
    status: 'available',
    redemptionMode: 'none',
    createdAt: 'Dec 12, 2026',
  };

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
    assert.equal(unsubscribedRedeem.updated.discountPercent, 50);
    assert.equal(unsubscribedRedeem.updated.discountedPrice, 25);
    assert.equal(unsubscribedRedeem.updated.redemptionMode, 'standalone_one_time_pass');
    assert.ok(unsubscribedRedeem.updated.validUntil);
    assert.equal(
      unsubscribedRedeem.updated.requestNote,
      'Update holiday hours and seasonal pricing banner'
    );

    const duplicate = redeemMaintenanceCouponRecord({
      coupon: unsubscribedRedeem.updated,
      subscription: null,
    });
    assert.equal(duplicate.ok, false);
  }

  const activeSub: SubscriptionRecord = {
    ownerId: 'u1',
    planId: 'outright_build',
    planName: 'The Outright Build',
    status: 'active',
    setupFee: 600,
    monthlyAmount: 50,
    maintenanceStatus: 'active',
    maintenanceMonthlyAmount: 50,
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
    assert.equal(subscribedRedeem.updated.discountPercent, 50);
    assert.equal(subscribedRedeem.updated.discountedPrice, 25);
  }
});

test('computeRewardsSummary accurately tallies available, redeemed, and pending referral rewards', () => {
  const referrals: ReferralRecord[] = [
    {
      id: 'ref_1',
      referrerUid: 'u1',
      referralCode: 'AM4821',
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
      referralCode: 'AM4821',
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
      code: 'MAINT50-1001',
      referralCode: 'AM4821',
      referredBusinessName: 'Wasatch Detailing',
      discountPercent: 50,
      discountedPrice: 25,
      status: 'available',
      redemptionMode: 'none',
      createdAt: 'Dec 10, 2026',
    },
  ];
  const summary = computeRewardsSummary(referrals, coupons);
  assert.equal(summary.availableCoupons, 1);
  assert.equal(summary.redeemedCoupons, 0);
  assert.equal(summary.totalMonthsEarned, 1);
  assert.equal(summary.discountPercent, 50);
  assert.equal(summary.discountedPrice, 25);
  assert.equal(summary.pendingReferrals, 1);
  assert.equal(summary.acceptedReferrals, 1);
});

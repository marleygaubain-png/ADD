import test from 'node:test';
import assert from 'node:assert/strict';
import { computeContractProgress } from './contract';
import type { SubscriptionRecord } from '../types';

const baseSub: SubscriptionRecord = {
  ownerId: 'u_1',
  planId: 'growth_plan',
  planName: 'Zero-Down Growth Plan',
  status: 'active',
  setupFee: 150,
  monthlyAmount: 149,
  maintenanceStatus: 'included',
  maintenanceMonthlyAmount: 50,
  maintenancePostContractRate: 50,
  maintenanceFirstMonthFree: false,
  contractStartDate: 'Sep 15, 2026',
  contractEndDate: 'Sep 15, 2027',
  contractMonthsTotal: 12,
  selectedAddons: ['logo_3d', 'business_cards'],
  billingEmail: 'alex@example.com',
  cardBrand: 'Visa',
  cardLast4: '4242',
  gatewayMode: 'sandbox',
  sessionRef: 'sub_1',
  nextBillingDate: 'Jan 15, 2027',
  createdAt: 'Sep 15, 2026',
};

test('computeContractProgress calculates remaining months, days, and percent for 12-month contract', () => {
  const now = new Date('Dec 15, 2026');
  const progress = computeContractProgress(baseSub, now);
  assert.equal(progress.hasContract, true);
  assert.equal(progress.isComplete, false);
  assert.equal(progress.totalMonths, 12);
  assert.ok(progress.monthsRemaining >= 8 && progress.monthsRemaining <= 9);
  assert.ok(progress.percentComplete >= 20 && progress.percentComplete <= 30);
  assert.match(progress.remainingSummary, /month|day/);
  assert.match(progress.postContractSummary, /\$50\/month/);
});

test('computeContractProgress reports complete status after 12-month contract end date', () => {
  const now = new Date('Oct 1, 2027');
  const progress = computeContractProgress(baseSub, now);
  assert.equal(progress.isComplete, true);
  assert.equal(progress.monthsRemaining, 0);
  assert.equal(progress.daysRemaining, 0);
  assert.equal(progress.percentComplete, 100);
  assert.match(progress.remainingSummary, /Complete/i);
});

test('computeContractProgress reports owned outright for outright_build plans', () => {
  const outright: SubscriptionRecord = {
    ...baseSub,
    planId: 'outright_build',
    planName: 'The Outright Build',
    monthlyAmount: 100,
    maintenanceStatus: 'active',
  };
  const progress = computeContractProgress(outright, new Date('Dec 15, 2026'));
  assert.equal(progress.hasContract, false);
  assert.equal(progress.endDateLabel, 'Owned Outright');
  assert.match(progress.remainingSummary, /No Contract Lock-In/);
});

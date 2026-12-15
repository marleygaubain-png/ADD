import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INCLUDED_DOMAIN_MAX_ANNUAL,
  calculateEarlyCancellationPayoff,
  computeContractProgress,
  getBuildStageDisplay,
} from './contract.ts';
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
  monthsPaid: 3,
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
  assert.match(progress.postContractSummary, /\$50\/mo/);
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
    monthlyAmount: 50,
    maintenanceStatus: 'active',
  };
  const progress = computeContractProgress(outright, new Date('Dec 15, 2026'));
  assert.equal(progress.hasContract, false);
  assert.equal(progress.endDateLabel, 'Owned Outright');
  assert.match(progress.remainingSummary, /No Contract Lock-In/);
});

test('calculateEarlyCancellationPayoff enforces full remaining contract balance during 12-month term', () => {
  const now = new Date('Dec 15, 2026');
  const payoff = calculateEarlyCancellationPayoff(baseSub, now);
  assert.equal(payoff.requiresFullPayoff, true);
  assert.equal(payoff.canCancelMaintenanceAnytime, false);
  assert.equal(payoff.totalContractAmount, 149 * 12);
  assert.equal(payoff.monthsPaid, 3);
  assert.equal(payoff.remainingMonths, 9);
  assert.equal(payoff.amountPaidSoFar, 149 * 3);
  assert.equal(payoff.remainingBalance, 149 * 9);
  assert.equal(INCLUDED_DOMAIN_MAX_ANNUAL, 50);

  // After 12-month contract ends, maintenance can be canceled anytime with $0 payoff
  const afterTerm = calculateEarlyCancellationPayoff(baseSub, new Date('Oct 1, 2027'));
  assert.equal(afterTerm.requiresFullPayoff, false);
  assert.equal(afterTerm.remainingBalance, 0);
  assert.equal(afterTerm.canCancelMaintenanceAnytime, true);
});

test('getBuildStageDisplay gates build stages until accepted and formats queue position', () => {
  const pending = getBuildStageDisplay({ buildAccepted: false, buildStage: 'queued', queuePosition: 2 });
  assert.equal(pending.stage, 'awaiting_acceptance');
  assert.equal(pending.isAccepted, false);

  const queued = getBuildStageDisplay({ buildAccepted: true, buildStage: 'queued', queuePosition: 3 });
  assert.equal(queued.stage, 'queued');
  assert.equal(queued.stepIndex, 1);
  assert.match(queued.label, /Position #3/);

  const qa = getBuildStageDisplay({ buildAccepted: true, buildStage: 'finalizing_qa' });
  assert.equal(qa.stepIndex, 3);
  assert.match(qa.label, /Bugs & Issues/);

  const published = getBuildStageDisplay({ buildAccepted: true, buildStage: 'published' });
  assert.equal(published.stepIndex, 5);
});

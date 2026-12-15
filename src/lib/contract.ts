import type { SubscriptionRecord } from '../types';

export interface ContractProgress {
  hasContract: boolean;
  isComplete: boolean;
  totalMonths: number;
  monthsElapsed: number;
  monthsRemaining: number;
  daysRemaining: number;
  percentComplete: number;
  startDateLabel: string;
  endDateLabel: string;
  remainingSummary: string;
  postContractSummary: string;
}

function parseDateSafe(input?: string): Date | null {
  if (!input) return null;
  const parsed = new Date(input);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function formatShortDate(date: Date): string {
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function addMonthsToDate(start: Date, months: number): Date {
  const result = new Date(start.getTime());
  result.setMonth(result.getMonth() + months);
  return result;
}

/**
 * Computes remaining contract length and progress for a client's ADD subscription.
 * - Growth Plan: 12-month contract ($149/mo with maintenance included) -> $50/mo after.
 * - Outright Build: Owned outright, no contract lock-in.
 */
export function computeContractProgress(
  subscription: SubscriptionRecord | null,
  now = new Date()
): ContractProgress {
  if (!subscription) {
    return {
      hasContract: false,
      isComplete: false,
      totalMonths: 0,
      monthsElapsed: 0,
      monthsRemaining: 0,
      daysRemaining: 0,
      percentComplete: 0,
      startDateLabel: 'Not started',
      endDateLabel: '—',
      remainingSummary: 'No active plan',
      postContractSummary: 'Choose a launch plan in Contract & Billing to activate your account.',
    };
  }

  if (subscription.planId === 'outright_build') {
    const start = parseDateSafe(subscription.contractStartDate || subscription.createdAt) || now;
    return {
      hasContract: false,
      isComplete: true,
      totalMonths: 0,
      monthsElapsed: 0,
      monthsRemaining: 0,
      daysRemaining: 0,
      percentComplete: 100,
      startDateLabel: formatShortDate(start),
      endDateLabel: 'Owned Outright',
      remainingSummary: 'No Contract Lock-In · 100% Owned',
      postContractSummary:
        subscription.maintenanceStatus === 'canceled'
          ? 'Month 1 bug fixes FREE · Optional $100/mo maintenance currently paused.'
          : 'Month 1 bug fixes FREE · Optional $100/mo maintenance active (cancel anytime).',
    };
  }

  const totalMonths =
    typeof subscription.contractMonthsTotal === 'number' && subscription.contractMonthsTotal > 0
      ? subscription.contractMonthsTotal
      : 12;

  const startDate = parseDateSafe(subscription.contractStartDate || subscription.createdAt) || now;
  const endDate =
    parseDateSafe(subscription.contractEndDate) || addMonthsToDate(startDate, totalMonths);

  const totalMs = Math.max(1, endDate.getTime() - startDate.getTime());
  const remainingMs = Math.max(0, endDate.getTime() - now.getTime());
  const elapsedMs = Math.max(0, Math.min(totalMs, now.getTime() - startDate.getTime()));

  const totalDaysRemaining = Math.ceil(remainingMs / (1000 * 60 * 60 * 24));
  const isComplete = remainingMs <= 0;

  let monthsRemaining = 0;
  let extraDays = 0;
  if (!isComplete) {
    monthsRemaining = Math.floor(totalDaysRemaining / 30.4375);
    extraDays = Math.max(0, Math.round(totalDaysRemaining - monthsRemaining * 30.4375));
    if (monthsRemaining > totalMonths) {
      monthsRemaining = totalMonths;
      extraDays = 0;
    }
  }

  const monthsElapsed = isComplete
    ? totalMonths
    : Math.max(1, Math.min(totalMonths, totalMonths - monthsRemaining));
  const percentComplete = isComplete
    ? 100
    : Math.max(0, Math.min(100, Math.round((elapsedMs / totalMs) * 100)));

  const postRate =
    typeof subscription.maintenancePostContractRate === 'number'
      ? subscription.maintenancePostContractRate
      : 50;

  let remainingSummary: string;
  if (isComplete) {
    remainingSummary = '12-Month Contract Complete';
  } else if (monthsRemaining > 0 && extraDays > 0) {
    remainingSummary = `${monthsRemaining} ${monthsRemaining === 1 ? 'month' : 'months'}, ${extraDays} ${extraDays === 1 ? 'day' : 'days'} left`;
  } else if (monthsRemaining > 0) {
    remainingSummary = `${monthsRemaining} ${monthsRemaining === 1 ? 'month' : 'months'} left`;
  } else {
    remainingSummary = `${totalDaysRemaining} ${totalDaysRemaining === 1 ? 'day' : 'days'} left`;
  }

  return {
    hasContract: true,
    isComplete,
    totalMonths,
    monthsElapsed,
    monthsRemaining,
    daysRemaining: totalDaysRemaining,
    percentComplete,
    startDateLabel: formatShortDate(startDate),
    endDateLabel: formatShortDate(endDate),
    remainingSummary,
    postContractSummary: isComplete
      ? subscription.maintenanceStatus === 'canceled'
        ? 'Contract completed · Post-contract maintenance canceled.'
        : `Contract completed · Continuing at $${postRate}/month maintenance until canceled.`
      : `Maintenance included all ${totalMonths} months · Continues at $${postRate}/month after ${formatShortDate(endDate)} until canceled.`,
  };
}

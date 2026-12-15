import type { BuildPipelineStage, SubscriptionRecord } from '../types';

export const INCLUDED_DOMAIN_MAX_ANNUAL = 50;

export interface BuildStageMeta {
  id: BuildPipelineStage;
  label: string;
  shortLabel: string;
  description: string;
  stepIndex: number; // 0 = awaiting acceptance, 1..5 = active accepted pipeline
}

export const BUILD_PIPELINE_STAGES: BuildStageMeta[] = [
  {
    id: 'queued',
    label: 'In Build Queue',
    shortLabel: 'In Queue',
    description: 'Build accepted and placed in the production schedule.',
    stepIndex: 1,
  },
  {
    id: 'build_started',
    label: 'Build Started',
    shortLabel: 'Build Started',
    description: 'Engineering your custom website, booking engine, and brand layout.',
    stepIndex: 2,
  },
  {
    id: 'finalizing_qa',
    label: 'Finalizing Build for Bugs & Issues',
    shortLabel: 'Finalizing QA',
    description: 'Testing responsive layouts, forms, speed, and fixing any edge cases.',
    stepIndex: 3,
  },
  {
    id: 'completed',
    label: 'Build Completed',
    shortLabel: 'Completed',
    description: 'All pages and features finished and ready for final domain launch.',
    stepIndex: 4,
  },
  {
    id: 'published',
    label: 'Published & Live',
    shortLabel: 'Published',
    description: 'Your website is live on your custom domain with SSL & monitoring.',
    stepIndex: 5,
  },
];

export function isValidBuildPipelineStage(raw: string): raw is BuildPipelineStage {
  return (
    raw === 'awaiting_acceptance' ||
    BUILD_PIPELINE_STAGES.some((stage) => stage.id === raw)
  );
}

export function getBuildStageDisplay(params: {
  buildAccepted?: boolean;
  buildStage?: BuildPipelineStage;
  queuePosition?: number;
}): {
  stage: BuildPipelineStage;
  label: string;
  detail: string;
  stepIndex: number;
  totalSteps: number;
  isAccepted: boolean;
} {
  if (!params.buildAccepted || !params.buildStage || params.buildStage === 'awaiting_acceptance') {
    return {
      stage: 'awaiting_acceptance',
      label: 'Awaiting Owner Build Acceptance',
      detail:
        'Contract signed & autopay on file. Aubain Design and Digital is reviewing your kickoff details to assign your queue position.',
      stepIndex: 0,
      totalSteps: 5,
      isAccepted: false,
    };
  }

  const found =
    BUILD_PIPELINE_STAGES.find((s) => s.id === params.buildStage) || BUILD_PIPELINE_STAGES[0];
  const pos =
    typeof params.queuePosition === 'number' && params.queuePosition >= 1
      ? Math.floor(params.queuePosition)
      : 1;

  if (found.id === 'queued') {
    return {
      stage: 'queued',
      label: `In Build Queue — Position #${pos}`,
      detail: `Your project is #${pos} in the ADD production queue. You'll be notified the moment engineering starts.`,
      stepIndex: found.stepIndex,
      totalSteps: 5,
      isAccepted: true,
    };
  }

  return {
    stage: found.id,
    label: found.label,
    detail: found.description,
    stepIndex: found.stepIndex,
    totalSteps: 5,
    isAccepted: true,
  };
}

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

export interface EarlyCancellationPayoff {
  hasContract: boolean;
  isComplete: boolean;
  totalMonths: number;
  monthsPaid: number;
  remainingMonths: number;
  monthlyRate: number;
  totalContractAmount: number;
  amountPaidSoFar: number;
  remainingBalance: number;
  requiresFullPayoff: boolean;
  canCancelMaintenanceAnytime: boolean;
  summary: string;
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
 * - Growth Plan: 12-month contract ($149/mo with maintenance included) -> $50/mo after (cancelable anytime post-contract).
 * - Outright Build: Owned outright, no 12-month lock-in.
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
      postContractSummary: 'Your contract details will appear once your onboarding is finalized.',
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
          ? 'Month 1 bug fixes FREE · Optional $50/mo maintenance currently canceled.'
          : 'Month 1 bug fixes FREE · Optional $50/mo maintenance active (cancel anytime).',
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
  const isComplete = remainingMs <= 0 || Boolean(subscription.earlyCanceledAt);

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
  if (subscription.earlyCanceledAt) {
    remainingSummary = '12-Month Contract Paid in Full (Early Buyout)';
  } else if (isComplete) {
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
        ? 'Contract fulfilled · Post-contract maintenance canceled.'
        : `Contract fulfilled · Continuing at $${postRate}/month maintenance (cancel anytime).`
      : `12-month autopay contract (early cancellation requires paying remaining balance in full) · $${postRate}/mo maintenance cancelable anytime after ${formatShortDate(endDate)}.`,
  };
}

/**
 * Calculates the mandatory remaining contract payoff balance if a client requests early cancellation
 * on a 12-Month Growth Plan contract.
 * Rule: Early cancellation during the 12-month contract requires paying the full remaining contract
 * balance (total 12-month contract value minus payments already made). Once out of contract, the
 * $50/month maintenance plan may be canceled at any time.
 */
export function calculateEarlyCancellationPayoff(
  subscription: SubscriptionRecord | null,
  now = new Date()
): EarlyCancellationPayoff {
  if (!subscription || subscription.planId !== 'growth_plan') {
    return {
      hasContract: false,
      isComplete: true,
      totalMonths: 0,
      monthsPaid: 0,
      remainingMonths: 0,
      monthlyRate: subscription?.monthlyAmount || 0,
      totalContractAmount: 0,
      amountPaidSoFar: 0,
      remainingBalance: 0,
      requiresFullPayoff: false,
      canCancelMaintenanceAnytime: true,
      summary: 'No 12-month contract balance owed. Optional $50/month maintenance can be canceled anytime.',
    };
  }

  const progress = computeContractProgress(subscription, now);
  const totalMonths = progress.totalMonths || 12;
  const monthlyRate =
    typeof subscription.monthlyAmount === 'number' && subscription.monthlyAmount > 0
      ? subscription.monthlyAmount
      : 149;
  const totalContractAmount = Number((monthlyRate * totalMonths).toFixed(2));

  if (progress.isComplete || subscription.earlyCanceledAt) {
    return {
      hasContract: true,
      isComplete: true,
      totalMonths,
      monthsPaid: totalMonths,
      remainingMonths: 0,
      monthlyRate,
      totalContractAmount,
      amountPaidSoFar: totalContractAmount,
      remainingBalance: 0,
      requiresFullPayoff: false,
      canCancelMaintenanceAnytime: true,
      summary:
        'Your 12-month contract obligation is fulfilled in full. Ongoing $50/month maintenance can be canceled anytime.',
    };
  }

  const rawMonthsPaid =
    typeof subscription.monthsPaid === 'number'
      ? subscription.monthsPaid
      : Math.max(0, totalMonths - progress.monthsRemaining);
  const monthsPaid = Math.max(0, Math.min(totalMonths, Math.floor(rawMonthsPaid)));
  const remainingMonths = Math.max(0, totalMonths - monthsPaid);
  const amountPaidSoFar = Number((monthsPaid * monthlyRate).toFixed(2));
  const remainingBalance = Number(Math.max(0, totalContractAmount - amountPaidSoFar).toFixed(2));

  return {
    hasContract: true,
    isComplete: remainingMonths === 0,
    totalMonths,
    monthsPaid,
    remainingMonths,
    monthlyRate,
    totalContractAmount,
    amountPaidSoFar,
    remainingBalance,
    requiresFullPayoff: remainingBalance > 0,
    canCancelMaintenanceAnytime: remainingBalance === 0,
    summary: `Canceling before ${progress.endDateLabel} requires paying the remaining ${remainingMonths} ${
      remainingMonths === 1 ? 'month' : 'months'
    } in full ($${remainingBalance.toFixed(2)} remaining of $${totalContractAmount.toFixed(2)} total contract).`,
  };
}

import type {
  AddonId,
  EmailAutomationRule,
  PlanId,
  SiteMediaCategory,
} from '../types';
import {
  MAINTENANCE_MONTHLY_RATE,
  PACKAGE_ADDONS_MAP,
  PLANS,
  calculateCheckoutTotals,
  normalizeAddonIds,
} from './pricing';

export const SITE_MEDIA_CATEGORIES: Array<{
  id: SiteMediaCategory;
  label: string;
  shortLabel: string;
}> = [
  { id: 'hero', label: 'Hero Banner & Backgrounds', shortLabel: 'Hero' },
  { id: 'logo', label: 'Brand Logo & Icons', shortLabel: 'Logo' },
  { id: 'gallery', label: 'Service Gallery / Before & After', shortLabel: 'Gallery' },
  { id: 'team', label: 'Team, Shop & Truck Photos', shortLabel: 'Team / Fleet' },
  { id: 'promo', label: 'Promo & Offer Graphics', shortLabel: 'Promo' },
];

export function isValidSiteMediaCategory(raw: string): raw is SiteMediaCategory {
  return SITE_MEDIA_CATEGORIES.some((c) => c.id === raw);
}

export function createDefaultEmailAutomationRules(nowLabel = 'Dec 15, 2026'): EmailAutomationRule[] {
  return [
    {
      id: 'inquiry_received',
      name: 'Instant Inquiry Auto-Reply',
      description:
        'Automatically emails every new lead right after they submit a project quote inquiry.',
      enabled: true,
      subjectTemplate: 'We received your quote inquiry for {{businessName}} — Aubain Design & Digital',
      bodyTemplate:
        'Hi {{contactName}},\n\nThanks for requesting a custom website & booking system quote for {{businessName}} ({{baseCity}}). We reviewed your {{planName}} estimate ({{setupTotal}} setup · {{monthlyTotal}}/mo) and will send your tailored proposal link shortly.\n\nBest,\nMarley Aubain\nAubain Design and Digital (ADD)',
      updatedAt: nowLabel,
    },
    {
      id: 'quote_sent',
      name: 'Custom Quote & Proposal Ready',
      description:
        'Sends the client their personalized proposal link with exact pricing, add-ons, and 1-click acceptance.',
      enabled: true,
      subjectTemplate: 'Your Custom Website Proposal for {{businessName}} is Ready',
      bodyTemplate:
        'Hi {{contactName}},\n\nYour custom ADD website proposal for {{businessName}} is ready to review:\n• Plan: {{planName}}\n• Quoted Setup & Add-Ons: {{setupTotal}}\n• Monthly Rate: {{monthlyTotal}}/mo\n• Maintenance: Flat $50/mo across the board (Month 1 free on Outright; included all 12 months on Growth Plan)\n\nReview & Accept Proposal here: {{proposalUrl}}\n\nReply anytime with questions!\n— Marley Aubain, ADD',
      updatedAt: nowLabel,
    },
    {
      id: 'contract_esign',
      name: 'Automated 12-Month Contract for E-Signature',
      description:
        'Automatically fires as soon as a 12-Month Growth Plan proposal is accepted so the client can digitally sign immediately.',
      enabled: true,
      subjectTemplate: 'Action Required: Digital 12-Month Service Agreement for {{businessName}}',
      bodyTemplate:
        'Hi {{contactName}},\n\nThank you for accepting your {{businessName}} proposal! Since you selected the 12-Month Zero-Down Growth Plan ({{setupTotal}} setup + {{monthlyTotal}}/mo for 12 months, maintenance included, then $50/mo until canceled), your agreement is ready for digital signature.\n\nSign your 12-month contract here: {{contractUrl}}\n\nOnce signed, we kick off your custom build immediately.\n— Marley Aubain, ADD',
      updatedAt: nowLabel,
    },
    {
      id: 'build_kickoff',
      name: 'Client Accepted & Build Kickoff',
      description:
        'Welcomes newly accepted clients and shares next steps for content uploads and their My Account portal.',
      enabled: true,
      subjectTemplate: 'Welcome to ADD — Your {{businessName}} Build is Officially Underway!',
      bodyTemplate:
        'Hi {{contactName}},\n\nYour account for {{businessName}} is officially accepted and our team has opened your dedicated build workspace. You can check your contract countdown, uploaded brand files, and message us directly anytime inside My Account.\n\n— Marley Aubain, Aubain Design and Digital (ADD)',
      updatedAt: nowLabel,
    },
  ];
}

export function renderEmailTemplate(
  template: string,
  variables: Record<string, string | number | undefined>
): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    const value = variables[key];
    if (value === undefined || value === null) return '';
    return String(value);
  });
}

export function estimateInquiryQuote(params: {
  planId: PlanId;
  addonIds?: AddonId[];
  applyLaunchCode?: boolean;
}) {
  const normalizedAddons = normalizeAddonIds(params.addonIds);
  const totals = calculateCheckoutTotals({
    planId: params.planId,
    addonIds: normalizedAddons,
    includeMaintenance: true,
    applyLaunchCode: params.applyLaunchCode !== false,
  });

  const plan = PLANS[params.planId];
  const addonLabels = normalizedAddons.map((id) => PACKAGE_ADDONS_MAP[id].shortName);

  return {
    planId: params.planId,
    planName: plan.name,
    selectedAddons: normalizedAddons,
    addonSummary: addonLabels.join(', '),
    estimatedSetup: totals.dueToday,
    estimatedMonthly: totals.monthlyAmount,
    maintenanceMonthlyRate: MAINTENANCE_MONTHLY_RATE,
  };
}

export function buildTwelveMonthContractTerms(params: {
  businessName: string;
  clientName: string;
  setupFee: number;
  monthlyAmount: number;
  startDate: string;
  endDate: string;
  addonNames: string[];
  scopeSummary?: string;
}): string {
  const addonsLine =
    params.addonNames.length > 0 ? params.addonNames.join(', ') : 'Core Website & Booking Platform';
  const scopeLine = params.scopeSummary?.trim()
    ? params.scopeSummary.trim()
    : 'Custom quoting & booking website engineered by Aubain Design and Digital (ADD).';

  return [
    `12-MONTH WEBSITE & DIGITAL PLATFORM SERVICE AGREEMENT`,
    `Provider: Aubain Design and Digital (ADD)`,
    `Client: ${params.businessName} (Authorized Representative: ${params.clientName})`,
    `Contract Term: 12 Months (${params.startDate} through ${params.endDate})`,
    ``,
    `1. SCOPE & DELIVERABLES`,
    `ADD will design, build, host, and maintain a custom quoting and booking website for ${params.businessName}.`,
    `Included Add-Ons / Deliverables: ${addonsLine}.`,
    `Project Scope Notes: ${scopeLine}`,
    ``,
    `2. INVESTMENT & PAYMENT SCHEDULE`,
    `• One-Time Setup & Selected Add-Ons Due at Launch Kickoff: $${params.setupFee.toFixed(2)}`,
    `• Monthly 12-Month Contract Fee: $${params.monthlyAmount.toFixed(2)}/month for 12 consecutive months.`,
    `• Website Maintenance ($${MAINTENANCE_MONTHLY_RATE}/month value) including hosting, security updates, bug fixes, and routine content edits is INCLUDED throughout all 12 contract months.`,
    ``,
    `3. POST-CONTRACT MAINTENANCE`,
    `Upon completion of Month 12 (${params.endDate}), website hosting and ongoing maintenance automatically continue at our flat $${MAINTENANCE_MONTHLY_RATE}/month rate on a month-to-month basis until canceled anytime by Client.`,
    ``,
    `4. DIGITAL SIGNATURE & AUTHORIZATION`,
    `By signing digitally below, Client agrees to the 12-month Zero-Down Growth Plan terms above and authorizes ADD to begin engineering and onboarding immediately.`,
  ].join('\n');
}

export function validateContractSignature(input: {
  signerName: string;
  agreedToTerms: boolean;
  signatureDataUrl?: string;
}): { valid: boolean; error?: string } {
  const cleanName = (input.signerName || '').trim();
  if (cleanName.length < 2 || cleanName.length > 100) {
    return { valid: false, error: 'Enter your full legal name (2–100 characters) to sign.' };
  }
  if (!input.agreedToTerms) {
    return { valid: false, error: 'Confirm that you agree to the 12-month contract terms.' };
  }
  if (input.signatureDataUrl) {
    if (!input.signatureDataUrl.startsWith('data:image/png;base64,')) {
      return { valid: false, error: 'Invalid digital signature format.' };
    }
    if (input.signatureDataUrl.length > 140_000) {
      return { valid: false, error: 'Signature image is too large. Please sign again cleanly.' };
    }
  }
  return { valid: true };
}

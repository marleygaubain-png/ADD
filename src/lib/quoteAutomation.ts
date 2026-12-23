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
  validateCardExpiry,
  validateCardNumberLuhn,
} from './pricing';
import { INCLUDED_DOMAIN_MAX_ANNUAL } from './contract';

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
      subjectTemplate: 'We received your project inquiry for {{businessName}} — Aubain Design & Digital',
      bodyTemplate:
        'Hi {{contactName}},\n\nThanks for reaching out about a custom website & booking system for {{businessName}} ({{baseCity}}). We received your {{planName}} inquiry ({{setupTotal}} initial setup · {{monthlyTotal}}/mo) and will reply directly to answer any questions before sending your contract & onboarding link.\n\nBest,\nMarley Aubain\nAubain Design and Digital (ADD)',
      updatedAt: nowLabel,
    },
    {
      id: 'quote_sent',
      name: 'Custom Quote & Q&A Reply Ready',
      description:
        'Sends tailored answers and pricing details before issuing the formal contract, autopay & client portal invite.',
      enabled: true,
      subjectTemplate: 'Your Custom Website Quote for {{businessName}} — Next Steps',
      bodyTemplate:
        'Hi {{contactName}},\n\nHere are the custom quote details for {{businessName}}:\n• Plan: {{planName}}\n• Initial Setup / Deposit + Add-Ons: {{setupTotal}} (only the initial $150 setup fee and optional Priority Express upgrade, if selected, are non-refundable)\n• Monthly Rate: {{monthlyTotal}}/mo\n• Website Maintenance: Flat $50/mo across the board (included all 12 months on the 12-Month Growth Plan; Month 1 free on Outright)\n• Domain URL Purchase: Included up to $50/year\n\nReply with any questions — once you are ready to move forward, I will send your Contract, Square Autopay & Client Portal Setup link.\n— Marley Aubain, ADD',
      updatedAt: nowLabel,
    },
    {
      id: 'contract_esign',
      name: 'Contract, Autopay & Client Portal Login Invite',
      description:
        'Sent once questions are answered so the client can sign their contract, add required Square autopay payment info, and create their Client Portal login.',
      enabled: true,
      subjectTemplate: 'Action Required: Sign Contract, Set Up Autopay & Create Portal Login — {{businessName}}',
      bodyTemplate:
        'Hi {{contactName}},\n\nWe are ready to get {{businessName}} officially onboarded! Please open your private onboarding link below to complete 3 quick steps and unlock your Client Portal login:\n\n1. Digitally sign your {{planName}} service contract ({{setupTotal}} initial due + {{monthlyTotal}}/mo).\n   • IMPORTANT: Only the initial $150 setup fee (and Priority Express turnaround, if selected) is NON-REFUNDABLE.\n   • On the 12-Month Contract, canceling early requires paying the remaining contract balance in full. Once the 12-month contract completes, the $50/mo maintenance plan can be canceled anytime.\n2. Add your payment card via Square for REQUIRED AUTOPAY.\n   • Your initial URL/domain purchase is INCLUDED (up to $50/year). You agree that this same payment method will also be used for future domain renewals and any third-party API billing setup.\n3. Create your private Client Portal login & password to track your live build queue position and build status.\n\nComplete Contract, Autopay & Login Setup here: {{contractUrl}}\n\n— Marley Aubain, Aubain Design and Digital (ADD)',
      updatedAt: nowLabel,
    },
    {
      id: 'build_kickoff',
      name: 'Build Accepted & Queue Position Assigned',
      description:
        'Notifies the client once their build is officially accepted in the Owner Portal and placed into the live build queue.',
      enabled: true,
      subjectTemplate: 'Build Accepted! Track Your Live Queue & Build Status — {{businessName}}',
      bodyTemplate:
        'Hi {{contactName}},\n\nYour build for {{businessName}} has been officially accepted! Log in to your Client Portal anytime to see your live position in our build queue, follow every milestone (Queue → Build Started → Finalizing for Bugs & Issues → Completed → Published), download brand deliverables, and message us directly.\n\n— Marley Aubain, Aubain Design and Digital (ADD)',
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
  const fullContractTotal = Number((params.monthlyAmount * 12).toFixed(2));

  return [
    `12-MONTH WEBSITE & DIGITAL PLATFORM SERVICE AGREEMENT`,
    `Provider: Aubain Design and Digital (ADD)`,
    `Client: ${params.businessName} (Authorized Representative: ${params.clientName})`,
    `Contract Term: 12 Consecutive Months (${params.startDate} through ${params.endDate})`,
    ``,
    `1. SCOPE & DELIVERABLES`,
    `ADD will design, build, host, and maintain a custom quoting and booking website for ${params.businessName}.`,
    `Included Add-Ons / Deliverables: ${addonsLine}.`,
    `Project Scope Notes: ${scopeLine}`,
    ``,
    `2. INITIAL SETUP FEE, AUTOPAY & 12-MONTH COMMITMENT`,
    `• Initial Amount Due at Onboarding: $${params.setupFee.toFixed(2)}. ONLY the initial $150.00 setup fee (and Priority Express turnaround, if selected) is NON-REFUNDABLE upon agreement acceptance.`,
    `• Monthly 12-Month Contract Fee: $${params.monthlyAmount.toFixed(2)}/month for 12 consecutive months (Total 12-Month Contract Value: $${fullContractTotal.toFixed(2)}).`,
    `• REQUIRED AUTOPAY (SQUARE): Client authorizes Aubain Design and Digital to automatically charge the payment method placed on file via Square each month on the billing cycle date.`,
    `• Website Maintenance ($${MAINTENANCE_MONTHLY_RATE}/month value) including hosting, security updates, bug fixes, and routine edits is INCLUDED throughout all 12 contract months.`,
    ``,
    `3. EARLY CANCELLATION — FULL REMAINING CONTRACT BALANCE DUE`,
    `This is a binding 12-month service contract. If Client elects to cancel before ${params.endDate}, Client is required to pay the FULL remaining contract balance (Total 12-Month Contract Value of $${fullContractTotal.toFixed(2)} minus monthly contract payments already made), billed immediately to the payment method on file.`,
    ``,
    `4. POST-CONTRACT MAINTENANCE ($${MAINTENANCE_MONTHLY_RATE}/MO — CANCEL ANYTIME)`,
    `Once the 12-month contract is completed in full (${params.endDate}), website hosting and ongoing maintenance automatically continue at our flat $${MAINTENANCE_MONTHLY_RATE}/month rate on a month-to-month basis and MAY BE CANCELED AT ANY TIME with no further lock-in.`,
    ``,
    `5. INCLUDED DOMAIN PURCHASE (UP TO $${INCLUDED_DOMAIN_MAX_ANNUAL}/YR) & API BILLING`,
    `Client's initial custom domain URL purchase is INCLUDED (not to exceed $${INCLUDED_DOMAIN_MAX_ANNUAL}.00/year). Client explicitly agrees that the same payment card provided for Autopay will also be used for future domain renewals and any required third-party API billing setup (such as Google Maps, SMS, or email API usage).`,
    ``,
    `6. DIGITAL SIGNATURE & PORTAL ACTIVATION`,
    `By signing digitally, adding Square Autopay billing details, and creating a Client Portal login below, Client agrees to all terms above and unlocks Client Portal access to track build queue status and progress.`,
  ].join('\n');
}

export function buildOutrightContractTerms(params: {
  businessName: string;
  clientName: string;
  setupFee: number;
  startDate: string;
  addonNames: string[];
  scopeSummary?: string;
}): string {
  const addonsLine =
    params.addonNames.length > 0 ? params.addonNames.join(', ') : 'Core Website & Booking Platform';
  const scopeLine = params.scopeSummary?.trim()
    ? params.scopeSummary.trim()
    : 'Custom quoting & booking website engineered by Aubain Design and Digital (ADD).';
  const hasPriorityExpress = params.addonNames.some((n) => /priority/i.test(n));

  return [
    `OUTRIGHT CUSTOM WEBSITE BUILD AGREEMENT`,
    `Provider: Aubain Design and Digital (ADD)`,
    `Client: ${params.businessName} (Authorized Representative: ${params.clientName})`,
    `Agreement Date: ${params.startDate}`,
    ``,
    `1. SCOPE & OWNERSHIP`,
    `ADD will design and engineer a custom website for ${params.businessName} with 100% client ownership upon full payment.`,
    `Included Add-Ons / Deliverables: ${addonsLine}.`,
    `Project Scope Notes: ${scopeLine}`,
    ``,
    `2. KICKOFF DEPOSIT, REFUND POLICY & SQUARE AUTOPAY AUTHORIZATION`,
    `• Initial Kickoff Deposit & Selected Add-Ons: $${params.setupFee.toFixed(2)} due at kickoff, with remaining build balance due at launch.`,
    hasPriorityExpress
      ? `• Refund Policy: Priority Express turnaround (+$150.00) is NON-REFUNDABLE once selected. The 50% launch deposit and other standard add-ons are not subject to the non-refundable setup fee rule.`
      : `• Refund Policy: Only the initial $150 setup fee (on the 12-Month Growth Plan) and Priority Express turnaround (if selected) are non-refundable.`,
    `• Month 1 after launch includes FREE bug fixes and adjustments.`,
    `• Optional ongoing Website Maintenance is flat $${MAINTENANCE_MONTHLY_RATE}/month via Square Autopay and may be canceled at any time with zero lock-in.`,
    ``,
    `3. INCLUDED DOMAIN PURCHASE (UP TO $${INCLUDED_DOMAIN_MAX_ANNUAL}/YR) & API BILLING`,
    `Client's initial custom domain URL purchase is INCLUDED (not to exceed $${INCLUDED_DOMAIN_MAX_ANNUAL}.00/year). Client agrees that the same payment card provided below will be used for any domain renewals and third-party API billing setup.`,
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
    return { valid: false, error: 'Confirm that you agree to the contract terms.' };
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

export function validateClientOnboardingSubmission(input: {
  signerName: string;
  agreedToTerms: boolean;
  agreedToAutopayAndNonRefundable: boolean;
  agreedToDomainAndApiBilling: boolean;
  signatureDataUrl?: string;
  cardNumber: string;
  cardExpiry: string;
  cardCvc: string;
  portalLoginEmail: string;
  portalPassword: string;
  portalPasswordConfirm?: string;
}): { valid: boolean; error?: string } {
  const sigCheck = validateContractSignature({
    signerName: input.signerName,
    agreedToTerms: input.agreedToTerms,
    signatureDataUrl: input.signatureDataUrl,
  });
  if (!sigCheck.valid) return sigCheck;

  if (!input.agreedToAutopayAndNonRefundable) {
    return {
      valid: false,
      error:
        'Please confirm mandatory Square Autopay, the refund policy (initial $150 setup fee and Priority Express, if selected, are non-refundable), and full-balance early cancellation terms.',
    };
  }

  if (!input.agreedToDomainAndApiBilling) {
    return {
      valid: false,
      error:
        'Please confirm that your payment card on file will be used for domain renewals (initial URL included up to $50/yr) and API billing setup.',
    };
  }

  if (!validateCardNumberLuhn(input.cardNumber || '')) {
    return { valid: false, error: 'Enter a valid payment card number for Autopay.' };
  }

  if (!validateCardExpiry(input.cardExpiry || '')) {
    return { valid: false, error: 'Enter a valid future card expiration date (MM/YY).' };
  }

  const cleanCvc = (input.cardCvc || '').replace(/\D/g, '');
  if (cleanCvc.length < 3 || cleanCvc.length > 4) {
    return { valid: false, error: 'Enter a valid 3- or 4-digit card security code (CVC).' };
  }

  const email = (input.portalLoginEmail || '').trim().toLowerCase();
  if (email.length < 4 || email.length > 160 || !email.includes('@')) {
    return {
      valid: false,
      error: 'Enter a valid email address for your Client Portal login.',
    };
  }

  const pass = input.portalPassword || '';
  if (pass.length < 8 || pass.length > 128) {
    return {
      valid: false,
      error: 'Create a Client Portal password with at least 8 characters.',
    };
  }

  if (
    typeof input.portalPasswordConfirm === 'string' &&
    input.portalPasswordConfirm !== pass
  ) {
    return { valid: false, error: 'Client Portal passwords do not match.' };
  }

  return { valid: true };
}

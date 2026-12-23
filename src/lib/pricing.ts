import type {
  AddonId,
  JobBooking,
  MaintenanceStatus,
  PlanId,
  SimulatorIndustry,
  SubscriptionRecord,
  TimeBlockDuration,
} from '../types';

export const STANDARD_TURNAROUND_WEEKS = 2;
export const PRIORITY_TURNAROUND_FEE = 150;
export const FOUNDING_CLIENT_LIMIT = 10;
export const LAUNCH_PROMO_CODE = 'LAUNCH10';
export const LAUNCH_DISCOUNT_PERCENT = 25;
export const MAINTENANCE_MONTHLY_RATE = 50;
export const FULL_MAINTENANCE_MONTHLY_RATE = 50;
export const POST_CONTRACT_MAINTENANCE_RATE = 50;

export function computeFullPriceFromSale(
  salePrice: number,
  discountPercent = LAUNCH_DISCOUNT_PERCENT
): number {
  const safeSale = Math.max(0, Number.isFinite(salePrice) ? salePrice : 0);
  const factor = Math.max(0.05, 1 - discountPercent / 100);
  return Math.round(safeSale / factor);
}

export interface PackageAddon {
  id: AddonId;
  name: string;
  shortName: string;
  category: string;
  price: number;
  fullPrice: number;
  description: string;
  deliverable: string;
}

export const PACKAGE_ADDONS: PackageAddon[] = [
  {
    id: 'logo_3d',
    name: '3D Logo & Brand Identity Kit',
    shortName: '3D Logo Kit',
    category: 'Brand Identity',
    price: 195,
    fullPrice: computeFullPriceFromSale(195),
    description:
      'Custom 3D rendered emblem plus flat vector files (SVG/PNG), brand color palette, and social avatar exports.',
    deliverable: '3D + Vector Brand Files',
  },
  {
    id: 'business_cards',
    name: 'Print-Ready Business Card Design',
    shortName: 'Business Cards',
    category: 'Print & Collateral',
    price: 75,
    fullPrice: computeFullPriceFromSale(75),
    description:
      'Double-sided custom business card layout with a scannable QR code linked straight to your booking page.',
    deliverable: 'Front/Back Print PDF + QR',
  },
  {
    id: 'social_launch_kit',
    name: 'Social Media Launch Kit',
    shortName: 'Social Launch Kit',
    category: 'Marketing & Social',
    price: 125,
    fullPrice: computeFullPriceFromSale(125),
    description:
      'Matching Instagram, Facebook & TikTok cover banners, highlight icons, and 6 ready-to-post launch graphics.',
    deliverable: 'Banners + 6 Launch Posts',
  },
  {
    id: 'google_business_seo',
    name: 'Google Business Profile & Local SEO',
    shortName: 'Google & Local SEO',
    category: 'Local Discovery',
    price: 150,
    fullPrice: computeFullPriceFromSale(150),
    description:
      'Google Maps listing setup, service categories, direct 5-star QR review link, and local search optimization.',
    deliverable: 'Maps Listing + Review Link',
  },
  {
    id: 'branded_email_domain',
    name: 'Branded Email & Domain Setup',
    shortName: 'Email & Domain Setup',
    category: 'Operations & Trust',
    price: 95,
    fullPrice: computeFullPriceFromSale(95),
    description:
      'Custom domain DNS wiring plus professional business email (hello@yourbusiness.com) with HTML signature.',
    deliverable: 'DNS + Branded Inbox',
  },
  {
    id: 'flyer_qr_kit',
    name: 'Service Menu Flyer & QR Kit',
    shortName: 'Flyer & QR Kit',
    category: 'Print & Collateral',
    price: 85,
    fullPrice: computeFullPriceFromSale(85),
    description:
      'Print-ready promo flyer and counter card / door-hanger template featuring your pricing and booking QR code.',
    deliverable: 'Flyer + Counter/Door Card',
  },
  {
    id: 'priority_turnaround',
    name: 'Priority Express Turnaround Build',
    shortName: 'Priority Express (< 2 Wks)',
    category: 'Launch Speed',
    price: PRIORITY_TURNAROUND_FEE,
    fullPrice: computeFullPriceFromSale(PRIORITY_TURNAROUND_FEE),
    description:
      'Jump ahead of our standard 2-week build queue with dedicated front-of-line engineering for faster launch. Non-refundable once selected.',
    deliverable: 'Expedited < 2-Week Queue (Non-Refundable)',
  },
];

export const PACKAGE_ADDONS_MAP: Record<AddonId, PackageAddon> = PACKAGE_ADDONS.reduce(
  (acc, addon) => {
    acc[addon.id] = addon;
    return acc;
  },
  {} as Record<AddonId, PackageAddon>
);

export const DAY_ONE_STARTER_ADDONS: AddonId[] = [
  'logo_3d',
  'business_cards',
  'social_launch_kit',
  'google_business_seo',
  'branded_email_domain',
];

export function normalizeAddonIds(
  addonIds?: unknown,
  priorityTurnaround?: boolean
): AddonId[] {
  const validSet = new Set<AddonId>();
  if (Array.isArray(addonIds)) {
    for (const raw of addonIds) {
      if (typeof raw === 'string' && raw in PACKAGE_ADDONS_MAP) {
        validSet.add(raw as AddonId);
      }
    }
  }
  if (priorityTurnaround) {
    validSet.add('priority_turnaround');
  }
  return PACKAGE_ADDONS.map((a) => a.id).filter((id) => validSet.has(id));
}

export function formatAddonSummary(addonIds: AddonId[], maxLength = 100): string {
  const normalized = normalizeAddonIds(addonIds);
  if (normalized.length === 0) return '';
  const labels = normalized.map((id) => PACKAGE_ADDONS_MAP[id].shortName);
  const full = labels.join(', ');
  if (full.length <= maxLength) return full;
  return `${labels.slice(0, 2).join(', ')} +${labels.length - 2} more`.slice(0, maxLength);
}

export const BUSINESS_TYPE_OPTIONS: string[] = [
  'Automotive & Repair',
  'Salon, Barbershop & MedSpa',
  'Home & Property Services',
  'Consulting, Legal & Agency',
  'Health, Fitness & Wellness',
  'Photography, Creative & Events',
  'Cleaning & Detailing',
  'Mobile / On-Site Services',
  'Other Business Type',
];

export interface PlanDefinition {
  id: PlanId;
  name: string;
  audience: string;
  tagline: string;
  setupLabel: string;
  dueTodayAmount: number;
  fullDueTodayAmount: number;
  fullBuildTotal?: number;
  regularBuildTotal?: number;
  monthlyAmount: number;
  fullMonthlyAmount: number;
  billingCadence: string;
  turnaroundNote: string;
  termNote: string;
  badgeText?: string;
  features: string[];
  ctaLabel: string;
}

export const PLANS: Record<PlanId, PlanDefinition> = {
  outright_build: {
    id: 'outright_build',
    name: 'The Outright Build',
    audience: '25% OFF Launch Sale · Code LAUNCH10 · First 10 Clients',
    tagline:
      'Own your custom booking and quoting platform outright with Month 1 FREE bug fixes and optional $50/mo cancel-anytime maintenance.',
    setupLabel:
      '50% build deposit today ($600 vs $800 full), 50% at launch · 1st month FREE bug fixes · Optional $50/mo maintenance',
    dueTodayAmount: 600,
    fullDueTodayAmount: 800,
    fullBuildTotal: 1200,
    regularBuildTotal: 1600,
    monthlyAmount: 0,
    fullMonthlyAmount: 0,
    billingCadence: '$1,200 one-time (Reg. $1,600) · 1st Mo Free → Opt. $50/mo',
    turnaroundNote: '2-week standard turnaround (Priority Express +$150)',
    termNote: '25% OFF with code LAUNCH10 · 1st month bug fixes FREE · Optional $50/mo maintenance',
    badgeText: 'ON SALE · 25% OFF · First 10 Clients',
    features: [
      'Custom quoting, smart scope add-ons & flexible 1-hr / 2-hr slot locking',
      'Private client account with contract tracking, delivered files & direct ADD messaging',
      'Tailored intake logic for your exact business type (in-shop, remote, or on-site)',
      'First month FREE after launch for bug fixes, tuning & launch adjustments',
      'Simple $50/mo Website Maintenance subscription across the board — cancel anytime',
      '100% codebase & domain ownership upon launch payment',
    ],
    ctaLabel: 'Start Outright Build ($600 Deposit · 25% OFF)',
  },
  growth_plan: {
    id: 'growth_plan',
    name: '12-Month Growth Plan',
    audience: '25% OFF Launch Sale · Code LAUNCH10 · 12-Month Contract',
    tagline:
      'Launch with a $150 upfront setup fee (Reg. $200) and $149/mo (Reg. $199/mo) on a 12-month contract with $50/mo maintenance included—then $50/mo until canceled.',
    setupLabel:
      '$150 non-refundable setup fee today (Reg. $200) + $149/mo (Reg. $199/mo · 12-mo contract, maintenance included) → $50/mo after',
    dueTodayAmount: 150,
    fullDueTodayAmount: 200,
    monthlyAmount: 149,
    fullMonthlyAmount: 199,
    billingCadence: '$150 setup + $149/mo · 12-Month Contract (Reg. $199/mo) → $50/mo',
    turnaroundNote: '2-week standard turnaround (Priority Express +$150, non-refundable)',
    termNote: '25% OFF with code LAUNCH10 · 12-month contract (maintenance included) → $50/mo after',
    badgeText: 'ON SALE · 25% OFF · Most Popular',
    features: [
      'Complete custom booking website with flexible time slots & 1-hr / 2-hr blocks',
      'Private client account with contract countdown, delivered brand assets & direct ADD support',
      'Website maintenance ($50/mo value) INCLUDED for all 12 contract months',
      'After Month 12, maintenance continues at the flat $50/mo rate until canceled',
      '2-week standard build turnaround (upgrade to Priority Express for +$150, non-refundable)',
      'Flexible option to buy out your codebase outright anytime',
    ],
    ctaLabel: 'Subscribe & Launch ($150 Setup · 25% OFF)',
  },
};

export function calculateCheckoutTotals(params: {
  planId: PlanId;
  promoDiscount?: number;
  priorityTurnaround?: boolean;
  addonIds?: AddonId[];
  includeMaintenance?: boolean;
  applyLaunchCode?: boolean;
}) {
  const plan = PLANS[params.planId];
  const launchApplied = params.applyLaunchCode !== false;
  const fullBaseDueToday = plan.fullDueTodayAmount;
  const baseDueToday = launchApplied ? plan.dueTodayAmount : fullBaseDueToday;

  const rawDiscount = Math.max(
    0,
    Number.isFinite(params.promoDiscount) ? Number(params.promoDiscount) : 0
  );
  const discount = Math.min(rawDiscount, baseDueToday);

  const selectedAddonIds = normalizeAddonIds(params.addonIds, params.priorityTurnaround);
  const selectedAddons = selectedAddonIds.map((id) => PACKAGE_ADDONS_MAP[id]);
  const hasPriority = selectedAddonIds.includes('priority_turnaround');
  const priorityFee = hasPriority
    ? launchApplied
      ? PRIORITY_TURNAROUND_FEE
      : computeFullPriceFromSale(PRIORITY_TURNAROUND_FEE)
    : 0;

  const fullAddonsTotal = selectedAddons.reduce((sum, addon) => sum + addon.fullPrice, 0);
  const addonsTotal = launchApplied
    ? selectedAddons.reduce((sum, addon) => sum + addon.price, 0)
    : fullAddonsTotal;

  const fullDueToday = fullBaseDueToday + fullAddonsTotal;
  const launchSavingsDueToday = launchApplied ? Math.max(0, fullDueToday - (baseDueToday + addonsTotal)) : 0;
  const dueToday = Math.max(0, baseDueToday - discount) + addonsTotal;

  const includeMaintenance = params.includeMaintenance ?? true;
  const isOutright = params.planId === 'outright_build';

  // Simplified flat $50/mo maintenance across the board:
  // - Outright build: Month 1 FREE for bug fixes -> optional $50/mo maintenance (cancel anytime)
  // - 12-Month contract: maintenance INCLUDED during months 1-12 -> continues at $50/mo after contract until canceled
  const maintenanceFirstMonthFree = isOutright;
  const activeMaintenanceRate = MAINTENANCE_MONTHLY_RATE;
  const maintenancePostContractRate = POST_CONTRACT_MAINTENANCE_RATE;
  const maintenanceMonthlyAmount = includeMaintenance ? activeMaintenanceRate : 0;
  const maintenanceStatus: MaintenanceStatus = !includeMaintenance
    ? 'canceled'
    : isOutright
    ? 'active'
    : 'included';

  const fullMonthlyAmount = isOutright
    ? includeMaintenance
      ? MAINTENANCE_MONTHLY_RATE
      : 0
    : plan.fullMonthlyAmount;
  const monthlyAmount = isOutright
    ? maintenanceMonthlyAmount
    : launchApplied
    ? plan.monthlyAmount
    : plan.fullMonthlyAmount;
  const launchMonthlySavings = launchApplied ? Math.max(0, fullMonthlyAmount - monthlyAmount) : 0;

  const maintenanceSummary = isOutright
    ? includeMaintenance
      ? `Month 1 FREE (bug fixes), then $${activeMaintenanceRate}/mo (cancel anytime)`
      : 'Month 1 FREE bug fixes only ($0/mo after)'
    : includeMaintenance
    ? `Included in 12-mo contract → $${maintenancePostContractRate}/mo after (cancel anytime)`
    : 'Included in 12-mo contract (post-contract renewal off)';

  return {
    launchApplied,
    fullBaseDueToday,
    baseDueToday,
    discount,
    priorityFee,
    fullAddonsTotal,
    addonsTotal,
    fullDueToday,
    launchSavingsDueToday,
    selectedAddonIds,
    selectedAddons,
    hasPriority,
    dueToday,
    fullMonthlyAmount,
    monthlyAmount,
    launchMonthlySavings,
    includeMaintenance,
    maintenanceStatus,
    maintenanceMonthlyAmount,
    maintenancePostContractRate,
    maintenanceFirstMonthFree,
    maintenanceSummary,
    turnaroundLabel: hasPriority
      ? 'Priority Turnaround (< 2 Weeks)'
      : 'Standard 2-Week Turnaround',
  };
}

export interface SimulatorPackage {
  id: string;
  name: string;
  desc: string;
  price: number;
}

export interface SimulatorSpecOption {
  id: string;
  label: string;
  note: string;
  addPrice: number;
}

export interface IndustryPreset {
  key: SimulatorIndustry;
  tabLabel: string;
  presetLabel: string;
  decoderTitle: string;
  decoderSubtitle: string;
  distanceLabel: string;
  defaultMiles: number;
  packages: [SimulatorPackage, SimulatorPackage];
  specs: [SimulatorSpecOption, SimulatorSpecOption];
}

export const INDUSTRY_PRESETS: Record<SimulatorIndustry, IndustryPreset> = {
  automotive: {
    key: 'automotive',
    tabLabel: 'Automotive & Field',
    presetLabel: 'Automotive & Service Preset',
    decoderTitle: '2. Live AI Spec & Vehicle Decoder',
    decoderSubtitle:
      'Auto-detects parts, fluid capacity, or oversize tiers so larger vehicles and add-ons price automatically.',
    distanceLabel: '3. Optional Travel / On-Site Radius (0 mi = In-Shop)',
    defaultMiles: 4,
    packages: [
      {
        id: 'basic',
        name: 'Standard Synthetic Service',
        desc: 'Up to 5 qts full synthetic + OEM filter & inspection',
        price: 79,
      },
      {
        id: 'full',
        name: 'Full Maintenance Package',
        desc: 'Full synthetic service, fluids, filter & 15-pt check',
        price: 115,
      },
    ],
    specs: [
      {
        id: 'civic',
        label: 'Standard: 2022 Honda Civic 2.0L',
        note: 'Auto-Classified: Standard 4-Cylinder Spec (4.4 Qt)',
        addPrice: 0,
      },
      {
        id: 'f150',
        label: 'Heavy Duty: 2020 Ford F-150 5.0L V8',
        note: 'Auto-Classified: 5.0L V8 Truck (+3 Extra Qts & Heavy Filter)',
        addPrice: 28,
      },
    ],
  },
  wellness: {
    key: 'wellness',
    tabLabel: 'Salon & MedSpa',
    presetLabel: 'Studio & Wellness Preset',
    decoderTitle: '2. Custom Treatment & Scope Selector',
    decoderSubtitle:
      'Adjusts session pricing automatically for add-on treatments, hair length, or custom client prep before booking.',
    distanceLabel: '3. In-Studio (0 mi) or On-Site Travel Distance',
    defaultMiles: 0,
    packages: [
      {
        id: 'basic',
        name: 'Signature Studio Session',
        desc: '60-min tailored cut, styling, or rejuvenation session',
        price: 110,
      },
      {
        id: 'full',
        name: 'Complete Transformation Package',
        desc: '2-hour full color, restorative mask, or deluxe facial',
        price: 225,
      },
    ],
    specs: [
      {
        id: 'std',
        label: 'Standard Appointment Scope',
        note: 'Standard Session — No Add-On Prep Required',
        addPrice: 0,
      },
      {
        id: 'vip',
        label: 'Extended / Premium Treatment Add-On',
        note: 'Extended Session + Premium Product Treatment',
        addPrice: 45,
      },
    ],
  },
  home_services: {
    key: 'home_services',
    tabLabel: 'Home & Property',
    presetLabel: 'Home & Commercial Preset',
    decoderTitle: '2. Property & Job-Size Estimator',
    decoderSubtitle:
      'Auto-scales labor and materials for larger square footage, multi-story jobs, or specialty treatments.',
    distanceLabel: '3. Service Radius From Business Base',
    defaultMiles: 8,
    packages: [
      {
        id: 'basic',
        name: 'Standard Property Service',
        desc: 'Core exterior wash, inspection, or standard maintenance',
        price: 145,
      },
      {
        id: 'full',
        name: 'Full Property Deep Package',
        desc: 'Complete exterior/interior package + protective treatment',
        price: 295,
      },
    ],
    specs: [
      {
        id: 'std',
        label: 'Standard Residential (~1,800 sq ft)',
        note: 'Standard Residential Scope',
        addPrice: 0,
      },
      {
        id: 'xl',
        label: 'Large Estate / Commercial (+3,500 sq ft)',
        note: 'Oversize Property + Heavy-Duty Treatment Add-On',
        addPrice: 65,
      },
    ],
  },
  consulting: {
    key: 'consulting',
    tabLabel: 'Consulting & Agency',
    presetLabel: 'Professional & B2B Preset',
    decoderTitle: '2. Deliverable & Engagement Scope',
    decoderSubtitle:
      'Pre-qualify leads with transparent base rates and instant scope multipliers before they lock a call or workshop.',
    distanceLabel: '3. Virtual / In-Office (0 mi) or On-Site Visit',
    defaultMiles: 0,
    packages: [
      {
        id: 'basic',
        name: '1-Hour Strategy Deep Dive',
        desc: 'Live audit, roadmap review & recorded action plan',
        price: 175,
      },
      {
        id: 'full',
        name: '2-Hour Executive Workshop',
        desc: 'Full architecture session, team Q&A & implementation brief',
        price: 340,
      },
    ],
    specs: [
      {
        id: 'solo',
        label: 'Solo Founder / Single Team',
        note: 'Standard 1-on-1 Advisory Scope',
        addPrice: 0,
      },
      {
        id: 'multi',
        label: 'Multi-Department + Written Audit Deck',
        note: 'Extended Audit + Custom Deliverable Deck',
        addPrice: 95,
      },
    ],
  },
};

export interface TimeSlotOption {
  time: string;
  booked: boolean;
}

export const TIME_SLOTS_BY_BLOCK: Record<TimeBlockDuration, TimeSlotOption[]> = {
  60: [
    { time: '8:00 AM – 9:00 AM', booked: true },
    { time: '9:00 AM – 10:00 AM', booked: false },
    { time: '10:00 AM – 11:00 AM', booked: false },
    { time: '11:00 AM – 12:00 PM', booked: true },
    { time: '1:00 PM – 2:00 PM', booked: false },
    { time: '2:00 PM – 3:00 PM', booked: false },
  ],
  120: [
    { time: '8:00 AM – 10:00 AM', booked: true },
    { time: '10:00 AM – 12:00 PM', booked: false },
    { time: '12:00 PM – 2:00 PM', booked: false },
    { time: '2:00 PM – 4:00 PM', booked: true },
    { time: '4:00 PM – 6:00 PM', booked: false },
    { time: '6:00 PM – 8:00 PM', booked: false },
  ],
};

export function getTimeSlotsForBlockDuration(duration: TimeBlockDuration): TimeSlotOption[] {
  return TIME_SLOTS_BY_BLOCK[duration];
}

export const DEFAULT_TIME_SLOTS: TimeSlotOption[] = [
  ...TIME_SLOTS_BY_BLOCK[60],
  ...TIME_SLOTS_BY_BLOCK[120],
];

export function calculateTravelFee(
  miles: number,
  freeMiles = 5,
  ratePerMile = 3
): number {
  const safeMiles = Math.max(0, Number.isFinite(miles) ? miles : 0);
  const safeFree = Math.max(0, Number.isFinite(freeMiles) ? freeMiles : 0);
  const safeRate = Math.max(0, Number.isFinite(ratePerMile) ? ratePerMile : 0);
  if (safeMiles <= safeFree) return 0;
  return Math.round((safeMiles - safeFree) * safeRate * 100) / 100;
}

export function calculateQuoteBreakdown(params: {
  basePrice: number;
  specAddOn: number;
  miles: number;
  freeMiles?: number;
  ratePerMile?: number;
}) {
  const freeMiles = params.freeMiles ?? 5;
  const ratePerMile = params.ratePerMile ?? 3;
  const billableMiles = Math.max(0, params.miles - freeMiles);
  const travelFee = calculateTravelFee(params.miles, freeMiles, ratePerMile);
  const total = Math.round((params.basePrice + params.specAddOn + travelFee) * 100) / 100;
  return {
    basePrice: params.basePrice,
    specAddOn: params.specAddOn,
    miles: params.miles,
    freeMiles,
    billableMiles,
    ratePerMile,
    travelFee,
    total,
  };
}

export function formatCurrency(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function validateCardNumberLuhn(rawInput: string): boolean {
  const digits = rawInput.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = parseInt(digits[i], 10);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function detectCardBrand(rawInput: string): string {
  const digits = rawInput.replace(/\D/g, '');
  if (/^4/.test(digits)) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'Mastercard';
  if (/^3[47]/.test(digits)) return 'Amex';
  if (/^6(?:011|5)/.test(digits)) return 'Discover';
  return 'Card';
}

export function validateCardExpiry(expiry: string): boolean {
  const match = expiry.trim().match(/^(\d{2})\s*\/\s*(\d{2})$/);
  if (!match) return false;
  const month = parseInt(match[1], 10);
  const year = 2000 + parseInt(match[2], 10);
  if (month < 1 || month > 12) return false;
  const now = new Date();
  const expiryDate = new Date(year, month, 0, 23, 59, 59);
  return expiryDate >= now;
}

export function validateLeadInput(input: {
  businessName: string;
  trade: string;
  baseCity: string;
  contact: string;
}): { valid: boolean; error?: string } {
  if (input.businessName.trim().length < 2) {
    return { valid: false, error: 'Enter your business name (at least 2 characters).' };
  }
  if (!input.trade.trim()) {
    return { valid: false, error: 'Select or enter your business type.' };
  }
  if (input.baseCity.trim().length < 2) {
    return { valid: false, error: 'Enter your city and state.' };
  }
  if (input.contact.trim().length < 3) {
    return { valid: false, error: 'Enter a valid phone number, email, or social handle.' };
  }
  return { valid: true };
}

export function computeDashboardMetrics(
  bookings: JobBooking[],
  subscription: SubscriptionRecord | null
) {
  const activeBookings = bookings.filter((b) => b.status !== 'declined');
  const bookedRevenue = activeBookings.reduce((sum, b) => sum + b.totalAmount, 0);
  const avgQuoteValue =
    activeBookings.length > 0 ? Math.round((bookedRevenue / activeBookings.length) * 100) / 100 : 0;
  const lockedSlotsCount = bookings.filter(
    (b) => b.status === 'confirmed' || b.status === 'in_progress'
  ).length;
  const pendingQuotesCount = bookings.filter(
    (b) => b.status === 'pending_quote' || b.status === 'quote_sent'
  ).length;
  const completedJobsCount = bookings.filter((b) => b.status === 'completed').length;
  const monthlyPlanCost =
    subscription && subscription.status === 'active' ? subscription.monthlyAmount : 0;

  return {
    bookedRevenue,
    avgQuoteValue,
    lockedSlotsCount,
    pendingQuotesCount,
    completedJobsCount,
    totalBookings: bookings.length,
    monthlyPlanCost,
  };
}

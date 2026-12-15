import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Box,
  CalendarCheck2,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  Gift,
  Globe,
  LayoutDashboard,
  Lock,
  Mail,
  Navigation,
  RotateCcw,
  ScanLine,
  Send,
  Share2,
  ShieldCheck,
  Sliders,
  Sparkles,
  Wrench,
  Zap,
} from 'lucide-react';
import { LiveSimulator } from './LiveSimulator';
import { HeroScene3D } from './HeroScene3D';
import { TestimonialsPage } from './TestimonialsPage';
import { ContactPage } from './ContactPage';
import {
  BUSINESS_TYPE_OPTIONS,
  DAY_ONE_STARTER_ADDONS,
  FOUNDING_CLIENT_LIMIT,
  LAUNCH_DISCOUNT_PERCENT,
  LAUNCH_PROMO_CODE,
  MAINTENANCE_MONTHLY_RATE,
  PACKAGE_ADDONS,
  PLANS,
  POST_CONTRACT_MAINTENANCE_RATE,
  calculateCheckoutTotals,
  formatAddonSummary,
  formatCurrency,
  validateLeadInput,
} from '../lib/pricing';
import {
  MAINTENANCE_REWARD_DISCOUNTED_PRICE,
  MAINTENANCE_REWARD_DISCOUNT_PERCENT,
  isValidReferralCodeFormat,
  normalizeReferralCode,
} from '../lib/rewards';
import { estimateInquiryQuote } from '../lib/quoteAutomation';
import type {
  AddonId,
  BookingEngineConfig,
  MarketingPage,
  PlanId,
  UserProfile,
} from '../types';

const ADDON_ICONS: Record<AddonId, typeof Zap> = {
  logo_3d: Box,
  business_cards: CreditCard,
  social_launch_kit: Share2,
  google_business_seo: Globe,
  branded_email_domain: Mail,
  flyer_qr_kit: FileText,
  priority_turnaround: Zap,
};

const TARGET_TIMELINE_OPTIONS = [
  'Within 2 Weeks (Standard Launch)',
  'ASAP — Priority (< 2 Weeks)',
  'Within 30 Days',
  'Planning Ahead (1–2 Months)',
];

interface MarketingSiteProps {
  activePage: MarketingPage;
  onNavigatePage: (page: MarketingPage) => void;
  user: UserProfile | null;
  customEngine: BookingEngineConfig | null;
  onSelectSubscriptionPlan: (
    planId: PlanId,
    initialAddons?: AddonId[],
    initialMaintenance?: boolean
  ) => void;
  onSubmitLead: (lead: {
    businessName: string;
    contactName?: string;
    email?: string;
    phone?: string;
    trade: string;
    baseCity: string;
    contact: string;
    planId?: PlanId;
    preferredPlan: string;
    selectedAddons?: AddonId[];
    scopeDetails?: string;
    currentWebsite?: string;
    targetTimeline?: string;
    referralCode?: string;
  }) => Promise<{
    ok: boolean;
    id?: string;
    proposalToken?: string;
    estimatedSetup?: number;
    estimatedMonthly?: number;
    referralTracked?: boolean;
    autoEmailSent?: boolean;
  } | void>;
  onSimulateBookingToWorkspace?: (payload: {
    packageName: string;
    vehicleOrJob: string;
    basePrice: number;
    specAddOn: number;
    miles: number;
    travelFee: number;
    totalAmount: number;
    timeSlot: string;
  }) => void;
  onOpenDashboard: () => void;
  onOpenAuth: () => void;
}

export function MarketingSite({
  activePage,
  onNavigatePage,
  user,
  customEngine,
  onSelectSubscriptionPlan,
  onSubmitLead,
  onSimulateBookingToWorkspace,
  onOpenDashboard,
  onOpenAuth,
}: MarketingSiteProps) {
  const [heroPlanTab, setHeroPlanTab] = useState<PlanId>('growth_plan');
  const [selectedPricingAddons, setSelectedPricingAddons] = useState<AddonId[]>([]);
  const [includeMaintenance, setIncludeMaintenance] = useState<boolean>(true);
  const [copiedLaunchCode, setCopiedLaunchCode] = useState(false);
  const [bizName, setBizName] = useState('');
  const [contactName, setContactName] = useState('');
  const [bizEmail, setBizEmail] = useState('');
  const [bizPhone, setBizPhone] = useState('');
  const [bizTrade, setBizTrade] = useState(BUSINESS_TYPE_OPTIONS[0]);
  const [customBizTrade, setCustomBizTrade] = useState('');
  const [bizCity, setBizCity] = useState('');
  const [bizWebsite, setBizWebsite] = useState('');
  const [bizTimeline, setBizTimeline] = useState(TARGET_TIMELINE_OPTIONS[0]);
  const [bizScope, setBizScope] = useState('');
  const [referralCodeInput, setReferralCodeInput] = useState('');
  const [leadAddons, setLeadAddons] = useState<AddonId[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedPreview, setSubmittedPreview] = useState<{
    bizName: string;
    contactName: string;
    bizTrade: string;
    bizCity: string;
    bizContact: string;
    referralCode?: string;
    leadAddons: AddonId[];
    estimatedSetup: number;
    estimatedMonthly: number;
    proposalToken?: string;
    autoEmailSent?: boolean;
  } | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const searchRef = new URLSearchParams(window.location.search).get('ref');
    const hashQuery = window.location.hash.includes('?')
      ? window.location.hash.split('?')[1]
      : '';
    const hashRef = hashQuery ? new URLSearchParams(hashQuery).get('ref') : null;
    const rawRef = searchRef || hashRef;
    if (rawRef && !referralCodeInput) {
      setReferralCodeInput(normalizeReferralCode(rawRef));
    }
  }, [activePage]);

  const togglePricingAddon = (id: AddonId) => {
    setSelectedPricingAddons((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleLeadAddon = (id: AddonId) => {
    setLeadAddons((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const isBrandStarterActive = DAY_ONE_STARTER_ADDONS.every((id) =>
    selectedPricingAddons.includes(id)
  );

  const toggleBrandStarterBundle = () => {
    if (isBrandStarterActive) {
      setSelectedPricingAddons((prev) =>
        prev.filter((id) => !DAY_ONE_STARTER_ADDONS.includes(id))
      );
    } else {
      setSelectedPricingAddons((prev) =>
        Array.from(new Set([...prev, ...DAY_ONE_STARTER_ADDONS]))
      );
    }
  };

  const resolvedTrade =
    bizTrade === 'Other Business Type' ? customBizTrade.trim() || 'Other Business Type' : bizTrade;

  const inquiryEstimate = estimateInquiryQuote({
    planId: heroPlanTab,
    addonIds: leadAddons,
  });

  const basePreferredPlanLabel =
    heroPlanTab === 'outright_build'
      ? `Outright Build ($1,200 · 1st Mo Free → Opt. $${MAINTENANCE_MONTHLY_RATE}/mo)`
      : `Growth Plan ($150 + $149/mo · 12-Mo → $${POST_CONTRACT_MAINTENANCE_RATE}/mo)`;
  const leadAddonSummary = formatAddonSummary(leadAddons, 58);
  const preferredPlanLabel = (
    leadAddonSummary ? `${basePreferredPlanLabel} + ${leadAddonSummary}` : basePreferredPlanLabel
  ).slice(0, 140);

  const handleLeadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (bizTrade === 'Other Business Type' && customBizTrade.trim().length < 2) {
      setFormError('Describe your business type (at least 2 characters).');
      return;
    }
    const combinedContact = [bizEmail.trim(), bizPhone.trim()].filter(Boolean).join(' · ');
    const check = validateLeadInput({
      businessName: bizName,
      trade: resolvedTrade,
      baseCity: bizCity,
      contact: combinedContact,
    });
    if (!check.valid) {
      setFormError(check.error || 'Please complete Business Name, City, and Email or Phone.');
      return;
    }

    const normalizedRef = referralCodeInput.trim()
      ? normalizeReferralCode(referralCodeInput)
      : '';
    if (normalizedRef && !isValidReferralCodeFormat(normalizedRef)) {
      setFormError('Referral code should be 4–24 letters or numbers (e.g., MA1900).');
      return;
    }

    setSubmitting(true);
    try {
      const result = await onSubmitLead({
        businessName: bizName.trim(),
        contactName: contactName.trim() || undefined,
        email: bizEmail.trim() || undefined,
        phone: bizPhone.trim() || undefined,
        trade: resolvedTrade,
        baseCity: bizCity.trim(),
        contact: combinedContact,
        planId: heroPlanTab,
        preferredPlan: preferredPlanLabel,
        selectedAddons: leadAddons,
        scopeDetails: bizScope.trim() || undefined,
        currentWebsite: bizWebsite.trim() || undefined,
        targetTimeline: bizTimeline,
        referralCode: normalizedRef || undefined,
      });
      setSubmittedPreview({
        bizName: bizName.trim(),
        contactName: contactName.trim() || bizName.trim(),
        bizTrade: resolvedTrade,
        bizCity: bizCity.trim(),
        bizContact: combinedContact,
        referralCode: normalizedRef || undefined,
        leadAddons,
        estimatedSetup: result?.estimatedSetup ?? inquiryEstimate.estimatedSetup,
        estimatedMonthly: result?.estimatedMonthly ?? inquiryEstimate.estimatedMonthly,
        proposalToken: result?.proposalToken,
        autoEmailSent: result?.autoEmailSent ?? true,
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to submit detailed quote inquiry.');
    } finally {
      setSubmitting(false);
    }
  };

  const pillars = [
    {
      num: '01.',
      title: 'Custom Pricing & Optional Radius Math',
      description:
        'Built for any business model—in-shop, studio, remote, or on-site. Price flat packages, custom tiers, or optional per-mile travel fees automatically.',
      icon: Sliders,
    },
    {
      num: '02.',
      title: 'Smart Scope & Spec Estimators',
      description:
        'Eliminate underquoted jobs across any industry. Customers pick vehicle specs, treatment add-ons, property size, or project scope and see instant pricing.',
      icon: ScanLine,
    },
    {
      num: '03.',
      title: 'Custom 1-Hr & 2-Hr Slot Locking',
      description:
        'Structure your calendar around whatever hours and 1-hour or 2-hour booking blocks fit your workflow—with 2-way quote updates and zero double-bookings.',
      icon: Clock,
    },
    {
      num: '04.',
      title: 'Private Owner Command Portal',
      description:
        'Replace scattered DMs, texts, and sticky notes with a dedicated command portal tracking bookings, preview inquiries, client builds, and revenue.',
      icon: LayoutDashboard,
    },
  ];

  const growthTotals = calculateCheckoutTotals({
    planId: 'growth_plan',
    addonIds: selectedPricingAddons,
    includeMaintenance,
  });
  const outrightTotals = calculateCheckoutTotals({
    planId: 'outright_build',
    addonIds: selectedPricingAddons,
    includeMaintenance,
  });
  const pricingHasPriority = growthTotals.hasPriority;
  const pricingAddonsTotal = growthTotals.addonsTotal;
  const brandStarterPrice = DAY_ONE_STARTER_ADDONS.reduce(
    (sum, id) => sum + (PACKAGE_ADDONS.find((a) => a.id === id)?.price ?? 0),
    0
  );
  const brandStarterFullPrice = DAY_ONE_STARTER_ADDONS.reduce(
    (sum, id) => sum + (PACKAGE_ADDONS.find((a) => a.id === id)?.fullPrice ?? 0),
    0
  );

  const handleCopyLaunchCode = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(LAUNCH_PROMO_CODE).catch(() => {});
    }
    setCopiedLaunchCode(true);
    window.setTimeout(() => setCopiedLaunchCode(false), 2200);
  };

  const handleChoosePlanForInquiry = (planId: PlanId, addons: AddonId[]) => {
    setHeroPlanTab(planId);
    setLeadAddons([...addons]);
    const formEl = document.getElementById('mockup-form');
    if (formEl) {
      formEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div
      id="top"
      data-testid={`marketing-page-${activePage}`}
      className="relative overflow-x-hidden bg-[#F4F7FB] min-h-[calc(100vh-80px)] flex flex-col justify-between"
    >
      <div>
        {/* ================================================================= */}
        {/* PAGE 1: HOME OVERVIEW + INTERACTIVE 3D COMPUTER                   */}
        {/* ================================================================= */}
        {activePage === 'home' && (
          <>
            <HeroScene3D onNavigatePage={onNavigatePage} />

            {/* Clean Home Overview Band */}
            <section
              className="py-16 sm:py-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8"
              aria-labelledby="home-overview-heading"
            >
              {/* Founding 10 Clients Launch Sale Highlight Strip */}
              <div
                data-testid="home-founding-strip"
                className="mb-12 rounded-2xl bg-[#070B14] border-2 border-amber-400 px-6 py-5 text-white flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-lg"
              >
                <div className="flex items-start sm:items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-amber-400/15 border border-amber-400/50 flex items-center justify-center text-amber-400 shrink-0">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-widest text-amber-400">
                      ON SALE · {LAUNCH_DISCOUNT_PERCENT}% OFF FOR FIRST {FOUNDING_CLIENT_LIMIT}{' '}
                      LAUNCH CLIENTS · CODE {LAUNCH_PROMO_CODE}
                    </p>
                    <p className="font-display font-bold text-base sm:text-lg text-white mt-0.5">
                      Launch for{' '}
                      <span className="line-through text-slate-400 font-mono font-normal text-sm">
                        $200
                      </span>{' '}
                      <span className="text-amber-300 font-mono">$150</span> setup +{' '}
                      <span className="line-through text-slate-400 font-mono font-normal text-sm">
                        $199
                      </span>{' '}
                      <span className="text-amber-300 font-mono">$149/mo</span>{' '}
                      <span className="text-xs font-semibold text-sky-300">(12-Month Contract)</span>{' '}
                      or{' '}
                      <span className="line-through text-slate-400 font-mono font-normal text-sm">
                        $1,600
                      </span>{' '}
                      <span className="text-amber-300 font-mono">$1,200</span> outright with code{' '}
                      <span className="font-mono text-[#38BDF8]">{LAUNCH_PROMO_CODE}</span>.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigatePage('pricing')}
                  className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#070B14] font-bold text-xs uppercase tracking-wider whitespace-nowrap transition-colors shrink-0 self-start md:self-center"
                >
                  Claim {LAUNCH_DISCOUNT_PERCENT}% OFF Sale →
                </button>
              </div>

              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
                <div className="max-w-2xl">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#2563EB] mb-2">
                    Aubain Design and Digital (ADD) · Overview
                  </p>
                  <h2
                    id="home-overview-heading"
                    className="font-display font-extrabold text-3xl sm:text-4xl text-[#070B14]"
                  >
                    Everything Your Business Needs to Quote, Book &amp; Launch Ready
                  </h2>
                  <p className="mt-3 text-slate-600 text-base leading-relaxed">
                    Whether you run a studio, clinic, mobile crew, agency, or local storefront, ADD
                    engineers custom booking &amp; quoting websites paired with Day-One branding
                    kits. Explore any section below or click directly on the 3D computer above.
                  </p>
                </div>

                {/* 3-Metric Engineering Strip */}
                <div className="grid grid-cols-3 gap-4 sm:gap-6 shrink-0 bg-white rounded-2xl border border-[#DCE4F0] px-5 py-4 shadow-sm">
                  <div>
                    <p className="font-display font-extrabold text-lg sm:text-xl font-mono tabular-nums text-[#070B14]">
                      1–2 Hr
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">Time Blocks</p>
                  </div>
                  <div className="border-l border-[#DCE4F0] pl-4">
                    <p className="font-display font-extrabold text-lg sm:text-xl font-mono tabular-nums text-[#070B14]">
                      2 Wks
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">Standard Build</p>
                  </div>
                  <div className="border-l border-[#DCE4F0] pl-4">
                    <p className="font-display font-extrabold text-lg sm:text-xl font-mono tabular-nums text-[#2563EB]">
                      +$150
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">Priority Express</p>
                  </div>
                </div>
              </div>

              {/* 4 Dedicated Page Overview Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
                {[
                  {
                    page: 'pricing' as MarketingPage,
                    eyebrow: `First ${FOUNDING_CLIENT_LIMIT} Clients`,
                    title: 'Plans, Maintenance & Add-Ons',
                    desc: 'Compare the $150 Growth Plan and $1,200 Outright Build, optional Website Maintenance, and Day-One brand add-ons.',
                    cta: 'Open Plans & Pricing',
                    icon: CreditCard,
                  },
                  {
                    page: 'simulator' as MarketingPage,
                    eyebrow: 'Interactive Tool',
                    title: 'Live Quote Simulator',
                    desc: 'Test instant pricing math, optional mileage fees, and custom 1-hour & 2-hour calendar slot locking across any industry.',
                    cta: 'Launch Simulator',
                    icon: Sliders,
                  },
                  {
                    page: 'features' as MarketingPage,
                    eyebrow: 'System Architecture',
                    title: 'Platform Features',
                    desc: 'See how ADD eliminates 9 PM quote texts with smart estimators, 2-way quote approvals, and private client portals.',
                    cta: 'Explore Features',
                    icon: LayoutDashboard,
                  },
                  {
                    page: 'case-study' as MarketingPage,
                    eyebrow: 'Live Production Site',
                    title: 'Skip The Shop Case Study',
                    desc: 'Inspect the live production build running on our 3D monitor — skiptheshop.site — from VIN decoding to slot locking.',
                    cta: 'View Case Study',
                    icon: Navigation,
                  },
                ].map(({ page, eyebrow, title, desc, cta, icon: Icon }) => (
                  <button
                    key={page}
                    type="button"
                    onClick={() => onNavigatePage(page)}
                    className="group text-left card-light rounded-2xl p-6 flex flex-col justify-between gap-5 hover:border-[#2563EB] hover:shadow-md transition-all"
                  >
                    <div className="space-y-3">
                      <div className="w-10 h-10 rounded-xl bg-[#070B14] text-[#38BDF8] flex items-center justify-center">
                        <Icon className="w-5 h-5" />
                      </div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#2563EB]">
                        {eyebrow}
                      </p>
                      <h3 className="font-display font-extrabold text-lg text-[#070B14] group-hover:text-[#2563EB] transition-colors">
                        {title}
                      </h3>
                      <p className="text-sm text-slate-600 leading-relaxed">{desc}</p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2563EB]">
                      <span>{cta}</span>
                      <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </button>
                ))}
              </div>
            </section>
          </>
        )}

        {/* ================================================================= */}
        {/* PAGE 2: PLANS & PRICING (2 PLANS FIRST → MAINTENANCE → ADD-ONS)   */}
        {/* ================================================================= */}
        {activePage === 'pricing' && (
          <>
            <section
              id="pricing"
              className="py-14 sm:py-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8"
              aria-labelledby="pricing-heading"
            >
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
                <div className="max-w-2xl">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#2563EB] mb-2">
                    First {FOUNDING_CLIENT_LIMIT} Clients Introductory Rates · 2-Week Standard Build
                  </p>
                  <h1
                    id="pricing-heading"
                    className="font-display font-extrabold text-3xl sm:text-4xl text-[#070B14]"
                  >
                    Two Ways to Launch Your Booking Engine
                  </h1>
                  <p className="mt-2.5 text-slate-600 text-base">
                    Pick your launch plan first, customize optional cancel-anytime Website
                    Maintenance, and add any Day-One branding, print, SEO, or Priority Turnaround
                    kits below.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigatePage('simulator')}
                  className="text-sm font-bold text-[#2563EB] hover:text-[#1D4ED8] inline-flex items-center gap-1.5 whitespace-nowrap self-start md:self-end"
                >
                  <span>Test Drive the Simulator</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              {/* Unmistakable First 10 Clients 25% OFF LAUNCH10 Sale Banner */}
              <div
                data-testid="founding-10-banner"
                className="mb-6 rounded-2xl bg-[#070B14] border-2 border-amber-400 px-6 py-5 text-white flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-lg"
              >
                <div className="flex items-start sm:items-center gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-amber-400/15 border border-amber-400/50 flex items-center justify-center text-amber-400 shrink-0">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-widest text-amber-400">
                      LAUNCH SALE · {LAUNCH_DISCOUNT_PERCENT}% OFF REGULAR PRICES · FIRST{' '}
                      {FOUNDING_CLIENT_LIMIT} CLIENTS ONLY
                    </p>
                    <p className="font-display font-bold text-base sm:text-lg text-white mt-0.5">
                      All prices shown below reflect our {LAUNCH_DISCOUNT_PERCENT}% OFF launch
                      discount using promo code{' '}
                      <span className="font-mono text-[#38BDF8]">{LAUNCH_PROMO_CODE}</span>{' '}
                      (applied on your custom contract).
                    </p>
                  </div>
                </div>
                <div className="shrink-0 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    data-testid="copy-launch10-btn"
                    onClick={handleCopyLaunchCode}
                    className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#070B14] font-mono font-extrabold text-xs uppercase tracking-wider whitespace-nowrap transition-colors cursor-pointer"
                  >
                    {copiedLaunchCode
                      ? `Copied ${LAUNCH_PROMO_CODE}!`
                      : `Code: ${LAUNCH_PROMO_CODE} · 25% OFF`}
                  </button>
                </div>
              </div>

              {/* 4-Step Invite-Only Onboarding Policy Strip */}
              <div
                data-testid="invite-only-onboarding-strip"
                className="mb-8 rounded-2xl bg-white border border-[#DCE4F0] p-5 shadow-sm space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#2563EB]">
                    No Upfront Payment Until Your Questions Are Answered &amp; Contract Is Sent
                  </p>
                  <span className="text-[11px] font-semibold text-slate-500">
                    Invite-Only Client Portal Onboarding
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-[#F4F7FB] border border-[#DCE4F0]">
                    <p className="font-extrabold text-[#070B14]">1. Send Project Inquiry</p>
                    <p className="text-slate-600 mt-0.5">
                      Pick a plan &amp; add-ons below and send your business details. No card needed yet.
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F4F7FB] border border-[#DCE4F0]">
                    <p className="font-extrabold text-[#070B14]">2. Q&amp;A with Marley</p>
                    <p className="text-slate-600 mt-0.5">
                      We reply directly to answer any questions about your custom build &amp; quote.
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F4F7FB] border border-[#DCE4F0]">
                    <p className="font-extrabold text-[#070B14]">3. Contract, Autopay &amp; Login</p>
                    <p className="text-slate-600 mt-0.5">
                      Sign your contract, add required Autopay ($150 non-refundable down), &amp; create your login.
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F4F7FB] border border-[#DCE4F0]">
                    <p className="font-extrabold text-[#070B14]">4. Track Live Build Status</p>
                    <p className="text-slate-600 mt-0.5">
                      Watch your live queue position, build start, bug QA, completion &amp; launch inside your portal.
                    </p>
                  </div>
                </div>
              </div>

              {/* 2 LAUNCH PLANS FIRST */}
              <div
                className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch"
                data-testid="pricing-plans-grid"
              >
                {/* Featured Card: Zero-Down Growth Plan */}
                <article className="card-featured-light rounded-2xl overflow-hidden flex flex-col justify-between w-full">
                  <div>
                    <div className="px-6 py-3 bg-[#070B14] flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                        ON SALE · {LAUNCH_DISCOUNT_PERCENT}% OFF · CODE {LAUNCH_PROMO_CODE}
                      </span>
                      <span className="text-xs font-mono text-slate-300">
                        {pricingHasPriority ? 'Priority (< 2 Wks)' : '2-Week Turnaround'}
                      </span>
                    </div>

                    <div className="p-7 sm:p-8">
                      <div className="flex items-start justify-between gap-3">
                        <h2 className="font-display font-extrabold text-2xl text-[#070B14]">
                          {PLANS.growth_plan.name}
                        </h2>
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-100 border border-emerald-300 text-emerald-900 font-mono font-extrabold text-[11px] uppercase tracking-wider shrink-0">
                          Save {LAUNCH_DISCOUNT_PERCENT}%
                        </span>
                      </div>
                      <div className="mt-3 pb-5 border-b border-[#DCE4F0] space-y-1.5">
                        <div className="flex flex-wrap items-baseline gap-2.5">
                          <span
                            data-testid="growth-full-price"
                            className="font-mono text-xl font-bold line-through text-slate-400 tabular-nums"
                          >
                            ${PLANS.growth_plan.fullMonthlyAmount}
                          </span>
                          <span
                            data-testid="growth-sale-price"
                            className="font-display font-extrabold text-4xl font-mono tabular-nums text-[#070B14]"
                          >
                            ${PLANS.growth_plan.monthlyAmount}
                          </span>
                          <span className="text-sm text-slate-600 font-semibold">/ month</span>
                          <span
                            data-testid="growth-contract-badge"
                            className="px-2 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-[#1D4ED8] text-xs font-bold"
                          >
                            12-Month Contract
                          </span>
                          <span className="text-xs font-mono font-bold text-emerald-700">
                            (Save ${PLANS.growth_plan.fullMonthlyAmount - PLANS.growth_plan.monthlyAmount}/mo)
                          </span>
                        </div>
                        <p className="text-sm text-slate-600 font-medium">
                          12-month contract at{' '}
                          <strong className="font-mono text-[#070B14]">
                            ${PLANS.growth_plan.monthlyAmount}/mo
                          </strong>{' '}
                          +{' '}
                          <span className="line-through text-slate-400 font-mono">
                            ${PLANS.growth_plan.fullDueTodayAmount}
                          </span>{' '}
                          <strong className="font-mono text-[#070B14]">
                            ${PLANS.growth_plan.dueTodayAmount} setup
                          </strong>
                          {pricingAddonsTotal > 0
                            ? ` + $${pricingAddonsTotal} add-ons (${selectedPricingAddons.length})`
                            : ''}{' '}
                          with code{' '}
                          <strong className="font-mono text-[#2563EB]">{LAUNCH_PROMO_CODE}</strong>
                        </p>
                      </div>

                      <div className="mt-4 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1">
                        <p className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                          <Wrench className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                          <span>
                            Website Maintenance (Flat ${MAINTENANCE_MONTHLY_RATE}/mo) INCLUDED
                          </span>
                        </p>
                        <p className="text-xs text-emerald-800 leading-relaxed">
                          Included for all 12 contract months. Once your 12-month contract ends,
                          maintenance continues at flat{' '}
                          <strong className="font-mono">
                            ${POST_CONTRACT_MAINTENANCE_RATE}/month
                          </strong>{' '}
                          until canceled.
                        </p>
                      </div>

                      <p className="text-sm text-slate-600 mt-4 leading-relaxed">
                        {PLANS.growth_plan.tagline}
                      </p>

                      <ul className="mt-5 space-y-3 text-sm text-slate-700">
                        {PLANS.growth_plan.features.map((feat) => (
                          <li key={feat} className="flex items-start gap-2.5">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="px-7 sm:px-8 pb-8 space-y-2.5">
                    <button
                      type="button"
                      data-testid="pricing-cta-growth"
                      onClick={() =>
                        handleChoosePlanForInquiry('growth_plan', selectedPricingAddons)
                      }
                      className="w-full py-3.5 px-6 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-sm transition-colors cursor-pointer"
                    >
                      {pricingAddonsTotal > 0
                        ? `Request Growth Quote (${formatCurrency(growthTotals.dueToday)} Est. Setup)`
                        : 'Request 12-Month Growth Quote & Contract'}
                    </button>
                    <p className="text-center text-xs text-slate-500 leading-relaxed">
                      Requires Autopay · Initial $150 down is non-refundable · Canceling during the
                      12-month term requires paying the remaining contract balance in full · URL
                      included up to $50/yr (same card covers renewals &amp; API billing).
                    </p>
                  </div>
                </article>

                {/* Card 2: The Outright Build */}
                <article className="card-light rounded-2xl overflow-hidden flex flex-col justify-between w-full">
                  <div>
                    <div className="px-6 py-3 bg-[#F4F7FB] border-b border-[#DCE4F0] flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
                        ON SALE · {LAUNCH_DISCOUNT_PERCENT}% OFF · CODE {LAUNCH_PROMO_CODE}
                      </span>
                      <span className="text-xs font-mono text-slate-500">
                        {pricingHasPriority ? 'Priority (< 2 Wks)' : '2-Week Turnaround'}
                      </span>
                    </div>

                    <div className="p-7 sm:p-8">
                      <div className="flex items-start justify-between gap-3">
                        <h2 className="font-display font-extrabold text-2xl text-[#070B14]">
                          {PLANS.outright_build.name}
                        </h2>
                        <span className="px-2.5 py-1 rounded-lg bg-amber-100 border border-amber-300 text-amber-950 font-mono font-extrabold text-[11px] uppercase tracking-wider shrink-0">
                          Save $400
                        </span>
                      </div>
                      <div className="mt-3 pb-5 border-b border-[#DCE4F0] space-y-1.5">
                        <div className="flex flex-wrap items-baseline gap-2.5">
                          <span
                            data-testid="outright-full-price"
                            className="font-mono text-xl font-bold line-through text-slate-400 tabular-nums"
                          >
                            ${(PLANS.outright_build.regularBuildTotal ?? 1600).toLocaleString()}
                          </span>
                          <span
                            data-testid="outright-sale-price"
                            className="font-display font-extrabold text-4xl font-mono tabular-nums text-[#070B14]"
                          >
                            ${(PLANS.outright_build.fullBuildTotal ?? 1200).toLocaleString()}
                          </span>
                          <span className="text-sm text-slate-600 font-semibold">one-time</span>
                          <span className="text-xs font-mono font-bold text-emerald-700">
                            (25% OFF)
                          </span>
                        </div>
                        <p className="text-sm text-slate-600 font-medium">
                          50% deposit today:{' '}
                          <span className="line-through text-slate-400 font-mono">
                            ${PLANS.outright_build.fullDueTodayAmount}
                          </span>{' '}
                          <strong className="font-mono text-[#070B14]">
                            ${PLANS.outright_build.dueTodayAmount}
                          </strong>
                          {pricingAddonsTotal > 0 ? ` + $${pricingAddonsTotal} add-ons` : ''} ·{' '}
                          <span
                            data-testid="outright-maintenance-rate-label"
                            className="text-[#070B14] font-semibold"
                          >
                            {includeMaintenance
                              ? `1st Mo Free → $${MAINTENANCE_MONTHLY_RATE}/mo`
                              : '1st Mo Free · $0/mo after'}
                          </span>
                        </p>
                      </div>

                      <div className="mt-4 p-3.5 rounded-xl bg-blue-50/80 border border-blue-200 space-y-1">
                        <p className="text-xs font-bold text-[#070B14] flex items-center gap-1.5">
                          <Wrench className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                          <span>
                            First Month FREE Bug Fixes + Optional ${MAINTENANCE_MONTHLY_RATE}/mo
                            Maintenance
                          </span>
                        </p>
                        <p className="text-xs text-slate-700 leading-relaxed">
                          Month 1 after launch is <strong>FREE</strong> for bug fixes &amp;
                          adjustments. Add optional flat{' '}
                          <strong className="font-mono">${MAINTENANCE_MONTHLY_RATE}/month</strong>{' '}
                          Website Maintenance across the board—cancel anytime.
                        </p>
                      </div>

                      <p className="text-sm text-slate-600 mt-4 leading-relaxed">
                        {PLANS.outright_build.tagline}
                      </p>

                      <ul className="mt-5 space-y-3 text-sm text-slate-700">
                        {PLANS.outright_build.features.map((feat) => (
                          <li key={feat} className="flex items-start gap-2.5">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="px-7 sm:px-8 pb-8 space-y-2.5">
                    <button
                      type="button"
                      data-testid="pricing-cta-outright"
                      onClick={() =>
                        handleChoosePlanForInquiry('outright_build', selectedPricingAddons)
                      }
                      className="w-full py-3.5 px-6 rounded-xl bg-[#070B14] hover:bg-[#0F172A] text-white font-bold text-sm transition-colors cursor-pointer"
                    >
                      {pricingAddonsTotal > 0
                        ? `Request Outright Quote (${formatCurrency(outrightTotals.dueToday)} Est. Deposit)`
                        : 'Request Outright Build Quote & Contract'}
                    </button>
                    <p className="text-center text-xs text-slate-500 leading-relaxed">
                      Requires Autopay card on file · Initial launch deposit is non-refundable ·
                      Month 1 FREE bug fixes → optional $50/mo maintenance cancelable anytime · URL
                      included up to $50/yr (same card covers renewals &amp; API billing).
                    </p>
                  </div>
                </article>
              </div>

              {/* Interactive Website Maintenance Subscription Bar */}
              <div
                data-testid="pricing-maintenance-bar"
                className="mt-6 rounded-2xl bg-white border border-[#DCE4F0] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-sm"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Wrench className="w-4 h-4 text-[#2563EB] shrink-0" />
                    <h3 className="font-display font-bold text-base text-[#070B14]">
                      Simplified Website Maintenance Subscription (Flat{' '}
                      <span className="font-mono text-[#070B14]">${MAINTENANCE_MONTHLY_RATE}/mo</span>{' '}
                      Across the Board · Cancel Anytime)
                    </h3>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-3xl">
                    Flat <strong className="font-mono">${MAINTENANCE_MONTHLY_RATE}/mo</strong> on
                    both plans with zero lock-in: <strong>Upfront Build</strong> gets{' '}
                    <strong>Month 1 FREE</strong> for bug fixes, then optional{' '}
                    <strong className="font-mono">${MAINTENANCE_MONTHLY_RATE}/mo</strong> until
                    canceled. <strong>12-Month Growth Plan</strong> includes maintenance all 12
                    months, then continues at{' '}
                    <strong className="font-mono">${POST_CONTRACT_MAINTENANCE_RATE}/mo</strong>{' '}
                    until canceled.
                  </p>
                </div>

                <label
                  htmlFor="pricing-maintenance-checkbox"
                  className={`inline-flex items-center gap-3 px-4 py-3 rounded-xl border-2 cursor-pointer transition-colors shrink-0 ${
                    includeMaintenance
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                      : 'bg-[#F4F7FB] border-[#CBD5E1] text-[#070B14]'
                  }`}
                >
                  <input
                    id="pricing-maintenance-checkbox"
                    type="checkbox"
                    checked={includeMaintenance}
                    onChange={(e) => setIncludeMaintenance(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
                  />
                  <div className="text-xs">
                    <span className="font-bold block">
                      {includeMaintenance ? 'Website Maintenance Enabled' : 'Website Maintenance Off'}
                    </span>
                    <span className="text-[11px] font-mono text-slate-600">
                      {includeMaintenance
                        ? `Outright: $${MAINTENANCE_MONTHLY_RATE}/mo (Mo 2+) · Growth: $${POST_CONTRACT_MAINTENANCE_RATE}/mo (Yr 2+)`
                        : 'Outright: $0/mo after Free Mo 1 · Growth: Stops after Mo 12'}
                    </span>
                  </div>
                </label>
              </div>

              <div className="mt-6 mb-10 flex items-center justify-center gap-2 text-xs sm:text-sm text-slate-600 text-center">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  First {FOUNDING_CLIENT_LIMIT} clients introductory pricing · Zero hidden markups —
                  every business keeps 100% ownership of its own domain name and direct API billing.
                </span>
              </div>

              {/* DAY-ONE LAUNCH PACKAGE ADD-ONS (BELOW THE 2 PLANS) */}
              <div id="addons" className="rounded-2xl card-light bg-white overflow-hidden">
                <div className="px-6 py-5 bg-[#070B14] text-white border-b border-[#1E293B] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#38BDF8]">
                      Day-One Launch Package Add-Ons · Out the Door Ready
                    </p>
                    <h3 className="font-display font-extrabold text-xl sm:text-2xl text-white mt-0.5">
                      Build Your Complete Business Launch Kit
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">
                      Toggle any one-time branding, print collateral, local SEO, or expedited
                      turnaround add-ons below. Everything syncs straight into your chosen plan
                      above and checkout.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={toggleBrandStarterBundle}
                      className={`px-4 py-2.5 rounded-xl font-bold text-xs transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                        isBrandStarterActive
                          ? 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
                          : 'bg-[#0F172A] hover:bg-[#1E293B] text-white border border-[#1E293B]'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#38BDF8]" />
                      <span>
                        {isBrandStarterActive
                          ? 'Day-One Brand Bundle Selected'
                          : `Select Day-One Brand Bundle ($${brandStarterPrice} · Reg. $${brandStarterFullPrice})`}
                      </span>
                    </button>

                    {selectedPricingAddons.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedPricingAddons([])}
                        className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-slate-200 transition-colors"
                      >
                        Clear ({selectedPricingAddons.length})
                      </button>
                    )}
                  </div>
                </div>

                <div className="p-5 sm:p-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {PACKAGE_ADDONS.map((addon) => {
                      const isSelected = selectedPricingAddons.includes(addon.id);
                      const isPriorityCard = addon.id === 'priority_turnaround';
                      const Icon = ADDON_ICONS[addon.id];
                      return (
                        <button
                          key={addon.id}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => togglePricingAddon(addon.id)}
                          className={`text-left rounded-xl p-4 border-2 transition-colors ${
                            isPriorityCard
                              ? 'sm:col-span-2 lg:col-span-3 flex flex-col sm:flex-row sm:items-center justify-between gap-4'
                              : 'flex flex-col justify-between gap-3'
                          } ${
                            isSelected
                              ? 'bg-[#070B14] border-[#2563EB] text-white'
                              : 'bg-[#F4F7FB] border-[#DCE4F0] text-[#070B14] hover:border-[#2563EB]/60 hover:bg-white'
                          }`}
                        >
                          {isPriorityCard ? (
                            <>
                              <div className="space-y-1">
                                <span
                                  className={`inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider ${
                                    isSelected ? 'text-[#38BDF8]' : 'text-[#2563EB]'
                                  }`}
                                >
                                  <Icon className="w-3.5 h-3.5 shrink-0" />
                                  <span>{addon.category} · Optional Upgrade</span>
                                </span>
                                <h4 className="font-display font-bold text-base leading-snug">
                                  {addon.name}
                                </h4>
                                <p
                                  className={`text-xs leading-relaxed max-w-2xl ${
                                    isSelected ? 'text-slate-300' : 'text-slate-600'
                                  }`}
                                >
                                  {addon.description}
                                </p>
                              </div>
                              <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#DCE4F0]/50">
                                <div className="text-left sm:text-right">
                                  <div className="flex items-baseline gap-2 sm:justify-end">
                                    <span className="font-mono text-xs line-through text-slate-400">
                                      +${addon.fullPrice}
                                    </span>
                                    <span
                                      className={`font-mono tabular-nums text-base font-bold ${
                                        isSelected ? 'text-white' : 'text-[#070B14]'
                                      }`}
                                    >
                                      +${addon.price}
                                    </span>
                                  </div>
                                  <span
                                    className={`text-[11px] font-mono ${
                                      isSelected ? 'text-slate-300' : 'text-slate-500'
                                    }`}
                                  >
                                    {addon.deliverable} · 25% OFF
                                  </span>
                                </div>
                                <span
                                  className={`px-3.5 py-2 rounded-lg font-bold text-xs inline-flex items-center gap-1.5 shrink-0 ${
                                    isSelected
                                      ? 'bg-[#2563EB] text-white'
                                      : 'bg-[#070B14] text-white'
                                  }`}
                                >
                                  {isSelected ? (
                                    <>
                                      <CheckCircle2 className="w-3.5 h-3.5 text-[#38BDF8]" />
                                      <span>Added</span>
                                    </>
                                  ) : (
                                    <span>+ Add Priority</span>
                                  )}
                                </span>
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                  <span
                                    className={`inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider ${
                                      isSelected ? 'text-[#38BDF8]' : 'text-[#2563EB]'
                                    }`}
                                  >
                                    <Icon className="w-3.5 h-3.5 shrink-0" />
                                    <span>{addon.category}</span>
                                  </span>
                                  <span className="font-mono tabular-nums text-sm font-bold inline-flex items-baseline gap-1.5">
                                    <span className="text-xs font-normal line-through text-slate-400">
                                      ${addon.fullPrice}
                                    </span>
                                    <span className={isSelected ? 'text-white' : 'text-[#070B14]'}>
                                      +${addon.price}
                                    </span>
                                  </span>
                                </div>

                                <h4 className="font-display font-bold text-base leading-snug">
                                  {addon.name}
                                </h4>
                                <p
                                  className={`text-xs leading-relaxed ${
                                    isSelected ? 'text-slate-300' : 'text-slate-600'
                                  }`}
                                >
                                  {addon.description}
                                </p>
                              </div>

                              <div
                                className={`pt-2.5 border-t flex items-center justify-between gap-2 text-[11px] ${
                                  isSelected
                                    ? 'border-[#1E293B] text-slate-300'
                                    : 'border-[#DCE4F0] text-slate-500'
                                }`}
                              >
                                <span className="font-mono truncate">{addon.deliverable}</span>
                                <span
                                  className={`font-bold inline-flex items-center gap-1 shrink-0 ${
                                    isSelected ? 'text-emerald-400' : 'text-[#2563EB]'
                                  }`}
                                >
                                  {isSelected ? (
                                    <>
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      <span>Added</span>
                                    </>
                                  ) : (
                                    <span>+ Add</span>
                                  )}
                                </span>
                              </div>
                            </>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-5 pt-4 border-t border-[#DCE4F0] flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
                    <div className="text-slate-600" data-testid="pricing-addons-summary">
                      {selectedPricingAddons.length > 0 ? (
                        <span>
                          <strong className="text-[#070B14]">
                            {selectedPricingAddons.length} launch{' '}
                            {selectedPricingAddons.length === 1 ? 'add-on' : 'add-ons'} selected:
                          </strong>{' '}
                          {formatAddonSummary(selectedPricingAddons, 140)}
                        </span>
                      ) : (
                        <span>
                          No add-ons selected yet — pick any items above or launch with either
                          website plan above on its own.
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <span className="font-mono tabular-nums font-bold text-sm text-[#2563EB]">
                        {pricingAddonsTotal > 0
                          ? `+${formatCurrency(pricingAddonsTotal)} one-time add-ons`
                          : '+$0.00 add-ons'}
                      </span>
                      {pricingAddonsTotal > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              handleChoosePlanForInquiry('growth_plan', selectedPricingAddons)
                            }
                            className="px-3.5 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-xs transition-colors whitespace-nowrap cursor-pointer"
                          >
                            Quote Growth ({formatCurrency(growthTotals.dueToday)} Est.)
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleChoosePlanForInquiry('outright_build', selectedPricingAddons)
                            }
                            className="px-3.5 py-2 rounded-lg bg-[#070B14] hover:bg-[#0F172A] text-white font-bold text-xs transition-colors whitespace-nowrap cursor-pointer"
                          >
                            Quote Outright ({formatCurrency(outrightTotals.dueToday)} Est.)
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Detailed Project Quote & Proposal Inquiry (Skip-The-Shop Style) */}
            <section
              id="mockup-form"
              className="py-14 sm:py-16 bg-[#0B1222] text-white border-t border-[#1E293B]"
              aria-labelledby="preview-configurator-heading"
            >
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
                  <div className="lg:col-span-5 space-y-5 lg:sticky lg:top-24">
                    <p className="text-xs font-bold uppercase tracking-widest text-[#38BDF8]">
                      Detailed Project Quote &amp; Proposal System
                    </p>
                    <h2
                      id="preview-configurator-heading"
                      className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight text-white leading-tight"
                    >
                      Request Your Custom Website Quote &amp; Proposal
                    </h2>
                    <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                      Tell us about your business, custom features, and Day-One add-ons. Your
                      detailed inquiry goes straight to Marley&apos;s quoting desk with an instant
                      confirmation email, followed by your interactive proposal &amp; digital
                      12-month contract e-signature link.
                    </p>

                    <div className="p-5 rounded-2xl bg-[#0F172A] border border-[#1E293B] space-y-3">
                      <p className="text-xs font-bold uppercase tracking-wider text-[#38BDF8]">
                        Live Estimated Quote Breakdown
                      </p>
                      <div className="flex items-baseline justify-between gap-2 pb-2.5 border-b border-white/10">
                        <span className="text-xs text-slate-300">Selected Launch Plan</span>
                        <span className="text-sm font-bold text-white">
                          {inquiryEstimate.planName}
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs text-slate-300">Estimated Setup / Deposit</span>
                        <span
                          data-testid="inquiry-est-setup"
                          className="font-mono font-extrabold text-xl text-[#38BDF8]"
                        >
                          {formatCurrency(inquiryEstimate.estimatedSetup)}
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs text-slate-300">Estimated Monthly</span>
                        <span
                          data-testid="inquiry-est-monthly"
                          className="font-mono font-bold text-base text-emerald-400"
                        >
                          {formatCurrency(inquiryEstimate.estimatedMonthly)}/mo
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 pt-1">
                        {heroPlanTab === 'growth_plan'
                          ? `12-month contract ($149/mo) with maintenance included, then flat $${POST_CONTRACT_MAINTENANCE_RATE}/mo until canceled. Automated digital e-signature contract unlocks upon proposal acceptance.`
                          : `100% ownership with Month 1 FREE bug fixes, then optional flat $${MAINTENANCE_MONTHLY_RATE}/mo maintenance (cancel anytime).`}
                      </p>
                    </div>
                  </div>

                  <div className="lg:col-span-7">
                    <div className="bg-white rounded-2xl border border-[#DCE4F0] shadow-2xl overflow-hidden text-[#070B14]">
                      <div className="bg-[#070B14] px-6 py-4 flex items-center justify-between border-b border-[#1E293B]">
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                            First {FOUNDING_CLIENT_LIMIT} Clients Founding Sale · Code{' '}
                            {LAUNCH_PROMO_CODE} (25% OFF)
                          </p>
                          <h3 className="font-display font-extrabold text-xl text-white mt-0.5">
                            Detailed Project Quote Inquiry
                          </h3>
                        </div>
                        <CalendarCheck2 className="w-5 h-5 text-[#38BDF8] shrink-0" />
                      </div>

                      <div className="p-6">
                        {!submittedPreview ? (
                          <form
                            onSubmit={handleLeadSubmit}
                            noValidate
                            data-testid="detailed-quote-form"
                            className="space-y-4"
                          >
                            <div
                              role="tablist"
                              aria-label="Preferred launch plan"
                              className="grid grid-cols-2 gap-1.5 p-1 bg-[#F4F7FB] rounded-xl border border-[#DCE4F0]"
                            >
                              <button
                                type="button"
                                role="tab"
                                aria-selected={heroPlanTab === 'growth_plan'}
                                onClick={() => setHeroPlanTab('growth_plan')}
                                className={`py-2 px-3 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                                  heroPlanTab === 'growth_plan'
                                    ? 'bg-[#2563EB] text-white'
                                    : 'text-slate-600 hover:text-[#070B14]'
                                }`}
                              >
                                $149/mo Growth (12-Mo Contract)
                              </button>
                              <button
                                type="button"
                                role="tab"
                                aria-selected={heroPlanTab === 'outright_build'}
                                onClick={() => setHeroPlanTab('outright_build')}
                                className={`py-2 px-3 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                                  heroPlanTab === 'outright_build'
                                    ? 'bg-[#2563EB] text-white'
                                    : 'text-slate-600 hover:text-[#070B14]'
                                }`}
                              >
                                $1,200 Outright Build
                              </button>
                            </div>

                            {formError && (
                              <div
                                role="alert"
                                className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium"
                              >
                                {formError}
                              </div>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label
                                  htmlFor="bizName"
                                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1"
                                >
                                  Business Name *
                                </label>
                                <input
                                  id="bizName"
                                  type="text"
                                  required
                                  value={bizName}
                                  onChange={(e) => setBizName(e.target.value)}
                                  placeholder="e.g., Canyon Peak Detailing"
                                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-[#070B14] placeholder-slate-400 text-sm focus:outline-none focus:border-[#2563EB]"
                                />
                              </div>

                              <div>
                                <label
                                  htmlFor="contactName"
                                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1"
                                >
                                  Your Full Name *
                                </label>
                                <input
                                  id="contactName"
                                  type="text"
                                  value={contactName}
                                  onChange={(e) => setContactName(e.target.value)}
                                  placeholder="e.g., Jordan Vance"
                                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-[#070B14] placeholder-slate-400 text-sm focus:outline-none focus:border-[#2563EB]"
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label
                                  htmlFor="bizEmail"
                                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1"
                                >
                                  Email Address (for Proposal &amp; E-Sign) *
                                </label>
                                <input
                                  id="bizEmail"
                                  type="email"
                                  required
                                  value={bizEmail}
                                  onChange={(e) => setBizEmail(e.target.value)}
                                  placeholder="owner@yourbusiness.com"
                                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-[#070B14] placeholder-slate-400 text-sm focus:outline-none focus:border-[#2563EB]"
                                />
                              </div>

                              <div>
                                <label
                                  htmlFor="bizPhone"
                                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1"
                                >
                                  Phone Number *
                                </label>
                                <input
                                  id="bizPhone"
                                  type="tel"
                                  value={bizPhone}
                                  onChange={(e) => setBizPhone(e.target.value)}
                                  placeholder="(801) 555-0199"
                                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-[#070B14] placeholder-slate-400 text-sm font-mono focus:outline-none focus:border-[#2563EB]"
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label
                                  htmlFor="bizTrade"
                                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1"
                                >
                                  Business Type *
                                </label>
                                <select
                                  id="bizTrade"
                                  value={bizTrade}
                                  onChange={(e) => setBizTrade(e.target.value)}
                                  className="w-full px-3 py-2.5 rounded-xl bg-white border border-slate-300 text-[#070B14] text-sm focus:outline-none focus:border-[#2563EB]"
                                >
                                  {BUSINESS_TYPE_OPTIONS.map((option) => (
                                    <option key={option} value={option}>
                                      {option}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div>
                                <label
                                  htmlFor="bizCity"
                                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1"
                                >
                                  City &amp; Service Area *
                                </label>
                                <input
                                  id="bizCity"
                                  type="text"
                                  required
                                  value={bizCity}
                                  onChange={(e) => setBizCity(e.target.value)}
                                  placeholder="e.g., Salt Lake City, UT"
                                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-[#070B14] placeholder-slate-400 text-sm focus:outline-none focus:border-[#2563EB]"
                                />
                              </div>
                            </div>

                            {bizTrade === 'Other Business Type' && (
                              <div>
                                <label
                                  htmlFor="customBizTrade"
                                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1"
                                >
                                  Describe Your Business Type *
                                </label>
                                <input
                                  id="customBizTrade"
                                  type="text"
                                  required
                                  value={customBizTrade}
                                  onChange={(e) => setCustomBizTrade(e.target.value)}
                                  placeholder="e.g., Pet Grooming, Tutoring, Dental Clinic, Catering..."
                                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-[#070B14] placeholder-slate-400 text-sm focus:outline-none focus:border-[#2563EB]"
                                />
                              </div>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label
                                  htmlFor="bizTimeline"
                                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1"
                                >
                                  Target Launch Timeline
                                </label>
                                <select
                                  id="bizTimeline"
                                  value={bizTimeline}
                                  onChange={(e) => setBizTimeline(e.target.value)}
                                  className="w-full px-3 py-2.5 rounded-xl bg-white border border-slate-300 text-[#070B14] text-sm focus:outline-none focus:border-[#2563EB]"
                                >
                                  {TARGET_TIMELINE_OPTIONS.map((t) => (
                                    <option key={t} value={t}>
                                      {t}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div>
                                <label
                                  htmlFor="bizWebsite"
                                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1"
                                >
                                  Current Website / Social (Optional)
                                </label>
                                <input
                                  id="bizWebsite"
                                  type="text"
                                  value={bizWebsite}
                                  onChange={(e) => setBizWebsite(e.target.value)}
                                  placeholder="e.g., instagram.com/yourshop"
                                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-[#070B14] placeholder-slate-400 text-sm focus:outline-none focus:border-[#2563EB]"
                                />
                              </div>
                            </div>

                            <div>
                              <label
                                htmlFor="bizScope"
                                className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1"
                              >
                                Project Details, Services &amp; Quoting Features Needed
                              </label>
                              <textarea
                                id="bizScope"
                                rows={3}
                                value={bizScope}
                                onChange={(e) => setBizScope(e.target.value)}
                                placeholder="Describe your service tiers, booking blocks, travel radius math, VIN/intake fields, or anything you want built..."
                                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-[#070B14] placeholder-slate-400 text-sm focus:outline-none focus:border-[#2563EB]"
                              />
                            </div>

                            <div className="space-y-1.5">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700 block">
                                Day-One Launch Add-Ons (Optional · 25% OFF)
                              </span>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {PACKAGE_ADDONS.map((addon) => {
                                  const checked = leadAddons.includes(addon.id);
                                  return (
                                    <label
                                      key={addon.id}
                                      htmlFor={`hero-addon-${addon.id}`}
                                      className={`flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-xl border cursor-pointer transition-colors text-[11px] ${
                                        checked
                                          ? 'bg-blue-50/80 border-[#2563EB] text-[#070B14]'
                                          : 'bg-[#F4F7FB] border-[#DCE4F0] text-slate-700 hover:border-slate-300'
                                      }`}
                                    >
                                      <span className="flex items-center gap-1.5 min-w-0">
                                        <input
                                          id={`hero-addon-${addon.id}`}
                                          type="checkbox"
                                          checked={checked}
                                          onChange={() => toggleLeadAddon(addon.id)}
                                          className="h-3.5 w-3.5 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB] shrink-0"
                                        />
                                        <span className="font-semibold truncate">
                                          {addon.shortName}
                                        </span>
                                      </span>
                                      <span className="font-mono font-bold text-[#2563EB] shrink-0">
                                        +${addon.price}
                                      </span>
                                    </label>
                                  );
                                })}
                              </div>
                            </div>

                            <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-200/80 space-y-1.5">
                              <label
                                htmlFor="bizReferralCode"
                                className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-[#1D4ED8]"
                              >
                                <span className="inline-flex items-center gap-1.5">
                                  <Gift className="w-3.5 h-3.5 shrink-0" />
                                  <span>Client Referral Code (Optional)</span>
                                </span>
                                <span className="font-mono font-semibold text-emerald-700 normal-case">
                                  50% Off Rewards
                                </span>
                              </label>
                              <input
                                id="bizReferralCode"
                                data-testid="quote-referral-code-input"
                                type="text"
                                value={referralCodeInput}
                                onChange={(e) => setReferralCodeInput(e.target.value.toUpperCase())}
                                placeholder="e.g., MA1900 (Initials + last 4 of phone)"
                                maxLength={24}
                                className="w-full px-3.5 py-2 rounded-lg bg-white border border-blue-200 text-[#070B14] placeholder-slate-400 text-xs font-mono uppercase focus:outline-none focus:border-[#2563EB]"
                              />
                              <p className="text-[11px] text-slate-600 leading-snug">
                                Referred by an existing ADD client? Enter their code here—once you
                                sign up and your site build is accepted, they earn{' '}
                                <strong>
                                  {MAINTENANCE_REWARD_DISCOUNT_PERCENT}% OFF a Month of Maintenance
                                  (${MAINTENANCE_REWARD_DISCOUNTED_PRICE} vs $
                                  {MAINTENANCE_MONTHLY_RATE}/mo)
                                </strong>
                                .
                              </p>
                            </div>

                            <button
                              type="submit"
                              disabled={submitting}
                              data-testid="submit-detailed-quote-btn"
                              className="w-full py-3.5 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white font-bold text-sm transition-colors flex items-center justify-center gap-2"
                            >
                              <span>
                                {submitting
                                  ? 'Submitting Detailed Quote...'
                                  : `Submit Detailed Quote Inquiry (${formatCurrency(
                                      inquiryEstimate.estimatedSetup
                                    )} Est. Setup)`}
                              </span>
                              <Send className="w-4 h-4" />
                            </button>

                            <p className="text-center text-xs text-slate-500">
                              No payment due today. Instant inquiry confirmation + custom proposal
                              sent to your email.
                            </p>
                          </form>
                        ) : (
                          <div
                            className="text-center py-4 space-y-4"
                            role="status"
                            data-testid="quote-submitted-confirmation"
                          >
                            <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 mx-auto">
                              <CheckCircle2 className="w-6 h-6" />
                            </div>
                            <div>
                              <h3 className="font-display font-bold text-xl text-[#070B14]">
                                Detailed Quote Inquiry Received for {submittedPreview.bizName}
                              </h3>
                              <p className="text-slate-600 text-xs sm:text-sm mt-1.5 leading-relaxed">
                                Thanks, <strong className="text-[#070B14]">{submittedPreview.contactName}</strong>!
                                Your {submittedPreview.bizTrade} inquiry for{' '}
                                <strong>{submittedPreview.bizCity}</strong> (Est.{' '}
                                <span className="font-mono font-bold text-[#070B14]">
                                  {formatCurrency(submittedPreview.estimatedSetup)} setup
                                </span>{' '}
                                ·{' '}
                                <span className="font-mono font-bold text-[#2563EB]">
                                  {formatCurrency(submittedPreview.estimatedMonthly)}/mo
                                </span>
                                ) is now on Marley&apos;s quoting desk.
                              </p>
                              {submittedPreview.autoEmailSent && (
                                <p className="mt-2 text-xs text-emerald-700 font-semibold">
                                  ✓ Auto-emailer confirmation logged for {submittedPreview.bizContact}.
                                </p>
                              )}
                              {submittedPreview.referralCode && (
                                <p
                                  data-testid="quote-referral-confirmed"
                                  className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold"
                                >
                                  <Gift className="w-3.5 h-3.5 shrink-0" />
                                  <span>
                                    Referral code{' '}
                                    <span className="font-mono font-bold">
                                      {submittedPreview.referralCode}
                                    </span>{' '}
                                    attached — unlocks {MAINTENANCE_REWARD_DISCOUNT_PERCENT}% OFF a
                                    month of maintenance (${MAINTENANCE_REWARD_DISCOUNTED_PRICE} vs
                                    ${MAINTENANCE_MONTHLY_RATE}/mo) once signed up &amp; accepted.
                                  </span>
                                </p>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setSubmittedPreview(null);
                                  setBizName('');
                                  setContactName('');
                                  setBizEmail('');
                                  setBizPhone('');
                                  setCustomBizTrade('');
                                  setBizCity('');
                                  setBizWebsite('');
                                  setBizScope('');
                                  setReferralCodeInput('');
                                  setLeadAddons([]);
                                }}
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8]"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Submit another inquiry</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onSelectSubscriptionPlan(
                                    heroPlanTab,
                                    submittedPreview.leadAddons,
                                    includeMaintenance
                                  )
                                }
                                className="px-4 py-2 rounded-lg bg-[#070B14] hover:bg-[#0F172A] text-xs font-bold text-white"
                              >
                                Skip Wait &amp; Subscribe Now
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}

        {/* ================================================================= */}
        {/* PAGE 3: LIVE QUOTE & BOOKING SIMULATOR                            */}
        {/* ================================================================= */}
        {activePage === 'simulator' && (
          <>
            <LiveSimulator
              customEngine={customEngine}
              onSimulateBooking={onSimulateBookingToWorkspace}
            />

            <section className="py-12 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="rounded-2xl bg-[#070B14] border border-[#1E293B] p-6 sm:p-8 text-white flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-amber-400">
                    Ready for Your Own Live Booking Engine? · First {FOUNDING_CLIENT_LIMIT} Clients
                    Only
                  </p>
                  <h2 className="font-display font-extrabold text-2xl mt-1">
                    Launch Your Custom Quote System in 2 Weeks (or Faster with Priority)
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => onNavigatePage('pricing')}
                    className="px-5 py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-sm transition-colors inline-flex items-center gap-2"
                  >
                    <span>View Plans &amp; Pricing</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigatePage('case-study')}
                    className="px-5 py-3 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] border border-[#1E293B] text-white font-semibold text-sm transition-colors"
                  >
                    See Skip The Shop Case Study
                  </button>
                </div>
              </div>
            </section>
          </>
        )}

        {/* ================================================================= */}
        {/* PAGE 4: PLATFORM FEATURES                                         */}
        {/* ================================================================= */}
        {activePage === 'features' && (
          <>
            <section
              id="features"
              className="py-16 sm:py-20 bg-[#070B14] text-white"
              aria-labelledby="features-heading"
            >
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="max-w-2xl mb-12">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#38BDF8] mb-2">
                    Why Choose Aubain Design and Digital (ADD) · Any Industry, Any Business Model
                  </p>
                  <h1
                    id="features-heading"
                    className="font-display font-extrabold text-3xl sm:text-4xl text-white"
                  >
                    Custom Quoting &amp; Booking Without Texting Prices at 9 PM
                  </h1>
                  <p className="mt-3 text-slate-400 text-base leading-relaxed">
                    Generic brochure sites still force you to estimate jobs over text. Whether you
                    run a studio, clinic, agency, storefront, or field team, every ADD system ships
                    with instant pricing, custom 1-hr / 2-hr booking blocks, and a private owner
                    portal.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
                  {pillars.map(({ num, title, description, icon: Icon }) => (
                    <div
                      key={num}
                      className="card-dark rounded-2xl p-6 flex flex-col justify-between gap-4 hover:border-[#38BDF8]/45 transition-colors w-full"
                    >
                      <div>
                        <div className="flex items-center justify-between mb-4">
                          <span className="font-mono text-sm font-extrabold text-[#38BDF8]">
                            {num}
                          </span>
                          <Icon className="w-5 h-5 text-[#38BDF8]/85" />
                        </div>
                        <h2 className="font-display font-extrabold text-lg text-white mb-2">
                          {title}
                        </h2>
                        <p className="text-slate-300 text-sm leading-relaxed">{description}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Turnaround & Day-One Launch Workflow */}
            <section className="py-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {[
                  {
                    step: 'Step 01',
                    title: '60-Second Custom Preview',
                    body: 'We map your services, optional travel zone, and custom 1-hour or 2-hour booking blocks into an interactive preview tailored to your business.',
                  },
                  {
                    step: 'Step 02',
                    title: '2-Week Build (or Priority Express)',
                    body: 'Standard turnkey launch in 2 weeks — or jump straight to the front of the production queue with our +$150 Priority Turnaround upgrade.',
                  },
                  {
                    step: 'Step 03',
                    title: 'Day-One Ready + Ongoing Maintenance',
                    body: 'Launch with your custom domain, optional 3D logo & QR print kit, and cancel-anytime Website Maintenance so your site stays fast and updated.',
                  },
                ].map((item) => (
                  <div key={item.step} className="card-light rounded-2xl p-6 space-y-2.5">
                    <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#2563EB]">
                      {item.step}
                    </span>
                    <h3 className="font-display font-extrabold text-xl text-[#070B14]">
                      {item.title}
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{item.body}</p>
                  </div>
                ))}
              </div>

              <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigatePage('pricing')}
                  className="px-6 py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-sm transition-colors inline-flex items-center gap-2"
                >
                  <span>Explore Plans &amp; Founding Rates</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigatePage('simulator')}
                  className="px-6 py-3 rounded-xl bg-[#070B14] hover:bg-[#0F172A] text-white font-semibold text-sm transition-colors inline-flex items-center gap-2"
                >
                  <Sliders className="w-4 h-4 text-[#38BDF8]" />
                  <span>Try Live Simulator</span>
                </button>
              </div>
            </section>
          </>
        )}

        {/* ================================================================= */}
        {/* PAGE 5: FEATURED LIVE CASE STUDY — SKIP THE SHOP L.L.C.           */}
        {/* ================================================================= */}
        {activePage === 'case-study' && (
          <section
            id="case-study"
            className="py-14 sm:py-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8"
            aria-labelledby="case-study-heading"
          >
            <div className="card-light rounded-2xl p-6 sm:p-10 lg:p-12">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
                <div className="lg:col-span-6 space-y-5">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#2563EB]">
                    Featured Live Production Build · One Example of Our Custom Systems
                  </p>

                  <div>
                    <h1
                      id="case-study-heading"
                      className="font-display font-extrabold text-3xl sm:text-4xl text-[#070B14]"
                    >
                      Skip The Shop L.L.C.
                    </h1>
                    <p className="text-slate-600 font-medium text-sm mt-1.5 inline-flex items-center gap-1.5">
                      <Navigation className="w-4 h-4 text-[#2563EB]" />
                      <span>Automotive Service Build · Northern Utah</span>
                    </p>
                  </div>

                  <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
                    Whether your business runs in-shop, in-studio, online, or on-site, we tailor
                    every calculator and booking rule to your exact workflow. For Skip The Shop
                    L.L.C., we engineered their complete production web platform from the ground up
                    with instant VIN sizing, custom time blocks, and an owner command portal.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    {[
                      'Dual-tier Basic ($35) & Full Service ($50) labor packages',
                      '17-digit VIN decoder + $0 install labor add-on toggles',
                      '5-mile free zone + $3/mi radius up to 20 driving miles',
                      '2-way itemized quote confirmation before dispatch',
                      'Custom 1-hour & 2-hour calendar blocks with zero double-bookings',
                      'Private owner portal with rewards & customer tracking',
                    ].map((text) => (
                      <div key={text} className="flex items-start gap-2 text-sm text-slate-700">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-1" />
                        <span>{text}</span>
                      </div>
                    ))}
                  </div>

                  <div className="pt-2 flex flex-wrap items-center gap-3">
                    <a
                      href="https://www.skiptheshop.site/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-sm transition-colors"
                    >
                      <span>Visit Live Site</span>
                      <span className="font-mono text-xs text-blue-100">skiptheshop.site</span>
                      <ArrowUpRight className="w-4 h-4" />
                    </a>
                    <button
                      type="button"
                      onClick={() => onNavigatePage('pricing')}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#070B14] hover:bg-[#0F172A] text-white font-semibold text-sm transition-colors"
                    >
                      <span>Build One for My Business</span>
                      <ArrowRight className="w-4 h-4 text-[#38BDF8]" />
                    </button>
                  </div>
                </div>

                {/* Live Production Site Browser Frame */}
                <div className="lg:col-span-6">
                  <div className="rounded-2xl bg-[#070B14] border border-[#1E293B] shadow-xl overflow-hidden text-white">
                    <div className="px-4 py-3 bg-[#0F172A] border-b border-[#1E293B] flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-mono text-slate-300">
                        <Lock className="w-3 h-3 text-emerald-400" />
                        <span>https://www.skiptheshop.site</span>
                      </div>
                      <span className="text-[11px] font-mono text-[#38BDF8]">
                        Live Production Site
                      </span>
                    </div>

                    <div className="w-full h-[460px] bg-[#111317] relative">
                      <iframe
                        src="https://www.skiptheshop.site/"
                        title="Skip The Shop L.L.C. Live Production Website"
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full border-0 bg-[#111317]"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* ================================================================= */}
        {/* PAGE 6: TESTIMONIALS — GOOGLE REVIEWS & WEBSITE REVIEWS           */}
        {/* ================================================================= */}
        {activePage === 'testimonials' && (
          <TestimonialsPage user={user} onNavigatePage={onNavigatePage} />
        )}

        {/* ================================================================= */}
        {/* PAGE 7: CONTACT US                                                */}
        {/* ================================================================= */}
        {activePage === 'contact' && <ContactPage onNavigatePage={onNavigatePage} />}
      </div>

      {/* DEDICATED BOTTOM-OF-PAGE CONTACT US TAB BAR */}
      <div className="bg-[#F4F7FB] border-t border-[#DCE4F0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 flex justify-center">
          <div
            role="tablist"
            aria-label="Bottom Contact Navigation"
            className="inline-flex items-end gap-2"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activePage === 'contact'}
              data-testid="bottom-contact-tab"
              onClick={() => onNavigatePage('contact')}
              className={`inline-flex items-center gap-2.5 px-7 py-3.5 rounded-t-2xl border-t border-x font-display font-bold text-sm sm:text-base transition-colors ${
                activePage === 'contact'
                  ? 'bg-[#070B14] border-[#38BDF8] text-[#38BDF8] shadow-lg'
                  : 'bg-[#070B14] hover:bg-[#0F172A] border-[#1E293B] text-white'
              }`}
            >
              <Mail className="w-4 h-4 text-[#38BDF8]" />
              <span>Contact Us</span>
              <ArrowRight className="w-4 h-4 text-[#38BDF8]" />
            </button>
          </div>
        </div>
      </div>

      {/* SHARED DARK OBSIDIAN FOOTER */}
      <footer className="bg-[#070B14] text-slate-300 border-t border-[#1E293B] py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-10 border-b border-[#1E293B]">
            <div className="md:col-span-5 space-y-4">
              <div className="flex items-center gap-3.5">
                <img
                  src="/src/assets/images/add_gaming_logo_1797324133389.jpg"
                  alt="Aubain Design and Digital gaming emblem logo"
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-2xl object-cover ring-1 ring-[#38BDF8]/50 bg-[#070B14] shrink-0"
                />
                <div>
                  <span className="font-display font-extrabold text-xl sm:text-2xl tracking-tight text-white block leading-tight">
                    Aubain Design <span className="text-[#38BDF8]">and Digital</span>
                  </span>
                  <span className="text-[11px] font-mono uppercase tracking-widest text-slate-400 block mt-0.5">
                    ADD · Digital Systems Agency
                  </span>
                </div>
              </div>
              <p className="text-sm text-slate-400 leading-relaxed max-w-sm">
                Custom quoting, flexible 1-hr &amp; 2-hr booking blocks, and private owner command
                portals engineered for any business type.
              </p>
            </div>

            <div className="md:col-span-3 space-y-2.5 text-sm">
              <h3 className="font-display font-bold text-white text-sm">Pages</h3>
              <ul className="space-y-2 text-slate-400">
                {(
                  [
                    { id: 'home', label: 'Home Overview' },
                    { id: 'pricing', label: 'Plans & Pricing' },
                    { id: 'simulator', label: 'Live Quote Simulator' },
                    { id: 'features', label: 'Features' },
                    { id: 'case-study', label: 'Featured Case Study' },
                    { id: 'testimonials', label: 'Testimonials & Reviews' },
                    { id: 'contact', label: 'Contact Us' },
                  ] as { id: MarketingPage; label: string }[]
                ).map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onNavigatePage(item.id)}
                      className="hover:text-white transition-colors text-left"
                    >
                      {item.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="md:col-span-4 space-y-3 text-sm">
              <h3 className="font-display font-bold text-white text-sm">Client Access</h3>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={user ? onOpenDashboard : onOpenAuth}
                  className="px-4 py-2.5 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] border border-[#1E293B] text-xs font-semibold text-white text-left transition-colors"
                >
                  Client Account &amp; Billing
                </button>
                <button
                  type="button"
                  onClick={() => onNavigatePage('pricing')}
                  className="px-4 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-bold text-white text-left transition-colors inline-flex items-center"
                >
                  View Founding Rates
                </button>
              </div>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
            <p>&copy; 2026 Aubain Design and Digital (ADD). All rights reserved.</p>
            <p>
              Featured Production Build:{' '}
              <a
                href="https://www.skiptheshop.site/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-slate-300 hover:text-white underline"
              >
                skiptheshop.site
              </a>
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}

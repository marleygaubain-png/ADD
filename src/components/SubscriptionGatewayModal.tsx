import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Tag,
  Wrench,
  X,
} from 'lucide-react';
import { addMonthsToDate, formatShortDate } from '../lib/contract';
import {
  FOUNDING_CLIENT_LIMIT,
  FULL_MAINTENANCE_MONTHLY_RATE,
  LAUNCH_DISCOUNT_PERCENT,
  LAUNCH_PROMO_CODE,
  MAINTENANCE_MONTHLY_RATE,
  PACKAGE_ADDONS,
  PLANS,
  POST_CONTRACT_MAINTENANCE_RATE,
  calculateCheckoutTotals,
  detectCardBrand,
  formatCurrency,
  normalizeAddonIds,
  validateCardExpiry,
  validateCardNumberLuhn,
} from '../lib/pricing';
import {
  detectEmbeddedIframe,
  isTrustedSquareCheckoutUrl,
  shouldUseExternalTabForSquare,
} from '../lib/squareHandoff';
import type {
  AddonId,
  GatewayMode,
  MaintenanceStatus,
  PlanId,
  UserProfile,
} from '../types';

export interface CheckoutCompletionPayload {
  planId: PlanId;
  planName: string;
  setupFee: number;
  dueToday: number;
  monthlyAmount: number;
  includeMaintenance: boolean;
  maintenanceStatus: MaintenanceStatus;
  maintenanceMonthlyAmount: number;
  maintenancePostContractRate: number;
  maintenanceFirstMonthFree: boolean;
  priorityTurnaround: boolean;
  selectedAddons: AddonId[];
  billingEmail: string;
  businessName: string;
  phoneNumber?: string;
  cardBrand: string;
  cardLast4: string;
  gatewayMode: GatewayMode;
  sessionRef: string;
  nextBillingDate: string;
  contractStartDate?: string;
  contractEndDate?: string;
  contractMonthsTotal?: number;
}

interface SubscriptionGatewayModalProps {
  isOpen: boolean;
  initialPlanId: PlanId;
  initialAddonIds?: AddonId[];
  initialIncludeMaintenance?: boolean;
  user: UserProfile | null;
  defaultBusinessName?: string;
  onClose: () => void;
  onCheckoutSuccess: (payload: CheckoutCompletionPayload) => Promise<void>;
}

export function SubscriptionGatewayModal({
  isOpen,
  initialPlanId,
  initialAddonIds = [],
  initialIncludeMaintenance = true,
  user,
  defaultBusinessName = '',
  onClose,
  onCheckoutSuccess,
}: SubscriptionGatewayModalProps) {
  const [planId, setPlanId] = useState<PlanId>(initialPlanId);
  const [selectedAddons, setSelectedAddons] = useState<AddonId[]>(
    normalizeAddonIds(initialAddonIds)
  );
  const [includeMaintenance, setIncludeMaintenance] = useState<boolean>(
    initialIncludeMaintenance
  );
  const [serverSquareAvailable, setServerSquareAvailable] = useState<boolean>(false);
  const [gatewayMode, setGatewayMode] = useState<GatewayMode>('sandbox');
  const [billingEmail, setBillingEmail] = useState(user?.email || '');
  const [businessName, setBusinessName] = useState(
    defaultBusinessName || user?.businessName || ''
  );
  const [phoneNumber, setPhoneNumber] = useState(user?.phoneNumber || '');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvc, setCardCvc] = useState('');
  const [promoInput, setPromoInput] = useState(LAUNCH_PROMO_CODE);
  const [launchCodeApplied, setLaunchCodeApplied] = useState<boolean>(true);
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    label: string;
    setupDiscount: number;
    isLaunchCode?: boolean;
  } | null>({
    code: LAUNCH_PROMO_CODE,
    label: `${LAUNCH_DISCOUNT_PERCENT}% OFF First ${FOUNDING_CLIENT_LIMIT} Launch Sale`,
    setupDiscount: 0,
    isLaunchCode: true,
  });
  const [promoError, setPromoError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [pendingSquareSession, setPendingSquareSession] = useState<{
    checkoutUrl: string;
    sessionId: string;
    dueToday: number;
  } | null>(null);
  const [verifyingSquare, setVerifyingSquare] = useState(false);
  const [squareStatusHint, setSquareStatusHint] = useState<string | null>(null);

  useEffect(() => {
    setPlanId(initialPlanId);
  }, [initialPlanId]);

  useEffect(() => {
    if (isOpen) {
      setSelectedAddons(normalizeAddonIds(initialAddonIds));
      setIncludeMaintenance(initialIncludeMaintenance);
      setLaunchCodeApplied(true);
      setPromoInput(LAUNCH_PROMO_CODE);
      setAppliedPromo({
        code: LAUNCH_PROMO_CODE,
        label: `${LAUNCH_DISCOUNT_PERCENT}% OFF First ${FOUNDING_CLIENT_LIMIT} Launch Sale`,
        setupDiscount: 0,
        isLaunchCode: true,
      });
      setPromoError(null);
      setSubmitError(null);
      setPendingSquareSession(null);
      setSquareStatusHint(null);
    }
  }, [isOpen, initialAddonIds, initialIncludeMaintenance]);

  useEffect(() => {
    if (user?.email && !billingEmail) {
      setBillingEmail(user.email);
    }
    if ((defaultBusinessName || user?.businessName) && !businessName) {
      setBusinessName(defaultBusinessName || user?.businessName || '');
    }
    if (user?.phoneNumber && !phoneNumber) {
      setPhoneNumber(user.phoneNumber);
    }
  }, [user, defaultBusinessName]);

  useEffect(() => {
    if (!isOpen) return;
    fetch('/api/checkout/config')
      .then((r) => r.json())
      .then((data) => {
        if (data?.mode === 'square') {
          setServerSquareAvailable(true);
          setGatewayMode('square');
        } else {
          setServerSquareAvailable(false);
          setGatewayMode('sandbox');
        }
      })
      .catch(() => {
        setServerSquareAvailable(false);
        setGatewayMode('sandbox');
      });
  }, [isOpen]);

  const checkPendingSquareSession = async (sessionId: string, manual = false) => {
    if (!sessionId) return;
    if (manual) {
      setVerifyingSquare(true);
      setSquareStatusHint(null);
    }
    try {
      const res = await fetch(
        `/api/checkout/verify-session?session_id=${encodeURIComponent(sessionId)}`
      );
      const data = await res.json();
      if (res.ok && data?.verified) {
        const nowDate = new Date();
        const contractMonthsTotal = data.planId === 'growth_plan' ? 12 : 0;
        await onCheckoutSuccess({
          planId: data.planId,
          planName: data.planName,
          setupFee: data.dueToday,
          dueToday: data.dueToday,
          monthlyAmount: data.monthlyAmount,
          includeMaintenance: data.includeMaintenance !== false,
          maintenanceStatus:
            data.maintenanceStatus ||
            (data.planId === 'outright_build' ? 'active' : 'included'),
          maintenanceMonthlyAmount:
            typeof data.maintenanceMonthlyAmount === 'number'
              ? data.maintenanceMonthlyAmount
              : MAINTENANCE_MONTHLY_RATE,
          maintenancePostContractRate:
            typeof data.maintenancePostContractRate === 'number'
              ? data.maintenancePostContractRate
              : POST_CONTRACT_MAINTENANCE_RATE,
          maintenanceFirstMonthFree: Boolean(
            data.maintenanceFirstMonthFree ?? data.planId === 'outright_build'
          ),
          priorityTurnaround: Boolean(data.priorityTurnaround),
          selectedAddons: normalizeAddonIds(
            data.selectedAddons,
            Boolean(data.priorityTurnaround)
          ),
          billingEmail: data.billingEmail || billingEmail.trim(),
          businessName: data.businessName || businessName.trim(),
          phoneNumber: phoneNumber.trim() || undefined,
          cardBrand: data.cardBrand || 'Square',
          cardLast4: data.cardLast4 || '4242',
          gatewayMode: 'square',
          sessionRef: data.sessionRef,
          nextBillingDate: data.nextBillingDate,
          contractStartDate: formatShortDate(nowDate),
          contractEndDate:
            contractMonthsTotal > 0
              ? formatShortDate(addMonthsToDate(nowDate, contractMonthsTotal))
              : undefined,
          contractMonthsTotal,
        });
        setPendingSquareSession(null);
        onClose();
        return;
      }
      if (manual) {
        setSquareStatusHint(
          'Waiting for Square payment confirmation — finish paying in the Square tab, then click Verify again.'
        );
      }
    } catch {
      if (manual) {
        setSquareStatusHint('Could not check Square checkout status yet. Try again in a moment.');
      }
    } finally {
      if (manual) {
        setVerifyingSquare(false);
      }
    }
  };

  useEffect(() => {
    if (!isOpen || !pendingSquareSession?.sessionId) return;
    const timer = window.setInterval(() => {
      void checkPendingSquareSession(pendingSquareSession.sessionId, false);
    }, 2800);
    return () => window.clearInterval(timer);
  }, [isOpen, pendingSquareSession?.sessionId]);

  if (!isOpen) return null;

  const toggleAddon = (id: AddonId) => {
    setSelectedAddons((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const plan = PLANS[planId];
  const totals = calculateCheckoutTotals({
    planId,
    promoDiscount: appliedPromo?.setupDiscount ?? 0,
    addonIds: selectedAddons,
    includeMaintenance,
    applyLaunchCode: launchCodeApplied,
  });
  const { discount, dueToday, hasPriority } = totals;

  const formatCardInput = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 16);
    return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
  };

  const formatExpiryInput = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 4);
    if (digits.length >= 3) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
    return digits;
  };

  const handleApplyPromo = async () => {
    setPromoError(null);
    if (!promoInput.trim()) return;
    try {
      const res = await fetch('/api/checkout/validate-promo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: promoInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.valid) {
        setPromoError(data.error || 'Promo code not recognized. Try LAUNCH10.');
        return;
      }
      if (data.isLaunchCode || data.code === LAUNCH_PROMO_CODE) {
        setLaunchCodeApplied(true);
      }
      setAppliedPromo({
        code: data.code,
        label: data.label,
        setupDiscount: data.setupDiscount || 0,
        isLaunchCode: Boolean(data.isLaunchCode || data.code === LAUNCH_PROMO_CODE),
      });
    } catch {
      setPromoError('Unable to verify promo code right now.');
    }
  };

  const handleRemovePromo = () => {
    setLaunchCodeApplied(false);
    setAppliedPromo(null);
    setPromoInput('');
    setPromoError(null);
  };

  const handleFillTestCard = () => {
    setCardNumber('4242 4242 4242 4242');
    setCardExpiry('12/29');
    setCardCvc('424');
    setSubmitError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!billingEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(billingEmail.trim())) {
      setSubmitError('Enter a valid billing email address.');
      return;
    }
    if (businessName.trim().length < 2) {
      setSubmitError('Enter your business name.');
      return;
    }

    if (gatewayMode === 'sandbox') {
      if (!validateCardNumberLuhn(cardNumber)) {
        setSubmitError('Card number is invalid. Use test card 4242 4242 4242 4242.');
        return;
      }
      if (!validateCardExpiry(cardExpiry)) {
        setSubmitError('Enter a valid future expiration date (MM/YY).');
        return;
      }
      if (!/^\d{3,4}$/.test(cardCvc.trim())) {
        setSubmitError('Enter a valid 3- or 4-digit CVC.');
        return;
      }
    }

    setProcessing(true);
    try {
      const res = await fetch('/api/checkout/create-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planId,
          priorityTurnaround: hasPriority,
          addonIds: totals.selectedAddonIds,
          includeMaintenance,
          applyLaunchCode: launchCodeApplied,
          billingEmail: billingEmail.trim(),
          businessName: businessName.trim(),
          phoneNumber: phoneNumber.trim(),
          promoCode: appliedPromo?.code || '',
          forceSandbox: gatewayMode === 'sandbox',
          ...(gatewayMode === 'sandbox'
            ? {
                cardNumber,
                cardExpiry,
                cardCvc: cardCvc.trim(),
              }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error || 'Payment could not be completed.');
        setProcessing(false);
        return;
      }

      if (data.mode === 'square' && data.checkoutUrl) {
        if (!isTrustedSquareCheckoutUrl(data.checkoutUrl)) {
          setSubmitError('Received an invalid Square Checkout URL from server.');
          setProcessing(false);
          return;
        }
        // Square Hosted Checkout restricts iframe embedding. Inside an embedded preview frame,
        // open Square in a top-level browser tab while polling the server for completion.
        if (shouldUseExternalTabForSquare(detectEmbeddedIframe())) {
          setPendingSquareSession({
            checkoutUrl: data.checkoutUrl,
            sessionId: data.sessionId,
            dueToday: typeof data.dueToday === 'number' ? data.dueToday : dueToday,
          });
          setSquareStatusHint(null);
          setProcessing(false);
          return;
        }
        window.location.assign(data.checkoutUrl);
        return;
      }

      await onCheckoutSuccess({
        planId: data.planId,
        planName: data.planName,
        setupFee: plan.dueTodayAmount,
        dueToday: data.dueToday,
        monthlyAmount: data.monthlyAmount,
        includeMaintenance: data.includeMaintenance !== false,
        maintenanceStatus: data.maintenanceStatus || totals.maintenanceStatus,
        maintenanceMonthlyAmount:
          typeof data.maintenanceMonthlyAmount === 'number'
            ? data.maintenanceMonthlyAmount
            : totals.maintenanceMonthlyAmount,
        maintenancePostContractRate:
          typeof data.maintenancePostContractRate === 'number'
            ? data.maintenancePostContractRate
            : totals.maintenancePostContractRate,
        maintenanceFirstMonthFree: Boolean(
          data.maintenanceFirstMonthFree ?? totals.maintenanceFirstMonthFree
        ),
        priorityTurnaround: Boolean(data.priorityTurnaround),
        selectedAddons: normalizeAddonIds(data.selectedAddons, Boolean(data.priorityTurnaround)),
        billingEmail: data.billingEmail,
        businessName: data.businessName,
        phoneNumber: data.phoneNumber || phoneNumber.trim() || undefined,
        cardBrand: data.cardBrand || detectCardBrand(cardNumber),
        cardLast4: data.cardLast4,
        gatewayMode: data.mode,
        sessionRef: data.sessionRef,
        nextBillingDate: data.nextBillingDate,
        contractStartDate: data.contractStartDate,
        contractEndDate: data.contractEndDate,
        contractMonthsTotal: data.contractMonthsTotal,
      });
      onClose();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Checkout request failed.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="gateway-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0D1117]/85 backdrop-blur-md"
    >
      <div className="relative w-full max-w-3xl max-h-[90vh] card-metallic-featured rounded-xl overflow-hidden flex flex-col">
        {/* Dark Obsidian header bar */}
        <div className="shrink-0 px-6 py-4 bg-[#0D1117]/95 text-[#F4FAFF] flex items-center justify-between gap-4 border-b border-[#8E9BAE]/30">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/assets/aistudio/add_gaming_logo_1797324133389_183ddefb.jpg"
              alt="Aubain Design and Digital 3D metallic shield logo"
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-lg object-cover border border-[#8E9BAE]/55 bg-[#0D1117] logo-drop-glow shrink-0"
            />
            <div className="min-w-0">
              <h2
                id="gateway-modal-title"
                className="font-display font-extrabold text-lg sm:text-xl text-[#F4FAFF] leading-tight truncate"
              >
                Aubain Design <span className="text-[#4FC3F7]">and Digital</span>
              </h2>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8] flex items-center gap-1.5 mt-0.5">
                <Lock className="w-3 h-3 text-[#00E5FF]" />
                <span>Founding {FOUNDING_CLIENT_LIMIT} Clients Checkout</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout dialog"
            className="p-1.5 rounded-lg text-[#94A3B8] hover:text-[#F4FAFF] hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 overflow-y-auto">
          {/* Left Order Summary */}
          <div className="md:col-span-5 p-6 bg-[#141920] border-b md:border-b-0 md:border-r border-[#8E9BAE]/25 space-y-4">
            {/* Founding Offer Callout */}
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-400/40 text-amber-100 text-xs space-y-0.5">
              <p className="font-bold uppercase tracking-wider text-[10px] text-amber-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>First {FOUNDING_CLIENT_LIMIT} Clients Only · Founding Pricing</span>
              </p>
              <p className="text-[11px] text-amber-100/85 leading-snug">
                These introductory build &amp; maintenance rates are strictly locked for our first{' '}
                {FOUNDING_CLIENT_LIMIT} founding clients.
              </p>
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#00E5FF] mb-2">
                Choose Plan
              </p>
              <div className="space-y-2">
                {(['growth_plan', 'outright_build'] as PlanId[]).map((id) => {
                  const item = PLANS[id];
                  const selected = planId === id;
                  const priceLabel =
                    id === 'growth_plan'
                      ? `$${launchCodeApplied ? item.monthlyAmount : item.fullMonthlyAmount}/mo · 12-Mo Contract`
                      : includeMaintenance
                      ? `1st Mo Free → $${MAINTENANCE_MONTHLY_RATE}/mo`
                      : '1st Mo Free · $0/mo';
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPlanId(id)}
                      className={`w-full text-left p-3.5 rounded-lg border transition-all cursor-pointer ${
                        selected
                          ? 'bg-[#232931] border-[#00E5FF] shadow-[0_0_14px_rgba(0,229,255,0.18)]'
                          : 'surface-recessed hover:border-[#8E9BAE]/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#F4FAFF]">{item.name}</span>
                        <span className="font-mono tabular-nums text-[11px] font-bold text-[#4FC3F7]">
                          {priceLabel}
                        </span>
                      </div>
                      <p className="text-xs text-[#94A3B8] mt-0.5">{item.billingCadence}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Website Maintenance Subscription Toggle (Cancel Anytime on Both Plans) */}
            <div className="pt-3 border-t border-[#8E9BAE]/20 space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#00E5FF] flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5" />
                <span>Website Maintenance Subscription</span>
              </p>
              <label
                htmlFor="checkout-maintenance-toggle"
                className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors ${
                  includeMaintenance
                    ? 'bg-emerald-950/40 border-emerald-400/55'
                    : 'surface-recessed hover:border-[#8E9BAE]/55'
                }`}
              >
                <input
                  id="checkout-maintenance-toggle"
                  type="checkbox"
                  checked={includeMaintenance}
                  onChange={(e) => setIncludeMaintenance(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[#8E9BAE]/50 accent-[#00E5FF] shrink-0"
                />
                <div className="flex-1 min-w-0 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#F4FAFF]">
                      {planId === 'outright_build'
                        ? `Ongoing Maintenance ($${MAINTENANCE_MONTHLY_RATE}/mo)`
                        : `Post-Contract Maintenance ($${POST_CONTRACT_MAINTENANCE_RATE}/mo)`}
                    </span>
                    <span className="font-mono text-[11px] font-bold text-emerald-400 shrink-0">
                      $0 Today
                    </span>
                  </div>
                  <p className="text-[11px] text-[#94A3B8] leading-snug">
                    {planId === 'outright_build'
                      ? `Month 1 is FREE for bug fixes & launch tuning. Keep checked for $${MAINTENANCE_MONTHLY_RATE}/mo starting Month 2 (cancel anytime).`
                      : `Included FREE during your 12-month contract ($${MAINTENANCE_MONTHLY_RATE}/mo value). Continues at $${POST_CONTRACT_MAINTENANCE_RATE}/mo after Month 12 until canceled.`}
                  </p>
                </div>
              </label>
            </div>

            {/* Day-One Package Add-Ons Checklist */}
            <div className="pt-3 border-t border-[#8E9BAE]/20 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
                  Day-One Launch Add-Ons
                </p>
                {totals.selectedAddons.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedAddons([])}
                    className="text-[11px] font-semibold text-[#94A3B8] hover:text-[#F4FAFF] cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {PACKAGE_ADDONS.map((addon) => {
                  const checked = selectedAddons.includes(addon.id);
                  return (
                    <label
                      key={addon.id}
                      htmlFor={`checkout-addon-${addon.id}`}
                      className={`flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer transition-colors ${
                        checked
                          ? 'bg-[#232931] border-[#00E5FF]/70'
                          : 'surface-recessed hover:border-[#8E9BAE]/55'
                      }`}
                    >
                      <input
                        id={`checkout-addon-${addon.id}`}
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleAddon(addon.id)}
                        className="mt-0.5 h-3.5 w-3.5 rounded border-[#8E9BAE]/50 accent-[#00E5FF] shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#F4FAFF] truncate">
                            {addon.name}
                          </span>
                          <span className="font-mono tabular-nums text-xs font-bold text-[#4FC3F7] shrink-0 inline-flex items-center gap-1.5">
                            {launchCodeApplied && (
                              <span className="line-through text-[#64748B] font-normal">
                                ${addon.fullPrice}
                              </span>
                            )}
                            <span>+${launchCodeApplied ? addon.price : addon.fullPrice}</span>
                          </span>
                        </div>
                        <p className="text-[10px] text-[#94A3B8] truncate">{addon.deliverable}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 border-t border-[#8E9BAE]/20 space-y-2 text-xs">
              <div className="flex items-center justify-between text-[#CBD5E1]">
                <span>
                  {plan.id === 'outright_build'
                    ? '50% Launch Deposit'
                    : 'Initial Setup Fee ($150 Non-Refundable)'}
                </span>
                <span className="font-mono tabular-nums font-semibold text-[#F4FAFF] inline-flex items-center gap-1.5">
                  {launchCodeApplied && (
                    <span className="line-through text-[#64748B] font-normal">
                      {formatCurrency(totals.fullBaseDueToday)}
                    </span>
                  )}
                  <span>{formatCurrency(totals.baseDueToday)}</span>
                </span>
              </div>

              {totals.launchSavingsDueToday > 0 && (
                <div
                  data-testid="checkout-launch10-savings"
                  className="flex items-center justify-between text-emerald-400 font-semibold"
                >
                  <span>Code {LAUNCH_PROMO_CODE} ({LAUNCH_DISCOUNT_PERCENT}% OFF Today)</span>
                  <span className="font-mono tabular-nums">
                    -{formatCurrency(totals.launchSavingsDueToday)}
                  </span>
                </div>
              )}

              {discount > 0 && (
                <div className="flex items-center justify-between text-emerald-400 font-semibold">
                  <span>Promo ({appliedPromo?.code})</span>
                  <span className="font-mono tabular-nums">-{formatCurrency(discount)}</span>
                </div>
              )}

              {totals.selectedAddons.map((addon) => (
                <div
                  key={addon.id}
                  className="flex items-center justify-between gap-2 text-[#4FC3F7] font-semibold"
                >
                  <span className="truncate">{addon.shortName}</span>
                  <span className="font-mono tabular-nums shrink-0 inline-flex items-center gap-1.5">
                    {launchCodeApplied && (
                      <span className="line-through text-[#64748B] font-normal">
                        ${addon.fullPrice}
                      </span>
                    )}
                    <span>+{formatCurrency(launchCodeApplied ? addon.price : addon.fullPrice)}</span>
                  </span>
                </div>
              ))}

              {!hasPriority && (
                <div className="flex items-center justify-between text-[#94A3B8]">
                  <span>Standard Build Turnaround</span>
                  <span className="font-mono">2 Weeks ($0)</span>
                </div>
              )}

              <div className="flex items-center justify-between text-[#CBD5E1]">
                <span>
                  {plan.id === 'outright_build'
                    ? 'Maintenance (After Free Month 1)'
                    : 'Monthly Plan (12-Month Contract)'}
                </span>
                <span
                  data-testid="checkout-monthly-rate"
                  className="font-mono tabular-nums font-semibold text-[#F4FAFF] inline-flex items-center gap-1.5"
                >
                  {launchCodeApplied && totals.fullMonthlyAmount > totals.monthlyAmount && (
                    <span className="line-through text-[#64748B] font-normal">
                      {formatCurrency(totals.fullMonthlyAmount)}/mo
                    </span>
                  )}
                  <span>{formatCurrency(totals.monthlyAmount)}/mo</span>
                </span>
              </div>

              <p className="text-[11px] text-emerald-400 font-medium leading-snug">
                {totals.maintenanceSummary}
              </p>

              <div className="pt-3 border-t border-[#8E9BAE]/25 flex items-baseline justify-between">
                <span className="text-sm font-bold text-[#F4FAFF]">Due Today</span>
                <div className="text-right">
                  {launchCodeApplied && totals.fullDueToday > dueToday && (
                    <span className="block text-xs font-mono line-through text-[#64748B]">
                      {formatCurrency(totals.fullDueToday)}
                    </span>
                  )}
                  <span
                    data-testid="checkout-due-today"
                    className="font-display font-bold text-2xl font-mono tabular-nums text-[#00E5FF]"
                  >
                    {formatCurrency(dueToday)}
                  </span>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-[#8E9BAE]/20 space-y-2">
              <label htmlFor="promo-code-input" className="block text-xs font-semibold text-[#CBD5E1]">
                Launch Sale Promo Code (Use {LAUNCH_PROMO_CODE} for {LAUNCH_DISCOUNT_PERCENT}% OFF)
              </label>
              <div className="flex gap-2">
                <input
                  id="promo-code-input"
                  type="text"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value)}
                  placeholder={LAUNCH_PROMO_CODE}
                  className="flex-1 min-w-0 px-3 py-2 input-metallic text-xs font-mono uppercase"
                />
                <button
                  type="button"
                  onClick={handleApplyPromo}
                  className="px-3 py-2 btn-steel text-xs inline-flex items-center gap-1 shrink-0"
                >
                  <Tag className="w-3.5 h-3.5 text-[#00E5FF]" />
                  <span>Apply</span>
                </button>
              </div>
              {promoError && <p className="text-xs text-red-400">{promoError}</p>}
              {appliedPromo && (
                <div className="flex items-center justify-between gap-2 text-xs text-emerald-400 font-medium">
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      <strong>{appliedPromo.code}</strong> · {appliedPromo.label}
                    </span>
                  </span>
                  <button
                    type="button"
                    data-testid="checkout-remove-promo"
                    onClick={handleRemovePromo}
                    className="text-[11px] font-semibold text-[#94A3B8] hover:text-red-400 underline shrink-0 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              )}
              {!launchCodeApplied && (
                <p className="text-[11px] text-amber-300 font-medium">
                  Showing full regular plan rates (maintenance stays flat ${MAINTENANCE_MONTHLY_RATE}/mo).
                  Enter <strong className="font-mono">{LAUNCH_PROMO_CODE}</strong> to restore{' '}
                  {LAUNCH_DISCOUNT_PERCENT}% OFF!
                </p>
              )}
            </div>
          </div>

          {/* Right Payment Form */}
          <form onSubmit={handleSubmit} noValidate className="md:col-span-7 p-6 bg-[#1C222B] space-y-4">
            {serverSquareAvailable && (
              <div
                role="tablist"
                aria-label="Payment Method"
                className="grid grid-cols-2 gap-2 p-1 rounded-xl surface-recessed"
              >
                <button
                  type="button"
                  role="tab"
                  data-testid="gateway-method-square"
                  aria-selected={gatewayMode === 'square'}
                  onClick={() => {
                    setGatewayMode('square');
                    setPendingSquareSession(null);
                    setSubmitError(null);
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    gatewayMode === 'square'
                      ? 'btn-anodized text-[#F4FAFF]'
                      : 'text-[#94A3B8] hover:text-[#F4FAFF]'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5 text-[#00E5FF]" />
                  <span>Pay with Square</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  data-testid="gateway-method-card"
                  aria-selected={gatewayMode === 'sandbox'}
                  onClick={() => {
                    setGatewayMode('sandbox');
                    setPendingSquareSession(null);
                    setSubmitError(null);
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    gatewayMode === 'sandbox'
                      ? 'btn-anodized text-[#F4FAFF]'
                      : 'text-[#94A3B8] hover:text-[#F4FAFF]'
                  }`}
                >
                  <CreditCard className="w-3.5 h-3.5 text-[#00E5FF]" />
                  <span>Direct Card Entry</span>
                </button>
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[#94A3B8]">
                {gatewayMode === 'square'
                  ? 'Live Square Hosted Checkout'
                  : 'Square Sandbox Direct Card · Instant In-App Verification'}
              </p>
              {gatewayMode === 'sandbox' && (
                <button
                  type="button"
                  onClick={handleFillTestCard}
                  className="text-xs font-bold text-[#00E5FF] hover:text-[#80D8FF] whitespace-nowrap cursor-pointer"
                >
                  Fill Test Card
                </button>
              )}
            </div>

            {submitError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-red-950/60 border border-red-400/45 text-red-200 text-xs"
              >
                {submitError}
              </div>
            )}

            {pendingSquareSession ? (
              <div
                data-testid="square-external-tab-panel"
                className="p-5 rounded-xl card-metallic-featured space-y-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#00E5FF]/15 border border-[#00E5FF]/40 text-[#80D8FF] text-[11px] font-extrabold uppercase tracking-wider">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Square Checkout Ready</span>
                  </div>
                  <h3 className="font-display font-extrabold text-base text-[#F4FAFF]">
                    Complete Your {formatCurrency(pendingSquareSession.dueToday)} Payment on Square
                  </h3>
                  <p className="text-xs text-[#CBD5E1] leading-relaxed">
                    For security, Square Hosted Checkout opens in its own full browser tab rather
                    than inside an embedded frame. Click below to pay on Square — this window
                    automatically detects your payment the moment you finish.
                  </p>
                </div>

                <a
                  href={pendingSquareSession.checkoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="open-square-checkout-tab-btn"
                  className="w-full py-3.5 px-5 btn-anodized text-sm flex items-center justify-center gap-2"
                >
                  <Lock className="w-4 h-4" />
                  <span>
                    Open Square Checkout ({formatCurrency(pendingSquareSession.dueToday)})
                  </span>
                  <ExternalLink className="w-4 h-4" />
                </a>

                {squareStatusHint && (
                  <p className="text-xs text-amber-200 bg-amber-950/50 border border-amber-400/40 rounded-lg px-3.5 py-2.5">
                    {squareStatusHint}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    data-testid="verify-square-session-btn"
                    disabled={verifyingSquare}
                    onClick={() =>
                      void checkPendingSquareSession(pendingSquareSession.sessionId, true)
                    }
                    className="px-3.5 py-2 btn-steel text-xs inline-flex items-center gap-1.5 disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 text-[#00E5FF] ${
                        verifyingSquare ? 'animate-spin' : ''
                      }`}
                    />
                    <span>
                      {verifyingSquare
                        ? 'Checking Square...'
                        : 'I Completed Payment — Verify Now'}
                    </span>
                  </button>
                  <button
                    type="button"
                    data-testid="cancel-square-handoff-btn"
                    onClick={() => {
                      setPendingSquareSession(null);
                      setSquareStatusHint(null);
                    }}
                    className="px-3 py-2 text-xs font-semibold text-[#94A3B8] hover:text-[#F4FAFF] cursor-pointer"
                  >
                    Edit Details or Use Card Here
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div>
                  <label
                    htmlFor="checkout-business-name"
                    className="block text-xs font-semibold text-[#CBD5E1] mb-1.5"
                  >
                    Business Name *
                  </label>
                  <input
                    id="checkout-business-name"
                    type="text"
                    required
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="e.g., Lumiere MedSpa or Skip The Shop L.L.C."
                    className="w-full px-3.5 py-2.5 input-metallic text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="checkout-billing-email"
                      className="block text-xs font-semibold text-[#CBD5E1] mb-1.5"
                    >
                      Billing Email *
                    </label>
                    <input
                      id="checkout-billing-email"
                      type="email"
                      required
                      value={billingEmail}
                      onChange={(e) => setBillingEmail(e.target.value)}
                      placeholder="owner@yourbusiness.com"
                      className="w-full px-3.5 py-2.5 input-metallic text-sm"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="checkout-signup-phone"
                      className="block text-xs font-semibold text-[#CBD5E1] mb-1.5"
                    >
                      Sign-Up Phone (For Rewards Code)
                    </label>
                    <input
                      id="checkout-signup-phone"
                      type="tel"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      placeholder="(801) 555-1900"
                      className="w-full px-3.5 py-2.5 input-metallic text-sm"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-[#94A3B8] -mt-2">
                  Your personal referral code uses your First &amp; Last initials + the last 4 digits of
                  your sign-up number (e.g.,{' '}
                  <span className="font-mono font-bold text-[#00E5FF]">MA1900</span>).
                </p>

                {gatewayMode === 'sandbox' && (
                  <div className="space-y-3.5 pt-2 border-t border-[#8E9BAE]/20">
                    <div>
                      <label
                        htmlFor="checkout-card-number"
                        className="block text-xs font-semibold text-[#CBD5E1] mb-1.5"
                      >
                        Card Number *
                      </label>
                      <div className="relative">
                        <input
                          id="checkout-card-number"
                          type="text"
                          inputMode="numeric"
                          autoComplete="cc-number"
                          value={cardNumber}
                          onChange={(e) => setCardNumber(formatCardInput(e.target.value))}
                          placeholder="4242 4242 4242 4242"
                          className="w-full pl-3.5 pr-20 py-2.5 input-metallic font-mono text-sm"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono text-[#94A3B8] inline-flex items-center gap-1">
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>{cardNumber ? detectCardBrand(cardNumber) : 'Card'}</span>
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3.5">
                      <div>
                        <label
                          htmlFor="checkout-card-expiry"
                          className="block text-xs font-semibold text-[#CBD5E1] mb-1.5"
                        >
                          Expiration (MM/YY) *
                        </label>
                        <input
                          id="checkout-card-expiry"
                          type="text"
                          inputMode="numeric"
                          autoComplete="cc-exp"
                          value={cardExpiry}
                          onChange={(e) => setCardExpiry(formatExpiryInput(e.target.value))}
                          placeholder="12/29"
                          className="w-full px-3.5 py-2.5 input-metallic font-mono text-sm"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="checkout-card-cvc"
                          className="block text-xs font-semibold text-[#CBD5E1] mb-1.5"
                        >
                          CVC *
                        </label>
                        <input
                          id="checkout-card-cvc"
                          type="text"
                          inputMode="numeric"
                          autoComplete="cc-csc"
                          maxLength={4}
                          value={cardCvc}
                          onChange={(e) =>
                            setCardCvc(e.target.value.replace(/\D/g, '').slice(0, 4))
                          }
                          placeholder="424"
                          className="w-full px-3.5 py-2.5 input-metallic font-mono text-sm"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  data-testid="gateway-submit-btn"
                  disabled={processing}
                  className="w-full py-3.5 px-5 btn-anodized text-sm flex items-center justify-center gap-2 mt-2"
                >
                  <Lock className="w-4 h-4" />
                  <span>
                    {processing
                      ? 'Preparing Secure Square Checkout...'
                      : gatewayMode === 'square'
                      ? `Pay with Square (${formatCurrency(dueToday)})`
                      : `Pay ${formatCurrency(dueToday)} & Activate`}
                  </span>
                </button>
              </>
            )}

            <div className="flex items-start gap-2 text-[11px] text-[#94A3B8] pt-1">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>
                Server-authoritative pricing verified via Express checkout API. Card numbers are
                never stored in the database; only brand and last 4 digits appear on receipts.
              </span>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

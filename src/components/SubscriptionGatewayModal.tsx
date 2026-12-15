import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Lock,
  ShieldCheck,
  Sparkles,
  Tag,
  Wrench,
  X,
} from 'lucide-react';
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
        if (data?.mode === 'stripe' || data?.mode === 'sandbox') {
          setGatewayMode(data.mode);
        }
      })
      .catch(() => {
        setGatewayMode('sandbox');
      });
  }, [isOpen]);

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

      if (data.mode === 'stripe' && data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#070B14]/80 backdrop-blur-sm"
    >
      <div className="relative w-full max-w-3xl max-h-[90vh] bg-white rounded-2xl border border-[#DCE4F0] shadow-2xl overflow-hidden flex flex-col">
        {/* Dark Obsidian header bar */}
        <div className="shrink-0 px-6 py-4 bg-[#070B14] text-white flex items-center justify-between gap-4 border-b border-[#1E293B]">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/src/assets/images/add_gaming_logo_1797324133389.jpg"
              alt="Aubain Design and Digital gaming emblem logo"
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-xl object-cover ring-1 ring-[#38BDF8]/40 bg-[#070B14] shrink-0"
            />
            <div className="min-w-0">
              <h2
                id="gateway-modal-title"
                className="font-display font-extrabold text-lg sm:text-xl text-white leading-tight truncate"
              >
                Aubain Design <span className="text-[#38BDF8]">and Digital</span>
              </h2>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5 mt-0.5">
                <Lock className="w-3 h-3 text-[#38BDF8]" />
                <span>Founding {FOUNDING_CLIENT_LIMIT} Clients Checkout</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 overflow-y-auto">
          {/* Left Order Summary */}
          <div className="md:col-span-5 p-6 bg-[#F4F7FB] border-b md:border-b-0 md:border-r border-[#DCE4F0] space-y-4">
            {/* Founding Offer Callout */}
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs space-y-0.5">
              <p className="font-bold uppercase tracking-wider text-[10px] text-amber-800 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>First {FOUNDING_CLIENT_LIMIT} Clients Only · Founding Pricing</span>
              </p>
              <p className="text-[11px] text-amber-900 leading-snug">
                These introductory build &amp; maintenance rates are strictly locked for our first{' '}
                {FOUNDING_CLIENT_LIMIT} founding clients.
              </p>
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#2563EB] mb-2">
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
                      className={`w-full text-left p-3.5 rounded-xl border transition-colors ${
                        selected
                          ? 'bg-white border-2 border-[#070B14] shadow-sm'
                          : 'bg-white/70 border-[#DCE4F0] hover:border-[#94A3B8]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#070B14]">{item.name}</span>
                        <span className="font-mono tabular-nums text-[11px] font-bold text-[#2563EB]">
                          {priceLabel}
                        </span>
                      </div>
                      <p className="text-xs text-[#64748B] mt-0.5">{item.billingCadence}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Website Maintenance Subscription Toggle (Cancel Anytime on Both Plans) */}
            <div className="pt-3 border-t border-[#DCE4F0] space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#2563EB] flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5" />
                <span>Website Maintenance Subscription</span>
              </p>
              <label
                htmlFor="checkout-maintenance-toggle"
                className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                  includeMaintenance
                    ? 'bg-emerald-50/70 border-emerald-400'
                    : 'bg-white border-[#DCE4F0] hover:border-slate-300'
                }`}
              >
                <input
                  id="checkout-maintenance-toggle"
                  type="checkbox"
                  checked={includeMaintenance}
                  onChange={(e) => setIncludeMaintenance(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB] shrink-0"
                />
                <div className="flex-1 min-w-0 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#070B14]">
                      {planId === 'outright_build'
                        ? `Ongoing Maintenance ($${MAINTENANCE_MONTHLY_RATE}/mo)`
                        : `Post-Contract Maintenance ($${POST_CONTRACT_MAINTENANCE_RATE}/mo)`}
                    </span>
                    <span className="font-mono text-[11px] font-bold text-emerald-700 shrink-0">
                      $0 Today
                    </span>
                  </div>
                  <p className="text-[11px] text-[#475569] leading-snug">
                    {planId === 'outright_build'
                      ? `Month 1 is FREE for bug fixes & launch tuning. Keep checked for $${MAINTENANCE_MONTHLY_RATE}/mo starting Month 2 (cancel anytime).`
                      : `Included FREE during your 12-month contract ($${MAINTENANCE_MONTHLY_RATE}/mo value). Continues at $${POST_CONTRACT_MAINTENANCE_RATE}/mo after Month 12 until canceled.`}
                  </p>
                </div>
              </label>
            </div>

            {/* Day-One Package Add-Ons Checklist */}
            <div className="pt-3 border-t border-[#DCE4F0] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[#2563EB]">
                  Day-One Launch Add-Ons
                </p>
                {totals.selectedAddons.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedAddons([])}
                    className="text-[11px] font-semibold text-slate-500 hover:text-[#070B14]"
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
                      className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                        checked
                          ? 'bg-blue-50/80 border-[#2563EB]'
                          : 'bg-white border-[#DCE4F0] hover:border-slate-300'
                      }`}
                    >
                      <input
                        id={`checkout-addon-${addon.id}`}
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleAddon(addon.id)}
                        className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB] shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#070B14] truncate">
                            {addon.name}
                          </span>
                          <span className="font-mono tabular-nums text-xs font-bold text-[#2563EB] shrink-0 inline-flex items-center gap-1.5">
                            {launchCodeApplied && (
                              <span className="line-through text-slate-400 font-normal">
                                ${addon.fullPrice}
                              </span>
                            )}
                            <span>+${launchCodeApplied ? addon.price : addon.fullPrice}</span>
                          </span>
                        </div>
                        <p className="text-[10px] text-[#64748B] truncate">{addon.deliverable}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 border-t border-[#DCE4F0] space-y-2 text-xs">
              <div className="flex items-center justify-between text-[#475569]">
                <span>
                  {plan.id === 'outright_build' ? '50% Launch Deposit' : 'One-Time Setup Fee'}
                </span>
                <span className="font-mono tabular-nums font-semibold text-[#070B14] inline-flex items-center gap-1.5">
                  {launchCodeApplied && (
                    <span className="line-through text-slate-400 font-normal">
                      {formatCurrency(totals.fullBaseDueToday)}
                    </span>
                  )}
                  <span>{formatCurrency(totals.baseDueToday)}</span>
                </span>
              </div>

              {totals.launchSavingsDueToday > 0 && (
                <div
                  data-testid="checkout-launch10-savings"
                  className="flex items-center justify-between text-[#059669] font-semibold"
                >
                  <span>Code {LAUNCH_PROMO_CODE} ({LAUNCH_DISCOUNT_PERCENT}% OFF Today)</span>
                  <span className="font-mono tabular-nums">
                    -{formatCurrency(totals.launchSavingsDueToday)}
                  </span>
                </div>
              )}

              {discount > 0 && (
                <div className="flex items-center justify-between text-[#059669] font-semibold">
                  <span>Promo ({appliedPromo?.code})</span>
                  <span className="font-mono tabular-nums">-{formatCurrency(discount)}</span>
                </div>
              )}

              {totals.selectedAddons.map((addon) => (
                <div
                  key={addon.id}
                  className="flex items-center justify-between gap-2 text-[#2563EB] font-semibold"
                >
                  <span className="truncate">{addon.shortName}</span>
                  <span className="font-mono tabular-nums shrink-0 inline-flex items-center gap-1.5">
                    {launchCodeApplied && (
                      <span className="line-through text-slate-400 font-normal">
                        ${addon.fullPrice}
                      </span>
                    )}
                    <span>+{formatCurrency(launchCodeApplied ? addon.price : addon.fullPrice)}</span>
                  </span>
                </div>
              ))}

              {!hasPriority && (
                <div className="flex items-center justify-between text-[#64748B]">
                  <span>Standard Build Turnaround</span>
                  <span className="font-mono">2 Weeks ($0)</span>
                </div>
              )}

              <div className="flex items-center justify-between text-[#475569]">
                <span>
                  {plan.id === 'outright_build'
                    ? 'Maintenance (After Free Month 1)'
                    : 'Monthly Plan (12-Month Contract)'}
                </span>
                <span
                  data-testid="checkout-monthly-rate"
                  className="font-mono tabular-nums font-semibold text-[#070B14] inline-flex items-center gap-1.5"
                >
                  {launchCodeApplied && totals.fullMonthlyAmount > totals.monthlyAmount && (
                    <span className="line-through text-slate-400 font-normal">
                      {formatCurrency(totals.fullMonthlyAmount)}/mo
                    </span>
                  )}
                  <span>{formatCurrency(totals.monthlyAmount)}/mo</span>
                </span>
              </div>

              <p className="text-[11px] text-[#059669] font-medium leading-snug">
                {totals.maintenanceSummary}
              </p>

              <div className="pt-3 border-t border-[#DCE4F0] flex items-baseline justify-between">
                <span className="text-sm font-bold text-[#070B14]">Due Today</span>
                <div className="text-right">
                  {launchCodeApplied && totals.fullDueToday > dueToday && (
                    <span className="block text-xs font-mono line-through text-slate-400">
                      {formatCurrency(totals.fullDueToday)}
                    </span>
                  )}
                  <span
                    data-testid="checkout-due-today"
                    className="font-display font-bold text-2xl font-mono tabular-nums text-[#2563EB]"
                  >
                    {formatCurrency(dueToday)}
                  </span>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-[#DCE4F0] space-y-2">
              <label htmlFor="promo-code-input" className="block text-xs font-semibold text-[#475569]">
                Launch Sale Promo Code (Use {LAUNCH_PROMO_CODE} for {LAUNCH_DISCOUNT_PERCENT}% OFF)
              </label>
              <div className="flex gap-2">
                <input
                  id="promo-code-input"
                  type="text"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value)}
                  placeholder={LAUNCH_PROMO_CODE}
                  className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-white border border-[#CBD5E1] text-xs font-mono text-[#070B14] uppercase focus:outline-none focus:border-[#2563EB]"
                />
                <button
                  type="button"
                  onClick={handleApplyPromo}
                  className="px-3 py-2 rounded-lg bg-[#070B14] hover:bg-[#0F172A] text-xs font-semibold text-white inline-flex items-center gap-1 shrink-0 transition-colors"
                >
                  <Tag className="w-3.5 h-3.5" />
                  <span>Apply</span>
                </button>
              </div>
              {promoError && <p className="text-xs text-red-600">{promoError}</p>}
              {appliedPromo && (
                <div className="flex items-center justify-between gap-2 text-xs text-[#059669] font-medium">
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
                    className="text-[11px] font-semibold text-slate-500 hover:text-red-600 underline shrink-0"
                  >
                    Remove
                  </button>
                </div>
              )}
              {!launchCodeApplied && (
                <p className="text-[11px] text-amber-700 font-medium">
                  Showing full regular plan rates (maintenance stays flat ${MAINTENANCE_MONTHLY_RATE}/mo).
                  Enter <strong className="font-mono">{LAUNCH_PROMO_CODE}</strong> to restore{' '}
                  {LAUNCH_DISCOUNT_PERCENT}% OFF!
                </p>
              )}
            </div>
          </div>

          {/* Right Payment Form */}
          <form onSubmit={handleSubmit} noValidate className="md:col-span-7 p-6 bg-white space-y-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[#64748B]">
                {gatewayMode === 'stripe'
                  ? 'Live Stripe Checkout Enabled'
                  : 'Test Payment Gateway · Server-Verified Sandbox'}
              </p>
              {gatewayMode === 'sandbox' && (
                <button
                  type="button"
                  onClick={handleFillTestCard}
                  className="text-xs font-bold text-[#2563EB] hover:text-[#1D4ED8] whitespace-nowrap"
                >
                  Fill Test Card
                </button>
              )}
            </div>

            {submitError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs"
              >
                {submitError}
              </div>
            )}

            <div>
              <label
                htmlFor="checkout-business-name"
                className="block text-xs font-semibold text-[#070B14] mb-1.5"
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
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7FB] border border-[#CBD5E1] text-[#070B14] text-sm focus:bg-white focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="checkout-billing-email"
                  className="block text-xs font-semibold text-[#070B14] mb-1.5"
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
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7FB] border border-[#CBD5E1] text-[#070B14] text-sm focus:bg-white focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label
                  htmlFor="checkout-signup-phone"
                  className="block text-xs font-semibold text-[#070B14] mb-1.5"
                >
                  Sign-Up Phone (For Rewards Code)
                </label>
                <input
                  id="checkout-signup-phone"
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="(801) 555-1900"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7FB] border border-[#CBD5E1] text-[#070B14] text-sm focus:bg-white focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            </div>
            <p className="text-[11px] text-[#64748B] -mt-2">
              Your personal referral code uses your First &amp; Last initials + the last 4 digits of
              your sign-up number (e.g., <span className="font-mono font-bold text-[#070B14]">MA1900</span>).
            </p>

            {gatewayMode === 'sandbox' && (
              <div className="space-y-3.5 pt-2 border-t border-[#DCE4F0]">
                <div>
                  <label
                    htmlFor="checkout-card-number"
                    className="block text-xs font-semibold text-[#070B14] mb-1.5"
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
                      className="w-full pl-3.5 pr-20 py-2.5 rounded-xl bg-[#F4F7FB] border border-[#CBD5E1] text-[#070B14] font-mono text-sm focus:bg-white focus:outline-none focus:border-[#2563EB]"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono text-[#64748B] inline-flex items-center gap-1">
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>{cardNumber ? detectCardBrand(cardNumber) : 'Card'}</span>
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="checkout-card-expiry"
                      className="block text-xs font-semibold text-[#070B14] mb-1.5"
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
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7FB] border border-[#CBD5E1] text-[#070B14] font-mono text-sm focus:bg-white focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="checkout-card-cvc"
                      className="block text-xs font-semibold text-[#070B14] mb-1.5"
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
                      onChange={(e) => setCardCvc(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="424"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7FB] border border-[#CBD5E1] text-[#070B14] font-mono text-sm focus:bg-white focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={processing}
              className="w-full py-3.5 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white font-bold text-sm transition-colors flex items-center justify-center gap-2 mt-2 shadow-sm"
            >
              <Lock className="w-4 h-4" />
              <span>
                {processing
                  ? 'Authorizing Subscription...'
                  : gatewayMode === 'stripe'
                  ? `Continue to Stripe (${formatCurrency(dueToday)})`
                  : `Pay ${formatCurrency(dueToday)} & Activate Subscription`}
              </span>
            </button>

            <div className="flex items-start gap-2 text-[11px] text-[#64748B] pt-1">
              <ShieldCheck className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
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

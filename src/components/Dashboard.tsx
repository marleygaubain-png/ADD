import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  Gift,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sliders,
  Sparkles,
  Ticket,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  BUSINESS_TYPE_OPTIONS,
  FOUNDING_CLIENT_LIMIT,
  MAINTENANCE_MONTHLY_RATE,
  PACKAGE_ADDONS,
  PLANS,
  POST_CONTRACT_MAINTENANCE_RATE,
  PRIORITY_TURNAROUND_FEE,
  TIME_SLOTS_BY_BLOCK,
  calculateQuoteBreakdown,
  computeDashboardMetrics,
  formatCurrency,
} from '../lib/pricing';
import { computeRewardsSummary, determineRedemptionMode } from '../lib/rewards';
import type {
  AddonId,
  BookingEngineConfig,
  BookingStatus,
  DashboardTab,
  InvoiceRecord,
  JobBooking,
  MaintenanceCoupon,
  PlanId,
  ReferralRecord,
  SubscriptionRecord,
  TradeKey,
  UserProfile,
} from '../types';

interface DashboardProps {
  user: UserProfile;
  activeTab: DashboardTab;
  onChangeTab: (tab: DashboardTab) => void;
  engine: BookingEngineConfig;
  bookings: JobBooking[];
  subscription: SubscriptionRecord | null;
  invoices: InvoiceRecord[];
  referralCode: string;
  referrals: ReferralRecord[];
  coupons: MaintenanceCoupon[];
  onRedeemCoupon: (couponId: string, requestNote?: string) => Promise<MaintenanceCoupon>;
  onRefreshRewards: () => Promise<void>;
  onBackToSite: () => void;
  onSignOut: () => void;
  onConnectGoogle: () => Promise<void>;
  onSeedSampleData?: () => Promise<void>;
  onCreateBooking: (
    booking: Omit<JobBooking, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onUpdateBookingStatus: (bookingId: string, status: BookingStatus) => Promise<void>;
  onAdjustQuote: (
    bookingId: string,
    specAddOn: number,
    totalAmount: number,
    note: string
  ) => Promise<void>;
  onDeleteBooking: (bookingId: string) => Promise<void>;
  onSaveEngine: (config: Omit<BookingEngineConfig, 'ownerId' | 'updatedAt'>) => Promise<void>;
  onOpenGateway: (planId: PlanId, initialAddons?: AddonId[], initialMaintenance?: boolean) => void;
  onToggleSubscriptionStatus: (status: 'active' | 'canceled') => Promise<void>;
  onToggleMaintenance: (enabled: boolean) => Promise<void>;
}

const BOOKING_STATUS_LABELS: Record<BookingStatus, { label: string; color: string }> = {
  pending_quote: { label: 'Pending Quote', color: 'text-amber-700' },
  quote_sent: { label: 'Quote Sent (2-Way)', color: 'text-blue-700' },
  confirmed: { label: 'Confirmed', color: 'text-emerald-700' },
  in_progress: { label: 'In Progress', color: 'text-sky-700' },
  completed: { label: 'Completed', color: 'text-slate-600' },
  declined: { label: 'Declined', color: 'text-red-600' },
};

export function Dashboard({
  user,
  activeTab,
  onChangeTab,
  engine,
  bookings,
  subscription,
  invoices,
  referralCode,
  referrals,
  coupons,
  onRedeemCoupon,
  onRefreshRewards,
  onBackToSite,
  onSignOut,
  onConnectGoogle,
  onSeedSampleData,
  onCreateBooking,
  onUpdateBookingStatus,
  onAdjustQuote,
  onDeleteBooking,
  onSaveEngine,
  onOpenGateway,
  onToggleSubscriptionStatus,
  onToggleMaintenance,
}: DashboardProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [bookingSearch, setBookingSearch] = useState('');
  const [bookingFilter, setBookingFilter] = useState<'all' | BookingStatus>('all');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Rewards & Referrals State
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const [couponNotes, setCouponNotes] = useState<Record<string, string>>({});
  const [redeemingCouponId, setRedeemingCouponId] = useState<string | null>(null);
  const [refreshingRewards, setRefreshingRewards] = useState(false);
  const [rewardsError, setRewardsError] = useState<string | null>(null);

  // New Job Modal State
  const [newJobOpen, setNewJobOpen] = useState(false);
  const [jobCustomer, setJobCustomer] = useState('');
  const [jobPhone, setJobPhone] = useState('');
  const [jobVehicle, setJobVehicle] = useState('');
  const [jobTier, setJobTier] = useState<'basic' | 'full'>('full');
  const [jobAddOn, setJobAddOn] = useState(0);
  const [jobMiles, setJobMiles] = useState(6);
  const [jobSlot, setJobSlot] = useState('9:00 AM – 10:00 AM');
  const [jobDate, setJobDate] = useState('2026-12-16');
  const [jobFormError, setJobFormError] = useState<string | null>(null);

  // 2-Way Quote Adjustment Modal State
  const [adjustingJob, setAdjustingJob] = useState<JobBooking | null>(null);
  const [adjustAddOn, setAdjustAddOn] = useState(0);
  const [adjustNote, setAdjustNote] = useState('');

  // Engine Config Editor State
  const [engineDraft, setEngineDraft] = useState({
    businessName: engine.businessName,
    trade: engine.trade,
    baseCity: engine.baseCity,
    freeMiles: engine.freeMiles,
    ratePerMile: engine.ratePerMile,
    maxMiles: engine.maxMiles,
    basicName: engine.basicName,
    basicPrice: engine.basicPrice,
    fullName: engine.fullName,
    fullPrice: engine.fullPrice,
  });
  const [savingEngine, setSavingEngine] = useState(false);

  useEffect(() => {
    setEngineDraft({
      businessName: engine.businessName,
      trade: engine.trade,
      baseCity: engine.baseCity,
      freeMiles: engine.freeMiles,
      ratePerMile: engine.ratePerMile,
      maxMiles: engine.maxMiles,
      basicName: engine.basicName,
      basicPrice: engine.basicPrice,
      fullName: engine.fullName,
      fullPrice: engine.fullPrice,
    });
  }, [
    engine.businessName,
    engine.trade,
    engine.baseCity,
    engine.freeMiles,
    engine.ratePerMile,
    engine.maxMiles,
    engine.basicName,
    engine.basicPrice,
    engine.fullName,
    engine.fullPrice,
  ]);

  const metrics = useMemo(
    () => computeDashboardMetrics(bookings, subscription),
    [bookings, subscription]
  );

  const rewardsSummary = useMemo(
    () => computeRewardsSummary(referrals, coupons),
    [referrals, coupons]
  );

  const currentRedemptionMode = useMemo(
    () => determineRedemptionMode(subscription),
    [subscription]
  );

  const filteredBookings = useMemo(() => {
    const q = bookingSearch.trim().toLowerCase();
    return bookings.filter((b) => {
      if (bookingFilter !== 'all' && b.status !== bookingFilter) return false;
      if (!q) return true;
      return (
        b.customerName.toLowerCase().includes(q) ||
        b.vehicleOrJob.toLowerCase().includes(q) ||
        b.packageName.toLowerCase().includes(q) ||
        b.timeSlot.toLowerCase().includes(q)
      );
    });
  }, [bookings, bookingFilter, bookingSearch]);

  const newJobBasePrice = jobTier === 'basic' ? engine.basicPrice : engine.fullPrice;
  const newJobQuote = calculateQuoteBreakdown({
    basePrice: newJobBasePrice,
    specAddOn: Number(jobAddOn) || 0,
    miles: Number(jobMiles) || 0,
    freeMiles: engine.freeMiles,
    ratePerMile: engine.ratePerMile,
  });

  const showNotice = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice((cur) => (cur === msg ? null : cur)), 4500);
  };

  const handleCreateJobSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setJobFormError(null);
    if (jobCustomer.trim().length < 2) {
      setJobFormError('Enter the customer name.');
      return;
    }
    if (jobPhone.trim().length < 3) {
      setJobFormError('Enter a customer phone number.');
      return;
    }
    if (jobVehicle.trim().length < 2) {
      setJobFormError('Enter the vehicle or property description.');
      return;
    }

    await onCreateBooking({
      customerName: jobCustomer.trim(),
      customerPhone: jobPhone.trim(),
      vehicleOrJob: jobVehicle.trim(),
      packageName: jobTier === 'basic' ? engine.basicName : engine.fullName,
      basePrice: newJobBasePrice,
      specAddOn: Number(jobAddOn) || 0,
      miles: Number(jobMiles) || 0,
      travelFee: newJobQuote.travelFee,
      totalAmount: newJobQuote.total,
      timeSlot: jobSlot,
      scheduledDate: jobDate,
      status: 'confirmed',
    });

    setNewJobOpen(false);
    setJobCustomer('');
    setJobPhone('');
    setJobVehicle('');
    setJobAddOn(0);
    setJobMiles(6);
    showNotice(
      `Locked ${jobSlot} job for ${jobCustomer.trim()} at ${formatCurrency(newJobQuote.total)}.`
    );
  };

  const handleSaveAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustingJob) return;
    const nextAddOn = Math.max(0, Number(adjustAddOn) || 0);
    const nextTotal =
      Math.round((adjustingJob.basePrice + nextAddOn + adjustingJob.travelFee) * 100) / 100;
    await onAdjustQuote(
      adjustingJob.id,
      nextAddOn,
      nextTotal,
      adjustNote.trim() || 'Updated quote sent for 1-tap customer approval.'
    );
    showNotice(
      `2-way quote update sent to ${adjustingJob.customerName} (${formatCurrency(nextTotal)}).`
    );
    setAdjustingJob(null);
  };

  const handleSaveEngineConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEngine(true);
    try {
      await onSaveEngine({
        businessName: engineDraft.businessName.trim() || engine.businessName,
        trade: engineDraft.trade as TradeKey,
        baseCity: engineDraft.baseCity.trim() || engine.baseCity,
        freeMiles: Math.max(0, Number(engineDraft.freeMiles) || 0),
        ratePerMile: Math.max(0, Number(engineDraft.ratePerMile) || 0),
        maxMiles: Math.max(5, Number(engineDraft.maxMiles) || 25),
        basicName: engineDraft.basicName.trim() || engine.basicName,
        basicPrice: Math.max(1, Number(engineDraft.basicPrice) || 79),
        fullName: engineDraft.fullName.trim() || engine.fullName,
        fullPrice: Math.max(1, Number(engineDraft.fullPrice) || 115),
      });
      showNotice(
        'Booking engine pricing and travel-radius rules saved and synced to the live simulator.'
      );
    } finally {
      setSavingEngine(false);
    }
  };

  const handleDownloadInvoice = (inv: InvoiceRecord) => {
    const content = [
      'AUBAIN DESIGN AND DIGITAL (ADD) — PAYMENT RECEIPT',
      '=================================================',
      `Invoice ID:   ${inv.id}`,
      `Date:         ${inv.createdAt}`,
      `Plan:         ${inv.planName}`,
      `Description:  ${inv.description}`,
      `Amount Paid:  ${formatCurrency(inv.amount)}`,
      `Payment Card: **** **** **** ${inv.cardLast4}`,
      `Status:       ${inv.status.toUpperCase()}`,
      `Gateway Mode: ${inv.gatewayMode.toUpperCase()}`,
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${inv.id}-receipt.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyReferral = async (type: 'code' | 'link') => {
    const shareUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/#pricing?ref=${encodeURIComponent(referralCode)}`
        : `/#pricing?ref=${encodeURIComponent(referralCode)}`;
    const value = type === 'code' ? referralCode : shareUrl;
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // Clipboard API may be unavailable in restricted contexts; still provide feedback
    }
    setCopiedType(type);
    showNotice(
      type === 'code'
        ? `Copied your referral code (${referralCode}) to clipboard.`
        : `Copied your personal referral link to clipboard.`
    );
    setTimeout(() => setCopiedType((cur) => (cur === type ? null : cur)), 2500);
  };

  const handleRedeemCouponClick = async (coupon: MaintenanceCoupon) => {
    setRewardsError(null);
    setRedeemingCouponId(coupon.id);
    try {
      const redeemed = await onRedeemCoupon(coupon.id, couponNotes[coupon.id] || '');
      const modeText =
        redeemed.redemptionMode === 'subscription_month_credit'
          ? 'applied as 1 free month credit on your maintenance subscription'
          : 'activated as a One-Time 30-Day Standalone Maintenance Pass (no subscription required)';
      showNotice(`Coupon ${redeemed.code} redeemed — ${modeText}!`);
    } catch (err) {
      setRewardsError(
        err instanceof Error ? err.message : 'Unable to redeem coupon right now. Please try again.'
      );
    } finally {
      setRedeemingCouponId(null);
    }
  };

  const navItems: {
    id: DashboardTab;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'bookings', label: 'Bookings & Calendar', icon: CalendarClock, count: bookings.length },
    { id: 'engine', label: 'Booking Engine', icon: Sliders },
    { id: 'billing', label: 'Subscription & Billing', icon: CreditCard },
    {
      id: 'rewards',
      label: 'Rewards & Referrals',
      icon: Gift,
      count: rewardsSummary.availableCoupons,
    },
  ];

  const activeTabLabel = navItems.find((item) => item.id === activeTab)?.label || 'Overview';

  return (
    <div className="min-h-screen bg-[#F4F7FB] text-[#070B14] flex overflow-x-hidden">
      {sidebarOpen && (
        <div
          aria-hidden="true"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* Dark Obsidian Sidebar */}
      <aside
        aria-label="Dashboard Navigation"
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-[#070B14] text-white border-r border-[#1E293B] flex flex-col justify-between transition-transform lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="h-20 px-4 border-b border-[#1E293B] flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onBackToSite}
              className="flex items-center gap-3 text-left min-w-0"
            >
              <img
                src="/src/assets/images/add_gaming_logo_1797324133389.jpg"
                alt="Aubain Design and Digital gaming emblem logo"
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-xl object-cover ring-1 ring-[#38BDF8]/50 bg-[#070B14] shrink-0"
              />
              <span className="font-display font-extrabold text-[15px] tracking-tight text-white leading-tight">
                Aubain Design
                <span className="block text-[#38BDF8]">and Digital</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close sidebar"
              className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-4 space-y-1">
            {navItems.map(({ id, label, icon: Icon, count }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    onChangeTab(id);
                    setSidebarOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[#2563EB] text-white font-semibold'
                      : 'text-slate-300 hover:bg-[#0F172A] hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{label}</span>
                  </span>
                  {typeof count === 'number' && (
                    <span
                      className={`font-mono tabular-nums text-xs ${
                        active ? 'text-white/90' : 'text-slate-400'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Account Footer */}
        <div className="p-4 border-t border-[#1E293B] space-y-3">
          <div className="text-xs space-y-0.5">
            <p className="font-semibold text-white truncate">{user.displayName}</p>
            <p className="text-slate-400 truncate">{user.email}</p>
            <p className="text-[#10B981] font-mono">
              {user.isDemo ? 'Interactive Client Demo' : 'Client Account'}
            </p>
          </div>

          {user.isDemo && (
            <button
              type="button"
              onClick={onConnectGoogle}
              className="w-full py-2 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-xs transition-colors"
            >
              Sign In with Google to Save
            </button>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBackToSite}
              className="flex-1 py-2 px-3 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] border border-[#1E293B] text-xs font-medium text-slate-200 inline-flex items-center justify-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Website</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              aria-label="Sign out"
              className="py-2 px-3 rounded-lg bg-[#0F172A] hover:bg-red-950/60 border border-[#1E293B] hover:border-red-500/40 text-xs font-medium text-slate-300 hover:text-red-300 inline-flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Exit</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Contextual Dashboard Top Bar */}
        <header className="h-16 px-4 sm:px-6 lg:px-8 border-b border-[#DCE4F0] bg-white sticky top-0 z-30 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open dashboard menu"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg bg-[#F4F7FB] border border-[#DCE4F0] text-[#070B14]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-[#64748B] hidden sm:inline">{engine.businessName}</span>
              <span className="text-[#CBD5E1] hidden sm:inline">/</span>
              <h1 className="font-display font-extrabold text-[#070B14] truncate">{activeTabLabel}</h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activeTab !== 'billing' && (
              <button
                type="button"
                onClick={() => setNewJobOpen(true)}
                className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-xs sm:text-sm whitespace-nowrap inline-flex items-center gap-1.5 transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Add Booking</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto space-y-6">
          {statusNotice && (
            <div
              role="status"
              className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
                <span>{statusNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setStatusNotice(null)}
                aria-label="Dismiss notification"
                className="text-emerald-700 hover:text-emerald-950"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* 4-Column Tabular KPI Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="card-light rounded-xl p-5">
                  <p className="text-xs font-semibold text-[#64748B]">Booked Revenue</p>
                  <p className="font-display font-extrabold text-2xl font-mono tabular-nums text-[#070B14] mt-1.5">
                    {formatCurrency(metrics.bookedRevenue)}
                  </p>
                  <p className="text-xs text-[#059669] mt-1 font-mono tabular-nums font-medium">
                    Avg quote {formatCurrency(metrics.avgQuoteValue)}
                  </p>
                </div>

                <div className="card-light rounded-xl p-5">
                  <p className="text-xs font-semibold text-[#64748B]">Locked Time Blocks</p>
                  <p className="font-display font-extrabold text-2xl font-mono tabular-nums text-[#070B14] mt-1.5">
                    {metrics.lockedSlotsCount}
                  </p>
                  <p className="text-xs text-[#64748B] mt-1 font-mono tabular-nums">
                    {metrics.pendingQuotesCount} awaiting 2-way approval
                  </p>
                </div>

                <div className="card-light rounded-xl p-5">
                  <p className="text-xs font-semibold text-[#64748B]">Completed Jobs</p>
                  <p className="font-display font-extrabold text-2xl font-mono tabular-nums text-[#070B14] mt-1.5">
                    {metrics.completedJobsCount}
                  </p>
                  <p className="text-xs text-[#64748B] mt-1 font-mono tabular-nums">
                    {metrics.totalBookings} total customer bookings
                  </p>
                </div>

                <div className="card-light rounded-xl p-5">
                  <p className="text-xs font-semibold text-[#64748B]">Active Plan &amp; Care</p>
                  <p className="font-display font-extrabold text-2xl font-mono tabular-nums text-[#070B14] mt-1.5">
                    {subscription && subscription.status === 'active'
                      ? `${formatCurrency(subscription.monthlyAmount)}/mo`
                      : 'No Plan'}
                  </p>
                  <p className="text-xs text-[#2563EB] mt-1 truncate font-medium">
                    {subscription
                      ? `${subscription.planName}${
                          subscription.planId === 'growth_plan' ? ' (12-Mo Contract)' : ''
                        } · ${
                          subscription.maintenanceStatus === 'canceled'
                            ? 'Maintenance Off'
                            : subscription.planId === 'growth_plan'
                            ? 'Care Included'
                            : 'Care Active'
                        }`
                      : 'Activate in Billing'}
                  </p>
                </div>
              </div>

              {/* Referral Rewards Quick Callout */}
              <div className="rounded-xl bg-[#070B14] text-white border border-[#1E293B] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#2563EB]/20 border border-[#38BDF8]/30 flex items-center justify-center shrink-0">
                    <Gift className="w-5 h-5 text-[#38BDF8]" />
                  </div>
                  <div className="space-y-0.5">
                    <p className="font-display font-bold text-sm sm:text-base text-white">
                      Referral Rewards · Your Code:{' '}
                      <span className="font-mono text-[#38BDF8]">{referralCode}</span>
                    </p>
                    <p className="text-xs text-slate-300">
                      Earn 1 free month of maintenance for every referred business whose site build
                      is accepted. You have{' '}
                      <strong className="text-[#10B981] font-mono">
                        {rewardsSummary.availableCoupons} available free-month{' '}
                        {rewardsSummary.availableCoupons === 1 ? 'coupon' : 'coupons'}
                      </strong>{' '}
                      redeemable anytime—subscribed or not.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onChangeTab('rewards')}
                  className="px-4 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-xs whitespace-nowrap shrink-0 self-start sm:self-auto transition-colors"
                >
                  Open Rewards Wallet
                </button>
              </div>

              {/* Empty Starter CTA for brand new cloud accounts */}
              {!user.isDemo && bookings.length === 0 && onSeedSampleData && (
                <div className="card-featured-light rounded-xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display font-bold text-base text-[#070B14]">
                      Your Private Client Account is Ready
                    </h2>
                    <p className="text-sm text-[#475569] mt-1">
                      Load 3 realistic sample customer bookings and default pricing rules into your
                      private workspace to test scheduling and quoting workflows immediately.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await onSeedSampleData();
                      showNotice(
                        'Starter customer bookings and booking engine defaults loaded into your account.'
                      );
                    }}
                    className="px-4 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-sm whitespace-nowrap shrink-0"
                  >
                    Load Starter Data
                  </button>
                </div>
              )}

              {/* Two-Column Overview Summary */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 card-light rounded-xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-[#DCE4F0] flex items-center justify-between">
                    <h2 className="font-display font-bold text-base text-[#070B14]">
                      Upcoming Customer Bookings
                    </h2>
                    <button
                      type="button"
                      onClick={() => onChangeTab('bookings')}
                      className="text-xs font-bold text-[#2563EB] hover:text-[#1D4ED8]"
                    >
                      Manage All Jobs
                    </button>
                  </div>
                  {bookings.length === 0 ? (
                    <div className="p-8 text-center space-y-3">
                      <p className="text-sm text-[#64748B]">No jobs scheduled yet.</p>
                      <button
                        type="button"
                        onClick={() => setNewJobOpen(true)}
                        className="px-4 py-2 rounded-lg bg-[#2563EB] text-white font-semibold text-xs"
                      >
                        Log First Booking
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-[#DCE4F0]">
                      {bookings.slice(0, 4).map((job) => (
                        <div
                          key={job.id}
                          className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-[#F4F7FB]"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#070B14] truncate">
                              {job.customerName} ·{' '}
                              <span className="font-normal text-[#475569]">{job.packageName}</span>
                            </p>
                            <p className="text-xs text-[#64748B] truncate mt-0.5">
                              {job.scheduledDate} · {job.timeSlot} · {job.miles} mi ·{' '}
                              {job.vehicleOrJob}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="font-mono tabular-nums text-sm font-bold text-[#070B14]">
                              {formatCurrency(job.totalAmount)}
                            </p>
                            <p
                              className={`text-xs font-semibold ${BOOKING_STATUS_LABELS[job.status].color}`}
                            >
                              {BOOKING_STATUS_LABELS[job.status].label}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Client-Only Booking Engine & Service Menu Card */}
                <div className="lg:col-span-5 card-light rounded-xl overflow-hidden flex flex-col justify-between">
                  <div>
                    <div className="px-5 py-4 border-b border-[#DCE4F0] flex items-center justify-between">
                      <h2 className="font-display font-bold text-base text-[#070B14]">
                        My Booking Engine &amp; Service Menu
                      </h2>
                      <button
                        type="button"
                        onClick={() => onChangeTab('engine')}
                        className="text-xs font-bold text-[#2563EB] hover:text-[#1D4ED8]"
                      >
                        Edit Engine
                      </button>
                    </div>
                    <div className="p-5 space-y-3.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-[#64748B]">Business Profile</span>
                        <span className="font-semibold text-[#070B14] truncate">
                          {engine.businessName} · {engine.baseCity}
                        </span>
                      </div>

                      <div className="space-y-2">
                        <div className="p-3.5 rounded-xl bg-[#F4F7FB] border border-[#DCE4F0] flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-[#2563EB]">
                              Tier 1 Service
                            </p>
                            <p className="text-sm font-semibold text-[#070B14] truncate">
                              {engine.basicName}
                            </p>
                          </div>
                          <span className="font-mono tabular-nums font-bold text-base text-[#070B14] shrink-0">
                            {formatCurrency(engine.basicPrice)}
                          </span>
                        </div>

                        <div className="p-3.5 rounded-xl bg-[#F4F7FB] border border-[#DCE4F0] flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-[#2563EB]">
                              Tier 2 Service
                            </p>
                            <p className="text-sm font-semibold text-[#070B14] truncate">
                              {engine.fullName}
                            </p>
                          </div>
                          <span className="font-mono tabular-nums font-bold text-base text-[#070B14] shrink-0">
                            {formatCurrency(engine.fullPrice)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 border-t border-[#DCE4F0] bg-[#F4F7FB] flex items-center justify-between gap-3">
                    <div className="text-xs">
                      <span className="text-[#64748B] block">Active Travel Rules</span>
                      <span className="font-mono font-semibold text-[#070B14]">
                        {engine.freeMiles} mi free · ${engine.ratePerMile}/mi · {engine.maxMiles} mi
                        max
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onChangeTab('billing')}
                      className="text-xs font-bold text-[#2563EB] hover:text-[#1D4ED8] whitespace-nowrap"
                    >
                      Plan &amp; Care
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: BOOKINGS & DISPATCH */}
          {activeTab === 'bookings' && (
            <div className="space-y-5">
              {/* Filter & Search Bar */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'All Jobs' },
                      { id: 'quote_sent', label: '2-Way Quotes' },
                      { id: 'confirmed', label: 'Confirmed' },
                      { id: 'in_progress', label: 'In Progress' },
                      { id: 'completed', label: 'Completed' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setBookingFilter(f.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        bookingFilter === f.id
                          ? 'bg-[#070B14] text-white'
                          : 'bg-white text-[#475569] border border-[#DCE4F0] hover:text-[#070B14]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full md:w-64">
                  <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    aria-label="Search bookings"
                    value={bookingSearch}
                    onChange={(e) => setBookingSearch(e.target.value)}
                    placeholder="Search customer or vehicle..."
                    className="w-full pl-9 pr-3 py-2 rounded-lg bg-white border border-[#CBD5E1] text-xs text-[#070B14] placeholder-[#94A3B8] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              {/* Bookings Data Table */}
              <div className="card-light rounded-xl overflow-hidden">
                {filteredBookings.length === 0 ? (
                  <div className="p-10 text-center space-y-3">
                    <p className="text-sm text-[#64748B]">No bookings match this filter.</p>
                    <button
                      type="button"
                      onClick={() => setNewJobOpen(true)}
                      className="px-4 py-2 rounded-lg bg-[#2563EB] text-white font-semibold text-xs"
                    >
                      Create Job Booking
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#DCE4F0] text-xs text-[#64748B] bg-[#F4F7FB]">
                          <th className="py-3 px-4 font-semibold">Customer &amp; Job</th>
                          <th className="py-3 px-4 font-semibold">Window</th>
                          <th className="py-3 px-4 font-semibold text-right">Distance / Fee</th>
                          <th className="py-3 px-4 font-semibold text-right">Total</th>
                          <th className="py-3 px-4 font-semibold">Status</th>
                          <th className="py-3 px-4 font-semibold text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#DCE4F0] text-sm">
                        {filteredBookings.map((job) => {
                          const isTerminal =
                            job.status === 'completed' || job.status === 'declined';
                          return (
                            <tr key={job.id} className="hover:bg-[#F4F7FB]">
                              <td className="py-3.5 px-4">
                                <p className="font-semibold text-[#070B14]">{job.customerName}</p>
                                <p className="text-xs text-[#64748B] mt-0.5">
                                  {job.packageName} · {job.vehicleOrJob}
                                </p>
                                {job.quoteAdjustmentNote && (
                                  <p className="text-xs text-blue-700 mt-1">
                                    Note: {job.quoteAdjustmentNote}
                                  </p>
                                )}
                              </td>
                              <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-[#475569] whitespace-nowrap">
                                <div>{job.scheduledDate}</div>
                                <div className="text-[#070B14] font-semibold">{job.timeSlot}</div>
                              </td>
                              <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-right text-[#475569] whitespace-nowrap">
                                <div>{job.miles} mi</div>
                                <div className="text-[#2563EB] font-medium">
                                  +{formatCurrency(job.travelFee)}
                                </div>
                              </td>
                              <td className="py-3.5 px-4 font-mono tabular-nums font-bold text-right text-[#070B14] whitespace-nowrap">
                                {formatCurrency(job.totalAmount)}
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <span
                                  className={`text-xs font-semibold ${BOOKING_STATUS_LABELS[job.status].color}`}
                                >
                                  {BOOKING_STATUS_LABELS[job.status].label}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  {!isTerminal && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setAdjustingJob(job);
                                          setAdjustAddOn(job.specAddOn);
                                          setAdjustNote(job.quoteAdjustmentNote || '');
                                        }}
                                        className="px-2.5 py-1 rounded-lg bg-[#F4F7FB] hover:bg-slate-200 border border-[#DCE4F0] text-xs font-medium text-[#070B14]"
                                      >
                                        Adjust Quote
                                      </button>
                                      {job.status !== 'confirmed' && (
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            await onUpdateBookingStatus(job.id, 'confirmed');
                                            showNotice(`Confirmed ${job.customerName}'s job.`);
                                          }}
                                          className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-xs font-semibold text-emerald-700"
                                        >
                                          Confirm
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          await onUpdateBookingStatus(job.id, 'completed');
                                          showNotice(`Marked ${job.customerName}'s job completed.`);
                                        }}
                                        className="px-2.5 py-1 rounded-lg bg-[#070B14] hover:bg-[#0F172A] text-xs font-medium text-white"
                                      >
                                        Complete
                                      </button>
                                    </>
                                  )}
                                  <button
                                    type="button"
                                    aria-label={`Delete booking for ${job.customerName}`}
                                    onClick={async () => {
                                      await onDeleteBooking(job.id);
                                      showNotice(`Removed booking for ${job.customerName}.`);
                                    }}
                                    className="p-1.5 rounded-lg text-[#94A3B8] hover:text-red-600 hover:bg-red-50"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: BOOKING ENGINE SETTINGS */}
          {activeTab === 'engine' && (
            <form
              onSubmit={handleSaveEngineConfig}
              className="card-light rounded-2xl p-6 sm:p-8 space-y-6"
            >
              <div className="border-b border-[#DCE4F0] pb-4">
                <h2 className="font-display font-bold text-xl text-[#070B14]">
                  Live Booking Engine &amp; Radius Rules
                </h2>
                <p className="text-sm text-[#64748B] mt-1">
                  Changes saved here immediately power your quoting math and sync directly to the
                  public website simulator.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                <div>
                  <label
                    htmlFor="eng-biz-name"
                    className="block text-xs font-semibold text-[#070B14] mb-1.5"
                  >
                    Business Name
                  </label>
                  <input
                    id="eng-biz-name"
                    type="text"
                    value={engineDraft.businessName}
                    onChange={(e) =>
                      setEngineDraft((prev) => ({ ...prev, businessName: e.target.value }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7FB] border border-[#CBD5E1] text-sm text-[#070B14] focus:bg-white focus:outline-none focus:border-[#2563EB]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="eng-trade"
                    className="block text-xs font-semibold text-[#070B14] mb-1.5"
                  >
                    Business Type
                  </label>
                  <select
                    id="eng-trade"
                    value={engineDraft.trade}
                    onChange={(e) =>
                      setEngineDraft((prev) => ({
                        ...prev,
                        trade: e.target.value as TradeKey,
                      }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7FB] border border-[#CBD5E1] text-sm text-[#070B14] focus:bg-white focus:outline-none focus:border-[#2563EB]"
                  >
                    {!BUSINESS_TYPE_OPTIONS.includes(engineDraft.trade) && (
                      <option value={engineDraft.trade}>{engineDraft.trade}</option>
                    )}
                    {BUSINESS_TYPE_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="eng-city"
                    className="block text-xs font-semibold text-[#070B14] mb-1.5"
                  >
                    Home Base City
                  </label>
                  <input
                    id="eng-city"
                    type="text"
                    value={engineDraft.baseCity}
                    onChange={(e) =>
                      setEngineDraft((prev) => ({ ...prev, baseCity: e.target.value }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7FB] border border-[#CBD5E1] text-sm text-[#070B14] focus:bg-white focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-4 border-t border-[#DCE4F0]">
                <div>
                  <label
                    htmlFor="eng-free-miles"
                    className="block text-xs font-semibold text-[#070B14] mb-1.5"
                  >
                    Free Travel Radius (Miles)
                  </label>
                  <input
                    id="eng-free-miles"
                    type="number"
                    min={0}
                    max={100}
                    value={engineDraft.freeMiles}
                    onChange={(e) =>
                      setEngineDraft((prev) => ({
                        ...prev,
                        freeMiles: Number(e.target.value),
                      }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7FB] border border-[#CBD5E1] text-sm font-mono tabular-nums text-[#070B14] focus:bg-white focus:outline-none focus:border-[#2563EB]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="eng-rate"
                    className="block text-xs font-semibold text-[#070B14] mb-1.5"
                  >
                    Extra Per-Mile Rate ($)
                  </label>
                  <input
                    id="eng-rate"
                    type="number"
                    min={0}
                    max={50}
                    step="0.5"
                    value={engineDraft.ratePerMile}
                    onChange={(e) =>
                      setEngineDraft((prev) => ({
                        ...prev,
                        ratePerMile: Number(e.target.value),
                      }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7FB] border border-[#CBD5E1] text-sm font-mono tabular-nums text-[#070B14] focus:bg-white focus:outline-none focus:border-[#2563EB]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="eng-max-miles"
                    className="block text-xs font-semibold text-[#070B14] mb-1.5"
                  >
                    Max Service Radius (Miles)
                  </label>
                  <input
                    id="eng-max-miles"
                    type="number"
                    min={5}
                    max={200}
                    value={engineDraft.maxMiles}
                    onChange={(e) =>
                      setEngineDraft((prev) => ({
                        ...prev,
                        maxMiles: Number(e.target.value),
                      }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7FB] border border-[#CBD5E1] text-sm font-mono tabular-nums text-[#070B14] focus:bg-white focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-4 border-t border-[#DCE4F0]">
                <div className="space-y-2">
                  <label
                    htmlFor="eng-basic-name"
                    className="block text-xs font-semibold text-[#070B14]"
                  >
                    Tier 1 Package Name &amp; Base Price ($)
                  </label>
                  <div className="flex gap-2.5">
                    <input
                      id="eng-basic-name"
                      type="text"
                      value={engineDraft.basicName}
                      onChange={(e) =>
                        setEngineDraft((prev) => ({ ...prev, basicName: e.target.value }))
                      }
                      className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#F4F7FB] border border-[#CBD5E1] text-sm text-[#070B14] focus:bg-white focus:outline-none focus:border-[#2563EB]"
                    />
                    <input
                      aria-label="Tier 1 Base Price"
                      type="number"
                      min={1}
                      value={engineDraft.basicPrice}
                      onChange={(e) =>
                        setEngineDraft((prev) => ({
                          ...prev,
                          basicPrice: Number(e.target.value),
                        }))
                      }
                      className="w-24 px-3 py-2.5 rounded-xl bg-[#F4F7FB] border border-[#CBD5E1] text-sm font-mono tabular-nums text-[#070B14] focus:bg-white focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="eng-full-name"
                    className="block text-xs font-semibold text-[#070B14]"
                  >
                    Tier 2 Package Name &amp; Base Price ($)
                  </label>
                  <div className="flex gap-2.5">
                    <input
                      id="eng-full-name"
                      type="text"
                      value={engineDraft.fullName}
                      onChange={(e) =>
                        setEngineDraft((prev) => ({ ...prev, fullName: e.target.value }))
                      }
                      className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#F4F7FB] border border-[#CBD5E1] text-sm text-[#070B14] focus:bg-white focus:outline-none focus:border-[#2563EB]"
                    />
                    <input
                      aria-label="Tier 2 Base Price"
                      type="number"
                      min={1}
                      value={engineDraft.fullPrice}
                      onChange={(e) =>
                        setEngineDraft((prev) => ({
                          ...prev,
                          fullPrice: Number(e.target.value),
                        }))
                      }
                      className="w-24 px-3 py-2.5 rounded-xl bg-[#F4F7FB] border border-[#CBD5E1] text-sm font-mono tabular-nums text-[#070B14] focus:bg-white focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-[#DCE4F0] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <p className="text-xs text-[#64748B]">
                  Live example at 15 miles:{' '}
                  <span className="font-mono text-[#2563EB] font-bold">
                    +
                    {formatCurrency(
                      Math.max(0, 15 - engineDraft.freeMiles) * engineDraft.ratePerMile
                    )}{' '}
                    travel fee
                  </span>
                </p>
                <button
                  type="submit"
                  disabled={savingEngine}
                  className="px-6 py-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white font-bold text-sm transition-colors shadow-sm"
                >
                  {savingEngine ? 'Saving Engine Rules...' : 'Save Engine Configuration'}
                </button>
              </div>
            </form>
          )}

          {/* TAB 4: SUBSCRIPTION & BILLING */}
          {activeTab === 'billing' && (
            <div className="space-y-6">
              {/* Founding 10 Rate Notice */}
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm">
                <div className="flex items-center gap-2 font-bold">
                  <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Founding {FOUNDING_CLIENT_LIMIT} Clients Introductory Pricing</span>
                </div>
                <span className="text-amber-900">
                  Locked rates for our first {FOUNDING_CLIENT_LIMIT} clients · Cancel-anytime
                  Website Maintenance on both plans.
                </span>
              </div>

              {subscription ? (
                <>
                  <div className="card-featured-light rounded-2xl overflow-hidden">
                    <div className="bg-[#070B14] px-6 py-3 flex items-center justify-between text-xs font-mono">
                      <span
                        data-testid="billing-sub-status"
                        className={
                          subscription.status === 'active'
                            ? 'text-[#10B981] font-bold'
                            : 'text-amber-400 font-bold'
                        }
                      >
                        {subscription.status === 'active' ? 'ACTIVE SUBSCRIPTION' : 'CANCELED'}
                      </span>
                      <span className="text-slate-400">
                        {subscription.gatewayMode === 'stripe' ? 'Stripe Live' : 'Verified Sandbox'}
                      </span>
                    </div>
                    <div className="p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6 bg-white">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2
                            data-testid="billing-plan-name"
                            className="font-display font-bold text-2xl text-[#070B14]"
                          >
                            {subscription.planName}
                          </h2>
                          {subscription.planId === 'growth_plan' && (
                            <span
                              data-testid="billing-contract-term"
                              className="text-xs font-mono font-bold px-2.5 py-1 rounded-md bg-blue-50 text-[#1D4ED8] border border-blue-200"
                            >
                              12-MONTH CONTRACT
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-[#475569] font-mono tabular-nums">
                          {formatCurrency(subscription.monthlyAmount)}/month
                          {subscription.planId === 'growth_plan' ? ' (12-Month Contract)' : ''} ·
                          Card {subscription.cardBrand} ending in {subscription.cardLast4} · Next
                          renewal {subscription.nextBillingDate}
                        </p>
                        <p className="text-xs text-[#64748B]">
                          Billing Email: {subscription.billingEmail} · Ref: {subscription.sessionRef}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenGateway(
                              subscription.planId === 'growth_plan'
                                ? 'outright_build'
                                : 'growth_plan'
                            )
                          }
                          className="px-4 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-xs sm:text-sm transition-colors shadow-sm"
                        >
                          Switch / Upgrade Plan
                        </button>

                        {subscription.status === 'active' ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await onToggleSubscriptionStatus('canceled');
                              showNotice(
                                'Subscription marked as canceled at end of current billing period.'
                              );
                            }}
                            className="px-4 py-2.5 rounded-lg bg-[#F4F7FB] hover:bg-red-50 border border-[#CBD5E1] hover:border-red-300 text-[#475569] hover:text-red-600 font-semibold text-xs sm:text-sm transition-colors"
                          >
                            Cancel Plan
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={async () => {
                              await onToggleSubscriptionStatus('active');
                              showNotice('Subscription reactivated.');
                            }}
                            className="px-4 py-2.5 rounded-lg bg-[#070B14] hover:bg-[#0F172A] text-white font-semibold text-xs sm:text-sm transition-colors"
                          >
                            Resume Plan
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Website Maintenance Subscription Card (Cancel Anytime on Both Plans) */}
                  {(() => {
                    const isOutright = subscription.planId === 'outright_build';
                    const isMaintenanceOn = subscription.maintenanceStatus !== 'canceled';
                    return (
                      <div
                        data-testid="billing-maintenance-card"
                        className="card-light rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-5"
                      >
                        <div className="space-y-2 max-w-2xl">
                          <div className="flex flex-wrap items-center gap-2">
                            <Wrench className="w-4 h-4 text-[#2563EB] shrink-0" />
                            <h3 className="font-display font-bold text-base text-[#070B14]">
                              Website Maintenance Subscription
                            </h3>
                            <span
                              data-testid="billing-maintenance-status"
                              className={`text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-md ${
                                isMaintenanceOn
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-slate-100 text-slate-600 border border-slate-200'
                              }`}
                            >
                              {isOutright
                                ? isMaintenanceOn
                                  ? `ACTIVE · $${MAINTENANCE_MONTHLY_RATE}/MO (MONTH 1 FREE)`
                                  : 'CANCELED · $0/MO'
                                : isMaintenanceOn
                                ? `INCLUDED (12 MOS) → $${POST_CONTRACT_MAINTENANCE_RATE}/MO AFTER`
                                : 'POST-CONTRACT RENEWAL CANCELED'}
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                            {isOutright
                              ? `Your Outright Build includes Month 1 FREE for bug fixes and launch adjustments. After Month 1, optional Website Maintenance is $${MAINTENANCE_MONTHLY_RATE}/month for updates, uptime care, and fixes—cancel or resume anytime.`
                              : `Website Maintenance ($${MAINTENANCE_MONTHLY_RATE}/mo value) is INCLUDED for all 12 months of your Growth Plan contract. Once your 12-month contract completes, maintenance automatically continues at just $${POST_CONTRACT_MAINTENANCE_RATE}/month until canceled.`}
                          </p>
                          <p className="text-xs text-[#059669] font-medium inline-flex items-center gap-1.5">
                            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                            <span>No lock-in on maintenance — cancel or restart with one click.</span>
                          </p>
                          {rewardsSummary.availableCoupons > 0 && (
                            <p className="text-xs text-[#2563EB] font-medium">
                              You have {rewardsSummary.availableCoupons} free-month referral{' '}
                              {rewardsSummary.availableCoupons === 1 ? 'coupon' : 'coupons'} ready —{' '}
                              <button
                                type="button"
                                onClick={() => onChangeTab('rewards')}
                                className="underline font-bold hover:text-[#1D4ED8]"
                              >
                                redeem anytime in Rewards (even without a subscription)
                              </button>
                              .
                            </p>
                          )}
                        </div>

                        <div className="shrink-0">
                          {isMaintenanceOn ? (
                            <button
                              type="button"
                              data-testid="billing-maintenance-toggle"
                              onClick={async () => {
                                await onToggleMaintenance(false);
                                showNotice(
                                  isOutright
                                    ? 'Optional $100/mo Website Maintenance canceled. Month 1 free bug fixes remain covered.'
                                    : 'Post-contract $50/mo Website Maintenance renewal canceled. Your 12-month contract maintenance remains included.'
                                );
                              }}
                              className="px-4 py-2.5 rounded-lg bg-[#F4F7FB] hover:bg-red-50 border border-[#CBD5E1] hover:border-red-300 text-[#475569] hover:text-red-600 font-semibold text-xs sm:text-sm transition-colors whitespace-nowrap"
                            >
                              {isOutright
                                ? 'Cancel Maintenance ($100/mo)'
                                : 'Cancel Post-Contract Care'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              data-testid="billing-maintenance-toggle"
                              onClick={async () => {
                                await onToggleMaintenance(true);
                                showNotice(
                                  isOutright
                                    ? 'Website Maintenance ($100/mo after Month 1) reactivated.'
                                    : 'Post-contract Website Maintenance ($50/mo after Month 12) enabled.'
                                );
                              }}
                              className="px-4 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-xs sm:text-sm transition-colors whitespace-nowrap"
                            >
                              {isOutright
                                ? `Activate $${MAINTENANCE_MONTHLY_RATE}/mo Maintenance`
                                : `Enable $${POST_CONTRACT_MAINTENANCE_RATE}/mo Post-Contract Care`}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </>
              ) : (
                <div className="card-light rounded-2xl p-8 text-center space-y-4">
                  <Sparkles className="w-8 h-8 text-[#2563EB] mx-auto" />
                  <h2 className="font-display font-bold text-2xl text-[#070B14]">
                    Activate Your Aubain Design and Digital Plan
                  </h2>
                  <p className="text-sm text-[#475569] max-w-lg mx-auto">
                    Founding rates for our first {FOUNDING_CLIENT_LIMIT} clients: choose the
                    Zero-Down Growth Plan ($150 setup + $149/mo · 12-Month Contract with maintenance
                    included → $50/mo after) or The Outright Build ($600 deposit · 1st month FREE
                    bug fixes → optional $100/mo maintenance), plus optional Priority Turnaround
                    (+${PRIORITY_TURNAROUND_FEE}).
                  </p>
                  <div className="flex flex-wrap justify-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => onOpenGateway('growth_plan')}
                      className="px-5 py-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-sm"
                    >
                      Start Growth Plan ($150 Setup)
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenGateway('outright_build')}
                      className="px-5 py-3 rounded-lg bg-[#070B14] hover:bg-[#0F172A] text-white font-semibold text-sm"
                    >
                      Start Outright Build ($600 Deposit)
                    </button>
                  </div>
                </div>
              )}

              {/* Day-One Launch Add-Ons Quick-Order Strip */}
              <div className="card-light rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display font-bold text-base text-[#070B14]">
                      Day-One Launch Package Add-Ons
                    </h3>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Bundle 3D logo design, QR business cards, social launch graphics, or local SEO
                      straight through checkout.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenGateway(subscription?.planId || 'growth_plan', [
                        'logo_3d',
                        'business_cards',
                      ])
                    }
                    className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-xs whitespace-nowrap self-start sm:self-auto"
                  >
                    Order Add-Ons in Checkout
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {PACKAGE_ADDONS.slice(0, 4).map((addon) => (
                    <button
                      key={addon.id}
                      type="button"
                      onClick={() =>
                        onOpenGateway(subscription?.planId || 'growth_plan', [addon.id])
                      }
                      className="text-left p-3.5 rounded-xl bg-[#F4F7FB] hover:bg-blue-50/70 border border-[#DCE4F0] hover:border-[#2563EB]/50 transition-colors space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#070B14] truncate">
                          {addon.shortName}
                        </span>
                        <span className="font-mono text-xs font-bold text-[#2563EB] shrink-0">
                          +${addon.price}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#64748B] truncate">{addon.deliverable}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Plan Comparison Reference */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(['growth_plan', 'outright_build'] as PlanId[]).map((id) => {
                  const p = PLANS[id];
                  const isCurrent =
                    subscription?.planId === id && subscription.status === 'active';
                  return (
                    <div
                      key={id}
                      className="card-light rounded-xl p-5 flex flex-col justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-display font-bold text-base text-[#070B14]">
                            {p.name}
                          </h3>
                          <span className="font-mono tabular-nums text-xs font-bold text-[#2563EB]">
                            {p.billingCadence}
                          </span>
                        </div>
                        <p className="text-xs text-[#64748B] mt-1">{p.audience}</p>
                      </div>
                      <button
                        type="button"
                        disabled={isCurrent}
                        onClick={() => onOpenGateway(id)}
                        className={`w-full py-2.5 rounded-lg text-xs font-bold transition-colors ${
                          isCurrent
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default'
                            : 'bg-[#070B14] hover:bg-[#0F172A] text-white'
                        }`}
                      >
                        {isCurrent ? 'Current Active Plan' : `Select ${p.name}`}
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Invoices Ledger */}
              <div className="card-light rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-[#DCE4F0] flex items-center justify-between">
                  <h3 className="font-display font-bold text-base text-[#070B14]">
                    Payment History &amp; Receipts
                  </h3>
                  <span className="text-xs font-mono tabular-nums text-[#64748B]">
                    {invoices.length} receipts
                  </span>
                </div>
                {invoices.length === 0 ? (
                  <div className="p-8 text-center text-sm text-[#64748B]">
                    No billing invoices recorded yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#DCE4F0] text-xs text-[#64748B] bg-[#F4F7FB]">
                          <th className="py-3 px-4 font-semibold">Date</th>
                          <th className="py-3 px-4 font-semibold">Description</th>
                          <th className="py-3 px-4 font-semibold">Card</th>
                          <th className="py-3 px-4 font-semibold text-right">Amount</th>
                          <th className="py-3 px-4 font-semibold text-right">Receipt</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#DCE4F0] text-sm">
                        {invoices.map((inv) => (
                          <tr key={inv.id} className="hover:bg-[#F4F7FB]">
                            <td className="py-3 px-4 font-mono tabular-nums text-xs text-[#64748B] whitespace-nowrap">
                              {inv.createdAt}
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-semibold text-[#070B14] text-xs sm:text-sm">
                                {inv.planName}
                              </p>
                              <p className="text-xs text-[#64748B]">{inv.description}</p>
                            </td>
                            <td className="py-3 px-4 font-mono text-xs text-[#475569] whitespace-nowrap">
                              •••• {inv.cardLast4}
                            </td>
                            <td className="py-3 px-4 font-mono tabular-nums font-bold text-right text-[#059669] whitespace-nowrap">
                              {formatCurrency(inv.amount)}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => handleDownloadInvoice(inv)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#F4F7FB] hover:bg-slate-200 border border-[#DCE4F0] text-xs font-semibold text-[#070B14]"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>Receipt</span>
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 5: REWARDS & REFERRALS */}
          {activeTab === 'rewards' && (
            <div data-testid="dashboard-rewards-tab" className="space-y-6">
              {/* Hero Referral Share Card */}
              <div className="rounded-2xl bg-[#070B14] text-white border border-[#1E293B] overflow-hidden shadow-lg">
                <div className="p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                  <div className="space-y-2.5 max-w-2xl">
                    <div className="inline-flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#38BDF8]">
                      <Gift className="w-4 h-4" />
                      <span>ADD Client Referral Rewards Program</span>
                    </div>
                    <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-white tracking-tight">
                      Send a New Client, Earn 1 Free Month of Maintenance
                    </h2>
                    <p className="text-sm text-slate-300 leading-relaxed">
                      Share your personal referral code below. When a referred business submits a
                      quote using your code, signs up, and has their website build accepted by ADD,
                      a <strong className="text-white">1-Month Free Maintenance Coupon</strong>{' '}
                      automatically unlocks in your account. Redeem it at any time—whether you have
                      an active maintenance subscription or want to use it as a one-time 1-month
                      pass with no subscription required.
                    </p>
                  </div>

                  {/* Personal Code Box */}
                  <div className="w-full lg:w-80 shrink-0 rounded-xl bg-[#0F172A] border border-[#38BDF8]/30 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                        Your Referral Code
                      </span>
                      <span className="text-[11px] font-mono text-[#10B981] font-semibold">
                        ACTIVE
                      </span>
                    </div>
                    <div
                      data-testid="client-referral-code"
                      className="px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-[#1E293B] font-mono font-extrabold text-xl tracking-wider text-[#38BDF8] text-center select-all"
                    >
                      {referralCode}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopyReferral('code')}
                        className="py-2 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
                      >
                        {copiedType === 'code' ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy Code</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyReferral('link')}
                        className="py-2 px-3 rounded-lg bg-[#1E293B] hover:bg-slate-700 text-slate-100 font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
                      >
                        {copiedType === 'link' ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#10B981]" />
                            <span>Link Copied</span>
                          </>
                        ) : (
                          <>
                            <Link2 className="w-3.5 h-3.5" />
                            <span>Copy Link</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {/* 3-Step Qualification Rule Strip */}
                <div className="grid grid-cols-1 md:grid-cols-3 border-t border-[#1E293B] divide-y md:divide-y-0 md:divide-x divide-[#1E293B] bg-[#0B1220]">
                  <div className="p-4 flex items-start gap-3">
                    <span className="w-6 h-6 rounded-md bg-[#2563EB]/20 border border-[#38BDF8]/40 text-[#38BDF8] font-mono text-xs font-bold flex items-center justify-center shrink-0">
                      1
                    </span>
                    <div>
                      <p className="text-xs font-bold text-white">Friend Uses Code on Quote</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Your referral enters <span className="font-mono text-slate-200">{referralCode}</span>{' '}
                        when submitting their free mockup quote request.
                      </p>
                    </div>
                  </div>
                  <div className="p-4 flex items-start gap-3">
                    <span className="w-6 h-6 rounded-md bg-[#2563EB]/20 border border-[#38BDF8]/40 text-[#38BDF8] font-mono text-xs font-bold flex items-center justify-center shrink-0">
                      2
                    </span>
                    <div>
                      <p className="text-xs font-bold text-white">Signs Up &amp; Build Accepted</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        The new customer must sign up for a plan and have their website build
                        accepted before your coupon is issued.
                      </p>
                    </div>
                  </div>
                  <div className="p-4 flex items-start gap-3">
                    <span className="w-6 h-6 rounded-md bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                      3
                    </span>
                    <div>
                      <p className="text-xs font-bold text-white">Redeem Anytime — Subscribed or Not</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Use as a free month on your active maintenance plan OR as a standalone
                        one-time 30-day maintenance pass ($0 recurring).
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Rewards KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="card-light rounded-xl p-4 sm:p-5">
                  <p className="text-xs font-semibold text-[#64748B]">Available Coupons</p>
                  <p
                    data-testid="rewards-available-count"
                    className="font-display font-extrabold text-2xl font-mono tabular-nums text-[#059669] mt-1"
                  >
                    {rewardsSummary.availableCoupons}
                  </p>
                  <p className="text-[11px] text-[#64748B] mt-0.5">Ready to redeem anytime</p>
                </div>
                <div className="card-light rounded-xl p-4 sm:p-5">
                  <p className="text-xs font-semibold text-[#64748B]">Pending Referrals</p>
                  <p className="font-display font-extrabold text-2xl font-mono tabular-nums text-amber-600 mt-1">
                    {rewardsSummary.pendingReferrals}
                  </p>
                  <p className="text-[11px] text-[#64748B] mt-0.5">Awaiting signup / build OK</p>
                </div>
                <div className="card-light rounded-xl p-4 sm:p-5">
                  <p className="text-xs font-semibold text-[#64748B]">Accepted Builds</p>
                  <p className="font-display font-extrabold text-2xl font-mono tabular-nums text-[#2563EB] mt-1">
                    {rewardsSummary.acceptedReferrals}
                  </p>
                  <p className="text-[11px] text-[#64748B] mt-0.5">Qualified referrals</p>
                </div>
                <div className="card-light rounded-xl p-4 sm:p-5">
                  <p className="text-xs font-semibold text-[#64748B]">Redeemed Free Months</p>
                  <p className="font-display font-extrabold text-2xl font-mono tabular-nums text-[#070B14] mt-1">
                    {rewardsSummary.redeemedCoupons}
                  </p>
                  <p className="text-[11px] text-[#64748B] mt-0.5">
                    {rewardsSummary.totalMonthsEarned} total months earned
                  </p>
                </div>
              </div>

              {rewardsError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm flex items-center justify-between gap-2"
                >
                  <span>{rewardsError}</span>
                  <button
                    type="button"
                    onClick={() => setRewardsError(null)}
                    aria-label="Dismiss rewards error"
                    className="text-red-500 hover:text-red-800"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Free Maintenance Coupons Wallet */}
              <div className="card-light rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-[#DCE4F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display font-bold text-base text-[#070B14] flex items-center gap-2">
                      <Ticket className="w-4 h-4 text-[#2563EB]" />
                      <span>Your Free Maintenance Coupons</span>
                    </h3>
                    <p
                      data-testid="rewards-redemption-mode-note"
                      className="text-xs text-[#475569] mt-0.5"
                    >
                      {currentRedemptionMode === 'subscription_month_credit'
                        ? 'Your maintenance plan is active — redeeming a coupon applies a 1-Month Subscription Maintenance Credit to your account.'
                        : 'No active maintenance subscription detected — redeeming a coupon activates a One-Time 30-Day Standalone Maintenance Pass ($0 recurring, no subscription required).'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={refreshingRewards}
                    onClick={async () => {
                      setRefreshingRewards(true);
                      try {
                        await onRefreshRewards();
                        showNotice('Checked for newly accepted referral rewards.');
                      } finally {
                        setRefreshingRewards(false);
                      }
                    }}
                    className="px-3.5 py-2 rounded-lg bg-[#F4F7FB] hover:bg-slate-200 border border-[#CBD5E1] text-xs font-semibold text-[#070B14] inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${refreshingRewards ? 'animate-spin' : ''}`}
                    />
                    <span>Refresh Status</span>
                  </button>
                </div>

                <div data-testid="rewards-coupons-list" className="divide-y divide-[#DCE4F0]">
                  {coupons.length === 0 ? (
                    <div className="p-8 text-center space-y-2">
                      <p className="text-sm font-semibold text-[#070B14]">
                        No maintenance coupons unlocked yet.
                      </p>
                      <p className="text-xs text-[#64748B] max-w-md mx-auto">
                        Share your referral code <span className="font-mono font-bold">{referralCode}</span>{' '}
                        with another business owner. Once they submit a quote with your code, sign
                        up, and have their site build accepted, your 1-month free coupon appears
                        here.
                      </p>
                    </div>
                  ) : (
                    coupons.map((coupon) => {
                      const isAvailable = coupon.status === 'available';
                      const isRedeeming = redeemingCouponId === coupon.id;
                      return (
                        <div
                          key={coupon.id}
                          data-testid={`coupon-card-${coupon.id}`}
                          className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#F8FAFC]"
                        >
                          <div className="space-y-1.5 flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono font-extrabold text-sm text-[#070B14]">
                                {coupon.code}
                              </span>
                              <span
                                className={`text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-md ${
                                  isAvailable
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-blue-50 text-[#1D4ED8] border border-blue-200'
                                }`}
                              >
                                {isAvailable ? 'AVAILABLE · 1 FREE MONTH' : 'REDEEMED'}
                              </span>
                              {!isAvailable && (
                                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                                  {coupon.redemptionMode === 'standalone_one_time_pass'
                                    ? 'One-Time 30-Day Pass · No Subscription Required'
                                    : '1-Month Subscription Credit'}
                                </span>
                              )}
                            </div>

                            <p className="text-xs sm:text-sm text-[#475569]">
                              Earned from accepted build:{' '}
                              <strong className="text-[#070B14]">
                                {coupon.referredBusinessName}
                              </strong>{' '}
                              · Issued {coupon.createdAt}
                            </p>

                            {isAvailable ? (
                              <p className="text-xs text-[#059669] font-medium">
                                {currentRedemptionMode === 'subscription_month_credit'
                                  ? 'Will apply as a 1-Month Credit toward your active maintenance plan.'
                                  : 'Will activate a One-Time 30-Day Standalone Maintenance Pass — no subscription required, $0 recurring.'}
                              </p>
                            ) : (
                              <div className="text-xs text-[#475569] space-y-0.5">
                                <p className="font-mono text-[#059669] font-semibold">
                                  Redeemed {coupon.redeemedAt} · Coverage active through{' '}
                                  {coupon.validUntil}
                                </p>
                                {coupon.requestNote && (
                                  <p className="text-[#475569]">
                                    Maintenance Request: <span className="italic">{coupon.requestNote}</span>
                                  </p>
                                )}
                              </div>
                            )}
                          </div>

                          {isAvailable ? (
                            <div className="w-full lg:w-80 shrink-0 space-y-2">
                              <input
                                type="text"
                                aria-label={`Maintenance request note for ${coupon.code}`}
                                value={couponNotes[coupon.id] || ''}
                                onChange={(e) =>
                                  setCouponNotes((prev) => ({
                                    ...prev,
                                    [coupon.id]: e.target.value,
                                  }))
                                }
                                placeholder="Optional: list updates or fixes you want this month..."
                                className="w-full px-3 py-2 rounded-lg bg-[#F4F7FB] border border-[#CBD5E1] text-xs text-[#070B14] placeholder-[#94A3B8] focus:bg-white focus:outline-none focus:border-[#2563EB]"
                              />
                              <button
                                type="button"
                                disabled={isRedeeming}
                                data-testid={`redeem-coupon-${coupon.id}`}
                                onClick={() => handleRedeemCouponClick(coupon)}
                                className="w-full py-2.5 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white font-bold text-xs transition-colors shadow-sm"
                              >
                                {isRedeeming
                                  ? 'Redeeming Coupon...'
                                  : currentRedemptionMode === 'subscription_month_credit'
                                  ? 'Redeem 1-Month Subscription Credit'
                                  : 'Redeem One-Time 1-Month Pass (No Sub Needed)'}
                              </button>
                            </div>
                          ) : (
                            <div className="shrink-0 flex items-center gap-1.5 text-xs font-bold text-[#059669] bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-lg self-start lg:self-center">
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              <span>Applied</span>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Referral Qualification Tracker */}
              <div className="card-light rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-[#DCE4F0] flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display font-bold text-base text-[#070B14]">
                      Referral Qualification Tracker
                    </h3>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Only businesses that submitted your referral code appear here. Coupons unlock
                      once all 3 milestones are verified.
                    </p>
                  </div>
                  <span className="font-mono text-xs text-[#64748B] whitespace-nowrap">
                    {referrals.length} {referrals.length === 1 ? 'referral' : 'referrals'}
                  </span>
                </div>

                <div data-testid="rewards-referrals-list" className="divide-y divide-[#DCE4F0]">
                  {referrals.length === 0 ? (
                    <div className="p-8 text-center text-xs sm:text-sm text-[#64748B]">
                      No referred quotes recorded with code{' '}
                      <span className="font-mono font-bold text-[#070B14]">{referralCode}</span>{' '}
                      yet.
                    </div>
                  ) : (
                    referrals.map((ref) => (
                      <div
                        key={ref.id}
                        className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-[#F8FAFC]"
                      >
                        <div className="space-y-1">
                          <p className="font-display font-bold text-sm sm:text-base text-[#070B14]">
                            {ref.referredBusinessName}
                          </p>
                          <p className="text-xs text-[#64748B]">
                            Code <span className="font-mono">{ref.referralCode}</span> · Quote
                            submitted {ref.createdAt}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-mono">
                            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                              1. Quote w/ Code ✓
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded border font-semibold ${
                                ref.signedUp
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-slate-100 text-slate-500 border-slate-200'
                              }`}
                            >
                              2. Signed Up {ref.signedUp ? '✓' : '· Pending'}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded border font-semibold ${
                                ref.buildAccepted
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-slate-100 text-slate-500 border-slate-200'
                              }`}
                            >
                              3. Build Accepted {ref.buildAccepted ? '✓' : '· Pending'}
                            </span>
                          </div>
                        </div>

                        <div className="shrink-0">
                          {ref.status === 'build_accepted' ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Free Month Unlocked</span>
                            </span>
                          ) : ref.status === 'signed_up' ? (
                            <span className="inline-flex items-center px-3 py-1.5 rounded-lg bg-blue-50 text-[#1D4ED8] border border-blue-200 text-xs font-semibold">
                              Signed Up · Awaiting Build Acceptance
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold">
                              Quote Submitted · Awaiting Signup
                            </span>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* NEW JOB BOOKING MODAL */}
      {newJobOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-job-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#070B14]/80 backdrop-blur-sm overflow-y-auto"
        >
          <form
            onSubmit={handleCreateJobSubmit}
            noValidate
            className="w-full max-w-lg bg-white rounded-2xl border border-[#DCE4F0] shadow-2xl overflow-hidden my-8"
          >
            <div className="px-6 py-4 bg-[#070B14] text-white flex items-center justify-between border-b border-[#1E293B]">
              <h2 id="new-job-title" className="font-display font-bold text-lg text-white">
                Add Client Booking
              </h2>
              <button
                type="button"
                aria-label="Close new job dialog"
                onClick={() => setNewJobOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {jobFormError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs"
                >
                  {jobFormError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="job-cust"
                    className="block text-xs font-semibold text-[#070B14] mb-1"
                  >
                    Customer Name *
                  </label>
                  <input
                    id="job-cust"
                    type="text"
                    required
                    value={jobCustomer}
                    onChange={(e) => setJobCustomer(e.target.value)}
                    placeholder="Jordan Mills"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7FB] border border-[#CBD5E1] text-sm text-[#070B14] focus:bg-white focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="job-phone"
                    className="block text-xs font-semibold text-[#070B14] mb-1"
                  >
                    Customer Phone *
                  </label>
                  <input
                    id="job-phone"
                    type="text"
                    required
                    value={jobPhone}
                    onChange={(e) => setJobPhone(e.target.value)}
                    placeholder="(801) 555-0199"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7FB] border border-[#CBD5E1] text-sm text-[#070B14] focus:bg-white focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="job-vehicle"
                  className="block text-xs font-semibold text-[#070B14] mb-1"
                >
                  Service Scope / Job Spec *
                </label>
                <input
                  id="job-vehicle"
                  type="text"
                  required
                  value={jobVehicle}
                  onChange={(e) => setJobVehicle(e.target.value)}
                  placeholder="e.g., Full Color Treatment, 2021 F-150 V8, or 2-Hr Strategy Audit"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7FB] border border-[#CBD5E1] text-sm text-[#070B14] focus:bg-white focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="job-tier"
                    className="block text-xs font-semibold text-[#070B14] mb-1"
                  >
                    Service Package
                  </label>
                  <select
                    id="job-tier"
                    value={jobTier}
                    onChange={(e) => setJobTier(e.target.value as 'basic' | 'full')}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7FB] border border-[#CBD5E1] text-sm text-[#070B14] focus:bg-white focus:outline-none focus:border-[#2563EB]"
                  >
                    <option value="basic">
                      {engine.basicName} (${engine.basicPrice})
                    </option>
                    <option value="full">
                      {engine.fullName} (${engine.fullPrice})
                    </option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="job-addon"
                    className="block text-xs font-semibold text-[#070B14] mb-1"
                  >
                    Spec / Parts Add-On ($)
                  </label>
                  <input
                    id="job-addon"
                    type="number"
                    min={0}
                    value={jobAddOn}
                    onChange={(e) => setJobAddOn(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7FB] border border-[#CBD5E1] text-sm font-mono tabular-nums text-[#070B14] focus:bg-white focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="job-miles"
                    className="block text-xs font-semibold text-[#070B14] mb-1"
                  >
                    Distance (mi)
                  </label>
                  <input
                    id="job-miles"
                    type="number"
                    min={0}
                    max={engine.maxMiles}
                    value={jobMiles}
                    onChange={(e) => setJobMiles(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7FB] border border-[#CBD5E1] text-sm font-mono tabular-nums text-[#070B14] focus:bg-white focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="job-date"
                    className="block text-xs font-semibold text-[#070B14] mb-1"
                  >
                    Date
                  </label>
                  <input
                    id="job-date"
                    type="date"
                    value={jobDate}
                    onChange={(e) => setJobDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7FB] border border-[#CBD5E1] text-xs font-mono text-[#070B14] focus:bg-white focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="job-slot"
                    className="block text-xs font-semibold text-[#070B14] mb-1"
                  >
                    Time Block (1-Hr / 2-Hr)
                  </label>
                  <select
                    id="job-slot"
                    value={jobSlot}
                    onChange={(e) => setJobSlot(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7FB] border border-[#CBD5E1] text-xs font-mono text-[#070B14] focus:bg-white focus:outline-none focus:border-[#2563EB]"
                  >
                    <optgroup label="1-Hour Blocks">
                      {TIME_SLOTS_BY_BLOCK[60].map((s) => (
                        <option key={s.time} value={s.time}>
                          {s.time}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="2-Hour Blocks">
                      {TIME_SLOTS_BY_BLOCK[120].map((s) => (
                        <option key={s.time} value={s.time}>
                          {s.time}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#F4F7FB] border border-[#DCE4F0] flex items-center justify-between text-xs">
                <span className="text-[#475569]">
                  Auto Travel Fee ({newJobQuote.billableMiles} billable mi):{' '}
                  <strong className="text-[#2563EB] font-mono">
                    +{formatCurrency(newJobQuote.travelFee)}
                  </strong>
                </span>
                <span className="font-mono tabular-nums text-base font-bold text-[#070B14]">
                  Total: {formatCurrency(newJobQuote.total)}
                </span>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setNewJobOpen(false)}
                  className="px-4 py-2.5 rounded-lg bg-[#F4F7FB] hover:bg-slate-200 border border-[#CBD5E1] text-xs font-semibold text-[#070B14]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-xs"
                >
                  Lock Slot &amp; Save Job
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* 2-WAY QUOTE ADJUSTMENT MODAL */}
      {adjustingJob && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="adjust-quote-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#070B14]/80 backdrop-blur-sm"
        >
          <form
            onSubmit={handleSaveAdjustment}
            className="w-full max-w-md bg-white rounded-2xl border border-[#DCE4F0] shadow-2xl overflow-hidden"
          >
            <div className="px-6 py-4 bg-[#070B14] text-white flex items-center justify-between border-b border-[#1E293B]">
              <h2 id="adjust-quote-title" className="font-display font-bold text-lg text-white">
                Send 2-Way Quote Update
              </h2>
              <button
                type="button"
                aria-label="Close quote update dialog"
                onClick={() => setAdjustingJob(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-xs text-[#64748B]">
                Adjust parts/spec add-on for{' '}
                <strong className="text-[#070B14]">{adjustingJob.customerName}</strong> (
                {adjustingJob.vehicleOrJob}).
              </p>

              <div>
                <label
                  htmlFor="adjust-addon"
                  className="block text-xs font-semibold text-[#070B14] mb-1.5"
                >
                  Parts / Spec Add-On Amount ($)
                </label>
                <input
                  id="adjust-addon"
                  type="number"
                  min={0}
                  value={adjustAddOn}
                  onChange={(e) => setAdjustAddOn(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7FB] border border-[#CBD5E1] text-sm font-mono tabular-nums text-[#070B14] focus:bg-white focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label
                  htmlFor="adjust-note"
                  className="block text-xs font-semibold text-[#070B14] mb-1.5"
                >
                  Reason Shown to Customer
                </label>
                <textarea
                  id="adjust-note"
                  rows={3}
                  value={adjustNote}
                  onChange={(e) => setAdjustNote(e.target.value)}
                  placeholder="e.g., Added $25 heavy-duty skid plate removal and extra quart of synthetic oil."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F7FB] border border-[#CBD5E1] text-sm text-[#070B14] focus:bg-white focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="flex items-center justify-between text-xs pt-1">
                <span className="text-[#64748B]">Updated Customer Total</span>
                <span className="font-mono tabular-nums text-lg font-bold text-[#2563EB]">
                  {formatCurrency(
                    adjustingJob.basePrice + (Number(adjustAddOn) || 0) + adjustingJob.travelFee
                  )}
                </span>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setAdjustingJob(null)}
                  className="px-4 py-2.5 rounded-lg bg-[#F4F7FB] hover:bg-slate-200 border border-[#CBD5E1] text-xs font-semibold text-[#070B14]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-xs"
                >
                  Send 2-Way Quote
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

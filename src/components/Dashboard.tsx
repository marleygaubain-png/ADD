import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  FileArchive,
  FileSignature,
  FileText,
  FolderDown,
  Gift,
  Globe,
  LayoutDashboard,
  Link2,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  PackagePlus,
  Phone,
  RefreshCw,
  Rocket,
  Send,
  ShieldCheck,
  Sparkles,
  Tag,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import {
  FOUNDING_CLIENT_LIMIT,
  LAUNCH_DISCOUNT_PERCENT,
  LAUNCH_PROMO_CODE,
  MAINTENANCE_MONTHLY_RATE,
  PACKAGE_ADDONS,
  PACKAGE_ADDONS_MAP,
  POST_CONTRACT_MAINTENANCE_RATE,
  formatCurrency,
} from '../lib/pricing';
import {
  BUILD_PIPELINE_STAGES,
  INCLUDED_DOMAIN_MAX_ANNUAL,
  calculateEarlyCancellationPayoff,
  computeContractProgress,
  getBuildStageDisplay,
} from '../lib/contract';
import {
  DELIVERABLE_CATEGORIES,
  DELIVERABLE_CATEGORY_MAP,
  formatFileSize,
  isPreviewableImageMime,
} from '../lib/deliverables';
import {
  MAINTENANCE_REWARD_DISCOUNTED_PRICE,
  MAINTENANCE_REWARD_DISCOUNT_PERCENT,
  computeRewardsSummary,
  determineRedemptionMode,
  generateClientReferralCode,
} from '../lib/rewards';
import type {
  AddonId,
  AgencyClient,
  ClientDeliverable,
  ClientPortalBuildStatus,
  DashboardTab,
  DeliverableCategory,
  DigitalContract,
  DirectMessage,
  EarlyCancellationPayoffSummary,
  InvoiceRecord,
  MaintenanceCoupon,
  PlanId,
  ReferralRecord,
  SubscriptionRecord,
  UserProfile,
} from '../types';

interface DashboardProps {
  user: UserProfile;
  activeTab: DashboardTab;
  onChangeTab: (tab: DashboardTab) => void;
  businessName: string;
  clientAccount?: AgencyClient | null;
  buildStatus?: ClientPortalBuildStatus | null;
  earlyPayoff?: EarlyCancellationPayoffSummary | null;
  subscription: SubscriptionRecord | null;
  invoices: InvoiceRecord[];
  deliverables: ClientDeliverable[];
  directMessages: DirectMessage[];
  clientContracts: DigitalContract[];
  referralCode: string;
  referrals: ReferralRecord[];
  coupons: MaintenanceCoupon[];
  onRedeemCoupon: (couponId: string, requestNote?: string) => Promise<MaintenanceCoupon>;
  onRefreshRewards: () => Promise<void>;
  onRefreshDeliverables: () => Promise<void>;
  onRefreshMessages: () => Promise<void>;
  onRefreshClientPortal?: () => Promise<void>;
  onEarlyCancelContract?: (confirmFullBalancePayoff: boolean) => Promise<void>;
  onSendClientMessage: (body: string) => Promise<void>;
  onOpenProposal: (token: string) => void;
  onUpdateProfileAndPhone: (params: {
    displayName: string;
    phoneNumber: string;
    businessName?: string;
  }) => Promise<string>;
  onBackToSite: () => void;
  onSignOut: () => void;
  onConnectGoogle: () => Promise<void>;
  onOpenGateway: (
    planId: PlanId,
    initialAddons?: AddonId[],
    initialMaintenance?: boolean
  ) => void;
  onToggleSubscriptionStatus: (status: 'active' | 'canceled') => Promise<void>;
  onToggleMaintenance: (enabled: boolean) => Promise<void>;
}

export function Dashboard({
  user,
  activeTab,
  onChangeTab,
  businessName,
  clientAccount,
  buildStatus,
  earlyPayoff,
  subscription,
  invoices,
  deliverables,
  directMessages,
  clientContracts,
  referralCode,
  referrals,
  coupons,
  onRedeemCoupon,
  onRefreshRewards,
  onRefreshDeliverables,
  onRefreshMessages,
  onRefreshClientPortal,
  onEarlyCancelContract,
  onSendClientMessage,
  onOpenProposal,
  onUpdateProfileAndPhone,
  onBackToSite,
  onSignOut,
  onConnectGoogle,
  onOpenGateway,
  onToggleSubscriptionStatus,
  onToggleMaintenance,
}: DashboardProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Build status refresh & early cancellation payoff state
  const [refreshingStatus, setRefreshingStatus] = useState(false);
  const [showEarlyPayoffPanel, setShowEarlyPayoffPanel] = useState(false);
  const [confirmEarlyPayoff, setConfirmEarlyPayoff] = useState(false);
  const [processingEarlyCancel, setProcessingEarlyCancel] = useState(false);

  // Deliverables filter & lightbox preview
  const [categoryFilter, setCategoryFilter] = useState<DeliverableCategory | 'all'>('all');
  const [previewItem, setPreviewItem] = useState<ClientDeliverable | null>(null);
  const [refreshingFiles, setRefreshingFiles] = useState(false);

  // Direct messaging with ADD
  const [msgDraft, setMsgDraft] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [refreshingMsgs, setRefreshingMsgs] = useState(false);

  // Rewards & referral profile state
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [redeemNotes, setRedeemNotes] = useState<Record<string, string>>({});
  const [redeemingId, setRedeemingId] = useState<string | null>(null);
  const [refreshingRewards, setRefreshingRewards] = useState(false);
  const [profileNameInput, setProfileNameInput] = useState(user.displayName || '');
  const [profilePhoneInput, setProfilePhoneInput] = useState(user.phoneNumber || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 4500);
  };

  const contract = useMemo(() => computeContractProgress(subscription), [subscription]);
  const resolvedBuildStatus: ClientPortalBuildStatus = useMemo(() => {
    if (buildStatus) return buildStatus;
    const fallback = getBuildStageDisplay({
      buildAccepted: clientAccount?.buildAccepted,
      buildStage: clientAccount?.buildStage,
      queuePosition: clientAccount?.queuePosition,
    });
    const stageMeta = BUILD_PIPELINE_STAGES.find((s) => s.id === fallback.stage);
    return {
      stage: fallback.stage,
      stepIndex: fallback.stepIndex,
      label: fallback.label,
      shortLabel: stageMeta?.shortLabel || fallback.label,
      detail: fallback.detail,
      isAccepted: fallback.isAccepted,
      queuePosition: clientAccount?.queuePosition,
    };
  }, [buildStatus, clientAccount?.buildAccepted, clientAccount?.buildStage, clientAccount?.queuePosition]);

  const resolvedEarlyPayoff: EarlyCancellationPayoffSummary = useMemo(() => {
    if (earlyPayoff) return earlyPayoff;
    const calc = calculateEarlyCancellationPayoff(subscription);
    return {
      isTwelveMonthContract: calc.hasContract,
      isComplete: calc.isComplete,
      totalMonths: calc.totalMonths,
      monthsPaid: calc.monthsPaid,
      remainingMonths: calc.remainingMonths,
      monthlyRate: calc.monthlyRate,
      totalContractValue: calc.totalContractAmount,
      amountPaidTowardContract: calc.amountPaidSoFar,
      remainingBalance: calc.remainingBalance,
      requiresFullPayoff: calc.requiresFullPayoff,
      canCancelMaintenanceAnytime: calc.canCancelMaintenanceAnytime,
      summaryText: calc.summary,
    };
  }, [earlyPayoff, subscription]);
  const rewardsSummary = useMemo(
    () => computeRewardsSummary(referrals, coupons),
    [referrals, coupons]
  );
  const redemptionMode = useMemo(() => determineRedemptionMode(subscription), [subscription]);

  const activeAddons: AddonId[] = useMemo(
    () => subscription?.selectedAddons || [],
    [subscription?.selectedAddons]
  );

  const filteredDeliverables = useMemo(() => {
    if (categoryFilter === 'all') return deliverables;
    return deliverables.filter((item) => item.category === categoryFilter);
  }, [deliverables, categoryFilter]);

  const previewCalculatedCode = useMemo(
    () =>
      generateClientReferralCode(
        profileNameInput || user.displayName || 'Client',
        profilePhoneInput,
        user.uid
      ),
    [profileNameInput, profilePhoneInput, user.displayName, user.uid]
  );

  const referralShareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/#pricing?ref=${encodeURIComponent(referralCode)}`
      : `https://aubaindesign.com/#pricing?ref=${encodeURIComponent(referralCode)}`;

  const handleCopyText = async (text: string, type: 'code' | 'link') => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      }
      if (type === 'code') {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 2200);
        showToast(`Copied referral code ${text} to clipboard.`);
      } else {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2200);
        showToast('Copied your personal referral quote link.');
      }
    } catch {
      showToast(`Your referral code is ${referralCode}`);
    }
  };

  const handleSaveProfileCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileNameInput.trim()) {
      showToast('Enter your full name (first and last name) to generate your code.');
      return;
    }
    setSavingProfile(true);
    try {
      const updatedCode = await onUpdateProfileAndPhone({
        displayName: profileNameInput.trim(),
        phoneNumber: profilePhoneInput.trim(),
        businessName,
      });
      showToast(`Account updated! Your personal referral code is now ${updatedCode}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update your profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleRedeemClick = async (couponId: string) => {
    setRedeemingId(couponId);
    try {
      const note = redeemNotes[couponId] || '';
      const redeemed = await onRedeemCoupon(couponId, note);
      if (redeemed.redemptionMode === 'subscription_month_credit') {
        showToast(
          `Coupon ${redeemed.code} applied! Your next month of Website Maintenance is ${MAINTENANCE_REWARD_DISCOUNT_PERCENT}% OFF ($${MAINTENANCE_REWARD_DISCOUNTED_PRICE} instead of $${MAINTENANCE_MONTHLY_RATE}/mo, active through ${redeemed.validUntil}).`
        );
      } else {
        showToast(
          `One-time ${MAINTENANCE_REWARD_DISCOUNT_PERCENT}%-OFF Maintenance Pass activated (${redeemed.code}) — $${MAINTENANCE_REWARD_DISCOUNTED_PRICE} for 30 days through ${redeemed.validUntil} with no subscription required.`
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not redeem maintenance coupon.');
    } finally {
      setRedeemingId(null);
    }
  };

  const handleSendDirectMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgDraft.trim()) return;
    setSendingMsg(true);
    try {
      await onSendClientMessage(msgDraft.trim());
      setMsgDraft('');
      showToast('Message sent directly to the ADD Owner Portal.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleRefreshMessagesClick = async () => {
    setRefreshingMsgs(true);
    try {
      await onRefreshMessages();
      showToast('Synced latest messages with Aubain Design and Digital.');
    } finally {
      setRefreshingMsgs(false);
    }
  };

  const handleRefreshFilesClick = async () => {
    setRefreshingFiles(true);
    try {
      await onRefreshDeliverables();
      showToast('Checked for new files uploaded by the ADD team.');
    } finally {
      setRefreshingFiles(false);
    }
  };

  const handleRefreshRewardsClick = async () => {
    setRefreshingRewards(true);
    try {
      await onRefreshRewards();
      showToast('Synced your latest referral status and 50%-off maintenance coupons.');
    } finally {
      setRefreshingRewards(false);
    }
  };

  const navItems: {
    id: DashboardTab;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }[] = [
    { id: 'overview', label: 'Contract & Overview', icon: LayoutDashboard },
    { id: 'billing', label: 'Contract & Billing', icon: CreditCard },
    {
      id: 'addons',
      label: 'My Add-Ons',
      icon: PackagePlus,
      count: activeAddons.length > 0 ? activeAddons.length : undefined,
    },
    {
      id: 'deliverables',
      label: 'My Files & Products',
      icon: FolderDown,
      count: deliverables.length > 0 ? deliverables.length : undefined,
    },
    {
      id: 'messages',
      label: 'Messages with ADD',
      icon: MessageSquare,
      count: directMessages.length > 0 ? directMessages.length : undefined,
    },
    {
      id: 'rewards',
      label: 'Rewards & Referrals',
      icon: Gift,
      count: rewardsSummary.availableCoupons > 0 ? rewardsSummary.availableCoupons : undefined,
    },
  ];

  const activeNavLabel = navItems.find((n) => n.id === activeTab)?.label || 'Contract & Overview';

  return (
    <div
      data-testid="client-account-portal"
      className="min-h-screen bg-[#F4F7FB] text-[#070B14] flex overflow-x-hidden"
    >
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          aria-hidden="true"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
        />
      )}

      {/* Dark Obsidian Metallic Sidebar */}
      <aside
        aria-label="Client Account Navigation"
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-[#0D1117] text-[#F4FAFF] border-r border-[#8E9BAE]/30 flex flex-col justify-between transition-transform lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="h-20 px-4 border-b border-[#8E9BAE]/25 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onBackToSite}
              className="flex items-center gap-3 text-left min-w-0 cursor-pointer"
            >
              <img
                src="/assets/aistudio/add_gaming_logo_1797324133389_183ddefb.jpg"
                alt="Aubain Design and Digital 3D metallic shield logo"
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-lg object-cover border border-[#8E9BAE]/55 bg-[#0D1117] logo-drop-glow shrink-0"
              />
              <span className="min-w-0">
                <span className="font-display font-extrabold text-[15px] tracking-tight text-[#F4FAFF] block leading-tight truncate">
                  Aubain Design &amp; Digital
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#00E5FF] block mt-0.5">
                  Client Account
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close navigation menu"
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
                  data-testid={`dashboard-nav-${id}`}
                  onClick={() => {
                    onChangeTab(id);
                    setSidebarOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[#2563EB] text-white font-semibold shadow-sm'
                      : 'text-slate-300 hover:bg-[#0F172A] hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{label}</span>
                  </span>
                  {typeof count === 'number' && (
                    <span
                      className={`font-mono tabular-nums text-xs px-1.5 py-0.5 rounded ${
                        active ? 'bg-white/20 text-white' : 'bg-[#0F172A] text-[#38BDF8]'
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
          <div className="space-y-0.5">
            <p className="text-xs font-bold text-white truncate">{businessName}</p>
            <p className="text-[11px] text-slate-400 truncate">
              {user.displayName} · <span className="font-mono text-[#38BDF8]">{referralCode}</span>
            </p>
            <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
          </div>

          {user.isDemo && (
            <button
              type="button"
              onClick={onConnectGoogle}
              className="w-full py-2 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-semibold text-white transition-colors"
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
              <span>Site</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="py-2 px-3 rounded-lg bg-[#0F172A] hover:bg-red-950/60 border border-[#1E293B] text-xs font-medium text-slate-200 hover:text-red-300 inline-flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="h-16 px-4 sm:px-6 lg:px-8 border-b border-[#DCE4F0] bg-white sticky top-0 z-30 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg bg-[#F4F7FB] border border-[#DCE4F0] text-slate-700"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-400 hidden sm:inline">My Account</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <h1 className="font-display font-extrabold text-[#070B14] truncate">
                {activeNavLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F4F7FB] border border-[#DCE4F0] text-xs font-semibold text-slate-700">
              <Gift className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>Code:</span>
              <span className="font-mono font-bold text-[#070B14]">{referralCode}</span>
            </span>
            <button
              type="button"
              onClick={() => onChangeTab('addons')}
              className="px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-xs sm:text-sm whitespace-nowrap inline-flex items-center gap-1.5 transition-colors shadow-sm"
            >
              <PackagePlus className="w-4 h-4" />
              <span>Add-Ons &amp; Upgrades</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto space-y-6">
          {toast && (
            <div
              role="status"
              className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{toast}</span>
              </div>
              <button
                type="button"
                onClick={() => setToast(null)}
                aria-label="Dismiss notification"
                className="text-emerald-700 hover:text-emerald-950"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* TAB 1: CONTRACT, LIVE BUILD STATUS & OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Live 5-Stage Website Build Status Tracker */}
              <div
                data-testid="client-build-status-tracker"
                className="card-light rounded-2xl border-2 border-[#070B14] overflow-hidden shadow-sm"
              >
                <div className="px-6 py-4 bg-[#070B14] text-white flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Rocket className="w-5 h-5 text-[#38BDF8]" />
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#38BDF8]">
                        Live Website Build Status
                      </p>
                      <h2
                        data-testid="client-build-stage-label"
                        className="font-display font-extrabold text-lg text-white"
                      >
                        {resolvedBuildStatus.label}
                      </h2>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-bold border ${
                        resolvedBuildStatus.stage === 'published'
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                          : resolvedBuildStatus.isAccepted
                          ? 'bg-sky-500/20 text-sky-300 border-sky-400/40'
                          : 'bg-amber-500/20 text-amber-300 border-amber-400/40'
                      }`}
                    >
                      {resolvedBuildStatus.isAccepted
                        ? `Stage ${resolvedBuildStatus.stepIndex} of 5`
                        : 'Pending Build Acceptance'}
                    </span>
                    {onRefreshClientPortal && (
                      <button
                        type="button"
                        data-testid="refresh-build-status-btn"
                        disabled={refreshingStatus}
                        onClick={async () => {
                          setRefreshingStatus(true);
                          try {
                            await onRefreshClientPortal();
                            showToast('Synced latest live build status from Aubain Design & Digital.');
                          } finally {
                            setRefreshingStatus(false);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${refreshingStatus ? 'animate-spin' : ''}`} />
                        <span>Refresh</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="p-6 space-y-5 bg-white">
                  {!resolvedBuildStatus.isAccepted ? (
                    <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-3 text-amber-950">
                      <Clock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                      <div className="space-y-1 text-xs leading-relaxed">
                        <p className="font-extrabold text-sm">
                          Awaiting Owner Build Acceptance
                        </p>
                        <p>
                          Your signed contract, Autopay setup, and Client Portal login are complete.
                          As soon as Marley marks your build as <strong>Accepted</strong> in the
                          Owner Portal, your live queue position and all 5 build stages will unlock
                          below.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                      {BUILD_PIPELINE_STAGES.map((st, idx) => {
                        const stepNumber = idx + 1;
                        const isCompleted = resolvedBuildStatus.stepIndex > stepNumber;
                        const isCurrent = resolvedBuildStatus.stepIndex === stepNumber;
                        const stepLabel =
                          st.id === 'queued' && resolvedBuildStatus.queuePosition
                            ? `Queue #${resolvedBuildStatus.queuePosition}`
                            : st.shortLabel;
                        return (
                          <div
                            key={st.id}
                            className={`p-3 rounded-xl border text-xs transition-colors ${
                              isCurrent
                                ? 'bg-[#070B14] text-white border-[#070B14] shadow-sm'
                                : isCompleted
                                ? 'bg-emerald-50 text-emerald-950 border-emerald-200'
                                : 'bg-[#F4F7FB] text-slate-500 border-[#DCE4F0]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1 mb-1">
                              <span
                                className={`font-mono text-[10px] font-bold ${
                                  isCurrent
                                    ? 'text-[#38BDF8]'
                                    : isCompleted
                                    ? 'text-emerald-700'
                                    : 'text-slate-400'
                                }`}
                              >
                                STEP {stepNumber}
                              </span>
                              {isCompleted && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              )}
                              {isCurrent && <Sparkles className="w-3.5 h-3.5 text-[#38BDF8]" />}
                            </div>
                            <p className="font-extrabold leading-snug">{stepLabel}</p>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#DCE4F0] text-xs">
                    <p
                      data-testid="client-build-status-note"
                      className="text-slate-700 font-medium"
                    >
                      <strong className="text-[#070B14]">Latest Update:</strong>{' '}
                      {clientAccount?.buildStatusNote || resolvedBuildStatus.detail}
                    </p>
                    {clientAccount?.buildStatusUpdatedAt && (
                      <span className="font-mono text-[11px] text-slate-400">
                        Updated {clientAccount.buildStatusUpdatedAt}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Contract & Time Remaining Hero Card */}
              <div
                data-testid="contract-countdown-card"
                className="rounded-2xl bg-[#070B14] text-white border border-[#1E293B] overflow-hidden shadow-sm"
              >
                <div className="p-6 sm:p-7 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="space-y-1.5">
                      <p className="text-xs font-bold uppercase tracking-wider text-[#38BDF8] flex items-center gap-1.5">
                        <CalendarClock className="w-3.5 h-3.5" />
                        <span>
                          {subscription?.planId === 'outright_build'
                            ? 'Website Ownership & Maintenance Status'
                            : 'Active 12-Month Contract Term'}
                        </span>
                      </p>
                      <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-white">
                        {subscription ? subscription.planName : 'No Active ADD Plan Yet'}
                      </h2>
                      <p className="text-sm text-slate-300">
                        Account for <strong className="text-white">{businessName}</strong> ·{' '}
                        {contract.postContractSummary}
                      </p>
                    </div>

                    <div className="sm:text-right shrink-0">
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold ${
                          subscription?.status === 'active'
                            ? 'bg-emerald-500/15 border border-emerald-400/30 text-emerald-300'
                            : 'bg-amber-500/15 border border-amber-400/30 text-amber-300'
                        }`}
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>
                          {subscription?.status === 'active'
                            ? 'Contract Active'
                            : subscription?.status === 'canceled'
                            ? 'Canceled'
                            : 'Setup Pending'}
                        </span>
                      </span>
                      <p
                        data-testid="contract-remaining-summary"
                        className="font-display font-extrabold text-xl sm:text-2xl text-[#38BDF8] mt-2"
                      >
                        {contract.remainingSummary}
                      </p>
                    </div>
                  </div>

                  {contract.hasContract && (
                    <div className="space-y-2.5 pt-2 border-t border-white/10">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                        <span>
                          Started: <strong className="text-white font-mono">{contract.startDateLabel}</strong>
                        </span>
                        <span className="font-mono font-bold text-[#38BDF8]">
                          Month {contract.monthsElapsed} of {contract.totalMonths} ({contract.percentComplete}% complete)
                        </span>
                        <span>
                          Contract Ends:{' '}
                          <strong className="text-white font-mono">{contract.endDateLabel}</strong>
                        </span>
                      </div>
                      <div className="h-3 w-full rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#38BDF8] transition-all"
                          style={{ width: `${contract.percentComplete}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => onChangeTab('billing')}
                      className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-xs transition-colors"
                    >
                      Manage Contract &amp; Billing
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeTab('deliverables')}
                      className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-xs transition-colors"
                    >
                      Open My Files &amp; Products ({deliverables.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeTab('rewards')}
                      className="px-4 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-emerald-200 font-bold text-xs transition-colors"
                    >
                      Rewards Code: {referralCode}
                    </button>
                  </div>
                </div>
              </div>

              {/* 4 Account-Only KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="card-light rounded-xl p-5">
                  <p className="text-xs font-semibold text-slate-500">Time Left on Contract</p>
                  <p className="font-display font-extrabold text-xl text-[#070B14] mt-1.5">
                    {contract.hasContract
                      ? contract.isComplete
                        ? 'Complete'
                        : `${contract.monthsRemaining} mo (${contract.daysRemaining}d)`
                      : 'No Lock-In'}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {contract.hasContract
                      ? `Ends ${contract.endDateLabel}`
                      : 'Owned outright · cancel maint. anytime'}
                  </p>
                </div>

                <div className="card-light rounded-xl p-5">
                  <p className="text-xs font-semibold text-slate-500">Current Monthly Rate</p>
                  <p className="font-display font-extrabold text-2xl font-mono tabular-nums text-[#070B14] mt-1.5">
                    {subscription ? `${formatCurrency(subscription.monthlyAmount)}/mo` : '$0.00/mo'}
                  </p>
                  <p className="text-xs text-emerald-700 font-medium mt-1">
                    {subscription ? `Next bill: ${subscription.nextBillingDate}` : 'No active billing'}
                  </p>
                </div>

                <div className="card-light rounded-xl p-5">
                  <p className="text-xs font-semibold text-slate-500">Add-Ons &amp; Uploaded Files</p>
                  <p className="font-display font-extrabold text-2xl font-mono tabular-nums text-[#2563EB] mt-1.5">
                    {activeAddons.length} / {deliverables.length}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {activeAddons.length} active add-ons · {deliverables.length} files ready
                  </p>
                </div>

                <div className="card-light rounded-xl p-5">
                  <p className="text-xs font-semibold text-slate-500">50%-Off Maintenance Coupons</p>
                  <p className="font-display font-extrabold text-2xl font-mono tabular-nums text-emerald-700 mt-1.5">
                    {rewardsSummary.availableCoupons}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Personal code: <strong className="font-mono text-[#070B14]">{referralCode}</strong>
                  </p>
                </div>
              </div>

              {/* Lower Grid: Latest Owner-Uploaded Products + Active Add-Ons & Referral Card */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Latest Uploaded Files from ADD */}
                <div className="lg:col-span-7 card-light rounded-2xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-[#DCE4F0] flex items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display font-bold text-base text-[#070B14]">
                        Latest Files &amp; Products Uploaded for You
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Business cards, QR codes, logos, and bundles delivered by ADD
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onChangeTab('deliverables')}
                      className="text-xs font-bold text-[#2563EB] hover:text-[#1D4ED8] shrink-0"
                    >
                      View All ({deliverables.length})
                    </button>
                  </div>

                  {deliverables.length === 0 ? (
                    <div className="p-8 text-center space-y-2">
                      <FolderDown className="w-8 h-8 text-slate-300 mx-auto" />
                      <p className="text-sm font-semibold text-slate-700">
                        No uploaded products yet
                      </p>
                      <p className="text-xs text-slate-500 max-w-sm mx-auto">
                        As soon as Aubain Design and Digital finishes your business cards, QR codes,
                        or social bundle, they will appear right here for download.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-[#DCE4F0]">
                      {deliverables.slice(0, 4).map((item) => (
                        <div
                          key={item.id}
                          className="p-4 flex items-center justify-between gap-4 hover:bg-[#F4F7FB]"
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            {isPreviewableImageMime(item.mimeType, item.fileName) ? (
                              <button
                                type="button"
                                onClick={() => setPreviewItem(item)}
                                className="w-14 h-10 rounded-lg border border-[#DCE4F0] bg-[#070B14] overflow-hidden shrink-0 hover:ring-2 hover:ring-[#2563EB]"
                                aria-label={`Preview ${item.title}`}
                              >
                                <img
                                  src={item.fileUrl}
                                  alt={item.title}
                                  className="w-full h-full object-cover"
                                />
                              </button>
                            ) : (
                              <div className="w-14 h-10 rounded-lg border border-[#DCE4F0] bg-slate-100 flex items-center justify-center shrink-0">
                                <FileText className="w-5 h-5 text-slate-500" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-[#070B14] truncate">
                                {item.title}
                              </p>
                              <p className="text-xs text-slate-500 truncate mt-0.5">
                                {DELIVERABLE_CATEGORY_MAP[item.category]?.shortLabel || 'Product'} ·{' '}
                                {formatFileSize(item.fileSizeBytes)} · {item.createdAt}
                              </p>
                            </div>
                          </div>

                          <a
                            href={`${item.fileUrl}?download=1&name=${encodeURIComponent(item.fileName)}`}
                            download={item.fileName}
                            className="px-3 py-1.5 rounded-lg bg-[#070B14] hover:bg-[#0F172A] text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download</span>
                          </a>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Right Column: Active Add-Ons + Referral Code Quick Card */}
                <div className="lg:col-span-5 space-y-5">
                  <div className="card-light rounded-2xl p-5 space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display font-bold text-base text-[#070B14]">
                        Your Active Add-Ons
                      </h3>
                      <button
                        type="button"
                        onClick={() => onChangeTab('addons')}
                        className="text-xs font-bold text-[#2563EB] hover:text-[#1D4ED8]"
                      >
                        Browse All
                      </button>
                    </div>

                    {activeAddons.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        No add-ons purchased yet. Add business cards, QR kits, or a 3D logo anytime
                        at 25% OFF with code <span className="font-mono font-bold">{LAUNCH_PROMO_CODE}</span>.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {activeAddons.map((id) => {
                          const addon = PACKAGE_ADDONS_MAP[id];
                          if (!addon) return null;
                          return (
                            <div
                              key={id}
                              className="p-3 rounded-xl bg-[#F4F7FB] border border-[#DCE4F0] flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-[#070B14] truncate">
                                  {addon.name}
                                </p>
                                <p className="text-[11px] text-slate-500 truncate">
                                  {addon.deliverable}
                                </p>
                              </div>
                              <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold shrink-0">
                                Active
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="card-light rounded-2xl p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display font-bold text-base text-[#070B14] flex items-center gap-1.5">
                        <Gift className="w-4 h-4 text-[#2563EB]" />
                        <span>Referral Rewards Code</span>
                      </h3>
                      <button
                        type="button"
                        onClick={() => onChangeTab('rewards')}
                        className="text-xs font-bold text-[#2563EB] hover:text-[#1D4ED8]"
                      >
                        Redeem ({rewardsSummary.availableCoupons})
                      </button>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Share your personal code (First &amp; Last initials + last 4 digits of your
                      sign-up number). Earn{' '}
                      <strong>
                        {MAINTENANCE_REWARD_DISCOUNT_PERCENT}% OFF a Month of Maintenance ($
                        {MAINTENANCE_REWARD_DISCOUNTED_PRICE} vs ${MAINTENANCE_MONTHLY_RATE}/mo)
                      </strong>{' '}
                      for every accepted referral build.
                    </p>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#070B14] text-[#38BDF8] font-mono font-extrabold text-base tracking-wider text-center">
                        {referralCode}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyText(referralCode, 'code')}
                        className="px-3.5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
                      >
                        {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                        <span>{copiedCode ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: CONTRACT & BILLING */}
          {activeTab === 'billing' && (
            <div className="space-y-6">
              {/* Active Contract & Payment Method Card */}
              <div className="card-featured-light rounded-2xl overflow-hidden">
                <div className="px-6 py-3 bg-[#070B14] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold uppercase tracking-wider text-[#38BDF8]">
                    Contract Term &amp; Plan Billing
                  </span>
                  <span className="font-mono text-amber-300 font-semibold">
                    First {FOUNDING_CLIENT_LIMIT} Founding Clients Pricing ({LAUNCH_PROMO_CODE})
                  </span>
                </div>

                {subscription ? (
                  <div className="p-6 space-y-5">
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
                      <div className="space-y-1.5">
                        <h2 className="font-display font-extrabold text-2xl text-[#070B14]">
                          {subscription.planName}
                        </h2>
                        <p className="text-sm text-slate-600">
                          Status:{' '}
                          <span
                            className={`font-bold ${
                              subscription.status === 'active'
                                ? 'text-emerald-700'
                                : 'text-red-600'
                            }`}
                          >
                            {subscription.status === 'active' ? 'Active' : 'Canceled'}
                          </span>{' '}
                          · Next billing:{' '}
                          <span className="font-mono font-semibold text-[#070B14]">
                            {subscription.nextBillingDate}
                          </span>
                        </p>
                        <p className="text-xs text-slate-500">
                          Card on file:{' '}
                          <span className="font-mono text-[#070B14] font-semibold">
                            {subscription.cardBrand} •••• {subscription.cardLast4}
                          </span>{' '}
                          · Billing email: {subscription.billingEmail}
                        </p>
                      </div>

                      <div className="flex flex-col sm:items-end gap-3 shrink-0">
                        <div className="sm:text-right">
                          <span className="font-display font-extrabold text-3xl font-mono tabular-nums text-[#070B14]">
                            {formatCurrency(subscription.monthlyAmount)}
                          </span>
                          <span className="text-sm text-slate-500">/mo</span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {resolvedEarlyPayoff.requiresFullPayoff && subscription.status === 'active' ? (
                            <button
                              type="button"
                              data-testid="early-cancel-contract-btn"
                              onClick={() => setShowEarlyPayoffPanel((prev) => !prev)}
                              className="px-4 py-2 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 font-bold text-xs transition-colors cursor-pointer"
                            >
                              {showEarlyPayoffPanel
                                ? 'Close Early Cancellation'
                                : 'Early Contract Cancellation (Full Balance Due)'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={async () => {
                                const next =
                                  subscription.status === 'active' ? 'canceled' : 'active';
                                await onToggleSubscriptionStatus(next);
                                showToast(
                                  next === 'canceled'
                                    ? 'Subscription canceled. No future recurring charges will run.'
                                    : 'Subscription reactivated.'
                                );
                              }}
                              className="px-4 py-2 rounded-xl bg-[#F4F7FB] hover:bg-slate-200 border border-[#DCE4F0] text-slate-700 font-bold text-xs transition-colors cursor-pointer"
                            >
                              {subscription.status === 'active' ? 'Cancel Plan' : 'Resume Plan'}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Autopay, Domain Allowance ($50/yr) & API Billing Mandate */}
                    <div
                      data-testid="autopay-domain-mandate-card"
                      className="p-4 rounded-xl bg-blue-50/60 border border-blue-200 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs"
                    >
                      <div className="flex items-start gap-2">
                        <CreditCard className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                        <div>
                          <p className="font-extrabold text-[#070B14]">Required Square Autopay Active</p>
                          <p className="text-slate-600 mt-0.5">
                            {subscription.cardBrand} •••• {subscription.cardLast4} · Only the initial
                            $150 setup fee (and Priority Express, if selected) is non-refundable.
                          </p>
                        </div>
                      </div>
                      <div className="flex items-start gap-2">
                        <Globe className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-extrabold text-[#070B14]">
                            URL Included (Up to ${subscription.domainAllowanceAnnual || INCLUDED_DOMAIN_MAX_ANNUAL}/yr)
                          </p>
                          <p className="text-slate-600 mt-0.5">
                            Initial domain registration covered up to ${INCLUDED_DOMAIN_MAX_ANNUAL}/yr.
                          </p>
                        </div>
                      </div>
                      <div className="flex items-start gap-2">
                        <Lock className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-extrabold text-[#070B14]">Renewals &amp; API Billing</p>
                          <p className="text-slate-600 mt-0.5">
                            Authorized to bill this same Autopay card for domain renewals &amp; API setup.
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Binding 12-Month Early Cancellation Full-Balance Payoff Panel */}
                    {showEarlyPayoffPanel && resolvedEarlyPayoff.requiresFullPayoff && (
                      <div
                        data-testid="early-payoff-panel"
                        className="p-5 rounded-2xl bg-red-50 border-2 border-red-300 space-y-4"
                      >
                        <div className="flex items-start gap-3">
                          <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
                          <div className="space-y-1">
                            <h3 className="font-display font-extrabold text-base text-red-950">
                              12-Month Contract Early Cancellation — Full Remaining Balance Required
                            </h3>
                            <p className="text-xs text-red-900 leading-relaxed">
                              Per your signed 12-Month Contract, canceling early requires paying the
                              entire remaining contract balance in full. Website maintenance ($
                              {MAINTENANCE_MONTHLY_RATE}/mo) can only be canceled freely once the
                              12-month contract completes or is paid in full.
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                          <div className="p-3 rounded-xl bg-white border border-red-200">
                            <p className="text-slate-500">12-Mo Contract Total</p>
                            <p className="font-mono font-extrabold text-[#070B14] mt-0.5">
                              {formatCurrency(resolvedEarlyPayoff.totalContractValue)}
                            </p>
                          </div>
                          <div className="p-3 rounded-xl bg-white border border-red-200">
                            <p className="text-slate-500">Paid So Far</p>
                            <p className="font-mono font-extrabold text-emerald-700 mt-0.5">
                              {formatCurrency(resolvedEarlyPayoff.amountPaidTowardContract)}
                            </p>
                          </div>
                          <div className="p-3 rounded-xl bg-white border border-red-200">
                            <p className="text-slate-500">Remaining Months</p>
                            <p className="font-mono font-extrabold text-[#070B14] mt-0.5">
                              {resolvedEarlyPayoff.remainingMonths} of {resolvedEarlyPayoff.totalMonths}
                            </p>
                          </div>
                          <div className="p-3 rounded-xl bg-red-100 border border-red-300">
                            <p className="text-red-900 font-bold">Payoff Due in Full</p>
                            <p
                              data-testid="early-payoff-amount"
                              className="font-mono font-extrabold text-lg text-red-950 mt-0.5"
                            >
                              {formatCurrency(resolvedEarlyPayoff.remainingBalance)}
                            </p>
                          </div>
                        </div>

                        <label className="flex items-start gap-2.5 p-3 rounded-xl bg-white border border-red-200 cursor-pointer text-xs text-red-950">
                          <input
                            type="checkbox"
                            data-testid="early-payoff-confirm-checkbox"
                            checked={confirmEarlyPayoff}
                            onChange={(e) => setConfirmEarlyPayoff(e.target.checked)}
                            className="mt-0.5 w-4 h-4 rounded border-red-300 text-red-600 focus:ring-red-600"
                          />
                          <span>
                            I authorize Aubain Design &amp; Digital to charge the full remaining
                            12-month contract balance of{' '}
                            <strong>{formatCurrency(resolvedEarlyPayoff.remainingBalance)}</strong>{' '}
                            to my Autopay card ({subscription.cardBrand} ••••{' '}
                            {subscription.cardLast4}) to settle and close my contract early.
                          </span>
                        </label>

                        <div className="flex flex-wrap justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setShowEarlyPayoffPanel(false);
                              setConfirmEarlyPayoff(false);
                            }}
                            className="px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer"
                          >
                            Keep Active Contract
                          </button>
                          <button
                            type="button"
                            data-testid="confirm-early-payoff-btn"
                            disabled={!confirmEarlyPayoff || processingEarlyCancel}
                            onClick={async () => {
                              if (!onEarlyCancelContract) return;
                              setProcessingEarlyCancel(true);
                              try {
                                await onEarlyCancelContract(true);
                                setShowEarlyPayoffPanel(false);
                                setConfirmEarlyPayoff(false);
                                showToast(
                                  `12-month contract settled in full (${formatCurrency(
                                    resolvedEarlyPayoff.remainingBalance
                                  )} billed to Autopay card).`
                                );
                              } catch (err) {
                                showToast(
                                  err instanceof Error
                                    ? err.message
                                    : 'Unable to process early contract payoff.'
                                );
                              } finally {
                                setProcessingEarlyCancel(false);
                              }
                            }}
                            className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
                          >
                            {processingEarlyCancel
                              ? 'Processing Payoff...'
                              : `Pay ${formatCurrency(
                                  resolvedEarlyPayoff.remainingBalance
                                )} in Full & Cancel Contract`}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Contract Duration & Countdown Box */}
                    <div className="p-4 rounded-xl bg-[#F4F7FB] border border-[#DCE4F0] space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-[#2563EB] flex items-center gap-1.5">
                          <CalendarClock className="w-4 h-4" />
                          <span>
                            {contract.hasContract
                              ? `${contract.totalMonths}-Month Contract Countdown`
                              : 'Ownership Status'}
                          </span>
                        </span>
                        <span className="text-sm font-extrabold text-[#070B14]">
                          {contract.remainingSummary}
                        </span>
                      </div>

                      {contract.hasContract && (
                        <>
                          <div className="h-2.5 w-full rounded-full bg-slate-200 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#2563EB]"
                              style={{ width: `${contract.percentComplete}%` }}
                            />
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1">
                            <div>
                              <span className="text-slate-500 block">Contract Start Date</span>
                              <span className="font-mono font-bold text-[#070B14]">
                                {contract.startDateLabel}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-500 block">Contract End Date</span>
                              <span className="font-mono font-bold text-[#070B14]">
                                {contract.endDateLabel}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-500 block">Post-Contract Rate</span>
                              <span className="font-mono font-bold text-emerald-700">
                                ${POST_CONTRACT_MAINTENANCE_RATE}/mo Maintenance (Cancel Anytime After Mo 12)
                              </span>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="p-8 text-center space-y-4">
                    <p className="text-sm text-slate-600">
                      No active Aubain Design and Digital subscription found on this account yet.
                    </p>
                    <button
                      type="button"
                      onClick={() => onOpenGateway('growth_plan')}
                      className="px-6 py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-sm"
                    >
                      Activate Website Subscription
                    </button>
                  </div>
                )}
              </div>

              {/* Digital 12-Month Service Contract E-Signature Status */}
              {clientContracts.length > 0 && (
                <div className="card-light rounded-2xl p-6 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-[#2563EB] flex items-center gap-1.5">
                        <FileSignature className="w-3.5 h-3.5" />
                        <span>Digital 12-Month Service Contract</span>
                      </p>
                      <h3 className="font-display font-bold text-lg text-[#070B14] mt-0.5">
                        Your Executed &amp; Pending Agreements
                      </h3>
                    </div>
                  </div>
                  <div className="space-y-3">
                    {clientContracts.map((dc) => (
                      <div
                        key={dc.id}
                        className="p-4 rounded-xl bg-[#F4F7FB] border border-[#DCE4F0] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display font-bold text-sm text-[#070B14]">
                              {dc.planName} ({dc.contractMonths} Months)
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                dc.status === 'signed'
                                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                  : 'bg-amber-100 text-amber-800 border border-amber-200'
                              }`}
                            >
                              {dc.status === 'signed' ? 'Digitally Signed' : 'Awaiting Signature'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600">
                            ${dc.monthlyAmount}/mo for {dc.contractMonths} months → then $
                            {dc.maintenanceMonthlyRate}/mo maintenance until canceled.
                          </p>
                          {dc.status === 'signed' && (
                            <p className="text-[11px] font-mono text-emerald-700">
                              Signed by {dc.signerName} on {dc.signedAt} · Ref {dc.contractHash}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenProposal(dc.token)}
                          className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-xs inline-flex items-center gap-1.5 shrink-0"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>
                            {dc.status === 'signed' ? 'View Signed Contract' : 'Review & E-Sign'}
                          </span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Website Maintenance Subscription Card (Flat $50/mo Cancel Anytime on Both Plans) */}
              {subscription && (
                <div className="card-light rounded-2xl p-6 space-y-4">
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                    <div className="space-y-1.5">
                      <p className="text-xs font-bold uppercase tracking-wider text-[#2563EB] flex items-center gap-1.5">
                        <Wrench className="w-3.5 h-3.5" />
                        <span>Website Maintenance · Flat ${MAINTENANCE_MONTHLY_RATE}/mo · Cancel Anytime</span>
                      </p>
                      <h3 className="font-display font-bold text-lg text-[#070B14]">
                        {subscription.planId === 'outright_build'
                          ? `Optional $${MAINTENANCE_MONTHLY_RATE}/mo Website Maintenance`
                          : `Included During 12-Mo Contract → $${POST_CONTRACT_MAINTENANCE_RATE}/mo After`}
                      </h3>
                      <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
                        {subscription.planId === 'outright_build'
                          ? `Your Outright Build includes Month 1 FREE for bug fixes & adjustments. Keep the optional flat $${MAINTENANCE_MONTHLY_RATE}/month maintenance subscription active for ongoing updates, hosting & priority support—or cancel anytime with zero lock-in.`
                          : `Website maintenance (flat $${MAINTENANCE_MONTHLY_RATE}/mo across the board) is fully included at no extra cost during your 12-month contract. Once your 12-month term completes on ${contract.endDateLabel}, maintenance automatically continues at $${POST_CONTRACT_MAINTENANCE_RATE}/month until canceled.`}
                      </p>
                    </div>

                    <div className="flex flex-col sm:items-end gap-2.5 shrink-0">
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold ${
                          subscription.maintenanceStatus === 'canceled'
                            ? 'bg-slate-100 text-slate-600'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        {subscription.maintenanceStatus === 'canceled'
                          ? 'Maintenance Canceled'
                          : subscription.planId === 'growth_plan'
                          ? 'Included in 12-Mo Term'
                          : 'Active (Month 1 Free)'}
                      </span>
                      {!resolvedEarlyPayoff.canCancelMaintenanceAnytime &&
                      subscription.maintenanceStatus !== 'canceled' ? (
                        <div className="sm:text-right space-y-1">
                          <button
                            type="button"
                            disabled
                            data-testid="maintenance-cancel-locked"
                            className="px-4 py-2 rounded-xl bg-slate-100 border border-slate-200 text-slate-400 font-bold text-xs inline-flex items-center gap-1.5 cursor-not-allowed"
                          >
                            <Lock className="w-3.5 h-3.5" />
                            <span>Locked During 12-Mo Contract</span>
                          </button>
                          <p className="text-[11px] text-slate-500 max-w-xs">
                            Cancelable anytime once your 12-month contract finishes on{' '}
                            {contract.endDateLabel}.
                          </p>
                        </div>
                      ) : (
                        <button
                          type="button"
                          data-testid="toggle-maintenance-btn"
                          onClick={async () => {
                            const enabling = subscription.maintenanceStatus === 'canceled';
                            try {
                              await onToggleMaintenance(enabling);
                              showToast(
                                enabling
                                  ? subscription.planId === 'outright_build'
                                    ? `Website maintenance enabled ($${MAINTENANCE_MONTHLY_RATE}/mo after free Month 1).`
                                    : `Post-contract $${POST_CONTRACT_MAINTENANCE_RATE}/mo maintenance renewal enabled.`
                                  : 'Website maintenance subscription canceled.'
                              );
                            } catch (err) {
                              showToast(
                                err instanceof Error
                                  ? err.message
                                  : 'Unable to update Website Maintenance.'
                              );
                            }
                          }}
                          className={`px-4 py-2 rounded-xl font-bold text-xs transition-colors cursor-pointer ${
                            subscription.maintenanceStatus === 'canceled'
                              ? 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
                              : 'bg-[#F4F7FB] hover:bg-red-50 border border-[#DCE4F0] hover:border-red-200 text-slate-700 hover:text-red-700'
                          }`}
                        >
                          {subscription.maintenanceStatus === 'canceled'
                            ? subscription.planId === 'outright_build'
                              ? `Enable Maintenance ($${MAINTENANCE_MONTHLY_RATE}/mo)`
                              : `Enable Post-Contract ($${POST_CONTRACT_MAINTENANCE_RATE}/mo)`
                            : 'Cancel Maintenance Subscription'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Payment History & Receipts */}
              <div className="card-light rounded-2xl overflow-hidden">
                <div className="px-6 py-4 border-b border-[#DCE4F0] flex items-center justify-between">
                  <h3 className="font-display font-bold text-base text-[#070B14]">
                    Payment History &amp; Receipts
                  </h3>
                  <span className="text-xs font-mono text-slate-500">
                    {invoices.length} {invoices.length === 1 ? 'receipt' : 'receipts'}
                  </span>
                </div>
                {invoices.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    No billing invoices recorded yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#DCE4F0] text-xs text-slate-500 bg-[#F4F7FB]">
                          <th className="py-3 px-4 font-semibold">Date</th>
                          <th className="py-3 px-4 font-semibold">Description</th>
                          <th className="py-3 px-4 font-semibold">Card</th>
                          <th className="py-3 px-4 font-semibold">Status</th>
                          <th className="py-3 px-4 font-semibold text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#DCE4F0] text-sm">
                        {invoices.map((inv) => (
                          <tr key={inv.id} className="hover:bg-[#F4F7FB]">
                            <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap">
                              {inv.createdAt}
                            </td>
                            <td className="py-3.5 px-4">
                              <p className="font-bold text-[#070B14]">{inv.planName}</p>
                              <p className="text-xs text-slate-500">{inv.description}</p>
                            </td>
                            <td className="py-3.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                              •••• {inv.cardLast4}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <span className="text-xs font-bold text-emerald-700 capitalize">
                                {inv.status}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 font-mono tabular-nums font-bold text-right text-[#070B14] whitespace-nowrap">
                              {formatCurrency(inv.amount)}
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

          {/* TAB 3: MY ADD-ONS */}
          {activeTab === 'addons' && (
            <div className="space-y-6" data-testid="client-addons-tab">
              {/* Active / Purchased Add-Ons */}
              <div className="card-light rounded-2xl overflow-hidden">
                <div className="px-6 py-4 border-b border-[#DCE4F0] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display font-bold text-lg text-[#070B14]">
                      Your Active Add-Ons ({activeAddons.length})
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Products and brand kits included on your ADD account. Completed files appear in{' '}
                      <strong>My Files &amp; Products</strong>.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onChangeTab('deliverables')}
                    className="px-3.5 py-2 rounded-xl bg-[#070B14] hover:bg-[#0F172A] text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
                  >
                    <FolderDown className="w-3.5 h-3.5" />
                    <span>Open Delivered Files ({deliverables.length})</span>
                  </button>
                </div>

                {activeAddons.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    You haven&apos;t added any Day-One Add-Ons yet. Pick any product below to add it
                    to your account!
                  </div>
                ) : (
                  <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
                    {activeAddons.map((id) => {
                      const addon = PACKAGE_ADDONS_MAP[id];
                      if (!addon) return null;
                      return (
                        <div
                          key={id}
                          className="p-4 rounded-xl bg-emerald-50/50 border border-emerald-200 flex flex-col justify-between gap-3"
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                                {addon.category}
                              </span>
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Purchased</span>
                              </span>
                            </div>
                            <h3 className="font-display font-bold text-sm text-[#070B14]">
                              {addon.name}
                            </h3>
                            <p className="text-xs text-slate-600 leading-relaxed">
                              {addon.description}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onChangeTab('deliverables')}
                            className="w-full py-2 px-3 rounded-lg bg-white hover:bg-emerald-100/60 border border-emerald-200 text-emerald-900 font-bold text-xs transition-colors"
                          >
                            View Uploaded Files →
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Available Add-Ons Marketplace (LAUNCH10 25% OFF) */}
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#2563EB] flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5" />
                      <span>
                        {LAUNCH_DISCOUNT_PERCENT}% OFF Founding Sale · Code {LAUNCH_PROMO_CODE}
                      </span>
                    </p>
                    <h2 className="font-display font-extrabold text-xl text-[#070B14] mt-0.5">
                      Available Add-Ons You Can Order Anytime
                    </h2>
                  </div>
                  <p className="text-xs text-slate-500">
                    All deliverables are uploaded straight to your My Files &amp; Products vault.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {PACKAGE_ADDONS.map((addon) => {
                    const alreadyOwned = activeAddons.includes(addon.id);
                    return (
                      <div
                        key={addon.id}
                        className="card-light rounded-2xl p-5 flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-[#2563EB]">
                              {addon.category}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-900 font-mono text-[10px] font-bold">
                              25% OFF
                            </span>
                          </div>
                          <h3 className="font-display font-bold text-base text-[#070B14]">
                            {addon.name}
                          </h3>
                          <p className="text-xs text-slate-600 leading-relaxed">
                            {addon.description}
                          </p>
                          <p className="text-[11px] font-mono text-slate-500 pt-1">
                            Deliverable: <strong className="text-[#070B14]">{addon.deliverable}</strong>
                          </p>
                        </div>

                        <div className="pt-3 border-t border-[#DCE4F0] flex items-center justify-between gap-3">
                          <div>
                            <span className="text-xs font-mono line-through text-slate-400 block">
                              ${addon.fullPrice}
                            </span>
                            <span className="font-display font-extrabold text-xl font-mono text-[#070B14]">
                              ${addon.price}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const nextAddons = alreadyOwned
                                ? activeAddons
                                : [...activeAddons, addon.id];
                              onOpenGateway(subscription?.planId || 'growth_plan', nextAddons);
                            }}
                            className={`px-4 py-2 rounded-xl font-bold text-xs transition-colors ${
                              alreadyOwned
                                ? 'bg-[#F4F7FB] hover:bg-slate-200 border border-[#DCE4F0] text-[#070B14]'
                                : 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-sm'
                            }`}
                          >
                            {alreadyOwned ? 'Order Extra Copy' : 'Add to Account'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: MY FILES & PRODUCTS (OWNER-UPLOADED DELIVERABLES VAULT) */}
          {activeTab === 'deliverables' && (
            <div className="space-y-6" data-testid="client-deliverables-tab">
              <div className="card-light rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#2563EB] flex items-center gap-1.5">
                    <FolderDown className="w-3.5 h-3.5" />
                    <span>Private Client Deliverables Vault</span>
                  </p>
                  <h2 className="font-display font-extrabold text-xl text-[#070B14]">
                    Files &amp; Products Uploaded for {businessName}
                  </h2>
                  <p className="text-xs text-slate-600 max-w-2xl">
                    Every add-on and brand asset created for your business—business card designs, QR
                    codes, social media bundles, 3D logos, and print flyers—is uploaded directly by
                    the ADD team for instant preview and download.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRefreshFilesClick}
                  disabled={refreshingFiles}
                  className="px-4 py-2.5 rounded-xl bg-[#070B14] hover:bg-[#0F172A] text-white font-bold text-xs inline-flex items-center gap-2 shrink-0 disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshingFiles ? 'animate-spin' : ''}`} />
                  <span>{refreshingFiles ? 'Checking...' : 'Check for New Files'}</span>
                </button>
              </div>

              {/* Category Filter Strip */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCategoryFilter('all')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                    categoryFilter === 'all'
                      ? 'bg-[#070B14] text-white'
                      : 'bg-white border border-[#DCE4F0] text-slate-600 hover:text-[#070B14]'
                  }`}
                >
                  All Files ({deliverables.length})
                </button>
                {DELIVERABLE_CATEGORIES.map((cat) => {
                  const count = deliverables.filter((d) => d.category === cat.id).length;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryFilter(cat.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                        categoryFilter === cat.id
                          ? 'bg-[#2563EB] text-white'
                          : 'bg-white border border-[#DCE4F0] text-slate-600 hover:text-[#070B14]'
                      }`}
                    >
                      {cat.shortLabel}
                      {count > 0 ? ` (${count})` : ''}
                    </button>
                  );
                })}
              </div>

              {/* Deliverables Grid */}
              {filteredDeliverables.length === 0 ? (
                <div className="card-light rounded-2xl p-10 text-center space-y-3">
                  <FolderDown className="w-10 h-10 text-slate-300 mx-auto" />
                  <h3 className="font-display font-bold text-base text-[#070B14]">
                    {categoryFilter === 'all'
                      ? 'No products uploaded yet'
                      : `No ${DELIVERABLE_CATEGORY_MAP[categoryFilter].label} uploaded yet`}
                  </h3>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Need business cards, a QR code pack, or a social media launch bundle? Order any
                    add-on and our team will upload the finished files directly to your vault.
                  </p>
                  <button
                    type="button"
                    onClick={() => onChangeTab('addons')}
                    className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-xs"
                  >
                    Browse Available Add-Ons
                  </button>
                </div>
              ) : (
                <div
                  data-testid="client-deliverables-list"
                  className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5"
                >
                  {filteredDeliverables.map((item) => {
                    const isImg = isPreviewableImageMime(item.mimeType, item.fileName);
                    const catMeta = DELIVERABLE_CATEGORY_MAP[item.category];
                    return (
                      <div
                        key={item.id}
                        data-testid={`client-deliverable-${item.id}`}
                        className="card-light rounded-2xl overflow-hidden flex flex-col justify-between"
                      >
                        <div>
                          {/* Preview Header */}
                          <div className="relative h-44 bg-[#070B14] border-b border-[#DCE4F0] flex items-center justify-center overflow-hidden">
                            {isImg ? (
                              <img
                                src={item.fileUrl}
                                alt={item.title}
                                className="w-full h-full object-contain p-3"
                              />
                            ) : (
                              <div className="text-center space-y-2 p-4">
                                {item.fileName.toLowerCase().endsWith('.zip') ? (
                                  <FileArchive className="w-10 h-10 text-[#38BDF8] mx-auto" />
                                ) : (
                                  <FileText className="w-10 h-10 text-[#38BDF8] mx-auto" />
                                )}
                                <p className="font-mono text-xs text-slate-300 truncate max-w-[220px]">
                                  {item.fileName}
                                </p>
                              </div>
                            )}
                            <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-[#070B14]/85 border border-white/15 text-[10px] font-bold uppercase tracking-wider text-[#38BDF8]">
                              {catMeta?.shortLabel || 'Product'}
                            </span>
                            {isImg && (
                              <button
                                type="button"
                                onClick={() => setPreviewItem(item)}
                                aria-label={`Enlarge ${item.title}`}
                                className="absolute top-3 right-3 p-2 rounded-lg bg-[#070B14]/85 hover:bg-[#2563EB] border border-white/15 text-white transition-colors"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>

                          {/* Metadata Body */}
                          <div className="p-4 space-y-2">
                            <h3 className="font-display font-bold text-sm text-[#070B14] leading-snug">
                              {item.title}
                            </h3>
                            <p className="text-[11px] font-mono text-slate-500 truncate">
                              {item.fileName} · {formatFileSize(item.fileSizeBytes)}
                            </p>
                            {item.notes && (
                              <p className="text-xs text-slate-600 leading-relaxed">{item.notes}</p>
                            )}
                          </div>
                        </div>

                        <div className="px-4 py-3 bg-[#F4F7FB] border-t border-[#DCE4F0] flex items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-500">
                            Uploaded {item.createdAt}
                          </span>
                          <a
                            href={`${item.fileUrl}?download=1&name=${encodeURIComponent(item.fileName)}`}
                            download={item.fileName}
                            className="px-3.5 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download</span>
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: DIRECT MESSAGES WITH ADD */}
          {activeTab === 'messages' && (
            <div className="space-y-6" data-testid="client-messages-tab">
              <div className="card-light rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#2563EB] flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Direct Communication Line with ADD</span>
                  </p>
                  <h2 className="font-display font-extrabold text-xl text-[#070B14]">
                    Message Aubain Design &amp; Digital Directly
                  </h2>
                  <p className="text-xs text-slate-600 max-w-2xl">
                    Send build notes, photo requests, domain updates, or approval confirmations
                    directly to Marley in the ADD Owner Portal. You&apos;ll also see notifications
                    whenever new files or site content are uploaded for {businessName}.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRefreshMessagesClick}
                  disabled={refreshingMsgs}
                  className="px-4 py-2.5 rounded-xl bg-[#070B14] hover:bg-[#0F172A] text-white font-bold text-xs inline-flex items-center gap-2 shrink-0 disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshingMsgs ? 'animate-spin' : ''}`} />
                  <span>{refreshingMsgs ? 'Syncing...' : 'Refresh Thread'}</span>
                </button>
              </div>

              <div className="card-light rounded-2xl overflow-hidden flex flex-col">
                <div
                  data-testid="client-direct-messages-list"
                  className="p-5 space-y-3 min-h-[260px] max-h-[440px] overflow-y-auto bg-[#F8FAFC]"
                >
                  {directMessages.length === 0 ? (
                    <div className="py-12 text-center space-y-2">
                      <MessageSquare className="w-9 h-9 text-slate-300 mx-auto" />
                      <p className="text-sm font-bold text-slate-700">No messages yet</p>
                      <p className="text-xs text-slate-500 max-w-sm mx-auto">
                        Say hello below to request content updates, approve your website build, or
                        coordinate your brand add-ons.
                      </p>
                    </div>
                  ) : (
                    directMessages.map((msg) => {
                      const isClient = msg.senderRole === 'client';
                      const isSystem = msg.senderRole === 'system';
                      return (
                        <div
                          key={msg.id}
                          className={`p-3.5 rounded-xl border text-xs space-y-1.5 max-w-[88%] ${
                            isClient
                              ? 'ml-auto bg-[#2563EB] text-white border-[#1D4ED8]'
                              : isSystem
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                              : 'bg-white border-[#DCE4F0] text-[#070B14]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <span
                              className={`font-bold ${
                                isClient
                                  ? 'text-blue-100'
                                  : isSystem
                                  ? 'text-emerald-800'
                                  : 'text-[#2563EB]'
                              }`}
                            >
                              {isClient
                                ? `${msg.senderName} (You)`
                                : isSystem
                                ? 'ADD Portal Notification'
                                : `${msg.senderName} · Aubain Design & Digital`}
                            </span>
                            <span
                              className={`font-mono text-[10px] ${
                                isClient ? 'text-blue-100' : 'text-slate-400'
                              }`}
                            >
                              {msg.createdAt}
                            </span>
                          </div>
                          <p className="leading-relaxed whitespace-pre-wrap">{msg.body}</p>
                        </div>
                      );
                    })
                  )}
                </div>

                <form
                  onSubmit={handleSendDirectMessage}
                  className="p-4 bg-white border-t border-[#DCE4F0] flex flex-col sm:flex-row gap-2.5"
                >
                  <input
                    type="text"
                    aria-label="Message to Aubain Design and Digital"
                    data-testid="client-direct-msg-input"
                    value={msgDraft}
                    onChange={(e) => setMsgDraft(e.target.value)}
                    placeholder="Write a message to Marley / ADD (e.g., please update our spring hours or approve build)..."
                    className="flex-1 px-4 py-2.5 rounded-xl bg-[#F4F7FB] border border-slate-300 text-sm text-[#070B14] focus:bg-white focus:outline-none focus:border-[#2563EB]"
                  />
                  <button
                    type="submit"
                    disabled={sendingMsg || !msgDraft.trim()}
                    data-testid="client-direct-msg-send"
                    className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{sendingMsg ? 'Sending...' : 'Send to ADD'}</span>
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* TAB 6: REWARDS & REFERRALS (50% OFF A MONTH OF $50/MO MAINTENANCE = $25) */}
          {activeTab === 'rewards' && (
            <div className="space-y-6" data-testid="client-rewards-tab">
              {/* Hero Referral Code + Sign-Up Phone Generator */}
              <div className="card-featured-light rounded-2xl overflow-hidden">
                <div className="px-6 py-3 bg-[#070B14] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold uppercase tracking-wider text-[#38BDF8] flex items-center gap-1.5">
                    <Gift className="w-3.5 h-3.5" />
                    <span>ADD Client Referral Rewards Program</span>
                  </span>
                  <span className="font-mono text-emerald-400 font-semibold">
                    {MAINTENANCE_REWARD_DISCOUNT_PERCENT}% OFF Maintenance ($
                    {MAINTENANCE_REWARD_DISCOUNTED_PRICE} vs ${MAINTENANCE_MONTHLY_RATE}/mo) Per
                    Accepted Referral
                  </span>
                </div>

                <div className="p-6 space-y-5">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    <div className="lg:col-span-7 space-y-3">
                      <h2 className="font-display font-extrabold text-2xl text-[#070B14]">
                        Refer a Business, Get {MAINTENANCE_REWARD_DISCOUNT_PERCENT}% Off a Month of
                        Maintenance
                      </h2>
                      <p className="text-sm text-slate-600 leading-relaxed">
                        Send new customers to Aubain Design and Digital with your personal referral
                        code. Your code is built from your{' '}
                        <strong>
                          First &amp; Last Initials + the last 4 digits of your sign-up phone number
                        </strong>{' '}
                        (for example,{' '}
                        <span className="font-mono font-bold text-[#070B14]">MA1900</span>). Once
                        your referred customer submits a quote with your code, signs up, and has
                        their website build accepted, a{' '}
                        <strong>
                          {MAINTENANCE_REWARD_DISCOUNT_PERCENT}%-OFF Maintenance Coupon ($
                          {MAINTENANCE_REWARD_DISCOUNTED_PRICE} instead of $
                          {MAINTENANCE_MONTHLY_RATE}/mo)
                        </strong>{' '}
                        is unlocked right here.
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 text-xs">
                        <div className="p-3 rounded-xl bg-[#F4F7FB] border border-[#DCE4F0]">
                          <p className="font-bold text-[#2563EB]">1. Quote with Code</p>
                          <p className="text-slate-600 mt-0.5">
                            They enter <span className="font-mono font-bold">{referralCode}</span>{' '}
                            when requesting a quote.
                          </p>
                        </div>
                        <div className="p-3 rounded-xl bg-[#F4F7FB] border border-[#DCE4F0]">
                          <p className="font-bold text-[#2563EB]">2. Sign Up &amp; Accept Build</p>
                          <p className="text-slate-600 mt-0.5">
                            50%-off coupon unlocks once they sign up and their site build is
                            accepted.
                          </p>
                        </div>
                        <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200">
                          <p className="font-bold text-emerald-800">3. Redeem Anytime</p>
                          <p className="text-emerald-900 mt-0.5">
                            Use on an active plan ($25 credit) OR as a one-time $25 30-day pass
                            without subscribing.
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="lg:col-span-5 p-5 rounded-2xl bg-[#F4F7FB] border border-[#DCE4F0] space-y-3.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Your Personal Referral Code
                      </p>
                      <div className="flex items-center gap-2">
                        <div
                          data-testid="client-referral-code"
                          className="flex-1 px-4 py-3 rounded-xl bg-[#070B14] text-[#38BDF8] font-mono font-extrabold text-2xl tracking-widest text-center"
                        >
                          {referralCode}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyText(referralCode, 'code')}
                          className="px-3.5 py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-xs inline-flex items-center gap-1.5 shrink-0 transition-colors"
                        >
                          {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                          <span>{copiedCode ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleCopyText(referralShareUrl, 'link')}
                        className="w-full py-2.5 px-3.5 rounded-xl bg-white hover:bg-slate-100 border border-[#CBD5E1] text-xs font-bold text-[#070B14] inline-flex items-center justify-center gap-2 transition-colors"
                      >
                        <Link2 className="w-3.5 h-3.5 text-[#2563EB]" />
                        <span>
                          {copiedLink
                            ? 'Referral Quote Link Copied!'
                            : 'Copy Pre-Filled Quote Referral Link'}
                        </span>
                      </button>

                      {/* Sign-Up Name & Phone Code Customizer */}
                      <form
                        onSubmit={handleSaveProfileCode}
                        className="pt-3 border-t border-[#DCE4F0] space-y-2.5"
                      >
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-[#2563EB]" />
                          <span>Verify Name &amp; Sign-Up Phone</span>
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            aria-label="Full Name for Referral Initials"
                            data-testid="rewards-profile-name"
                            value={profileNameInput}
                            onChange={(e) => setProfileNameInput(e.target.value)}
                            placeholder="First & Last Name"
                            className="px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs text-[#070B14] focus:outline-none focus:border-[#2563EB]"
                          />
                          <input
                            type="tel"
                            aria-label="Sign-Up Phone Number"
                            data-testid="rewards-profile-phone"
                            value={profilePhoneInput}
                            onChange={(e) => setProfilePhoneInput(e.target.value)}
                            placeholder="(801) 555-1900"
                            className="px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs font-mono text-[#070B14] focus:outline-none focus:border-[#2563EB]"
                          />
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-500">
                            Preview:{' '}
                            <strong className="font-mono text-[#070B14]">
                              {previewCalculatedCode}
                            </strong>
                          </span>
                          <button
                            type="submit"
                            disabled={savingProfile}
                            data-testid="rewards-profile-save"
                            className="px-3 py-1.5 rounded-lg bg-[#070B14] hover:bg-[#0F172A] text-white text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-60"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>{savingProfile ? 'Saving...' : 'Update My Code'}</span>
                          </button>
                        </div>
                      </form>
                    </div>
                  </div>
                </div>
              </div>

              {/* Rewards KPI Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="card-light rounded-xl p-5">
                  <p className="text-xs font-semibold text-slate-500">Available 50%-Off Coupons</p>
                  <p
                    data-testid="rewards-available-coupons"
                    className="font-display font-extrabold text-3xl font-mono tabular-nums text-emerald-700 mt-1"
                  >
                    {rewardsSummary.availableCoupons}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Redeem for ${MAINTENANCE_REWARD_DISCOUNTED_PRICE} (vs ${MAINTENANCE_MONTHLY_RATE}
                    /mo) anytime — no subscription needed
                  </p>
                </div>

                <div className="card-light rounded-xl p-5">
                  <p className="text-xs font-semibold text-slate-500">Pending Referrals</p>
                  <p className="font-display font-extrabold text-3xl font-mono tabular-nums text-amber-600 mt-1">
                    {rewardsSummary.pendingReferrals}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Waiting for customer signup &amp; build acceptance
                  </p>
                </div>

                <div className="card-light rounded-xl p-5">
                  <p className="text-xs font-semibold text-slate-500">Total 50%-Off Months Earned</p>
                  <p className="font-display font-extrabold text-3xl font-mono tabular-nums text-[#2563EB] mt-1">
                    {rewardsSummary.totalMonthsEarned}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {rewardsSummary.redeemedCoupons} redeemed · {rewardsSummary.acceptedReferrals}{' '}
                    accepted builds
                  </p>
                </div>
              </div>

              {/* Maintenance Coupons Wallet */}
              <div className="card-light rounded-2xl overflow-hidden">
                <div className="px-6 py-4 border-b border-[#DCE4F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display font-bold text-base text-[#070B14] flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#2563EB]" />
                      <span>Your 50%-Off Maintenance Coupons</span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {redemptionMode === 'subscription_month_credit'
                        ? `You currently have maintenance active — redeeming cuts your next $${MAINTENANCE_MONTHLY_RATE}/mo renewal in half ($${MAINTENANCE_REWARD_DISCOUNTED_PRICE}).`
                        : `You are NOT subscribed to maintenance — redeeming activates a one-time 30-day maintenance pass for $${MAINTENANCE_REWARD_DISCOUNTED_PRICE} (50% off $${MAINTENANCE_MONTHLY_RATE}) with no recurring billing!`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleRefreshRewardsClick}
                    disabled={refreshingRewards}
                    className="px-3.5 py-2 rounded-lg bg-[#F4F7FB] hover:bg-slate-200 border border-[#DCE4F0] text-xs font-bold text-[#070B14] inline-flex items-center gap-1.5 shrink-0"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${refreshingRewards ? 'animate-spin' : ''}`} />
                    <span>{refreshingRewards ? 'Syncing...' : 'Refresh Rewards'}</span>
                  </button>
                </div>

                {coupons.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    No 50%-off maintenance coupons unlocked yet. Share your code{' '}
                    <span className="font-mono font-bold text-[#070B14]">{referralCode}</span> — as
                    soon as a referred business signs up and accepts their build, your 50%-off
                    coupon will appear here.
                  </div>
                ) : (
                  <div className="divide-y divide-[#DCE4F0]" data-testid="client-coupons-list">
                    {coupons.map((coupon) => {
                      const isAvailable = coupon.status === 'available';
                      const discountPct =
                        coupon.discountPercent ?? MAINTENANCE_REWARD_DISCOUNT_PERCENT;
                      const discountedRate =
                        coupon.discountedPrice ?? MAINTENANCE_REWARD_DISCOUNTED_PRICE;
                      return (
                        <div
                          key={coupon.id}
                          data-testid={`coupon-card-${coupon.id}`}
                          className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                        >
                          <div className="space-y-1.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="px-2.5 py-1 rounded-md bg-[#070B14] text-[#38BDF8] font-mono text-xs font-bold">
                                {coupon.code}
                              </span>
                              <span className="px-2 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-[#2563EB] font-mono text-[11px] font-bold">
                                {discountPct}% OFF · ${discountedRate} (vs ${MAINTENANCE_MONTHLY_RATE})
                              </span>
                              <span
                                className={`px-2.5 py-0.5 rounded-md text-xs font-bold ${
                                  isAvailable
                                    ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                                    : 'bg-slate-100 border border-slate-200 text-slate-600'
                                }`}
                              >
                                {isAvailable ? 'Available to Redeem' : 'Redeemed'}
                              </span>
                            </div>
                            <p className="text-sm font-bold text-[#070B14]">
                              {discountPct}% Off 1 Month of Website Maintenance — Earned from{' '}
                              <span className="text-[#2563EB]">{coupon.referredBusinessName}</span>
                            </p>
                            <p className="text-xs text-slate-500">
                              Issued {coupon.createdAt}
                              {!isAvailable && coupon.redeemedAt && (
                                <>
                                  {' '}
                                  · Redeemed {coupon.redeemedAt} (
                                  {coupon.redemptionMode === 'standalone_one_time_pass'
                                    ? `One-Time $${discountedRate} 30-Day Pass — No Subscription Required`
                                    : `50% Credit Applied ($${discountedRate} Next Cycle)`}
                                  {coupon.validUntil ? ` · Active through ${coupon.validUntil}` : ''}
                                  )
                                </>
                              )}
                            </p>
                            {coupon.requestNote && (
                              <p className="text-xs text-slate-700 bg-[#F4F7FB] border border-[#DCE4F0] rounded-lg px-3 py-1.5 mt-1">
                                Maintenance Request: {coupon.requestNote}
                              </p>
                            )}
                          </div>

                          {isAvailable ? (
                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0 lg:w-[400px]">
                              <input
                                type="text"
                                aria-label={`Optional maintenance note for coupon ${coupon.code}`}
                                value={redeemNotes[coupon.id] || ''}
                                onChange={(e) =>
                                  setRedeemNotes((prev) => ({
                                    ...prev,
                                    [coupon.id]: e.target.value,
                                  }))
                                }
                                placeholder="Optional update request (e.g., holiday banner)..."
                                className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-[#F4F7FB] border border-slate-300 text-xs text-[#070B14] focus:bg-white focus:outline-none focus:border-[#2563EB]"
                              />
                              <button
                                type="button"
                                data-testid={`redeem-coupon-${coupon.id}`}
                                disabled={redeemingId === coupon.id}
                                onClick={() => handleRedeemClick(coupon.id)}
                                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-xs whitespace-nowrap transition-colors shadow-sm"
                              >
                                {redeemingId === coupon.id
                                  ? 'Applying...'
                                  : redemptionMode === 'standalone_one_time_pass'
                                  ? `Redeem $${discountedRate} Pass`
                                  : `Redeem ${discountPct}% Off ($${discountedRate})`}
                              </button>
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 shrink-0">
                              <CheckCircle2 className="w-4 h-4" />
                              <span>Applied</span>
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Referral Qualification Tracker */}
              <div className="card-light rounded-2xl overflow-hidden">
                <div className="px-6 py-4 border-b border-[#DCE4F0] flex items-center justify-between">
                  <div>
                    <h3 className="font-display font-bold text-base text-[#070B14]">
                      Your Referred Customers
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Each referred customer must submit a quote with{' '}
                      <span className="font-mono font-bold text-[#070B14]">{referralCode}</span>,
                      sign up, and have their site build accepted to issue your coupon.
                    </p>
                  </div>
                  <span className="text-xs font-mono text-slate-500">
                    {referrals.length} {referrals.length === 1 ? 'referral' : 'referrals'}
                  </span>
                </div>

                {referrals.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    No referrals tracked for <span className="font-mono font-bold">{referralCode}</span>{' '}
                    yet.
                  </div>
                ) : (
                  <div className="divide-y divide-[#DCE4F0]">
                    {referrals.map((ref) => (
                      <div
                        key={ref.id}
                        className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <p className="font-bold text-sm text-[#070B14]">
                            {ref.referredBusinessName}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Submitted {ref.createdAt} · Code{' '}
                            <span className="font-mono font-semibold text-[#070B14]">
                              {ref.referralCode}
                            </span>
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                          <span className="px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800">
                            ✓ Quote Submitted
                          </span>
                          <span
                            className={`px-2.5 py-1 rounded-md border ${
                              ref.signedUp
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                : 'bg-slate-50 border-slate-200 text-slate-400'
                            }`}
                          >
                            {ref.signedUp ? '✓ Signed Up' : '○ Awaiting Signup'}
                          </span>
                          <span
                            className={`px-2.5 py-1 rounded-md border ${
                              ref.buildAccepted
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                : 'bg-amber-50 border-amber-200 text-amber-800'
                            }`}
                          >
                            {ref.buildAccepted
                              ? '✓ Build Accepted (Coupon Issued)'
                              : '○ Awaiting Build Acceptance'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* DELIVERABLE LIGHTBOX PREVIEW MODAL */}
      {previewItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="deliverable-preview-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#070B14]/85 backdrop-blur-sm"
        >
          <div className="w-full max-w-3xl max-h-[90vh] bg-white rounded-2xl border border-[#DCE4F0] shadow-2xl overflow-hidden flex flex-col">
            <div className="shrink-0 px-5 py-4 bg-[#070B14] text-white flex items-center justify-between gap-3 border-b border-[#1E293B]">
              <div className="min-w-0">
                <h2
                  id="deliverable-preview-title"
                  className="font-display font-bold text-base text-white truncate"
                >
                  {previewItem.title}
                </h2>
                <p className="text-[11px] font-mono text-slate-400 truncate">
                  {previewItem.fileName} · {formatFileSize(previewItem.fileSizeBytes)} · Uploaded{' '}
                  {previewItem.createdAt}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close file preview"
                onClick={() => setPreviewItem(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto bg-[#0F172A] p-6 flex items-center justify-center">
              <img
                src={previewItem.fileUrl}
                alt={previewItem.title}
                className="max-w-full max-h-[60vh] object-contain rounded-xl shadow-lg"
              />
            </div>

            <div className="shrink-0 px-5 py-4 bg-white border-t border-[#DCE4F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-slate-600">{previewItem.notes || 'Delivered by ADD Team'}</p>
              <a
                href={`${previewItem.fileUrl}?download=1&name=${encodeURIComponent(previewItem.fileName)}`}
                download={previewItem.fileName}
                className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 shrink-0"
              >
                <Download className="w-4 h-4" />
                <span>Download Original File</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

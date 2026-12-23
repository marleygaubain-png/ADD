import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleProvider } from './lib/firebase';
import {
  activateSubscriptionAndInvoice,
  ensureUserProfile,
  redeemFirestoreCoupon,
  subscribeWorkspaceData,
  updateMaintenanceSubscription,
  updateSubscriptionStatus,
  updateUserPhoneAndReferralCode,
} from './lib/firestoreService';
import {
  DEMO_USER,
  createDefaultEngineConfig,
  createSeedCoupons,
  createSeedDeliverables,
  createSeedInvoices,
  createSeedReferrals,
  createSeedSubscription,
} from './lib/seedData';
import { Navbar } from './components/Navbar';
import { MarketingSite } from './components/MarketingSite';
import { Dashboard } from './components/Dashboard';
import { OwnerPortal } from './components/OwnerPortal';
import { ProposalSignView } from './components/ProposalSignView';
import { AuthModal } from './components/AuthModal';
import { ChatAssistant } from './components/ChatAssistant';
import { IntroVideoOverlay } from './components/IntroVideoOverlay';
import {
  SubscriptionGatewayModal,
  type CheckoutCompletionPayload,
} from './components/SubscriptionGatewayModal';
import {
  MAINTENANCE_MONTHLY_RATE,
  PLANS,
  POST_CONTRACT_MAINTENANCE_RATE,
  formatAddonSummary,
  normalizeAddonIds,
} from './lib/pricing';
import { addMonthsToDate, formatShortDate } from './lib/contract';
import {
  determineRedemptionMode,
  generateClientReferralCode,
  redeemMaintenanceCouponRecord,
} from './lib/rewards';
import {
  buildCleanSiteUrl,
  isOwnerPortalUrl,
  parseMarketingPageFromHash,
  parseProposalTokenFromHash,
} from './lib/portalRoute';
import {
  detectNavigationType,
  markIntroSeen,
  shouldShowIntroOnLoad,
} from './lib/introSession';
import type {
  AddonId,
  AgencyClient,
  AppView,
  BookingEngineConfig,
  ClientDeliverable,
  ClientPortalBuildStatus,
  ClientPortalSnapshot,
  DashboardTab,
  DigitalContract,
  DirectMessage,
  EarlyCancellationPayoffSummary,
  InvoiceRecord,
  MaintenanceCoupon,
  MaintenanceStatus,
  MarketingPage,
  PlanId,
  ReferralRecord,
  SubscriptionRecord,
  UserProfile,
} from './types';

const PAGE_TITLES: Record<MarketingPage, string> = {
  home: 'Aubain Design and Digital (ADD) | Custom Booking & Quoting Websites',
  pricing: 'Plans & Pricing | Aubain Design and Digital (ADD)',
  simulator: 'Live Quote Simulator | Aubain Design and Digital (ADD)',
  features: 'Platform Features | Aubain Design and Digital (ADD)',
  'case-study': 'Skip The Shop Case Study | Aubain Design and Digital (ADD)',
  testimonials: 'Client Testimonials & Reviews | Aubain Design and Digital (ADD)',
  contact: 'Contact Us | Aubain Design and Digital (ADD)',
};

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [proposalToken, setProposalToken] = useState<string | null>(() =>
    typeof window !== 'undefined' ? parseProposalTokenFromHash(window.location.hash) : null
  );
  const [view, setView] = useState<AppView>(() => {
    if (typeof window === 'undefined') return 'marketing';
    if (parseProposalTokenFromHash(window.location.hash)) return 'proposal';
    if (isOwnerPortalUrl(window.location.hash, window.location.search)) return 'owner';
    return 'marketing';
  });
  const [marketingPage, setMarketingPage] = useState<MarketingPage>(() =>
    typeof window !== 'undefined' &&
    !isOwnerPortalUrl(window.location.hash, window.location.search) &&
    !parseProposalTokenFromHash(window.location.hash)
      ? parseMarketingPageFromHash(window.location.hash)
      : 'home'
  );
  const [dashboardTab, setDashboardTab] = useState<DashboardTab>('overview');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [gatewayOpen, setGatewayOpen] = useState(false);
  const [gatewayPlanId, setGatewayPlanId] = useState<PlanId>('growth_plan');
  const [gatewayInitialAddons, setGatewayInitialAddons] = useState<AddonId[]>([]);
  const [gatewayInitialMaintenance, setGatewayInitialMaintenance] = useState<boolean>(true);
  const [showIntro, setShowIntro] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return shouldShowIntroOnLoad(
      window.sessionStorage,
      window.location.hash,
      window.location.search,
      detectNavigationType()
    );
  });

  const handleIntroShown = useCallback(() => {
    if (typeof window !== 'undefined') {
      markIntroSeen(window.sessionStorage);
    }
  }, []);

  const handleIntroComplete = useCallback(() => {
    if (typeof window !== 'undefined') {
      markIntroSeen(window.sessionStorage);
    }
    setShowIntro(false);
  }, []);

  // Private Owner Portal session stored strictly in React memory (never localStorage/sessionStorage)
  const [ownerToken, setOwnerToken] = useState<string | null>(null);
  const [ownerUsername, setOwnerUsername] = useState<string | null>(null);

  // Authenticated Invite-Only Client Portal session (stored strictly in React memory)
  const [clientToken, setClientToken] = useState<string | null>(null);
  const [clientAccount, setClientAccount] = useState<AgencyClient | null>(null);
  const [clientBuildStatus, setClientBuildStatus] = useState<ClientPortalBuildStatus | null>(null);
  const [clientEarlyPayoff, setClientEarlyPayoff] =
    useState<EarlyCancellationPayoffSummary | null>(null);
  const [checkoutReturnNotice, setCheckoutReturnNotice] = useState<string | null>(null);

  // Customer-only Account State (strictly isolated to THIS customer's ADD contract, billing, add-ons, deliverables, messages, and rewards)
  const [engine, setEngine] = useState<BookingEngineConfig>(() =>
    createDefaultEngineConfig(DEMO_USER.uid)
  );
  const [subscription, setSubscription] = useState<SubscriptionRecord | null>(() =>
    createSeedSubscription(DEMO_USER.uid, DEMO_USER.email)
  );
  const [invoices, setInvoices] = useState<InvoiceRecord[]>(() =>
    createSeedInvoices(DEMO_USER.uid)
  );
  const [referrals, setReferrals] = useState<ReferralRecord[]>(() =>
    createSeedReferrals(DEMO_USER.uid, DEMO_USER.referralCode || 'AM4821')
  );
  const [apiCoupons, setApiCoupons] = useState<MaintenanceCoupon[]>(() =>
    createSeedCoupons(DEMO_USER.uid, DEMO_USER.referralCode || 'AM4821')
  );
  const [firestoreCoupons, setFirestoreCoupons] = useState<MaintenanceCoupon[]>([]);
  const [apiDeliverables, setApiDeliverables] = useState<ClientDeliverable[]>(() =>
    createSeedDeliverables(DEMO_USER.uid, DEMO_USER.referralCode || 'AM4821', DEMO_USER.email)
  );
  const [firestoreDeliverables, setFirestoreDeliverables] = useState<ClientDeliverable[]>([]);
  const [directMessages, setDirectMessages] = useState<DirectMessage[]>([]);
  const [clientContracts, setClientContracts] = useState<DigitalContract[]>([]);

  const clientReferralCode = useMemo(() => {
    if (!user) return DEMO_USER.referralCode || 'AM4821';
    return (
      user.referralCode ||
      generateClientReferralCode(
        user.displayName || user.businessName || 'Client',
        user.phoneNumber || '',
        user.uid
      )
    );
  }, [user]);

  const coupons = useMemo(() => {
    const merged = new Map<string, MaintenanceCoupon>();
    for (const coupon of apiCoupons) merged.set(coupon.id, coupon);
    for (const coupon of firestoreCoupons) merged.set(coupon.id, coupon);
    return Array.from(merged.values());
  }, [apiCoupons, firestoreCoupons]);

  const deliverables = useMemo(() => {
    const merged = new Map<string, ClientDeliverable>();
    for (const item of apiDeliverables) merged.set(item.id, item);
    for (const item of firestoreDeliverables) merged.set(item.id, item);
    return Array.from(merged.values());
  }, [apiDeliverables, firestoreDeliverables]);

  const refreshRewards = useCallback(async (codeToLoad: string) => {
    if (!codeToLoad) return;
    try {
      const res = await fetch(`/api/rewards/by-code/${encodeURIComponent(codeToLoad)}`);
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.referrals)) {
        setReferrals(data.referrals);
      }
      if (Array.isArray(data.coupons)) {
        setApiCoupons(data.coupons);
      }
    } catch {
      // Keep local seed/current state if network temporarily unavailable
    }
  }, []);

  const refreshDeliverables = useCallback(
    async (account: { referralCode: string; email?: string; ownerId?: string }) => {
      const params = new URLSearchParams();
      if (account.referralCode) params.set('referralCode', account.referralCode);
      if (account.email) params.set('email', account.email);
      if (account.ownerId) params.set('ownerId', account.ownerId);
      if (!params.toString()) return;
      try {
        const res = await fetch(`/api/deliverables/by-account?${params.toString()}`);
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data.deliverables)) {
          setApiDeliverables(data.deliverables);
        }
      } catch {
        // Keep current deliverables if server temporarily unreachable
      }
    },
    []
  );

  const refreshDirectMessages = useCallback(
    async (account: { referralCode: string; email?: string; ownerId?: string }) => {
      const params = new URLSearchParams();
      if (account.referralCode) params.set('referralCode', account.referralCode);
      if (account.email) params.set('email', account.email);
      if (account.ownerId) params.set('ownerId', account.ownerId);
      if (!params.toString()) return;
      try {
        const res = await fetch(`/api/messages/by-account?${params.toString()}`);
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data.messages)) {
          setDirectMessages(data.messages);
        }
      } catch {
        // Keep current messages if server temporarily unreachable
      }
    },
    []
  );

  const refreshClientContracts = useCallback(
    async (account: { email?: string; businessName?: string }) => {
      const params = new URLSearchParams();
      if (account.email) params.set('email', account.email);
      if (account.businessName) params.set('businessName', account.businessName);
      if (!params.toString()) return;
      try {
        const res = await fetch(`/api/contracts/by-account?${params.toString()}`);
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data.contracts)) {
          setClientContracts(data.contracts);
        }
      } catch {
        // Keep current contracts if server temporarily unreachable
      }
    },
    []
  );

  const applyClientPortalSnapshot = useCallback(
    (token: string, snapshot: ClientPortalSnapshot, navigateToPortal = true) => {
      setClientToken(token);
      setUser(snapshot.user);
      setClientAccount(snapshot.client);
      setSubscription(snapshot.subscription);
      setInvoices(snapshot.invoices || []);
      setClientContracts(snapshot.contracts || []);
      setApiDeliverables(snapshot.deliverables || []);
      setDirectMessages(snapshot.messages || []);
      setReferrals(snapshot.referrals || []);
      setApiCoupons(snapshot.coupons || []);
      setClientBuildStatus(snapshot.buildStatus);
      setClientEarlyPayoff(snapshot.earlyPayoff);
      setFirestoreCoupons([]);
      setFirestoreDeliverables([]);
      setEngine((prev) => ({
        ...prev,
        businessName: snapshot.client.businessName || prev.businessName,
      }));
      if (navigateToPortal) {
        setProposalToken(null);
        if (typeof window !== 'undefined') {
          const cleanUrl = buildCleanSiteUrl(window.location.pathname, window.location.search);
          window.history.replaceState(null, '', cleanUrl);
        }
        setDashboardTab('overview');
        setView('dashboard');
      }
    },
    []
  );

  const refreshAuthenticatedClientPortal = useCallback(async () => {
    if (!clientToken) return;
    try {
      const res = await fetch('/api/client/me', {
        headers: { Authorization: `Bearer ${clientToken}` },
      });
      if (res.status === 401) {
        setClientToken(null);
        setClientAccount(null);
        setClientBuildStatus(null);
        setClientEarlyPayoff(null);
        setUser(null);
        setView('marketing');
        return;
      }
      const data = await res.json();
      if (res.ok && data?.snapshot) {
        applyClientPortalSnapshot(clientToken, data.snapshot as ClientPortalSnapshot, false);
      }
    } catch {
      // Keep last synced client snapshot on transient error
    }
  }, [clientToken, applyClientPortalSnapshot]);

  // Sync standalone /#owner, /#proposal/<token>, AND multi-page marketing hashes
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initialProposal = parseProposalTokenFromHash(window.location.hash);
    if (initialProposal) {
      setProposalToken(initialProposal);
      setView('proposal');
    } else if (isOwnerPortalUrl(window.location.hash, window.location.search)) {
      if (window.location.hash.toLowerCase() !== '#owner') {
        const cleanBase = buildCleanSiteUrl(window.location.pathname, window.location.search);
        window.history.replaceState(null, '', `${cleanBase}#owner`);
      }
      setProposalToken(null);
      setView('owner');
    } else if (params.get('autostart') === '1') {
      setUser(DEMO_USER);
      setView('dashboard');
    } else {
      setMarketingPage(parseMarketingPageFromHash(window.location.hash));
    }

    const handleHashChange = () => {
      const nextProposal = parseProposalTokenFromHash(window.location.hash);
      if (nextProposal) {
        setProposalToken(nextProposal);
        setView('proposal');
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      } else if (isOwnerPortalUrl(window.location.hash, window.location.search)) {
        setProposalToken(null);
        setView('owner');
      } else {
        setProposalToken(null);
        setMarketingPage(parseMarketingPageFromHash(window.location.hash));
        setView((prev) => (prev === 'owner' || prev === 'proposal' ? 'marketing' : prev));
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Keep browser tab title distinct for standalone /#owner, /#proposal, My Account, and each public page
  useEffect(() => {
    if (view === 'owner') {
      document.title = 'Owner Portal | Aubain Design and Digital (ADD)';
    } else if (view === 'proposal') {
      document.title = 'Proposal & 12-Month Contract | Aubain Design and Digital (ADD)';
    } else if (view === 'dashboard') {
      document.title = 'My Account | Aubain Design and Digital (ADD)';
    } else {
      document.title = PAGE_TITLES[marketingPage];
    }
  }, [view, marketingPage]);

  const handleNavigatePage = (page: MarketingPage) => {
    setProposalToken(null);
    setMarketingPage(page);
    setView('marketing');
    const cleanBase = buildCleanSiteUrl(window.location.pathname, window.location.search);
    const nextUrl = page === 'home' ? cleanBase : `${cleanBase}#${page}`;
    if (window.location.href !== new URL(nextUrl, window.location.origin).href) {
      window.history.pushState(null, '', nextUrl);
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleLeaveOwnerPortal = () => {
    const cleanUrl = buildCleanSiteUrl(window.location.pathname, window.location.search);
    window.history.pushState(null, '', cleanUrl);
    setProposalToken(null);
    setMarketingPage('home');
    setView('marketing');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleOpenProposal = (token: string) => {
    const cleanBase = buildCleanSiteUrl(window.location.pathname, window.location.search);
    window.history.pushState(null, '', `${cleanBase}#proposal/${token}`);
    setProposalToken(token);
    setView('proposal');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  // Listen to real Firebase Auth state (only overrides if no gated client portal token is active)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        const baseProfile: UserProfile = {
          uid: fbUser.uid,
          email: fbUser.email || '',
          displayName: fbUser.displayName || 'Business Owner',
          photoURL: fbUser.photoURL || undefined,
          role:
            fbUser.email?.toLowerCase() === 'marleygaubain@gmail.com' ? 'admin' : 'client',
          isDemo: false,
        };
        try {
          const synced = await ensureUserProfile(baseProfile);
          setUser((prev) => (clientToken ? prev : synced));
        } catch {
          setUser((prev) => (clientToken ? prev : baseProfile));
        }
      } else {
        setUser((prev) => (prev?.isDemo || clientToken ? prev : null));
      }
      setAuthReady(true);
    });
    return unsub;
  }, [clientToken]);

  // Subscribe strictly to THIS customer's own Firestore account data (when using Firebase Auth)
  useEffect(() => {
    if (!authReady || !user || user.isDemo || clientToken) return;

    const uid = user.uid;
    const unsubscribe = subscribeWorkspaceData({
      uid,
      onEngine: (cloudEngine) => {
        if (cloudEngine) {
          setEngine(cloudEngine);
        } else {
          setEngine(createDefaultEngineConfig(uid, user.businessName || 'My Business'));
        }
      },
      onBookings: () => {},
      onSubscription: setSubscription,
      onInvoices: setInvoices,
      onCoupons: setFirestoreCoupons,
      onDeliverables: setFirestoreDeliverables,
    });

    return unsubscribe;
  }, [authReady, user?.uid, user?.isDemo, clientToken]);

  // Sync client-scoped referral progress, deliverables, messages, contracts, and live build status
  useEffect(() => {
    if (!user || view !== 'dashboard') return;
    if (clientToken) {
      void refreshAuthenticatedClientPortal();
      return;
    }
    void refreshRewards(clientReferralCode);
    void refreshDeliverables({
      referralCode: clientReferralCode,
      email: user.email,
      ownerId: user.uid,
    });
    void refreshDirectMessages({
      referralCode: clientReferralCode,
      email: user.email,
      ownerId: user.uid,
    });
    void refreshClientContracts({
      email: user.email,
      businessName: user.businessName || engine.businessName,
    });
  }, [
    user?.uid,
    user?.email,
    user?.businessName,
    engine.businessName,
    view,
    dashboardTab,
    clientToken,
    clientReferralCode,
    refreshAuthenticatedClientPortal,
    refreshRewards,
    refreshDeliverables,
    refreshDirectMessages,
    refreshClientContracts,
  ]);

  // Verify returning Square Checkout session if present in query params (works both signed-in and in external Square return tabs)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const checkoutStatus = params.get('checkout');
    const sessionId = params.get('session_id');
    if (checkoutStatus === 'canceled') {
      window.history.replaceState({}, '', '/');
      return;
    }
    if (checkoutStatus === 'success' && sessionId && authReady) {
      fetch(`/api/checkout/verify-session?session_id=${encodeURIComponent(sessionId)}`)
        .then((r) => r.json())
        .then(async (data) => {
          if (data?.verified) {
            if (user) {
              const nowDate = new Date();
              const contractMonthsTotal = data.planId === 'growth_plan' ? 12 : 0;
              await handleCheckoutSuccess({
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
                    : data.planId === 'outright_build'
                    ? MAINTENANCE_MONTHLY_RATE
                    : POST_CONTRACT_MAINTENANCE_RATE,
                maintenancePostContractRate:
                  typeof data.maintenancePostContractRate === 'number'
                    ? data.maintenancePostContractRate
                    : data.planId === 'outright_build'
                    ? MAINTENANCE_MONTHLY_RATE
                    : POST_CONTRACT_MAINTENANCE_RATE,
                maintenanceFirstMonthFree: Boolean(
                  data.maintenanceFirstMonthFree ?? data.planId === 'outright_build'
                ),
                priorityTurnaround: Boolean(data.priorityTurnaround),
                selectedAddons: normalizeAddonIds(
                  data.selectedAddons,
                  Boolean(data.priorityTurnaround)
                ),
                billingEmail: data.billingEmail || user.email,
                businessName:
                  data.businessName || user.businessName || engine.businessName,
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
            }
            setCheckoutReturnNotice(
              `Square payment confirmed ($${Number(data.dueToday || 0).toFixed(2)}) for ${
                data.businessName || data.planName || 'your account'
              }. Your account has been updated!`
            );
            window.history.replaceState({}, '', '/');
          }
        })
        .catch(() => {
          // Ignore verification errors if session already processed
        });
    }
  }, [authReady, user?.uid]);

  const handleGoogleSignIn = async () => {
    await signInWithPopup(auth, googleProvider);
    setView('dashboard');
  };

  const handleEnterDemoMode = () => {
    setUser(DEMO_USER);
    setEngine(createDefaultEngineConfig(DEMO_USER.uid));
    setSubscription(createSeedSubscription(DEMO_USER.uid, DEMO_USER.email));
    setInvoices(createSeedInvoices(DEMO_USER.uid));
    setFirestoreCoupons([]);
    setFirestoreDeliverables([]);
    void refreshRewards(DEMO_USER.referralCode || 'AM4821');
    void refreshDeliverables({
      referralCode: DEMO_USER.referralCode || 'AM4821',
      email: DEMO_USER.email,
      ownerId: DEMO_USER.uid,
    });
    setView('dashboard');
  };

  const handleSignOut = async () => {
    if (clientToken) {
      await fetch('/api/client/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${clientToken}` },
      }).catch(() => {});
    } else if (user && !user.isDemo) {
      await signOut(auth).catch(() => {});
    }
    setClientToken(null);
    setClientAccount(null);
    setClientBuildStatus(null);
    setClientEarlyPayoff(null);
    setUser(null);
    setFirestoreCoupons([]);
    setFirestoreDeliverables([]);
    setView('marketing');
  };

  // Public visitors cannot self-serve pay; only approved logged-in clients can order add-ons
  const handleSelectSubscriptionPlan = (
    planId: PlanId,
    initialAddons: AddonId[] = [],
    initialMaintenance = true
  ) => {
    if (!user) {
      handleNavigatePage('pricing');
      return;
    }
    setGatewayPlanId(planId);
    setGatewayInitialAddons(normalizeAddonIds(initialAddons));
    setGatewayInitialMaintenance(initialMaintenance);
    setGatewayOpen(true);
  };

  const handleUpdateProfileAndPhone = async (params: {
    displayName: string;
    phoneNumber: string;
    businessName?: string;
  }): Promise<string> => {
    if (!user) return DEMO_USER.referralCode || 'AM4821';
    if (!user.isDemo) {
      const updated = await updateUserPhoneAndReferralCode(
        user.uid,
        params.displayName,
        params.phoneNumber,
        params.businessName
      );
      setUser((prev) =>
        prev
          ? {
              ...prev,
              displayName: updated.displayName,
              phoneNumber: updated.phoneNumber,
              referralCode: updated.referralCode,
            }
          : prev
      );
      void refreshRewards(updated.referralCode);
      void refreshDeliverables({
        referralCode: updated.referralCode,
        email: user.email,
        ownerId: user.uid,
      });
      return updated.referralCode;
    }

    const nextCode = generateClientReferralCode(params.displayName, params.phoneNumber, user.uid);
    setUser((prev) =>
      prev
        ? {
            ...prev,
            displayName: params.displayName,
            phoneNumber: params.phoneNumber,
            referralCode: nextCode,
          }
        : prev
    );
    void refreshRewards(nextCode);
    void refreshDeliverables({
      referralCode: nextCode,
      email: user.email,
      ownerId: user.uid,
    });
    return nextCode;
  };

  const handleCheckoutSuccess = async (payload: CheckoutCompletionPayload) => {
    const nowDate = new Date();
    const todayStr = formatShortDate(nowDate);
    const contractMonthsTotal =
      typeof payload.contractMonthsTotal === 'number'
        ? payload.contractMonthsTotal
        : payload.planId === 'growth_plan'
        ? 12
        : 0;
    const contractStartDate = payload.contractStartDate || todayStr;
    const contractEndDate =
      payload.contractEndDate ||
      (contractMonthsTotal > 0
        ? formatShortDate(addMonthsToDate(nowDate, contractMonthsTotal))
        : undefined);
    const mergedAddons = normalizeAddonIds([
      ...(subscription?.selectedAddons || []),
      ...(payload.selectedAddons || []),
    ]);

    const baseDescription =
      payload.planId === 'outright_build'
        ? `Outright Build 50% Deposit (First 10 Founding Rate) — ${payload.businessName}`
        : `12-Month Growth Plan Setup (First 10 Founding Rate) — ${payload.businessName}`;
    const addonSummary = formatAddonSummary(payload.selectedAddons || [], 68);
    const invoiceDescription = (
      addonSummary ? `${baseDescription} + ${addonSummary}` : baseDescription
    ).slice(0, 160);

    if (clientToken) {
      await refreshAuthenticatedClientPortal();
      setView('dashboard');
      return;
    }

    if (user && !user.isDemo && auth.currentUser) {
      if (payload.phoneNumber && payload.phoneNumber.trim()) {
        await updateUserPhoneAndReferralCode(
          user.uid,
          user.displayName,
          payload.phoneNumber.trim(),
          payload.businessName
        )
          .then((updated) => {
            setUser((prev) =>
              prev
                ? {
                    ...prev,
                    businessName: payload.businessName,
                    phoneNumber: updated.phoneNumber,
                    referralCode: updated.referralCode,
                  }
                : prev
            );
          })
          .catch(() => {});
      }
      await activateSubscriptionAndInvoice({
        uid: user.uid,
        planId: payload.planId,
        planName: payload.planName,
        setupFee: payload.dueToday,
        monthlyAmount: payload.monthlyAmount,
        maintenanceStatus: payload.maintenanceStatus,
        maintenanceMonthlyAmount: payload.maintenanceMonthlyAmount,
        maintenancePostContractRate: payload.maintenancePostContractRate,
        maintenanceFirstMonthFree: payload.maintenanceFirstMonthFree,
        billingEmail: payload.billingEmail,
        cardBrand: payload.cardBrand,
        cardLast4: payload.cardLast4,
        gatewayMode: payload.gatewayMode,
        sessionRef: payload.sessionRef,
        nextBillingDate: payload.nextBillingDate,
        contractStartDate,
        contractEndDate,
        contractMonthsTotal,
        selectedAddons: mergedAddons,
        hasExistingSub: Boolean(subscription),
        invoiceDescription,
        invoiceAmount: payload.dueToday,
      });
    } else {
      const resolvedPhone = payload.phoneNumber?.trim() || user?.phoneNumber || DEMO_USER.phoneNumber;
      const resolvedName = user?.displayName || payload.businessName;
      const resolvedCode = resolvedPhone
        ? generateClientReferralCode(resolvedName, resolvedPhone, user?.uid || DEMO_USER.uid)
        : user?.referralCode || DEMO_USER.referralCode;
      const activeUser: UserProfile = user
        ? {
            ...user,
            businessName: payload.businessName,
            phoneNumber: resolvedPhone,
            referralCode: resolvedCode,
          }
        : {
            ...DEMO_USER,
            email: payload.billingEmail,
            businessName: payload.businessName,
            displayName: payload.businessName,
            phoneNumber: resolvedPhone,
            referralCode: resolvedCode,
          };
      setUser(activeUser);
      setEngine((prev) => ({ ...prev, businessName: payload.businessName }));
      setSubscription({
        ownerId: activeUser.uid,
        planId: payload.planId,
        planName: payload.planName,
        status: 'active',
        setupFee: payload.dueToday,
        monthlyAmount: payload.monthlyAmount,
        maintenanceStatus: payload.maintenanceStatus,
        maintenanceMonthlyAmount: payload.maintenanceMonthlyAmount,
        maintenancePostContractRate: payload.maintenancePostContractRate,
        maintenanceFirstMonthFree: payload.maintenanceFirstMonthFree,
        billingEmail: payload.billingEmail,
        cardBrand: payload.cardBrand,
        cardLast4: payload.cardLast4,
        gatewayMode: payload.gatewayMode,
        sessionRef: payload.sessionRef,
        nextBillingDate: payload.nextBillingDate,
        contractStartDate,
        contractEndDate,
        contractMonthsTotal,
        selectedAddons: mergedAddons,
        createdAt: todayStr,
        updatedAt: todayStr,
      });
      setInvoices((prev) => [
        {
          id: `inv_${Date.now().toString(36)}`,
          ownerId: activeUser.uid,
          planId: payload.planId,
          planName: payload.planName,
          amount: payload.dueToday,
          description: invoiceDescription,
          status: 'paid',
          cardLast4: payload.cardLast4,
          gatewayMode: payload.gatewayMode,
          createdAt: todayStr,
        },
        ...prev,
      ]);
    }

    setDashboardTab('billing');
    setView('dashboard');
  };

  // Public detailed quote inquiries (Skip-The-Shop style) go strictly to the agency server (/api/leads/public -> /#owner)
  const handleSubmitLead = async (lead: {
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
  }) => {
    const res = await fetch('/api/leads/public', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(lead),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Unable to submit detailed quote inquiry.');
    }
    return data as {
      ok: boolean;
      id?: string;
      proposalToken?: string;
      estimatedSetup?: number;
      estimatedMonthly?: number;
      referralTracked?: boolean;
      autoEmailSent?: boolean;
    };
  };

  const handleSendClientMessage = async (body: string) => {
    if (!user) return;
    const res = await fetch('/api/messages/client', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        referralCode: clientReferralCode,
        senderName: user.displayName || user.businessName || 'Client',
        businessName: user.businessName || engine.businessName || 'My Business',
        email: user.email,
        body,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.message) {
      throw new Error(data?.error || 'Could not send message.');
    }
    setDirectMessages((prev) => [...prev, data.message as DirectMessage]);
  };

  const handleRedeemCoupon = async (
    couponId: string,
    requestNote?: string
  ): Promise<MaintenanceCoupon> => {
    const targetCoupon = coupons.find((c) => c.id === couponId);
    if (!targetCoupon) {
      throw new Error('Coupon not found in your account.');
    }

    const isFirestoreOwned =
      Boolean(user && !user.isDemo) && firestoreCoupons.some((c) => c.id === couponId);

    if (isFirestoreOwned) {
      const result = redeemMaintenanceCouponRecord({
        coupon: targetCoupon,
        subscription,
        requestNote,
      });
      if (!result.ok) {
        throw new Error(result.error);
      }
      await redeemFirestoreCoupon(couponId, {
        redemptionMode: result.updated.redemptionMode as Exclude<
          MaintenanceCoupon['redemptionMode'],
          'none'
        >,
        requestNote: result.updated.requestNote,
        validUntil: result.updated.validUntil || '',
        redeemedAt: result.updated.redeemedAt || '',
      });
      return result.updated;
    }

    const hasActiveMaintenance =
      determineRedemptionMode(subscription) === 'subscription_month_credit';

    const res = await fetch('/api/rewards/redeem', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        couponId,
        referralCode: clientReferralCode,
        hasActiveMaintenance,
        requestNote: requestNote || '',
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.coupon) {
      throw new Error(data?.error || 'Unable to redeem maintenance coupon.');
    }
    const redeemedCoupon = data.coupon as MaintenanceCoupon;
    setApiCoupons((prev) => prev.map((c) => (c.id === redeemedCoupon.id ? redeemedCoupon : c)));
    return redeemedCoupon;
  };

  const handleEarlyCancelContract = async (confirmFullBalancePayoff: boolean) => {
    if (clientToken) {
      const res = await fetch('/api/client/early-cancel', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${clientToken}`,
        },
        body: JSON.stringify({ confirmFullBalancePayoff }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Unable to process early contract cancellation.');
      }
      if (data.snapshot) {
        applyClientPortalSnapshot(clientToken, data.snapshot as ClientPortalSnapshot, false);
      }
      return;
    }

    if (!confirmFullBalancePayoff) {
      throw new Error('Confirm full remaining balance payoff to cancel an active 12-month contract.');
    }
    if (user && !user.isDemo) {
      await updateSubscriptionStatus(user.uid, 'canceled');
    } else {
      setSubscription((prev) => (prev ? { ...prev, status: 'canceled', monthlyAmount: 0 } : prev));
    }
  };

  const handleToggleSubscriptionStatus = async (status: 'active' | 'canceled') => {
    if (status === 'canceled' && subscription?.planId === 'growth_plan') {
      await handleEarlyCancelContract(true);
      return;
    }
    if (user && !user.isDemo && !clientToken) {
      await updateSubscriptionStatus(user.uid, status);
    } else {
      setSubscription((prev) => (prev ? { ...prev, status } : prev));
    }
  };

  const handleToggleMaintenance = async (enabled: boolean) => {
    if (!subscription) return;
    if (clientToken) {
      const res = await fetch('/api/client/maintenance', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${clientToken}`,
        },
        body: JSON.stringify({ enabled }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Unable to update Website Maintenance right now.');
      }
      if (data.snapshot) {
        applyClientPortalSnapshot(clientToken, data.snapshot as ClientPortalSnapshot, false);
      }
      return;
    }

    const isOutright = subscription.planId === 'outright_build';
    const nextMaintenanceStatus: MaintenanceStatus = !enabled
      ? 'canceled'
      : isOutright
      ? 'active'
      : 'included';
    const nextMaintenanceMonthlyAmount = !enabled
      ? 0
      : isOutright
      ? MAINTENANCE_MONTHLY_RATE
      : POST_CONTRACT_MAINTENANCE_RATE;
    const nextMonthlyAmount = isOutright
      ? nextMaintenanceMonthlyAmount
      : PLANS.growth_plan.monthlyAmount;

    if (user && !user.isDemo) {
      await updateMaintenanceSubscription(user.uid, {
        maintenanceStatus: nextMaintenanceStatus,
        maintenanceMonthlyAmount: nextMaintenanceMonthlyAmount,
        monthlyAmount: nextMonthlyAmount,
      });
    } else {
      setSubscription((prev) =>
        prev
          ? {
              ...prev,
              maintenanceStatus: nextMaintenanceStatus,
              maintenanceMonthlyAmount: nextMaintenanceMonthlyAmount,
              monthlyAmount: nextMonthlyAmount,
            }
          : prev
      );
    }
  };

  if (view === 'proposal' && proposalToken) {
    return (
      <ProposalSignView
        token={proposalToken}
        onExitToSite={handleLeaveOwnerPortal}
        onOnboardingComplete={(tok, snap) => applyClientPortalSnapshot(tok, snap, true)}
      />
    );
  }

  if (view === 'owner') {
    return (
      <div className="min-h-screen bg-[#0D1117] text-[#F4FAFF]" data-testid="standalone-owner-portal">
        <OwnerPortal
          token={ownerToken}
          ownerUsername={ownerUsername}
          onAuthenticated={(token, username) => {
            setOwnerToken(token);
            setOwnerUsername(username);
          }}
          onLogout={() => {
            setOwnerToken(null);
            setOwnerUsername(null);
          }}
          onExitToSite={handleLeaveOwnerPortal}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0D1117] text-[#F4FAFF]">
      {showIntro && (
        <IntroVideoOverlay
          onShown={handleIntroShown}
          onComplete={handleIntroComplete}
        />
      )}
      {checkoutReturnNotice && (
        <div
          role="status"
          data-testid="square-return-confirmed-banner"
          className="bg-emerald-950/90 border-b border-emerald-400/40 text-emerald-100 px-4 py-2.5 text-xs sm:text-sm font-semibold flex flex-wrap items-center justify-center gap-3"
        >
          <span>{checkoutReturnNotice}</span>
          {!user && (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="px-3 py-1 rounded-lg bg-white text-emerald-900 font-extrabold text-xs hover:bg-emerald-50"
            >
              Sign In to Client Portal
            </button>
          )}
          <button
            type="button"
            onClick={() => setCheckoutReturnNotice(null)}
            className="underline text-emerald-100 hover:text-white text-xs"
          >
            Dismiss
          </button>
        </div>
      )}
      {view === 'dashboard' && user ? (
        <Dashboard
          user={user}
          activeTab={dashboardTab}
          onChangeTab={setDashboardTab}
          businessName={user.businessName || engine.businessName || 'My Business'}
          clientAccount={clientAccount}
          buildStatus={clientBuildStatus}
          earlyPayoff={clientEarlyPayoff}
          subscription={subscription}
          invoices={invoices}
          deliverables={deliverables}
          directMessages={directMessages}
          clientContracts={clientContracts}
          referralCode={clientReferralCode}
          referrals={referrals}
          coupons={coupons}
          onRedeemCoupon={handleRedeemCoupon}
          onRefreshRewards={() =>
            clientToken ? refreshAuthenticatedClientPortal() : refreshRewards(clientReferralCode)
          }
          onRefreshDeliverables={() =>
            clientToken
              ? refreshAuthenticatedClientPortal()
              : refreshDeliverables({
                  referralCode: clientReferralCode,
                  email: user.email,
                  ownerId: user.uid,
                })
          }
          onRefreshMessages={() =>
            clientToken
              ? refreshAuthenticatedClientPortal()
              : refreshDirectMessages({
                  referralCode: clientReferralCode,
                  email: user.email,
                  ownerId: user.uid,
                })
          }
          onRefreshClientPortal={refreshAuthenticatedClientPortal}
          onEarlyCancelContract={handleEarlyCancelContract}
          onSendClientMessage={handleSendClientMessage}
          onOpenProposal={handleOpenProposal}
          onUpdateProfileAndPhone={handleUpdateProfileAndPhone}
          onBackToSite={() => setView('marketing')}
          onSignOut={handleSignOut}
          onConnectGoogle={handleGoogleSignIn}
          onOpenGateway={handleSelectSubscriptionPlan}
          onToggleSubscriptionStatus={handleToggleSubscriptionStatus}
          onToggleMaintenance={handleToggleMaintenance}
        />
      ) : (
        <>
          <Navbar
            currentView={view}
            activePage={marketingPage}
            user={user}
            onNavigateView={setView}
            onNavigatePage={handleNavigatePage}
            onOpenAuth={() => setAuthModalOpen(true)}
          />
          <main>
            <MarketingSite
              activePage={marketingPage}
              onNavigatePage={handleNavigatePage}
              user={user}
              customEngine={user ? engine : null}
              onSelectSubscriptionPlan={handleSelectSubscriptionPlan}
              onSubmitLead={handleSubmitLead}
              onSimulateBookingToWorkspace={() => {}}
              onOpenDashboard={() => setView('dashboard')}
              onOpenAuth={() => setAuthModalOpen(true)}
            />
          </main>
          <ChatAssistant activePage={marketingPage} onNavigatePage={handleNavigatePage} />
        </>
      )}

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onClientLoginSuccess={(tok, snap) => applyClientPortalSnapshot(tok, snap, true)}
        onGoToInquiry={() => {
          setAuthModalOpen(false);
          handleNavigatePage('pricing');
        }}
      />

      <SubscriptionGatewayModal
        isOpen={gatewayOpen}
        initialPlanId={gatewayPlanId}
        initialAddonIds={gatewayInitialAddons}
        initialIncludeMaintenance={gatewayInitialMaintenance}
        user={user}
        defaultBusinessName={user?.businessName || engine.businessName}
        onClose={() => setGatewayOpen(false)}
        onCheckoutSuccess={handleCheckoutSuccess}
      />
    </div>
  );
}

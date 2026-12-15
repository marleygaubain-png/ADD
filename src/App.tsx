import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleProvider } from './lib/firebase';
import {
  activateSubscriptionAndInvoice,
  createJobBooking,
  deleteJobBooking,
  ensureUserProfile,
  redeemFirestoreCoupon,
  saveEngineConfig,
  seedStarterWorkspaceForUser,
  sendQuoteAdjustment,
  subscribeWorkspaceData,
  updateBookingStatus,
  updateMaintenanceSubscription,
  updateSubscriptionStatus,
} from './lib/firestoreService';
import {
  DEMO_USER,
  createDefaultEngineConfig,
  createSeedBookings,
  createSeedCoupons,
  createSeedInvoices,
  createSeedReferrals,
  createSeedSubscription,
} from './lib/seedData';
import { Navbar } from './components/Navbar';
import { MarketingSite } from './components/MarketingSite';
import { Dashboard } from './components/Dashboard';
import { OwnerPortal } from './components/OwnerPortal';
import { AuthModal } from './components/AuthModal';
import { ChatAssistant } from './components/ChatAssistant';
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
import {
  determineRedemptionMode,
  generateClientReferralCode,
  redeemMaintenanceCouponRecord,
} from './lib/rewards';
import {
  buildCleanSiteUrl,
  isOwnerPortalUrl,
  parseMarketingPageFromHash,
} from './lib/portalRoute';
import type {
  AddonId,
  AppView,
  BookingEngineConfig,
  BookingStatus,
  DashboardTab,
  InvoiceRecord,
  JobBooking,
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
  const [view, setView] = useState<AppView>(() =>
    typeof window !== 'undefined' && isOwnerPortalUrl(window.location.hash, window.location.search)
      ? 'owner'
      : 'marketing'
  );
  const [marketingPage, setMarketingPage] = useState<MarketingPage>(() =>
    typeof window !== 'undefined' && !isOwnerPortalUrl(window.location.hash, window.location.search)
      ? parseMarketingPageFromHash(window.location.hash)
      : 'home'
  );
  const [dashboardTab, setDashboardTab] = useState<DashboardTab>('overview');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [gatewayOpen, setGatewayOpen] = useState(false);
  const [gatewayPlanId, setGatewayPlanId] = useState<PlanId>('growth_plan');
  const [gatewayInitialAddons, setGatewayInitialAddons] = useState<AddonId[]>([]);
  const [gatewayInitialMaintenance, setGatewayInitialMaintenance] = useState<boolean>(true);

  // Private Owner Portal session stored strictly in React memory (never localStorage/sessionStorage)
  const [ownerToken, setOwnerToken] = useState<string | null>(null);
  const [ownerUsername, setOwnerUsername] = useState<string | null>(null);

  // Customer-only Workspace Data State (strictly isolated to the logged-in customer's own business)
  const [engine, setEngine] = useState<BookingEngineConfig>(() =>
    createDefaultEngineConfig(DEMO_USER.uid)
  );
  const [bookings, setBookings] = useState<JobBooking[]>(() =>
    createSeedBookings(DEMO_USER.uid)
  );
  const [subscription, setSubscription] = useState<SubscriptionRecord | null>(() =>
    createSeedSubscription(DEMO_USER.uid, DEMO_USER.email)
  );
  const [invoices, setInvoices] = useState<InvoiceRecord[]>(() =>
    createSeedInvoices(DEMO_USER.uid)
  );
  const [referrals, setReferrals] = useState<ReferralRecord[]>(() =>
    createSeedReferrals(DEMO_USER.referralCode || 'ADD-APEX-01')
  );
  const [apiCoupons, setApiCoupons] = useState<MaintenanceCoupon[]>(() =>
    createSeedCoupons(DEMO_USER.uid, DEMO_USER.referralCode || 'ADD-APEX-01')
  );
  const [firestoreCoupons, setFirestoreCoupons] = useState<MaintenanceCoupon[]>([]);

  const clientReferralCode = useMemo(() => {
    if (!user) return DEMO_USER.referralCode || 'ADD-APEX-01';
    return (
      user.referralCode ||
      generateClientReferralCode(engine.businessName || user.displayName, user.uid)
    );
  }, [user, engine.businessName]);

  const coupons = useMemo(() => {
    const merged = new Map<string, MaintenanceCoupon>();
    for (const coupon of apiCoupons) merged.set(coupon.id, coupon);
    for (const coupon of firestoreCoupons) merged.set(coupon.id, coupon);
    return Array.from(merged.values());
  }, [apiCoupons, firestoreCoupons]);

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

  // Sync standalone /#owner URL hash AND multi-page marketing hashes (#home, #pricing, #simulator, #features, #case-study)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (isOwnerPortalUrl(window.location.hash, window.location.search)) {
      if (window.location.hash.toLowerCase() !== '#owner') {
        const cleanBase = buildCleanSiteUrl(window.location.pathname, window.location.search);
        window.history.replaceState(null, '', `${cleanBase}#owner`);
      }
      setView('owner');
    } else if (params.get('autostart') === '1') {
      setUser(DEMO_USER);
      setView('dashboard');
    } else {
      setMarketingPage(parseMarketingPageFromHash(window.location.hash));
    }

    const handleHashChange = () => {
      if (isOwnerPortalUrl(window.location.hash, window.location.search)) {
        setView('owner');
      } else {
        setMarketingPage(parseMarketingPageFromHash(window.location.hash));
        setView((prev) => (prev === 'owner' ? 'marketing' : prev));
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Keep browser tab title distinct for standalone /#owner, My Account, and each public page
  useEffect(() => {
    if (view === 'owner') {
      document.title = 'Owner Portal | Aubain Design and Digital (ADD)';
    } else if (view === 'dashboard') {
      document.title = 'My Account | Aubain Design and Digital (ADD)';
    } else {
      document.title = PAGE_TITLES[marketingPage];
    }
  }, [view, marketingPage]);

  const handleNavigatePage = (page: MarketingPage) => {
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
    setMarketingPage('home');
    setView('marketing');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  // Listen to real Firebase Auth state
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
          setUser(synced);
        } catch {
          setUser(baseProfile);
        }
      } else {
        setUser((prev) => (prev?.isDemo ? prev : null));
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Subscribe strictly to THIS customer's own Firestore workspace data (zero agency leads or other clients)
  useEffect(() => {
    if (!authReady || !user || user.isDemo) return;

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
      onBookings: setBookings,
      onSubscription: setSubscription,
      onInvoices: setInvoices,
      onCoupons: setFirestoreCoupons,
    });

    return unsubscribe;
  }, [authReady, user?.uid, user?.isDemo]);

  // Sync client-scoped referral progress and newly accepted build coupons from backend
  useEffect(() => {
    if (!user || view !== 'dashboard') return;
    void refreshRewards(clientReferralCode);
  }, [user?.uid, view, dashboardTab, clientReferralCode, refreshRewards]);

  // Verify returning Stripe Checkout session if present in query params
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const checkoutStatus = params.get('checkout');
    const sessionId = params.get('session_id');
    if (checkoutStatus === 'success' && sessionId && authReady && user && !user.isDemo) {
      fetch(`/api/checkout/verify-session?session_id=${encodeURIComponent(sessionId)}`)
        .then((r) => r.json())
        .then(async (data) => {
          if (data?.verified) {
            await handleCheckoutSuccess({
              planId: data.planId,
              planName: data.planName,
              setupFee: data.dueToday,
              dueToday: data.dueToday,
              monthlyAmount: data.monthlyAmount,
              includeMaintenance: data.includeMaintenance !== false,
              maintenanceStatus: data.maintenanceStatus || (data.planId === 'outright_build' ? 'active' : 'included'),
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
              selectedAddons: normalizeAddonIds(data.selectedAddons, Boolean(data.priorityTurnaround)),
              billingEmail: data.billingEmail || user.email,
              businessName: engine.businessName,
              cardBrand: data.cardBrand || 'Stripe',
              cardLast4: data.cardLast4 || '4242',
              gatewayMode: 'stripe',
              sessionRef: data.sessionRef,
              nextBillingDate: data.nextBillingDate,
            });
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
    setBookings(createSeedBookings(DEMO_USER.uid));
    setSubscription(createSeedSubscription(DEMO_USER.uid, DEMO_USER.email));
    setInvoices(createSeedInvoices(DEMO_USER.uid));
    setFirestoreCoupons([]);
    void refreshRewards(DEMO_USER.referralCode || 'ADD-APEX-01');
    setView('dashboard');
  };

  const handleSignOut = async () => {
    if (user && !user.isDemo) {
      await signOut(auth);
    }
    setUser(null);
    setFirestoreCoupons([]);
    setView('marketing');
  };

  const handleSelectSubscriptionPlan = (
    planId: PlanId,
    initialAddons: AddonId[] = [],
    initialMaintenance = true
  ) => {
    setGatewayPlanId(planId);
    setGatewayInitialAddons(normalizeAddonIds(initialAddons));
    setGatewayInitialMaintenance(initialMaintenance);
    setGatewayOpen(true);
  };

  const handleCheckoutSuccess = async (payload: CheckoutCompletionPayload) => {
    const todayStr = new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

    const baseDescription =
      payload.planId === 'outright_build'
        ? `Outright Build 50% Deposit (First 10 Founding Rate) — ${payload.businessName}`
        : `Zero-Down Growth Plan Setup (First 10 Founding Rate) — ${payload.businessName}`;
    const addonSummary = formatAddonSummary(payload.selectedAddons || [], 68);
    const invoiceDescription = (
      addonSummary ? `${baseDescription} + ${addonSummary}` : baseDescription
    ).slice(0, 160);

    if (user && !user.isDemo) {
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
        hasExistingSub: Boolean(subscription),
        invoiceDescription,
        invoiceAmount: payload.dueToday,
      });
    } else {
      const activeUser: UserProfile = user || {
        ...DEMO_USER,
        email: payload.billingEmail,
        businessName: payload.businessName,
        displayName: payload.businessName,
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

  // Public preview inquiries go strictly to the agency server (/api/leads/public -> /#owner Owner Portal)
  // They NEVER enter any customer's Client Account workspace.
  const handleSubmitLead = async (lead: {
    businessName: string;
    trade: string;
    baseCity: string;
    contact: string;
    preferredPlan: string;
    referralCode?: string;
  }) => {
    const res = await fetch('/api/leads/public', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(lead),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Unable to submit preview request.');
    }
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

  const handleCreateBooking = async (
    booking: Omit<JobBooking, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ) => {
    if (user && !user.isDemo) {
      await createJobBooking(user.uid, booking);
    } else {
      const todayStr = new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
      setBookings((prev) => [
        {
          id: `job_${Date.now().toString(36)}`,
          ownerId: user?.uid || DEMO_USER.uid,
          ...booking,
          createdAt: todayStr,
          updatedAt: todayStr,
        },
        ...prev,
      ]);
    }
  };

  const handleUpdateBookingStatus = async (bookingId: string, status: BookingStatus) => {
    if (user && !user.isDemo) {
      await updateBookingStatus(bookingId, status);
    } else {
      setBookings((prev) =>
        prev.map((b) => (b.id === bookingId ? { ...b, status } : b))
      );
    }
  };

  const handleAdjustQuote = async (
    bookingId: string,
    specAddOn: number,
    totalAmount: number,
    note: string
  ) => {
    if (user && !user.isDemo) {
      await sendQuoteAdjustment(bookingId, specAddOn, totalAmount, note);
    } else {
      setBookings((prev) =>
        prev.map((b) =>
          b.id === bookingId
            ? {
                ...b,
                specAddOn,
                totalAmount,
                status: 'quote_sent',
                quoteAdjustmentNote: note,
              }
            : b
        )
      );
    }
  };

  const handleDeleteBooking = async (bookingId: string) => {
    if (user && !user.isDemo) {
      await deleteJobBooking(bookingId);
    } else {
      setBookings((prev) => prev.filter((b) => b.id !== bookingId));
    }
  };

  const handleSaveEngine = async (
    config: Omit<BookingEngineConfig, 'ownerId' | 'updatedAt'>
  ) => {
    if (user && !user.isDemo) {
      await saveEngineConfig(user.uid, config);
    } else {
      setEngine((prev) => ({
        ...prev,
        ...config,
        updatedAt: new Date().toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
      }));
    }
  };

  const handleToggleSubscriptionStatus = async (status: 'active' | 'canceled') => {
    if (user && !user.isDemo) {
      await updateSubscriptionStatus(user.uid, status);
    } else {
      setSubscription((prev) => (prev ? { ...prev, status } : prev));
    }
  };

  const handleToggleMaintenance = async (enabled: boolean) => {
    if (!subscription) return;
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

  if (view === 'owner') {
    return (
      <div className="min-h-screen bg-[#070B14] text-white" data-testid="standalone-owner-portal">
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
          onBackToSite={handleLeaveOwnerPortal}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F7FB] text-[#070B14]">
      {view === 'dashboard' && user ? (
        <Dashboard
          user={user}
          activeTab={dashboardTab}
          onChangeTab={setDashboardTab}
          engine={engine}
          bookings={bookings}
          subscription={subscription}
          invoices={invoices}
          referralCode={clientReferralCode}
          referrals={referrals}
          coupons={coupons}
          onRedeemCoupon={handleRedeemCoupon}
          onRefreshRewards={() => refreshRewards(clientReferralCode)}
          onBackToSite={() => setView('marketing')}
          onSignOut={handleSignOut}
          onConnectGoogle={handleGoogleSignIn}
          onSeedSampleData={
            !user.isDemo ? () => seedStarterWorkspaceForUser(user.uid) : undefined
          }
          onCreateBooking={handleCreateBooking}
          onUpdateBookingStatus={handleUpdateBookingStatus}
          onAdjustQuote={handleAdjustQuote}
          onDeleteBooking={handleDeleteBooking}
          onSaveEngine={handleSaveEngine}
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
              onSimulateBookingToWorkspace={(payload) => {
                if (user) {
                  handleCreateBooking({
                    customerName: 'Simulator Test Customer',
                    customerPhone: '(801) 555-0100',
                    vehicleOrJob: payload.vehicleOrJob,
                    packageName: payload.packageName,
                    basePrice: payload.basePrice,
                    specAddOn: payload.specAddOn,
                    miles: payload.miles,
                    travelFee: payload.travelFee,
                    totalAmount: payload.totalAmount,
                    timeSlot: payload.timeSlot,
                    scheduledDate: '2026-12-16',
                    status: 'confirmed',
                  });
                }
              }}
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
        onGoogleSignIn={handleGoogleSignIn}
        onEnterDemoMode={handleEnterDemoMode}
      />

      <SubscriptionGatewayModal
        isOpen={gatewayOpen}
        initialPlanId={gatewayPlanId}
        initialAddonIds={gatewayInitialAddons}
        initialIncludeMaintenance={gatewayInitialMaintenance}
        user={user}
        defaultBusinessName={engine.businessName}
        onClose={() => setGatewayOpen(false)}
        onCheckoutSuccess={handleCheckoutSuccess}
      />
    </div>
  );
}

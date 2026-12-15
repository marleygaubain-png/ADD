import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  CreditCard,
  Download,
  FileText,
  FolderUp,
  Gift,
  Inbox,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BUSINESS_TYPE_OPTIONS,
  PACKAGE_ADDONS,
  formatAddonSummary,
  formatCurrency,
} from '../lib/pricing';
import {
  DELIVERABLE_CATEGORIES,
  DELIVERABLE_CATEGORY_MAP,
  MAX_DELIVERABLE_BYTES,
  formatFileSize,
  isPreviewableImageMime,
} from '../lib/deliverables';
import type {
  AddonId,
  AgencyClient,
  ClientBuildStatus,
  ClientDeliverable,
  DeliverableCategory,
  GatewayMode,
  GatewayTransaction,
  LeadStatus,
  MaintenanceCoupon,
  OwnerPortalTab,
  PlanId,
  PreviewLead,
  ReferralRecord,
} from '../types';

interface OwnerPortalProps {
  token: string | null;
  ownerUsername: string | null;
  onAuthenticated: (token: string, username: string) => void;
  onLogout: () => void;
  onBackToSite: () => void;
}

interface OwnerOverviewResponse {
  owner: { username: string; role: 'owner' };
  gatewayMode: GatewayMode;
  summary: {
    totalMrr: number;
    totalSetupRevenue: number;
    liveClients: number;
    totalClients: number;
    openLeads: number;
    totalTransactions: number;
    pendingReferrals?: number;
    couponsIssued?: number;
    totalDeliverables?: number;
  };
  clients: AgencyClient[];
  leads: PreviewLead[];
  transactions: GatewayTransaction[];
  referrals?: ReferralRecord[];
  coupons?: MaintenanceCoupon[];
  deliverables?: ClientDeliverable[];
}

const CLIENT_STATUS_STYLES: Record<ClientBuildStatus, { label: string; color: string }> = {
  onboarding: { label: 'Onboarding', color: 'text-amber-700' },
  building: { label: 'Building Engine', color: 'text-blue-700' },
  live: { label: 'Live Production', color: 'text-emerald-700' },
  paused: { label: 'Paused', color: 'text-slate-500' },
};

const LEAD_STATUS_STYLES: Record<LeadStatus, { label: string; color: string }> = {
  new: { label: 'New Inquiry', color: 'text-amber-700' },
  preview_sent: { label: 'Preview Sent', color: 'text-blue-700' },
  converted: { label: 'Converted', color: 'text-emerald-700' },
  archived: { label: 'Archived', color: 'text-slate-500' },
};

export function OwnerPortal({
  token,
  ownerUsername,
  onAuthenticated,
  onLogout,
  onBackToSite,
}: OwnerPortalProps) {
  const [statusLoading, setStatusLoading] = useState(true);
  const [configured, setConfigured] = useState(false);
  const [authSource, setAuthSource] = useState<'env' | 'claimed' | 'unclaimed'>('unclaimed');

  // Login / First-run setup form state
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Authenticated portal state
  const [tab, setTab] = useState<OwnerPortalTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [overview, setOverview] = useState<OwnerOverviewResponse | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [leadNotesDraft, setLeadNotesDraft] = useState<Record<string, string>>({});

  // Add client modal state
  const [addClientOpen, setAddClientOpen] = useState(false);
  const [cliBiz, setCliBiz] = useState('');
  const [cliTrade, setCliTrade] = useState(BUSINESS_TYPE_OPTIONS[0]);
  const [cliCity, setCliCity] = useState('');
  const [cliDomain, setCliDomain] = useState('');
  const [cliPlan, setCliPlan] = useState<PlanId>('growth_plan');
  const [cliAddons, setCliAddons] = useState<AddonId[]>([]);
  const [cliContact, setCliContact] = useState('');
  const [cliNotes, setCliNotes] = useState('');
  const [cliError, setCliError] = useState<string | null>(null);

  // Deliverable upload state
  const [uploadClientId, setUploadClientId] = useState('cli_apex_demo');
  const [uploadCategory, setUploadCategory] = useState<DeliverableCategory>('business_cards');
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadNotes, setUploadNotes] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadFileInputKey, setUploadFileInputKey] = useState(0);
  const [deliverablesClientFilter, setDeliverablesClientFilter] = useState<string>('all');

  const toggleCliAddon = (id: AddonId) => {
    setCliAddons((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice((cur) => (cur === msg ? null : cur)), 4500);
  };

  useEffect(() => {
    fetch('/api/owner/status')
      .then((r) => r.json())
      .then((data) => {
        setConfigured(Boolean(data?.configured));
        setAuthSource(data?.source || 'unclaimed');
        if (data?.usernameHint && !usernameInput) {
          setUsernameInput(data.usernameHint);
        }
      })
      .catch(() => {
        setConfigured(false);
      })
      .finally(() => setStatusLoading(false));
  }, []);

  const fetchOverview = async (activeToken: string) => {
    setLoadingData(true);
    try {
      const res = await fetch('/api/owner/overview', {
        headers: { Authorization: `Bearer ${activeToken}` },
      });
      if (res.status === 401) {
        onLogout();
        return;
      }
      const data = await res.json();
      if (res.ok) {
        setOverview(data);
      }
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchOverview(token);
    } else {
      setOverview(null);
    }
  }, [token]);

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (usernameInput.trim().length < 3) {
      setAuthError('Enter an owner username (at least 3 characters).');
      return;
    }
    if (passwordInput.length < 8) {
      setAuthError('Password must be at least 8 characters.');
      return;
    }
    if (passwordInput !== confirmPasswordInput) {
      setAuthError('Passwords do not match.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await fetch('/api/owner/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: usernameInput.trim(),
          password: passwordInput,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Unable to set up Owner Portal.');
        return;
      }
      setConfigured(true);
      setAuthSource('claimed');
      setPasswordInput('');
      setConfirmPasswordInput('');
      onAuthenticated(data.token, data.owner.username);
    } catch {
      setAuthError('Unable to connect to the authentication server.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!usernameInput.trim() || !passwordInput) {
      setAuthError('Enter both your username and password.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await fetch('/api/owner/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: usernameInput.trim(),
          password: passwordInput,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Invalid credentials.');
        return;
      }
      setPasswordInput('');
      onAuthenticated(data.token, data.owner.username);
    } catch {
      setAuthError('Unable to reach the authentication server.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleOwnerLogout = async () => {
    if (token) {
      await fetch('/api/owner/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    onLogout();
  };

  const handleAddClient = async (e: React.FormEvent) => {
    e.preventDefault();
    setCliError(null);
    if (!token) return;
    if (cliBiz.trim().length < 2 || cliCity.trim().length < 2) {
      setCliError('Business name and base city are required.');
      return;
    }
    const res = await fetch('/api/owner/clients', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        businessName: cliBiz.trim(),
        trade: cliTrade,
        city: cliCity.trim(),
        domain: cliDomain.trim(),
        planId: cliPlan,
        priorityTurnaround: cliAddons.includes('priority_turnaround'),
        selectedAddons: cliAddons,
        contact: cliContact.trim(),
        notes: cliNotes.trim(),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setCliError(data.error || 'Could not create client record.');
      return;
    }
    setAddClientOpen(false);
    setCliBiz('');
    setCliCity('');
    setCliDomain('');
    setCliAddons([]);
    setCliContact('');
    setCliNotes('');
    await fetchOverview(token);
    showNotice(`Added ${data.client.businessName} to your client build roster.`);
  };

  const handleUpdateClientStatus = async (id: string, status: ClientBuildStatus) => {
    if (!token) return;
    const res = await fetch(`/api/owner/clients/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      await fetchOverview(token);
      showNotice(`Client status updated to ${CLIENT_STATUS_STYLES[status].label}.`);
    }
  };

  const handleDeleteClient = async (id: string, name: string) => {
    if (!token) return;
    const res = await fetch(`/api/owner/clients/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      await fetchOverview(token);
      showNotice(`Removed ${name} from the roster.`);
    }
  };

  const handleUpdateLead = async (id: string, status: LeadStatus, ownerNotes: string) => {
    if (!token) return;
    const res = await fetch(`/api/owner/leads/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status, ownerNotes }),
    });
    if (res.ok) {
      await fetchOverview(token);
      showNotice('Preview inquiry updated.');
    }
  };

  const handleConvertLead = async (id: string, name: string) => {
    if (!token) return;
    const res = await fetch(`/api/owner/leads/${encodeURIComponent(id)}/convert`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      await fetchOverview(token);
      showNotice(
        `Converted ${name} into an active client onboarding build. Accept their build in Referrals & Rewards once approved to issue any referral coupon.`
      );
    }
  };

  const handleMarkReferralSignedUp = async (referralId: string, bizName: string) => {
    if (!token) return;
    const res = await fetch(
      `/api/owner/referrals/${encodeURIComponent(referralId)}/mark-signed-up`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    if (res.ok) {
      await fetchOverview(token);
      showNotice(
        `Marked ${bizName} as signed up. Accept their site build once finished to unlock the referrer's free month coupon.`
      );
    }
  };

  const handleAcceptReferralBuild = async (referralId: string, bizName: string, code: string) => {
    if (!token) return;
    const res = await fetch(
      `/api/owner/referrals/${encodeURIComponent(referralId)}/accept-build`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      await fetchOverview(token);
      showNotice(
        `Site build accepted for ${bizName}! Issued 1-Month Free Maintenance coupon (${data?.coupon?.code || 'credited'}) to referral code ${code}.`
      );
    } else if (data?.error) {
      showNotice(data.error);
    }
  };

  const handleUploadDeliverable = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    if (!token) return;
    if (!uploadClientId) {
      setUploadError('Select which client account should receive this file.');
      return;
    }
    if (uploadTitle.trim().length < 2) {
      setUploadError('Enter a clear product title (at least 2 characters).');
      return;
    }
    if (!uploadFile) {
      setUploadError('Choose a file to upload (PNG, JPG, WEBP, SVG, PDF, or ZIP).');
      return;
    }
    if (uploadFile.size > MAX_DELIVERABLE_BYTES) {
      setUploadError('File exceeds the 5 MB upload limit.');
      return;
    }

    setUploadBusy(true);
    try {
      const fileBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read the selected file.'));
        reader.readAsDataURL(uploadFile);
      });

      const res = await fetch('/api/owner/deliverables', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          clientId: uploadClientId,
          title: uploadTitle.trim(),
          category: uploadCategory,
          fileName: uploadFile.name,
          notes: uploadNotes.trim(),
          fileBase64,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setUploadError(data?.error || 'Could not upload file to client account.');
        return;
      }

      setUploadTitle('');
      setUploadNotes('');
      setUploadFile(null);
      setUploadFileInputKey((k) => k + 1);
      await fetchOverview(token);
      showNotice(
        `Uploaded "${data.deliverable.title}" directly to ${data.deliverable.clientName}'s My Account → My Files & Products vault.`
      );
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploadBusy(false);
    }
  };

  const handleDeleteDeliverable = async (id: string, title: string) => {
    if (!token) return;
    const res = await fetch(`/api/owner/deliverables/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      await fetchOverview(token);
      showNotice(`Removed "${title}" from client deliverables.`);
    }
  };

  // UNAUTHENTICATED GATE: First-Run Setup OR Standard Owner Sign-In
  if (!token) {
    return (
      <div className="min-h-screen bg-dark-grid flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-[#DCE4F0] shadow-2xl rounded-2xl overflow-hidden text-[#070B14]">
          <div className="bg-[#070B14] px-6 py-5 flex items-center justify-between gap-4 border-b border-[#1E293B]">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="font-display font-extrabold text-sm sm:text-base tracking-tight text-white truncate">
                  Aubain Design <span className="text-[#38BDF8]">and Digital</span>
                </p>
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#0F172A] border border-[#1E293B] text-[#38BDF8] shrink-0">
                  /#owner
                </span>
              </div>
              <h1 className="font-display font-extrabold text-2xl text-white mt-1.5 flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#38BDF8] shrink-0" />
                <span>
                  {statusLoading
                    ? 'Checking Owner Portal...'
                    : configured
                    ? 'Owner Portal Sign In'
                    : 'Claim Owner Portal'}
                </span>
              </h1>
            </div>
            <img
              src="/src/assets/images/add_gaming_logo_1797324133389.jpg"
              alt="Aubain Design and Digital 3D logo"
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-2xl object-cover ring-1 ring-[#38BDF8]/50 bg-[#070B14] shrink-0"
            />
          </div>

          <div className="p-6 space-y-5">
            {statusLoading ? (
              <div className="py-8 text-center text-sm text-slate-500">
                Verifying server credentials...
              </div>
            ) : !configured ? (
              <form onSubmit={handleBootstrap} noValidate className="space-y-4">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Standalone private owner site (<span className="font-mono font-semibold text-[#070B14]">/#owner</span>).
                  Set your owner username and password below for first-run access, or configure{' '}
                  <span className="font-mono">OWNER_PORTAL_USERNAME</span> and{' '}
                  <span className="font-mono">OWNER_PORTAL_PASSWORD</span> in server secrets.
                </p>

                {authError && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium"
                  >
                    {authError}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="owner-setup-username"
                    className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1"
                  >
                    Owner Username *
                  </label>
                  <input
                    id="owner-setup-username"
                    type="text"
                    required
                    autoComplete="username"
                    value={usernameInput}
                    onChange={(e) => setUsernameInput(e.target.value)}
                    placeholder="MarleyA"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-sm text-[#070B14] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="owner-setup-password"
                    className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1"
                  >
                    Owner Password *
                  </label>
                  <input
                    id="owner-setup-password"
                    type="password"
                    required
                    autoComplete="new-password"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-sm text-[#070B14] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="owner-setup-confirm"
                    className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1"
                  >
                    Confirm Password *
                  </label>
                  <input
                    id="owner-setup-confirm"
                    type="password"
                    required
                    autoComplete="new-password"
                    value={confirmPasswordInput}
                    onChange={(e) => setConfirmPasswordInput(e.target.value)}
                    placeholder="Re-enter owner password"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-sm text-[#070B14] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full py-3 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white font-bold text-sm transition-colors"
                >
                  {authBusy ? 'Securing Owner Portal...' : 'Claim Credentials & Enter Portal'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleLogin} noValidate className="space-y-4">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Sign in with your Aubain Design and Digital owner credentials to manage client builds,
                  inbound preview leads, and subscription revenue.
                </p>

                {authError && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium"
                  >
                    {authError}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="owner-login-username"
                    className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1"
                  >
                    Username *
                  </label>
                  <input
                    id="owner-login-username"
                    type="text"
                    required
                    autoComplete="username"
                    value={usernameInput}
                    onChange={(e) => setUsernameInput(e.target.value)}
                    placeholder="MarleyA"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-sm text-[#070B14] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="owner-login-password"
                    className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1"
                  >
                    Password *
                  </label>
                  <input
                    id="owner-login-password"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Enter owner password"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-sm text-[#070B14] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full py-3 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white font-bold text-sm transition-colors"
                >
                  {authBusy ? 'Verifying...' : 'Sign In to Owner Portal'}
                </button>
              </form>
            )}

            <div className="pt-4 border-t border-[#DCE4F0] flex items-center justify-between text-xs text-slate-500">
              <button
                type="button"
                onClick={onBackToSite}
                className="inline-flex items-center gap-1.5 font-semibold text-slate-700 hover:text-[#070B14]"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Website</span>
              </button>
              <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>{authSource === 'env' ? 'Env Secret Active' : 'Server Verified'}</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // AUTHENTICATED OWNER PORTAL WORKSPACE
  const navItems: { id: OwnerPortalTab; label: string; icon: typeof LayoutDashboard; count?: number }[] = [
    { id: 'overview', label: 'Agency Overview', icon: LayoutDashboard },
    { id: 'clients', label: 'Client Builds', icon: Building2, count: overview?.summary.totalClients },
    {
      id: 'deliverables',
      label: 'Client Files & Uploads',
      icon: FolderUp,
      count: overview?.summary.totalDeliverables ?? (overview?.deliverables || []).length,
    },
    { id: 'leads', label: 'Preview Leads', icon: Inbox, count: overview?.summary.openLeads },
    {
      id: 'referrals',
      label: 'Referrals & Rewards',
      icon: Gift,
      count: overview?.summary.pendingReferrals ?? 0,
    },
    { id: 'revenue', label: 'Gateway & Revenue', icon: CreditCard, count: overview?.summary.totalTransactions },
  ];

  const activeLabel = navItems.find((n) => n.id === tab)?.label || 'Agency Overview';

  return (
    <div className="min-h-screen bg-[#F4F7FB] text-[#070B14] flex overflow-x-hidden">
      {sidebarOpen && (
        <div
          aria-hidden="true"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
        />
      )}

      {/* Dark Obsidian Sidebar */}
      <aside
        aria-label="Owner Portal Navigation"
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
                alt="Aubain Design and Digital 3D logo"
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-xl object-cover ring-1 ring-[#38BDF8]/50 bg-[#070B14] shrink-0"
              />
              <span className="min-w-0">
                <span className="font-display font-extrabold text-[15px] tracking-tight text-white block leading-tight">
                  Aubain Design &amp; Digital
                </span>
                <span className="text-[11px] font-mono uppercase tracking-wider text-[#38BDF8] block mt-0.5">
                  Owner Portal
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close owner navigation"
              className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-4 space-y-1">
            {navItems.map(({ id, label, icon: Icon, count }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setTab(id);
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
                    <span className="font-mono tabular-nums text-xs opacity-80">{count}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-4 border-t border-[#1E293B] space-y-3">
          <div className="text-xs space-y-0.5">
            <p className="font-bold text-white truncate" data-testid="owner-portal-username">
              {ownerUsername || overview?.owner.username}
            </p>
            <p className="text-emerald-400 font-mono text-[11px]">Owner Session Active</p>
          </div>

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
              onClick={handleOwnerLogout}
              className="py-2 px-3 rounded-lg bg-[#0F172A] hover:bg-red-950/60 border border-[#1E293B] text-xs font-medium text-slate-200 hover:text-red-300 inline-flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Light Workspace Canvas */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 px-4 sm:px-6 lg:px-8 border-b border-[#DCE4F0] bg-white sticky top-0 z-30 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open owner sidebar"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg bg-[#F4F7FB] border border-[#DCE4F0] text-slate-700"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-400 hidden sm:inline">Owner Portal</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <h1 className="font-display font-extrabold text-[#070B14] truncate">{activeLabel}</h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setAddClientOpen(true)}
            className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-xs sm:text-sm whitespace-nowrap inline-flex items-center gap-1.5 shrink-0 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Add Client Build</span>
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto space-y-6">
          {notice && (
            <div
              role="status"
              className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{notice}</span>
              </div>
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Dismiss alert"
                className="text-emerald-700 hover:text-emerald-950"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {loadingData && !overview ? (
            <div className="card-light rounded-2xl p-10 text-center text-sm text-slate-500">
              Loading agency operations data...
            </div>
          ) : (
            overview && (
              <>
                {/* TAB 1: AGENCY OVERVIEW */}
                {tab === 'overview' && (
                  <div className="space-y-6">
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                      <div className="card-light rounded-xl p-5">
                        <p className="text-xs font-semibold text-slate-500">Monthly Recurring (MRR)</p>
                        <p
                          data-testid="owner-kpi-mrr"
                          className="font-display font-extrabold text-2xl font-mono tabular-nums text-[#070B14] mt-1.5"
                        >
                          {formatCurrency(overview.summary.totalMrr)}/mo
                        </p>
                        <p className="text-xs text-emerald-700 font-medium mt-1">
                          Active care &amp; growth plans
                        </p>
                      </div>

                      <div className="card-light rounded-xl p-5">
                        <p className="text-xs font-semibold text-slate-500">Build &amp; Setup Collected</p>
                        <p className="font-display font-extrabold text-2xl font-mono tabular-nums text-[#070B14] mt-1.5">
                          {formatCurrency(overview.summary.totalSetupRevenue)}
                        </p>
                        <p className="text-xs text-slate-500 mt-1">
                          Across {overview.summary.totalClients} client builds
                        </p>
                      </div>

                      <div className="card-light rounded-xl p-5">
                        <p className="text-xs font-semibold text-slate-500">Live Production Sites</p>
                        <p className="font-display font-extrabold text-2xl font-mono tabular-nums text-[#070B14] mt-1.5">
                          {overview.summary.liveClients} / {overview.summary.totalClients}
                        </p>
                        <p className="text-xs text-emerald-700 font-medium mt-1">
                          Flagship: skiptheshop.site
                        </p>
                      </div>

                      <div className="card-light rounded-xl p-5">
                        <p className="text-xs font-semibold text-slate-500">Open Preview Leads</p>
                        <p className="font-display font-extrabold text-2xl font-mono tabular-nums text-[#2563EB] mt-1.5">
                          {overview.summary.openLeads}
                        </p>
                        <p className="text-xs text-slate-500 mt-1">
                          From website preview form
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                      <div className="lg:col-span-7 card-light rounded-2xl overflow-hidden">
                        <div className="px-5 py-4 border-b border-[#DCE4F0] flex items-center justify-between">
                          <h2 className="font-display font-bold text-base text-[#070B14]">
                            Active Client Engines
                          </h2>
                          <button
                            type="button"
                            onClick={() => setTab('clients')}
                            className="text-xs font-bold text-[#2563EB] hover:text-[#1D4ED8]"
                          >
                            Manage Roster
                          </button>
                        </div>
                        <div className="divide-y divide-[#DCE4F0]">
                          {overview.clients.slice(0, 5).map((client) => (
                            <div
                              key={client.id}
                              className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-[#F4F7FB]"
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-[#070B14] truncate">
                                  {client.businessName}
                                </p>
                                <p className="text-xs text-slate-500 truncate mt-0.5">
                                  {client.trade} · {client.city} ·{' '}
                                  <span className="font-mono text-slate-700">{client.domain}</span>
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                <p className="font-mono tabular-nums text-sm font-bold text-[#070B14]">
                                  ${client.monthlyMrr}/mo
                                </p>
                                <p className={`text-xs font-semibold ${CLIENT_STATUS_STYLES[client.status].color}`}>
                                  {CLIENT_STATUS_STYLES[client.status].label}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="lg:col-span-5 card-light rounded-2xl overflow-hidden">
                        <div className="px-5 py-4 border-b border-[#DCE4F0] flex items-center justify-between">
                          <h2 className="font-display font-bold text-base text-[#070B14]">
                            Incoming 60-Sec Preview Leads
                          </h2>
                          <button
                            type="button"
                            onClick={() => setTab('leads')}
                            className="text-xs font-bold text-[#2563EB] hover:text-[#1D4ED8]"
                          >
                            Open Pipeline
                          </button>
                        </div>
                        <div className="divide-y divide-[#DCE4F0]">
                          {overview.leads.slice(0, 4).map((lead) => (
                            <div key={lead.id} className="px-5 py-3.5 space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-sm font-bold text-[#070B14] truncate">
                                  {lead.businessName}
                                </p>
                                <span className={`text-xs font-semibold shrink-0 ${LEAD_STATUS_STYLES[lead.status].color}`}>
                                  {LEAD_STATUS_STYLES[lead.status].label}
                                </span>
                              </div>
                              <p className="text-xs text-slate-500">
                                {lead.trade} · {lead.baseCity} · {lead.contact}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 2: CLIENT BUILDS */}
                {tab === 'clients' && (
                  <div className="card-light rounded-2xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-[#DCE4F0] flex items-center justify-between">
                      <h2 className="font-display font-bold text-base text-[#070B14]">
                        Aubain Design and Digital Client Roster
                      </h2>
                      <span className="text-xs font-mono text-slate-500">
                        {overview.clients.length} total clients
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-[#DCE4F0] text-xs text-slate-500 bg-[#F4F7FB]">
                            <th className="py-3 px-4 font-semibold">Client &amp; Domain</th>
                            <th className="py-3 px-4 font-semibold">Plan</th>
                            <th className="py-3 px-4 font-semibold text-right">MRR</th>
                            <th className="py-3 px-4 font-semibold">Status</th>
                            <th className="py-3 px-4 font-semibold text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#DCE4F0] text-sm">
                          {overview.clients.map((client) => (
                            <tr key={client.id} className="hover:bg-[#F4F7FB]">
                              <td className="py-3.5 px-4">
                                <p className="font-bold text-[#070B14]">{client.businessName}</p>
                                <p className="text-xs text-slate-500 mt-0.5">
                                  {client.trade} · {client.city} ·{' '}
                                  <span className="font-mono text-[#2563EB]">{client.domain}</span>
                                </p>
                                {client.referredByCode && (
                                  <p className="text-[11px] font-mono font-semibold text-emerald-700 mt-1 inline-flex items-center gap-1">
                                    <Gift className="w-3 h-3 shrink-0" />
                                    <span>
                                      Referred by {client.referredByCode} ·{' '}
                                      {client.buildAccepted
                                        ? 'Build Accepted (Coupon Sent)'
                                        : 'Awaiting Build Acceptance'}
                                    </span>
                                  </p>
                                )}
                                {client.notes && (
                                  <p className="text-xs text-slate-600 mt-1">{client.notes}</p>
                                )}
                              </td>
                              <td className="py-3.5 px-4 text-xs text-slate-700">
                                <div className="font-semibold whitespace-nowrap">
                                  {client.planName}
                                </div>
                                {client.selectedAddons && client.selectedAddons.length > 0 && (
                                  <div className="text-[11px] font-mono text-[#2563EB] mt-0.5">
                                    Add-ons: {formatAddonSummary(client.selectedAddons, 80)}
                                  </div>
                                )}
                                <div className="text-slate-500 font-mono mt-0.5 whitespace-nowrap">
                                  Setup paid: {formatCurrency(client.setupPaid)}
                                </div>
                              </td>
                              <td className="py-3.5 px-4 font-mono tabular-nums font-bold text-right text-[#070B14] whitespace-nowrap">
                                {formatCurrency(client.monthlyMrr)}/mo
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <select
                                  aria-label={`Status for ${client.businessName}`}
                                  value={client.status}
                                  onChange={(e) =>
                                    handleUpdateClientStatus(
                                      client.id,
                                      e.target.value as ClientBuildStatus
                                    )
                                  }
                                  className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-[#070B14] focus:outline-none focus:border-[#2563EB]"
                                >
                                  <option value="onboarding">Onboarding</option>
                                  <option value="building">Building Engine</option>
                                  <option value="live">Live Production</option>
                                  <option value="paused">Paused</option>
                                </select>
                              </td>
                              <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setUploadClientId(client.id);
                                      setTab('deliverables');
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-xs font-semibold text-[#1D4ED8] inline-flex items-center gap-1"
                                  >
                                    <Upload className="w-3.5 h-3.5" />
                                    <span>Upload Files</span>
                                  </button>
                                  {client.domain === 'skiptheshop.site' && (
                                    <a
                                      href="https://skiptheshop.site"
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="px-2.5 py-1.5 rounded-lg bg-[#F4F7FB] hover:bg-slate-200 border border-[#DCE4F0] text-xs font-semibold text-[#070B14] inline-flex items-center gap-1"
                                    >
                                      <span>Open</span>
                                      <ArrowUpRight className="w-3.5 h-3.5" />
                                    </a>
                                  )}
                                  <button
                                    type="button"
                                    aria-label={`Remove ${client.businessName}`}
                                    onClick={() => handleDeleteClient(client.id, client.businessName)}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* TAB 2B: CLIENT FILES & PRODUCT UPLOADS */}
                {tab === 'deliverables' && (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6" data-testid="owner-deliverables-tab">
                    {/* Upload Product Form */}
                    <form
                      onSubmit={handleUploadDeliverable}
                      noValidate
                      className="lg:col-span-5 card-featured-light rounded-2xl overflow-hidden self-start"
                    >
                      <div className="px-5 py-3.5 bg-[#070B14] text-white border-b border-[#1E293B]">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#38BDF8] flex items-center gap-1.5">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Deliver Product to Client Account</span>
                        </p>
                        <h2 className="font-display font-bold text-base text-white mt-0.5">
                          Upload Client Design or Bundle
                        </h2>
                      </div>

                      <div className="p-5 space-y-4">
                        <p className="text-xs text-slate-600 leading-relaxed">
                          Upload finished business cards, QR codes, social media bundles, 3D logos,
                          or print flyers. Files appear immediately inside ONLY that client&apos;s{' '}
                          <strong>My Account → My Files &amp; Products</strong> vault.
                        </p>

                        {uploadError && (
                          <div
                            role="alert"
                            className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium"
                          >
                            {uploadError}
                          </div>
                        )}

                        <div>
                          <label
                            htmlFor="owner-upload-client"
                            className="block text-xs font-bold text-slate-700 mb-1"
                          >
                            Select Client Account *
                          </label>
                          <select
                            id="owner-upload-client"
                            data-testid="owner-upload-client"
                            value={uploadClientId}
                            onChange={(e) => setUploadClientId(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-sm text-[#070B14] focus:outline-none focus:border-[#2563EB]"
                          >
                            {overview.clients.map((client) => (
                              <option key={client.id} value={client.id}>
                                {client.businessName}
                                {client.referralCode ? ` (${client.referralCode})` : ''}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor="owner-upload-category"
                            className="block text-xs font-bold text-slate-700 mb-1"
                          >
                            Product Category *
                          </label>
                          <select
                            id="owner-upload-category"
                            data-testid="owner-upload-category"
                            value={uploadCategory}
                            onChange={(e) =>
                              setUploadCategory(e.target.value as DeliverableCategory)
                            }
                            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-sm text-[#070B14] focus:outline-none focus:border-[#2563EB]"
                          >
                            {DELIVERABLE_CATEGORIES.map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {cat.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor="owner-upload-title"
                            className="block text-xs font-bold text-slate-700 mb-1"
                          >
                            Product Title *
                          </label>
                          <input
                            id="owner-upload-title"
                            data-testid="owner-upload-title"
                            type="text"
                            required
                            value={uploadTitle}
                            onChange={(e) => setUploadTitle(e.target.value)}
                            placeholder="e.g., Spring Instagram Launch Bundle or Print Business Cards"
                            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-sm text-[#070B14] focus:outline-none focus:border-[#2563EB]"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="owner-upload-file"
                            className="block text-xs font-bold text-slate-700 mb-1"
                          >
                            Choose File (PNG, JPG, WEBP, SVG, PDF, or ZIP · Max 5 MB) *
                          </label>
                          <input
                            key={uploadFileInputKey}
                            id="owner-upload-file"
                            data-testid="owner-upload-file"
                            type="file"
                            accept=".png,.jpg,.jpeg,.webp,.svg,.pdf,.zip"
                            onChange={(e) => {
                              const picked = e.target.files?.[0] || null;
                              setUploadFile(picked);
                              setUploadError(null);
                            }}
                            className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-[#070B14] file:text-white hover:file:bg-[#2563EB] cursor-pointer"
                          />
                          {uploadFile && (
                            <p className="text-[11px] font-mono text-emerald-700 mt-1.5">
                              Selected: {uploadFile.name} ({formatFileSize(uploadFile.size)})
                            </p>
                          )}
                        </div>

                        <div>
                          <label
                            htmlFor="owner-upload-notes"
                            className="block text-xs font-bold text-slate-700 mb-1"
                          >
                            Delivery Notes (Optional)
                          </label>
                          <textarea
                            id="owner-upload-notes"
                            data-testid="owner-upload-notes"
                            rows={2}
                            value={uploadNotes}
                            onChange={(e) => setUploadNotes(e.target.value)}
                            placeholder="Print specs, sizing, or instructions for your client..."
                            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-sm text-[#070B14] focus:outline-none focus:border-[#2563EB]"
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={uploadBusy}
                          data-testid="owner-upload-submit"
                          className="w-full py-3 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors shadow-sm"
                        >
                          <Upload className="w-4 h-4" />
                          <span>
                            {uploadBusy ? 'Uploading to Client Vault...' : 'Upload to Client Account'}
                          </span>
                        </button>
                      </div>
                    </form>

                    {/* Uploaded Deliverables Directory */}
                    <div className="lg:col-span-7 card-light rounded-2xl overflow-hidden">
                      <div className="px-5 py-4 border-b border-[#DCE4F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <h2 className="font-display font-bold text-base text-[#070B14]">
                            Uploaded Client Products ({(overview.deliverables || []).length})
                          </h2>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Each file is strictly isolated to its assigned client account.
                          </p>
                        </div>
                        <select
                          aria-label="Filter uploaded files by client"
                          value={deliverablesClientFilter}
                          onChange={(e) => setDeliverablesClientFilter(e.target.value)}
                          className="px-3 py-1.5 rounded-lg bg-[#F4F7FB] border border-slate-300 text-xs font-semibold text-[#070B14]"
                        >
                          <option value="all">All Clients</option>
                          {overview.clients.map((client) => (
                            <option key={client.id} value={client.id}>
                              {client.businessName}
                            </option>
                          ))}
                        </select>
                      </div>

                      {(() => {
                        const list = (overview.deliverables || []).filter((item) =>
                          deliverablesClientFilter === 'all'
                            ? true
                            : item.clientId === deliverablesClientFilter
                        );
                        if (list.length === 0) {
                          return (
                            <div className="p-10 text-center text-sm text-slate-500">
                              No deliverables uploaded for this selection yet.
                            </div>
                          );
                        }
                        return (
                          <div
                            data-testid="owner-deliverables-list"
                            className="divide-y divide-[#DCE4F0]"
                          >
                            {list.map((item) => (
                              <div
                                key={item.id}
                                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#F4F7FB]"
                              >
                                <div className="flex items-start gap-3.5 min-w-0">
                                  {isPreviewableImageMime(item.mimeType, item.fileName) ? (
                                    <div className="w-16 h-12 rounded-lg border border-[#DCE4F0] bg-[#070B14] overflow-hidden shrink-0">
                                      <img
                                        src={item.fileUrl}
                                        alt={item.title}
                                        className="w-full h-full object-contain p-1"
                                      />
                                    </div>
                                  ) : (
                                    <div className="w-16 h-12 rounded-lg border border-[#DCE4F0] bg-slate-100 flex items-center justify-center shrink-0">
                                      <FileText className="w-5 h-5 text-slate-500" />
                                    </div>
                                  )}
                                  <div className="min-w-0 space-y-1">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <p className="text-sm font-bold text-[#070B14] truncate">
                                        {item.title}
                                      </p>
                                      <span className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-[10px] font-bold text-[#1D4ED8]">
                                        {DELIVERABLE_CATEGORY_MAP[item.category]?.shortLabel ||
                                          'Product'}
                                      </span>
                                    </div>
                                    <p className="text-xs text-slate-600">
                                      Client: <strong>{item.clientName}</strong> · Code{' '}
                                      <span className="font-mono font-bold text-[#070B14]">
                                        {item.referralCode}
                                      </span>
                                    </p>
                                    <p className="text-[11px] font-mono text-slate-500 truncate">
                                      {item.fileName} · {formatFileSize(item.fileSizeBytes)} ·{' '}
                                      {item.createdAt}
                                    </p>
                                    {item.notes && (
                                      <p className="text-xs text-slate-600">{item.notes}</p>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                                  <a
                                    href={`${item.fileUrl}?download=1&name=${encodeURIComponent(item.fileName)}`}
                                    download={item.fileName}
                                    className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-[#DCE4F0] text-xs font-bold text-[#070B14] inline-flex items-center gap-1"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                    <span>Download</span>
                                  </a>
                                  <button
                                    type="button"
                                    aria-label={`Delete ${item.title}`}
                                    onClick={() => handleDeleteDeliverable(item.id, item.title)}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                )}

                {/* TAB 3: INBOUND PREVIEW LEADS */}
                {tab === 'leads' && (
                  <div className="space-y-4">
                    {overview.leads.map((lead) => {
                      const noteVal =
                        leadNotesDraft[lead.id] !== undefined
                          ? leadNotesDraft[lead.id]
                          : lead.ownerNotes || '';
                      return (
                        <div key={lead.id} className="card-light rounded-2xl p-5 space-y-4">
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                            <div>
                              <h3 className="font-display font-bold text-lg text-[#070B14]">
                                {lead.businessName}
                              </h3>
                              <p className="text-xs text-slate-600 mt-1">
                                {lead.trade} · {lead.baseCity} · Contact:{' '}
                                <span className="font-mono font-semibold text-[#070B14]">
                                  {lead.contact}
                                </span>
                              </p>
                              <p className="text-xs font-semibold text-[#2563EB] mt-1">
                                Tier: {lead.preferredPlan}
                              </p>
                              {lead.referralCode && (
                                <p
                                  data-testid={`owner-lead-referral-${lead.id}`}
                                  className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold"
                                >
                                  <Gift className="w-3.5 h-3.5 shrink-0" />
                                  <span>
                                    Referred by code{' '}
                                    <span className="font-mono font-bold">{lead.referralCode}</span>
                                  </span>
                                </p>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <select
                                aria-label={`Lead status for ${lead.businessName}`}
                                value={lead.status}
                                onChange={(e) =>
                                  handleUpdateLead(lead.id, e.target.value as LeadStatus, noteVal)
                                }
                                className="px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-[#070B14] focus:outline-none focus:border-[#2563EB]"
                              >
                                <option value="new">New Inquiry</option>
                                <option value="preview_sent">Preview Sent</option>
                                <option value="converted">Converted</option>
                                <option value="archived">Archived</option>
                              </select>

                              {lead.status !== 'converted' && (
                                <button
                                  type="button"
                                  onClick={() => handleConvertLead(lead.id, lead.businessName)}
                                  className="px-3 py-2 rounded-lg bg-[#070B14] hover:bg-[#0F172A] text-xs font-bold text-white"
                                >
                                  Convert to Client
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-col sm:flex-row gap-2.5">
                            <input
                              type="text"
                              aria-label={`Owner notes for ${lead.businessName}`}
                              value={noteVal}
                              onChange={(e) =>
                                setLeadNotesDraft((prev) => ({
                                  ...prev,
                                  [lead.id]: e.target.value,
                                }))
                              }
                              placeholder="Add owner follow-up notes..."
                              className="flex-1 px-3.5 py-2 rounded-lg bg-[#F4F7FB] border border-slate-300 text-xs text-[#070B14] focus:outline-none focus:border-[#2563EB]"
                            />
                            <button
                              type="button"
                              onClick={() => handleUpdateLead(lead.id, lead.status, noteVal)}
                              className="px-4 py-2 rounded-lg bg-slate-200 hover:bg-slate-300 text-xs font-bold text-[#070B14] shrink-0"
                            >
                              Save Note
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* TAB 4: REFERRALS & FREE-MONTH REWARDS APPROVAL */}
                {tab === 'referrals' && (
                  <div className="space-y-6" data-testid="owner-referrals-tab">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="card-light rounded-xl p-5">
                        <p className="text-xs font-semibold text-slate-500">Total Referred Leads</p>
                        <p className="font-display font-extrabold text-2xl font-mono tabular-nums text-[#070B14] mt-1">
                          {(overview.referrals || []).length}
                        </p>
                        <p className="text-xs text-slate-500 mt-1">Submitted with a client code</p>
                      </div>
                      <div className="card-light rounded-xl p-5">
                        <p className="text-xs font-semibold text-slate-500">
                          Awaiting Build Acceptance
                        </p>
                        <p className="font-display font-extrabold text-2xl font-mono tabular-nums text-amber-600 mt-1">
                          {(overview.referrals || []).filter((r) => !r.couponIssued).length}
                        </p>
                        <p className="text-xs text-slate-500 mt-1">
                          Coupon locked until signed up &amp; accepted
                        </p>
                      </div>
                      <div className="card-light rounded-xl p-5">
                        <p className="text-xs font-semibold text-slate-500">
                          Free-Month Coupons Issued
                        </p>
                        <p className="font-display font-extrabold text-2xl font-mono tabular-nums text-emerald-700 mt-1">
                          {(overview.coupons || []).length}
                        </p>
                        <p className="text-xs text-emerald-700 font-medium mt-1">
                          {(overview.coupons || []).filter((c) => c.status === 'redeemed').length}{' '}
                          redeemed by clients
                        </p>
                      </div>
                    </div>

                    <div className="card-light rounded-2xl overflow-hidden">
                      <div className="px-5 py-4 border-b border-[#DCE4F0] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <h2 className="font-display font-bold text-base text-[#070B14]">
                            Referral Qualification &amp; Build Acceptance Queue
                          </h2>
                          <p className="text-xs text-slate-500 mt-0.5">
                            A client only receives their 1-Month Free Maintenance coupon after their
                            referred customer signs up AND you accept their site build below.
                          </p>
                        </div>
                      </div>

                      {(overview.referrals || []).length === 0 ? (
                        <div className="p-8 text-center text-sm text-slate-500">
                          No referral-coded quotes submitted yet.
                        </div>
                      ) : (
                        <div className="divide-y divide-[#DCE4F0]">
                          {(overview.referrals || []).map((ref) => (
                            <div
                              key={ref.id}
                              data-testid={`owner-referral-row-${ref.id}`}
                              className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                            >
                              <div className="space-y-1.5 min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h3 className="font-display font-bold text-base text-[#070B14]">
                                    {ref.referredBusinessName}
                                  </h3>
                                  <span className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 font-mono text-[11px] font-bold text-[#1D4ED8]">
                                    Code: {ref.referralCode}
                                  </span>
                                  <span
                                    className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                                      ref.status === 'build_accepted'
                                        ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                                        : ref.status === 'signed_up'
                                        ? 'bg-amber-50 border border-amber-200 text-amber-800'
                                        : 'bg-slate-100 border border-slate-200 text-slate-700'
                                    }`}
                                  >
                                    {ref.status === 'build_accepted'
                                      ? 'Build Accepted · Coupon Issued'
                                      : ref.status === 'signed_up'
                                      ? 'Signed Up · Awaiting Build Acceptance'
                                      : 'Quote Submitted · Awaiting Signup'}
                                  </span>
                                </div>
                                <p className="text-xs text-slate-600">
                                  Contact: {ref.referredContact || 'On file'} · Submitted{' '}
                                  {ref.createdAt}
                                </p>
                                <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
                                  <span className="text-emerald-700">✓ 1. Quote w/ Code</span>
                                  <span
                                    className={
                                      ref.signedUp ? 'text-emerald-700' : 'text-slate-400'
                                    }
                                  >
                                    {ref.signedUp ? '✓' : '○'} 2. Customer Signed Up
                                  </span>
                                  <span
                                    className={
                                      ref.buildAccepted ? 'text-emerald-700' : 'text-slate-400'
                                    }
                                  >
                                    {ref.buildAccepted ? '✓' : '○'} 3. Site Build Accepted
                                  </span>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                {!ref.signedUp && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleMarkReferralSignedUp(ref.id, ref.referredBusinessName)
                                    }
                                    className="px-3.5 py-2 rounded-lg bg-[#070B14] hover:bg-[#0F172A] text-white font-bold text-xs transition-colors"
                                  >
                                    Mark Signed Up
                                  </button>
                                )}
                                {ref.signedUp && !ref.couponIssued && (
                                  <button
                                    type="button"
                                    data-testid={`owner-accept-build-${ref.id}`}
                                    onClick={() =>
                                      handleAcceptReferralBuild(
                                        ref.id,
                                        ref.referredBusinessName,
                                        ref.referralCode
                                      )
                                    }
                                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center gap-1.5 transition-colors shadow-sm"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>Accept Build &amp; Grant Free Month</span>
                                  </button>
                                )}
                                {ref.couponIssued && (
                                  <span className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold inline-flex items-center gap-1.5">
                                    <Gift className="w-3.5 h-3.5" />
                                    <span>1-Month Coupon Applied</span>
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* TAB 5: GATEWAY & REVENUE */}
                {tab === 'revenue' && (
                  <div className="space-y-5">
                    <div className="card-featured-light rounded-2xl overflow-hidden">
                      <div className="px-6 py-3 bg-[#070B14] flex items-center justify-between text-xs">
                        <span className="font-bold uppercase tracking-wider text-[#38BDF8]">
                          Subscription Payment Gateway Ledger
                        </span>
                        <span className="font-mono text-emerald-400">
                          {overview.gatewayMode === 'stripe'
                            ? 'Stripe Live Connected'
                            : 'Verified Sandbox Mode'}
                        </span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-[#DCE4F0] text-xs text-slate-500 bg-[#F4F7FB]">
                              <th className="py-3 px-4 font-semibold">Date</th>
                              <th className="py-3 px-4 font-semibold">Business &amp; Email</th>
                              <th className="py-3 px-4 font-semibold">Plan</th>
                              <th className="py-3 px-4 font-semibold">Card</th>
                              <th className="py-3 px-4 font-semibold text-right">Collected</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#DCE4F0] text-sm">
                            {overview.transactions.map((tx) => (
                              <tr key={tx.id} className="hover:bg-[#F4F7FB]">
                                <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap">
                                  {tx.createdAt}
                                </td>
                                <td className="py-3.5 px-4">
                                  <p className="font-bold text-[#070B14]">{tx.businessName}</p>
                                  <p className="text-xs text-slate-500">{tx.billingEmail}</p>
                                </td>
                                <td className="py-3.5 px-4 text-xs text-slate-700">
                                  <div className="font-semibold whitespace-nowrap">
                                    {tx.planName}
                                  </div>
                                  {tx.selectedAddons && tx.selectedAddons.length > 0 && (
                                    <div className="text-[11px] font-mono text-[#2563EB] mt-0.5">
                                      Add-ons: {formatAddonSummary(tx.selectedAddons, 80)}
                                    </div>
                                  )}
                                  <div className="text-slate-500 font-mono mt-0.5 whitespace-nowrap">
                                    +${tx.monthlyAmount}/mo recurring
                                  </div>
                                </td>
                                <td className="py-3.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                                  {tx.cardBrand} •••• {tx.cardLast4}
                                </td>
                                <td className="py-3.5 px-4 font-mono tabular-nums font-bold text-right text-emerald-700 whitespace-nowrap">
                                  {formatCurrency(tx.amount)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )
          )}
        </main>
      </div>

      {/* ADD CLIENT BUILD MODAL */}
      {addClientOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-client-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#070B14]/80 backdrop-blur-sm overflow-y-auto"
        >
          <form
            onSubmit={handleAddClient}
            noValidate
            className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-[#DCE4F0] overflow-hidden my-8"
          >
            <div className="px-6 py-4 bg-[#070B14] flex items-center justify-between text-white border-b border-[#1E293B]">
              <h2 id="add-client-title" className="font-display font-bold text-lg">
                Add New Client Build
              </h2>
              <button
                type="button"
                aria-label="Close add client dialog"
                onClick={() => setAddClientOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {cliError && (
                <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
                  {cliError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="cli-biz" className="block text-xs font-bold text-slate-700 mb-1">
                    Business Name *
                  </label>
                  <input
                    id="cli-biz"
                    type="text"
                    required
                    value={cliBiz}
                    onChange={(e) => setCliBiz(e.target.value)}
                    placeholder="e.g., Lumiere MedSpa or Precision Auto"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-sm text-[#070B14] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label htmlFor="cli-city" className="block text-xs font-bold text-slate-700 mb-1">
                    City &amp; State *
                  </label>
                  <input
                    id="cli-city"
                    type="text"
                    required
                    value={cliCity}
                    onChange={(e) => setCliCity(e.target.value)}
                    placeholder="Draper, UT"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-sm text-[#070B14] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="cli-trade" className="block text-xs font-bold text-slate-700 mb-1">
                    Business Type
                  </label>
                  <select
                    id="cli-trade"
                    value={cliTrade}
                    onChange={(e) => setCliTrade(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-sm text-[#070B14] focus:outline-none focus:border-[#2563EB]"
                  >
                    {BUSINESS_TYPE_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="cli-plan" className="block text-xs font-bold text-slate-700 mb-1">
                    Subscription Tier
                  </label>
                  <select
                    id="cli-plan"
                    value={cliPlan}
                    onChange={(e) => setCliPlan(e.target.value as PlanId)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-sm text-[#070B14] focus:outline-none focus:border-[#2563EB]"
                  >
                    <option value="growth_plan">Zero-Down Growth ($150 + $149/mo)</option>
                    <option value="outright_build">Outright Build ($1,200 + $50/mo)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-bold text-slate-700">
                  Day-One Launch Package Add-Ons
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {PACKAGE_ADDONS.map((addon) => {
                    const checked = cliAddons.includes(addon.id);
                    return (
                      <label
                        key={addon.id}
                        htmlFor={`cli-addon-${addon.id}`}
                        className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border cursor-pointer text-xs transition-colors ${
                          checked
                            ? 'bg-blue-50/80 border-[#2563EB] text-[#070B14]'
                            : 'bg-[#F4F7FB] border-[#DCE4F0] text-slate-700'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            id={`cli-addon-${addon.id}`}
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleCliAddon(addon.id)}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB] shrink-0"
                          />
                          <span className="font-semibold truncate">{addon.shortName}</span>
                        </span>
                        <span className="font-mono font-bold text-[#2563EB] shrink-0">
                          +${addon.price}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="cli-domain" className="block text-xs font-bold text-slate-700 mb-1">
                    Custom Domain
                  </label>
                  <input
                    id="cli-domain"
                    type="text"
                    value={cliDomain}
                    onChange={(e) => setCliDomain(e.target.value)}
                    placeholder="yourbusiness.site"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-sm font-mono text-[#070B14] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label htmlFor="cli-contact" className="block text-xs font-bold text-slate-700 mb-1">
                    Owner Contact
                  </label>
                  <input
                    id="cli-contact"
                    type="text"
                    value={cliContact}
                    onChange={(e) => setCliContact(e.target.value)}
                    placeholder="(801) 555-0190"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-sm text-[#070B14] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="cli-notes" className="block text-xs font-bold text-slate-700 mb-1">
                  Build Notes
                </label>
                <textarea
                  id="cli-notes"
                  rows={2}
                  value={cliNotes}
                  onChange={(e) => setCliNotes(e.target.value)}
                  placeholder="Custom 1-hr/2-hr time blocks, packages, or intake notes..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-sm text-[#070B14] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setAddClientOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-[#F4F7FB] hover:bg-slate-200 border border-[#DCE4F0] text-xs font-bold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-xs"
                >
                  Save Client Build
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

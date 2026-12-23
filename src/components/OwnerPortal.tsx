import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileSignature,
  FolderUp,
  Gift,
  Globe,
  Inbox,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BUSINESS_TYPE_OPTIONS,
  MAINTENANCE_MONTHLY_RATE,
  PACKAGE_ADDONS,
  PACKAGE_ADDONS_MAP,
  PLANS,
  calculateCheckoutTotals,
  formatCurrency,
} from '../lib/pricing';
import {
  DELIVERABLE_CATEGORIES,
  MAX_DELIVERABLE_BYTES,
  formatFileSize,
  getDeliverableCategoryLabel,
  isPreviewableImageMime,
} from '../lib/deliverables';
import {
  BUILD_PIPELINE_STAGES,
  INCLUDED_DOMAIN_MAX_ANNUAL,
  getBuildStageDisplay,
} from '../lib/contract';
import { BusinessSiteWorkspace, type WorkspaceSubTab } from './BusinessSiteWorkspace';
import { normalizeSafeHttpUrl, validatePortalLoginCredentials } from '../lib/businessPortal';
import type {
  AddonId,
  AgencyClient,
  BuildPipelineStage,
  ClientBuildStatus,
  ClientDeliverable,
  ClientSiteContent,
  DeliverableCategory,
  DigitalContract,
  DirectMessage,
  EmailAutomationRule,
  GatewayMode,
  GatewayTransaction,
  MaintenanceCoupon,
  OwnerPortalTab,
  PlanId,
  PreviewLead,
  ReferralRecord,
} from '../types';

interface OwnerOverviewPayload {
  owner: { username: string; role: 'owner' };
  gatewayMode: GatewayMode;
  emailProviderConfigured: boolean;
  summary: {
    totalMrr: number;
    totalSetupRevenue: number;
    liveClients: number;
    totalClients: number;
    openLeads: number;
    totalTransactions: number;
    pendingReferrals: number;
    couponsIssued: number;
    totalDeliverables: number;
    signedContracts: number;
    totalMessages: number;
  };
  clients: AgencyClient[];
  leads: PreviewLead[];
  transactions: GatewayTransaction[];
  referrals: ReferralRecord[];
  coupons: MaintenanceCoupon[];
  deliverables: ClientDeliverable[];
  automations: EmailAutomationRule[];
  contracts: DigitalContract[];
  messages: DirectMessage[];
  siteContents: Record<string, ClientSiteContent>;
}

interface OwnerPortalProps {
  token: string | null;
  ownerUsername: string | null;
  onAuthenticated: (token: string, username: string) => void;
  onLogout: () => void;
  onExitToSite: () => void;
}

const LEAD_STATUS_META: Record<string, { label: string; className: string }> = {
  new: { label: 'New Inquiry', className: 'bg-blue-50 text-blue-700 border-blue-200' },
  preview_sent: { label: 'Quote Sent', className: 'bg-sky-50 text-sky-700 border-sky-200' },
  quote_sent: { label: 'Proposal Sent', className: 'bg-sky-50 text-sky-700 border-sky-200' },
  proposal_accepted: {
    label: 'Proposal Accepted',
    className: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  contract_sent: {
    label: '12-Mo Contract Sent',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  contract_signed: {
    label: 'Contract Signed',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  converted: { label: 'Active Business', className: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  archived: { label: 'Archived', className: 'bg-slate-100 text-slate-600 border-slate-200' },
};

export const OwnerPortal: React.FC<OwnerPortalProps> = ({
  token,
  ownerUsername,
  onAuthenticated,
  onLogout,
  onExitToSite,
}) => {
  // Auth gate state
  const [statusLoading, setStatusLoading] = useState(true);
  const [configured, setConfigured] = useState(false);
  const [usernameInput, setUsernameInput] = useState('MarleyA');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Portal workspace state
  const [activeTab, setActiveTab] = useState<OwnerPortalTab>('overview');
  const [overview, setOverview] = useState<OwnerOverviewPayload | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [actionBanner, setActionBanner] = useState<string | null>(null);

  // Selected individual Business Site Workspace (null = list view)
  const [activeBusinessId, setActiveBusinessId] = useState<string | null>(null);
  const [workspaceInitialTab, setWorkspaceInitialTab] = useState<WorkspaceSubTab>('content');

  // Add Business / Built Website modal state
  const [showAddClient, setShowAddClient] = useState(false);
  const [cliIsBuiltWebsite, setCliIsBuiltWebsite] = useState(true);
  const [cliBiz, setCliBiz] = useState('');
  const [cliContactName, setCliContactName] = useState('');
  const [cliEmail, setCliEmail] = useState('');
  const [cliPhone, setCliPhone] = useState('');
  const [cliTrade, setCliTrade] = useState(BUSINESS_TYPE_OPTIONS[0]);
  const [cliCity, setCliCity] = useState('');
  const [cliDomain, setCliDomain] = useState('');
  const [cliExternalPortalUrl, setCliExternalPortalUrl] = useState('');
  const [cliPlan, setCliPlan] = useState<PlanId>('outright_build');
  const [cliAddons, setCliAddons] = useState<AddonId[]>([]);
  const [cliNotes, setCliNotes] = useState('');
  const [cliCreatePortalLogin, setCliCreatePortalLogin] = useState(true);
  const [cliPortalEmail, setCliPortalEmail] = useState('');
  const [cliPortalPassword, setCliPortalPassword] = useState('');
  const [cliPortalConfirmPassword, setCliPortalConfirmPassword] = useState('');
  const [cliShowPassword, setCliShowPassword] = useState(false);
  const [cliShowInShowcase, setCliShowInShowcase] = useState(true);
  const [cliShowcaseSummary, setCliShowcaseSummary] = useState('');
  const [cliShowcaseHighlights, setCliShowcaseHighlights] = useState('');
  const [cliError, setCliError] = useState<string | null>(null);

  // Leads, Quoting & Auto-Emailers state
  const [showAutomationsPanel, setShowAutomationsPanel] = useState(false);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [quotePlanId, setQuotePlanId] = useState<PlanId>('growth_plan');
  const [quoteSetupInput, setQuoteSetupInput] = useState('150');
  const [quoteMonthlyInput, setQuoteMonthlyInput] = useState('149');
  const [quoteAddons, setQuoteAddons] = useState<AddonId[]>([]);
  const [quoteNotesInput, setQuoteNotesInput] = useState('');
  const [sendingQuote, setSendingQuote] = useState(false);
  const [commSubject, setCommSubject] = useState('');
  const [commBody, setCommBody] = useState('');
  const [sendingComm, setSendingComm] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [ruleSubjectDraft, setRuleSubjectDraft] = useState('');
  const [ruleBodyDraft, setRuleBodyDraft] = useState('');

  // Direct Messages central tab state
  const [selectedThreadClientId, setSelectedThreadClientId] = useState<string>('cli_skiptheshop');
  const [directReplyText, setDirectReplyText] = useState('');
  const [sendingDirectReply, setSendingDirectReply] = useState(false);

  // Quick Deliverables upload tab state
  const [uploadClientId, setUploadClientId] = useState<string>('cli_skiptheshop');
  const [uploadCategory, setUploadCategory] = useState<DeliverableCategory>('business_cards');
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadNotes, setUploadNotes] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadingDeliverable, setUploadingDeliverable] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [deliverableFilterClient, setDeliverableFilterClient] = useState<string>('all');

  // Per-business live build pipeline controls state
  const [buildStageDrafts, setBuildStageDrafts] = useState<Record<string, BuildPipelineStage>>({});
  const [queuePosDrafts, setQueuePosDrafts] = useState<Record<string, string>>({});
  const [buildNoteDrafts, setBuildNoteDrafts] = useState<Record<string, string>>({});
  const [buildBusyId, setBuildBusyId] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/owner/status')
      .then((res) => res.json())
      .then((data) => {
        setConfigured(Boolean(data?.configured));
        if (data?.usernameHint && !usernameInput) {
          setUsernameInput(data.usernameHint);
        }
      })
      .catch(() => setConfigured(false))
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
        if (data.clients?.length && !data.clients.some((c: AgencyClient) => c.id === uploadClientId)) {
          setUploadClientId(data.clients[0].id);
        }
        if (
          data.clients?.length &&
          !data.clients.some((c: AgencyClient) => c.id === selectedThreadClientId)
        ) {
          setSelectedThreadClientId(data.clients[0].id);
        }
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

  const selectedLead = useMemo(
    () => overview?.leads.find((l) => l.id === selectedLeadId) || overview?.leads[0] || null,
    [overview?.leads, selectedLeadId]
  );

  useEffect(() => {
    if (selectedLead) {
      const pId: PlanId =
        selectedLead.planId ||
        (selectedLead.preferredPlan.toLowerCase().includes('outright')
          ? 'outright_build'
          : 'growth_plan');
      setQuotePlanId(pId);
      setQuoteSetupInput(String(selectedLead.quotedSetup ?? selectedLead.estimatedSetup ?? 150));
      setQuoteMonthlyInput(
        String(
          selectedLead.quotedMonthly ??
            selectedLead.estimatedMonthly ??
            (pId === 'growth_plan' ? 149 : MAINTENANCE_MONTHLY_RATE)
        )
      );
      setQuoteAddons(selectedLead.selectedAddons || []);
      setQuoteNotesInput(selectedLead.quoteNotes || '');
    }
  }, [selectedLead?.id]);

  const showNotice = (msg: string) => {
    setActionBanner(msg);
  };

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
        body: JSON.stringify({ username: usernameInput.trim(), password: passwordInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Unable to set up Owner Portal.');
        return;
      }
      setConfigured(true);
      setPasswordInput('');
      setConfirmPasswordInput('');
      onAuthenticated(data.token, data.owner.username);
    } catch {
      setAuthError('Unable to connect to authentication server.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!usernameInput.trim() || !passwordInput) {
      setAuthError('Enter both username and password.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await fetch('/api/owner/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: usernameInput.trim(), password: passwordInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Invalid credentials.');
        return;
      }
      setPasswordInput('');
      onAuthenticated(data.token, data.owner.username);
    } catch {
      setAuthError('Unable to reach authentication server.');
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
    const websiteInput = cliDomain.trim();
    if (cliIsBuiltWebsite && !websiteInput) {
      setCliError('Enter the live website URL or domain for the website you built.');
      return;
    }
    if (websiteInput && !normalizeSafeHttpUrl(websiteInput)) {
      setCliError('Enter a valid website URL or domain (e.g., https://yourwebsite.com).');
      return;
    }
    if (cliExternalPortalUrl.trim() && !normalizeSafeHttpUrl(cliExternalPortalUrl)) {
      setCliError('External Site Portal URL must be a valid http:// or https:// link.');
      return;
    }

    const portalLoginEmailToSend = (cliPortalEmail.trim() || cliEmail.trim()).toLowerCase();
    if (cliCreatePortalLogin) {
      const check = validatePortalLoginCredentials({
        email: portalLoginEmailToSend,
        password: cliPortalPassword,
        confirmPassword: cliPortalConfirmPassword,
      });
      if (!check.ok) {
        setCliError(check.error);
        return;
      }
    }

    const res = await fetch('/api/owner/clients', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        businessName: cliBiz.trim(),
        contactName: cliContactName.trim(),
        email: cliEmail.trim() || portalLoginEmailToSend,
        phoneNumber: cliPhone.trim(),
        trade: cliTrade,
        city: cliCity.trim(),
        websiteUrl: websiteInput,
        domain: websiteInput,
        externalPortalUrl: cliExternalPortalUrl.trim(),
        isBuiltWebsite: cliIsBuiltWebsite,
        showInShowcase: cliShowInShowcase && Boolean(websiteInput),
        showcaseSummary: cliShowcaseSummary.trim(),
        showcaseHighlights: cliShowcaseHighlights,
        createPortalLogin: cliCreatePortalLogin,
        portalLoginEmail: portalLoginEmailToSend,
        portalPassword: cliCreatePortalLogin ? cliPortalPassword : '',
        portalAccessUnlocked: cliCreatePortalLogin,
        planId: cliPlan,
        selectedAddons: cliAddons,
        contact: cliPhone.trim() || cliEmail.trim() || portalLoginEmailToSend,
        notes: cliNotes.trim(),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setCliError(data.error || 'Could not create business.');
      return;
    }
    setShowAddClient(false);
    setCliBiz('');
    setCliContactName('');
    setCliEmail('');
    setCliPhone('');
    setCliCity('');
    setCliDomain('');
    setCliExternalPortalUrl('');
    setCliAddons([]);
    setCliNotes('');
    setCliPortalEmail('');
    setCliPortalPassword('');
    setCliPortalConfirmPassword('');
    setCliShowcaseSummary('');
    setCliShowcaseHighlights('');
    await fetchOverview(token);
    setActiveTab('clients');
    setWorkspaceInitialTab('portal_access');
    setActiveBusinessId(data.client.id);
    showNotice(
      `Added ${data.client.businessName} (${data.client.domain})${
        data.client.hasPortalPassword
          ? ` with Client Portal login (${data.client.portalLoginEmail})`
          : ''
      }${data.client.showInShowcase ? ' & published to Case Studies showcase.' : '.'}`
    );
  };

  const handleUpdateClientStatus = async (id: string, status: ClientBuildStatus) => {
    if (!token) return;
    const res = await fetch(`/api/owner/clients/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      await fetchOverview(token);
      showNotice(`Updated business status to ${status}.`);
    }
  };

  const handleDeleteClient = async (id: string) => {
    if (!token) return;
    const res = await fetch(`/api/owner/clients/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showNotice(data.error || 'Cannot delete this business.');
      return;
    }
    if (activeBusinessId === id) setActiveBusinessId(null);
    await fetchOverview(token);
    showNotice('Business removed from Owner Portal.');
  };

  const handleToggleAutomation = async (rule: EmailAutomationRule) => {
    if (!token) return;
    const res = await fetch(`/api/owner/automations/${rule.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ enabled: !rule.enabled }),
    });
    if (res.ok) {
      await fetchOverview(token);
      showNotice(`${rule.name} ${!rule.enabled ? 'enabled' : 'paused'}.`);
    }
  };

  const handleSaveAutomationTemplate = async (ruleId: string) => {
    if (!token) return;
    const res = await fetch(`/api/owner/automations/${ruleId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        subjectTemplate: ruleSubjectDraft,
        bodyTemplate: ruleBodyDraft,
      }),
    });
    if (res.ok) {
      setEditingRuleId(null);
      await fetchOverview(token);
      showNotice('Saved auto-emailer template.');
    }
  };

  const handleSendProposalQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !selectedLead) return;
    setSendingQuote(true);
    try {
      const res = await fetch(`/api/owner/leads/${selectedLead.id}/send-quote`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          planId: quotePlanId,
          quotedSetup: Number(quoteSetupInput) || 0,
          quotedMonthly: Number(quoteMonthlyInput) || 0,
          selectedAddons: quoteAddons,
          quoteNotes: quoteNotesInput,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        await fetchOverview(token);
        showNotice(`Proposal & quote sent for ${selectedLead.businessName}! Proposal link is ready to share.`);
      } else {
        showNotice(data.error || 'Could not send proposal.');
      }
    } finally {
      setSendingQuote(false);
    }
  };

  const handleSendLeadCommunication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !selectedLead || !commSubject.trim() || !commBody.trim()) return;
    setSendingComm(true);
    try {
      const res = await fetch(`/api/owner/leads/${selectedLead.id}/communicate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          subject: commSubject.trim(),
          body: commBody.trim(),
        }),
      });
      if (res.ok) {
        setCommSubject('');
        setCommBody('');
        await fetchOverview(token);
        showNotice(`Logged & dispatched email update to ${selectedLead.businessName}.`);
      }
    } finally {
      setSendingComm(false);
    }
  };

  const handleSendContractInvite = async (leadId: string) => {
    if (!token) return;
    const res = await fetch(`/api/owner/leads/${leadId}/send-contract`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      await fetchOverview(token);
      showNotice(
        'Contract, Required Square Autopay & Client Portal Login invite sent! Copy or open the invite link to review.'
      );
    } else {
      showNotice(data.error || 'Unable to send contract invite.');
    }
  };

  const handleConvertLeadToClient = async (leadId: string) => {
    if (!token) return;
    const res = await fetch(`/api/owner/leads/${leadId}/convert`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (res.ok) {
      await fetchOverview(token);
      setActiveTab('clients');
      setActiveBusinessId(data.client.id);
      showNotice(
        `Accepted ${data.client.businessName} and opened their dedicated Business Portal & Site CMS!`
      );
    }
  };

  const handleSendCentralDirectMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !selectedThreadClientId || !directReplyText.trim()) return;
    setSendingDirectReply(true);
    try {
      const res = await fetch('/api/owner/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          clientId: selectedThreadClientId,
          body: directReplyText.trim(),
        }),
      });
      if (res.ok) {
        setDirectReplyText('');
        await fetchOverview(token);
      }
    } finally {
      setSendingDirectReply(false);
    }
  };

  const handleCentralAcceptAction = async (
    clientId: string,
    action: 'accept_customer' | 'accept_build',
    queuePosition?: number
  ) => {
    if (!token) return;
    setBuildBusyId(clientId);
    try {
      const res = await fetch(`/api/owner/clients/${clientId}/accept`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action, queuePosition }),
      });
      const data = await res.json();
      if (res.ok) {
        await fetchOverview(token);
        showNotice(
          action === 'accept_build'
            ? `Build ACCEPTED for ${data.client.businessName}! Placed in Queue #${
                data.client.queuePosition || 1
              } — you can now update all 5 live build stages.`
            : `Customer accepted for ${data.client.businessName}!`
        );
      } else {
        showNotice(data.error || 'Could not update approval.');
      }
    } finally {
      setBuildBusyId(null);
    }
  };

  const handleUpdateBuildPipeline = async (
    clientId: string,
    stage: BuildPipelineStage,
    queuePosRaw?: string,
    noteRaw?: string
  ) => {
    if (!token) return;
    setBuildBusyId(clientId);
    try {
      const queuePosition = queuePosRaw ? Math.max(1, parseInt(queuePosRaw, 10) || 1) : 1;
      const res = await fetch(`/api/owner/clients/${clientId}/build-status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          buildStage: stage,
          queuePosition,
          note: (noteRaw || '').trim(),
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setBuildNoteDrafts((prev) => ({ ...prev, [clientId]: '' }));
        await fetchOverview(token);
        showNotice(
          `Updated ${data.client.businessName} live build status → ${data.buildStatus?.label || stage}`
        );
      } else {
        showNotice(data.error || 'Could not update build status.');
      }
    } finally {
      setBuildBusyId(null);
    }
  };

  const handleUploadDeliverable = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    if (!token) return;
    if (!uploadClientId) {
      setUploadError('Select a business account first.');
      return;
    }
    if (uploadTitle.trim().length < 2) {
      setUploadError('Enter a product title.');
      return;
    }
    if (!uploadFile) {
      setUploadError('Choose a file to upload.');
      return;
    }
    if (uploadFile.size > MAX_DELIVERABLE_BYTES) {
      setUploadError('File exceeds 5 MB limit.');
      return;
    }
    setUploadingDeliverable(true);
    try {
      const fileBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read file.'));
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
          notes: uploadNotes.trim(),
          fileName: uploadFile.name,
          fileBase64,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setUploadError(data.error || 'Upload failed.');
        return;
      }
      setUploadTitle('');
      setUploadNotes('');
      setUploadFile(null);
      await fetchOverview(token);
      showNotice(`Uploaded "${data.deliverable.title}" to ${data.deliverable.clientName}'s My Account vault.`);
    } catch {
      setUploadError('Upload failed.');
    } finally {
      setUploadingDeliverable(false);
    }
  };

  const handleDeleteDeliverable = async (id: string) => {
    if (!token) return;
    const res = await fetch(`/api/owner/deliverables/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      await fetchOverview(token);
      showNotice('Removed deliverable file.');
    }
  };

  const handleMarkReferralSignedUp = async (id: string, bizName: string) => {
    if (!token) return;
    const res = await fetch(`/api/owner/referrals/${id}/mark-signed-up`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      await fetchOverview(token);
      showNotice(
        `Marked ${bizName} as signed up. Accept their site build once completed to issue the 50%-off maintenance coupon.`
      );
    }
  };

  const handleAcceptReferralBuild = async (id: string, bizName: string) => {
    if (!token) return;
    const res = await fetch(`/api/owner/referrals/${id}/accept-build`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (res.ok) {
      await fetchOverview(token);
      showNotice(
        `Accepted build for ${bizName}! Issued 50%-off maintenance coupon ${data.coupon?.code || ''} ($25 instead of $50/mo).`
      );
    } else {
      showNotice(data.error || 'Could not accept referral build.');
    }
  };

  const copyProposalLink = (proposalToken: string) => {
    const url = `${window.location.origin}/#proposal/${proposalToken}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedUrl(proposalToken);
    setTimeout(() => setCopiedUrl(null), 2200);
  };

  // --- AUTH GATE VIEW ---
  if (!token) {
    return (
      <div className="min-h-screen bg-[#070B14] text-white flex items-center justify-center p-6">
        <div className="w-full max-w-md card-metallic-featured rounded-xl overflow-hidden">
          <div className="p-7 bg-[#0D1117]/90 border-b border-[#8E9BAE]/30 flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <p className="text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
                  Aubain Design and Digital
                </p>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#141920] border border-[#8E9BAE]/35 text-[#CBD5E1]">
                  /#owner
                </span>
              </div>
              <h1 className="text-xl font-extrabold text-[#F4FAFF]">
                {statusLoading
                  ? 'Checking Owner Portal...'
                  : configured
                  ? 'Owner Portal Sign In'
                  : 'Claim Owner Portal'}
              </h1>
            </div>
            <img
              src="/assets/aistudio/add_gaming_logo_1797324133389_183ddefb.jpg"
              alt="Aubain Design and Digital 3D metallic shield logo"
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-lg bg-[#0D1117] border border-[#8E9BAE]/55 object-cover logo-drop-glow shrink-0"
            />
          </div>

          <div className="p-7 space-y-5">
            {statusLoading ? (
              <p className="text-sm text-slate-400 text-center py-6">Verifying server credentials...</p>
            ) : (
              <form onSubmit={configured ? handleLogin : handleBootstrap} className="space-y-4">
                {!configured && (
                  <p className="text-xs text-sky-200 bg-sky-950/60 border border-sky-800/70 rounded-xl p-3.5 leading-relaxed">
                    First-run Owner Portal setup: claim your private username &amp; password below to
                    lock this portal.
                  </p>
                )}
                {authError && (
                  <p className="text-xs font-semibold text-red-300 bg-red-950/70 border border-red-800 rounded-xl px-3.5 py-2.5">
                    {authError}
                  </p>
                )}
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">Username</label>
                  <input
                    type="text"
                    name="username"
                    value={usernameInput}
                    onChange={(e) => setUsernameInput(e.target.value)}
                    placeholder="MarleyA"
                    autoComplete="username"
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">Password</label>
                  <input
                    type="password"
                    name="password"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="••••••••••••"
                    autoComplete={configured ? 'current-password' : 'new-password'}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
                {!configured && (
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1.5">
                      Confirm Password
                    </label>
                    <input
                      type="password"
                      name="confirmPassword"
                      value={confirmPasswordInput}
                      onChange={(e) => setConfirmPasswordInput(e.target.value)}
                      placeholder="Re-enter password"
                      autoComplete="new-password"
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>
                )}
                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full py-3 rounded-xl bg-[#2563EB] hover:bg-blue-600 text-white text-sm font-bold transition-colors cursor-pointer disabled:opacity-50"
                >
                  {authBusy
                    ? 'Verifying...'
                    : configured
                    ? 'Unlock Owner Portal'
                    : 'Claim & Unlock Owner Portal'}
                </button>
              </form>
            )}

            <div className="pt-4 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
              <button
                type="button"
                onClick={onExitToSite}
                className="inline-flex items-center gap-1.5 hover:text-white cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Website
              </button>
              <span className="inline-flex items-center gap-1 text-emerald-400">
                <Lock className="w-3 h-3" />
                Server Verified
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // --- AUTHENTICATED OWNER PORTAL ---
  const clients = overview?.clients || [];
  const leads = overview?.leads || [];
  const transactions = overview?.transactions || [];
  const referrals = overview?.referrals || [];
  const coupons = overview?.coupons || [];
  const deliverables = overview?.deliverables || [];
  const automations = overview?.automations || [];
  const contracts = overview?.contracts || [];
  const allMessages = overview?.messages || [];
  const siteContents = overview?.siteContents || {};

  const activeBusiness = activeBusinessId
    ? clients.find((c) => c.id === activeBusinessId) || null
    : null;

  const filteredDeliverables =
    deliverableFilterClient === 'all'
      ? deliverables
      : deliverables.filter((d) => d.clientId === deliverableFilterClient);

  const selectedThreadClient =
    clients.find((c) => c.id === selectedThreadClientId) || clients[0] || null;
  const selectedThreadMessages = selectedThreadClient
    ? allMessages.filter(
        (m) =>
          m.clientId === selectedThreadClient.id ||
          (selectedThreadClient.referralCode && m.referralCode === selectedThreadClient.referralCode)
      )
    : [];

  const navItems: Array<{
    id: OwnerPortalTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'overview', label: 'Agency Overview', icon: LayoutDashboard },
    { id: 'clients', label: 'Businesses & Sites', icon: Building2, badge: clients.length },
    { id: 'leads', label: 'Quotes & Auto-Emailers', icon: Inbox, badge: leads.length },
    { id: 'messages', label: 'Direct Line & Approvals', icon: MessageSquare, badge: allMessages.length },
    { id: 'deliverables', label: 'Client Files & Uploads', icon: FolderUp, badge: deliverables.length },
    { id: 'referrals', label: 'Referrals (50% Off)', icon: Gift, badge: referrals.length },
    { id: 'revenue', label: 'Gateway & Revenue', icon: CreditCard, badge: transactions.length },
  ];

  const pageTitleMap: Record<OwnerPortalTab, string> = {
    overview: 'Agency Overview',
    clients: activeBusiness ? `${activeBusiness.businessName} · Site Portal` : 'Businesses & Site Portals',
    leads: 'Quote System & Auto-Emailers',
    messages: 'Direct Communication Line & Approvals',
    deliverables: 'Client Files & Uploads',
    referrals: 'Referrals & 50%-Off Rewards',
    revenue: 'Gateway & Revenue',
  };

  return (
    <div className="min-h-screen bg-[#F4F7FB] text-[#070B14] flex">
      {/* Left Sidebar */}
      <aside className="w-64 shrink-0 bg-[#0D1117] text-[#F4FAFF] flex flex-col justify-between border-r border-[#8E9BAE]/30">
        <div className="p-5 space-y-6">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/add_gaming_logo_1797324133389_183ddefb.jpg"
              alt="Aubain Design and Digital 3D metallic shield logo"
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-lg bg-[#0D1117] border border-[#8E9BAE]/55 object-cover logo-drop-glow shrink-0"
            />
            <div>
              <p className="text-sm font-extrabold leading-tight text-[#F4FAFF]">Aubain Design &amp; Digital</p>
              <p className="text-[10px] font-mono tracking-wider text-[#00E5FF] uppercase">
                OWNER PORTAL
              </p>
            </div>
          </div>

          <nav className="space-y-1.5" aria-label="Owner Portal Navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`owner-tab-${item.id}`}
                  onClick={() => {
                    setActiveTab(item.id);
                    if (item.id !== 'clients') setActiveBusinessId(null);
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#2563EB] text-white shadow-sm'
                      : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {typeof item.badge === 'number' && (
                    <span
                      className={`text-[11px] font-mono px-1.5 py-0.5 rounded-md ${
                        isActive ? 'bg-white/20 text-white' : 'bg-slate-900 text-slate-400'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-800 space-y-3">
          <div>
            <p className="text-xs font-bold text-white">{ownerUsername || 'MarleyA'}</p>
            <p className="text-[11px] text-emerald-400">Owner Session Active</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onExitToSite}
              className="inline-flex items-center justify-center gap-1 py-2 px-2.5 rounded-xl border border-slate-700 text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-900 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Website
            </button>
            <button
              type="button"
              onClick={handleOwnerLogout}
              className="inline-flex items-center justify-center gap-1 py-2 px-2.5 rounded-xl border border-slate-700 text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-900 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-slate-400 font-medium">Owner Portal</span>
            <span className="text-slate-300">/</span>
            <h1 className="font-extrabold text-[#070B14]">{pageTitleMap[activeTab]}</h1>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => fetchOverview(token)}
              disabled={loadingData}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:text-[#070B14] hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              Sync
            </button>
            <button
              type="button"
              data-testid="owner-add-business-btn"
              onClick={() => setShowAddClient(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Business
            </button>
          </div>
        </header>

        <main className="p-6 sm:p-8 max-w-7xl w-full mx-auto space-y-6">
          {actionBanner && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 flex items-center justify-between gap-3 text-emerald-900 text-sm">
              <span className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                {actionBanner}
              </span>
              <button
                type="button"
                onClick={() => setActionBanner(null)}
                className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* TAB 1: AGENCY OVERVIEW (FLAGSHIP SKIP THE SHOP ONLY, ZERO FAKE EXAMPLES) */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="rounded-3xl bg-[#070B14] text-white p-7 border border-slate-800 shadow-lg flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
                <div className="space-y-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-400">
                    <Sparkles className="w-3.5 h-3.5" />
                    Flagship Production Site
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-extrabold">Skip The Shop L.L.C.</h2>
                  <p className="text-sm text-slate-300 max-w-2xl">
                    Your flagship build at <strong className="text-sky-300">skiptheshop.site</strong>{' '}
                    is live and ready inside your Business CMS. All dummy examples have been cleared
                    so every quote inquiry, contract, business portal, and message here is 100% real.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2.5 shrink-0">
                  <button
                    type="button"
                    data-testid="open-skiptheshop-portal-btn"
                    onClick={() => {
                      setActiveTab('clients');
                      setWorkspaceInitialTab('content');
                      setActiveBusinessId('cli_skiptheshop');
                    }}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#2563EB] hover:bg-blue-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Open Skip The Shop Site Portal
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    data-testid="overview-add-built-site-btn"
                    onClick={() => {
                      setCliIsBuiltWebsite(true);
                      setCliShowInShowcase(true);
                      setCliCreatePortalLogin(true);
                      setShowAddClient(true);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Add Website &amp; Portal Login
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('leads');
                      setShowAutomationsPanel(true);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-slate-900 border border-slate-700 hover:bg-slate-800 text-slate-200 text-xs font-bold cursor-pointer"
                  >
                    <Settings2 className="w-4 h-4 text-sky-400" />
                    Configure Auto-Emailers
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                  <p className="text-xs font-semibold text-slate-500">Active Businesses</p>
                  <p className="text-3xl font-mono font-extrabold text-[#070B14] mt-1">
                    {overview?.summary.totalClients ?? 1}
                  </p>
                  <p className="text-xs text-emerald-600 font-medium mt-1">
                    {overview?.summary.liveClients ?? 1} live · Flagship active
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                  <p className="text-xs font-semibold text-slate-500">Active Monthly MRR</p>
                  <p className="text-3xl font-mono font-extrabold text-[#2563EB] mt-1">
                    {formatCurrency(overview?.summary.totalMrr ?? 50)}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">Flat $50/mo maintenance rate</p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                  <p className="text-xs font-semibold text-slate-500">Open Quote Inquiries</p>
                  <p className="text-3xl font-mono font-extrabold text-[#070B14] mt-1">
                    {overview?.summary.openLeads ?? 0}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {automations.filter((a) => a.enabled).length}/{automations.length} auto-emailers active
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                  <p className="text-xs font-semibold text-slate-500">Signed 12-Mo Contracts</p>
                  <p className="text-3xl font-mono font-extrabold text-emerald-700 mt-1">
                    {overview?.summary.signedContracts ?? 0}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {contracts.length} total contract{contracts.length === 1 ? '' : 's'} generated
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-extrabold text-[#070B14]">
                      Businesses &amp; Site Owner Portals
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('clients')}
                      className="text-xs font-bold text-[#2563EB] hover:underline cursor-pointer"
                    >
                      Manage All
                    </button>
                  </div>
                  <div className="space-y-2.5">
                    {clients.map((c) => (
                      <div
                        key={c.id}
                        className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-bold text-[#070B14]">{c.businessName}</p>
                            {c.isFlagship && (
                              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-sky-100 text-sky-800">
                                Flagship
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {c.domain} · {c.city} · {formatCurrency(c.monthlyMrr)}/mo
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveTab('clients');
                              setWorkspaceInitialTab('portal_access');
                              setActiveBusinessId(c.id);
                            }}
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:border-[#2563EB] text-[#070B14] text-xs font-bold cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5 text-[#2563EB]" />
                            {c.hasPortalPassword ? 'Login' : 'Set Login'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveTab('clients');
                              setWorkspaceInitialTab('content');
                              setActiveBusinessId(c.id);
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#070B14] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                          >
                            Open Portal
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-extrabold text-[#070B14]">
                      Inbound Quote Inquiries ({leads.length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('leads')}
                      className="text-xs font-bold text-[#2563EB] hover:underline cursor-pointer"
                    >
                      Open Quoting Desk
                    </button>
                  </div>
                  {leads.length === 0 ? (
                    <div className="py-10 px-4 text-center rounded-2xl bg-slate-50 border border-dashed border-slate-200 space-y-2">
                      <Inbox className="w-6 h-6 text-slate-400 mx-auto" />
                      <p className="text-sm font-semibold text-slate-700">
                        No quote inquiries yet — inbox is clean
                      </p>
                      <p className="text-xs text-slate-500">
                        New website quote requests and contact inquiries automatically appear here
                        and trigger your configured auto-emailers.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {leads.slice(0, 4).map((l) => (
                        <button
                          key={l.id}
                          type="button"
                          onClick={() => {
                            setSelectedLeadId(l.id);
                            setActiveTab('leads');
                          }}
                          className="w-full text-left p-4 rounded-2xl border border-slate-200 hover:border-[#2563EB] bg-slate-50/70 flex items-center justify-between gap-3 cursor-pointer"
                        >
                          <div>
                            <p className="text-sm font-bold text-[#070B14]">{l.businessName}</p>
                            <p className="text-xs text-slate-500">
                              {l.trade} · {l.baseCity} · Est. {formatCurrency(l.quotedSetup ?? l.estimatedSetup ?? 150)}
                            </p>
                          </div>
                          <span
                            className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${
                              LEAD_STATUS_META[l.status]?.className || LEAD_STATUS_META.new.className
                            }`}
                          >
                            {LEAD_STATUS_META[l.status]?.label || l.status}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: BUSINESSES & PER-BUSINESS SITE OWNER PORTAL CMS */}
          {activeTab === 'clients' &&
            (activeBusiness ? (
              <BusinessSiteWorkspace
                token={token}
                client={activeBusiness}
                siteContent={
                  siteContents[activeBusiness.id] || {
                    clientId: activeBusiness.id,
                    heroHeadline: `${activeBusiness.businessName}`,
                    heroSubheadline: '',
                    brandTagline: '',
                    accentColor: '#2563EB',
                    publicPhone: activeBusiness.phoneNumber || '',
                    publicEmail: activeBusiness.email || '',
                    serviceArea: activeBusiness.city,
                    businessHours: '',
                    promoBanner: '',
                    aboutCopy: '',
                    services: [],
                    media: [],
                    updatedAt: activeBusiness.createdAt,
                  }
                }
                deliverables={deliverables.filter((d) => d.clientId === activeBusiness.id)}
                messages={allMessages.filter(
                  (m) =>
                    m.clientId === activeBusiness.id ||
                    (activeBusiness.referralCode && m.referralCode === activeBusiness.referralCode)
                )}
                contract={
                  contracts.find(
                    (ctr) =>
                      ctr.id === activeBusiness.contractId || ctr.clientId === activeBusiness.id
                  ) || null
                }
                initialSubTab={workspaceInitialTab}
                onBack={() => setActiveBusinessId(null)}
                onRefresh={() => fetchOverview(token)}
                onBanner={showNotice}
              />
            ) : (
              <div className="space-y-5">
                <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#2563EB]">
                      Per-Business Site Owner Portals
                    </p>
                    <h2 className="text-xl font-extrabold text-[#070B14] mt-0.5">
                      Select a Business to Upload Site Content &amp; Manage Builds
                    </h2>
                    <p className="text-xs text-slate-500 mt-1">
                      Click into any business below to edit its website copy, pricing packages,
                      upload site photos/banners, deliver add-on files, and message the client
                      directly.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddClient(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#070B14] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    Add New Business
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5" data-testid="owner-businesses-grid">
                  {clients.map((client) => {
                    const sc = siteContents[client.id];
                    const mediaCount = sc?.media?.length ?? 0;
                    const serviceCount = sc?.services?.length ?? 0;
                    const delivCount = deliverables.filter((d) => d.clientId === client.id).length;
                    const stageInfo = getBuildStageDisplay({
                      buildAccepted: client.buildAccepted,
                      buildStage: client.buildStage,
                      queuePosition: client.queuePosition,
                    });
                    const selectedStage: BuildPipelineStage =
                      buildStageDrafts[client.id] ||
                      (client.buildStage && client.buildStage !== 'awaiting_acceptance'
                        ? client.buildStage
                        : 'queued');
                    const queueDraft =
                      queuePosDrafts[client.id] ?? String(client.queuePosition || 1);
                    const noteDraft = buildNoteDrafts[client.id] ?? '';
                    const isBusy = buildBusyId === client.id;

                    return (
                      <div
                        key={client.id}
                        data-testid={`owner-business-card-${client.id}`}
                        className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-lg font-extrabold text-[#070B14]">
                                  {client.businessName}
                                </h3>
                                {client.isFlagship && (
                                  <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-800 border border-sky-200">
                                    Flagship
                                  </span>
                                )}
                                <span
                                  data-testid={`business-stage-badge-${client.id}`}
                                  className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                                    stageInfo.stage === 'published'
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : stageInfo.isAccepted
                                      ? 'bg-blue-50 text-[#2563EB] border-blue-200'
                                      : 'bg-amber-50 text-amber-800 border-amber-200'
                                  }`}
                                >
                                  {stageInfo.label}
                                </span>
                              </div>
                              <p className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-2">
                                <span className="inline-flex items-center gap-1.5">
                                  <Globe className="w-3.5 h-3.5 text-[#2563EB]" />
                                  {client.domain} · {client.city}
                                </span>
                                {normalizeSafeHttpUrl(client.websiteUrl || client.domain) && (
                                  <a
                                    href={normalizeSafeHttpUrl(client.websiteUrl || client.domain)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 font-bold text-[#2563EB] hover:underline"
                                  >
                                    Visit Site
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </p>
                            </div>
                          </div>

                          {/* Onboarding, Portal Login & Showcase Badges */}
                          <div className="flex flex-wrap gap-1.5 text-[11px]">
                            <span
                              data-testid={`portal-login-badge-${client.id}`}
                              className={`px-2 py-0.5 rounded-lg border font-semibold inline-flex items-center gap-1 ${
                                client.hasPortalPassword
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-amber-50 text-amber-800 border-amber-200'
                              }`}
                            >
                              <KeyRound className="w-3 h-3" />
                              {client.hasPortalPassword
                                ? `Login Ready (${client.portalLoginEmail})`
                                : 'No Portal Password Set'}
                            </span>
                            {client.showInShowcase && (
                              <span className="px-2 py-0.5 rounded-lg bg-sky-50 text-sky-700 border border-sky-200 font-semibold">
                                Featured on Showcase
                              </span>
                            )}
                            <span
                              className={`px-2 py-0.5 rounded-lg border font-semibold ${
                                client.contractStatus === 'signed'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-slate-50 text-slate-600 border-slate-200'
                              }`}
                            >
                              Contract: {client.contractStatus === 'signed' ? 'Signed' : 'Pending'}
                            </span>
                            {client.autopayEnabled && (
                              <span className="px-2 py-0.5 rounded-lg bg-blue-50 text-[#2563EB] border border-blue-200 font-semibold">
                                Autopay: {client.cardBrand || 'Card'} •••• {client.cardLast4 || '4242'}
                              </span>
                            )}
                            {client.portalAccessUnlocked && (
                              <span className="px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 font-semibold">
                                Portal Unlocked
                              </span>
                            )}
                            {client.domainApiBillingAuthorized && (
                              <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 font-semibold">
                                URL ≤${client.domainAllowanceAnnual || INCLUDED_DOMAIN_MAX_ANNUAL}/yr + API Auth
                              </span>
                            )}
                          </div>

                          {/* Build Acceptance & 5-Stage Live Status Controls */}
                          {!client.buildAccepted ? (
                            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 space-y-2.5">
                              <p className="text-xs font-bold text-amber-950">
                                Step 4: Accept Build to Unlock Live 5-Stage Status Tracker
                              </p>
                              <div className="flex flex-wrap items-center gap-2">
                                <label className="text-[11px] font-semibold text-amber-900 flex items-center gap-1.5">
                                  Initial Queue #
                                  <input
                                    type="number"
                                    min={1}
                                    value={queueDraft}
                                    onChange={(e) =>
                                      setQueuePosDrafts((prev) => ({
                                        ...prev,
                                        [client.id]: e.target.value,
                                      }))
                                    }
                                    className="w-16 px-2 py-1 rounded-lg border border-amber-300 bg-white text-xs font-mono text-[#070B14]"
                                  />
                                </label>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  data-testid={`accept-build-btn-${client.id}`}
                                  onClick={() =>
                                    handleCentralAcceptAction(
                                      client.id,
                                      'accept_build',
                                      Math.max(1, parseInt(queueDraft, 10) || 1)
                                    )
                                  }
                                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                                >
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  {isBusy ? 'Accepting...' : 'Accept Build & Unlock Status Pipeline'}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div
                              data-testid={`build-status-panel-${client.id}`}
                              className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                                  Live Client Build Status Updater
                                </p>
                                <span className="text-[10px] font-mono text-slate-500">
                                  Step {stageInfo.stepIndex}/5
                                </span>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                                <select
                                  aria-label={`Build stage for ${client.businessName}`}
                                  data-testid={`build-stage-select-${client.id}`}
                                  value={selectedStage}
                                  onChange={(e) =>
                                    setBuildStageDrafts((prev) => ({
                                      ...prev,
                                      [client.id]: e.target.value as BuildPipelineStage,
                                    }))
                                  }
                                  className={`${
                                    selectedStage === 'queued' ? 'sm:col-span-8' : 'sm:col-span-12'
                                  } px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#070B14]`}
                                >
                                  {BUILD_PIPELINE_STAGES.map((st) => (
                                    <option key={st.id} value={st.id}>
                                      {st.label}
                                    </option>
                                  ))}
                                </select>
                                {selectedStage === 'queued' && (
                                  <input
                                    type="number"
                                    min={1}
                                    data-testid={`queue-position-input-${client.id}`}
                                    aria-label="Queue position"
                                    placeholder="Queue #"
                                    value={queueDraft}
                                    onChange={(e) =>
                                      setQueuePosDrafts((prev) => ({
                                        ...prev,
                                        [client.id]: e.target.value,
                                      }))
                                    }
                                    className="sm:col-span-4 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-mono text-[#070B14]"
                                  />
                                )}
                              </div>
                              <div className="flex gap-2">
                                <input
                                  type="text"
                                  data-testid={`build-status-note-${client.id}`}
                                  placeholder="Optional live update note shown in client portal..."
                                  value={noteDraft}
                                  onChange={(e) =>
                                    setBuildNoteDrafts((prev) => ({
                                      ...prev,
                                      [client.id]: e.target.value,
                                    }))
                                  }
                                  className="flex-1 px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs text-[#070B14]"
                                />
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  data-testid={`save-build-status-btn-${client.id}`}
                                  onClick={() =>
                                    handleUpdateBuildPipeline(
                                      client.id,
                                      selectedStage,
                                      queueDraft,
                                      noteDraft
                                    )
                                  }
                                  className="px-3.5 py-1.5 rounded-xl bg-[#070B14] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0"
                                >
                                  {isBusy ? 'Saving...' : 'Update Status'}
                                </button>
                              </div>
                              {client.buildStatusNote && (
                                <p className="text-[11px] text-slate-600">
                                  Latest note: <em>{client.buildStatusNote}</em>
                                </p>
                              )}
                            </div>
                          )}

                          <div className="grid grid-cols-3 gap-2.5 text-center">
                            <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
                              <p className="text-[10px] text-slate-500 font-semibold">Services</p>
                              <p className="text-sm font-mono font-extrabold text-[#070B14]">
                                {serviceCount}
                              </p>
                            </div>
                            <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
                              <p className="text-[10px] text-slate-500 font-semibold">Site Media</p>
                              <p className="text-sm font-mono font-extrabold text-[#2563EB]">
                                {mediaCount}
                              </p>
                            </div>
                            <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
                              <p className="text-[10px] text-slate-500 font-semibold">Vault Files</p>
                              <p className="text-sm font-mono font-extrabold text-emerald-700">
                                {delivCount}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
                          <button
                            type="button"
                            data-testid={`open-business-portal-${client.id}`}
                            onClick={() => {
                              setWorkspaceInitialTab('content');
                              setActiveBusinessId(client.id);
                            }}
                            className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold transition-colors cursor-pointer"
                          >
                            Open Site Portal
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            data-testid={`manage-portal-login-${client.id}`}
                            onClick={() => {
                              setWorkspaceInitialTab('portal_access');
                              setActiveBusinessId(client.id);
                            }}
                            className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3.5 rounded-xl border border-slate-300 hover:border-[#2563EB] bg-white text-[#070B14] text-xs font-bold transition-colors cursor-pointer"
                            title="Set or update Client Portal login & password"
                          >
                            <KeyRound className="w-3.5 h-3.5 text-[#2563EB]" />
                            {client.hasPortalPassword ? 'Login' : 'Set Login'}
                          </button>
                          {!client.isFlagship && (
                            <button
                              type="button"
                              onClick={() => handleDeleteClient(client.id)}
                              className="p-2.5 rounded-xl border border-slate-200 text-slate-400 hover:text-red-600 hover:border-red-200 cursor-pointer"
                              title="Remove business"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}

          {/* TAB 3: QUOTES, DETAILED INQUIRIES, AUTO-EMAILERS & AUTOMATED 12-MO CONTRACT */}
          {activeTab === 'leads' && (
            <div className="space-y-6">
              {/* Auto-Emailer Bar */}
              <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm">
                <div className="px-6 py-4 flex flex-wrap items-center justify-between gap-3 bg-[#070B14] text-white">
                  <div className="flex items-center gap-2.5">
                    <Mail className="w-5 h-5 text-sky-400" />
                    <div>
                      <h2 className="text-base font-extrabold">
                        Skip-The-Shop Style Quoting &amp; Auto-Emailer Engine
                      </h2>
                      <p className="text-xs text-slate-300">
                        {overview?.emailProviderConfigured
                          ? 'Live Email API Connected — Auto-emailers dispatch automatically.'
                          : 'Auto-emailers log & render automatically (connect RESEND_API_KEY in Secrets for live inbox delivery, or open 1-click mailto).'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="toggle-auto-emailers-btn"
                    onClick={() => setShowAutomationsPanel((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-[#070B14] text-xs font-bold cursor-pointer"
                  >
                    <Settings2 className="w-3.5 h-3.5" />
                    {showAutomationsPanel ? 'Hide Auto-Emailers' : `Configure Auto-Emailers (${automations.filter((a) => a.enabled).length} On)`}
                  </button>
                </div>

                {showAutomationsPanel && (
                  <div
                    className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 border-t border-slate-200"
                    data-testid="auto-emailers-panel"
                  >
                    {automations.map((rule) => {
                      const isEditing = editingRuleId === rule.id;
                      return (
                        <div
                          key={rule.id}
                          className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <h3 className="text-sm font-extrabold text-[#070B14]">{rule.name}</h3>
                              <p className="text-xs text-slate-500 mt-0.5">{rule.description}</p>
                            </div>
                            <button
                              type="button"
                              data-testid={`toggle-rule-${rule.id}`}
                              onClick={() => handleToggleAutomation(rule)}
                              className={`px-3 py-1 rounded-full text-[11px] font-bold border cursor-pointer shrink-0 ${
                                rule.enabled
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-slate-100 text-slate-500 border-slate-200'
                              }`}
                            >
                              {rule.enabled ? 'ON · Auto' : 'OFF'}
                            </button>
                          </div>

                          {isEditing ? (
                            <div className="space-y-2.5 pt-2 border-t border-slate-100">
                              <input
                                type="text"
                                value={ruleSubjectDraft}
                                onChange={(e) => setRuleSubjectDraft(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-[#070B14]"
                                placeholder="Email subject template"
                              />
                              <textarea
                                rows={4}
                                value={ruleBodyDraft}
                                onChange={(e) => setRuleBodyDraft(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-[#070B14] font-mono"
                              />
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditingRuleId(null)}
                                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSaveAutomationTemplate(rule.id)}
                                  className="px-3.5 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-bold cursor-pointer"
                                >
                                  Save Template
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                              <p className="text-[11px] text-slate-500 truncate">
                                Subject: <strong className="text-slate-700">{rule.subjectTemplate}</strong>
                              </p>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingRuleId(rule.id);
                                  setRuleSubjectDraft(rule.subjectTemplate);
                                  setRuleBodyDraft(rule.bodyTemplate);
                                }}
                                className="text-xs font-bold text-[#2563EB] hover:underline shrink-0 cursor-pointer"
                              >
                                Edit Template
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Leads Master-Detail Quoting Desk */}
              {leads.length === 0 ? (
                <div
                  className="bg-white rounded-3xl border border-dashed border-slate-300 p-12 text-center space-y-3"
                  data-testid="empty-leads-state"
                >
                  <Inbox className="w-10 h-10 text-slate-400 mx-auto" />
                  <h3 className="text-lg font-extrabold text-[#070B14]">
                    No Inbound Quote Inquiries Yet
                  </h3>
                  <p className="text-sm text-slate-500 max-w-lg mx-auto">
                    All dummy leads have been removed. When a customer submits the detailed Project
                    Quote Inquiry form on the Pricing page (or Contact Us), their full project
                    details appear here for quoting, auto-emails, proposal acceptance, and automated
                    12-month contract e-signatures.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Lead List */}
                  <div className="lg:col-span-4 space-y-3">
                    {leads.map((lead) => {
                      const active = selectedLead?.id === lead.id;
                      const meta = LEAD_STATUS_META[lead.status] || LEAD_STATUS_META.new;
                      return (
                        <button
                          key={lead.id}
                          type="button"
                          data-testid={`lead-row-${lead.id}`}
                          onClick={() => setSelectedLeadId(lead.id)}
                          className={`w-full text-left p-4 rounded-2xl border transition-all cursor-pointer ${
                            active
                              ? 'bg-[#070B14] text-white border-[#070B14] shadow-md'
                              : 'bg-white text-[#070B14] border-slate-200 hover:border-[#2563EB]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-extrabold">{lead.businessName}</p>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${
                                active
                                  ? 'bg-sky-500/20 text-sky-300 border-sky-400/30'
                                  : meta.className
                              }`}
                            >
                              {meta.label}
                            </span>
                          </div>
                          <p className={`text-xs mt-1 ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                            {lead.contactName || lead.contact} · {lead.baseCity}
                          </p>
                          <p className={`text-[11px] font-mono mt-2 ${active ? 'text-sky-300' : 'text-[#2563EB]'}`}>
                            Est. {formatCurrency(lead.quotedSetup ?? lead.estimatedSetup ?? 150)} setup ·{' '}
                            {formatCurrency(lead.quotedMonthly ?? lead.estimatedMonthly ?? 149)}/mo
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {/* Lead Detail: Quote Builder + Proposal Link + Communications + Contract */}
                  {selectedLead && (
                    <div className="lg:col-span-8 space-y-5">
                      <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-5">
                        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100">
                          <div>
                            <h3 className="text-xl font-extrabold text-[#070B14]">
                              {selectedLead.businessName}
                            </h3>
                            <p className="text-xs text-slate-500 mt-1">
                              {selectedLead.contactName && <strong>{selectedLead.contactName} · </strong>}
                              {selectedLead.email || selectedLead.contact}
                              {selectedLead.phone && ` · ${selectedLead.phone}`} · {selectedLead.trade} ·{' '}
                              {selectedLead.baseCity}
                            </p>
                            {selectedLead.referralCode && (
                              <p className="text-xs font-bold text-emerald-700 mt-1">
                                Referred using code: <span className="font-mono">{selectedLead.referralCode}</span>
                              </p>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {selectedLead.proposalToken && (
                              <>
                                <button
                                  type="button"
                                  data-testid="copy-proposal-link-btn"
                                  onClick={() => copyProposalLink(selectedLead.proposalToken!)}
                                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-[#070B14] hover:border-[#2563EB] cursor-pointer"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                  {copiedUrl === selectedLead.proposalToken
                                    ? 'Copied Link!'
                                    : 'Copy Proposal Link'}
                                </button>
                                <a
                                  href={`/#proposal/${selectedLead.proposalToken}`}
                                  data-testid="open-proposal-link"
                                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-blue-200 bg-blue-50 text-xs font-bold text-[#2563EB]"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                  Open Proposal Page
                                </a>
                              </>
                            )}
                            {selectedLead.status !== 'converted' && (
                              <button
                                type="button"
                                data-testid="convert-lead-to-business-btn"
                                onClick={() => handleConvertLeadToClient(selectedLead.id)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Accept &amp; Open Business Portal
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Detailed Scope submitted by customer */}
                        {(selectedLead.scopeDetails ||
                          selectedLead.currentWebsite ||
                          selectedLead.targetTimeline) && (
                          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                            <p className="font-bold uppercase tracking-wider text-slate-500">
                              Customer Inquiry Scope
                            </p>
                            {selectedLead.scopeDetails && (
                              <p className="text-sm text-[#070B14] whitespace-pre-wrap">
                                {selectedLead.scopeDetails}
                              </p>
                            )}
                            <div className="flex flex-wrap gap-4 text-slate-500 pt-1">
                              {selectedLead.currentWebsite && (
                                <span>Current Site: {selectedLead.currentWebsite}</span>
                              )}
                              {selectedLead.targetTimeline && (
                                <span>Target Launch: {selectedLead.targetTimeline}</span>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Quote & Proposal Builder Form */}
                        <form onSubmit={handleSendProposalQuote} className="space-y-4">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-xs font-bold text-slate-700 mb-1">
                                Quoted Plan
                              </label>
                              <select
                                value={quotePlanId}
                                onChange={(e) => {
                                  const nextPlan = e.target.value as PlanId;
                                  setQuotePlanId(nextPlan);
                                  const t = calculateCheckoutTotals({
                                    planId: nextPlan,
                                    addonIds: quoteAddons,
                                  });
                                  setQuoteSetupInput(String(t.dueToday));
                                  setQuoteMonthlyInput(String(t.monthlyAmount));
                                }}
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white text-[#070B14]"
                              >
                                <option value="growth_plan">12-Month Growth Plan ($150 Setup + $149/mo)</option>
                                <option value="outright_build">The Outright Build ($50/mo Opt.)</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-xs font-bold text-slate-700 mb-1">
                                Quoted Setup + Add-Ons ($)
                              </label>
                              <input
                                type="number"
                                value={quoteSetupInput}
                                onChange={(e) => setQuoteSetupInput(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono text-[#070B14]"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-bold text-slate-700 mb-1">
                                Quoted Monthly ($/mo)
                              </label>
                              <input
                                type="number"
                                value={quoteMonthlyInput}
                                onChange={(e) => setQuoteMonthlyInput(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono text-[#070B14]"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1.5">
                              Included Add-Ons
                            </label>
                            <div className="flex flex-wrap gap-2">
                              {PACKAGE_ADDONS.map((addon) => {
                                const checked = quoteAddons.includes(addon.id);
                                return (
                                  <button
                                    key={addon.id}
                                    type="button"
                                    onClick={() => {
                                      const next = checked
                                        ? quoteAddons.filter((id) => id !== addon.id)
                                        : [...quoteAddons, addon.id];
                                      setQuoteAddons(next);
                                      const t = calculateCheckoutTotals({
                                        planId: quotePlanId,
                                        addonIds: next,
                                      });
                                      setQuoteSetupInput(String(t.dueToday));
                                      setQuoteMonthlyInput(String(t.monthlyAmount));
                                    }}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                                      checked
                                        ? 'bg-[#2563EB] text-white border-[#2563EB]'
                                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300'
                                    }`}
                                  >
                                    {addon.shortName} (+${addon.price})
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                              Proposal Deliverables &amp; Quote Notes (Shown to Customer)
                            </label>
                            <textarea
                              rows={2}
                              value={quoteNotesInput}
                              onChange={(e) => setQuoteNotesInput(e.target.value)}
                              placeholder="Detail custom quoting rules, mileage math, integrations, or turnaround milestones..."
                              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs text-[#070B14]"
                            />
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5">
                            <button
                              type="submit"
                              disabled={sendingQuote}
                              data-testid="send-proposal-quote-btn"
                              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                            >
                              <Send className="w-3.5 h-3.5" />
                              {sendingQuote ? 'Sending...' : 'Save & Email Quote Summary'}
                            </button>
                            <button
                              type="button"
                              data-testid="send-contract-invite-btn"
                              onClick={() => handleSendContractInvite(selectedLead.id)}
                              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#070B14] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                            >
                              <FileSignature className="w-3.5 h-3.5 text-sky-400" />
                              Send Contract, Autopay &amp; Login Invite
                            </button>
                          </div>
                          <p className="text-[11px] text-slate-500">
                            When the customer has no remaining questions, click{' '}
                            <strong>Send Contract, Autopay &amp; Login Invite</strong> to email them
                            the private onboarding link explaining required Square Autopay, that only
                            the initial $150 setup fee (and Priority Express, if selected) is
                            non-refundable, included URL (up to ${INCLUDED_DOMAIN_MAX_ANNUAL}/yr)
                            with domain renewal / API billing authorization, and Client Portal login
                            creation.
                          </p>
                        </form>
                      </div>

                      {/* Inquiry Communication Log & Direct Q&A Reply */}
                      <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
                        <h4 className="text-sm font-extrabold text-[#070B14] flex items-center gap-2">
                          <Mail className="w-4 h-4 text-[#2563EB]" />
                          Step 2: Reply to Questions &amp; Communication Log (
                          {selectedLead.communications?.length || 0})
                        </h4>

                        <form onSubmit={handleSendLeadCommunication} className="space-y-2.5 p-4 rounded-2xl bg-slate-50 border border-slate-200">
                          <input
                            type="text"
                            data-testid="lead-comm-subject"
                            placeholder="Reply subject (e.g. Answers to your project questions)..."
                            value={commSubject}
                            onChange={(e) => setCommSubject(e.target.value)}
                            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs text-[#070B14]"
                          />
                          <textarea
                            rows={2}
                            data-testid="lead-comm-body"
                            placeholder="Reply with answers to any questions before sending the contract, autopay & login invite..."
                            value={commBody}
                            onChange={(e) => setCommBody(e.target.value)}
                            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs text-[#070B14]"
                          />
                          <div className="flex justify-end">
                            <button
                              type="submit"
                              data-testid="lead-comm-send-btn"
                              disabled={sendingComm || !commSubject.trim() || !commBody.trim()}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#070B14] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                            >
                              <Send className="w-3.5 h-3.5" />
                              Send Q&amp;A Reply
                            </button>
                          </div>
                        </form>

                        <div className="space-y-2.5 max-h-72 overflow-y-auto">
                          {(selectedLead.communications || []).map((c) => (
                            <div
                              key={c.id}
                              className="p-3.5 rounded-2xl border border-slate-200 bg-white space-y-1"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-xs font-extrabold text-[#070B14]">{c.subject}</p>
                                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                                  {c.channel === 'auto_email'
                                    ? 'Auto-Emailer'
                                    : c.channel === 'client_action'
                                    ? 'Client Action'
                                    : 'Owner Email'}{' '}
                                  · {c.createdAt}
                                </span>
                              </div>
                              <p className="text-xs text-slate-600 whitespace-pre-wrap">{c.body}</p>
                              {c.to && c.to.includes('@') && (
                                <a
                                  href={`mailto:${encodeURIComponent(c.to)}?subject=${encodeURIComponent(
                                    c.subject
                                  )}&body=${encodeURIComponent(c.body)}`}
                                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#2563EB] hover:underline pt-1"
                                >
                                  Open in Mail App →
                                </a>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: DIRECT COMMUNICATION LINE & APPROVALS */}
          {activeTab === 'messages' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-4 bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400 px-2 pt-1">
                  Business Threads ({clients.length})
                </p>
                {clients.map((c) => {
                  const active = selectedThreadClient?.id === c.id;
                  const threadCount = allMessages.filter((m) => m.clientId === c.id).length;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedThreadClientId(c.id)}
                      className={`w-full text-left p-3.5 rounded-2xl transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#070B14] text-white'
                          : 'bg-slate-50 text-[#070B14] hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-bold truncate">{c.businessName}</p>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-400">
                          {threadCount}
                        </span>
                      </div>
                      <p className={`text-xs mt-0.5 ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                        {c.domain} · {c.buildAccepted ? 'Build Accepted' : 'In Progress'}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="lg:col-span-8 bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm flex flex-col">
                {selectedThreadClient && (
                  <>
                    <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-base font-extrabold text-[#070B14]">
                          {selectedThreadClient.businessName}
                        </h3>
                        <p className="text-xs text-slate-500">
                          {selectedThreadClient.domain} · Direct Client Line
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('clients');
                            setActiveBusinessId(selectedThreadClient.id);
                          }}
                          className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-[#070B14] hover:border-[#2563EB] cursor-pointer"
                        >
                          Open Site CMS
                        </button>
                        {!selectedThreadClient.customerAccepted && (
                          <button
                            type="button"
                            onClick={() =>
                              handleCentralAcceptAction(selectedThreadClient.id, 'accept_customer')
                            }
                            className="px-3 py-1.5 rounded-xl bg-sky-600 text-white text-xs font-bold cursor-pointer"
                          >
                            Accept Customer
                          </button>
                        )}
                        {!selectedThreadClient.buildAccepted && (
                          <button
                            type="button"
                            onClick={() =>
                              handleCentralAcceptAction(selectedThreadClient.id, 'accept_build')
                            }
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                          >
                            Accept Build &amp; Launch
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="p-6 space-y-3 flex-1 min-h-[320px] max-h-[440px] overflow-y-auto bg-slate-50/40">
                      {selectedThreadMessages.map((m) => {
                        const isOwner = m.senderRole === 'owner';
                        const isSystem = m.senderRole === 'system';
                        return (
                          <div
                            key={m.id}
                            className={`flex ${
                              isSystem
                                ? 'justify-center'
                                : isOwner
                                ? 'justify-end'
                                : 'justify-start'
                            }`}
                          >
                            <div
                              className={`max-w-lg rounded-2xl px-4 py-3 text-sm ${
                                isSystem
                                  ? 'bg-sky-50 border border-sky-200 text-slate-700 text-xs'
                                  : isOwner
                                  ? 'bg-[#070B14] text-white'
                                  : 'bg-white border border-slate-200 text-[#070B14]'
                              }`}
                            >
                              <p className="text-[11px] opacity-75 font-bold mb-1">
                                {m.senderName} · {m.createdAt}
                              </p>
                              <p className="whitespace-pre-wrap">{m.body}</p>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <form
                      onSubmit={handleSendCentralDirectMessage}
                      className="p-4 border-t border-slate-200 bg-white flex gap-3"
                    >
                      <input
                        type="text"
                        placeholder={`Send a direct message to ${selectedThreadClient.businessName}...`}
                        value={directReplyText}
                        onChange={(e) => setDirectReplyText(e.target.value)}
                        className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 text-sm text-[#070B14]"
                      />
                      <button
                        type="submit"
                        disabled={sendingDirectReply || !directReplyText.trim()}
                        className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-bold cursor-pointer disabled:opacity-50"
                      >
                        <Send className="w-4 h-4" />
                        Send
                      </button>
                    </form>
                  </>
                )}
              </div>
            </div>
          )}

          {/* TAB 5: CLIENT FILES & DELIVERABLE UPLOADS */}
          {activeTab === 'deliverables' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={handleUploadDeliverable}
                className="lg:col-span-5 bg-white rounded-3xl border-2 border-[#070B14] overflow-hidden shadow-sm"
              >
                <div className="bg-[#070B14] text-white p-5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
                    <FolderUp className="w-3.5 h-3.5" />
                    Deliver Product to Client Account
                  </p>
                  <h2 className="text-lg font-extrabold mt-0.5">Upload Client Design or Bundle</h2>
                </div>
                <div className="p-5 space-y-4">
                  <p className="text-xs text-slate-600">
                    Upload finished business cards, QR codes, social media bundles, 3D logos, or
                    flyers. Files appear immediately inside ONLY that client&apos;s{' '}
                    <strong>My Account → My Files &amp; Products</strong> vault.
                  </p>
                  {uploadError && (
                    <p className="text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                      {uploadError}
                    </p>
                  )}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Select Business Account *
                    </label>
                    <select
                      data-testid="owner-upload-client-select"
                      value={uploadClientId}
                      onChange={(e) => setUploadClientId(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white text-[#070B14]"
                    >
                      {clients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.businessName} {c.referralCode ? `(${c.referralCode})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Product Category *
                    </label>
                    <select
                      data-testid="owner-upload-category-select"
                      value={uploadCategory}
                      onChange={(e) => setUploadCategory(e.target.value as DeliverableCategory)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white text-[#070B14]"
                    >
                      {DELIVERABLE_CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Product Title *
                    </label>
                    <input
                      type="text"
                      data-testid="owner-upload-title"
                      placeholder="e.g., Spring Instagram Launch Bundle or Print Business Cards"
                      value={uploadTitle}
                      onChange={(e) => setUploadTitle(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-[#070B14]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Choose File (PNG, JPG, WEBP, SVG, PDF, or ZIP · Max 5 MB) *
                    </label>
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp,.svg,.pdf,.zip"
                      onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                      className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-[#070B14] file:text-white cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Delivery Notes (Optional)
                    </label>
                    <textarea
                      rows={2}
                      data-testid="owner-upload-notes"
                      placeholder="Print specs, sizing, or instructions for your client..."
                      value={uploadNotes}
                      onChange={(e) => setUploadNotes(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-[#070B14]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={uploadingDeliverable}
                    data-testid="owner-upload-submit"
                    className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-bold cursor-pointer disabled:opacity-50"
                  >
                    <Upload className="w-4 h-4" />
                    {uploadingDeliverable ? 'Uploading...' : 'Upload to Client Account'}
                  </button>
                </div>
              </form>

              <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-extrabold text-[#070B14]">
                      Uploaded Client Products ({filteredDeliverables.length})
                    </h3>
                    <p className="text-xs text-slate-500">
                      Each file is strictly isolated to its assigned business account.
                    </p>
                  </div>
                  <select
                    value={deliverableFilterClient}
                    onChange={(e) => setDeliverableFilterClient(e.target.value)}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold bg-white text-[#070B14]"
                  >
                    <option value="all">All Businesses</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.businessName}
                      </option>
                    ))}
                  </select>
                </div>

                {filteredDeliverables.length === 0 ? (
                  <p className="text-sm text-slate-500 py-12 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                    No client add-on files uploaded yet. Upload a business card design, QR pack, or
                    social bundle on the left.
                  </p>
                ) : (
                  <div className="space-y-3" data-testid="owner-deliverables-list">
                    {filteredDeliverables.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-start justify-between gap-4 p-4 rounded-2xl border border-slate-200"
                      >
                        <div className="flex items-start gap-3.5 min-w-0">
                          {isPreviewableImageMime(item.mimeType) ? (
                            <img
                              src={item.fileUrl}
                              alt={item.title}
                              className="w-14 h-12 rounded-xl object-cover bg-[#070B14] border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-14 h-12 rounded-xl bg-[#070B14] text-sky-400 flex items-center justify-center shrink-0">
                              <FolderUp className="w-5 h-5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[#070B14]">{item.title}</p>
                            <p className="text-xs text-slate-600">
                              Client: <strong>{item.clientName}</strong> · Code{' '}
                              <span className="font-mono font-bold">{item.referralCode}</span> ·{' '}
                              {getDeliverableCategoryLabel(item.category)}
                            </p>
                            <p className="text-[11px] font-mono text-slate-400">
                              {item.fileName} · {formatFileSize(item.fileSizeBytes)} · {item.createdAt}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <a
                            href={`${item.fileUrl}?download=1&name=${encodeURIComponent(item.fileName)}`}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-[#070B14] hover:border-[#2563EB]"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Download
                          </a>
                          <button
                            type="button"
                            onClick={() => handleDeleteDeliverable(item.id)}
                            className="p-2 rounded-xl border border-slate-200 text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 6: REFERRALS & 50%-OFF MAINTENANCE REWARDS */}
          {activeTab === 'referrals' && (
            <div className="space-y-5">
              <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
                <h2 className="text-lg font-extrabold text-[#070B14]">
                  Client Referral Rewards — 50% OFF a Month of Maintenance ($25 instead of $50)
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Referrers earn a 50%-off maintenance coupon (<code>MAINT50-XXXX</code>) ONLY after
                  their referred customer submits a quote with their code, signs up, and has their
                  site build accepted by you.
                </p>
              </div>

              {referrals.length === 0 ? (
                <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-12 text-center space-y-2">
                  <Gift className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="text-sm font-bold text-slate-700">No tracked referrals yet</p>
                  <p className="text-xs text-slate-500">
                    When a new lead submits a quote using a client&apos;s referral code (e.g.,{' '}
                    <code>MA1900</code>), it appears here automatically.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {referrals.map((ref) => (
                    <div
                      key={ref.id}
                      className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4"
                    >
                      <div>
                        <p className="text-sm font-extrabold text-[#070B14]">
                          {ref.referredBusinessName}
                        </p>
                        <p className="text-xs text-slate-500">
                          Referrer Code: <strong className="font-mono">{ref.referralCode}</strong> ·{' '}
                          {ref.createdAt}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {!ref.signedUp && (
                          <button
                            type="button"
                            onClick={() =>
                              handleMarkReferralSignedUp(ref.id, ref.referredBusinessName)
                            }
                            className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
                          >
                            1. Mark Signed Up
                          </button>
                        )}
                        {ref.signedUp && !ref.couponIssued && (
                          <button
                            type="button"
                            onClick={() =>
                              handleAcceptReferralBuild(ref.id, ref.referredBusinessName)
                            }
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Accept Build &amp; Grant 50% Off Month
                          </button>
                        )}
                        {ref.couponIssued && (
                          <span className="px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                            50% Off Coupon Issued
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {coupons.length > 0 && (
                <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-3">
                  <h3 className="text-sm font-extrabold text-[#070B14]">
                    Issued 50%-Off Maintenance Coupons ({coupons.length})
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {coupons.map((c) => (
                      <div
                        key={c.id}
                        className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between"
                      >
                        <div>
                          <p className="text-sm font-mono font-extrabold text-[#070B14]">{c.code}</p>
                          <p className="text-xs text-slate-500">
                            For {c.referralCode} · 50% off ($25 vs $50) · {c.referredBusinessName}
                          </p>
                        </div>
                        <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-blue-50 text-[#2563EB]">
                          {c.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 7: GATEWAY & REVENUE */}
          {activeTab === 'revenue' && (
            <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-extrabold text-[#070B14]">
                    Gateway &amp; Revenue Ledger ({transactions.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Provider: <strong className="uppercase">Square</strong> ({overview?.gatewayMode || 'sandbox'}) ·
                    Maintenance simplified to flat ${MAINTENANCE_MONTHLY_RATE}/mo across all plans
                  </p>
                </div>
              </div>
              <div className="space-y-2.5">
                {transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="p-4 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-extrabold text-[#070B14]">{tx.businessName}</p>
                      <p className="text-xs text-slate-500">
                        {tx.planName} · {tx.billingEmail} · {tx.cardBrand} •••• {tx.cardLast4} ·{' '}
                        {tx.createdAt}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-mono font-extrabold text-[#070B14]">
                        {formatCurrency(tx.amount)} paid
                      </p>
                      <p className="text-xs font-mono text-emerald-700">
                        {formatCurrency(tx.monthlyAmount)}/mo recurring
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* ADD BUSINESS / BUILT WEBSITE & PORTAL LOGIN MODAL */}
      {showAddClient && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          data-testid="add-business-modal"
        >
          <form
            onSubmit={handleAddClient}
            className="w-full max-w-xl bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="bg-[#070B14] text-white px-6 py-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold">Add Business, Built Website &amp; Portal Login</h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Add another website you built or onboard a new client with its own portal login &amp; password.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddClient(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
              {cliError && (
                <p
                  data-testid="add-business-error"
                  className="text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2"
                >
                  {cliError}
                </p>
              )}

              {/* Built Website vs New Onboarding Mode Toggle */}
              <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-100 border border-slate-200">
                <button
                  type="button"
                  data-testid="add-biz-mode-built"
                  onClick={() => {
                    setCliIsBuiltWebsite(true);
                    setCliShowInShowcase(true);
                  }}
                  className={`py-2 px-3 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    cliIsBuiltWebsite
                      ? 'bg-[#070B14] text-white shadow-sm'
                      : 'text-slate-600 hover:text-[#070B14]'
                  }`}
                >
                  Website I Built (Live)
                </button>
                <button
                  type="button"
                  data-testid="add-biz-mode-onboarding"
                  onClick={() => {
                    setCliIsBuiltWebsite(false);
                    setCliShowInShowcase(false);
                  }}
                  className={`py-2 px-3 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    !cliIsBuiltWebsite
                      ? 'bg-[#070B14] text-white shadow-sm'
                      : 'text-slate-600 hover:text-[#070B14]'
                  }`}
                >
                  New Client Onboarding
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Business Name *</label>
                  <input
                    type="text"
                    data-testid="add-biz-name"
                    value={cliBiz}
                    onChange={(e) => setCliBiz(e.target.value)}
                    placeholder="e.g., Canyon Peak Detailing"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-[#070B14]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Live Website URL / Domain {cliIsBuiltWebsite ? '*' : ''}
                  </label>
                  <input
                    type="text"
                    data-testid="add-biz-website"
                    value={cliDomain}
                    onChange={(e) => setCliDomain(e.target.value)}
                    placeholder="https://mybuiltwebsite.com"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-[#070B14]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Base City *</label>
                  <input
                    type="text"
                    data-testid="add-biz-city"
                    value={cliCity}
                    onChange={(e) => setCliCity(e.target.value)}
                    placeholder="Salt Lake City, UT"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-[#070B14]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Owner / Contact Name</label>
                  <input
                    type="text"
                    value={cliContactName}
                    onChange={(e) => setCliContactName(e.target.value)}
                    placeholder="Jordan Vance"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-[#070B14]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Industry</label>
                  <select
                    value={cliTrade}
                    onChange={(e) => setCliTrade(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white text-[#070B14]"
                  >
                    {BUSINESS_TYPE_OPTIONS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Contact Email</label>
                  <input
                    type="email"
                    value={cliEmail}
                    onChange={(e) => setCliEmail(e.target.value)}
                    placeholder="owner@business.com"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-[#070B14]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Phone</label>
                  <input
                    type="text"
                    value={cliPhone}
                    onChange={(e) => setCliPhone(e.target.value)}
                    placeholder="(801) 555-0199"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-[#070B14]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    External Site Admin / Owner Portal URL (Optional)
                  </label>
                  <input
                    type="text"
                    data-testid="add-biz-external-portal"
                    value={cliExternalPortalUrl}
                    onChange={(e) => setCliExternalPortalUrl(e.target.value)}
                    placeholder="https://mybuiltwebsite.com/#owner (optional 1-click portal link)"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-[#070B14]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Plan</label>
                  <select
                    value={cliPlan}
                    onChange={(e) => setCliPlan(e.target.value as PlanId)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white text-[#070B14]"
                  >
                    <option value="outright_build">{PLANS.outright_build.name} ($1,200 · 1st Mo Free → $50/mo)</option>
                    <option value="growth_plan">{PLANS.growth_plan.name} ($150 + $149/mo · 12-Mo → $50/mo)</option>
                  </select>
                </div>
              </div>

              {/* Client Portal Login & Password Setup */}
              <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200 space-y-3">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="text-xs font-extrabold text-[#070B14] flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4 text-[#2563EB]" />
                    Create Client Portal Login &amp; Password
                  </span>
                  <input
                    type="checkbox"
                    data-testid="add-biz-create-login-toggle"
                    checked={cliCreatePortalLogin}
                    onChange={(e) => setCliCreatePortalLogin(e.target.checked)}
                    className="rounded border-slate-300 text-[#2563EB]"
                  />
                </label>
                {cliCreatePortalLogin && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Portal Login Email *
                      </label>
                      <input
                        type="email"
                        data-testid="add-biz-portal-email"
                        value={cliPortalEmail}
                        onChange={(e) => setCliPortalEmail(e.target.value)}
                        placeholder={cliEmail || 'login@yourbusiness.com'}
                        className="w-full px-3 py-2 rounded-xl border border-blue-200 bg-white text-xs text-[#070B14]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Portal Password (8+ chars) *
                      </label>
                      <div className="relative">
                        <input
                          type={cliShowPassword ? 'text' : 'password'}
                          data-testid="add-biz-portal-password"
                          value={cliPortalPassword}
                          onChange={(e) => setCliPortalPassword(e.target.value)}
                          placeholder="Min 8 characters"
                          autoComplete="new-password"
                          className="w-full px-3 py-2 pr-8 rounded-xl border border-blue-200 bg-white text-xs text-[#070B14]"
                        />
                        <button
                          type="button"
                          onClick={() => setCliShowPassword((p) => !p)}
                          aria-label={cliShowPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          {cliShowPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Confirm Password *
                      </label>
                      <input
                        type={cliShowPassword ? 'text' : 'password'}
                        data-testid="add-biz-portal-confirm-password"
                        value={cliPortalConfirmPassword}
                        onChange={(e) => setCliPortalConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        autoComplete="new-password"
                        className="w-full px-3 py-2 rounded-xl border border-blue-200 bg-white text-xs text-[#070B14]"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Public Case Studies Showcase Option */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="text-xs font-extrabold text-[#070B14] flex items-center gap-1.5">
                    <Globe className="w-4 h-4 text-[#2563EB]" />
                    Feature Website on Public Case Studies Page
                  </span>
                  <input
                    type="checkbox"
                    data-testid="add-biz-showcase-toggle"
                    checked={cliShowInShowcase}
                    onChange={(e) => setCliShowInShowcase(e.target.checked)}
                    className="rounded border-slate-300 text-[#2563EB]"
                  />
                </label>
                {cliShowInShowcase && (
                  <div className="space-y-2">
                    <textarea
                      rows={2}
                      data-testid="add-biz-showcase-summary"
                      value={cliShowcaseSummary}
                      onChange={(e) => setCliShowcaseSummary(e.target.value)}
                      placeholder="Short summary of what you built for this website (shown on Case Studies page)..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-[#070B14]"
                    />
                    <textarea
                      rows={2}
                      data-testid="add-biz-showcase-highlights"
                      value={cliShowcaseHighlights}
                      onChange={(e) => setCliShowcaseHighlights(e.target.value)}
                      placeholder={'Key built features (one per line):\nInstant quote calculator\nCustom booking calendar'}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-[#070B14]"
                    />
                  </div>
                )}
              </div>

              <textarea
                rows={2}
                value={cliNotes}
                onChange={(e) => setCliNotes(e.target.value)}
                placeholder="Internal build notes or custom intake requirements..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-[#070B14]"
              />
              <button
                type="submit"
                data-testid="add-business-submit-btn"
                className="w-full py-3 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-bold cursor-pointer"
              >
                {cliIsBuiltWebsite
                  ? 'Add Built Website & Portal Login'
                  : 'Create Business & Open Site Portal'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

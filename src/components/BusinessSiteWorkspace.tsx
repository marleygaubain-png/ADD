import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileSignature,
  FolderUp,
  Globe,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Lock,
  MessageSquare,
  Plus,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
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
import { MAINTENANCE_MONTHLY_RATE, PACKAGE_ADDONS_MAP, formatCurrency } from '../lib/pricing';
import { SITE_MEDIA_CATEGORIES } from '../lib/quoteAutomation';
import {
  normalizeSafeHttpUrl,
  validatePortalLoginCredentials,
} from '../lib/businessPortal';
import type {
  AgencyClient,
  BuildPipelineStage,
  ClientDeliverable,
  ClientSiteContent,
  ClientSiteService,
  DeliverableCategory,
  DigitalContract,
  DirectMessage,
  SiteMediaCategory,
} from '../types';

export type WorkspaceSubTab = 'content' | 'portal_access' | 'deliverables' | 'messages' | 'contract';

interface BusinessSiteWorkspaceProps {
  token: string;
  client: AgencyClient;
  siteContent: ClientSiteContent;
  deliverables: ClientDeliverable[];
  messages: DirectMessage[];
  contract: DigitalContract | null;
  initialSubTab?: WorkspaceSubTab;
  onBack: () => void;
  onRefresh: () => Promise<void>;
  onBanner: (msg: string) => void;
}

export const BusinessSiteWorkspace: React.FC<BusinessSiteWorkspaceProps> = ({
  token,
  client,
  siteContent,
  deliverables,
  messages,
  contract,
  initialSubTab = 'content',
  onBack,
  onRefresh,
  onBanner,
}) => {
  const [subTab, setSubTab] = useState<WorkspaceSubTab>(initialSubTab);

  // Portal Login & Password management state
  const [portalEmail, setPortalEmail] = useState(client.portalLoginEmail || client.email || '');
  const [portalPassword, setPortalPassword] = useState('');
  const [portalConfirmPassword, setPortalConfirmPassword] = useState('');
  const [showPortalPassword, setShowPortalPassword] = useState(false);
  const [unlockOnSave, setUnlockOnSave] = useState(true);
  const [savingPortalLogin, setSavingPortalLogin] = useState(false);
  const [portalLoginError, setPortalLoginError] = useState<string | null>(null);

  // Built Website, External Portal & Public Showcase settings state
  const [websiteUrlInput, setWebsiteUrlInput] = useState(
    client.websiteUrl || (client.domain ? `https://${client.domain}` : '')
  );
  const [externalPortalUrlInput, setExternalPortalUrlInput] = useState(
    client.externalPortalUrl || ''
  );
  const [isBuiltWebsiteInput, setIsBuiltWebsiteInput] = useState(Boolean(client.isBuiltWebsite));
  const [showInShowcaseInput, setShowInShowcaseInput] = useState(Boolean(client.showInShowcase));
  const [showcaseSummaryInput, setShowcaseSummaryInput] = useState(client.showcaseSummary || '');
  const [showcaseHighlightsInput, setShowcaseHighlightsInput] = useState(
    (client.showcaseHighlights || []).join('\n')
  );
  const [savingWebsiteSettings, setSavingWebsiteSettings] = useState(false);
  const [websiteSettingsError, setWebsiteSettingsError] = useState<string | null>(null);

  // Site Owner Portal CMS form state
  const [heroHeadline, setHeroHeadline] = useState(siteContent.heroHeadline);
  const [heroSubheadline, setHeroSubheadline] = useState(siteContent.heroSubheadline);
  const [brandTagline, setBrandTagline] = useState(siteContent.brandTagline);
  const [accentColor, setAccentColor] = useState(siteContent.accentColor || '#2563EB');
  const [publicPhone, setPublicPhone] = useState(siteContent.publicPhone);
  const [publicEmail, setPublicEmail] = useState(siteContent.publicEmail);
  const [serviceArea, setServiceArea] = useState(siteContent.serviceArea);
  const [businessHours, setBusinessHours] = useState(siteContent.businessHours);
  const [promoBanner, setPromoBanner] = useState(siteContent.promoBanner);
  const [aboutCopy, setAboutCopy] = useState(siteContent.aboutCopy);
  const [services, setServices] = useState<ClientSiteService[]>(siteContent.services || []);
  const [savingContent, setSavingContent] = useState(false);

  // Add service quick row
  const [newSrvName, setNewSrvName] = useState('');
  const [newSrvPrice, setNewSrvPrice] = useState('95');
  const [newSrvDuration, setNewSrvDuration] = useState('1-Hour Block');
  const [newSrvDesc, setNewSrvDesc] = useState('');

  // Site media upload state
  const [mediaTitle, setMediaTitle] = useState('');
  const [mediaCategory, setMediaCategory] = useState<SiteMediaCategory>('hero');
  const [mediaCaption, setMediaCaption] = useState('');
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);

  // Client deliverable upload state
  const [delivTitle, setDelivTitle] = useState('');
  const [delivCategory, setDelivCategory] = useState<DeliverableCategory>('business_cards');
  const [delivNotes, setDelivNotes] = useState('');
  const [delivFile, setDelivFile] = useState<File | null>(null);
  const [uploadingDeliv, setUploadingDeliv] = useState(false);
  const [delivError, setDelivError] = useState<string | null>(null);

  // Direct message & live build pipeline state
  const [msgText, setMsgText] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [acceptBusy, setAcceptBusy] = useState<string | null>(null);
  const [stageSelect, setStageSelect] = useState<BuildPipelineStage>(
    client.buildStage && client.buildStage !== 'awaiting_acceptance' ? client.buildStage : 'queued'
  );
  const [queuePosInput, setQueuePosInput] = useState(String(client.queuePosition || 1));
  const [statusNoteInput, setStatusNoteInput] = useState('');
  const [updatingStage, setUpdatingStage] = useState(false);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab, client.id]);

  useEffect(() => {
    setPortalEmail(client.portalLoginEmail || client.email || '');
    setWebsiteUrlInput(client.websiteUrl || (client.domain ? `https://${client.domain}` : ''));
    setExternalPortalUrlInput(client.externalPortalUrl || '');
    setIsBuiltWebsiteInput(Boolean(client.isBuiltWebsite));
    setShowInShowcaseInput(Boolean(client.showInShowcase));
    setShowcaseSummaryInput(client.showcaseSummary || '');
    setShowcaseHighlightsInput((client.showcaseHighlights || []).join('\n'));
  }, [
    client.id,
    client.portalLoginEmail,
    client.email,
    client.websiteUrl,
    client.domain,
    client.externalPortalUrl,
    client.isBuiltWebsite,
    client.showInShowcase,
    client.showcaseSummary,
    client.showcaseHighlights,
  ]);

  useEffect(() => {
    if (client.buildStage && client.buildStage !== 'awaiting_acceptance') {
      setStageSelect(client.buildStage);
    }
    if (client.queuePosition && client.queuePosition >= 1) {
      setQueuePosInput(String(client.queuePosition));
    }
  }, [client.buildStage, client.queuePosition]);

  useEffect(() => {
    setHeroHeadline(siteContent.heroHeadline);
    setHeroSubheadline(siteContent.heroSubheadline);
    setBrandTagline(siteContent.brandTagline);
    setAccentColor(siteContent.accentColor || '#2563EB');
    setPublicPhone(siteContent.publicPhone);
    setPublicEmail(siteContent.publicEmail);
    setServiceArea(siteContent.serviceArea);
    setBusinessHours(siteContent.businessHours);
    setPromoBanner(siteContent.promoBanner);
    setAboutCopy(siteContent.aboutCopy);
    setServices(siteContent.services || []);
  }, [siteContent]);

  const readFileAsBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read selected file.'));
      reader.readAsDataURL(file);
    });

  const handleSaveSiteContent = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingContent(true);
    try {
      const res = await fetch(`/api/owner/clients/${client.id}/site-content`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          heroHeadline,
          heroSubheadline,
          brandTagline,
          accentColor,
          publicPhone,
          publicEmail,
          serviceArea,
          businessHours,
          promoBanner,
          aboutCopy,
          services,
        }),
      });
      if (res.ok) {
        onBanner(`Saved Site Owner Portal content for ${client.businessName}.`);
        await onRefresh();
      }
    } finally {
      setSavingContent(false);
    }
  };

  const handleAddService = () => {
    if (newSrvName.trim().length < 2) return;
    const priceNum = Math.max(0, Number(newSrvPrice) || 0);
    setServices((prev) => [
      ...prev,
      {
        id: `srv_${Date.now()}`,
        name: newSrvName.trim(),
        price: priceNum,
        durationLabel: newSrvDuration.trim() || '1-Hour Block',
        description: newSrvDesc.trim(),
      },
    ]);
    setNewSrvName('');
    setNewSrvPrice('95');
    setNewSrvDesc('');
  };

  const handleRemoveService = (id: string) => {
    setServices((prev) => prev.filter((s) => s.id !== id));
  };

  const handleUploadSiteMedia = async (e: React.FormEvent) => {
    e.preventDefault();
    setMediaError(null);
    if (mediaTitle.trim().length < 2) {
      setMediaError('Enter a media title (at least 2 characters).');
      return;
    }
    if (!mediaFile) {
      setMediaError('Choose an image or media file to upload.');
      return;
    }
    if (mediaFile.size > MAX_DELIVERABLE_BYTES) {
      setMediaError('File exceeds 5 MB limit.');
      return;
    }
    setUploadingMedia(true);
    try {
      const fileBase64 = await readFileAsBase64(mediaFile);
      const res = await fetch(`/api/owner/clients/${client.id}/site-media`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: mediaTitle.trim(),
          category: mediaCategory,
          caption: mediaCaption.trim(),
          fileName: mediaFile.name,
          fileBase64,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMediaError(data.error || 'Upload failed.');
        return;
      }
      setMediaTitle('');
      setMediaCaption('');
      setMediaFile(null);
      onBanner(`Uploaded "${mediaTitle.trim()}" to ${client.businessName}'s Site Owner Portal media library.`);
      await onRefresh();
    } catch {
      setMediaError('Unable to upload site media right now.');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleDeleteSiteMedia = async (mediaId: string) => {
    const res = await fetch(`/api/owner/clients/${client.id}/site-media/${mediaId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      onBanner('Removed site media asset.');
      await onRefresh();
    }
  };

  const handleUploadDeliverable = async (e: React.FormEvent) => {
    e.preventDefault();
    setDelivError(null);
    if (delivTitle.trim().length < 2) {
      setDelivError('Enter a deliverable title.');
      return;
    }
    if (!delivFile) {
      setDelivError('Select a file to upload.');
      return;
    }
    if (delivFile.size > MAX_DELIVERABLE_BYTES) {
      setDelivError('File exceeds 5 MB limit.');
      return;
    }
    setUploadingDeliv(true);
    try {
      const fileBase64 = await readFileAsBase64(delivFile);
      const res = await fetch('/api/owner/deliverables', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          clientId: client.id,
          title: delivTitle.trim(),
          category: delivCategory,
          notes: delivNotes.trim(),
          fileName: delivFile.name,
          fileBase64,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDelivError(data.error || 'Deliverable upload failed.');
        return;
      }
      setDelivTitle('');
      setDelivNotes('');
      setDelivFile(null);
      onBanner(`Delivered "${delivTitle.trim()}" to ${client.businessName}'s My Account vault.`);
      await onRefresh();
    } catch {
      setDelivError('Upload failed.');
    } finally {
      setUploadingDeliv(false);
    }
  };

  const handleSendDirectMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgText.trim()) return;
    setSendingMsg(true);
    try {
      const res = await fetch('/api/owner/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          clientId: client.id,
          body: msgText.trim(),
          category: 'general',
        }),
      });
      if (res.ok) {
        setMsgText('');
        await onRefresh();
      }
    } finally {
      setSendingMsg(false);
    }
  };

  const handleAcceptAction = async (action: 'accept_customer' | 'accept_build') => {
    setAcceptBusy(action);
    try {
      const res = await fetch(`/api/owner/clients/${client.id}/accept`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action,
          queuePosition: Math.max(1, parseInt(queuePosInput, 10) || 1),
        }),
      });
      const data = await res.json();
      if (res.ok) {
        if (action === 'accept_build') {
          onBanner(
            data.unlockedCoupon
              ? `Build ACCEPTED for ${client.businessName} (Queue #${
                  data.client.queuePosition || 1
                })! Issued 50%-off maintenance reward (${data.unlockedCoupon.code}).`
              : `Build ACCEPTED for ${client.businessName} (Queue #${
                  data.client.queuePosition || 1
                })! Live 5-stage build tracker is now unlocked.`
          );
        } else {
          onBanner(`Customer accepted for ${client.businessName}.`);
        }
        await onRefresh();
      }
    } finally {
      setAcceptBusy(null);
    }
  };

  const handleSaveBuildStage = async () => {
    setUpdatingStage(true);
    try {
      const res = await fetch(`/api/owner/clients/${client.id}/build-status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          buildStage: stageSelect,
          queuePosition: Math.max(1, parseInt(queuePosInput, 10) || 1),
          note: statusNoteInput.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setStatusNoteInput('');
        onBanner(
          `Updated ${client.businessName} live build status → ${data.buildStatus?.label || stageSelect}`
        );
        await onRefresh();
      } else {
        onBanner(data.error || 'Could not update build status.');
      }
    } finally {
      setUpdatingStage(false);
    }
  };

  const handleSavePortalLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPortalLoginError(null);
    const check = validatePortalLoginCredentials({
      email: portalEmail,
      password: portalPassword,
      confirmPassword: portalConfirmPassword,
    });
    if (!check.ok) {
      setPortalLoginError(check.error);
      return;
    }
    setSavingPortalLogin(true);
    try {
      const res = await fetch(`/api/owner/clients/${client.id}/portal-login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          email: check.email,
          password: check.password,
          unlockAccess: unlockOnSave,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPortalLoginError(data.error || 'Could not update portal login.');
        return;
      }
      setPortalPassword('');
      setPortalConfirmPassword('');
      onBanner(
        `Saved Client Portal login (${check.email}) for ${client.businessName}. You can now sign in via Client Portal Login.`
      );
      await onRefresh();
    } catch {
      setPortalLoginError('Unable to connect to server.');
    } finally {
      setSavingPortalLogin(false);
    }
  };

  const handleTogglePortalLock = async () => {
    setSavingPortalLogin(true);
    setPortalLoginError(null);
    try {
      const nextUnlocked = !client.portalAccessUnlocked;
      const res = await fetch(`/api/owner/clients/${client.id}/portal-login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ portalAccessUnlocked: nextUnlocked }),
      });
      if (res.ok) {
        onBanner(
          nextUnlocked
            ? `Unlocked Client Portal login for ${client.businessName}.`
            : `Locked Client Portal login for ${client.businessName}.`
        );
        await onRefresh();
      }
    } finally {
      setSavingPortalLogin(false);
    }
  };

  const handleSaveWebsiteSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setWebsiteSettingsError(null);
    const safeUrl = websiteUrlInput.trim() ? normalizeSafeHttpUrl(websiteUrlInput) : '';
    if (websiteUrlInput.trim() && !safeUrl) {
      setWebsiteSettingsError('Enter a valid http:// or https:// website URL.');
      return;
    }
    const safeExt = externalPortalUrlInput.trim()
      ? normalizeSafeHttpUrl(externalPortalUrlInput)
      : '';
    if (externalPortalUrlInput.trim() && !safeExt) {
      setWebsiteSettingsError('External Site Portal URL must be a valid http:// or https:// link.');
      return;
    }
    setSavingWebsiteSettings(true);
    try {
      const res = await fetch(`/api/owner/clients/${client.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          websiteUrl: safeUrl,
          externalPortalUrl: safeExt,
          isBuiltWebsite: isBuiltWebsiteInput,
          showInShowcase: showInShowcaseInput && Boolean(safeUrl),
          showcaseSummary: showcaseSummaryInput.trim(),
          showcaseHighlights: showcaseHighlightsInput,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setWebsiteSettingsError(data.error || 'Could not save website settings.');
        return;
      }
      onBanner(
        `Saved website & showcase settings for ${client.businessName}${
          showInShowcaseInput && safeUrl ? ' (live on Case Studies showcase).' : '.'
        }`
      );
      await onRefresh();
    } catch {
      setWebsiteSettingsError('Unable to save website settings.');
    } finally {
      setSavingWebsiteSettings(false);
    }
  };

  const safeLiveWebsiteUrl = normalizeSafeHttpUrl(client.websiteUrl || client.domain || '');
  const safeExternalPortalUrl = normalizeSafeHttpUrl(client.externalPortalUrl || '');

  const buildStageInfo = getBuildStageDisplay({
    buildAccepted: client.buildAccepted,
    buildStage: client.buildStage,
    queuePosition: client.queuePosition,
  });

  return (
    <div className="space-y-6" data-testid="business-site-workspace">
      {/* Header Bar */}
      <div className="rounded-3xl bg-[#070B14] text-white p-6 border border-slate-800 shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <button
              type="button"
              onClick={onBack}
              data-testid="workspace-back-btn"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-400 hover:text-sky-300 mb-3 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to All Businesses
            </button>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-2xl font-extrabold tracking-tight">{client.businessName}</h2>
              {client.isFlagship && (
                <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-sky-500/20 text-sky-300 border border-sky-400/30">
                  Flagship Build
                </span>
              )}
              <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                {buildStageInfo.label}
              </span>
            </div>
            <p className="text-sm text-slate-300 mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-sky-400" />
                {client.domain}
              </span>
              <span>{client.city}</span>
              <span>Plan: {client.planName}</span>
              {client.autopayEnabled && (
                <span className="text-emerald-300">
                  Autopay: {client.cardBrand || 'Card'} •••• {client.cardLast4 || '4242'}
                </span>
              )}
              {client.domainApiBillingAuthorized && (
                <span className="text-sky-300">
                  URL ≤${client.domainAllowanceAnnual || INCLUDED_DOMAIN_MAX_ANNUAL}/yr + API Auth
                </span>
              )}
              {client.referralCode && (
                <span className="font-mono text-sky-300">Code: {client.referralCode}</span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {safeLiveWebsiteUrl && (
              <a
                href={safeLiveWebsiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 hover:border-sky-400 text-sky-300 text-xs font-bold transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Visit Website
              </a>
            )}
            {safeExternalPortalUrl && (
              <a
                href={safeExternalPortalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 hover:border-emerald-400 text-emerald-300 text-xs font-bold transition-colors"
              >
                <KeyRound className="w-3.5 h-3.5" />
                Site Admin Portal
              </a>
            )}
            {!client.buildAccepted ? (
              <button
                type="button"
                disabled={acceptBusy !== null}
                data-testid="workspace-accept-build-btn"
                onClick={() => handleAcceptAction('accept_build')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#070B14] text-xs font-extrabold transition-colors cursor-pointer disabled:opacity-50"
              >
                <ShieldCheck className="w-4 h-4" />
                Accept Build &amp; Unlock Status Pipeline
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Build Accepted · Step {buildStageInfo.stepIndex}/5
              </span>
            )}
          </div>
        </div>

        {/* Live 5-Stage Build Status Pipeline Controls (Unlocked after Build Accepted) */}
        {client.buildAccepted && (
          <div className="mt-4 pt-4 border-t border-slate-800 flex flex-wrap items-center gap-2.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-sky-400 shrink-0">
              Live Build Stage:
            </span>
            <select
              aria-label="Workspace build stage"
              value={stageSelect}
              onChange={(e) => setStageSelect(e.target.value as BuildPipelineStage)}
              className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-bold text-white"
            >
              {BUILD_PIPELINE_STAGES.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.label}
                </option>
              ))}
            </select>
            {stageSelect === 'queued' && (
              <input
                type="number"
                min={1}
                value={queuePosInput}
                onChange={(e) => setQueuePosInput(e.target.value)}
                className="w-20 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-mono text-white"
                placeholder="Pos #"
              />
            )}
            <input
              type="text"
              value={statusNoteInput}
              onChange={(e) => setStatusNoteInput(e.target.value)}
              placeholder="Status update note visible to client..."
              className="flex-1 min-w-[200px] px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder:text-slate-400"
            />
            <button
              type="button"
              disabled={updatingStage}
              onClick={handleSaveBuildStage}
              className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-[#070B14] text-xs font-extrabold cursor-pointer disabled:opacity-50"
            >
              {updatingStage ? 'Updating...' : 'Push Live Status'}
            </button>
          </div>
        )}

        {/* Sub-tab Navigation */}
        <div className="flex flex-wrap gap-2 mt-5 pt-4 border-t border-slate-800">
          {(
            [
              { id: 'content', label: 'Site Owner Portal Content', icon: Layers, count: siteContent.media.length },
              { id: 'portal_access', label: 'Portal Login & Website', icon: KeyRound },
              { id: 'deliverables', label: 'Client Account Files', icon: FolderUp, count: deliverables.length },
              { id: 'messages', label: 'Direct Communication Line', icon: MessageSquare, count: messages.length },
              { id: 'contract', label: 'Contract & Maintenance', icon: FileSignature },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                data-testid={`workspace-tab-${t.id}`}
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white border border-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
                {'count' in t && typeof t.count === 'number' && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {t.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* SUB-TAB 1: SITE OWNER PORTAL CONTENT CMS & MEDIA UPLOADS */}
      {subTab === 'content' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Left: Site Copy & Service Packages Editor */}
          <form
            onSubmit={handleSaveSiteContent}
            className="xl:col-span-7 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-5"
          >
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#2563EB]">
                  Site Owner Portal CMS
                </p>
                <h3 className="text-lg font-extrabold text-[#070B14]">
                  Website Copy, Branding &amp; Service Packages
                </h3>
              </div>
              <button
                type="submit"
                disabled={savingContent}
                data-testid="save-site-content-btn"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {savingContent ? 'Saving...' : 'Save Site Content'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">Hero Headline</label>
                <input
                  type="text"
                  data-testid="cms-hero-headline"
                  value={heroHeadline}
                  onChange={(e) => setHeroHeadline(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-[#070B14] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">Hero Subheadline</label>
                <textarea
                  rows={2}
                  value={heroSubheadline}
                  onChange={(e) => setHeroSubheadline(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-[#070B14] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Brand Tagline</label>
                <input
                  type="text"
                  value={brandTagline}
                  onChange={(e) => setBrandTagline(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-[#070B14]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Promo Banner Text</label>
                <input
                  type="text"
                  value={promoBanner}
                  onChange={(e) => setPromoBanner(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-[#070B14]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Public Phone</label>
                <input
                  type="text"
                  value={publicPhone}
                  onChange={(e) => setPublicPhone(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-[#070B14]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Public Email</label>
                <input
                  type="email"
                  value={publicEmail}
                  onChange={(e) => setPublicEmail(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-[#070B14]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Service Area / Radius</label>
                <input
                  type="text"
                  value={serviceArea}
                  onChange={(e) => setServiceArea(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-[#070B14]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Business Hours</label>
                <input
                  type="text"
                  value={businessHours}
                  onChange={(e) => setBusinessHours(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-[#070B14]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">About / Business Story</label>
                <textarea
                  rows={3}
                  value={aboutCopy}
                  onChange={(e) => setAboutCopy(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-[#070B14]"
                />
              </div>
            </div>

            {/* Services / Quoting Packages List */}
            <div className="pt-4 border-t border-slate-100 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-extrabold text-[#070B14]">
                  Site Service Packages &amp; Quoting Menu ({services.length})
                </h4>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span>Brand Accent:</span>
                  <input
                    type="color"
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    className="w-6 h-6 rounded border border-slate-200 cursor-pointer"
                  />
                </div>
              </div>

              <div className="space-y-2">
                {services.map((srv) => (
                  <div
                    key={srv.id}
                    className="flex items-start justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200"
                  >
                    <div>
                      <p className="text-sm font-bold text-[#070B14]">
                        {srv.name}{' '}
                        <span className="font-mono text-[#2563EB] ml-1.5">
                          {formatCurrency(srv.price)}
                        </span>
                        <span className="text-xs font-normal text-slate-500 ml-2">
                          · {srv.durationLabel}
                        </span>
                      </p>
                      {srv.description && (
                        <p className="text-xs text-slate-600 mt-0.5">{srv.description}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveService(srv.id)}
                      className="text-slate-400 hover:text-red-600 p-1 cursor-pointer"
                      title="Remove service"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="p-3.5 rounded-2xl bg-blue-50/60 border border-blue-100 space-y-2.5">
                <p className="text-xs font-bold text-[#070B14]">Add Service Package to Site</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    placeholder="Service name..."
                    value={newSrvName}
                    onChange={(e) => setNewSrvName(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-[#070B14]"
                  />
                  <input
                    type="number"
                    placeholder="Price ($)"
                    value={newSrvPrice}
                    onChange={(e) => setNewSrvPrice(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-[#070B14]"
                  />
                  <input
                    type="text"
                    placeholder="Block (e.g. 1-Hour Block)"
                    value={newSrvDuration}
                    onChange={(e) => setNewSrvDuration(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-[#070B14]"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Short description..."
                    value={newSrvDesc}
                    onChange={(e) => setNewSrvDesc(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-[#070B14]"
                  />
                  <button
                    type="button"
                    onClick={handleAddService}
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-[#070B14] text-white text-xs font-bold hover:bg-slate-800 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </div>
              </div>
            </div>
          </form>

          {/* Right: Site Media & Photo Content Uploader */}
          <div className="xl:col-span-5 space-y-6">
            <form
              onSubmit={handleUploadSiteMedia}
              className="bg-white rounded-3xl border-2 border-[#070B14] overflow-hidden shadow-sm"
            >
              <div className="bg-[#070B14] text-white px-5 py-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5" />
                  Upload Website Content Media
                </p>
                <h4 className="text-base font-extrabold mt-0.5">
                  Photos, Logos &amp; Banners for {client.businessName}
                </h4>
              </div>
              <div className="p-5 space-y-3.5">
                {mediaError && (
                  <p className="text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                    {mediaError}
                  </p>
                )}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Media Title *</label>
                  <input
                    type="text"
                    data-testid="cms-media-title"
                    placeholder="e.g., Main Hero Truck Banner or Shop Logo"
                    value={mediaTitle}
                    onChange={(e) => setMediaTitle(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-[#070B14]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Placement Section</label>
                  <select
                    data-testid="cms-media-category"
                    value={mediaCategory}
                    onChange={(e) => setMediaCategory(e.target.value as SiteMediaCategory)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-[#070B14] bg-white"
                  >
                    {SITE_MEDIA_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Choose File (PNG, JPG, WEBP, SVG, PDF · Max 5 MB) *
                  </label>
                  <input
                    type="file"
                    data-testid="cms-media-file"
                    accept=".png,.jpg,.jpeg,.webp,.svg,.pdf,.zip"
                    onChange={(e) => setMediaFile(e.target.files?.[0] || null)}
                    className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-[#070B14] file:text-white hover:file:bg-slate-800 cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Caption / Alt Text</label>
                  <input
                    type="text"
                    placeholder="Optional caption or placement notes..."
                    value={mediaCaption}
                    onChange={(e) => setMediaCaption(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-[#070B14]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={uploadingMedia}
                  data-testid="cms-media-submit"
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-bold transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-4 h-4" />
                  {uploadingMedia ? 'Uploading Media...' : 'Upload to Site Portal'}
                </button>
              </div>
            </form>

            {/* Uploaded Site Media Library */}
            <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm">
              <h4 className="text-sm font-extrabold text-[#070B14] mb-3">
                Uploaded Site Media ({siteContent.media.length})
              </h4>
              {siteContent.media.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                  No website photos or banners uploaded yet for {client.businessName}. Upload hero
                  banners, logos, or gallery photos above.
                </p>
              ) : (
                <div className="space-y-2.5" data-testid="cms-media-list">
                  {siteContent.media.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 p-3 rounded-2xl border border-slate-200 bg-slate-50/70"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {isPreviewableImageMime(item.mimeType) ? (
                          <img
                            src={item.fileUrl}
                            alt={item.title}
                            className="w-12 h-12 rounded-xl object-cover bg-[#070B14] border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-[#070B14] text-sky-400 flex items-center justify-center shrink-0">
                            <ImageIcon className="w-5 h-5" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#070B14] truncate">{item.title}</p>
                          <p className="text-[11px] text-slate-500 font-mono">
                            {item.category.toUpperCase()} · {formatFileSize(item.fileSizeBytes)} ·{' '}
                            {item.createdAt}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <a
                          href={`${item.fileUrl}?download=1&name=${encodeURIComponent(item.fileName)}`}
                          className="p-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:text-[#2563EB]"
                          title="Download"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => handleDeleteSiteMedia(item.id)}
                          className="p-2 rounded-lg border border-slate-200 bg-white text-slate-400 hover:text-red-600 cursor-pointer"
                          title="Delete"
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
        </div>
      )}

      {/* SUB-TAB 1B: PORTAL LOGIN & PASSWORD + BUILT WEBSITE & SHOWCASE SETTINGS */}
      {subTab === 'portal_access' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6" data-testid="workspace-portal-access-panel">
          {/* Left: Client Portal Login & Password */}
          <form
            onSubmit={handleSavePortalLogin}
            className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#2563EB] flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5" />
                  Client Portal Credentials
                </p>
                <h3 className="text-lg font-extrabold text-[#070B14] mt-0.5">
                  Set or Reset Portal Login &amp; Password
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Create or update the email &amp; password used to sign into{' '}
                  <strong>Client Portal Login</strong> for{' '}
                  {client.businessName.endsWith('.') ? client.businessName : `${client.businessName}.`}
                </p>
              </div>
            </div>

            {/* Current Credential Status */}
            <div
              className={`p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
                client.hasPortalPassword
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50 border-amber-200 text-amber-950'
              }`}
            >
              <div>
                <p className="font-bold">
                  {client.hasPortalPassword
                    ? 'Portal Password Configured (Encrypted)'
                    : 'No Portal Password Set Yet'}
                </p>
                <p className="text-[11px] opacity-85 mt-0.5">
                  Login Email:{' '}
                  <strong className="font-mono">
                    {client.portalLoginEmail || client.email || 'Not assigned yet'}
                  </strong>{' '}
                  · Access: <strong>{client.portalAccessUnlocked ? 'Unlocked' : 'Locked'}</strong>
                </p>
              </div>
              {client.hasPortalPassword && (
                <button
                  type="button"
                  disabled={savingPortalLogin}
                  onClick={handleTogglePortalLock}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-[#070B14] font-bold hover:border-slate-400 cursor-pointer disabled:opacity-50"
                >
                  {client.portalAccessUnlocked ? (
                    <>
                      <Lock className="w-3.5 h-3.5 text-amber-600" />
                      Lock Login
                    </>
                  ) : (
                    <>
                      <Unlock className="w-3.5 h-3.5 text-emerald-600" />
                      Unlock Login
                    </>
                  )}
                </button>
              )}
            </div>

            {portalLoginError && (
              <p className="text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                {portalLoginError}
              </p>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Portal Login Email *
              </label>
              <input
                type="email"
                data-testid="workspace-portal-email"
                value={portalEmail}
                onChange={(e) => setPortalEmail(e.target.value)}
                placeholder="owner@yourbusiness.com"
                autoComplete="email"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-[#070B14] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {client.hasPortalPassword ? 'New Portal Password (8+ chars) *' : 'Portal Password (8+ chars) *'}
              </label>
              <div className="relative">
                <input
                  type={showPortalPassword ? 'text' : 'password'}
                  data-testid="workspace-portal-password"
                  value={portalPassword}
                  onChange={(e) => setPortalPassword(e.target.value)}
                  placeholder="Enter a strong password (min 8 characters)"
                  autoComplete="new-password"
                  className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-slate-200 text-sm text-[#070B14] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
                <button
                  type="button"
                  onClick={() => setShowPortalPassword((prev) => !prev)}
                  aria-label={showPortalPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showPortalPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Confirm Portal Password *
              </label>
              <input
                type={showPortalPassword ? 'text' : 'password'}
                data-testid="workspace-portal-confirm-password"
                value={portalConfirmPassword}
                onChange={(e) => setPortalConfirmPassword(e.target.value)}
                placeholder="Re-enter portal password"
                autoComplete="new-password"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-[#070B14] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>

            <label className="flex items-center gap-2.5 text-xs text-slate-700 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={unlockOnSave}
                onChange={(e) => setUnlockOnSave(e.target.checked)}
                className="rounded border-slate-300 text-[#2563EB]"
              />
              Unlock Client Portal sign-in immediately upon saving
            </label>

            <button
              type="submit"
              disabled={savingPortalLogin}
              data-testid="workspace-save-portal-login-btn"
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-bold transition-colors cursor-pointer disabled:opacity-50"
            >
              <KeyRound className="w-4 h-4" />
              {savingPortalLogin ? 'Saving Credentials...' : 'Save Portal Login & Password'}
            </button>
          </form>

          {/* Right: Built Website, External Portal Link & Public Showcase */}
          <form
            onSubmit={handleSaveWebsiteSettings}
            className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4"
          >
            <div className="pb-3 border-b border-slate-100">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#2563EB] flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5" />
                Live Website &amp; Case Study Showcase
              </p>
              <h3 className="text-lg font-extrabold text-[#070B14] mt-0.5">
                Website Link, External Portal &amp; Public Gallery
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Link your built website URL, add a 1-click shortcut to its own external admin portal,
                or feature it on the public Case Studies page.
              </p>
            </div>

            {websiteSettingsError && (
              <p className="text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                {websiteSettingsError}
              </p>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Live Website URL
              </label>
              <input
                type="text"
                data-testid="workspace-website-url"
                value={websiteUrlInput}
                onChange={(e) => setWebsiteUrlInput(e.target.value)}
                placeholder="https://yourbuiltwebsite.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-[#070B14] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                External Site Owner / Admin Portal URL (Optional)
              </label>
              <input
                type="text"
                data-testid="workspace-external-portal-url"
                value={externalPortalUrlInput}
                onChange={(e) => setExternalPortalUrlInput(e.target.value)}
                placeholder="https://yourbuiltwebsite.com/#owner"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-[#070B14] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-center gap-2.5 text-xs text-slate-700 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={isBuiltWebsiteInput}
                  onChange={(e) => setIsBuiltWebsiteInput(e.target.checked)}
                  className="rounded border-slate-300 text-[#2563EB]"
                />
                Mark as an already-built live website (Published)
              </label>

              <label className="flex items-center gap-2.5 text-xs text-slate-700 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  data-testid="workspace-showcase-toggle"
                  checked={showInShowcaseInput}
                  onChange={(e) => setShowInShowcaseInput(e.target.checked)}
                  className="rounded border-slate-300 text-[#2563EB]"
                />
                Feature this website on the public Case Studies page
              </label>
            </div>

            {showInShowcaseInput && (
              <div className="space-y-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Public Showcase Summary
                  </label>
                  <textarea
                    rows={2}
                    value={showcaseSummaryInput}
                    onChange={(e) => setShowcaseSummaryInput(e.target.value)}
                    placeholder="Short overview of what you engineered for this website..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-[#070B14]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Key Built Features (One Per Line, up to 6)
                  </label>
                  <textarea
                    rows={3}
                    value={showcaseHighlightsInput}
                    onChange={(e) => setShowcaseHighlightsInput(e.target.value)}
                    placeholder={'Custom quoting calculator\nAutomated appointment booking\nMobile-first responsive design'}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-[#070B14]"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={savingWebsiteSettings}
              data-testid="workspace-save-website-settings-btn"
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#070B14] hover:bg-slate-800 text-white text-sm font-bold transition-colors cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {savingWebsiteSettings ? 'Saving Website Settings...' : 'Save Website & Showcase Settings'}
            </button>
          </form>
        </div>
      )}

      {/* SUB-TAB 2: CLIENT ACCOUNT DELIVERABLES */}
      {subTab === 'deliverables' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleUploadDeliverable}
            className="lg:col-span-5 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4"
          >
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#2563EB]">
                Deliver to Client My Account Vault
              </p>
              <h3 className="text-lg font-extrabold text-[#070B14]">
                Upload Product for {client.businessName}
              </h3>
            </div>
            {delivError && (
              <p className="text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                {delivError}
              </p>
            )}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Category</label>
              <select
                value={delivCategory}
                onChange={(e) => setDelivCategory(e.target.value as DeliverableCategory)}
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
              <label className="block text-xs font-bold text-slate-700 mb-1">Product Title *</label>
              <input
                type="text"
                placeholder="e.g., Print Business Card Design + QR Code"
                value={delivTitle}
                onChange={(e) => setDelivTitle(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-[#070B14]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">File (Max 5 MB) *</label>
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.webp,.svg,.pdf,.zip"
                onChange={(e) => setDelivFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-[#070B14] file:text-white cursor-pointer"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Notes for Client</label>
              <textarea
                rows={2}
                value={delivNotes}
                onChange={(e) => setDelivNotes(e.target.value)}
                placeholder="Sizing, print bleed, or usage instructions..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-[#070B14]"
              />
            </div>
            <button
              type="submit"
              disabled={uploadingDeliv}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-bold cursor-pointer disabled:opacity-50"
            >
              <Upload className="w-4 h-4" />
              {uploadingDeliv ? 'Uploading...' : 'Deliver to Client Account'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
            <h3 className="text-base font-extrabold text-[#070B14] mb-4">
              Delivered Products ({deliverables.length})
            </h3>
            {deliverables.length === 0 ? (
              <p className="text-sm text-slate-500 py-10 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                No add-on deliverables uploaded for {client.businessName} yet.
              </p>
            ) : (
              <div className="space-y-3">
                {deliverables.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-4 p-4 rounded-2xl border border-slate-200"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      {isPreviewableImageMime(item.mimeType) ? (
                        <img
                          src={item.fileUrl}
                          alt={item.title}
                          className="w-14 h-12 rounded-xl object-cover bg-[#070B14] shrink-0"
                        />
                      ) : (
                        <div className="w-14 h-12 rounded-xl bg-[#070B14] text-sky-400 flex items-center justify-center shrink-0">
                          <FolderUp className="w-5 h-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#070B14] truncate">{item.title}</p>
                        <p className="text-xs text-slate-500">
                          {getDeliverableCategoryLabel(item.category)} ·{' '}
                          {formatFileSize(item.fileSizeBytes)} · {item.createdAt}
                        </p>
                      </div>
                    </div>
                    <a
                      href={`${item.fileUrl}?download=1&name=${encodeURIComponent(item.fileName)}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-[#070B14] hover:border-[#2563EB] hover:text-[#2563EB]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: DIRECT COMMUNICATION LINE */}
      {subTab === 'messages' && (
        <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-[#070B14]">
                Direct Line with {client.businessName}
              </h3>
              <p className="text-xs text-slate-500">
                Messages sync live with this client&apos;s My Account → Messages with ADD tab.
              </p>
            </div>
            <div className="flex gap-2">
              {!client.buildAccepted && (
                <button
                  type="button"
                  onClick={() => handleAcceptAction('accept_build')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Accept Site Build
                </button>
              )}
            </div>
          </div>

          <div className="p-6 space-y-3 max-h-[420px] overflow-y-auto bg-slate-50/40">
            {messages.length === 0 ? (
              <p className="text-sm text-slate-500 text-center py-8">
                Start a direct message thread with {client.businessName} below.
              </p>
            ) : (
              messages.map((m) => {
                const isOwner = m.senderRole === 'owner';
                const isSystem = m.senderRole === 'system';
                return (
                  <div
                    key={m.id}
                    className={`flex ${
                      isSystem ? 'justify-center' : isOwner ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    <div
                      className={`max-w-xl rounded-2xl px-4 py-3 text-sm ${
                        isSystem
                          ? 'bg-sky-50 border border-sky-200 text-slate-700 text-xs'
                          : isOwner
                          ? 'bg-[#070B14] text-white'
                          : 'bg-white border border-slate-200 text-[#070B14]'
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-1 text-[11px] opacity-75">
                        <span className="font-bold">{m.senderName}</span>
                        <span>·</span>
                        <span>{m.createdAt}</span>
                      </div>
                      <p className="whitespace-pre-wrap leading-relaxed">{m.body}</p>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <form
            onSubmit={handleSendDirectMessage}
            className="p-4 border-t border-slate-200 bg-white flex gap-3"
          >
            <input
              type="text"
              data-testid="workspace-direct-msg-input"
              placeholder={`Message ${client.businessName} directly about builds, quotes, or content...`}
              value={msgText}
              onChange={(e) => setMsgText(e.target.value)}
              className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 text-sm text-[#070B14] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
            <button
              type="submit"
              disabled={sendingMsg || !msgText.trim()}
              data-testid="workspace-direct-msg-send"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-bold cursor-pointer disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              Send
            </button>
          </form>
        </div>
      )}

      {/* SUB-TAB 4: CONTRACT, SIGNATURE & MAINTENANCE */}
      {subTab === 'contract' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
            <h3 className="text-base font-extrabold text-[#070B14]">
              Plan, Maintenance &amp; Add-Ons
            </h3>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="text-xs text-slate-500">Active Plan</p>
                <p className="font-bold text-[#070B14] mt-0.5">{client.planName}</p>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="text-xs text-slate-500">Maintenance Rate</p>
                <p className="font-mono font-bold text-[#2563EB] mt-0.5">
                  ${MAINTENANCE_MONTHLY_RATE}/mo flat
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="text-xs text-slate-500">Setup Paid</p>
                <p className="font-mono font-bold text-[#070B14] mt-0.5">
                  {formatCurrency(client.setupPaid)}
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="text-xs text-slate-500">Monthly MRR</p>
                <p className="font-mono font-bold text-emerald-700 mt-0.5">
                  {formatCurrency(client.monthlyMrr)}/mo
                </p>
              </div>
            </div>

            {client.selectedAddons && client.selectedAddons.length > 0 && (
              <div>
                <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                  Included Add-Ons
                </p>
                <div className="flex flex-wrap gap-2">
                  {client.selectedAddons.map((id) => (
                    <span
                      key={id}
                      className="px-3 py-1 rounded-xl bg-blue-50 text-[#2563EB] border border-blue-200 text-xs font-semibold"
                    >
                      {PACKAGE_ADDONS_MAP[id]?.name || id}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {client.notes && (
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Engineering &amp; Account Notes
                </p>
                <p className="text-sm text-slate-700">{client.notes}</p>
              </div>
            )}
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
            <h3 className="text-base font-extrabold text-[#070B14] flex items-center gap-2">
              <FileSignature className="w-4 h-4 text-[#2563EB]" />
              Digital 12-Month Contract Record
            </h3>
            {contract ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                  <div>
                    <p className="text-xs text-slate-500">Contract Term</p>
                    <p className="text-sm font-bold text-[#070B14]">
                      {contract.startDate} → {contract.endDate} ({contract.contractMonths} mos)
                    </p>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold ${
                      contract.status === 'signed'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {contract.status === 'signed' ? 'Digitally Signed' : 'Awaiting Signature'}
                  </span>
                </div>

                {contract.status === 'signed' && (
                  <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2">
                    <p className="text-xs font-bold text-emerald-900">
                      Signed by {contract.signerName} on {contract.signedAt}
                    </p>
                    <p className="text-[11px] font-mono text-emerald-700">
                      Verification Hash: {contract.contractHash}
                    </p>
                    {contract.signatureDataUrl && (
                      <img
                        src={contract.signatureDataUrl}
                        alt={`Digital signature of ${contract.signerName}`}
                        className="h-20 bg-white rounded-xl border border-emerald-200 p-2"
                      />
                    )}
                  </div>
                )}

                <pre className="text-xs text-slate-700 whitespace-pre-wrap font-sans bg-slate-50 border border-slate-200 rounded-2xl p-4 max-h-56 overflow-y-auto">
                  {contract.termsText}
                </pre>
              </div>
            ) : (
              <div className="p-6 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center space-y-2">
                <Sparkles className="w-6 h-6 text-slate-400 mx-auto" />
                <p className="text-sm font-semibold text-slate-700">
                  {client.planId === 'outright_build'
                    ? 'Outright Build — Owned 100% (No 12-Month Contract Required)'
                    : 'No digital contract linked yet.'}
                </p>
                <p className="text-xs text-slate-500">
                  12-month contracts are automatically generated when a Growth Plan proposal is accepted.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

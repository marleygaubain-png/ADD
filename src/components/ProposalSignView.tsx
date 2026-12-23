import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  CreditCard,
  Eraser,
  ExternalLink,
  FileSignature,
  Globe,
  KeyRound,
  Lock,
  PenTool,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { INCLUDED_DOMAIN_MAX_ANNUAL } from '../lib/contract';
import { MAINTENANCE_MONTHLY_RATE, PACKAGE_ADDONS_MAP, PLANS, formatCurrency } from '../lib/pricing';
import {
  detectEmbeddedIframe,
  isTrustedSquareCheckoutUrl,
  shouldUseExternalTabForSquare,
} from '../lib/squareHandoff';
import type { AddonId, ClientPortalSnapshot, DigitalContract, PlanId } from '../types';

interface SanitizedProposal {
  id: string;
  token: string;
  businessName: string;
  contactName: string;
  email: string;
  phone: string;
  trade: string;
  baseCity: string;
  planId: PlanId;
  preferredPlan: string;
  selectedAddons: AddonId[];
  scopeDetails: string;
  quoteNotes: string;
  quotedSetup: number;
  quotedMonthly: number;
  status: string;
  proposalSentAt?: string;
  proposalAcceptedAt?: string;
  createdAt?: string;
}

interface ProposalSignViewProps {
  token: string;
  onExitToSite: () => void;
  onOnboardingComplete?: (clientToken: string, snapshot: ClientPortalSnapshot) => void;
}

export const ProposalSignView: React.FC<ProposalSignViewProps> = ({
  token,
  onExitToSite,
  onOnboardingComplete,
}) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [proposal, setProposal] = useState<SanitizedProposal | null>(null);
  const [contract, setContract] = useState<DigitalContract | null>(null);

  // Digital Signature + Autopay + Portal Login form state
  const [signerName, setSignerName] = useState('');
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [agreedToAutopayAndNonRefundable, setAgreedToAutopayAndNonRefundable] = useState(false);
  const [agreedToDomainAndApiBilling, setAgreedToDomainAndApiBilling] = useState(false);

  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvc, setCardCvc] = useState('');

  const [portalLoginEmail, setPortalLoginEmail] = useState('');
  const [portalPassword, setPortalPassword] = useState('');
  const [portalPasswordConfirm, setPortalPasswordConfirm] = useState('');

  const [signing, setSigning] = useState(false);
  const [signError, setSignError] = useState<string | null>(null);
  const [hasDrawn, setHasDrawn] = useState(false);

  const [serverSquareAvailable, setServerSquareAvailable] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'square'>('card');
  const [pendingSquareSession, setPendingSquareSession] = useState<{
    checkoutUrl: string;
    sessionId: string;
  } | null>(null);
  const [verifyingSquare, setVerifyingSquare] = useState(false);
  const [squareHint, setSquareHint] = useState<string | null>(null);

  const [unlockedAuth, setUnlockedAuth] = useState<{
    clientToken: string;
    snapshot: ClientPortalSnapshot;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  const fetchProposal = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/proposals/${encodeURIComponent(token)}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Proposal or contract invite link could not be found.');
        return;
      }
      setProposal(data.proposal || null);
      setContract(data.contract || null);
      const defaultName = data.proposal?.contactName || data.contract?.clientName || '';
      const defaultEmail = data.proposal?.email || data.contract?.clientEmail || '';
      if (defaultName && !signerName) setSignerName(defaultName);
      if (defaultEmail && !portalLoginEmail) setPortalLoginEmail(defaultEmail);
    } catch {
      setError('Unable to load your onboarding link right now.');
    } finally {
      setLoading(false);
    }
  };

  const checkPendingSquareOnboarding = async (sessionId: string, manual = false) => {
    if (!sessionId) return;
    if (manual) {
      setVerifyingSquare(true);
      setSquareHint(null);
    }
    try {
      const res = await fetch(`/api/proposals/${encodeURIComponent(token)}/complete-square`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId }),
      });
      const data = await res.json();
      if (res.ok && data?.verified && data.contract) {
        setContract(data.contract);
        setProposal((prev) => (prev ? { ...prev, status: 'contract_signed' } : prev));
        setPendingSquareSession(null);
        if (data.clientToken && data.portalSnapshot) {
          setUnlockedAuth({
            clientToken: data.clientToken,
            snapshot: data.portalSnapshot,
          });
        }
        return;
      }
      if (manual) {
        setSquareHint(
          'Waiting for Square payment confirmation — complete checkout in the Square tab, then click Verify again.'
        );
      }
    } catch {
      if (manual) {
        setSquareHint('Unable to check Square payment status right now. Try again in a moment.');
      }
    } finally {
      if (manual) {
        setVerifyingSquare(false);
      }
    }
  };

  useEffect(() => {
    fetchProposal();
    fetch('/api/checkout/config')
      .then((r) => r.json())
      .then((data) => {
        if (data?.mode === 'square') {
          setServerSquareAvailable(true);
        }
      })
      .catch(() => {});

    const params = new URLSearchParams(window.location.search);
    const returnedSessionId = params.get('session_id');
    if (params.get('proposal_square') === 'success' && returnedSessionId) {
      void checkPendingSquareOnboarding(returnedSessionId, true);
    }
  }, [token]);

  useEffect(() => {
    if (!pendingSquareSession?.sessionId) return;
    const timer = window.setInterval(() => {
      void checkPendingSquareOnboarding(pendingSquareSession.sessionId, false);
    }, 2800);
    return () => window.clearInterval(timer);
  }, [pendingSquareSession?.sessionId, token]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getCanvasPoint(e);
    ctx.strokeStyle = '#070B14';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const pt = getCanvasPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    setHasDrawn(true);
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const clearSignaturePad = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const formatCardInput = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 16);
    return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
  };

  const formatExpiryInput = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 4);
    if (digits.length >= 3) {
      return `${digits.slice(0, 2)}/${digits.slice(2)}`;
    }
    return digits;
  };

  const fillTestCard = () => {
    setCardNumber('4242 4242 4242 4242');
    setCardExpiry('12/29');
    setCardCvc('424');
  };

  const handleCompleteOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    setSignError(null);

    if (signerName.trim().length < 2) {
      setSignError('Enter your full legal name.');
      return;
    }
    if (!agreedToTerms) {
      setSignError('Confirm that you agree to the service contract terms and cancellation obligations.');
      return;
    }
    if (!agreedToAutopayAndNonRefundable) {
      setSignError(
        'Confirm required Square Autopay enrollment and the refund policy (initial $150 setup fee and Priority Express, if selected, are non-refundable).'
      );
      return;
    }
    if (!agreedToDomainAndApiBilling) {
      setSignError(
        `Confirm the included URL allowance (up to $${INCLUDED_DOMAIN_MAX_ANNUAL}/yr) and domain renewal / API billing authorization.`
      );
      return;
    }
    if (portalPassword.length < 8) {
      setSignError('Choose a Client Portal password with at least 8 characters.');
      return;
    }
    if (portalPassword !== portalPasswordConfirm) {
      setSignError('Portal password confirmation does not match.');
      return;
    }

    let signatureDataUrl = '';
    if (hasDrawn && canvasRef.current) {
      signatureDataUrl = canvasRef.current.toDataURL('image/png');
    }

    setSigning(true);
    try {
      if (paymentMethod === 'square' && serverSquareAvailable) {
        const res = await fetch(
          `/api/proposals/${encodeURIComponent(token)}/create-square-session`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              signerName: signerName.trim(),
              agreedToTerms,
              agreedToAutopayAndNonRefundable,
              agreedToDomainAndApiBilling,
              signatureDataUrl: signatureDataUrl || undefined,
              portalLoginEmail: portalLoginEmail.trim(),
              portalPassword,
              portalPasswordConfirm,
            }),
          }
        );
        const data = await res.json();
        if (!res.ok) {
          setSignError(data.error || 'Unable to start Square Checkout.');
          return;
        }
        if (!isTrustedSquareCheckoutUrl(data.checkoutUrl)) {
          setSignError('Received an invalid Square Checkout URL.');
          return;
        }
        if (shouldUseExternalTabForSquare(detectEmbeddedIframe())) {
          setPendingSquareSession({
            checkoutUrl: data.checkoutUrl,
            sessionId: data.sessionId,
          });
          setSquareHint(null);
          return;
        }
        window.location.assign(data.checkoutUrl);
        return;
      }

      const res = await fetch(`/api/proposals/${encodeURIComponent(token)}/sign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          signerName: signerName.trim(),
          agreedToTerms,
          agreedToAutopayAndNonRefundable,
          agreedToDomainAndApiBilling,
          signatureDataUrl: signatureDataUrl || undefined,
          cardNumber,
          cardExpiry,
          cardCvc,
          portalLoginEmail: portalLoginEmail.trim(),
          portalPassword,
          portalPasswordConfirm,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSignError(data.error || 'Unable to complete contract & onboarding.');
        return;
      }
      setContract(data.contract);
      setProposal((prev) => (prev ? { ...prev, status: 'contract_signed' } : prev));
      if (data.clientToken && data.portalSnapshot) {
        setUnlockedAuth({
          clientToken: data.clientToken,
          snapshot: data.portalSnapshot,
        });
      }
    } catch {
      setSignError('Unable to reach server right now. Please try again.');
    } finally {
      setSigning(false);
    }
  };

  const effectivePlanId: PlanId = contract?.planId || proposal?.planId || 'growth_plan';
  const planDef = PLANS[effectivePlanId] || PLANS.growth_plan;
  const isTwelveMonth = effectivePlanId === 'growth_plan';
  const setupAmount = contract?.setupFee ?? proposal?.quotedSetup ?? 150;
  const monthlyAmount = contract?.monthlyAmount ?? proposal?.quotedMonthly ?? 149;
  const hasPriorityExpress = (contract?.selectedAddons || proposal?.selectedAddons || []).includes(
    'priority_turnaround'
  );

  return (
    <div className="min-h-screen bg-[#F4F7FB] text-[#070B14] py-10 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/add_gaming_logo_1797324133389_183ddefb.jpg"
              alt="Aubain Design and Digital 3D metallic shield logo"
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-lg bg-[#0D1117] border border-[#8E9BAE]/55 object-cover logo-drop-glow shrink-0"
            />
            <div>
              <p className="text-sm font-extrabold text-[#070B14]">Aubain Design &amp; Digital (ADD)</p>
              <p className="text-[11px] font-mono text-slate-500">
                Invite-Only Contract, Autopay &amp; Client Portal Setup
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onExitToSite}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:text-[#070B14] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Return to Website
          </button>
        </div>

        {loading ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center text-sm text-slate-500">
            Loading your private onboarding invite...
          </div>
        ) : error ? (
          <div className="bg-white rounded-3xl border border-red-200 p-10 text-center space-y-3">
            <p className="text-base font-bold text-red-700">{error}</p>
            <button
              type="button"
              onClick={onExitToSite}
              className="px-4 py-2 rounded-xl bg-[#070B14] text-white text-xs font-bold cursor-pointer"
            >
              Go to Aubain Design &amp; Digital
            </button>
          </div>
        ) : (
          <>
            {/* Proposal Breakdown Card */}
            {proposal && (
              <div
                className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm"
                data-testid="client-proposal-card"
              >
                <div className="bg-[#070B14] text-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
                      Prepared Exclusively For
                    </p>
                    <h1 className="text-2xl sm:text-3xl font-extrabold mt-1">
                      {proposal.businessName}
                    </h1>
                    <p className="text-sm text-slate-300 mt-1">
                      {proposal.contactName} · {proposal.trade} · {proposal.baseCity}
                    </p>
                  </div>
                  <div className="text-left sm:text-right">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-sky-500/20 text-sky-300 border border-sky-400/30">
                      {contract?.status === 'signed'
                        ? 'Contract Signed & Portal Unlocked'
                        : contract
                        ? 'Contract & Autopay Invite Ready'
                        : 'Awaiting Contract Invite'}
                    </span>
                    <p className="text-xs text-slate-400 mt-2">
                      Plan: <strong className="text-white">{planDef.name}</strong>
                    </p>
                  </div>
                </div>

                <div className="p-6 sm:p-8 space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                      <p className="text-xs text-slate-500">
                        {isTwelveMonth ? 'Initial Setup & Selected Add-Ons' : '50% Launch Deposit & Add-Ons'}
                      </p>
                      <p className="text-2xl font-mono font-extrabold text-[#070B14] mt-1">
                        {formatCurrency(setupAmount)}
                      </p>
                      <p className="text-[11px] text-amber-700 font-semibold mt-0.5">
                        {isTwelveMonth
                          ? hasPriorityExpress
                            ? '$150 setup fee & Priority Express are non-refundable'
                            : 'Only the initial $150 setup fee is non-refundable'
                          : hasPriorityExpress
                          ? 'Priority Express (+$150) is non-refundable'
                          : '50% at kickoff, 50% at launch'}
                      </p>
                    </div>
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                      <p className="text-xs text-slate-500">
                        {isTwelveMonth ? '12-Month Autopay Contract' : 'Post-Launch Maintenance'}
                      </p>
                      <p className="text-2xl font-mono font-extrabold text-[#2563EB] mt-1">
                        {formatCurrency(monthlyAmount)}/mo
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {isTwelveMonth
                          ? 'Full balance due if canceled early'
                          : `Month 1 FREE → $${MAINTENANCE_MONTHLY_RATE}/mo anytime`}
                      </p>
                    </div>
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                      <p className="text-xs text-slate-500">Domain &amp; API Billing</p>
                      <p className="text-sm font-bold text-[#070B14] mt-1">
                        URL Included (up to ${INCLUDED_DOMAIN_MAX_ANNUAL}/yr)
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Same Autopay card covers renewals &amp; API billing
                      </p>
                    </div>
                  </div>

                  {proposal.selectedAddons.length > 0 && (
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                        Selected Day-One Add-Ons
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {proposal.selectedAddons.map((id) => (
                          <span
                            key={id}
                            className="px-3 py-1.5 rounded-xl bg-blue-50 text-[#2563EB] border border-blue-200 text-xs font-bold"
                          >
                            {PACKAGE_ADDONS_MAP[id]?.name || id}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {(proposal.quoteNotes || proposal.scopeDetails) && (
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Custom Project Scope &amp; Deliverables
                      </p>
                      {proposal.quoteNotes && (
                        <p className="text-sm text-[#070B14] whitespace-pre-wrap">{proposal.quoteNotes}</p>
                      )}
                      {proposal.scopeDetails && (
                        <p className="text-xs text-slate-600 whitespace-pre-wrap pt-1 border-t border-slate-200">
                          Inquiry Details: {proposal.scopeDetails}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Gate Notice when Owner has NOT sent the official contract invite yet */}
            {!contract && (
              <div
                className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-5"
                data-testid="awaiting-contract-invite"
              >
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
                    <Clock className="w-5 h-5 text-[#2563EB]" />
                  </div>
                  <div>
                    <h2 className="text-lg font-extrabold text-[#070B14]">
                      Inquiry Received — Waiting on Official Contract &amp; Autopay Invite
                    </h2>
                    <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                      At Aubain Design &amp; Digital, you never pay or create a portal account until
                      all of your questions are answered and Marley sends your official contract,
                      Autopay, and Client Portal setup invite.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200">
                    <p className="font-extrabold text-emerald-900">1. Inquiry Sent</p>
                    <p className="text-emerald-700 mt-0.5">Received in Owner Portal</p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-blue-50 border border-blue-200">
                    <p className="font-extrabold text-[#2563EB]">2. Q&amp;A Reply</p>
                    <p className="text-slate-600 mt-0.5">Marley answers any questions via email</p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                    <p className="font-extrabold text-slate-700">3. Contract &amp; Autopay</p>
                    <p className="text-slate-500 mt-0.5">Sign, add card &amp; create login</p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                    <p className="font-extrabold text-slate-700">4. Live Build Queue</p>
                    <p className="text-slate-500 mt-0.5">Track progress in your portal</p>
                  </div>
                </div>
              </div>
            )}

            {/* Complete Invite-Only Onboarding: Contract + Autopay + Client Portal Login */}
            {contract && (
              <div
                className="bg-white rounded-3xl border-2 border-[#070B14] overflow-hidden shadow-md"
                data-testid="digital-contract-card"
              >
                <div className="bg-[#070B14] text-white px-6 py-5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <FileSignature className="w-5 h-5 text-sky-400" />
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
                        {isTwelveMonth
                          ? 'Binding 12-Month Contract + Required Autopay + Portal Setup'
                          : 'Outright Build Contract + Required Autopay + Portal Setup'}
                      </p>
                      <h2 className="text-lg font-extrabold">
                        Sign Agreement, Add Autopay Card &amp; Create Client Portal Login
                      </h2>
                    </div>
                  </div>
                  <span className="text-xs font-mono text-slate-300">
                    {isTwelveMonth
                      ? `12-Mo Term: ${contract.startDate} – ${contract.endDate}`
                      : `Issued: ${contract.startDate}`}
                  </span>
                </div>

                <div className="p-6 sm:p-8 space-y-6">
                  {/* Critical Billing & Legal Disclosures Banner */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-2.5">
                      <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-extrabold text-amber-950">
                          {isTwelveMonth
                            ? hasPriorityExpress
                              ? 'Non-Refundable Items: $150 Setup Fee + Priority Express'
                              : 'Non-Refundable Initial $150 Setup Fee'
                            : hasPriorityExpress
                            ? 'Non-Refundable Item: Priority Express (+$150)'
                            : 'Kickoff Deposit & Refund Policy'}
                        </p>
                        <p className="text-amber-900/80 mt-0.5 leading-relaxed">
                          {isTwelveMonth
                            ? hasPriorityExpress
                              ? 'Only the initial $150.00 setup fee and Priority Express turnaround (+$150.00) are non-refundable upon contract signature.'
                              : 'Only the initial $150.00 setup fee (and Priority Express, if selected) is non-refundable upon contract signature.'
                            : hasPriorityExpress
                            ? 'Priority Express turnaround (+$150.00) is non-refundable once selected. Your 50% launch deposit and other standard add-ons are not marked non-refundable.'
                            : 'Only the initial $150 setup fee (on the 12-Month Growth Plan) and Priority Express turnaround (if selected) are non-refundable.'}
                        </p>
                      </div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 flex items-start gap-2.5">
                      <Lock className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-extrabold text-red-950">
                          {isTwelveMonth
                            ? '12-Month Full-Balance Early Cancellation Rule'
                            : 'Cancelable $50/mo Post-Launch Maintenance'}
                        </p>
                        <p className="text-red-900/80 mt-0.5 leading-relaxed">
                          {isTwelveMonth
                            ? `Canceling early during the 12-month contract requires paying the entire remaining balance in full (${formatCurrency(
                                contract.monthlyAmount * 12
                              )} total contract minus payments made). Maintenance ($${MAINTENANCE_MONTHLY_RATE}/mo) is cancelable anytime once out of contract.`
                            : `Month 1 of bug fixes is FREE. After Month 1, $${MAINTENANCE_MONTHLY_RATE}/mo Autopay maintenance can be canceled at any time.`}
                        </p>
                      </div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-blue-50 border border-blue-200 flex items-start gap-2.5">
                      <CreditCard className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                      <div>
                        <p className="font-extrabold text-[#070B14]">Required Autopay Enrollment</p>
                        <p className="text-slate-700 mt-0.5 leading-relaxed">
                          An active payment card on file with Autopay enabled is required before
                          portal access is unlocked and build scheduling begins.
                        </p>
                      </div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-2.5">
                      <Globe className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-extrabold text-emerald-950">
                          URL Included (Up to ${INCLUDED_DOMAIN_MAX_ANNUAL}/yr) + Renewals &amp; API Billing
                        </p>
                        <p className="text-emerald-900/80 mt-0.5 leading-relaxed">
                          Initial domain registration up to ${INCLUDED_DOMAIN_MAX_ANNUAL}/year is
                          included. Your same Autopay card covers future domain renewals and any
                          third-party API billing setup.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Full Legal Contract Text */}
                  <pre className="text-xs sm:text-sm leading-relaxed text-slate-800 whitespace-pre-wrap font-sans bg-slate-50 border border-slate-200 rounded-2xl p-5 max-h-72 overflow-y-auto">
                    {contract.termsText}
                  </pre>

                  {contract.status === 'signed' ? (
                    <div
                      className="p-6 rounded-2xl bg-emerald-50 border border-emerald-300 space-y-4"
                      data-testid="contract-signed-receipt"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 text-emerald-900">
                          <ShieldCheck className="w-6 h-6 text-emerald-600 shrink-0" />
                          <div>
                            <h3 className="text-base font-extrabold">
                              Contract Signed, Autopay Enrolled &amp; Client Portal Unlocked
                            </h3>
                            <p className="text-xs text-emerald-800">
                              Signed by <strong>{contract.signerName}</strong> on {contract.signedAt} ·
                              Ref <span className="font-mono">{contract.contractHash}</span>
                            </p>
                          </div>
                        </div>
                        {unlockedAuth && onOnboardingComplete && (
                          <button
                            type="button"
                            data-testid="enter-unlocked-portal-btn"
                            onClick={() =>
                              onOnboardingComplete(unlockedAuth.clientToken, unlockedAuth.snapshot)
                            }
                            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#070B14] hover:bg-slate-800 text-white text-xs font-extrabold shadow-sm transition-colors cursor-pointer"
                          >
                            Enter My Client Portal
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                        <div className="bg-white rounded-xl border border-emerald-200 p-3">
                          <p className="text-slate-500">Autopay Card on File</p>
                          <p className="font-extrabold text-[#070B14] mt-0.5">
                            {contract.cardBrand || 'Card'} •••• {contract.cardLast4 || '4242'}
                          </p>
                          <p className="text-[11px] text-emerald-700 mt-0.5">
                            Domain renewals &amp; API billing authorized
                          </p>
                        </div>
                        <div className="bg-white rounded-xl border border-emerald-200 p-3">
                          <p className="text-slate-500">Client Portal Login</p>
                          <p className="font-extrabold text-[#070B14] mt-0.5 break-all">
                            {contract.portalLoginEmail || contract.clientEmail}
                          </p>
                          <p className="text-[11px] text-emerald-700 mt-0.5">Active &amp; Unlocked</p>
                        </div>
                        <div className="bg-white rounded-xl border border-emerald-200 p-3">
                          <p className="text-slate-500">Next Step</p>
                          <p className="font-extrabold text-[#070B14] mt-0.5">
                            Awaiting Owner Build Acceptance
                          </p>
                          <p className="text-[11px] text-slate-600 mt-0.5">
                            Track live queue &amp; build stages in your portal
                          </p>
                        </div>
                      </div>

                      {contract.signatureDataUrl ? (
                        <img
                          src={contract.signatureDataUrl}
                          alt={`Signature of ${contract.signerName}`}
                          className="h-20 bg-white rounded-xl border border-emerald-200 p-2"
                        />
                      ) : (
                        <p className="text-2xl italic font-serif text-[#070B14] bg-white px-4 py-2.5 rounded-xl border border-emerald-200 inline-block">
                          {contract.signerName}
                        </p>
                      )}
                    </div>
                  ) : (
                    <form onSubmit={handleCompleteOnboarding} className="space-y-6">
                      {signError && (
                        <p
                          data-testid="onboarding-error-banner"
                          className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3"
                        >
                          {signError}
                        </p>
                      )}

                      {/* STEP 1: Legal Signature */}
                      <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
                        <div className="flex items-center gap-2">
                          <span className="w-6 h-6 rounded-full bg-[#070B14] text-white text-xs font-extrabold flex items-center justify-center">
                            1
                          </span>
                          <h3 className="text-sm font-extrabold text-[#070B14]">
                            Digital Contract Signature
                          </h3>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1.5">
                            Full Legal Name (Authorized Signer) *
                          </label>
                          <input
                            type="text"
                            data-testid="esign-signer-name"
                            placeholder="Type your full legal name..."
                            value={signerName}
                            onChange={(e) => setSignerName(e.target.value)}
                            className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-[#070B14] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                              <PenTool className="w-3.5 h-3.5 text-[#2563EB]" />
                              Draw Signature Below (Optional if typing legal name)
                            </label>
                            <button
                              type="button"
                              onClick={clearSignaturePad}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-[#070B14] cursor-pointer"
                            >
                              <Eraser className="w-3.5 h-3.5" />
                              Clear
                            </button>
                          </div>
                          <canvas
                            ref={canvasRef}
                            width={640}
                            height={140}
                            onPointerDown={handlePointerDown}
                            onPointerMove={handlePointerMove}
                            onPointerUp={handlePointerUp}
                            onPointerLeave={handlePointerUp}
                            className="w-full h-32 rounded-2xl border-2 border-dashed border-slate-300 bg-white touch-none cursor-crosshair"
                          />
                        </div>
                      </div>

                      {/* STEP 2: Required Square Autopay Card or Square Hosted Checkout */}
                      <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="w-6 h-6 rounded-full bg-[#2563EB] text-white text-xs font-extrabold flex items-center justify-center">
                              2
                            </span>
                            <div>
                              <h3 className="text-sm font-extrabold text-[#070B14]">
                                Required Square Autopay Payment Information
                              </h3>
                              <p className="text-[11px] text-slate-500">
                                Charges {formatCurrency(contract.setupFee)} due at onboarding via
                                Square, activates Autopay, and covers future domain renewals &amp;
                                API billing.
                              </p>
                            </div>
                          </div>
                          {paymentMethod === 'card' && (
                            <button
                              type="button"
                              data-testid="onboarding-fill-test-card"
                              onClick={fillTestCard}
                              className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-[11px] font-bold text-slate-700 hover:border-[#2563EB] hover:text-[#2563EB] cursor-pointer"
                            >
                              Fill Test Card
                            </button>
                          )}
                        </div>

                        {serverSquareAvailable && (
                          <div
                            role="tablist"
                            aria-label="Autopay Method"
                            className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1 rounded-xl bg-white border border-slate-200"
                          >
                            <button
                              type="button"
                              role="tab"
                              data-testid="onboarding-method-card"
                              aria-selected={paymentMethod === 'card'}
                              onClick={() => {
                                setPaymentMethod('card');
                                setPendingSquareSession(null);
                                setSignError(null);
                              }}
                              className={`py-2 px-3 rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                                paymentMethod === 'card'
                                  ? 'bg-[#070B14] text-white'
                                  : 'text-slate-600 hover:text-[#070B14]'
                              }`}
                            >
                              <CreditCard className="w-3.5 h-3.5 text-[#38BDF8]" />
                              <span>Direct Autopay Card</span>
                            </button>
                            <button
                              type="button"
                              role="tab"
                              data-testid="onboarding-method-square"
                              aria-selected={paymentMethod === 'square'}
                              onClick={() => {
                                setPaymentMethod('square');
                                setSignError(null);
                              }}
                              className={`py-2 px-3 rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                                paymentMethod === 'square'
                                  ? 'bg-[#070B14] text-white'
                                  : 'text-slate-600 hover:text-[#070B14]'
                              }`}
                            >
                              <Lock className="w-3.5 h-3.5 text-[#38BDF8]" />
                              <span>Pay &amp; Enroll Autopay with Square</span>
                            </button>
                          </div>
                        )}

                        {paymentMethod === 'square' && serverSquareAvailable ? (
                          <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 text-xs text-slate-700 space-y-1.5">
                            <p className="font-extrabold text-[#070B14] flex items-center gap-1.5">
                              <ShieldCheck className="w-4 h-4 text-[#2563EB]" />
                              <span>Live Square Hosted Checkout &amp; Autopay Enrollment</span>
                            </p>
                            <p className="leading-relaxed">
                              Complete Step 1 (Signature), Step 3 (Portal Login), and the 3 checkboxes
                              below, then click <strong>Sign &amp; Pay with Square</strong> to open
                              your secure Square payment page.
                            </p>
                          </div>
                        ) : (
                          <>
                            <div className="grid grid-cols-1 sm:grid-cols-6 gap-3">
                              <div className="sm:col-span-3">
                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                  Card Number *
                                </label>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  autoComplete="cc-number"
                                  data-testid="onboarding-card-number"
                                  placeholder="4242 4242 4242 4242"
                                  value={cardNumber}
                                  onChange={(e) => setCardNumber(formatCardInput(e.target.value))}
                                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-mono text-[#070B14] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                  Expiry (MM/YY) *
                                </label>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  autoComplete="cc-exp"
                                  data-testid="onboarding-card-expiry"
                                  placeholder="12/29"
                                  value={cardExpiry}
                                  onChange={(e) => setCardExpiry(formatExpiryInput(e.target.value))}
                                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-mono text-[#070B14] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                                />
                              </div>
                              <div className="sm:col-span-1">
                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                  CVC *
                                </label>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  autoComplete="cc-csc"
                                  data-testid="onboarding-card-cvc"
                                  placeholder="424"
                                  maxLength={4}
                                  value={cardCvc}
                                  onChange={(e) =>
                                    setCardCvc(e.target.value.replace(/\D/g, '').slice(0, 4))
                                  }
                                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-mono text-[#070B14] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                                />
                              </div>
                            </div>
                            <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
                              <Lock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              Card numbers are validated securely and never stored in raw form — only card
                              brand and last 4 digits are retained on your billing profile.
                            </p>
                          </>
                        )}
                      </div>

                      {/* STEP 3: Create Client Portal Login */}
                      <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
                        <div className="flex items-center gap-2">
                          <span className="w-6 h-6 rounded-full bg-emerald-600 text-white text-xs font-extrabold flex items-center justify-center">
                            3
                          </span>
                          <div>
                            <h3 className="text-sm font-extrabold text-[#070B14] flex items-center gap-1.5">
                              <KeyRound className="w-4 h-4 text-emerald-600" />
                              Create Your Client Portal Login
                            </h3>
                            <p className="text-[11px] text-slate-500">
                              Unlocks private Client Portal access to track your build queue, live
                              progress stages, deliverables, billing, and rewards.
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                              Portal Login Email *
                            </label>
                            <input
                              type="email"
                              autoComplete="email"
                              data-testid="onboarding-login-email"
                              placeholder="you@yourbusiness.com"
                              value={portalLoginEmail}
                              onChange={(e) => setPortalLoginEmail(e.target.value)}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-[#070B14] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                              Create Password (min 8 chars) *
                            </label>
                            <input
                              type="password"
                              autoComplete="new-password"
                              data-testid="onboarding-login-password"
                              placeholder="••••••••"
                              value={portalPassword}
                              onChange={(e) => setPortalPassword(e.target.value)}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-[#070B14] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                              Confirm Password *
                            </label>
                            <input
                              type="password"
                              autoComplete="new-password"
                              data-testid="onboarding-login-confirm"
                              placeholder="••••••••"
                              value={portalPasswordConfirm}
                              onChange={(e) => setPortalPasswordConfirm(e.target.value)}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-[#070B14] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Mandatory Legal & Billing Checkboxes */}
                      <div className="space-y-3">
                        <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            data-testid="esign-consent-checkbox"
                            checked={agreedToTerms}
                            onChange={(e) => setAgreedToTerms(e.target.checked)}
                            className="mt-0.5 w-4 h-4 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
                          />
                          <span className="text-xs text-slate-700 leading-relaxed">
                            <strong>Contract &amp; Cancellation Terms:</strong> I agree to the{' '}
                            {contract.planName} Service Agreement above.{' '}
                            {isTwelveMonth
                              ? `I understand this is a binding 12-month contract at ${formatCurrency(
                                  contract.monthlyAmount
                                )}/mo, and if I cancel early I am required to pay the remaining contract balance in full. After Month 12, $${MAINTENANCE_MONTHLY_RATE}/mo maintenance may be canceled at any time.`
                              : `After Month 1 FREE bug fixes, optional $${MAINTENANCE_MONTHLY_RATE}/mo maintenance may be canceled at any time.`}
                          </span>
                        </label>

                        <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            data-testid="esign-autopay-checkbox"
                            checked={agreedToAutopayAndNonRefundable}
                            onChange={(e) => setAgreedToAutopayAndNonRefundable(e.target.checked)}
                            className="mt-0.5 w-4 h-4 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
                          />
                          <span className="text-xs text-slate-700 leading-relaxed">
                            <strong>Required Square Autopay &amp; Refund Policy:</strong> I authorize
                            automatic recurring billing (Autopay) via Square on my payment card above
                            and acknowledge that ONLY the initial $150.00 setup fee (and Priority
                            Express turnaround, if selected) is non-refundable.
                          </span>
                        </label>

                        <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            data-testid="esign-domain-checkbox"
                            checked={agreedToDomainAndApiBilling}
                            onChange={(e) => setAgreedToDomainAndApiBilling(e.target.checked)}
                            className="mt-0.5 w-4 h-4 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
                          />
                          <span className="text-xs text-slate-700 leading-relaxed">
                            <strong>
                              Included Domain (Up to ${INCLUDED_DOMAIN_MAX_ANNUAL}/yr) &amp; API
                              Billing Authorization:
                            </strong>{' '}
                            I understand my initial URL purchase is included (not to exceed $
                            {INCLUDED_DOMAIN_MAX_ANNUAL}/year), and I agree that the same payment
                            method provided above will be used for any future domain renewals or
                            third-party API billing setup required for my website.
                          </span>
                        </label>
                      </div>

                      {pendingSquareSession ? (
                        <div
                          data-testid="onboarding-square-handoff-panel"
                          className="p-5 rounded-2xl bg-blue-50 border-2 border-[#2563EB] space-y-4"
                        >
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-100 text-[#1D4ED8] text-[11px] font-extrabold uppercase tracking-wider">
                              <ShieldCheck className="w-3.5 h-3.5" />
                              Square Checkout Ready
                            </span>
                            <h4 className="font-display font-extrabold text-base text-[#070B14]">
                              Finish Your {formatCurrency(contract.setupFee)} Setup &amp; Autopay Enrollment on Square
                            </h4>
                            <p className="text-xs text-slate-700 leading-relaxed">
                              Square Hosted Checkout opens in its own full browser tab so it never
                              gets blocked inside an embedded preview frame. Click below to pay on
                              Square — this page automatically unlocks your Client Portal as soon as
                              Square confirms payment.
                            </p>
                          </div>

                          <a
                            href={pendingSquareSession.checkoutUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            data-testid="onboarding-open-square-tab-btn"
                            className="w-full py-3.5 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-extrabold transition-colors flex items-center justify-center gap-2 shadow-sm"
                          >
                            <Lock className="w-4 h-4" />
                            <span>
                              Open Square Checkout ({formatCurrency(contract.setupFee)} + Autopay)
                            </span>
                            <ExternalLink className="w-4 h-4" />
                          </a>

                          {squareHint && (
                            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
                              {squareHint}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                              type="button"
                              data-testid="onboarding-verify-square-btn"
                              disabled={verifyingSquare}
                              onClick={() =>
                                void checkPendingSquareOnboarding(
                                  pendingSquareSession.sessionId,
                                  true
                                )
                              }
                              className="px-4 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-xs font-bold text-[#070B14] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                            >
                              <RefreshCw
                                className={`w-3.5 h-3.5 text-[#2563EB] ${
                                  verifyingSquare ? 'animate-spin' : ''
                                }`}
                              />
                              <span>
                                {verifyingSquare
                                  ? 'Checking Square...'
                                  : 'I Completed Square Payment — Verify & Unlock Portal'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setPendingSquareSession(null);
                                setSquareHint(null);
                              }}
                              className="px-3 py-2 text-xs font-semibold text-slate-600 hover:text-[#070B14] cursor-pointer"
                            >
                              Edit Details or Switch to Direct Card
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            Timestamped SHA-256 E-Signature + Instant Client Portal Unlock
                          </span>
                          <button
                            type="submit"
                            disabled={signing}
                            data-testid="esign-submit-btn"
                            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold shadow-sm transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <Sparkles className="w-4 h-4" />
                            {signing
                              ? 'Preparing Secure Square Setup...'
                              : paymentMethod === 'square' && serverSquareAvailable
                              ? `Sign Contract & Pay with Square (${formatCurrency(
                                  contract.setupFee
                                )})`
                              : 'Sign Contract, Enable Autopay & Unlock Portal'}
                          </button>
                        </div>
                      )}
                    </form>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

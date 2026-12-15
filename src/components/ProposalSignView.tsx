import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eraser,
  FileSignature,
  Lock,
  PenTool,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { MAINTENANCE_MONTHLY_RATE, PACKAGE_ADDONS_MAP, PLANS, formatCurrency } from '../lib/pricing';
import type { AddonId, DigitalContract, PlanId } from '../types';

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
}

export const ProposalSignView: React.FC<ProposalSignViewProps> = ({ token, onExitToSite }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [proposal, setProposal] = useState<SanitizedProposal | null>(null);
  const [contract, setContract] = useState<DigitalContract | null>(null);
  const [accepting, setAccepting] = useState(false);

  // Digital Signature form state
  const [signerName, setSignerName] = useState('');
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [signing, setSigning] = useState(false);
  const [signError, setSignError] = useState<string | null>(null);
  const [hasDrawn, setHasDrawn] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  const fetchProposal = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/proposals/${encodeURIComponent(token)}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Proposal link could not be found.');
        return;
      }
      setProposal(data.proposal || null);
      setContract(data.contract || null);
      if (data.proposal?.contactName && !signerName) {
        setSignerName(data.proposal.contactName);
      }
    } catch {
      setError('Unable to load proposal right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProposal();
  }, [token]);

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

  const handleAcceptProposal = async () => {
    setAccepting(true);
    setError(null);
    try {
      const res = await fetch(`/api/proposals/${encodeURIComponent(token)}/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not accept proposal.');
        return;
      }
      if (data.contract) {
        setContract(data.contract);
      }
      setProposal((prev) =>
        prev
          ? {
              ...prev,
              status: data.status || 'proposal_accepted',
              proposalAcceptedAt: data.proposalAcceptedAt,
            }
          : prev
      );
    } catch {
      setError('Unable to reach server.');
    } finally {
      setAccepting(false);
    }
  };

  const handleSignContract = async (e: React.FormEvent) => {
    e.preventDefault();
    setSignError(null);
    if (signerName.trim().length < 2) {
      setSignError('Enter your full legal name.');
      return;
    }
    if (!agreedToTerms) {
      setSignError('Please check the consent box to confirm your digital signature.');
      return;
    }

    let signatureDataUrl = '';
    if (hasDrawn && canvasRef.current) {
      signatureDataUrl = canvasRef.current.toDataURL('image/png');
    }

    setSigning(true);
    try {
      const res = await fetch(`/api/proposals/${encodeURIComponent(token)}/sign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          signerName: signerName.trim(),
          agreedToTerms,
          signatureDataUrl: signatureDataUrl || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSignError(data.error || 'Unable to sign contract.');
        return;
      }
      setContract(data.contract);
      setProposal((prev) => (prev ? { ...prev, status: 'contract_signed' } : prev));
    } catch {
      setSignError('Unable to submit signature right now.');
    } finally {
      setSigning(false);
    }
  };

  const planDef = proposal ? PLANS[proposal.planId] || PLANS.growth_plan : PLANS.growth_plan;
  const isAccepted = Boolean(
    proposal?.proposalAcceptedAt ||
      proposal?.status === 'proposal_accepted' ||
      proposal?.status === 'contract_sent' ||
      proposal?.status === 'contract_signed' ||
      contract
  );

  return (
    <div className="min-h-screen bg-[#F4F7FB] text-[#070B14] py-10 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src="/assets/add-gaming-logo.png"
              alt="Aubain Design and Digital"
              className="w-10 h-10 rounded-xl bg-[#070B14] p-1 border border-slate-800 object-contain"
            />
            <div>
              <p className="text-sm font-extrabold text-[#070B14]">Aubain Design &amp; Digital (ADD)</p>
              <p className="text-[11px] font-mono text-slate-500">
                Custom Website Proposal &amp; Digital Agreement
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
            Loading your custom proposal...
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
                        ? 'Contract Signed'
                        : isAccepted
                        ? 'Proposal Accepted'
                        : 'Ready for Approval'}
                    </span>
                    <p className="text-xs text-slate-400 mt-2">
                      Plan: <strong className="text-white">{planDef.name}</strong>
                    </p>
                  </div>
                </div>

                <div className="p-6 sm:p-8 space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                      <p className="text-xs text-slate-500">Quoted Setup &amp; Add-Ons</p>
                      <p className="text-2xl font-mono font-extrabold text-[#070B14] mt-1">
                        {formatCurrency(proposal.quotedSetup)}
                      </p>
                    </div>
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                      <p className="text-xs text-slate-500">
                        {proposal.planId === 'growth_plan' ? '12-Month Contract Rate' : 'Optional Maintenance'}
                      </p>
                      <p className="text-2xl font-mono font-extrabold text-[#2563EB] mt-1">
                        {formatCurrency(proposal.quotedMonthly)}/mo
                      </p>
                    </div>
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                      <p className="text-xs text-slate-500">Maintenance Policy</p>
                      <p className="text-sm font-bold text-[#070B14] mt-1">
                        Flat ${MAINTENANCE_MONTHLY_RATE}/mo across the board
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {proposal.planId === 'growth_plan'
                          ? 'Included all 12 mos → $50/mo after'
                          : 'Month 1 FREE → Optional $50/mo'}
                      </p>
                    </div>
                  </div>

                  {proposal.selectedAddons.length > 0 && (
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                        Included Day-One Add-Ons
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
                          Client Inquiry Notes: {proposal.scopeDetails}
                        </p>
                      )}
                    </div>
                  )}

                  {!isAccepted ? (
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pt-4 border-t border-slate-200">
                      <p className="text-xs text-slate-600">
                        {proposal.planId === 'growth_plan'
                          ? 'Accepting this proposal automatically unlocks your 12-Month Digital Service Agreement below for instant e-signature.'
                          : 'Accepting this proposal notifies ADD immediately to kick off your Outright Build.'}
                      </p>
                      <button
                        type="button"
                        disabled={accepting}
                        data-testid="accept-proposal-btn"
                        onClick={handleAcceptProposal}
                        className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-bold shadow-sm transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        {accepting ? 'Accepting...' : 'Accept Proposal'}
                      </button>
                    </div>
                  ) : (
                    <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center gap-3 text-emerald-900">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                      <p className="text-sm font-semibold">
                        Proposal accepted{proposal.proposalAcceptedAt ? ` on ${proposal.proposalAcceptedAt}` : ''}.
                        {proposal.planId === 'growth_plan' && contract?.status !== 'signed'
                          ? ' Complete your digital signature on the 12-Month Contract below to launch your build.'
                          : ''}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Automated 12-Month Digital Contract & E-Signature Section */}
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
                        Automated 12-Month Agreement
                      </p>
                      <h2 className="text-lg font-extrabold">Digital Service Contract &amp; E-Signature</h2>
                    </div>
                  </div>
                  <span className="text-xs font-mono text-slate-300">
                    Term: {contract.startDate} – {contract.endDate}
                  </span>
                </div>

                <div className="p-6 sm:p-8 space-y-6">
                  <pre className="text-xs sm:text-sm leading-relaxed text-slate-800 whitespace-pre-wrap font-sans bg-slate-50 border border-slate-200 rounded-2xl p-5 max-h-72 overflow-y-auto">
                    {contract.termsText}
                  </pre>

                  {contract.status === 'signed' ? (
                    <div
                      className="p-6 rounded-2xl bg-emerald-50 border border-emerald-300 space-y-3"
                      data-testid="contract-signed-receipt"
                    >
                      <div className="flex items-center gap-2.5 text-emerald-900">
                        <ShieldCheck className="w-6 h-6 text-emerald-600" />
                        <div>
                          <h3 className="text-base font-extrabold">
                            12-Month Contract Digitally Signed &amp; Verified
                          </h3>
                          <p className="text-xs text-emerald-800">
                            Signed by <strong>{contract.signerName}</strong> on {contract.signedAt} ·
                            Ref <span className="font-mono">{contract.contractHash}</span>
                          </p>
                        </div>
                      </div>
                      {contract.signatureDataUrl ? (
                        <img
                          src={contract.signatureDataUrl}
                          alt={`Signature of ${contract.signerName}`}
                          className="h-24 bg-white rounded-xl border border-emerald-200 p-2"
                        />
                      ) : (
                        <p className="text-2xl italic font-serif text-[#070B14] bg-white px-4 py-3 rounded-xl border border-emerald-200 inline-block">
                          {contract.signerName}
                        </p>
                      )}
                      <p className="text-xs text-emerald-800">
                        Aubain Design and Digital has received your signed agreement and will message
                        you directly in your account portal to kick off your custom build.
                      </p>
                    </div>
                  ) : (
                    <form onSubmit={handleSignContract} className="space-y-4">
                      {signError && (
                        <p className="text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded-xl px-4 py-2.5">
                          {signError}
                        </p>
                      )}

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
                          className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm text-[#070B14] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                            <PenTool className="w-3.5 h-3.5 text-[#2563EB]" />
                            Draw Signature Below (Optional if typing full name)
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
                          height={150}
                          onPointerDown={handlePointerDown}
                          onPointerMove={handlePointerMove}
                          onPointerUp={handlePointerUp}
                          onPointerLeave={handlePointerUp}
                          className="w-full h-36 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 touch-none cursor-crosshair"
                        />
                      </div>

                      <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          data-testid="esign-consent-checkbox"
                          checked={agreedToTerms}
                          onChange={(e) => setAgreedToTerms(e.target.checked)}
                          className="mt-0.5 w-4 h-4 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
                        />
                        <span className="text-xs text-slate-700 leading-relaxed">
                          I agree to the 12-Month Zero-Down Growth Plan Service Agreement above (
                          {formatCurrency(contract.setupFee)} setup +{' '}
                          {formatCurrency(contract.monthlyAmount)}/mo for 12 months with maintenance
                          included, continuing at ${MAINTENANCE_MONTHLY_RATE}/mo after Month 12 until
                          canceled) and intend this submission to serve as my legally binding digital
                          signature.
                        </span>
                      </label>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                        <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                          <Lock className="w-3.5 h-3.5 text-emerald-600" />
                          Timestamped &amp; SHA-256 Verified E-Signature
                        </span>
                        <button
                          type="submit"
                          disabled={signing}
                          data-testid="esign-submit-btn"
                          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <Sparkles className="w-4 h-4" />
                          {signing ? 'Recording Signature...' : 'Sign 12-Month Contract'}
                        </button>
                      </div>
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

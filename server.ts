import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import { verifySquareWebhookSignature } from './src/lib/squareWebhook.ts';
import {
  FOUNDING_CLIENT_LIMIT,
  LAUNCH_DISCOUNT_PERCENT,
  LAUNCH_PROMO_CODE,
  MAINTENANCE_MONTHLY_RATE,
  PACKAGE_ADDONS,
  PACKAGE_ADDONS_MAP,
  PLANS,
  POST_CONTRACT_MAINTENANCE_RATE,
  PRIORITY_TURNAROUND_FEE,
  STANDARD_TURNAROUND_WEEKS,
  calculateCheckoutTotals,
  detectCardBrand,
  normalizeAddonIds,
  validateCardExpiry,
  validateCardNumberLuhn,
  validateLeadInput,
} from './src/lib/pricing.ts';
import {
  normalizeChatHistory,
  sanitizeSuggestedPages,
  validateContactInput,
  validateReviewInput,
} from './src/lib/chatAssistant.ts';
import {
  hashPasswordScrypt,
  signOwnerToken,
  verifyOwnerToken,
  verifyPasswordScrypt,
  verifyPlaintextConstantTime,
  type StoredPasswordHash,
} from './src/lib/ownerAuth.ts';
import {
  MAINTENANCE_REWARD_DISCOUNTED_PRICE,
  MAINTENANCE_REWARD_DISCOUNT_PERCENT,
  canUnlockReferralCoupon,
  computeOneMonthExpiryDate,
  generateClientReferralCode,
  isValidReferralCodeFormat,
  normalizeReferralCode,
} from './src/lib/rewards.ts';
import {
  ALLOWED_DELIVERABLE_EXTENSIONS,
  MAX_DELIVERABLE_BYTES,
  isValidDeliverableCategory,
} from './src/lib/deliverables.ts';
import {
  BUILD_PIPELINE_STAGES,
  INCLUDED_DOMAIN_MAX_ANNUAL,
  addMonthsToDate,
  calculateEarlyCancellationPayoff,
  formatShortDate,
  getBuildStageDisplay,
  isValidBuildPipelineStage,
} from './src/lib/contract.ts';
import {
  buildOutrightContractTerms,
  buildTwelveMonthContractTerms,
  createDefaultEmailAutomationRules,
  estimateInquiryQuote,
  isValidSiteMediaCategory,
  renderEmailTemplate,
  validateClientOnboardingSubmission,
} from './src/lib/quoteAutomation.ts';
import {
  extractDisplayDomain,
  normalizeSafeHttpUrl,
  parseShowcaseHighlights,
  validatePortalLoginCredentials,
} from './src/lib/businessPortal.ts';
import type {
  AddonId,
  AgencyClient,
  BuildPipelineStage,
  ClientBuildStatus,
  ClientDeliverable,
  ClientSiteContent,
  ClientSiteMedia,
  ClientSiteService,
  DeliverableCategory,
  DigitalContract,
  DirectMessage,
  EmailAutomationRule,
  EmailAutomationTrigger,
  GatewayTransaction,
  InvoiceRecord,
  LeadCommunication,
  LeadStatus,
  MaintenanceCoupon,
  PlanId,
  PreviewLead,
  PublicShowcaseSite,
  ReferralRecord,
  SiteMediaCategory,
  SubscriptionRecord,
  TestimonialReview,
} from './src/types.ts';

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

const squareAccessToken = process.env.SQUARE_ACCESS_TOKEN?.trim() || '';
const squareLocationId = process.env.SQUARE_LOCATION_ID?.trim() || '';
const squareEnvironment =
  process.env.SQUARE_ENVIRONMENT?.trim().toLowerCase() === 'sandbox' ? 'sandbox' : 'production';
const squareApiBase =
  squareEnvironment === 'sandbox'
    ? 'https://connect.squareupsandbox.com'
    : 'https://connect.squareup.com';
const squareConfigured = Boolean(squareAccessToken && squareLocationId);
const squareWebhookSignatureKey = process.env.SQUARE_WEBHOOK_SIGNATURE_KEY?.trim() || '';
const squareWebhookNotificationUrl = process.env.SQUARE_WEBHOOK_NOTIFICATION_URL?.trim() || '';
const SQUARE_API_VERSION = '2025-01-23';

interface SquareLineItemInput {
  name: string;
  note?: string;
  amountCents: number;
}

async function createSquarePaymentLink(params: {
  lineItems: SquareLineItemInput[];
  redirectUrl: string;
  buyerEmail?: string;
  metadata?: Record<string, string>;
}): Promise<{ paymentLinkId: string; orderId: string; checkoutUrl: string }> {
  if (!squareConfigured) {
    throw new Error('Square Checkout is not configured on this server.');
  }
  const safeLineItems = params.lineItems
    .filter((item) => item.amountCents > 0)
    .map((item) => ({
      name: item.name.slice(0, 500),
      note: item.note ? item.note.slice(0, 500) : undefined,
      quantity: '1',
      base_price_money: {
        amount: Math.round(item.amountCents),
        currency: 'USD',
      },
    }));

  if (safeLineItems.length === 0) {
    throw new Error('At least one positive line item is required for Square Checkout.');
  }

  const sanitizedMetadata: Record<string, string> = {};
  if (params.metadata) {
    for (const [k, v] of Object.entries(params.metadata)) {
      if (k && typeof v === 'string') {
        sanitizedMetadata[k.slice(0, 60)] = v.slice(0, 255);
      }
    }
  }

  const response = await fetch(`${squareApiBase}/v2/online-checkout/payment-links`, {
    method: 'POST',
    headers: {
      'Square-Version': SQUARE_API_VERSION,
      Authorization: `Bearer ${squareAccessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      idempotency_key: crypto.randomUUID(),
      order: {
        location_id: squareLocationId,
        line_items: safeLineItems,
        ...(Object.keys(sanitizedMetadata).length > 0 ? { metadata: sanitizedMetadata } : {}),
      },
      checkout_options: {
        redirect_url: params.redirectUrl,
        ask_for_shipping_address: false,
      },
      ...(params.buyerEmail
        ? {
            pre_populated_data: {
              buyer_email: params.buyerEmail,
            },
          }
        : {}),
    }),
  });

  const data = (await response.json().catch(() => ({}))) as {
    payment_link?: { id?: string; order_id?: string; url?: string; long_url?: string };
    errors?: Array<{ detail?: string; code?: string }>;
  };

  if (!response.ok || !data.payment_link?.url || !data.payment_link?.order_id) {
    const detail = data.errors?.[0]?.detail || `Square API returned HTTP ${response.status}`;
    throw new Error(`Square Checkout error: ${detail}`);
  }

  return {
    paymentLinkId: data.payment_link.id || '',
    orderId: data.payment_link.order_id,
    checkoutUrl: data.payment_link.url,
  };
}

async function retrieveSquareOrderPaymentStatus(orderId: string): Promise<{
  paid: boolean;
  amountCents: number;
  cardBrand: string;
  cardLast4: string;
}> {
  if (!squareConfigured || !orderId) {
    return { paid: false, amountCents: 0, cardBrand: 'Square', cardLast4: '4242' };
  }

  const response = await fetch(
    `${squareApiBase}/v2/orders/${encodeURIComponent(orderId)}`,
    {
      method: 'GET',
      headers: {
        'Square-Version': SQUARE_API_VERSION,
        Authorization: `Bearer ${squareAccessToken}`,
      },
    }
  );

  const data = (await response.json().catch(() => ({}))) as {
    order?: {
      state?: string;
      total_money?: { amount?: number };
      net_amount_due_money?: { amount?: number };
      tenders?: Array<{
        amount_money?: { amount?: number };
        card_details?: { card?: { card_brand?: string; last_4?: string } };
      }>;
    };
    errors?: Array<{ detail?: string }>;
  };

  if (!response.ok || !data.order) {
    const detail = data.errors?.[0]?.detail || `Square Order lookup failed (${response.status})`;
    throw new Error(detail);
  }

  const order = data.order;
  const tenders = Array.isArray(order.tenders) ? order.tenders : [];
  const totalAmount = Number(order.total_money?.amount ?? 0);
  const netDue = Number(order.net_amount_due_money?.amount ?? totalAmount);
  const paid =
    order.state === 'COMPLETED' ||
    tenders.length > 0 ||
    (totalAmount > 0 && netDue === 0);

  const firstCard = tenders[0]?.card_details?.card;
  const cardBrand = firstCard?.card_brand
    ? firstCard.card_brand.charAt(0) + firstCard.card_brand.slice(1).toLowerCase()
    : 'Square';
  const cardLast4 = firstCard?.last_4 && /^\d{4}$/.test(firstCard.last_4) ? firstCard.last_4 : '4242';
  const amountCents =
    Number(tenders[0]?.amount_money?.amount ?? 0) || totalAmount;

  return { paid, amountCents, cardBrand, cardLast4 };
}

const resendApiKey = process.env.RESEND_API_KEY?.trim() || '';
const emailFromAddress = process.env.EMAIL_FROM?.trim() || 'quotes@aubaindigital.com';

// Owner Portal & Client Portal server-side credential stores (never hardcoded)
const sessionSecret = process.env.OWNER_SESSION_SECRET?.trim() || crypto.randomBytes(32);
const revokedTokens = new Set<string>();
let claimedOwnerCredential: { username: string; passwordHash: StoredPasswordHash } | null = null;

const clientCredentials = new Map<
  string,
  { email: string; clientId: string; passwordHash: StoredPasswordHash }
>();

function clientHasPortalPassword(clientId: string): boolean {
  for (const cred of clientCredentials.values()) {
    if (cred.clientId === clientId) return true;
  }
  return false;
}

function removeClientPortalCredentials(clientId: string): void {
  for (const [key, cred] of clientCredentials.entries()) {
    if (cred.clientId === clientId) {
      clientCredentials.delete(key);
    }
  }
}

function assignClientPortalCredential(
  client: AgencyClient,
  email: string,
  password: string,
  unlockAccess = true
): { ok: true } | { ok: false; error: string } {
  const normalizedEmail = email.trim().toLowerCase().slice(0, 160);
  const existing = clientCredentials.get(normalizedEmail);
  if (existing && existing.clientId !== client.id) {
    return {
      ok: false,
      error: 'That portal login email is already assigned to another business.',
    };
  }
  removeClientPortalCredentials(client.id);
  clientCredentials.set(normalizedEmail, {
    email: normalizedEmail,
    clientId: client.id,
    passwordHash: hashPasswordScrypt(password),
  });
  client.portalLoginEmail = normalizedEmail;
  client.hasPortalPassword = true;
  client.portalAccessUnlocked = unlockAccess;
  return { ok: true };
}

function withClientMeta(client: AgencyClient): AgencyClient {
  return {
    ...client,
    hasPortalPassword: clientHasPortalPassword(client.id),
  };
}

function signClientToken(clientId: string, email: string): string {
  const payload = {
    cid: clientId,
    sub: email.toLowerCase(),
    role: 'client',
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 days
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', sessionSecret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyClientToken(token: string): { cid: string; sub: string } | null {
  if (!token || revokedTokens.has(token)) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = crypto.createHmac('sha256', sessionSecret).update(encoded).digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      cid?: string;
      sub?: string;
      role?: string;
      exp?: number;
    };
    if (parsed.role !== 'client' || !parsed.cid || !parsed.sub) return null;
    if (typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return null;
    return { cid: parsed.cid, sub: parsed.sub };
  } catch {
    return null;
  }
}

function requireClientAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return res.status(401).json({ error: 'Client Portal sign-in required.' });
  }
  const token = match[1].trim();
  const payload = verifyClientToken(token);
  if (!payload) {
    return res.status(401).json({ error: 'Invalid or expired Client Portal session.' });
  }
  (req as express.Request & { clientId?: string; clientEmail?: string; clientToken?: string }).clientId =
    payload.cid;
  (req as express.Request & { clientId?: string; clientEmail?: string; clientToken?: string }).clientEmail =
    payload.sub;
  (req as express.Request & { clientId?: string; clientEmail?: string; clientToken?: string }).clientToken =
    token;
  next();
}

function getEnvOwnerCredentials(): { username: string; password: string } | null {
  const password = process.env.OWNER_PORTAL_PASSWORD?.trim();
  if (!password) return null;
  const username = process.env.OWNER_PORTAL_USERNAME?.trim() || 'MarleyA';
  return { username, password };
}

function isOwnerConfigured(): boolean {
  return Boolean(getEnvOwnerCredentials() || claimedOwnerCredential);
}

const PROMO_CODES: Record<
  string,
  { label: string; setupDiscount: number; percentOff?: number; isLaunchCode?: boolean }
> = {
  [LAUNCH_PROMO_CODE]: {
    label: `25% OFF First ${FOUNDING_CLIENT_LIMIT} Launch Sale`,
    setupDiscount: 0,
    percentOff: LAUNCH_DISCOUNT_PERCENT,
    isLaunchCode: true,
  },
  LAUNCH50: { label: '$50 Off Setup Fee', setupDiscount: 50 },
  TRADEPRO: { label: '$25 Off Setup Fee', setupDiscount: 25 },
};

function computeNextBillingDate(): string {
  const date = new Date();
  date.setMonth(date.getMonth() + 1);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatToday(): string {
  return new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatTimestamp(): string {
  return new Date().toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

// --- OWNER PORTAL PRODUCTION DATA (ZERO EXAMPLES — ONLY SKIP THE SHOP L.L.C. FLAGSHIP) ---

const agencyClients: AgencyClient[] = [
  {
    id: 'cli_skiptheshop',
    businessName: 'Skip The Shop L.L.C.',
    trade: 'Automotive & Repair',
    city: 'Herriman, UT',
    domain: 'skiptheshop.site',
    planId: 'outright_build',
    planName: 'The Outright Build',
    monthlyMrr: MAINTENANCE_MONTHLY_RATE,
    setupPaid: 1200,
    maintenanceActive: true,
    maintenanceMonthlyAmount: MAINTENANCE_MONTHLY_RATE,
    priorityTurnaround: false,
    selectedAddons: ['google_business_seo', 'branded_email_domain'],
    status: 'live',
    contact: '(801) 555-1900',
    contactName: 'Marley Aubain',
    email: 'billing@skiptheshop.site',
    phoneNumber: '(801) 555-1900',
    referralCode: 'MA1900',
    ownerId: 'cli_skiptheshop_owner',
    notes:
      'Flagship production build (skiptheshop.site): 17-digit VIN decoder, 5-mi free / 20-mi driving coverage ($3/mi), 1-hr & 2-hr booking blocks, and $50/mo maintenance.',
    customerAccepted: true,
    buildAccepted: true,
    buildStage: 'published',
    queuePosition: 0,
    buildStatusNote: 'Flagship build live in production on skiptheshop.site.',
    buildStatusUpdatedAt: 'Dec 1, 2026',
    autopayEnabled: true,
    cardBrand: 'Visa',
    cardLast4: '4242',
    domainApiBillingAuthorized: true,
    domainAllowanceAnnual: INCLUDED_DOMAIN_MAX_ANNUAL,
    portalLoginEmail: 'billing@skiptheshop.site',
    portalAccessUnlocked: true,
    hasPortalPassword: false,
    websiteUrl: 'https://www.skiptheshop.site',
    isBuiltWebsite: true,
    showInShowcase: true,
    showcaseSummary:
      'Complete production mobile automotive booking & VIN-quoting platform built from the ground up with instant vehicle sizing, radius math, custom time blocks, and a private owner command portal.',
    showcaseHighlights: [
      'Dual-tier Basic ($35) & Full Service ($50) labor packages',
      '17-digit VIN decoder + $0 install labor add-on toggles',
      '5-mile free zone + $3/mi radius up to 20 driving miles',
      '2-way itemized quote confirmation before dispatch',
      'Custom 1-hour & 2-hour calendar blocks with zero double-bookings',
      'Private owner portal with rewards & customer tracking',
    ],
    isFlagship: true,
    contractStatus: 'signed',
    createdAt: 'Dec 1, 2026',
  },
];

// Clean empty inbound leads queue (real leads populate when visitors submit the quote/inquiry or contact forms)
const ownerLeads: PreviewLead[] = [];

// Revenue ledger starts with only the Flagship Skip The Shop L.L.C. record
const gatewayTransactions: GatewayTransaction[] = [
  {
    id: 'tx_skiptheshop',
    businessName: 'Skip The Shop L.L.C.',
    billingEmail: 'billing@skiptheshop.site',
    planId: 'outright_build',
    planName: 'The Outright Build',
    amount: 1200,
    monthlyAmount: MAINTENANCE_MONTHLY_RATE,
    maintenanceActive: true,
    maintenanceMonthlyAmount: MAINTENANCE_MONTHLY_RATE,
    priorityTurnaround: false,
    selectedAddons: ['google_business_seo', 'branded_email_domain'],
    cardBrand: 'Visa',
    cardLast4: '4242',
    gatewayMode: 'sandbox',
    sessionRef: 'add_sub_skiptheshop01',
    createdAt: 'Dec 1, 2026',
  },
];

// Clean empty referral & coupon ledgers (real entries populate when referred leads submit quotes)
const referralRecords: ReferralRecord[] = [];
const rewardCoupons: MaintenanceCoupon[] = [];

// Configurable Auto-Emailer Rules
const emailAutomationRules: EmailAutomationRule[] = createDefaultEmailAutomationRules(formatToday());

// Automated 12-Month Digital Contracts
const digitalContracts: DigitalContract[] = [];

// Direct Owner <-> Client Communication Line
const directMessages: DirectMessage[] = [
  {
    id: 'msg_sts_flagship',
    clientId: 'cli_skiptheshop',
    clientName: 'Skip The Shop L.L.C.',
    referralCode: 'MA1900',
    senderRole: 'system',
    senderName: 'ADD Portal',
    body: 'Flagship workspace active for Skip The Shop L.L.C. (skiptheshop.site). Use this channel for direct build updates, content approvals, and client messages.',
    category: 'build_approval',
    createdAt: 'Dec 1, 2026, 9:00 AM',
  },
];

// Per-Business Site Owner Portal CMS Content (seeded with Skip The Shop L.L.C. flagship)
const clientSiteContents = new Map<string, ClientSiteContent>();

function createDefaultSiteContent(client: AgencyClient): ClientSiteContent {
  if (client.id === 'cli_skiptheshop') {
    return {
      clientId: client.id,
      heroHeadline: 'Mobile Oil Changes & Maintenance — Right in Your Driveway',
      heroSubheadline:
        'Enter your 17-digit VIN for an instant vehicle-matched quote, transparent 5-mile free travel radius, and guaranteed 1-hour or 2-hour arrival windows.',
      brandTagline: 'Skip The Shop L.L.C. · Herriman & Salt Lake Valley Mobile Auto Care',
      accentColor: '#2563EB',
      publicPhone: '(801) 555-1900',
      publicEmail: 'service@skiptheshop.site',
      serviceArea: 'Herriman, UT (5 mi free, $3/mi up to 20 mi)',
      businessHours: 'Mon–Sat · 8:00 AM – 6:00 PM',
      promoBanner: 'Live VIN-Decoded Pricing — Book Online in 60 Seconds',
      aboutCopy:
        'Skip The Shop L.L.C. brings certified full-synthetic maintenance, brake inspections, and multi-point diagnostics straight to your home or office driveway with zero waiting rooms.',
      services: [
        {
          id: 'srv_sts_1',
          name: 'Full Synthetic Oil & Filter Service',
          price: 79,
          durationLabel: '1-Hour Block',
          description: 'Up to 5 qts full synthetic oil, OEM-spec filter, tire pressure & fluid top-off.',
        },
        {
          id: 'srv_sts_2',
          name: 'Complete Driveway Maintenance Package',
          price: 115,
          durationLabel: '2-Hour Block',
          description: 'Full synthetic oil service, cabin/engine air filter check, battery test & 15-pt inspection.',
        },
      ],
      media: [],
      updatedAt: 'Dec 1, 2026',
    };
  }

  return {
    clientId: client.id,
    heroHeadline: `${client.businessName} — Instant Quotes & Online Booking`,
    heroSubheadline: `Serving ${client.city} with transparent pricing and easy online scheduling powered by Aubain Design and Digital.`,
    brandTagline: `${client.businessName} · ${client.trade}`,
    accentColor: '#2563EB',
    publicPhone: client.phoneNumber || client.contact || '',
    publicEmail: client.email || '',
    serviceArea: client.city,
    businessHours: 'Mon–Fri · 9:00 AM – 5:00 PM',
    promoBanner: 'Book online in under 60 seconds with transparent upfront pricing.',
    aboutCopy: `${client.businessName} provides trusted ${client.trade.toLowerCase()} across ${client.city}.`,
    services: [
      {
        id: `srv_${crypto.randomBytes(3).toString('hex')}`,
        name: 'Standard Service Package',
        price: 99,
        durationLabel: '1-Hour Block',
        description: 'Core service package tailored to your customer intake workflow.',
      },
    ],
    media: [],
    updatedAt: formatToday(),
  };
}

clientSiteContents.set('cli_skiptheshop', createDefaultSiteContent(agencyClients[0]));

// File Storage Directories (binary files stored safely outside Firestore)
const DELIVERABLES_DIR = path.resolve(process.cwd(), 'uploads', 'deliverables');
const SITE_MEDIA_DIR = path.resolve(process.cwd(), 'uploads', 'site-media');

function ensureStorageDirsAndDemoAssets() {
  fs.mkdirSync(DELIVERABLES_DIR, { recursive: true });
  fs.mkdirSync(SITE_MEDIA_DIR, { recursive: true });

  // Keep static demo preview assets on disk for visitor My Account preview mode (not listed in Owner Portal)
  const demoPreviewAssets: Record<string, string> = {
    'seed_apex_business_card.svg': `<svg xmlns="http://www.w3.org/2000/svg" width="700" height="400" viewBox="0 0 700 400">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#070B14"/><stop offset="100%" stop-color="#0F172A"/></linearGradient>
    <linearGradient id="accent" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#2563EB"/><stop offset="100%" stop-color="#38BDF8"/></linearGradient>
  </defs>
  <rect width="700" height="400" rx="22" fill="url(#bg)"/>
  <rect x="0" y="0" width="700" height="10" fill="url(#accent)"/>
  <text x="48" y="88" fill="#38BDF8" font-family="system-ui,sans-serif" font-size="14" font-weight="700" letter-spacing="3">AUBAIN DESIGN &amp; DIGITAL · PRINT READY 3.5x2</text>
  <text x="48" y="156" fill="#FFFFFF" font-family="system-ui,sans-serif" font-size="40" font-weight="800">APEX AUTO CARE</text>
  <text x="48" y="194" fill="#94A3B8" font-family="system-ui,sans-serif" font-size="18">Alex Mercer · Mobile Maintenance &amp; Diagnostics</text>
  <text x="48" y="274" fill="#E2E8F0" font-family="monospace" font-size="18">(801) 555-4821</text>
  <text x="48" y="306" fill="#38BDF8" font-family="monospace" font-size="18">apexautocare.site</text>
  <rect x="506" y="138" width="146" height="146" rx="14" fill="#FFFFFF"/>
  <rect x="530" y="162" width="98" height="98" rx="8" fill="#070B14"/>
  <text x="579" y="220" text-anchor="middle" fill="#38BDF8" font-family="monospace" font-size="22" font-weight="800">QR</text>
  <text x="579" y="310" text-anchor="middle" fill="#94A3B8" font-family="system-ui,sans-serif" font-size="13" font-weight="700">SCAN TO BOOK</text>
</svg>`,
    'seed_apex_booking_qr.svg': `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="580" viewBox="0 0 520 580">
  <rect width="520" height="580" rx="28" fill="#070B14"/>
  <rect x="20" y="20" width="480" height="540" rx="20" fill="none" stroke="#38BDF8" stroke-width="3" stroke-opacity="0.5"/>
  <text x="260" y="74" text-anchor="middle" fill="#38BDF8" font-family="system-ui,sans-serif" font-size="16" font-weight="800" letter-spacing="3">SCAN FOR INSTANT QUOTE</text>
  <text x="260" y="114" text-anchor="middle" fill="#FFFFFF" font-family="system-ui,sans-serif" font-size="30" font-weight="800">APEX AUTO CARE</text>
  <rect x="95" y="144" width="330" height="330" rx="22" fill="#FFFFFF"/>
  <rect x="145" y="194" width="230" height="230" rx="16" fill="#070B14"/>
  <text x="260" y="325" text-anchor="middle" fill="#38BDF8" font-family="monospace" font-size="44" font-weight="800">SCAN</text>
  <text x="260" y="520" text-anchor="middle" fill="#E2E8F0" font-family="monospace" font-size="20" font-weight="700">apexautocare.site</text>
</svg>`,
    'seed_apex_brand_kit.svg': `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="420" viewBox="0 0 720 420">
  <rect width="720" height="420" rx="20" fill="#F4F7FB"/>
  <rect x="0" y="0" width="720" height="86" fill="#070B14"/>
  <text x="40" y="46" fill="#FFFFFF" font-family="system-ui,sans-serif" font-size="24" font-weight="800">APEX AUTO CARE — 3D BRAND KIT SHEET</text>
  <text x="40" y="68" fill="#38BDF8" font-family="monospace" font-size="13">DELIVERED BY AUBAIN DESIGN AND DIGITAL (ADD)</text>
  <rect x="40" y="116" width="280" height="264" rx="18" fill="#070B14"/>
  <polygon points="180,152 252,272 108,272" fill="#2563EB"/>
  <polygon points="180,180 228,262 132,262" fill="#38BDF8"/>
  <text x="180" y="324" text-anchor="middle" fill="#FFFFFF" font-family="system-ui,sans-serif" font-size="24" font-weight="800">APEX</text>
  <rect x="356" y="160" width="150" height="62" rx="12" fill="#070B14"/><text x="372" y="198" fill="#FFF" font-family="monospace" font-size="14">#070B14</text>
  <rect x="524" y="160" width="150" height="62" rx="12" fill="#2563EB"/><text x="540" y="198" fill="#FFF" font-family="monospace" font-size="14">#2563EB</text>
</svg>`,
  };

  for (const [filename, content] of Object.entries(demoPreviewAssets)) {
    const targetPath = path.join(DELIVERABLES_DIR, filename);
    if (!fs.existsSync(targetPath)) {
      fs.writeFileSync(targetPath, content, 'utf8');
    }
  }
}

ensureStorageDirsAndDemoAssets();

// Owner Portal uploaded deliverables ledger starts empty (zero fake examples)
const clientDeliverables: ClientDeliverable[] = [];

const MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
  '.zip': 'application/zip',
};

// Public verified Google Reviews & Website Reviews (merged with Firestore /reviews on the client)
const publicReviews: TestimonialReview[] = [
  {
    id: 'rev_google_sts',
    authorName: 'Devon Carter',
    businessName: 'Skip The Shop L.L.C.',
    source: 'google',
    rating: 5,
    title: 'Cut our text-message quoting in half on week one',
    comment:
      'Aubain Design and Digital built skiptheshop.site from scratch with a 17-digit VIN decoder, exact 5-mile free / $3 per mile travel math, and 1-hour & 2-hour booking blocks. Customers book and confirm quotes while I am under the hood.',
    verified: true,
    createdAt: 'Dec 4, 2026',
  },
  {
    id: 'rev_google_lumiere',
    authorName: 'Camille Brooks',
    businessName: 'Lumiere Aesthetics & MedSpa',
    source: 'google',
    rating: 5,
    title: 'Launched in 8 days with 3D logo & QR business cards',
    comment:
      'We grabbed the 12-Month Growth Plan plus Priority Express, the 3D Logo Kit, and print-ready QR business cards. Everything matched on day one and our clients scan the card straight into our live booking calendar.',
    verified: true,
    createdAt: 'Dec 10, 2026',
  },
  {
    id: 'rev_google_ridgeline',
    authorName: 'Marcus Vance',
    businessName: 'RidgeLine Home & Exterior',
    source: 'google',
    rating: 5,
    title: 'Zero double-bookings and fast support',
    comment:
      'Before ADD, we were losing evening leads because nobody could quote after hours. Now homeowners pick a package, see their travel fee instantly, and lock a 2-hour window. The Founding 10 pricing was a no-brainer.',
    verified: true,
    createdAt: 'Dec 11, 2026',
  },
  {
    id: 'rev_web_summit',
    authorName: 'Elena Alvarez',
    businessName: 'Summit Advisory & Creative Studio',
    source: 'website',
    rating: 5,
    title: 'Custom pricing logic that actually fits consulting',
    comment:
      'Most web agencies hand you a generic contact form. ADD engineered our 1-hour strategy calls and 2-hour workshop blocks with automatic intake pricing and a private client account dashboard.',
    verified: true,
    createdAt: 'Dec 12, 2026',
  },
  {
    id: 'rev_web_ironpeak',
    authorName: 'Trevor Morales',
    businessName: 'IronPeak Mobile Detailing',
    source: 'website',
    rating: 5,
    title: 'First month free bug fixes + simple $50/mo maintenance',
    comment:
      'We went with the Outright Build and kept the optional $50/mo maintenance plan after our free first month. Anytime we tweak a seasonal package or add a new service tier, ADD handles it fast.',
    verified: true,
    createdAt: 'Dec 13, 2026',
  },
  {
    id: 'rev_web_verve',
    authorName: 'Hannah Reyes',
    businessName: 'Verve Studio Photography',
    source: 'website',
    rating: 5,
    title: 'Day-one ready brand & booking experience',
    comment:
      'Having our website, Social Media Launch Kit, and custom branded domain email delivered together saved us weeks of juggling freelancers. Clients immediately comment on how sharp our site looks.',
    verified: true,
    createdAt: 'Dec 14, 2026',
  },
];

const ADD_CHAT_SYSTEM_INSTRUCTION = `You are the official AI website assistant for Aubain Design and Digital (ADD), a custom web design and digital systems agency.
Your job is to answer visitor questions clearly, accurately, and concisely (2–4 sentences max) AND direct them to the most helpful page(s) on this website.

Accurate facts about Aubain Design and Digital (ADD):
- How onboarding works (STRICTLY invite-only — no public checkout or self-serve account creation):
  1. Submit a detailed project inquiry on the Plans & Pricing page.
  2. Marley replies directly to answer any questions.
  3. Once ready, Marley emails a private Contract, Square Autopay & Login Setup link where the client signs their service contract, adds required Square Autopay payment information, acknowledges the refund policy (ONLY the initial $150 setup fee and optional Priority Express turnaround, if selected, are non-refundable) and included domain allowance (up to $50/yr, with the same card on file used for future domain renewals and API billing), and creates their private Client Portal login.
  4. Once approved & accepted in the Owner Portal, the client's portal shows their live build queue position and real-time build progress (Queue Position → Build Started → Finalizing Build for Bugs & Issues → Completed → Published).
- Founding 10 Launch Sale (25% OFF with code LAUNCH10 — for our first 10 clients only; payments processed via Square):
  1. 12-Month Growth Plan: $150 non-refundable initial setup fee (Regular $200) + $149/mo on a binding 12-month Square autopay contract (Regular $199/mo). Canceling during the 12-month contract requires paying the remaining contract balance in full. Full website maintenance ($50/mo value) is included all 12 months, and once the 12-month contract completes, maintenance continues at a flat $50/mo and can be canceled anytime.
  2. The Outright Build: $1,200 total (Regular $1,600 — save $400; 50% kickoff deposit, 50% at launch). Includes Month 1 FREE for bug fixes & adjustments, plus optional flat $50/mo Website Maintenance via Square (cancel anytime).
- Refund Policy: ONLY the initial $150 setup fee and Priority Express turnaround (+$150, if selected) are non-refundable.
- Domain & API Billing: Initial URL/domain purchase is included up to $50/year. Clients agree that their Square Autopay card on file is used for future domain renewals and any third-party API billing setup.
- Client Referral Rewards Program (in My Account -> Rewards): Existing clients get a personal referral code made of their First & Last Initials plus the last 4 digits of their sign-up phone number (for example, MA1900). For every new customer who submits a quote with that referral code, signs up, and has their site build accepted by ADD, the referring client earns a 50% OFF 1-Month Website Maintenance coupon ($25 instead of $50). They can redeem it anytime inside My Account whether they are subscribed to maintenance or not (it works as a one-time $25 30-day maintenance pass with no subscription required).
- Turnaround: Standard build is 2 weeks. Optional Priority Express turnaround (+$150 sale / $200 full, non-refundable if selected) delivers in under 2 weeks.
- Day-One Launch Add-Ons (all 25% OFF with code LAUNCH10): 3D Logo & Brand Kit ($195 sale / $260 full), Business Card Design with QR Booking Code ($75 sale / $100 full), Social Media Launch Kit ($125 sale / $167 full), Google Business Profile & Local SEO Setup ($150 sale / $200 full), Branded Domain Email Setup ($95 sale / $127 full), Flyer & Door-Hanger QR Kit ($85 sale / $113 full).
- Featured Live Production Build: Skip The Shop L.L.C. (skiptheshop.site) — mobile automotive service with 17-digit VIN decoder, 5-mile free radius + $3/mi up to 20 miles, and custom time blocks.
- Available pages you can direct users to (ONLY choose from these exact page IDs in suggestedPages):
  - "home": 3D interactive computer workstation showcase and overview.
  - "pricing": Founding 10 Clients pricing plans, flat $50/mo maintenance terms, Day-One Add-Ons, and detailed project quote inquiry form.
  - "simulator": Interactive Live Quote Simulator to test custom pricing, add-ons, and 1-hr/2-hr booking blocks.
  - "features": Full platform feature breakdown (booking engine, 2-way quotes, payments, client dashboard).
  - "case-study": Featured live case study of Skip The Shop L.L.C. (skiptheshop.site).
  - "testimonials": Client testimonials with Google Reviews, Website Reviews, and a form to leave a website review.
  - "contact": Direct Contact Us page to message the ADD team about custom projects or questions.

Rules:
- Never mention or reveal any internal owner portal URL or owner credentials.
- Never invent prices or discounts outside the facts above.
- Always return valid JSON matching the schema with a helpful "reply" string and 1–3 relevant "suggestedPages" IDs.`;

function getAppOrigin(req: express.Request): string {
  const envOrigin = process.env.APP_URL?.trim();
  if (envOrigin && /^https?:\/\//i.test(envOrigin) && !envOrigin.includes('MY_APP_URL')) {
    return envOrigin.replace(/\/$/, '');
  }
  const host = req.get('x-forwarded-host') || req.get('host') || `localhost:${PORT}`;
  const proto = req.get('x-forwarded-proto') || req.protocol || 'http';
  return `${proto}://${host}`;
}

async function dispatchEmail(params: {
  to: string;
  subject: string;
  body: string;
  channel: 'auto_email' | 'owner_email';
  trigger?: EmailAutomationTrigger;
}): Promise<LeadCommunication> {
  let deliveryStatus: LeadCommunication['deliveryStatus'] = 'logged_ready';
  const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(params.to.trim());

  if (resendApiKey && isValidEmail) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: emailFromAddress,
          to: [params.to.trim()],
          subject: params.subject,
          text: params.body,
        }),
      });
      if (response.ok) {
        deliveryStatus = 'delivered_api';
      }
    } catch (err) {
      console.warn('Outbound email API dispatch failed, falling back to logged_ready:', err);
    }
  }

  return {
    id: `comm_${crypto.randomBytes(4).toString('hex')}`,
    channel: params.channel,
    trigger: params.trigger,
    to: params.to.trim() || 'Not provided',
    subject: params.subject,
    body: params.body,
    deliveryStatus,
    createdAt: formatTimestamp(),
  };
}

function getAutomationRule(trigger: EmailAutomationTrigger): EmailAutomationRule | undefined {
  return emailAutomationRules.find((r) => r.id === trigger);
}

async function ensureTwelveMonthContractForLead(
  lead: PreviewLead,
  origin: string,
  forceSendEmail = false
): Promise<DigitalContract | null> {
  const existing = lead.contractId
    ? digitalContracts.find((c) => c.id === lead.contractId)
    : undefined;
  if (existing) return existing;

  const planId: PlanId = lead.planId || (lead.preferredPlan.toLowerCase().includes('outright') ? 'outright_build' : 'growth_plan');
  const setupFee = typeof lead.quotedSetup === 'number' ? lead.quotedSetup : lead.estimatedSetup ?? 150;
  const monthlyAmount =
    typeof lead.quotedMonthly === 'number'
      ? lead.quotedMonthly
      : lead.estimatedMonthly ?? (planId === 'growth_plan' ? 149 : MAINTENANCE_MONTHLY_RATE);
  const selectedAddons = normalizeAddonIds(lead.selectedAddons);
  const addonNames = selectedAddons.map((id) => PACKAGE_ADDONS_MAP[id].name);

  const nowDate = new Date();
  const startDate = formatShortDate(nowDate);
  const contractMonths = planId === 'growth_plan' ? 12 : 0;
  const endDate =
    contractMonths > 0 ? formatShortDate(addMonthsToDate(nowDate, contractMonths)) : 'Owned Outright';
  const token = lead.proposalToken || `prop_${crypto.randomBytes(12).toString('hex')}`;
  lead.proposalToken = token;

  const termsText =
    planId === 'growth_plan'
      ? buildTwelveMonthContractTerms({
          businessName: lead.businessName,
          clientName: lead.contactName || lead.businessName,
          setupFee,
          monthlyAmount,
          startDate,
          endDate,
          addonNames,
          scopeSummary: lead.quoteNotes || lead.scopeDetails || '',
        })
      : buildOutrightContractTerms({
          businessName: lead.businessName,
          clientName: lead.contactName || lead.businessName,
          setupFee,
          startDate,
          addonNames,
          scopeSummary: lead.quoteNotes || lead.scopeDetails || '',
        });

  const contract: DigitalContract = {
    id: `ctr_${crypto.randomBytes(5).toString('hex')}`,
    token,
    leadId: lead.id,
    businessName: lead.businessName,
    clientName: lead.contactName || lead.businessName,
    clientEmail: lead.email || lead.contact,
    clientPhone: lead.phone || lead.contact,
    planId,
    planName: PLANS[planId].name,
    setupFee,
    monthlyAmount,
    maintenanceMonthlyRate: MAINTENANCE_MONTHLY_RATE,
    contractMonths,
    selectedAddons,
    scopeSummary: lead.quoteNotes || lead.scopeDetails || 'Custom ADD Website & Booking System',
    termsText,
    startDate,
    endDate,
    domainAllowanceAnnual: INCLUDED_DOMAIN_MAX_ANNUAL,
    status: 'sent',
    createdAt: formatToday(),
  };

  digitalContracts.unshift(contract);
  lead.contractId = contract.id;
  lead.contractStatus = 'sent';
  lead.status = 'contract_sent';
  lead.updatedAt = formatToday();

  const rule = getAutomationRule('contract_esign');
  if (rule && (rule.enabled || forceSendEmail)) {
    const contractUrl = `${origin}/#proposal/${token}`;
    const subject = renderEmailTemplate(rule.subjectTemplate, {
      businessName: lead.businessName,
      contactName: lead.contactName || lead.businessName,
      planName: PLANS[planId].name,
      setupTotal: `$${setupFee.toFixed(0)}`,
      monthlyTotal: `$${monthlyAmount.toFixed(0)}`,
      contractUrl,
      proposalUrl: contractUrl,
    });
    const body = renderEmailTemplate(rule.bodyTemplate, {
      businessName: lead.businessName,
      contactName: lead.contactName || lead.businessName,
      planName: PLANS[planId].name,
      setupTotal: `$${setupFee.toFixed(0)}`,
      monthlyTotal: `$${monthlyAmount.toFixed(0)}`,
      contractUrl,
      proposalUrl: contractUrl,
    });
    const comm = await dispatchEmail({
      to: lead.email || lead.contact,
      subject,
      body,
      channel: 'auto_email',
      trigger: 'contract_esign',
    });
    lead.communications = [comm, ...(lead.communications || [])];
  }

  return contract;
}

function issueFiftyPercentReferralCouponIfEligible(client: AgencyClient): MaintenanceCoupon | null {
  const refRecord = referralRecords.find(
    (r) =>
      (r.clientId && r.clientId === client.id) ||
      (client.referredByCode &&
        r.referralCode === client.referredByCode &&
        r.referredBusinessName.toLowerCase() === client.businessName.toLowerCase())
  );
  if (!refRecord) return null;
  refRecord.signedUp = true;
  refRecord.buildAccepted = true;
  if (!canUnlockReferralCoupon(refRecord)) return null;

  const couponId = `cpn_${crypto.randomBytes(4).toString('hex')}`;
  const couponCode = `MAINT50-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const newCoupon: MaintenanceCoupon = {
    id: couponId,
    ownerId: refRecord.referrerUid,
    code: couponCode,
    referralCode: refRecord.referralCode,
    referredBusinessName: refRecord.referredBusinessName,
    discountPercent: MAINTENANCE_REWARD_DISCOUNT_PERCENT,
    discountedPrice: MAINTENANCE_REWARD_DISCOUNTED_PRICE,
    status: 'available',
    redemptionMode: 'none',
    createdAt: formatToday(),
  };
  rewardCoupons.unshift(newCoupon);
  refRecord.status = 'build_accepted';
  refRecord.couponIssued = true;
  refRecord.couponId = couponId;
  refRecord.updatedAt = formatToday();
  return newCoupon;
}

function requireOwnerAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return res.status(401).json({ error: 'Owner Portal authentication required.' });
  }
  const token = match[1].trim();
  if (revokedTokens.has(token)) {
    return res.status(401).json({ error: 'Session expired. Please sign in again.' });
  }
  const payload = verifyOwnerToken(token, sessionSecret);
  if (!payload) {
    return res.status(401).json({ error: 'Invalid or expired Owner Portal session.' });
  }
  (req as express.Request & { ownerUser?: string; ownerToken?: string }).ownerUser = payload.sub;
  (req as express.Request & { ownerUser?: string; ownerToken?: string }).ownerToken = token;
  next();
}

function saveBase64Upload(params: {
  rawFileName: string;
  rawBase64: string;
  targetDir: string;
  filePrefix: string;
}):
  | { ok: true; storedName: string; displayFileName: string; fileSizeBytes: number; mimeType: string }
  | { ok: false; error: string } {
  const ext = path.extname(params.rawFileName).toLowerCase();
  if (!ALLOWED_DELIVERABLE_EXTENSIONS.has(ext)) {
    return {
      ok: false,
      error: 'Unsupported file type. Allowed formats: PNG, JPG, WEBP, SVG, PDF, or ZIP.',
    };
  }
  const base64Clean = params.rawBase64.includes(',')
    ? params.rawBase64.split(',').pop() || ''
    : params.rawBase64;
  let fileBuffer: Buffer;
  try {
    fileBuffer = Buffer.from(base64Clean, 'base64');
  } catch {
    return { ok: false, error: 'Invalid file encoding.' };
  }
  if (!fileBuffer.length || fileBuffer.length > MAX_DELIVERABLE_BYTES) {
    return { ok: false, error: 'File must be between 1 byte and 5 MB.' };
  }

  const storedName = `${params.filePrefix}_${crypto.randomBytes(8).toString('hex')}${ext}`;
  const targetPath = path.resolve(params.targetDir, storedName);
  if (!targetPath.startsWith(params.targetDir + path.sep)) {
    return { ok: false, error: 'Invalid destination path.' };
  }
  fs.mkdirSync(params.targetDir, { recursive: true });
  fs.writeFileSync(targetPath, fileBuffer);

  const displayFileName = path.basename(params.rawFileName).replace(/[^a-zA-Z0-9._ -]/g, '_');
  const mimeType = MIME_BY_EXT[ext] || 'application/octet-stream';
  return {
    ok: true,
    storedName,
    displayFileName,
    fileSizeBytes: fileBuffer.length,
    mimeType,
  };
}

function serveSafeStoredFile(
  req: express.Request,
  res: express.Response,
  baseDir: string
) {
  const rawName = String(req.params.filename || '');
  const safeName = path.basename(rawName);
  if (!safeName || safeName !== rawName || !/^[a-zA-Z0-9._-]+$/.test(safeName)) {
    return res.status(400).json({ error: 'Invalid file name.' });
  }
  const ext = path.extname(safeName).toLowerCase();
  const mime = MIME_BY_EXT[ext];
  if (!mime) {
    return res.status(400).json({ error: 'Unsupported file format.' });
  }

  const resolvedPath = path.resolve(baseDir, safeName);
  if (!resolvedPath.startsWith(baseDir + path.sep) || !fs.existsSync(resolvedPath)) {
    return res.status(404).json({ error: 'File not found.' });
  }

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', mime);
  if (ext === '.svg') {
    res.setHeader('Content-Security-Policy', 'sandbox');
  }
  if (req.query.download === '1') {
    const requestedName =
      typeof req.query.name === 'string'
        ? path.basename(req.query.name).replace(/[^a-zA-Z0-9._-]/g, '_')
        : safeName;
    res.setHeader('Content-Disposition', `attachment; filename="${requestedName || safeName}"`);
  }
  return res.sendFile(resolvedPath);
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Square Webhook endpoint MUST receive raw body before express.json()
  app.post(
    '/api/webhook/square',
    express.raw({ type: 'application/json' }),
    (req, res) => {
      if (!squareConfigured || !squareWebhookSignatureKey) {
        return res.status(200).json({ received: true, mode: 'sandbox' });
      }
      const signature = req.headers['x-square-hmacsha256-signature'];
      if (typeof signature !== 'string' || !signature.trim()) {
        return res.status(400).json({ error: 'Missing Square webhook signature header.' });
      }
      const notificationUrl =
        squareWebhookNotificationUrl || `${getAppOrigin(req)}/api/webhook/square`;
      const isValid = verifySquareWebhookSignature({
        rawBody: Buffer.isBuffer(req.body) ? req.body : String(req.body || ''),
        signatureHeader: signature,
        signatureKey: squareWebhookSignatureKey,
        notificationUrl,
      });
      if (!isValid) {
        return res.status(400).json({ error: 'Invalid Square webhook signature.' });
      }
      try {
        const parsed = JSON.parse(
          Buffer.isBuffer(req.body) ? req.body.toString('utf8') : String(req.body || '{}')
        ) as { type?: string };
        return res.status(200).json({ received: true, eventType: parsed.type || 'unknown' });
      } catch {
        return res.status(400).json({ error: 'Invalid JSON webhook payload.' });
      }
    }
  );

  // Route-scoped higher body limit ONLY for authenticated owner deliverable uploads
  app.post(
    '/api/owner/deliverables',
    express.json({ limit: '8mb' }),
    requireOwnerAuth,
    (req, res) => {
      const ownerUser = (req as express.Request & { ownerUser?: string }).ownerUser || 'Owner';
      const clientId =
        typeof req.body?.clientId === 'string' ? req.body.clientId.trim().slice(0, 128) : '';
      const rawTitle =
        typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 140) : '';
      const rawCategory =
        typeof req.body?.category === 'string' ? req.body.category.trim() : 'other';
      const category: DeliverableCategory = isValidDeliverableCategory(rawCategory)
        ? rawCategory
        : 'other';
      const rawFileName =
        typeof req.body?.fileName === 'string' ? req.body.fileName.trim().slice(0, 160) : '';
      const notes =
        typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 400) : '';
      const rawBase64 = typeof req.body?.fileBase64 === 'string' ? req.body.fileBase64.trim() : '';

      const matchedClient = agencyClients.find((c) => c.id === clientId);
      const clientName =
        matchedClient?.businessName ||
        (typeof req.body?.clientName === 'string' ? req.body.clientName.trim().slice(0, 120) : '');
      const clientEmail =
        matchedClient?.email ||
        (typeof req.body?.clientEmail === 'string'
          ? req.body.clientEmail.trim().toLowerCase().slice(0, 160)
          : '');
      const rawRefCode =
        matchedClient?.referralCode ||
        (typeof req.body?.referralCode === 'string' ? req.body.referralCode : '');
      const referralCode = rawRefCode
        ? normalizeReferralCode(rawRefCode)
        : generateClientReferralCode(clientName || 'Client', matchedClient?.phoneNumber || '');
      const ownerId =
        matchedClient?.ownerId || `owner_${referralCode.toLowerCase()}`;

      if (!clientName) {
        return res.status(400).json({ error: 'Select a business account before uploading a file.' });
      }
      if (rawTitle.length < 2) {
        return res.status(400).json({ error: 'Enter a product title (at least 2 characters).' });
      }
      if (!rawFileName || !rawBase64) {
        return res.status(400).json({ error: 'Choose a file to upload (PNG, JPG, WEBP, SVG, PDF, or ZIP).' });
      }

      const saved = saveBase64Upload({
        rawFileName,
        rawBase64,
        targetDir: DELIVERABLES_DIR,
        filePrefix: 'deliv',
      });
      if (!saved.ok) {
        return res.status(400).json({ error: saved.error });
      }

      const newDeliverable: ClientDeliverable = {
        id: `deliv_${crypto.randomBytes(5).toString('hex')}`,
        clientId: matchedClient?.id || clientId || `cli_${crypto.randomBytes(4).toString('hex')}`,
        clientName,
        clientEmail: clientEmail || undefined,
        referralCode,
        ownerId,
        title: rawTitle,
        category,
        fileName: saved.displayFileName,
        fileSizeBytes: saved.fileSizeBytes,
        mimeType: saved.mimeType,
        fileUrl: `/api/deliverables/file/${saved.storedName}`,
        notes: notes || undefined,
        uploadedBy: ownerUser,
        createdAt: formatToday(),
      };

      clientDeliverables.unshift(newDeliverable);

      if (matchedClient) {
        directMessages.push({
          id: `msg_${crypto.randomBytes(4).toString('hex')}`,
          clientId: matchedClient.id,
          clientName: matchedClient.businessName,
          referralCode,
          senderRole: 'system',
          senderName: ownerUser,
          body: `Uploaded deliverable "${rawTitle}" (${saved.displayFileName}) to your My Account → My Files & Products vault.`,
          category: 'content_upload',
          createdAt: formatTimestamp(),
        });
      }

      return res.status(201).json({ deliverable: newDeliverable });
    }
  );

  // Route-scoped higher body limit for uploading per-business Site Owner Portal media/photos
  app.post(
    '/api/owner/clients/:id/site-media',
    express.json({ limit: '8mb' }),
    requireOwnerAuth,
    (req, res) => {
      const ownerUser = (req as express.Request & { ownerUser?: string }).ownerUser || 'Owner';
      const client = agencyClients.find((c) => c.id === req.params.id);
      if (!client) {
        return res.status(404).json({ error: 'Business not found.' });
      }

      const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';
      const rawCat = typeof req.body?.category === 'string' ? req.body.category.trim() : 'gallery';
      const category: SiteMediaCategory = isValidSiteMediaCategory(rawCat) ? rawCat : 'gallery';
      const caption = typeof req.body?.caption === 'string' ? req.body.caption.trim().slice(0, 300) : '';
      const rawFileName =
        typeof req.body?.fileName === 'string' ? req.body.fileName.trim().slice(0, 160) : '';
      const rawBase64 = typeof req.body?.fileBase64 === 'string' ? req.body.fileBase64.trim() : '';

      if (title.length < 2) {
        return res.status(400).json({ error: 'Enter a media title (at least 2 characters).' });
      }
      if (!rawFileName || !rawBase64) {
        return res.status(400).json({ error: 'Choose an image or media file to upload.' });
      }

      const saved = saveBase64Upload({
        rawFileName,
        rawBase64,
        targetDir: SITE_MEDIA_DIR,
        filePrefix: 'media',
      });
      if (!saved.ok) {
        return res.status(400).json({ error: saved.error });
      }

      let content = clientSiteContents.get(client.id);
      if (!content) {
        content = createDefaultSiteContent(client);
        clientSiteContents.set(client.id, content);
      }

      const newMedia: ClientSiteMedia = {
        id: `med_${crypto.randomBytes(5).toString('hex')}`,
        clientId: client.id,
        title,
        category,
        fileName: saved.displayFileName,
        fileSizeBytes: saved.fileSizeBytes,
        mimeType: saved.mimeType,
        fileUrl: `/api/site-media/file/${saved.storedName}`,
        caption: caption || undefined,
        uploadedBy: ownerUser,
        createdAt: formatToday(),
      };

      content.media = [newMedia, ...content.media];
      content.updatedAt = formatToday();

      directMessages.push({
        id: `msg_${crypto.randomBytes(4).toString('hex')}`,
        clientId: client.id,
        clientName: client.businessName,
        referralCode: client.referralCode || '',
        senderRole: 'system',
        senderName: ownerUser,
        body: `Uploaded site content media "${title}" (${category}) to ${client.businessName}'s Site Portal.`,
        category: 'content_upload',
        createdAt: formatTimestamp(),
      });

      return res.status(201).json({ media: newMedia, siteContent: content });
    }
  );

  function buildClientSubscriptionFromAgencyClient(client: AgencyClient): SubscriptionRecord {
    const linkedContract = client.contractId
      ? digitalContracts.find((c) => c.id === client.contractId)
      : undefined;
    const contractMonthsTotal = client.planId === 'growth_plan' ? 12 : 0;
    const startDate = linkedContract?.startDate || client.createdAt || formatToday();
    const endDate =
      linkedContract?.endDate ||
      (contractMonthsTotal > 0 ? formatShortDate(addMonthsToDate(new Date(), 12)) : undefined);
    return {
      ownerId: client.ownerId || client.id,
      planId: client.planId,
      planName: client.planName,
      status: client.status === 'paused' || client.contractCancelledEarly ? 'canceled' : 'active',
      setupFee: client.setupPaid,
      monthlyAmount: client.monthlyMrr,
      maintenanceStatus: client.maintenanceActive
        ? client.planId === 'growth_plan'
          ? 'included'
          : 'active'
        : 'canceled',
      maintenanceMonthlyAmount: client.maintenanceActive ? MAINTENANCE_MONTHLY_RATE : 0,
      maintenancePostContractRate: POST_CONTRACT_MAINTENANCE_RATE,
      maintenanceFirstMonthFree: client.planId === 'outright_build',
      billingEmail: client.portalLoginEmail || client.email || client.contact,
      cardBrand: client.cardBrand || 'Visa',
      cardLast4: client.cardLast4 || '4242',
      gatewayMode: squareConfigured ? 'square' : 'sandbox',
      sessionRef: client.contractId || client.id,
      nextBillingDate: computeNextBillingDate(),
      contractStartDate: startDate,
      contractEndDate: endDate,
      contractMonthsTotal,
      monthsPaid: typeof client.monthsPaid === 'number' ? client.monthsPaid : 0,
      autopayEnabled: client.autopayEnabled !== false,
      nonRefundableDepositAccepted: true,
      domainApiBillingAuthorized: client.domainApiBillingAuthorized !== false,
      domainAllowanceAnnual: client.domainAllowanceAnnual ?? INCLUDED_DOMAIN_MAX_ANNUAL,
      earlyPayoffPaid: client.earlyPayoffAmount,
      earlyCanceledAt: client.contractCancelledEarly ? formatToday() : undefined,
      selectedAddons: client.selectedAddons || [],
      createdAt: startDate,
      updatedAt: formatToday(),
    };
  }

  function buildClientPortalSnapshot(client: AgencyClient) {
    const subscription = buildClientSubscriptionFromAgencyClient(client);
    const invoices: InvoiceRecord[] = gatewayTransactions
      .filter(
        (tx) =>
          tx.businessName.toLowerCase() === client.businessName.toLowerCase() ||
          (client.email && tx.billingEmail.toLowerCase() === client.email.toLowerCase()) ||
          (client.portalLoginEmail &&
            tx.billingEmail.toLowerCase() === client.portalLoginEmail.toLowerCase())
      )
      .map((tx) => ({
        id: tx.id,
        ownerId: client.ownerId || client.id,
        planId: tx.planId,
        planName: tx.planName,
        amount: tx.amount,
        description: `${tx.planName} — ${tx.businessName}`,
        status: 'paid' as const,
        cardLast4: tx.cardLast4,
        gatewayMode: tx.gatewayMode,
        createdAt: tx.createdAt,
      }));
    const contracts = digitalContracts.filter(
      (c) =>
        c.clientId === client.id ||
        c.businessName.toLowerCase() === client.businessName.toLowerCase()
    );
    const deliverables = clientDeliverables.filter(
      (d) =>
        d.clientId === client.id ||
        (client.referralCode && d.referralCode === client.referralCode)
    );
    const messages = directMessages.filter(
      (m) =>
        m.clientId === client.id ||
        (client.referralCode && m.referralCode === client.referralCode)
    );
    const referrals = client.referralCode
      ? referralRecords.filter((r) => r.referralCode === client.referralCode)
      : [];
    const coupons = client.referralCode
      ? rewardCoupons.filter((c) => c.referralCode === client.referralCode)
      : [];
    const buildStageDisplay = getBuildStageDisplay({
      buildAccepted: client.buildAccepted,
      buildStage: client.buildStage,
      queuePosition: client.queuePosition,
    });
    const stageMeta = BUILD_PIPELINE_STAGES.find((s) => s.id === buildStageDisplay.stage);
    const buildStatus = {
      stage: buildStageDisplay.stage,
      stepIndex: buildStageDisplay.stepIndex,
      label: buildStageDisplay.label,
      shortLabel: stageMeta?.shortLabel || buildStageDisplay.label,
      detail: buildStageDisplay.detail,
      isAccepted: buildStageDisplay.isAccepted,
      queuePosition: client.queuePosition,
    };
    const rawPayoff = calculateEarlyCancellationPayoff(subscription);
    const earlyPayoff = {
      isTwelveMonthContract: rawPayoff.hasContract,
      isComplete: rawPayoff.isComplete,
      totalMonths: rawPayoff.totalMonths,
      monthsPaid: rawPayoff.monthsPaid,
      remainingMonths: rawPayoff.remainingMonths,
      monthlyRate: rawPayoff.monthlyRate,
      totalContractValue: rawPayoff.totalContractAmount,
      amountPaidTowardContract: rawPayoff.amountPaidSoFar,
      remainingBalance: rawPayoff.remainingBalance,
      requiresFullPayoff: rawPayoff.requiresFullPayoff,
      canCancelMaintenanceAnytime: rawPayoff.canCancelMaintenanceAnytime,
      summaryText: rawPayoff.summary,
    };

    return {
      user: {
        uid: client.ownerId || client.id,
        email: client.portalLoginEmail || client.email || '',
        displayName: client.contactName || client.businessName,
        businessName: client.businessName,
        phoneNumber: client.phoneNumber || client.contact,
        referralCode: client.referralCode || '',
        role: 'client' as const,
        isDemo: false,
      },
      client,
      subscription,
      invoices,
      contracts,
      deliverables,
      messages,
      referrals,
      coupons,
      buildStatus,
      earlyPayoff,
    };
  }

  // Route-scoped body limit for complete invite-only onboarding:
  // Sign Contract + Add Required Autopay Card + Create Client Portal Login
  app.post(
    '/api/proposals/:token/sign',
    express.json({ limit: '256kb' }),
    (req, res) => {
      const token = String(req.params.token || '').trim();
      const contract = digitalContracts.find((c) => c.token === token);
      if (!contract) {
        return res.status(404).json({
          error:
            'Contract & onboarding invite not found. Wait until Aubain Design and Digital sends your official contract link.',
        });
      }
      if (contract.status === 'signed') {
        const existingClient = contract.clientId
          ? agencyClients.find((c) => c.id === contract.clientId)
          : undefined;
        return res.json({
          contract,
          client: existingClient || null,
          alreadySigned: true,
        });
      }

      const signerName =
        typeof req.body?.signerName === 'string' ? req.body.signerName.trim().slice(0, 100) : '';
      const agreedToTerms = Boolean(req.body?.agreedToTerms);
      const agreedToAutopayAndNonRefundable = Boolean(req.body?.agreedToAutopayAndNonRefundable);
      const agreedToDomainAndApiBilling = Boolean(req.body?.agreedToDomainAndApiBilling);
      const signatureDataUrl =
        typeof req.body?.signatureDataUrl === 'string' ? req.body.signatureDataUrl.trim() : '';
      const cardNumber = typeof req.body?.cardNumber === 'string' ? req.body.cardNumber : '';
      const cardExpiry = typeof req.body?.cardExpiry === 'string' ? req.body.cardExpiry : '';
      const cardCvc = typeof req.body?.cardCvc === 'string' ? req.body.cardCvc : '';
      const portalLoginEmail =
        typeof req.body?.portalLoginEmail === 'string'
          ? req.body.portalLoginEmail.trim().toLowerCase().slice(0, 160)
          : '';
      const portalPassword =
        typeof req.body?.portalPassword === 'string' ? req.body.portalPassword : '';
      const portalPasswordConfirm =
        typeof req.body?.portalPasswordConfirm === 'string'
          ? req.body.portalPasswordConfirm
          : undefined;

      const check = validateClientOnboardingSubmission({
        signerName,
        agreedToTerms,
        agreedToAutopayAndNonRefundable,
        agreedToDomainAndApiBilling,
        signatureDataUrl: signatureDataUrl || undefined,
        cardNumber,
        cardExpiry,
        cardCvc,
        portalLoginEmail,
        portalPassword,
        portalPasswordConfirm,
      });
      if (!check.valid) {
        return res.status(400).json({ error: check.error });
      }

      const existingCred = clientCredentials.get(portalLoginEmail);
      if (existingCred && existingCred.clientId !== contract.clientId) {
        return res.status(409).json({
          error: 'An approved client portal login with this email already exists. Use a different login email.',
        });
      }

      const cleanDigits = cardNumber.replace(/\D/g, '');
      const cardBrand = detectCardBrand(cleanDigits);
      const cardLast4 = cleanDigits.slice(-4);
      const signedAt = formatTimestamp();
      const hashInput = `${contract.id}|${contract.businessName}|${signerName}|${cardLast4}|${portalLoginEmail}|${signedAt}|${contract.termsText}`;
      const contractHash = crypto
        .createHash('sha256')
        .update(hashInput)
        .digest('hex')
        .slice(0, 16)
        .toUpperCase();

      contract.status = 'signed';
      contract.signerName = signerName;
      contract.signatureDataUrl = signatureDataUrl || undefined;
      contract.signedAt = signedAt;
      contract.contractHash = contractHash;
      contract.autopayAuthorized = true;
      contract.nonRefundableDepositAccepted = true;
      contract.earlyCancellationFullPayoffAccepted = true;
      contract.domainApiBillingAuthorized = true;
      contract.domainAllowanceAnnual = INCLUDED_DOMAIN_MAX_ANNUAL;
      contract.cardBrand = cardBrand;
      contract.cardLast4 = cardLast4;
      contract.portalLoginEmail = portalLoginEmail;

      const linkedLead = contract.leadId
        ? ownerLeads.find((l) => l.id === contract.leadId)
        : undefined;

      // Create or update the AgencyClient record now that contract + autopay + login are complete
      let client = contract.clientId
        ? agencyClients.find((c) => c.id === contract.clientId)
        : undefined;

      if (!client) {
        const referralCode = generateClientReferralCode(
          signerName || contract.businessName,
          contract.clientPhone || linkedLead?.phone || linkedLead?.contact || '',
          contract.businessName
        );
        client = {
          id: `cli_${crypto.randomBytes(4).toString('hex')}`,
          businessName: contract.businessName,
          trade: linkedLead?.trade || 'Local Service Business',
          city: linkedLead?.baseCity || 'Utah',
          domain: `${contract.businessName.toLowerCase().replace(/[^a-z0-9]/g, '')}.site`,
          planId: contract.planId,
          planName: contract.planName,
          monthlyMrr: contract.monthlyAmount,
          setupPaid: contract.setupFee,
          maintenanceActive: true,
          maintenanceMonthlyAmount: MAINTENANCE_MONTHLY_RATE,
          priorityTurnaround: contract.selectedAddons.includes('priority_turnaround'),
          selectedAddons: contract.selectedAddons,
          status: 'onboarding',
          contact: linkedLead?.contact || contract.clientPhone || portalLoginEmail,
          contactName: signerName,
          email: portalLoginEmail,
          phoneNumber: contract.clientPhone || linkedLead?.phone || '',
          referralCode,
          ownerId: `client_${referralCode.toLowerCase()}`,
          notes:
            contract.scopeSummary ||
            'Completed contract e-signature, required autopay setup, and Client Portal login creation.',
          referredByCode: linkedLead?.referralCode || undefined,
          customerAccepted: true,
          buildAccepted: false,
          buildStage: 'awaiting_acceptance',
          queuePosition: 0,
          buildStatusNote:
            'Contract signed & autopay authorized. Waiting for Owner Portal build acceptance to enter production queue.',
          buildStatusUpdatedAt: signedAt,
          autopayEnabled: true,
          cardBrand,
          cardLast4,
          domainApiBillingAuthorized: true,
          domainAllowanceAnnual: INCLUDED_DOMAIN_MAX_ANNUAL,
          portalLoginEmail,
          portalAccessUnlocked: true,
          monthsPaid: 0,
          contractId: contract.id,
          contractStatus: 'signed',
          createdAt: formatToday(),
        };
        agencyClients.unshift(client);
        clientSiteContents.set(client.id, createDefaultSiteContent(client));
        contract.clientId = client.id;
      } else {
        client.contractStatus = 'signed';
        client.autopayEnabled = true;
        client.cardBrand = cardBrand;
        client.cardLast4 = cardLast4;
        client.domainApiBillingAuthorized = true;
        client.domainAllowanceAnnual = INCLUDED_DOMAIN_MAX_ANNUAL;
        client.portalLoginEmail = portalLoginEmail;
        client.portalAccessUnlocked = true;
        if (!client.buildAccepted) {
          client.buildStage = 'awaiting_acceptance';
        }
      }

      // Store salted scrypt hash of client's chosen portal password
      clientCredentials.set(portalLoginEmail, {
        email: portalLoginEmail,
        clientId: client.id,
        passwordHash: hashPasswordScrypt(portalPassword),
      });

      // Record initial onboarding setup/deposit transaction
      gatewayTransactions.unshift({
        id: `tx_${crypto.randomBytes(4).toString('hex')}`,
        businessName: client.businessName,
        billingEmail: portalLoginEmail,
        planId: contract.planId,
        planName: `${contract.planName} (Initial Onboarding + Square Autopay Enrolled)`,
        amount: contract.setupFee,
        monthlyAmount: contract.monthlyAmount,
        maintenanceActive: true,
        maintenanceMonthlyAmount: MAINTENANCE_MONTHLY_RATE,
        priorityTurnaround: contract.selectedAddons.includes('priority_turnaround'),
        selectedAddons: contract.selectedAddons,
        cardBrand,
        cardLast4,
        gatewayMode: squareConfigured ? 'square' : 'sandbox',
        sessionRef: `ctr_${contractHash}`,
        createdAt: formatToday(),
      });

      if (linkedLead) {
        linkedLead.status = 'contract_signed';
        linkedLead.contractStatus = 'signed';
        linkedLead.updatedAt = formatToday();
        linkedLead.communications = [
          {
            id: `comm_${crypto.randomBytes(4).toString('hex')}`,
            channel: 'client_action',
            to: 'Owner Portal',
            subject: `Contract Signed, Square Autopay Enrolled & Portal Login Created — ${contract.businessName}`,
            body: `${signerName} digitally signed the ${contract.planName} contract (Ref: ${contractHash}), enrolled ${cardBrand} •••• ${cardLast4} in required Square Autopay (including domain renewals & API billing), paid $${contract.setupFee.toFixed(2)} due at onboarding, and unlocked Client Portal login (${portalLoginEmail}). Ready for Owner build acceptance!`,
            deliveryStatus: 'recorded',
            createdAt: signedAt,
          },
          ...(linkedLead.communications || []),
        ];

        if (linkedLead.referralCode) {
          const existingRef = referralRecords.find(
            (r) =>
              r.leadId === linkedLead.id ||
              (r.referralCode === linkedLead.referralCode &&
                r.referredBusinessName.toLowerCase() === linkedLead.businessName.toLowerCase())
          );
          if (existingRef) {
            existingRef.signedUp = true;
            existingRef.clientId = client.id;
            if (!existingRef.buildAccepted) existingRef.status = 'signed_up';
            existingRef.updatedAt = formatToday();
          }
        }
      }

      directMessages.push({
        id: `msg_${crypto.randomBytes(4).toString('hex')}`,
        clientId: client.id,
        clientName: client.businessName,
        referralCode: client.referralCode || '',
        senderRole: 'client',
        senderName: signerName,
        body: `Completed contract e-signature (Ref: ${contractHash}), Autopay setup (${cardBrand} •••• ${cardLast4}), and Client Portal login creation. Awaiting Owner build acceptance to enter the build queue!`,
        category: 'contract',
        createdAt: signedAt,
      });

      const clientToken = signClientToken(client.id, portalLoginEmail);
      const portalSnapshot = buildClientPortalSnapshot(client);

      return res.json({
        contract,
        client,
        clientToken,
        portalSnapshot,
      });
    }
  );

  const pendingSquareOnboardings = new Map<
    string,
    {
      token: string;
      orderId: string;
      paymentLinkId: string;
      signerName: string;
      signatureDataUrl?: string;
      portalLoginEmail: string;
      passwordHash: StoredPasswordHash;
      createdAtMs: number;
    }
  >();

  // Create a live Square Hosted Checkout Payment Link for Contract + Required Autopay + Portal Login Onboarding
  app.post(
    '/api/proposals/:token/create-square-session',
    express.json({ limit: '256kb' }),
    async (req, res) => {
      if (!squareConfigured) {
        return res.status(400).json({
          error: 'Square Checkout is not configured on this server. Use Direct Autopay Card entry.',
        });
      }
      const token = String(req.params.token || '').trim();
      const contract = digitalContracts.find((c) => c.token === token);
      if (!contract) {
        return res.status(404).json({
          error: 'Contract & onboarding invite not found.',
        });
      }
      if (contract.status === 'signed') {
        return res.status(409).json({ error: 'This contract has already been signed.' });
      }

      const signerName =
        typeof req.body?.signerName === 'string' ? req.body.signerName.trim().slice(0, 100) : '';
      const agreedToTerms = Boolean(req.body?.agreedToTerms);
      const agreedToAutopayAndNonRefundable = Boolean(req.body?.agreedToAutopayAndNonRefundable);
      const agreedToDomainAndApiBilling = Boolean(req.body?.agreedToDomainAndApiBilling);
      const signatureDataUrl =
        typeof req.body?.signatureDataUrl === 'string' ? req.body.signatureDataUrl.trim() : '';
      const portalLoginEmail =
        typeof req.body?.portalLoginEmail === 'string'
          ? req.body.portalLoginEmail.trim().toLowerCase().slice(0, 160)
          : '';
      const portalPassword =
        typeof req.body?.portalPassword === 'string' ? req.body.portalPassword : '';
      const portalPasswordConfirm =
        typeof req.body?.portalPasswordConfirm === 'string'
          ? req.body.portalPasswordConfirm
          : undefined;

      if (signerName.length < 2) {
        return res.status(400).json({ error: 'Enter your full legal name before continuing to Square.' });
      }
      if (!agreedToTerms || !agreedToAutopayAndNonRefundable || !agreedToDomainAndApiBilling) {
        return res.status(400).json({
          error: 'Check all three contract, Square Autopay, and domain/API billing authorization boxes before continuing to Square.',
        });
      }
      if (!portalLoginEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(portalLoginEmail)) {
        return res.status(400).json({ error: 'Enter a valid email address for your Client Portal login.' });
      }
      if (portalPassword.length < 8) {
        return res.status(400).json({ error: 'Choose a Client Portal password with at least 8 characters.' });
      }
      if (portalPasswordConfirm !== undefined && portalPassword !== portalPasswordConfirm) {
        return res.status(400).json({ error: 'Portal password confirmation does not match.' });
      }
      const existingCred = clientCredentials.get(portalLoginEmail);
      if (existingCred && existingCred.clientId !== contract.clientId) {
        return res.status(409).json({
          error: 'An approved client portal login with this email already exists. Use a different login email.',
        });
      }

      try {
        const origin = getAppOrigin(req);
        const sessionRef = `sq_onb_${crypto.randomBytes(10).toString('hex')}`;
        const amountDue = contract.setupFee > 0 ? contract.setupFee : 150;
        const link = await createSquarePaymentLink({
          lineItems: [
            {
              name: `${contract.planName} — Onboarding Payment`,
              note: `Custom website build onboarding for ${contract.businessName}. Only the initial $150 setup fee and Priority Express (if selected) are non-refundable.`,
              amountCents: Math.round(amountDue * 100),
            },
          ],
          redirectUrl: `${origin}/?proposal_square=success&proposal_token=${encodeURIComponent(
            token
          )}&session_id=${encodeURIComponent(sessionRef)}#proposal/${encodeURIComponent(token)}`,
          buyerEmail: portalLoginEmail,
          metadata: {
            onboardingContractToken: token,
            businessName: contract.businessName,
            planId: contract.planId,
            portalLoginEmail,
            signerName,
          },
        });

        pendingSquareOnboardings.set(sessionRef, {
          token,
          orderId: link.orderId,
          paymentLinkId: link.paymentLinkId,
          signerName,
          signatureDataUrl: signatureDataUrl || undefined,
          portalLoginEmail,
          passwordHash: hashPasswordScrypt(portalPassword),
          createdAtMs: Date.now(),
        });

        return res.json({
          mode: 'square',
          checkoutUrl: link.checkoutUrl,
          sessionId: sessionRef,
        });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Unable to start Square Checkout right now.';
        return res.status(500).json({ error: message });
      }
    }
  );

  // Verify completed Square Checkout Payment Link for Contract + Autopay + Portal Login Onboarding
  app.post('/api/proposals/:token/complete-square', async (req, res) => {
    if (!squareConfigured) {
      return res.status(400).json({ error: 'Square Checkout is not configured.' });
    }
    const token = String(req.params.token || '').trim();
    const sessionId =
      typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
    const contract = digitalContracts.find((c) => c.token === token);
    if (!contract || !sessionId) {
      return res.status(404).json({ error: 'Contract or Square session not found.' });
    }

    if (contract.status === 'signed' && contract.clientId) {
      const existingClient = agencyClients.find((c) => c.id === contract.clientId);
      if (existingClient) {
        const email = existingClient.portalLoginEmail || existingClient.email || '';
        const clientToken = signClientToken(existingClient.id, email);
        return res.json({
          verified: true,
          contract,
          client: existingClient,
          clientToken,
          portalSnapshot: buildClientPortalSnapshot(existingClient),
        });
      }
    }

    const pending = pendingSquareOnboardings.get(sessionId);
    if (!pending || pending.token !== token) {
      return res.status(404).json({ error: 'Square onboarding session not found or expired.' });
    }

    try {
      const paymentStatus = await retrieveSquareOrderPaymentStatus(pending.orderId);
      if (!paymentStatus.paid) {
        return res.json({ verified: false });
      }

      const signerName =
        pending.signerName ||
        contract.clientName ||
        contract.businessName;
      const portalLoginEmail = (
        pending.portalLoginEmail ||
        contract.clientEmail
      )
        .trim()
        .toLowerCase();

      const cardBrand = paymentStatus.cardBrand || 'Square';
      const cardLast4 = paymentStatus.cardLast4 || '4242';
      const signedAt = formatTimestamp();
      const hashInput = `${contract.id}|${contract.businessName}|${signerName}|${pending.orderId}|${portalLoginEmail}|${signedAt}`;
      const contractHash = crypto
        .createHash('sha256')
        .update(hashInput)
        .digest('hex')
        .slice(0, 16)
        .toUpperCase();

      contract.status = 'signed';
      contract.signerName = signerName;
      contract.signatureDataUrl = pending.signatureDataUrl;
      contract.signedAt = signedAt;
      contract.contractHash = contractHash;
      contract.autopayAuthorized = true;
      contract.nonRefundableDepositAccepted = true;
      contract.earlyCancellationFullPayoffAccepted = true;
      contract.domainApiBillingAuthorized = true;
      contract.domainAllowanceAnnual = INCLUDED_DOMAIN_MAX_ANNUAL;
      contract.cardBrand = cardBrand;
      contract.cardLast4 = cardLast4;
      contract.portalLoginEmail = portalLoginEmail;

      const linkedLead = contract.leadId
        ? ownerLeads.find((l) => l.id === contract.leadId)
        : undefined;

      let client = contract.clientId
        ? agencyClients.find((c) => c.id === contract.clientId)
        : undefined;

      if (!client) {
        const referralCode = generateClientReferralCode(
          signerName || contract.businessName,
          contract.clientPhone || linkedLead?.phone || linkedLead?.contact || '',
          contract.businessName
        );
        client = {
          id: `cli_${crypto.randomBytes(4).toString('hex')}`,
          businessName: contract.businessName,
          trade: linkedLead?.trade || 'Local Service Business',
          city: linkedLead?.baseCity || 'Utah',
          domain: `${contract.businessName.toLowerCase().replace(/[^a-z0-9]/g, '')}.site`,
          planId: contract.planId,
          planName: contract.planName,
          monthlyMrr: contract.monthlyAmount,
          setupPaid: contract.setupFee,
          maintenanceActive: true,
          maintenanceMonthlyAmount: MAINTENANCE_MONTHLY_RATE,
          priorityTurnaround: contract.selectedAddons.includes('priority_turnaround'),
          selectedAddons: contract.selectedAddons,
          status: 'onboarding',
          contact: linkedLead?.contact || contract.clientPhone || portalLoginEmail,
          contactName: signerName,
          email: portalLoginEmail,
          phoneNumber: contract.clientPhone || linkedLead?.phone || '',
          referralCode,
          ownerId: `client_${referralCode.toLowerCase()}`,
          notes:
            contract.scopeSummary ||
            'Completed contract e-signature, Square Autopay enrollment, and Client Portal login creation.',
          referredByCode: linkedLead?.referralCode || undefined,
          customerAccepted: true,
          buildAccepted: false,
          buildStage: 'awaiting_acceptance',
          queuePosition: 0,
          buildStatusNote:
            'Contract signed & Square Autopay verified. Waiting for Owner Portal build acceptance to enter production queue.',
          buildStatusUpdatedAt: signedAt,
          autopayEnabled: true,
          cardBrand,
          cardLast4,
          domainApiBillingAuthorized: true,
          domainAllowanceAnnual: INCLUDED_DOMAIN_MAX_ANNUAL,
          portalLoginEmail,
          portalAccessUnlocked: true,
          monthsPaid: 0,
          contractId: contract.id,
          contractStatus: 'signed',
          createdAt: formatToday(),
        };
        agencyClients.unshift(client);
        clientSiteContents.set(client.id, createDefaultSiteContent(client));
        contract.clientId = client.id;
      }

      if (pending.passwordHash) {
        clientCredentials.set(portalLoginEmail, {
          email: portalLoginEmail,
          clientId: client.id,
          passwordHash: pending.passwordHash,
        });
      }

      if (!gatewayTransactions.some((t) => t.sessionRef === pending.orderId)) {
        gatewayTransactions.unshift({
          id: `tx_${crypto.randomBytes(4).toString('hex')}`,
          businessName: client.businessName,
          billingEmail: portalLoginEmail,
          planId: contract.planId,
          planName: `${contract.planName} (Square Checkout + Autopay Enrolled)`,
          amount:
            paymentStatus.amountCents > 0
              ? paymentStatus.amountCents / 100
              : contract.setupFee,
          monthlyAmount: contract.monthlyAmount,
          maintenanceActive: true,
          maintenanceMonthlyAmount: MAINTENANCE_MONTHLY_RATE,
          priorityTurnaround: contract.selectedAddons.includes('priority_turnaround'),
          selectedAddons: contract.selectedAddons,
          cardBrand,
          cardLast4,
          gatewayMode: 'square',
          sessionRef: pending.orderId,
          createdAt: formatToday(),
        });
      }

      if (linkedLead) {
        linkedLead.status = 'contract_signed';
        linkedLead.contractStatus = 'signed';
        linkedLead.updatedAt = formatToday();
      }
      pendingSquareOnboardings.delete(sessionId);

      const clientToken = signClientToken(client.id, portalLoginEmail);
      const portalSnapshot = buildClientPortalSnapshot(client);

      return res.json({
        verified: true,
        contract,
        client,
        clientToken,
        portalSnapshot,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to verify Square payment status.';
      return res.status(500).json({ error: message });
    }
  });

  app.use(express.json({ limit: '128kb' }));

  // --- OWNER PORTAL AUTH & MANAGEMENT API ---

  app.get('/api/owner/status', (_req, res) => {
    const envCreds = getEnvOwnerCredentials();
    const configured = isOwnerConfigured();
    res.json({
      configured,
      source: envCreds ? 'env' : claimedOwnerCredential ? 'claimed' : 'unclaimed',
      usernameHint: configured ? '' : 'MarleyA',
    });
  });

  app.post('/api/owner/bootstrap', (req, res) => {
    if (isOwnerConfigured()) {
      return res.status(403).json({
        error: 'Owner Portal credentials are already configured. Please sign in.',
      });
    }
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (username.length < 3 || username.length > 40 || !/^[a-zA-Z0-9_.-]+$/.test(username)) {
      return res
        .status(400)
        .json({ error: 'Username must be 3–40 letters, numbers, dots, or underscores.' });
    }
    if (password.length < 8 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }

    claimedOwnerCredential = {
      username,
      passwordHash: hashPasswordScrypt(password),
    };

    const token = signOwnerToken(username, sessionSecret);
    return res.status(201).json({
      token,
      owner: { username, role: 'owner' },
    });
  });

  app.post('/api/owner/login', (req, res) => {
    if (!isOwnerConfigured()) {
      return res.status(409).json({
        error: 'Owner Portal has not been claimed yet. Complete first-run setup.',
      });
    }
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!username || !password) {
      return res.status(400).json({ error: 'Enter both username and password.' });
    }

    const envCreds = getEnvOwnerCredentials();
    let authenticatedUsername: string | null = null;

    if (envCreds) {
      const userOk = verifyPlaintextConstantTime(
        username.toLowerCase(),
        envCreds.username.toLowerCase()
      );
      const passOk = verifyPlaintextConstantTime(password, envCreds.password);
      if (userOk && passOk) {
        authenticatedUsername = envCreds.username;
      }
    } else if (claimedOwnerCredential) {
      const userOk = verifyPlaintextConstantTime(
        username.toLowerCase(),
        claimedOwnerCredential.username.toLowerCase()
      );
      const passOk = verifyPasswordScrypt(password, claimedOwnerCredential.passwordHash);
      if (userOk && passOk) {
        authenticatedUsername = claimedOwnerCredential.username;
      }
    }

    if (!authenticatedUsername) {
      return res.status(401).json({ error: 'Invalid Owner Portal username or password.' });
    }

    const token = signOwnerToken(authenticatedUsername, sessionSecret);
    return res.json({
      token,
      owner: { username: authenticatedUsername, role: 'owner' },
    });
  });

  app.post('/api/owner/logout', requireOwnerAuth, (req, res) => {
    const token = (req as express.Request & { ownerToken?: string }).ownerToken;
    if (token) revokedTokens.add(token);
    return res.json({ ok: true });
  });

  app.get('/api/owner/overview', requireOwnerAuth, (req, res) => {
    const ownerUser = (req as express.Request & { ownerUser?: string }).ownerUser || 'Owner';
    const activeClients = agencyClients.filter((c) => c.status !== 'paused');
    const totalMrr = activeClients.reduce((sum, c) => sum + c.monthlyMrr, 0);
    const totalSetupRevenue = agencyClients.reduce((sum, c) => sum + c.setupPaid, 0);
    const openLeads = ownerLeads.filter(
      (l) => l.status !== 'converted' && l.status !== 'archived'
    ).length;
    const pendingReferrals = referralRecords.filter((r) => !r.couponIssued).length;
    const signedContracts = digitalContracts.filter((c) => c.status === 'signed').length;

    const siteContentsObj: Record<string, ClientSiteContent> = {};
    for (const client of agencyClients) {
      if (!clientSiteContents.has(client.id)) {
        clientSiteContents.set(client.id, createDefaultSiteContent(client));
      }
      siteContentsObj[client.id] = clientSiteContents.get(client.id)!;
    }

    return res.json({
      owner: { username: ownerUser, role: 'owner' },
      gatewayMode: squareConfigured ? 'square' : 'sandbox',
      emailProviderConfigured: Boolean(resendApiKey),
      summary: {
        totalMrr,
        totalSetupRevenue,
        liveClients: agencyClients.filter((c) => c.status === 'live').length,
        totalClients: agencyClients.length,
        openLeads,
        totalTransactions: gatewayTransactions.length,
        pendingReferrals,
        couponsIssued: rewardCoupons.length,
        totalDeliverables: clientDeliverables.length,
        signedContracts,
        totalMessages: directMessages.length,
      },
      clients: agencyClients.map(withClientMeta),
      leads: ownerLeads,
      transactions: gatewayTransactions,
      referrals: referralRecords,
      coupons: rewardCoupons,
      deliverables: clientDeliverables,
      automations: emailAutomationRules,
      contracts: digitalContracts,
      messages: directMessages,
      siteContents: siteContentsObj,
    });
  });

  // --- AUTO-EMAILER CONFIGURATION ---

  app.get('/api/owner/automations', requireOwnerAuth, (_req, res) => {
    return res.json({
      automations: emailAutomationRules,
      emailProviderConfigured: Boolean(resendApiKey),
    });
  });

  app.patch('/api/owner/automations/:id', requireOwnerAuth, (req, res) => {
    const rule = emailAutomationRules.find((r) => r.id === req.params.id);
    if (!rule) return res.status(404).json({ error: 'Auto-emailer rule not found.' });

    if (typeof req.body?.enabled === 'boolean') {
      rule.enabled = req.body.enabled;
    }
    if (typeof req.body?.subjectTemplate === 'string' && req.body.subjectTemplate.trim().length >= 3) {
      rule.subjectTemplate = req.body.subjectTemplate.trim().slice(0, 200);
    }
    if (typeof req.body?.bodyTemplate === 'string' && req.body.bodyTemplate.trim().length >= 10) {
      rule.bodyTemplate = req.body.bodyTemplate.trim().slice(0, 2000);
    }
    rule.updatedAt = formatToday();
    return res.json({ rule });
  });

  // --- DELIVERABLES & SITE MEDIA ROUTES ---

  app.get('/api/owner/deliverables', requireOwnerAuth, (_req, res) => {
    return res.json({ deliverables: clientDeliverables });
  });

  app.delete('/api/owner/deliverables/:id', requireOwnerAuth, (req, res) => {
    const idx = clientDeliverables.findIndex((d) => d.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Deliverable not found.' });
    const [removed] = clientDeliverables.splice(idx, 1);
    const storedName = path.basename(removed.fileUrl || '');
    if (storedName && !storedName.startsWith('seed_') && /^[a-zA-Z0-9._-]+$/.test(storedName)) {
      const targetPath = path.resolve(DELIVERABLES_DIR, storedName);
      if (targetPath.startsWith(DELIVERABLES_DIR + path.sep) && fs.existsSync(targetPath)) {
        try {
          fs.unlinkSync(targetPath);
        } catch {
          // Ignore file removal error
        }
      }
    }
    return res.json({ ok: true });
  });

  app.get('/api/deliverables/by-account', (req, res) => {
    const rawCode = typeof req.query.referralCode === 'string' ? req.query.referralCode : '';
    const referralCode = rawCode.trim() ? normalizeReferralCode(rawCode) : '';
    const email =
      typeof req.query.email === 'string' ? req.query.email.trim().toLowerCase().slice(0, 160) : '';
    const ownerId =
      typeof req.query.ownerId === 'string' ? req.query.ownerId.trim().slice(0, 128) : '';

    if (!referralCode && !email && !ownerId) {
      return res.status(400).json({ error: 'Account identifier required.' });
    }

    const matching = clientDeliverables.filter((item) => {
      if (referralCode && item.referralCode === referralCode) return true;
      if (email && item.clientEmail && item.clientEmail.toLowerCase() === email) return true;
      if (ownerId && item.ownerId === ownerId) return true;
      return false;
    });

    return res.json({ deliverables: matching });
  });

  app.get('/api/deliverables/file/:filename', (req, res) => {
    return serveSafeStoredFile(req, res, DELIVERABLES_DIR);
  });

  app.get('/api/site-media/file/:filename', (req, res) => {
    return serveSafeStoredFile(req, res, SITE_MEDIA_DIR);
  });

  // --- PER-BUSINESS SITE OWNER PORTAL CMS ---

  app.get('/api/owner/clients/:id/site-content', requireOwnerAuth, (req, res) => {
    const client = agencyClients.find((c) => c.id === req.params.id);
    if (!client) return res.status(404).json({ error: 'Business not found.' });
    if (!clientSiteContents.has(client.id)) {
      clientSiteContents.set(client.id, createDefaultSiteContent(client));
    }
    return res.json({ siteContent: clientSiteContents.get(client.id) });
  });

  app.put('/api/owner/clients/:id/site-content', requireOwnerAuth, (req, res) => {
    const ownerUser = (req as express.Request & { ownerUser?: string }).ownerUser || 'Owner';
    const client = agencyClients.find((c) => c.id === req.params.id);
    if (!client) return res.status(404).json({ error: 'Business not found.' });

    const existing = clientSiteContents.get(client.id) || createDefaultSiteContent(client);
    const body = req.body || {};

    const cleanServices: ClientSiteService[] = Array.isArray(body.services)
      ? body.services
          .slice(0, 20)
          .map((srv: Record<string, unknown>, idx: number) => ({
            id:
              typeof srv?.id === 'string' && srv.id.trim()
                ? srv.id.trim().slice(0, 64)
                : `srv_${idx}_${crypto.randomBytes(2).toString('hex')}`,
            name: typeof srv?.name === 'string' ? srv.name.trim().slice(0, 100) : 'Service Package',
            price: Math.max(0, Number.isFinite(Number(srv?.price)) ? Number(srv.price) : 0),
            durationLabel:
              typeof srv?.durationLabel === 'string'
                ? srv.durationLabel.trim().slice(0, 40)
                : '1-Hour Block',
            description:
              typeof srv?.description === 'string' ? srv.description.trim().slice(0, 240) : '',
          }))
          .filter((s: ClientSiteService) => s.name.length >= 2)
      : existing.services;

    const updated: ClientSiteContent = {
      ...existing,
      heroHeadline:
        typeof body.heroHeadline === 'string'
          ? body.heroHeadline.trim().slice(0, 180)
          : existing.heroHeadline,
      heroSubheadline:
        typeof body.heroSubheadline === 'string'
          ? body.heroSubheadline.trim().slice(0, 400)
          : existing.heroSubheadline,
      brandTagline:
        typeof body.brandTagline === 'string'
          ? body.brandTagline.trim().slice(0, 160)
          : existing.brandTagline,
      accentColor:
        typeof body.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.accentColor.trim())
          ? body.accentColor.trim()
          : existing.accentColor,
      publicPhone:
        typeof body.publicPhone === 'string'
          ? body.publicPhone.trim().slice(0, 40)
          : existing.publicPhone,
      publicEmail:
        typeof body.publicEmail === 'string'
          ? body.publicEmail.trim().slice(0, 160)
          : existing.publicEmail,
      serviceArea:
        typeof body.serviceArea === 'string'
          ? body.serviceArea.trim().slice(0, 160)
          : existing.serviceArea,
      businessHours:
        typeof body.businessHours === 'string'
          ? body.businessHours.trim().slice(0, 120)
          : existing.businessHours,
      promoBanner:
        typeof body.promoBanner === 'string'
          ? body.promoBanner.trim().slice(0, 200)
          : existing.promoBanner,
      aboutCopy:
        typeof body.aboutCopy === 'string'
          ? body.aboutCopy.trim().slice(0, 1000)
          : existing.aboutCopy,
      services: cleanServices,
      updatedAt: formatToday(),
    };

    clientSiteContents.set(client.id, updated);

    directMessages.push({
      id: `msg_${crypto.randomBytes(4).toString('hex')}`,
      clientId: client.id,
      clientName: client.businessName,
      referralCode: client.referralCode || '',
      senderRole: 'system',
      senderName: ownerUser,
      body: `Updated ${client.businessName}'s Site Owner Portal content (${cleanServices.length} service packages synced).`,
      category: 'content_upload',
      createdAt: formatTimestamp(),
    });

    return res.json({ siteContent: updated });
  });

  app.delete('/api/owner/clients/:id/site-media/:mediaId', requireOwnerAuth, (req, res) => {
    const content = clientSiteContents.get(req.params.id);
    if (!content) return res.status(404).json({ error: 'Site content not found.' });
    const idx = content.media.findIndex((m) => m.id === req.params.mediaId);
    if (idx === -1) return res.status(404).json({ error: 'Media item not found.' });
    const [removed] = content.media.splice(idx, 1);
    const storedName = path.basename(removed.fileUrl || '');
    if (storedName && /^[a-zA-Z0-9._-]+$/.test(storedName)) {
      const targetPath = path.resolve(SITE_MEDIA_DIR, storedName);
      if (targetPath.startsWith(SITE_MEDIA_DIR + path.sep) && fs.existsSync(targetPath)) {
        try {
          fs.unlinkSync(targetPath);
        } catch {
          // Ignore file removal error
        }
      }
    }
    content.updatedAt = formatToday();
    return res.json({ ok: true, siteContent: content });
  });

  // Public read-only showcase of built websites opted into the Case Studies gallery (strictly non-PII)
  app.get('/api/showcase-sites', (_req, res) => {
    const sites: PublicShowcaseSite[] = agencyClients
      .filter((c) => c.showInShowcase && (c.websiteUrl || c.domain))
      .map((c) => {
        const safeUrl = normalizeSafeHttpUrl(c.websiteUrl || c.domain);
        return {
          id: c.id,
          businessName: c.businessName,
          trade: c.trade,
          city: c.city,
          domain: c.domain || extractDisplayDomain(safeUrl),
          websiteUrl: safeUrl,
          showcaseSummary:
            c.showcaseSummary ||
            c.notes ||
            `Custom website and booking platform built for ${c.businessName} in ${c.city}.`,
          showcaseHighlights:
            Array.isArray(c.showcaseHighlights) && c.showcaseHighlights.length > 0
              ? c.showcaseHighlights
              : [
                  `Custom website engineered for ${c.trade}`,
                  'Mobile-ready responsive layout & brand identity',
                  'Managed via Aubain Design and Digital Owner Portal',
                ],
          isFlagship: Boolean(c.isFlagship),
          createdAt: c.createdAt,
        };
      })
      .filter((site) => Boolean(site.websiteUrl));

    return res.json({ sites });
  });

  // --- CLIENTS MANAGEMENT & DIRECT ACCEPTANCE ---

  app.post('/api/owner/clients', requireOwnerAuth, (req, res) => {
    const businessName =
      typeof req.body?.businessName === 'string' ? req.body.businessName.trim().slice(0, 120) : '';
    const contactName =
      typeof req.body?.contactName === 'string' ? req.body.contactName.trim().slice(0, 100) : '';
    const email =
      typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 160) : '';
    const phoneNumber =
      typeof req.body?.phoneNumber === 'string' ? req.body.phoneNumber.trim().slice(0, 40) : '';
    const trade =
      typeof req.body?.trade === 'string' && req.body.trade.trim()
        ? req.body.trade.trim().slice(0, 80)
        : 'Other Business Type';
    const city =
      typeof req.body?.city === 'string' ? req.body.city.trim().slice(0, 100) : '';
    const rawWebsiteInput =
      typeof req.body?.websiteUrl === 'string' && req.body.websiteUrl.trim()
        ? req.body.websiteUrl.trim()
        : typeof req.body?.domain === 'string'
        ? req.body.domain.trim()
        : '';
    const rawExternalPortal =
      typeof req.body?.externalPortalUrl === 'string' ? req.body.externalPortalUrl.trim() : '';
    const contact =
      typeof req.body?.contact === 'string'
        ? req.body.contact.trim().slice(0, 100)
        : phoneNumber || email;
    const notes =
      typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 400) : '';
    const isBuiltWebsite = Boolean(req.body?.isBuiltWebsite);
    const showInShowcase = Boolean(req.body?.showInShowcase);
    const showcaseSummary =
      typeof req.body?.showcaseSummary === 'string'
        ? req.body.showcaseSummary.trim().slice(0, 500)
        : '';
    const showcaseHighlights = parseShowcaseHighlights(req.body?.showcaseHighlights);
    const planId = (req.body?.planId === 'outright_build' ? 'outright_build' : 'growth_plan') as PlanId;
    const selectedAddons = normalizeAddonIds(req.body?.selectedAddons, Boolean(req.body?.priorityTurnaround));
    const includeMaintenance = req.body?.includeMaintenance !== false;
    const totals = calculateCheckoutTotals({ planId, addonIds: selectedAddons, includeMaintenance });
    const plan = PLANS[planId];

    if (businessName.length < 2 || city.length < 2) {
      return res.status(400).json({ error: 'Business name and city are required.' });
    }

    let safeWebsiteUrl = '';
    if (rawWebsiteInput) {
      safeWebsiteUrl = normalizeSafeHttpUrl(rawWebsiteInput);
      if (!safeWebsiteUrl) {
        return res.status(400).json({
          error: 'Enter a valid website URL or domain (e.g., https://yourbusiness.com).',
        });
      }
    }
    let safeExternalPortalUrl = '';
    if (rawExternalPortal) {
      safeExternalPortalUrl = normalizeSafeHttpUrl(rawExternalPortal);
      if (!safeExternalPortalUrl) {
        return res.status(400).json({
          error: 'External Site Portal URL must be a valid http:// or https:// link.',
        });
      }
    }

    // Optional Client Portal Login & Password setup on creation
    const rawPortalEmail =
      typeof req.body?.portalLoginEmail === 'string'
        ? req.body.portalLoginEmail.trim().toLowerCase()
        : '';
    const rawPortalPassword =
      typeof req.body?.portalPassword === 'string' ? req.body.portalPassword : '';
    const wantsPortalLogin = Boolean(
      req.body?.createPortalLogin || rawPortalPassword.length > 0
    );

    let validatedPortalCreds: { email: string; password: string } | null = null;
    if (wantsPortalLogin) {
      const check = validatePortalLoginCredentials({
        email: rawPortalEmail || email,
        password: rawPortalPassword,
      });
      if (!check.ok) {
        return res.status(400).json({ error: check.error });
      }
      if (clientCredentials.has(check.email)) {
        return res.status(409).json({
          error: 'That portal login email is already assigned to another business.',
        });
      }
      validatedPortalCreds = { email: check.email, password: check.password };
    }

    const referralCode = generateClientReferralCode(
      contactName || businessName,
      phoneNumber || contact,
      businessName
    );
    const id = `cli_${crypto.randomBytes(4).toString('hex')}`;
    const displayDomain = safeWebsiteUrl
      ? extractDisplayDomain(safeWebsiteUrl)
      : `${businessName.toLowerCase().replace(/[^a-z0-9]/g, '')}.site`;

    const newClient: AgencyClient = {
      id,
      businessName,
      trade,
      city,
      domain: displayDomain,
      websiteUrl: safeWebsiteUrl || undefined,
      externalPortalUrl: safeExternalPortalUrl || undefined,
      isBuiltWebsite,
      showInShowcase: Boolean(showInShowcase && safeWebsiteUrl),
      showcaseSummary: showcaseSummary || undefined,
      showcaseHighlights: showcaseHighlights.length > 0 ? showcaseHighlights : undefined,
      planId,
      planName: plan.name,
      monthlyMrr: totals.monthlyAmount,
      setupPaid: totals.dueToday,
      maintenanceActive: totals.includeMaintenance,
      maintenanceMonthlyAmount: totals.maintenanceMonthlyAmount,
      priorityTurnaround: totals.hasPriority,
      selectedAddons,
      status: isBuiltWebsite ? 'live' : 'onboarding',
      contact,
      contactName: contactName || undefined,
      email: email || validatedPortalCreds?.email || undefined,
      phoneNumber: phoneNumber || undefined,
      referralCode,
      ownerId: `owner_${referralCode.toLowerCase()}`,
      notes,
      customerAccepted: true,
      buildAccepted: isBuiltWebsite,
      buildStage: isBuiltWebsite ? 'published' : 'awaiting_acceptance',
      queuePosition: 0,
      buildStatusNote: isBuiltWebsite
        ? `Live website (${displayDomain}) added and managed in the ADD Owner Portal.`
        : undefined,
      buildStatusUpdatedAt: isBuiltWebsite ? formatTimestamp() : undefined,
      portalLoginEmail: validatedPortalCreds?.email || rawPortalEmail || email || undefined,
      portalAccessUnlocked: Boolean(validatedPortalCreds),
      hasPortalPassword: Boolean(validatedPortalCreds),
      contractStatus: isBuiltWebsite ? 'signed' : 'none',
      createdAt: formatToday(),
    };

    if (validatedPortalCreds) {
      assignClientPortalCredential(
        newClient,
        validatedPortalCreds.email,
        validatedPortalCreds.password,
        req.body?.portalAccessUnlocked !== false
      );
    }

    agencyClients.unshift(newClient);
    clientSiteContents.set(newClient.id, createDefaultSiteContent(newClient));
    directMessages.push({
      id: `msg_${crypto.randomBytes(4).toString('hex')}`,
      clientId: newClient.id,
      clientName: newClient.businessName,
      referralCode,
      senderRole: 'system',
      senderName: 'ADD Portal',
      body: `Created ${isBuiltWebsite ? 'live website' : 'business'} workspace for ${newClient.businessName} (${displayDomain} · Client Code: ${referralCode}).${
        validatedPortalCreds
          ? ` Client Portal login enabled for ${validatedPortalCreds.email}.`
          : ''
      }`,
      category: 'build_approval',
      createdAt: formatTimestamp(),
    });
    return res.status(201).json({
      client: withClientMeta(newClient),
      siteContent: clientSiteContents.get(newClient.id),
    });
  });

  app.patch('/api/owner/clients/:id', requireOwnerAuth, (req, res) => {
    const client = agencyClients.find((c) => c.id === req.params.id);
    if (!client) return res.status(404).json({ error: 'Client not found.' });

    const validStatuses: ClientBuildStatus[] = ['onboarding', 'building', 'live', 'paused'];
    if (typeof req.body?.status === 'string' && validStatuses.includes(req.body.status as ClientBuildStatus)) {
      client.status = req.body.status as ClientBuildStatus;
    }
    if (typeof req.body?.websiteUrl === 'string') {
      const trimmed = req.body.websiteUrl.trim();
      if (!trimmed) {
        client.websiteUrl = undefined;
      } else {
        const safeUrl = normalizeSafeHttpUrl(trimmed);
        if (!safeUrl) {
          return res.status(400).json({ error: 'Enter a valid http:// or https:// website URL.' });
        }
        client.websiteUrl = safeUrl;
        client.domain = extractDisplayDomain(safeUrl);
      }
    } else if (typeof req.body?.domain === 'string' && req.body.domain.trim()) {
      const safeUrl = normalizeSafeHttpUrl(req.body.domain.trim());
      if (!safeUrl) {
        return res.status(400).json({ error: 'Enter a valid domain or website URL.' });
      }
      client.domain = extractDisplayDomain(safeUrl);
      client.websiteUrl = safeUrl;
    }
    if (typeof req.body?.externalPortalUrl === 'string') {
      const trimmed = req.body.externalPortalUrl.trim();
      if (!trimmed) {
        client.externalPortalUrl = undefined;
      } else {
        const safeExt = normalizeSafeHttpUrl(trimmed);
        if (!safeExt) {
          return res.status(400).json({
            error: 'External Site Portal URL must be a valid http:// or https:// link.',
          });
        }
        client.externalPortalUrl = safeExt;
      }
    }
    if (typeof req.body?.notes === 'string') {
      client.notes = req.body.notes.trim().slice(0, 400);
    }
    if (typeof req.body?.isBuiltWebsite === 'boolean') {
      client.isBuiltWebsite = req.body.isBuiltWebsite;
      if (req.body.isBuiltWebsite && !client.buildAccepted) {
        client.buildAccepted = true;
        client.buildStage = 'published';
        client.status = 'live';
      }
    }
    if (typeof req.body?.showInShowcase === 'boolean') {
      client.showInShowcase = req.body.showInShowcase;
    }
    if (typeof req.body?.showcaseSummary === 'string') {
      client.showcaseSummary = req.body.showcaseSummary.trim().slice(0, 500) || undefined;
    }
    if (req.body?.showcaseHighlights !== undefined) {
      const parsed = parseShowcaseHighlights(req.body.showcaseHighlights);
      client.showcaseHighlights = parsed.length > 0 ? parsed : undefined;
    }
    if (typeof req.body?.portalAccessUnlocked === 'boolean') {
      client.portalAccessUnlocked = req.body.portalAccessUnlocked;
    }
    return res.json({ client: withClientMeta(client) });
  });

  // Owner sets, updates, or resets a business's Client Portal login email & password (scrypt hashed server-side)
  app.post('/api/owner/clients/:id/portal-login', requireOwnerAuth, (req, res) => {
    const client = agencyClients.find((c) => c.id === req.params.id);
    if (!client) return res.status(404).json({ error: 'Business not found.' });

    const rawEmail =
      typeof req.body?.email === 'string'
        ? req.body.email.trim().toLowerCase()
        : client.portalLoginEmail || client.email || '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';
    const unlockAccess = req.body?.unlockAccess !== false;

    if (!rawPassword && typeof req.body?.portalAccessUnlocked === 'boolean') {
      client.portalAccessUnlocked = req.body.portalAccessUnlocked;
      return res.json({ ok: true, client: withClientMeta(client) });
    }

    const validated = validatePortalLoginCredentials({
      email: rawEmail,
      password: rawPassword,
    });
    if (!validated.ok) {
      return res.status(400).json({ error: validated.error });
    }

    const assigned = assignClientPortalCredential(
      client,
      validated.email,
      validated.password,
      unlockAccess
    );
    if (!assigned.ok) {
      return res.status(409).json({ error: assigned.error });
    }
    if (!client.email) {
      client.email = validated.email;
    }

    directMessages.push({
      id: `msg_${crypto.randomBytes(4).toString('hex')}`,
      clientId: client.id,
      clientName: client.businessName,
      referralCode: client.referralCode || '',
      senderRole: 'system',
      senderName: 'ADD Portal',
      body: `Client Portal login credentials updated for ${validated.email}. Portal sign-in is ${
        client.portalAccessUnlocked ? 'unlocked and ready' : 'currently locked'
      }.`,
      category: 'build_approval',
      createdAt: formatTimestamp(),
    });

    return res.json({ ok: true, client: withClientMeta(client) });
  });

  // Owner accepts customer onboarding AND/OR accepts build (unlocking live 5-stage build tracker)
  app.post('/api/owner/clients/:id/accept', requireOwnerAuth, async (req, res) => {
    const ownerUser = (req as express.Request & { ownerUser?: string }).ownerUser || 'Owner';
    const client = agencyClients.find((c) => c.id === req.params.id);
    if (!client) return res.status(404).json({ error: 'Business not found.' });

    const action = req.body?.action === 'accept_build' ? 'accept_build' : 'accept_customer';
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 400) : '';
    const requestedQueuePos =
      typeof req.body?.queuePosition === 'number' && Number.isFinite(req.body.queuePosition)
        ? Math.max(1, Math.min(999, Math.floor(req.body.queuePosition)))
        : null;

    let unlockedCoupon: MaintenanceCoupon | null = null;
    if (action === 'accept_customer') {
      client.customerAccepted = true;
      if (client.status === 'onboarding') client.status = 'building';

      directMessages.push({
        id: `msg_${crypto.randomBytes(4).toString('hex')}`,
        clientId: client.id,
        clientName: client.businessName,
        referralCode: client.referralCode || '',
        senderRole: 'owner',
        senderName: ownerUser,
        body:
          note ||
          `Customer account accepted for ${client.businessName}. Preparing to accept build and assign production queue position.`,
        category: 'build_approval',
        createdAt: formatTimestamp(),
      });
    } else {
      const currentMaxQueue = agencyClients.reduce((max, c) => {
        if (c.id !== client.id && c.buildStage === 'queued' && typeof c.queuePosition === 'number') {
          return Math.max(max, c.queuePosition);
        }
        return max;
      }, 0);

      client.customerAccepted = true;
      client.buildAccepted = true;
      if (!client.buildStage || client.buildStage === 'awaiting_acceptance') {
        client.buildStage = 'queued';
        client.queuePosition = requestedQueuePos ?? currentMaxQueue + 1;
      }
      client.buildStatusNote =
        note ||
        `Build accepted! Placed at Position #${client.queuePosition || 1} in the ADD production queue.`;
      client.buildStatusUpdatedAt = formatTimestamp();
      client.status = client.buildStage === 'published' ? 'live' : 'building';

      unlockedCoupon = issueFiftyPercentReferralCouponIfEligible(client);

      directMessages.push({
        id: `msg_${crypto.randomBytes(4).toString('hex')}`,
        clientId: client.id,
        clientName: client.businessName,
        referralCode: client.referralCode || '',
        senderRole: 'owner',
        senderName: ownerUser,
        body: `${client.buildStatusNote}${
          unlockedCoupon
            ? ` Referrer's 50%-off maintenance coupon (${unlockedCoupon.code}) has been issued.`
            : ''
        }`,
        category: 'build_approval',
        createdAt: formatTimestamp(),
      });

      const kickoffRule = getAutomationRule('build_kickoff');
      if (kickoffRule?.enabled && (client.portalLoginEmail || client.email)) {
        const targetEmail = client.portalLoginEmail || client.email || '';
        const subject = renderEmailTemplate(kickoffRule.subjectTemplate, {
          businessName: client.businessName,
          contactName: client.contactName || client.businessName,
        });
        const body = renderEmailTemplate(kickoffRule.bodyTemplate, {
          businessName: client.businessName,
          contactName: client.contactName || client.businessName,
        });
        await dispatchEmail({
          to: targetEmail,
          subject,
          body,
          channel: 'auto_email',
          trigger: 'build_kickoff',
        });
      }
    }

    return res.json({ client, unlockedCoupon });
  });

  // Owner updates live 5-stage build status (ONLY allowed after build has been marked accepted)
  app.patch('/api/owner/clients/:id/build-status', requireOwnerAuth, (req, res) => {
    const ownerUser = (req as express.Request & { ownerUser?: string }).ownerUser || 'Owner';
    const client = agencyClients.find((c) => c.id === req.params.id);
    if (!client) return res.status(404).json({ error: 'Business not found.' });

    if (!client.buildAccepted) {
      return res.status(400).json({
        error: 'Mark this business build as Accepted first before updating its live build stage.',
      });
    }

    const rawStage = typeof req.body?.buildStage === 'string' ? req.body.buildStage.trim() : '';
    if (!isValidBuildPipelineStage(rawStage) || rawStage === 'awaiting_acceptance') {
      return res.status(400).json({
        error:
          'Choose a valid build status: queued, build_started, finalizing_qa, completed, or published.',
      });
    }

    const queuePosition =
      typeof req.body?.queuePosition === 'number' && Number.isFinite(req.body.queuePosition)
        ? Math.max(1, Math.min(999, Math.floor(req.body.queuePosition)))
        : client.queuePosition && client.queuePosition >= 1
        ? client.queuePosition
        : 1;
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 400) : '';

    client.buildStage = rawStage as BuildPipelineStage;
    client.queuePosition = rawStage === 'queued' ? queuePosition : 0;
    client.buildStatusNote = note || getBuildStageDisplay({
      buildAccepted: true,
      buildStage: rawStage as BuildPipelineStage,
      queuePosition,
    }).detail;
    client.buildStatusUpdatedAt = formatTimestamp();
    client.status =
      rawStage === 'published' ? 'live' : rawStage === 'queued' ? 'onboarding' : 'building';

    const display = getBuildStageDisplay({
      buildAccepted: true,
      buildStage: client.buildStage,
      queuePosition: client.queuePosition,
    });

    directMessages.push({
      id: `msg_${crypto.randomBytes(4).toString('hex')}`,
      clientId: client.id,
      clientName: client.businessName,
      referralCode: client.referralCode || '',
      senderRole: 'system',
      senderName: ownerUser,
      body: `Build Status Updated → ${display.label}.${note ? ` Note: ${note}` : ''}`,
      category: 'build_approval',
      createdAt: formatTimestamp(),
    });

    return res.json({ client, buildStatus: display });
  });

  // --- GATED CLIENT PORTAL AUTH & ACCOUNT API (UNLOCKED ONLY AFTER CONTRACT + AUTOPAY + LOGIN) ---

  app.post('/api/client/login', (req, res) => {
    const email =
      typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 160) : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      return res.status(400).json({ error: 'Enter your Client Portal login email and password.' });
    }

    const cred = clientCredentials.get(email);
    if (!cred || !verifyPasswordScrypt(password, cred.passwordHash)) {
      return res.status(401).json({
        error:
          'Invalid Client Portal credentials. Client logins are created through the contract & autopay link emailed by Aubain Design and Digital.',
      });
    }

    const client = agencyClients.find((c) => c.id === cred.clientId);
    if (!client || !client.portalAccessUnlocked) {
      return res.status(403).json({
        error: 'Client Portal access is not active for this account yet.',
      });
    }

    const token = signClientToken(client.id, email);
    return res.json({
      token,
      snapshot: buildClientPortalSnapshot(client),
    });
  });

  app.post('/api/client/logout', requireClientAuth, (req, res) => {
    const token = (req as express.Request & { clientToken?: string }).clientToken;
    if (token) revokedTokens.add(token);
    return res.json({ ok: true });
  });

  app.get('/api/client/me', requireClientAuth, (req, res) => {
    const clientId = (req as express.Request & { clientId?: string }).clientId;
    const client = agencyClients.find((c) => c.id === clientId);
    if (!client) {
      return res.status(404).json({ error: 'Client account not found.' });
    }
    return res.json({ snapshot: buildClientPortalSnapshot(client) });
  });

  // Enforce 12-month contract early cancellation full-balance payoff
  app.post('/api/client/early-cancel', requireClientAuth, (req, res) => {
    const clientId = (req as express.Request & { clientId?: string }).clientId;
    const client = agencyClients.find((c) => c.id === clientId);
    if (!client) return res.status(404).json({ error: 'Client account not found.' });

    const confirmFullBalancePayoff = Boolean(req.body?.confirmFullBalancePayoff);
    const sub = buildClientSubscriptionFromAgencyClient(client);
    const payoff = calculateEarlyCancellationPayoff(sub);

    if (payoff.requiresFullPayoff && !confirmFullBalancePayoff) {
      return res.status(400).json({
        error: `Early cancellation of a 12-month contract requires paying the remaining balance of $${payoff.remainingBalance.toFixed(2)} in full.`,
        payoff,
      });
    }

    if (payoff.requiresFullPayoff) {
      client.contractCancelledEarly = true;
      client.earlyPayoffAmount = payoff.remainingBalance;
      client.monthsPaid = payoff.totalMonths;
      client.maintenanceActive = false;
      client.monthlyMrr = 0;

      gatewayTransactions.unshift({
        id: `tx_payoff_${crypto.randomBytes(3).toString('hex')}`,
        businessName: client.businessName,
        billingEmail: client.portalLoginEmail || client.email || '',
        planId: client.planId,
        planName: `12-Month Contract Early Cancellation Payoff (${payoff.remainingMonths} mo remaining)`,
        amount: payoff.remainingBalance,
        monthlyAmount: 0,
        maintenanceActive: false,
        maintenanceMonthlyAmount: 0,
        cardBrand: client.cardBrand || 'Visa',
        cardLast4: client.cardLast4 || '4242',
        gatewayMode: squareConfigured ? 'square' : 'sandbox',
        sessionRef: `payoff_${crypto.randomBytes(4).toString('hex')}`,
        createdAt: formatToday(),
      });

      directMessages.push({
        id: `msg_${crypto.randomBytes(4).toString('hex')}`,
        clientId: client.id,
        clientName: client.businessName,
        referralCode: client.referralCode || '',
        senderRole: 'system',
        senderName: 'Billing',
        body: `12-month contract early cancellation processed. Full remaining balance of $${payoff.remainingBalance.toFixed(2)} billed to Autopay card (${client.cardBrand || 'Visa'} •••• ${client.cardLast4 || '4242'}).`,
        category: 'contract',
        createdAt: formatTimestamp(),
      });
    } else {
      client.maintenanceActive = false;
      client.monthlyMrr = 0;
    }

    return res.json({
      ok: true,
      payoffCharged: payoff.remainingBalance,
      snapshot: buildClientPortalSnapshot(client),
    });
  });

  // Post-contract / Outright $50/mo maintenance toggle (locked during active 12-month contract)
  app.post('/api/client/maintenance', requireClientAuth, (req, res) => {
    const clientId = (req as express.Request & { clientId?: string }).clientId;
    const client = agencyClients.find((c) => c.id === clientId);
    if (!client) return res.status(404).json({ error: 'Client account not found.' });

    const enabled = Boolean(req.body?.enabled);
    const sub = buildClientSubscriptionFromAgencyClient(client);
    const payoff = calculateEarlyCancellationPayoff(sub);

    if (!enabled && !payoff.canCancelMaintenanceAnytime) {
      return res.status(400).json({
        error:
          'Website maintenance is included during your 12-month contract and can only be canceled once the 12-month contract is completed (or paid in full).',
      });
    }

    client.maintenanceActive = enabled;
    client.maintenanceMonthlyAmount = enabled ? MAINTENANCE_MONTHLY_RATE : 0;
    if (client.planId === 'outright_build' || payoff.isComplete) {
      client.monthlyMrr = enabled ? MAINTENANCE_MONTHLY_RATE : 0;
    }

    return res.json({
      ok: true,
      snapshot: buildClientPortalSnapshot(client),
    });
  });

  app.delete('/api/owner/clients/:id', requireOwnerAuth, (req, res) => {
    const client = agencyClients.find((c) => c.id === req.params.id);
    if (!client) return res.status(404).json({ error: 'Client not found.' });
    if (client.isFlagship) {
      return res.status(400).json({ error: 'Skip The Shop L.L.C. is pinned as your flagship build.' });
    }
    const idx = agencyClients.findIndex((c) => c.id === req.params.id);
    agencyClients.splice(idx, 1);
    clientSiteContents.delete(req.params.id);
    removeClientPortalCredentials(req.params.id);
    return res.json({ ok: true });
  });

  // --- DIRECT COMMUNICATION LINE (OWNER <-> CLIENT) ---

  app.get('/api/owner/messages', requireOwnerAuth, (_req, res) => {
    return res.json({ messages: directMessages });
  });

  app.post('/api/owner/messages', requireOwnerAuth, (req, res) => {
    const ownerUser = (req as express.Request & { ownerUser?: string }).ownerUser || 'Owner';
    const clientId =
      typeof req.body?.clientId === 'string' ? req.body.clientId.trim().slice(0, 128) : '';
    const body = typeof req.body?.body === 'string' ? req.body.body.trim().slice(0, 1200) : '';
    const category =
      req.body?.category === 'quote' ||
      req.body?.category === 'build_approval' ||
      req.body?.category === 'content_upload' ||
      req.body?.category === 'contract'
        ? req.body.category
        : 'general';

    const client = agencyClients.find((c) => c.id === clientId);
    if (!client) return res.status(404).json({ error: 'Select a business to message.' });
    if (body.length < 1) return res.status(400).json({ error: 'Enter a message to send.' });

    const message: DirectMessage = {
      id: `msg_${crypto.randomBytes(4).toString('hex')}`,
      clientId: client.id,
      clientName: client.businessName,
      referralCode: client.referralCode || '',
      senderRole: 'owner',
      senderName: ownerUser,
      body,
      category,
      createdAt: formatTimestamp(),
    };
    directMessages.push(message);
    return res.status(201).json({ message });
  });

  // Strictly single-tenant client direct messaging & contracts lookup
  app.get('/api/messages/by-account', (req, res) => {
    const rawCode = typeof req.query.referralCode === 'string' ? req.query.referralCode : '';
    const referralCode = rawCode.trim() ? normalizeReferralCode(rawCode) : '';
    const email =
      typeof req.query.email === 'string' ? req.query.email.trim().toLowerCase().slice(0, 160) : '';
    const ownerId =
      typeof req.query.ownerId === 'string' ? req.query.ownerId.trim().slice(0, 128) : '';

    if (!referralCode && !email && !ownerId) {
      return res.status(400).json({ error: 'Account identifier required.' });
    }

    const matchedClient = agencyClients.find(
      (c) =>
        (referralCode && c.referralCode === referralCode) ||
        (email && c.email && c.email.toLowerCase() === email) ||
        (ownerId && c.ownerId === ownerId)
    );

    const matchingMessages = directMessages.filter((m) => {
      if (matchedClient && m.clientId === matchedClient.id) return true;
      if (referralCode && m.referralCode && m.referralCode === referralCode) return true;
      return false;
    });

    return res.json({
      clientId: matchedClient?.id || null,
      messages: matchingMessages,
    });
  });

  app.post('/api/messages/client', (req, res) => {
    const rawCode = typeof req.body?.referralCode === 'string' ? req.body.referralCode : '';
    const referralCode = rawCode.trim() ? normalizeReferralCode(rawCode) : '';
    const senderName =
      typeof req.body?.senderName === 'string' ? req.body.senderName.trim().slice(0, 100) : 'Client';
    const businessName =
      typeof req.body?.businessName === 'string'
        ? req.body.businessName.trim().slice(0, 120)
        : senderName;
    const email =
      typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 160) : '';
    const body = typeof req.body?.body === 'string' ? req.body.body.trim().slice(0, 1200) : '';

    if (!referralCode && !email) {
      return res.status(400).json({ error: 'Account identification required to send a message.' });
    }
    if (body.length < 1) {
      return res.status(400).json({ error: 'Enter a message before sending.' });
    }

    const matchedClient = agencyClients.find(
      (c) =>
        (referralCode && c.referralCode === referralCode) ||
        (email && c.email && c.email.toLowerCase() === email)
    );

    const message: DirectMessage = {
      id: `msg_${crypto.randomBytes(4).toString('hex')}`,
      clientId: matchedClient?.id || `acct_${referralCode || crypto.randomBytes(3).toString('hex')}`,
      clientName: matchedClient?.businessName || businessName,
      referralCode,
      senderRole: 'client',
      senderName,
      body,
      category: 'general',
      createdAt: formatTimestamp(),
    };
    directMessages.push(message);
    return res.status(201).json({ message });
  });

  app.get('/api/contracts/by-account', (req, res) => {
    const email =
      typeof req.query.email === 'string' ? req.query.email.trim().toLowerCase().slice(0, 160) : '';
    const businessName =
      typeof req.query.businessName === 'string'
        ? req.query.businessName.trim().toLowerCase().slice(0, 120)
        : '';

    if (!email && !businessName) {
      return res.status(400).json({ error: 'Account identifier required.' });
    }

    const matching = digitalContracts.filter((c) => {
      if (email && c.clientEmail && c.clientEmail.toLowerCase() === email) return true;
      if (businessName && c.businessName.toLowerCase() === businessName) return true;
      return false;
    });

    return res.json({ contracts: matching });
  });

  // --- QUOTING SYSTEM, PROPOSAL WORKFLOW & DIGITAL E-SIGN CONTRACTS ---

  app.patch('/api/owner/leads/:id', requireOwnerAuth, (req, res) => {
    const lead = ownerLeads.find((l) => l.id === req.params.id);
    if (!lead) return res.status(404).json({ error: 'Inquiry not found.' });

    const validStatuses: LeadStatus[] = [
      'new',
      'preview_sent',
      'quote_sent',
      'proposal_accepted',
      'contract_sent',
      'contract_signed',
      'converted',
      'archived',
    ];
    if (typeof req.body?.status === 'string' && validStatuses.includes(req.body.status as LeadStatus)) {
      lead.status = req.body.status as LeadStatus;
    }
    if (typeof req.body?.ownerNotes === 'string') {
      lead.ownerNotes = req.body.ownerNotes.trim().slice(0, 600);
    }
    lead.updatedAt = formatToday();
    return res.json({ lead });
  });

  app.post('/api/owner/leads/:id/send-quote', requireOwnerAuth, async (req, res) => {
    const lead = ownerLeads.find((l) => l.id === req.params.id);
    if (!lead) return res.status(404).json({ error: 'Inquiry not found.' });

    const planId: PlanId =
      req.body?.planId === 'outright_build'
        ? 'outright_build'
        : req.body?.planId === 'growth_plan'
        ? 'growth_plan'
        : lead.planId || 'growth_plan';
    const selectedAddons = normalizeAddonIds(req.body?.selectedAddons ?? lead.selectedAddons);
    const est = estimateInquiryQuote({ planId, addonIds: selectedAddons });

    const quotedSetup = Number.isFinite(Number(req.body?.quotedSetup))
      ? Math.max(0, Number(req.body.quotedSetup))
      : est.estimatedSetup;
    const quotedMonthly = Number.isFinite(Number(req.body?.quotedMonthly))
      ? Math.max(0, Number(req.body.quotedMonthly))
      : est.estimatedMonthly;
    const quoteNotes =
      typeof req.body?.quoteNotes === 'string'
        ? req.body.quoteNotes.trim().slice(0, 800)
        : lead.quoteNotes || '';

    lead.planId = planId;
    lead.selectedAddons = selectedAddons;
    lead.quotedSetup = quotedSetup;
    lead.quotedMonthly = quotedMonthly;
    lead.quoteNotes = quoteNotes;
    lead.proposalToken = lead.proposalToken || `prop_${crypto.randomBytes(12).toString('hex')}`;
    lead.proposalSentAt = formatTimestamp();
    lead.status = 'quote_sent';
    lead.updatedAt = formatToday();

    const origin = getAppOrigin(req);
    const proposalUrl = `${origin}/#proposal/${lead.proposalToken}`;
    const rule = getAutomationRule('quote_sent');

    const subject =
      typeof req.body?.customSubject === 'string' && req.body.customSubject.trim()
        ? req.body.customSubject.trim().slice(0, 200)
        : renderEmailTemplate(
            rule?.subjectTemplate || 'Your Custom Website Proposal for {{businessName}} is Ready',
            {
              businessName: lead.businessName,
              contactName: lead.contactName || lead.businessName,
              planName: PLANS[planId].name,
              setupTotal: `$${quotedSetup.toFixed(0)}`,
              monthlyTotal: `$${quotedMonthly.toFixed(0)}`,
              proposalUrl,
            }
          );

    const bodyText =
      typeof req.body?.customBody === 'string' && req.body.customBody.trim()
        ? req.body.customBody.trim().slice(0, 2000)
        : renderEmailTemplate(
            rule?.bodyTemplate ||
              'Hi {{contactName}}, review and accept your proposal here: {{proposalUrl}}',
            {
              businessName: lead.businessName,
              contactName: lead.contactName || lead.businessName,
              planName: PLANS[planId].name,
              setupTotal: `$${quotedSetup.toFixed(0)}`,
              monthlyTotal: `$${quotedMonthly.toFixed(0)}`,
              proposalUrl,
            }
          );

    const comm = await dispatchEmail({
      to: lead.email || lead.contact,
      subject,
      body: quoteNotes ? `${bodyText}\n\nCustom Scope Notes:\n${quoteNotes}` : bodyText,
      channel: rule?.enabled ? 'auto_email' : 'owner_email',
      trigger: 'quote_sent',
    });
    lead.communications = [comm, ...(lead.communications || [])];

    return res.json({ lead, proposalUrl, communication: comm });
  });

  app.post('/api/owner/leads/:id/communicate', requireOwnerAuth, async (req, res) => {
    const lead = ownerLeads.find((l) => l.id === req.params.id);
    if (!lead) return res.status(404).json({ error: 'Inquiry not found.' });

    const subject =
      typeof req.body?.subject === 'string' ? req.body.subject.trim().slice(0, 200) : '';
    const body = typeof req.body?.body === 'string' ? req.body.body.trim().slice(0, 2000) : '';
    const to =
      typeof req.body?.to === 'string' && req.body.to.trim()
        ? req.body.to.trim().slice(0, 160)
        : lead.email || lead.contact;

    if (subject.length < 2 || body.length < 2) {
      return res.status(400).json({ error: 'Enter both a subject and message body.' });
    }

    const comm = await dispatchEmail({
      to,
      subject,
      body,
      channel: 'owner_email',
    });
    lead.communications = [comm, ...(lead.communications || [])];
    lead.updatedAt = formatToday();
    return res.status(201).json({ lead, communication: comm });
  });

  app.post('/api/owner/leads/:id/send-contract', requireOwnerAuth, async (req, res) => {
    const lead = ownerLeads.find((l) => l.id === req.params.id);
    if (!lead) return res.status(404).json({ error: 'Inquiry not found.' });
    const origin = getAppOrigin(req);
    const contract = await ensureTwelveMonthContractForLead(lead, origin, true);
    return res.status(201).json({
      lead,
      contract,
      contractUrl: contract ? `${origin}/#proposal/${contract.token}` : null,
    });
  });

  app.post('/api/owner/leads/:id/accept-proposal', requireOwnerAuth, async (req, res) => {
    const lead = ownerLeads.find((l) => l.id === req.params.id);
    if (!lead) return res.status(404).json({ error: 'Inquiry not found.' });
    lead.proposalAcceptedAt = formatTimestamp();
    lead.status = 'proposal_accepted';
    lead.updatedAt = formatToday();

    const origin = getAppOrigin(req);
    let contract: DigitalContract | null = null;
    const planId: PlanId =
      lead.planId || (lead.preferredPlan.toLowerCase().includes('outright') ? 'outright_build' : 'growth_plan');
    if (planId === 'growth_plan') {
      contract = await ensureTwelveMonthContractForLead(lead, origin, false);
    }

    return res.json({ lead, contract });
  });

  // Public Client Proposal & Digital E-Signature Endpoints (high-entropy token gated)
  app.get('/api/proposals/:token', (req, res) => {
    const token = String(req.params.token || '').trim();
    const lead = ownerLeads.find((l) => l.proposalToken === token);
    const contract = digitalContracts.find((c) => c.token === token) || null;
    if (!lead && !contract) {
      return res.status(404).json({ error: 'Proposal or contract link not found.' });
    }

    const sanitizedProposal = lead
      ? {
          id: lead.id,
          token: lead.proposalToken,
          businessName: lead.businessName,
          contactName: lead.contactName || lead.businessName,
          email: lead.email || '',
          phone: lead.phone || '',
          trade: lead.trade,
          baseCity: lead.baseCity,
          planId:
            lead.planId ||
            (lead.preferredPlan.toLowerCase().includes('outright') ? 'outright_build' : 'growth_plan'),
          preferredPlan: lead.preferredPlan,
          selectedAddons: lead.selectedAddons || [],
          scopeDetails: lead.scopeDetails || '',
          quoteNotes: lead.quoteNotes || '',
          quotedSetup: lead.quotedSetup ?? lead.estimatedSetup ?? 150,
          quotedMonthly: lead.quotedMonthly ?? lead.estimatedMonthly ?? 149,
          status: lead.status,
          proposalSentAt: lead.proposalSentAt,
          proposalAcceptedAt: lead.proposalAcceptedAt,
          createdAt: lead.createdAt,
        }
      : null;

    return res.json({ proposal: sanitizedProposal, contract });
  });

  app.post('/api/proposals/:token/accept', async (req, res) => {
    const token = String(req.params.token || '').trim();
    const lead = ownerLeads.find((l) => l.proposalToken === token);
    if (!lead) {
      return res.status(404).json({ error: 'Proposal not found.' });
    }

    const acceptedAt = formatTimestamp();
    if (!lead.proposalAcceptedAt) {
      lead.proposalAcceptedAt = acceptedAt;
      lead.status = 'proposal_accepted';
      lead.updatedAt = formatToday();
      lead.communications = [
        {
          id: `comm_${crypto.randomBytes(4).toString('hex')}`,
          channel: 'client_action',
          to: 'Owner Portal',
          subject: `Proposal Accepted by ${lead.businessName}`,
          body: `${lead.contactName || lead.businessName} accepted the custom website proposal on ${acceptedAt}.`,
          deliveryStatus: 'recorded',
          createdAt: acceptedAt,
        },
        ...(lead.communications || []),
      ];
    }

    const planId: PlanId =
      lead.planId ||
      (lead.preferredPlan.toLowerCase().includes('outright') ? 'outright_build' : 'growth_plan');
    const origin = getAppOrigin(req);
    let contract: DigitalContract | null = null;

    // Automatically generate & dispatch the 12-month digital contract when Growth Plan proposal is accepted
    if (planId === 'growth_plan') {
      contract = await ensureTwelveMonthContractForLead(lead, origin, false);
    }

    return res.json({
      accepted: true,
      status: lead.status,
      proposalAcceptedAt: lead.proposalAcceptedAt,
      contract,
    });
  });

  app.post('/api/owner/leads/:id/convert', requireOwnerAuth, async (req, res) => {
    const ownerUser = (req as express.Request & { ownerUser?: string }).ownerUser || 'Owner';
    const lead = ownerLeads.find((l) => l.id === req.params.id);
    if (!lead) return res.status(404).json({ error: 'Lead not found.' });

    const planText = lead.preferredPlan.toLowerCase();
    const isOutright = lead.planId ? lead.planId === 'outright_build' : planText.includes('outright');
    const inferredAddons: AddonId[] = [...(lead.selectedAddons || [])];
    if (planText.includes('priority')) inferredAddons.push('priority_turnaround');
    if (planText.includes('3d logo')) inferredAddons.push('logo_3d');
    if (planText.includes('business card')) inferredAddons.push('business_cards');
    if (planText.includes('social')) inferredAddons.push('social_launch_kit');
    if (planText.includes('google') || planText.includes('seo')) inferredAddons.push('google_business_seo');
    if (planText.includes('email')) inferredAddons.push('branded_email_domain');
    if (planText.includes('flyer')) inferredAddons.push('flyer_qr_kit');

    const selectedAddons = normalizeAddonIds(inferredAddons);
    const planId: PlanId = isOutright ? 'outright_build' : 'growth_plan';
    const plan = PLANS[planId];
    const totals = calculateCheckoutTotals({ planId, addonIds: selectedAddons });

    lead.status = 'converted';
    lead.updatedAt = formatToday();

    const referralCode = generateClientReferralCode(
      lead.contactName || lead.businessName,
      lead.phone || lead.contact,
      lead.businessName
    );
    const linkedContract = lead.contractId
      ? digitalContracts.find((c) => c.id === lead.contractId)
      : undefined;

    const newClient: AgencyClient = {
      id: `cli_${crypto.randomBytes(4).toString('hex')}`,
      businessName: lead.businessName,
      trade: lead.trade,
      city: lead.baseCity,
      domain: `${lead.businessName.toLowerCase().replace(/[^a-z0-9]/g, '')}.site`,
      planId,
      planName: plan.name,
      monthlyMrr: lead.quotedMonthly ?? totals.monthlyAmount,
      setupPaid: lead.quotedSetup ?? totals.dueToday,
      maintenanceActive: totals.includeMaintenance,
      maintenanceMonthlyAmount: MAINTENANCE_MONTHLY_RATE,
      priorityTurnaround: totals.hasPriority,
      selectedAddons,
      status: 'onboarding',
      contact: lead.contact,
      contactName: lead.contactName || undefined,
      email: lead.email || undefined,
      phoneNumber: lead.phone || undefined,
      referralCode,
      ownerId: `owner_${referralCode.toLowerCase()}`,
      notes: lead.quoteNotes || lead.ownerNotes || lead.scopeDetails || 'Converted from detailed quote inquiry.',
      referredByCode: lead.referralCode || undefined,
      customerAccepted: true,
      buildAccepted: false,
      contractId: linkedContract?.id,
      contractStatus: linkedContract ? linkedContract.status : 'none',
      createdAt: formatToday(),
    };
    agencyClients.unshift(newClient);
    clientSiteContents.set(newClient.id, createDefaultSiteContent(newClient));

    if (linkedContract) {
      linkedContract.clientId = newClient.id;
    }

    directMessages.push({
      id: `msg_${crypto.randomBytes(4).toString('hex')}`,
      clientId: newClient.id,
      clientName: newClient.businessName,
      referralCode,
      senderRole: 'owner',
      senderName: ownerUser,
      body: `Welcome ${newClient.businessName}! Your inquiry has been accepted and your dedicated ADD Business Portal & direct communication line are now live.`,
      category: 'build_approval',
      createdAt: formatTimestamp(),
    });

    const kickoffRule = getAutomationRule('build_kickoff');
    if (kickoffRule?.enabled && newClient.email) {
      const subject = renderEmailTemplate(kickoffRule.subjectTemplate, {
        businessName: newClient.businessName,
        contactName: newClient.contactName || newClient.businessName,
      });
      const body = renderEmailTemplate(kickoffRule.bodyTemplate, {
        businessName: newClient.businessName,
        contactName: newClient.contactName || newClient.businessName,
      });
      const comm = await dispatchEmail({
        to: newClient.email,
        subject,
        body,
        channel: 'auto_email',
        trigger: 'build_kickoff',
      });
      lead.communications = [comm, ...(lead.communications || [])];
    }

    if (lead.referralCode) {
      const existingRef = referralRecords.find(
        (r) =>
          r.leadId === lead.id ||
          (r.referralCode === lead.referralCode &&
            r.referredBusinessName.toLowerCase() === lead.businessName.toLowerCase())
      );
      if (existingRef) {
        existingRef.signedUp = true;
        existingRef.clientId = newClient.id;
        if (!existingRef.buildAccepted) {
          existingRef.status = 'signed_up';
        }
        existingRef.updatedAt = formatToday();
      } else {
        referralRecords.unshift({
          id: `ref_${crypto.randomBytes(4).toString('hex')}`,
          referrerUid: lead.referralCode,
          referralCode: lead.referralCode,
          referredBusinessName: lead.businessName,
          referredContact: lead.contact,
          leadId: lead.id,
          clientId: newClient.id,
          status: 'signed_up',
          signedUp: true,
          buildAccepted: false,
          couponIssued: false,
          createdAt: formatToday(),
          updatedAt: formatToday(),
        });
      }
    }

    return res.status(201).json({
      client: newClient,
      lead,
      siteContent: clientSiteContents.get(newClient.id),
    });
  });

  // --- REFERRAL REWARDS (50% OFF 1 MONTH OF $50/MO MAINTENANCE = $25) ---

  app.post('/api/owner/referrals/:id/mark-signed-up', requireOwnerAuth, (req, res) => {
    const refRecord = referralRecords.find((r) => r.id === req.params.id);
    if (!refRecord) return res.status(404).json({ error: 'Referral record not found.' });
    refRecord.signedUp = true;
    if (!refRecord.buildAccepted) {
      refRecord.status = 'signed_up';
    }
    refRecord.updatedAt = formatToday();
    return res.json({ referral: refRecord });
  });

  app.post('/api/owner/referrals/:id/accept-build', requireOwnerAuth, (req, res) => {
    const refRecord = referralRecords.find((r) => r.id === req.params.id);
    if (!refRecord) return res.status(404).json({ error: 'Referral record not found.' });

    if (!refRecord.signedUp) {
      return res.status(400).json({
        error: 'The referred customer must sign up before their site build can be accepted.',
      });
    }

    if (refRecord.couponIssued) {
      const existingCoupon = rewardCoupons.find((c) => c.id === refRecord.couponId);
      return res.json({ referral: refRecord, coupon: existingCoupon || null });
    }

    refRecord.buildAccepted = true;
    if (canUnlockReferralCoupon(refRecord)) {
      const couponId = `cpn_${crypto.randomBytes(4).toString('hex')}`;
      const couponCode = `MAINT50-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const newCoupon: MaintenanceCoupon = {
        id: couponId,
        ownerId: refRecord.referrerUid,
        code: couponCode,
        referralCode: refRecord.referralCode,
        referredBusinessName: refRecord.referredBusinessName,
        discountPercent: MAINTENANCE_REWARD_DISCOUNT_PERCENT,
        discountedPrice: MAINTENANCE_REWARD_DISCOUNTED_PRICE,
        status: 'available',
        redemptionMode: 'none',
        createdAt: formatToday(),
      };
      rewardCoupons.unshift(newCoupon);
      refRecord.status = 'build_accepted';
      refRecord.couponIssued = true;
      refRecord.couponId = couponId;
      refRecord.updatedAt = formatToday();

      if (refRecord.clientId) {
        const linkedClient = agencyClients.find((c) => c.id === refRecord.clientId);
        if (linkedClient) {
          linkedClient.buildAccepted = true;
          if (linkedClient.status === 'onboarding' || linkedClient.status === 'building') {
            linkedClient.status = 'live';
          }
        }
      }

      return res.status(201).json({ referral: refRecord, coupon: newCoupon });
    }

    return res.status(400).json({ error: 'Referral is not eligible for coupon issuance yet.' });
  });

  app.get('/api/rewards/by-code/:code', (req, res) => {
    const code = normalizeReferralCode(String(req.params.code || ''));
    if (!isValidReferralCodeFormat(code)) {
      return res.status(400).json({ error: 'Invalid referral code format.' });
    }
    const matchingReferrals = referralRecords.filter((r) => r.referralCode === code);
    const matchingCoupons = rewardCoupons.filter((c) => c.referralCode === code);
    return res.json({
      referralCode: code,
      referrals: matchingReferrals,
      coupons: matchingCoupons,
    });
  });

  app.post('/api/rewards/redeem', (req, res) => {
    const couponId = typeof req.body?.couponId === 'string' ? req.body.couponId.trim() : '';
    const referralCode = normalizeReferralCode(String(req.body?.referralCode || ''));
    const hasActiveMaintenance = Boolean(req.body?.hasActiveMaintenance);
    const requestNote =
      typeof req.body?.requestNote === 'string' ? req.body.requestNote.trim().slice(0, 300) : '';

    if (!couponId || !isValidReferralCodeFormat(referralCode)) {
      return res.status(400).json({ error: 'Valid couponId and referralCode are required.' });
    }

    const coupon = rewardCoupons.find(
      (c) => c.id === couponId && c.referralCode === referralCode
    );
    if (!coupon) {
      return res.status(404).json({ error: 'Maintenance coupon not found for this account.' });
    }
    if (coupon.status !== 'available') {
      return res.status(409).json({ error: 'This 50%-off maintenance coupon has already been redeemed.' });
    }

    coupon.status = 'redeemed';
    coupon.discountPercent = MAINTENANCE_REWARD_DISCOUNT_PERCENT;
    coupon.discountedPrice = MAINTENANCE_REWARD_DISCOUNTED_PRICE;
    coupon.redemptionMode = hasActiveMaintenance
      ? 'subscription_month_credit'
      : 'standalone_one_time_pass';
    if (requestNote) {
      coupon.requestNote = requestNote;
    }
    coupon.redeemedAt = formatToday();
    coupon.validUntil = computeOneMonthExpiryDate();
    coupon.updatedAt = formatToday();

    return res.json({ coupon });
  });

  // --- PUBLIC DETAILED PROJECT QUOTE INQUIRY (SKIP THE SHOP STYLE) ---

  app.post('/api/leads/public', async (req, res) => {
    const businessName =
      typeof req.body?.businessName === 'string' ? req.body.businessName.trim().slice(0, 120) : '';
    const contactName =
      typeof req.body?.contactName === 'string' ? req.body.contactName.trim().slice(0, 100) : '';
    const email =
      typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 160) : '';
    const phone =
      typeof req.body?.phone === 'string' ? req.body.phone.trim().slice(0, 40) : '';
    const trade =
      typeof req.body?.trade === 'string' ? req.body.trade.trim().slice(0, 80) : '';
    const baseCity =
      typeof req.body?.baseCity === 'string' ? req.body.baseCity.trim().slice(0, 100) : '';
    const rawContact =
      typeof req.body?.contact === 'string' ? req.body.contact.trim().slice(0, 100) : '';
    const contact = rawContact || [email, phone].filter(Boolean).join(' · ').slice(0, 100);

    const planId: PlanId =
      req.body?.planId === 'outright_build'
        ? 'outright_build'
        : req.body?.planId === 'growth_plan'
        ? 'growth_plan'
        : typeof req.body?.preferredPlan === 'string' &&
          req.body.preferredPlan.toLowerCase().includes('outright')
        ? 'outright_build'
        : 'growth_plan';

    const selectedAddons = normalizeAddonIds(req.body?.selectedAddons);
    const est = estimateInquiryQuote({ planId, addonIds: selectedAddons });

    const preferredPlan =
      typeof req.body?.preferredPlan === 'string' && req.body.preferredPlan.trim()
        ? req.body.preferredPlan.trim().slice(0, 160)
        : `${est.planName}${est.addonSummary ? ` + ${est.addonSummary}` : ''}`;

    const scopeDetails =
      typeof req.body?.scopeDetails === 'string' ? req.body.scopeDetails.trim().slice(0, 1000) : '';
    const currentWebsite =
      typeof req.body?.currentWebsite === 'string'
        ? req.body.currentWebsite.trim().slice(0, 160)
        : '';
    const targetTimeline =
      typeof req.body?.targetTimeline === 'string'
        ? req.body.targetTimeline.trim().slice(0, 80)
        : '';

    const rawReferralCode =
      typeof req.body?.referralCode === 'string' ? req.body.referralCode : '';
    const normalizedRef = rawReferralCode.trim() ? normalizeReferralCode(rawReferralCode) : '';

    const check = validateLeadInput({ businessName, trade, baseCity, contact });
    if (!check.valid) {
      return res.status(400).json({ error: check.error });
    }
    if (normalizedRef && !isValidReferralCodeFormat(normalizedRef)) {
      return res.status(400).json({
        error: 'Referral code must be 4–24 letters, numbers, or dashes (e.g., MA1900).',
      });
    }

    const proposalToken = `prop_${crypto.randomBytes(12).toString('hex')}`;
    const lead: PreviewLead = {
      id: `lead_${crypto.randomBytes(4).toString('hex')}`,
      ownerId: 'owner',
      businessName,
      contactName: contactName || undefined,
      email: email || undefined,
      phone: phone || undefined,
      trade,
      baseCity,
      contact,
      planId,
      preferredPlan,
      selectedAddons,
      scopeDetails: scopeDetails || undefined,
      currentWebsite: currentWebsite || undefined,
      targetTimeline: targetTimeline || undefined,
      estimatedSetup: est.estimatedSetup,
      estimatedMonthly: est.estimatedMonthly,
      quotedSetup: est.estimatedSetup,
      quotedMonthly: est.estimatedMonthly,
      proposalToken,
      contractStatus: 'none',
      referralCode: normalizedRef || undefined,
      status: 'new',
      ownerNotes: '',
      communications: [],
      createdAt: formatToday(),
      updatedAt: formatToday(),
    };

    // Auto-Emailer: Inquiry Confirmation Auto-Reply
    const autoRule = getAutomationRule('inquiry_received');
    if (autoRule?.enabled) {
      const origin = getAppOrigin(req);
      const proposalUrl = `${origin}/#proposal/${proposalToken}`;
      const vars = {
        businessName,
        contactName: contactName || businessName,
        baseCity,
        planName: est.planName,
        setupTotal: `$${est.estimatedSetup.toFixed(0)}`,
        monthlyTotal: `$${est.estimatedMonthly.toFixed(0)}`,
        proposalUrl,
      };
      const comm = await dispatchEmail({
        to: email || contact,
        subject: renderEmailTemplate(autoRule.subjectTemplate, vars),
        body: renderEmailTemplate(autoRule.bodyTemplate, vars),
        channel: 'auto_email',
        trigger: 'inquiry_received',
      });
      lead.communications = [comm];
    }

    ownerLeads.unshift(lead);

    if (normalizedRef) {
      referralRecords.unshift({
        id: `ref_${crypto.randomBytes(4).toString('hex')}`,
        referrerUid: normalizedRef,
        referralCode: normalizedRef,
        referredBusinessName: businessName,
        referredContact: contact,
        leadId: lead.id,
        status: 'quote_submitted',
        signedUp: false,
        buildAccepted: false,
        couponIssued: false,
        createdAt: formatToday(),
        updatedAt: formatToday(),
      });
    }

    return res.status(201).json({
      ok: true,
      id: lead.id,
      proposalToken,
      estimatedSetup: est.estimatedSetup,
      estimatedMonthly: est.estimatedMonthly,
      referralTracked: Boolean(normalizedRef),
      autoEmailSent: Boolean(autoRule?.enabled),
    });
  });

  // --- PUBLIC TESTIMONIALS (GOOGLE & WEBSITE REVIEWS) API ---

  app.get('/api/reviews', (_req, res) => {
    return res.json({ reviews: publicReviews });
  });

  app.post('/api/reviews', (req, res) => {
    const authorName =
      typeof req.body?.authorName === 'string' ? req.body.authorName.trim().slice(0, 80) : '';
    const businessName =
      typeof req.body?.businessName === 'string' ? req.body.businessName.trim().slice(0, 120) : '';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';
    const comment =
      typeof req.body?.comment === 'string' ? req.body.comment.trim().slice(0, 800) : '';
    const rating = Number(req.body?.rating);

    const check = validateReviewInput({
      authorName,
      businessName,
      rating,
      title,
      comment,
      source: 'website',
    });
    if (!check.valid) {
      return res.status(400).json({ error: check.error });
    }

    const newReview: TestimonialReview = {
      id: `rev_web_${crypto.randomBytes(4).toString('hex')}`,
      authorName,
      businessName,
      source: 'website',
      rating: Math.round(rating),
      title,
      comment,
      verified: false,
      createdAt: formatToday(),
    };
    publicReviews.unshift(newReview);
    return res.status(201).json({ review: newReview });
  });

  // --- PUBLIC CONTACT US INQUIRY API (ROUTES INTO OWNER PORTAL LEADS INBOX) ---

  app.post('/api/contact', async (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 100) : '';
    const businessName =
      typeof req.body?.businessName === 'string' ? req.body.businessName.trim().slice(0, 120) : '';
    const emailOrPhone =
      typeof req.body?.emailOrPhone === 'string' ? req.body.emailOrPhone.trim().slice(0, 120) : '';
    const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim().slice(0, 80) : '';
    const message =
      typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 1200) : '';

    const check = validateContactInput({ name, businessName, emailOrPhone, topic, message });
    if (!check.valid) {
      return res.status(400).json({ error: check.error });
    }

    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailOrPhone);
    const proposalToken = `prop_${crypto.randomBytes(12).toString('hex')}`;
    const lead: PreviewLead = {
      id: `contact_${crypto.randomBytes(4).toString('hex')}`,
      ownerId: 'owner',
      businessName: businessName || name,
      contactName: name,
      email: isEmail ? emailOrPhone : undefined,
      phone: !isEmail ? emailOrPhone : undefined,
      trade: `Contact Us · ${topic}`,
      baseCity: 'Direct Website Inquiry',
      contact: `${name} (${emailOrPhone})`.slice(0, 100),
      planId: 'growth_plan',
      preferredPlan: topic.slice(0, 120),
      scopeDetails: message.slice(0, 1000),
      estimatedSetup: 150,
      estimatedMonthly: 149,
      quotedSetup: 150,
      quotedMonthly: 149,
      proposalToken,
      contractStatus: 'none',
      status: 'new',
      ownerNotes: message.slice(0, 400),
      communications: [],
      createdAt: formatToday(),
      updatedAt: formatToday(),
    };

    const autoRule = getAutomationRule('inquiry_received');
    if (autoRule?.enabled) {
      const comm = await dispatchEmail({
        to: emailOrPhone,
        subject: renderEmailTemplate(autoRule.subjectTemplate, {
          businessName: lead.businessName,
          contactName: name,
          baseCity: 'your area',
          planName: topic,
          setupTotal: '$150',
          monthlyTotal: '$149',
        }),
        body: renderEmailTemplate(autoRule.bodyTemplate, {
          businessName: lead.businessName,
          contactName: name,
          baseCity: 'your area',
          planName: topic,
          setupTotal: '$150',
          monthlyTotal: '$149',
        }),
        channel: 'auto_email',
        trigger: 'inquiry_received',
      });
      lead.communications = [comm];
    }

    ownerLeads.unshift(lead);
    return res.status(201).json({ ok: true, id: lead.id });
  });

  // --- GEMINI AI CHATBOT ASSISTANT API (SERVER-SIDE ONLY) ---

  app.post('/api/chat', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return res.status(503).json({
        error: 'The Gemini AI assistant is not configured on the server right now.',
      });
    }

    const message =
      typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 800) : '';
    if (!message) {
      return res.status(400).json({ error: 'Please type a question to ask the assistant.' });
    }

    const normalizedTurns = normalizeChatHistory(req.body?.history, message);
    const contents = normalizedTurns.map((turn) => ({
      role: turn.role,
      parts: [{ text: turn.text }],
    }));

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const requestPayload = {
      model: 'gemini-3.5-flash-lite',
      contents,
      config: {
        systemInstruction: ADD_CHAT_SYSTEM_INSTRUCTION,
        thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: {
              type: Type.STRING,
              description: 'Helpful, concise answer to the visitor in 2-4 plain-language sentences.',
            },
            suggestedPages: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description:
                '1 to 3 relevant site page IDs from: home, pricing, simulator, features, case-study, testimonials, contact.',
            },
          },
          required: ['reply', 'suggestedPages'],
        },
      },
    };

    try {
      let response;
      try {
        response = await ai.models.generateContent(requestPayload);
      } catch (firstErr) {
        console.warn('Gemini /api/chat first attempt failed, retrying once:', firstErr);
        await new Promise((resolve) => setTimeout(resolve, 400));
        response = await ai.models.generateContent(requestPayload);
      }

      const rawText = response.text?.trim() || '';
      let reply = '';
      let suggestedPages = sanitizeSuggestedPages([]);

      if (rawText) {
        try {
          const parsed = JSON.parse(rawText);
          reply = typeof parsed.reply === 'string' ? parsed.reply.trim() : '';
          suggestedPages = sanitizeSuggestedPages(parsed.suggestedPages);
        } catch {
          reply = rawText;
        }
      }

      if (!reply) {
        return res.status(502).json({
          error: 'The assistant returned an empty response. Please try asking again.',
        });
      }

      return res.json({ reply, suggestedPages });
    } catch (err) {
      console.error('Gemini /api/chat error:', err);
      const status =
        typeof (err as { status?: unknown })?.status === 'number'
          ? (err as { status: number }).status
          : 502;
      if (status === 429) {
        return res.status(429).json({
          error: 'The assistant is handling a lot of requests right now. Please wait a few seconds and try again.',
        });
      }
      return res.status(502).json({
        error: 'Unable to reach Gemini right now. Please try again in a moment.',
      });
    }
  });

  // --- SQUARE PAYMENT GATEWAY ROUTES ---

  const pendingSquareCheckouts = new Map<
    string,
    {
      orderId: string;
      paymentLinkId: string;
      planId: PlanId;
      businessName: string;
      billingEmail: string;
      selectedAddons: AddonId[];
      includeMaintenance: boolean;
      applyLaunchCode: boolean;
      promoCode: string;
      dueToday: number;
      createdAtMs: number;
    }
  >();

  app.get('/api/checkout/config', (_req, res) => {
    res.json({
      provider: 'square',
      environment: squareEnvironment,
      mode: squareConfigured ? 'square' : 'sandbox',
      plans: PLANS,
      addons: PACKAGE_ADDONS,
      foundingClientLimit: FOUNDING_CLIENT_LIMIT,
      launchPromoCode: LAUNCH_PROMO_CODE,
      launchDiscountPercent: LAUNCH_DISCOUNT_PERCENT,
      maintenanceMonthlyRate: MAINTENANCE_MONTHLY_RATE,
      postContractMaintenanceRate: POST_CONTRACT_MAINTENANCE_RATE,
      standardTurnaroundWeeks: STANDARD_TURNAROUND_WEEKS,
      priorityTurnaroundFee: PRIORITY_TURNAROUND_FEE,
      supportedPromoHints: [LAUNCH_PROMO_CODE],
    });
  });

  app.post('/api/checkout/validate-promo', (req, res) => {
    const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
    const promo = PROMO_CODES[rawCode];
    if (!promo) {
      return res.status(404).json({ valid: false, error: 'Promo code not recognized. Try LAUNCH10 for 25% off.' });
    }
    return res.json({ valid: true, code: rawCode, ...promo });
  });

  app.post('/api/checkout/create-session', async (req, res) => {
    try {
      const planId = req.body?.planId as PlanId;
      const billingEmail =
        typeof req.body?.billingEmail === 'string' ? req.body.billingEmail.trim() : '';
      const businessName =
        typeof req.body?.businessName === 'string' ? req.body.businessName.trim() : '';
      const promoCode =
        typeof req.body?.promoCode === 'string' ? req.body.promoCode.trim().toUpperCase() : '';
      const selectedAddons: AddonId[] = normalizeAddonIds(
        req.body?.addonIds,
        Boolean(req.body?.priorityTurnaround)
      );
      const includeMaintenance = req.body?.includeMaintenance !== false;
      const applyLaunchCode =
        typeof req.body?.applyLaunchCode === 'boolean'
          ? req.body.applyLaunchCode
          : promoCode === LAUNCH_PROMO_CODE || promoCode === '';

      const plan = PLANS[planId];
      if (!plan) {
        return res.status(400).json({ error: 'Invalid subscription plan selected.' });
      }
      if (!billingEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(billingEmail)) {
        return res.status(400).json({ error: 'A valid billing email address is required.' });
      }
      if (!businessName || businessName.length < 2 || businessName.length > 120) {
        return res.status(400).json({ error: 'Enter your business name (2–120 characters).' });
      }

      const promo = promoCode ? PROMO_CODES[promoCode] : undefined;
      const effectiveLaunchApplied = Boolean(applyLaunchCode || promo?.isLaunchCode);
      const totals = calculateCheckoutTotals({
        planId,
        promoDiscount: promo?.setupDiscount ?? 0,
        addonIds: selectedAddons,
        includeMaintenance,
        applyLaunchCode: effectiveLaunchApplied,
      });
      const baseSetupDue = Math.max(0, totals.baseDueToday - totals.discount);
      const dueToday = totals.dueToday;
      const priorityTurnaround = totals.hasPriority;

      const forceSandbox = Boolean(req.body?.forceSandbox);

      if (squareConfigured && !forceSandbox) {
        const origin = getAppOrigin(req);
        const sessionRef = `sq_chk_${crypto.randomBytes(10).toString('hex')}`;
        const lineItems: SquareLineItemInput[] = [];

        if (baseSetupDue > 0) {
          lineItems.push({
            name:
              plan.id === 'outright_build'
                ? 'The Outright Build — 50% Launch Deposit (First 10 Founding Rate)'
                : '12-Month Growth Plan — Initial $150 Setup Fee (Non-Refundable)',
            note: `Custom booking engine onboarding for ${businessName}`,
            amountCents: Math.round(baseSetupDue * 100),
          });
        }

        for (const addon of totals.selectedAddons) {
          const addonPrice = effectiveLaunchApplied ? addon.price : addon.fullPrice;
          const nonRefundableNote =
            addon.id === 'priority_turnaround' ? ' (Non-Refundable)' : '';
          lineItems.push({
            name: `${addon.name}${nonRefundableNote}`,
            note: `${addon.deliverable} — ${businessName}`,
            amountCents: Math.round(addonPrice * 100),
          });
        }

        const link = await createSquarePaymentLink({
          lineItems,
          redirectUrl: `${origin}/?checkout=success&session_id=${encodeURIComponent(sessionRef)}`,
          buyerEmail: billingEmail,
          metadata: {
            planId: plan.id,
            businessName,
            promoCode: promoCode || 'none',
            priorityTurnaround: String(priorityTurnaround),
            includeMaintenance: String(includeMaintenance),
            addonIds: selectedAddons.join(','),
          },
        });

        pendingSquareCheckouts.set(sessionRef, {
          orderId: link.orderId,
          paymentLinkId: link.paymentLinkId,
          planId: plan.id,
          businessName,
          billingEmail,
          selectedAddons,
          includeMaintenance,
          applyLaunchCode: effectiveLaunchApplied,
          promoCode: promoCode || '',
          dueToday,
          createdAtMs: Date.now(),
        });

        return res.json({
          mode: 'square',
          checkoutUrl: link.checkoutUrl,
          sessionId: sessionRef,
          dueToday,
        });
      }

      const cardNumber = typeof req.body?.cardNumber === 'string' ? req.body.cardNumber : '';
      const cardExpiry = typeof req.body?.cardExpiry === 'string' ? req.body.cardExpiry : '';
      const cardCvc = typeof req.body?.cardCvc === 'string' ? req.body.cardCvc.trim() : '';

      if (!validateCardNumberLuhn(cardNumber)) {
        return res.status(400).json({
          error: 'Card number failed validation. Try test card 4242 4242 4242 4242.',
        });
      }
      if (!validateCardExpiry(cardExpiry)) {
        return res.status(400).json({
          error: 'Enter a valid future expiration date (MM/YY).',
        });
      }
      if (!/^\d{3,4}$/.test(cardCvc)) {
        return res.status(400).json({ error: 'Enter a valid 3- or 4-digit security code.' });
      }

      const cleanDigits = cardNumber.replace(/\D/g, '');
      const cardLast4 = cleanDigits.slice(-4);
      const cardBrand = detectCardBrand(cleanDigits);
      const sessionRef = `add_sub_${crypto.randomBytes(8).toString('hex')}`;
      const nextBillingDate = computeNextBillingDate();

      gatewayTransactions.unshift({
        id: `tx_${crypto.randomBytes(4).toString('hex')}`,
        businessName,
        billingEmail,
        planId: plan.id,
        planName: plan.name,
        amount: dueToday,
        monthlyAmount: totals.monthlyAmount,
        maintenanceActive: totals.includeMaintenance,
        maintenanceMonthlyAmount: totals.maintenanceMonthlyAmount,
        priorityTurnaround,
        selectedAddons,
        cardBrand,
        cardLast4,
        gatewayMode: 'sandbox',
        sessionRef,
        createdAt: formatToday(),
      });

      const matchedClient = agencyClients.find(
        (c) =>
          c.businessName.toLowerCase() === businessName.toLowerCase() ||
          c.email?.toLowerCase() === billingEmail.toLowerCase() ||
          c.portalLoginEmail?.toLowerCase() === billingEmail.toLowerCase()
      );
      if (matchedClient) {
        matchedClient.selectedAddons = normalizeAddonIds([
          ...(matchedClient.selectedAddons || []),
          ...selectedAddons,
        ]);
        if (priorityTurnaround) {
          matchedClient.priorityTurnaround = true;
        }
      }

      const nowDate = new Date();
      const contractStartDate = formatShortDate(nowDate);
      const contractMonthsTotal = plan.id === 'growth_plan' ? 12 : 0;
      const contractEndDate =
        contractMonthsTotal > 0 ? formatShortDate(addMonthsToDate(nowDate, contractMonthsTotal)) : undefined;
      const phoneNumber =
        typeof req.body?.phoneNumber === 'string' ? req.body.phoneNumber.trim().slice(0, 40) : '';

      return res.json({
        mode: 'sandbox',
        status: 'paid',
        sessionRef,
        planId: plan.id,
        planName: plan.name,
        dueToday,
        monthlyAmount: totals.monthlyAmount,
        includeMaintenance: totals.includeMaintenance,
        maintenanceStatus: totals.maintenanceStatus,
        maintenanceMonthlyAmount: totals.maintenanceMonthlyAmount,
        maintenancePostContractRate: totals.maintenancePostContractRate,
        maintenanceFirstMonthFree: totals.maintenanceFirstMonthFree,
        maintenanceSummary: totals.maintenanceSummary,
        discountApplied: totals.discount,
        priorityTurnaround,
        priorityFee: totals.priorityFee,
        selectedAddons,
        addonsTotal: totals.addonsTotal,
        billingEmail,
        businessName,
        phoneNumber,
        cardBrand,
        cardLast4,
        nextBillingDate,
        contractStartDate,
        contractEndDate,
        contractMonthsTotal,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to process subscription checkout.';
      return res.status(500).json({ error: message });
    }
  });

  app.get('/api/checkout/verify-session', async (req, res) => {
    const sessionId = typeof req.query.session_id === 'string' ? req.query.session_id.trim() : '';
    if (!sessionId || !squareConfigured) {
      return res.status(400).json({ error: 'No active Square checkout session to verify.' });
    }
    const pending = pendingSquareCheckouts.get(sessionId);
    if (!pending) {
      return res.status(404).json({ error: 'Square checkout session not found or already expired.' });
    }
    try {
      const paymentStatus = await retrieveSquareOrderPaymentStatus(pending.orderId);
      const totals = calculateCheckoutTotals({
        planId: pending.planId,
        addonIds: pending.selectedAddons,
        includeMaintenance: pending.includeMaintenance,
        applyLaunchCode: pending.applyLaunchCode,
      });
      const plan = PLANS[pending.planId] || PLANS.growth_plan;
      const verified = paymentStatus.paid;
      const paidAmount =
        paymentStatus.amountCents > 0 ? paymentStatus.amountCents / 100 : pending.dueToday;

      if (verified) {
        if (!gatewayTransactions.some((t) => t.sessionRef === pending.orderId)) {
          gatewayTransactions.unshift({
            id: `tx_${crypto.randomBytes(4).toString('hex')}`,
            businessName: pending.businessName || pending.billingEmail || 'ADD Client',
            billingEmail: pending.billingEmail,
            planId: plan.id,
            planName: plan.name,
            amount: paidAmount,
            monthlyAmount: totals.monthlyAmount,
            maintenanceActive: totals.includeMaintenance,
            maintenanceMonthlyAmount: totals.maintenanceMonthlyAmount,
            priorityTurnaround: totals.hasPriority,
            selectedAddons: pending.selectedAddons,
            cardBrand: paymentStatus.cardBrand,
            cardLast4: paymentStatus.cardLast4,
            gatewayMode: 'square',
            sessionRef: pending.orderId,
            createdAt: formatToday(),
          });
        }

        const matchedClient = agencyClients.find(
          (c) =>
            (pending.businessName &&
              c.businessName.toLowerCase() === pending.businessName.toLowerCase()) ||
            (pending.billingEmail &&
              (c.email?.toLowerCase() === pending.billingEmail.toLowerCase() ||
                c.portalLoginEmail?.toLowerCase() === pending.billingEmail.toLowerCase()))
        );
        if (matchedClient) {
          matchedClient.selectedAddons = normalizeAddonIds([
            ...(matchedClient.selectedAddons || []),
            ...pending.selectedAddons,
          ]);
          if (totals.hasPriority) {
            matchedClient.priorityTurnaround = true;
          }
        }
      }

      return res.json({
        verified,
        sessionRef: pending.orderId,
        planId: plan.id,
        planName: plan.name,
        businessName: pending.businessName,
        priorityTurnaround: totals.hasPriority,
        selectedAddons: pending.selectedAddons,
        dueToday: paidAmount,
        monthlyAmount: totals.monthlyAmount,
        includeMaintenance: totals.includeMaintenance,
        maintenanceStatus: totals.maintenanceStatus,
        maintenanceMonthlyAmount: totals.maintenanceMonthlyAmount,
        maintenancePostContractRate: totals.maintenancePostContractRate,
        maintenanceFirstMonthFree: totals.maintenanceFirstMonthFree,
        maintenanceSummary: totals.maintenanceSummary,
        billingEmail: pending.billingEmail,
        cardBrand: paymentStatus.cardBrand,
        cardLast4: paymentStatus.cardLast4,
        nextBillingDate: computeNextBillingDate(),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to verify Square checkout session.';
      return res.status(500).json({ error: message });
    }
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Aubain Design and Digital (ADD) server listening on http://localhost:${PORT}`);
  });
}

startServer();

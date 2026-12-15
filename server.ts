import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import Stripe from 'stripe';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import {
  FOUNDING_CLIENT_LIMIT,
  LAUNCH_DISCOUNT_PERCENT,
  LAUNCH_PROMO_CODE,
  MAINTENANCE_MONTHLY_RATE,
  PACKAGE_ADDONS,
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
import { addMonthsToDate, formatShortDate } from './src/lib/contract.ts';
import type {
  AddonId,
  AgencyClient,
  ClientBuildStatus,
  ClientDeliverable,
  DeliverableCategory,
  GatewayTransaction,
  LeadStatus,
  MaintenanceCoupon,
  PlanId,
  PreviewLead,
  ReferralRecord,
  TestimonialReview,
} from './src/types.ts';

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

const stripeSecretKey = process.env.STRIPE_SECRET_KEY?.trim() || '';
const stripeWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim() || '';
const stripeClient = stripeSecretKey ? new Stripe(stripeSecretKey) : null;

// Owner Portal server-side credential state (never hardcoded)
const sessionSecret = process.env.OWNER_SESSION_SECRET?.trim() || crypto.randomBytes(32);
const revokedTokens = new Set<string>();
let claimedOwnerCredential: { username: string; passwordHash: StoredPasswordHash } | null = null;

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

// In-memory agency records for the Owner Portal (seeded with Skip The Shop L.L.C. flagship build + Demo client account)
const agencyClients: AgencyClient[] = [
  {
    id: 'cli_apex_demo',
    businessName: 'Apex Auto Care (Demo)',
    trade: 'Automotive & Repair',
    city: 'Salt Lake City, UT',
    domain: 'apexautocare.site',
    planId: 'growth_plan',
    planName: 'Zero-Down Growth Plan',
    monthlyMrr: 149,
    setupPaid: 570,
    maintenanceActive: true,
    maintenanceMonthlyAmount: 50,
    priorityTurnaround: false,
    selectedAddons: ['logo_3d', 'business_cards', 'google_business_seo'],
    status: 'live',
    contact: '(801) 555-4821',
    email: 'alex@apexautocare.example',
    phoneNumber: '(801) 555-4821',
    referralCode: 'AM4821',
    ownerId: 'demo_client_01',
    notes: 'Demo client account (Alex Mercer · Code AM4821). 12-month contract active Aug 15, 2026 – Aug 15, 2027.',
    createdAt: 'Aug 15, 2026',
  },
  {
    id: 'cli_skiptheshop',
    businessName: 'Skip The Shop L.L.C.',
    trade: 'Automotive & Repair',
    city: 'Herriman, UT',
    domain: 'skiptheshop.site',
    planId: 'outright_build',
    planName: 'The Outright Build',
    monthlyMrr: 100,
    setupPaid: 1200,
    maintenanceActive: true,
    maintenanceMonthlyAmount: 100,
    priorityTurnaround: false,
    selectedAddons: ['google_business_seo', 'branded_email_domain'],
    status: 'live',
    contact: '(801) 555-1900',
    email: 'billing@skiptheshop.site',
    phoneNumber: '(801) 555-1900',
    referralCode: 'MA1900',
    ownerId: 'cli_skiptheshop_owner',
    notes: '17-digit VIN decoder, 5-mi free / 20-mi driving coverage, Month 1 free bug fixes + $100/mo maintenance active.',
    createdAt: 'Dec 1, 2026',
  },
  {
    id: 'cli_lumiere',
    businessName: 'Lumiere Aesthetics & MedSpa',
    trade: 'Salon, Barbershop & MedSpa',
    city: 'Riverton, UT',
    domain: 'lumieremedspa.co',
    planId: 'growth_plan',
    planName: 'Zero-Down Growth Plan',
    monthlyMrr: 149,
    setupPaid: 570,
    maintenanceActive: true,
    maintenanceMonthlyAmount: 50,
    priorityTurnaround: true,
    selectedAddons: ['logo_3d', 'business_cards', 'priority_turnaround'],
    status: 'live',
    contact: '(801) 555-0129',
    email: 'owner@lumieremedspa.co',
    phoneNumber: '(801) 555-0129',
    referralCode: 'CB0129',
    ownerId: 'cli_lumiere_owner',
    notes: 'Launched in 8 days with 3D Logo Kit, QR Business Cards, and Priority Turnaround. 12-mo contract (maintenance included → $50/mo after).',
    createdAt: 'Dec 9, 2026',
  },
  {
    id: 'cli_summit',
    businessName: 'Summit Advisory & Creative Studio',
    trade: 'Consulting, Legal & Agency',
    city: 'Salt Lake City, UT',
    domain: 'summitadvisory.co',
    planId: 'growth_plan',
    planName: 'Zero-Down Growth Plan',
    monthlyMrr: 149,
    setupPaid: 275,
    maintenanceActive: true,
    maintenanceMonthlyAmount: 50,
    priorityTurnaround: false,
    selectedAddons: ['social_launch_kit'],
    status: 'building',
    contact: 'hello@summitadvisory.co',
    email: 'hello@summitadvisory.co',
    phoneNumber: '(385) 555-3318',
    referralCode: 'EA3318',
    ownerId: 'cli_summit_owner',
    notes: 'Standard 2-week build + Social Launch Kit. Configuring 2-hour workshop blocks before DNS cutover.',
    createdAt: 'Dec 13, 2026',
  },
];

const ownerLeads: PreviewLead[] = [
  {
    id: 'lead_srv_01',
    ownerId: 'owner',
    businessName: 'RidgeLine Home & Exterior Services',
    trade: 'Home & Property Services',
    baseCity: 'Lakeland, FL',
    contact: '(863) 555-0188',
    preferredPlan: 'Outright Build ($1,200 · 1st Mo Free → $100/mo) + 3D Logo Kit, Business Cards',
    status: 'preview_sent',
    ownerNotes: 'Sent 60-sec walkthrough video; wants 3D logo + print-ready QR business cards for launch day.',
    createdAt: 'Dec 13, 2026',
    updatedAt: 'Dec 14, 2026',
  },
  {
    id: 'lead_srv_02',
    ownerId: 'owner',
    businessName: 'Verve Studio Photography',
    trade: 'Photography, Creative & Events',
    baseCity: 'South Jordan, UT',
    contact: '@vervestudioutah',
    preferredPlan: 'Growth Plan ($150 + $149/mo · 12-Mo → $50/mo) + Priority (< 2 Wks), Social Launch Kit',
    status: 'new',
    ownerNotes: 'Needs 1-hr & 2-hr session blocks + Priority Turnaround (< 2 weeks) & Social Launch Kit.',
    createdAt: 'Dec 14, 2026',
    updatedAt: 'Dec 14, 2026',
  },
];

const gatewayTransactions: GatewayTransaction[] = [
  {
    id: 'tx_1001',
    businessName: 'Skip The Shop L.L.C.',
    billingEmail: 'billing@skiptheshop.site',
    planId: 'outright_build',
    planName: 'The Outright Build',
    amount: 1200,
    monthlyAmount: 100,
    maintenanceActive: true,
    maintenanceMonthlyAmount: 100,
    priorityTurnaround: false,
    selectedAddons: ['google_business_seo', 'branded_email_domain'],
    cardBrand: 'Visa',
    cardLast4: '4242',
    gatewayMode: 'sandbox',
    sessionRef: 'add_sub_skiptheshop01',
    createdAt: 'Dec 1, 2026',
  },
  {
    id: 'tx_1002',
    businessName: 'Lumiere Aesthetics & MedSpa',
    billingEmail: 'owner@lumieremedspa.co',
    planId: 'growth_plan',
    planName: 'Zero-Down Growth Plan',
    amount: 570,
    monthlyAmount: 149,
    maintenanceActive: true,
    maintenanceMonthlyAmount: 50,
    priorityTurnaround: true,
    selectedAddons: ['logo_3d', 'business_cards', 'priority_turnaround'],
    cardBrand: 'Mastercard',
    cardLast4: '4444',
    gatewayMode: 'sandbox',
    sessionRef: 'add_sub_lumiere02',
    createdAt: 'Dec 9, 2026',
  },
];

// Client Referral Rewards & Free Maintenance Coupons (unlocked ONLY after signup + build acceptance)
const referralRecords: ReferralRecord[] = [
  {
    id: 'ref_seed_1',
    referrerUid: 'demo_client_01',
    referralCode: 'AM4821',
    referredBusinessName: 'Wasatch Mobile Detailing',
    referredContact: '(801) 555-0184',
    status: 'build_accepted',
    signedUp: true,
    buildAccepted: true,
    couponIssued: true,
    couponId: 'cpn_seed_1',
    createdAt: 'Dec 4, 2026',
    updatedAt: 'Dec 11, 2026',
  },
  {
    id: 'ref_seed_2',
    referrerUid: 'demo_client_01',
    referralCode: 'AM4821',
    referredBusinessName: 'Summit Window & Gutter Co.',
    referredContact: '(385) 555-0197',
    status: 'signed_up',
    signedUp: true,
    buildAccepted: false,
    couponIssued: false,
    createdAt: 'Dec 13, 2026',
    updatedAt: 'Dec 14, 2026',
  },
];

const rewardCoupons: MaintenanceCoupon[] = [
  {
    id: 'cpn_seed_1',
    ownerId: 'demo_client_01',
    code: 'FREE-MAINT-1042',
    referralCode: 'AM4821',
    referredBusinessName: 'Wasatch Mobile Detailing',
    status: 'available',
    redemptionMode: 'none',
    createdAt: 'Dec 11, 2026',
  },
];

// Owner-uploaded Client Deliverables (stored cleanly on disk in uploads/deliverables/, metadata in memory)
const DELIVERABLES_DIR = path.resolve(process.cwd(), 'uploads', 'deliverables');

function ensureSeedDeliverableFiles() {
  fs.mkdirSync(DELIVERABLES_DIR, { recursive: true });
  const seedAssets: Record<string, string> = {
    'seed_apex_business_card.svg': `<svg xmlns="http://www.w3.org/2000/svg" width="700" height="400" viewBox="0 0 700 400">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#070B14"/>
      <stop offset="100%" stop-color="#0F172A"/>
    </linearGradient>
    <linearGradient id="accent" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#2563EB"/>
      <stop offset="100%" stop-color="#38BDF8"/>
    </linearGradient>
  </defs>
  <rect width="700" height="400" rx="22" fill="url(#bg)"/>
  <rect x="0" y="0" width="700" height="10" fill="url(#accent)"/>
  <text x="48" y="88" fill="#38BDF8" font-family="system-ui,sans-serif" font-size="14" font-weight="700" letter-spacing="3">AUBAIN DESIGN &amp; DIGITAL · PRINT READY 3.5x2</text>
  <text x="48" y="156" fill="#FFFFFF" font-family="system-ui,sans-serif" font-size="40" font-weight="800">APEX AUTO CARE</text>
  <text x="48" y="194" fill="#94A3B8" font-family="system-ui,sans-serif" font-size="18">Alex Mercer · Mobile Maintenance &amp; Diagnostics</text>
  <text x="48" y="274" fill="#E2E8F0" font-family="monospace" font-size="18">(801) 555-4821</text>
  <text x="48" y="306" fill="#38BDF8" font-family="monospace" font-size="18">apexautocare.site</text>
  <text x="48" y="346" fill="#64748B" font-family="system-ui,sans-serif" font-size="14">Salt Lake City, UT · Instant Quotes &amp; Live Booking</text>
  <rect x="506" y="138" width="146" height="146" rx="14" fill="#FFFFFF"/>
  <g fill="#070B14">
    <rect x="522" y="154" width="34" height="34"/><rect x="528" y="160" width="22" height="22" fill="#FFF"/><rect x="534" y="166" width="10" height="10"/>
    <rect x="602" y="154" width="34" height="34"/><rect x="608" y="160" width="22" height="22" fill="#FFF"/><rect x="614" y="166" width="10" height="10"/>
    <rect x="522" y="234" width="34" height="34"/><rect x="528" y="240" width="22" height="22" fill="#FFF"/><rect x="534" y="246" width="10" height="10"/>
    <rect x="568" y="158" width="12" height="12"/><rect x="584" y="170" width="12" height="12"/>
    <rect x="568" y="194" width="24" height="24" fill="#2563EB"/><rect x="536" y="200" width="18" height="14"/>
    <rect x="604" y="202" width="24" height="14"/><rect x="572" y="234" width="14" height="28"/>
    <rect x="598" y="230" width="34" height="14"/><rect x="604" y="252" width="26" height="14"/>
  </g>
  <text x="579" y="310" text-anchor="middle" fill="#94A3B8" font-family="system-ui,sans-serif" font-size="13" font-weight="700">SCAN TO BOOK</text>
</svg>`,
    'seed_apex_booking_qr.svg': `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="580" viewBox="0 0 520 580">
  <rect width="520" height="580" rx="28" fill="#070B14"/>
  <rect x="20" y="20" width="480" height="540" rx="20" fill="none" stroke="#38BDF8" stroke-width="3" stroke-opacity="0.5"/>
  <text x="260" y="74" text-anchor="middle" fill="#38BDF8" font-family="system-ui,sans-serif" font-size="16" font-weight="800" letter-spacing="3">SCAN FOR INSTANT QUOTE</text>
  <text x="260" y="114" text-anchor="middle" fill="#FFFFFF" font-family="system-ui,sans-serif" font-size="30" font-weight="800">APEX AUTO CARE</text>
  <rect x="95" y="144" width="330" height="330" rx="22" fill="#FFFFFF"/>
  <g fill="#070B14">
    <rect x="125" y="174" width="76" height="76"/><rect x="139" y="188" width="48" height="48" fill="#FFF"/><rect x="153" y="202" width="20" height="20"/>
    <rect x="319" y="174" width="76" height="76"/><rect x="333" y="188" width="48" height="48" fill="#FFF"/><rect x="347" y="202" width="20" height="20"/>
    <rect x="125" y="368" width="76" height="76"/><rect x="139" y="382" width="48" height="48" fill="#FFF"/><rect x="153" y="396" width="20" height="20"/>
    <rect x="224" y="180" width="26" height="26"/><rect x="266" y="198" width="28" height="24"/>
    <rect x="228" y="276" width="64" height="64" rx="12" fill="#2563EB"/>
    <text x="260" y="317" text-anchor="middle" fill="#FFFFFF" font-family="system-ui,sans-serif" font-size="22" font-weight="800">GO</text>
    <rect x="132" y="282" width="48" height="24"/><rect x="340" y="280" width="48" height="26"/>
    <rect x="228" y="376" width="28" height="58"/><rect x="278" y="368" width="54" height="26"/>
    <rect x="316" y="412" width="68" height="28"/>
  </g>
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
  <text x="180" y="348" text-anchor="middle" fill="#94A3B8" font-family="monospace" font-size="12" letter-spacing="3">AUTO CARE</text>
  <text x="356" y="142" fill="#070B14" font-family="system-ui,sans-serif" font-size="16" font-weight="800">BRAND COLOR PALETTE</text>
  <rect x="356" y="160" width="150" height="62" rx="12" fill="#070B14"/><text x="372" y="198" fill="#FFF" font-family="monospace" font-size="14">#070B14</text>
  <rect x="524" y="160" width="150" height="62" rx="12" fill="#2563EB"/><text x="540" y="198" fill="#FFF" font-family="monospace" font-size="14">#2563EB</text>
  <rect x="356" y="236" width="150" height="62" rx="12" fill="#38BDF8"/><text x="372" y="274" fill="#070B14" font-family="monospace" font-size="14" font-weight="700">#38BDF8</text>
  <rect x="524" y="236" width="150" height="62" rx="12" fill="#E2E8F0"/><text x="540" y="274" fill="#070B14" font-family="monospace" font-size="14">#E2E8F0</text>
  <text x="356" y="338" fill="#334155" font-family="system-ui,sans-serif" font-size="14" font-weight="700">Included Exports: Vector SVG, Transparent PNG, Social Avatar</text>
  <text x="356" y="362" fill="#64748B" font-family="system-ui,sans-serif" font-size="13">Prepared exclusively for Alex Mercer · Account Code AM4821</text>
</svg>`,
  };

  for (const [filename, content] of Object.entries(seedAssets)) {
    const targetPath = path.join(DELIVERABLES_DIR, filename);
    if (!fs.existsSync(targetPath)) {
      fs.writeFileSync(targetPath, content, 'utf8');
    }
  }
}

ensureSeedDeliverableFiles();

const clientDeliverables: ClientDeliverable[] = [
  {
    id: 'deliv_seed_cards',
    clientId: 'cli_apex_demo',
    clientName: 'Apex Auto Care (Demo)',
    clientEmail: 'alex@apexautocare.example',
    referralCode: 'AM4821',
    ownerId: 'demo_client_01',
    title: 'Print-Ready Business Card Design (Front & Back + QR)',
    category: 'business_cards',
    fileName: 'apex-business-card-qr.svg',
    fileSizeBytes: 2480,
    mimeType: 'image/svg+xml',
    fileUrl: '/api/deliverables/file/seed_apex_business_card.svg',
    notes: '3.5" x 2" double-sided print layout with live booking QR code and metallic dark border.',
    uploadedBy: 'MarleyA',
    createdAt: 'Dec 2, 2026',
  },
  {
    id: 'deliv_seed_qr',
    clientId: 'cli_apex_demo',
    clientName: 'Apex Auto Care (Demo)',
    clientEmail: 'alex@apexautocare.example',
    referralCode: 'AM4821',
    ownerId: 'demo_client_01',
    title: 'Direct Booking & 5-Star Review QR Code Pack',
    category: 'qr_codes',
    fileName: 'apex-direct-booking-qr.svg',
    fileSizeBytes: 1860,
    mimeType: 'image/svg+xml',
    fileUrl: '/api/deliverables/file/seed_apex_booking_qr.svg',
    notes: 'High-contrast vector QR badge ready for truck decals, invoices, and counter signs.',
    uploadedBy: 'MarleyA',
    createdAt: 'Dec 5, 2026',
  },
  {
    id: 'deliv_seed_logo',
    clientId: 'cli_apex_demo',
    clientName: 'Apex Auto Care (Demo)',
    clientEmail: 'alex@apexautocare.example',
    referralCode: 'AM4821',
    ownerId: 'demo_client_01',
    title: '3D Logo & Brand Identity Master Sheet',
    category: 'logo_brand',
    fileName: 'apex-3d-brand-kit.svg',
    fileSizeBytes: 2940,
    mimeType: 'image/svg+xml',
    fileUrl: '/api/deliverables/file/seed_apex_brand_kit.svg',
    notes: 'Primary emblem, hex color codes (#070B14 / #2563EB / #38BDF8), and social avatar lockup.',
    uploadedBy: 'MarleyA',
    createdAt: 'Dec 8, 2026',
  },
];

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
      'We grabbed the Zero-Down Growth Plan plus Priority Turnaround, the 3D Logo Kit, and print-ready QR business cards. Everything matched on day one and our clients scan the card straight into our live booking calendar.',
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
    title: 'First month free bug fixes + peace-of-mind maintenance',
    comment:
      'We went with the Outright Build and kept the optional $100/mo maintenance plan after our free first month. Anytime we tweak a seasonal package or add a new service tier, ADD handles it fast.',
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
- What ADD builds: Custom quoting and booking websites for ANY business type (mobile automotive, salons/medspas, home services, detailing, consulting, photography, fitness, etc.), featuring tailored pricing math, flexible 1-hour and 2-hour booking blocks, and private client dashboards.
- Founding 10 Launch Sale (25% OFF with code LAUNCH10 — for our first 10 clients only):
  1. Zero-Down Growth Plan: $150 one-time setup (Regular full price $200) + $149/mo on a 12-month contract (Regular full price $199/mo) with code LAUNCH10. Full website maintenance, hosting, bug fixes, and updates are INCLUDED during the 12-month contract. After the 12-month contract ends, maintenance continues at just $50/mo until canceled anytime.
  2. The Outright Build: $1,200 total (Regular full price $1,600 — save $400 with code LAUNCH10; $600 50% deposit vs $800 full). Includes Month 1 FREE for bug fixes & adjustments, plus an optional $100/mo Website Maintenance subscription (Regular $133/mo) that can be canceled anytime.
- Client Account Portal (My Account): Shows each client's active contract & time remaining, billing & receipts, active & available Day-One Add-Ons, downloadable products uploaded directly by the ADD team (business card designs, QR codes, social media bundles, 3D logos), and Referral Rewards.
- Client Referral Rewards Program (in My Account -> Rewards): Existing clients get a personal referral code made of their First & Last Initials plus the last 4 digits of their sign-up phone number (for example, MA1900). For every new customer who submits a quote with that referral code, signs up, and has their site build accepted by ADD, the referring client earns a 1-Month Free Website Maintenance coupon. They can redeem it anytime inside My Account whether they are subscribed to maintenance or not (it works as a standalone one-time 30-day maintenance pass with no subscription required).
- Turnaround: Standard build is 2 weeks. Optional Priority Turnaround (+$150 sale / $200 full) delivers in under 2 weeks.
- Day-One Launch Add-Ons (all 25% OFF with code LAUNCH10): 3D Logo & Brand Kit ($195 sale / $260 full), Business Card Design with QR Booking Code ($75 sale / $100 full), Social Media Launch Kit ($125 sale / $167 full), Google Business Profile & Local SEO Setup ($150 sale / $200 full), Branded Domain Email Setup ($95 sale / $127 full), Flyer & Door-Hanger QR Kit ($85 sale / $113 full).
- Featured Live Production Build: Skip The Shop L.L.C. (skiptheshop.site) — mobile automotive service with 17-digit VIN decoder, 5-mile free radius + $3/mi up to 20 miles, and custom time blocks.
- Available pages you can direct users to (ONLY choose from these exact page IDs in suggestedPages):
  - "home": 3D interactive computer workstation showcase and overview.
  - "pricing": Founding 10 Clients pricing plans, maintenance subscription terms, Day-One Add-Ons, and 60-second custom preview request form.
  - "simulator": Interactive Live Quote Simulator to test custom pricing, add-ons, and 1-hr/2-hr booking blocks.
  - "features": Full platform feature breakdown (booking engine, 2-way quotes, payments, client dashboard).
  - "case-study": Featured live case study of Skip The Shop L.L.C. (skiptheshop.site).
  - "testimonials": Client testimonials with Google Reviews, Website Reviews, and a form to leave a website review.
  - "contact": Direct Contact Us page to message the ADD team about custom projects or questions.

Rules:
- Never mention or reveal any internal owner portal URL or owner credentials.
- Never invent prices or discounts outside the facts above.
- Always return valid JSON matching the schema with a helpful "reply" string and 1–3 relevant "suggestedPages" IDs.`;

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

function getAppOrigin(req: express.Request): string {
  const envOrigin = process.env.APP_URL?.trim();
  if (envOrigin && /^https?:\/\//i.test(envOrigin) && !envOrigin.includes('MY_APP_URL')) {
    return envOrigin.replace(/\/$/, '');
  }
  const host = req.get('x-forwarded-host') || req.get('host') || `localhost:${PORT}`;
  const proto = req.get('x-forwarded-proto') || req.protocol || 'http';
  return `${proto}://${host}`;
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

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Stripe Webhook endpoint MUST receive raw body before express.json()
  app.post(
    '/api/webhook/stripe',
    express.raw({ type: 'application/json' }),
    (req, res) => {
      if (!stripeClient || !stripeWebhookSecret) {
        return res.status(200).json({ received: true, mode: 'sandbox' });
      }
      const signature = req.headers['stripe-signature'];
      if (typeof signature !== 'string') {
        return res.status(400).json({ error: 'Missing Stripe signature header.' });
      }
      try {
        const event = stripeClient.webhooks.constructEvent(
          req.body,
          signature,
          stripeWebhookSecret
        );
        return res.status(200).json({ received: true, eventType: event.type });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Invalid webhook payload';
        return res.status(400).json({ error: message });
      }
    }
  );

  // Route-scoped higher body limit ONLY for authenticated owner deliverable file uploads (max 5MB file -> ~7MB base64)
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
        matchedClient?.ownerId ||
        (referralCode === 'AM4821' ? 'demo_client_01' : `owner_${referralCode.toLowerCase()}`);

      if (!clientName) {
        return res.status(400).json({ error: 'Select a client account before uploading a file.' });
      }
      if (rawTitle.length < 2) {
        return res.status(400).json({ error: 'Enter a product title (at least 2 characters).' });
      }
      if (!rawFileName || !rawBase64) {
        return res.status(400).json({ error: 'Choose a file to upload (PNG, JPG, WEBP, SVG, PDF, or ZIP).' });
      }

      const ext = path.extname(rawFileName).toLowerCase();
      if (!ALLOWED_DELIVERABLE_EXTENSIONS.has(ext)) {
        return res.status(400).json({
          error: 'Unsupported file type. Allowed formats: PNG, JPG, WEBP, SVG, PDF, or ZIP.',
        });
      }

      // Strip optional data URL prefix (e.g., data:image/png;base64,...)
      const base64Clean = rawBase64.includes(',') ? rawBase64.split(',').pop() || '' : rawBase64;
      let fileBuffer: Buffer;
      try {
        fileBuffer = Buffer.from(base64Clean, 'base64');
      } catch {
        return res.status(400).json({ error: 'Invalid file encoding.' });
      }

      if (!fileBuffer.length || fileBuffer.length > MAX_DELIVERABLE_BYTES) {
        return res.status(400).json({ error: 'File must be between 1 byte and 5 MB.' });
      }

      const safeStoredName = `deliv_${crypto.randomBytes(8).toString('hex')}${ext}`;
      const targetPath = path.join(DELIVERABLES_DIR, safeStoredName);
      fs.mkdirSync(DELIVERABLES_DIR, { recursive: true });
      fs.writeFileSync(targetPath, fileBuffer);

      const safeDisplayFileName = path.basename(rawFileName).replace(/[^a-zA-Z0-9._ -]/g, '_');
      const mimeType = MIME_BY_EXT[ext] || 'application/octet-stream';

      const newDeliverable: ClientDeliverable = {
        id: `deliv_${crypto.randomBytes(5).toString('hex')}`,
        clientId: matchedClient?.id || clientId || `cli_${crypto.randomBytes(4).toString('hex')}`,
        clientName,
        clientEmail: clientEmail || undefined,
        referralCode,
        ownerId,
        title: rawTitle,
        category,
        fileName: safeDisplayFileName,
        fileSizeBytes: fileBuffer.length,
        mimeType,
        fileUrl: `/api/deliverables/file/${safeStoredName}`,
        notes: notes || undefined,
        uploadedBy: ownerUser,
        createdAt: formatToday(),
      };

      clientDeliverables.unshift(newDeliverable);
      return res.status(201).json({ deliverable: newDeliverable });
    }
  );

  app.use(express.json({ limit: '64kb' }));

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

  // One-time first-run bootstrap route (locks automatically once claimed or env secret is set)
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
    const openLeads = ownerLeads.filter((l) => l.status === 'new' || l.status === 'preview_sent').length;

    const pendingReferrals = referralRecords.filter((r) => !r.couponIssued).length;

    return res.json({
      owner: { username: ownerUser, role: 'owner' },
      gatewayMode: stripeClient ? 'stripe' : 'sandbox',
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
      },
      clients: agencyClients,
      leads: ownerLeads,
      transactions: gatewayTransactions,
      referrals: referralRecords,
      coupons: rewardCoupons,
      deliverables: clientDeliverables,
    });
  });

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
      if (targetPath.startsWith(DELIVERABLES_DIR) && fs.existsSync(targetPath)) {
        try {
          fs.unlinkSync(targetPath);
        } catch {
          // Ignore file removal error
        }
      }
    }
    return res.json({ ok: true });
  });

  // Strictly single-tenant client deliverables query (matches ONLY this client's referralCode, email, or ownerId)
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

  // Serve uploaded deliverable file safely with path-traversal protection and sandboxed SVG headers
  app.get('/api/deliverables/file/:filename', (req, res) => {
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

    const resolvedPath = path.resolve(DELIVERABLES_DIR, safeName);
    if (!resolvedPath.startsWith(DELIVERABLES_DIR) || !fs.existsSync(resolvedPath)) {
      return res.status(404).json({ error: 'Deliverable file not found.' });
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
  });

  app.post('/api/owner/clients', requireOwnerAuth, (req, res) => {
    const businessName =
      typeof req.body?.businessName === 'string' ? req.body.businessName.trim().slice(0, 120) : '';
    const trade =
      typeof req.body?.trade === 'string' && req.body.trade.trim()
        ? req.body.trade.trim().slice(0, 80)
        : 'Other Business Type';
    const city =
      typeof req.body?.city === 'string' ? req.body.city.trim().slice(0, 100) : '';
    const domain =
      typeof req.body?.domain === 'string' ? req.body.domain.trim().slice(0, 100) : '';
    const contact =
      typeof req.body?.contact === 'string' ? req.body.contact.trim().slice(0, 100) : '';
    const notes =
      typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 400) : '';
    const planId = (req.body?.planId === 'outright_build' ? 'outright_build' : 'growth_plan') as PlanId;
    const selectedAddons = normalizeAddonIds(req.body?.selectedAddons, Boolean(req.body?.priorityTurnaround));
    const includeMaintenance = req.body?.includeMaintenance !== false;
    const totals = calculateCheckoutTotals({ planId, addonIds: selectedAddons, includeMaintenance });
    const plan = PLANS[planId];

    if (businessName.length < 2 || city.length < 2) {
      return res.status(400).json({ error: 'Business name and city are required.' });
    }

    const newClient: AgencyClient = {
      id: `cli_${crypto.randomBytes(4).toString('hex')}`,
      businessName,
      trade,
      city,
      domain: domain || `${businessName.toLowerCase().replace(/[^a-z0-9]/g, '')}.site`,
      planId,
      planName: plan.name,
      monthlyMrr: totals.monthlyAmount,
      setupPaid: totals.dueToday,
      maintenanceActive: totals.includeMaintenance,
      maintenanceMonthlyAmount: totals.maintenanceMonthlyAmount,
      priorityTurnaround: totals.hasPriority,
      selectedAddons,
      status: 'onboarding',
      contact,
      notes,
      createdAt: formatToday(),
    };
    agencyClients.unshift(newClient);
    return res.status(201).json({ client: newClient });
  });

  app.patch('/api/owner/clients/:id', requireOwnerAuth, (req, res) => {
    const client = agencyClients.find((c) => c.id === req.params.id);
    if (!client) return res.status(404).json({ error: 'Client not found.' });

    const validStatuses: ClientBuildStatus[] = ['onboarding', 'building', 'live', 'paused'];
    if (typeof req.body?.status === 'string' && validStatuses.includes(req.body.status as ClientBuildStatus)) {
      client.status = req.body.status as ClientBuildStatus;
    }
    if (typeof req.body?.domain === 'string' && req.body.domain.trim()) {
      client.domain = req.body.domain.trim().slice(0, 100);
    }
    if (typeof req.body?.notes === 'string') {
      client.notes = req.body.notes.trim().slice(0, 400);
    }
    return res.json({ client });
  });

  app.delete('/api/owner/clients/:id', requireOwnerAuth, (req, res) => {
    const idx = agencyClients.findIndex((c) => c.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Client not found.' });
    agencyClients.splice(idx, 1);
    return res.json({ ok: true });
  });

  app.patch('/api/owner/leads/:id', requireOwnerAuth, (req, res) => {
    const lead = ownerLeads.find((l) => l.id === req.params.id);
    if (!lead) return res.status(404).json({ error: 'Lead not found.' });

    const validStatuses: LeadStatus[] = ['new', 'preview_sent', 'converted', 'archived'];
    if (typeof req.body?.status === 'string' && validStatuses.includes(req.body.status as LeadStatus)) {
      lead.status = req.body.status as LeadStatus;
    }
    if (typeof req.body?.ownerNotes === 'string') {
      lead.ownerNotes = req.body.ownerNotes.trim().slice(0, 400);
    }
    lead.updatedAt = formatToday();
    return res.json({ lead });
  });

  app.post('/api/owner/leads/:id/convert', requireOwnerAuth, (req, res) => {
    const lead = ownerLeads.find((l) => l.id === req.params.id);
    if (!lead) return res.status(404).json({ error: 'Lead not found.' });

    const planText = lead.preferredPlan.toLowerCase();
    const isOutright = planText.includes('outright');
    const inferredAddons: AddonId[] = [];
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

    const newClient: AgencyClient = {
      id: `cli_${crypto.randomBytes(4).toString('hex')}`,
      businessName: lead.businessName,
      trade: lead.trade,
      city: lead.baseCity,
      domain: `${lead.businessName.toLowerCase().replace(/[^a-z0-9]/g, '')}.site`,
      planId,
      planName: plan.name,
      monthlyMrr: totals.monthlyAmount,
      setupPaid: totals.dueToday,
      maintenanceActive: totals.includeMaintenance,
      maintenanceMonthlyAmount: totals.maintenanceMonthlyAmount,
      priorityTurnaround: totals.hasPriority,
      selectedAddons,
      status: 'onboarding',
      contact: lead.contact,
      notes: lead.ownerNotes || 'Converted from 60-second custom preview request.',
      referredByCode: lead.referralCode || undefined,
      buildAccepted: false,
      createdAt: formatToday(),
    };
    agencyClients.unshift(newClient);

    // If this lead used a client referral code, advance referral to 'signed_up' (coupon still waits for build acceptance)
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
          referrerUid: lead.referralCode === 'AM4821' ? 'demo_client_01' : lead.referralCode,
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

    return res.status(201).json({ client: newClient, lead });
  });

  // Owner marks a referred customer as Signed Up (step 1 before build acceptance)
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

  // Owner accepts the referred customer's site build -> unlocks 1 Free Month Maintenance Coupon for the referrer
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
      const couponCode = `FREE-MAINT-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const newCoupon: MaintenanceCoupon = {
        id: couponId,
        ownerId: refRecord.referrerUid,
        code: couponCode,
        referralCode: refRecord.referralCode,
        referredBusinessName: refRecord.referredBusinessName,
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

  // Client-scoped Rewards & Maintenance Coupons API (strictly scoped by client's personal referralCode)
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
      return res.status(409).json({ error: 'This maintenance coupon has already been redeemed.' });
    }

    coupon.status = 'redeemed';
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

  // Public inbound preview request intake (visible inside Owner Portal)
  app.post('/api/leads/public', (req, res) => {
    const businessName =
      typeof req.body?.businessName === 'string' ? req.body.businessName.trim().slice(0, 120) : '';
    const trade =
      typeof req.body?.trade === 'string' ? req.body.trade.trim().slice(0, 80) : '';
    const baseCity =
      typeof req.body?.baseCity === 'string' ? req.body.baseCity.trim().slice(0, 100) : '';
    const contact =
      typeof req.body?.contact === 'string' ? req.body.contact.trim().slice(0, 100) : '';
    const preferredPlan =
      typeof req.body?.preferredPlan === 'string'
        ? req.body.preferredPlan.trim().slice(0, 120)
        : 'Zero-Down Growth Plan ($150 Setup + $149/mo · 12-Month Contract)';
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

    const lead: PreviewLead = {
      id: `lead_${crypto.randomBytes(4).toString('hex')}`,
      ownerId: 'owner',
      businessName,
      trade,
      baseCity,
      contact,
      preferredPlan,
      referralCode: normalizedRef || undefined,
      status: 'new',
      ownerNotes: '',
      createdAt: formatToday(),
      updatedAt: formatToday(),
    };
    ownerLeads.unshift(lead);

    if (normalizedRef) {
      referralRecords.unshift({
        id: `ref_${crypto.randomBytes(4).toString('hex')}`,
        referrerUid: normalizedRef === 'AM4821' ? 'demo_client_01' : normalizedRef,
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

    return res.status(201).json({ ok: true, id: lead.id, referralTracked: Boolean(normalizedRef) });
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

  app.post('/api/contact', (req, res) => {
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

    const lead: PreviewLead = {
      id: `contact_${crypto.randomBytes(4).toString('hex')}`,
      ownerId: 'owner',
      businessName: businessName || name,
      trade: `Contact Us · ${topic}`,
      baseCity: 'Direct Website Inquiry',
      contact: `${name} (${emailOrPhone})`.slice(0, 100),
      preferredPlan: topic.slice(0, 120),
      status: 'new',
      ownerNotes: message.slice(0, 400),
      createdAt: formatToday(),
      updatedAt: formatToday(),
    };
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

  // --- SUBSCRIPTION PAYMENT GATEWAY ROUTES ---

  app.get('/api/checkout/config', (_req, res) => {
    res.json({
      mode: stripeClient ? 'stripe' : 'sandbox',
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

      if (stripeClient) {
        const origin = getAppOrigin(req);
        const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [];

        if (baseSetupDue > 0) {
          lineItems.push({
            price_data: {
              currency: 'usd',
              product_data: {
                name:
                  plan.id === 'outright_build'
                    ? 'The Outright Build — 50% Launch Deposit (First 10 Founding Rate)'
                    : 'Zero-Down Growth Plan — One-Time Setup (First 10 Founding Rate)',
                description: `Custom booking engine onboarding for ${businessName}`,
              },
              unit_amount: Math.round(baseSetupDue * 100),
            },
            quantity: 1,
          });
        }

        for (const addon of totals.selectedAddons) {
          lineItems.push({
            price_data: {
              currency: 'usd',
              product_data: {
                name: `${addon.name} (Day-One Add-On)`,
                description: `${addon.deliverable} — ${businessName}`,
              },
              unit_amount: Math.round(addon.price * 100),
            },
            quantity: 1,
          });
        }

        const hasRecurring = totals.monthlyAmount > 0;
        if (hasRecurring) {
          lineItems.push({
            price_data: {
              currency: 'usd',
              product_data: {
                name:
                  plan.id === 'outright_build'
                    ? 'Website Maintenance Subscription (Month 1 FREE)'
                    : `${plan.name} — Monthly Plan (12-Mo Contract · Maintenance Included)`,
                description: totals.maintenanceSummary,
              },
              unit_amount: Math.round(totals.monthlyAmount * 100),
              recurring: { interval: 'month' },
            },
            quantity: 1,
          });
        }

        const session = await stripeClient.checkout.sessions.create({
          mode: hasRecurring ? 'subscription' : 'payment',
          customer_email: billingEmail,
          line_items: lineItems,
          ...(hasRecurring && plan.id === 'outright_build'
            ? { subscription_data: { trial_period_days: 30 } }
            : {}),
          metadata: {
            planId: plan.id,
            businessName,
            promoCode: promoCode || 'none',
            priorityTurnaround: String(priorityTurnaround),
            includeMaintenance: String(includeMaintenance),
            addonIds: selectedAddons.join(','),
          },
          success_url: `${origin}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${origin}/?checkout=canceled`,
        });

        return res.json({
          mode: 'stripe',
          checkoutUrl: session.url,
          sessionId: session.id,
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

      // Record subscription payment in Owner Portal revenue ledger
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
    if (!sessionId || !stripeClient) {
      return res.status(400).json({ error: 'No active Stripe session to verify.' });
    }
    try {
      const session = await stripeClient.checkout.sessions.retrieve(sessionId);
      const planId = (session.metadata?.planId as PlanId) || 'growth_plan';
      const rawAddonIds = session.metadata?.addonIds
        ? session.metadata.addonIds.split(',').filter(Boolean)
        : [];
      const selectedAddons = normalizeAddonIds(
        rawAddonIds,
        session.metadata?.priorityTurnaround === 'true'
      );
      const includeMaintenance = session.metadata?.includeMaintenance !== 'false';
      const totals = calculateCheckoutTotals({
        planId,
        addonIds: selectedAddons,
        includeMaintenance,
      });
      const plan = PLANS[planId] || PLANS.growth_plan;
      return res.json({
        verified: session.payment_status === 'paid' || session.status === 'complete',
        sessionRef: session.id,
        planId: plan.id,
        planName: plan.name,
        priorityTurnaround: totals.hasPriority,
        selectedAddons,
        dueToday: (session.amount_total ?? totals.dueToday * 100) / 100,
        monthlyAmount: totals.monthlyAmount,
        includeMaintenance: totals.includeMaintenance,
        maintenanceStatus: totals.maintenanceStatus,
        maintenanceMonthlyAmount: totals.maintenanceMonthlyAmount,
        maintenancePostContractRate: totals.maintenancePostContractRate,
        maintenanceFirstMonthFree: totals.maintenanceFirstMonthFree,
        maintenanceSummary: totals.maintenanceSummary,
        billingEmail: session.customer_details?.email || session.customer_email || '',
        cardBrand: 'Stripe',
        cardLast4: '4242',
        nextBillingDate: computeNextBillingDate(),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to verify Stripe session.';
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

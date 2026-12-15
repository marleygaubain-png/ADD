import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import Stripe from 'stripe';
import { createServer as createViteServer } from 'vite';
import {
  FOUNDING_CLIENT_LIMIT,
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
  hashPasswordScrypt,
  signOwnerToken,
  verifyOwnerToken,
  verifyPasswordScrypt,
  verifyPlaintextConstantTime,
  type StoredPasswordHash,
} from './src/lib/ownerAuth.ts';
import type {
  AddonId,
  AgencyClient,
  ClientBuildStatus,
  GatewayTransaction,
  LeadStatus,
  PlanId,
  PreviewLead,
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

const PROMO_CODES: Record<string, { label: string; setupDiscount: number }> = {
  LAUNCH50: { label: '$50 Off Setup Fee', setupDiscount: 50 },
  TRADEPRO: { label: '$25 Off Setup Fee', setupDiscount: 25 },
};

// In-memory agency records for the Owner Portal (seeded with Skip The Shop L.L.C. flagship build + diverse business types)
const agencyClients: AgencyClient[] = [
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
    contact: 'Northern Utah Flagship Client',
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
      },
      clients: agencyClients,
      leads: ownerLeads,
      transactions: gatewayTransactions,
    });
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
      createdAt: formatToday(),
    };
    agencyClients.unshift(newClient);
    return res.status(201).json({ client: newClient, lead });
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
        : 'Zero-Down Growth Plan ($150 Setup + $149/mo)';

    const check = validateLeadInput({ businessName, trade, baseCity, contact });
    if (!check.valid) {
      return res.status(400).json({ error: check.error });
    }

    const lead: PreviewLead = {
      id: `lead_${crypto.randomBytes(4).toString('hex')}`,
      ownerId: 'owner',
      businessName,
      trade,
      baseCity,
      contact,
      preferredPlan,
      status: 'new',
      ownerNotes: '',
      createdAt: formatToday(),
      updatedAt: formatToday(),
    };
    ownerLeads.unshift(lead);
    return res.status(201).json({ ok: true, id: lead.id });
  });

  // --- SUBSCRIPTION PAYMENT GATEWAY ROUTES ---

  app.get('/api/checkout/config', (_req, res) => {
    res.json({
      mode: stripeClient ? 'stripe' : 'sandbox',
      plans: PLANS,
      addons: PACKAGE_ADDONS,
      foundingClientLimit: FOUNDING_CLIENT_LIMIT,
      maintenanceMonthlyRate: MAINTENANCE_MONTHLY_RATE,
      postContractMaintenanceRate: POST_CONTRACT_MAINTENANCE_RATE,
      standardTurnaroundWeeks: STANDARD_TURNAROUND_WEEKS,
      priorityTurnaroundFee: PRIORITY_TURNAROUND_FEE,
      supportedPromoHints: ['LAUNCH50', 'TRADEPRO'],
    });
  });

  app.post('/api/checkout/validate-promo', (req, res) => {
    const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
    const promo = PROMO_CODES[rawCode];
    if (!promo) {
      return res.status(404).json({ valid: false, error: 'Promo code not recognized.' });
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
      const totals = calculateCheckoutTotals({
        planId,
        promoDiscount: promo?.setupDiscount ?? 0,
        addonIds: selectedAddons,
        includeMaintenance,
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
        cardBrand,
        cardLast4,
        nextBillingDate,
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

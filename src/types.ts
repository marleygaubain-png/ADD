export type TradeKey = string;
export type SimulatorIndustry = 'automotive' | 'wellness' | 'home_services' | 'consulting';
export type TimeBlockDuration = 60 | 120;
export type PlanId = 'outright_build' | 'growth_plan';
export type MaintenanceStatus = 'included' | 'active' | 'canceled';
export type AddonId =
  | 'priority_turnaround'
  | 'logo_3d'
  | 'business_cards'
  | 'social_launch_kit'
  | 'google_business_seo'
  | 'branded_email_domain'
  | 'flyer_qr_kit';
export type BookingStatus =
  | 'pending_quote'
  | 'quote_sent'
  | 'confirmed'
  | 'in_progress'
  | 'completed'
  | 'declined';
export type LeadStatus =
  | 'new'
  | 'preview_sent'
  | 'quote_sent'
  | 'proposal_accepted'
  | 'contract_sent'
  | 'contract_signed'
  | 'converted'
  | 'archived';
export type SubscriptionStatus = 'active' | 'canceled' | 'past_due';
export type GatewayMode = 'square' | 'sandbox';
export type AppView = 'marketing' | 'dashboard' | 'owner' | 'proposal';
export type MarketingPage =
  | 'home'
  | 'pricing'
  | 'simulator'
  | 'features'
  | 'case-study'
  | 'testimonials'
  | 'contact';
export type DashboardTab = 'overview' | 'billing' | 'addons' | 'deliverables' | 'messages' | 'rewards';
export type OwnerPortalTab =
  | 'overview'
  | 'clients'
  | 'leads'
  | 'messages'
  | 'deliverables'
  | 'referrals'
  | 'revenue';
export type DeliverableCategory =
  | 'business_cards'
  | 'qr_codes'
  | 'social_media'
  | 'logo_brand'
  | 'flyers_print'
  | 'seo_domain'
  | 'other';
export type SiteMediaCategory = 'hero' | 'logo' | 'gallery' | 'team' | 'promo';
export type ClientBuildStatus = 'onboarding' | 'building' | 'live' | 'paused';
export type BuildPipelineStage =
  | 'awaiting_acceptance'
  | 'queued'
  | 'build_started'
  | 'finalizing_qa'
  | 'completed'
  | 'published';
export type ReferralStage = 'quote_submitted' | 'signed_up' | 'build_accepted';
export type MaintenanceCouponStatus = 'available' | 'redeemed';
export type MaintenanceRedemptionMode =
  | 'none'
  | 'subscription_month_credit'
  | 'standalone_one_time_pass';

export type EmailAutomationTrigger =
  | 'inquiry_received'
  | 'quote_sent'
  | 'contract_esign'
  | 'build_kickoff';

export interface EmailAutomationRule {
  id: EmailAutomationTrigger;
  name: string;
  description: string;
  enabled: boolean;
  subjectTemplate: string;
  bodyTemplate: string;
  updatedAt: string;
}

export interface LeadCommunication {
  id: string;
  channel: 'auto_email' | 'owner_email' | 'client_action' | 'system';
  trigger?: EmailAutomationTrigger;
  to: string;
  subject: string;
  body: string;
  deliveryStatus: 'delivered_api' | 'logged_ready' | 'recorded';
  createdAt: string;
}

export interface DigitalContract {
  id: string;
  token: string;
  leadId?: string;
  clientId?: string;
  businessName: string;
  clientName: string;
  clientEmail: string;
  clientPhone?: string;
  planId: PlanId;
  planName: string;
  setupFee: number;
  monthlyAmount: number;
  maintenanceMonthlyRate: number;
  contractMonths: number;
  selectedAddons: AddonId[];
  scopeSummary: string;
  termsText: string;
  startDate: string;
  endDate: string;
  status: 'sent' | 'signed';
  signerName?: string;
  signatureDataUrl?: string;
  signedAt?: string;
  contractHash?: string;
  autopayAuthorized?: boolean;
  nonRefundableDepositAccepted?: boolean;
  earlyCancellationFullPayoffAccepted?: boolean;
  domainApiBillingAuthorized?: boolean;
  domainAllowanceAnnual?: number;
  cardBrand?: string;
  cardLast4?: string;
  portalLoginEmail?: string;
  createdAt: string;
}

export interface DirectMessage {
  id: string;
  clientId: string;
  clientName: string;
  referralCode: string;
  senderRole: 'owner' | 'client' | 'system';
  senderName: string;
  body: string;
  category?: 'general' | 'quote' | 'build_approval' | 'content_upload' | 'contract';
  createdAt: string;
}

export interface ClientSiteService {
  id: string;
  name: string;
  price: number;
  durationLabel: string;
  description: string;
}

export interface ClientSiteMedia {
  id: string;
  clientId: string;
  title: string;
  category: SiteMediaCategory;
  fileName: string;
  fileSizeBytes: number;
  mimeType: string;
  fileUrl: string;
  caption?: string;
  uploadedBy: string;
  createdAt: string;
}

export interface ClientSiteContent {
  clientId: string;
  heroHeadline: string;
  heroSubheadline: string;
  brandTagline: string;
  accentColor: string;
  publicPhone: string;
  publicEmail: string;
  serviceArea: string;
  businessHours: string;
  promoBanner: string;
  aboutCopy: string;
  services: ClientSiteService[];
  media: ClientSiteMedia[];
  updatedAt: string;
}

export interface AgencyClient {
  id: string;
  businessName: string;
  trade: string;
  city: string;
  domain: string;
  planId: PlanId;
  planName: string;
  monthlyMrr: number;
  setupPaid: number;
  maintenanceActive?: boolean;
  maintenanceMonthlyAmount?: number;
  priorityTurnaround?: boolean;
  selectedAddons?: AddonId[];
  status: ClientBuildStatus;
  contact: string;
  contactName?: string;
  email?: string;
  phoneNumber?: string;
  referralCode?: string;
  ownerId?: string;
  notes: string;
  referredByCode?: string;
  customerAccepted?: boolean;
  buildAccepted?: boolean;
  buildStage?: BuildPipelineStage;
  queuePosition?: number;
  buildStatusNote?: string;
  buildStatusUpdatedAt?: string;
  autopayEnabled?: boolean;
  cardBrand?: string;
  cardLast4?: string;
  domainApiBillingAuthorized?: boolean;
  domainAllowanceAnnual?: number;
  portalLoginEmail?: string;
  portalAccessUnlocked?: boolean;
  hasPortalPassword?: boolean;
  websiteUrl?: string;
  externalPortalUrl?: string;
  isBuiltWebsite?: boolean;
  showInShowcase?: boolean;
  showcaseSummary?: string;
  showcaseHighlights?: string[];
  monthsPaid?: number;
  contractCancelledEarly?: boolean;
  earlyPayoffAmount?: number;
  isFlagship?: boolean;
  contractId?: string;
  contractStatus?: 'none' | 'sent' | 'signed';
  createdAt: string;
}

export interface PublicShowcaseSite {
  id: string;
  businessName: string;
  trade: string;
  city: string;
  domain: string;
  websiteUrl: string;
  showcaseSummary: string;
  showcaseHighlights: string[];
  isFlagship?: boolean;
  createdAt: string;
}

export interface ClientDeliverable {
  id: string;
  clientId: string;
  clientName: string;
  clientEmail?: string;
  referralCode: string;
  ownerId: string;
  title: string;
  category: DeliverableCategory;
  fileName: string;
  fileSizeBytes: number;
  mimeType: string;
  fileUrl: string;
  notes?: string;
  uploadedBy: string;
  createdAt: string;
}

export interface GatewayTransaction {
  id: string;
  businessName: string;
  billingEmail: string;
  planId: PlanId;
  planName: string;
  amount: number;
  monthlyAmount: number;
  maintenanceActive?: boolean;
  maintenanceMonthlyAmount?: number;
  priorityTurnaround?: boolean;
  selectedAddons?: AddonId[];
  cardBrand: string;
  cardLast4: string;
  gatewayMode: GatewayMode;
  sessionRef: string;
  createdAt: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  businessName?: string;
  phoneNumber?: string;
  referralCode?: string;
  role: 'client' | 'admin';
  photoURL?: string;
  isDemo?: boolean;
}

export interface BookingEngineConfig {
  ownerId: string;
  businessName: string;
  trade: TradeKey;
  baseCity: string;
  freeMiles: number;
  ratePerMile: number;
  maxMiles: number;
  basicName: string;
  basicPrice: number;
  fullName: string;
  fullPrice: number;
  updatedAt?: string;
}

export interface JobBooking {
  id: string;
  ownerId: string;
  customerName: string;
  customerPhone: string;
  vehicleOrJob: string;
  packageName: string;
  basePrice: number;
  specAddOn: number;
  miles: number;
  travelFee: number;
  totalAmount: number;
  timeSlot: string;
  scheduledDate: string;
  status: BookingStatus;
  quoteAdjustmentNote?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PreviewLead {
  id: string;
  ownerId: string;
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
  estimatedSetup?: number;
  estimatedMonthly?: number;
  quotedSetup?: number;
  quotedMonthly?: number;
  quoteNotes?: string;
  proposalToken?: string;
  proposalSentAt?: string;
  proposalAcceptedAt?: string;
  contractId?: string;
  contractStatus?: 'none' | 'sent' | 'signed';
  referralCode?: string;
  status: LeadStatus;
  ownerNotes?: string;
  communications?: LeadCommunication[];
  createdAt?: string;
  updatedAt?: string;
}

export interface SubscriptionRecord {
  ownerId: string;
  planId: PlanId;
  planName: string;
  status: SubscriptionStatus;
  setupFee: number;
  monthlyAmount: number;
  maintenanceStatus?: MaintenanceStatus;
  maintenanceMonthlyAmount?: number;
  maintenancePostContractRate?: number;
  maintenanceFirstMonthFree?: boolean;
  billingEmail: string;
  cardBrand: string;
  cardLast4: string;
  gatewayMode: GatewayMode;
  sessionRef: string;
  nextBillingDate: string;
  contractStartDate?: string;
  contractEndDate?: string;
  contractMonthsTotal?: number;
  monthsPaid?: number;
  autopayEnabled?: boolean;
  nonRefundableDepositAccepted?: boolean;
  domainApiBillingAuthorized?: boolean;
  domainAllowanceAnnual?: number;
  earlyPayoffPaid?: number;
  earlyCanceledAt?: string;
  selectedAddons?: AddonId[];
  createdAt?: string;
  updatedAt?: string;
}

export interface InvoiceRecord {
  id: string;
  ownerId: string;
  planId: PlanId;
  planName: string;
  amount: number;
  description: string;
  status: 'paid' | 'refunded';
  cardLast4: string;
  gatewayMode: GatewayMode;
  createdAt: string;
}

export interface ReferralRecord {
  id: string;
  referrerUid: string;
  referralCode: string;
  referredBusinessName: string;
  referredContact?: string;
  leadId?: string;
  clientId?: string;
  status: ReferralStage;
  signedUp: boolean;
  buildAccepted: boolean;
  couponIssued: boolean;
  couponId?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface MaintenanceCoupon {
  id: string;
  ownerId: string;
  code: string;
  referralCode: string;
  referredBusinessName: string;
  discountPercent?: number;
  discountedPrice?: number;
  status: MaintenanceCouponStatus;
  redemptionMode: MaintenanceRedemptionMode;
  requestNote?: string;
  validUntil?: string;
  redeemedAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export type ReviewSource = 'google' | 'website';

export interface TestimonialReview {
  id: string;
  authorName: string;
  businessName: string;
  source: ReviewSource;
  rating: number;
  title: string;
  comment: string;
  verified: boolean;
  createdAt: string;
}

export interface ClientPortalBuildStatus {
  stage: BuildPipelineStage;
  stepIndex: number;
  label: string;
  shortLabel: string;
  detail: string;
  isAccepted: boolean;
  queuePosition?: number;
}

export interface EarlyCancellationPayoffSummary {
  isTwelveMonthContract: boolean;
  isComplete: boolean;
  totalMonths: number;
  monthsPaid: number;
  remainingMonths: number;
  monthlyRate: number;
  totalContractValue: number;
  amountPaidTowardContract: number;
  remainingBalance: number;
  requiresFullPayoff: boolean;
  canCancelMaintenanceAnytime: boolean;
  summaryText: string;
}

export interface ClientPortalSnapshot {
  user: UserProfile;
  client: AgencyClient;
  subscription: SubscriptionRecord;
  invoices: InvoiceRecord[];
  contracts: DigitalContract[];
  deliverables: ClientDeliverable[];
  messages: DirectMessage[];
  referrals: ReferralRecord[];
  coupons: MaintenanceCoupon[];
  buildStatus: ClientPortalBuildStatus;
  earlyPayoff: EarlyCancellationPayoffSummary;
}


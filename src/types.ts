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
export type LeadStatus = 'new' | 'preview_sent' | 'converted' | 'archived';
export type SubscriptionStatus = 'active' | 'canceled' | 'past_due';
export type GatewayMode = 'stripe' | 'sandbox';
export type AppView = 'marketing' | 'dashboard' | 'owner';
export type MarketingPage =
  | 'home'
  | 'pricing'
  | 'simulator'
  | 'features'
  | 'case-study'
  | 'testimonials'
  | 'contact';
export type DashboardTab = 'overview' | 'billing' | 'addons' | 'deliverables' | 'rewards';
export type OwnerPortalTab = 'overview' | 'clients' | 'deliverables' | 'leads' | 'referrals' | 'revenue';
export type DeliverableCategory =
  | 'business_cards'
  | 'qr_codes'
  | 'social_media'
  | 'logo_brand'
  | 'flyers_print'
  | 'seo_domain'
  | 'other';
export type ClientBuildStatus = 'onboarding' | 'building' | 'live' | 'paused';
export type ReferralStage = 'quote_submitted' | 'signed_up' | 'build_accepted';
export type MaintenanceCouponStatus = 'available' | 'redeemed';
export type MaintenanceRedemptionMode =
  | 'none'
  | 'subscription_month_credit'
  | 'standalone_one_time_pass';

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
  email?: string;
  phoneNumber?: string;
  referralCode?: string;
  ownerId?: string;
  notes: string;
  referredByCode?: string;
  buildAccepted?: boolean;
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
  trade: string;
  baseCity: string;
  contact: string;
  preferredPlan: string;
  referralCode?: string;
  status: LeadStatus;
  ownerNotes?: string;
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


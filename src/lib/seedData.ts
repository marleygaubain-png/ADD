import type {
  BookingEngineConfig,
  InvoiceRecord,
  JobBooking,
  MaintenanceCoupon,
  ReferralRecord,
  SubscriptionRecord,
  UserProfile,
} from '../types';

export const DEMO_USER: UserProfile = {
  uid: 'demo_client_01',
  email: 'alex@apexautocare.example',
  displayName: 'Alex Mercer',
  businessName: 'Apex Auto Care (Demo)',
  referralCode: 'ADD-APEX-01',
  role: 'client',
  isDemo: true,
};

export function createDefaultEngineConfig(
  ownerId: string,
  businessName = 'Apex Auto Care (Demo)'
): BookingEngineConfig {
  return {
    ownerId,
    businessName,
    trade: 'Automotive & Repair',
    baseCity: 'Salt Lake City, UT',
    freeMiles: 5,
    ratePerMile: 3,
    maxMiles: 25,
    basicName: 'Standard Synthetic Service',
    basicPrice: 79,
    fullName: 'Full Maintenance Package',
    fullPrice: 115,
    updatedAt: 'Dec 15, 2026',
  };
}

export function createSeedBookings(ownerId: string): JobBooking[] {
  return [
    {
      id: 'job_101',
      ownerId,
      customerName: 'Tyler Jensen',
      customerPhone: '(801) 555-0148',
      vehicleOrJob: '2020 Ford F-150 5.0L V8 (8 Qt Full Synthetic)',
      packageName: 'Full Maintenance Package',
      basePrice: 115,
      specAddOn: 28,
      miles: 11,
      travelFee: 18,
      totalAmount: 161,
      timeSlot: '9:00 AM – 10:00 AM',
      scheduledDate: '2026-12-16',
      status: 'confirmed',
      quoteAdjustmentNote: 'Decoded 5.0L V8 (+3 qts & OEM heavy-duty filter).',
      createdAt: 'Dec 15, 2026',
      updatedAt: 'Dec 15, 2026',
    },
    {
      id: 'job_102',
      ownerId,
      customerName: 'Hannah Brooks',
      customerPhone: '(801) 555-0192',
      vehicleOrJob: '2022 Honda Civic 2.0L Sedan',
      packageName: 'Standard Synthetic Service',
      basePrice: 79,
      specAddOn: 0,
      miles: 4,
      travelFee: 0,
      totalAmount: 79,
      timeSlot: '10:00 AM – 12:00 PM',
      scheduledDate: '2026-12-16',
      status: 'in_progress',
      createdAt: 'Dec 15, 2026',
      updatedAt: 'Dec 15, 2026',
    },
    {
      id: 'job_103',
      ownerId,
      customerName: 'Marcus Alvarez',
      customerPhone: '(385) 555-0174',
      vehicleOrJob: '2019 Toyota Tacoma TRD Off-Road (Skid Plate)',
      packageName: 'Full Maintenance Package',
      basePrice: 115,
      specAddOn: 20,
      miles: 14,
      travelFee: 27,
      totalAmount: 162,
      timeSlot: '2:00 PM – 4:00 PM',
      scheduledDate: '2026-12-16',
      status: 'quote_sent',
      quoteAdjustmentNote: 'Added $20 aluminum skid-plate removal fee — awaiting 1-tap approval.',
      createdAt: 'Dec 15, 2026',
      updatedAt: 'Dec 15, 2026',
    },
    {
      id: 'job_104',
      ownerId,
      customerName: 'Devon Carter',
      customerPhone: '(801) 555-0163',
      vehicleOrJob: '2021 Subaru Outback 2.5L',
      packageName: 'Full Maintenance Package',
      basePrice: 115,
      specAddOn: 0,
      miles: 7,
      travelFee: 6,
      totalAmount: 121,
      timeSlot: '8:00 AM – 10:00 AM',
      scheduledDate: '2026-12-14',
      status: 'completed',
      createdAt: 'Dec 13, 2026',
      updatedAt: 'Dec 14, 2026',
    },
  ];
}

export function createSeedSubscription(
  ownerId: string,
  email = 'alex@apexautocare.example'
): SubscriptionRecord {
  return {
    ownerId,
    planId: 'growth_plan',
    planName: 'Zero-Down Growth Plan',
    status: 'active',
    setupFee: 150,
    monthlyAmount: 149,
    maintenanceStatus: 'included',
    maintenanceMonthlyAmount: 50,
    maintenancePostContractRate: 50,
    maintenanceFirstMonthFree: false,
    billingEmail: email,
    cardBrand: 'Visa',
    cardLast4: '4242',
    gatewayMode: 'sandbox',
    sessionRef: 'add_sub_seed_growth01',
    nextBillingDate: 'Jan 15, 2027',
    createdAt: 'Dec 15, 2026',
    updatedAt: 'Dec 15, 2026',
  };
}

export function createSeedInvoices(ownerId: string): InvoiceRecord[] {
  return [
    {
      id: 'inv_301',
      ownerId,
      planId: 'growth_plan',
      planName: 'Zero-Down Growth Plan',
      amount: 150,
      description: 'Founding 10 Client Rate — One-Time Booking Engine Setup',
      status: 'paid',
      cardLast4: '4242',
      gatewayMode: 'sandbox',
      createdAt: 'Dec 15, 2026',
    },
    {
      id: 'inv_302',
      ownerId,
      planId: 'growth_plan',
      planName: 'Zero-Down Growth Plan',
      amount: 149,
      description: 'Monthly 12-Month Contract (Maintenance Included → $50/mo After)',
      status: 'paid',
      cardLast4: '4242',
      gatewayMode: 'sandbox',
      createdAt: 'Dec 15, 2026',
    },
  ];
}

export function createSeedReferrals(
  referrerUid: string,
  referralCode = 'ADD-APEX-01'
): ReferralRecord[] {
  return [
    {
      id: 'ref_seed_1',
      referrerUid,
      referralCode,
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
      referrerUid,
      referralCode,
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
}

export function createSeedCoupons(
  ownerId: string,
  referralCode = 'ADD-APEX-01'
): MaintenanceCoupon[] {
  return [
    {
      id: 'cpn_seed_1',
      ownerId,
      code: 'FREE-MAINT-1042',
      referralCode,
      referredBusinessName: 'Wasatch Mobile Detailing',
      status: 'available',
      redemptionMode: 'none',
      createdAt: 'Dec 11, 2026',
    },
  ];
}

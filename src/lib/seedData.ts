import type {
  BookingEngineConfig,
  ClientDeliverable,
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
  phoneNumber: '(801) 555-4821',
  referralCode: 'AM4821',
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
    contractStartDate: 'Aug 15, 2026',
    contractEndDate: 'Aug 15, 2027',
    contractMonthsTotal: 12,
    selectedAddons: ['logo_3d', 'business_cards', 'google_business_seo'],
    createdAt: 'Aug 15, 2026',
    updatedAt: 'Dec 15, 2026',
  };
}

export function createSeedInvoices(ownerId: string): InvoiceRecord[] {
  return [
    {
      id: 'inv_303',
      ownerId,
      planId: 'growth_plan',
      planName: 'Zero-Down Growth Plan',
      amount: 149,
      description: 'Month 4 of 12 Contract Billing (Maintenance Included → $50/mo After)',
      status: 'paid',
      cardLast4: '4242',
      gatewayMode: 'sandbox',
      createdAt: 'Nov 15, 2026',
    },
    {
      id: 'inv_302',
      ownerId,
      planId: 'growth_plan',
      planName: 'Zero-Down Growth Plan',
      amount: 149,
      description: 'Month 5 of 12 Contract Billing (Maintenance Included → $50/mo After)',
      status: 'paid',
      cardLast4: '4242',
      gatewayMode: 'sandbox',
      createdAt: 'Dec 15, 2026',
    },
    {
      id: 'inv_301',
      ownerId,
      planId: 'growth_plan',
      planName: 'Zero-Down Growth Plan',
      amount: 570,
      description:
        'LAUNCH10 Founding Setup ($150) + 3D Logo Kit ($195) + Business Cards ($75) + Local SEO ($150)',
      status: 'paid',
      cardLast4: '4242',
      gatewayMode: 'sandbox',
      createdAt: 'Aug 15, 2026',
    },
  ];
}

export function createSeedReferrals(
  referrerUid: string,
  referralCode = 'AM4821'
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
  referralCode = 'AM4821'
): MaintenanceCoupon[] {
  return [
    {
      id: 'cpn_seed_1',
      ownerId,
      code: 'MAINT50-1042',
      referralCode,
      referredBusinessName: 'Wasatch Mobile Detailing',
      discountPercent: 50,
      discountedPrice: 25,
      status: 'available',
      redemptionMode: 'none',
      createdAt: 'Dec 11, 2026',
    },
  ];
}

export function createSeedDeliverables(
  ownerId: string,
  referralCode = 'AM4821',
  clientEmail = 'alex@apexautocare.example'
): ClientDeliverable[] {
  return [
    {
      id: 'deliv_seed_cards',
      clientId: 'cli_apex_demo',
      clientName: 'Apex Auto Care (Demo)',
      clientEmail,
      referralCode,
      ownerId,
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
      clientEmail,
      referralCode,
      ownerId,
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
      clientEmail,
      referralCode,
      ownerId,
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
}

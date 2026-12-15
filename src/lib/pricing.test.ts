import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DAY_ONE_STARTER_ADDONS,
  FOUNDING_CLIENT_LIMIT,
  FULL_MAINTENANCE_MONTHLY_RATE,
  LAUNCH_DISCOUNT_PERCENT,
  LAUNCH_PROMO_CODE,
  MAINTENANCE_MONTHLY_RATE,
  PACKAGE_ADDONS,
  POST_CONTRACT_MAINTENANCE_RATE,
  PRIORITY_TURNAROUND_FEE,
  calculateCheckoutTotals,
  calculateTravelFee,
  calculateQuoteBreakdown,
  computeFullPriceFromSale,
  formatAddonSummary,
  getTimeSlotsForBlockDuration,
  normalizeAddonIds,
  validateCardNumberLuhn,
  detectCardBrand,
  validateCardExpiry,
  validateLeadInput,
  computeDashboardMetrics,
} from './pricing';
import type { JobBooking, SubscriptionRecord } from '../types';

test('calculateTravelFee applies free mileage cutoff and per-mile surcharge', () => {
  assert.equal(calculateTravelFee(0, 5, 3), 0);
  assert.equal(calculateTravelFee(1, 5, 3), 0);
  assert.equal(calculateTravelFee(5, 5, 3), 0);
  assert.equal(calculateTravelFee(6, 5, 3), 3);
  assert.equal(calculateTravelFee(12, 5, 3), 21);
  assert.equal(calculateTravelFee(25, 5, 3), 60);
  assert.equal(calculateTravelFee(10, 8, 2.5), 5);
});

test('calculateQuoteBreakdown sums package, AI spec add-on, and travel fee accurately', () => {
  const quote = calculateQuoteBreakdown({
    basePrice: 225,
    specAddOn: 45,
    miles: 12,
    freeMiles: 5,
    ratePerMile: 3,
  });
  assert.equal(quote.billableMiles, 7);
  assert.equal(quote.travelFee, 21);
  assert.equal(quote.total, 291);
});

test('calculateCheckoutTotals supports Founding 10 rates, optional $100/mo maintenance (1st mo free upfront, included in 12-mo contract then $50/mo), and add-ons', () => {
  assert.equal(FOUNDING_CLIENT_LIMIT, 10);
  assert.equal(MAINTENANCE_MONTHLY_RATE, 100);
  assert.equal(POST_CONTRACT_MAINTENANCE_RATE, 50);
  assert.equal(PRIORITY_TURNAROUND_FEE, 150);

  // Growth Plan (12-month contract): maintenance included -> $50/mo after contract
  const standardGrowth = calculateCheckoutTotals({
    planId: 'growth_plan',
    priorityTurnaround: false,
    includeMaintenance: true,
  });
  assert.equal(standardGrowth.dueToday, 150);
  assert.equal(standardGrowth.monthlyAmount, 149);
  assert.equal(standardGrowth.maintenanceStatus, 'included');
  assert.equal(standardGrowth.maintenancePostContractRate, 50);
  assert.equal(standardGrowth.maintenanceFirstMonthFree, false);

  const growthNoPostMaintenance = calculateCheckoutTotals({
    planId: 'growth_plan',
    includeMaintenance: false,
  });
  assert.equal(growthNoPostMaintenance.dueToday, 150);
  assert.equal(growthNoPostMaintenance.monthlyAmount, 149);
  assert.equal(growthNoPostMaintenance.maintenanceStatus, 'canceled');
  assert.equal(growthNoPostMaintenance.maintenanceMonthlyAmount, 0);

  // Upfront Outright Build: Month 1 FREE for bug fixes -> optional $100/mo maintenance (cancel anytime)
  const outrightWithMaintenance = calculateCheckoutTotals({
    planId: 'outright_build',
    priorityTurnaround: true,
    includeMaintenance: true,
  });
  assert.equal(outrightWithMaintenance.dueToday, 750);
  assert.equal(outrightWithMaintenance.monthlyAmount, 100);
  assert.equal(outrightWithMaintenance.maintenanceStatus, 'active');
  assert.equal(outrightWithMaintenance.maintenanceFirstMonthFree, true);
  assert.equal(outrightWithMaintenance.maintenanceMonthlyAmount, 100);

  const outrightWithoutMaintenance = calculateCheckoutTotals({
    planId: 'outright_build',
    includeMaintenance: false,
  });
  assert.equal(outrightWithoutMaintenance.dueToday, 600);
  assert.equal(outrightWithoutMaintenance.monthlyAmount, 0);
  assert.equal(outrightWithoutMaintenance.maintenanceStatus, 'canceled');
  assert.equal(outrightWithoutMaintenance.maintenanceFirstMonthFree, true);
  assert.equal(outrightWithoutMaintenance.maintenanceMonthlyAmount, 0);

  // Add-ons + promo stacking
  const priorityGrowthPromo = calculateCheckoutTotals({
    planId: 'growth_plan',
    promoDiscount: 50,
    addonIds: ['logo_3d', 'business_cards', 'priority_turnaround'],
  });
  assert.equal(priorityGrowthPromo.discount, 50);
  assert.equal(priorityGrowthPromo.addonsTotal, 420);
  assert.equal(priorityGrowthPromo.dueToday, 520);
});

test('LAUNCH10 promo code represents 25% OFF full regular prices and toggling applyLaunchCode switches between sale and full pricing', () => {
  assert.equal(LAUNCH_PROMO_CODE, 'LAUNCH10');
  assert.equal(LAUNCH_DISCOUNT_PERCENT, 25);
  assert.equal(FULL_MAINTENANCE_MONTHLY_RATE, 133);

  // Regular full prices derived from 25% off sale prices
  assert.equal(computeFullPriceFromSale(1200), 1600);
  assert.equal(computeFullPriceFromSale(600), 800);
  assert.equal(computeFullPriceFromSale(150), 200);
  assert.equal(computeFullPriceFromSale(149), 199);
  assert.equal(computeFullPriceFromSale(100), 133);
  assert.equal(computeFullPriceFromSale(195), 260);
  assert.equal(computeFullPriceFromSale(75), 100);

  // Growth plan with LAUNCH10 applied (default) vs removed (full price)
  const growthSale = calculateCheckoutTotals({
    planId: 'growth_plan',
    addonIds: ['logo_3d'],
    applyLaunchCode: true,
  });
  assert.equal(growthSale.launchApplied, true);
  assert.equal(growthSale.baseDueToday, 150);
  assert.equal(growthSale.fullBaseDueToday, 200);
  assert.equal(growthSale.addonsTotal, 195);
  assert.equal(growthSale.fullAddonsTotal, 260);
  assert.equal(growthSale.dueToday, 345);
  assert.equal(growthSale.fullDueToday, 460);
  assert.equal(growthSale.launchSavingsDueToday, 115);
  assert.equal(growthSale.monthlyAmount, 149);
  assert.equal(growthSale.fullMonthlyAmount, 199);
  assert.equal(growthSale.launchMonthlySavings, 50);

  const growthFull = calculateCheckoutTotals({
    planId: 'growth_plan',
    addonIds: ['logo_3d'],
    applyLaunchCode: false,
  });
  assert.equal(growthFull.launchApplied, false);
  assert.equal(growthFull.baseDueToday, 200);
  assert.equal(growthFull.addonsTotal, 260);
  assert.equal(growthFull.dueToday, 460);
  assert.equal(growthFull.launchSavingsDueToday, 0);
  assert.equal(growthFull.monthlyAmount, 199);
  assert.equal(growthFull.launchMonthlySavings, 0);

  // Outright build with maintenance: LAUNCH10 vs full price
  const outrightSale = calculateCheckoutTotals({
    planId: 'outright_build',
    includeMaintenance: true,
    applyLaunchCode: true,
  });
  assert.equal(outrightSale.dueToday, 600);
  assert.equal(outrightSale.fullDueToday, 800);
  assert.equal(outrightSale.launchSavingsDueToday, 200);
  assert.equal(outrightSale.monthlyAmount, 100);
  assert.equal(outrightSale.fullMonthlyAmount, 133);

  const outrightFull = calculateCheckoutTotals({
    planId: 'outright_build',
    includeMaintenance: true,
    applyLaunchCode: false,
  });
  assert.equal(outrightFull.dueToday, 800);
  assert.equal(outrightFull.monthlyAmount, 133);
  assert.equal(outrightFull.maintenanceMonthlyAmount, 133);
  assert.equal(outrightFull.launchSavingsDueToday, 0);
});

test('normalizeAddonIds deduplicates, rejects unknown IDs, and formats compact summaries', () => {
  const normalized = normalizeAddonIds(['logo_3d', 'unknown_item', 'logo_3d', 'business_cards'], true);
  assert.deepEqual(normalized, ['logo_3d', 'business_cards', 'priority_turnaround']);

  const summary = formatAddonSummary(DAY_ONE_STARTER_ADDONS, 60);
  assert.ok(summary.length > 0 && summary.length <= 60);
  assert.ok(PACKAGE_ADDONS.length >= 7);
});

test('getTimeSlotsForBlockDuration returns structured 1-hour and 2-hour blocks without hardcoded 7am-7pm', () => {
  const oneHour = getTimeSlotsForBlockDuration(60);
  const twoHour = getTimeSlotsForBlockDuration(120);
  assert.ok(oneHour.length >= 4);
  assert.ok(twoHour.length >= 4);
  assert.ok(oneHour.every((s) => !s.time.includes('7:00')));
  assert.ok(twoHour.every((s) => !s.time.includes('7:00')));
  assert.ok(oneHour.some((s) => s.time.includes('9:00 AM – 10:00 AM')));
  assert.ok(twoHour.some((s) => s.time.includes('10:00 AM – 12:00 PM')));
});

test('validateCardNumberLuhn and detectCardBrand validate standard Stripe test cards', () => {
  assert.equal(validateCardNumberLuhn('4242 4242 4242 4242'), true);
  assert.equal(detectCardBrand('4242 4242 4242 4242'), 'Visa');
  assert.equal(validateCardNumberLuhn('5555 5555 5555 4444'), true);
  assert.equal(detectCardBrand('5555 5555 5555 4444'), 'Mastercard');
  assert.equal(validateCardNumberLuhn('4242 4242 4242 4241'), false);
  assert.equal(validateCardNumberLuhn('1234'), false);
});

test('validateCardExpiry rejects malformed and expired dates while accepting future dates', () => {
  assert.equal(validateCardExpiry('12/29'), true);
  assert.equal(validateCardExpiry('13/29'), false);
  assert.equal(validateCardExpiry('01/20'), false);
  assert.equal(validateCardExpiry('invalid'), false);
});

test('validateLeadInput rejects empty fields and accepts any valid business type inquiry', () => {
  assert.equal(
    validateLeadInput({ businessName: '', trade: 'Salon, Barbershop & MedSpa', baseCity: 'Lehi, UT', contact: '555-0100' }).valid,
    false
  );
  assert.equal(
    validateLeadInput({ businessName: 'Lumiere MedSpa', trade: 'Salon, Barbershop & MedSpa', baseCity: 'Salt Lake City, UT', contact: '@lumieremedspa' }).valid,
    true
  );
});

test('computeDashboardMetrics aggregates client-only revenue, locked slots, completed jobs, and plan cost without agency leads', () => {
  const bookings: JobBooking[] = [
    {
      id: 'b1',
      ownerId: 'u1',
      customerName: 'Jake M.',
      customerPhone: '801-555-0101',
      vehicleOrJob: '2020 Ford F-150 5.0L V8',
      packageName: 'Full Maintenance Service',
      basePrice: 115,
      specAddOn: 28,
      miles: 10,
      travelFee: 15,
      totalAmount: 158,
      timeSlot: '9:00 AM – 10:00 AM',
      scheduledDate: '2026-12-15',
      status: 'confirmed',
    },
    {
      id: 'b2',
      ownerId: 'u1',
      customerName: 'Sarah K.',
      customerPhone: '801-555-0102',
      vehicleOrJob: '2022 Honda Civic',
      packageName: 'Basic Synthetic Oil Service',
      basePrice: 79,
      specAddOn: 0,
      miles: 4,
      travelFee: 0,
      totalAmount: 79,
      timeSlot: '10:00 AM – 12:00 PM',
      scheduledDate: '2026-12-15',
      status: 'completed',
    },
    {
      id: 'b3',
      ownerId: 'u1',
      customerName: 'Chris D.',
      customerPhone: '801-555-0103',
      vehicleOrJob: '2018 Subaru Outback',
      packageName: 'Basic Synthetic Oil Service',
      basePrice: 79,
      specAddOn: 0,
      miles: 5,
      travelFee: 0,
      totalAmount: 79,
      timeSlot: '2:00 PM – 3:00 PM',
      scheduledDate: '2026-12-15',
      status: 'declined',
    },
  ];
  const sub: SubscriptionRecord = {
    ownerId: 'u1',
    planId: 'growth_plan',
    planName: 'Zero-Down Growth Plan',
    status: 'active',
    setupFee: 150,
    monthlyAmount: 149,
    maintenanceStatus: 'included',
    maintenanceMonthlyAmount: 50,
    maintenancePostContractRate: 50,
    maintenanceFirstMonthFree: false,
    billingEmail: 'client@test.com',
    cardBrand: 'Visa',
    cardLast4: '4242',
    gatewayMode: 'sandbox',
    sessionRef: 'add_sub_123',
    nextBillingDate: 'Jan 14, 2027',
  };

  const metrics = computeDashboardMetrics(bookings, sub);
  assert.equal(metrics.bookedRevenue, 237);
  assert.equal(metrics.avgQuoteValue, 118.5);
  assert.equal(metrics.lockedSlotsCount, 1);
  assert.equal(metrics.completedJobsCount, 1);
  assert.equal(metrics.monthlyPlanCost, 149);
});

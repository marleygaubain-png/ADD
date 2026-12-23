import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOutrightContractTerms,
  buildTwelveMonthContractTerms,
  createDefaultEmailAutomationRules,
  estimateInquiryQuote,
  renderEmailTemplate,
  validateClientOnboardingSubmission,
  validateContractSignature,
} from './quoteAutomation.ts';

test('renderEmailTemplate substitutes tokens cleanly and omits missing keys', () => {
  const rendered = renderEmailTemplate(
    'Hi {{contactName}}, your quote for {{businessName}} is {{setupTotal}} + {{monthlyTotal}}/mo. {{missingKey}}',
    {
      contactName: 'Marley',
      businessName: 'Skip The Shop L.L.C.',
      setupTotal: '$150',
      monthlyTotal: '$149',
    }
  );
  assert.equal(
    rendered,
    'Hi Marley, your quote for Skip The Shop L.L.C. is $150 + $149/mo. '
  );
});

test('estimateInquiryQuote calculates flat $50/mo maintenance and add-on totals accurately', () => {
  const growthEst = estimateInquiryQuote({
    planId: 'growth_plan',
    addonIds: ['logo_3d', 'business_cards'],
  });
  assert.equal(growthEst.estimatedSetup, 150 + 195 + 75);
  assert.equal(growthEst.estimatedMonthly, 149);
  assert.equal(growthEst.maintenanceMonthlyRate, 50);

  const outrightEst = estimateInquiryQuote({
    planId: 'outright_build',
    addonIds: [],
  });
  assert.equal(outrightEst.estimatedSetup, 600);
  assert.equal(outrightEst.estimatedMonthly, 50);
  assert.equal(outrightEst.maintenanceMonthlyRate, 50);
});

test('buildTwelveMonthContractTerms and buildOutrightContractTerms apply non-refundable rule strictly to $150 setup fee and optional Priority Express', () => {
  const terms = buildTwelveMonthContractTerms({
    businessName: 'Canyon Mobile Detailing',
    clientName: 'Jordan Vance',
    setupFee: 225,
    monthlyAmount: 149,
    startDate: 'Dec 15, 2026',
    endDate: 'Dec 15, 2027',
    addonNames: ['Business Cards'],
    scopeSummary: 'Mobile detailing quotes + 2-hr booking blocks',
  });
  assert.match(terms, /Canyon Mobile Detailing/);
  assert.match(terms, /ONLY the initial \$150\.00 setup fee \(and Priority Express turnaround, if selected\) is NON-REFUNDABLE/);
  assert.match(terms, /REQUIRED AUTOPAY \(SQUARE\)/);
  assert.match(terms, /FULL remaining contract balance/);
  assert.match(terms, /not to exceed \$50\.00\/year/);
  assert.match(terms, /domain renewals and any required third-party API billing/i);
  assert.match(terms, /\$50\/month/);

  const outrightTerms = buildOutrightContractTerms({
    businessName: 'Summit Roofing',
    clientName: 'Sam Lee',
    setupFee: 600,
    startDate: 'Dec 15, 2026',
    addonNames: [],
  });
  assert.doesNotMatch(outrightTerms, /NON-REFUNDABLE DEPOSIT/);
  assert.match(outrightTerms, /Only the initial \$150 setup fee.*Priority Express/i);
  assert.match(outrightTerms, /not to exceed \$50\.00\/year/);

  const outrightPriorityTerms = buildOutrightContractTerms({
    businessName: 'Summit Roofing',
    clientName: 'Sam Lee',
    setupFee: 750,
    startDate: 'Dec 15, 2026',
    addonNames: ['Priority Express Turnaround Build'],
  });
  assert.match(outrightPriorityTerms, /Priority Express turnaround \(\+\$150\.00\) is NON-REFUNDABLE/);
});

test('validateContractSignature enforces signer name, consent checkbox, and PNG dataURL format', () => {
  assert.equal(
    validateContractSignature({ signerName: 'A', agreedToTerms: true }).valid,
    false
  );
  assert.equal(
    validateContractSignature({ signerName: 'Jordan Vance', agreedToTerms: false }).valid,
    false
  );
  assert.equal(
    validateContractSignature({
      signerName: 'Jordan Vance',
      agreedToTerms: true,
      signatureDataUrl: 'javascript:alert(1)',
    }).valid,
    false
  );
  assert.equal(
    validateContractSignature({
      signerName: 'Jordan Vance',
      agreedToTerms: true,
      signatureDataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==',
    }).valid,
    true
  );
});

test('validateClientOnboardingSubmission enforces contract, autopay, domain/API consent, card, and portal login password', () => {
  const validPayload = {
    signerName: 'Jordan Vance',
    agreedToTerms: true,
    agreedToAutopayAndNonRefundable: true,
    agreedToDomainAndApiBilling: true,
    cardNumber: '4242 4242 4242 4242',
    cardExpiry: '12/29',
    cardCvc: '424',
    portalLoginEmail: 'jordan@canyonpeak.example',
    portalPassword: 'SecurePassword123',
    portalPasswordConfirm: 'SecurePassword123',
  };
  assert.equal(validateClientOnboardingSubmission(validPayload).valid, true);

  assert.equal(
    validateClientOnboardingSubmission({
      ...validPayload,
      agreedToAutopayAndNonRefundable: false,
    }).valid,
    false
  );
  assert.equal(
    validateClientOnboardingSubmission({
      ...validPayload,
      agreedToDomainAndApiBilling: false,
    }).valid,
    false
  );
  assert.equal(
    validateClientOnboardingSubmission({
      ...validPayload,
      cardNumber: '4111 1111 1111 1112',
    }).valid,
    false
  );
  assert.equal(
    validateClientOnboardingSubmission({
      ...validPayload,
      portalPassword: 'short',
      portalPasswordConfirm: 'short',
    }).valid,
    false
  );
  assert.equal(
    validateClientOnboardingSubmission({
      ...validPayload,
      portalPasswordConfirm: 'MismatchPassword99',
    }).valid,
    false
  );
});

test('createDefaultEmailAutomationRules includes all four core triggers with Square autopay & updated non-refundable terms', () => {
  const rules = createDefaultEmailAutomationRules('Dec 15, 2026');
  assert.equal(rules.length, 4);
  assert.deepEqual(
    rules.map((r) => r.id),
    ['inquiry_received', 'quote_sent', 'contract_esign', 'build_kickoff']
  );
  const contractRule = rules.find((r) => r.id === 'contract_esign')!;
  assert.match(contractRule.bodyTemplate, /Only the initial \$150 setup fee \(and Priority Express turnaround, if selected\) is NON-REFUNDABLE/);
  assert.match(contractRule.bodyTemplate, /Square/);
  assert.match(contractRule.bodyTemplate, /AUTOPAY/);
  assert.match(contractRule.bodyTemplate, /\$50\/year/);
  assert.match(contractRule.bodyTemplate, /Client Portal login/i);
});

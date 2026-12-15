import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTwelveMonthContractTerms,
  createDefaultEmailAutomationRules,
  estimateInquiryQuote,
  renderEmailTemplate,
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

test('buildTwelveMonthContractTerms embeds dates, rates, and $50/mo post-contract maintenance', () => {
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
  assert.match(terms, /Dec 15, 2026 through Dec 15, 2027/);
  assert.match(terms, /\$225\.00/);
  assert.match(terms, /\$149\.00\/month/);
  assert.match(terms, /\$50\/month/);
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

test('createDefaultEmailAutomationRules includes all four core triggers enabled by default', () => {
  const rules = createDefaultEmailAutomationRules('Dec 15, 2026');
  assert.equal(rules.length, 4);
  assert.deepEqual(
    rules.map((r) => r.id),
    ['inquiry_received', 'quote_sent', 'contract_esign', 'build_kickoff']
  );
  assert.ok(rules.every((r) => r.enabled));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isTrustedStripeCheckoutUrl,
  shouldUseExternalTabForStripe,
} from './stripeHandoff';

test('isTrustedStripeCheckoutUrl accepts valid https Stripe Checkout URLs and rejects unsafe or empty URLs', () => {
  assert.equal(
    isTrustedStripeCheckoutUrl('https://checkout.stripe.com/g/pay/cs_test_12345'),
    true
  );
  assert.equal(
    isTrustedStripeCheckoutUrl('https://checkout.stripe.com/c/pay/cs_live_abcdef'),
    true
  );
  assert.equal(isTrustedStripeCheckoutUrl('http://checkout.stripe.com/c/pay/cs_test_1'), false);
  assert.equal(isTrustedStripeCheckoutUrl('https://evil.example.com/checkout.stripe.com'), false);
  assert.equal(isTrustedStripeCheckoutUrl('javascript:alert(1)'), false);
  assert.equal(isTrustedStripeCheckoutUrl(''), false);
  assert.equal(isTrustedStripeCheckoutUrl(null), false);
});

test('shouldUseExternalTabForStripe uses external tab when inside an iframe and direct redirect when top-level', () => {
  assert.equal(shouldUseExternalTabForStripe(true), true);
  assert.equal(shouldUseExternalTabForStripe(false), false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  isTrustedSquareCheckoutUrl,
  shouldUseExternalTabForSquare,
} from './squareHandoff';
import { verifySquareWebhookSignature } from './squareWebhook';

test('isTrustedSquareCheckoutUrl accepts only official Square HTTPS checkout domains', () => {
  assert.equal(isTrustedSquareCheckoutUrl('https://square.link/u/abc123XYZ'), true);
  assert.equal(isTrustedSquareCheckoutUrl('https://sandbox.square.link/u/test999'), true);
  assert.equal(
    isTrustedSquareCheckoutUrl('https://checkout.square.site/merchant/ML123/checkout/ABC'),
    true
  );
  assert.equal(
    isTrustedSquareCheckoutUrl('https://checkout.squareupsandbox.com/merchant/ML123/checkout/ABC'),
    true
  );

  // Reject non-HTTPS, spoofs, and other domains
  assert.equal(isTrustedSquareCheckoutUrl('http://square.link/u/abc123'), false);
  assert.equal(isTrustedSquareCheckoutUrl('https://evil.example.com/square.link'), false);
  assert.equal(isTrustedSquareCheckoutUrl('https://square.link.evil.com/u/abc123'), false);
  assert.equal(isTrustedSquareCheckoutUrl('https://checkout.stripe.com/c/pay/cs_123'), false);
  assert.equal(isTrustedSquareCheckoutUrl('javascript:alert(1)'), false);
  assert.equal(isTrustedSquareCheckoutUrl(''), false);
});

test('shouldUseExternalTabForSquare opens external tab inside embedded iframes to prevent blank frames', () => {
  assert.equal(shouldUseExternalTabForSquare(true), true);
  assert.equal(shouldUseExternalTabForSquare(false), false);
});

test('verifySquareWebhookSignature validates HMAC-SHA256 base64 signatures in constant time', () => {
  const signatureKey = 'sq_test_webhook_secret_key_123';
  const notificationUrl = 'https://aubaindigital.com/api/webhook/square';
  const rawBody = JSON.stringify({ type: 'payment.updated', data: { id: 'pay_123' } });
  const validSig = crypto
    .createHmac('sha256', signatureKey)
    .update(notificationUrl + rawBody, 'utf8')
    .digest('base64');

  assert.equal(
    verifySquareWebhookSignature({
      rawBody: Buffer.from(rawBody, 'utf8'),
      signatureHeader: validSig,
      signatureKey,
      notificationUrl,
    }),
    true
  );

  // Tampered body must fail
  assert.equal(
    verifySquareWebhookSignature({
      rawBody: Buffer.from(rawBody + ' ', 'utf8'),
      signatureHeader: validSig,
      signatureKey,
      notificationUrl,
    }),
    false
  );

  // Wrong key or wrong signature must fail
  assert.equal(
    verifySquareWebhookSignature({
      rawBody,
      signatureHeader: 'invalid-signature',
      signatureKey,
      notificationUrl,
    }),
    false
  );

  // Missing notification URL must fail
  assert.equal(
    verifySquareWebhookSignature({
      rawBody,
      signatureHeader: validSig,
      signatureKey,
      notificationUrl: '',
    }),
    false
  );
});

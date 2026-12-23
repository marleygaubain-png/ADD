import crypto from 'node:crypto';

/**
 * Verifies a Square webhook HMAC-SHA256 signature (`x-square-hmacsha256-signature`).
 * Per Square's specification, the signed payload is `notificationUrl + rawBodyString`,
 * hashed with HMAC-SHA256 using the webhook signature key and encoded as base64.
 */
export function verifySquareWebhookSignature(params: {
  rawBody: Buffer | string;
  signatureHeader: string;
  signatureKey: string;
  notificationUrl: string;
}): boolean {
  const { rawBody, signatureHeader, signatureKey, notificationUrl } = params;
  if (!signatureHeader || !signatureKey || !notificationUrl) {
    return false;
  }
  const bodyString = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody);
  const expectedBase64 = crypto
    .createHmac('sha256', signatureKey)
    .update(notificationUrl + bodyString, 'utf8')
    .digest('base64');

  const expectedBuf = Buffer.from(expectedBase64, 'utf8');
  const providedBuf = Buffer.from(signatureHeader.trim(), 'utf8');
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

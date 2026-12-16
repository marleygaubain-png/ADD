/**
 * Pure helpers for iframe-safe Stripe Hosted Checkout navigation.
 *
 * Stripe Hosted Checkout (`checkout.stripe.com`) enforces `X-Frame-Options: DENY`
 * and `Content-Security-Policy: frame-ancestors 'none'`. Navigating an embedded
 * preview `<iframe>` directly via `window.location.href = checkoutUrl` causes the
 * browser to block the frame and display a blank page.
 */

export function isTrustedStripeCheckoutUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'checkout.stripe.com' || host === 'pay.stripe.com';
  } catch {
    return false;
  }
}

export function shouldUseExternalTabForStripe(isEmbeddedIframe: boolean): boolean {
  return Boolean(isEmbeddedIframe);
}

export function detectEmbeddedIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    // Cross-origin access to window.top throws SecurityError when embedded in an iframe
    return true;
  }
}

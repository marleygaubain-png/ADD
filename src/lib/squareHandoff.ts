/**
 * Pure client-safe helpers for safely handing off to Square Hosted Checkout.
 *
 * Square Payment Links / Hosted Checkout (`square.link`, `checkout.square.site`)
 * restrict iframe embedding via `X-Frame-Options` / `Content-Security-Policy: frame-ancestors`.
 * When the app is rendered inside an embedded preview iframe, navigating `window.location`
 * directly to Square causes the browser to render a blank frame. Detecting embedded contexts
 * lets us open Square in a top-level browser tab while polling the server for completion.
 */

const TRUSTED_SQUARE_CHECKOUT_HOSTS = new Set([
  'square.link',
  'sandbox.square.link',
  'checkout.square.site',
  'checkout.squareupsandbox.com',
]);

export function isTrustedSquareCheckoutUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return TRUSTED_SQUARE_CHECKOUT_HOSTS.has(host);
  } catch {
    return false;
  }
}

export function shouldUseExternalTabForSquare(isEmbeddedIframe: boolean): boolean {
  return Boolean(isEmbeddedIframe);
}

export function detectEmbeddedIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    // Cross-origin frame access throws SecurityError -> definitely inside an iframe.
    return true;
  }
}

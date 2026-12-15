import type { MarketingPage } from '../types';

/**
 * Pure URL routing helpers for separating the public multi-page marketing site,
 * the standalone Owner Portal mounted at /#owner, and client proposal/e-sign pages at /#proposal/<token>.
 */

export function isOwnerPortalUrl(hash: string, search = ''): boolean {
  const normalizedHash = (hash || '')
    .trim()
    .split('?')[0]
    .toLowerCase()
    .replace(/\/+$/, '');
  if (normalizedHash === '#owner' || normalizedHash === '#/owner') {
    return true;
  }
  if (search) {
    const params = new URLSearchParams(search);
    if (params.get('portal')?.trim().toLowerCase() === 'owner') {
      return true;
    }
  }
  return false;
}

export function parseProposalTokenFromHash(hash: string): string | null {
  const cleaned = (hash || '').trim().split('?')[0].replace(/\/+$/, '');
  const match = cleaned.match(/^#\/?proposal\/([a-zA-Z0-9_-]{6,80})$/i);
  return match ? match[1] : null;
}

export function parseMarketingPageFromHash(hash: string): MarketingPage {
  const normalized = (hash || '')
    .trim()
    .split('?')[0]
    .toLowerCase()
    .replace(/^#\/?/, '')
    .replace(/\/+$/, '');
  switch (normalized) {
    case 'pricing':
    case 'plans':
    case 'addons':
    case 'mockup-form':
      return 'pricing';
    case 'simulator':
      return 'simulator';
    case 'features':
      return 'features';
    case 'case-study':
      return 'case-study';
    case 'testimonials':
    case 'reviews':
      return 'testimonials';
    case 'contact':
    case 'contact-us':
      return 'contact';
    case 'home':
    case 'top':
    case '':
    default:
      return 'home';
  }
}

export function buildCleanSiteUrl(pathname: string, search = ''): string {
  const cleanPath = pathname || '/';
  const params = new URLSearchParams(search);
  params.delete('portal');
  const remaining = params.toString();
  return remaining ? `${cleanPath}?${remaining}` : cleanPath;
}

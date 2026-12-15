import type { DeliverableCategory } from '../types';

export interface DeliverableCategoryMeta {
  id: DeliverableCategory;
  label: string;
  shortLabel: string;
  description: string;
}

export const DELIVERABLE_CATEGORIES: DeliverableCategoryMeta[] = [
  {
    id: 'business_cards',
    label: 'Business Card Designs',
    shortLabel: 'Business Cards',
    description: 'Print-ready front & back business cards with custom booking QR codes.',
  },
  {
    id: 'qr_codes',
    label: 'QR Codes & Badges',
    shortLabel: 'QR Codes',
    description: 'Direct booking links, Google review links, and vehicle/counter decals.',
  },
  {
    id: 'social_media',
    label: 'Social Media Bundles',
    shortLabel: 'Social Media',
    description: 'Launch banners, profile avatars, highlight icons, and ready-to-post graphics.',
  },
  {
    id: 'logo_brand',
    label: '3D Logo & Brand Kit',
    shortLabel: '3D Logo & Brand',
    description: 'Custom 3D logos, transparent PNGs, SVG vectors, and brand color sheets.',
  },
  {
    id: 'flyers_print',
    label: 'Flyers & Print Collateral',
    shortLabel: 'Flyers & Print',
    description: 'Service menu flyers, door hangers, counter displays, and promo handouts.',
  },
  {
    id: 'seo_domain',
    label: 'SEO & Domain Docs',
    shortLabel: 'SEO & Domain',
    description: 'Google Business Profile guides, DNS sheets, and branded email setup info.',
  },
  {
    id: 'other',
    label: 'Other Deliverables',
    shortLabel: 'Other Files',
    description: 'Custom add-on files, zip bundles, and client project downloads.',
  },
];

export const DELIVERABLE_CATEGORY_MAP: Record<DeliverableCategory, DeliverableCategoryMeta> =
  DELIVERABLE_CATEGORIES.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<DeliverableCategory, DeliverableCategoryMeta>
  );

export const ALLOWED_DELIVERABLE_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.svg',
  '.pdf',
  '.zip',
]);

export const MAX_DELIVERABLE_BYTES = 5 * 1024 * 1024; // 5 MB

export function isPreviewableImageMime(mimeType: string, fileName = ''): boolean {
  const lowerMime = (mimeType || '').toLowerCase();
  if (
    lowerMime === 'image/png' ||
    lowerMime === 'image/jpeg' ||
    lowerMime === 'image/webp' ||
    lowerMime === 'image/svg+xml'
  ) {
    return true;
  }
  const lowerName = (fileName || '').toLowerCase();
  return (
    lowerName.endsWith('.png') ||
    lowerName.endsWith('.jpg') ||
    lowerName.endsWith('.jpeg') ||
    lowerName.endsWith('.webp') ||
    lowerName.endsWith('.svg')
  );
}

export function formatFileSize(bytes: number): string {
  const safe = Math.max(0, Number.isFinite(bytes) ? bytes : 0);
  if (safe < 1024) return `${safe} B`;
  if (safe < 1024 * 1024) return `${(safe / 1024).toFixed(1)} KB`;
  return `${(safe / (1024 * 1024)).toFixed(2)} MB`;
}

export function isValidDeliverableCategory(raw: string): raw is DeliverableCategory {
  return raw in DELIVERABLE_CATEGORY_MAP;
}

export function getDeliverableCategoryLabel(category: DeliverableCategory): string {
  return DELIVERABLE_CATEGORY_MAP[category]?.label || 'Deliverable';
}

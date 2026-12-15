import type { MarketingPage } from '../types';

export type SceneModuleId = 'overview' | 'core' | 'quote_engine' | 'time_blocks' | 'launch_kit';

export type MaterialFinishId = 'obsidian_cobalt' | 'brushed_platinum' | 'midnight_carbon';

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface CameraPresetConfig {
  id: SceneModuleId;
  label: string;
  shortLabel: string;
  position: Vec3Tuple;
  target: Vec3Tuple;
  eyebrow: string;
  title: string;
  description: string;
  ctaLabel: string;
  ctaTarget: MarketingPage;
}

export interface MaterialFinishConfig {
  id: MaterialFinishId;
  label: string;
  swatchPrimary: string;
  swatchAccent: string;
  chassisHex: number;
  chassisMetalness: number;
  chassisRoughness: number;
  trimHex: number;
  trimMetalness: number;
  trimRoughness: number;
  accentHex: number;
  emissiveHex: number;
  glassHex: number;
  backgroundHex: number;
}

export const SCENE_CAMERA_PRESETS: Record<SceneModuleId, CameraPresetConfig> = {
  overview: {
    id: 'overview',
    label: 'Desk View',
    shortLabel: 'Desk',
    position: { x: 0.45, y: 2.25, z: 9.05 },
    target: { x: 0.0, y: 0.02, z: 0.0 },
    eyebrow: 'Interactive 3D Computer Workstation',
    title: 'Aubain Design and Digital Studio Rig',
    description:
      'Click and hold to orbit 360°, or click any part of the 3D computer to inspect it up close.',
    ctaLabel: 'View Plans & Pricing',
    ctaTarget: 'pricing',
  },
  core: {
    id: 'core',
    label: 'Main Monitor',
    shortLabel: 'Monitor',
    position: { x: -0.15, y: 0.96, z: 4.15 },
    target: { x: -0.15, y: 0.86, z: -0.55 },
    eyebrow: 'Live Production Website · skiptheshop.site',
    title: 'Skip The Shop L.L.C. Live Build',
    description:
      'Watch our real production build live-scrolling on the monitor, or toggle Interactive Mode to browse skiptheshop.site right on the screen.',
    ctaLabel: 'Open Case Study Page',
    ctaTarget: 'case-study',
  },
  quote_engine: {
    id: 'quote_engine',
    label: 'PC Tower',
    shortLabel: 'Tower',
    position: { x: -0.35, y: 0.58, z: 4.05 },
    target: { x: 2.68, y: 0.14, z: -0.35 },
    eyebrow: 'Custom ADD & Skip The Shop Rig',
    title: 'Tempered-Glass Workstation Tower',
    description:
      'Featuring custom Skip The Shop & ADD vinyl decals, precision cooling fans, and high-speed booking engine infrastructure.',
    ctaLabel: 'Explore Platform Features',
    ctaTarget: 'features',
  },
  time_blocks: {
    id: 'time_blocks',
    label: 'Keyboard & Mouse',
    shortLabel: 'Keys',
    position: { x: 0.35, y: 1.48, z: 3.85 },
    target: { x: 0.25, y: -1.08, z: 1.12 },
    eyebrow: 'Precision Input & Booking Control',
    title: 'Mechanical Keyboard & Studio Mouse',
    description:
      'Configure flexible 1-hour and 2-hour booking blocks, instant pricing math, and 2-way quote adjustments.',
    ctaLabel: 'Open Live Simulator',
    ctaTarget: 'simulator',
  },
  launch_kit: {
    id: 'launch_kit',
    label: 'Studio Tablet',
    shortLabel: 'Tablet',
    position: { x: -1.25, y: 0.82, z: 3.45 },
    target: { x: -2.78, y: -0.22, z: 0.28 },
    eyebrow: 'Day-One Ready Brand Suite',
    title: '3D Logo, QR Cards & Launch Add-Ons',
    description:
      'Bundle a custom 3D logo, QR business cards, local SEO, branded email, and Priority Turnaround so your business launches ready on day one.',
    ctaLabel: 'View Plans & Add-Ons',
    ctaTarget: 'pricing',
  },
};

export const SCENE_PRESET_ORDER: SceneModuleId[] = [
  'overview',
  'core',
  'quote_engine',
  'time_blocks',
  'launch_kit',
];

export const MATERIAL_FINISHES: Record<MaterialFinishId, MaterialFinishConfig> = {
  obsidian_cobalt: {
    id: 'obsidian_cobalt',
    label: 'Obsidian Cobalt',
    swatchPrimary: '#0F172A',
    swatchAccent: '#2563EB',
    chassisHex: 0x1a2438,
    chassisMetalness: 0.82,
    chassisRoughness: 0.28,
    trimHex: 0x3b82f6,
    trimMetalness: 0.9,
    trimRoughness: 0.18,
    accentHex: 0x38bdf8,
    emissiveHex: 0x1d4ed8,
    glassHex: 0x2563eb,
    backgroundHex: 0x070b14,
  },
  brushed_platinum: {
    id: 'brushed_platinum',
    label: 'Brushed Platinum',
    swatchPrimary: '#CBD5E1',
    swatchAccent: '#38BDF8',
    chassisHex: 0xbac7d8,
    chassisMetalness: 0.88,
    chassisRoughness: 0.24,
    trimHex: 0x2563eb,
    trimMetalness: 0.85,
    trimRoughness: 0.18,
    accentHex: 0x38bdf8,
    emissiveHex: 0x0284c7,
    glassHex: 0x60a5fa,
    backgroundHex: 0x0b1220,
  },
  midnight_carbon: {
    id: 'midnight_carbon',
    label: 'Midnight Carbon',
    swatchPrimary: '#090D16',
    swatchAccent: '#06B6D4',
    chassisHex: 0x111827,
    chassisMetalness: 0.54,
    chassisRoughness: 0.56,
    trimHex: 0x06b6d4,
    trimMetalness: 0.92,
    trimRoughness: 0.16,
    accentHex: 0x22d3ee,
    emissiveHex: 0x0891b2,
    glassHex: 0x0ea5e9,
    backgroundHex: 0x050811,
  },
};

export const MATERIAL_FINISH_ORDER: MaterialFinishId[] = [
  'obsidian_cobalt',
  'brushed_platinum',
  'midnight_carbon',
];

/**
 * Computes deterministic exploded-view position for any 3D sub-assembly.
 */
export function computeExplodedPosition(
  base: Vec3Tuple,
  direction: Vec3Tuple,
  explodeFactor: number,
  distance: number
): Vec3Tuple {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(explodeFactor) ? explodeFactor : 0));
  const amount = clamped * distance;
  return {
    x: Number((base.x + direction.x * amount).toFixed(4)),
    y: Number((base.y + direction.y * amount).toFixed(4)),
    z: Number((base.z + direction.z * amount).toFixed(4)),
  };
}

/**
 * Computes clamped 3D perspective card tilt angles from normalized pointer position [-0.5, 0.5].
 */
export function computeCardTilt(
  relX: number,
  relY: number,
  maxTiltDeg = 7
): { rotateX: number; rotateY: number; glareX: number; glareY: number } {
  const nx = Math.max(-0.5, Math.min(0.5, Number.isFinite(relX) ? relX : 0));
  const ny = Math.max(-0.5, Math.min(0.5, Number.isFinite(relY) ? relY : 0));
  const limit = Math.max(1, Math.min(18, maxTiltDeg));
  return {
    rotateX: Number((-ny * limit * 2).toFixed(2)),
    rotateY: Number((nx * limit * 2).toFixed(2)),
    glareX: Number(((nx + 0.5) * 100).toFixed(1)),
    glareY: Number(((ny + 0.5) * 100).toFixed(1)),
  };
}

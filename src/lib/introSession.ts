import { isOwnerPortalUrl, parseProposalTokenFromHash } from './portalRoute';

export const INTRO_SESSION_STORAGE_KEY = 'add_intro_played_v1';
export const INTRO_VIDEO_SRC = '/assets/aistudio/gemini_generated_video_a719bb44_85e7ee15.mp4';

export type StorageReader = Pick<Storage, 'getItem'>;
export type StorageWriter = Pick<Storage, 'setItem'>;
export type NavigationKind = 'navigate' | 'reload' | 'back_forward' | 'prerender' | string;

export interface IntroAudioState {
  isMuted: boolean;
  audioBlockedByBrowser: boolean;
}

/**
 * Audio is ON (unmuted) by default when the intro video starts.
 */
export function createInitialIntroAudioState(): IntroAudioState {
  return {
    isMuted: false,
    audioBlockedByBrowser: false,
  };
}

/**
 * Toggles mute/unmute when the user clicks the audio control button.
 */
export function toggleIntroAudioState(current: IntroAudioState): IntroAudioState {
  return {
    isMuted: !current.isMuted,
    audioBlockedByBrowser: false,
  };
}

/**
 * Computes fallback audio state if a browser rejects unmuted autoplay (NotAllowedError).
 * Ignores benign AbortError rejections so audio stays unmuted.
 */
export function resolveAutoplayErrorAudioState(
  current: IntroAudioState,
  errorName?: string
): IntroAudioState {
  if (errorName === 'AbortError') {
    return current;
  }
  return {
    isMuted: true,
    audioBlockedByBrowser: true,
  };
}

/**
 * Returns true only when the URL hash targets the public homepage
 * (empty hash, "#", "#/", or "#home").
 */
export function isHomepageHash(hash: string): boolean {
  const clean = (hash || '').trim().toLowerCase();
  return clean === '' || clean === '#' || clean === '#/' || clean === '#home';
}

/**
 * Routes where the cinematic intro overlay must NOT appear so private portals,
 * client contract signing links, Square return callbacks, and automated deep links
 * open immediately without interruption.
 */
export function isIntroBypassRoute(hash: string, search: string): boolean {
  if (parseProposalTokenFromHash(hash)) return true;
  if (isOwnerPortalUrl(hash, search)) return true;

  const params = new URLSearchParams(search || '');
  if (params.get('autostart') === '1') return true;
  if (params.get('skipIntro') === '1') return true;
  if (params.get('checkout') === 'success' || params.get('checkout') === 'canceled') return true;
  if (params.get('session_id')) return true;

  return false;
}

/**
 * Reads the current browser navigation type ('navigate', 'reload', 'back_forward').
 */
export function detectNavigationType(): NavigationKind {
  if (typeof window === 'undefined' || typeof performance === 'undefined') {
    return 'navigate';
  }
  try {
    const entries = performance.getEntriesByType?.('navigation');
    if (entries && entries.length > 0) {
      const navEntry = entries[0] as PerformanceNavigationTiming;
      if (navEntry && typeof navEntry.type === 'string') {
        return navEntry.type;
      }
    }
  } catch {
    // Fallback below
  }
  return 'navigate';
}

/**
 * Determines whether the intro video should play on initial page load.
 * Plays every time a new browser tab opens the homepage, and never replays
 * when refreshing the current tab, navigating back/forward, or landing on subpages.
 */
export function shouldShowIntroOnLoad(
  storage: StorageReader | null | undefined,
  hash: string,
  search: string,
  navigationType: NavigationKind = 'navigate'
): boolean {
  if (isIntroBypassRoute(hash, search)) {
    return false;
  }
  if (!isHomepageHash(hash)) {
    return false;
  }
  if (navigationType === 'reload' || navigationType === 'back_forward') {
    return false;
  }
  if (!storage) {
    return true;
  }
  try {
    return storage.getItem(INTRO_SESSION_STORAGE_KEY) !== '1';
  } catch {
    return true;
  }
}

/**
 * Records that the intro has played for the current browser tab session.
 */
export function markIntroSeen(storage: StorageWriter | null | undefined): void {
  if (!storage) return;
  try {
    storage.setItem(INTRO_SESSION_STORAGE_KEY, '1');
  } catch {
    // Ignore storage quota or private-mode SecurityError
  }
}

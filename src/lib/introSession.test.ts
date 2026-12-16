import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INTRO_SESSION_STORAGE_KEY,
  INTRO_VIDEO_SRC,
  createInitialIntroAudioState,
  isHomepageHash,
  isIntroBypassRoute,
  markIntroSeen,
  resolveAutoplayErrorAudioState,
  shouldShowIntroOnLoad,
  toggleIntroAudioState,
  type StorageReader,
  type StorageWriter,
} from './introSession';

function createMemoryStorage(): StorageReader & StorageWriter {
  const map = new Map<string, string>();
  return {
    getItem(key: string) {
      return map.has(key) ? (map.get(key) as string) : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

test('intro fallback video source points to the local generated video asset', () => {
  assert.equal(INTRO_VIDEO_SRC, '/assets/aistudio/gemini_generated_video_a719bb44_85e7ee15.mp4');
});

test('intro audio defaults to ON (unmuted) and supports muting, unmuting, and browser policy fallback', () => {
  const initial = createInitialIntroAudioState();
  assert.deepEqual(initial, { isMuted: false, audioBlockedByBrowser: false });

  // Clicking Mute turns audio off
  const mutedByUser = toggleIntroAudioState(initial);
  assert.deepEqual(mutedByUser, { isMuted: true, audioBlockedByBrowser: false });

  // Clicking Unmute turns audio back on
  const unmutedByUser = toggleIntroAudioState(mutedByUser);
  assert.deepEqual(unmutedByUser, { isMuted: false, audioBlockedByBrowser: false });

  // AbortError keeps audio ON
  const afterAbort = resolveAutoplayErrorAudioState(initial, 'AbortError');
  assert.deepEqual(afterAbort, { isMuted: false, audioBlockedByBrowser: false });

  // Strict browser NotAllowedError falls back to muted with unlock flag, and single toggle restores audio
  const blocked = resolveAutoplayErrorAudioState(initial, 'NotAllowedError');
  assert.deepEqual(blocked, { isMuted: true, audioBlockedByBrowser: true });
  assert.deepEqual(toggleIntroAudioState(blocked), {
    isMuted: false,
    audioBlockedByBrowser: false,
  });
});

test('isHomepageHash matches only root homepage hashes and excludes subpages', () => {
  assert.equal(isHomepageHash(''), true);
  assert.equal(isHomepageHash('#'), true);
  assert.equal(isHomepageHash('#/'), true);
  assert.equal(isHomepageHash('#home'), true);
  assert.equal(isHomepageHash('#HOME'), true);

  assert.equal(isHomepageHash('#pricing'), false);
  assert.equal(isHomepageHash('#features'), false);
  assert.equal(isHomepageHash('#owner'), false);
  assert.equal(isHomepageHash('#proposal/abc'), false);
});

test('plays every time a new tab opens the homepage and never replays on refresh in the same tab', () => {
  const tabOneStorage = createMemoryStorage();
  const tabTwoStorage = createMemoryStorage();

  // Tab 1 opens homepage -> plays
  assert.equal(shouldShowIntroOnLoad(tabOneStorage, '', '', 'navigate'), true);
  assert.equal(shouldShowIntroOnLoad(tabOneStorage, '#home', '', 'navigate'), true);

  // Tab 1 marks intro seen and refreshes -> does NOT replay
  markIntroSeen(tabOneStorage);
  assert.equal(tabOneStorage.getItem(INTRO_SESSION_STORAGE_KEY), '1');
  assert.equal(shouldShowIntroOnLoad(tabOneStorage, '', '', 'reload'), false);
  assert.equal(shouldShowIntroOnLoad(tabOneStorage, '', '', 'navigate'), false);
  assert.equal(shouldShowIntroOnLoad(tabOneStorage, '', '', 'back_forward'), false);

  // Even if storage were empty, explicit reload/back_forward never replays
  assert.equal(shouldShowIntroOnLoad(createMemoryStorage(), '', '', 'reload'), false);
  assert.equal(shouldShowIntroOnLoad(createMemoryStorage(), '', '', 'back_forward'), false);

  // Tab 2 (fresh new tab with its own empty sessionStorage) opens homepage -> plays again!
  assert.equal(shouldShowIntroOnLoad(tabTwoStorage, '', '', 'navigate'), true);
});

test('does not play intro when opening subpages, owner portal, proposal e-sign, Stripe return, or autostart', () => {
  const storage = createMemoryStorage();

  assert.equal(isIntroBypassRoute('#owner', ''), true);
  assert.equal(isIntroBypassRoute('', '?portal=owner'), true);
  assert.equal(isIntroBypassRoute('#proposal/abc123token', ''), true);
  assert.equal(isIntroBypassRoute('', '?checkout=success&session_id=cs_test_123'), true);
  assert.equal(isIntroBypassRoute('', '?checkout=canceled'), true);
  assert.equal(isIntroBypassRoute('', '?autostart=1'), true);
  assert.equal(isIntroBypassRoute('', '?skipIntro=1'), true);

  assert.equal(shouldShowIntroOnLoad(storage, '#pricing', '', 'navigate'), false);
  assert.equal(shouldShowIntroOnLoad(storage, '#owner', '', 'navigate'), false);
  assert.equal(shouldShowIntroOnLoad(storage, '#proposal/xyz789', '', 'navigate'), false);
  assert.equal(
    shouldShowIntroOnLoad(storage, '', '?checkout=success&session_id=cs_1', 'navigate'),
    false
  );
  assert.equal(shouldShowIntroOnLoad(storage, '', '?autostart=1', 'navigate'), false);
});

test('handles restricted or unavailable sessionStorage gracefully without throwing', () => {
  const throwingStorage: StorageReader & StorageWriter = {
    getItem() {
      throw new Error('SecurityError');
    },
    setItem() {
      throw new Error('SecurityError');
    },
  };

  assert.equal(shouldShowIntroOnLoad(throwingStorage, '', '', 'navigate'), true);
  assert.equal(shouldShowIntroOnLoad(null, '', '', 'navigate'), true);
  assert.equal(shouldShowIntroOnLoad(null, '', '', 'reload'), false);
  assert.doesNotThrow(() => markIntroSeen(throwingStorage));
  assert.doesNotThrow(() => markIntroSeen(null));
});

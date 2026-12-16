import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { SkipForward, Volume2, VolumeX, Play } from 'lucide-react';
import introVideoAssetUrl from '../assets/add-intro.mp4';
import { INTRO_VIDEO_SRC } from '../lib/introSession';

interface IntroVideoOverlayProps {
  onShown?: () => void;
  onComplete: () => void;
}

const FADE_DURATION_MS = 700;
const HARD_SAFETY_TIMEOUT_MS = 30000;

export function IntroVideoOverlay({ onShown, onComplete }: IntroVideoOverlayProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const completedRef = useRef(false);
  const hasStartedRef = useRef(false);
  const exitTimerRef = useRef<number | null>(null);

  const [isExiting, setIsExiting] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [progress, setProgress] = useState(0);
  const [needsTapToPlay, setNeedsTapToPlay] = useState(false);

  const beginExit = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    setIsExiting(true);
    exitTimerRef.current = window.setTimeout(() => {
      onComplete();
    }, FADE_DURATION_MS);
  }, [onComplete]);

  const attemptAutoplay = useCallback(() => {
    const video = videoRef.current;
    if (!video || completedRef.current) return;
    if (!video.paused && video.currentTime > 0) return;

    video.defaultMuted = true;
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('muted', '');
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');

    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        if (!hasStartedRef.current && !completedRef.current) {
          setNeedsTapToPlay(true);
        }
      });
    }
  }, []);

  // Mark session as started and lock background scroll while intro is active
  useEffect(() => {
    onShown?.();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const safetyTimer = window.setTimeout(() => {
      beginExit();
    }, HARD_SAFETY_TIMEOUT_MS);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        beginExit();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.clearTimeout(safetyTimer);
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [beginExit, onShown]);

  // Synchronously set muted/playsinline DOM attributes before first browser paint for Safari & mobile reliability
  useLayoutEffect(() => {
    attemptAutoplay();
  }, [attemptAutoplay]);

  const handleToggleMute = () => {
    const video = videoRef.current;
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (video) {
      video.muted = nextMuted;
      if (video.paused) {
        video.play().catch(() => {});
      }
    }
  };

  const handleManualPlay = () => {
    const video = videoRef.current;
    if (!video) {
      beginExit();
      return;
    }
    setNeedsTapToPlay(false);
    video.muted = isMuted;
    video.play().catch(() => {
      video.muted = true;
      setIsMuted(true);
      video.play().catch(() => {
        beginExit();
      });
    });
  };

  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video || !video.duration || !Number.isFinite(video.duration)) return;
    const pct = Math.min(100, Math.max(0, (video.currentTime / video.duration) * 100));
    setProgress(pct);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Aubain Design and Digital intro video"
      data-testid="intro-video-overlay"
      data-exiting={isExiting ? 'true' : 'false'}
      className={`fixed inset-0 z-[100] bg-[#0D1117] flex items-center justify-center overflow-hidden transition-all duration-700 ease-out ${
        isExiting ? 'opacity-0 scale-[1.02] pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      {/* Subtle atmospheric cobalt/cyan glow behind the centered portrait frame on desktop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_55%_65%_at_50%_50%,rgba(0,229,255,0.12)_0%,rgba(21,101,192,0.1)_35%,rgba(13,17,23,0.96)_76%)]"
      />

      {/* Video Stage */}
      <div className="relative h-full w-full flex items-center justify-center">
        <div className="relative h-full w-full sm:w-auto sm:max-w-[92vw] flex items-center justify-center overflow-hidden">
          <video
            ref={videoRef}
            data-testid="intro-video-element"
            autoPlay
            muted={isMuted}
            playsInline
            preload="auto"
            onLoadedData={() => {
              if (!hasStartedRef.current) {
                attemptAutoplay();
              }
            }}
            onCanPlay={() => {
              if (!hasStartedRef.current) {
                attemptAutoplay();
              }
            }}
            onPlaying={() => {
              hasStartedRef.current = true;
              setNeedsTapToPlay(false);
            }}
            onTimeUpdate={handleTimeUpdate}
            onEnded={beginExit}
            className="h-full w-full object-cover sm:w-auto sm:h-full sm:max-h-screen sm:object-contain select-none"
          >
            <source src={introVideoAssetUrl} type="video/mp4" />
            <source src={INTRO_VIDEO_SRC} type="video/mp4" onError={beginExit} />
          </video>

          {/* Desktop feathered side vignette so portrait edges blend seamlessly into #0D1117 */}
          <div
            aria-hidden="true"
            className="hidden sm:block pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-[#0D1117] via-[#0D1117]/55 to-transparent"
          />
          <div
            aria-hidden="true"
            className="hidden sm:block pointer-events-none absolute inset-y-0 right-0 w-16 bg-gradient-to-l from-[#0D1117] via-[#0D1117]/55 to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-[#0D1117]/75 to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#0D1117]/90 via-[#0D1117]/35 to-transparent"
          />
        </div>
      </div>

      {/* Fallback Play Button if a strict browser blocks even muted autoplay */}
      {needsTapToPlay && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#0D1117]/55 backdrop-blur-xs">
          <button
            type="button"
            onClick={handleManualPlay}
            className="btn-anodized px-6 py-3.5 text-sm sm:text-base flex items-center gap-2.5"
          >
            <Play className="w-5 h-5 fill-current" />
            Play Intro
          </button>
        </div>
      )}

      {/* Subtle Embossed Metallic Controls */}
      <div className="absolute bottom-6 right-5 sm:bottom-8 sm:right-8 z-30 flex items-center gap-2.5">
        <button
          type="button"
          onClick={handleToggleMute}
          data-testid="intro-mute-btn"
          aria-label={isMuted ? 'Unmute intro video' : 'Mute intro video'}
          className="btn-steel px-3 py-2 text-xs font-semibold text-[#F4FAFF] flex items-center gap-1.5 backdrop-blur-md"
        >
          {isMuted ? (
            <>
              <VolumeX className="w-4 h-4 text-[#94A3B8]" />
              <span className="hidden sm:inline">Sound Off</span>
            </>
          ) : (
            <>
              <Volume2 className="w-4 h-4 text-[#00E5FF]" />
              <span className="hidden sm:inline">Sound On</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={beginExit}
          data-testid="skip-intro-btn"
          aria-label="Skip intro video"
          className="btn-steel px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-[#F4FAFF] flex items-center gap-1.5 backdrop-blur-md"
        >
          <span>Skip Intro</span>
          <SkipForward className="w-3.5 h-3.5 text-[#00E5FF]" />
        </button>
      </div>

      {/* Thin Neon-Cyan Progress Rim along the bottom edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-[#232931]/80 z-30"
      >
        <div
          className="h-full bg-gradient-to-r from-[#1565C0] via-[#4FC3F7] to-[#00E5FF] shadow-[0_0_12px_rgba(0,229,255,0.8)] transition-[width] duration-150 ease-linear"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}

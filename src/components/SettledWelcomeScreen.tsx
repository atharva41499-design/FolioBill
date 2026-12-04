import { type CSSProperties, useCallback, useEffect, useState } from 'react';
import { getWelcomeTimings, type SceneTiming } from '../utils/welcomeSequence';

interface SettledWelcomeScreenProps {
  authReady: boolean;
  isSigningIn: boolean;
  authError: string | null;
  isReturningVisitor: boolean;
  onLogIn: () => Promise<void>;
  onContinueAsGuest: () => void;
}

const EASE_EDITORIAL = 'cubic-bezier(0.22, 1, 0.36, 1)';

function sceneStyle(
  revealed: boolean,
  reducedMotion: boolean,
  timing: SceneTiming,
  hiddenTransform: string,
  hiddenBlurPx: number
): CSSProperties {
  if (reducedMotion) {
    return {
      opacity: 1,
      transform: 'none',
      filter: 'none',
    };
  }

  return {
    opacity: revealed ? 1 : 0,
    transform: revealed ? 'translate3d(0, 0, 0) scaleX(1)' : hiddenTransform,
    filter: revealed ? 'blur(0px)' : `blur(${hiddenBlurPx}px)`,
    transitionProperty: 'opacity, transform, filter',
    transitionDuration: `${timing.duration}s`,
    transitionDelay: `${timing.delay}s`,
    transitionTimingFunction: EASE_EDITORIAL,
    willChange: 'transform, opacity, filter',
  };
}

export function SettledWelcomeScreen({
  authReady,
  isSigningIn,
  authError,
  isReturningVisitor,
  onLogIn,
  onContinueAsGuest,
}: SettledWelcomeScreenProps) {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const [skipped, setSkipped] = useState(false);
  const [revealed, setRevealed] = useState<boolean>(() => prefersReducedMotion);

  const visitorType = isReturningVisitor ? 'returning' : 'first';
  const isInstant = prefersReducedMotion || skipped;
  const timings = getWelcomeTimings(visitorType, isInstant);

  const [actionsInteractive, setActionsInteractive] = useState<boolean>(
    () => isInstant
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => {
      setPrefersReducedMotion(e.matches);
      if (e.matches) {
        setRevealed(true);
      }
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Commit initial hidden paint first, then trigger CSS transition sequence on next frame
  useEffect(() => {
    if (!authReady) return;
    if (prefersReducedMotion || skipped) {
      setRevealed(true);
      return;
    }
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setRevealed(true);
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [authReady, prefersReducedMotion, skipped]);

  useEffect(() => {
    if (!authReady) return;
    if (isInstant || timings.actionsInteractableMs <= 0) {
      setActionsInteractive(true);
      return;
    }
    const timer = window.setTimeout(() => {
      setActionsInteractive(true);
    }, timings.actionsInteractableMs);
    return () => window.clearTimeout(timer);
  }, [authReady, isInstant, timings.actionsInteractableMs]);

  const handleSkip = useCallback(() => {
    if (!authReady || skipped) return;
    setSkipped(true);
    setRevealed(true);
    setActionsInteractive(true);
  }, [authReady, skipped]);

  useEffect(() => {
    if (!authReady || actionsInteractive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'Shift' ||
        e.key === 'Control' ||
        e.key === 'Alt' ||
        e.key === 'Meta'
      ) {
        return;
      }
      handleSkip();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authReady, actionsInteractive, handleSkip]);

  // Initial quiet ivory canvas while session state resolves (no spinner, no skeleton)
  if (!authReady) {
    return (
      <div
        data-testid="settled-welcome-screen"
        data-welcome-phase="initializing"
        className="min-h-[100dvh] w-full bg-[#FAF7F2] text-[#1C1B19]"
      />
    );
  }

  return (
    <div
      data-testid="settled-welcome-screen"
      data-welcome-mode={timings.mode}
      data-actions-ready={actionsInteractive ? 'true' : 'false'}
      onClick={() => {
        if (!actionsInteractive) {
          handleSkip();
        }
      }}
      className="min-h-[100dvh] w-full bg-[#FAF7F2] text-[#1C1B19] flex flex-col justify-between px-6 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(1.75rem,env(safe-area-inset-bottom))]"
    >
      {/* Top balance spacer */}
      <div aria-hidden="true" className="h-4 sm:h-8 shrink-0" />

      {/* Centered Editorial Composition */}
      <main className="w-full max-w-[540px] mx-auto my-auto flex flex-col items-center text-center py-4">
        {/* Scene 1: Brand Wordmark */}
        <div
          data-welcome-scene="brand"
          style={sceneStyle(
            revealed,
            prefersReducedMotion,
            timings.brand,
            'translate3d(0, 12px, 0)',
            10
          )}
        >
          <span className="font-serif font-medium text-[3.25rem] sm:text-[4.125rem] leading-none tracking-[-0.03em] text-[#1C1B19]">
            settled<span className="text-[#9A744B]">.</span>
          </span>
        </div>

        {/* Scene 2: Subtitle */}
        <p
          data-welcome-scene="subtitle"
          style={sceneStyle(
            revealed,
            prefersReducedMotion,
            timings.subtitle,
            'translate3d(0, 10px, 0)',
            8
          )}
          className="mt-4 sm:mt-5 font-sans text-[11px] sm:text-xs font-medium uppercase tracking-[0.24em] text-[#6B645B]"
        >
          INVOICING, WITHOUT THE FRICTION.
        </p>

        {/* Scene 3: Visual Pause Divider */}
        <div
          aria-hidden="true"
          data-welcome-scene="divider"
          style={sceneStyle(
            revealed,
            prefersReducedMotion,
            timings.divider,
            'translate3d(0, 0, 0) scaleX(0.35)',
            4
          )}
          className="my-7 sm:my-9 w-12 h-px bg-[#CBBFA8]"
        />

        {/* Scene 4: Primary Headline */}
        <h1
          data-welcome-scene="headline"
          style={{
            ...sceneStyle(
              revealed,
              prefersReducedMotion,
              timings.headline,
              'translate3d(0, 12px, 0)',
              8
            ),
            textWrap: 'balance',
          }}
          className="font-serif font-normal text-[2rem] sm:text-[2.75rem] leading-[1.16] tracking-[-0.02em] text-[#1C1B19] max-w-[17ch]"
        >
          Your work deserves to get paid.
        </h1>

        {/* Scene 5: Supporting Copy */}
        <p
          data-welcome-scene="copy"
          style={sceneStyle(
            revealed,
            prefersReducedMotion,
            timings.copy,
            'translate3d(0, 10px, 0)',
            6
          )}
          className="mt-4 sm:mt-5 font-sans text-[15px] sm:text-base leading-[1.65] text-[#5C564E] max-w-[40ch]"
        >
          Create professional invoices, keep things organised, and spend less time chasing payments.
        </p>

        {/* Scene 6: Authentication & Guest Actions */}
        <div
          data-welcome-scene="actions"
          style={sceneStyle(
            revealed,
            prefersReducedMotion,
            timings.actions,
            'translate3d(0, 10px, 0)',
            6
          )}
          className={`mt-8 sm:mt-10 w-full max-w-[372px] flex flex-col sm:flex-row items-stretch justify-center gap-3 ${
            actionsInteractive ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          <button
            type="button"
            tabIndex={actionsInteractive ? 0 : -1}
            disabled={isSigningIn}
            onClick={(e) => {
              e.stopPropagation();
              void onLogIn();
            }}
            className="flex-1 min-h-[46px] px-5 py-2.5 rounded-lg bg-[#1C1B19] text-[#FAF7F2] text-sm font-medium tracking-[-0.01em] hover:bg-[#312F2C] active:scale-[0.985] disabled:opacity-60 transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9A744B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF7F2]"
          >
            {isSigningIn ? 'Signing in...' : 'Log in'}
          </button>

          <button
            type="button"
            tabIndex={actionsInteractive ? 0 : -1}
            disabled={isSigningIn}
            onClick={(e) => {
              e.stopPropagation();
              onContinueAsGuest();
            }}
            className="flex-1 min-h-[46px] px-5 py-2.5 rounded-lg bg-transparent border border-[#CFC6B8] text-[#1C1B19] text-sm font-medium tracking-[-0.01em] hover:border-[#9A744B] hover:bg-[#F3EEE5] active:scale-[0.985] disabled:opacity-60 transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9A744B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF7F2]"
          >
            Continue on device
          </button>
        </div>

        {/* Reserved slot for authentication error without layout jump */}
        <div className="min-h-[24px] mt-3 flex items-center justify-center">
          {authError && (
            <p role="alert" className="font-sans text-xs text-[#8B3A3A]">
              {authError}
            </p>
          )}
        </div>
      </main>

      {/* Scene 7: Understated Editorial Footer */}
      <footer
        data-welcome-scene="footer"
        style={sceneStyle(
          revealed,
          prefersReducedMotion,
          timings.footer,
          'translate3d(0, 6px, 0)',
          4
        )}
        className="pt-4 text-center shrink-0"
      >
        <p className="font-sans text-xs tracking-[0.01em] text-[#7D766D]">
          Simple invoicing. A little more peace of mind.
        </p>
      </footer>
    </div>
  );
}


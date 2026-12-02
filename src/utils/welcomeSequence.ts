export type WelcomeEntranceMode = 'first' | 'returning' | 'instant';

export interface SceneTiming {
  delay: number;
  duration: number;
}

export interface WelcomeSequenceTimings {
  mode: WelcomeEntranceMode;
  brand: SceneTiming;
  subtitle: SceneTiming;
  divider: SceneTiming;
  headline: SceneTiming;
  copy: SceneTiming;
  actions: SceneTiming;
  footer: SceneTiming;
  actionsInteractableMs: number;
  totalDurationMs: number;
}

/**
 * Pure choreography timings (in milliseconds) for the 7-scene Settled welcome sequence.
 * - 'first': initial 700ms quiet ivory canvas, then sequential materialization (~5.9s total).
 * - 'returning': crisp accelerated cadence (~0.75s total) so returning visitors are not delayed.
 * - 'instant': reduced-motion or skipped entrance with zero blocking delay.
 */
export function getWelcomeTimings(
  visitorType: 'first' | 'returning',
  instantOrReducedMotion: boolean
): WelcomeSequenceTimings {
  if (instantOrReducedMotion) {
    const zero: SceneTiming = { delay: 0, duration: 0.18 };
    return {
      mode: 'instant',
      brand: zero,
      subtitle: zero,
      divider: zero,
      headline: zero,
      copy: zero,
      actions: zero,
      footer: zero,
      actionsInteractableMs: 0,
      totalDurationMs: 180,
    };
  }

  if (visitorType === 'returning') {
    return {
      mode: 'returning',
      brand: { delay: 0.08, duration: 0.35 },
      subtitle: { delay: 0.16, duration: 0.32 },
      divider: { delay: 0.22, duration: 0.28 },
      headline: { delay: 0.28, duration: 0.35 },
      copy: { delay: 0.36, duration: 0.32 },
      actions: { delay: 0.44, duration: 0.32 },
      footer: { delay: 0.5, duration: 0.3 },
      actionsInteractableMs: 420,
      totalDurationMs: 800,
    };
  }

  // First-time visitor: sequential cinematic reveal starting after 700ms silence
  return {
    mode: 'first',
    brand: { delay: 0.7, duration: 1.3 },
    subtitle: { delay: 1.85, duration: 1.0 },
    divider: { delay: 2.65, duration: 0.75 },
    headline: { delay: 3.15, duration: 1.15 },
    copy: { delay: 4.35, duration: 0.95 },
    actions: { delay: 5.15, duration: 0.8 },
    footer: { delay: 5.5, duration: 0.75 },
    actionsInteractableMs: 5150,
    totalDurationMs: 6250,
  };
}

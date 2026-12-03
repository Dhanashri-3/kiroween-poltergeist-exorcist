import { useEffect, useMemo, useState } from 'react';

/** How long the golden celebration (and its static stand-in under reduced motion) stays on screen. */
export const CELEBRATION_MS = 2800;
export const CELEBRATION_REDUCED_MS = 4000;
/** A ghost with no new Event for this long flies away. The component's own state is unaffected. */
export const GHOST_MAX_MS = 60000;

/**
 * Turns the derived battle scene into what is on screen right now.
 *
 *  - The scene object keeps its identity until its content changes, so effects keyed on it do not restart.
 *  - After the `recovered` stage has played for CELEBRATION_MS the holy light is dropped, so the component
 *    returns to its normal healthy appearance. The recovered state itself stays in the Defense Mesh badge.
 *
 * Timers only run while a celebration is on screen. No Event is created or altered here.
 */
export function useBattleDisplay(scene, reducedMotion) {
  const signature = JSON.stringify(scene ?? null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stable = useMemo(() => (scene ?? { ghost: null, holy: null, warning: null }), [signature]);

  const holy = stable.holy;
  const celebrationKey = holy && holy.stage === 'recovered' ? `${holy.incidentId}:${holy.token}` : null;
  const [finished, setFinished] = useState(null);
  useEffect(() => {
    if (celebrationKey === null) return undefined;
    const timer = setTimeout(() => setFinished(celebrationKey), reducedMotion ? CELEBRATION_REDUCED_MS : CELEBRATION_MS);
    return () => clearTimeout(timer);
  }, [celebrationKey, reducedMotion]);

  return useMemo(() => {
    const done = celebrationKey !== null && finished === celebrationKey;
    return done ? { ...stable, holy: null } : stable;
  }, [stable, celebrationKey, finished]);
}

export default useBattleDisplay;

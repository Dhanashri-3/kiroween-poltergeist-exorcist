import { useMemo } from 'react';
import { mulberry32 } from '../state/ghostMotion.js';

export const IMPACT_MS = 1500;
const SPARKS = 18;

/** Seeded spark layout: the same impact id always draws the same strike. */
export function impactSparks(seed, count = SPARKS) {
  const rng = mulberry32(seed * 31 + 7);
  return Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2 + rng() * 0.5;
    const distance = 60 + rng() * 120;
    return {
      id: i,
      bx: Math.round(Math.cos(angle) * distance),
      by: Math.round(Math.sin(angle) * distance),
      delay: Math.round(rng() * 90),
      size: Math.round(3 + rng() * 5),
    };
  });
}

/**
 * The strike: purple shock rings, a burst of energy sparks and three claw slashes at the impact point.
 * Played once when the ghost lands its strike on the card (a visual for the genuine chaos injection; the
 * card's failure state still comes only from health and Incident data). Decorative and click-through.
 */
export default function AttackImpact({ x, y, id }) {
  const sparks = useMemo(() => impactSparks(Number(id) || 1), [id]);
  return (
    <div className="so-impact" style={{ left: `${x}px`, top: `${y}px` }} data-testid="so-impact" aria-hidden="true">
      <i className="so-impact__core" />
      <i className="so-impact__ring" />
      <i className="so-impact__ring so-impact__ring--late" />
      <svg className="so-impact__claw" viewBox="-60 -60 120 120" focusable="false">
        <path d="M-46 -40 L40 46" pathLength="1" className="so-impact__slash" />
        <path d="M-52 -14 L20 52" pathLength="1" className="so-impact__slash so-impact__slash--b" />
        <path d="M-24 -50 L50 18" pathLength="1" className="so-impact__slash so-impact__slash--c" />
      </svg>
      {sparks.map((s) => (
        <i key={s.id} className="so-impact__spark"
          style={{ '--bx': `${s.bx}px`, '--by': `${s.by}px`, '--d': `${s.delay}ms`, '--s': `${s.size}px` }} />
      ))}
    </div>
  );
}

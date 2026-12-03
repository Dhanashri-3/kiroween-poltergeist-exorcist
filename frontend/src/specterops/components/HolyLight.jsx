import { useMemo } from 'react';
import { mulberry32 } from '../state/ghostMotion.js';
import { useTargetRect } from '../hooks/useTargetRect.js';

export const CONVERGE_COUNT = 18;
export const BURST_COUNT = 24;

/** Seeded particle layouts: the same Event token always draws the same light. */
export function convergingParticles(seed, count = CONVERGE_COUNT) {
  const rng = mulberry32(seed);
  return Array.from({ length: count }, (_, i) => {
    const angle = rng() * Math.PI * 2;
    const reach = 40 + rng() * 110; // px beyond the card edge
    return {
      id: i,
      // Start on the card's perimeter (unit of the card size), pushed outward by `reach`.
      ux: Math.cos(angle) * 0.5,
      uy: Math.sin(angle) * 0.5,
      ox: Math.round(Math.cos(angle) * reach),
      oy: Math.round(Math.sin(angle) * reach),
      delay: Math.round(rng() * 1800),
      duration: Math.round(1500 + rng() * 1100),
      size: Math.round(3 + rng() * 4),
    };
  });
}

export function burstParticles(seed, count = BURST_COUNT) {
  const rng = mulberry32(seed + 101);
  return Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2 + rng() * 0.4;
    const distance = 70 + rng() * 120;
    return {
      id: i,
      bx: Math.round(Math.cos(angle) * distance),
      by: Math.round(Math.sin(angle) * distance),
      delay: Math.round(rng() * 160),
      size: Math.round(3 + rng() * 5),
    };
  });
}

/**
 * Golden holy light on one Defense Mesh card, drawn from the genuine `holy` scene. Full motion only: the card
 * carries a static gold outline and label for reduced motion.
 *
 *   stage scan       a pale gold line sweeps down the card
 *   stage repair     particles converge, the glow and the beams rise
 *   stage verify     particles stop; a steady, slow golden pulse
 *   stage recovered  one radiant burst (the parent removes it after the celebration)
 *
 * It sits in a fixed, click-through layer; nothing here can take focus or intercept a click.
 */
export default function HolyLight({ holy, rootRef }) {
  const rect = useTargetRect(rootRef, holy.targetKey, true);
  const converge = useMemo(() => convergingParticles(Number(holy.token) || 1), [holy.token]);
  const burst = useMemo(() => burstParticles(Number(holy.token) || 1), [holy.token]);
  if (!rect) return null;
  const style = {
    '--w': `${rect.width}px`,
    '--h': `${rect.height}px`,
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
  };
  const stage = holy.stage;
  return (
    <div className="so-holy" style={style} data-testid="so-holy" data-stage={stage} data-target={holy.targetKey}>
      <div className="so-holy__aura" />
      <div className="so-holy__clip">
        <div className="so-holy__beams">
          <i className="so-holy__beam so-holy__beam--l" />
          <i className="so-holy__beam so-holy__beam--c" />
          <i className="so-holy__beam so-holy__beam--r" />
        </div>
        {stage === 'scan' ? <div className="so-holy__scan" /> : null}
      </div>
      {stage === 'repair' ? (
        <div className="so-holy__particles">
          {converge.map((p) => (
            <i key={p.id} className="so-holy__mote"
              style={{
                '--ux': p.ux, '--uy': p.uy, '--ox': `${p.ox}px`, '--oy': `${p.oy}px`,
                '--d': `${p.delay}ms`, '--t': `${p.duration}ms`, '--s': `${p.size}px`,
              }} />
          ))}
          <i className="so-holy__ring so-holy__ring--a" />
          <i className="so-holy__ring so-holy__ring--b" />
        </div>
      ) : null}
      {stage === 'verify' ? <i className="so-holy__ring so-holy__ring--steady" /> : null}
      {stage === 'recovered' ? (
        <div className="so-holy__burst">
          <i className="so-holy__flash" />
          <i className="so-holy__ring so-holy__ring--burst" />
          <i className="so-holy__ring so-holy__ring--burst so-holy__ring--late" />
          {burst.map((p) => (
            <i key={p.id} className="so-holy__spark"
              style={{ '--bx': `${p.bx}px`, '--by': `${p.by}px`, '--d': `${p.delay}ms`, '--s': `${p.size}px` }} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

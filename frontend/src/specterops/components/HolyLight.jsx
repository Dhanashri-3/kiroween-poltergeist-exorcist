import { useMemo } from 'react';
import { clamp, mulberry32 } from '../state/ghostMotion.js';
import { useTargetRect } from '../hooks/useTargetRect.js';
import ExorcistPresence from './ExorcistPresence.jsx';

export const CONVERGE_COUNT = 18;
export const BURST_COUNT = 30;
export const DESCEND_COUNT = 10;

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
    const distance = 90 + rng() * 170;
    return {
      id: i,
      bx: Math.round(Math.cos(angle) * distance),
      by: Math.round(Math.sin(angle) * distance),
      delay: Math.round(rng() * 200),
      size: Math.round(3 + rng() * 6),
    };
  });
}

/** Motes that slide down the beam. `x` is a fraction of the beam width (-0.5 .. 0.5). */
export function descendingMotes(seed, count = DESCEND_COUNT) {
  const rng = mulberry32(seed + 303);
  return Array.from({ length: count }, (_, i) => ({
    id: i,
    x: rng() - 0.5,
    delay: Math.round(rng() * 1600),
    duration: Math.round(1100 + rng() * 900),
    size: Math.round(3 + rng() * 3),
  }));
}

const navBottomOf = (root) => {
  const nav = root ? root.querySelector('nav.so-nav') : null;
  if (!nav) return 0;
  const r = nav.getBoundingClientRect();
  return r.bottom > 0 && r.top < window.innerHeight * 0.5 ? r.bottom + 6 : 0;
};

/**
 * The Exorcist's response, drawn from the genuine `holy` scene (full motion only: the card carries a static
 * gold outline and label for reduced motion).
 *
 *   stage scan         the Exorcist descends above the card, a thin scanning beam and a gold line sweep it,
 *                      and a speech bubble announces the diagnosis exactly as reported (source included)
 *   stage repair       the golden beam widens and intensifies, particles converge, rings pulse
 *   stage verify       the beam holds steady, particles stop (a passing verification is NOT recovery)
 *   stage recovered    salvation: rays, rings, sparks, a card shine and a flash. Only after verified recovery.
 *   stage interrupted  rollback or escalation arrived: the beam cuts and the Exorcist flickers out
 *
 * `reason` is 'rollback' or 'escalation' for the interrupted stage. The layer is fixed and click-through.
 */
export default function HolyLight({ holy, rootRef, reason = null }) {
  const rect = useTargetRect(rootRef, holy.targetKey, true);
  const seed = Number(holy.token) || 1;
  const converge = useMemo(() => convergingParticles(seed), [seed]);
  const burst = useMemo(() => burstParticles(seed), [seed]);
  const motes = useMemo(() => descendingMotes(seed), [seed]);
  if (!rect) return null;

  const stage = holy.stage;
  const vw = window.innerWidth;
  const size = Math.round(clamp(vw * 0.07, 58, 84));
  const minTop = navBottomOf(rootRef.current) + 4;
  const wantTop = rect.top - size * 1.375 - 150; // figure above the card with a beam in between
  const figureTop = Math.max(wantTop, minTop);
  const beamTop = figureTop + size * 1.375 - 6;
  const beamLen = Math.max(rect.top - beamTop + 18, 52); // the beam lands just inside the card's top edge
  const beamW = Math.round(Math.min(rect.width * 0.7, 380));
  const relFigureTop = figureTop - rect.top;
  const relBeamTop = beamTop - rect.top;

  const say = holy.say && (stage === 'scan' || stage === 'repair') ? holy.say : null;
  const bubbleW = Math.min(260, vw - 24);
  const cx = rect.left + rect.width / 2;
  const wide = vw >= 640;
  const bubbleLeftAbs = wide
    ? clamp(cx + size * 0.7, 12, vw - bubbleW - 12)
    : clamp(cx - bubbleW / 2, 12, vw - bubbleW - 12);
  const bubbleTopRel = wide ? relFigureTop + 6 : relFigureTop + size * 1.375 + 4;

  const style = {
    '--w': `${rect.width}px`,
    '--h': `${rect.height}px`,
    '--beam-w': `${beamW}px`,
    '--beam-len': `${beamLen}px`,
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
  };
  const cut = stage === 'interrupted';
  return (
    <div className="so-holy" style={style} data-testid="so-holy" data-stage={stage} data-target={holy.targetKey}
      data-reason={reason ?? undefined}>
      {!cut ? <div className="so-holy__aura" /> : null}

      <div className="so-exo" style={{ top: `${relFigureTop}px` }} data-testid="so-exorcist">
        <div className="so-exo__glow" />
        <ExorcistPresence size={size} />
      </div>
      <div className="so-exo__beam" style={{ top: `${relBeamTop}px` }} data-testid="so-beam">
        {stage === 'repair' || stage === 'verify' ? motes.map((m) => (
          <i key={m.id} className="so-exo__mote"
            style={{ left: `${50 + m.x * 70}%`, '--d': `${m.delay}ms`, '--t': `${m.duration}ms`, '--s': `${m.size}px` }} />
        )) : null}
      </div>
      <i className="so-exo__landing" style={{ top: `${relBeamTop + beamLen - 10}px` }} />

      {say ? (
        <div className="so-exo__say" data-testid="so-exorcist-say"
          style={{ left: `${bubbleLeftAbs - rect.left}px`, top: `${bubbleTopRel}px`, width: `${bubbleW}px` }}>
          <span className="so-exo__say-head">EXORCIST</span>
          <span className="so-exo__say-text">{say.text}</span>
          {say.source ? <span className="so-exo__say-src" data-testid="so-exorcist-source">source: {say.source}</span> : null}
        </div>
      ) : null}

      <div className="so-holy__clip">
        <div className="so-holy__beams">
          <i className="so-holy__beam so-holy__beam--l" />
          <i className="so-holy__beam so-holy__beam--c" />
          <i className="so-holy__beam so-holy__beam--r" />
        </div>
        {stage === 'scan' ? <div className="so-holy__scan" /> : null}
        {stage === 'recovered' ? <i className="so-holy__shine" /> : null}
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
          <i className="so-holy__rays" />
          <i className="so-holy__flash" />
          <i className="so-holy__ring so-holy__ring--burst" />
          <i className="so-holy__ring so-holy__ring--burst so-holy__ring--late" />
          <i className="so-holy__ring so-holy__ring--burst so-holy__ring--later" />
          {burst.map((p) => (
            <i key={p.id} className="so-holy__spark"
              style={{ '--bx': `${p.bx}px`, '--by': `${p.by}px`, '--d': `${p.delay}ms`, '--s': `${p.size}px` }} />
          ))}
        </div>
      ) : null}
      {cut ? <i className={`so-holy__cut so-holy__cut--${reason ?? 'rollback'}`} /> : null}
    </div>
  );
}

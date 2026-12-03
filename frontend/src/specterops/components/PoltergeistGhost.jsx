import { useEffect, useRef } from 'react';
import {
  PHASE_MS, clamp, easeInCubic, easeOutCubic, easeInOutCubic, enterTarget, entryPoint, flightBounds, ghostSize,
  hoverOffset, impactShake, legDuration, legPosition, lerp, mulberry32, nextPhase, perchPoint, pickWanderPoint,
  rectIsVisible, strikePoint, windupPoint,
} from '../state/ghostMotion.js';
import { findCard } from '../hooks/useTargetRect.js';

export const TRAIL_LENGTH = 14;
/** The ghost flies at chaos pace for this long after the injection Event, then settles to a haunting pace. */
export const CHAOS_ENERGY_MS = 6000;
export const GHOST_EXIT_MS = 900;
const TRAIL_SAMPLE_MS = 40;
const RECT_REFRESH_MS = 100;
const HAUNT_BLEND_MS = 900;

/** Ghost: translucent purple body, glowing eyes, wavy hem. Decorative; the card label carries the meaning. */
export function GhostBody() {
  return (
    <svg className="so-ghost__svg" viewBox="0 0 64 72" focusable="false" aria-hidden="true">
      <defs>
        <linearGradient id="so-ghost-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f3e8ff" stopOpacity="0.96" />
          <stop offset="0.55" stopColor="#a855f7" stopOpacity="0.66" />
          <stop offset="1" stopColor="#6b21a8" stopOpacity="0.2" />
        </linearGradient>
      </defs>
      <path className="so-ghost__shape"
        d="M32 4 C16 4 8 17 8 33 L8 60 C8 64 11 65 13 62 L18 56 L24 65 L32 57 L40 65 L46 56 L51 62 C53 65 56 64 56 60 L56 33 C56 17 48 4 32 4 Z"
        fill="url(#so-ghost-body)" stroke="#e9d5ff" strokeOpacity="0.75" strokeWidth="1.2" />
      <ellipse className="so-ghost__eye" cx="24" cy="30" rx="4.4" ry="6" fill="#fdf4ff" />
      <ellipse className="so-ghost__eye" cx="41" cy="30" rx="4.4" ry="6" fill="#fdf4ff" />
      <ellipse className="so-ghost__mouth" cx="32.5" cy="43" rx="4" ry="2.6" fill="#3b0764" fillOpacity="0.75" />
    </svg>
  );
}

/**
 * The flying Poltergeist. Mount it only for full motion and only while a genuine chaos injection is live.
 *
 * Props:
 *   ghost     { targetKey, token, detected, threat } from the battle scene
 *   rootRef   the shell root, searched for the target card and the navigation
 *   leaving   true once the sequence ended: the ghost fades and flies up, then the parent unmounts it
 *   onImpact  called once, at the moment the ghost strikes: ({ key, token, x, y }) in viewport pixels
 *
 * The flight is one requestAnimationFrame loop that writes only `transform`/`opacity` on a handful of
 * elements. It does no React state updates, and it stops when the component unmounts.
 * Order: enter, roam, windup, dash, impact, retreat, haunt (see state/ghostMotion.js). The strike happens
 * once, and only while the target card is on screen.
 */
export default function PoltergeistGhost({ ghost, rootRef, leaving = false, onImpact }) {
  const outerRef = useRef(null);
  const flyRef = useRef(null);
  const faceRef = useRef(null);
  const trailRef = useRef([]);
  const liveRef = useRef({});
  liveRef.current = {
    detected: ghost.detected === true, threat: ghost.threat === true, leaving, targetKey: ghost.targetKey, onImpact,
  };
  const token = ghost.token;

  useEffect(() => {
    const outer = outerRef.current;
    const fly = flyRef.current;
    const face = faceRef.current;
    if (!outer || !fly || !face) return undefined;
    const rng = mulberry32(Number(token) * 7919 + 17);
    const startedAt = performance.now();

    let w = window.innerWidth;
    let h = window.innerHeight;
    let size = ghostSize(w);
    let navBottom = 0;
    let bounds = flightBounds(w, h, size, navBottom);
    outer.style.setProperty('--g', `${size}px`);

    const entry = entryPoint(rng, w, h, size);
    let pos = { x: entry.x, y: entry.y };
    let phase = 'enter';
    let seg = { from: pos, to: enterTarget(rng, bounds, entry.side), start: startedAt, dur: PHASE_MS.enter, arc: lerp(30, 70, rng()) };
    let legs = 0;
    let attacked = false;
    let faceDir = entry.side === 'left' ? 1 : -1;
    let lastSample = 0;
    let probeAt = -Infinity;
    let targetCache = null;
    const history = [];
    let raf = 0;
    let exited = false;

    const probe = (now) => {
      if (now - probeAt < RECT_REFRESH_MS) return;
      probeAt = now;
      const root = rootRef.current;
      const nav = root ? root.querySelector('nav.so-nav') : null;
      const nr = nav ? nav.getBoundingClientRect() : null;
      navBottom = nr && nr.bottom > 0 && nr.top < h * 0.5 ? nr.bottom + 6 : 0;
      const el = findCard(root, liveRef.current.targetKey);
      const r = el ? el.getBoundingClientRect() : null;
      targetCache = r && rectIsVisible(r, w, h) ? r : null;
    };

    const begin = (next, now, fromPos) => {
      phase = next;
      const energy = now - startedAt < CHAOS_ENERGY_MS ? 'chaos' : 'haunt';
      seg = { from: fromPos, to: fromPos, start: now, dur: 1000, arc: 0 };
      if (next === 'roam') {
        seg.to = pickWanderPoint(rng, bounds, fromPos);
        seg.dur = legDuration(rng, liveRef.current.threat ? 'haunt' : energy);
        seg.arc = lerp(40, 110, rng()) * (rng() < 0.5 ? -1 : 1);
      } else if (next === 'windup') {
        seg.dur = PHASE_MS.windup;
        seg.arc = 20;
      } else if (next === 'dash') {
        seg.dur = PHASE_MS.dash;
      } else if (next === 'impact') {
        seg.dur = PHASE_MS.impact;
      } else if (next === 'retreat') {
        seg.dur = PHASE_MS.retreat;
      } else if (next === 'haunt') {
        seg.dur = Infinity;
      }
    };

    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      w = window.innerWidth;
      h = window.innerHeight;
      const live = liveRef.current;
      probe(now);
      const nextSize = ghostSize(w);
      if (nextSize !== size) { size = nextSize; outer.style.setProperty('--g', `${size}px`); }
      bounds = flightBounds(w, h, size, navBottom);
      const target = targetCache;
      const energy = now - startedAt < CHAOS_ENERGY_MS ? 'chaos' : 'haunt';

      if (live.leaving && !exited) {
        exited = true;
        phase = 'exit';
        seg = { from: pos, to: { x: pos.x + (pos.x < w / 2 ? -80 : 80), y: -size * 2 }, start: now, dur: GHOST_EXIT_MS, arc: 0 };
      }

      let u = seg.dur === Infinity ? 0 : (now - seg.start) / seg.dur;

      // Lose the target mid-attack (scrolled away): stop attacking and fly again. The strike can still come later.
      if (!target && (phase === 'windup' || phase === 'dash' || phase === 'impact' || phase === 'retreat')) {
        begin('roam', now, pos);
        u = 0;
      } else if (phase === 'haunt' && !target) {
        begin('roam', now, pos);
        u = 0;
      }

      if (u >= 1 && phase !== 'exit') {
        const done = phase;
        if (done === 'roam') legs += 1;
        if (done === 'dash') {
          attacked = true;
          const sp = target ? strikePoint(target) : pos;
          if (typeof live.onImpact === 'function') live.onImpact({ key: live.targetKey, token, x: sp.x, y: sp.y });
        }
        const up = nextPhase(done, { hasTarget: Boolean(target), attacked, legs });
        begin(up, now, pos);
        u = 0;
      }

      let p;
      let scale = 1;
      if (phase === 'windup' && target) {
        const perch = perchPoint(target, size, bounds);
        p = legPosition(seg.from, windupPoint(perch, size, bounds, seg.from.x < perch.x ? -1 : 1), u, seg.arc, easeOutCubic);
        scale = 1 + 0.1 * u;
      } else if (phase === 'dash' && target) {
        p = legPosition(seg.from, strikePoint(target), u, 0, easeInCubic);
        scale = 1.1 + 0.2 * u;
      } else if (phase === 'impact' && target) {
        const sp = strikePoint(target);
        const shake = impactShake(u);
        p = { x: sp.x + shake.x, y: sp.y + shake.y };
        scale = 1.3 - 0.3 * easeOutCubic(u);
      } else if (phase === 'retreat' && target) {
        p = legPosition(seg.from, perchPoint(target, size, bounds), u, 0, easeOutCubic);
        scale = 1.0;
      } else if (phase === 'haunt' && target) {
        const perch = perchPoint(target, size, bounds);
        const o = hoverOffset(now, { threat: live.threat, detected: live.detected });
        const goal = { x: clamp(perch.x + o.x, bounds.minX, bounds.maxX), y: clamp(perch.y + o.y, bounds.minY, bounds.maxY) };
        const blend = easeInOutCubic(clamp((now - seg.start) / HAUNT_BLEND_MS, 0, 1));
        p = { x: lerp(seg.from.x, goal.x, blend), y: lerp(seg.from.y, goal.y, blend) };
      } else if (phase === 'exit') {
        p = legPosition(seg.from, seg.to, u, 0, easeInOutCubic);
      } else {
        p = legPosition(seg.from, seg.to, u, seg.arc);
        if (phase !== 'enter') p = { x: clamp(p.x, bounds.minX, bounds.maxX), y: clamp(p.y, bounds.minY, bounds.maxY) };
      }

      // Natural float, stronger when energetic. Not added during the strike, which has its own motion.
      const striking = phase === 'dash' || phase === 'impact';
      const amp = live.threat ? 2 : energy === 'chaos' ? 7 : 4;
      const bobX = striking ? 0 : Math.sin(now / 610) * amp * 0.6;
      const bobY = striking ? 0 : Math.sin(now / 430) * amp;
      const out = { x: p.x + bobX, y: p.y + bobY };

      const dx = out.x - pos.x;
      if (Math.abs(dx) > 0.4) faceDir += ((dx < 0 ? -1 : 1) - faceDir) * 0.14;
      pos = { x: p.x, y: p.y };
      fly.style.transform = `translate3d(${out.x.toFixed(1)}px, ${out.y.toFixed(1)}px, 0)`;
      const tilt = Math.max(-1, Math.min(1, dx / 14)) * (striking ? 16 : 9);
      face.style.transform = `rotate(${tilt.toFixed(1)}deg) scale(${((faceDir < 0 ? -1 : 1) * scale).toFixed(3)}, ${scale.toFixed(3)})`;
      outer.classList.toggle('so-ghost--attack', striking);
      outer.classList.toggle('so-ghost--threat', live.threat);

      if (now - lastSample > TRAIL_SAMPLE_MS) {
        lastSample = now;
        history.unshift({ x: out.x, y: out.y });
        if (history.length > TRAIL_LENGTH) history.length = TRAIL_LENGTH;
        const gain = striking ? 1.3 : live.threat ? 0.4 : energy === 'chaos' ? 1 : 0.65;
        trailRef.current.forEach((node, i) => {
          if (!node) return;
          const q = history[i + 1];
          if (!q) { node.style.opacity = '0'; return; }
          const f = 1 - (i + 1) / (TRAIL_LENGTH + 1);
          node.style.transform = `translate3d(${q.x.toFixed(1)}px, ${q.y.toFixed(1)}px, 0) scale(${(0.35 + f * 0.8).toFixed(2)})`;
          node.style.opacity = Math.min(0.8, f * 0.55 * gain).toFixed(2);
        });
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // The loop reads liveRef for everything that can change while flying; only a new injection restarts it.
  }, [token, rootRef]);

  return (
    <div ref={outerRef} className={`so-ghost${leaving ? ' so-ghost--leaving' : ''}`}
      data-testid="so-ghost" data-target={ghost.targetKey ?? ''} data-detected={ghost.detected ? 'true' : 'false'}
      data-threat={ghost.threat ? 'true' : 'false'}>
      {Array.from({ length: TRAIL_LENGTH }, (_, i) => (
        <span key={i} className="so-ghost__puff" ref={(el) => { trailRef.current[i] = el; }} />
      ))}
      <div className="so-ghost__fly" ref={flyRef}>
        <div className="so-ghost__aura" />
        <div className="so-ghost__face" ref={faceRef}>
          <GhostBody />
        </div>
        <i className="so-ghost__spark so-ghost__spark--a" />
        <i className="so-ghost__spark so-ghost__spark--b" />
        <i className="so-ghost__spark so-ghost__spark--c" />
      </div>
    </div>
  );
}

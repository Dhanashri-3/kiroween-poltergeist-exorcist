import { useEffect, useRef } from 'react';
import {
  avoidRects, clamp, flightBounds, mulberry32, offscreenPoint, planSegment, rectIsVisible, samplePosition, pickWanderPoint,
} from '../state/ghostMotion.js';
import { findCard } from '../hooks/useTargetRect.js';

export const TRAIL_LENGTH = 10;
/** The ghost flies at chaos pace for this long after the injection Event, then settles to a haunting pace. */
export const CHAOS_ENERGY_MS = 6000;
export const GHOST_EXIT_MS = 900;
const TRAIL_SAMPLE_MS = 48;
const RECT_REFRESH_MS = 250;
/** The ghost centre stays this far outside every card edge, so its body overlaps only the card border and padding. */
export const CARD_CLEARANCE = 20;
/** Below this viewport width the cards leave no free space, so the ghost keeps to the screen edge. */
export const NARROW_WIDTH = 1100;

/** Small ghost: translucent purple body, glowing eyes, wavy hem. Decorative; the card label carries the meaning. */
export function GhostBody() {
  return (
    <svg className="so-ghost__svg" viewBox="0 0 64 72" width="56" height="63" focusable="false" aria-hidden="true">
      <defs>
        <linearGradient id="so-ghost-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e9d5ff" stopOpacity="0.95" />
          <stop offset="0.55" stopColor="#a855f7" stopOpacity="0.62" />
          <stop offset="1" stopColor="#6b21a8" stopOpacity="0.18" />
        </linearGradient>
      </defs>
      <path className="so-ghost__shape"
        d="M32 4 C16 4 8 17 8 33 L8 60 C8 64 11 65 13 62 L18 56 L24 65 L32 57 L40 65 L46 56 L51 62 C53 65 56 64 56 60 L56 33 C56 17 48 4 32 4 Z"
        fill="url(#so-ghost-body)" stroke="#e9d5ff" strokeOpacity="0.7" strokeWidth="1.2" />
      <ellipse className="so-ghost__eye" cx="24" cy="30" rx="4.4" ry="6" fill="#fdf4ff" />
      <ellipse className="so-ghost__eye" cx="41" cy="30" rx="4.4" ry="6" fill="#fdf4ff" />
      <ellipse cx="32.5" cy="43" rx="4" ry="2.6" fill="#3b0764" fillOpacity="0.75" />
    </svg>
  );
}

/**
 * The flying Poltergeist. Mount it only for full motion and only while a genuine chaos injection is live.
 *
 * Props:
 *   ghost    { targetKey, token, detected } from the battle scene
 *   rootRef  the shell root, searched for the target card
 *   leaving  true once the sequence ended: the ghost fades and flies up, then the parent unmounts it
 *
 * The flight is driven by one requestAnimationFrame loop that writes only `transform`/`opacity` on a handful of
 * elements. It does no React state updates, and it stops when the component unmounts.
 */
export default function PoltergeistGhost({ ghost, rootRef, leaving = false }) {
  const flyRef = useRef(null);
  const faceRef = useRef(null);
  const trailRef = useRef([]);
  const liveRef = useRef({ detected: false, leaving: false, targetKey: null });
  liveRef.current = { detected: ghost.detected === true, leaving, targetKey: ghost.targetKey };
  const token = ghost.token;

  useEffect(() => {
    const fly = flyRef.current;
    const face = faceRef.current;
    if (!fly || !face) return undefined;
    const rng = mulberry32(Number(token) * 7919 + 17);
    const startedAt = performance.now();
    const view = () => ({ w: window.innerWidth, h: window.innerHeight });

    let { w, h } = view();
    let bounds = flightBounds(w, h);
    const entry = offscreenPoint(rng, w, h);
    const entrySide = entry.x < 0 ? 'left' : 'right';
    let pos = entry;
    let segment = {
      kind: 'wander', from: entry, to: pickWanderPoint(rng, bounds, entry, 200),
      duration: 1500, arc: 60, startedAt,
    };
    let step = 0;
    let faceDir = entrySide === 'left' ? 1 : -1; // faces into the screen
    let lastSample = 0;
    let rectCache = null;
    let rectAt = -Infinity;
    const history = [];
    let raf = 0;
    let exitPoint = null;

    const targetRect = (now) => {
      if (now - rectAt > RECT_REFRESH_MS) {
        rectAt = now;
        const el = findCard(rootRef.current, liveRef.current.targetKey);
        const r = el ? el.getBoundingClientRect() : null;
        rectCache = r && rectIsVisible(r, window.innerWidth, window.innerHeight) ? r : null;
      }
      return rectCache;
    };

    let cardRects = [];
    let cardsAt = -Infinity;
    const cards = (now) => {
      if (now - cardsAt > RECT_REFRESH_MS) {
        cardsAt = now;
        const list = rootRef.current ? rootRef.current.querySelectorAll('[data-testid="so-card"]') : [];
        cardRects = Array.from(list).map((el) => el.getBoundingClientRect()).filter((r) => rectIsVisible(r, window.innerWidth, window.innerHeight));
      }
      return cardRects;
    };

    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      ({ w, h } = view());
      bounds = flightBounds(w, h);
      const live = liveRef.current;
      const age = now - startedAt;
      const energy = age < CHAOS_ENERGY_MS ? 'chaos' : 'haunt';

      if (live.leaving && exitPoint === null) {
        exitPoint = { x: pos.x + (pos.x < w / 2 ? -60 : 60), y: -80 };
        segment = { kind: 'exit', from: pos, to: exitPoint, duration: GHOST_EXIT_MS, arc: 0, startedAt: now };
      }
      let u = (now - segment.startedAt) / segment.duration;
      if (u >= 1 && segment.kind !== 'exit') {
        const previous = segment;
        step += 1;
        segment = {
          ...planSegment({
            rng, bounds, from: pos, step, energy, targetRect: targetRect(now), detected: live.detected, previousKind: previous.kind,
          }),
          startedAt: now,
        };
        u = 0;
      }
      const base = samplePosition(segment, u, { rect: segment.kind === 'orbit' ? targetRect(now) : null, bounds });
      // Natural float: slow vertical bob plus a small side sway, stronger when energetic.
      const amp = energy === 'chaos' ? 7 : 4;
      const bobX = Math.sin(now / 610) * amp * 0.6;
      const bobY = Math.sin(now / 430) * amp;
      let p = { x: base.x + bobX, y: base.y + bobY };
      if (segment.kind !== 'exit') {
        if (w < NARROW_WIDTH) {
          // The cards fill the width: the ghost flies up and down the screen edge, half in view, over no content.
          p = { x: entrySide === 'left' ? 0 : w, y: clamp(p.y, bounds.minY, bounds.maxY) };
        } else {
          // Slide along the cards instead of crossing their titles, badges and values.
          p = avoidRects(p, cards(now), CARD_CLEARANCE);
          p = { x: clamp(p.x, 8, w - 8), y: clamp(p.y, bounds.minY, bounds.maxY) };
        }
      }
      const dx = p.x - pos.x;
      if (Math.abs(dx) > 0.4) faceDir += ((dx < 0 ? -1 : 1) - faceDir) * 0.12;
      pos = p;
      fly.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
      face.style.transform = `scaleX(${faceDir < 0 ? -1 : 1}) rotate(${(Math.max(-1, Math.min(1, dx / 14)) * 9).toFixed(1)}deg)`;

      if (now - lastSample > TRAIL_SAMPLE_MS) {
        lastSample = now;
        history.unshift({ x: p.x, y: p.y });
        if (history.length > TRAIL_LENGTH) history.length = TRAIL_LENGTH;
        const gain = energy === 'chaos' ? 1 : 0.65;
        trailRef.current.forEach((node, i) => {
          if (!node) return;
          const q = history[i + 1];
          if (!q) { node.style.opacity = '0'; return; }
          const f = 1 - (i + 1) / (TRAIL_LENGTH + 1);
          node.style.transform = `translate3d(${q.x.toFixed(1)}px, ${q.y.toFixed(1)}px, 0) scale(${(0.35 + f * 0.75).toFixed(2)})`;
          node.style.opacity = (f * 0.55 * gain).toFixed(2);
        });
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // The loop reads liveRef for everything that can change while flying; only a new injection restarts it.
  }, [token, rootRef]);

  return (
    <div className={`so-ghost${leaving ? ' so-ghost--leaving' : ''}`}
      data-testid="so-ghost" data-target={ghost.targetKey ?? ''} data-detected={ghost.detected ? 'true' : 'false'}>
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

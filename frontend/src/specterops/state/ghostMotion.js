/**
 * Pure helpers for the Poltergeist's flight path. No React, no DOM, no clock: everything is a function of its
 * arguments, so a given seed always draws the same flight. Positions are viewport pixels (ghost centre).
 */

/** Small seeded PRNG (mulberry32). Returns a function giving numbers in [0, 1). */
export function mulberry32(seed) {
  let a = (Number(seed) >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2);

/** Flight bounds inside the viewport: the ghost centre stays this far from every edge. */
export function flightBounds(width, height, margin = 56) {
  const w = Math.max(width, margin * 2 + 1);
  const h = Math.max(height, margin * 2 + 1);
  return { minX: margin, maxX: w - margin, minY: margin + 24, maxY: h - margin };
}

/** A random point in the bounds at least `minDistance` from `from` (up to 6 tries, then the best try). */
export function pickWanderPoint(rng, bounds, from, minDistance = 160) {
  let best = null;
  for (let i = 0; i < 6; i += 1) {
    const p = {
      x: lerp(bounds.minX, bounds.maxX, rng()),
      y: lerp(bounds.minY, bounds.maxY, rng()),
    };
    const d = Math.hypot(p.x - from.x, p.y - from.y);
    if (best === null || d > best.d) best = { p, d };
    if (d >= minDistance) return p;
  }
  return best.p;
}

/** A point just outside the viewport, used for the entrance. */
export function offscreenPoint(rng, width, height) {
  const side = rng() < 0.5 ? -1 : 1;
  return { x: side < 0 ? -80 : width + 80, y: lerp(height * 0.15, height * 0.6, rng()) };
}

/** Segment length in ms. Chaos energy flies roughly twice as fast as the calm haunting pace. */
export function segmentDuration(rng, energy) {
  return energy === 'chaos' ? lerp(1100, 1800, rng()) : lerp(2200, 3400, rng());
}

/**
 * A point on the ellipse around a target rect, in the same viewport pixels. The ellipse sits just outside the
 * card, and the centre is clamped inside the flight bounds.
 */
export function orbitPoint(rect, angle, bounds, pad = 34) {
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const rx = rect.width / 2 + pad;
  const ry = rect.height / 2 + pad;
  return {
    x: clamp(cx + Math.cos(angle) * rx, bounds.minX, bounds.maxX),
    y: clamp(cy + Math.sin(angle) * ry, bounds.minY, bounds.maxY),
  };
}

/** True when a rect has size and overlaps the viewport. */
export function rectIsVisible(rect, width, height) {
  return Boolean(rect) && rect.width > 0 && rect.height > 0 &&
    rect.bottom > 0 && rect.right > 0 && rect.top < height && rect.left < width;
}

/**
 * Next flight segment. Kinds: 'wander' (to a free point), 'approach' (to the start of an orbit) and 'orbit'
 * (circle the target). `step` counts segments; the plan is wander, wander, approach, orbit, repeat, and a
 * detected failure moves the approach forward. Without a visible target every segment wanders.
 */
export function planSegment({ rng, bounds, from, step, energy, targetRect, detected, previousKind }) {
  const hasTarget = Boolean(targetRect);
  let kind = 'wander';
  if (previousKind === 'approach') kind = 'orbit';
  else if (hasTarget && ((step % 4 === 2) || (detected && previousKind !== 'orbit' && step % 2 === 0))) kind = 'approach';
  const duration = segmentDuration(rng, energy);
  if (kind === 'wander') {
    return { kind, from, to: pickWanderPoint(rng, bounds, from), duration, arc: lerp(30, 90, rng()) * (rng() < 0.5 ? -1 : 1) };
  }
  const angle0 = rng() * Math.PI * 2;
  if (kind === 'approach') {
    return { kind, from, to: orbitPoint(targetRect, angle0, bounds), duration: duration * 0.8, arc: lerp(20, 60, rng()) * (rng() < 0.5 ? -1 : 1), angle0 };
  }
  return { kind, from, to: from, duration: duration * 1.3, arc: 0, angle0: previousAngle(from, targetRect), dir: rng() < 0.5 ? -1 : 1 };
}

/** Orbit start angle that matches where the approach ended, so the circle continues from the ghost's position. */
function previousAngle(from, rect) {
  if (!rect) return 0;
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  return Math.atan2(from.y - cy, from.x - cx);
}

/** Position at progress u (0..1) of a segment. `rect` is the live target rect for orbits. */
export function samplePosition(segment, u, { rect = null, bounds } = {}) {
  const e = easeInOutCubic(clamp(u, 0, 1));
  if (segment.kind === 'orbit' && rect) {
    const angle = segment.angle0 + segment.dir * Math.PI * 2 * e;
    return orbitPoint(rect, angle, bounds);
  }
  const x = lerp(segment.from.x, segment.to.x, e);
  const y = lerp(segment.from.y, segment.to.y, e);
  if (!segment.arc) return { x, y };
  // Bow the straight line sideways so the flight curves instead of running in straight lines.
  const dx = segment.to.x - segment.from.x;
  const dy = segment.to.y - segment.from.y;
  const len = Math.hypot(dx, dy) || 1;
  const bow = Math.sin(Math.PI * clamp(u, 0, 1)) * segment.arc;
  return { x: x + (-dy / len) * bow, y: y + (dx / len) * bow };
}

/**
 * Keeps a point out of the given rects (viewport pixels). A point inside a rect, widened by `inset` on each
 * side, moves to the nearest edge of that widened rect, so the ghost slides along a card instead of crossing
 * its text. Rects are handled one after another; the motion stays continuous because the move is a projection.
 */
export function avoidRects(point, rects, inset = 0) {
  let { x, y } = point;
  for (const r of rects) {
    const left = r.left - inset;
    const right = r.right + inset;
    const top = r.top - inset;
    const bottom = r.bottom + inset;
    if (x <= left || x >= right || y <= top || y >= bottom) continue;
    const gaps = [
      [x - left, 'l'], [right - x, 'r'], [y - top, 't'], [bottom - y, 'b'],
    ].sort((a, b) => a[0] - b[0]);
    const side = gaps[0][1];
    if (side === 'l') x = left;
    else if (side === 'r') x = right;
    else if (side === 't') y = top;
    else y = bottom;
  }
  return { x, y };
}

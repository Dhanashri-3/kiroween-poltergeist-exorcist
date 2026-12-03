/**
 * Pure helpers for the Poltergeist's flight and attack. No React, no DOM, no clock: everything is a function
 * of its arguments, so a given seed always draws the same flight. Positions are viewport pixels (ghost centre).
 *
 * Phases of one ghost: enter -> roam -> windup -> dash -> impact -> retreat -> haunt.
 *   enter    flies in from the side of the screen to the middle of the dashboard
 *   roam     sweeps across the dashboard, with changes of direction and altitude
 *   windup   pulls back above the target card (only once the card is on screen)
 *   dash     accelerates into the card
 *   impact   strikes, shakes, and the strike effects play (the only moment it may cover card content)
 *   retreat  backs off to its perch above the card
 *   haunt    hovers around the perch. Calm when the Incident escalated (unresolved threat).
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
export const easeOutCubic = (t) => 1 - (1 - t) ** 3;
export const easeInCubic = (t) => t * t * t;

/** Phase lengths in ms. `roam` legs use legDuration(). */
export const PHASE_MS = Object.freeze({ enter: 1500, windup: 700, dash: 420, impact: 650, retreat: 750 });
/** The ghost sweeps this many roam legs before it winds up (when its target card is on screen). */
export const ROAM_LEGS_BEFORE_ATTACK = 2;

/** Ghost body size in px: large enough to read as a character, scaled with the viewport. */
export function ghostSize(viewportWidth) {
  return Math.round(clamp(viewportWidth * 0.085, 64, 108));
}

/**
 * Flight bounds: the ghost centre stays inside the viewport and below the navigation.
 * `top` is the lowest y the navigation covers (0 when it is not at the top of the viewport).
 */
export function flightBounds(width, height, size = 64, top = 0) {
  const half = size / 2;
  const minY = Math.max(top, 0) + half + 8;
  return {
    minX: half + 8,
    maxX: Math.max(width - half - 8, half + 9),
    minY,
    maxY: Math.max(height - half - 70, minY + 1), // leave room for the agent log pill
  };
}

/** A random point in the bounds at least `minDistance` from `from` (up to 6 tries, then the farthest try). */
export function pickWanderPoint(rng, bounds, from, minDistance = 220) {
  let best = null;
  for (let i = 0; i < 6; i += 1) {
    const p = { x: lerp(bounds.minX, bounds.maxX, rng()), y: lerp(bounds.minY, bounds.maxY, rng()) };
    const d = Math.hypot(p.x - from.x, p.y - from.y);
    if (best === null || d > best.d) best = { p, d };
    if (d >= minDistance) return p;
  }
  return best.p;
}

/** Where the ghost enters: just outside a side of the viewport, at a visible height. */
export function entryPoint(rng, width, height, size) {
  const side = rng() < 0.5 ? 'left' : 'right';
  return { side, x: side === 'left' ? -size : width + size, y: lerp(height * 0.3, height * 0.55, rng()) };
}

/** The first stop after entering: well inside the dashboard, not at its edge. */
export function enterTarget(rng, bounds, side) {
  const span = bounds.maxX - bounds.minX;
  const frac = side === 'left' ? lerp(0.25, 0.4, rng()) : lerp(0.6, 0.75, rng());
  return { x: bounds.minX + span * frac, y: lerp(bounds.minY, bounds.maxY, lerp(0.3, 0.6, rng())) };
}

/** Roam leg length in ms. Chaos energy flies roughly twice as fast as the calm haunting pace. */
export function legDuration(rng, energy) {
  return energy === 'chaos' ? lerp(1100, 1700, rng()) : lerp(2200, 3400, rng());
}

/** True when a rect has size and its centre is inside the viewport (the card can be attacked and seen). */
export function rectIsVisible(rect, width, height) {
  if (!rect || !(rect.width > 0) || !(rect.height > 0)) return false;
  const cy = rect.top + rect.height / 2;
  const cx = rect.left + rect.width / 2;
  return cy > 0 && cy < height && cx > 0 && cx < width;
}

/**
 * Where the ghost strikes: the empty part of the card's title block (right of the title and badge), so the
 * short overlap covers no value, control or badge text.
 */
export function strikePoint(rect) {
  return { x: rect.left + rect.width * 0.8, y: rect.top + rect.height * 0.3 };
}

/** The perch: above the card's top edge, centred, never under the navigation. */
export function perchPoint(rect, size, bounds) {
  return {
    x: clamp(rect.left + rect.width / 2, bounds.minX, bounds.maxX),
    y: clamp(rect.top - size * 0.55, bounds.minY, bounds.maxY),
  };
}

/** The pull-back point of the windup: up and to the side of the perch. */
export function windupPoint(perch, size, bounds, side = 1) {
  return {
    x: clamp(perch.x + side * size * 1.6, bounds.minX, bounds.maxX),
    y: clamp(perch.y - size * 0.7, bounds.minY, bounds.maxY),
  };
}

/** Slow hover offset around the perch. Threat mode is smaller and slower. */
export function hoverOffset(now, { threat = false, detected = false } = {}) {
  const rx = threat ? 34 : 70;
  const ry = threat ? 8 : 16;
  const speed = threat ? 0.7 : detected ? 1.4 : 1;
  return { x: Math.cos((now / 900) * speed) * rx, y: Math.sin((now / 650) * speed) * ry };
}

/** Shake during the impact hold. Decays to zero over the hold. */
export function impactShake(u) {
  const decay = 1 - clamp(u, 0, 1);
  return { x: Math.sin(u * 60) * 9 * decay, y: Math.cos(u * 47) * 6 * decay };
}

/**
 * Next phase. `ctx`: { hasTarget (target card on screen), attacked, legs (roam legs finished) }.
 * Only roam repeats; the attack happens once per ghost and only while the target is on screen.
 */
export function nextPhase(phase, ctx = {}) {
  switch (phase) {
    case 'enter': return 'roam';
    case 'roam':
      if (!ctx.hasTarget) return 'roam';
      if (ctx.attacked) return 'haunt';
      return (ctx.legs ?? 0) >= ROAM_LEGS_BEFORE_ATTACK ? 'windup' : 'roam';
    case 'windup': return 'dash';
    case 'dash': return 'impact';
    case 'impact': return 'retreat';
    case 'retreat': return 'haunt';
    default: return 'haunt';
  }
}

/** Point on a leg at progress u. `arc` bows the straight line sideways so flights curve. */
export function legPosition(from, to, u, arc = 0, ease = easeInOutCubic) {
  const e = ease(clamp(u, 0, 1));
  const x = lerp(from.x, to.x, e);
  const y = lerp(from.y, to.y, e);
  if (!arc) return { x, y };
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const bow = Math.sin(Math.PI * clamp(u, 0, 1)) * arc;
  return { x: x + (-dy / len) * bow, y: y + (dx / len) * bow };
}

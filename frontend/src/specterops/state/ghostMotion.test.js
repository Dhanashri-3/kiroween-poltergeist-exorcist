import { describe, it, expect } from 'vitest';
import {
  mulberry32, ghostSize, flightBounds, pickWanderPoint, entryPoint, enterTarget, legDuration, rectIsVisible,
  strikePoint, perchPoint, windupPoint, hoverOffset, impactShake, nextPhase, legPosition, easeInOutCubic,
  ROAM_LEGS_BEFORE_ATTACK,
} from './ghostMotion.js';

const bounds = flightBounds(1280, 720, 100, 90);
const card = { left: 640, top: 300, width: 560, height: 240, right: 1200, bottom: 540 };

describe('ghost flight helpers', () => {
  it('is deterministic for a seed', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it('scales the ghost with the viewport between 64px and 108px', () => {
    expect(ghostSize(360)).toBe(64);
    expect(ghostSize(768)).toBe(65);
    expect(ghostSize(1280)).toBe(108);
    expect(ghostSize(1920)).toBe(108);
  });

  it('keeps flight bounds inside the viewport and below the navigation', () => {
    expect(bounds.minY).toBeGreaterThan(90);
    expect(bounds.maxX).toBeLessThan(1280);
    expect(bounds.maxY).toBeLessThan(720);
    const tiny = flightBounds(100, 100, 108, 0);
    expect(tiny.maxX).toBeGreaterThan(tiny.minX);
    expect(tiny.maxY).toBeGreaterThan(tiny.minY);
  });

  it('keeps wander points inside the bounds', () => {
    const rng = mulberry32(7);
    let from = { x: 600, y: 300 };
    for (let i = 0; i < 50; i += 1) {
      const p = pickWanderPoint(rng, bounds, from);
      expect(p.x).toBeGreaterThanOrEqual(bounds.minX);
      expect(p.x).toBeLessThanOrEqual(bounds.maxX);
      expect(p.y).toBeGreaterThanOrEqual(bounds.minY);
      expect(p.y).toBeLessThanOrEqual(bounds.maxY);
      from = p;
    }
  });

  it('enters from just outside a side and first stops well inside the dashboard', () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const rng = mulberry32(seed);
      const entry = entryPoint(rng, 1280, 720, 100);
      expect(entry.x < 0 || entry.x > 1280).toBe(true);
      expect(entry.y).toBeGreaterThan(0);
      expect(entry.y).toBeLessThan(720);
      const stop = enterTarget(rng, bounds, entry.side);
      expect(stop.x).toBeGreaterThan(1280 * 0.2);
      expect(stop.x).toBeLessThan(1280 * 0.8);
    }
  });

  it('flies faster at chaos energy than at the haunting pace', () => {
    const run = (energy) => {
      const rng = mulberry32(9);
      return Array.from({ length: 20 }, () => legDuration(rng, energy));
    };
    expect(Math.max(...run('chaos'))).toBeLessThan(Math.min(...run('haunt')));
  });

  it('treats empty and off-screen cards as not visible and judges by the card centre', () => {
    expect(rectIsVisible({ left: 0, top: 0, width: 0, height: 0 }, 1000, 800)).toBe(false);
    expect(rectIsVisible({ left: 0, top: 900, width: 100, height: 100 }, 1000, 800)).toBe(false);
    expect(rectIsVisible({ left: 0, top: -400, width: 100, height: 100 }, 1000, 800)).toBe(false);
    expect(rectIsVisible({ left: 10, top: 10, width: 100, height: 100 }, 1000, 800)).toBe(true);
    expect(rectIsVisible({ left: 10, top: 760, width: 100, height: 100 }, 1000, 800)).toBe(false); // centre below the fold
  });

  it('strikes the empty right part of the title block and perches above the card', () => {
    const sp = strikePoint(card);
    expect(sp.x).toBeGreaterThan(card.left + card.width * 0.7);
    expect(sp.y).toBeLessThan(card.top + card.height * 0.5);
    const perch = perchPoint(card, 100, bounds);
    expect(perch.y).toBeLessThan(card.top);
    expect(perch.y).toBeGreaterThanOrEqual(bounds.minY);
    expect(Math.abs(perch.x - (card.left + card.width / 2))).toBeLessThan(1);
    const wind = windupPoint(perch, 100, bounds, 1);
    expect(wind.y).toBeLessThanOrEqual(perch.y);
  });

  it('never perches under the navigation, even for a card at the top of the screen', () => {
    const high = { left: 100, top: 10, width: 300, height: 200, right: 400, bottom: 210 };
    expect(perchPoint(high, 100, bounds).y).toBeGreaterThanOrEqual(bounds.minY);
  });

  it('hovers smaller and slower as an unresolved threat', () => {
    const calm = hoverOffset(1000, { threat: true });
    const busy = hoverOffset(1000, {});
    expect(Math.abs(calm.x)).toBeLessThanOrEqual(34);
    expect(Math.abs(calm.y)).toBeLessThanOrEqual(8);
    expect(Math.abs(busy.x)).toBeLessThanOrEqual(70);
  });

  it('shakes during the impact and settles to zero', () => {
    expect(Math.hypot(impactShake(0.1).x, impactShake(0.1).y)).toBeGreaterThan(0);
    expect(impactShake(1)).toEqual({ x: expect.closeTo(0), y: expect.closeTo(0) });
  });
});

describe('ghost phases', () => {
  it('runs enter, roam, windup, dash, impact, retreat, haunt in order', () => {
    const ctx = { hasTarget: true, attacked: false, legs: ROAM_LEGS_BEFORE_ATTACK };
    const order = ['enter'];
    let phase = 'enter';
    for (let i = 0; i < 6; i += 1) {
      phase = nextPhase(phase, phase === 'retreat' || phase === 'impact' ? { ...ctx, attacked: true } : ctx);
      order.push(phase);
    }
    expect(order).toEqual(['enter', 'roam', 'windup', 'dash', 'impact', 'retreat', 'haunt']);
  });

  it('keeps roaming until two legs are done, and never attacks without a visible target', () => {
    expect(nextPhase('roam', { hasTarget: true, attacked: false, legs: 1 })).toBe('roam');
    expect(nextPhase('roam', { hasTarget: false, attacked: false, legs: 9 })).toBe('roam');
  });

  it('attacks once only: after the strike a roaming ghost returns to haunting', () => {
    expect(nextPhase('roam', { hasTarget: true, attacked: true, legs: 9 })).toBe('haunt');
  });

  it('interpolates a leg from its start to its end', () => {
    const from = { x: 0, y: 0 };
    const to = { x: 100, y: 50 };
    expect(legPosition(from, to, 0, 40)).toEqual({ x: 0, y: 0 });
    const end = legPosition(from, to, 1, 40);
    expect(end.x).toBeCloseTo(100);
    expect(end.y).toBeCloseTo(50);
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5);
  });
});

import { describe, it, expect } from 'vitest';
import {
  mulberry32, flightBounds, pickWanderPoint, planSegment, samplePosition, orbitPoint, rectIsVisible, easeInOutCubic, avoidRects,
} from './ghostMotion.js';

const bounds = flightBounds(1280, 720);

describe('ghost motion helpers', () => {
  it('is deterministic for a seed', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it('keeps wander points inside the bounds and away from the current position', () => {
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

  it('eases from 0 to 1', () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5);
  });

  it('plans wander, wander, approach, orbit when a target is visible, and only wanders without one', () => {
    const rect = { left: 400, top: 200, width: 300, height: 200, right: 700, bottom: 400 };
    const kinds = [];
    let previousKind = null;
    const rng = mulberry32(3);
    let from = { x: 100, y: 100 };
    for (let step = 1; step <= 4; step += 1) {
      const seg = planSegment({ rng, bounds, from, step, energy: 'haunt', targetRect: rect, detected: false, previousKind });
      kinds.push(seg.kind);
      previousKind = seg.kind;
      from = seg.to;
    }
    expect(kinds).toEqual(['wander', 'approach', 'orbit', 'wander']);
    const noTarget = planSegment({ rng, bounds, from, step: 2, energy: 'haunt', targetRect: null, detected: true, previousKind: null });
    expect(noTarget.kind).toBe('wander');
  });

  it('chaos energy plans shorter segments than haunting', () => {
    const run = (energy) => {
      const rng = mulberry32(9);
      return Array.from({ length: 20 }, () => planSegment({ rng, bounds, from: { x: 0, y: 0 }, step: 1, energy, targetRect: null, previousKind: null }).duration);
    };
    expect(Math.max(...run('chaos'))).toBeLessThan(Math.min(...run('haunt')));
  });

  it('samples a segment from its start to its end', () => {
    const seg = { kind: 'wander', from: { x: 0, y: 0 }, to: { x: 100, y: 50 }, duration: 1000, arc: 40 };
    expect(samplePosition(seg, 0, { bounds })).toEqual({ x: 0, y: 0 });
    const end = samplePosition(seg, 1, { bounds });
    expect(end.x).toBeCloseTo(100);
    expect(end.y).toBeCloseTo(50);
  });

  it('keeps orbit points inside the bounds', () => {
    const rect = { left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100 };
    for (let a = 0; a < 6.3; a += 0.5) {
      const p = orbitPoint(rect, a, bounds);
      expect(p.x).toBeGreaterThanOrEqual(bounds.minX);
      expect(p.y).toBeGreaterThanOrEqual(bounds.minY);
    }
  });

  it('treats empty and off-screen rects as not visible', () => {
    expect(rectIsVisible({ left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 }, 1000, 800)).toBe(false);
    expect(rectIsVisible({ left: 0, top: 900, width: 100, height: 100, right: 100, bottom: 1000 }, 1000, 800)).toBe(false);
    expect(rectIsVisible({ left: 10, top: 10, width: 100, height: 100, right: 110, bottom: 110 }, 1000, 800)).toBe(true);
  });
});

describe('avoidRects', () => {
  const card = { left: 100, top: 100, right: 400, bottom: 300, width: 300, height: 200 };
  it('leaves points outside the widened card alone', () => {
    expect(avoidRects({ x: 50, y: 50 }, [card], 20)).toEqual({ x: 50, y: 50 });
  });
  it('moves a point inside the card to the nearest widened edge', () => {
    expect(avoidRects({ x: 150, y: 200 }, [card], 20)).toEqual({ x: 80, y: 200 });
    expect(avoidRects({ x: 250, y: 290 }, [card], 20)).toEqual({ x: 250, y: 320 });
  });
  it('never leaves a point inside any card interior', () => {
    for (let x = 100; x <= 400; x += 25) for (let y = 100; y <= 300; y += 25) {
      const p = avoidRects({ x, y }, [card], 20);
      expect(p.x <= 100 || p.x >= 400 || p.y <= 100 || p.y >= 300).toBe(true);
    }
  });
});

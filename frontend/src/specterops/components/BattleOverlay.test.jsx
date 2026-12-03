import { describe, it, expect, afterEach, vi } from 'vitest';
import React, { useRef } from 'react';
import { render, screen, cleanup, act } from '@testing-library/react';
import BattleOverlay from './BattleOverlay.jsx';
import MeshCard from './MeshCard.jsx';
import { deriveMeshView } from '../state/meshView.js';
import { EMPTY_SCENE } from '../state/battleScene.js';

const ghostScene = (targetKey = 'button') => ({
  ...EMPTY_SCENE, ghost: { targetKey, token: 1, detected: false, threat: false },
});

/** A shell stand-in: a root holding one card whose rect the test controls. */
function Harness({ scene, rect, reducedMotion = false, onHit }) {
  const rootRef = useRef(null);
  return (
    <div ref={rootRef}>
      <article data-testid="so-card" data-key="button"
        ref={(el) => { if (el) el.getBoundingClientRect = () => ({ ...rect, right: rect.left + rect.width, bottom: rect.top + rect.height }); }} />
      <BattleOverlay scene={scene} rootRef={rootRef} reducedMotion={reducedMotion} onHit={onHit} />
    </div>
  );
}

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('off-screen chip', () => {
  const below = { left: 20, top: 5000, width: 300, height: 200 };
  const above = { left: 20, top: -900, width: 300, height: 200 };
  const visible = { left: 20, top: 200, width: 300, height: 200 };

  it('names the affected card with a down arrow when it is below the viewport', () => {
    render(<Harness scene={ghostScene()} rect={below} />);
    const chip = screen.getByTestId('so-offscreen-chip');
    expect(chip.textContent).toBe('EDGE FIREWALL \u2193');
    expect(chip.getAttribute('data-dir')).toBe('down');
  });

  it('uses an up arrow when the card is above the viewport', () => {
    render(<Harness scene={ghostScene()} rect={above} />);
    expect(screen.getByTestId('so-offscreen-chip').textContent).toBe('EDGE FIREWALL \u2191');
  });

  it('shows no chip while the card is on screen, and never scrolls the page', () => {
    const scrollTo = vi.fn();
    window.scrollTo = scrollTo;
    const into = vi.fn();
    Element.prototype.scrollIntoView = into;
    render(<Harness scene={ghostScene()} rect={visible} />);
    expect(screen.queryByTestId('so-offscreen-chip')).toBeNull();
    render(<Harness scene={ghostScene()} rect={below} />);
    expect(scrollTo).not.toHaveBeenCalled();
    expect(into).not.toHaveBeenCalled();
  });

  it('still shows the chip under reduced motion, with no moving effects', () => {
    render(<Harness scene={ghostScene()} rect={below} reducedMotion />);
    expect(screen.getByTestId('so-offscreen-chip')).toBeTruthy();
    expect(screen.queryByTestId('so-ghost')).toBeNull();
  });

  it('draws nothing when there is no live battle', () => {
    render(<Harness scene={EMPTY_SCENE} rect={below} />);
    expect(screen.queryByTestId('so-battle')).toBeNull();
  });
});

describe('ghost on screen', () => {
  it('mounts the ghost for a live scene and reports no strike before it arrives', () => {
    const onHit = vi.fn();
    render(<Harness scene={ghostScene()} rect={{ left: 20, top: 200, width: 300, height: 200 }} onHit={onHit} />);
    expect(screen.getByTestId('so-ghost')).toBeTruthy();
    expect(onHit).not.toHaveBeenCalled();
    expect(screen.queryByTestId('so-impact')).toBeNull();
  });

  it('keeps the escalation threat ghost without a timeout flag', () => {
    const scene = { ...EMPTY_SCENE, ghost: { targetKey: 'button', token: 1, detected: true, threat: true } };
    render(<Harness scene={scene} rect={{ left: 20, top: 200, width: 300, height: 200 }} />);
    expect(screen.getByTestId('so-ghost').getAttribute('data-threat')).toBe('true');
  });
});

describe('card hit effect', () => {
  const view = deriveMeshView({ health: null, incidents: [] }).cards[0];

  it('plays the hit effect only for a strike token, and alternates classes so each strike replays', () => {
    const { rerender } = render(<MeshCard view={view} />);
    expect(screen.queryByTestId('so-hit')).toBeNull();
    rerender(<MeshCard view={view} hitToken={101} />);
    expect(screen.getByTestId('so-hit')).toBeTruthy();
    expect(screen.getByTestId('so-card').className).toContain('so-card--hit-a');
    rerender(<MeshCard view={view} hitToken={102} />);
    expect(screen.getByTestId('so-card').className).toContain('so-card--hit-b');
  });

  it('does not change the lasting health or badge: failure state comes only from real data', () => {
    render(<MeshCard view={view} hitToken={101} />);
    expect(screen.getByTestId('so-card').getAttribute('data-health')).toBe(view.health.state);
    expect(screen.getByTestId('so-card-badge').getAttribute('data-tone')).toBe(view.badge.tone);
    expect(act).toBeTruthy();
  });
});

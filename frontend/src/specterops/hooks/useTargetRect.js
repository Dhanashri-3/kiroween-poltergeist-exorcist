import { useEffect, useState } from 'react';
import { CARD_KEYS } from '../state/meshView.js';

/** The Defense Mesh card element for a key, or null. Only known card keys are looked up. */
export function findCard(root, key) {
  if (!root || !CARD_KEYS.includes(key)) return null;
  return root.querySelector(`[data-testid="so-card"][data-key="${key}"]`);
}

const same = (a, b) => a && b && ['left', 'top', 'width', 'height'].every((k) => Math.abs(a[k] - b[k]) < 0.5);
const snapshot = (r) => ({ left: r.left, top: r.top, width: r.width, height: r.height, right: r.right, bottom: r.bottom });

/**
 * Viewport rect of a Defense Mesh card, kept current while `active`. Updates are batched to one per animation
 * frame and fire only on scroll, resize or a size change of the card, so an idle overlay does no work.
 */
export function useTargetRect(rootRef, key, active) {
  const [rect, setRect] = useState(null);
  useEffect(() => {
    const root = rootRef.current;
    const el = active ? findCard(root, key) : null;
    if (!el) { setRect(null); return undefined; }
    let frame = 0;
    const read = () => {
      frame = 0;
      const next = snapshot(el.getBoundingClientRect());
      setRect((prev) => (same(prev, next) ? prev : next));
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(read); };
    read();
    window.addEventListener('scroll', schedule, { passive: true, capture: true });
    window.addEventListener('resize', schedule, { passive: true });
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null;
    observer?.observe(el);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule, { capture: true });
      window.removeEventListener('resize', schedule);
      observer?.disconnect();
    };
  }, [rootRef, key, active]);
  return rect;
}

export default useTargetRect;

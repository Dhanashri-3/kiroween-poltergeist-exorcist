import { useEffect, useState } from 'react';
import PoltergeistGhost, { GHOST_EXIT_MS } from './PoltergeistGhost.jsx';
import HolyLight from './HolyLight.jsx';
import { GHOST_MAX_MS } from '../hooks/useBattleDisplay.js';

/**
 * Click-through layer for the cinematic battle. It draws only what the genuine battle scene says:
 * the flying ghost while `scene.ghost` is set, the holy light while `scene.holy` is set. It renders nothing
 * under reduced motion; the cards then carry the static alternatives.
 *
 * Props: scene (see state/battleScene.js, after useBattleDisplay), rootRef (shell root), reducedMotion.
 */
export default function BattleOverlay({ scene, rootRef, reducedMotion = false }) {
  const ghost = scene?.ghost ?? null;
  const holy = scene?.holy ?? null;

  // Keep the ghost mounted for its exit, and fly it away if no new Event has come for GHOST_MAX_MS.
  const [shown, setShown] = useState(null); // { ghost, leaving }
  const ghostKey = ghost ? `${ghost.token}:${ghost.targetKey}:${ghost.detected}` : null;
  const [expiredKey, setExpiredKey] = useState(null);

  useEffect(() => {
    if (ghostKey === null) return undefined;
    const timer = setTimeout(() => setExpiredKey(ghostKey), GHOST_MAX_MS);
    return () => clearTimeout(timer);
  }, [ghostKey]);

  const active = ghost !== null && expiredKey !== ghostKey && !reducedMotion;
  useEffect(() => {
    if (active) { setShown({ ghost, leaving: false }); return; }
    setShown((s) => (s && !s.leaving ? { ...s, leaving: true } : s));
    // `ghost` content is covered by ghostKey; the object itself may change identity without meaning.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, ghostKey]);

  const leaving = shown?.leaving === true;
  useEffect(() => {
    if (!leaving) return undefined;
    const timer = setTimeout(() => setShown(null), GHOST_EXIT_MS + 100);
    return () => clearTimeout(timer);
  }, [leaving]);

  if (reducedMotion || (!shown && !holy)) return null; // nothing live: no element at all
  return (
    <div className="so-battle" aria-hidden="true" data-testid="so-battle">
      {shown ? (
        <PoltergeistGhost key={shown.ghost.token} ghost={active ? ghost : shown.ghost} rootRef={rootRef} leaving={leaving} />
      ) : null}
      {holy ? <HolyLight key={`${holy.incidentId}:${holy.token}`} holy={holy} rootRef={rootRef} /> : null}
    </div>
  );
}

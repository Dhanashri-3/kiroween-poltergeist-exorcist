import { useCallback, useEffect, useRef, useState } from 'react';
import PoltergeistGhost, { GHOST_EXIT_MS } from './PoltergeistGhost.jsx';
import HolyLight from './HolyLight.jsx';
import AttackImpact, { IMPACT_MS } from './AttackImpact.jsx';
import { GHOST_MAX_MS } from '../hooks/useBattleDisplay.js';
import { useTargetRect } from '../hooks/useTargetRect.js';
import { MESH_CARDS } from '../state/meshView.js';

const CUT_MS = 1600;

/** Name of a Defense Mesh card for the off-screen chip. */
const nameOf = (key) => (MESH_CARDS.find((c) => c.key === key)?.name ?? key).toUpperCase();

/**
 * Click-through layer for the cinematic battle. It draws only what the genuine battle scene says:
 *   - the flying ghost, its strike and the card's hit effect while `scene.ghost` is set
 *   - the Exorcist, the golden beam and the salvation burst while `scene.holy` is set
 *   - a short interruption (beam cut, Exorcist flickers out) when a rollback or escalation ends healing
 *   - a chip at the screen edge naming the affected card whenever that card is outside the viewport.
 *     The page never scrolls by itself.
 * Under reduced motion only the chip is drawn; the cards carry the static alternatives.
 *
 * Props: scene (see state/battleScene.js, after useBattleDisplay), rootRef (shell root), reducedMotion,
 * onHit({ key, id }) (called when the ghost lands its strike, so the card can play its hit effect).
 */
export default function BattleOverlay({ scene, rootRef, reducedMotion = false, onHit }) {
  const ghost = scene?.ghost ?? null;
  const holy = scene?.holy ?? null;
  const warning = scene?.warning ?? null;

  // Keep the ghost mounted for its exit, and fly it away if no new Event has come for GHOST_MAX_MS
  // (an escalated Incident keeps its ghost as an unresolved threat: no timeout).
  const [shown, setShown] = useState(null); // { ghost, leaving }
  const ghostKey = ghost ? `${ghost.token}:${ghost.targetKey}:${ghost.detected}:${ghost.threat}` : null;
  const [expiredKey, setExpiredKey] = useState(null);
  const threat = ghost?.threat === true;

  useEffect(() => {
    if (ghostKey === null || threat) return undefined;
    const timer = setTimeout(() => setExpiredKey(ghostKey), GHOST_MAX_MS);
    return () => clearTimeout(timer);
  }, [ghostKey, threat]);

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

  // The strike: one impact effect per landing, removed after IMPACT_MS.
  const [impact, setImpact] = useState(null);
  const impactId = useRef(0);
  const onHitRef = useRef(onHit);
  onHitRef.current = onHit;
  const onImpact = useCallback(({ key, token, x, y }) => {
    impactId.current += 1;
    const id = Number(token) * 100 + impactId.current;
    setImpact({ id, x, y, key });
    if (typeof onHitRef.current === 'function') onHitRef.current({ key, id });
  }, []);
  useEffect(() => {
    if (!impact) return undefined;
    const timer = setTimeout(() => setImpact(null), IMPACT_MS);
    return () => clearTimeout(timer);
  }, [impact]);

  // Healing interrupted by a genuine rollback or escalation: show the cut once, then nothing.
  const lastHoly = useRef(null);
  const [cut, setCut] = useState(null);
  useEffect(() => {
    if (holy) { lastHoly.current = holy; setCut(null); return; }
    const prev = lastHoly.current;
    lastHoly.current = null;
    if (prev && prev.stage !== 'recovered' && warning && warning.targetKey === prev.targetKey) {
      setCut({ holy: { ...prev, stage: 'interrupted' }, reason: warning.kind, id: warning.token });
    }
  }, [holy, warning]);
  useEffect(() => {
    if (!cut) return undefined;
    const timer = setTimeout(() => setCut(null), CUT_MS);
    return () => clearTimeout(timer);
  }, [cut]);

  // Off-screen chip: the affected card, when its centre is above or below the viewport.
  const chipKey = holy?.targetKey ?? warning?.targetKey ?? ghost?.targetKey ?? null;
  const chipRect = useTargetRect(rootRef, chipKey, chipKey !== null);
  let chip = null;
  if (chipRect && chipRect.width > 0) {
    const centre = chipRect.top + chipRect.height / 2;
    if (centre < 0) chip = { dir: 'up', label: `${nameOf(chipKey)} \u2191` };
    else if (centre > window.innerHeight) chip = { dir: 'down', label: `${nameOf(chipKey)} \u2193` };
  }

  const fx = !reducedMotion && (shown || holy || cut || impact);
  if (!fx && !chip) return null;
  return (
    <div className="so-battle" aria-hidden="true" data-testid="so-battle">
      {!reducedMotion && holy && holy.stage === 'recovered' ? <div className="so-battle__wash" data-testid="so-wash" /> : null}
      {!reducedMotion && shown ? (
        <PoltergeistGhost key={shown.ghost.token} ghost={active ? ghost : shown.ghost} rootRef={rootRef}
          leaving={leaving} onImpact={onImpact} />
      ) : null}
      {!reducedMotion && impact ? <AttackImpact key={impact.id} id={impact.id} x={impact.x} y={impact.y} /> : null}
      {!reducedMotion && holy ? <HolyLight key={`${holy.incidentId}:${holy.token}`} holy={holy} rootRef={rootRef} /> : null}
      {!reducedMotion && !holy && cut ? <HolyLight key={`cut:${cut.id}`} holy={cut.holy} rootRef={rootRef} reason={cut.reason} /> : null}
      {chip ? (
        <div className={`so-battle__chip so-battle__chip--${chip.dir}`} data-testid="so-offscreen-chip" data-dir={chip.dir}>
          {chip.label}
        </div>
      ) : null}
    </div>
  );
}

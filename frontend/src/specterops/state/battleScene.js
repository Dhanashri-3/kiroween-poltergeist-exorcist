import { CARD_KEYS } from './meshView.js';

/**
 * Battle scene derived from genuine Events (cinematic ghost and holy-light phase). Pure: no React, no I/O.
 *
 * Only Events with seq > watermark count; history never replays. With watermark null nothing is live.
 * Every field comes from an Event that was received, plus the reducer outcome for `recovered`:
 *
 *   ghost    { targetKey|null, token, detected }   the Poltergeist. Starts at a live `chaos.injection`
 *            (token = its seq; targetKey is payload.targetComponent when it is a Defense Mesh key).
 *            `detected` turns true at a `detection` Event for the same check. It ends at `reset`, at a
 *            `cleared` Event for its check, or at a terminal `incident.state` (recovered / escalated).
 *   holy     { targetKey, incidentId, token, stage }   the Exorcist. Stages:
 *              scan      diagnosis Event, or incident.state investigating / planned
 *              repair    repair Event, or incident.state repairing / verifying
 *              verify    verification Event with overall = pass (stable pulse; NOT a recovery claim)
 *              recovered incident.state -> recovered AND reducer outcome `recovered` (passing verification)
 *            A `recovered` state without that outcome stops the holy light and shows nothing.
 *   warning  { kind: 'rollback' | 'escalation', targetKey, token }   rollback / escalation Events.
 *            Healing stops when one arrives. A rollback warning ends when the next attempt starts.
 *
 * The component of an Incident comes from the API record (`incidents[].component`), as in liveEffects.js.
 * incidents: [{ incidentId, component, outcome }] as passed to deriveMeshView.
 */
const TERMINAL = new Set(['recovered', 'escalated']);
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const cardKey = (v) => (typeof v === 'string' && CARD_KEYS.includes(v) ? v : null);

export const EMPTY_SCENE = Object.freeze({ ghost: null, holy: null, warning: null });

export function deriveBattleScene({ events = [], watermark = null, incidents = [] } = {}) {
  if (!Number.isInteger(watermark)) return EMPTY_SCENE;
  const byId = new Map();
  for (const i of Array.isArray(incidents) ? incidents : []) {
    if (isObject(i) && typeof i.incidentId === 'string') byId.set(i.incidentId, i);
  }
  const live = (Array.isArray(events) ? events : []).filter((e) => isObject(e) && Number.isInteger(e.seq) && e.seq > watermark);

  let ghost = null;
  let holy = null;
  let warning = null;

  const setHoly = (e, key, stage) => {
    if (!key) return;
    if (warning && warning.kind === 'rollback') warning = null; // a new attempt supersedes the rollback warning
    const same = holy && holy.incidentId === e.incidentId && holy.targetKey === key;
    holy = { targetKey: key, incidentId: e.incidentId, token: same ? holy.token : e.seq, stage };
  };
  const setWarning = (e, kind, key) => {
    holy = null;
    const same = warning && warning.kind === kind && warning.targetKey === key;
    warning = { kind, targetKey: key, token: same ? warning.token : e.seq };
  };
  const endGhostFor = (key) => {
    if (ghost && (ghost.targetKey === null || ghost.targetKey === key)) ghost = null;
  };

  for (const e of live) {
    const p = isObject(e.payload) ? e.payload : {};
    const incident = typeof e.incidentId === 'string' ? byId.get(e.incidentId) : undefined;
    const key = cardKey(incident?.component);
    switch (e.type) {
      case 'chaos.injection':
        ghost = { targetKey: cardKey(p.targetComponent), token: e.seq, detected: false };
        holy = null;
        warning = null;
        break;
      case 'reset':
        ghost = null;
        holy = null;
        warning = null;
        break;
      case 'detection': {
        const check = cardKey(p.failingComponent) ?? cardKey(p.check);
        if (ghost && check && (ghost.targetKey === null || ghost.targetKey === check)) {
          ghost = { ...ghost, targetKey: check, detected: true };
        }
        break;
      }
      case 'cleared': {
        const check = cardKey(p.check);
        if (ghost && check && ghost.targetKey === check) ghost = null;
        break;
      }
      case 'diagnosis':
        setHoly(e, key, 'scan');
        break;
      case 'repair':
        setHoly(e, key, 'repair');
        break;
      case 'verification':
        if (p.overall === 'pass') setHoly(e, key, 'verify');
        break;
      case 'rollback':
        if (key) setWarning(e, 'rollback', key);
        break;
      case 'escalation':
        if (key) setWarning(e, 'escalation', key);
        break;
      case 'incident.state': {
        const to = p.to;
        if (to === 'investigating' || to === 'planned') setHoly(e, key, 'scan');
        else if (to === 'repairing' || to === 'verifying') {
          if (!(holy && holy.stage === 'verify' && holy.incidentId === e.incidentId)) setHoly(e, key, 'repair');
        } else if (to === 'rolled_back') {
          if (key) setWarning(e, 'rollback', key);
        } else if (TERMINAL.has(to)) {
          endGhostFor(key);
          if (to === 'recovered') {
            if (incident?.outcome === 'recovered' && key) setHoly(e, key, 'recovered');
            else holy = null; // an unverified recovery claim never animates as healed
          } else if (key) {
            setWarning(e, 'escalation', key);
          } else {
            holy = null;
          }
        }
        break;
      }
      default:
        break;
    }
  }
  if (!ghost && !holy && !warning) return EMPTY_SCENE;
  return { ghost, holy, warning };
}

/** Short text for the static card label. The recovered text appears only for the authoritative stage. */
export const BATTLE_LABELS = Object.freeze({
  haunted: 'Poltergeist is haunting this check',
  scanning: 'Exorcist is scanning for the cause',
  healing: 'Exorcist is repairing',
  verifying: 'Verification passed. Waiting for recovery.',
  recovered: 'Recovery verified',
  rollback: 'Rollback: the repair was undone',
  escalation: 'Escalated: needs human review',
});

const HOLY_KIND = Object.freeze({ scan: 'scanning', repair: 'healing', verify: 'verifying', recovered: 'recovered' });

/**
 * What one Defense Mesh card should show: { kind, emphasized } or null.
 * Priority: warning, then holy light, then the ghost.
 */
export function battleForCard(scene, key) {
  if (!scene) return null;
  if (scene.warning && scene.warning.targetKey === key) return { kind: scene.warning.kind, emphasized: false };
  if (scene.holy && scene.holy.targetKey === key) return { kind: HOLY_KIND[scene.holy.stage], emphasized: false };
  if (scene.ghost && scene.ghost.targetKey === key) return { kind: 'haunted', emphasized: scene.ghost.detected === true };
  return null;
}

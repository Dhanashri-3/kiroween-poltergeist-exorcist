import { CARD_KEYS } from './meshView.js';

/**
 * Battle scene derived from genuine Events (cinematic ghost and holy-light phase). Pure: no React, no I/O.
 *
 * Only Events with seq > watermark count; history never replays. With watermark null nothing is live.
 * Every field comes from an Event that was received, plus the reducer outcome for `recovered`:
 *
 *   ghost    { targetKey|null, token, detected, threat }   the Poltergeist. Starts at a live `chaos.injection`
 *            (token = its seq; targetKey is payload.targetComponent when it is a Defense Mesh key).
 *            `detected` turns true at a `detection` Event for the same check. `threat` turns true when the
 *            Incident of that component escalates: the ghost then stays as an unresolved threat. It ends at
 *            `reset`, at a `cleared` Event for its check, at a new injection, or when recovery is authoritative.
 *   holy     { targetKey, incidentId, token, stage, say }   the Exorcist. Stages:
 *              scan      diagnosis Event, or incident.state investigating / planned
 *              repair    repair Event, or incident.state repairing / verifying
 *              verify    verification Event with overall = pass (stable pulse; NOT a recovery claim)
 *              recovered incident.state -> recovered AND reducer outcome `recovered` (passing verification)
 *            `say` is { text, source } copied from the diagnosis Event payload (source stays as reported,
 *            for example `rule_based`; it is null when the payload has none).
 *            A `recovered` state without that outcome stops the holy light and shows nothing.
 *   warning  { kind: 'rollback' | 'escalation', targetKey, token }   rollback / escalation Events.
 *            Healing stops when one arrives. A rollback warning ends when the next attempt starts.
 *
 * The component of an Incident comes from the API record (`incidents[].component`), as in liveEffects.js.
 * incidents: [{ incidentId, component, outcome }] as passed to deriveMeshView.
 */
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const cardKey = (v) => (typeof v === 'string' && CARD_KEYS.includes(v) ? v : null);
const SAY_MAX = 160;

export const EMPTY_SCENE = Object.freeze({ ghost: null, holy: null, warning: null });

/** What the Exorcist announces for a diagnosis Event. Only payload facts; nothing is added. */
function sayFrom(payload) {
  if (!isObject(payload) || typeof payload.ref === 'string') return null; // omitted payload
  const root = isObject(payload.diagnosis) && typeof payload.diagnosis.rootCause === 'string' ? payload.diagnosis.rootCause.trim() : '';
  const text = root === '' ? 'Diagnosis recorded.' : (root.length > SAY_MAX ? `${root.slice(0, SAY_MAX - 1)}…` : root);
  const source = typeof payload.source === 'string' && payload.source !== '' ? payload.source : null;
  return { text, source };
}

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

  const setHoly = (e, key, stage, say) => {
    if (!key) return;
    if (warning && warning.kind === 'rollback') warning = null; // a new attempt supersedes the rollback warning
    const same = holy && holy.incidentId === e.incidentId && holy.targetKey === key;
    holy = {
      targetKey: key,
      incidentId: e.incidentId,
      token: same ? holy.token : e.seq,
      stage,
      say: say ?? (same ? holy.say : null),
    };
  };
  const setWarning = (e, kind, key) => {
    holy = null;
    const same = warning && warning.kind === kind && warning.targetKey === key;
    warning = { kind, targetKey: key, token: same ? warning.token : e.seq };
    if (kind === 'escalation' && ghost && (ghost.targetKey === null || ghost.targetKey === key)) {
      ghost = { ...ghost, targetKey: key, detected: true, threat: true }; // the failure is unresolved: the ghost stays
    }
  };

  for (const e of live) {
    const p = isObject(e.payload) ? e.payload : {};
    const incident = typeof e.incidentId === 'string' ? byId.get(e.incidentId) : undefined;
    const key = cardKey(incident?.component);
    switch (e.type) {
      case 'chaos.injection':
        ghost = { targetKey: cardKey(p.targetComponent), token: e.seq, detected: false, threat: false };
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
        setHoly(e, key, 'scan', sayFrom(p));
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
        } else if (to === 'recovered') {
          if (ghost && (ghost.targetKey === null || ghost.targetKey === key)) ghost = null;
          if (incident?.outcome === 'recovered' && key) setHoly(e, key, 'recovered');
          else holy = null; // an unverified recovery claim never animates as healed
        } else if (to === 'escalated') {
          if (key) setWarning(e, 'escalation', key);
          else holy = null;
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
  struck: 'Poltergeist strike injected. Waiting for detection.',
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
  if (scene.ghost && scene.ghost.targetKey === key) {
    return scene.ghost.detected ? { kind: 'haunted', emphasized: true } : { kind: 'struck', emphasized: false };
  }
  return null;
}

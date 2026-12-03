/**
 * Plain-English title and detail for one Event, for the Dashboard timeline. Pure: no React, no I/O.
 *
 * Each sentence says only what the Event itself records. Unknown types, values or reasons get a neutral
 * sentence; the original type and payload stay available in the timeline's Technical details.
 * `outcomeFor(incidentId)` (optional) is the reducer outcome, used only so a `recovered` state without a
 * passing verification is never described as a confirmed recovery.
 */
import { omittedPayloadBytes } from '../state/dashboardViews.js';
// agentLog.js imports this module too; only call-time use of actorForEvent keeps the cycle safe.
import { actorForEvent } from '../specterops/state/agentLog.js';
import {
  componentPhrase, planSummary, verificationSummary, escalationReasonText, rollbackSummary,
} from './incidentText.js';

const str = (v) => (typeof v === 'string' && v !== '' ? v : null);
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Health check names (backend/src/contracts/common.js COMPONENT_IDS) plus the whole-app scope. */
const KNOWN_COMPONENTS = new Set(['button', 'layout', 'dataPanel', 'card', 'app']);
const knownComponent = (v) => (str(v) && KNOWN_COMPONENTS.has(v) ? v : null);

const ACTOR_LABELS = Object.freeze({ POLTERGEIST: 'Poltergeist', EXORCIST: 'Exorcist', SYSTEM: 'System' });

export function actorLabel(event) {
  return ACTOR_LABELS[actorForEvent(event)] ?? 'System';
}

const STAGES = Object.freeze({
  diagnosis: 'while finding the cause',
  plan: 'while planning the repair',
  snapshot: 'while saving a backup copy',
  repair: 'while applying the repair',
  verification: 'while checking the repair',
});
const during = (stage) => (STAGES[str(stage)] ? ` ${STAGES[stage]}` : '');

const STATE_TEXT = Object.freeze({
  detected: ['Incident opened', 'The system opened an incident for this problem.'],
  investigating: ['Looking for the cause', 'The Exorcist started looking for the cause.'],
  planned: ['Repair planned', 'A repair plan is ready and waits for the safety check.'],
  repairing: ['Applying the repair', 'The repair is being applied.'],
  verifying: ['Checking the repair', 'The repair was applied and is now being checked.'],
  rolled_back: ['Repair undone', 'The incident moved to "repair undone". It is not counted as fixed.'],
  escalated: ['Handed to a person', 'The automatic repair stopped. A person needs to review this problem.'],
});

/** Returns { title, detail } in plain English. `detail` may be null. */
export function describeTimelineEvent(event, { outcomeFor } = {}) {
  if (!isObject(event)) return { title: 'Unreadable event', detail: null };
  const p = isObject(event.payload) ? event.payload : {};
  if (omittedPayloadBytes(event.payload) !== null) {
    return { title: 'Event recorded', detail: 'The details of this event were too large to show here.' };
  }
  switch (event.type) {
    case 'chaos.selection':
      return { title: 'Test failure chosen', detail: 'The Poltergeist picked one of the approved test failures to try.' };
    case 'chaos.injection': {
      const target = knownComponent(p.targetComponent);
      return {
        title: 'Controlled failure introduced',
        detail: target
          ? `The Poltergeist deliberately broke ${componentPhrase(target)} on the test website.`
          : 'The Poltergeist deliberately broke a part of the test website.',
      };
    }
    case 'chaos.rejected':
      return {
        title: 'Chaos request refused',
        detail: p.reason === 'incident_non_terminal'
          ? 'Another problem is still being handled, so no new failure was introduced.'
          : 'No new failure was introduced. The recorded reason is in the technical details.',
      };
    case 'detection': {
      const c = knownComponent(p.check) ?? knownComponent(p.failingComponent) ?? knownComponent(event.component);
      return {
        title: 'Problem detected',
        detail: c
          ? `An automatic health check found that ${componentPhrase(c)} was not working.`
          : 'An automatic health check found a problem.',
      };
    }
    case 'transient': {
      const c = knownComponent(p.check) ?? knownComponent(event.component);
      return {
        title: 'Brief glitch',
        detail: `A health check failed once${c ? ` for ${componentPhrase(c)}` : ''}. No incident was opened.`,
      };
    }
    case 'cleared': {
      const c = knownComponent(p.check) ?? knownComponent(event.component);
      return { title: 'Health check passing again', detail: `${c ? componentPhrase(c).replace(/^the/, 'The') : 'A part'} passed its health check again.` };
    }
    case 'incident.state': {
      const to = str(p.to);
      if (to === 'recovered') {
        const incident = str(event.incidentId);
        const outcome = typeof outcomeFor === 'function' && incident ? outcomeFor(incident) : null;
        const verified = typeof outcome === 'string' ? outcome === 'recovered' : null;
        if (verified === true) return { title: 'Marked as restored', detail: 'The incident was closed as fixed, backed by a passing repair check.' };
        if (verified === false) {
          return { title: 'Marked as restored (not verified)', detail: 'No passing repair check was recorded, so this is not counted as restored.' };
        }
        return { title: 'Marked as restored', detail: 'The incident status changed to restored.' };
      }
      const known = STATE_TEXT[to];
      return known ? { title: known[0], detail: known[1] } : { title: 'Incident status changed', detail: null };
    }
    case 'diagnosis': {
      const note = p.source === 'rule_based' ? ' This came from pre-written repair rules.' : '';
      if (p.status === 'accepted') return { title: 'Cause identified', detail: `The Exorcist identified a likely cause.${note}` };
      if (p.status === 'inconclusive') return { title: 'Cause unclear', detail: `The cause could not be identified with enough confidence.${note}` };
      if (p.status === 'rejected') return { title: 'Proposed cause rejected', detail: `A proposed cause failed validation and was not used.${note}` };
      return { title: 'Diagnosis recorded', detail: note.trim() || null };
    }
    case 'plan':
      return { title: p.rejected === true ? 'Repair plan rejected' : 'Repair planned', detail: planSummary(p) };
    case 'gate':
      if (p.decision === 'approved') return { title: 'Safety check passed', detail: 'The safety check approved the repair before it was applied.' };
      if (p.decision === 'rejected') return { title: 'Safety check blocked the repair', detail: 'The repair was not applied.' };
      return { title: 'Safety check recorded', detail: null };
    case 'repair':
      return {
        title: 'Repair written',
        detail: str(p.snapshotId)
          ? 'A backup copy was saved, then the change was written to the file.'
          : 'A change was written to the file.',
      };
    case 'verification': {
      const v = verificationSummary(p);
      return { title: v.headline.replace(/\.$/, ''), detail: v.counts };
    }
    case 'rollback':
      return { title: 'Undoing the repair', detail: rollbackSummary(p) };
    case 'escalation':
      return { title: 'Handed to a person', detail: escalationReasonText(p.reason) };
    case 'recovery':
      return {
        title: 'Recovery confirmed',
        detail: Number.isInteger(p.healthyChecks)
          ? `After the passing repair check, ${p.healthyChecks} health checks in a row also passed.`
          : 'Recovery was confirmed after a passing repair check.',
      };
    case 'battle_result':
      return { title: 'Round result recorded', detail: 'Results are shown only from verified incident status.' };
    case 'reset':
      return { title: 'Test website reset', detail: 'The test website was put back to its saved starting version.' };
    case 'security':
      return {
        title: 'File change blocked',
        detail: p.action === 'write_denied'
          ? 'The file guard blocked a change to a file that is not on the approved list.'
          : 'A security event was recorded.',
      };
    case 'error':
      return { title: 'Internal error', detail: `An internal error occurred${during(p.stage)}.` };
    case 'timeout':
      return { title: 'Step took too long', detail: `A step took longer than allowed${during(p.stage)}.` };
    default:
      return { title: 'Other system event', detail: 'This page does not describe this kind of event.' };
  }
}

/** Local clock time for display; the original ISO timestamp is kept by the caller. */
export function formatTime(ts) {
  const d = typeof ts === 'string' ? new Date(ts) : null;
  if (!d || Number.isNaN(d.getTime())) return typeof ts === 'string' ? ts : 'time not available';
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

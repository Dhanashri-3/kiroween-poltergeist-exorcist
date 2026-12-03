import { describe, it, expect } from 'vitest';
import { describeTimelineEvent, actorLabel, formatTime } from './eventText.js';
import { ev, INC } from './testHelpers.js';

const d = (type, payload = {}, opts = {}, ctx = {}) => describeTimelineEvent(ev(1, type, payload, opts), ctx);

describe('describeTimelineEvent', () => {
  it('translates raw event names into plain English', () => {
    expect(d('chaos.injection', { targetComponent: 'dataPanel' }).detail)
      .toBe('The Poltergeist deliberately broke the Data panel on the test website.');
    expect(d('detection', {}, { component: 'button' })).toEqual({
      title: 'Problem detected', detail: 'An automatic health check found that the Button was not working.' });
    expect(d('incident.state', { to: 'investigating' }).title).toBe('Looking for the cause');
    expect(d('gate', { decision: 'approved' }).title).toBe('Safety check passed');
    expect(d('repair', { snapshotId: 's' }).title).toBe('Repair written');
    expect(d('cleared', { check: 'layout' }).detail).toBe('The Page layout passed its health check again.');
  });

  it('does not use an unknown module name as a component', () => {
    expect(d('detection', {}, { component: 'orchestrator' }).detail).toBe('An automatic health check found a problem.');
    expect(d('chaos.injection', { targetComponent: 'weird' }).detail).toBe('The Poltergeist deliberately broke a part of the test website.');
  });

  it('never calls a recovered state confirmed without the reducer saying recovered', () => {
    expect(d('incident.state', { to: 'recovered' }, {}, { outcomeFor: () => 'unverified_recovery_claim' }).title)
      .toBe('Marked as restored (not verified)');
    expect(d('incident.state', { to: 'recovered' }, {}, { outcomeFor: () => 'recovered' }).detail)
      .toContain('backed by a passing repair check');
    expect(d('incident.state', { to: 'recovered' }, {}, { outcomeFor: () => undefined }).detail)
      .toBe('The incident status changed to restored.');
  });

  it('says checks passed only when the verification payload says pass', () => {
    expect(d('verification', { overall: 'pass', checks: [{ outcome: 'pass' }] }))
      .toEqual({ title: 'Repair checks passed', detail: '1 of 1 checks passed.' });
    expect(d('verification', { overall: 'fail', checks: [{ outcome: 'fail' }] }).title).toBe('Repair checks failed');
    expect(d('verification', {}).title).toBe('The check result could not be read');
  });

  it('describes a rule-based diagnosis as rules, not AI', () => {
    expect(d('diagnosis', { status: 'accepted', source: 'rule_based' }).detail)
      .toBe('The Exorcist identified a likely cause. This came from pre-written repair rules.');
  });

  it('uses safe wording for errors and unknown events', () => {
    expect(d('error', { message: 'ENOENT: x', stage: 'snapshot' }).detail).toBe('An internal error occurred while saving a backup copy.');
    expect(d('error', { message: 'boom' }).detail).toBe('An internal error occurred.');
    expect(d('mystery.type').title).toBe('Other system event');
    expect(d('repair', { ref: 'r', bytes: 9 }).detail).toContain('too large');
  });

  it('labels the actor and formats time without losing invalid input', () => {
    expect(actorLabel(ev(1, 'chaos.injection'))).toBe('Poltergeist');
    expect(actorLabel(ev(1, 'repair'))).toBe('Exorcist');
    expect(actorLabel(ev(1, 'gate'))).toBe('System');
    expect(formatTime('not-a-date')).toBe('not-a-date');
    expect(formatTime(null)).toBe('time not available');
  });

  it('keeps the incident id out of the sentence', () => {
    const t = d('incident.state', { to: 'detected' }, { incidentId: INC });
    expect(`${t.title} ${t.detail}`).not.toContain(INC);
  });
});

import { describe, it, expect } from 'vitest';
import { deriveBattleScene, battleForCard, EMPTY_SCENE, BATTLE_LABELS } from './battleScene.js';
import { ev, stateEv } from '../../components/testHelpers.js';

const inj = (seq, target = 'button') => ev(seq, 'chaos.injection', { scenarioId: 's1', targetComponent: target }, { incidentId: null });
const incidents = (outcome = 'active', component = 'button') => [{ incidentId: 'inc-1', component, outcome }];
const scene = (events, opts = {}) => deriveBattleScene({ events, watermark: 0, incidents: incidents(opts.outcome, opts.component), ...opts.extra });

describe('deriveBattleScene: history and gating', () => {
  it('is empty without a watermark', () => {
    expect(deriveBattleScene({ events: [inj(1)], watermark: null })).toBe(EMPTY_SCENE);
  });

  it('ignores Events at or below the watermark (history never replays)', () => {
    expect(deriveBattleScene({ events: [inj(1), inj(2)], watermark: 2 })).toBe(EMPTY_SCENE);
    expect(deriveBattleScene({ events: [inj(1), inj(2)], watermark: 1 }).ghost.token).toBe(2);
  });
});

describe('deriveBattleScene: ghost', () => {
  it('starts at a live chaos.injection with the payload target', () => {
    expect(scene([inj(1, 'layout')]).ghost).toEqual({ targetKey: 'layout', token: 1, detected: false, threat: false });
  });

  it('flies without a target when the payload names no Defense Mesh key', () => {
    const s = scene([ev(1, 'chaos.injection', { scenarioId: 's1', target: 'testapp/src/Button.jsx' }, { incidentId: null })]);
    expect(s.ghost).toEqual({ targetKey: null, token: 1, detected: false, threat: false });
  });

  it('marks detection for its own check only, and never creates a ghost by itself', () => {
    const detect = (seq, c) => ev(seq, 'detection', { failingComponent: c }, { incidentId: null });
    expect(scene([inj(1), detect(2, 'button')]).ghost.detected).toBe(true);
    expect(scene([inj(1), detect(2, 'card')]).ghost.detected).toBe(false);
    expect(scene([detect(2, 'button')]).ghost).toBeNull();
  });

  it('ends at reset, at cleared for its check, and when recovery is authoritative', () => {
    expect(scene([inj(1), ev(2, 'reset', {}, { incidentId: null })]).ghost).toBeNull();
    expect(scene([inj(1), ev(2, 'cleared', { check: 'button' }, { incidentId: null })]).ghost).toBeNull();
    expect(scene([inj(1), ev(2, 'cleared', { check: 'card' }, { incidentId: null })]).ghost).not.toBeNull();
    expect(scene([inj(1), stateEv(2, 'recovered')], { outcome: 'recovered' }).ghost).toBeNull();
    expect(scene([inj(1, 'layout'), stateEv(2, 'recovered')], { outcome: 'recovered' }).ghost).not.toBeNull();
  });
});

describe('deriveBattleScene: holy light', () => {
  it('follows diagnosis, repair and a passing verification', () => {
    expect(scene([ev(1, 'diagnosis', {})]).holy).toMatchObject({ targetKey: 'button', stage: 'scan', token: 1 });
    expect(scene([ev(1, 'diagnosis', {}), ev(2, 'repair', {})]).holy).toMatchObject({ stage: 'repair', token: 1 });
    expect(scene([ev(1, 'repair', {}), ev(2, 'verification', { overall: 'pass' })]).holy.stage).toBe('verify');
  });

  it('does not show a verify pulse for a failing verification', () => {
    expect(scene([ev(1, 'repair', {}), ev(2, 'verification', { overall: 'fail' })]).holy.stage).toBe('repair');
  });

  it('does not regress from verify when a late verifying state arrives', () => {
    const s = scene([ev(1, 'repair', {}), ev(2, 'verification', { overall: 'pass' }), stateEv(3, 'verifying')]);
    expect(s.holy.stage).toBe('verify');
  });

  it('reaches recovered only when the reducer outcome is recovered', () => {
    expect(scene([ev(1, 'repair', {}), stateEv(2, 'recovered')], { outcome: 'recovered' }).holy.stage).toBe('recovered');
    expect(scene([ev(1, 'repair', {}), stateEv(2, 'recovered')], { outcome: 'unverified_recovery_claim' }).holy).toBeNull();
  });

  it('shows nothing when the Incident component is unknown or not a Defense Mesh key', () => {
    expect(scene([ev(1, 'repair', {})], { component: null }).holy).toBeNull();
    expect(scene([ev(1, 'repair', {})], { component: 'app' }).holy).toBeNull();
  });

  it('ends the ghost when recovery is authoritative', () => {
    const s = scene([inj(1), ev(2, 'repair', {}), stateEv(3, 'recovered')], { outcome: 'recovered' });
    expect(s.ghost).toBeNull();
    expect(s.holy.stage).toBe('recovered');
  });
});

describe('deriveBattleScene: rollback and escalation', () => {
  it('rollback stops the holy light and sets a rollback warning', () => {
    const s = scene([ev(1, 'repair', {}), ev(2, 'rollback', {}), stateEv(3, 'rolled_back')]);
    expect(s.holy).toBeNull();
    expect(s.warning).toEqual({ kind: 'rollback', targetKey: 'button', token: 2 });
  });

  it('a new attempt clears the rollback warning', () => {
    const s = scene([ev(1, 'rollback', {}), ev(2, 'repair', {})]);
    expect(s.warning).toBeNull();
    expect(s.holy.stage).toBe('repair');
  });

  it('escalation stops the holy light, keeps the ghost as an unresolved threat and keeps its warning', () => {
    const s = scene([inj(1), ev(2, 'repair', {}), ev(3, 'escalation', { reason: 'x' }), stateEv(4, 'escalated')], { outcome: 'escalated' });
    expect(s.holy).toBeNull();
    expect(s.ghost).toEqual({ targetKey: 'button', token: 1, detected: true, threat: true });
    expect(s.warning).toMatchObject({ kind: 'escalation', targetKey: 'button', token: 3 });
  });

  it('a new chaos injection or reset clears every effect', () => {
    expect(scene([ev(1, 'escalation', {}), inj(2, 'card')]).warning).toBeNull();
    expect(scene([ev(1, 'repair', {}), ev(2, 'reset', {}, { incidentId: null })])).toBe(EMPTY_SCENE);
  });
});

describe('battleForCard', () => {
  it('prioritises warning, then holy light, then the ghost, and only for the matching card', () => {
    const s = { ghost: { targetKey: 'button', token: 1, detected: true }, holy: { targetKey: 'button', stage: 'repair', token: 2 }, warning: null };
    expect(battleForCard(s, 'button')).toEqual({ kind: 'healing', emphasized: false });
    expect(battleForCard({ ...s, holy: null }, 'button')).toEqual({ kind: 'haunted', emphasized: true });
    expect(battleForCard({ ...s, holy: null, ghost: { ...s.ghost, detected: false } }, 'button')).toEqual({ kind: 'struck', emphasized: false });
    expect(battleForCard({ ...s, warning: { kind: 'rollback', targetKey: 'button', token: 3 } }, 'button').kind).toBe('rollback');
    expect(battleForCard(s, 'card')).toBeNull();
    expect(battleForCard(null, 'button')).toBeNull();
  });

  it('has a label for every kind it can return', () => {
    for (const kind of ['struck', 'haunted', 'scanning', 'healing', 'verifying', 'recovered', 'rollback', 'escalation']) {
      expect(BATTLE_LABELS[kind]).toBeTruthy();
    }
  });

  it('only the recovered stage says recovery is verified', () => {
    const labels = Object.entries(BATTLE_LABELS).filter(([, text]) => /recover/i.test(text)).map(([kind]) => kind);
    expect(labels).toEqual(['verifying', 'recovered']);
    expect(BATTLE_LABELS.verifying).toMatch(/waiting for recovery/i);
  });
});

describe('deriveBattleScene: Exorcist announcement', () => {
  const diag = (payload) => scene([ev(1, 'diagnosis', payload)]).holy.say;

  it('copies the diagnosis root cause and the reported source, and nothing else', () => {
    expect(diag({ status: 'accepted', source: 'rule_based', diagnosis: { rootCause: 'handler removed' } }))
      .toEqual({ text: 'handler removed', source: 'rule_based' });
  });

  it('has no source label when the payload reports none, and a plain text when there is no root cause', () => {
    expect(diag({ status: 'ok' })).toEqual({ text: 'Diagnosis recorded.', source: null });
  });

  it('keeps the announcement through the repair stage of the same Incident', () => {
    const s = scene([ev(1, 'diagnosis', { source: 'rule_based', diagnosis: { rootCause: 'x' } }), ev(2, 'repair', {})]);
    expect(s.holy.stage).toBe('repair');
    expect(s.holy.say).toEqual({ text: 'x', source: 'rule_based' });
  });

  it('shortens a very long root cause', () => {
    expect(diag({ diagnosis: { rootCause: 'y'.repeat(400) } }).text.length).toBe(160);
  });
});
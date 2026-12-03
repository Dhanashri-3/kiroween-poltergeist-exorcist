import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import Dashboard from './Dashboard.jsx';
import { build, ev, stateEv, passVerification, INC } from './testHelpers.js';

afterEach(cleanup);

const noop = () => Promise.resolve({});
const show = (state) => render(
  <Dashboard state={state} connection={{ status: 'connected', error: null, lastSeq: 0 }} onStartChaos={noop} onReset={noop} />,
);
const A = 'a'.repeat(64);
const B = 'b'.repeat(64);
const plan = (seq, change, extra = {}, rejected = false) =>
  ev(seq, 'plan', { plan: { incidentId: INC, actionType: 'text_replace', targetFile: 'src/Cart.jsx', change, rationale: 'r', ...extra }, rejected });
const repair = (seq, over = {}) =>
  ev(seq, 'repair', { incidentId: INC, target: 'src/Cart.jsx', snapshotId: 'snap1', preChecksum: A, postChecksum: B, snapshotChecksums: [{ path: 'src/Cart.jsx', checksum: A }], ...over });

describe('repair record and plan-derived preview', () => {
  it('shows the record and a clearly labelled preview with +/- lines', () => {
    show(build([plan(1, { find: 'old1\nold2', replace: 'new1' }), repair(2), stateEv(3, 'verifying')]));
    const record = screen.getByTestId('repair-record');
    expect(record.textContent).toContain('src/Cart.jsx');
    expect(screen.getByTestId('repair-snapshot').textContent).toBe('snap1');
    expect(screen.getByTestId('repair-pre').textContent).toBe(A);
    expect(screen.getByTestId('repair-post').textContent).toBe(B);
    expect(screen.getByTestId('repair-compare').textContent).toBe('different');
    expect(screen.getByTestId('repair-snapshot-checksums').textContent).toContain('src/Cart.jsx');
    const preview = screen.getByTestId('plan-preview');
    expect(preview.textContent).toContain('Plan-derived preview (NOT the actual file change)');
    expect(preview.textContent).toContain('not a before/after diff of the file');
    expect(screen.getAllByTestId('preview-removed-line').map((n) => n.textContent)).toEqual([
      'Removed line: - old1\n', 'Removed line: - old2\n']);
    expect(screen.getAllByTestId('preview-added-line').map((n) => n.textContent)).toEqual(['Added line: + new1\n']);
    expect(screen.getByTestId('repair-record').textContent).not.toContain('old1');
  });

  it('never uses "applied diff" or "actual changes" wording', () => {
    const { container } = show(build([plan(1, { find: 'a', replace: 'b' }), repair(2)]));
    expect(container.textContent).not.toMatch(/applied (repair )?diff|actual changes/i);
    expect(container.querySelector('[aria-label*="pplied"]')).toBeNull();
  });

  it('shows equal checksums as equal', () => {
    show(build([plan(1, { find: 'a', replace: 'b' }), repair(2, { postChecksum: A })]));
    expect(screen.getByTestId('repair-compare').textContent).toBe('equal');
  });

  it('shows not available for missing checksums and fields', () => {
    show(build([plan(1, { find: 'a', replace: 'b' }), ev(2, 'repair', { incidentId: INC, target: 'src/Cart.jsx' })]));
    expect(screen.getByTestId('repair-pre').textContent).toBe('not available');
    expect(screen.getByTestId('repair-post').textContent).toBe('not available');
    expect(screen.getByTestId('repair-compare').textContent).toBe('not available');
    expect(screen.getByTestId('repair-snapshot').textContent).toBe('not available');
    expect(screen.queryByTestId('repair-snapshot-checksums')).toBeNull();
  });

  it('shows an omitted repair payload and no preview', () => {
    show(build([plan(1, { find: 'a', replace: 'b' }), ev(2, 'repair', { ref: 'r.payload.json', bytes: 70000 })]));
    expect(screen.getByTestId('repair-omitted').textContent).toContain('70000');
    expect(screen.queryByTestId('plan-preview')).toBeNull();
  });

  it('says No repair applied and shows no preview when there is only a plan', () => {
    show(build([plan(1, { find: 'a', replace: 'b' }), stateEv(2, 'planning')]));
    expect(screen.getByTestId('repair-none').textContent).toBe('No repair applied.');
    expect(screen.queryByTestId('plan-preview')).toBeNull();
    expect(screen.queryByTestId('plan-preview-lines')).toBeNull();
  });

  it('ignores a rejected plan', () => {
    show(build([plan(1, { find: 'good', replace: 'fine' }), plan(2, { find: 'bad', replace: 'worse' }, {}, true), repair(3)]));
    const text = screen.getByTestId('plan-preview-lines').textContent;
    expect(text).toContain('good');
    expect(text).not.toContain('bad');
  });

  it('shows preview unavailable for non-string find/replace', () => {
    show(build([plan(1, { find: 1, replace: ['x'] }), repair(2)]));
    expect(screen.getByTestId('plan-preview-unavailable').textContent).toBe('Plan-derived preview not available.');
    expect(screen.getByTestId('repair-pre').textContent).toBe(A);
  });

  it('flags a plan target that differs from the repair target and still labels it a preview', () => {
    show(build([plan(1, { find: 'a', replace: 'b' }, { targetFile: 'src/Other.jsx' }), repair(2)]));
    expect(screen.getByTestId('plan-preview-mismatch').textContent).toContain('Plan target differs from repair target');
    expect(screen.getByTestId('plan-preview').textContent).toContain('Plan-derived preview');
  });
});

describe('recovery panel link', () => {
  it('links the recovered banner to its supporting Verification_Result', () => {
    show(build([plan(1, { find: 'a', replace: 'b' }), repair(2), ev(3, 'verification', passVerification), stateEv(4, 'recovered')]));
    const link = screen.getByTestId('recovery-verification-link');
    expect(link.getAttribute('href')).toBe('#recovery-verification-panel');
    expect(link.textContent).toBe('See the check results that confirm this');
    const target = document.getElementById('recovery-verification-panel');
    expect(target).toBe(screen.getByTestId('recovery-verification'));
    expect(target.getAttribute('data-overall')).toBe('pass');
    // The verification ID is kept, inside the collapsed technical details of the linked panel.
    expect(screen.getByTestId('recovery-verification-id').textContent).toBe('v-1');
    expect(screen.getByTestId('recovery-verification-id').closest('details').open).toBe(false);
  });

  it('renders no recovered banner or link when recovered has no passing verification', () => {
    show(build([repair(1), stateEv(2, 'recovered')]));
    expect(screen.getByTestId('outcome').getAttribute('data-outcome')).toBe('unverified_recovery_claim');
    expect(screen.queryByTestId('recovery-verification-link')).toBeNull();
    expect(screen.queryByText(/Recovered \(verified\)/)).toBeNull();
    expect(screen.getByTestId('outcome-label').textContent).toBe('Not verified');
    expect(screen.queryByText('Successfully restored')).toBeNull();
  });
});

/** Text a visitor sees without opening any Technical details section. */
function visibleText(root) {
  const clone = root.cloneNode(true);
  clone.querySelectorAll('details').forEach((d) => {
    [...d.childNodes].forEach((n) => { if (n.nodeName !== 'SUMMARY') n.remove(); });
  });
  return clone.textContent;
}

describe('plain-English default view', () => {
  const recovered = () => build([
    ev(1, 'diagnosis', { status: 'accepted', source: 'rule_based', diagnosis: { incidentId: INC, component: 'cart', suspectedFile: 'src/Cart.jsx', location: 'render', rootCause: 'The cart rule sets display: none.', confidence: 0.9, evidenceUsed: ['e1'] } }),
    plan(2, { find: 'var ENDPOINT = "/api/itemz";', replace: 'var ENDPOINT = "/api/items";' }, { actionType: 'replace_text' }),
    ev(3, 'gate', { decision: 'approved', planHash: 'h', reasons: [] }),
    repair(4),
    ev(5, 'verification', passVerification),
    stateEv(6, 'recovered'),
  ], [['incidents', { incidents: [{ incidentId: INC, state: 'recovered', detectedAt: '2024-01-01T00:00:00.000Z', component: 'dataPanel', evidenceRefs: ['evidence-xyz'], plans: [], gateDecisions: [], attempts: [], attemptCount: 1, needsRollbackVerification: false, updatedAt: '2024-01-01T00:00:00.000Z' }] }]]);

  it('explains the incident in plain English and keeps raw values out of the default view', () => {
    show(recovered());
    const panel = screen.getByTestId('incident-panel');
    const text = visibleText(panel);
    expect(screen.getByTestId('incident-title').textContent).toBe('Problem with the Data panel');
    expect(screen.getByTestId('outcome-label').textContent).toBe('Successfully restored');
    expect(screen.getByTestId('detection-summary').textContent).toContain('the Data panel was not working correctly');
    expect(screen.getByTestId('diagnosis-source-note').textContent).toBe('This diagnosis came from pre-written repair rules, not from AI.');
    expect(screen.getByTestId('gate-summary').textContent).toBe('The safety check approved the repair before it was applied.');
    expect(screen.getByTestId('verification-summary').textContent).toBe('Repair checks passed. 1 of 1 checks passed.');
    for (const raw of [INC, 'v-1', 'snap1', A, B, 'src/Cart.jsx', 'var ENDPOINT', 'replace_text', 'evidence-xyz',
      'incident.state', 'Verification_Result', 'payload', 'display: none']) {
      expect(text).not.toContain(raw);
    }
  });

  it('keeps every raw value available inside collapsed Technical details', () => {
    show(recovered());
    const panel = screen.getByTestId('incident-panel');
    for (const raw of [INC, 'v-1', 'snap1', A, B, 'src/Cart.jsx', 'var ENDPOINT = "/api/items";', 'replace_text',
      'evidence-xyz', 'The cart rule sets display: none.']) {
      expect(panel.textContent).toContain(raw);
    }
    panel.querySelectorAll('details').forEach((d) => expect(d.open).toBe(false));
    expect(screen.getByTestId('incident-id').textContent).toBe(INC);
    expect(screen.getByTestId('evidence-item').textContent).toBe('evidence-xyz');
  });

  it('never says the checks passed when the real verification failed', () => {
    const fail = { ...passVerification, overall: 'fail', checks: [{ ...passVerification.checks[0], outcome: 'fail' }] };
    show(build([repair(1), ev(2, 'verification', fail), stateEv(3, 'verifying')]));
    expect(screen.getByTestId('verification-summary').textContent).toBe('Repair checks failed. 0 of 1 checks passed.');
    expect(screen.getByTestId('outcome-label').textContent).toBe('Being repaired');
    expect(screen.getByTestId('incident-panel').textContent).not.toContain('Repair checks passed');
    expect(screen.queryByText('Successfully restored')).toBeNull();
  });

  it('shows a known escalation reason in plain English and keeps the recorded reason', () => {
    show(build([ev(1, 'escalation', { incidentId: INC, reason: 'retry_budget_exhausted' }), stateEv(2, 'escalated')]));
    expect(screen.getByTestId('outcome-label').textContent).toBe('Needs attention');
    expect(screen.getByTestId('escalation-reason-text').textContent).toContain('maximum number of repairs');
    expect(screen.getByTestId('escalation-reason').textContent).toBe('retry_budget_exhausted');
  });

  it('does not guess the meaning of an unknown escalation reason', () => {
    show(build([ev(1, 'escalation', { incidentId: INC, reason: 'something_new' }), stateEv(2, 'escalated')]));
    expect(screen.getByTestId('escalation-reason-text').textContent)
      .toContain('The recorded reason is listed in the technical details.');
    expect(screen.getByTestId('escalation-reason').textContent).toBe('something_new');
  });
});

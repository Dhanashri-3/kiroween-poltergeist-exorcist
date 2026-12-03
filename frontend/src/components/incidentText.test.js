import { describe, it, expect } from 'vitest';
import {
  componentName, componentPhrase, incidentTitle, statusSummary, diagnosisSummary, planSummary, gateSummary,
  repairSummary, verificationSummary, checkOutcomeName, escalationReasonText, rollbackSummary, evidenceSummary,
} from './incidentText.js';

describe('incidentText', () => {
  it('names known components and quotes unknown ones instead of guessing', () => {
    expect(componentName('dataPanel')).toBe('Data panel');
    expect(componentName('layout')).toBe('Page layout');
    expect(componentName('mystery')).toBe('"mystery" part');
    expect(componentName(null)).toBe('Not reported yet');
    expect(componentPhrase('app')).toBe('the whole test website');
    expect(incidentTitle(null)).toBe('Problem on the test website');
    expect(incidentTitle('button')).toBe('Problem with the Button');
  });

  it('labels each reducer outcome, and only "recovered" as restored', () => {
    expect(statusSummary('recovered').label).toBe('Successfully restored');
    expect(statusSummary('unverified_recovery_claim').label).toBe('Not verified');
    expect(statusSummary('escalated').label).toBe('Needs attention');
    expect(statusSummary('rolled_back').label).toBe('Repair undone');
    expect(statusSummary('active', 'verifying')).toEqual({ label: 'Being repaired', text: 'The repair has been applied and is now being checked.' });
    expect(statusSummary('active', 'weird').text).toBe('The repair is in progress.');
    expect(statusSummary('none').label).toBe('Status not reported yet');
    for (const o of ['unverified_recovery_claim', 'escalated', 'rolled_back', 'active', 'none', 'other']) {
      expect(statusSummary(o).label).not.toMatch(/restored/i);
    }
  });

  it('calls a rule_based diagnosis pre-written rules, never AI reasoning', () => {
    expect(diagnosisSummary({ status: 'accepted', source: 'rule_based' }, true).sourceNote)
      .toBe('This diagnosis came from pre-written repair rules, not from AI.');
    expect(diagnosisSummary({ status: 'accepted', source: 'llm' }, true).sourceNote).toBeNull();
    expect(diagnosisSummary(null, false)).toEqual({ text: 'The system has not identified a cause yet.', sourceNote: null });
    expect(diagnosisSummary({ status: 'inconclusive' }, true).text).toContain('could not identify');
  });

  it('describes plans and gate decisions without code or file paths', () => {
    expect(planSummary({ plan: { actionType: 'replace_text', targetFile: 'public/data-panel.js' } }))
      .toBe('The system planned to replace a small piece of the program code.');
    expect(planSummary({ plan: { actionType: 'unknown_action' } })).toBe('The system planned to make a code change.');
    expect(planSummary({ plan: {}, rejected: true })).toContain('failed validation');
    expect(gateSummary([])).toBe('No safety check has been run yet.');
    expect(gateSummary([{ decision: 'rejected' }])).toContain('blocked');
    expect(gateSummary([{ decision: 'approve' }])).toBe('A safety check result was recorded.');
  });

  it('describes the repair from checksums only', () => {
    expect(repairSummary(null)).toBeNull();
    expect(repairSummary({ omitted: true })).toContain('too large');
    expect(repairSummary({ snapshotId: 's', checksumsDiffer: true }))
      .toBe('A backup copy of the file was saved first. Then the change was written to the file.');
    expect(repairSummary({ snapshotId: null, checksumsDiffer: false })).toBe('The file content appears unchanged after the repair.');
  });

  it('says the checks passed only when overall is exactly pass', () => {
    expect(verificationSummary({ overall: 'pass', checks: [{ outcome: 'pass' }, { outcome: 'pass' }] }))
      .toEqual({ headline: 'Repair checks passed.', passed: true, counts: '2 of 2 checks passed.' });
    expect(verificationSummary({ overall: 'fail', checks: [{ outcome: 'pass' }, { outcome: 'fail' }] }).headline).toBe('Repair checks failed.');
    expect(verificationSummary({ overall: 'maybe', checks: [{ outcome: 'pass' }] }).passed).toBeNull();
    expect(verificationSummary(null).headline).toBe('The repair has not been checked yet.');
    expect(checkOutcomeName('timeout')).toBe('Took too long');
    expect(checkOutcomeName('???')).toBe('Result not recognised');
  });

  it('translates known escalation reasons and uses a safe sentence for unknown ones', () => {
    expect(escalationReasonText('unhandled_error')).toBe('An internal error occurred.');
    expect(escalationReasonText('no_repair_source')).toBe('No repair was available for this kind of problem.');
    expect(escalationReasonText('brand_new_reason')).toContain('recorded reason is listed in the technical details');
    expect(escalationReasonText(null)).toBe('No reason was recorded.');
  });

  it('describes rollbacks and evidence counts', () => {
    expect(rollbackSummary({ status: 'verified' })).toContain('restore was confirmed');
    expect(rollbackSummary({ status: 'failed' })).toContain('could not be confirmed');
    expect(evidenceSummary(0)).toBe('No evidence records were saved for this incident.');
    expect(evidenceSummary(1)).toBe('1 evidence record was saved for this incident.');
    expect(evidenceSummary(3)).toBe('3 evidence records were saved for this incident.');
  });
});

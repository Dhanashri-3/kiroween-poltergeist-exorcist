/**
 * Plain-English wording for the Incident details panel. Pure: no React, no I/O.
 *
 * Every function only translates a value that the backend actually recorded. Known values get a fixed
 * sentence; unknown values get a safe generic sentence and the caller keeps the original value in the
 * Technical details. Nothing here decides an outcome: the outcome always comes from the reducer.
 */

const str = (v) => (typeof v === 'string' && v !== '' ? v : null);
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Health check keys of the Test_App (backend/config) and the whole-app scope. */
const COMPONENT_NAMES = Object.freeze({
  dataPanel: 'Data panel',
  button: 'Button',
  card: 'Card',
  layout: 'Page layout',
  app: 'Whole test website',
});

/** Human name of a component key, for labels. Unknown keys are shown quoted, not guessed. */
export function componentName(key) {
  const k = str(key);
  if (k === null) return 'Not reported yet';
  return COMPONENT_NAMES[k] ?? `"${k}" part`;
}

/** The same component as a phrase for use inside a sentence ("the Data panel"). */
export function componentPhrase(key) {
  const k = str(key);
  if (k === null) return 'the test website';
  if (k === 'app') return 'the whole test website';
  return `the ${componentName(k)}`;
}

const STAGE_TEXT = Object.freeze({
  detected: 'A problem was found. The repair has not started yet.',
  investigating: 'The system is looking for the cause.',
  planned: 'A repair has been planned and is waiting for the safety check.',
  repairing: 'The repair is being applied.',
  verifying: 'The repair has been applied and is now being checked.',
});

/**
 * Status label and sentence for a reducer outcome (selectIncidentOutcome). `state` is only used to say
 * which step an active Incident is in.
 */
export function statusSummary(outcome, state) {
  switch (outcome) {
    case 'recovered':
      return { label: 'Successfully restored', text: 'The repair was applied and the follow-up checks passed.' };
    case 'unverified_recovery_claim':
      return {
        label: 'Not verified',
        text: 'The system marked this problem as fixed, but no passing check result was recorded. It is not counted as restored.',
      };
    case 'escalated':
      return { label: 'Needs attention', text: 'The automatic repair did not succeed. A person needs to review this problem.' };
    case 'rolled_back':
      return {
        label: 'Repair undone',
        text: 'The repair was reversed and the earlier saved version was put back. The problem is not counted as fixed.',
      };
    case 'active':
      return { label: 'Being repaired', text: STAGE_TEXT[state] ?? 'The repair is in progress.' };
    default:
      return { label: 'Status not reported yet', text: 'No status has been recorded for this incident yet.' };
  }
}

export function detectionSummary(component) {
  return str(component) === null
    ? 'An automatic health check reported a problem on the test website.'
    : `An automatic health check reported that ${componentPhrase(component)} was not working correctly.`;
}

/**
 * `payload` is the latest `diagnosis` Event payload ({status, source, diagnosis}) or null. `hasDiagnosis`
 * covers the API fallback where only the Incident record carries a diagnosis.
 * `rule_based` is a fixed rule mapping and is never described as AI.
 */
export function diagnosisSummary(payload, hasDiagnosis) {
  const status = isObject(payload) ? str(payload.status) : null;
  const source = isObject(payload) ? str(payload.source) : null;
  let text;
  if (status === 'accepted') text = 'The system identified a likely cause and the file that needed to change.';
  else if (status === 'inconclusive') text = 'The system could not identify the cause with enough confidence.';
  else if (status === 'rejected') text = 'A proposed cause failed validation and was not used.';
  else if (hasDiagnosis) text = 'A likely cause was recorded.';
  else if (status !== null) text = 'A diagnosis result was recorded.';
  else return { text: 'The system has not identified a cause yet.', sourceNote: null };
  const sourceNote = source === 'rule_based'
    ? 'This diagnosis came from pre-written repair rules, not from AI.'
    : null;
  return { text, sourceNote };
}

const ACTION_TEXT = Object.freeze({
  replace_text: 'replace a small piece of the program code',
  replace_style_rule: 'change one style rule that controls how the page looks',
});

/** Plain description of one plan Event payload ({plan, rejected}). */
export function planSummary(item) {
  if (!isObject(item)) return 'Plan details could not be read.';
  if (item.rejected === true) return 'A repair was proposed but failed validation, so it was not used.';
  const plan = isObject(item.plan) ? item.plan : {};
  const action = ACTION_TEXT[str(plan.actionType)] ?? 'make a code change';
  return `The system planned to ${action}.`;
}

/** Plain description of the latest gate decision payload ({decision, reasons}). */
export function gateSummary(gateDecisions) {
  if (!Array.isArray(gateDecisions) || gateDecisions.length === 0) return 'No safety check has been run yet.';
  const last = gateDecisions[gateDecisions.length - 1];
  const decision = isObject(last) ? str(last.decision) : null;
  if (decision === 'approved') return 'The safety check approved the repair before it was applied.';
  if (decision === 'rejected') return 'The safety check blocked the repair, so it was not applied.';
  return 'A safety check result was recorded.';
}

/** Plain description of selectRepairView() output. */
export function repairSummary(repair) {
  if (!repair) return null;
  if (repair.omitted) return 'A repair was recorded, but its details were too large to show here.';
  const parts = [];
  if (repair.snapshotId) parts.push('A backup copy of the file was saved first.');
  if (repair.checksumsDiffer === true) parts.push(repair.snapshotId ? 'Then the change was written to the file.' : 'The change was written to the file.');
  else if (repair.checksumsDiffer === false) parts.push('The file content appears unchanged after the repair.');
  else parts.push('A repair was recorded.');
  return parts.join(' ');
}

const CHECK_KINDS = Object.freeze({
  health: 'Website health check',
  vitest: 'Automated code test',
  playwright: 'Automated browser test',
});
const CHECK_OUTCOMES = Object.freeze({
  pass: 'Passed', fail: 'Failed', error: 'Could not run', timeout: 'Took too long',
});

export function checkKindName(kind) {
  return CHECK_KINDS[str(kind)] ?? 'Other check';
}
export function checkOutcomeName(outcome) {
  return CHECK_OUTCOMES[str(outcome)] ?? 'Result not recognised';
}

/**
 * Headline for a Verification_Result payload. "Repair checks passed" only when overall is exactly 'pass'.
 */
export function verificationSummary(verification) {
  if (!isObject(verification)) return { headline: 'The repair has not been checked yet.', passed: null, counts: null };
  const checks = Array.isArray(verification.checks) ? verification.checks.filter(isObject) : [];
  const passedCount = checks.filter((c) => c.outcome === 'pass').length;
  const counts = checks.length > 0 ? `${passedCount} of ${checks.length} checks passed.` : null;
  if (verification.overall === 'pass') return { headline: 'Repair checks passed.', passed: true, counts };
  if (verification.overall === 'fail') return { headline: 'Repair checks failed.', passed: false, counts };
  return { headline: 'The check result could not be read.', passed: null, counts };
}

export function rerunSummary(originalFailingCheckRan) {
  if (originalFailingCheckRan === true) return 'The check that first found the problem was run again.';
  if (originalFailingCheckRan === false) return 'The check that first found the problem was not run again.';
  return null;
}

/** Escalation reasons from backend/src/orchestrator/cycle-controller.js ESCALATION_REASONS. */
const ESCALATION_TEXT = Object.freeze({
  retry_budget_exhausted: 'The system tried the maximum number of repairs allowed, and none of them passed the checks.',
  inconclusive_diagnosis: 'The system could not identify the cause with enough confidence.',
  diagnosis_timeout: 'Finding the cause or planning the repair took too long.',
  no_repair_source: 'No repair was available for this kind of problem.',
  rule_based_plan_rejected: 'The pre-written repair for this problem was rejected by validation or the safety check.',
  rollback_checksum_mismatch: 'Undoing the repair did not restore the earlier version exactly.',
  event_log_write_failure: 'The system could not save its activity record.',
  unhandled_error: 'An internal error occurred.',
  resumed_mid_cycle: 'The system restarted in the middle of a repair, so it stopped for safety.',
});

export function escalationReasonText(reason) {
  const r = str(reason);
  if (r === null) return 'No reason was recorded.';
  return ESCALATION_TEXT[r] ?? 'The automatic repair was stopped. The recorded reason is listed in the technical details.';
}

/** One rollback Event payload ({status, reason}). */
export function rollbackSummary(rollback) {
  const status = isObject(rollback) ? str(rollback.status) : null;
  if (status === 'verified') return 'The earlier saved version was restored, and the restore was confirmed.';
  if (status === 'failed') return 'The system tried to restore the earlier saved version, but the restore could not be confirmed.';
  return 'An attempt to undo the repair was recorded.';
}

/**
 * Label for one reported health-check status. 'ok' and 'fail' are the Test_App values; any other reported
 * value is not guessed ("Status unclear"); nothing reported yet is "Checking". Offline is decided by callers
 * from testApp.reachable.
 */
export function healthLabel(status) {
  if (status === 'ok') return 'Healthy';
  if (status === 'fail') return 'Needs attention';
  if (str(status) === null) return 'Checking';
  return 'Status unclear';
}

export function incidentTitle(component) {
  return str(component) === null ? 'Problem on the test website' : `Problem with ${componentPhrase(component)}`;
}

export function evidenceSummary(count) {
  if (count === 0) return 'No evidence records were saved for this incident.';
  return count === 1
    ? '1 evidence record was saved for this incident.'
    : `${count} evidence records were saved for this incident.`;
}

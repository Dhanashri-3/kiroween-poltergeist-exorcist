import { Empty, PayloadView } from './common.jsx';
import Timeline from './Timeline.jsx';
import { OUTCOMES } from '../state/dashboardReducer.js';
import {
  componentName, componentPhrase, incidentTitle, statusSummary, detectionSummary, diagnosisSummary, planSummary, gateSummary, repairSummary,
  verificationSummary, rerunSummary, checkKindName, checkOutcomeName, escalationReasonText, rollbackSummary,
  evidenceSummary,
} from './incidentText.js';

/*
 * Incident details panel. The default view is plain English for a visitor with no programming background.
 * Every raw value (IDs, file paths, checksums, code, payloads) stays available, unchanged, inside a
 * collapsed "Technical details" section. Outcomes come only from the reducer; nothing here infers success.
 */

const val = (v) => (v === null || v === undefined || v === '' ? 'not available' : String(v));

/** Collapsed container for raw values. Closed by default; content stays in the DOM. */
function TechDetails({ children, testId, label = 'Technical details' }) {
  return (
    <details className="tech" data-testid={testId}>
      <summary>{label}</summary>
      <div className="tech__body">{children}</div>
    </details>
  );
}

export function VerificationPanel({ verification, testId = 'verification', id }) {
  if (!verification) return <Empty testId={`${testId}-none`}>The repair has not been checked yet.</Empty>;
  const checks = Array.isArray(verification.checks) ? verification.checks : [];
  const summary = verificationSummary(verification);
  const rerun = rerunSummary(verification.originalFailingCheckRan);
  const tone = summary.passed === true ? 'pass' : summary.passed === false ? 'fail' : 'unknown';
  return (
    <div id={id} data-testid={testId} data-overall={verification.overall}>
      <p className={`result result--${tone}`} data-testid={`${testId}-summary`}>
        <strong>{summary.headline}</strong>{summary.counts ? ` ${summary.counts}` : ''}
      </p>
      {rerun ? <p className="muted">{rerun}</p> : null}
      {checks.length > 0 ? (
        <ul className="plain checks">
          {checks.map((c, i) => (
            <li key={c.checkId ?? i} data-testid="verification-check" data-outcome={c.outcome}>
              {checkKindName(c.kind)} for {componentPhrase(c.coversComponent)}: <strong>{checkOutcomeName(c.outcome)}</strong>
            </li>
          ))}
        </ul>
      ) : null}
      <TechDetails testId={`${testId}-tech`}>
        <dl className="kv">
          <dt>Verification ID</dt><dd className="mono" data-testid={`${testId}-id`}>{val(verification.verificationId)}</dd>
          <dt>Overall result</dt><dd className="mono" data-testid={`${testId}-overall`}>{verification.overall ?? 'unknown'}</dd>
          <dt>Attempt number</dt><dd>{val(verification.attemptNo)}</dd>
          <dt>Duration</dt><dd>{verification.durationMs !== undefined ? `${verification.durationMs} ms` : 'not available'}</dd>
          <dt>Original failing check ran</dt><dd>{val(verification.originalFailingCheckRan)}</dd>
        </dl>
        {checks.length > 0 ? (
          <ul className="plain mono">
            {checks.map((c, i) => (
              <li key={c.checkId ?? i}>{val(c.kind)} / {val(c.coversComponent)}: {val(c.outcome)}</li>
            ))}
          </ul>
        ) : null}
        <PayloadView payload={verification} label="Raw verification record" />
      </TechDetails>
    </div>
  );
}

function RollbackList({ rollbacks }) {
  if (rollbacks.length === 0) return <Empty testId="rollback-none">No undo attempt was recorded.</Empty>;
  return (
    <ul className="plain" data-testid="rollback-list">
      {rollbacks.map((r, i) => (
        <li key={i} data-testid="rollback-item" data-status={r.status}>
          <p>{rollbackSummary(r)}</p>
          <TechDetails>
            <dl className="kv">
              <dt>Status</dt><dd className="mono">{val(r.status)}</dd>
              <dt>Reason</dt><dd className="mono">{val(r.reason)}</dd>
              <dt>Snapshot</dt><dd className="mono">{val(r.snapshotId)}</dd>
              {Array.isArray(r.mismatches) && r.mismatches.length > 0
                ? <><dt>Mismatches</dt><dd>{r.mismatches.length}</dd></> : null}
            </dl>
            <PayloadView payload={r} label="Raw rollback record" />
          </TechDetails>
        </li>
      ))}
    </ul>
  );
}

function OutcomeBanner({ view }) {
  const { outcome } = view;
  const status = statusSummary(outcome, view.state);
  const common = { 'data-testid': 'outcome', 'data-outcome': outcome, className: `outcome outcome--${outcome}` };
  const head = (
    <>
      <h3 data-testid="outcome-label">{status.label}</h3>
      <p data-testid="outcome-text">{status.text}</p>
    </>
  );
  switch (outcome) {
    case OUTCOMES.RECOVERED:
      return (
        <div {...common}>
          {head}
          <p>
            <a href="#recovery-verification-panel" data-testid="recovery-verification-link">
              See the check results that confirm this
            </a>
          </p>
          <VerificationPanel verification={view.recoveryVerification} testId="recovery-verification"
            id="recovery-verification-panel" />
        </div>
      );
    case OUTCOMES.UNVERIFIED_RECOVERY_CLAIM:
      return <div {...common} role="alert">{head}</div>;
    case OUTCOMES.ESCALATED:
      return (
        <div {...common}>
          {head}
          <p data-testid="escalation-reason-text"><strong>Why:</strong> {escalationReasonText(view.terminalReason)}</p>
          <h4>Undoing the repair</h4>
          <RollbackList rollbacks={view.rollbacks} />
          <TechDetails testId="escalation-tech">
            <dl className="kv">
              <dt>Recorded reason</dt><dd className="mono" data-testid="escalation-reason">{val(view.terminalReason)}</dd>
            </dl>
            {view.escalation ? <PayloadView payload={view.escalation} label="Raw escalation record" /> : null}
          </TechDetails>
        </div>
      );
    case OUTCOMES.ROLLED_BACK:
      return (
        <div {...common}>
          {head}
          <RollbackList rollbacks={view.rollbacks} />
        </div>
      );
    default:
      return <div {...common}>{head}</div>;
  }
}

function PlanItem({ item }) {
  const plan = item && typeof item.plan === 'object' && item.plan !== null ? item.plan : null;
  return (
    <li data-testid="plan-item" data-rejected={String(item.rejected === true)}>
      <p>{planSummary(item)}</p>
      <TechDetails>
        {plan ? (
          <dl className="kv">
            <dt>Action</dt><dd className="mono">{val(plan.actionType)}</dd>
            <dt>Target file</dt><dd className="mono">{val(plan.targetFile)}</dd>
            <dt>Recorded rationale</dt><dd>{val(plan.rationale)}</dd>
            <dt>Rejected</dt><dd>{String(item.rejected === true)}</dd>
            <dt>Source</dt><dd className="mono">{val(item.source)}</dd>
          </dl>
        ) : <p className="muted">Plan data not available</p>}
        <PayloadView payload={item} label="Raw plan record" />
      </TechDetails>
    </li>
  );
}

function DiffLines({ text, kind }) {
  const removed = kind === 'del';
  return text.split('\n').map((line, i) => (
    <span key={i} className={removed ? 'diff__line diff__line--del' : 'diff__line diff__line--add'}
      data-testid={removed ? 'preview-removed-line' : 'preview-added-line'}>
      <span className="visually-hidden">{removed ? 'Removed line: ' : 'Added line: '}</span>
      <span aria-hidden="true">{removed ? '- ' : '+ '}</span>{line}{'\n'}
    </span>
  ));
}

function PlanPreview({ preview }) {
  if (!preview) {
    return <Empty testId="plan-preview-unavailable">Plan-derived preview not available.</Empty>;
  }
  return (
    <div data-testid="plan-preview">
      <h4>Plan-derived preview (NOT the actual file change)</h4>
      <p className="muted">
        This is what the Repair_Plan specified (find / replace), taken from the plan Event (seq {preview.planSeq}).
        It is not a before/after diff of the file. The file content before and after is not available from the Events.
      </p>
      {preview.targetMismatch ? (
        <p role="alert" className="alert" data-testid="plan-preview-mismatch">
          Plan target differs from repair target (plan: {val(preview.planTarget)}).
        </p>
      ) : null}
      <pre className="diff" data-testid="plan-preview-lines" aria-label="Repair_Plan find and replace preview">
        <DiffLines text={preview.find} kind="del" />
        <DiffLines text={preview.replace} kind="add" />
      </pre>
    </div>
  );
}

function RepairSection({ repair }) {
  if (!repair) return <Empty testId="repair-none">No repair applied.</Empty>;
  if (repair.omitted) {
    return (
      <>
        <p data-testid="repair-summary">{repairSummary(repair)}</p>
        <TechDetails>
          <p data-testid="repair-omitted" className="muted">repair payload omitted ({repair.bytes} bytes)</p>
        </TechDetails>
      </>
    );
  }
  const compare = repair.checksumsDiffer === null
    ? 'not available'
    : (repair.checksumsDiffer ? 'different' : 'equal');
  return (
    <div data-testid="repair">
      <p data-testid="repair-summary">{repairSummary(repair)}</p>
      <TechDetails testId="repair-tech">
        <h4>Repair record (from repair Event)</h4>
        <dl className="kv" data-testid="repair-record">
          <dt>Target</dt><dd className="mono" data-testid="repair-target">{val(repair.target)}</dd>
          <dt>Snapshot</dt><dd className="mono" data-testid="repair-snapshot">{val(repair.snapshotId)}</dd>
          <dt>Checksum before</dt><dd className="mono" data-testid="repair-pre">{val(repair.preChecksum)}</dd>
          <dt>Checksum after</dt><dd className="mono" data-testid="repair-post">{val(repair.postChecksum)}</dd>
          <dt>Checksums</dt><dd data-testid="repair-compare">{compare}</dd>
        </dl>
        {repair.snapshotChecksums.length > 0 ? (
          <ul className="plain" data-testid="repair-snapshot-checksums">
            {repair.snapshotChecksums.map((c) => (
              <li key={c.path} className="mono">{c.path}: {c.checksum}</li>
            ))}
          </ul>
        ) : null}
        <PlanPreview preview={repair.preview} />
      </TechDetails>
    </div>
  );
}

function DiagnosisSection({ diagnosis, payload }) {
  const summary = diagnosisSummary(payload, Boolean(diagnosis));
  const d = diagnosis && typeof diagnosis === 'object' ? diagnosis : null;
  return (
    <>
      <p data-testid="diagnosis-summary">{summary.text}</p>
      {summary.sourceNote ? <p className="muted" data-testid="diagnosis-source-note">{summary.sourceNote}</p> : null}
      {!d && !payload ? null : (
        <TechDetails testId="diagnosis-tech">
          {d ? (
            <dl className="kv">
              <dt>Recorded cause</dt><dd>{val(d.rootCause)}</dd>
              <dt>Suspected file</dt><dd className="mono">{val(d.suspectedFile)}</dd>
              <dt>Location</dt><dd className="mono">{val(d.location)}</dd>
              <dt>Confidence</dt><dd>{val(d.confidence)}</dd>
            </dl>
          ) : null}
          {payload ? (
            <dl className="kv">
              <dt>Status</dt><dd className="mono">{val(payload.status)}</dd>
              <dt>Source</dt><dd className="mono">{val(payload.source)}</dd>
            </dl>
          ) : null}
          {d ? <PayloadView payload={d} label="Raw diagnosis record" /> : null}
          {payload ? <PayloadView payload={payload} label="Raw diagnosis event payload" /> : null}
        </TechDetails>
      )}
    </>
  );
}

const lastOfType = (events, type) => {
  for (let i = events.length - 1; i >= 0; i -= 1) if (events[i].type === type) return events[i];
  return null;
};

/**
 * Props: view = selectIncidentView(state, id), repair = selectRepairView, events = selectIncidentEvents,
 * evidenceRefs = selectIncidentEvidenceRefs, isCurrent.
 */
export default function IncidentDetails({ view, repair, events, evidenceRefs, isCurrent }) {
  if (!view) return <Empty testId="incident-unknown">Incident not found.</Empty>;
  const diagnosisEvent = lastOfType(events, 'diagnosis');
  const diagnosisPayload = diagnosisEvent && typeof diagnosisEvent.payload === 'object' ? diagnosisEvent.payload : null;
  return (
    <section className="panel incident" aria-labelledby="incident-h" data-testid="incident-panel" data-outcome={view.outcome}>
      <h2 id="incident-h">
        {isCurrent ? 'Current incident' : 'Past incident'}: <span data-testid="incident-title">{incidentTitle(view.component)}</span>
      </h2>
      <OutcomeBanner view={view} />

      <dl className="kv incident__facts">
        <dt>Affected part</dt><dd data-testid="incident-component-name">{componentName(view.component)}</dd>
        <dt>Repair attempts</dt><dd data-testid="incident-attempts">{view.attemptCount}</dd>
      </dl>
      <TechDetails testId="incident-tech">
        <dl className="kv">
          <dt>Incident ID</dt><dd className="mono" data-testid="incident-id">{view.incidentId}</dd>
          <dt>State</dt><dd className="mono" data-testid="incident-state">{val(view.state)}</dd>
          <dt>Outcome</dt><dd className="mono">{val(view.outcome)}</dd>
          <dt>Component</dt><dd className="mono" data-testid="incident-component">{val(view.component)}</dd>
        </dl>
      </TechDetails>

      <h3>Problem found</h3>
      <p data-testid="detection-summary">{detectionSummary(view.component)}</p>

      <h3>Finding the cause</h3>
      <DiagnosisSection diagnosis={view.diagnosis} payload={diagnosisPayload} />

      <h3>Repair plan</h3>
      {view.plans.length === 0 ? <Empty testId="plans-none">No repair has been planned yet.</Empty> : (
        <ul className="plain" data-testid="plan-list">{view.plans.map((p, i) => <PlanItem key={i} item={p} />)}</ul>
      )}

      <h3>Safety check</h3>
      <p data-testid="gate-summary">{gateSummary(view.gateDecisions)}</p>
      {view.gateDecisions.length === 0 ? null : (
        <ul className="plain" data-testid="gate-list">
          {view.gateDecisions.map((g, i) => (
            <li key={i} data-testid="gate-item">
              <TechDetails>
                <dl className="kv">
                  <dt>Decision</dt><dd className="mono">{val(g?.decision)}</dd>
                  {Array.isArray(g?.reasons) && g.reasons.length > 0
                    ? <><dt>Reasons</dt><dd className="mono">{g.reasons.join('; ')}</dd></> : null}
                </dl>
                <PayloadView payload={g} label="Raw safety check record" />
              </TechDetails>
            </li>
          ))}
        </ul>
      )}

      <h3>Repair</h3>
      <RepairSection repair={repair} />

      <h3>Checking the repair</h3>
      <VerificationPanel verification={view.verification} />

      <h3>Evidence</h3>
      <p data-testid="evidence-summary">{evidenceSummary(evidenceRefs.length)}</p>
      {evidenceRefs.length === 0 ? null : (
        <TechDetails testId="evidence-tech" label="Technical details: evidence references">
          <ul className="plain" data-testid="evidence-list">
            {evidenceRefs.map((r) => <li key={r} className="mono" data-testid="evidence-item">{r}</li>)}
          </ul>
        </TechDetails>
      )}

      <TechDetails testId="incident-events-tech" label="Technical details: full event record for this incident">
        <Timeline events={events} title="Incident events" testId="incident-events"
          outcomeFor={(id) => (id === view.incidentId ? view.outcome : undefined)} />
      </TechDetails>
    </section>
  );
}

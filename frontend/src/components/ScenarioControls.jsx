import { useEffect, useRef, useState } from 'react';
import { Empty } from './common.jsx';

const withCode = (e) => {
  const message = typeof e?.message === 'string' && e.message !== '' ? e.message : 'Request failed.';
  return typeof e?.code === 'string' && e.code !== '' ? `${message} (${e.code})` : message;
};

/**
 * Maps a failed control request to the text shown to the user. No state transition is claimed.
 * Kept as one string for existing callers (App.jsx summon feedback); the plain part comes first and the
 * server's own message and code follow it unchanged.
 */
export function describeControlError(e) {
  const { text, technical } = explainControlError(e);
  return `${text} Server: ${technical}`;
}

/** Plain explanation plus the original server message/code, for the Technical details. */
export function explainControlError(e) {
  const technical = withCode(e);
  switch (e?.code) {
    case 'incident_active':
      return { text: 'A problem is still active and being handled. Try again when it has finished.', technical };
    case 'request_in_progress':
      return { text: 'Another request is already in progress. Please wait for it to finish.', technical };
    case 'network_error':
      return { text: 'The dashboard could not reach the server.', technical };
    default:
      return { text: 'The request could not be completed.', technical };
  }
}

const runIdOf = (response) => (typeof response?.runId === 'string' && response.runId !== '' ? response.runId : null);
const startNotice = (response) => ({
  text: 'Request accepted. The Poltergeist will try to break one approved part of the test website. '
    + 'Nothing counts as broken until the timeline shows it.',
  technical: runIdOf(response) ? `Chaos run request accepted (runId ${runIdOf(response)}).` : 'Chaos run request accepted.',
});
const RESET_NOTICE = {
  text: 'Reset request accepted. This does not yet mean the test website is back to normal; check Component health and the timeline.',
  technical: 'POST reset accepted. Health and Incident state are shown only from Events.',
};

/** A notice or error with its collapsed technical details. */
function Feedback({ item, testId, alert = false }) {
  return (
    <div role={alert ? 'alert' : undefined} className={alert ? 'alert' : 'muted'} data-testid={testId}>
      <p>{item.text}</p>
      <details className="tech">
        <summary>Technical details</summary>
        <div className="tech__body mono">{item.technical}</div>
      </details>
    </div>
  );
}

const SEVERITY = Object.freeze({ low: 'Small impact', medium: 'Medium impact', high: 'High impact', critical: 'Severe impact' });

/**
 * Props: scenarios (state.scenarios), onStartChaos(scenarioId|undefined) and onReset() returning promises
 * (the hook's startChaos / reset). Nothing here changes health or Incident display (Req 15.8).
 * A synchronous in-flight ref blocks a second activation before React re-renders the disabled state.
 */
export default function ScenarioControls({ scenarios, onStartChaos, onReset }) {
  const [selected, setSelected] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const inFlight = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const list = Array.isArray(scenarios) ? scenarios : [];
  // A selected scenario that left the list falls back to a random scenario.
  const effective = list.some((s) => s.id === selected) ? selected : '';

  async function run(fn, onSuccess) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fn();
      if (mounted.current) setNotice(onSuccess(response));
    } catch (e) {
      if (mounted.current) setError(explainControlError(e));
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  return (
    <section className="panel" aria-labelledby="controls-h" aria-busy={busy} data-testid="scenario-controls">
      <h2 id="controls-h">Chaos controls</h2>
      <p className="muted">
        These are the test failures the Poltergeist is allowed to cause. Each one breaks a single part of the
        test website on purpose, so you can watch the Exorcist find and repair it.
      </p>
      {list.length === 0 ? <Empty testId="scenarios-empty">No test failures are available right now.</Empty> : (
        <ul className="plain scenario-list" data-testid="scenario-list">
          {list.map((s) => (
            <li key={s.id} data-testid="scenario-item">
              {s.label ?? 'Unnamed test failure'}
              {s.severity ? <span className="muted"> · {SEVERITY[s.severity] ?? 'Impact not described'}</span> : null}
              <details className="tech">
                <summary>Technical details</summary>
                <div className="tech__body mono">id {s.id}{s.severity ? ` · severity ${s.severity}` : ''}</div>
              </details>
            </li>
          ))}
        </ul>
      )}
      <div className="controls">
        <label>
          Test failure{' '}
          <select value={effective} onChange={(e) => setSelected(e.target.value)} disabled={busy} data-testid="scenario-select">
            <option value="">Let the Poltergeist choose</option>
            {list.map((s) => <option key={s.id} value={s.id}>{s.label ?? s.id}</option>)}
          </select>
        </label>
        <button type="button" disabled={busy} aria-describedby="controls-start-help"
          onClick={() => run(() => onStartChaos(effective === '' ? undefined : effective), startNotice)}>
          Start chaos
        </button>
        <button type="button" disabled={busy} aria-describedby="controls-reset-help"
          onClick={() => run(() => onReset(), () => RESET_NOTICE)}>
          Reset
        </button>
      </div>
      <ul className="plain muted controls-help">
        <li id="controls-start-help"><strong>Start chaos</strong> asks the Poltergeist to break the chosen part of the test website.</li>
        <li id="controls-reset-help"><strong>Reset</strong> asks the system to put the test website back to its saved starting version.</li>
      </ul>
      <div aria-live="polite" data-testid="control-feedback">
        {busy ? <p className="muted" data-testid="control-pending">Request in progress...</p> : null}
        {error ? <Feedback item={error} testId="control-error" alert /> : null}
        {notice ? <Feedback item={notice} testId="control-notice" /> : null}
      </div>
    </section>
  );
}

import { Badge, Empty } from './common.jsx';
import { componentName, healthLabel } from './incidentText.js';
import { normalizeComponentHealth } from '../specterops/state/meshView.js';

const show = (v) => (typeof v === 'string' ? v : JSON.stringify(v));

/** Overall status words. Unknown values are not guessed. */
const OVERALL = Object.freeze({
  ok: ['Healthy', 'ok'],
  degraded: ['Needs attention', 'degraded'],
  storage_error: ['Needs attention', 'storage_error'],
  unreachable: ['Offline', 'unreachable'],
});

const LABEL_KIND = Object.freeze({ Healthy: 'ok', 'Needs attention': 'escalated', Offline: 'unreachable', Checking: 'none', 'Status unclear': 'active' });

/**
 * Props: health = selectHealth(state) (response of GET /health) or null.
 * Plain words first; the reported values stay in collapsed Technical details.
 */
export default function HealthPanel({ health, idleNote }) {
  const reachable = health?.testApp?.reachable === true;
  const components = health?.testApp?.components;
  const [overallLabel, overallKind] = health ? (OVERALL[health.status] ?? ['Status unclear', 'active']) : [null, null];
  return (
    <section className="panel" aria-labelledby="health-h" data-testid="health-panel">
      <h2 id="health-h">Component health</h2>
      {health === null || health === undefined ? (
        <Empty testId="health-unavailable">Checking: no health report has arrived yet.</Empty>
      ) : (
        <>
          <p>
            Overall: <Badge kind={overallKind} data-testid="health-status-label">{overallLabel}</Badge>
          </p>
          <p data-testid="health-summary">
            {reachable ? 'The test website is online.' : 'The test website is offline or could not be reached.'}{' '}
            {health.storage?.ok === false ? 'The event record storage reported a problem.'
              : health.storage?.ok === true ? 'The event record storage is working.' : ''}
          </p>
          {components && typeof components === 'object' ? (
            <ul className="plain health-list" data-testid="health-components">
              {Object.entries(components).map(([name]) => {
                const label = reachable ? healthLabel(normalizeComponentHealth(components, name).status) : 'Offline';
                return (
                  <li key={name} className="health-row" data-testid="health-component" data-component={name}>
                    <span>{componentName(name)}</span>
                    <Badge kind={LABEL_KIND[label] ?? 'none'}>{label}</Badge>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty testId="health-components-null">The health of each part has not been reported yet.</Empty>
          )}
          <details className="tech" data-testid="health-tech">
            <summary>Technical details</summary>
            <div className="tech__body">
              <dl className="kv mono">
                <dt>Overall status</dt><dd data-testid="health-status">{health.status}</dd>
                <dt>Test app</dt><dd data-testid="health-reachable">{health.testApp?.reachable ? 'reachable' : 'unreachable'}</dd>
                {health.testApp?.httpStatus !== null && health.testApp?.httpStatus !== undefined
                  ? <><dt>HTTP status</dt><dd data-testid="health-http">{health.testApp.httpStatus}</dd></> : null}
                {health.testApp?.error ? <><dt>Test app error</dt><dd>{health.testApp.error}</dd></> : null}
                <dt>Storage</dt>
                <dd data-testid="health-storage">
                  {health.storage?.ok === false ? `error${health.storage.error ? `: ${health.storage.error}` : ''}` : health.storage?.ok === true ? 'ok' : 'unknown'}
                </dd>
              </dl>
              {components && typeof components === 'object' ? (
                <ul className="plain mono">
                  {Object.entries(components).map(([name, value]) => <li key={name}>{name}: {show(value)}</li>)}
                </ul>
              ) : null}
            </div>
          </details>
        </>
      )}
      {idleNote ? <p className="muted">{idleNote}</p> : null}
    </section>
  );
}

import { Badge, Empty } from './common.jsx';
import { incidentTitle, statusSummary } from './incidentText.js';
import { formatTime } from './eventText.js';

/**
 * Props: items [{incidentId, outcome, component, detectedAt}], selectedId, currentId, onSelect(id|null).
 * `outcome` is selectIncidentOutcome(); `component` and `detectedAt` are recorded values or null.
 * Raw IDs and values stay in collapsed Technical details.
 */
export default function IncidentList({ items, selectedId, currentId, onSelect }) {
  return (
    <section className="panel" aria-labelledby="incidents-h" data-testid="incident-list-panel">
      <h2 id="incidents-h">Incidents</h2>
      {items.length === 0 ? <Empty testId="incidents-empty">No incidents yet.</Empty> : (
        <ul className="plain incident-list" data-testid="incident-list">
          {items.map(({ incidentId, outcome, component = null, detectedAt = null }) => (
            <li key={incidentId} className="il-row" data-testid="incident-item" data-outcome={outcome}>
              <div className="il-row__head">
                <button type="button" aria-current={incidentId === selectedId ? 'true' : undefined}
                  data-testid="incident-select" onClick={() => onSelect(incidentId === currentId ? null : incidentId)}>
                  {incidentTitle(component)}
                </button>
                <Badge kind={outcome} data-testid="incident-outcome-badge">{statusSummary(outcome).label}</Badge>
              </div>
              <p className="muted il-row__meta">
                {detectedAt ? <>Detected <time dateTime={detectedAt} title={detectedAt}>{formatTime(detectedAt)}</time></> : 'Detection time not recorded'}
                {incidentId === currentId ? ' · current' : ''}
              </p>
              <details className="tech">
                <summary>Technical details</summary>
                <div className="tech__body">
                  <dl className="kv mono">
                    <dt>Incident ID</dt><dd data-testid="incident-item-id">{incidentId}</dd>
                    <dt>Outcome</dt><dd>{outcome}</dd>
                    <dt>Component</dt><dd>{component ?? 'not available'}</dd>
                    <dt>Detected at</dt><dd>{detectedAt ?? 'not available'}</dd>
                  </dl>
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

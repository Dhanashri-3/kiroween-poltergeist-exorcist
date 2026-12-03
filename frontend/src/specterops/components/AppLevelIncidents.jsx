/**
 * Incidents that belong to no Defense Mesh card: component `app`, a component outside the four card keys,
 * or a component not reported yet. They are listed here instead of being attached to an arbitrary card.
 * Renders nothing when there are none. Props: items = deriveMeshView().appLevel.
 * The visible text is the affected scope and the real outcome label; the incident ID and raw values stay in
 * collapsed Technical details.
 */
export default function AppLevelIncidents({ items = [] }) {
  if (!Array.isArray(items) || items.length === 0) return null;
  return (
    <div className="so-applevel" data-testid="so-applevel">
      <h3 id="so-applevel-h" className="so-applevel__title">Other problems (not tied to one card)</h3>
      <ul className="so-applevel__list" aria-labelledby="so-applevel-h">
        {items.map((i) => (
          <li key={i.incidentId} className="so-applevel__item" data-testid="so-applevel-item" data-outcome={i.outcome}>
            <span className="so-applevel__scope">{i.scope}</span>
            <span className={`so-chip so-chip--${i.outcome}`}>{i.label}</span>
            <details className="so-applevel__tech">
              <summary>Technical details</summary>
              <code>{i.incidentId}</code> · component <code>{i.component ?? 'not reported'}</code> · outcome <code>{i.outcome}</code>
            </details>
          </li>
        ))}
      </ul>
    </div>
  );
}

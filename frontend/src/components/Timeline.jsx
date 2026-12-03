import { Empty, PayloadView } from './common.jsx';
import { describeTimelineEvent, actorLabel, formatTime } from './eventText.js';
import { actorForEvent } from '../specterops/state/agentLog.js';

/**
 * Props: events (ascending by seq, from selectTimeline or selectIncidentEvents), optional
 * outcomeFor(incidentId) = selectIncidentOutcome, used only to avoid calling an unverified recovery restored.
 * Order and timestamps are exactly those of the Events; raw values stay in collapsed Technical details.
 */
export default function Timeline({ events, title = 'Event timeline', testId = 'timeline', outcomeFor }) {
  return (
    <section className="panel" aria-labelledby={`${testId}-h`} data-testid={`${testId}-panel`}>
      <h2 id={`${testId}-h`}>{title}</h2>
      {events.length === 0 ? <Empty testId={`${testId}-empty`}>No events yet.</Empty> : (
        <ol className="plain timeline" role="log" aria-live="polite" aria-label={title} data-testid={testId}>
          {events.map((e) => {
            const text = describeTimelineEvent(e, { outcomeFor });
            return (
              <li key={e.seq} className={`tl-row tl-row--${actorForEvent(e).toLowerCase()}`}
                data-testid="event-row" data-seq={e.seq} data-type={e.type}>
                <div className="tl-row__head">
                  <span className="tl-row__actor">{actorLabel(e)}</span>
                  <time className="tl-row__time" dateTime={e.ts} title={e.ts}>{formatTime(e.ts)}</time>
                </div>
                <p className="tl-row__title" data-testid="event-title">{text.title}</p>
                {text.detail ? <p className="tl-row__detail" data-testid="event-detail">{text.detail}</p> : null}
                <details className="tech">
                  <summary>Technical details</summary>
                  <div className="tech__body">
                    <dl className="kv mono">
                      <dt>Sequence</dt><dd data-testid="event-seq">#{e.seq}</dd>
                      <dt>Event type</dt><dd data-testid="event-type">{e.type}</dd>
                      <dt>Module</dt><dd data-testid="event-component">{e.component}</dd>
                      <dt>Timestamp</dt><dd data-testid="event-ts">{e.ts}</dd>
                      <dt>Incident</dt><dd data-testid="event-incident">{e.incidentId ?? 'no incident'}</dd>
                    </dl>
                    <PayloadView payload={e.payload} />
                  </div>
                </details>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

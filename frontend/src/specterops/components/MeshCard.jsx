import { forwardRef, useEffect, useRef, useState } from 'react';
import { Icon } from './icons.jsx';
import { CrackOverlay, Glitch, HealPulse, SlashFlash } from './effects.jsx';
import { BATTLE_LABELS } from '../state/battleScene.js';
import { componentName, healthLabel } from '../../components/incidentText.js';

/**
 * One Defense Mesh card. `view` is one entry of deriveMeshView().cards; nothing here computes a status.
 *   slash          true while a live plasma strike hits this card
 *   heal           true while a live verified-recovery pulse plays (ignored unless view.verified)
 *   battle         { kind, emphasized } from battleForCard(): a static label and outline for the cinematic scene.
 *                  It is the whole effect under reduced motion. null = nothing to show.
 *   hitToken       changes each time the ghost lands a strike on this card (0 = none): replays the hit effect
 *   animateChanges when true, damage that appears from now on draws its cracks; damage already present
 *                  when this becomes true (history) renders in steady state
 */
const MeshCard = forwardRef(function MeshCard({ view, slash = false, heal = false, animateChanges = false, mirror = false, battle = null, hitToken = 0 }, ref) {
  const [drawToken, setDrawToken] = useState(0);
  const wasDamaged = useRef(view.damaged);
  useEffect(() => {
    if (view.damaged && !wasDamaged.current && animateChanges) setDrawToken((t) => t + 1);
    wasDamaged.current = view.damaged;
  }, [view.damaged, animateChanges]);

  const h = view.health;
  const headingId = `so-card-${view.key}-h`;
  // Alternating a/b class names restart the one-shot jitter and glitch animations for each live hit.
  const struck = view.damaged && drawToken > 0 ? ` so-card--struck-${drawToken % 2 ? 'a' : 'b'}` : '';
  // Alternating a/b class names restart the one-shot hit animation for each strike.
  const hitClass = hitToken > 0 ? ` so-card--hit-${hitToken % 2 ? 'a' : 'b'}` : '';
  return (
    <article ref={ref} className={`so-card so-card--${view.badge.tone}${view.damaged ? ' so-card--damaged' : ''}${struck}${hitClass}`}
      aria-labelledby={headingId} data-testid="so-card" data-key={view.key} data-health={h.state}
      data-battle={battle ? battle.kind : undefined} data-detected={battle && battle.emphasized ? 'true' : undefined}>
      <div className="so-card__sheen" aria-hidden="true" />
      <div className="so-card__body">
        <div className="so-card__top">
          <span className="so-card__code">{view.code}</span>
          <Icon name={view.icon} className="so-icon so-card__icon" />
        </div>
        <h3 id={headingId} className="so-card__title">
          <Glitch active={view.damaged}>{view.name}</Glitch>
        </h3>
        <p className="so-card__badge" data-testid="so-card-badge" data-tone={view.badge.tone}>
          <span className="so-dot" aria-hidden="true" />
          <Glitch active={view.badge.tone === 'breached'}>{view.badge.text}</Glitch>
        </p>
        {battle ? (
          <p className="so-card__battle" data-testid="so-card-battle" data-kind={battle.kind}>
            <span className="so-card__battle-mark" aria-hidden="true" />
            {BATTLE_LABELS[battle.kind]}
          </p>
        ) : null}
        <dl className="so-card__facts">
          <div><dt>Watches</dt><dd data-testid="so-card-part">{componentName(view.key)}</dd></div>
          <div>
            <dt>Health</dt>
            <dd data-testid="so-card-health">
              {h.status !== null ? healthLabel(h.status) : <span className="so-muted">{h.note}</span>}
            </dd>
          </div>
          {h.error ? <div><dt>Problem</dt><dd className="so-card__error">The health check reported a problem.</dd></div> : null}
          <div>
            <dt>Latest incident</dt>
            <dd data-testid="so-card-incident">
              {view.incident ? <span className="so-muted">{view.incident.label}</span> : <span className="so-muted">None</span>}
            </dd>
          </div>
        </dl>
        <details className="so-card__tech" data-testid="so-card-tech">
          <summary>Technical details</summary>
          <dl>
            <div><dt>Check</dt><dd><code>{view.key}</code></dd></div>
            <div><dt>Reported status</dt><dd><code>{h.status ?? 'not reported'}</code></dd></div>
            {h.error ? <div><dt>Error</dt><dd data-testid="so-card-error"><code>{h.error}</code></dd></div> : null}
            {view.incident ? (
              <>
                <div><dt>Incident ID</dt><dd><code>{view.incident.incidentId}</code></dd></div>
                <div><dt>Outcome</dt><dd><code>{view.incident.outcome}</code></dd></div>
              </>
            ) : null}
          </dl>
        </details>
      </div>
      {view.damaged ? <CrackOverlay key={drawToken} mirror={mirror} draw={drawToken > 0} /> : null}
      {hitToken > 0 ? (
        // The strike's own effect: a purple flash, glitch bands and cracks that fade out. The lasting damage
        // look (cracks, BREACHED) still comes only from real health and Incident data.
        <div key={hitToken} className="so-hit" aria-hidden="true" data-testid="so-hit">
          <CrackOverlay mirror={mirror} draw />
        </div>
      ) : null}
      {slash ? <SlashFlash /> : null}
      {heal && view.verified ? <HealPulse /> : null}
    </article>
  );
});

export default MeshCard;

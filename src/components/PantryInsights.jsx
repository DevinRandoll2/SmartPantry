import React from 'react';
import { getExpirationStatus } from '../utils/expirationUtils';

export default function PantryInsights({ items = [] }) {
  const active = items.filter(item => item && !item.used);
  const archived = items.filter(item => item && item.used);

  const statuses = active.map(
    item => getExpirationStatus(item.date).className
  );

  const dated = statuses.filter(status => status !== 'unknown').length;
  const fresh = statuses.filter(status => status === 'fresh').length;
  const percent = dated ? Math.round(100 * fresh / dated) : null;

  const groups = new Map();

  active.forEach(item => {
    const category = item.category || 'Other';
    groups.set(category, (groups.get(category) || 0) + 1);
  });

  const top = [...groups.entries()]
    .sort((a, b) => b[1] - a[1])[0];

  return (
    <section className="sp-insights" aria-label="Pantry insights">
      <div className="sp-section-heading">
        <div>
          <span className="sp-kicker">SMART INSIGHTS</span>
          <h3>Pantry health</h3>
        </div>

        <span className="sp-soft-badge">Live inventory</span>
      </div>

      <div className="sp-insight-grid">
        <div>
          <strong>{percent === null ? '—' : `${percent}%`}</strong>
          <small>Fresh of dated items</small>
        </div>

        <div>
          <strong>{archived.length}</strong>
          <small>Archived groceries</small>
        </div>

        <div>
          <strong>{top ? top[0] : '—'}</strong>
          <small>Top category</small>
        </div>
      </div>

      {percent !== null ? (
        <div
          className="sp-health-track"
          role="progressbar"
          aria-label="Fresh items percentage"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <span style={{ width: `${percent}%` }} />
        </div>
      ) : (
        <p className="sp-insight-note">
          Add a grocery with a date to see your pantry's freshness score.
        </p>
      )}

      {percent !== null && (
        <p className="sp-insight-note">
          Based on {dated} active {dated === 1
            ? 'grocery with a date'
            : 'groceries with dates'}.
        </p>
      )}
    </section>
  );
}
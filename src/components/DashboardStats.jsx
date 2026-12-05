import React from "react";
import { getExpirationStatus } from "../utils/expirationUtils";

const CATEGORY_COLORS = ['#5E7A4A','#CC7B5A','#D6A94D','#8FAF8B','#B8A27C','#7C8E63'];

function normalizeCategory(value='Other') {
  const clean=(value || 'Other').trim();
  return clean || 'Other';
}

export default function DashboardStats({ items, onQuickAdd }) {
  const counts = {fresh: 0, soon: 0, expired: 0};
  const categoryMap=new Map();
  const locations=new Set();
  for (const item of items) {
    const status = getExpirationStatus(item.date).className;
    if (status in counts) counts[status] += 1;
    const category=normalizeCategory(item.category);
    categoryMap.set(category,(categoryMap.get(category)||0)+1);
    if(item.location) locations.add(item.location.trim().toLowerCase());
  }

  const categories=[...categoryMap.entries()].sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0]));
  const primaryMetrics = [
    {key: "total", label: "Total Items", value: items.length, hint: `${categories.length} ${categories.length===1?'category':'categories'}`, symbol: "▣", className: "total-stat"},
    {key: "fresh", label: "Fresh", value: counts.fresh, hint: "Good to use", symbol: "❧", className: "fresh-stat"},
    {key: "soon", label: "Expiring Soon", value: counts.soon, hint: "Within 4 days", symbol: "⌛", className: "soon-stat"},
    {key: "expired", label: "Expired", value: counts.expired, hint: "Needs attention", symbol: "!", className: "expired-stat"}
  ];

  let cumulative=0;
  const gradientStops=categories.length ? categories.map(([name,count],index)=>{
    const start=cumulative;
    cumulative += items.length ? (count/items.length)*100 : 0;
    const color=CATEGORY_COLORS[index % CATEGORY_COLORS.length];
    return `${color} ${start.toFixed(2)}% ${cumulative.toFixed(2)}%`;
  }).join(', ') : '#E8D9C3 0 100%';

  return (
    <section className="dashboard mobile-dashboard" aria-label="Inventory overview">
      <div className="warm-welcome-card">
        <div className="welcome-copy">
          <span className="eyebrow">Track · Organize · Reduce Waste</span>
          <h2>Welcome back!</h2>
          <p>Here’s your pantry at a glance.</p>
        </div>
        <div className="welcome-pantry-art" aria-hidden="true"><span>🌿</span><span>🫙</span><span>🥫</span></div>
      </div>

      <div className="stats-grid warm-primary-stats">
        {primaryMetrics.map(metric => (
          <div key={metric.key} className={`stat-card ${metric.className}`}>
            <div className="stat-card-heading">
              <span className="stat-label">{metric.label}</span>
              <span className="stat-icon" aria-hidden="true">{metric.symbol}</span>
            </div>
            <strong className="stat-value">{metric.value}</strong>
            <small className="stat-caption">{metric.hint}</small>
          </div>
        ))}
      </div>

      <div className="pantry-overview-card">
        <div className="overview-heading">
          <div><span className="eyebrow">Pantry overview</span><h3>By category</h3></div>
          <div className="overview-storage"><strong>{locations.size}</strong><span>storage areas</span></div>
        </div>

      {onQuickAdd && (
  <button
    type="button"
    className="overview-scan-fab"
    onClick={onQuickAdd}
    aria-label="Scan a new grocery item"
    title="Scan a new grocery item"
  >
    +
  </button>
)}
        <div className="overview-content">
          <div className="category-donut" style={{'--category-gradient':`conic-gradient(${gradientStops})`}} aria-label={`${items.length} active pantry items`}>
            <div><strong>{items.length}</strong><span>Items</span></div>
          </div>
          <div className="category-legend">
            {categories.length ? categories.slice(0,6).map(([name,count],index)=><div key={name} className="legend-row">
              <span className="legend-dot" style={{background:CATEGORY_COLORS[index % CATEGORY_COLORS.length]}} aria-hidden="true" />
              <span className="legend-name">{name}</span><strong>{count}</strong>
            </div>) : <div className="overview-empty">Scan your first grocery to build your Pantry overview.</div>}
          </div>
        </div>
      </div>
    </section>
  );
}

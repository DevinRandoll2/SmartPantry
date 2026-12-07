
import React from 'react';

const items = [
  { key: 'home', icon: '⌂', label: 'Home' },
  { key: 'pantry', icon: '☷', label: 'Item List' },
  { key: 'categories', icon: '▣', label: 'Categories' },
  { key: 'alerts', icon: '🔔', label: 'Alerts' },
  { key: 'profile', icon: '👤', label: 'Profile' },
  { key: 'shopping', icon: '🛒', label: 'Shop' }
];

export default function MobileBottomNav({
  active,
  onChange,
  onScan,
  attentionCount = 0
}) {
  return (
    <nav
      className="mobile-bottom-nav"
      aria-label="SmartPantry navigation"
    >
      {items.map(item => (
        <button
          key={item.key}
          type="button"
          className={active === item.key ? 'active' : ''}
          aria-current={
            active === item.key ? 'page' : undefined
          }
          onClick={() => onChange(item.key)}
        >
          <span className="mobile-nav-icon" aria-hidden="true">
            {item.icon}
          </span>

          <span className="mobile-nav-label">
            {item.label}
          </span>

          {item.key === 'alerts' && attentionCount > 0 && (
            <span
              className="nav-badge"
              aria-label={`${attentionCount} alerts`}
            >
              {attentionCount > 9 ? '9+' : attentionCount}
            </span>
          )}
        </button>
      ))}

      <button
        type="button"
        className={`scan-nav ${active === 'scan' ? 'active' : ''}`}
        aria-current={active === 'scan' ? 'page' : undefined}
        onClick={onScan}
      >
        <span
          className="mobile-nav-icon barcode-icon"
          aria-hidden="true"
        >
          ▥
        </span>

        <span className="mobile-nav-label">
          Scan
        </span>
      </button>
    </nav>
  );
}

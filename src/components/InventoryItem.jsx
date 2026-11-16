import React from "react";
import {
  formatDate,
  getExpirationStatus
} from "../utils/expirationUtils";
import {productArtwork} from "../utils/productArtwork";

export default function InventoryItem({
  item,
  onDelete,
  onUsed,
  onFinish,
  busy,
  onEdit
}) {
  const status = getExpirationStatus(item.date);
  const artwork=productArtwork(item);

  const locationIcons = {
    Fridge: "❄️",
    Freezer: "🧊",
    Pantry: "🥫",
    Cabinet: "🗄️",
    Counter: "🏠"
  };

  return (
    <article className="inventory-card">
      <div className="item-image">
        {item.image ? (
          <img src={item.image} alt={item.product} />
        ) : (
          <div className={`image-placeholder product-artwork tone-${artwork.tone}`} role="img" aria-label={`${artwork.label} illustration — product photo not synced`}><span>{artwork.emoji}</span><small>{artwork.label}</small></div>
        )}

        <span className={`status-badge ${status.className}`}>
          {status.label}
        </span>
      </div>

      <div className="item-content">
        <div className="item-title-row">
          <div>
            <h3>{item.product}</h3>
            <span className="category">{item.category}</span>
          </div>

          <span className="quantity">
            Qty {item.quantity || 1}
          </span>
        </div>

        <div className="item-details">
          <p>
            <span>📅</span>
            <span>
              <small>{item.dateLabel || "Expiration"}</small>
              {formatDate(item.date)}
            </span>
          </p>

          <p>
            <span>
              {locationIcons[item.location] || "📍"}
            </span>

            <span>
              <small>Stored in</small>
              {item.location}
            </span>
          </p>
        </div>

        {status.className === "soon" && (
          <div className="item-alert">
            Use this item soon — only {status.days}{" "}
            {status.days === 1 ? "day" : "days"} remaining.
          </div>
        )}

        {status.className === "expired" && (
          <div className="item-alert expired-alert">
            This item has passed its saved date.
          </div>
        )}

        <div className="item-actions">
          <button disabled={busy} onClick={() => onEdit(item)}>
            Edit
          </button>

          <button type="button" disabled={busy} onClick={() => onUsed(item.id)}>
            {busy ? 'Updating…' : 'Use 1'}
          </button>
          {(Number(item.quantity) > 1) && <button type="button" disabled={busy} onClick={() => onFinish(item.id)}>
            Mark all used
          </button>}

          <button
            className="delete-button"
            disabled={busy}
            onClick={() => onDelete(item.id)}
          >
            Delete
          </button>
        </div>
      </div>
    </article>
  );
}
import React from "react";
import InventoryItem from "./InventoryItem";
import { getExpirationStatus } from "../utils/expirationUtils";

export default function InventoryList({
  items,
  search,
  locationFilter,
  statusFilter,
  onDelete,
  onUsed,
  onFinish,
  busyId,
  onEdit
}) {
  const filteredItems = items.filter((item) => {
    const status = getExpirationStatus(item.date);

    const matchesSearch =
      item.product
        .toLowerCase()
        .includes(search.toLowerCase()) ||
      (item.category || "")
        .toLowerCase()
        .includes(search.toLowerCase());

    const matchesLocation =
      locationFilter === "All" ||
      item.location === locationFilter;

    const matchesStatus =
      statusFilter === "All" ||
      status.label === statusFilter;

    return (
      matchesSearch &&
      matchesLocation &&
      matchesStatus
    );
  });

  if (items.length === 0) {
    return (
      <div className="empty-state">
        <div>🛒</div>
        <h3>Your pantry is empty</h3>
        <p>
          Add your first grocery item to begin tracking
          expiration dates.
        </p>
      </div>
    );
  }

  if (filteredItems.length === 0) {
    return (
      <div className="empty-state">
        <div>🔍</div>
        <h3>No groceries found</h3>
        <p>Try changing your search or filters.</p>
      </div>
    );
  }

  return (
    <div className="inventory-grid">
      {filteredItems.map((item) => (
        <InventoryItem
          key={item.id}
          item={item}
          onDelete={onDelete}
          onUsed={onUsed}
          onFinish={onFinish}
          busy={busyId===item.id}
          onEdit={onEdit}
        />
      ))}
    </div>
  );
}
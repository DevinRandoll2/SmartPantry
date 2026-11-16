import React from "react";

export default function SearchFilter({
  search,
  setSearch,
  locationFilter,
  setLocationFilter,
  statusFilter,
  setStatusFilter
}) {
  return (
    <div className="filters">
      <div className="search-box">
        <span>⌕</span>

        <input
          type="text"
          placeholder="Search groceries..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <select
        value={locationFilter}
        onChange={(e) => setLocationFilter(e.target.value)}
      >
        <option>All</option>
        <option>Fridge</option>
        <option>Freezer</option>
        <option>Pantry</option>
        <option>Cabinet</option>
        <option>Counter</option>
      </select>

      <select
        value={statusFilter}
        onChange={(e) => setStatusFilter(e.target.value)}
      >
        <option>All</option>
        <option>Fresh</option>
        <option>Expiring Soon</option>
        <option>Expired</option>
      </select>
    </div>
  );
}
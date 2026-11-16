import {localClock,calendarDaysUntil} from "../../shared/reminderPlan.mjs";
export function getExpirationStatus(dateString) {
  if (!dateString) {
    return {
      label: "Unknown",
      className: "unknown",
      days: null
    };
  }

  const days=calendarDaysUntil(dateString,localClock().date);
  if(days===null) return {label:"Unknown",className:"unknown",days:null};

  if (days < 0) {
    return {
      label: "Expired",
      className: "expired",
      days
    };
  }

  if (days <= 4) {
    return {
      label: "Expiring Soon",
      className: "soon",
      days
    };
  }

  return {
    label: "Fresh",
    className: "fresh",
    days
  };
}

export function formatDate(dateString) {
  if (!dateString) return "No date";

  const date = new Date(`${dateString}T00:00:00`);

  if (Number.isNaN(date.getTime())) {
    return dateString;
  }

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
}

 // Shared by the browser, native reminders and the scheduled push sender.
export const REMINDER_DAYS = Object.freeze([4, 1, 0]);
export const REMINDER_HOUR = 9;
const DAY = 86400000;

export function dateNumber(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;

  const date = new Date(`${value}T00:00:00Z`);

  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
    ? date.getTime() / DAY
    : null;
}

export function calendarDaysUntil(date, today) {
  const end = dateNumber(date);
  const start = dateNumber(today);

  return end === null || start === null
    ? null
    : end - start;
}

export function localClock(
  now = new Date(),
  timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23'
    }).formatToParts(now).map(part => [part.type, part.value])
  );

  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    hour: Number(parts.hour)
  };
}

export function reminderText(item, days) {
  const name = String(item.product || 'food').trim().slice(0, 100);
  const when = days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;
  const label = String(item.dateLabel || '').toLowerCase();

  if (label === 'expiration') {
    return `Your ${name} expires ${when}. Use it soon!`;
  }

  if (label === 'best by') {
    return `Your ${name} reaches its best-by date ${when}. Plan to use it soon!`;
  }

  if (label === 'use by') {
    return `Your ${name} reaches its use-by date ${when}. Plan to use it soon!`;
  }

  if (label === 'sell by') {
    return `Your ${name} reaches its sell-by date ${when}. Check the package for storage and use guidance.`;
  }

  return `Your ${name} reaches its saved date ${when}. Check the package and plan to use it soon.`;
}

export function dueReminders(items, today) {
  return items
    .filter(item => item && !item.used && Number(item.quantity) > 0)
    .map(item => ({
      item,
      days: calendarDaysUntil(item.date, today)
    }))
    .filter(entry => REMINDER_DAYS.includes(entry.days))
    .sort((a, b) =>
      a.days - b.days ||
      String(a.item.product).localeCompare(String(b.item.product))
    );
}

export function makePushNotice(due, today) {
  if (!due.length) return null;

  const shown = due
    .slice(0, 3)
    .map(({ item, days }) => reminderText(item, days));

  if (due.length > 3) {
    shown.push(
      `Plus ${due.length - 3} more. Open your pantry to review.`
    );
  }

  return {
    title: due.length === 1
      ? 'SmartPantry reminder'
      : `SmartPantry: ${due.length} grocery reminders`,
    body: shown.join('\n'),
    tag: `smartpantry-${today}`,
    url: '/'
  };
}

// Friendly notification for the Send Test Notification button.
// This does not affect scheduled expiration reminders.
export function makeTestNotice(items = []) {
  const activeCount = Array.isArray(items)
    ? items.filter(item =>
        item &&
        !item.used &&
        Number(item.quantity) > 0
      ).length
    : 0;

  const body = activeCount === 0
    ? 'Your pantry is empty right now! 🛒 Scan or add a grocery to start tracking expiration dates.'
    : `Test successful! You have ${activeCount} active ${
        activeCount === 1 ? 'grocery' : 'groceries'
      } saved. SmartPantry will remind you when an item needs attention.`;

  return {
    title: 'SmartPantry notification test ✅',
    body,
    tag: 'smartpantry-test',
    url: '/',
    activeCount
  };
}

function numericId(id, offset) {
  let hash = 2166136261;

  for (const ch of `${id}:${offset}`) {
    hash ^= ch.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }

  return 100000 + ((hash >>> 0) % 600000000);
}

export function nativeReminderPlan(items, now = new Date()) {
  const notices = [];

  for (const item of items) {
    if (
      !item ||
      item.used ||
      Number(item.quantity) <= 0 ||
      dateNumber(item.date) === null
    ) {
      continue;
    }

    for (const days of REMINDER_DAYS) {
      const at = new Date(`${item.date}T09:00:00`);

      at.setDate(at.getDate() - days);

      if (at <= now) continue;

      notices.push({
        id: numericId(item.id, days),
        title: 'SmartPantry reminder',
        body: reminderText(item, days),
        schedule: { at },
        extra: {
          smartpantry: true,
          itemId: item.id
        }
      });
    }
  }

  // Leave room for a test notification below the iOS pending-notification limit.
  return notices
    .sort((a, b) => a.schedule.at - b.schedule.at)
    .slice(0, 60);
}

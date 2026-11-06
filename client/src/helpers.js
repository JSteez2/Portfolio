// helpers.js
// Shared values and small functions used by several components.

// Must match the list in server/src/validation.js.
export const allowedStatuses = [
  'Wishlist',
  'Applied',
  'Online Assessment',
  'Interviewing',
  'Offer',
  'Rejected',
];

export const statusesThatNeedFollowUp = ['Applied', 'Online Assessment', 'Interviewing'];

// Turns "Online Assessment" into "online-assessment" for use as a CSS class name.
export function getStatusClassName(status) {
  return 'status-' + status.toLowerCase().replaceAll(' ', '-');
}

// Today's date as YYYY-MM-DD in the user's own time zone.
export function getTodayDateString() {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// "2026-11-05" -> "Nov 5, 2026"
// We split the string ourselves because new Date("2026-11-05") is read as UTC midnight,
// which shows up as the previous day for anyone west of London.
export function formatDateForDisplay(dateString) {
  if (!dateString) {
    return '';
  }
  const [year, month, day] = dateString.split('-').map(Number);
  const localDate = new Date(year, month - 1, day);
  return localDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

// How many days from today until a date. Negative means it's in the past.
export function getDaysUntil(dateString) {
  const [year, month, day] = dateString.split('-').map(Number);
  const targetDate = new Date(year, month - 1, day);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const millisecondsPerDay = 24 * 60 * 60 * 1000;
  return Math.round((targetDate - today) / millisecondsPerDay);
}

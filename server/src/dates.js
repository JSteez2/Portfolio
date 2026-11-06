// dates.js
// Small helpers for working with dates written as YYYY-MM-DD strings.
// Comparing those strings alphabetically gives the same order as comparing the dates,
// which is why we can store dates as plain text in SQLite.

export function formatDateAsYearMonthDay(dateObject) {
  const year = dateObject.getFullYear();
  const month = String(dateObject.getMonth() + 1).padStart(2, '0'); // getMonth() starts at 0
  const day = String(dateObject.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getDateStringDaysFromToday(numberOfDays) {
  const date = new Date();
  date.setDate(date.getDate() + numberOfDays);
  return formatDateAsYearMonthDay(date);
}

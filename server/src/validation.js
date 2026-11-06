// validation.js
// Checks the data the browser sends before it goes into the database.
// Never trust input from the client: anyone can send any request to an API.

export const allowedStatuses = [
  'Wishlist',
  'Applied',
  'Online Assessment',
  'Interviewing',
  'Offer',
  'Rejected',
];

// Statuses where you're still waiting on the company, so a follow-up makes sense.
export const statusesThatNeedFollowUp = ['Applied', 'Online Assessment', 'Interviewing'];

// Statuses that mean the company responded in some way.
export const statusesThatMeanHeardBack = ['Online Assessment', 'Interviewing', 'Offer', 'Rejected'];

// Turns anything into a trimmed string. Non-strings (numbers, null, objects) become ''.
// Postgres refuses text containing the "null character" (\u0000), so we strip it out.
export function cleanText(value) {
  if (typeof value !== 'string') {
    return '';
  }
  return value.replaceAll('\u0000', '').trim();
}

// Returns true for a real calendar date written as YYYY-MM-DD.
function isValidDateString(dateText) {
  const looksLikeDate = /^\d{4}-\d{2}-\d{2}$/.test(dateText);
  if (!looksLikeDate) {
    return false;
  }

  // JavaScript quietly "fixes" impossible dates: Feb 30 becomes Mar 2.
  // Postgres would reject them, so we build the date and check that
  // the year, month, and day all come back unchanged.
  const [year, month, day] = dateText.split('-').map(Number);
  const builtDate = new Date(Date.UTC(year, month - 1, day));

  const yearMatches = builtDate.getUTCFullYear() === year;
  const monthMatches = builtDate.getUTCMonth() === month - 1; // months start at 0
  const dayMatches = builtDate.getUTCDate() === day;
  return yearMatches && monthMatches && dayMatches;
}

export function validateEmailAndPassword(requestBody) {
  const errors = [];
  const email = cleanText(requestBody.email).toLowerCase();
  const password = typeof requestBody.password === 'string' ? requestBody.password : '';

  if (!email.includes('@') || email.length < 3) {
    errors.push('Enter a valid email address.');
  }
  if (password.length < 8) {
    errors.push('Password must be at least 8 characters.');
  }
  if (password.length > 200) {
    errors.push('Password is too long.');
  }

  return { errors, email, password };
}

// Checks one job application. Returns a list of error messages (empty means valid)
// and a cleaned-up copy of the application that is safe to save.
export function validateApplicationInput(requestBody) {
  const errors = [];

  const company = cleanText(requestBody.company);
  const role = cleanText(requestBody.role);
  const location = cleanText(requestBody.location);
  const jobLink = cleanText(requestBody.jobLink);
  const notes = cleanText(requestBody.notes);
  const status = cleanText(requestBody.status) || 'Applied';
  const dateApplied = cleanText(requestBody.dateApplied);
  const followUpDate = cleanText(requestBody.followUpDate);

  if (company === '') {
    errors.push('Company is required.');
  }
  if (role === '') {
    errors.push('Role is required.');
  }
  if (company.length > 100 || role.length > 100 || location.length > 100) {
    errors.push('Company, role, and location must be 100 characters or less.');
  }
  if (!allowedStatuses.includes(status)) {
    errors.push(`Status must be one of: ${allowedStatuses.join(', ')}.`);
  }
  if (jobLink !== '' && !jobLink.startsWith('http://') && !jobLink.startsWith('https://')) {
    errors.push('Job link must start with http:// or https://');
  }
  if (jobLink.length > 500) {
    errors.push('Job link is too long.');
  }
  if (dateApplied !== '' && !isValidDateString(dateApplied)) {
    errors.push('Date applied must be a date like 2026-11-05.');
  }
  if (followUpDate !== '' && !isValidDateString(followUpDate)) {
    errors.push('Follow-up date must be a date like 2026-11-12.');
  }
  if (notes.length > 2000) {
    errors.push('Notes must be 2000 characters or less.');
  }

  const cleanApplication = {
    company,
    role,
    location,
    jobLink,
    status,
    // Empty dates are stored as NULL so "no date" is different from a real date.
    dateApplied: dateApplied === '' ? null : dateApplied,
    followUpDate: followUpDate === '' ? null : followUpDate,
    notes,
  };

  return { errors, cleanApplication };
}

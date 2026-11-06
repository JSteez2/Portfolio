// ApplicationCard.jsx
// Shows one application. The status dropdown saves right away, so you can
// move an application from "Applied" to "Interviewing" without opening the form.

import {
  allowedStatuses,
  statusesThatNeedFollowUp,
  getStatusClassName,
  formatDateForDisplay,
  getDaysUntil,
} from '../helpers.js';

function FollowUpBadge({ application }) {
  if (!application.followUpDate || !statusesThatNeedFollowUp.includes(application.status)) {
    return null;
  }

  const daysUntilFollowUp = getDaysUntil(application.followUpDate);
  let badgeText = `Follow up ${formatDateForDisplay(application.followUpDate)}`;
  let badgeClassName = 'follow-up-badge';

  if (daysUntilFollowUp < 0) {
    badgeText = `Follow-up overdue (${formatDateForDisplay(application.followUpDate)})`;
    badgeClassName += ' follow-up-overdue';
  } else if (daysUntilFollowUp === 0) {
    badgeText = 'Follow up today';
    badgeClassName += ' follow-up-soon';
  } else if (daysUntilFollowUp <= 7) {
    badgeClassName += ' follow-up-soon';
  }

  return <span className={badgeClassName}>{badgeText}</span>;
}

export default function ApplicationCard({ application, onStatusChange, onEdit, onDelete }) {
  return (
    <article className="application-card">
      <header className="application-card-header">
        <h3 className="company-name">{application.company}</h3>

        <select
          className={`status-select ${getStatusClassName(application.status)}`}
          value={application.status}
          onChange={(event) => onStatusChange(application, event.target.value)}
          aria-label={`Status for ${application.company}`}
        >
          {allowedStatuses.map((status) => (
            <option key={status} value={status}>
              {status}
            </option>
          ))}
        </select>
      </header>

      <p className="role-name">{application.role}</p>

      <div className="application-meta">
        {application.location && <span>{application.location}</span>}
        {application.dateApplied && <span>Applied {formatDateForDisplay(application.dateApplied)}</span>}
        <FollowUpBadge application={application} />
      </div>

      {application.notes && <p className="application-notes">{application.notes}</p>}

      <footer className="application-card-footer">
        {application.jobLink ? (
          <a href={application.jobLink} target="_blank" rel="noopener noreferrer">
            View posting ↗
          </a>
        ) : (
          <span />
        )}
        <div className="card-actions">
          <button type="button" className="button-quiet" onClick={() => onEdit(application)}>
            Edit
          </button>
          <button type="button" className="button-quiet button-danger" onClick={() => onDelete(application)}>
            Delete
          </button>
        </div>
      </footer>
    </article>
  );
}

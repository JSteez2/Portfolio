// ApplicationForm.jsx
// A pop-up form used for both adding a new application and editing an existing one.
// If applicationBeingEdited is null, it's a new application.

import { useEffect, useState } from 'react';
import { allowedStatuses, getTodayDateString } from '../helpers.js';

function getStartingFormValues(applicationBeingEdited) {
  if (applicationBeingEdited) {
    return {
      company: applicationBeingEdited.company,
      role: applicationBeingEdited.role,
      location: applicationBeingEdited.location,
      jobLink: applicationBeingEdited.jobLink,
      status: applicationBeingEdited.status,
      dateApplied: applicationBeingEdited.dateApplied || '',
      followUpDate: applicationBeingEdited.followUpDate || '',
      notes: applicationBeingEdited.notes,
    };
  }

  return {
    company: '',
    role: '',
    location: '',
    jobLink: '',
    status: 'Applied',
    dateApplied: getTodayDateString(),
    followUpDate: '',
    notes: '',
  };
}

export default function ApplicationForm({ applicationBeingEdited, onSave, onCancel }) {
  const [formValues, setFormValues] = useState(() => getStartingFormValues(applicationBeingEdited));
  const [errorMessages, setErrorMessages] = useState([]);
  const [isSaving, setIsSaving] = useState(false);

  const isEditing = applicationBeingEdited !== null;

  // Close the form when the Escape key is pressed.
  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        onCancel();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onCancel]);

  // One change handler for every field: the input's "name" says which value to update.
  function handleFieldChange(event) {
    const fieldName = event.target.name;
    const fieldValue = event.target.value;
    setFormValues({ ...formValues, [fieldName]: fieldValue });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setErrorMessages([]);
    setIsSaving(true);
    try {
      await onSave(formValues);
    } catch (saveError) {
      setErrorMessages(saveError.details || [saveError.message]);
      setIsSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      {/* stopPropagation keeps clicks inside the form from closing it */}
      <form
        className="modal"
        onSubmit={handleSubmit}
        onClick={(event) => event.stopPropagation()}
        aria-label={isEditing ? 'Edit application' : 'Add application'}
      >
        <h2>{isEditing ? 'Edit application' : 'Add an application'}</h2>

        <div className="form-grid">
          <label>
            Company *
            <input name="company" value={formValues.company} onChange={handleFieldChange} required autoFocus />
          </label>

          <label>
            Role *
            <input
              name="role"
              value={formValues.role}
              onChange={handleFieldChange}
              placeholder="Software Engineering Intern"
              required
            />
          </label>

          <label>
            Location
            <input
              name="location"
              value={formValues.location}
              onChange={handleFieldChange}
              placeholder="San Francisco, CA or Remote"
            />
          </label>

          <label>
            Status
            <select name="status" value={formValues.status} onChange={handleFieldChange}>
              {allowedStatuses.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </label>

          <label>
            Date applied
            <input type="date" name="dateApplied" value={formValues.dateApplied} onChange={handleFieldChange} />
          </label>

          <label>
            Follow-up date
            <input type="date" name="followUpDate" value={formValues.followUpDate} onChange={handleFieldChange} />
          </label>

          <label className="form-grid-full">
            Job posting link
            <input
              type="url"
              name="jobLink"
              value={formValues.jobLink}
              onChange={handleFieldChange}
              placeholder="https://"
            />
          </label>

          <label className="form-grid-full">
            Notes
            <textarea
              name="notes"
              value={formValues.notes}
              onChange={handleFieldChange}
              rows={4}
              placeholder="Recruiter name, referral, interview prep, anything to remember"
            />
          </label>
        </div>

        {errorMessages.length > 0 && (
          <ul className="form-error" role="alert">
            {errorMessages.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        )}

        <div className="modal-actions">
          <button type="button" className="button-quiet" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="button-primary" disabled={isSaving}>
            {isSaving ? 'Saving…' : isEditing ? 'Save changes' : 'Add application'}
          </button>
        </div>
      </form>
    </div>
  );
}

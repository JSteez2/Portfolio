// Dashboard.jsx
// The main screen after you log in: stats, filters, the list of applications,
// and the add/edit form. It owns the data and passes it down to smaller components.

import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { allowedStatuses } from '../helpers.js';
import StatsBar from './StatsBar.jsx';
import ApplicationCard from './ApplicationCard.jsx';
import ApplicationForm from './ApplicationForm.jsx';

export default function Dashboard({ currentUser, onLoggedOut }) {
  const [applications, setApplications] = useState([]);
  const [stats, setStats] = useState(null);
  const [statusFilter, setStatusFilter] = useState('All');
  const [searchText, setSearchText] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  // Form state: isFormOpen shows the pop-up; applicationBeingEdited is null when adding a new one.
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [applicationBeingEdited, setApplicationBeingEdited] = useState(null);

  // Loads the list and the stats together. useCallback keeps the same function
  // between renders unless the filter or search changes.
  const loadDashboardData = useCallback(async () => {
    try {
      const [loadedApplications, loadedStats] = await Promise.all([
        api.getApplications(statusFilter, searchText),
        api.getStats(),
      ]);
      setApplications(loadedApplications);
      setStats(loadedStats);
      setErrorMessage('');
    } catch (loadError) {
      if (loadError.status === 401) {
        onLoggedOut(); // session expired
        return;
      }
      setErrorMessage(loadError.message);
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter, searchText, onLoggedOut]);

  // Reload whenever the filter or search changes. For search, wait 250ms after
  // the last keystroke so we don't send a request for every letter typed.
  useEffect(() => {
    const timerId = setTimeout(loadDashboardData, 250);
    return () => clearTimeout(timerId);
  }, [loadDashboardData]);

  function openAddForm() {
    setApplicationBeingEdited(null);
    setIsFormOpen(true);
  }

  function openEditForm(application) {
    setApplicationBeingEdited(application);
    setIsFormOpen(true);
  }

  const closeForm = useCallback(() => {
    setIsFormOpen(false);
    setApplicationBeingEdited(null);
  }, []);

  // Called by the form. If saving fails, the error is thrown back so the form can show it.
  async function handleSaveApplication(formValues) {
    if (applicationBeingEdited === null) {
      await api.createApplication(formValues);
    } else {
      await api.updateApplication(applicationBeingEdited.id, formValues);
    }
    closeForm();
    await loadDashboardData();
  }

  async function handleStatusChange(application, newStatus) {
    try {
      await api.updateApplication(application.id, { ...application, status: newStatus });
      await loadDashboardData();
    } catch (updateError) {
      setErrorMessage(updateError.message);
    }
  }

  async function handleDeleteApplication(application) {
    const userConfirmed = window.confirm(`Delete your ${application.company} application?`);
    if (!userConfirmed) {
      return;
    }
    try {
      await api.deleteApplication(application.id);
      await loadDashboardData();
    } catch (deleteError) {
      setErrorMessage(deleteError.message);
    }
  }

  async function handleLogOut() {
    await api.logOut();
    onLoggedOut();
  }

  const filterOptions = ['All', ...allowedStatuses];
  const hasNoApplicationsAtAll = stats !== null && stats.totalApplications === 0;

  return (
    <div className="dashboard">
      <header className="top-bar">
        <p className="brand-mark">Internship Tracker</p>
        <div className="top-bar-user">
          <span className="user-email">{currentUser.email}</span>
          <button type="button" className="button-quiet" onClick={handleLogOut}>
            Log out
          </button>
        </div>
      </header>

      <main className="dashboard-main">
        <StatsBar stats={stats} />

        <section className="toolbar" aria-label="Filter applications">
          <div className="filter-chips">
            {filterOptions.map((option) => {
              const count =
                option === 'All'
                  ? stats?.totalApplications
                  : stats?.countsByStatus[option];
              return (
                <button
                  key={option}
                  type="button"
                  className={statusFilter === option ? 'filter-chip filter-chip-active' : 'filter-chip'}
                  onClick={() => setStatusFilter(option)}
                  aria-pressed={statusFilter === option}
                >
                  {option}
                  {count !== undefined && <span className="filter-chip-count">{count}</span>}
                </button>
              );
            })}
          </div>

          <div className="toolbar-row">
            <input
              type="search"
              className="search-input"
              placeholder="Search company, role, or location"
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              aria-label="Search applications"
            />
            <button type="button" className="button-primary" onClick={openAddForm}>
              + Add application
            </button>
          </div>
        </section>

        {errorMessage && (
          <p className="form-error" role="alert">
            {errorMessage}
          </p>
        )}

        {isLoading && <p className="empty-state">Loading your applications…</p>}

        {!isLoading && hasNoApplicationsAtAll && (
          <div className="empty-state">
            <h2>No applications yet</h2>
            <p>Add the first internship you've applied to, or one you plan to apply to.</p>
            <button type="button" className="button-primary" onClick={openAddForm}>
              + Add your first application
            </button>
          </div>
        )}

        {!isLoading && !hasNoApplicationsAtAll && applications.length === 0 && (
          <p className="empty-state">Nothing matches that filter or search.</p>
        )}

        <section className="application-list">
          {applications.map((application) => (
            <ApplicationCard
              key={application.id}
              application={application}
              onStatusChange={handleStatusChange}
              onEdit={openEditForm}
              onDelete={handleDeleteApplication}
            />
          ))}
        </section>
      </main>

      {isFormOpen && (
        <ApplicationForm
          applicationBeingEdited={applicationBeingEdited}
          onSave={handleSaveApplication}
          onCancel={closeForm}
        />
      )}
    </div>
  );
}

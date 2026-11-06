// applicationRoutes.js
// Create, read, update, and delete (CRUD) job applications, plus a stats summary.
// Every query includes "userId = ?" so people can only ever see their own data.

import express from 'express';
import {
  allowedStatuses,
  statusesThatNeedFollowUp,
  statusesThatMeanHeardBack,
  validateApplicationInput,
} from './validation.js';
import { getDateStringDaysFromToday } from './dates.js';

export function createApplicationsRouter(database) {
  const router = express.Router();

  const findApplicationForUser = database.prepare(
    'SELECT * FROM applications WHERE id = ? AND userId = ?'
  );

  const insertApplication = database.prepare(`
    INSERT INTO applications
      (userId, company, role, location, jobLink, status, dateApplied, followUpDate, notes)
    VALUES
      (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const updateApplication = database.prepare(`
    UPDATE applications
    SET company = ?, role = ?, location = ?, jobLink = ?, status = ?,
        dateApplied = ?, followUpDate = ?, notes = ?, updatedAt = datetime('now')
    WHERE id = ? AND userId = ?
  `);

  const deleteApplication = database.prepare(
    'DELETE FROM applications WHERE id = ? AND userId = ?'
  );

  // GET /api/applications?status=Applied&search=google
  router.get('/', (request, response) => {
    const statusFilter = typeof request.query.status === 'string' ? request.query.status : '';
    const searchText = typeof request.query.search === 'string' ? request.query.search.trim() : '';

    // Build the SQL step by step. Values always go in the parameters list (the ? marks),
    // never pasted into the SQL string, which is what prevents SQL injection.
    let sql = 'SELECT * FROM applications WHERE userId = ?';
    const sqlParameters = [request.userId];

    if (statusFilter !== '' && statusFilter !== 'All') {
      sql += ' AND status = ?';
      sqlParameters.push(statusFilter);
    }

    if (searchText !== '') {
      sql += ' AND (company LIKE ? OR role LIKE ? OR location LIKE ?)';
      const searchPattern = `%${searchText}%`;
      sqlParameters.push(searchPattern, searchPattern, searchPattern);
    }

    // Newest first. Applications with no date applied fall back to when they were added.
    sql += ' ORDER BY COALESCE(dateApplied, date(createdAt)) DESC, id DESC';

    const applications = database.prepare(sql).all(...sqlParameters);
    return response.json(applications);
  });

  // GET /api/applications/stats
  // This route must come before "/:id", or Express would treat "stats" as an id.
  router.get('/stats', (request, response) => {
    const applications = database
      .prepare('SELECT status, followUpDate FROM applications WHERE userId = ?')
      .all(request.userId);

    const countsByStatus = {};
    for (const status of allowedStatuses) {
      countsByStatus[status] = 0;
    }

    let appliedCount = 0;
    let heardBackCount = 0;
    let followUpsDueCount = 0;
    const oneWeekFromToday = getDateStringDaysFromToday(7);

    for (const application of applications) {
      countsByStatus[application.status] += 1;

      // Wishlist means you haven't applied yet.
      if (application.status !== 'Wishlist') {
        appliedCount += 1;
      }

      if (statusesThatMeanHeardBack.includes(application.status)) {
        heardBackCount += 1;
      }

      // Due this week, or already overdue, and still waiting on the company.
      const hasFollowUpSoon =
        application.followUpDate !== null && application.followUpDate <= oneWeekFromToday;
      if (hasFollowUpSoon && statusesThatNeedFollowUp.includes(application.status)) {
        followUpsDueCount += 1;
      }
    }

    let responseRatePercent = 0;
    if (appliedCount > 0) {
      responseRatePercent = Math.round((heardBackCount / appliedCount) * 100);
    }

    return response.json({
      totalApplications: applications.length,
      appliedCount,
      heardBackCount,
      responseRatePercent,
      followUpsDueCount,
      countsByStatus,
    });
  });

  // POST /api/applications
  router.post('/', (request, response) => {
    const { errors, cleanApplication } = validateApplicationInput(request.body);
    if (errors.length > 0) {
      return response.status(400).json({ error: errors[0], details: errors });
    }

    const insertResult = insertApplication.run(
      request.userId,
      cleanApplication.company,
      cleanApplication.role,
      cleanApplication.location,
      cleanApplication.jobLink,
      cleanApplication.status,
      cleanApplication.dateApplied,
      cleanApplication.followUpDate,
      cleanApplication.notes
    );

    const newApplication = findApplicationForUser.get(
      Number(insertResult.lastInsertRowid),
      request.userId
    );
    return response.status(201).json(newApplication);
  });

  // PUT /api/applications/:id
  router.put('/:id', (request, response) => {
    const applicationId = Number(request.params.id);
    if (!Number.isInteger(applicationId)) {
      return response.status(400).json({ error: 'Application id must be a number.' });
    }

    const { errors, cleanApplication } = validateApplicationInput(request.body);
    if (errors.length > 0) {
      return response.status(400).json({ error: errors[0], details: errors });
    }

    const updateResult = updateApplication.run(
      cleanApplication.company,
      cleanApplication.role,
      cleanApplication.location,
      cleanApplication.jobLink,
      cleanApplication.status,
      cleanApplication.dateApplied,
      cleanApplication.followUpDate,
      cleanApplication.notes,
      applicationId,
      request.userId
    );

    // 0 rows changed means it doesn't exist OR it belongs to someone else.
    // We answer 404 either way so we don't reveal which.
    if (updateResult.changes === 0) {
      return response.status(404).json({ error: 'Application not found.' });
    }

    return response.json(findApplicationForUser.get(applicationId, request.userId));
  });

  // DELETE /api/applications/:id
  router.delete('/:id', (request, response) => {
    const applicationId = Number(request.params.id);
    if (!Number.isInteger(applicationId)) {
      return response.status(400).json({ error: 'Application id must be a number.' });
    }

    const deleteResult = deleteApplication.run(applicationId, request.userId);

    if (deleteResult.changes === 0) {
      return response.status(404).json({ error: 'Application not found.' });
    }

    return response.status(204).end();
  });

  return router;
}

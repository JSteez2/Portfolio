// applicationRoutes.js
// Create, read, update, and delete (CRUD) job applications, plus a stats summary.
// Every query includes "user_id = ..." so people can only ever see their own data.
//
// In Postgres, values go into the SQL as $1, $2, $3 ... and the actual values are
// passed separately in an array. Never paste user input into the SQL string itself:
// keeping them separate is what prevents SQL injection.

import express from 'express';
import {
  allowedStatuses,
  statusesThatNeedFollowUp,
  statusesThatMeanHeardBack,
  validateApplicationInput,
  cleanText,
} from './validation.js';
import { getDateStringDaysFromToday } from './dates.js';

// The columns we send back to the React app, renamed from snake_case to camelCase.
// to_char(..., 'YYYY-MM-DD') turns a DATE into a plain "2026-11-05" string.
const applicationColumns = `
  id,
  company,
  role,
  location,
  job_link                                 AS "jobLink",
  status,
  to_char(date_applied, 'YYYY-MM-DD')      AS "dateApplied",
  to_char(follow_up_date, 'YYYY-MM-DD')    AS "followUpDate",
  notes,
  created_at                               AS "createdAt",
  updated_at                               AS "updatedAt"
`;

// Postgres INTEGER ids go from 1 up to 2,147,483,647.
// Returns the id as a number, or null if the text can't be a real id.
function parseApplicationId(idText) {
  const applicationId = Number(idText);
  const isWholeNumber = Number.isInteger(applicationId);
  const isInRange = applicationId >= 1 && applicationId <= 2147483647;
  if (isWholeNumber && isInRange) {
    return applicationId;
  }
  return null;
}

export function createApplicationsRouter(database) {
  const router = express.Router();

  // GET /api/applications?status=Applied&search=google
  router.get('/', async (request, response) => {
    const statusFilter = cleanText(request.query.status);
    const searchText = cleanText(request.query.search);

    // Build the SQL step by step. Each time we add a value to sqlValues,
    // its position in the array becomes its $ number.
    let sql = `SELECT ${applicationColumns} FROM applications WHERE user_id = $1`;
    const sqlValues = [request.userId];

    if (statusFilter !== '' && statusFilter !== 'All') {
      sqlValues.push(statusFilter);
      sql += ` AND status = $${sqlValues.length}`;
    }

    if (searchText !== '') {
      sqlValues.push(`%${searchText}%`);
      const searchPlaceholder = `$${sqlValues.length}`;
      // ILIKE is a case-insensitive LIKE, so "goo" finds "Google".
      sql += ` AND (company ILIKE ${searchPlaceholder}`;
      sql += ` OR role ILIKE ${searchPlaceholder}`;
      sql += ` OR location ILIKE ${searchPlaceholder})`;
    }

    // Newest first. Applications with no date applied fall back to when they were added.
    sql += ' ORDER BY COALESCE(date_applied, created_at::date) DESC, id DESC';

    const applications = await database.query(sql, sqlValues);
    return response.json(applications);
  });

  // GET /api/applications/stats
  // This route must come before "/:id", or Express would treat "stats" as an id.
  router.get('/stats', async (request, response) => {
    const applications = await database.query(
      `SELECT status, to_char(follow_up_date, 'YYYY-MM-DD') AS "followUpDate"
       FROM applications
       WHERE user_id = $1`,
      [request.userId]
    );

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
      // "YYYY-MM-DD" strings sort the same way as the dates they stand for.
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
  router.post('/', async (request, response) => {
    const { errors, cleanApplication } = validateApplicationInput(request.body);
    if (errors.length > 0) {
      return response.status(400).json({ error: errors[0], details: errors });
    }

    // RETURNING sends back the new row, so we don't need a second query to read it.
    const rows = await database.query(
      `INSERT INTO applications
         (user_id, company, role, location, job_link, status, date_applied, follow_up_date, notes)
       VALUES
         ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING ${applicationColumns}`,
      [
        request.userId,
        cleanApplication.company,
        cleanApplication.role,
        cleanApplication.location,
        cleanApplication.jobLink,
        cleanApplication.status,
        cleanApplication.dateApplied,
        cleanApplication.followUpDate,
        cleanApplication.notes,
      ]
    );

    return response.status(201).json(rows[0]);
  });

  // PUT /api/applications/:id
  router.put('/:id', async (request, response) => {
    const applicationId = parseApplicationId(request.params.id);
    if (applicationId === null) {
      return response.status(400).json({ error: 'Application id must be a positive whole number.' });
    }

    const { errors, cleanApplication } = validateApplicationInput(request.body);
    if (errors.length > 0) {
      return response.status(400).json({ error: errors[0], details: errors });
    }

    const rows = await database.query(
      `UPDATE applications
       SET company = $1, role = $2, location = $3, job_link = $4, status = $5,
           date_applied = $6, follow_up_date = $7, notes = $8, updated_at = now()
       WHERE id = $9 AND user_id = $10
       RETURNING ${applicationColumns}`,
      [
        cleanApplication.company,
        cleanApplication.role,
        cleanApplication.location,
        cleanApplication.jobLink,
        cleanApplication.status,
        cleanApplication.dateApplied,
        cleanApplication.followUpDate,
        cleanApplication.notes,
        applicationId,
        request.userId,
      ]
    );

    // No row came back: it doesn't exist OR it belongs to someone else.
    // We answer 404 either way so we don't reveal which.
    if (rows.length === 0) {
      return response.status(404).json({ error: 'Application not found.' });
    }

    return response.json(rows[0]);
  });

  // DELETE /api/applications/:id
  router.delete('/:id', async (request, response) => {
    const applicationId = parseApplicationId(request.params.id);
    if (applicationId === null) {
      return response.status(400).json({ error: 'Application id must be a positive whole number.' });
    }

    const rows = await database.query(
      'DELETE FROM applications WHERE id = $1 AND user_id = $2 RETURNING id',
      [applicationId, request.userId]
    );

    if (rows.length === 0) {
      return response.status(404).json({ error: 'Application not found.' });
    }

    return response.status(204).end();
  });

  return router;
}

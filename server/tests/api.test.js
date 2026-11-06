// api.test.js
// Automated tests for the API. Run them with: npm test
//
// By default each test gets a fresh in-memory PGlite database (real Postgres running
// inside Node), so tests never affect each other and you don't need to install anything.
//
// If TEST_DATABASE_URL is set, the same tests run against a real Postgres server instead.
// GitHub Actions does both. Warning: the tables in that database are emptied before every test.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { openDatabase } from '../src/database.js';
import { createApp } from '../src/app.js';
import { getDateStringDaysFromToday } from '../src/dates.js';

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

async function openEmptyTestDatabase() {
  if (testDatabaseUrl) {
    const database = await openDatabase({ databaseUrl: testDatabaseUrl });
    await database.query('TRUNCATE applications, users RESTART IDENTITY CASCADE');
    return database;
  }
  return openDatabase(); // no folder = in-memory PGlite
}

// "t" is the test itself. t.after() closes the database when the test finishes.
async function createTestApp(t) {
  const database = await openEmptyTestDatabase();
  t.after(() => database.close());
  return createApp({ database, jwtSecret: 'test-secret' });
}

// supertest's "agent" keeps cookies between requests, just like a browser.
async function createLoggedInAgent(app, email = 'student@example.com') {
  const agent = request.agent(app);
  await agent.post('/api/auth/signup').send({ email, password: 'password123' }).expect(201);
  return agent;
}

const sampleApplication = {
  company: 'Acme Robotics',
  role: 'Software Engineering Intern',
  location: 'San Francisco, CA',
  jobLink: 'https://example.com/jobs/123',
  status: 'Applied',
  dateApplied: '2026-11-01',
  followUpDate: '',
  notes: 'Referred by a classmate.',
};

test('health check works', async (t) => {
  const app = await createTestApp(t);
  const response = await request(app).get('/api/health').expect(200);
  assert.equal(response.body.status, 'ok');
});

test('sign up logs you in and never returns the password hash', async (t) => {
  const app = await createTestApp(t);
  const agent = request.agent(app);

  const signupResponse = await agent
    .post('/api/auth/signup')
    .send({ email: '  Student@Example.com ', password: 'password123' })
    .expect(201);

  assert.equal(signupResponse.body.email, 'student@example.com'); // trimmed + lowercased
  assert.equal(signupResponse.body.passwordHash, undefined);

  const meResponse = await agent.get('/api/auth/me').expect(200);
  assert.equal(meResponse.body.email, 'student@example.com');
});

test('sign up rejects short passwords and duplicate emails', async (t) => {
  const app = await createTestApp(t);
  await request(app)
    .post('/api/auth/signup')
    .send({ email: 'a@b.com', password: 'short' })
    .expect(400);

  await createLoggedInAgent(app, 'taken@example.com');
  await request(app)
    .post('/api/auth/signup')
    .send({ email: 'taken@example.com', password: 'password123' })
    .expect(409);
});

test('login works with the right password and fails with the wrong one', async (t) => {
  const app = await createTestApp(t);
  await createLoggedInAgent(app, 'login@example.com');

  await request(app)
    .post('/api/auth/login')
    .send({ email: 'login@example.com', password: 'wrong-password' })
    .expect(401);

  await request(app)
    .post('/api/auth/login')
    .send({ email: 'nobody@example.com', password: 'password123' })
    .expect(401);

  const agent = request.agent(app);
  await agent
    .post('/api/auth/login')
    .send({ email: 'login@example.com', password: 'password123' })
    .expect(200);
  await agent.get('/api/auth/me').expect(200);
});

test('logout clears the login cookie', async (t) => {
  const app = await createTestApp(t);
  const agent = await createLoggedInAgent(app);
  await agent.post('/api/auth/logout').expect(204);
  await agent.get('/api/auth/me').expect(401);
});

test('applications require login', async (t) => {
  const app = await createTestApp(t);
  await request(app).get('/api/applications').expect(401);
  await request(app).post('/api/applications').send(sampleApplication).expect(401);
});

test('a forged login cookie is rejected', async (t) => {
  const app = await createTestApp(t);
  await request(app)
    .get('/api/applications')
    .set('Cookie', 'token=not-a-real-token')
    .expect(401);
});

test('create, read, update, and delete an application', async (t) => {
  const app = await createTestApp(t);
  const agent = await createLoggedInAgent(app);

  // Create
  const createResponse = await agent.post('/api/applications').send(sampleApplication).expect(201);
  const applicationId = createResponse.body.id;
  assert.equal(createResponse.body.company, 'Acme Robotics');
  assert.equal(createResponse.body.dateApplied, '2026-11-01'); // dates come back as plain strings
  assert.equal(createResponse.body.followUpDate, null); // empty date is saved as null

  // Read
  const listResponse = await agent.get('/api/applications').expect(200);
  assert.equal(listResponse.body.length, 1);

  // Update
  const updateResponse = await agent
    .put(`/api/applications/${applicationId}`)
    .send({ ...sampleApplication, status: 'Interviewing' })
    .expect(200);
  assert.equal(updateResponse.body.status, 'Interviewing');

  // Delete
  await agent.delete(`/api/applications/${applicationId}`).expect(204);
  const listAfterDelete = await agent.get('/api/applications').expect(200);
  assert.equal(listAfterDelete.body.length, 0);
});

test('bad input is rejected with a helpful message', async (t) => {
  const app = await createTestApp(t);
  const agent = await createLoggedInAgent(app);

  const missingCompany = await agent
    .post('/api/applications')
    .send({ ...sampleApplication, company: '   ' })
    .expect(400);
  assert.match(missingCompany.body.error, /Company is required/);

  await agent.post('/api/applications').send({ ...sampleApplication, status: 'Ghosted' }).expect(400);
  await agent.post('/api/applications').send({ ...sampleApplication, dateApplied: '2026-13-45' }).expect(400);
  await agent.post('/api/applications').send({ ...sampleApplication, dateApplied: '2026-02-30' }).expect(400);
  await agent.post('/api/applications').send({ ...sampleApplication, jobLink: 'javascript:alert(1)' }).expect(400);
  await agent.delete('/api/applications/not-a-number').expect(400);
  await agent.delete('/api/applications/99999999999').expect(400); // too big for a Postgres INTEGER
  await agent.put('/api/applications/-4').send(sampleApplication).expect(400);

  // Leap days are real dates, though.
  await agent.post('/api/applications').send({ ...sampleApplication, dateApplied: '2028-02-29' }).expect(201);

  // Postgres rejects the "null character", so it gets stripped instead of crashing the server.
  const withNullCharacter = await agent
    .post('/api/applications')
    .send({ ...sampleApplication, company: 'Acme\u0000 Robotics' })
    .expect(201);
  assert.equal(withNullCharacter.body.company, 'Acme Robotics');
  await agent.get('/api/applications?search=%00').expect(200);

  await agent
    .post('/api/applications')
    .set('Content-Type', 'application/json')
    .send('{ this is not json')
    .expect(400);
});

test('you can filter by status and search by company or role', async (t) => {
  const app = await createTestApp(t);
  const agent = await createLoggedInAgent(app);

  await agent.post('/api/applications').send({ ...sampleApplication, company: 'Google', status: 'Applied' });
  await agent.post('/api/applications').send({ ...sampleApplication, company: 'Rivian', status: 'Interviewing' });
  await agent.post('/api/applications').send({ ...sampleApplication, company: 'Stripe', role: 'Data Intern', status: 'Applied' });

  const appliedOnly = await agent.get('/api/applications?status=Applied').expect(200);
  assert.equal(appliedOnly.body.length, 2);

  const searchCompany = await agent.get('/api/applications?search=goo').expect(200);
  assert.equal(searchCompany.body.length, 1);
  assert.equal(searchCompany.body[0].company, 'Google');

  const searchRole = await agent.get('/api/applications?search=data').expect(200);
  assert.equal(searchRole.body[0].company, 'Stripe');
});

test("users can't see or change each other's applications", async (t) => {
  const app = await createTestApp(t);
  const firstUser = await createLoggedInAgent(app, 'first@example.com');
  const secondUser = await createLoggedInAgent(app, 'second@example.com');

  const created = await firstUser.post('/api/applications').send(sampleApplication).expect(201);
  const firstUsersApplicationId = created.body.id;

  const secondUsersList = await secondUser.get('/api/applications').expect(200);
  assert.equal(secondUsersList.body.length, 0);

  await secondUser.put(`/api/applications/${firstUsersApplicationId}`).send(sampleApplication).expect(404);
  await secondUser.delete(`/api/applications/${firstUsersApplicationId}`).expect(404);
});

test('stats count statuses, response rate, and follow-ups due', async (t) => {
  const app = await createTestApp(t);
  const agent = await createLoggedInAgent(app);

  const inThreeDays = getDateStringDaysFromToday(3);
  const inThirtyDays = getDateStringDaysFromToday(30);

  await agent.post('/api/applications').send({ ...sampleApplication, status: 'Wishlist' });
  await agent.post('/api/applications').send({ ...sampleApplication, status: 'Applied', followUpDate: inThreeDays });
  await agent.post('/api/applications').send({ ...sampleApplication, status: 'Applied', followUpDate: inThirtyDays });
  await agent.post('/api/applications').send({ ...sampleApplication, status: 'Interviewing' });
  await agent.post('/api/applications').send({ ...sampleApplication, status: 'Rejected', followUpDate: inThreeDays });

  const stats = (await agent.get('/api/applications/stats').expect(200)).body;

  assert.equal(stats.totalApplications, 5);
  assert.equal(stats.appliedCount, 4); // everything except Wishlist
  assert.equal(stats.heardBackCount, 2); // Interviewing + Rejected
  assert.equal(stats.responseRatePercent, 50);
  assert.equal(stats.followUpsDueCount, 1); // Rejected ones don't need a follow-up
  assert.equal(stats.countsByStatus.Applied, 2);
  assert.equal(stats.countsByStatus.Offer, 0);
});

test('saved data is still there after the server restarts', async (t) => {
  // Simulate a restart: open the database, save something, close it, then open it again.
  // Locally that means a PGlite folder on disk; in CI it's the real Postgres server.
  let localDataFolder;
  if (!testDatabaseUrl) {
    localDataFolder = fs.mkdtempSync(path.join(os.tmpdir(), 'tracker-test-'));
    t.after(() => fs.rmSync(localDataFolder, { recursive: true, force: true }));
  }

  const firstDatabase = await openDatabase({ databaseUrl: testDatabaseUrl, localDataFolder });
  if (testDatabaseUrl) {
    await firstDatabase.query('TRUNCATE applications, users RESTART IDENTITY CASCADE');
  }
  const firstApp = createApp({ database: firstDatabase, jwtSecret: 'test-secret' });
  const firstAgent = await createLoggedInAgent(firstApp, 'restart@example.com');
  await firstAgent.post('/api/applications').send(sampleApplication).expect(201);
  await firstDatabase.close();

  // "Restart": a brand-new connection and a brand-new app.
  const secondDatabase = await openDatabase({ databaseUrl: testDatabaseUrl, localDataFolder });
  t.after(() => secondDatabase.close());
  const secondApp = createApp({ database: secondDatabase, jwtSecret: 'test-secret' });
  const secondAgent = request.agent(secondApp);

  await secondAgent
    .post('/api/auth/login')
    .send({ email: 'restart@example.com', password: 'password123' })
    .expect(200);

  const listResponse = await secondAgent.get('/api/applications').expect(200);
  assert.equal(listResponse.body.length, 1);
  assert.equal(listResponse.body[0].company, 'Acme Robotics');
  assert.equal(listResponse.body[0].dateApplied, '2026-11-01');
});

// database.js
// Connects to PostgreSQL and creates the tables if they don't exist yet.
//
// There are two ways this runs:
//   1. DATABASE_URL is set (production, e.g. a free Neon database):
//      we connect to a real Postgres server with the "pg" library.
//      The data lives on that server, so it survives restarts and redeploys.
//   2. DATABASE_URL is NOT set (your laptop, and the tests):
//      we use PGlite, which is real Postgres compiled to WebAssembly and running
//      inside Node. Nothing to install. It saves to a folder on disk,
//      or keeps everything in memory if no folder is given (tests do that).
//
// Both are wrapped in the same small object, so the rest of the app only ever calls:
//   await database.query(sql, values)   -> returns an array of row objects

import pg from 'pg';
import { PGlite } from '@electric-sql/pglite';

// Postgres style is snake_case column names. The route files turn them into
// camelCase (e.g. job_link AS "jobLink") before sending them to the React app.
const createTablesSql = `
  CREATE TABLE IF NOT EXISTS users (
    id            SERIAL      PRIMARY KEY,
    email         TEXT        NOT NULL UNIQUE,
    password_hash TEXT        NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
  );

  CREATE TABLE IF NOT EXISTS applications (
    id             SERIAL      PRIMARY KEY,
    user_id        INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    company        TEXT        NOT NULL,
    role           TEXT        NOT NULL,
    location       TEXT        NOT NULL DEFAULT '',
    job_link       TEXT        NOT NULL DEFAULT '',
    status         TEXT        NOT NULL DEFAULT 'Applied',
    date_applied   DATE,
    follow_up_date DATE,
    notes          TEXT        NOT NULL DEFAULT '',
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
  );

  -- Every query filters by user_id, so an index keeps those lookups fast.
  CREATE INDEX IF NOT EXISTS idx_applications_user_id ON applications(user_id);
`;

export async function openDatabase({ databaseUrl, localDataFolder } = {}) {
  let database;

  if (databaseUrl) {
    database = connectToPostgresServer(databaseUrl);
  } else {
    database = await startLocalPglite(localDataFolder);
  }

  await database.runSqlScript(createTablesSql);
  return database;
}

function connectToPostgresServer(databaseUrl) {
  // A pool keeps a few connections open and reuses them, instead of
  // opening a brand-new connection for every request.
  const connectionPool = new pg.Pool({ connectionString: databaseUrl, max: 5 });

  return {
    kind: 'postgres',

    async query(sql, values = []) {
      const result = await connectionPool.query(sql, values);
      return result.rows;
    },

    // Runs several SQL statements at once (no values allowed).
    async runSqlScript(sql) {
      await connectionPool.query(sql);
    },

    async close() {
      await connectionPool.end();
    },
  };
}

async function startLocalPglite(localDataFolder) {
  // No folder means an in-memory database that disappears when the program stops.
  let pglite;
  if (localDataFolder) {
    pglite = new PGlite(localDataFolder);
  } else {
    pglite = new PGlite();
  }
  await pglite.waitReady;

  return {
    kind: 'pglite',

    async query(sql, values = []) {
      const result = await pglite.query(sql, values);
      return result.rows;
    },

    async runSqlScript(sql) {
      await pglite.exec(sql);
    },

    async close() {
      await pglite.close();
    },
  };
}

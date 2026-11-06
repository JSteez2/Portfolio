// database.js
// Opens the SQLite database and creates the tables if they don't exist yet.
// We use Node's built-in SQLite module (node:sqlite), so there is no
// database server to install. The whole database is one file on disk.

import { DatabaseSync } from 'node:sqlite';

export function openDatabase(databaseFilePath) {
  // ':memory:' gives a throwaway database that lives only in RAM (used by the tests).
  const database = new DatabaseSync(databaseFilePath);

  // SQLite doesn't enforce foreign keys unless you turn them on.
  database.exec('PRAGMA foreign_keys = ON;');

  database.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      email        TEXT    NOT NULL UNIQUE,
      passwordHash TEXT    NOT NULL,
      createdAt    TEXT    NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS applications (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      userId       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      company      TEXT    NOT NULL,
      role         TEXT    NOT NULL,
      location     TEXT    NOT NULL DEFAULT '',
      jobLink      TEXT    NOT NULL DEFAULT '',
      status       TEXT    NOT NULL DEFAULT 'Applied',
      dateApplied  TEXT,
      followUpDate TEXT,
      notes        TEXT    NOT NULL DEFAULT '',
      createdAt    TEXT    NOT NULL DEFAULT (datetime('now')),
      updatedAt    TEXT    NOT NULL DEFAULT (datetime('now'))
    );

    -- Every query filters by userId, so an index makes those lookups fast.
    CREATE INDEX IF NOT EXISTS idx_applications_userId ON applications(userId);
  `);

  return database;
}

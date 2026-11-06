// server.js
// Entry point: reads settings, opens the database, and starts listening for requests.
// Run it with: npm run dev   (restarts automatically when you save a file)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase } from './database.js';
import { createApp } from './app.js';

const currentFolder = path.dirname(fileURLToPath(import.meta.url));

// Settings come from environment variables (see .env.example), with safe defaults for local dev.
const port = Number(process.env.PORT) || 3001;
const databaseFilePath =
  process.env.DATABASE_FILE || path.join(currentFolder, '..', 'data', 'tracker.db');

let jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
  if (process.env.NODE_ENV === 'production') {
    // Refuse to start in production without a real secret, or anyone could forge logins.
    throw new Error('JWT_SECRET must be set in production.');
  }
  jwtSecret = 'local-development-secret-do-not-use-in-production';
  console.warn('JWT_SECRET is not set, so a development-only secret is being used.');
}

// Make sure the folder for the database file exists.
fs.mkdirSync(path.dirname(databaseFilePath), { recursive: true });
const database = openDatabase(databaseFilePath);

// The React app gets built into client/dist (npm run build).
const clientBuildFolder = path.join(currentFolder, '..', '..', 'client', 'dist');

const app = createApp({ database, jwtSecret, clientBuildFolder });

app.listen(port, () => {
  console.log(`Internship Tracker API running at http://localhost:${port}`);
});

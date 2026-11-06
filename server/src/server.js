// server.js
// Entry point: reads settings, connects to the database, and starts listening for requests.
// Run it with: npm run dev   (restarts automatically when you save a file)

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase } from './database.js';
import { createApp } from './app.js';

const currentFolder = path.dirname(fileURLToPath(import.meta.url));

// Settings come from environment variables (see .env.example), with safe defaults for local dev.
const port = Number(process.env.PORT) || 3001;
const isProduction = process.env.NODE_ENV === 'production';

let jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
  if (isProduction) {
    // Refuse to start in production without a real secret, or anyone could forge logins.
    throw new Error('JWT_SECRET must be set in production.');
  }
  jwtSecret = 'local-development-secret-do-not-use-in-production';
  console.warn('JWT_SECRET is not set, so a development-only secret is being used.');
}

// DATABASE_URL set    -> real Postgres server (e.g. Neon). Data survives restarts and redeploys.
// DATABASE_URL not set -> local PGlite database saved in server/data/pglite.
const databaseUrl = process.env.DATABASE_URL;
const localDataFolder =
  process.env.LOCAL_DATA_FOLDER || path.join(currentFolder, '..', 'data', 'pglite');

if (databaseUrl) {
  console.log('Connecting to Postgres using DATABASE_URL...');
} else {
  console.log(`DATABASE_URL is not set, so using a local PGlite database in ${localDataFolder}`);
  if (isProduction) {
    console.warn(
      'WARNING: on hosts like Render, local files are wiped on every restart. ' +
        'Set DATABASE_URL to a hosted Postgres database to keep your data.'
    );
  }
}

const database = await openDatabase({ databaseUrl, localDataFolder });

// The React app gets built into client/dist (npm run build).
const clientBuildFolder = path.join(currentFolder, '..', '..', 'client', 'dist');

const app = createApp({ database, jwtSecret, clientBuildFolder });

const server = app.listen(port, () => {
  console.log(`Internship Tracker running at http://localhost:${port}`);
});

// When the server is stopped (Ctrl+C, or the host shutting it down),
// finish open requests and close the database cleanly so nothing is lost.
async function shutDown() {
  console.log('Shutting down...');
  server.close();
  await database.close();
  process.exit(0);
}
process.on('SIGINT', shutDown);
process.on('SIGTERM', shutDown);

// app.js
// Builds the Express app. This is kept separate from server.js so the tests
// can create an app with a throwaway in-memory database and no open port.

import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';
import { createAuthRouter, requireLogin } from './authRoutes.js';
import { createApplicationsRouter } from './applicationRoutes.js';

export function createApp({ database, jwtSecret, clientBuildFolder }) {
  const app = express();

  // Read JSON request bodies (and refuse huge ones) and read cookies.
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  // A quick "is the server up?" check, handy for hosting platforms.
  app.get('/api/health', (request, response) => {
    response.json({ status: 'ok' });
  });

  app.use('/api/auth', createAuthRouter(database, jwtSecret));

  // Every /api/applications route requires a logged-in user.
  app.use('/api/applications', requireLogin(jwtSecret), createApplicationsRouter(database));

  // Any other /api path that didn't match above.
  app.use('/api', (request, response) => {
    response.status(404).json({ error: 'Not found.' });
  });

  // In production, the same server also hands out the built React app.
  if (clientBuildFolder && fs.existsSync(clientBuildFolder)) {
    app.use(express.static(clientBuildFolder));

    // Any non-API URL gets index.html, and React takes it from there.
    app.get('/{*anyPath}', (request, response) => {
      response.sendFile(path.join(clientBuildFolder, 'index.html'));
    });
  }

  // Error handler: Express sends any thrown error here.
  // (Express knows it's an error handler because it takes 4 arguments.)
  app.use((error, request, response, next) => {
    if (error.type === 'entity.parse.failed') {
      return response.status(400).json({ error: 'Request body must be valid JSON.' });
    }
    console.error(error);
    return response.status(500).json({ error: 'Something went wrong on the server.' });
  });

  return app;
}

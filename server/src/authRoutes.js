// authRoutes.js
// Sign up, log in, log out, and "who am I?" routes.
//
// How login works:
//   1. Passwords are never stored. We store a bcrypt hash (a one-way scramble).
//   2. When you log in, the server signs a JSON Web Token (JWT) that says "this is user 7".
//   3. The token goes in an httpOnly cookie, so browser JavaScript can't read it
//      (that protects it from cross-site scripting attacks).
//   4. The browser sends the cookie back automatically on every request,
//      and requireLogin() checks it before letting the request through.

import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { validateEmailAndPassword } from './validation.js';

const loginCookieName = 'token';
const sevenDaysInMilliseconds = 7 * 24 * 60 * 60 * 1000;
const bcryptSaltRounds = 10;

export function createAuthRouter(database, jwtSecret) {
  const router = express.Router();

  const findUserByEmail = database.prepare('SELECT * FROM users WHERE email = ?');
  const findUserById = database.prepare('SELECT id, email, createdAt FROM users WHERE id = ?');
  const insertUser = database.prepare('INSERT INTO users (email, passwordHash) VALUES (?, ?)');

  function setLoginCookie(response, userId) {
    const token = jwt.sign({ userId }, jwtSecret, { expiresIn: '7d' });
    response.cookie(loginCookieName, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production', // only send over HTTPS when deployed
      maxAge: sevenDaysInMilliseconds,
    });
  }

  // POST /api/auth/signup  { email, password }
  router.post('/signup', async (request, response) => {
    const { errors, email, password } = validateEmailAndPassword(request.body);
    if (errors.length > 0) {
      return response.status(400).json({ error: errors[0], details: errors });
    }

    const existingUser = findUserByEmail.get(email);
    if (existingUser) {
      return response.status(409).json({ error: 'An account with that email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, bcryptSaltRounds);
    const insertResult = insertUser.run(email, passwordHash);
    const newUserId = Number(insertResult.lastInsertRowid);

    setLoginCookie(response, newUserId);
    return response.status(201).json(findUserById.get(newUserId));
  });

  // POST /api/auth/login  { email, password }
  router.post('/login', async (request, response) => {
    const { email, password } = validateEmailAndPassword(request.body);
    const user = findUserByEmail.get(email);

    // Same message whether the email or the password is wrong,
    // so attackers can't use this to find out which emails have accounts.
    const wrongLoginMessage = 'Email or password is incorrect.';
    if (!user) {
      return response.status(401).json({ error: wrongLoginMessage });
    }

    const passwordMatches = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatches) {
      return response.status(401).json({ error: wrongLoginMessage });
    }

    setLoginCookie(response, user.id);
    return response.json(findUserById.get(user.id));
  });

  // POST /api/auth/logout
  router.post('/logout', (request, response) => {
    response.clearCookie(loginCookieName);
    return response.status(204).end();
  });

  // GET /api/auth/me  -> the logged-in user, or 401
  router.get('/me', requireLogin(jwtSecret), (request, response) => {
    const user = findUserById.get(request.userId);
    if (!user) {
      return response.status(401).json({ error: 'Please log in.' });
    }
    return response.json(user);
  });

  return router;
}

// Middleware: runs before protected routes. If the login cookie is valid,
// it saves the user's id on request.userId and lets the request continue.
export function requireLogin(jwtSecret) {
  return function checkLoginCookie(request, response, next) {
    const token = request.cookies[loginCookieName];
    if (!token) {
      return response.status(401).json({ error: 'Please log in.' });
    }

    try {
      const tokenContents = jwt.verify(token, jwtSecret);
      request.userId = tokenContents.userId;
      return next();
    } catch {
      // The token was edited, signed with a different secret, or expired.
      return response.status(401).json({ error: 'Your session expired. Please log in again.' });
    }
  };
}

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

// Postgres error code for "this value already exists in a UNIQUE column".
const uniqueViolationErrorCode = '23505';

export function createAuthRouter(database, jwtSecret) {
  const router = express.Router();

  async function findUserByEmail(email) {
    const rows = await database.query(
      'SELECT id, email, password_hash AS "passwordHash" FROM users WHERE email = $1',
      [email]
    );
    return rows[0]; // undefined if no user has that email
  }

  async function findUserById(userId) {
    const rows = await database.query(
      'SELECT id, email, created_at AS "createdAt" FROM users WHERE id = $1',
      [userId]
    );
    return rows[0];
  }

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

    const accountTakenMessage = 'An account with that email already exists.';
    const existingUser = await findUserByEmail(email);
    if (existingUser) {
      return response.status(409).json({ error: accountTakenMessage });
    }

    const passwordHash = await bcrypt.hash(password, bcryptSaltRounds);

    let newUser;
    try {
      const rows = await database.query(
        'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email, created_at AS "createdAt"',
        [email, passwordHash]
      );
      newUser = rows[0];
    } catch (insertError) {
      // Two sign-ups with the same email at the exact same moment:
      // the UNIQUE rule in the database stops the second one.
      if (insertError.code === uniqueViolationErrorCode) {
        return response.status(409).json({ error: accountTakenMessage });
      }
      throw insertError;
    }

    setLoginCookie(response, newUser.id);
    return response.status(201).json(newUser);
  });

  // POST /api/auth/login  { email, password }
  router.post('/login', async (request, response) => {
    const { email, password } = validateEmailAndPassword(request.body);
    const user = await findUserByEmail(email);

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
    return response.json(await findUserById(user.id));
  });

  // POST /api/auth/logout
  router.post('/logout', (request, response) => {
    response.clearCookie(loginCookieName);
    return response.status(204).end();
  });

  // GET /api/auth/me  -> the logged-in user, or 401
  router.get('/me', requireLogin(jwtSecret), async (request, response) => {
    const user = await findUserById(request.userId);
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

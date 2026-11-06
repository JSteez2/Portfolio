# Internship Tracker

[![CI](https://github.com/JSteez2/internship-tracker/actions/workflows/ci.yml/badge.svg)](https://github.com/JSteez2/internship-tracker/actions/workflows/ci.yml)

A full-stack web app for keeping track of internship applications: where you applied, what stage each one is in, when to follow up, and how often companies respond.

![Dashboard showing stats, status filters, and application cards](docs/screenshots/dashboard.png)

## Features

- **Accounts and login.** Passwords are hashed with bcrypt, and sessions use a signed JWT in an httpOnly cookie.
- **Track every application** with its company, role, location, posting link, date applied, follow-up date, and notes.
- **Move applications through stages** (Wishlist → Applied → Online Assessment → Interviewing → Offer / Rejected) right from the card.
- **Dashboard stats:** totals, response rate, interviews, offers, and follow-ups due in the next 7 days.
- **Follow-up reminders:** cards show when a follow-up is due soon or overdue.
- **Filter and search** by status, company, role, or location.
- **Private data:** every query is scoped to the logged-in user, and the tests check that one user can't read or change another user's data.
- **Works on phones** with a responsive layout.

| Log in | Edit an application | Phone |
| --- | --- | --- |
| ![Login page](docs/screenshots/login.png) | ![Edit form](docs/screenshots/edit-form.png) | ![Phone layout](docs/screenshots/mobile.png) |

## Tech stack

| Layer | Tools |
| --- | --- |
| Frontend | React 19, Vite, plain CSS |
| Backend | Node.js 22, Express 5 |
| Database | PostgreSQL: [Neon](https://neon.com) in production, [PGlite](https://pglite.dev) (Postgres compiled to WebAssembly) for local dev and tests |
| Auth | bcryptjs, jsonwebtoken, httpOnly cookies |
| Testing | Node's built-in test runner + Supertest (13 API tests, run against PGlite and a real Postgres 16 server) |
| CI | GitHub Actions runs the tests twice (PGlite and Postgres 16) and builds the app on every push |

## Run it locally

You need **Node.js 22.13 or newer** (`node --version`).

```bash
# 1. Get the code
git clone https://github.com/JSteez2/internship-tracker.git
cd internship-tracker

# 2. Install everything (server + client) in one go
npm install

# 3. (Optional) set your own secret
cp server/.env.example server/.env

# 4. Start the API (terminal 1)
npm run dev:server

# 5. Start the React app (terminal 2)
npm run dev:client
```

Open http://localhost:5173 and create an account. The React dev server forwards every `/api` request to the Express server on port 3001.

No database to install: without a `DATABASE_URL`, the server uses PGlite (real Postgres running inside Node) and saves your data in `server/data/pglite`. To use a hosted Postgres database instead, put its connection string in `server/.env` as `DATABASE_URL`.

### Run the tests

```bash
npm test                                             # in-process PGlite, nothing to install
TEST_DATABASE_URL=postgres://... npm test            # against a real Postgres server
```

> `TEST_DATABASE_URL` tables are emptied before every test, so never point it at a database with real data.

### Production build

```bash
npm run build   # builds the React app into client/dist
npm start       # Express serves the API and the built app on one port (3001)
```

## Project structure

```
internship-tracker/
├── client/                    React frontend (Vite)
│   └── src/
│       ├── App.jsx            Checks login, shows login page or dashboard
│       ├── api.js             Every fetch call to the server, in one place
│       ├── helpers.js         Statuses + date helpers
│       └── components/
│           ├── AuthPage.jsx         Log in / create account
│           ├── Dashboard.jsx        Main screen, owns the data
│           ├── StatsBar.jsx         Numbers at the top
│           ├── ApplicationCard.jsx  One application
│           └── ApplicationForm.jsx  Add / edit pop-up
├── server/                    Express API
│   ├── src/
│   │   ├── server.js          Entry point: settings, database, start listening
│   │   ├── app.js             Builds the Express app (used by server + tests)
│   │   ├── database.js        Connects to Postgres (or PGlite locally), creates tables
│   │   ├── authRoutes.js      Sign up, log in, log out, requireLogin middleware
│   │   ├── applicationRoutes.js  CRUD + stats
│   │   ├── validation.js      Checks all input before it hits the database
│   │   └── dates.js           Date helpers
│   └── tests/api.test.js      API tests
└── .github/workflows/ci.yml   GitHub Actions
```

## API

All `/api/applications` routes require you to be logged in.

| Method | Route | What it does |
| --- | --- | --- |
| POST | `/api/auth/signup` | Create an account and log in |
| POST | `/api/auth/login` | Log in |
| POST | `/api/auth/logout` | Log out |
| GET | `/api/auth/me` | Get the logged-in user |
| GET | `/api/applications?status=&search=` | List your applications (optional filter and search) |
| GET | `/api/applications/stats` | Counts, response rate, follow-ups due |
| POST | `/api/applications` | Add an application |
| PUT | `/api/applications/:id` | Update an application |
| DELETE | `/api/applications/:id` | Delete an application |

## Deploying (free: Neon + Render)

The app runs as **one Node web service** plus a **Postgres database**. Free hosting for both:

**1. Database: Neon**
1. Sign up at [neon.com](https://neon.com) and create a project.
2. Click **Connect** and copy the connection string (it starts with `postgresql://`).

**2. Web service: Render**
1. Sign up at [render.com](https://render.com) with GitHub, then **New → Web Service** and pick this repo.
2. **Build command:** `npm ci --include=dev && npm run build`
3. **Start command:** `npm start`
4. **Instance type:** Free
5. **Environment variables:**
   - `NODE_ENV` = `production`
   - `JWT_SECRET` = a long random string (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`)
   - `DATABASE_URL` = the Neon connection string
6. Deploy. The tables are created automatically on first start.

Because the data lives in Neon, it survives Render restarts and redeploys. A free Render service sleeps when nobody has used it for a while, so the first visit after that takes about a minute to load.

> The logs may show a `SECURITY WARNING` about `sslmode=require` from the `pg` library. It's harmless; changing `sslmode=require` to `sslmode=verify-full` in `DATABASE_URL` silences it.

## Design decisions

- **Postgres in production, PGlite locally:** a hosted Postgres database keeps data safe across restarts and redeploys, while PGlite means anyone can clone the repo and run it with no database setup. Both speak the same SQL, and `database.js` wraps them behind one `query(sql, values)` function, so the routes don't know which one they're talking to.
- **Tests run against both:** CI runs the full test suite on PGlite and on a real Postgres 16 server, including a test that restarts the database and checks the data is still there.
- **snake_case in the database, camelCase in JSON:** Postgres convention for column names, JavaScript convention for the API. The `SELECT ... AS "jobLink"` aliases do the conversion in one place.
- **Strict date validation:** JavaScript turns Feb 30 into Mar 2 without complaining, but Postgres rejects it, so `validation.js` checks that every date is a real calendar date before it reaches the database.
- **httpOnly cookie instead of localStorage for the token:** JavaScript on the page can't read it, which limits the damage from cross-site scripting.
- **Same error message for a wrong email and a wrong password**, so the login form can't be used to check which emails have accounts.
- **404 instead of 403** when you touch someone else's application, so the API doesn't confirm that it exists.
- **`app.js` separate from `server.js`**, so the tests can build the app with an in-memory database and never open a port.

## What's next

- [ ] Kanban board view with drag and drop between stages
- [ ] Import / export as CSV
- [ ] Email reminder on follow-up dates
- [ ] Rate limiting on the login route
- [ ] Frontend component tests

## License

MIT

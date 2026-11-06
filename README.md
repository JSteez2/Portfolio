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
| Database | SQLite (Node's built-in `node:sqlite` module) |
| Auth | bcryptjs, jsonwebtoken, httpOnly cookies |
| Testing | Node's built-in test runner + Supertest (12 API tests) |
| CI | GitHub Actions runs the tests and builds the app on every push |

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

### Run the tests

```bash
npm test
```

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
│   │   ├── database.js        Opens SQLite, creates tables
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

## Deploying

The app runs as **one Node web service**, so it works on hosts like Render or Railway:

- **Build command:** `npm ci --include=dev && npm run build`
- **Start command:** `npm start`
- **Environment variables:** `NODE_ENV=production` and `JWT_SECRET=<long random string>`

> **Note:** SQLite stores data in a file. On hosts whose free tier doesn't keep files between restarts, your data will reset. To keep it, attach a persistent disk or volume and set `DATABASE_FILE` to a path on it.

## Design decisions

- **SQLite over Postgres:** zero setup for anyone cloning the repo, and plenty for one person's applications. Swapping to Postgres later would mostly mean changing `database.js` and the SQL in the route files.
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

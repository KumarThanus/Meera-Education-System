# Online Education Management

A full-stack web application for **Online Resource Management** and **Online Class Scheduling**.
Teachers publish learning resources and schedule live classes; students enrol in courses, access
resources and view a personal timetable; administrators manage users and courses.

Built for the HND in Computer Science, *Web Application Development* module (Full-Stack Project).

## Features

| Area | What it does |
|---|---|
| Authentication | Register / sign in, bcrypt password hashing, JWT sessions (8 h) |
| Role-based access | `admin`, `teacher`, `student` - enforced on the server for every route |
| Courses | Full CRUD, enrolment / un-enrolment, student roster for teachers |
| Resources | Add documents, videos, links, assignments per course; search and filter; CRUD |
| Class schedule | Create / edit / cancel classes, grouped timetable, meeting links, **teacher double-booking detection** |
| Notifications | In-app alerts + optional e-mail (Nodemailer / SMTP) when resources or classes change |
| Admin | User management (create, change role, delete) |
| UI | Responsive (desktop, tablet, phone), client-side validation, toasts, accessible forms |
| Security | Helmet + strict CSP, rate-limited auth, parameterised SQL, input validation, HTML escaping |

## Technology stack

- **Front end:** HTML5, CSS3 (custom responsive design), vanilla JavaScript SPA (hash routing)
- **Back end:** Node.js 18+ and Express
- **Database:** MySQL 8 (or MariaDB 10.5+) via the `mysql2` driver - relational, foreign keys and CHECK constraints
- **Security:** bcryptjs, jsonwebtoken, helmet, express-rate-limit
- **External service:** SMTP e-mail through Nodemailer (alternative to a payment gateway, as allowed by the brief)
- **Testing:** Jest + Supertest (29 automated API tests)
- **Version control / hosting:** Git + GitHub; deployable to Render or Railway

## Run locally

```bash
npm install
cp .env.example .env      # then edit JWT_SECRET and the DB_* MySQL settings
npm start                 # http://localhost:3000
npm test                  # run the automated test suite (uses a separate oem_test database)
```

MySQL must be running first. On first start the app creates the `oem` database, all tables and the demo data automatically.

### Connecting to MySQL

1. Install MySQL Server (or XAMPP / WAMP / MariaDB) and start it.
2. In `.env` set `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` and `DB_NAME` (the user needs permission to create databases; otherwise create the database first with `CREATE DATABASE oem;`).
3. Run `npm start`. If the connection fails, the console prints the reason (wrong password, MySQL not running, etc.).

### Demo accounts

| Role | Email | Password |
|---|---|---|
| Admin | admin@oem.test | Admin@123 |
| Teacher | teacher@oem.test | Teacher@123 |
| Student | student@oem.test | Student@123 |

> Change or delete the demo accounts before any real deployment.

## Project structure

```
server.js              Entry point
src/app.js             Express app, security middleware, route mounting
src/db.js              MySQL connection pool, schema + seed data
src/validate.js        Shared validation helpers
src/notify.js          E-mail / in-app notification service
src/middleware/auth.js JWT authentication + role authorisation
src/routes/            auth, users, courses, resources, schedule, notifications
public/                Front end (index.html, css/, js/app.js)
tests/                 Jest + Supertest tests
docs/                  Report material: architecture, ER diagram, test plan, deployment
```

## API overview

| Method | Endpoint | Access |
|---|---|---|
| POST | `/api/auth/register`, `/api/auth/login` | Public |
| GET | `/api/auth/me` | Any signed-in user |
| GET/POST/PUT/DELETE | `/api/users` | Admin |
| GET | `/api/courses`, `/api/courses/:id` | Any signed-in user |
| POST/PUT/DELETE | `/api/courses` | Admin / owning teacher |
| POST/DELETE | `/api/courses/:id/enroll` | Student |
| GET | `/api/courses/:id/students` | Admin / owning teacher |
| GET | `/api/resources?q=&course_id=` | Scoped by role |
| POST/PUT/DELETE | `/api/resources` | Admin / owning teacher |
| GET | `/api/schedule?from=&to=` | Scoped by role |
| POST/PUT/DELETE | `/api/schedule` | Admin / owning teacher |
| GET/POST | `/api/notifications`, `/read-all`, `/stats` | Signed-in user |

## Deployment (Render example)

1. Push this repository to GitHub.
2. On Render create a **Web Service** from the repo. Build command: `npm install`; start command: `npm start`.
3. Add environment variables: `JWT_SECRET` (long random value), and optionally the `SMTP_*` settings.
4. Use a hosted MySQL database (e.g. Railway MySQL) and set `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`.
5. Open the generated URL and verify login, resources and schedule.

See `docs/REPORT_MATERIAL.md` for architecture, ER diagram, test plan and the report outline.

## Licence / academic note

Prepared as coursework. Replace the demo content and be ready to explain every part of the code
during your viva, as required by the assessment brief.

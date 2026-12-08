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
- **Back end:** Node.js 22.13+ and Express
- **Database:** SQLite (Node built-in `node:sqlite`, Node 22.13+) - relational, foreign keys and CHECK constraints
- **Security:** bcryptjs, jsonwebtoken, helmet, express-rate-limit
- **External service:** SMTP e-mail through Nodemailer (alternative to a payment gateway, as allowed by the brief)
- **Testing:** Jest + Supertest (29 automated API tests)
- **Version control / hosting:** Git + GitHub; deployable to Render or Railway

## Run locally

```bash
npm install
cp .env.example .env      # then edit JWT_SECRET
npm start                 # http://localhost:3000
npm test                  # run the automated test suite
```

The database file (`data.sqlite`) is created and seeded automatically on first start.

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
src/db.js              SQLite schema + seed data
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
4. Attach a **persistent disk** (e.g. mounted at `/var/data`) and set `DB_FILE=/var/data/data.sqlite`,
   otherwise SQLite data is lost on each redeploy.
5. Open the generated URL and verify login, resources and schedule.

See `docs/REPORT_MATERIAL.md` for architecture, ER diagram, test plan and the report outline.

## Licence / academic note

Prepared as coursework. Replace the demo content and be ready to explain every part of the code
during your viva, as required by the assessment brief.

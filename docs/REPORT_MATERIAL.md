# Report Material - Online Education Management

Use this file as raw material for the final PDF report (sections follow the brief's required structure).
Rewrite it in your own words, add your own screenshots, and make sure you can explain everything in the viva.

## 1. Introduction
Online Education Management (OEM) is a web application that helps an educational institution manage
**online learning resources** and **online class schedules** in one place.

## 2. Objectives and Scope
**Objectives:** centralise learning materials; publish a clear class timetable; prevent scheduling
clashes; notify students of changes; control access by role.
**In scope:** accounts and roles, courses and enrolment, resources, class schedule, notifications.
**Out of scope:** live video hosting (meeting links only), file uploads, grading, real payments.

## 3. System Analysis and Requirements
**Users:** Admin, Teacher, Student.

**Functional requirements**
- FR1 Register, sign in, sign out.
- FR2 Admin manages users and roles.
- FR3 Teachers/admins create, edit and delete courses.
- FR4 Students enrol in and leave courses.
- FR5 Teachers add, edit, delete and categorise resources per course.
- FR6 Users search and filter resources they are allowed to see.
- FR7 Teachers schedule, edit and cancel classes; clashes are blocked.
- FR8 Students view a personal timetable with meeting links.
- FR9 Students receive notifications (in-app and e-mail) on new resources and class changes.

**Non-functional requirements**
- NFR1 Responsive on desktop and mobile. NFR2 Passwords hashed; JWT sessions; role checks server-side.
- NFR3 Input validated on client and server. NFR4 Pages load quickly (lightweight SPA, indexed queries).
- NFR5 Maintainable layered code. NFR6 Secrets in environment variables.

**Use cases (text form of the diagram)**
- Student: register/login, browse courses, enrol, view resources, view timetable, read notifications.
- Teacher: all student read views for own courses, manage courses, resources and classes, view roster.
- Admin: everything a teacher can do for any course, plus manage users.

```mermaid
flowchart LR
  S([Student]) --> UC1(Enrol in course)
  S --> UC2(View resources)
  S --> UC3(View timetable)
  S --> UC4(Read notifications)
  T([Teacher]) --> UC5(Manage courses)
  T --> UC6(Manage resources)
  T --> UC7(Schedule classes)
  T --> UC8(View roster)
  A([Admin]) --> UC9(Manage users)
  A --> UC5
  A --> UC6
  A --> UC7
```

## 4. Software Architecture and Technology Selection
**Architecture:** three-tier client-server, with a layered back end (routes -> middleware/validation -> database).

```mermaid
flowchart LR
  B[Browser SPA\nHTML/CSS/JS] -- HTTPS JSON + JWT --> E[Express API\nroutes, auth, validation]
  E -- SQL --> D[(SQLite database)]
  E -- SMTP --> M[E-mail service]
```

| Tier | Responsibility |
|---|---|
| Presentation (public/) | Rendering, navigation, client validation, calls the API |
| Application (src/) | Authentication, authorisation, business rules (clash detection, enrolment), validation, notifications |
| Data (SQLite) | Persistent storage, integrity via keys and constraints |
| External | SMTP server for e-mail notifications |

**Why these technologies:** Node/Express - one language across the stack, simple REST API; SQLite - relational,
zero-config, ideal for a single-instance coursework app (can be swapped for PostgreSQL); vanilla JS -
no build step, easy to explain; Jest/Supertest - fast automated API testing.
**Maintainability/scalability/security:** separate route modules, shared validators, stateless JWT auth
(scales horizontally), DB access isolated in one module, helmet/CSP/rate limiting.

## 5. Database Design
```mermaid
erDiagram
  USERS ||--o{ COURSES : teaches
  USERS ||--o{ ENROLLMENTS : "enrols"
  COURSES ||--o{ ENROLLMENTS : has
  COURSES ||--o{ RESOURCES : contains
  COURSES ||--o{ CLASSES : schedules
  USERS ||--o{ RESOURCES : uploads
  USERS ||--o{ NOTIFICATIONS : receives
  USERS { int id PK string name string email UK string password_hash string role }
  COURSES { int id PK string code UK string title string description int teacher_id FK }
  ENROLLMENTS { int id PK int course_id FK int student_id FK }
  RESOURCES { int id PK int course_id FK string title string type string url int uploaded_by FK }
  CLASSES { int id PK int course_id FK string title string class_date string start_time string end_time }
  NOTIFICATIONS { int id PK int user_id FK string message int is_read }
```
Integrity rules: unique email and course code; role/type CHECK constraints; `end_time > start_time`;
unique (course, student) enrolment; foreign keys with CASCADE (course -> resources/classes/enrolments)
and RESTRICT (teacher/uploader). The full schema is in `src/db.js`.

Example SQL evidence (run with the `sqlite3` CLI against `data.sqlite`):
```sql
SELECT c.code, c.title, u.name FROM courses c JOIN users u ON u.id = c.teacher_id;
SELECT k.title, k.class_date, k.start_time FROM classes k WHERE k.course_id = 1 ORDER BY k.class_date;
INSERT INTO resources (course_id,title,type,url,uploaded_by) VALUES (1,'Demo','link','https://example.com',2);
UPDATE resources SET title='Demo (updated)' WHERE title='Demo';
DELETE FROM resources WHERE title='Demo (updated)';
```

## 6. Authentication and Security
bcrypt hashes (cost 10); JWT with 8 h expiry; role middleware on every protected route; ownership checks
(teachers manage only their courses); parameterised SQL (no string concatenation); server-side validation
of every field; HTML-escaping in the UI; helmet security headers with a strict Content-Security-Policy;
rate limiting on `/api/auth`; secrets in `.env` (git-ignored); public registration can only create students.
**External integration:** Nodemailer SMTP e-mail for new resources and schedule changes (the brief allows an
email service in place of a payment gateway). Without SMTP settings it logs instead and keeps in-app notifications.

## 7. Test Plan
Run `npm test` - 29 automated cases (Jest + Supertest) with expected vs actual results shown by the runner.

| ID | Feature | Input | Expected |
|---|---|---|---|
| TC-01/02 | Login | valid / wrong password | 200 + token / 401 |
| TC-03-05 | Register | valid, duplicate, weak | 201 / 409 / 400 |
| TC-06 | Auth guard | no token | 401 |
| TC-07-10 | Authorisation | student hits admin/teacher routes | 403; passwords never exposed |
| TC-11-16 | Course CRUD + enrol | create, invalid, duplicate, update, enrol twice, delete | 201/400/409/200/201+409/200 |
| TC-17-21 | Resources | add (notifies), bad URL, search, student blocked, delete | 201/400/200/403/200 |
| TC-22-27 | Schedule | create, overlap, end<start, bad date, student view, delete | 201/409/400/400/visible/200 |
| TC-28-29 | Errors | unknown route, malformed JSON | JSON 404 / 400 |

Manual/browser checks (screenshots in `docs/screenshots/`): login, dashboards per role, courses,
resources, schedule, mobile layout and menu. Record any bug you find and the fix in your report.

## 8. Deployment
See README "Deployment". Remember to: set `JWT_SECRET`, attach a persistent disk and set `DB_FILE`,
remove demo accounts, and screenshot the live site with DB-backed features working.
Limitation to document: SQLite on a single instance (no horizontal scaling).

## 9. GitHub and Development Process
Suggested commit history (make real, regular commits over your project period):
`init project` -> `add database schema` -> `auth and roles` -> `courses and enrolment` -> `resources` ->
`class schedule with clash detection` -> `notifications` -> `front end` -> `tests` -> `docs and deployment`.

## 10. Report formatting reminder (from the brief)
A4, Times New Roman 12 pt, headings 14 pt, 1.5 spacing, 1-inch margins, page numbers bottom-right,
file name `StudentID_CourseName_AssessmentID.pdf`, about 1,500-2,500 words plus appendices.

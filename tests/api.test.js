const request = require('supertest');
const app = require('../src/app');
const { db } = require('../src/db');

let admin, teacher, student;
const login = async (email, password) => {
  const r = await request(app).post('/api/auth/login').send({ email, password });
  return r.body.token;
};
const auth = (t) => ({ Authorization: `Bearer ${t}` });

beforeAll(async () => {
  admin = await login('admin@oem.test', 'Admin@123');
  teacher = await login('teacher@oem.test', 'Teacher@123');
  student = await login('student@oem.test', 'Student@123');
});

describe('Authentication (TC-01 to TC-06)', () => {
  test('TC-01 valid login returns token', async () => {
    const r = await request(app).post('/api/auth/login').send({ email: 'admin@oem.test', password: 'Admin@123' });
    expect(r.status).toBe(200);
    expect(r.body.token).toBeTruthy();
    expect(r.body.user.role).toBe('admin');
  });
  test('TC-02 wrong password rejected', async () => {
    const r = await request(app).post('/api/auth/login').send({ email: 'admin@oem.test', password: 'nope' });
    expect(r.status).toBe(401);
  });
  test('TC-03 register creates student', async () => {
    const r = await request(app).post('/api/auth/register').send({ name: 'New Student', email: 'new@oem.test', password: 'Passw0rd1' });
    expect(r.status).toBe(201);
    expect(r.body.user.role).toBe('student');
  });
  test('TC-04 duplicate email rejected', async () => {
    const r = await request(app).post('/api/auth/register').send({ name: 'Dup', email: 'new@oem.test', password: 'Passw0rd1' });
    expect(r.status).toBe(409);
  });
  test('TC-05 weak password / bad email rejected', async () => {
    const r = await request(app).post('/api/auth/register').send({ name: 'X', email: 'bad', password: '123' });
    expect(r.status).toBe(400);
  });
  test('TC-06 protected route without token returns 401', async () => {
    const r = await request(app).get('/api/courses');
    expect(r.status).toBe(401);
  });
});

describe('Authorization (TC-07 to TC-10)', () => {
  test('TC-07 student cannot create course', async () => {
    const r = await request(app).post('/api/courses').set(auth(student)).send({ code: 'ZZ100', title: 'Nope' });
    expect(r.status).toBe(403);
  });
  test('TC-08 student cannot list users', async () => {
    const r = await request(app).get('/api/users').set(auth(student));
    expect(r.status).toBe(403);
  });
  test('TC-09 admin can list users', async () => {
    const r = await request(app).get('/api/users').set(auth(admin));
    expect(r.status).toBe(200);
    expect(r.body.length).toBeGreaterThanOrEqual(3);
  });
  test('TC-10 passwords never returned', async () => {
    const r = await request(app).get('/api/users').set(auth(admin));
    expect(JSON.stringify(r.body)).not.toMatch(/password/i);
  });
});

describe('Courses CRUD (TC-11 to TC-16)', () => {
  let id;
  test('TC-11 teacher creates course', async () => {
    const r = await request(app).post('/api/courses').set(auth(teacher)).send({ code: 'cs201', title: 'Algorithms', description: 'Intro' });
    expect(r.status).toBe(201);
    expect(r.body.code).toBe('CS201');
    id = r.body.id;
  });
  test('TC-12 invalid course code rejected', async () => {
    const r = await request(app).post('/api/courses').set(auth(teacher)).send({ code: '!', title: 'Bad' });
    expect(r.status).toBe(400);
  });
  test('TC-13 duplicate code rejected', async () => {
    const r = await request(app).post('/api/courses').set(auth(teacher)).send({ code: 'CS201', title: 'Again' });
    expect(r.status).toBe(409);
  });
  test('TC-14 update course', async () => {
    const r = await request(app).put(`/api/courses/${id}`).set(auth(teacher)).send({ title: 'Advanced Algorithms' });
    expect(r.status).toBe(200);
    expect(r.body.title).toBe('Advanced Algorithms');
  });
  test('TC-15 student enrols, duplicate blocked', async () => {
    const a = await request(app).post(`/api/courses/${id}/enroll`).set(auth(student));
    const b = await request(app).post(`/api/courses/${id}/enroll`).set(auth(student));
    expect(a.status).toBe(201);
    expect(b.status).toBe(409);
  });
  test('TC-16 delete course', async () => {
    const r = await request(app).delete(`/api/courses/${id}`).set(auth(teacher));
    expect(r.status).toBe(200);
    const g = await request(app).get(`/api/courses/${id}`).set(auth(teacher));
    expect(g.status).toBe(404);
  });
});

describe('Resources (TC-17 to TC-21)', () => {
  let rid;
  test('TC-17 teacher adds resource and students notified', async () => {
    const r = await request(app).post('/api/resources').set(auth(teacher)).send({ course_id: 1, title: 'Slides Week 2', type: 'document', url: 'https://example.com/w2.pdf' });
    expect(r.status).toBe(201);
    expect(r.body.notified).toBe(1);
    rid = r.body.id;
  });
  test('TC-18 invalid URL rejected', async () => {
    const r = await request(app).post('/api/resources').set(auth(teacher)).send({ course_id: 1, title: 'Bad link', type: 'link', url: 'javascript:alert(1)' });
    expect(r.status).toBe(400);
  });
  test('TC-19 enrolled student sees resource; search works', async () => {
    const r = await request(app).get('/api/resources?q=Slides').set(auth(student));
    expect(r.status).toBe(200);
    expect(r.body.some((x) => x.id === rid)).toBe(true);
  });
  test('TC-20 student cannot add resource', async () => {
    const r = await request(app).post('/api/resources').set(auth(student)).send({ course_id: 1, title: 'Hack', type: 'link', url: 'https://x.com' });
    expect(r.status).toBe(403);
  });
  test('TC-21 delete resource', async () => {
    const r = await request(app).delete(`/api/resources/${rid}`).set(auth(teacher));
    expect(r.status).toBe(200);
  });
});

describe('Class schedule (TC-22 to TC-27)', () => {
  let kid;
  test('TC-22 teacher schedules class', async () => {
    const r = await request(app).post('/api/schedule').set(auth(teacher)).send({ course_id: 1, title: 'Revision Session', class_date: '2026-12-20', start_time: '09:00', end_time: '10:30' });
    expect(r.status).toBe(201);
    kid = r.body.id;
  });
  test('TC-23 overlapping class rejected (conflict)', async () => {
    const r = await request(app).post('/api/schedule').set(auth(teacher)).send({ course_id: 2, title: 'Clash', class_date: '2026-12-20', start_time: '10:00', end_time: '11:00' });
    expect(r.status).toBe(409);
  });
  test('TC-24 end before start rejected', async () => {
    const r = await request(app).post('/api/schedule').set(auth(teacher)).send({ course_id: 1, title: 'Backwards', class_date: '2026-12-21', start_time: '12:00', end_time: '11:00' });
    expect(r.status).toBe(400);
  });
  test('TC-25 invalid date rejected', async () => {
    const r = await request(app).post('/api/schedule').set(auth(teacher)).send({ course_id: 1, title: 'Bad date', class_date: '2026-02-31', start_time: '09:00', end_time: '10:00' });
    expect(r.status).toBe(400);
  });
  test('TC-26 student sees timetable and notification', async () => {
    const s = await request(app).get('/api/schedule').set(auth(student));
    expect(s.body.some((x) => x.id === kid)).toBe(true);
    const n = await request(app).get('/api/notifications').set(auth(student));
    expect(n.body.some((x) => /Revision Session/.test(x.message))).toBe(true);
  });
  test('TC-27 delete class', async () => {
    const r = await request(app).delete(`/api/schedule/${kid}`).set(auth(teacher));
    expect(r.status).toBe(200);
  });
});

describe('Error handling (TC-28 to TC-29)', () => {
  test('TC-28 unknown API route returns JSON 404', async () => {
    const r = await request(app).get('/api/nothing').set(auth(admin));
    expect(r.status).toBe(404);
    expect(r.body.error).toBeTruthy();
  });
  test('TC-29 malformed JSON returns 400', async () => {
    const r = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{bad');
    expect(r.status).toBe(400);
  });
});

afterAll(async () => {
  await db.close();
});

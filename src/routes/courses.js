const express = require('express');
const { db } = require('../db');
const { authenticate, requireRole } = require('../middleware/auth');
const { str } = require('../validate');

const router = express.Router();
router.use(authenticate);

const BASE = `
  SELECT c.id, c.code, c.title, c.description, c.teacher_id, u.name AS teacher_name,
         (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) AS student_count
  FROM courses c JOIN users u ON u.id = c.teacher_id`;

function canManage(user, course) {
  return user.role === 'admin' || (user.role === 'teacher' && course.teacher_id === user.id);
}

router.get('/', async (req, res) => {
  const { role, id } = req.user;
  let rows;
  if (role === 'teacher') rows = await db.prepare(BASE + ' WHERE c.teacher_id = ? ORDER BY c.code').all(id);
  else rows = await db.prepare(BASE + ' ORDER BY c.code').all();
  if (role === 'student') {
    const mine = new Set(
      (await db.prepare('SELECT course_id FROM enrollments WHERE student_id = ?').all(id)).map((r) => r.course_id)
    );
    rows = rows.map((r) => ({ ...r, enrolled: mine.has(r.id) }));
  }
  res.json(rows);
});

router.get('/:id', async (req, res) => {
  const row = await db.prepare(BASE + ' WHERE c.id = ?').get(Number(req.params.id));
  if (!row) return res.status(404).json({ error: 'Course not found' });
  res.json(row);
});

router.post('/', requireRole('admin', 'teacher'), async (req, res) => {
  const code = str(req.body.code).toUpperCase();
  const title = str(req.body.title);
  const description = str(req.body.description);
  let teacherId = req.user.role === 'teacher' ? req.user.id : Number(req.body.teacher_id);
  const errors = [];
  if (!/^[A-Z0-9-]{3,12}$/.test(code)) errors.push('Code must be 3-12 letters/digits (e.g. CS101)');
  if (title.length < 3) errors.push('Title must be at least 3 characters');
  const teacher = await db.prepare("SELECT id FROM users WHERE id = ? AND role = 'teacher'").get(teacherId);
  if (!teacher) errors.push('A valid teacher is required');
  if (errors.length) return res.status(400).json({ error: errors.join('. ') });
  if (await db.prepare('SELECT id FROM courses WHERE code = ?').get(code)) {
    return res.status(409).json({ error: 'Course code already exists' });
  }
  const id = (await db
    .prepare('INSERT INTO courses (code,title,description,teacher_id) VALUES (?,?,?,?)')
    .run(code, title, description, teacherId)).lastInsertRowid;
  res.status(201).json(await db.prepare(BASE + ' WHERE c.id = ?').get(id));
});

router.put('/:id', requireRole('admin', 'teacher'), async (req, res) => {
  const id = Number(req.params.id);
  const course = await db.prepare('SELECT * FROM courses WHERE id = ?').get(id);
  if (!course) return res.status(404).json({ error: 'Course not found' });
  if (!canManage(req.user, course)) return res.status(403).json({ error: 'You can only edit your own courses' });
  const title = str(req.body.title) || course.title;
  const description = req.body.description !== undefined ? str(req.body.description) : course.description;
  if (title.length < 3) return res.status(400).json({ error: 'Title must be at least 3 characters' });
  await db.prepare('UPDATE courses SET title = ?, description = ? WHERE id = ?').run(title, description, id);
  res.json(await db.prepare(BASE + ' WHERE c.id = ?').get(id));
});

router.delete('/:id', requireRole('admin', 'teacher'), async (req, res) => {
  const id = Number(req.params.id);
  const course = await db.prepare('SELECT * FROM courses WHERE id = ?').get(id);
  if (!course) return res.status(404).json({ error: 'Course not found' });
  if (!canManage(req.user, course)) return res.status(403).json({ error: 'You can only delete your own courses' });
  await db.prepare('DELETE FROM courses WHERE id = ?').run(id);
  res.json({ ok: true });
});

// Student enrolment
router.post('/:id/enroll', requireRole('student'), async (req, res) => {
  const id = Number(req.params.id);
  if (!await db.prepare('SELECT id FROM courses WHERE id = ?').get(id)) {
    return res.status(404).json({ error: 'Course not found' });
  }
  try {
    await db.prepare('INSERT INTO enrollments (course_id, student_id) VALUES (?,?)').run(id, req.user.id);
  } catch (e) {
    return res.status(409).json({ error: 'You are already enrolled in this course' });
  }
  res.status(201).json({ ok: true });
});

router.delete('/:id/enroll', requireRole('student'), async (req, res) => {
  const r = await db
    .prepare('DELETE FROM enrollments WHERE course_id = ? AND student_id = ?')
    .run(Number(req.params.id), req.user.id);
  if (!r.changes) return res.status(404).json({ error: 'You are not enrolled in this course' });
  res.json({ ok: true });
});

// Roster for teacher/admin
router.get('/:id/students', requireRole('admin', 'teacher'), async (req, res) => {
  const course = await db.prepare('SELECT * FROM courses WHERE id = ?').get(Number(req.params.id));
  if (!course) return res.status(404).json({ error: 'Course not found' });
  if (!canManage(req.user, course)) return res.status(403).json({ error: 'Not your course' });
  res.json(
    await db
      .prepare(
        `SELECT u.id,u.name,u.email,e.enrolled_at FROM enrollments e JOIN users u ON u.id=e.student_id WHERE e.course_id = ? ORDER BY u.name`
      )
      .all(course.id)
  );
});

module.exports = router;

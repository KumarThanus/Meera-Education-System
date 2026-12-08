const express = require('express');
const { db } = require('../db');
const { authenticate, requireRole } = require('../middleware/auth');
const { isValidUrl, str } = require('../validate');
const { notifyCourseStudents } = require('../notify');

const router = express.Router();
router.use(authenticate);

const TYPES = ['document', 'video', 'link', 'assignment'];

async function courseOf(id) {
  return db.prepare('SELECT * FROM courses WHERE id = ?').get(id);
}
function canManage(user, course) {
  return user.role === 'admin' || (user.role === 'teacher' && course.teacher_id === user.id);
}
async function canView(user, course) {
  if (canManage(user, course)) return true;
  if (user.role !== 'student') return false;
  return !!(await db
    .prepare('SELECT id FROM enrollments WHERE course_id = ? AND student_id = ?')
    .get(course.id, user.id));
}

const SELECT = `SELECT r.id, r.course_id, c.code AS course_code, c.title AS course_title, r.title, r.type, r.url,
  r.description, r.created_at, u.name AS uploaded_by_name
  FROM resources r JOIN courses c ON c.id = r.course_id JOIN users u ON u.id = r.uploaded_by`;

// List resources visible to the current user (optionally filtered by course / search text)
router.get('/', async (req, res) => {
  const { role, id } = req.user;
  const q = `%${str(req.query.q)}%`;
  const courseId = req.query.course_id ? Number(req.query.course_id) : null;
  let where = ' WHERE (r.title LIKE ? OR r.description LIKE ?)';
  const params = [q, q];
  if (courseId) {
    where += ' AND r.course_id = ?';
    params.push(courseId);
  }
  if (role === 'student') {
    where += ' AND r.course_id IN (SELECT course_id FROM enrollments WHERE student_id = ?)';
    params.push(id);
  } else if (role === 'teacher') {
    where += ' AND c.teacher_id = ?';
    params.push(id);
  }
  res.json(await db.prepare(SELECT + where + ' ORDER BY r.created_at DESC, r.id DESC').all(...params));
});

router.post('/', requireRole('admin', 'teacher'), async (req, res) => {
  const courseId = Number(req.body.course_id);
  const title = str(req.body.title);
  const type = req.body.type;
  const url = str(req.body.url);
  const description = str(req.body.description);
  const course = await courseOf(courseId);
  const errors = [];
  if (!course) errors.push('A valid course is required');
  if (title.length < 3) errors.push('Title must be at least 3 characters');
  if (!TYPES.includes(type)) errors.push('Type must be one of: ' + TYPES.join(', '));
  if (!isValidUrl(url)) errors.push('A valid http(s) URL is required');
  if (errors.length) return res.status(400).json({ error: errors.join('. ') });
  if (!canManage(req.user, course)) return res.status(403).json({ error: 'You can only add resources to your own courses' });

  const id = (await db
    .prepare('INSERT INTO resources (course_id,title,type,url,description,uploaded_by) VALUES (?,?,?,?,?,?)')
    .run(courseId, title, type, url, description, req.user.id)).lastInsertRowid;
  const notified = await notifyCourseStudents(courseId, `New ${type} added to ${course.code}: ${title}`);
  res.status(201).json({ ...(await db.prepare(SELECT + ' WHERE r.id = ?').get(id)), notified });
});

router.put('/:id', requireRole('admin', 'teacher'), async (req, res) => {
  const id = Number(req.params.id);
  const r = await db.prepare('SELECT * FROM resources WHERE id = ?').get(id);
  if (!r) return res.status(404).json({ error: 'Resource not found' });
  if (!canManage(req.user, await courseOf(r.course_id))) return res.status(403).json({ error: 'Not allowed' });
  const title = str(req.body.title) || r.title;
  const type = req.body.type || r.type;
  const url = req.body.url !== undefined ? str(req.body.url) : r.url;
  const description = req.body.description !== undefined ? str(req.body.description) : r.description;
  const errors = [];
  if (title.length < 3) errors.push('Title must be at least 3 characters');
  if (!TYPES.includes(type)) errors.push('Invalid type');
  if (!isValidUrl(url)) errors.push('A valid http(s) URL is required');
  if (errors.length) return res.status(400).json({ error: errors.join('. ') });
  await db.prepare('UPDATE resources SET title=?, type=?, url=?, description=? WHERE id=?').run(title, type, url, description, id);
  res.json(await db.prepare(SELECT + ' WHERE r.id = ?').get(id));
});

router.delete('/:id', requireRole('admin', 'teacher'), async (req, res) => {
  const id = Number(req.params.id);
  const r = await db.prepare('SELECT * FROM resources WHERE id = ?').get(id);
  if (!r) return res.status(404).json({ error: 'Resource not found' });
  if (!canManage(req.user, await courseOf(r.course_id))) return res.status(403).json({ error: 'Not allowed' });
  await db.prepare('DELETE FROM resources WHERE id = ?').run(id);
  res.json({ ok: true });
});

module.exports = router;
module.exports.canView = canView;

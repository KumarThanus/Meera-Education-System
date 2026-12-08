const express = require('express');
const { db } = require('../db');
const { authenticate, requireRole } = require('../middleware/auth');
const { TIME_RE, isValidDate, isValidUrl, str } = require('../validate');
const { notifyCourseStudents } = require('../notify');

const router = express.Router();
router.use(authenticate);

const SELECT = `SELECT k.id, k.course_id, c.code AS course_code, c.title AS course_title, k.title, k.class_date,
  k.start_time, k.end_time, k.meeting_link, u.name AS teacher_name
  FROM classes k JOIN courses c ON c.id = k.course_id JOIN users u ON u.id = c.teacher_id`;

function canManage(user, course) {
  return user.role === 'admin' || (user.role === 'teacher' && course.teacher_id === user.id);
}

// Detect a teacher double-booking: same teacher, same date, overlapping time.
async function findConflict(teacherId, date, start, end, ignoreId = 0) {
  return db
    .prepare(
      `SELECT k.id, k.title, k.start_time, k.end_time FROM classes k JOIN courses c ON c.id = k.course_id
       WHERE c.teacher_id = ? AND k.class_date = ? AND k.id != ? AND k.start_time < ? AND k.end_time > ?`
    )
    .get(teacherId, date, ignoreId, end, start);
}

router.get('/', async (req, res) => {
  const { role, id } = req.user;
  const params = [];
  let where = ' WHERE 1=1';
  if (req.query.from) { where += ' AND k.class_date >= ?'; params.push(String(req.query.from)); }
  if (req.query.to) { where += ' AND k.class_date <= ?'; params.push(String(req.query.to)); }
  if (role === 'student') {
    where += ' AND k.course_id IN (SELECT course_id FROM enrollments WHERE student_id = ?)';
    params.push(id);
  } else if (role === 'teacher') {
    where += ' AND c.teacher_id = ?';
    params.push(id);
  }
  res.json(await db.prepare(SELECT + where + ' ORDER BY k.class_date, k.start_time').all(...params));
});

function validate(body) {
  const errors = [];
  const title = str(body.title);
  const date = str(body.class_date);
  const start = str(body.start_time);
  const end = str(body.end_time);
  const link = str(body.meeting_link);
  if (title.length < 3) errors.push('Title must be at least 3 characters');
  if (!isValidDate(date)) errors.push('Date must be a valid YYYY-MM-DD');
  if (!TIME_RE.test(start) || !TIME_RE.test(end)) errors.push('Times must be HH:MM (24h)');
  else if (end <= start) errors.push('End time must be after start time');
  if (link && !isValidUrl(link)) errors.push('Meeting link must be a valid http(s) URL');
  return { errors, title, date, start, end, link };
}

router.post('/', requireRole('admin', 'teacher'), async (req, res) => {
  const course = await db.prepare('SELECT * FROM courses WHERE id = ?').get(Number(req.body.course_id));
  const v = validate(req.body);
  if (!course) v.errors.push('A valid course is required');
  if (v.errors.length) return res.status(400).json({ error: v.errors.join('. ') });
  if (!canManage(req.user, course)) return res.status(403).json({ error: 'You can only schedule classes for your own courses' });
  const clash = await findConflict(course.teacher_id, v.date, v.start, v.end);
  if (clash) {
    return res.status(409).json({
      error: `Schedule conflict with "${clash.title}" (${clash.start_time}-${clash.end_time}) on the same day`,
    });
  }
  const id = (await db
    .prepare('INSERT INTO classes (course_id,title,class_date,start_time,end_time,meeting_link) VALUES (?,?,?,?,?,?)')
    .run(course.id, v.title, v.date, v.start, v.end, v.link)).lastInsertRowid;
  const notified = await notifyCourseStudents(
    course.id,
    `New class scheduled for ${course.code}: ${v.title} on ${v.date} ${v.start}-${v.end}`
  );
  res.status(201).json({ ...(await db.prepare(SELECT + ' WHERE k.id = ?').get(id)), notified });
});

router.put('/:id', requireRole('admin', 'teacher'), async (req, res) => {
  const id = Number(req.params.id);
  const k = await db.prepare('SELECT * FROM classes WHERE id = ?').get(id);
  if (!k) return res.status(404).json({ error: 'Class not found' });
  const course = await db.prepare('SELECT * FROM courses WHERE id = ?').get(k.course_id);
  if (!canManage(req.user, course)) return res.status(403).json({ error: 'Not allowed' });
  const merged = {
    title: req.body.title ?? k.title,
    class_date: req.body.class_date ?? k.class_date,
    start_time: req.body.start_time ?? k.start_time,
    end_time: req.body.end_time ?? k.end_time,
    meeting_link: req.body.meeting_link ?? k.meeting_link,
  };
  const v = validate(merged);
  if (v.errors.length) return res.status(400).json({ error: v.errors.join('. ') });
  const clash = await findConflict(course.teacher_id, v.date, v.start, v.end, id);
  if (clash) return res.status(409).json({ error: `Schedule conflict with "${clash.title}"` });
  await db.prepare('UPDATE classes SET title=?, class_date=?, start_time=?, end_time=?, meeting_link=? WHERE id=?')
    .run(v.title, v.date, v.start, v.end, v.link, id);
  await notifyCourseStudents(course.id, `Class updated for ${course.code}: ${v.title} is now ${v.date} ${v.start}-${v.end}`);
  res.json(await db.prepare(SELECT + ' WHERE k.id = ?').get(id));
});

router.delete('/:id', requireRole('admin', 'teacher'), async (req, res) => {
  const id = Number(req.params.id);
  const k = await db.prepare('SELECT * FROM classes WHERE id = ?').get(id);
  if (!k) return res.status(404).json({ error: 'Class not found' });
  const course = await db.prepare('SELECT * FROM courses WHERE id = ?').get(k.course_id);
  if (!canManage(req.user, course)) return res.status(403).json({ error: 'Not allowed' });
  await db.prepare('DELETE FROM classes WHERE id = ?').run(id);
  await notifyCourseStudents(course.id, `Class cancelled for ${course.code}: ${k.title} on ${k.class_date}`);
  res.json({ ok: true });
});

module.exports = router;

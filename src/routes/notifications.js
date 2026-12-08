const express = require('express');
const { db } = require('../db');
const { authenticate } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

router.get('/', async (req, res) => {
  res.json(
    await db.prepare('SELECT id,message,is_read,created_at FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 50').all(req.user.id)
  );
});

router.post('/read-all', async (req, res) => {
  await db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user.id);
  res.json({ ok: true });
});

router.get('/stats', async (req, res) => {
  const { role, id } = req.user;
  const stats = {};
  if (role === 'admin') {
    stats.users = (await db.prepare('SELECT COUNT(*) c FROM users').get()).c;
    stats.courses = (await db.prepare('SELECT COUNT(*) c FROM courses').get()).c;
    stats.resources = (await db.prepare('SELECT COUNT(*) c FROM resources').get()).c;
    stats.classes = (await db.prepare('SELECT COUNT(*) c FROM classes').get()).c;
  } else if (role === 'teacher') {
    stats.courses = (await db.prepare('SELECT COUNT(*) c FROM courses WHERE teacher_id = ?').get(id)).c;
    stats.resources = (await db.prepare('SELECT COUNT(*) c FROM resources r JOIN courses c ON c.id=r.course_id WHERE c.teacher_id = ?').get(id)).c;
    stats.classes = (await db.prepare('SELECT COUNT(*) c FROM classes k JOIN courses c ON c.id=k.course_id WHERE c.teacher_id = ?').get(id)).c;
    stats.students = (await db.prepare('SELECT COUNT(DISTINCT e.student_id) c FROM enrollments e JOIN courses c ON c.id=e.course_id WHERE c.teacher_id = ?').get(id)).c;
  } else {
    stats.courses = (await db.prepare('SELECT COUNT(*) c FROM enrollments WHERE student_id = ?').get(id)).c;
    stats.resources = (await db.prepare('SELECT COUNT(*) c FROM resources WHERE course_id IN (SELECT course_id FROM enrollments WHERE student_id = ?)').get(id)).c;
    stats.classes = (await db.prepare('SELECT COUNT(*) c FROM classes WHERE course_id IN (SELECT course_id FROM enrollments WHERE student_id = ?)').get(id)).c;
  }
  stats.unread = (await db.prepare('SELECT COUNT(*) c FROM notifications WHERE user_id = ? AND is_read = 0').get(id)).c;
  res.json(stats);
});

module.exports = router;

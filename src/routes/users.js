const express = require('express');
const bcrypt = require('bcryptjs');
const { db } = require('../db');
const { authenticate, requireRole } = require('../middleware/auth');
const { EMAIL_RE, strongPassword, str } = require('../validate');

const router = express.Router();
router.use(authenticate);

// Admin: list users
router.get('/', requireRole('admin'), async (req, res) => {
  res.json(await db.prepare('SELECT id,name,email,role,created_at FROM users ORDER BY id').all());
});

// Teachers and admins can list teachers (for course forms)
router.get('/teachers', requireRole('admin', 'teacher'), async (req, res) => {
  res.json(await db.prepare("SELECT id,name,email FROM users WHERE role='teacher' ORDER BY name").all());
});

// Admin: create user with any role
router.post('/', requireRole('admin'), async (req, res) => {
  const name = str(req.body.name);
  const email = str(req.body.email).toLowerCase();
  const role = req.body.role;
  const errors = [];
  if (name.length < 2) errors.push('Name must be at least 2 characters');
  if (!EMAIL_RE.test(email)) errors.push('A valid email is required');
  if (!['admin', 'teacher', 'student'].includes(role)) errors.push('Role must be admin, teacher or student');
  if (!strongPassword(req.body.password)) errors.push('Password must be 8+ characters with letters and numbers');
  if (errors.length) return res.status(400).json({ error: errors.join('. ') });
  if (await db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
    return res.status(409).json({ error: 'Email already in use' });
  }
  const id = (await db
    .prepare('INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,?)')
    .run(name, email, bcrypt.hashSync(req.body.password, 10), role)).lastInsertRowid;
  res.status(201).json({ id, name, email, role });
});

// Admin: update name / role
router.put('/:id', requireRole('admin'), async (req, res) => {
  const id = Number(req.params.id);
  const row = await db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ error: 'User not found' });
  const name = str(req.body.name) || row.name;
  const role = req.body.role || row.role;
  if (!['admin', 'teacher', 'student'].includes(role)) return res.status(400).json({ error: 'Invalid role' });
  if (id === req.user.id && role !== 'admin') {
    return res.status(400).json({ error: 'You cannot remove your own admin role' });
  }
  await db.prepare('UPDATE users SET name = ?, role = ? WHERE id = ?').run(name, role, id);
  res.json({ id, name, role });
});

// Admin: delete user
router.delete('/:id', requireRole('admin'), async (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) return res.status(400).json({ error: 'You cannot delete your own account' });
  const row = await db.prepare('SELECT id FROM users WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ error: 'User not found' });
  try {
    await db.prepare('DELETE FROM users WHERE id = ?').run(id);
  } catch (e) {
    return res.status(409).json({ error: 'User still owns courses or resources and cannot be deleted' });
  }
  res.json({ ok: true });
});

module.exports = router;

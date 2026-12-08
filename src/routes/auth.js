const express = require('express');
const bcrypt = require('bcryptjs');
const { db } = require('../db');
const { sign, authenticate } = require('../middleware/auth');
const { EMAIL_RE, strongPassword, str } = require('../validate');

const router = express.Router();

// Public self-registration always creates a student account.
router.post('/register', async (req, res) => {
  const name = str(req.body.name);
  const email = str(req.body.email).toLowerCase();
  const password = req.body.password;
  const errors = [];
  if (name.length < 2) errors.push('Name must be at least 2 characters');
  if (!EMAIL_RE.test(email)) errors.push('A valid email is required');
  if (!strongPassword(password)) errors.push('Password must be 8+ characters with letters and numbers');
  if (errors.length) return res.status(400).json({ error: errors.join('. ') });

  if (await db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
    return res.status(409).json({ error: 'An account with this email already exists' });
  }
  const hash = bcrypt.hashSync(password, 10);
  const id = (await db
    .prepare('INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,?)')
    .run(name, email, hash, 'student')).lastInsertRowid;
  const user = { id, name, email, role: 'student' };
  res.status(201).json({ token: sign(user), user });
});

router.post('/login', async (req, res) => {
  const email = str(req.body.email).toLowerCase();
  const password = req.body.password;
  if (!email || typeof password !== 'string') {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  const row = await db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!row || !bcrypt.compareSync(password, row.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  const user = { id: row.id, name: row.name, email: row.email, role: row.role };
  res.json({ token: sign(user), user });
});

router.get('/me', authenticate, async (req, res) => {
  const row = await db.prepare('SELECT id,name,email,role,created_at FROM users WHERE id = ?').get(req.user.id);
  if (!row) return res.status(404).json({ error: 'User not found' });
  res.json(row);
});

module.exports = router;

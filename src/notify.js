// External service integration: e-mail notifications via Nodemailer (SMTP).
// If SMTP_HOST is not configured the message is logged instead, so the app
// still works in development / demo without credentials.
const nodemailer = require('nodemailer');
const { db } = require('./db');

let transporter = null;
function getTransporter() {
  if (transporter) return transporter;
  if (!process.env.SMTP_HOST) return null;
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
  return transporter;
}

async function sendEmail(to, subject, text) {
  const t = getTransporter();
  if (!t) {
    if (process.env.NODE_ENV !== 'test') console.log(`[email:dev] to=${to} subject="${subject}"`);
    return { sent: false, reason: 'SMTP not configured' };
  }
  try {
    await t.sendMail({ from: process.env.MAIL_FROM || 'no-reply@oem.test', to, subject, text });
    return { sent: true };
  } catch (err) {
    console.error('Email failed:', err.message);
    return { sent: false, reason: err.message };
  }
}

// Creates an in-app notification and e-mails every student enrolled in a course.
async function notifyCourseStudents(courseId, message) {
  const students = await db
    .prepare(
      `SELECT u.id, u.email FROM enrollments e JOIN users u ON u.id = e.student_id WHERE e.course_id = ?`
    )
    .all(courseId);
  const ins = db.prepare('INSERT INTO notifications (user_id, message) VALUES (?, ?)');
  for (const s of students) {
    await ins.run(s.id, message);
    await sendEmail(s.email, 'Online Education Management update', message);
  }
  return students.length;
}

module.exports = { sendEmail, notifyCourseStudents };

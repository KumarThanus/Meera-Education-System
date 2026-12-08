const mysql = require('mysql2/promise');
require('dotenv').config();

const c = {
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
};

const pool = mysql.createPool({
  ...c,
  allowPublicKeyRetrieval: true,
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: true,
});

async function initDb() {
  const connection = await pool.getConnection();
  try {
    await connection.ping();
  } finally {
    connection.release();
  }
}

module.exports = { pool, initDb };

// Database tables
const TABLES = [
  `CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('admin','teacher','student') NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB`,

  `CREATE TABLE IF NOT EXISTS courses (
    id INT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(20) NOT NULL UNIQUE,
    title VARCHAR(200) NOT NULL,
    description VARCHAR(2000) NOT NULL DEFAULT '',
    teacher_id INT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE RESTRICT
  ) ENGINE=InnoDB`,

  `CREATE TABLE IF NOT EXISTS enrollments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT NOT NULL,
    student_id INT NOT NULL,
    enrolled_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_enroll (course_id, student_id),
    INDEX idx_enroll_student (student_id),
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB`,

  `CREATE TABLE IF NOT EXISTS resources (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT NOT NULL,
    title VARCHAR(200) NOT NULL,
    type ENUM('document','video','link','assignment') NOT NULL,
    url VARCHAR(2048) NOT NULL,
    description VARCHAR(2000) NOT NULL DEFAULT '',
    uploaded_by INT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_resources_course (course_id),
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE RESTRICT
  ) ENGINE=InnoDB`,

  `CREATE TABLE IF NOT EXISTS classes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT NOT NULL,
    title VARCHAR(200) NOT NULL,
    class_date VARCHAR(10) NOT NULL,
    start_time VARCHAR(5) NOT NULL,
    end_time VARCHAR(5) NOT NULL,
    meeting_link VARCHAR(2048) NOT NULL DEFAULT '',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_classes_date (class_date),
    CHECK (end_time > start_time),
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
  ) ENGINE=InnoDB`,

  `CREATE TABLE IF NOT EXISTS notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    message VARCHAR(1000) NOT NULL,
    is_read TINYINT NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB`,
];

// Insert demo data when the users table is empty
async function seed() {
  const count = (
    await db.prepare('SELECT COUNT(*) AS c FROM users').get()
  ).c;

  if (count > 0) return;

  const hash = (password) => bcrypt.hashSync(password, 10);

  const insU = db.prepare(
    'INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,?)'
  );

  await insU.run(
    'System Admin',
    'admin@oem.test',
    hash('Admin@123'),
    'admin'
  );

  const t1 = (
    await insU.run(
      'Nimal Perera',
      'teacher@oem.test',
      hash('Teacher@123'),
      'teacher'
    )
  ).lastInsertRowid;

  const s1 = (
    await insU.run(
      'Kamal Silva',
      'student@oem.test',
      hash('Student@123'),
      'student'
    )
  ).lastInsertRowid;

  const insC = db.prepare(
    'INSERT INTO courses (code,title,description,teacher_id) VALUES (?,?,?,?)'
  );

  const c1 = (
    await insC.run(
      'CS101',
      'Web Application Development',
      'Full-stack web development fundamentals.',
      t1
    )
  ).lastInsertRowid;

  const c2 = (
    await insC.run(
      'CS102',
      'Database Systems',
      'Relational design, SQL and normalisation.',
      t1
    )
  ).lastInsertRowid;

  await db.prepare(
    'INSERT INTO enrollments (course_id,student_id) VALUES (?,?)'
  ).run(c1, s1);

  const insR = db.prepare(
    'INSERT INTO resources (course_id,title,type,url,description,uploaded_by) VALUES (?,?,?,?,?,?)'
  );

  await insR.run(
    c1,
    'Week 1 Lecture Notes',
    'document',
    'https://example.com/week1.pdf',
    'Introduction to HTTP and REST',
    t1
  );

  await insR.run(
    c1,
    'Express.js Tutorial',
    'link',
    'https://expressjs.com/',
    'Official Express documentation',
    t1
  );

  await insR.run(
    c2,
    'SQL Joins Video',
    'video',
    'https://example.com/joins',
    'Inner, outer and cross joins',
    t1
  );

  const insK = db.prepare(
    'INSERT INTO classes (course_id,title,class_date,start_time,end_time,meeting_link) VALUES (?,?,?,?,?,?)'
  );

  await insK.run(
    c1,
    'Intro to REST APIs',
    '2026-12-14',
    '09:00',
    '11:00',
    'https://meet.example.com/cs101'
  );

  await insK.run(
    c1,
    'Authentication Workshop',
    '2026-12-16',
    '14:00',
    '16:00',
    'https://meet.example.com/cs101'
  );

  await insK.run(
    c2,
    'ER Modelling',
    '2026-12-15',
    '10:00',
    '12:00',
    'https://meet.example.com/cs102'
  );
}

// Connect to the existing database, create tables and seed data.
async function initDb() {
  const c = cfg();

  // Connect using the application database account.
  pool = mysql.createPool({
  ...c,
  allowPublicKeyRetrieval: true,
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: true,
});

  // Tests use a separate database ending in "_test".
  if (process.env.NODE_ENV === 'test' && c.database.endsWith('_test')) {
    await pool.query('SET FOREIGN_KEY_CHECKS = 0');

    for (const t of [
      'notifications',
      'classes',
      'resources',
      'enrollments',
      'courses',
      'users',
    ]) {
      await pool.query(`DROP TABLE IF EXISTS ${t}`);
    }

    await pool.query('SET FOREIGN_KEY_CHECKS = 1');
  }

  // Create all tables.
  for (const sql of TABLES) {
    await pool.query(sql);
  }

  // Insert demo records if the database is empty.
  await seed();
}

module.exports = { db, initDb };

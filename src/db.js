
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

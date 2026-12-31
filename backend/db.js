// db.js — MariaDB connection pool. The mysql2 driver speaks the MariaDB wire protocol.
// Raw SQL queries are used throughout to keep DB logic visible for academic evaluation.

const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host:     process.env.DB_HOST     || 'localhost',
  port:     parseInt(process.env.DB_PORT) || 3306,
  user:     process.env.DB_USER     || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME     || 'canteen_db',
  waitForConnections: true,
  connectionLimit:    10,
  queueLimit:         0,
  dateStrings:        ['DATE'],   // keep DATE as '2026-12-05'; a JS Date shifts it a day in IST
});

// XAMPP's MariaDB is not strict by default and would silently store bad values.
pool.pool.on('connection', c =>
  c.query("SET SESSION sql_mode = 'STRICT_TRANS_TABLES,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'"));

module.exports = pool;

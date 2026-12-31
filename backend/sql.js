// sql.js — run .sql files (including DELIMITER blocks) against the .env database.
//   npm run setup                          new install: creates the DB, loads schema + sample data
//   npm run sql -- ../db/some_file.sql     run a migration on an existing DB
const fs    = require('fs');
const path  = require('path');
const mysql = require('mysql2/promise');

// The server doesn't know DELIMITER (it is a client command), so split on it here.
function split(sql) {
  const out = [];
  let delim = ';', buf = '';
  for (const line of sql.split(/\r?\n/)) {
    const m = line.match(/^\s*DELIMITER\s+(\S+)/i);
    if (m) { delim = m[1]; continue; }
    if (!buf.trim() && line.trim().startsWith('--')) continue;
    buf += line + '\n';
    const code = line.replace(/--\s.*$/, '').trimEnd();   // ponytail: assumes no "-- " inside strings
    if (code.endsWith(delim)) {
      out.push(buf.slice(0, buf.lastIndexOf(delim)));
      buf = '';
    }
  }
  if (buf.trim()) out.push(buf);
  return out;
}

async function run(files, { create = false } = {}) {
  const database = process.env.DB_NAME || 'canteen_db';
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost', port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root', password: process.env.DB_PASSWORD || '', charset: 'utf8mb4',
  });
  try {
    if (create) await conn.query('CREATE DATABASE IF NOT EXISTS ?? CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci', [database]);
    await conn.query('USE ??', [database]);
    if (create) {
      // schema.sql drops tables, so never run it over existing data.
      const [tables] = await conn.query('SHOW TABLES');
      if (tables.length) throw new Error(`${database} already has tables. Setup stopped so your data is safe.`);
    }
    for (const f of files) {
      for (const stmt of split(fs.readFileSync(f, 'utf8'))) await conn.query(stmt);
      console.log('ran', path.basename(f));
    }
  } finally {
    await conn.end();
  }
}

module.exports = { run };

if (require.main === module) {
  require('dotenv').config({ path: path.join(__dirname, '.env') });
  const args  = process.argv.slice(2);
  const db    = f => path.join(__dirname, '../db', f);
  const setup = args[0] === '--setup';
  run(setup ? [db('schema.sql'), db('seed.sql')] : args, { create: setup })
    .catch(e => { console.error('Failed:', e.message); process.exit(1); });
}

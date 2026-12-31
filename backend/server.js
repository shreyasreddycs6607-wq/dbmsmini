// server.js — Express entry point
// All business logic lives in MariaDB (triggers, views, constraints).
// This layer only routes HTTP ↔ parameterized SQL.

require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const path    = require('path');
const express = require('express');
const pool    = require('./db');
const auth    = require('./auth');
const { fromDbError } = require('./util');

const app  = express();
const PORT = process.env.PORT || 5000;

// Behind a host's proxy, use the visitor's IP so wrong PINs lock out only that visitor.
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY));

app.use(express.json({ limit: '50kb' }));

// ── Routes ───────────────────────────────────────────────────
app.use('/api', auth.guard);   // staff-only unless listed in auth.js
app.post('/api/auth/vendor', auth.login);
app.post('/api/auth/logout', auth.logout);

app.use('/api/menu',       require('./routes/menu'));
app.use('/api/categories', require('./routes/categories'));
app.use('/api/customers',  require('./routes/customers'));
app.use('/api/orders',     require('./routes/orders'));
app.use('/api/payments',   require('./routes/payments'));
app.use('/api/reports',    require('./routes/reports'));

// Payee for the UPI QR on student receipts; no UPI_ID means no QR is shown.
app.get('/api/config', (_req, res) => res.json({
  upi_id:   process.env.UPI_ID   || null,
  upi_name: process.env.UPI_NAME || 'CampusBite Canteen',
}));

// Health check also pings the DB so a bad .env shows up immediately.
app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', db: 'up', timestamp: new Date().toISOString() });
  } catch (err) {
    res.status(503).json({ status: 'error', db: 'down', error: err.code || err.message });
  }
});

app.use('/api', (_req, res) => res.status(404).json({ error: 'Unknown API route' }));

// After "npm run build" in frontend/, this one server also serves the app itself.
app.use(express.static(path.join(__dirname, '../frontend/dist')));

// ── Error handler ────────────────────────────────────────────
// Client errors (httpError) and known DB errors keep their message and a
// 4xx status; anything else is logged and returned as a generic 500.
app.use((err, _req, res, _next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Malformed JSON body' });
  if (err.status)                         return res.status(err.status).json({ error: err.message });
  const mapped = fromDbError(err);
  if (mapped)                             return res.status(mapped[0]).json({ error: mapped[1] });
  console.error('[ERROR]', err);
  res.status(500).json({ error: 'Internal server error' });
});

if (require.main === module) {
  app.listen(PORT, () => console.log(`Canteen API running on http://localhost:${PORT}`));
}

module.exports = app;

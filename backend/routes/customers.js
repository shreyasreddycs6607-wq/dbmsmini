// routes/customers.js — CRUD for Customer
const router = require('express').Router();
const pool   = require('../db');
const { ah, bad, httpError } = require('../util');

const ROLES = ['Student', 'Faculty', 'Staff'];

function parseCustomer(b = {}) {
  const full_name = String(b.full_name ?? '').trim();
  if (!full_name)             throw bad('Full name is required');
  if (!ROLES.includes(b.role)) throw bad(`Role must be one of: ${ROLES.join(', ')}`);
  const phone = String(b.phone ?? '').trim() || null;
  if (phone && !/^\+?\d{7,14}$/.test(phone)) throw bad('Phone must be 7–14 digits');
  return { full_name, role: b.role, phone };
}

// POST /api/customers/lookup — student finds themselves by phone (public).
// Returns only what the ordering screen needs, never the customer list.
router.post('/lookup', ah(async (req, res) => {
  const [[c]] = await pool.query(
    'SELECT full_name FROM Customer WHERE phone = ?', [String(req.body?.phone ?? '').trim()]
  );
  if (!c) throw httpError(404, 'No account with this phone number');
  res.json({ full_name: c.full_name });
}));

// POST /api/customers/register — student signs up (public); always a Student with a phone
router.post('/register', ah(async (req, res) => {
  const c = parseCustomer({ ...req.body, role: 'Student' });
  if (!c.phone) throw bad('Phone number is required');
  await pool.query(
    "INSERT INTO Customer (full_name, role, phone) VALUES (?, 'Student', ?)", [c.full_name, c.phone]
  );
  res.status(201).json({ full_name: c.full_name });
}));

// GET /api/customers — list all
router.get('/', ah(async (_req, res) => {
  const [rows] = await pool.query('SELECT * FROM Customer ORDER BY full_name');
  res.json(rows);
}));

// GET /api/customers/search?q=anmisha — search by name or phone
router.get('/search', ah(async (req, res) => {
  const q = `%${req.query.q || ''}%`;
  const [rows] = await pool.query(
    'SELECT * FROM Customer WHERE full_name LIKE ? OR phone LIKE ? ORDER BY full_name',
    [q, q]
  );
  res.json(rows);
}));

// GET /api/customers/:id — single customer + their orders
router.get('/:id', ah(async (req, res) => {
  const [cust] = await pool.query('SELECT * FROM Customer WHERE customer_id = ?', [req.params.id]);
  if (!cust.length) throw httpError(404, 'Customer not found');
  const [orders] = await pool.query(
    `SELECT order_id, order_date, total_amount, status
       FROM Orders WHERE customer_id = ? ORDER BY order_date DESC`,
    [req.params.id]
  );
  res.json({ ...cust[0], orders });
}));

// POST /api/customers — add new customer
router.post('/', ah(async (req, res) => {
  const c = parseCustomer(req.body);
  const [result] = await pool.query(
    'INSERT INTO Customer (full_name, role, phone) VALUES (?, ?, ?)',
    [c.full_name, c.role, c.phone]
  );
  res.status(201).json({ customer_id: result.insertId, message: 'Customer added' });
}));

// PUT /api/customers/:id — update customer
router.put('/:id', ah(async (req, res) => {
  const c = parseCustomer(req.body);
  const [result] = await pool.query(
    'UPDATE Customer SET full_name = ?, role = ?, phone = ? WHERE customer_id = ?',
    [c.full_name, c.role, c.phone, req.params.id]
  );
  if (!result.affectedRows) throw httpError(404, 'Customer not found');
  res.json({ message: 'Customer updated' });
}));

module.exports = router;

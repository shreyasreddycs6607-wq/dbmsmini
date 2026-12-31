// routes/payments.js — record and fetch payments
const router = require('express').Router();
const pool   = require('../db');
const { ah, bad, httpError, posInt } = require('../util');

const METHODS = ['Cash', 'UPI', 'Card'];

// GET /api/payments — all payments
router.get('/', ah(async (_req, res) => {
  const [rows] = await pool.query(`
    SELECT p.*, o.total_amount, cu.full_name
    FROM Payment p
    INNER JOIN Orders   o  ON p.order_id    = o.order_id
    INNER JOIN Customer cu ON o.customer_id = cu.customer_id
    ORDER BY p.paid_at DESC`);
  res.json(rows);
}));

// POST /api/payments — record a payment for an order and complete it.
// One transaction, with the order row locked so two clicks can't double-pay.
router.post('/', ah(async (req, res) => {
  const order_id = posInt(req.body?.order_id);
  const { payment_method } = req.body || {};
  if (!order_id)                         throw bad('order_id is required');
  if (!METHODS.includes(payment_method)) throw bad(`Payment method must be one of: ${METHODS.join(', ')}`);

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[order]] = await conn.query(
      'SELECT total_amount, status FROM Orders WHERE order_id = ? FOR UPDATE', [order_id]
    );
    if (!order)                       throw httpError(404, 'Order not found');
    if (order.status === 'Cancelled') throw httpError(409, 'Cannot pay for a cancelled order');

    // Amount defaults to the order total; a different amount is rejected.
    const amount_paid = req.body.amount_paid === undefined || req.body.amount_paid === ''
      ? Number(order.total_amount) : Number(req.body.amount_paid);
    if (amount_paid.toFixed(2) !== Number(order.total_amount).toFixed(2)) {
      throw bad(`Amount must equal the order total (₹${Number(order.total_amount).toFixed(2)})`);
    }

    const [result] = await conn.query(
      `INSERT INTO Payment (order_id, payment_method, amount_paid, payment_status)
       VALUES (?, ?, ?, 'Paid')`,
      [order_id, payment_method, amount_paid]
    );
    await conn.query("UPDATE Orders SET status = 'Completed' WHERE order_id = ?", [order_id]);
    await conn.commit();
    res.status(201).json({ payment_id: result.insertId, message: 'Payment recorded' });
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}));

module.exports = router;

// routes/orders.js — Order + Order_Item management
// Trigger logic (stock check, price fill, total accumulation) lives in MariaDB.
const router = require('express').Router();
const pool   = require('../db');
const { ah, bad, httpError, posInt } = require('../util');

const STATUSES = ['Pending', 'Preparing', 'Ready', 'Completed', 'Cancelled'];

// GET /api/orders — all orders with customer name
router.get('/', ah(async (_req, res) => {
  const [rows] = await pool.query(`
    SELECT o.order_id, o.token_number, cu.full_name, cu.role, cu.customer_id,
           o.order_date, o.total_amount, o.status,
           p.payment_method, p.payment_status, p.paid_at
    FROM Orders o
    INNER JOIN Customer cu ON o.customer_id = cu.customer_id
    LEFT JOIN  Payment  p  ON o.order_id    = p.order_id
    ORDER BY o.order_date DESC, o.order_id DESC`);
  res.json(rows);
}));

// GET /api/orders/live — active orders (Pending, Preparing, Ready) with items for KDS & Token Board
router.get('/live', ah(async (req, res) => {
  const [orders] = await pool.query(`
    SELECT o.order_id, o.token_number, cu.full_name, cu.role,
           o.order_date, o.total_amount, o.status,
           p.payment_status, o.order_date >= CURDATE() AS is_today
    FROM Orders o
    INNER JOIN Customer cu ON o.customer_id = cu.customer_id
    LEFT JOIN  Payment  p  ON o.order_id    = p.order_id
    WHERE o.status IN ('Pending', 'Preparing', 'Ready')
    ORDER BY o.order_date ASC, o.order_id ASC`);

  if (!orders.length) return res.json([]);

  // The public token board needs no names in full, amounts or items, and only
  // today's orders: token numbers restart daily, so older ones would clash.
  if (!req.isVendor) {
    return res.json(orders.filter(o => o.is_today).map(o => ({
      order_id: o.order_id, token_number: o.token_number, status: o.status,
      full_name: o.full_name.split(' ')[0],
    })));
  }

  const ids = orders.map(o => o.order_id);
  const [items] = await pool.query(
    `SELECT oi.order_id, oi.item_id, mi.item_name, oi.quantity
       FROM Order_Item oi
       INNER JOIN Menu_Item mi ON oi.item_id = mi.item_id
      WHERE oi.order_id IN (?)`,
    [ids]
  );
  const byOrder = {};
  for (const it of items) {
    (byOrder[it.order_id] ||= []).push(it);
  }
  res.json(orders.map(o => ({ ...o, items: byOrder[o.order_id] || [] })));
}));

// GET /api/orders/:id — single order with its items
router.get('/:id', ah(async (req, res) => {
  const [orders] = await pool.query(
    `SELECT o.*, cu.full_name, cu.role
       FROM Orders o
       INNER JOIN Customer cu ON o.customer_id = cu.customer_id
      WHERE o.order_id = ?`,
    [req.params.id]
  );
  if (!orders.length) throw httpError(404, 'Order not found');

  const [items] = await pool.query(
    `SELECT oi.order_item_id, oi.item_id, mi.item_name,
            oi.quantity, oi.unit_price, oi.subtotal
       FROM Order_Item oi
       INNER JOIN Menu_Item mi ON oi.item_id = mi.item_id
      WHERE oi.order_id = ?`,
    [req.params.id]
  );
  const [payment] = await pool.query('SELECT * FROM Payment WHERE order_id = ?', [req.params.id]);

  res.json({ ...orders[0], items, payment: payment[0] || null });
}));

// POST /api/orders — create order + insert items in one transaction
// Body: { items: [{ item_id, quantity }, ...] } plus customer_id (staff) or phone (student)
// Triggers handle: stock validation, unit_price, subtotal, total_amount.
router.post('/', ah(async (req, res) => {
  let customer_id = null;
  if (req.isVendor && req.body?.customer_id) {
    customer_id = posInt(req.body?.customer_id);
  } else if (req.body?.phone) {
    const [[c]] = await pool.query(
      'SELECT customer_id FROM Customer WHERE phone = ?', [String(req.body.phone).trim()]
    );
    customer_id = c?.customer_id;
  }
  const items = req.body?.items;
  if (!customer_id)                       throw bad('Customer is required');
  if (!Array.isArray(items) || !items.length) throw bad('No items provided');
  const lines = items.map(i => {
    const item_id = posInt(i?.item_id), quantity = posInt(i?.quantity);
    if (!item_id || !quantity) throw bad('Each item needs a valid item_id and a quantity ≥ 1');
    return [item_id, quantity];
  });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [{ insertId: order_id }] = await conn.query(
      'INSERT INTO Orders (customer_id) VALUES (?)', [customer_id]
    );
    // BEFORE INSERT trigger fires per row; a SIGNAL aborts the whole order.
    for (const [item_id, quantity] of lines) {
      await conn.query(
        'INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (?, ?, ?)',
        [order_id, item_id, quantity]
      );
    }
    const [[final]] = await conn.query(
      'SELECT total_amount, token_number FROM Orders WHERE order_id = ?',
      [order_id]
    );
    await conn.commit();
    res.status(201).json({
      order_id,
      token_number: final.token_number,
      total_amount: final.total_amount,
      message: `Order placed! Token #${final.token_number}`,
    });
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;   // ah() forwards to the error middleware (SIGNAL text reaches the UI)
  } finally {
    conn.release();
  }
}));

// PATCH /api/orders/:id/status — update order status
// Completed / Cancelled are final: the WHERE clause refuses to reopen them.
router.patch('/:id/status', ah(async (req, res) => {
  const { status } = req.body || {};
  if (!STATUSES.includes(status)) throw bad('Invalid status');

  const [result] = await pool.query(
    `UPDATE Orders SET status = ?
      WHERE order_id = ? AND status NOT IN ('Completed','Cancelled')`,
    [status, req.params.id]
  );
  if (!result.affectedRows) {
    const [[o]] = await pool.query('SELECT status FROM Orders WHERE order_id = ?', [req.params.id]);
    throw o ? httpError(409, `Order is already ${o.status}`) : httpError(404, 'Order not found');
  }
  res.json({ message: `Status updated to ${status}` });
}));

// DELETE /api/orders/:id/items/:itemId — remove one line item (open orders only)
// AFTER DELETE trigger restores stock and subtracts from total.
// The last item can't be removed: cancel the order instead of leaving an empty one.
// The status check is its own locked SELECT: a DELETE that joins Orders fails with
// error 1442, because the trigger updates Orders while the statement is reading it.
router.delete('/:id/items/:itemId', ah(async (req, res) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[order]] = await conn.query(
      'SELECT status FROM Orders WHERE order_id = ? FOR UPDATE', [req.params.id]
    );
    if (!order) throw httpError(404, 'Order not found');
    if (!['Pending', 'Preparing'].includes(order.status)) {
      throw httpError(409, `Items can't be changed once an order is ${order.status}`);
    }
    const [lines] = await conn.query(
      'SELECT order_item_id FROM Order_Item WHERE order_id = ?', [req.params.id]
    );
    if (!lines.some(l => String(l.order_item_id) === req.params.itemId)) {
      throw httpError(404, 'Item not found in this order');
    }
    if (lines.length === 1) throw httpError(409, 'This is the only item left. Cancel the order instead.');

    await conn.query('DELETE FROM Order_Item WHERE order_item_id = ?', [req.params.itemId]);
    await conn.commit();
    res.json({ message: 'Item removed and stock restored' });
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}));

module.exports = router;

// routes/menu.js — CRUD for Menu_Item
const router = require('express').Router();
const pool   = require('../db');
const { ah, bad, httpError, posInt } = require('../util');

const SELECT_ITEM = `
  SELECT mi.item_id, mi.item_name, c.category_name, c.category_id,
         mi.price, mi.stock_qty, mi.is_available
  FROM Menu_Item mi
  INNER JOIN Category c ON mi.category_id = c.category_id`;

// Validate + normalise a request body. The DB CHECKs are the real guard;
// this just turns obvious mistakes into clear 400s.
function parseItem(b = {}) {
  const item_name = String(b.item_name ?? '').trim();
  if (!item_name)                         throw bad('Item name is required');
  const category_id = posInt(b.category_id);
  if (!category_id)                       throw bad('Category is required');
  const price = Number(b.price);
  if (!(price > 0))                       throw bad('Price must be greater than 0');
  const stock_qty = b.stock_qty === undefined || b.stock_qty === '' ? 0 : Number(b.stock_qty);
  if (!Number.isInteger(stock_qty) || stock_qty < 0) throw bad('Stock must be a whole number ≥ 0');
  return { item_name, category_id, price, stock_qty, is_available: b.is_available ?? true };
}

// GET /api/menu — list all items (with category name)
router.get('/', ah(async (_req, res) => {
  const [rows] = await pool.query(`${SELECT_ITEM} ORDER BY c.category_name, mi.item_name`);
  res.json(rows);
}));

// GET /api/menu/search?q=dosa — search by name
router.get('/search', ah(async (req, res) => {
  const [rows] = await pool.query(
    `${SELECT_ITEM} WHERE mi.item_name LIKE ? ORDER BY mi.item_name`,
    [`%${req.query.q || ''}%`]
  );
  res.json(rows);
}));

// GET /api/menu/:id — single item
router.get('/:id', ah(async (req, res) => {
  const [rows] = await pool.query(`${SELECT_ITEM} WHERE mi.item_id = ?`, [req.params.id]);
  if (!rows.length) throw httpError(404, 'Item not found');
  res.json(rows[0]);
}));

// POST /api/menu — add new item
router.post('/', ah(async (req, res) => {
  const i = parseItem(req.body);
  const [result] = await pool.query(
    `INSERT INTO Menu_Item (item_name, category_id, price, stock_qty, is_available)
     VALUES (?, ?, ?, ?, ?)`,
    [i.item_name, i.category_id, i.price, i.stock_qty, i.is_available]
  );
  res.status(201).json({ item_id: result.insertId, message: 'Item added' });
}));

// PUT /api/menu/:id — update an item
router.put('/:id', ah(async (req, res) => {
  const i = parseItem(req.body);
  const [result] = await pool.query(
    `UPDATE Menu_Item
        SET item_name = ?, category_id = ?, price = ?, stock_qty = ?, is_available = ?
      WHERE item_id = ?`,
    [i.item_name, i.category_id, i.price, i.stock_qty, i.is_available, req.params.id]
  );
  if (!result.affectedRows) throw httpError(404, 'Item not found');
  res.json({ message: 'Item updated' });
}));

// PATCH /api/menu/:id/availability — 1-tap toggle for rush hour
router.patch('/:id/availability', ah(async (req, res) => {
  const is_available = Boolean(req.body?.is_available);
  const [result] = await pool.query(
    'UPDATE Menu_Item SET is_available = ? WHERE item_id = ?',
    [is_available, req.params.id]
  );
  if (!result.affectedRows) throw httpError(404, 'Item not found');
  res.json({ message: is_available ? 'Marked Available' : 'Marked Sold Out' });
}));

// DELETE /api/menu/:id — remove item (FK RESTRICT blocks items that were ordered)
router.delete('/:id', ah(async (req, res) => {
  const [result] = await pool.query('DELETE FROM Menu_Item WHERE item_id = ?', [req.params.id]);
  if (!result.affectedRows) throw httpError(404, 'Item not found');
  res.json({ message: 'Item deleted' });
}));

module.exports = router;

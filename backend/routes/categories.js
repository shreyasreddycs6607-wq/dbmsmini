// routes/categories.js
const router = require('express').Router();
const pool   = require('../db');
const { ah } = require('../util');

// GET /api/categories — list all categories
router.get('/', ah(async (_req, res) => {
  const [rows] = await pool.query('SELECT * FROM Category ORDER BY category_name');
  res.json(rows);
}));

module.exports = router;

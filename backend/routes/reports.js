// routes/reports.js
// Each endpoint returns { sql, results } so the frontend can display
// both the raw query and the live data during the viva.
// To add a report: add an entry here and one in frontend ReportsDashboard.jsx.
const router = require('express').Router();
const pool   = require('../db');
const { ah, httpError } = require('../util');

const REPORTS = {
  // Q4
  'popular-items': `
    SELECT mi.item_name, c.category_name,
           SUM(oi.quantity)  AS total_qty_ordered,
           SUM(oi.subtotal)  AS total_revenue
    FROM Order_Item oi
    INNER JOIN Menu_Item mi ON oi.item_id    = mi.item_id
    INNER JOIN Category  c  ON mi.category_id = c.category_id
    INNER JOIN Orders    o  ON oi.order_id    = o.order_id
    WHERE o.status <> 'Cancelled'
    GROUP BY mi.item_id, mi.item_name, c.category_name
    ORDER BY total_qty_ordered DESC
    LIMIT 10`,

  // Q9 (via view)
  'daily-revenue': `
    SELECT sale_date, total_orders, total_items_sold, total_revenue
    FROM Daily_Sales_Summary
    ORDER BY sale_date DESC`,

  // Q7
  'high-value-orders': `
    SELECT o.order_id, cu.full_name, cu.role,
           o.total_amount, o.order_date, o.status
    FROM Orders o
    INNER JOIN Customer cu ON o.customer_id = cu.customer_id
    WHERE o.total_amount > (
      SELECT AVG(total_amount) FROM Orders WHERE status = 'Completed'
    )
    ORDER BY o.total_amount DESC`,

  // Q8
  'unsold-items': `
    SELECT mi.item_id, mi.item_name, c.category_name,
           mi.price, mi.stock_qty
    FROM Menu_Item mi
    LEFT JOIN Order_Item oi ON mi.item_id    = oi.item_id
    INNER JOIN Category   c  ON mi.category_id = c.category_id
    WHERE oi.order_item_id IS NULL
    ORDER BY c.category_name, mi.item_name`,

  // Q5
  'category-breakdown': `
    SELECT c.category_name,
           COUNT(DISTINCT oi.order_id)  AS total_orders,
           SUM(oi.quantity)             AS items_sold,
           SUM(oi.subtotal)             AS total_revenue,
           ROUND(AVG(oi.subtotal),2)    AS avg_subtotal_per_line
    FROM Order_Item oi
    INNER JOIN Menu_Item mi ON oi.item_id    = mi.item_id
    INNER JOIN Category  c  ON mi.category_id = c.category_id
    INNER JOIN Orders    o  ON oi.order_id    = o.order_id
    WHERE o.status = 'Completed'
    GROUP BY c.category_id, c.category_name
    ORDER BY total_revenue DESC`,

  // Q6
  'high-spenders': `
    SELECT cu.customer_id, cu.full_name, cu.role,
           COUNT(DISTINCT o.order_id) AS num_orders,
           SUM(o.total_amount)        AS total_spent
    FROM Customer cu
    INNER JOIN Orders o ON cu.customer_id = o.customer_id
    WHERE o.status = 'Completed'
    GROUP BY cu.customer_id, cu.full_name, cu.role
    HAVING total_spent > 200
    ORDER BY total_spent DESC`,

  // Q10
  'payment-breakdown': `
    SELECT p.payment_method,
           COUNT(*)           AS num_transactions,
           SUM(p.amount_paid) AS total_collected
    FROM Payment p
    WHERE p.payment_status = 'Paid'
    GROUP BY p.payment_method
    ORDER BY total_collected DESC`,

  // Q14
  'status-overview': `
    SELECT status, COUNT(*) AS order_count
    FROM Orders
    GROUP BY status
    ORDER BY FIELD(status,'Pending','Preparing','Ready','Completed','Cancelled')`,

  // Q13
  'low-stock': `
    SELECT mi.item_id, mi.item_name, c.category_name,
           mi.stock_qty, mi.price
    FROM Menu_Item mi
    INNER JOIN Category c ON mi.category_id = c.category_id
    WHERE mi.stock_qty < 30 AND mi.is_available = TRUE
    ORDER BY mi.stock_qty ASC`,

  // Q15
  'category-price-stats': `
    SELECT c.category_name,
           COUNT(mi.item_id)      AS num_items,
           MIN(mi.price)          AS min_price,
           MAX(mi.price)          AS max_price,
           ROUND(AVG(mi.price),2) AS avg_price
    FROM Menu_Item mi
    INNER JOIN Category c ON mi.category_id = c.category_id
    GROUP BY c.category_id, c.category_name
    HAVING num_items > 0
    ORDER BY avg_price DESC`,

  // Q16
  'revenue-trend': `
    SELECT sale_date, total_orders, total_revenue,
           SUM(total_revenue) OVER (ORDER BY sale_date)            AS running_total,
           total_revenue - LAG(total_revenue) OVER (ORDER BY sale_date) AS change_vs_previous
    FROM Daily_Sales_Summary
    ORDER BY sale_date DESC`,

  // Q17
  'peak-hours': `
    SELECT HOUR(order_date)      AS hour_of_day,
           COUNT(*)              AS num_orders,
           SUM(total_amount)     AS order_value,
           RANK() OVER (ORDER BY COUNT(*) DESC) AS busy_rank
    FROM Orders
    WHERE status <> 'Cancelled'
    GROUP BY HOUR(order_date)
    ORDER BY hour_of_day`,
};

// GET /api/reports/:id
router.get('/:id', ah(async (req, res) => {
  if (!Object.hasOwn(REPORTS, req.params.id)) throw httpError(404, 'Unknown report');
  const sql = REPORTS[req.params.id].trim();
  const [rows] = await pool.query(sql);
  res.json({ sql, results: rows });
}));

module.exports = router;

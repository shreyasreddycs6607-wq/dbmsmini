-- =============================================================
--  College Canteen Ordering & Billing System
--  17 Meaningful SQL Queries for Academic Viva
-- =============================================================

-- ─────────────────────────────────────────────────────────────
-- Q1. List all menu items with their category names
--     (INNER JOIN: Menu_Item ⟶ Category)
-- ─────────────────────────────────────────────────────────────
SELECT
    mi.item_id,
    mi.item_name,
    c.category_name,
    mi.price,
    mi.stock_qty,
    IF(mi.is_available, 'Yes', 'No') AS available
FROM Menu_Item mi
INNER JOIN Category c ON mi.category_id = c.category_id
ORDER BY c.category_name, mi.item_name;

-- ─────────────────────────────────────────────────────────────
-- Q2. Full order history with customer name and order total
--     (INNER JOIN: Orders ⟶ Customer)
-- ─────────────────────────────────────────────────────────────
SELECT
    o.order_id,
    cu.full_name,
    cu.role,
    o.order_date,
    o.total_amount,
    o.status
FROM Orders o
INNER JOIN Customer cu ON o.customer_id = cu.customer_id
ORDER BY o.order_date DESC;

-- ─────────────────────────────────────────────────────────────
-- Q3. Detailed order-item breakdown (item name, qty, subtotal)
--     (INNER JOIN: Order_Item ⟶ Menu_Item ⟶ Orders ⟶ Customer)
-- ─────────────────────────────────────────────────────────────
SELECT
    o.order_id,
    cu.full_name,
    mi.item_name,
    oi.quantity,
    oi.unit_price,
    oi.subtotal
FROM Order_Item oi
INNER JOIN Orders    o  ON oi.order_id  = o.order_id
INNER JOIN Customer  cu ON o.customer_id = cu.customer_id
INNER JOIN Menu_Item mi ON oi.item_id    = mi.item_id
ORDER BY o.order_id, mi.item_name;

-- ─────────────────────────────────────────────────────────────
-- Q4. Most popular menu items by total quantity ordered
--     (JOIN + SUM aggregate + GROUP BY + ORDER BY)
-- ─────────────────────────────────────────────────────────────
SELECT
    mi.item_name,
    c.category_name,
    SUM(oi.quantity)  AS total_qty_ordered,
    SUM(oi.subtotal)  AS total_revenue
FROM Order_Item oi
INNER JOIN Menu_Item mi ON oi.item_id    = mi.item_id
INNER JOIN Category  c  ON mi.category_id = c.category_id
INNER JOIN Orders    o  ON oi.order_id    = o.order_id
WHERE o.status <> 'Cancelled'
GROUP BY mi.item_id, mi.item_name, c.category_name
ORDER BY total_qty_ordered DESC
LIMIT 10;

-- ─────────────────────────────────────────────────────────────
-- Q5. Category-wise total revenue
--     (Multi-JOIN + SUM + GROUP BY)
-- ─────────────────────────────────────────────────────────────
SELECT
    c.category_name,
    COUNT(DISTINCT oi.order_id)  AS total_orders,
    SUM(oi.quantity)             AS items_sold,
    SUM(oi.subtotal)             AS total_revenue,
    AVG(oi.subtotal)             AS avg_subtotal_per_line
FROM Order_Item oi
INNER JOIN Menu_Item mi ON oi.item_id    = mi.item_id
INNER JOIN Category  c  ON mi.category_id = c.category_id
INNER JOIN Orders    o  ON oi.order_id    = o.order_id
WHERE o.status = 'Completed'
GROUP BY c.category_id, c.category_name
ORDER BY total_revenue DESC;

-- ─────────────────────────────────────────────────────────────
-- Q6. Customers who have spent more than ₹200 total
--     (JOIN + SUM + GROUP BY + HAVING)
-- ─────────────────────────────────────────────────────────────
SELECT
    cu.customer_id,
    cu.full_name,
    cu.role,
    COUNT(DISTINCT o.order_id)  AS num_orders,
    SUM(o.total_amount)         AS total_spent
FROM Customer cu
INNER JOIN Orders o ON cu.customer_id = o.customer_id
WHERE o.status = 'Completed'
GROUP BY cu.customer_id, cu.full_name, cu.role
HAVING total_spent > 200
ORDER BY total_spent DESC;

-- ─────────────────────────────────────────────────────────────
-- Q7. Orders above the average order value
--     (Correlated subquery / scalar subquery)
-- ─────────────────────────────────────────────────────────────
SELECT
    o.order_id,
    cu.full_name,
    o.total_amount,
    o.order_date,
    o.status
FROM Orders o
INNER JOIN Customer cu ON o.customer_id = cu.customer_id
WHERE o.total_amount > (
    SELECT AVG(total_amount) FROM Orders WHERE status = 'Completed'
)
ORDER BY o.total_amount DESC;

-- ─────────────────────────────────────────────────────────────
-- Q8. Menu items that have NEVER been ordered
--     (LEFT JOIN … WHERE NULL — anti-join subquery)
-- ─────────────────────────────────────────────────────────────
SELECT
    mi.item_id,
    mi.item_name,
    c.category_name,
    mi.price,
    mi.stock_qty
FROM Menu_Item mi
LEFT JOIN Order_Item oi ON mi.item_id = oi.item_id
INNER JOIN Category  c  ON mi.category_id = c.category_id
WHERE oi.order_item_id IS NULL
ORDER BY c.category_name, mi.item_name;

-- ─────────────────────────────────────────────────────────────
-- Q9. Daily revenue summary (via the view)
--     (Querying the Daily_Sales_Summary view)
-- ─────────────────────────────────────────────────────────────
SELECT
    sale_date,
    total_orders,
    total_items_sold,
    total_revenue
FROM Daily_Sales_Summary
ORDER BY sale_date DESC;

-- ─────────────────────────────────────────────────────────────
-- Q10. Payment method breakdown (COUNT + SUM + GROUP BY)
-- ─────────────────────────────────────────────────────────────
SELECT
    p.payment_method,
    COUNT(*)           AS num_transactions,
    SUM(p.amount_paid) AS total_collected
FROM Payment p
WHERE p.payment_status = 'Paid'
GROUP BY p.payment_method
ORDER BY total_collected DESC;

-- ─────────────────────────────────────────────────────────────
-- Q11. Orders that are still unpaid (LEFT JOIN Payment)
-- ─────────────────────────────────────────────────────────────
SELECT
    o.order_id,
    cu.full_name,
    o.order_date,
    o.total_amount,
    o.status
FROM Orders o
INNER JOIN Customer cu ON o.customer_id = cu.customer_id
LEFT JOIN  Payment  p  ON o.order_id    = p.order_id
WHERE p.payment_id IS NULL
   OR p.payment_status = 'Pending'
ORDER BY o.order_date;

-- ─────────────────────────────────────────────────────────────
-- Q12. Top-spending customer per role
--     (Nested subquery with MAX and GROUP BY)
-- ─────────────────────────────────────────────────────────────
SELECT
    cu.role,
    cu.full_name,
    SUM(o.total_amount) AS total_spent
FROM Customer cu
INNER JOIN Orders o ON cu.customer_id = o.customer_id
WHERE o.status = 'Completed'
GROUP BY cu.customer_id, cu.full_name, cu.role
HAVING total_spent = (
    SELECT MAX(inner_sum.s)
    FROM (
        SELECT SUM(o2.total_amount) AS s
        FROM Customer cu2
        INNER JOIN Orders o2 ON cu2.customer_id = o2.customer_id
        WHERE o2.status = 'Completed'
          AND cu2.role = cu.role
        GROUP BY cu2.customer_id
    ) AS inner_sum
)
ORDER BY total_spent DESC;

-- ─────────────────────────────────────────────────────────────
-- Q13. Items with low stock (qty < 30) still marked available
-- ─────────────────────────────────────────────────────────────
SELECT
    mi.item_id,
    mi.item_name,
    c.category_name,
    mi.stock_qty,
    mi.price
FROM Menu_Item mi
INNER JOIN Category c ON mi.category_id = c.category_id
WHERE mi.stock_qty < 30
  AND mi.is_available = TRUE
ORDER BY mi.stock_qty ASC;

-- ─────────────────────────────────────────────────────────────
-- Q14. Count of orders per status (overall pipeline overview)
--     (GROUP BY + COUNT + ORDER BY FIELD)
-- ─────────────────────────────────────────────────────────────
SELECT
    status,
    COUNT(*) AS order_count
FROM Orders
GROUP BY status
ORDER BY FIELD(status, 'Pending','Preparing','Ready','Completed','Cancelled');

-- ─────────────────────────────────────────────────────────────
-- Q15. Average item price and max price per category
--     (JOIN + AVG + MAX + GROUP BY + HAVING)
-- ─────────────────────────────────────────────────────────────
SELECT
    c.category_name,
    COUNT(mi.item_id)   AS num_items,
    MIN(mi.price)       AS min_price,
    MAX(mi.price)       AS max_price,
    ROUND(AVG(mi.price),2) AS avg_price
FROM Menu_Item mi
INNER JOIN Category c ON mi.category_id = c.category_id
GROUP BY c.category_id, c.category_name
HAVING num_items > 0
ORDER BY avg_price DESC;

-- ─────────────────────────────────────────────────────────────
-- Q16. Revenue trend with running total and day-on-day change
--     (Window functions SUM() OVER and LAG() over the view)
-- ─────────────────────────────────────────────────────────────
SELECT sale_date, total_orders, total_revenue,
       SUM(total_revenue) OVER (ORDER BY sale_date)            AS running_total,
       total_revenue - LAG(total_revenue) OVER (ORDER BY sale_date) AS change_vs_previous
FROM Daily_Sales_Summary
ORDER BY sale_date DESC;

-- ─────────────────────────────────────────────────────────────
-- Q17. Peak hours, ranked by number of orders
--     (GROUP BY + RANK() window function)
-- ─────────────────────────────────────────────────────────────
SELECT HOUR(order_date)      AS hour_of_day,
       COUNT(*)              AS num_orders,
       SUM(total_amount)     AS order_value,
       RANK() OVER (ORDER BY COUNT(*) DESC) AS busy_rank
FROM Orders
WHERE status <> 'Cancelled'
GROUP BY HOUR(order_date)
ORDER BY hour_of_day;

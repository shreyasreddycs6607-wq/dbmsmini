-- =============================================================
--  College Canteen Ordering & Billing System
--  Seed Data: realistic Indian college canteen
--  Run AFTER schema.sql:  SOURCE seed.sql;
-- =============================================================

-- ── Categories ────────────────────────────────────────────────
INSERT INTO Category (category_name) VALUES
    ('South Indian'),
    ('Snacks'),
    ('Beverages'),
    ('Rice & Meals'),
    ('Rolls & Wraps'),
    ('Sweets & Desserts');

-- ── Menu Items ────────────────────────────────────────────────
INSERT INTO Menu_Item (item_name, category_id, price, stock_qty, is_available) VALUES
-- South Indian (category_id = 1)
('Masala Dosa',          1, 40.00,  80, TRUE),
('Plain Dosa',           1, 30.00,  60, TRUE),
('Idli (2 pcs)',         1, 25.00, 100, TRUE),
('Vada (2 pcs)',         1, 30.00,  70, TRUE),
('Upma',                 1, 20.00,  50, TRUE),
-- Snacks (category_id = 2)
('Samosa (2 pcs)',       2, 20.00, 120, TRUE),
('Bread Pakora',         2, 25.00,  90, TRUE),
('Aloo Tikki',           2, 30.00,  75, TRUE),
('Pav Bhaji',            2, 50.00,  60, TRUE),
('Spring Roll',          2, 35.00,  55, TRUE),
-- Beverages (category_id = 3)
('Filter Coffee',        3, 15.00, 200, TRUE),
('Masala Chai',          3, 10.00, 250, TRUE),
('Cold Coffee',          3, 40.00,  80, TRUE),
('Fresh Lime Soda',      3, 25.00,  70, TRUE),
('Buttermilk',           3, 15.00, 150, TRUE),
-- Rice & Meals (category_id = 4)
('Veg Pulao',            4, 60.00,  40, TRUE),
('Curd Rice',            4, 35.00,  50, TRUE),
('Veg Biryani',          4, 80.00,  30, TRUE),
('Dal Rice',             4, 45.00,  45, TRUE),
('Full Meals Thali',     4,100.00,  25, TRUE),
-- Rolls & Wraps (category_id = 5)
('Paneer Roll',          5, 55.00,  50, TRUE),
('Veg Frankie',          5, 45.00,  60, TRUE),
('Egg Roll',             5, 50.00,  40, FALSE),
-- Sweets & Desserts (category_id = 6)
('Gulab Jamun (2 pcs)',  6, 20.00,  80, TRUE),
('Kheer (bowl)',         6, 30.00,  40, TRUE);

-- ── Customers ─────────────────────────────────────────────────
INSERT INTO Customer (full_name, role, phone) VALUES
('Anmisha Reddy',     'Student', '9876543210'),
('Priya Sharma',      'Student', '9876543211'),
('Arjun Nair',        'Student', '9876543212'),
('Sneha Reddy',       'Student', '9876543213'),
('Karan Mehta',       'Student', '9876543214'),
('Dr. Anitha Pillai', 'Faculty', '9876543215'),
('Prof. Ramesh Iyer', 'Faculty', '9876543216'),
('Dr. Meena Joshi',   'Faculty', '9876543217'),
('Suresh Babu',       'Staff',   '9876543218'),
('Lakshmi Devi',      'Staff',   '9876543219'),
('Amit Verma',        'Student', '9876543220'),
('Pooja Nair',        'Student', '9876543221'),
('Rohit Singh',       'Student', '9876543222'),
('Deepa Krishnan',    'Faculty', '9876543223'),
('Vinod Kumar',       'Staff',   '9876543224');

-- =============================================================
--  Orders, Order_Items, and Payments
--  NOTE: Triggers auto-fill unit_price, subtotal, and
--        deduct stock_qty, and accumulate total_amount.
-- =============================================================

-- ── Order 1 (Anmisha Reddy, Completed + Paid) ───────────────────
INSERT INTO Orders (customer_id, order_date, status)
    VALUES (1, '2026-12-01 09:15:00', 'Completed');
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (1, 1, 2);  -- 2× Masala Dosa
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (1, 11, 2); -- 2× Filter Coffee
INSERT INTO Payment (order_id, payment_method, amount_paid, payment_status, paid_at)
    VALUES (1, 'Cash', (SELECT total_amount FROM Orders WHERE order_id=1), 'Paid', '2026-12-01 09:30:00');

-- ── Order 2 (Priya Sharma, Completed + Paid) ─────────────────
INSERT INTO Orders (customer_id, order_date, status)
    VALUES (2, '2026-12-01 10:00:00', 'Completed');
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (2, 6, 2);  -- 2× Samosa
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (2, 12, 1); -- 1× Masala Chai
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (2, 7, 1);  -- 1× Bread Pakora
INSERT INTO Payment (order_id, payment_method, amount_paid, payment_status, paid_at)
    VALUES (2, 'UPI', (SELECT total_amount FROM Orders WHERE order_id=2), 'Paid', '2026-12-01 10:15:00');

-- ── Order 3 (Dr. Anitha Pillai - Faculty, Completed + Paid) ──
INSERT INTO Orders (customer_id, order_date, status)
    VALUES (6, '2026-12-01 12:30:00', 'Completed');
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (3, 20, 1); -- Full Meals Thali
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (3, 11, 1); -- Filter Coffee
INSERT INTO Payment (order_id, payment_method, amount_paid, payment_status, paid_at)
    VALUES (3, 'Card', (SELECT total_amount FROM Orders WHERE order_id=3), 'Paid', '2026-12-01 12:45:00');

-- ── Order 4 (Arjun Nair, Completed + Paid) ───────────────────
INSERT INTO Orders (customer_id, order_date, status)
    VALUES (3, '2026-12-02 09:45:00', 'Completed');
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (4, 18, 1); -- Veg Biryani
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (4, 14, 1); -- Fresh Lime Soda
INSERT INTO Payment (order_id, payment_method, amount_paid, payment_status, paid_at)
    VALUES (4, 'UPI', (SELECT total_amount FROM Orders WHERE order_id=4), 'Paid', '2026-12-02 10:00:00');

-- ── Order 5 (Sneha Reddy, Completed + Paid) ───────────────────
INSERT INTO Orders (customer_id, order_date, status)
    VALUES (4, '2026-12-02 11:00:00', 'Completed');
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (5, 21, 2); -- 2× Paneer Roll
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (5, 13, 1); -- Cold Coffee
INSERT INTO Payment (order_id, payment_method, amount_paid, payment_status, paid_at)
    VALUES (5, 'Cash', (SELECT total_amount FROM Orders WHERE order_id=5), 'Paid', '2026-12-02 11:20:00');

-- ── Order 6 (Prof. Ramesh Iyer, Completed + Paid) ─────────────
INSERT INTO Orders (customer_id, order_date, status)
    VALUES (7, '2026-12-02 13:00:00', 'Completed');
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (6, 20, 2); -- 2× Full Meals Thali
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (6, 11, 2); -- 2× Filter Coffee
INSERT INTO Payment (order_id, payment_method, amount_paid, payment_status, paid_at)
    VALUES (6, 'Card', (SELECT total_amount FROM Orders WHERE order_id=6), 'Paid', '2026-12-02 13:20:00');

-- ── Order 7 (Karan Mehta, Completed + Paid) ───────────────────
INSERT INTO Orders (customer_id, order_date, status)
    VALUES (5, '2026-12-03 08:30:00', 'Completed');
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (7, 3, 2);  -- 2× Idli
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (7, 4, 1);  -- 1× Vada
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (7, 12, 2); -- 2× Masala Chai
INSERT INTO Payment (order_id, payment_method, amount_paid, payment_status, paid_at)
    VALUES (7, 'Cash', (SELECT total_amount FROM Orders WHERE order_id=7), 'Paid', '2026-12-03 08:50:00');

-- ── Order 8 (Amit Verma, Completed + Paid) ────────────────────
INSERT INTO Orders (customer_id, order_date, status)
    VALUES (11, '2026-12-03 12:00:00', 'Completed');
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (8, 9, 1);  -- Pav Bhaji
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (8, 22, 1); -- Veg Frankie
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (8, 13, 1); -- Cold Coffee
INSERT INTO Payment (order_id, payment_method, amount_paid, payment_status, paid_at)
    VALUES (8, 'UPI', (SELECT total_amount FROM Orders WHERE order_id=8), 'Paid', '2026-12-03 12:20:00');

-- ── Order 9 (Pooja Nair, Completed + Paid) ────────────────────
INSERT INTO Orders (customer_id, order_date, status)
    VALUES (12, '2026-12-04 10:30:00', 'Completed');
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (9, 16, 1); -- Veg Pulao
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (9, 15, 1); -- Buttermilk
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (9, 24, 2); -- 2× Gulab Jamun
INSERT INTO Payment (order_id, payment_method, amount_paid, payment_status, paid_at)
    VALUES (9, 'Cash', (SELECT total_amount FROM Orders WHERE order_id=9), 'Paid', '2026-12-04 10:50:00');

-- ── Order 10 (Suresh Babu - Staff, Completed + Paid) ──────────
INSERT INTO Orders (customer_id, order_date, status)
    VALUES (9, '2026-12-04 13:30:00', 'Completed');
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (10, 20, 1); -- Full Meals Thali
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (10, 11, 1); -- Filter Coffee
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (10, 25, 1); -- Kheer
INSERT INTO Payment (order_id, payment_method, amount_paid, payment_status, paid_at)
    VALUES (10, 'Cash', (SELECT total_amount FROM Orders WHERE order_id=10), 'Paid', '2026-12-04 13:50:00');

-- ── Order 11 (Rohit Singh, Completed + Paid) ──────────────────
INSERT INTO Orders (customer_id, order_date, status)
    VALUES (13, '2026-12-05 09:00:00', 'Completed');
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (11, 1, 1);  -- Masala Dosa
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (11, 11, 1); -- Filter Coffee
INSERT INTO Payment (order_id, payment_method, amount_paid, payment_status, paid_at)
    VALUES (11, 'UPI', (SELECT total_amount FROM Orders WHERE order_id=11), 'Paid', '2026-12-05 09:20:00');

-- ── Order 12 (Deepa Krishnan - Faculty, Completed + Paid) ─────
INSERT INTO Orders (customer_id, order_date, status)
    VALUES (14, '2026-12-05 12:15:00', 'Completed');
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (12, 18, 1); -- Veg Biryani
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (12, 14, 1); -- Fresh Lime Soda
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (12, 25, 1); -- Kheer
INSERT INTO Payment (order_id, payment_method, amount_paid, payment_status, paid_at)
    VALUES (12, 'Card', (SELECT total_amount FROM Orders WHERE order_id=12), 'Paid', '2026-12-05 12:30:00');

-- ── Order 13 (Anmisha Reddy again, Completed + Paid) ─────────────
INSERT INTO Orders (customer_id, order_date, status)
    VALUES (1, '2026-12-05 15:00:00', 'Completed');
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (13, 8, 2);  -- 2× Aloo Tikki
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (13, 12, 2); -- 2× Masala Chai
INSERT INTO Payment (order_id, payment_method, amount_paid, payment_status, paid_at)
    VALUES (13, 'Cash', (SELECT total_amount FROM Orders WHERE order_id=13), 'Paid', '2026-12-05 15:15:00');

-- ── Order 14 (Vinod Kumar - Staff, Pending, no payment yet) ───
INSERT INTO Orders (customer_id, order_date, status)
    VALUES (15, '2026-12-07 10:00:00', 'Pending');
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (14, 5, 1);  -- Upma
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (14, 12, 1); -- Masala Chai

-- ── Order 15 (Priya Sharma, Preparing, no payment yet) ────────
INSERT INTO Orders (customer_id, order_date, status)
    VALUES (2, '2026-12-07 10:30:00', 'Preparing');
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (15, 21, 1); -- Paneer Roll
INSERT INTO Order_Item (order_id, item_id, quantity) VALUES (15, 13, 1); -- Cold Coffee

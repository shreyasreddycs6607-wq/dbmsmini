-- =============================================================
--  College Canteen Ordering & Billing System
--  Schema: 3NF-normalised, MariaDB
--  Run:  SOURCE schema.sql;
-- =============================================================

-- ── Drop in reverse FK order ─────────────────────────────────
DROP TABLE IF EXISTS Payment;
DROP TABLE IF EXISTS Order_Item;
DROP TABLE IF EXISTS Orders;
DROP TABLE IF EXISTS Customer;
DROP TABLE IF EXISTS Menu_Item;
DROP TABLE IF EXISTS Category;
DROP TABLE IF EXISTS Daily_Token;

-- Drop triggers (auto-dropped with their tables, but explicit for clarity)
DROP TRIGGER IF EXISTS before_order_insert;
DROP TRIGGER IF EXISTS before_order_item_insert;
DROP TRIGGER IF EXISTS after_order_item_insert;
DROP TRIGGER IF EXISTS after_order_item_delete;
DROP TRIGGER IF EXISTS after_order_cancel;
DROP TRIGGER IF EXISTS before_order_status_change;

-- Drop view
DROP VIEW IF EXISTS Daily_Sales_Summary;

-- ── 1. Category ───────────────────────────────────────────────
CREATE TABLE Category (
    category_id   INT            AUTO_INCREMENT PRIMARY KEY,
    category_name VARCHAR(100)   NOT NULL UNIQUE
);

-- ── 2. Menu_Item ──────────────────────────────────────────────
CREATE TABLE Menu_Item (
    item_id       INT              AUTO_INCREMENT PRIMARY KEY,
    item_name     VARCHAR(150)     NOT NULL,
    category_id   INT              NOT NULL,
    price         DECIMAL(10,2)    NOT NULL CHECK (price > 0),
    stock_qty     INT              NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
    is_available  BOOLEAN          NOT NULL DEFAULT TRUE,
    CONSTRAINT fk_menuitem_category
        FOREIGN KEY (category_id) REFERENCES Category(category_id)
        ON DELETE RESTRICT ON UPDATE CASCADE
);

-- ── 3. Customer ───────────────────────────────────────────────
CREATE TABLE Customer (
    customer_id   INT            AUTO_INCREMENT PRIMARY KEY,
    full_name     VARCHAR(150)   NOT NULL,
    role          ENUM('Student','Faculty','Staff') NOT NULL,
    phone         VARCHAR(15)    UNIQUE
);

-- ── 4. Orders ─────────────────────────────────────────────────
CREATE TABLE Orders (
    order_id      INT              AUTO_INCREMENT PRIMARY KEY,
    customer_id   INT              NOT NULL,
    order_date    DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP,
    total_amount  DECIMAL(10,2)    NOT NULL DEFAULT 0.00,
    token_number  INT              NOT NULL DEFAULT 101,
    status        ENUM('Pending','Preparing','Ready','Completed','Cancelled')
                                   NOT NULL DEFAULT 'Pending',
    INDEX idx_orders_status (status),
    INDEX idx_orders_date   (order_date),
    CONSTRAINT fk_orders_customer
        FOREIGN KEY (customer_id) REFERENCES Customer(customer_id)
        ON DELETE RESTRICT ON UPDATE CASCADE
);

-- ── 5. Order_Item ─────────────────────────────────────────────
CREATE TABLE Order_Item (
    order_item_id INT              AUTO_INCREMENT PRIMARY KEY,
    order_id      INT              NOT NULL,
    item_id       INT              NOT NULL,
    quantity      INT              NOT NULL CHECK (quantity > 0),
    unit_price    DECIMAL(10,2)    NOT NULL DEFAULT 0.00,
    subtotal      DECIMAL(10,2)    NOT NULL DEFAULT 0.00,
    CONSTRAINT fk_orderitem_order
        FOREIGN KEY (order_id) REFERENCES Orders(order_id)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_orderitem_item
        FOREIGN KEY (item_id) REFERENCES Menu_Item(item_id)
        ON DELETE RESTRICT ON UPDATE CASCADE
);

-- ── 6. Payment ────────────────────────────────────────────────
CREATE TABLE Payment (
    payment_id      INT              AUTO_INCREMENT PRIMARY KEY,
    order_id        INT              NOT NULL UNIQUE,
    payment_method  ENUM('Cash','UPI','Card') NOT NULL,
    amount_paid     DECIMAL(10,2)    NOT NULL CHECK (amount_paid >= 0),
    payment_status  ENUM('Paid','Pending') NOT NULL DEFAULT 'Paid',
    paid_at         DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_payment_order
        FOREIGN KEY (order_id) REFERENCES Orders(order_id)
        ON DELETE RESTRICT ON UPDATE CASCADE
);

-- ── 7. Daily_Token ────────────────────────────────────────────
--  One counter row per day, written only by the before_order_insert trigger
CREATE TABLE Daily_Token (
    token_date    DATE           PRIMARY KEY,
    last_token    INT            NOT NULL
);

-- =============================================================
--  TRIGGERS
-- =============================================================

DELIMITER $$

-- ── Trigger 0: BEFORE INSERT on Orders ───────────────────────
--  • Assigns a daily pickup token number starting at 101 each day
--  • Daily_Token holds one row per day; the upsert locks that row, so two
--    orders placed at the same moment can never receive the same token
CREATE TRIGGER before_order_insert
BEFORE INSERT ON Orders
FOR EACH ROW
BEGIN
    DECLARE v_day DATE DEFAULT DATE(COALESCE(NEW.order_date, NOW()));

    INSERT INTO Daily_Token (token_date, last_token) VALUES (v_day, 101)
        ON DUPLICATE KEY UPDATE last_token = last_token + 1;

    SET NEW.token_number =
        (SELECT last_token FROM Daily_Token WHERE token_date = v_day);
END$$

-- ── Trigger 1: BEFORE INSERT on Order_Item ───────────────────
--  • Rejects sold-out items and validates stock availability
--  • Auto-fills unit_price from Menu_Item
--  • Calculates subtotal = quantity × unit_price
CREATE TRIGGER before_order_item_insert
BEFORE INSERT ON Order_Item
FOR EACH ROW
BEGIN
    DECLARE v_price     DECIMAL(10,2);
    DECLARE v_stock     INT;
    DECLARE v_available BOOLEAN;

    -- Fetch current price and stock; FOR UPDATE makes a concurrent order wait
    SELECT price, stock_qty, is_available
      INTO v_price, v_stock, v_available
      FROM Menu_Item
     WHERE item_id = NEW.item_id
       FOR UPDATE;

    -- Guard: unknown item
    IF v_price IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This item does not exist';
    END IF;

    -- Guard: vendor marked it sold out
    IF NOT v_available THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'This item is sold out';
    END IF;

    -- Guard: insufficient stock
    IF v_stock < NEW.quantity THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Insufficient stock for this item';
    END IF;

    -- Auto-populate price and subtotal
    SET NEW.unit_price = v_price;
    SET NEW.subtotal   = NEW.quantity * v_price;
END$$

-- ── Trigger 2: AFTER INSERT on Order_Item ────────────────────
--  • Deducts stock
--  • Accumulates total_amount on the parent order
CREATE TRIGGER after_order_item_insert
AFTER INSERT ON Order_Item
FOR EACH ROW
BEGIN
    UPDATE Menu_Item
       SET stock_qty = stock_qty - NEW.quantity
     WHERE item_id = NEW.item_id;

    UPDATE Orders
       SET total_amount = total_amount + NEW.subtotal
     WHERE order_id = NEW.order_id;
END$$

-- ── Trigger 3: AFTER DELETE on Order_Item ────────────────────
--  • Restores stock
--  • Subtracts subtotal from parent order total
CREATE TRIGGER after_order_item_delete
AFTER DELETE ON Order_Item
FOR EACH ROW
BEGIN
    UPDATE Menu_Item
       SET stock_qty = stock_qty + OLD.quantity
     WHERE item_id = OLD.item_id;

    UPDATE Orders
       SET total_amount = total_amount - OLD.subtotal
     WHERE order_id = OLD.order_id;
END$$

-- ── Trigger 4: AFTER UPDATE on Orders ────────────────────────
--  • When an order becomes Cancelled, returns all its items to stock
--  • Fires only on the transition, so stock is never restored twice
CREATE TRIGGER after_order_cancel
AFTER UPDATE ON Orders
FOR EACH ROW
BEGIN
    IF NEW.status = 'Cancelled' AND OLD.status <> 'Cancelled' THEN
        UPDATE Menu_Item mi
          JOIN (SELECT item_id, SUM(quantity) AS qty
                  FROM Order_Item
                 WHERE order_id = NEW.order_id
                 GROUP BY item_id) oi ON mi.item_id = oi.item_id
           SET mi.stock_qty = mi.stock_qty + oi.qty;
    END IF;
END$$

-- ── Trigger 5: BEFORE UPDATE on Orders ───────────────────────
--  • Completed and Cancelled are final states
--  • An order can only be Completed once a Paid payment exists
CREATE TRIGGER before_order_status_change
BEFORE UPDATE ON Orders
FOR EACH ROW
BEGIN
    IF NEW.status <> OLD.status THEN
        IF OLD.status IN ('Completed','Cancelled') THEN
            SIGNAL SQLSTATE '45000'
                SET MESSAGE_TEXT = 'This order is already closed';
        END IF;
        IF NEW.status = 'Completed' AND NOT EXISTS
           (SELECT 1 FROM Payment
             WHERE order_id = NEW.order_id AND payment_status = 'Paid') THEN
            SIGNAL SQLSTATE '45000'
                SET MESSAGE_TEXT = 'Record the payment before completing this order';
        END IF;
    END IF;
END$$

DELIMITER ;

-- =============================================================
--  VIEW: Daily_Sales_Summary
--  Shows date-wise revenue for Completed orders that are Paid
-- =============================================================
CREATE OR REPLACE VIEW Daily_Sales_Summary AS
SELECT
    DATE(o.order_date)              AS sale_date,
    COUNT(DISTINCT o.order_id)      AS total_orders,
    COALESCE(SUM(oi.quantity), 0)   AS total_items_sold,
    COALESCE(SUM(oi.subtotal), 0)   AS total_revenue
FROM Orders o
JOIN Order_Item oi ON o.order_id = oi.order_id
JOIN Payment    p  ON o.order_id = p.order_id
WHERE o.status   = 'Completed'
  AND p.payment_status = 'Paid'
GROUP BY DATE(o.order_date)
ORDER BY sale_date DESC;

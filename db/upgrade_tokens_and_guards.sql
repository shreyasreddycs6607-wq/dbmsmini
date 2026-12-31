-- Upgrades an existing canteen_db in place; no orders, customers or items are removed.
-- Needs add_token_and_ready.sql first.  Safe to run more than once.
--   cd backend && npm run sql -- ../db/upgrade_tokens_and_guards.sql

CREATE TABLE IF NOT EXISTS Daily_Token (
    token_date    DATE           PRIMARY KEY,
    last_token    INT            NOT NULL
);

-- Continue each day's numbering from the tokens already handed out
INSERT INTO Daily_Token (token_date, last_token)
SELECT DATE(order_date), MAX(token_number) FROM Orders GROUP BY DATE(order_date)
ON DUPLICATE KEY UPDATE last_token = GREATEST(last_token, VALUES(last_token));

ALTER TABLE Orders
  ADD INDEX IF NOT EXISTS idx_orders_status (status),
  ADD INDEX IF NOT EXISTS idx_orders_date   (order_date);

DROP TRIGGER IF EXISTS before_order_insert;
DROP TRIGGER IF EXISTS before_order_item_insert;
DROP TRIGGER IF EXISTS before_order_status_change;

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

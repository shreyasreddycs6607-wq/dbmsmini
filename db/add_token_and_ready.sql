-- Migration: Add 'Ready' status, daily token_number column, and before_order_insert trigger
-- Safe to run on an existing canteen_db without wiping data.

ALTER TABLE Orders
  ADD COLUMN IF NOT EXISTS token_number INT NOT NULL DEFAULT 101 AFTER total_amount,
  MODIFY COLUMN status ENUM('Pending','Preparing','Ready','Completed','Cancelled') NOT NULL DEFAULT 'Pending';

-- Backfill existing orders with sequential token numbers
UPDATE Orders SET token_number = 100 + order_id WHERE token_number = 101;

DROP TRIGGER IF EXISTS before_order_insert;

DELIMITER $$
CREATE TRIGGER before_order_insert
BEFORE INSERT ON Orders
FOR EACH ROW
BEGIN
    DECLARE v_next_token INT;
    SELECT COALESCE(MAX(token_number), 100) + 1
      INTO v_next_token
      FROM Orders
     WHERE DATE(order_date) = CURDATE();
    SET NEW.token_number = v_next_token;
END$$
DELIMITER ;

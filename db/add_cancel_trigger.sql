-- Adds trigger 4 to an existing canteen_db without wiping data.
-- (A fresh install gets it from schema.sql.)  Run:  SOURCE add_cancel_trigger.sql;
DROP TRIGGER IF EXISTS after_order_cancel;

DELIMITER $$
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
DELIMITER ;

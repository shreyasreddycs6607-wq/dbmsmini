# College Canteen Ordering & Billing System
### DBMS Mini Project — MariaDB + Node.js/Express + React/Vite/Tailwind

---

## Project Overview

A full-stack canteen management system where **all business logic lives inside MariaDB** — via CHECK constraints, FOREIGN KEY rules, six BEFORE/AFTER triggers, and a view. The Node.js backend executes raw parameterized SQL (no ORM), and the React frontend exposes every SQL query to the user during the viva.

---

## Project Structure

```
dbmsmini/
├── db/
│   ├── schema.sql      ← Tables, constraints, triggers, view  (run first)
│   ├── add_cancel_trigger.sql ← adds trigger 4 to an existing DB
│   ├── add_token_and_ready.sql ← adds pickup tokens and the Ready status
│   ├── upgrade_tokens_and_guards.sql ← adds Daily_Token, sold-out and status guards
│   ├── seed.sql        ← Realistic Indian canteen data        (run second)
│   └── queries.sql     ← 17 annotated SQL queries for viva
│
├── backend/
│   ├── server.js       ← Express entry point
│   ├── db.js           ← MariaDB connection pool (mysql2 driver, MariaDB-compatible)
│   ├── auth.js         ← staff PIN sign-in; lists the few public routes
│   ├── sql.js          ← runs .sql files (npm run setup / npm run sql)
│   ├── test.js         ← API tests on a scratch database (npm test)
│   ├── util.js         ← async wrapper, httpError, DB-error → HTTP status map
│   ├── .env.example    ← copy to .env and edit before running
│   ├── package.json
│   └── routes/
│       ├── categories.js
│       ├── menu.js
│       ├── customers.js
│       ├── orders.js
│       ├── payments.js
│       └── reports.js  ← One SQL string per report; returns { sql, results }
│
└── frontend/
    ├── index.html
    ├── vite.config.js  ← Proxies /api → localhost:5000
    ├── tailwind.config.js
    ├── package.json
    └── src/
        ├── App.jsx                         ← student side + PIN-locked staff side
        ├── api.js                          ← single fetch wrapper (throws server message)
        ├── hooks.jsx                       ← useToast, useDebounced
        ├── ui.js                           ← status/role colours, ₹ and date formatters
        ├── main.jsx
        ├── index.css                       ← Tailwind directives
        └── components/
            ├── Toast.jsx                   ← Reusable notification
            ├── StudentPortal.jsx           ← Student ordering, receipt, token board
            ├── KitchenDisplay.jsx          ← Staff: live kitchen board
            ├── MenuManagement.jsx          ← Tab 1: CRUD
            ├── PlaceOrder.jsx              ← Tab 2: POS
            ├── OrderTracking.jsx           ← Tab 3: Orders & billing
            ├── CustomerManagement.jsx      ← Tab 4: Customers
            └── ReportsDashboard.jsx        ← Tab 5: Live SQL reports
```

---

## Setup Instructions

### Prerequisites
| Tool | Version |
|------|---------|
| MariaDB | 10.4+ |
| Node.js | 18+ |
| npm | 9+ |

---

### Step 1 — Start MariaDB

Use the XAMPP Control Panel (Start next to MySQL), or PowerShell:
```powershell
Start-Process "C:\xampp\mysql\bin\mysqld.exe" -ArgumentList '--defaults-file=C:\xampp\mysql\bin\my.ini','--standalone','--console' -WindowStyle Hidden
```
> Keep `--console`. Without it this XAMPP build (10.4.32) crashes a moment after starting.

---

### Step 2 — Configure the Backend

Copy `backend/.env.example` to `backend/.env` and edit it:
```
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_actual_password
DB_NAME=canteen_db
PORT=5000
VENDOR_PIN=choose_a_pin     # staff sign-in; 1234 if left out
UPI_ID=                     # your real UPI ID for the receipt QR; empty = "pay at counter"
UPI_NAME=CampusBite Canteen
```

Install dependencies, create the database and start:
```bash
cd backend
npm install
npm run setup      # first time only: creates canteen_db with schema + sample data
npm run dev        # auto-restarts on changes (or: npm start)
```

`npm run setup` stops without changing anything if the database already has tables.

**Upgrading an existing database** (keeps all data; safe to run twice):
```bash
npm run sql -- ../db/add_token_and_ready.sql            # only if Orders has no token_number yet
npm run sql -- ../db/upgrade_tokens_and_guards.sql
```

The API runs at **http://localhost:5000**.

Test with:
```bash
curl http://localhost:5000/api/health
# → {"status":"ok","db":"up","timestamp":"..."}   (503 with db:"down" if .env is wrong)
```

---

### Step 3 — Run the Frontend

```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173** in your browser.

> **One server instead of two:** run `npm run build` in `frontend/`, then `npm start` in `backend/`, and open http://localhost:5000. Phones on the same Wi-Fi can use `http://<your-PC-IP>:5000`. Set your own `VENDOR_PIN` first.

> The Vite dev server proxies all `/api/*` requests to `localhost:5000`, so no CORS issues during development.

---

## Database Schema (3NF)

### Entity-Relationship Summary

```
Category ──< Menu_Item >── Order_Item >── Orders >── Payment
                                              │
                                           Customer
```

### Tables

| Table | Primary Key | Notable Constraints |
|-------|-------------|---------------------|
| `Category` | `category_id` | `category_name` UNIQUE NOT NULL |
| `Menu_Item` | `item_id` | `price > 0`, `stock_qty >= 0`, FK → Category |
| `Customer` | `customer_id` | `role` ENUM, `phone` UNIQUE |
| `Orders` | `order_id` | `status` ENUM DEFAULT 'Pending', FK → Customer |
| `Order_Item` | `order_item_id` | `quantity > 0`, FK → Orders CASCADE, FK → Menu_Item RESTRICT |
| `Payment` | `payment_id` | `order_id` UNIQUE (one payment per order), FK → Orders |
| `Daily_Token` | `token_date` | Counter written only by a trigger; one row per day |

---

## Normalization — Functional Dependencies

### 1NF (First Normal Form)
All attributes are atomic. No repeating groups. Each table has a single-column primary key. `ENUM` columns enforce a fixed domain at the database level.

### 2NF (Second Normal Form)
No partial dependencies exist — every table uses a single-column surrogate primary key (`AUTO_INCREMENT`), so there is no composite key from which a non-key attribute could partially depend.

| Table | Non-key attributes depend on… |
|-------|-------------------------------|
| `Category` | `category_name` → `category_id` ✓ |
| `Menu_Item` | `item_name`, `price`, `stock_qty`, `is_available` → `item_id` ✓ |
| `Customer` | `full_name`, `role`, `phone` → `customer_id` ✓ |
| `Orders` | `order_date`, `total_amount`, `status` → `order_id` ✓ |
| `Order_Item` | `quantity`, `unit_price`, `subtotal` → `order_item_id` ✓ |
| `Payment` | `payment_method`, `amount_paid`, `payment_status` → `payment_id` ✓ |

### 3NF (Third Normal Form)
No transitive dependencies exist. Each non-key attribute depends **only** on the primary key, not on another non-key attribute.

Key design decisions that enforce 3NF:

1. **Category extracted** from `Menu_Item` → `category_name` is stored in `Category`, referenced by FK. If it were stored directly in `Menu_Item`, renaming a category would require updating every row (transitive: `item_id → category_id → category_name`).

2. **`unit_price` stored in `Order_Item`** (not derived from `Menu_Item.price` at read time) → an order's historical price is preserved even if the menu price changes later. `subtotal` is a derived column computed by the BEFORE INSERT trigger and stored — acceptable redundancy for query performance, with the trigger guaranteeing consistency.

3. **`total_amount` in `Orders`** is maintained by AFTER INSERT / AFTER DELETE triggers on `Order_Item`. This avoids a full scan of `Order_Item` on every order read.

4. **`Customer` separated** from `Orders` → `full_name`, `role`, `phone` depend only on `customer_id`, not on any order attribute.

---

## Triggers (Business Logic in DB)

### `before_order_insert`
Fires **BEFORE** every `INSERT INTO Orders`.
- Gives the order the day's next pickup token, starting at 101.
- `Daily_Token` keeps one counter row per day. `INSERT … ON DUPLICATE KEY UPDATE` locks that row, so simultaneous orders can't share a token (a plain `MAX(token) + 1` could).

### `before_order_status_change`
Fires **BEFORE** every `UPDATE` on `Orders`.
- Completed and Cancelled are final.
- An order can only become Completed once a Paid row exists in `Payment`.

### `before_order_item_insert`
Fires **BEFORE** every `INSERT INTO Order_Item`.
- Reads `price`, `stock_qty` and `is_available` from `Menu_Item` with `FOR UPDATE`, so two orders can't both take the last item.
- Refuses unknown and sold-out items.
- If `stock_qty < NEW.quantity` → raises `SIGNAL SQLSTATE '45000'` with message **"Insufficient stock for this item"**. This error bubbles through the Node.js connector and is returned verbatim to the React frontend as a toast notification.
- Sets `NEW.unit_price` and `NEW.subtotal` automatically — the application never needs to send these.

### `after_order_item_insert`
Fires **AFTER** every `INSERT INTO Order_Item`.
- Deducts `NEW.quantity` from `Menu_Item.stock_qty`.
- Adds `NEW.subtotal` to `Orders.total_amount`.

### `after_order_item_delete`
Fires **AFTER** every `DELETE FROM Order_Item`.
- Restores `OLD.quantity` to `Menu_Item.stock_qty`.
- Subtracts `OLD.subtotal` from `Orders.total_amount`.

### `after_order_cancel`
Fires **AFTER** every `UPDATE` on `Orders`.
- Acts only when `status` changes **to** `'Cancelled'` (`OLD.status <> 'Cancelled'`), so stock is never restored twice.
- Returns every item of the order to `Menu_Item.stock_qty` (one `UPDATE … JOIN` over the order's `Order_Item` rows).
- `total_amount` is kept, so the cancelled order's history stays readable.

> Already have data loaded? Add this trigger without re-running `schema.sql`:
> `SOURCE C:/Desktop/dbmsmini/db/add_cancel_trigger.sql;`

---

## View: `Daily_Sales_Summary`

```sql
SELECT DATE(order_date) AS sale_date,
       COUNT(DISTINCT order_id)  AS total_orders,
       SUM(quantity)             AS total_items_sold,
       SUM(subtotal)             AS total_revenue
FROM Orders
JOIN Order_Item USING (order_id)
JOIN Payment    USING (order_id)
WHERE status = 'Completed' AND payment_status = 'Paid'
GROUP BY DATE(order_date)
ORDER BY sale_date DESC;
```

Queried live from the **Daily Revenue** card in the Reports Dashboard (Q9).

---

## API Endpoints

Students need no sign-in for the menu, categories, config, token board, `POST /api/orders`, and customer lookup/register. **Every other route needs a staff token**, so a new route is protected by default (see `backend/auth.js`). Five wrong PINs lock sign-in for a minute.

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/health` | Health check |
| POST | `/api/auth/vendor` | Staff sign-in with PIN → token |
| POST | `/api/auth/logout` | Staff sign-out |
| GET | `/api/config` | UPI payee for receipts |
| GET | `/api/categories` | All categories |
| GET | `/api/menu` | All menu items (with category) |
| GET | `/api/menu/search?q=` | Search menu items |
| POST | `/api/menu` | Add menu item |
| PUT | `/api/menu/:id` | Update menu item |
| PATCH | `/api/menu/:id/availability` | Mark sold out / back on |
| DELETE | `/api/menu/:id` | Delete menu item |
| POST | `/api/customers/lookup` | Student finds their name by phone |
| POST | `/api/customers/register` | Student signs up |
| GET | `/api/customers` | All customers |
| GET | `/api/customers/search?q=` | Search customers |
| GET | `/api/customers/:id` | Customer + order history |
| POST | `/api/customers` | Add customer |
| PUT | `/api/customers/:id` | Update customer |
| GET | `/api/orders` | All orders (with payment status) |
| GET | `/api/orders/live` | Open orders (students see only today's tokens and first names) |
| GET | `/api/orders/:id` | Order + items + payment |
| POST | `/api/orders` | Place order (triggers fire here) |
| PATCH | `/api/orders/:id/status` | Update order status (Completed/Cancelled are final → 409) |
| DELETE | `/api/orders/:id/items/:itemId` | Remove item from an open order (restore-stock trigger) |
| GET | `/api/payments` | All payments |
| POST | `/api/payments` | Pay an order in one transaction: amount must equal the total, order becomes Completed; cancelled orders → 409 |
| GET | `/api/reports/popular-items` | Q4 |
| GET | `/api/reports/daily-revenue` | Q9 (view) |
| GET | `/api/reports/high-value-orders` | Q7 |
| GET | `/api/reports/unsold-items` | Q8 |
| GET | `/api/reports/category-breakdown` | Q5 |
| GET | `/api/reports/high-spenders` | Q6 |
| GET | `/api/reports/payment-breakdown` | Q10 |
| GET | `/api/reports/status-overview` | Q14 |
| GET | `/api/reports/low-stock` | Q13 |
| GET | `/api/reports/category-price-stats` | Q15 |
| GET | `/api/reports/revenue-trend` | Q16 (window functions) |
| GET | `/api/reports/peak-hours` | Q17 (window function) |

---

## Frontend Tabs

| Tab | Key Feature |
|-----|-------------|
| **Student side** | Sign in by phone, order, receipt with optional UPI QR, live token board |
| **Kitchen Board** | Incoming → Preparing → Ready → paid, refreshes every 5 seconds |
| **Menu Management** | CRUD with live search; stock shown in red when < 10 |
| **Place Order (POS)** | Category filter, cart, quantity control; DB trigger errors shown as toast |
| **Orders & Billing** | Expandable rows; status pipeline; remove item → trigger restores stock; inline payment form |
| **Customers** | Add/edit/search; role badges (Student / Faculty / Staff); order history panel |
| **Reports Dashboard** | 12 report cards with CSV download; each shows the live result table **and** the exact SQL query executed |

---

## Error Handling

| Source | HTTP status | Message shown in the UI |
|--------|-------------|-------------------------|
| Request validation (bad body, unknown status/method) | 400 | Plain-language reason |
| Trigger `SIGNAL SQLSTATE '45000'` | 409 | The trigger's own text, e.g. "Insufficient stock for this item" |
| Duplicate key / FK RESTRICT (e.g. delete an ordered menu item) | 409 | Explains the conflict |
| Not signed in / wrong PIN | 401 | "Staff sign-in required" |
| Unknown row / route | 404 | "Order not found", "Unknown API route" … |
| Anything unexpected | 500 | "Internal server error" (details only in the server log) |

---

## Tests

```bash
cd backend
npm test
```
The tests build a separate `canteen_test` database and delete it afterwards; `canteen_db` is never touched. They cover access control, ordering, simultaneous orders, stock, payment, cancelling and all reports.

---

## Running Both Servers

Open two terminals:

```bash
# Terminal 1 — Backend
cd c:\Desktop\dbmsmini\backend
npm run dev

# Terminal 2 — Frontend
cd c:\Desktop\dbmsmini\frontend
npm run dev
```

Then open: **http://localhost:5173**

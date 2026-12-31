# Project context: College Canteen Ordering & Billing System

You are continuing development of an existing, working full-stack app. Read this fully, then inspect the repo before changing anything.

## What it is
A DBMS mini-project (course BCS403): a college canteen POS. Staff pick a customer, build a cart, place an order, track its status, record payment and view SQL reports. **Core idea: business logic lives in MariaDB** (constraints, triggers, a view). The Node layer only validates input and runs parameterised SQL; the React UI shows DB errors and the exact SQL behind each report (it is used in a viva).

## Stack
- **Database:** MariaDB 10.4 (XAMPP) (local, via XAMPP at `C:\xampp\mysql`), database `canteen_db`, port 3306
- **Backend:** Node.js 18+, Express 4, `mysql2` driver (works with MariaDB), `dotenv`. Raw SQL, **no ORM**. Port 5000
- **Frontend:** React 18 + Vite 5 + Tailwind CSS 3, plain `fetch`. Port 5173, Vite proxies `/api` to `localhost:5000`
- Windows 11; shell is PowerShell/Git Bash

## Repo layout
```
db/schema.sql                 tables, constraints, 4 triggers, 1 view (DROPS and recreates everything)
db/seed.sql                   sample data (25 menu items, 15 customers, 15 orders)
db/queries.sql                15 annotated viva queries
db/add_cancel_trigger.sql     adds trigger 4 to an existing DB without wiping data
backend/server.js             Express entry, route mounting, central error handler, /api/health (pings DB)
backend/db.js                 mysql2 pool (reads backend/.env; copy from .env.example)
backend/util.js               ah() async wrapper, httpError/bad, posInt, fromDbError (DB error -> HTTP status)
backend/routes/               categories, menu, customers, orders, payments, reports
frontend/src/App.jsx          5-tab shell: Menu, Place Order, Orders, Customers, Reports
frontend/src/api.js           single fetch wrapper; throws Error(server message)
frontend/src/hooks.jsx        useToast, useDebounced
frontend/src/ui.js            STATUS/ROLE/PAY colour maps, inr(), fmtDate()
frontend/src/components/      MenuManagement, PlaceOrder, OrderTracking, CustomerManagement, ReportsDashboard, Toast
README.md                     setup, schema, normalization, API table
```

## Database model (3NF)
Category(category_id PK, category_name UQ) 1—N Menu_Item(item_id PK, item_name, category_id FK, price CHECK>0, stock_qty CHECK>=0, is_available)
Customer(customer_id PK, full_name, role ENUM Student|Faculty|Staff, phone UQ) 1—N Orders(order_id PK, customer_id FK, order_date, total_amount, status ENUM Pending|Preparing|Completed|Cancelled)
Orders 1—N Order_Item(order_item_id PK, order_id FK CASCADE, item_id FK RESTRICT, quantity CHECK>0, unit_price, subtotal)
Orders 1—1 Payment(payment_id PK, order_id FK UQ, payment_method ENUM Cash|UPI|Card, amount_paid, payment_status ENUM Paid|Pending, paid_at)

**Triggers (do not bypass or duplicate this logic in Node):**
1. `before_order_item_insert`: SIGNAL 45000 "Insufficient stock for this item" if stock is short; fills `unit_price` and `subtotal`
2. `after_order_item_insert`: deducts stock, adds subtotal to `Orders.total_amount`
3. `after_order_item_delete`: restores stock, subtracts subtotal
4. `after_order_cancel` (AFTER UPDATE on Orders): on transition to Cancelled, returns all items to stock (fires once)

**View:** `Daily_Sales_Summary` (Completed + Paid orders, by date).

## API (all under /api, JSON)
`GET /health` · `GET /categories` · menu: `GET /menu`, `/menu/search?q=`, `/menu/:id`, `POST`, `PUT /:id`, `DELETE /:id` · customers: `GET`, `/search?q=`, `/:id` (with orders), `POST`, `PUT /:id` · orders: `GET`, `GET /:id`, `POST` (transaction: order + items), `PATCH /:id/status` (Completed/Cancelled are final -> 409), `DELETE /:id/items/:itemId` (open orders only) · payments: `GET`, `POST` (one locked transaction; amount must equal order total; cancelled orders -> 409; sets order Completed) · reports: `GET /reports/:id` for popular-items, daily-revenue, high-value-orders, unsold-items, category-breakdown, high-spenders, payment-breakdown, status-overview, low-stock, category-price-stats. Each returns `{ sql, results }`.

Error mapping (util.js + server.js): validation 400, trigger SIGNAL / duplicate / FK-restrict 409, missing row or route 404, unexpected 500 (generic message, details only in server log). The frontend shows the server message in a toast.

## Run it
1. Start MariaDB (XAMPP Control Panel, or `Start-Process "C:\xampp\mysql\bin\mysqld.exe" -ArgumentList '--defaults-file=C:\xampp\mysql\bin\my.ini','--standalone','--console' -WindowStyle Hidden`)
2. `backend/.env` from `.env.example` (DB settings, PORT, VENDOR_PIN, UPI_ID, UPI_NAME)
3. First time only: `cd backend && npm install && npm run setup` (refuses to touch a database that has tables)
4. `cd backend && npm install && npm run dev`; `cd frontend && npm install && npm run dev`
5. Open http://localhost:5173 (if a port is busy Vite picks the next one)

## Conventions: please keep
- Business rules stay in SQL (constraints/triggers/views). Node validates input and maps errors; it does not recompute stock or totals.
- Always parameterised queries (`?`), never string-built SQL with user input.
- Multi-statement writes use a transaction (see orders.js, payments.js).
- New routes: wrap handlers in `ah()`, throw `bad()`/`httpError()` for client errors.
- New reports: add the SQL to `backend/routes/reports.js` and an entry in `ReportsDashboard.jsx`; keep the "show the SQL" feature.
- Frontend: use `api()`, `useToast()`, `ui.js` formatters; Tailwind utility classes plus the shared `.btn .card .input .badge .table-th/.table-td` classes in `index.css`. Brand colour is orange.
- Schema changes go in `schema.sql` **and** a small migration file (like `add_cancel_trigger.sql`) so existing data is not wiped. Update README and the viva queries when the schema changes.

## Added since the first version (read this; it overrides older lines above)
- **Two sides:** `StudentPortal.jsx` (public: phone sign-in, ordering, receipt, token board) and the staff side behind a PIN (`KitchenDisplay.jsx` plus the original tabs).
- **Access control:** `backend/auth.js` is deny-by-default. Only its `PUBLIC` list works without a staff token. Never add customer data or writes to that list casually.
- **Order status:** Pending, Preparing, Ready, Completed, Cancelled. `Orders.token_number` is a daily pickup token starting at 101.
- **Extra table** `Daily_Token(token_date PK, last_token)`: written only by a trigger.
- **Extra triggers:** `before_order_insert` (token), `before_order_status_change` (closed orders are final; Completed needs a Paid payment). `before_order_item_insert` also refuses sold-out items.
- **Gotcha:** a statement that reads or joins `Orders` while changing `Order_Item` fails with error 1442, because the triggers update `Orders`. Check the order in a separate SELECT first (see `DELETE /:id/items/:itemId`).
- **`api()` JSON-encodes `body` itself:** pass a plain object, never `JSON.stringify`. `useToast()` returns an **array**: `const [toast, notify] = useToast()`.
- **Scripts (backend):** `npm test` (scratch database), `npm run setup`, `npm run sql -- file.sql`.
- **Reports:** 12, including `revenue-trend` and `peak-hours`; CSV download.

## Known gaps / safe next steps
- One shared staff PIN, no separate staff accounts. Students are identified by phone number only, with no OTP.
- UPI payments are confirmed by staff by hand; there is no payment gateway.
- No category management screen and no pagination.
- Report thresholds are hard-coded (low stock < 30, high spenders > 200).
- Vite 5 has a dev-server advisory; the fix is a major upgrade.

## How to work
Run `npm test` in `backend/` before and after every change. Plan first, then make small, reviewable changes. After backend changes, hit the affected endpoints; after DB changes, test inside a transaction you roll back so the sample data stays intact. Don't commit secrets (`backend/.env`).

# BUYFLOW Backend

A beginner-friendly Express API for the BUYFLOW customer purchase journey project.

## Requirements

- Node.js and npm
- PostgreSQL (needed for the database connection check)

## Setup

From PowerShell:

```powershell
cd "C:\Users\rajpu\Study Material\College Project\backend"
npm install
Copy-Item .env.example .env
```

Edit `.env` with your PostgreSQL host, database name, user, and password. The
backend uses `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD`.
Set `JWT_SECRET` to a private random value of at least 32 characters and
`FRONTEND_ORIGIN` to the URL serving the React app. Never commit `.env`.

The frontend reads `VITE_API_URL` (defaults to `http://localhost:5000/api`).
Copy `frontend/.env.example` to `frontend/.env` if the API is hosted elsewhere.

## Run the server

Development mode (restarts when files change):

```powershell
npm run dev
```

Production-style mode:

```powershell
npm start
```

The API listens on port `5000` by default. Set `PORT` in `.env` to override it.
If PostgreSQL is unavailable or its settings are missing, the server prints a
clear connection warning and still starts so the health endpoint can be used.

## Initialize PostgreSQL

Set `DB_HOST`, `DB_PORT`, `DB_NAME=buyflow_db`, `DB_USER`, and `DB_PASSWORD`
in `backend/.env`. The password belongs only in this ignored local file; never
put it in SQL files or source code.

The initialization script connects to PostgreSQL's `postgres` maintenance
database, creates `buyflow_db` if needed, then applies `database/schema.sql`
and `database/seed.sql`. It also migrates legacy `users.password` values to
bcrypt hashes and removes the old password column:

```powershell
npm run db:init
```

The script is safe to rerun: existing tables and indexes are kept, and seeded
products with matching names are not inserted a second time.

To run the SQL files manually with `psql`:

These commands assume `DB_HOST`, `DB_PORT`, and `DB_USER` have been set in the
current PowerShell session; `psql` does not load values from `.env` itself.
It will prompt for the PostgreSQL password unless configured through
PostgreSQL's supported password mechanisms.

```powershell
psql -h $env:DB_HOST -p $env:DB_PORT -U $env:DB_USER -d postgres -c "CREATE DATABASE buyflow_db;"
psql -h $env:DB_HOST -p $env:DB_PORT -U $env:DB_USER -d buyflow_db -f database/schema.sql
psql -h $env:DB_HOST -p $env:DB_PORT -U $env:DB_USER -d buyflow_db -f database/seed.sql
```

Verify the tables and the seeded products:

```powershell
psql -h $env:DB_HOST -p $env:DB_PORT -U $env:DB_USER -d buyflow_db -c "\dt"
psql -h $env:DB_HOST -p $env:DB_PORT -U $env:DB_USER -d buyflow_db -c "SELECT id, name, category, price, rating, review_count FROM products ORDER BY id;"
psql -h $env:DB_HOST -p $env:DB_PORT -U $env:DB_USER -d buyflow_db -c "SELECT COUNT(*) AS product_count FROM products;"
```

## Endpoints

### `GET /api/health`

Returns:

```json
{
  "success": true,
  "message": "BUYFLOW backend is running"
}
```

### `GET /api/products`

Returns an empty product list until products are connected to the database:

```json
{
  "success": true,
  "message": "Products API is ready",
  "data": []
}
```

### Authentication

- `POST /api/auth/register` accepts `name`, `email`, and `password`, creates a
  bcrypt-hashed account, and signs the user in.
- `POST /api/auth/login` accepts `email`, `password`, and optional
  `rememberMe`. A successful response sets an HttpOnly session cookie.
- `GET /api/auth/me` returns the signed-in user's `id`, `name`, `email`, and
  `created_at`.
- `POST /api/auth/logout` clears the session cookie.

The session is sent automatically by browsers; JavaScript cannot read the
HttpOnly cookie. Authenticated API requests require it.

Register and log in from the React pages, or send JSON to the endpoints above.
Registration requires a name, valid email, and a password of at least eight
characters containing a letter and a number.

### `GET /api/events/test`

Confirms the customer events router is mounted:

```json
{
  "success": true,
  "message": "Events route is working"
}
```

### `POST /api/events`

Records an authenticated customer's journey event in PostgreSQL. Supported
event types are `PRODUCT_VIEWED`, `ADD_TO_CART`, `CHECKOUT_STARTED`, and
`PURCHASE_COMPLETED`. The user ID is derived from the session cookie.

```json
{
  "product_id": 1,
  "event_type": "PRODUCT_VIEWED",
  "idempotency_key": "bbe1b862-9f35-4eb6-8a26-2574ef71a12f",
  "metadata": {
    "category": "Accessories",
    "price": 1499
  }
}
```

The frontend creates a UUID per customer activity and reuses it when retrying
the same event request. The backend scopes this key to the authenticated user
and event type, so retries do not duplicate events while later activity remains
distinct. Order submissions use the same pattern and return the existing order
and purchase event when retried. Initialize existing databases with
`npm run db:init` to add the idempotency columns and unique indexes.

`GET /api/events` returns only the authenticated user's events.

### Persistent cart

- `GET /api/cart` restores the signed-in user's saved products and quantities.
- `PUT /api/cart` replaces that user's cart. Its body contains only
  `items: [{ "product_id": 1, "quantity": 2 }]`; prices are loaded from
  PostgreSQL.
- `DELETE /api/cart` clears only that user's cart.

The React cart context loads the saved cart after session restoration and
persists cart changes through these endpoints.

Success response (HTTP 201):

```json
{
  "success": true,
  "message": "Event recorded successfully"
}
```

### `POST /api/orders`

Creates an order and its line items in one PostgreSQL transaction. Ownership
and prices are derived server-side; client-supplied user IDs, prices, and totals
are not used. A successful request returns HTTP 201:

```json
{
  "idempotency_key": "bbe1b862-9f35-4eb6-8a26-2574ef71a12f",
  "items": [
    {
      "product_id": 1,
      "quantity": 2
    }
  ]
}
```

Success response:

```json
{
  "success": true,
  "message": "Order created successfully",
  "data": {
    "order_id": 1,
    "subtotal": 2000,
    "delivery": 0,
    "total_amount": 2000,
    "purchase_event": {
      "event_type": "PURCHASE_COMPLETED"
    }
  }
}
```

Submitting the same authenticated request again with the same
`idempotency_key` returns the existing order and purchase event instead of
inserting another one.

`GET /api/orders` returns only the authenticated user's purchase history.

To submit a request in PowerShell while the server is running:

```powershell
$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$login = @{
  email = "registered-user@example.com"
  password = "replace-with-the-account-password"
  rememberMe = $true
} | ConvertTo-Json

Invoke-RestMethod `
  -Uri http://localhost:5000/api/auth/login `
  -Method Post `
  -ContentType "application/json" `
  -Body $login `
  -WebSession $session

$body = @{
  items = @(
    @{
      product_id = 1
      quantity = 2
    }
  )
} | ConvertTo-Json -Depth 5

Invoke-RestMethod `
  -Uri http://localhost:5000/api/orders `
  -Method Post `
  -ContentType "application/json" `
  -Body $body `
  -WebSession $session
```

This request creates a real order; submit it only when you intend to store that
order in the database.

### `GET /api/analytics/test`

Confirms the analytics router is mounted:

```json
{
  "success": true,
  "message": "Analytics route is working"
}
```

### Analytics reports

- `GET /api/analytics/overview` returns event totals, completed-order revenue,
  conversion rate, and cart/checkout drop-off rates.
- `GET /api/analytics/top-products` ranks purchased products by quantity.
- `GET /api/analytics/top-categories` ranks categories by item revenue.
- `GET /api/analytics/most-viewed` ranks products by `PRODUCT_VIEWED` events.

Test the read-only endpoints in PowerShell while the server is running:

```powershell
Invoke-RestMethod http://localhost:5000/api/health
Invoke-RestMethod http://localhost:5000/api/products
Invoke-RestMethod http://localhost:5000/api/analytics/overview
```

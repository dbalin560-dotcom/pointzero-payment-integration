# PointZero Payment Integration

A Node.js and Express application demonstrating an integration with the PointZero Sandbox API.

The application provides a simple merchant-facing interface for creating and monitoring payments and Payment Links. It supports UPI (India) and BLIK (Poland), persists payment data locally, and processes PointZero webhooks to synchronize payment statuses.

## Features

- Create payments through the PointZero API.
- Support for UPI and BLIK payment methods.
- Submit additional payment data for payment actions.
- Create, retrieve, and cancel Payment Links.
- Display locally stored payments and Payment Links.
- Receive and verify PointZero webhook signatures using HMAC-SHA256.
- Deduplicate webhook events using their event IDs.
- Process pending webhook events asynchronously.
- Retrieve canonical payment and Payment Link states from PointZero.
- Persist payment data and webhook events in SQLite.

## Tech Stack

- Node.js
- Express 5
- SQLite (`better-sqlite3`)
- JavaScript (CommonJS)
- HTML, CSS, and vanilla JavaScript

## Project Structure

```text
p0test/
├── public/
│   ├── index.html
│   ├── style.css
│   └── app.js
├── src/
│   ├── database/
│   │   ├── database.js
│   │   ├── payments.js
│   │   └── paymentLinks.js
│   ├── services/
│   │   └── pointzero.js
│   ├── webhooks/
│   │   ├── processEvents.js
│   │   └── verifySignature.js
│   └── server.js
├── data/                 # Created automatically
├── .env.example
├── .gitignore
├── package.json
└── package-lock.json
```

## Requirements

- Node.js 18 or later
- npm
- PointZero Sandbox API credentials

## Setup

1. Clone the repository:

```bash
git clone <repository-url>
cd p0test
```

2. Install dependencies:

```bash
npm install
```

3. Create your environment configuration:

```bash
cp .env.example .env
```

4. Fill in your PointZero Sandbox credentials in `.env`.

5. Start the application:

```bash
npm start
```

For development with automatic restarts:

```bash
npm run dev
```

The application runs at:

`http://localhost:3000`

The SQLite database is created automatically in the `data/` directory.

## Environment Variables

| Variable | Description |
|---|---|
| `PORT` | Local application port (default: `3000`) |
| `POINTZERO_BASE_URL` | PointZero API base URL |
| `POINTZERO_CLIENT_ID` | Sandbox client ID |
| `POINTZERO_CLIENT_SECRET` | Sandbox client secret |
| `POINTZERO_API_VERSION` | PointZero API version |
| `POINTZERO_WEBHOOK_SECRET` | Webhook signing secret |

Example Sandbox configuration:

```env
PORT=3000
POINTZERO_BASE_URL=https://api-sandbox.pointzero.io
POINTZERO_CLIENT_ID=your_client_id
POINTZERO_CLIENT_SECRET=your_client_secret
POINTZERO_API_VERSION=2026-09-08
POINTZERO_WEBHOOK_SECRET=your_webhook_signing_secret
```

Never commit `.env` or expose API credentials and webhook signing secrets.

## Supported Payment Methods

The integration was developed and tested with the following payment methods:

| Payment Method | Country | Currency | Flow |
|---|---|---|---|
| UPI (`upi_in`) | India | INR | Redirect |
| UPI (`upi_v2_in`) | India | INR | Direct |
| BLIK (`blik_pl`) | Poland | PLN | Direct |

Payment method availability and transaction limits are determined by the PointZero Sandbox configuration.

## Application API

All endpoints below are served by the local Express application.

### General

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Application health check |
| GET | `/api/pointzero/currencies` | Retrieve available currencies |

### Payments

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/payments` | Create a payment |
| GET | `/api/payments` | Retrieve locally stored payments |
| GET | `/api/payments/:paymentId` | Retrieve the latest payment state from PointZero |
| GET | `/api/payments/:paymentId/local` | Retrieve a payment from the local database |
| POST | `/api/payments/:paymentId/actions/:actionId/submit` | Submit additional payment action data |

Payment creation and action submission require an `Idempotency-Key` header.

Example:

```http
POST /api/payments
Idempotency-Key: unique-payment-request-001
Content-Type: application/json
```

```json
{
  "payment_method": "blik_pl",
  "amount": 1000,
  "currency": "PLN",
  "payer_country": "PL",
  "payment_method_data": {
    "email": "buyer@example.com"
  }
}
```

Amounts are expressed in minor currency units.

### Payment Links

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/payment-links` | Create a Payment Link |
| GET | `/api/payment-links` | Retrieve locally stored Payment Links |
| GET | `/api/payment-links/:linkId` | Retrieve the latest Payment Link state |
| POST | `/api/payment-links/:linkId/cancel` | Cancel a Payment Link |

Payment Link creation requires an `Idempotency-Key` header.

The creation response contains the buyer-facing `checkout_url`. The application stores it locally but excludes it from general-purpose list and retrieval responses.

### Webhooks

PointZero sends webhook events to:

```text
POST /api/webhooks/pointzero
```

The webhook handler:

1. Receives the original request body as raw bytes.
2. Validates the HMAC-SHA256 signature.
3. Parses the event only after successful signature verification.
4. Stores the event in SQLite.
5. Uses the event ID as a primary key to prevent duplicate event insertion.
6. Returns an HTTP acknowledgement.

A background worker checks for pending events every five seconds and also runs once at application startup.

For each event, the worker retrieves the current payment or Payment Link state from PointZero rather than blindly applying the status contained in the webhook payload. This helps avoid incorrect state transitions when webhook events arrive out of order.

## Data Persistence

SQLite is used to persist:

- Payments and their current statuses.
- Payment Links and their locally stored checkout information.
- Webhook events, including their processing status.

The database is created automatically at:

```text
data/pointzero.db
```

The database and its files are excluded from Git.

## Testing

The application was exercised against the PointZero Sandbox, including payment creation, payment status retrieval, Payment Link creation, and webhook delivery.

Webhook signature validation and duplicate event handling were also tested.

Additional testing can be performed through the PointZero Sandbox dashboard and the application's local interface.

## Notes

This project is a Sandbox integration demonstration. It is not intended for production use without additional security, monitoring, error-handling, and business-level order fulfilment logic.

API credentials and webhook secrets must remain server-side and must never be exposed in frontend code or committed to the repository.

# Lead Registration Form with Razorpay Payment Gateway Integration

Complete, production-ready lead registration and payment checkout system with a **React + TypeScript + Tailwind CSS** frontend and a strictly separated **Node.js (JavaScript) + Express + MongoDB (Mongoose) + Razorpay SDK** backend.

## Architecture Overview

```text
.
├── src/                               # React + TypeScript + Tailwind CSS Frontend
│   ├── components/
│   │   ├── FormInput.tsx              # Accessible labeled text/email/tel/textarea inputs
│   │   ├── InterestDropdown.tsx       # "Interested In" selector
│   │   ├── PaymentButton.tsx          # Primary submit/retry CTA with double-submit lock
│   │   ├── RegistrationForm.tsx       # Validated 6-field lead registration form
│   │   └── PaymentStatus.tsx          # Loading, Checkout, Success, Cancelled, Failed states
│   ├── constants/
│   │   └── interests.ts               # Editable "Interested In" options & ₹499 display config
│   ├── pages/
│   │   └── RegistrationPage.tsx       # Complete registration page & Razorpay state orchestration
│   ├── services/
│   │   ├── registrationService.ts     # Backend API calls (create-order, retry, record-failure)
│   │   └── paymentService.ts          # Official Razorpay checkout.js loader & /verify call
│   ├── types/
│   │   └── registration.ts            # TypeScript interfaces & window.Razorpay typings
│   └── utils/
│       └── validation.ts              # Frontend sanitization, Indian mobile & email validation
│
├── backend/                           # Standalone Node.js (JavaScript) Express Backend
│   ├── config/
│   │   ├── env.js                     # Env validation & fixed ₹499 (49900 paise) constants
│   │   ├── db.js                      # Mongoose MongoDB connection manager
│   │   └── razorpay.js                # Official Razorpay Node.js SDK client
│   ├── controllers/
│   │   └── paymentController.js       # Order creation, HMAC verification, retry, webhook
│   ├── middleware/
│   │   ├── errorHandler.js            # Operational error handling without leaking secrets
│   │   ├── rateLimiter.js             # Express rate limiters for payment endpoints
│   │   └── validation.js              # Server-side input sanitization & validation
│   ├── models/
│   │   └── Registration.js            # Mongoose schema, payment history & indexes
│   ├── routes/
│   │   └── paymentRoutes.js           # /api/payment/* Express routes
│   ├── services/
│   │   └── paymentService.js          # Razorpay orders, timing-safe HMAC-SHA256 verification
│   ├── server.js                      # Express app bootstrap (Helmet, CORS, raw webhook body)
│   ├── .env.example                   # Backend environment template
│   └── package.json                   # Independent backend dependencies
│
├── .env.example                       # Frontend Vite environment template
├── index.html                         # Loads official https://checkout.razorpay.com/v1/checkout.js
└── package.json                       # Frontend Vite + React dependencies
```

---

## Security Highlights

- **Server-Enforced Amount**: The fixed fee of **₹499 INR (`49900` paise)** is defined and enforced exclusively on the backend (`backend/config/env.js`). Any amount sent by a client is ignored.
- **Timing-Safe HMAC-SHA256 Verification**: `POST /api/payment/verify` computes `HMAC_SHA256(razorpay_order_id + "|" + razorpay_payment_id, RAZORPAY_KEY_SECRET)` and compares with `crypto.timingSafeEqual`.
- **Order-to-Registration Binding & Access Tokens**: Each registration generates a random access token stored as a SHA-256 hash (`accessTokenHash`). Verification, retry, failure recording, and status lookup validate both the access token and the matching `razorpayOrderId`.
- **Atomic & Idempotent MongoDB Updates**: Uses `findOneAndUpdate` with `paymentStatus: { $ne: 'paid' }` and client idempotency keys (`X-Idempotency-Key`) to prevent duplicate registrations and double-confirmation races.
- **Webhook Reconciliation**: `POST /api/payment/webhook` parses the raw request buffer (`express.raw`) and verifies `x-razorpay-signature` against the separate `RAZORPAY_WEBHOOK_SECRET`.
- **Strict Secret Isolation**: `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, and `MONGODB_URI` exist only in `backend/.env` and are never exposed to the frontend.

---

## API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Backend health check and fixed registration fee metadata |
| `POST` | `/api/payment/create-order` | Validates registration fields, saves/reuses unpaid MongoDB record, creates fixed ₹499 (`49900` paise) Razorpay order |
| `POST` | `/api/payment/verify` | Verifies Razorpay HMAC-SHA256 signature on server and atomically sets `paymentStatus: "paid"` |
| `POST` | `/api/payment/retry-order` | Creates a fresh ₹499 Razorpay order attached to an existing unpaid/failed registration (no duplicates) |
| `POST` | `/api/payment/record-failure` | Records checkout failure or modal cancellation while preserving the registration record |
| `GET` | `/api/payment/registration/:registrationId` | Returns current verified registration status (requires `X-Registration-Token`) |
| `POST` | `/api/payment/webhook` | Reconciles `payment.captured`, `order.paid`, and `payment.failed` events using raw body + `RAZORPAY_WEBHOOK_SECRET` |

---

## Environment Setup

### 1. Backend (`backend/.env`)

Copy `backend/.env.example` to `backend/.env` and set your real values:

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/<database>?retryWrites=true&w=majority
RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxxxx
RAZORPAY_KEY_SECRET=your_matching_test_secret
RAZORPAY_WEBHOOK_SECRET=your_webhook_secret
FRONTEND_URL=http://localhost:3000,http://localhost:5173
```

> Make sure `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` come from the **same** Razorpay Test (or Live) account.

### 2. Frontend (`.env`)

Copy `.env.example` to `.env`:

```env
VITE_API_BASE_URL=http://localhost:5000/api
VITE_RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxxxx
```

> Never put `RAZORPAY_KEY_SECRET` in the frontend `.env` file.

---

## Installation & Running Locally

### Install Dependencies

```bash
# 1. Install frontend dependencies (from project root)
npm install

# 2. Install backend dependencies (in separate backend directory)
cd backend
npm install
```

### Start Backend and Frontend Separately

**Terminal 1 — Backend API (port 5000):**
```bash
cd backend
npm run dev
```

**Terminal 2 — Frontend Vite App (port 3000):**
```bash
npm run dev
```

---

## Testing with Razorpay Test Mode

1. Switch your Razorpay Dashboard to **Test Mode** and generate a Test Key ID + Test Key Secret pair under **Account & Settings → API Keys**.
2. Add the matching pair to `backend/.env` (`RAZORPAY_KEY_ID` & `RAZORPAY_KEY_SECRET`) and the public Key ID to `.env` (`VITE_RAZORPAY_KEY_ID`).
3. Ensure MongoDB is running and `MONGODB_URI` is set in `backend/.env`.
4. Start both the backend (`cd backend && npm run dev`) and frontend (`npm run dev`).
5. Fill out the registration form with valid details (including a 10-digit Indian mobile number starting with 6–9) and click **Submit & Pay ₹499**.
6. In the Razorpay Standard Checkout modal:
   - **Success flow**: Select **UPI** (`success@razorpay`) or a Razorpay test card and click **Success**. Confirm the backend verifies the signature and updates MongoDB `paymentStatus` to `"paid"`.
   - **Failure flow**: Select **UPI** (`failure@razorpay`) or click **Failure** in test mode. Confirm the failure UI appears, the registration remains in MongoDB, and clicking **Retry Payment — ₹499** creates a fresh order on the same registration.
   - **Cancellation flow**: Close the Razorpay modal (`×`). Confirm `"Payment was cancelled. You can try again."` appears and clicking **Retry Payment — ₹499** re-opens Razorpay Checkout without creating duplicate records.
7. **Webhook setup (Production / ngrok)**: In Razorpay Dashboard → **Webhooks**, add `https://<your-backend-domain>/api/payment/webhook`, subscribe to `payment.captured`, `order.paid`, and `payment.failed`, and store the generated webhook secret in `backend/.env` as `RAZORPAY_WEBHOOK_SECRET`.

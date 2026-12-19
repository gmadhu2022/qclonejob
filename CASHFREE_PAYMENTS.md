# Cashfree payments — recruiter plans

Recruiters buy plans (Starter, Growth, Unlimited) on **Plans & billing** (`/enterprise/billing`).
Payments go through **Cashfree Payments**. Admins see every payment under **Admin → Payments**.

Only recruiters can pay. Job seekers, institutes and visitors get "403 / 401" from every payment endpoint.

---

## 1. How it works

```
Recruiter                JobBay frontend             JobBay API (FastAPI)            Cashfree
    │ picks a plan ───────────▶│                              │                              │
    │                          │ POST /api/payments/orders ──▶│ POST /pg/orders (secret key)▶│
    │                          │◀── order_id + payment_session_id ◀───────────────────────────│
    │ chooses UPI/card/… ─────▶│ cashfree.pay(...)  ─────────────────────────────────────────▶│
    │◀──── bank page / UPI app / QR ─────────────────────────────────────────────────────────│
    │                          │                              │◀── webhook (signed) ─────────│
    │                          │                              │ verify signature, then       │
    │                          │                              │ GET /pg/orders/{id}/payments▶│
    │                          │                              │ PAID + amount OK ⇒ activate  │
    │                          │ GET /api/payments/orders/{id}▶ (re-checks with Cashfree)     │
    │◀── "Payment successful" ─│                              │                              │
```

The rules the code enforces:

- **A plan activates only after Cashfree's own API says the order is PAID, for the full amount, in INR.**
  The browser, the bank's return page and even the webhook body are only treated as "go and check".
- **The secret key stays on the server.** The browser only ever gets the per-order `payment_session_id`.
- **JobBay never sees card details.** The card number, expiry, CVV and UPI ID are typed into Cashfree's own secure fields, which are iframes. Nothing card-related is stored. No CVV, PIN or OTP is ever stored.
- **No double charges.**
  - Reopening checkout reuses the open order.
  - A new payment is blocked while a previous one is still `PENDING` at the bank.
  - A Cashfree order can be paid only once.
  - The plan is activated once, under a database row lock on Postgres.
  - Duplicate webhooks are ignored.
- **Rate limits.**
  - Creating orders: 10 per recruiter per 10 minutes.
  - Status checks: 60 per minute.
  - Webhooks: 300 per minute per IP.
  - Refunds: 20 per admin per 10 minutes.

### Payment methods on the checkout screen

| Tab | What the recruiter sees |
|---|---|
| **UPI** | **Scan QR**: a dynamic QR with a 5-minute timer and live status, which can be regenerated after it expires. **UPI ID**: a collect request to the recruiter's UPI app. **UPI apps**: on phones only, opens GPay, PhonePe, Paytm or another installed app directly. |
| **Cards** | Debit and credit cards (Visa, Mastercard, RuPay, Amex) using Cashfree's secure fields. The card network is shown, and 3-D Secure / OTP happens on the bank's page. |
| **Net banking** | Searchable list of banks with the popular ones first. Goes to the bank's login page and returns. |
| **Wallets** | PhonePe, Paytm, Amazon Pay, MobiKwik, Airtel, Freecharge, Jio, Ola, PayZapp. |
| **Pay later** | Simpl, LazyPay, Kotak, HDFC FlexiPay, ZestMoney, Ola Postpaid, for eligible users. |
| **More options** | Cashfree's hosted checkout with **every** method enabled on your account, including EMI. |

**Methods depend on your Cashfree account.** A method shows on the screen whether or not it's enabled. If it isn't enabled on your merchant account, Cashfree returns an error when the recruiter tries it, and they can pick another method. Ask Cashfree support to enable any method you want.

---

## 2. Create your Cashfree account and keys

### 2.1 Sign up and onboarding (Cashfree must approve this)

1. Go to **https://merchant.cashfree.com** and sign up with your business email and mobile number.
2. Choose **Payment Gateway**.
3. Complete onboarding (KYC). Typical documents:
   - PAN (business or proprietor)
   - bank account (cancelled cheque or statement)
   - GST certificate, if registered
   - business proof
   - your website URL: `https://www.jobbay.in`
4. **Your website must have these pages before activation**, or Cashfree will reject it:
   - **Contact Us** with a real email, phone and address. The current placeholder `+91-00000-00000` must be replaced first.
   - **Terms & Conditions**
   - **Privacy Policy**
   - **Refunds & Cancellations**
   - **Pricing in INR**. The plans page already shows this.
5. Wait for Cashfree to approve. **Production keys appear only after approval.** Sandbox (test) keys work right away.

### 2.2 Sandbox keys (test money only)

1. In the Merchant Dashboard, use the toggle at the **top right** to **Switch to Test**.
2. Go to **Developers → API Keys**.
3. Copy the **App ID** (client id) and the **Secret Key**.

### 2.3 Production keys (real money)

1. Toggle **Switch to Prod** at the top right.
2. Go to **Developers → API Keys** → generate keys. This needs two-factor authentication.
3. **Production keys are a different pair from sandbox keys.** Each pair only works in its own environment.

> Never paste either key into the frontend, the repository or a chat. They go only into Render's environment settings or your local `backend/.env`, which git ignores.

### 2.4 Whitelist your domain (production only)

1. Go to **Developers → Whitelisting → Add New → Website URL**.
2. Enter `https://www.jobbay.in`. It must be `https://` with no port. Click **Proceed → Confirm & Proceed**.
3. Approval is usually within 24 hours. Until then, live checkout on that domain is blocked.

**Refunds in production** may also require the API server's outgoing IP to be whitelisted (**Developers → Whitelisting**). If a refund fails with "IP not whitelisted", ask Cashfree support. Render's free plan has no fixed outgoing IP.

### 2.5 Add the webhook

1. Go to **Payment Gateway → Developers → Webhooks → Add Webhook URL**.
2. Enter the URL: `https://api.jobbay.in/api/payments/webhooks/cashfree`
3. Choose the **latest webhook version**.
4. Select the events **Payment Success**, **Payment Failed** and **Payment User Dropped**. If no events are selected, Cashfree sends nothing.
5. Click **Test & Add Webhook**.
6. Do this once in **Test** mode and once in **Prod** mode.

The server also sends this URL with every order (`PAYMENT_WEBHOOK_URL`), so events arrive even if the dashboard setting is missed.

---

## 3. Configuration (environment variables)

| Variable | Sandbox (testing) | Production (live) |
|---|---|---|
| `CASHFREE_ENV` | `sandbox` | `production` |
| `CASHFREE_APP_ID` | sandbox App ID | production App ID |
| `CASHFREE_SECRET_KEY` | sandbox Secret Key | production Secret Key |
| `CASHFREE_API_VERSION` | `2025-01-01` | `2025-01-01` |
| `PAYMENT_WEBHOOK_URL` | `https://api.jobbay.in/api/payments/webhooks/cashfree` | same |
| `PAYMENT_RETURN_BASE_URL` | `https://www.jobbay.in` | `https://www.jobbay.in` |
| `PAYMENT_PRICE_OVERRIDE_INR` | `1` | `1` = every paid plan costs **₹1**; `0` = charge the real plan prices |
| `PAYMENT_ORDER_EXPIRY_MINUTES` | `30` | `30` |

**On Render:**
1. Open **jobbay-api → Environment → Add Environment Variable**.
2. Add each variable from the table.
3. Click **Save, rebuild and deploy**.

`render.yaml` lists these variables too, but an existing service does not pick them up automatically, so add them in the dashboard.

**Locally:** put the same values in `backend/.env`. Leave `PAYMENT_WEBHOOK_URL` empty, because Cashfree can't reach `localhost`. The status page still works because it asks Cashfree directly every few seconds.

Without keys, checkout shows "Online payments are not configured yet" and nothing breaks.

**The frontend needs no configuration.** It reads sandbox or production mode from the API and loads Cashfree's official SDK from `https://sdk.cashfree.com/js/v3/cashfree.js`.

---

## 4. Test in sandbox (no real money)

Set the sandbox keys, open the site as a recruiter, go to **Plans & billing** and choose any paid plan. A yellow **"Cashfree sandbox"** ribbon confirms test mode. Each tab shows the test data to use.

| Test | How | Expected result |
|---|---|---|
| UPI ID: success | UPI → UPI ID → `testsuccess@gocash` | "Approve in your UPI app" screen → **Payment successful**, plan active |
| UPI ID: failure | `testfailure@gocash` | **Payment failed** with a reason and a **Try again** button |
| UPI: other outcomes | `testinsufficientfunds@gocash`, `testinvalidpin@gocash`, `testexpired@gocash`, `testuserdropped@gocash`, `testtimeoutbank@gocash` | Matching failed, cancelled or pending outcomes |
| UPI QR | UPI → Scan QR | QR appears with a 5:00 timer. Sandbox QRs can't be paid by a real app, so the timer runs out and **Generate new QR** appears |
| Debit card | `4706 1312 1121 2123`, 03/28, CVV `123`, OTP `111000` | Redirect to the test bank page → back to `/enterprise/billing` → **Payment successful** |
| Credit card | Visa `4576 2389 1277 1450` / Mastercard `5105 1051 0510 5100` / RuPay `6528 5912 3454 3575` (03/28, CVV 123, OTP 111000) | Success |
| Net banking | Net banking → **TEST Bank (sandbox)** → choose success or failure on the simulator | Matching result screen |
| Wallet | Wallets → any → any mobile number | Sandbox test wallet page → result |
| Pay later | Mobile `9999999999`, OTP `111000` | Result |
| Cancel | Start a card payment, then cancel on the bank page | **Payment cancelled**, plan unchanged |
| Duplicate protection | Open checkout, go back, open it again | The same order ID is reused (shown at the bottom of the summary) |
| Pending block | While a UPI collect is pending, start another payment | "A previous payment is still being confirmed…" |
| Webhook | Pay successfully, then check **Admin → Payments** | Order shows **Successful** with payment ID and bank reference |
| Webhook security | `curl -X POST https://api.jobbay.in/api/payments/webhooks/cashfree -d '{}'` | HTTP 401 (no valid signature) |
| Network failure | Turn Wi-Fi off on the status screen, then on again | It keeps checking and shows the final result |
| Reconciliation | **Admin → Payments → Sync** on any row | The row matches Cashfree's dashboard (**Transactions**) |
| Refund | **Admin → Payments → Refund** on a paid row | Refund PENDING → SUCCESS after **Sync**; plan cancelled if that box was ticked |

### Automated checks

- **`e2e/tests/01-api/api-payments.spec.js`** runs on every pipeline run. It checks:
  - role restrictions
  - forged-webhook rejection
  - free and unknown plans refused
  - privacy of other recruiters' orders
  - order creation without plan activation

  It never completes a payment, and the clean-up step removes its unpaid orders.
- **`e2e/tests/04-recruiter/recruiter.spec.js`** opens the real checkout screen.
- **`08-security`** confirms the old mock upgrade can no longer give away paid plans.

---

## 5. Go live checklist

1. ☐ Cashfree account **activated** (KYC approved).
2. ☐ Website has real Contact, Terms, Privacy and Refund pages.
3. ☐ Domain `https://www.jobbay.in` **whitelisted** (Developers → Whitelisting).
4. ☐ Production webhook added (section 2.5, in **Prod** mode).
5. ☐ On Render:
   - `CASHFREE_ENV=production`
   - production `CASHFREE_APP_ID` and `CASHFREE_SECRET_KEY`
   - `PAYMENT_WEBHOOK_URL` and `PAYMENT_RETURN_BASE_URL` set
   - Save, rebuild and deploy
6. ☐ The yellow sandbox ribbon is **gone** from checkout, and **Admin → Payments** shows **Live (production)**.
7. ☐ Make one real **₹1** payment each by UPI, card and net banking. Check:
   - the plan activated
   - the row in **Admin → Payments**
   - the transaction in Cashfree's **Transactions** page
8. ☐ Refund one of those ₹1 payments from **Admin → Payments** and confirm the money returns.
9. ☐ When ready to charge real prices: set `PAYMENT_PRICE_OVERRIDE_INR=0` and redeploy.

> Render's free API sleeps after 15 minutes. A webhook that arrives while it sleeps fails and Cashfree retries it, and the recruiter's status page also checks Cashfree directly, so payments still complete. A paid Render plan avoids the delay.

---

## 6. API reference

All responses are JSON. Amounts are in **rupees** in responses and stored in **paise** in the database.

### Recruiter (Bearer token, role `enterprise`)

- **`GET /api/payments/config`**
  - Returns `{enabled, mode: "sandbox"|"production", price_override, plans:[{...plan, pay_amount}]}`.
- **`POST /api/payments/orders`**
  - Body: `{plan: "growth", phone?: "9876543210"}`. `phone` is only needed if the company profile has no valid mobile number.
  - Returns `{order_id, plan, plan_name, amount, list_price, status, payment_session_id, expires_at, mode, customer_phone, ...}`.
  - Errors:

    | Code | Meaning |
    |---|---|
    | 400 | Free, unknown or lower plan |
    | 409 | A payment is still pending |
    | 422 | Needs a mobile number |
    | 429 | Rate limited |
    | 503 | Keys not configured |
    | 502 | Gateway error |

- **`GET /api/payments/orders/{order_id}`**
  - Returns the current status, re-checked with Cashfree at most every 3 seconds.
  - `status` is one of:

    | Status | Meaning |
    |---|---|
    | `ACTIVE` | Awaiting payment |
    | `PENDING` | The bank is still deciding |
    | `PAID` | Payment confirmed; the plan is active |
    | `FAILED` | Payment failed; the recruiter can retry |
    | `CANCELLED` | The recruiter cancelled the payment |
    | `EXPIRED` | The checkout window closed |

  - `payment_session_id` is only included while the order is still payable.
- **`GET /api/payments/my`**
  - Returns this recruiter's payment history (last 50 payments).

### Cashfree → JobBay

- **`POST /api/payments/webhooks/cashfree`**
  - Verifies `x-webhook-signature` = `base64(HMAC-SHA256(x-webhook-timestamp + raw body, secret key))`.
  - Then re-checks the order with Cashfree's API.
  - Responses:

    | Code | Meaning |
    |---|---|
    | 200 | Handled |
    | 200 with `duplicate: true` | This delivery was already handled |
    | 401 | Bad signature |
    | 503 | Cashfree's API was unreachable; Cashfree retries later |

### Admin (Bearer token, role `admin`)

- **`GET /api/payments/admin/summary?date_from&date_to&environment`**
  - Returns totals, success rate, collected, refunded and net amounts, a per-method breakdown, and the gateway mode.
- **`GET /api/payments/admin/transactions`**
  - Query parameters:

    | Parameter | Values |
    |---|---|
    | `status` | `PAID` · `FAILED` · `PENDING` · `CANCELLED` · `ACTIVE` · `EXPIRED` · `REFUNDED` |
    | `method` | `upi` · `card` · `credit_card` · `debit_card` · `net_banking` · `wallet` · `pay_later` |
    | `date_from`, `date_to` | `YYYY-MM-DD`, in IST |
    | `q` | Search order ID, payment ID, email, phone or bank reference |
    | `environment` | `sandbox` or `production` |
    | `page`, `page_size` | Pagination |

- **`GET /api/payments/admin/export.csv`**
  - Same filters, returned as a CSV download.
- **`POST /api/payments/admin/orders/{order_id}/sync`**
  - Re-checks the order with Cashfree now.
- **`POST /api/payments/admin/orders/{order_id}/refund`**
  - Body: `{amount?: 1.0, note?: "...", cancel_plan?: true}`.
  - Defaults to a full refund. One refund per order.

The interactive docs at `https://api.jobbay.in/docs` list all of these. The webhook is hidden there.

---

## 7. Database

Both tables are created automatically on startup (`create_all`). No manual migration is needed.

**`payment_orders`** has one row per checkout:

| Group | Columns |
|---|---|
| Identity and amount | `order_id` (unique, ours), `cf_order_id`, `user_id`, `plan`, `list_price_paise`, `amount_paise`, `currency`, `environment` |
| Status | `status`, `payment_session_id`, `expires_at` |
| Payment details | `cf_payment_id`, `payment_group`, `payment_method_label` (for example "VISA credit card •••• 1234" or "UPI · name@okbank"), `bank_reference`, `failure_reason`, `paid_at` |
| Plan it bought | `subscription_id`, `fulfilled_at` (set once, when the plan is activated) |
| Customer snapshot | `customer_name`, `customer_email`, `customer_phone` |
| Refund | `refund_id`, `refund_amount_paise`, `refund_status`, `refund_note`, `refunded_at` |
| Bookkeeping | `last_synced_at`, `created_at`, `updated_at` |

**`payment_events`** has one row per webhook delivery:

| Column | Purpose |
|---|---|
| `event_key` | Unique hash of the raw signed body; used to ignore duplicates |
| `event_type`, `order_id`, `cf_payment_id`, `payment_status` | What the event says |
| `signature_valid`, `processed`, `note` | What the server did with it |
| `received_at` | When it arrived |

A paid order creates or extends a row in the existing **`subscriptions`** table:
- Buying the same plan extends it from its current end date.
- Buying a higher plan replaces it.

---

## 8. Code map

| File | Purpose |
|---|---|
| `backend/app/payments/cashfree.py` | Cashfree REST client: orders, payments, refunds, webhook signature check |
| `backend/app/payments/service.py` | Order lifecycle: create, reconcile, activate plan once, refund, ₹ override |
| `backend/app/payments/ratelimit.py` | In-process rate limiter |
| `backend/app/routers/payments.py` | HTTP endpoints, including the webhook and the admin dashboard |
| `backend/app/routers/enterprise.py` | `/plan/upgrade` now refuses paid plans (it used to be a mock checkout) |
| `frontend/src/lib/cashfree.js` | Loads Cashfree's official JS SDK v3 |
| `frontend/src/components/payments/CashfreeCheckout.jsx` | The checkout screen and all payment methods |
| `frontend/src/components/payments/PaymentResult.jsx` | Success, pending, failed and expired screens |
| `frontend/src/components/payments/hooks.js` | Mounting Cashfree's secure components, status polling, countdowns |
| `frontend/src/components/payments/catalog.js` | Bank, wallet, pay-later and UPI app lists; sandbox test data |
| `frontend/src/components/PlanPanel.jsx` | Plans page: ₹1 pricing display, return from bank page, payment history |
| `frontend/src/pages/admin/AdminPayments.jsx` | Admin dashboard: totals, filters, table, CSV, sync, refund |

---

## 9. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| "Online payments are not configured yet" | `CASHFREE_APP_ID` or `CASHFREE_SECRET_KEY` missing on the API server |
| "Payment gateway rejected our credentials" | Keys are for the other environment (sandbox keys with `CASHFREE_ENV=production`, or the reverse) |
| Checkout works in sandbox but fails live with a domain error | Domain not whitelisted yet (section 2.4) |
| A method says "not enabled" | Ask Cashfree to enable it on your account, or use **More options** |
| Plan didn't activate although Cashfree shows SUCCESS | **Admin → Payments → Sync** on that order. Check the webhook URL and events (section 2.5). |
| Refund fails with "IP not whitelisted" | Production refunds need the server IP whitelisted with Cashfree |
| Paid order shows "Amount mismatch … held for review" | Cashfree reported less than the order amount. The plan is not activated; investigate in Cashfree's dashboard. |

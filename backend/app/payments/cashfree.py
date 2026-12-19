"""Cashfree Payment Gateway — server-side REST client.

Official API reference: https://www.cashfree.com/docs/api-reference/payments/latest

Everything that needs the secret key happens here, on the server:

    create_order        POST /pg/orders
    get_order           GET  /pg/orders/{order_id}
    get_payments        GET  /pg/orders/{order_id}/payments
    create_refund       POST /pg/orders/{order_id}/refunds
    get_refund          GET  /pg/orders/{order_id}/refunds/{refund_id}
    verify_webhook      HMAC-SHA256 check of an incoming webhook

The browser only ever receives an order's `payment_session_id`, which is what
Cashfree's JS SDK needs to show a checkout for that one order.

Logging never includes the secret key, the session id or any payment
instrument details.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import logging
from typing import Any, Optional

import httpx

from ..config import settings

log = logging.getLogger("jobbay.payments.cashfree")

BASE_URLS = {
    "sandbox": "https://sandbox.cashfree.com/pg",
    "production": "https://api.cashfree.com/pg",
}


class CashfreeError(Exception):
    """A Cashfree API call failed. `message` is safe to show to a user."""

    def __init__(self, message: str, status: int = 502, code: str = "", raw: Any = None):
        super().__init__(message)
        self.message = message
        self.status = status
        self.code = code
        self.raw = raw


class CashfreeNotConfigured(CashfreeError):
    def __init__(self):
        super().__init__("Online payments are not configured yet. Please contact support.",
                         status=503, code="not_configured")


def environment() -> str:
    env = (settings.CASHFREE_ENV or "sandbox").strip().lower()
    return "production" if env in ("production", "prod", "live") else "sandbox"


def is_configured() -> bool:
    return bool(settings.CASHFREE_APP_ID and settings.CASHFREE_SECRET_KEY)


def _headers(idempotency_key: Optional[str] = None) -> dict:
    if not is_configured():
        raise CashfreeNotConfigured()
    h = {
        "x-client-id": settings.CASHFREE_APP_ID,
        "x-client-secret": settings.CASHFREE_SECRET_KEY,
        "x-api-version": settings.CASHFREE_API_VERSION,
        "Content-Type": "application/json",
        "Accept": "application/json",
    }
    if idempotency_key:
        # Cashfree treats a retried request with the same key as the same
        # request, so a network blip can never create two refunds.
        h["x-idempotency-key"] = idempotency_key
    return h


def _request(method: str, path: str, *, json: Any = None,
             idempotency_key: Optional[str] = None) -> Any:
    url = f"{BASE_URLS[environment()]}{path}"
    try:
        with httpx.Client(timeout=httpx.Timeout(20.0, connect=10.0)) as client:
            resp = client.request(method, url, json=json, headers=_headers(idempotency_key))
    except CashfreeError:
        raise
    except httpx.HTTPError as exc:
        log.warning("Cashfree %s %s network error: %s", method, path, type(exc).__name__)
        raise CashfreeError("Could not reach the payment gateway. Please try again.", 502,
                            "network_error") from None

    try:
        data = resp.json()
    except ValueError:
        data = None

    if resp.status_code >= 400:
        msg = (data or {}).get("message") if isinstance(data, dict) else None
        code = (data or {}).get("code", "") if isinstance(data, dict) else ""
        log.warning("Cashfree %s %s -> %s %s %s", method, path, resp.status_code, code, msg)
        if resp.status_code == 401:
            friendly = "Payment gateway rejected our credentials. Please contact support."
        elif resp.status_code == 404:
            friendly = "Payment order not found at the gateway."
        elif resp.status_code == 409:
            friendly = msg or "This request was already processed."
        else:
            friendly = msg or "The payment gateway returned an error. Please try again."
        status = resp.status_code if resp.status_code in (400, 404, 409, 422) else 502
        raise CashfreeError(friendly, status, code, data)
    return data


# --------------------------------------------------------------------- orders
def create_order(*, order_id: str, amount_rupees: float, customer: dict,
                 return_url: str = "", notify_url: str = "", note: str = "",
                 expiry_iso: str = "", tags: Optional[dict] = None) -> dict:
    body: dict = {
        "order_id": order_id,
        "order_amount": round(float(amount_rupees), 2),
        "order_currency": "INR",
        "customer_details": customer,
        "order_meta": {},
    }
    if return_url:
        body["order_meta"]["return_url"] = return_url
    if notify_url:
        body["order_meta"]["notify_url"] = notify_url
    if note:
        body["order_note"] = note[:250]
    if expiry_iso:
        body["order_expiry_time"] = expiry_iso
    if tags:
        body["order_tags"] = {k: str(v)[:250] for k, v in list(tags.items())[:10]}
    if not body["order_meta"]:
        body.pop("order_meta")
    return _request("POST", "/orders", json=body, idempotency_key=order_id)


def get_order(order_id: str) -> dict:
    return _request("GET", f"/orders/{order_id}")


def get_payments(order_id: str) -> list:
    data = _request("GET", f"/orders/{order_id}/payments")
    return data if isinstance(data, list) else []


# -------------------------------------------------------------------- refunds
def create_refund(*, order_id: str, refund_id: str, amount_rupees: float,
                  note: str = "") -> dict:
    body = {"refund_id": refund_id, "refund_amount": round(float(amount_rupees), 2)}
    if note and len(note.strip()) >= 3:
        body["refund_note"] = note.strip()[:100]
    return _request("POST", f"/orders/{order_id}/refunds", json=body, idempotency_key=refund_id)


def get_refund(order_id: str, refund_id: str) -> dict:
    return _request("GET", f"/orders/{order_id}/refunds/{refund_id}")


# ------------------------------------------------------------------- webhooks
def verify_webhook(raw_body: bytes, timestamp: str, signature: str) -> bool:
    """True if Cashfree signed this exact body.

    Cashfree computes base64(HMAC-SHA256(timestamp + raw_body, secret_key)).
    It must be checked against the RAW bytes: re-serialised JSON (170.00 -> 170)
    produces a different signature.
    """
    if not (raw_body and timestamp and signature and settings.CASHFREE_SECRET_KEY):
        return False
    signed = timestamp.encode("utf-8") + raw_body
    digest = hmac.new(settings.CASHFREE_SECRET_KEY.encode("utf-8"), signed, hashlib.sha256).digest()
    expected = base64.b64encode(digest).decode("ascii")
    return hmac.compare_digest(expected, signature.strip())

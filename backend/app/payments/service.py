"""Payment order lifecycle.

    create_checkout()  recruiter picks a plan -> Cashfree order + payment session
    reconcile()        ask Cashfree what really happened and record it
    fulfil()           activate the plan, exactly once, after a verified payment
    start_refund()     admin-initiated refund through Cashfree

THE RULE THIS MODULE EXISTS TO ENFORCE
--------------------------------------
A plan is activated only after Cashfree's own API reports the order as paid,
for the full amount, in INR. Nothing the browser sends can do it: the return
from a bank page, a "success" from the JS SDK and even a webhook body are all
treated as hints that trigger reconcile(), which then asks Cashfree directly.
"""
from __future__ import annotations

import logging
import re
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session

from .. import models, plans
from ..config import settings
from . import cashfree

log = logging.getLogger("jobbay.payments")

IST = timezone(timedelta(hours=5, minutes=30))

# Our status vocabulary (stored on PaymentOrder.status).
ACTIVE, PENDING, PAID, FAILED, CANCELLED, EXPIRED = (
    "ACTIVE", "PENDING", "PAID", "FAILED", "CANCELLED", "EXPIRED")
OPEN_STATES = {ACTIVE, PENDING, FAILED, CANCELLED}      # still payable at Cashfree
FINAL_REFUND_STATES = {"SUCCESS", "CANCELLED", "REJECTED"}

_CF_ATTEMPT_MAP = {
    "SUCCESS": PAID,
    "PENDING": PENDING,
    "FAILED": FAILED,
    "USER_DROPPED": CANCELLED,
    "CANCELLED": CANCELLED,
    "VOID": CANCELLED,
    "NOT_ATTEMPTED": ACTIVE,
}

PAYMENT_GROUP_LABELS = {
    "upi": "UPI", "upi_credit_card": "UPI (credit card)", "upi_ppi": "UPI (wallet)",
    "credit_card": "Credit card", "debit_card": "Debit card", "prepaid_card": "Prepaid card",
    "net_banking": "Net banking", "wallet": "Wallet", "pay_later": "Pay later",
    "cardless_emi": "Cardless EMI", "credit_card_emi": "Card EMI", "debit_card_emi": "Card EMI",
    "bank_transfer": "Bank transfer",
}


# ------------------------------------------------------------------ pricing
def charge_paise(plan: dict) -> int:
    """What a plan actually costs at checkout, in paise.

    PAYMENT_PRICE_OVERRIDE_INR > 0 charges that flat amount for every paid plan
    (used to verify live payments with ₹1). Free plans are never charged.
    """
    price = int(plan.get("price") or 0)
    if price <= 0:
        return 0
    override = float(settings.PAYMENT_PRICE_OVERRIDE_INR or 0)
    if override > 0:
        return int(round(override * 100))
    return price * 100


def plan_rank(key: str) -> int:
    for i, p in enumerate(models.SUBSCRIPTION_PLANS):
        if p["key"] == key:
            return i
    return -1


def plans_with_charges() -> list[dict]:
    """The price list as shown to recruiters: list price + what they'll pay."""
    out = []
    for p in models.SUBSCRIPTION_PLANS:
        paise = charge_paise(p)
        out.append({**p, "pay_amount": paise / 100})
    return out


# ------------------------------------------------------------------ helpers
def _now() -> datetime:
    return datetime.utcnow()


def _new_order_id(user_id: int) -> str:
    # Cashfree allows 3-45 chars of [A-Za-z0-9_-] and the id must be unique.
    return f"JB{user_id}_{datetime.now(IST):%y%m%d%H%M%S}_{secrets.token_hex(3).upper()}"


def normalise_phone(raw: Optional[str]) -> Optional[str]:
    """A 10-digit Indian mobile number, or None."""
    digits = re.sub(r"\D", "", raw or "")
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    elif len(digits) == 11 and digits.startswith("0"):
        digits = digits[1:]
    return digits if re.fullmatch(r"[6-9]\d{9}", digits) else None


def _cf_time(value: Optional[str]) -> Optional[datetime]:
    """Cashfree timestamps (ISO 8601 with offset) -> naive UTC."""
    if not value:
        return None
    try:
        dt = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError:
        return None
    if dt.tzinfo:
        dt = dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


def method_label(payment: dict) -> str:
    """Human-readable payment instrument with NO sensitive detail."""
    group = payment.get("payment_group") or ""
    pm = payment.get("payment_method") or {}
    if "card" in pm and isinstance(pm["card"], dict):
        c = pm["card"]
        last4 = re.sub(r"\D", "", str(c.get("card_number") or ""))[-4:]
        network = str(c.get("card_network") or "").upper()
        ctype = str(c.get("card_type") or group).replace("_", " ")
        return " ".join(x for x in [network, ctype, f"•••• {last4}" if last4 else ""] if x).strip()
    if "upi" in pm and isinstance(pm["upi"], dict):
        vpa = pm["upi"].get("upi_id")
        return f"UPI · {vpa}" if vpa else "UPI"
    if "netbanking" in pm and isinstance(pm["netbanking"], dict):
        return pm["netbanking"].get("netbanking_bank_name") or "Net banking"
    for key in ("app", "pay_later", "paylater", "cardless_emi", "emi"):
        if key in pm and isinstance(pm[key], dict):
            prov = pm[key].get("provider")
            base = PAYMENT_GROUP_LABELS.get(group, key.replace("_", " ").title())
            return f"{base} · {str(prov).title()}" if prov else base
    return PAYMENT_GROUP_LABELS.get(group, group.replace("_", " ").title() or "—")


def _failure_text(payment: dict) -> Optional[str]:
    err = payment.get("error_details") or {}
    return (err.get("error_description") or err.get("error_reason")
            or payment.get("payment_message") or None)


def _get_order_row(db: Session, order_id: str, lock: bool = False) -> Optional[models.PaymentOrder]:
    q = db.query(models.PaymentOrder).filter(models.PaymentOrder.order_id == order_id)
    if lock and db.bind.dialect.name == "postgresql":
        q = q.with_for_update()
    return q.first()


# ------------------------------------------------------------------ checkout
def create_checkout(db: Session, user: models.User, plan_key: str,
                    phone: Optional[str] = None) -> models.PaymentOrder:
    plan = plans.plan_def(plan_key)
    if plan["key"] != plan_key:
        raise HTTPException(400, "Unknown plan.")
    amount = charge_paise(plan)
    if amount <= 0:
        raise HTTPException(400, f"The {plan['name']} plan is free — there is nothing to pay.")

    current = plans.current_plan(db, user.id)
    if plan_rank(plan["key"]) < plan_rank(current["key"]):
        raise HTTPException(400, f"You're already on the {current['name']} plan, which includes "
                                 f"everything in {plan['name']}.")

    ent = getattr(user, "enterprise", None)
    mobile = normalise_phone(phone) or normalise_phone(getattr(ent, "phone", None))
    if not mobile:
        raise HTTPException(422, "A valid 10-digit mobile number is needed to pay. "
                                 "Enter it at checkout or add it to your company profile.")

    env = cashfree.environment()
    now = _now()

    # 1. A payment still being decided by a bank blocks a second one, so a
    #    recruiter can't be charged twice while UPI or a bank confirms.
    pending = (db.query(models.PaymentOrder)
               .filter(models.PaymentOrder.user_id == user.id,
                       models.PaymentOrder.status == PENDING,
                       models.PaymentOrder.created_at > now - timedelta(hours=2))
               .all())
    for p in pending:
        try:
            reconcile(db, p, force=True)
        except cashfree.CashfreeError:
            pass
        if p.status == PENDING:
            raise HTTPException(409, "A previous payment is still being confirmed by your bank. "
                                     "Please wait a few minutes before paying again.")

    # 2. Reuse an open order for the same plan and amount instead of creating
    #    a new one every time the checkout is opened.
    reusable = (db.query(models.PaymentOrder)
                .filter(models.PaymentOrder.user_id == user.id,
                        models.PaymentOrder.plan == plan["key"],
                        models.PaymentOrder.amount_paise == amount,
                        models.PaymentOrder.environment == env,
                        models.PaymentOrder.status.in_([ACTIVE, FAILED, CANCELLED]),
                        models.PaymentOrder.customer_phone == mobile,
                        models.PaymentOrder.expires_at > now + timedelta(minutes=3))
                .order_by(models.PaymentOrder.created_at.desc())
                .first())
    if reusable and reusable.payment_session_id:
        return reusable

    # 3. New Cashfree order.
    order_id = _new_order_id(user.id)
    minutes = max(16, int(settings.PAYMENT_ORDER_EXPIRY_MINUTES or 30))
    expires_ist = datetime.now(IST) + timedelta(minutes=minutes)
    return_base = (settings.PAYMENT_RETURN_BASE_URL or settings.FRONTEND_URL or "").rstrip("/")
    return_url = f"{return_base}/enterprise/billing?payment_order={order_id}" if return_base else ""
    notify_url = settings.PAYMENT_WEBHOOK_URL if settings.PAYMENT_WEBHOOK_URL.startswith("https://") else ""

    name = (getattr(ent, "name", None) or user.email.split("@")[0])[:100]
    email = getattr(ent, "email", None) or user.email
    cf = cashfree.create_order(
        order_id=order_id,
        amount_rupees=amount / 100,
        customer={
            "customer_id": f"REC{user.id:06d}",
            "customer_phone": mobile,
            "customer_email": email,
            "customer_name": name,
        },
        # A return URL on plain http (local dev) is still allowed; webhooks are not.
        return_url=return_url,
        notify_url=notify_url,
        note=f"JobBay {plan['name']} plan ({plan['days']} days)",
        expiry_iso=expires_ist.isoformat(timespec="seconds"),
        tags={"plan": plan["key"], "user_id": user.id},
    )
    if not cf or not cf.get("payment_session_id"):
        raise HTTPException(502, "The payment gateway did not start a checkout. Please try again.")

    row = models.PaymentOrder(
        order_id=order_id,
        cf_order_id=str(cf.get("cf_order_id") or ""),
        user_id=user.id,
        plan=plan["key"],
        list_price_paise=int(plan["price"]) * 100,
        amount_paise=amount,
        currency="INR",
        environment=env,
        status=ACTIVE,
        payment_session_id=cf["payment_session_id"],
        expires_at=expires_ist.astimezone(timezone.utc).replace(tzinfo=None),
        customer_name=name,
        customer_email=email,
        customer_phone=mobile,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    log.info("payment order created order_id=%s user=%s plan=%s amount_paise=%s env=%s",
             order_id, user.id, plan["key"], amount, env)
    return row


# ------------------------------------------------------------------ reconcile
def reconcile(db: Session, order: models.PaymentOrder, force: bool = False) -> models.PaymentOrder:
    """Bring our row in line with what Cashfree says. Safe to call any time.

    Throttled to one Cashfree round-trip every few seconds per order unless
    `force` is set (webhooks and admin "sync" force it).
    """
    now = _now()
    if (not force and order.last_synced_at
            and (now - order.last_synced_at).total_seconds() < 3):
        return order

    if order.status == PAID:
        if order.refund_id and (order.refund_status or "") not in FINAL_REFUND_STATES:
            _sync_refund(db, order)
        if not order.fulfilled_at:
            fulfil(db, order)
        return order

    cf_order = cashfree.get_order(order.order_id)
    attempts = cashfree.get_payments(order.order_id)
    order.last_synced_at = now
    if cf_order and cf_order.get("cf_order_id"):
        order.cf_order_id = str(cf_order["cf_order_id"])

    success = [p for p in attempts if (p.get("payment_status") or "").upper() == "SUCCESS"]
    if success:
        p = success[0]
        paid_paise = int(round(float(p.get("payment_amount") or 0) * 100))
        currency = (p.get("payment_currency") or "INR").upper()
        _copy_attempt(order, p)
        if paid_paise >= order.amount_paise and currency == "INR":
            order.status = PAID
            order.paid_at = (_cf_time(p.get("payment_completion_time"))
                             or _cf_time(p.get("payment_time")) or now)
            order.failure_reason = None
            db.commit()
            log.info("payment verified order_id=%s cf_payment_id=%s", order.order_id, order.cf_payment_id)
            fulfil(db, order)
            return order
        # Should never happen. Hold the order for a human rather than
        # activating a plan on a short payment.
        order.status = FAILED
        order.failure_reason = (f"Amount mismatch: received {currency} {paid_paise / 100:.2f}, "
                                f"expected INR {order.amount_paise / 100:.2f}. Held for review.")
        log.error("payment amount mismatch order_id=%s paid=%s expected=%s %s",
                  order.order_id, paid_paise, order.amount_paise, currency)
        db.commit()
        return order

    cf_status = (cf_order or {}).get("order_status", "").upper()
    if cf_status in ("EXPIRED", "TERMINATED", "TERMINATION_REQUESTED"):
        order.status = EXPIRED
        order.payment_session_id = None
    elif attempts:
        # Most recent attempt wins; equal timestamps fall back to the larger
        # cf_payment_id, then list position (Cashfree ids increase over time).
        def _recency(item):
            i, a = item
            when = (_cf_time(a.get("payment_completion_time")) or _cf_time(a.get("payment_time"))
                    or datetime.min)
            pid = str(a.get("cf_payment_id") or "")
            return (when, int(pid) if pid.isdigit() else 0, i)
        latest = max(enumerate(attempts), key=_recency)[1]
        _copy_attempt(order, latest)
        order.status = _CF_ATTEMPT_MAP.get((latest.get("payment_status") or "").upper(), ACTIVE)
        order.failure_reason = _failure_text(latest) if order.status in (FAILED, CANCELLED) else None
    else:
        order.status = ACTIVE
    db.commit()
    return order


def _copy_attempt(order: models.PaymentOrder, p: dict) -> None:
    if p.get("cf_payment_id") is not None:
        order.cf_payment_id = str(p["cf_payment_id"])
    order.payment_group = p.get("payment_group") or order.payment_group
    order.payment_method_label = method_label(p)
    order.bank_reference = p.get("bank_reference") or order.bank_reference


# ------------------------------------------------------------------ fulfil
def fulfil(db: Session, order: models.PaymentOrder) -> None:
    """Activate the purchased plan. Idempotent: a second call does nothing.

    Runs under a row lock on Postgres, so a webhook and a status poll arriving
    together cannot both create a subscription.
    """
    row = _get_order_row(db, order.order_id, lock=True)
    if not row or row.status != PAID or row.fulfilled_at:
        db.commit()
        return

    plan = plans.plan_def(row.plan)
    now = _now()
    existing = plans.active_subscription(db, row.user_id)
    rupees = int(round(row.amount_paise / 100))

    if existing and existing.plan == plan["key"]:
        # Renewal: extend from the current end date, not from today.
        base = existing.expires_at if existing.expires_at and existing.expires_at > now else now
        existing.expires_at = base + timedelta(days=plan["days"])
        existing.amount = (existing.amount or 0) + rupees
        sub = existing
    else:
        for old in (db.query(models.Subscription)
                    .filter(models.Subscription.user_id == row.user_id,
                            models.Subscription.status == "active").all()):
            old.status = "cancelled"
        sub = models.Subscription(
            user_id=row.user_id, plan=plan["key"], status="active", started_at=now,
            amount=rupees, auto_renew=False,
            expires_at=now + timedelta(days=plan["days"]),
        )
        db.add(sub)
        db.flush()

    row.subscription_id = sub.id
    row.fulfilled_at = now

    try:
        from ..notifications import notify
        notify(db, row.user_id, "payment", f"Payment received — {plan['name']} plan active",
               body=(f"We received ₹{row.amount_paise / 100:,.2f} (order {row.order_id}). "
                     f"Your {plan['name']} plan is active until "
                     f"{sub.expires_at:%d %b %Y}."),
               link="/enterprise/billing")
    except Exception:                        # a notification must never undo a payment
        log.exception("payment notification failed order_id=%s", row.order_id)

    db.commit()
    log.info("plan activated order_id=%s user=%s plan=%s subscription=%s",
             row.order_id, row.user_id, plan["key"], sub.id)
    if order is not row:
        db.refresh(order)


# ------------------------------------------------------------------ refunds
def start_refund(db: Session, order: models.PaymentOrder, amount_paise: Optional[int],
                 note: str = "", cancel_plan: bool = False) -> models.PaymentOrder:
    if order.status != PAID:
        raise HTTPException(400, "Only a paid order can be refunded.")
    if order.refund_id and (order.refund_status or "") not in ("CANCELLED", "REJECTED"):
        raise HTTPException(409, f"A refund already exists for this order ({order.refund_status}).")
    amount = amount_paise if amount_paise else order.amount_paise
    if amount <= 0 or amount > order.amount_paise:
        raise HTTPException(400, f"Refund must be between ₹0.01 and ₹{order.amount_paise / 100:.2f}.")

    refund_id = f"RF{order.id}T{int(_now().timestamp())}"
    try:
        r = cashfree.create_refund(order_id=order.order_id, refund_id=refund_id,
                                   amount_rupees=amount / 100, note=note or "JobBay plan refund")
    except cashfree.CashfreeError as exc:
        if exc.status == 502 and exc.code == "ip_not_whitelisted":
            raise HTTPException(502, "Cashfree refused the refund because the server IP is not "
                                     "whitelisted (Developers > Whitelisting).")
        raise HTTPException(exc.status if exc.status < 500 else 502, exc.message)

    order.refund_id = refund_id
    order.refund_amount_paise = amount
    order.refund_status = (r or {}).get("refund_status") or "PENDING"
    order.refund_note = (note or "")[:100]
    if order.refund_status == "SUCCESS":
        order.refunded_at = _now()
    if cancel_plan and order.subscription_id:
        sub = db.get(models.Subscription, order.subscription_id)
        if sub and sub.status == "active":
            sub.status = "cancelled"
    db.commit()
    log.info("refund requested order_id=%s refund_id=%s amount_paise=%s status=%s",
             order.order_id, refund_id, amount, order.refund_status)
    return order


def _sync_refund(db: Session, order: models.PaymentOrder) -> None:
    try:
        r = cashfree.get_refund(order.order_id, order.refund_id)
    except cashfree.CashfreeError:
        return
    status = (r or {}).get("refund_status")
    if status and status != order.refund_status:
        order.refund_status = status
        if status == "SUCCESS" and not order.refunded_at:
            order.refunded_at = _now()
    order.last_synced_at = _now()
    db.commit()


# ------------------------------------------------------------------ output
def _iso(dt: Optional[datetime]) -> Optional[str]:
    return dt.replace(tzinfo=timezone.utc).isoformat() if dt else None


def serialize(order: models.PaymentOrder, db: Session, admin: bool = False) -> dict:
    plan = plans.plan_def(order.plan)
    data = {
        "order_id": order.order_id,
        "plan": order.plan,
        "plan_name": plan["name"],
        "plan_days": plan["days"],
        "amount": order.amount_paise / 100,
        "list_price": (order.list_price_paise or 0) / 100,
        "currency": order.currency,
        "status": order.status,
        "environment": order.environment,
        "payment_group": order.payment_group,
        "payment_method": PAYMENT_GROUP_LABELS.get(order.payment_group or "", order.payment_group),
        "payment_method_label": order.payment_method_label,
        "cf_payment_id": order.cf_payment_id,
        "bank_reference": order.bank_reference,
        "failure_reason": order.failure_reason,
        "paid_at": _iso(order.paid_at),
        "created_at": _iso(order.created_at),
        "expires_at": _iso(order.expires_at),
        "refund_status": order.refund_status,
        "refund_amount": (order.refund_amount_paise or 0) / 100 if order.refund_id else None,
        "customer_phone": order.customer_phone,
    }
    if order.status in OPEN_STATES and order.payment_session_id:
        data["payment_session_id"] = order.payment_session_id
    if order.subscription_id:
        sub = db.get(models.Subscription, order.subscription_id)
        data["plan_expires_at"] = _iso(sub.expires_at) if sub else None
    if admin:
        user = db.get(models.User, order.user_id)
        ent = getattr(user, "enterprise", None) if user else None
        data.update({
            "id": order.id,
            "cf_order_id": order.cf_order_id,
            "user_id": order.user_id,
            "user_email": user.email if user else None,
            "company": getattr(ent, "name", None),
            "customer_name": order.customer_name,
            "customer_email": order.customer_email,
            "refund_id": order.refund_id,
            "refund_note": order.refund_note,
            "refunded_at": _iso(order.refunded_at),
            "subscription_id": order.subscription_id,
            "fulfilled_at": _iso(order.fulfilled_at),
            "last_synced_at": _iso(order.last_synced_at),
        })
    return data

"""Payments API (Cashfree) — recruiter checkout, webhooks, admin dashboard.

Recruiter (role: enterprise)
    GET  /api/payments/config               is checkout available, sandbox or production
    POST /api/payments/orders               {plan, phone?} -> order + payment_session_id
    GET  /api/payments/orders/{order_id}    status, re-checked with Cashfree
    GET  /api/payments/my                   this recruiter's payment history

Cashfree -> us
    POST /api/payments/webhooks/cashfree    signature-verified payment events

Admin (role: admin)
    GET  /api/payments/admin/summary        totals for the dashboard cards
    GET  /api/payments/admin/transactions   filterable, paginated list
    GET  /api/payments/admin/export.csv     same filters, as CSV
    POST /api/payments/admin/orders/{order_id}/sync     re-check with Cashfree now
    POST /api/payments/admin/orders/{order_id}/refund   {amount?, note?, cancel_plan?}
"""
from __future__ import annotations

import csv
import hashlib
import io
import json
import logging
from datetime import datetime, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import func, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import models
from ..auth import require_role
from ..database import get_db
from ..payments import cashfree, ratelimit, service

log = logging.getLogger("jobbay.payments.api")

router = APIRouter(prefix="/api/payments", tags=["payments"])

recruiter_only = require_role(models.ROLE_ENTERPRISE)
admin_only = require_role(models.ROLE_ADMIN)


def _gateway_error(exc: cashfree.CashfreeError) -> HTTPException:
    return HTTPException(exc.status, exc.message)


def _own_order(db: Session, order_id: str, user: models.User) -> models.PaymentOrder:
    order = (db.query(models.PaymentOrder)
             .filter(models.PaymentOrder.order_id == order_id[:64]).first())
    # Same answer for "not yours" and "doesn't exist": order ids don't leak.
    if not order or order.user_id != user.id:
        raise HTTPException(404, "Payment not found.")
    return order


# ------------------------------------------------------------------ recruiter
@router.get("/config")
def payment_config(current: models.User = Depends(recruiter_only)):
    return {
        "enabled": cashfree.is_configured(),
        "mode": cashfree.environment(),          # Cashfree JS SDK mode
        "price_override": bool(service.settings.PAYMENT_PRICE_OVERRIDE_INR),
        "plans": service.plans_with_charges(),
    }


class CreateOrderIn(BaseModel):
    plan: str = Field(..., min_length=2, max_length=32, pattern=r"^[a-z0-9_-]+$")
    phone: Optional[str] = Field(None, max_length=20)


@router.post("/orders")
def create_order(body: CreateOrderIn, current: models.User = Depends(recruiter_only),
                 db: Session = Depends(get_db)):
    ratelimit.check("create-order", str(current.id), limit=10, window_seconds=600)
    if not cashfree.is_configured():
        raise HTTPException(503, "Online payments are not configured yet. Please contact support.")
    try:
        order = service.create_checkout(db, current, body.plan, body.phone)
    except cashfree.CashfreeError as exc:
        raise _gateway_error(exc)
    return {**service.serialize(order, db), "mode": cashfree.environment()}


@router.get("/orders/{order_id}")
def order_status(order_id: str, current: models.User = Depends(recruiter_only),
                 db: Session = Depends(get_db)):
    ratelimit.check("order-status", str(current.id), limit=60, window_seconds=60)
    order = _own_order(db, order_id, current)
    try:
        service.reconcile(db, order)
    except cashfree.CashfreeError as exc:
        # Show the last known state rather than an error page; the poll retries.
        log.warning("status reconcile failed order_id=%s: %s", order.order_id, exc.message)
    return {**service.serialize(order, db), "mode": cashfree.environment()}


@router.get("/my")
def my_payments(current: models.User = Depends(recruiter_only), db: Session = Depends(get_db)):
    rows = (db.query(models.PaymentOrder)
            .filter(models.PaymentOrder.user_id == current.id,
                    models.PaymentOrder.status.in_([service.PAID, service.FAILED,
                                                    service.PENDING, service.CANCELLED]))
            .order_by(models.PaymentOrder.created_at.desc()).limit(50).all())
    out = []
    for r in rows:
        d = service.serialize(r, db)
        d.pop("payment_session_id", None)
        out.append(d)
    return out


# ------------------------------------------------------------------ webhook
@router.post("/webhooks/cashfree", include_in_schema=False)
async def cashfree_webhook(request: Request, db: Session = Depends(get_db)):
    raw = await request.body()
    ip = request.client.host if request.client else "?"
    ratelimit.check("webhook", ip, limit=300, window_seconds=60)

    signature = request.headers.get("x-webhook-signature", "")
    timestamp = request.headers.get("x-webhook-timestamp", "")
    valid = cashfree.verify_webhook(raw, timestamp, signature)

    try:
        payload = json.loads(raw.decode("utf-8") or "{}")
    except (UnicodeDecodeError, json.JSONDecodeError):
        payload = {}
    data = payload.get("data") or {}
    event_type = str(payload.get("type") or "")[:60]
    order_id = str((data.get("order") or {}).get("order_id") or "")[:64]
    payment = data.get("payment") or {}

    event = models.PaymentEvent(
        event_key=hashlib.sha256(timestamp.encode() + raw).hexdigest(),
        event_type=event_type, order_id=order_id or None,
        cf_payment_id=str(payment.get("cf_payment_id") or "")[:40] or None,
        payment_status=str(payment.get("payment_status") or "")[:30] or None,
        signature_valid=valid,
    )

    if not valid:
        log.warning("webhook rejected: bad signature ip=%s type=%s order=%s", ip, event_type, order_id)
        event.event_key = "invalid-" + event.event_key
        event.note = "signature verification failed"
        try:
            db.add(event)
            db.commit()
        except IntegrityError:
            db.rollback()
        return JSONResponse({"ok": False, "error": "invalid signature"}, status_code=401)

    try:
        db.add(event)
        db.commit()
    except IntegrityError:
        db.rollback()
        return {"ok": True, "duplicate": True}      # already handled this exact delivery

    order = (db.query(models.PaymentOrder)
             .filter(models.PaymentOrder.order_id == order_id).first()) if order_id else None
    if not order:
        event.note = "no matching order (ignored)"
        db.commit()
        return {"ok": True}

    # The webhook only tells us WHICH order changed. What actually happened is
    # read back from Cashfree's API, so even a replayed or crafted body could
    # not activate a plan on its own.
    try:
        service.reconcile(db, order, force=True)
    except cashfree.CashfreeError as exc:
        event.note = f"reconcile failed: {exc.message}"[:500]
        db.commit()
        # Non-2xx makes Cashfree retry later, when the API is reachable again.
        return JSONResponse({"ok": False}, status_code=503)

    event.processed = True
    event.note = f"order status {order.status}"
    db.commit()
    return {"ok": True}


# ------------------------------------------------------------------ admin
def _parse_date(value: Optional[str], end: bool = False) -> Optional[datetime]:
    if not value:
        return None
    try:
        d = datetime.fromisoformat(value[:10])
    except ValueError:
        raise HTTPException(400, f"Invalid date: {value}. Use YYYY-MM-DD.")
    # Dates are chosen in IST; stored times are UTC.
    d = d - timedelta(hours=5, minutes=30)
    return d + timedelta(days=1) if end else d


def _filtered(db: Session, status: Optional[str], method: Optional[str],
              date_from: Optional[str], date_to: Optional[str], q: Optional[str],
              environment: Optional[str]):
    query = db.query(models.PaymentOrder)
    if status:
        if status == "REFUNDED":
            query = query.filter(models.PaymentOrder.refund_id.isnot(None))
        else:
            query = query.filter(models.PaymentOrder.status == status.upper())
    if method:
        if method == "card":
            query = query.filter(models.PaymentOrder.payment_group.in_(
                ["credit_card", "debit_card", "prepaid_card"]))
        elif method == "upi":
            query = query.filter(models.PaymentOrder.payment_group.like("upi%"))
        else:
            query = query.filter(models.PaymentOrder.payment_group == method)
    if environment:
        query = query.filter(models.PaymentOrder.environment == environment)
    f, t = _parse_date(date_from), _parse_date(date_to, end=True)
    if f:
        query = query.filter(models.PaymentOrder.created_at >= f)
    if t:
        query = query.filter(models.PaymentOrder.created_at < t)
    if q:
        like = f"%{q.strip()[:80]}%"
        query = query.filter(or_(models.PaymentOrder.order_id.ilike(like),
                                 models.PaymentOrder.cf_payment_id.ilike(like),
                                 models.PaymentOrder.customer_email.ilike(like),
                                 models.PaymentOrder.customer_name.ilike(like),
                                 models.PaymentOrder.customer_phone.ilike(like),
                                 models.PaymentOrder.bank_reference.ilike(like)))
    return query


@router.get("/admin/summary")
def admin_summary(date_from: Optional[str] = None, date_to: Optional[str] = None,
                  environment: Optional[str] = None,
                  current: models.User = Depends(admin_only), db: Session = Depends(get_db)):
    base = _filtered(db, None, None, date_from, date_to, None, environment)
    by_status = dict(base.with_entities(models.PaymentOrder.status, func.count())
                     .group_by(models.PaymentOrder.status).all())
    paid = base.filter(models.PaymentOrder.status == service.PAID)
    collected = paid.with_entities(func.coalesce(func.sum(models.PaymentOrder.amount_paise), 0)).scalar()
    refunded = (paid.filter(models.PaymentOrder.refund_status == "SUCCESS")
                .with_entities(func.coalesce(func.sum(models.PaymentOrder.refund_amount_paise), 0))
                .scalar())
    by_method = [{"method": service.PAYMENT_GROUP_LABELS.get(m or "", m or "Not attempted"),
                  "count": c, "amount": (a or 0) / 100}
                 for m, c, a in paid.with_entities(models.PaymentOrder.payment_group, func.count(),
                                                   func.sum(models.PaymentOrder.amount_paise))
                 .group_by(models.PaymentOrder.payment_group).all()]
    total = sum(by_status.values())
    return {
        "total": total,
        "successful": by_status.get(service.PAID, 0),
        "failed": by_status.get(service.FAILED, 0),
        "pending": by_status.get(service.PENDING, 0),
        "cancelled": by_status.get(service.CANCELLED, 0),
        "expired": by_status.get(service.EXPIRED, 0),
        "awaiting": by_status.get(service.ACTIVE, 0),
        "collected": (collected or 0) / 100,
        "refunded": (refunded or 0) / 100,
        "net": ((collected or 0) - (refunded or 0)) / 100,
        "success_rate": round(100 * by_status.get(service.PAID, 0) / total, 1) if total else 0,
        "by_method": by_method,
        "gateway": {"configured": cashfree.is_configured(), "mode": cashfree.environment()},
    }


@router.get("/admin/transactions")
def admin_transactions(status: Optional[str] = None, method: Optional[str] = None,
                       date_from: Optional[str] = None, date_to: Optional[str] = None,
                       q: Optional[str] = None, environment: Optional[str] = None,
                       page: int = Query(1, ge=1), page_size: int = Query(25, ge=1, le=200),
                       current: models.User = Depends(admin_only), db: Session = Depends(get_db)):
    query = _filtered(db, status, method, date_from, date_to, q, environment)
    total = query.count()
    rows = (query.order_by(models.PaymentOrder.created_at.desc())
            .offset((page - 1) * page_size).limit(page_size).all())
    items = []
    for r in rows:
        d = service.serialize(r, db, admin=True)
        d.pop("payment_session_id", None)
        items.append(d)
    return {"total": total, "page": page, "page_size": page_size, "items": items}


@router.get("/admin/export.csv")
def admin_export(status: Optional[str] = None, method: Optional[str] = None,
                 date_from: Optional[str] = None, date_to: Optional[str] = None,
                 q: Optional[str] = None, environment: Optional[str] = None,
                 current: models.User = Depends(admin_only), db: Session = Depends(get_db)):
    rows = (_filtered(db, status, method, date_from, date_to, q, environment)
            .order_by(models.PaymentOrder.created_at.desc()).limit(10000).all())
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["Created (UTC)", "Order ID", "Cashfree payment ID", "Bank reference", "Status",
                "Plan", "Amount (INR)", "Method", "Instrument", "Customer", "Email", "Phone",
                "Paid at (UTC)", "Refund status", "Refund (INR)", "Environment"])
    for r in rows:
        w.writerow([f"{r.created_at:%Y-%m-%d %H:%M:%S}" if r.created_at else "", r.order_id,
                    r.cf_payment_id or "", r.bank_reference or "", r.status, r.plan,
                    f"{r.amount_paise / 100:.2f}",
                    service.PAYMENT_GROUP_LABELS.get(r.payment_group or "", r.payment_group or ""),
                    r.payment_method_label or "", r.customer_name or "", r.customer_email or "",
                    r.customer_phone or "",
                    f"{r.paid_at:%Y-%m-%d %H:%M:%S}" if r.paid_at else "", r.refund_status or "",
                    f"{(r.refund_amount_paise or 0) / 100:.2f}" if r.refund_id else "",
                    r.environment])
    buf.seek(0)
    return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv",
                             headers={"Content-Disposition": "attachment; filename=jobbay-payments.csv"})


@router.post("/admin/orders/{order_id}/sync")
def admin_sync(order_id: str, current: models.User = Depends(admin_only),
               db: Session = Depends(get_db)):
    order = db.query(models.PaymentOrder).filter(models.PaymentOrder.order_id == order_id).first()
    if not order:
        raise HTTPException(404, "Payment not found.")
    try:
        service.reconcile(db, order, force=True)
    except cashfree.CashfreeError as exc:
        raise _gateway_error(exc)
    d = service.serialize(order, db, admin=True)
    d.pop("payment_session_id", None)
    return d


class RefundIn(BaseModel):
    amount: Optional[float] = Field(None, gt=0)
    note: Optional[str] = Field(None, max_length=100)
    cancel_plan: bool = False


@router.post("/admin/orders/{order_id}/refund")
def admin_refund(order_id: str, body: RefundIn, current: models.User = Depends(admin_only),
                 db: Session = Depends(get_db)):
    ratelimit.check("refund", str(current.id), limit=20, window_seconds=600)
    order = db.query(models.PaymentOrder).filter(models.PaymentOrder.order_id == order_id).first()
    if not order:
        raise HTTPException(404, "Payment not found.")
    amount_paise = int(round(body.amount * 100)) if body.amount else None
    service.start_refund(db, order, amount_paise, body.note or "", body.cancel_plan)
    d = service.serialize(order, db, admin=True)
    d.pop("payment_session_id", None)
    return d

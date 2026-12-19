"""Payments: Cashfree Payment Gateway integration for recruiter plan purchases.

    cashfree.py   thin client for the Cashfree PG REST API + webhook signatures
    service.py    order lifecycle: create, reconcile with Cashfree, fulfil, refund
    ratelimit.py  small in-process rate limiter for the public endpoints

The HTTP endpoints live in app/routers/payments.py.
"""

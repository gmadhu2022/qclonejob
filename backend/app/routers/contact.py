"""Public Contact form.

POST /api/public/contact
    Saves the message, then emails it to the team inbox (CONTACT_INBOX_EMAIL)
    with Reply-To set to the visitor, so the team can answer with one click.

Abuse protection, because this endpoint is open to the whole internet and
every accepted message costs one email from a limited daily quota:
  * the same signed maths CAPTCHA as registration;
  * a hidden "website" field (honeypot) that people never see or fill;
  * per-IP and per-email rate limits;
  * strict length limits and header-injection-safe single-line fields.
"""
import re
import secrets
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from .. import captcha, models
from ..config import settings
from ..database import get_db
from ..email_utils import send_email
from ..payments import ratelimit
from .auth import EMAIL_RE

router = APIRouter(prefix="/api/public", tags=["contact"])

ROLES = {"jobseeker": "Job seeker", "recruiter": "Recruiter / Enterprise",
         "institute": "Institute", "other": "Other"}
TOPICS = {"feedback": "Feedback", "support": "Help & support", "partnership": "Partnership",
          "billing": "Plans & billing", "other": "Something else"}
PHONE_RE = re.compile(r"^\+?[0-9][0-9 \-]{6,18}$")


class ContactIn(BaseModel):
    name: str = Field("", max_length=200)
    email: str = Field("", max_length=255)
    phone: str | None = Field(None, max_length=40)
    role: str = Field("other", max_length=20)
    topic: str = Field("feedback", max_length=30)
    subject: str = Field("", max_length=300)
    message: str = Field("", max_length=5000)
    captcha_token: str | None = None
    captcha_answer: str | None = None
    website: str | None = None          # honeypot: must stay empty


def _one_line(v: str | None) -> str:
    """Collapse whitespace and strip control characters (no header injection)."""
    return " ".join((v or "").replace("\r", " ").replace("\n", " ").split())


def _client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for", "")
    return (fwd.split(",")[0].strip() if fwd else (request.client.host if request.client else "")) or "unknown"


def inbox_addresses() -> list[str]:
    raw = (settings.CONTACT_INBOX_EMAIL or getattr(settings, "BREVO_SENDER_EMAIL", "")
           or settings.EMAIL_FROM or "")
    return [a.strip() for a in raw.split(",") if EMAIL_RE.match(a.strip())]


@router.post("/contact")
def submit_contact(body: ContactIn, request: Request, db: Session = Depends(get_db)):
    ip = _client_ip(request)

    # Honeypot: pretend it worked so bots learn nothing, but store/send nothing.
    if (body.website or "").strip():
        return {"ok": True, "reference": "JB-" + secrets.token_hex(3).upper()}

    name = _one_line(body.name)
    email = _one_line(body.email).lower()
    phone = _one_line(body.phone) or None
    subject = _one_line(body.subject)
    message = (body.message or "").replace("\r\n", "\n").strip()
    role = body.role if body.role in ROLES else "other"
    topic = body.topic if body.topic in TOPICS else "other"

    errors = {}
    if not (2 <= len(name) <= 80):
        errors["name"] = "Please enter your name (2–80 characters)."
    if not EMAIL_RE.match(email):
        errors["email"] = "Please enter a valid email address."
    if phone and not PHONE_RE.match(phone):
        errors["phone"] = "Please enter a valid phone number, or leave it empty."
    if not (3 <= len(subject) <= 120):
        errors["subject"] = "Please add a subject (3–120 characters)."
    if not (10 <= len(message) <= 2000):
        errors["message"] = "Please write a message of 10–2000 characters."
    if errors:
        raise HTTPException(422, {"message": "Please check the highlighted fields.", "fields": errors})

    ok, why = captcha.verify(body.captcha_token or "", body.captcha_answer or "")
    if not ok:
        raise HTTPException(400, {"message": why, "fields": {"captcha": why}})

    ratelimit.check("contact-ip", ip, limit=5, window_seconds=15 * 60)
    ratelimit.check("contact-email", email, limit=3, window_seconds=60 * 60)

    reference = "JB-" + datetime.utcnow().strftime("%y%m%d") + "-" + secrets.token_hex(2).upper()
    row = models.ContactMessage(
        reference=reference, name=name, email=email, phone=phone, role=role, topic=topic,
        subject=subject, message=message, ip=ip[:64],
        user_agent=(request.headers.get("user-agent") or "")[:300], email_status="pending")
    db.add(row)
    db.commit()

    text = (
        f"New message from the JobBay Contact page\n"
        f"{'=' * 44}\n\n"
        f"Reference : {reference}\n"
        f"Name      : {name}\n"
        f"Email     : {email}\n"
        f"Phone     : {phone or '-'}\n"
        f"I am a    : {ROLES[role]}\n"
        f"Topic     : {TOPICS[topic]}\n"
        f"Subject   : {subject}\n\n"
        f"Message\n{'-' * 44}\n{message}\n{'-' * 44}\n\n"
        f"Reply to this email to answer {name} directly.\n"
        f"Received {datetime.utcnow().strftime('%d %b %Y, %H:%M')} UTC"
    )
    mail_subject = f"[JobBay Contact · {TOPICS[topic]}] {subject}"[:200]

    inboxes = inbox_addresses()
    results = [send_email(to, mail_subject, text, kind="contact", reply_to=email) for to in inboxes]
    if not inboxes:
        row.email_status, row.email_error = "failed", "No inbox configured (set CONTACT_INBOX_EMAIL)."
    elif all(r.get("ok") for r in results):
        row.email_status = results[0].get("status", "sent")
    else:
        row.email_status = "failed"
        row.email_error = "; ".join(str(r.get("error", "")) for r in results if not r.get("ok"))[:400]
    db.commit()

    # The message is safely stored either way, so the visitor gets a success
    # screen; delivery problems are for the team to fix, not the visitor.
    return {"ok": True, "reference": reference}

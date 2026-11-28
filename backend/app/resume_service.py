"""Institute data-upload feature.

An institute uploads an Excel sheet describing 1..N students. For each row we:
  1. map whatever columns are present onto our resume fields (flexible header matching),
  2. create a User (email = user id) with a system-generated random password,
  3. create a JobSeeker resume populated with the available info, attached to the institute,
  4. email the login credentials to the student.

Columns not present are simply left blank on the resume — the student fills them in later.
"""
import io
import re
import pandas as pd
from sqlalchemy.orm import Session

from . import models
from .auth import hash_password, generate_password
from .config import settings
from .email_utils import send_credentials_email


# Maps many possible spreadsheet header spellings -> our internal field name.
# Add more synonyms freely; matching is case/space/underscore-insensitive.
COLUMN_ALIASES = {
    "first_name": ["first name", "firstname", "fname", "given name"],
    "last_name": ["last name", "lastname", "lname", "surname"],
    "name": ["name", "full name", "student name", "candidate name"],
    "email": ["email", "email id", "e-mail", "mail id", "mail"],
    "phone": ["phone", "phone no", "mobile", "mobile no", "contact", "contact no", "ph no"],
    "dob": ["dob", "date of birth", "birth date"],
    "gender": ["gender", "sex"],
    "location": ["location", "place", "current location"],
    "city": ["city"],
    "state": ["state"],
    "degree": ["degree", "qualification", "course"],
    "branch": ["branch", "specialization", "stream", "major"],
    "institute": ["institute", "college", "university", "college/institute"],
    "year_of_passing": ["year of passing", "yop", "passing year", "year"],
    "percentage": ["percentage", "percent", "%", "cgpa", "marks", "overall %"],
    "key_skills": ["key skills", "skills", "skill set", "keyskills"],
    "career_objective": ["objective", "career objective", "summary"],
    "experience": ["experience", "work experience", "exp"],
    "certifications": ["certifications", "certificates", "certification"],
    "languages": ["languages", "language"],
    # richer candidate detail (requested: experience, years, city, address)
    "address": ["address", "residential address", "permanent address", "full address"],
    "district": ["district"],
    "pincode": ["pincode", "pin code", "postal code", "zip"],
    "total_experience": ["total experience", "years of experience", "experience years",
                         "exp years", "yoe"],
    "previous_company": ["previous company", "last company", "company", "employer",
                         "organisation", "organization"],
    "previous_role": ["previous role", "designation", "last designation", "job title", "role"],
    "previous_duration": ["duration", "work duration", "period", "from to"],
    "current_salary": ["current salary", "present salary", "ctc", "current ctc"],
    "expected_salary": ["expected salary", "expected ctc", "salary expectation"],
    "availability": ["availability", "notice period", "available from"],
    "gender_col": ["gender", "sex"],
    "headline": ["headline", "profile summary", "about", "summary"],
}


def _norm(s: str) -> str:
    return str(s).strip().lower().replace("_", " ").replace("-", " ").replace(".", "")


def _build_reverse_map(df_columns):
    """Return {internal_field: actual_df_column} for the columns present in the sheet."""
    normalized = {_norm(c): c for c in df_columns}
    mapping = {}
    for field, aliases in COLUMN_ALIASES.items():
        for alias in aliases:
            if _norm(alias) in normalized:
                mapping[field] = normalized[_norm(alias)]
                break
    return mapping


def _split_list(value) -> list:
    if value is None or (isinstance(value, float) and pd.isna(value)):
        return []
    text = str(value).strip()
    if not text:
        return []
    for sep in [",", ";", "|", "/"]:
        if sep in text:
            return [p.strip() for p in text.split(sep) if p.strip()]
    return [text]


def _get(row, mapping, field):
    col = mapping.get(field)
    if col is None:
        return None
    val = row.get(col)
    if val is None or (isinstance(val, float) and pd.isna(val)):
        return None
    return str(val).strip()


def _clean_phone(value) -> str:
    """Normalise a mobile number read out of a spreadsheet.

    pandas types a column of digits as float64, so 9876543210 arrives as
    9876543210.0 and "0412345" loses its leading zero. Any validation that
    compares the raw string therefore rejects perfectly good numbers — which
    is exactly what happened: a sheet of valid students imported nothing.

    Trailing ".0" is dropped only when the value really is a whole number;
    a genuine decimal is left alone so it still fails validation loudly
    rather than being silently truncated into a different number.
    """
    if value is None:
        return ""
    text = str(value).strip()
    if not text or text.lower() in ("nan", "none"):
        return ""
    if re.fullmatch(r"\d+\.0+", text):
        text = text.split(".")[0]
    return text


def _norm_key(v) -> str:
    """Normalise a value for duplicate comparison (case/space/punctuation-insensitive)."""
    if v is None:
        return ""
    t = str(v).strip().lower()
    return "".join(ch for ch in t if ch.isalnum())


def inspect_institute_upload(file_bytes: bytes, institute: models.Institute,
                             db: Session) -> dict:
    """Read the sheet and report what WOULD happen. Writes nothing.

    Exists so the institute can decide about duplicates before any account is
    created. Importing first and reporting afterwards gives them no choice at
    all — the accounts already exist by the time they read the summary.

    Raises ValueError for a sheet that isn't a student upload, so the caller
    gets the same clear header message it would get on a real import.
    """
    return process_institute_upload(file_bytes, institute, db, dry_run=True)


# Columns every uploaded sheet must carry (the rest of the template is optional).
REQUIRED_TEMPLATE_HEADERS = ["First Name", "Last Name", "Email", "Phone"]

MALFORMED_FILE = ("Malformed records — the uploaded file does not match the JobBay "
                  "student upload template.")


def _read_sheet(file_bytes: bytes) -> pd.DataFrame:
    """Read an .xlsx/.xls/.csv upload with every cell as text.

    dtype=str keeps a mobile number as "9876543210" instead of the float
    9876543210.0 and stops pandas guessing at dates and percentages.
    """
    try:
        df = pd.read_excel(io.BytesIO(file_bytes), dtype=str)
    except Exception:
        try:
            df = pd.read_csv(io.BytesIO(file_bytes), dtype=str, encoding_errors="replace")
        except Exception:
            raise ValueError(MALFORMED_FILE + "\n\nThe file could not be read as Excel or CSV. "
                             "Download the template, paste your data into it and upload again.")
    df.columns = [str(c).strip() for c in df.columns]
    return df


def _check_template_headers(df: pd.DataFrame) -> None:
    """Refuse any sheet whose header row is not the template's.

    Allowed: the template's columns, in any order, with optional ones left
    out. Not allowed: a missing mandatory column, or any column the template
    does not have (e.g. "name", "college", "bio" from some other export).
    Empty, unnamed columns Excel sometimes carries are ignored.
    """
    allowed = {_norm(h) for h in sample_template_dataframe().columns}
    cols = [c for c in df.columns
            if not (c.startswith("Unnamed:") and df[c].isna().all())]
    present = {_norm(c) for c in cols}
    unknown = [("(blank header)" if c.startswith("Unnamed:") else c)
               for c in cols if _norm(c) not in allowed]
    missing = [h for h in REQUIRED_TEMPLATE_HEADERS if _norm(h) not in present]
    if not unknown and not missing:
        return
    detail = []
    if missing:
        detail.append("Required column(s) missing: " + ", ".join(missing))
    if unknown:
        shown = ", ".join(unknown[:8]) + (f" …and {len(unknown) - 8} more" if len(unknown) > 8 else "")
        detail.append("Column(s) not in the template: " + shown)
    raise ValueError(MALFORMED_FILE + "\n\n" + "\n".join(detail) + "\n\n"
                     "Download the template, paste your data into it keeping the header "
                     "row exactly as it is, and upload again.")


def _phone_key(value) -> str:
    """Digits only, last 10 — so +91 98765 43210 and 9876543210 match."""
    digits = re.sub(r"\D", "", _clean_phone(value))
    return digits[-10:] if len(digits) > 10 else digits


class _Results(list):
    """A list of row results that can also carry the queued credential emails.

    Returning a tuple instead would change the signature every caller relies
    on; this keeps `len(results)`, iteration and indexing identical while
    giving the router somewhere to pick the mail queue up from.
    """
    pending_emails: list = []


def process_institute_upload(file_bytes: bytes, institute: models.Institute, db: Session,
                             dry_run: bool = False,
                             skip_duplicates: bool = True) -> list[dict]:
    """Parse the sheet and create seekers.

    Duplicate rule (requirement 1c): a row is treated as a duplicate when its
    Name, Mobile No AND Email all match a row already seen — either earlier in
    this same file, or an existing student of this institute. Matching on all
    three avoids false positives from shared family phone numbers or common names.
    """
    # CSV is accepted alongside Excel — some institutes export from Tally or
    # Google Sheets and CSV is the safer round-trip.
    df = _read_sheet(file_bytes)

    # ------------------------------------------------------------------
    # The sheet must be the JobBay TEMPLATE — nothing else.
    #
    # Headers used to be matched against a loose alias table, so any sheet
    # with something like "name", "email" and "phone" columns was imported.
    # Now every header must be one of the template's own headers (case and
    # spacing ignored), and the four mandatory ones must all be present.
    # Columns may be left out or reordered; foreign columns may not.
    # ------------------------------------------------------------------
    _check_template_headers(df)
    mapping = _build_reverse_map(df.columns)

    # Blank lines Excel keeps at the end of a sheet are not records.
    df = df.replace(r"^\s*$", float("nan"), regex=True).dropna(how="all")
    if df.empty:
        raise ValueError(
            "Malformed records — the uploaded file has the template's header row but "
            "no student records. Add one student per row under the header and upload again.")

    # ------------------------------------------------------------------
    # NO CAPACITY LIMIT.
    #
    # Uploads used to be rejected outright when the sheet held more rows than
    # the institute's recorded strength, and rejected again when strength was
    # blank. Both refused the whole file over a number the institute types in
    # by hand on its own profile — so a stale figure blocked real students.
    # Strength is now a reported statistic, not a gate.
    #
    # NOTHING IS ALL-OR-NOTHING ANY MORE EITHER.
    # The old scan collected every malformed row and then imported ZERO. One
    # blank email in a sheet of 400 meant nobody was registered. Each row is
    # now judged on its own: good rows import, bad rows are skipped with a
    # reason, and the caller is told exactly which.
    # ------------------------------------------------------------------

    # ------------------------------------------------------------------
    # Everything already on the platform, fetched ONCE.
    #
    # The per-row queries this replaces were the quiet third of the upload
    # cost: correct, but a network round trip each, repeated per student.
    # Two SELECTs up front answer the same questions for the whole sheet.
    # ------------------------------------------------------------------
    # Dicts, not sets: value = who already holds that email / mobile, so a
    # rejected row can say "email X already belongs to <name>" instead of a
    # bare "already registered" the institute has to puzzle out.
    def _who(first, last, fallback):
        return (f"{first or ''} {last or ''}").strip() or fallback

    existing_emails = {
        (e or "").strip().lower(): _who(f, l, e)
        for (e, f, l) in db.query(models.User.email, models.JobSeeker.first_name,
                                  models.JobSeeker.last_name)
                           .outerjoin(models.JobSeeker, models.JobSeeker.user_id == models.User.id)
                           .filter(models.User.role == models.ROLE_JOBSEEKER).all()
    }
    existing_phones = {
        _phone_key(p): _who(f, l, "another student")
        for (p, f, l) in db.query(models.JobSeeker.phone, models.JobSeeker.first_name,
                                  models.JobSeeker.last_name).all() if p
    }

    # ------------------------------------------------------------------
    # Passwords are NOT hashed inside the request.
    #
    # Render's free instance has 0.1 CPU, where one bcrypt hash takes ~0.7 s.
    # A 100-row sheet spent over a minute hashing while the request held the
    # connection open; the instance stopped answering its health check, was
    # restarted, and the browser reported "Failed to fetch". (The preview
    # call hashed every row too, despite writing nothing.)
    #
    # Users are now stored with PENDING_PASSWORD_HASH — which can never
    # verify — and finalize_bulk_credentials() hashes the real password and
    # emails it after the response has gone out. A student cannot log in
    # before their credentials email arrives anyway.
    # ------------------------------------------------------------------

    # A list subclass, because a plain list cannot carry an attribute —
    # `results.pending_emails = [...]` raises AttributeError at runtime.
    # Subclassing keeps every existing caller working: it IS a list, so
    # len(), iteration and indexing are unchanged.
    # Collected during the loop, written in two statements after it.
    pending_users: list = []
    pending_seekers: list = []

    results = _Results()
    # Filled during the loop, drained by the caller after the response goes
    # out. A list, not a background thread started here, so the caller stays
    # in control of when (and whether) mail is sent.
    pending_emails: list[tuple] = []

    def duplicate(name, why, email=None, kind="existing", row_no=None):
        """Record a duplicate — or refuse the whole sheet.

        All three duplicate paths (already in this sheet, email already
        registered, mobile already registered) go through here, so the
        institute's choice applies to every one of them. The first version
        checked the policy in only one branch, and a row caught by either of
        the other two slipped past it — which the test caught.
        """
        if not skip_duplicates and not dry_run:
            raise ValueError(
                f"'{email or name}' is already registered, and you chose to correct "
                f"the sheet rather than skip duplicates. Nothing was imported.")
        # kind: "existing" = this exact student was uploaded before;
        #       "conflict" = a different person whose email or mobile is
        #       already taken (usually a copy-pasted row not fully edited).
        results.append({"row": name, "status": why, "outcome": "duplicate",
                        "kind": kind, "row_no": row_no,
                        "email": email, "user_id": email, "password": None})

    def skip(name, why, email=None, row_no=None):
        results.append({"row": name, "status": f"skipped — {why}", "outcome": "skipped",
                        "kind": "malformed", "row_no": row_no,
                        "email": email, "user_id": None, "password": None})

    # Emails / mobiles already used by an EARLIER row of this same sheet.
    # Kept apart from the platform lookups so the institute is told which
    # rows repeat inside the file and which students were registered before.
    sheet_emails: dict = {}
    sheet_phones: dict = {}

    for idx, row in df.iterrows():
        # Spreadsheet row number as the institute sees it (header is row 1).
        row_no = int(idx) + 2
        email = (_get(row, mapping, "email") or "").strip()
        first = (_get(row, mapping, "first_name") or "").strip()
        last = (_get(row, mapping, "last_name") or "").strip()
        phone_val = _clean_phone(_get(row, mapping, "phone"))
        display_name = f"{first} {last}".strip() or email or f"Row {row_no}"

        # --- the four mandatory fields --------------------------------------
        # First name, last name, email and mobile. A record missing any of
        # them is malformed and skipped — never fatal, so every other row
        # still imports. Everything else (skills, location, …) is optional.
        missing = []
        if not first:     missing.append("first name")
        if not last:      missing.append("last name")
        if not email:     missing.append("email")
        if not phone_val: missing.append("mobile number")
        if missing:
            skip(display_name, "empty/malformed record — missing " + ", ".join(missing),
                 email or None, row_no)
            continue

        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
            skip(display_name, f"malformed record — '{email}' is not a valid email address",
                 email, row_no)
            continue
        phone_key = _phone_key(phone_val)
        if not re.fullmatch(r"[\d+\-\s()]{6,20}", phone_val) or len(phone_key) < 10:
            skip(display_name, f"malformed record — '{phone_val}' is not a valid mobile number",
                 email, row_no)
            continue

        # --- repeated inside this sheet --------------------------------------
        email_key = email.lower()
        if email_key in sheet_emails or phone_key in sheet_phones:
            first_row = sheet_emails.get(email_key) or sheet_phones.get(phone_key)
            what = "email" if email_key in sheet_emails else "mobile number"
            duplicate(display_name,
                      f"duplicate in this file — same {what} as row {first_row}",
                      email, kind="in_file", row_no=row_no)
            continue
        sheet_emails[email_key] = row_no
        sheet_phones[phone_key] = row_no

        # --- already registered on the platform ------------------------------
        # Matched on EITHER email or mobile, against job seekers only (an
        # address may legitimately also belong to a recruiter account).
        # Looked up in the dicts loaded once above, not with a query per row.
        if email_key in existing_emails:
            duplicate(display_name,
                      f"already registered — email {email} belongs to {existing_emails[email_key]}",
                      email, kind="registered", row_no=row_no)
            continue
        if phone_key in existing_phones:
            duplicate(display_name,
                      f"already registered — mobile {phone_val} belongs to {existing_phones[phone_key]}",
                      email, kind="registered", row_no=row_no)
            continue

        # A dry run stops here: everything above is validation, everything
        # below writes. Counting a row as "would be created" without creating
        # it is what lets the institute decide about duplicates first.
        if dry_run:
            results.append({"row": display_name, "status": "will be created",
                            "outcome": "created", "email": email,
                            "user_id": email, "password": None})
            continue

        # --- create user with generated credentials ---
        password = generate_password()
        user = models.User(
            email=email,
            password_hash=PENDING_PASSWORD_HASH,
            role=models.ROLE_JOBSEEKER,
            must_change_password=True,
        )
        db.add(user)
        # NOT flushed here.
        #
        # A flush is a round trip to the database. On Supabase that is a
        # network hop — two per student, 228 for a 114-row sheet, 9-18
        # seconds of pure waiting that never shows up when testing against a
        # local SQLite file. The user rows are flushed together after the
        # loop, which is where their ids come from.
        pending_users.append(user)

        # --- build a single education row from the flat columns present ---
        education = []
        degree = _get(row, mapping, "degree")
        if degree or _get(row, mapping, "institute"):
            education.append({
                "level": "Bachelor",
                "degree": degree,
                "branch": _get(row, mapping, "branch"),
                "institute": _get(row, mapping, "institute") or institute.name,
                "location": _get(row, mapping, "location"),
                "year_of_passing": _get(row, mapping, "year_of_passing"),
                "percentage": _get(row, mapping, "percentage"),
            })

        # Previous experience, when the sheet provides it
        experience = []
        if _get(row, mapping, "previous_company") or _get(row, mapping, "previous_role"):
            experience.append({
                "company": _get(row, mapping, "previous_company"),
                "role": _get(row, mapping, "previous_role"),
                "years": _get(row, mapping, "previous_duration") or _get(row, mapping, "total_experience"),
                "description": "",
            })

        address_parts = [_get(row, mapping, "address"), _get(row, mapping, "city"),
                         _get(row, mapping, "district"), _get(row, mapping, "state"),
                         _get(row, mapping, "pincode")]
        full_address = ", ".join(p for p in address_parts if p)

        seeker = models.JobSeeker(
            # None at this point — the user has not been flushed yet, so it
            # has no id. Set for real after the batch flush below. Left here
            # so the constructor still names every column it fills.
            user_id=None,
            institute_id=institute.id,
            experience=experience,
            headline=_get(row, mapping, "headline"),
            total_experience=_get(row, mapping, "total_experience"),
            expected_salary=_get(row, mapping, "expected_salary"),
            availability=_get(row, mapping, "availability"),
            additional_info=(f"Address: {full_address}" if full_address else None),
            profile_type=("worker" if not _get(row, mapping, "degree") else "professional"),
            first_name=first,
            last_name=last,
            email=email,
            phone=phone_val,
            # Excel dates read as text carry a midnight time — drop it.
            dob=re.sub(r"\s00:00:00$", "", _get(row, mapping, "dob") or "") or None,
            gender=_get(row, mapping, "gender"),
            location=_get(row, mapping, "location"),
            city=_get(row, mapping, "city"),
            state=_get(row, mapping, "state"),
            career_objective=_get(row, mapping, "career_objective"),
            key_skills=_split_list(row.get(mapping.get("key_skills"))) if "key_skills" in mapping else [],
            education=education,
            certifications=_split_list(row.get(mapping.get("certifications"))) if "certifications" in mapping else [],
            languages=_split_list(row.get(mapping.get("languages"))) if "languages" in mapping else [],
            resume_template="classic",
            # Institute uploads are live immediately — never in the admin
            # approval queue (that queue only lists self-registrations).
            approval_status="approved",
            registration_source="institute",
        )
        # Held, not added: seeker.user_id needs an id that does not exist
        # until the users are flushed below.
        pending_seekers.append((user, seeker))

        # --- credentials email: QUEUED, not sent here ---
        #
        # This was a live HTTPS call to the mail provider per student, inside
        # the loop, with the browser waiting: ~0.6 s each, ~70 s on a 114-row
        # sheet. That alone pushed the request past Render's gateway timeout,
        # which is what surfaced in the UI as "Failed to fetch" — the import
        # was still running server-side, with nothing left to reply to.
        #
        # The institute does not need to wait for anyone's inbox. The caller
        # drains this queue after responding.
        pending_emails.append((user, email, display_name, password))

        results.append({"row": display_name, "status": "created", "outcome": "created",
                        "email": email, "user_id": email, "password": password})

    # One flush for every user, then one for every seeker — two round trips
    # for the whole sheet instead of two per student.
    if pending_users:
        db.flush()                       # assigns every pending user.id at once
        for user, seeker in pending_seekers:
            seeker.user_id = user.id
            db.add(seeker)
        db.flush()

    # User ids exist now (flushed above); read them before commit expires the objects.
    queued = [(u.id, email, name, password) for u, email, name, password in pending_emails]
    db.commit()
    # Attached to the list rather than returned separately so every existing
    # caller — including the dry-run path — keeps working unchanged.
    results.pending_emails = queued                  # type: ignore[attr-defined]
    return results


# Stored on bulk-created users until their real hash is written. Not a valid
# bcrypt hash, so verify_password() returns False for it — nobody can log in
# with any password while it is in place.
PENDING_PASSWORD_HASH = "!pending-bulk-upload"


def finalize_bulk_credentials(queued: list) -> None:
    """Hash each bulk-created student's password, then email it.

    Runs as a background task after the upload response has been sent, with
    its own DB session. Each student is committed before their email goes
    out, so whoever receives credentials can log in with them. One failure
    never stops the rest of the batch.
    """
    import logging
    from .database import SessionLocal
    log = logging.getLogger(__name__)
    rounds = int(getattr(settings, "BULK_BCRYPT_ROUNDS", 10) or 10)
    db = SessionLocal()
    try:
        for user_id, email, name, password in queued:
            try:
                # Only replace the placeholder: if the student already reset
                # their password some other way, keep what they chose.
                updated = (db.query(models.User)
                             .filter(models.User.id == user_id,
                                     models.User.password_hash == PENDING_PASSWORD_HASH)
                             .update({models.User.password_hash:
                                      hash_password(password, rounds=rounds)},
                                     synchronize_session=False))
                db.commit()
            except Exception as e:
                db.rollback()
                log.warning("Setting password for %s failed: %s", email, e)
                continue
            if not updated:
                continue
            try:
                send_credentials_email(email, name, email, password)
            except Exception as e:
                log.warning("Credential email to %s failed: %s", email, e)
    finally:
        db.close()


def build_template_workbook() -> bytes:
    """Build the upload template with openpyxl directly.

    pandas' default writer produces a minimal workbook that Excel 2010 opens but
    newer versions can flag. Writing it explicitly — with a styled header row,
    sized columns, a frozen pane and an Instructions sheet — produces a file every
    Excel version accepts.
    """
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
    from openpyxl.utils import get_column_letter

    df = sample_template_dataframe()
    headers = list(df.columns)

    wb = Workbook()
    ws = wb.active
    ws.title = "Students"

    head_fill = PatternFill("solid", fgColor="10256B")
    head_font = Font(color="FFFFFF", bold=True, size=11)
    thin = Side(style="thin", color="D5DBE8")
    border = Border(left=thin, right=thin, top=thin, bottom=thin)

    for col, name in enumerate(headers, start=1):
        cell = ws.cell(row=1, column=col, value=name)
        cell.fill = head_fill
        cell.font = head_font
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = border
        ws.column_dimensions[get_column_letter(col)].width = max(14, min(len(name) + 6, 34))

    # one filled-in example row so the expected format is obvious
    for col, name in enumerate(headers, start=1):
        c = ws.cell(row=2, column=col, value=df.iloc[0][name])
        c.border = border
        c.alignment = Alignment(vertical="center")

    ws.row_dimensions[1].height = 30
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = f"A1:{get_column_letter(len(headers))}1"

    info = wb.create_sheet("Instructions")
    lines = [
        ("JobBay — student upload template", True),
        ("", False),
        ("1. Row 2 is a filled-in example. Replace it with your first student.", False),
        ("2. First Name, Last Name, Email and Phone are required for every student.", False),
        ("   Email becomes the student's User ID. Rows missing any of them are skipped.", False),
        ("3. Every other column is optional. Leave blanks where you don't have data.", False),
        ("4. Don't rename the headers in row 1 or add columns of your own —", False),
        ("   a sheet that doesn't match this template is rejected.", False),
        ("5. Rows whose email or mobile repeats, or is already registered, are skipped.", False),
        ("6. Save as .xlsx and upload it on the Data upload page.", False),
        ("", False),
        ("Each student is emailed their User ID and a generated password.", False),
    ]
    for i, (text, bold) in enumerate(lines, start=1):
        c = info.cell(row=i, column=1, value=text)
        if bold:
            c.font = Font(bold=True, size=13, color="10256B")
    info.column_dimensions["A"].width = 90

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def sample_template_dataframe() -> pd.DataFrame:
    """The blank template institutes can download and fill in.

    Every column is optional except Email — whatever is present gets mapped onto
    the resume, and anything missing the student can add later.
    """
    return pd.DataFrame([{
        "First Name": "Ramesh",
        "Last Name": "Kumar",
        "Email": "ramesh.kumar@example.com",
        "Phone": "9000000001",
        "DOB": "2001-05-14",
        "Gender": "Male",
        "Location": "Hyderabad",
        "City": "Hyderabad",
        "State": "Telangana",
        "Degree": "B.Tech",
        "Branch": "Mechanical",
        "Institute": "Coco Soft Institute",
        "Year of Passing": "2024",
        "Percentage": "72",
        "Key Skills": "AutoCAD, SolidWorks, Automobile Design",
        "Career Objective": "Seeking a trainee mechanical engineer role.",
        "Certifications": "CAD Certified",
        "Languages": "English, Telugu, Hindi",
        "Address": "12-3-45, Ashok Nagar",
        "District": "Hyderabad",
        "Pincode": "500001",
        "Total Experience": "2 years",
        "Previous Company": "ABC Engineering Works",
        "Previous Role": "Junior Draughtsman",
        "Duration": "2022 - 2024",
        "Current Salary": "18000",
        "Expected Salary": "25000",
        "Availability": "Immediate",
        "Headline": "Mechanical draughtsman with CAD experience",
    }])

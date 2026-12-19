"""Remove everything the automated test pipeline (e2e/) created — nothing else.

Test data is recognised only by markers the pipeline always uses:
  * names/titles starting "[E2E "  — jobs, ads/banners, institute locations
    and courses (+ their applications, saved jobs, views, alerts, ad stats)
  * accounts whose email starts "support+e2e-" — job seekers, institutes,
    recruiters and managers the tests create (+ their profiles and
    everything attached to them)
  * notifications / emails that mention the above
  * the pipeline's own upload-sheet names
  * institute download history and the test recruiter's plan changes made
    while the pipeline was running (the time window of the run's own
    [E2E] records, padded by 30 minutes)

Everything else in the database is left untouched.

DRY RUN BY DEFAULT — prints what it would delete and changes nothing:
    python cleanup_e2e_data.py
Delete for real:
    python cleanup_e2e_data.py --yes
"""
from __future__ import annotations

import sys
from datetime import timedelta

from sqlalchemy import or_

from app import models
from app.database import SessionLocal

TEST_EMAIL_LIKE = "support+e2e-%"
TAG_LIKE = "[E2E %"                 # titles/names created by the pipeline
MENTION_LIKE = "%[E2E %"           # text that mentions such a record
NAME_LIKE = "%E2E %"               # display names of test accounts ("E2E Jobseeker")
TEST_SHEETS = ("setup-jobseeker.csv", "ui-template-upload.csv", "api-edge-cases.csv")
PIPELINE_ACCOUNTS = ("institute@jobbay.com", "recruiter@jobbay.com")


def _ids(rows):
    return [r.id for r in rows] or [-1]


def collect(db):
    M = models

    # --- test accounts and the profiles behind them -------------------------
    users = db.query(M.User).filter(M.User.email.like(TEST_EMAIL_LIKE)).all()
    user_ids = _ids(users)
    seekers = db.query(M.JobSeeker).filter(
        or_(M.JobSeeker.user_id.in_(user_ids), M.JobSeeker.email.like(TEST_EMAIL_LIKE))).all()
    seeker_ids = _ids(seekers)
    test_insts = db.query(M.Institute).filter(M.Institute.user_id.in_(user_ids)).all()
    inst_ids = _ids(test_insts)
    test_ents = db.query(M.Enterprise).filter(M.Enterprise.user_id.in_(user_ids)).all()
    ent_ids = _ids(test_ents)

    # --- tagged records -------------------------------------------------------
    jobs = db.query(M.Job).filter(or_(
        M.Job.title.like(TAG_LIKE), M.Job.posted_by_user_id.in_(user_ids),
        M.Job.institute_id.in_(inst_ids), M.Job.enterprise_id.in_(ent_ids))).all()
    job_ids = _ids(jobs)
    banners = db.query(M.Banner).filter(or_(
        M.Banner.title.like(TAG_LIKE), M.Banner.posted_by_user_id.in_(user_ids))).all()
    banner_ids = _ids(banners)
    locations = db.query(M.InstituteLocation).filter(or_(
        M.InstituteLocation.name.like(TAG_LIKE), M.InstituteLocation.institute_id.in_(inst_ids))).all()
    loc_ids = _ids(locations)

    # The window the pipeline ran in, from its own records.
    stamps = [x.created_at for x in list(jobs) + list(users) + list(banners)
              if getattr(x, "created_at", None)]
    window = (min(stamps) - timedelta(minutes=30), max(stamps) + timedelta(minutes=30)) if stamps else None

    inst_user = db.query(M.User).filter(M.User.email == PIPELINE_ACCOUNTS[0]).first()
    rec_user = db.query(M.User).filter(M.User.email == PIPELINE_ACCOUNTS[1]).first()

    # Children first, parents last (Postgres enforces foreign keys).
    q = {}
    q["Applications"] = db.query(M.Application).filter(
        or_(M.Application.job_id.in_(job_ids), M.Application.jobseeker_id.in_(seeker_ids)))
    q["Saved jobs"] = db.query(M.SavedJob).filter(
        or_(M.SavedJob.job_id.in_(job_ids), M.SavedJob.jobseeker_id.in_(seeker_ids)))
    q["Profile views"] = db.query(M.ProfileView).filter(
        or_(M.ProfileView.jobseeker_id.in_(seeker_ids), M.ProfileView.viewer_user_id.in_(user_ids)))
    q["Notifications"] = db.query(M.Notification).filter(or_(
        M.Notification.user_id.in_(user_ids),
        M.Notification.title.like(MENTION_LIKE), M.Notification.body.like(MENTION_LIKE),
        M.Notification.title.like(NAME_LIKE), M.Notification.body.like(NAME_LIKE),
        M.Notification.body.like("%support+e2e-%")))
    q["Messages"] = db.query(M.Message).filter(or_(
        M.Message.sender_user_id.in_(user_ids), M.Message.recipient_user_id.in_(user_ids),
        M.Message.body.like(MENTION_LIKE)))
    q["Blocks"] = db.query(M.Block).filter(
        or_(M.Block.blocker_user_id.in_(user_ids), M.Block.blocked_user_id.in_(user_ids)))
    q["Password reset tokens"] = db.query(M.PasswordResetToken).filter(M.PasswordResetToken.user_id.in_(user_ids))
    q["Media assets"] = db.query(M.MediaAsset).filter(M.MediaAsset.owner_user_id.in_(user_ids))
    q["Ad statistics"] = db.query(M.BannerEvent).filter(M.BannerEvent.banner_id.in_(banner_ids))
    q["Ads / banners [E2E]"] = db.query(M.Banner).filter(M.Banner.id.in_(banner_ids))
    # Payment orders the pipeline opened (it never completes a payment, so these
    # are never PAID). Removed before subscriptions: a paid order references one.
    pay_filter = [M.PaymentOrder.user_id.in_(user_ids)]
    if rec_user and window:
        pay_filter.append((M.PaymentOrder.user_id == rec_user.id)
                          & (M.PaymentOrder.status != "PAID")
                          & M.PaymentOrder.created_at.between(*window))
    pay_orders = [o.order_id for o in db.query(M.PaymentOrder.order_id).filter(or_(*pay_filter)).all()]
    q["Payment webhook log (test)"] = db.query(M.PaymentEvent).filter(or_(
        M.PaymentEvent.order_id.in_(pay_orders), M.PaymentEvent.order_id.like("E2E%")))
    q["Payment orders (test, unpaid)"] = db.query(M.PaymentOrder).filter(M.PaymentOrder.order_id.in_(pay_orders))
    q["Subscriptions (test accounts)"] = db.query(M.Subscription).filter(M.Subscription.user_id.in_(user_ids))
    q["Email log"] = db.query(M.EmailLog).filter(or_(
        M.EmailLog.to_email.like(TEST_EMAIL_LIKE), M.EmailLog.subject.like(MENTION_LIKE)))
    q["OTP codes"] = db.query(M.OtpCode).filter(M.OtpCode.target.like(TEST_EMAIL_LIKE))
    q["Institute courses [E2E]"] = db.query(M.InstituteCourse).filter(or_(
        M.InstituteCourse.name.like(TAG_LIKE), M.InstituteCourse.institute_id.in_(inst_ids),
        M.InstituteCourse.location_id.in_(loc_ids)))
    q["Institute locations [E2E]"] = db.query(M.InstituteLocation).filter(M.InstituteLocation.id.in_(loc_ids))
    q["Upload history (test accounts)"] = db.query(M.UploadBatch).filter(M.UploadBatch.institute_id.in_(inst_ids))
    q["Download history (test accounts)"] = db.query(M.InstituteDownloadLog).filter(
        M.InstituteDownloadLog.institute_id.in_(inst_ids))
    if inst_user:
        q["Institute upload history (test sheets)"] = db.query(M.UploadBatch).filter(
            M.UploadBatch.uploaded_by_user_id == inst_user.id, M.UploadBatch.filename.in_(TEST_SHEETS))
        if window:
            q["Institute download history (during test runs)"] = db.query(M.InstituteDownloadLog).filter(
                M.InstituteDownloadLog.user_id == inst_user.id,
                M.InstituteDownloadLog.downloaded_at.between(*window))
    if rec_user and window:
        q["Recruiter plan changes (made by the pipeline)"] = db.query(M.Subscription).filter(
            M.Subscription.user_id == rec_user.id, M.Subscription.created_at.between(*window))
    q["Jobs [E2E]"] = db.query(M.Job).filter(M.Job.id.in_(job_ids))
    q["Job seeker profiles (test)"] = db.query(M.JobSeeker).filter(M.JobSeeker.id.in_(seeker_ids))
    q["Institute profiles (test)"] = db.query(M.Institute).filter(M.Institute.id.in_(inst_ids))
    q["Recruiter profiles (test)"] = db.query(M.Enterprise).filter(M.Enterprise.id.in_(ent_ids))
    q["User accounts (test)"] = db.query(M.User).filter(M.User.id.in_(user_ids))
    return q, window, users, jobs


def restore_recruiter_plan(db):
    """If the pipeline's plan changes cancelled the recruiter's own earlier
    plan, re-activate the most recent one so the account is as it was."""
    M = models
    rec = db.query(M.User).filter(M.User.email == PIPELINE_ACCOUNTS[1]).first()
    if not rec:
        return 0
    if db.query(M.Subscription).filter_by(user_id=rec.id, status="active").count():
        return 0
    prev = (db.query(M.Subscription).filter_by(user_id=rec.id, status="cancelled")
            .order_by(M.Subscription.created_at.desc()).first())
    if prev:
        prev.status = "active"
        return 1
    return 0


def main() -> int:
    really = "--yes" in sys.argv
    db = SessionLocal()
    try:
        queries, window, users, jobs = collect(db)
        print("\nTest-pipeline data found" + (f" (runs between {window[0]:%d %b %H:%M} and {window[1]:%d %b %H:%M} UTC)" if window else "") + ":\n")
        total = 0
        counts = {}
        for label, query in queries.items():
            counts[label] = query.count()
            total += counts[label]
        for label, n in counts.items():
            if n or not really:
                print(f"  {label:<52} {n:>5}")
        print(f"\n  {'TOTAL':<52} {total:>5}")
        print("  Accounts:", ", ".join(u.email for u in users) or "none")
        print("  Jobs:", len(jobs))

        if not really:
            print("\nDry run - nothing deleted. Run with --yes to delete exactly the rows above.")
            return 0
        for label, query in queries.items():
            if counts[label]:
                n = query.delete(synchronize_session=False)
                print(f"  deleted {n:>5}  {label}")
        restored = restore_recruiter_plan(db)
        if restored:
            print("  restored the recruiter's previous plan")
        db.commit()
        print("\nDone. Only test-pipeline data was removed.")
        return 0
    except Exception as e:
        db.rollback()
        print(f"\nStopped, nothing deleted: {type(e).__name__}: {str(e).splitlines()[0][:300]}")
        return 1
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())

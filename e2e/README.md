# JobBay automated tests

Browser + API tests for the whole portal: public website, all four portals
(admin, recruiter, institute, job seeker), journeys that cross portals, and
access control. They run against the **deployed** site.

This folder is separate from the service. Render builds only `frontend/` and
`backend/`, so nothing here is ever built, deployed or shipped to users.

## What gets tested

Every feature except self-registration with email OTP and forgot-password
(both need a real inbox). Each feature is checked twice: through the API
(does it work, are bad inputs refused) and on screen (can a person do it).

| Area | Folder | What is covered |
|---|---|---|
| Sign-in & test accounts | `tests/00-setup` | All 4 logins; test job seeker created if missing; test recruiter on Unlimited |
| Backend (API) | `tests/01-api` | Health & public data; login rules; job seeker: every profile section, resume file, designs, saved jobs, apply/withdraw, search filters; recruiter: profile, post/edit/close/reopen jobs, required fields, hiring pipeline statuses, candidate search, resume views, ads; institute: profile, locations, courses, students, export, history, ads; admin: reports, lists, add accounts, approve/reject, password reset, plans, managers; messages, blocking, notifications; institute upload rules |
| Public website | `tests/02-public` | Every public page, header menu, About Us, Contact, registration form validation, login page, Stella |
| Admin portal | `tests/03-admin` | Every menu page, registrations tabs & filters, add-account forms, managers, subscriptions |
| Recruiter portal | `tests/04-recruiter` | Every menu page; posting a job through the form; Modify, Close, Reopen, Responses; changing an applicant's status; candidate search & resume; profile edit; messages; ads page |
| Institute portal | `tests/05-institute` | Every menu page; template download; wrong/malformed/duplicate uploads; profile edit; add location; publish a scroller ad |
| Job seeker portal | `tests/06-jobseeker` | Every menu page; editing profile sections; 3-role limit; word limits; resume upload; one-page resume; designs; save job; My Applications; Who Viewed Me; messages; notifications |
| End-to-end journeys | `tests/07-flows` | Recruiter posts → seeker finds & applies → recruiter sees applicant → job closed |
| Access control & business rules | `tests/08-security` | Each role kept out of other portals/APIs; paid plans need payment; can't touch others' jobs/applications |
| Phone screens | `tests/09-mobile` | Public pages and all four portals on a phone: fit the screen, sign-in works |

Every page is also watched automatically: a JavaScript error, a server error
(5xx) or a broken image fails the test that opened it.

## Run it on your computer

```bash
cd e2e
npm install
npx playwright install chromium
cp .env.example .env          # then fill in the passwords
npx playwright test           # everything (~25 min)
npx playwright test --project=recruiter   # one area only
npx playwright show-report reports/html   # open the report
```

## Reading the results

- **`reports/summary.md`**: one line per test in plain English, ✅/❌, with the reason for any failure.
- **`reports/html/index.html`**: the full report. Click a test to see its steps, screenshots, video (on failure) and the sample files it used.
- **`reports/sample-files/`**: every sample file the run created (Excel/CSV sheets, wrong-format files).

On GitHub, the same summary appears on the run's **Summary** page, and the full
report is the **e2e-report** download at the bottom of the run.

## Test data is removed automatically

At the end of every run the pipeline deletes everything it created, and only
that. Data people entered by hand is never touched.

1. Through the API: test jobs are closed and test ads deleted.
2. In the database: `backend/cleanup_e2e_data.py --yes` deletes the test jobs,
   test accounts (`support+e2e-…@jobbay.in`), their applications, the job
   alerts the test jobs sent, the test upload/download history and the
   Unlimited plan the run gave the test recruiter.

Test data is recognised only by the pipeline's own markers: job titles
starting `[E2E `, emails starting `support+e2e-`, its sheet names, and the
time window of the run. The report's last section, **🧹 Test data clean-up**,
lists exactly what was deleted.

Step 2 needs database access: `backend/.env` on your computer, or the
`E2E_DATABASE_URL` secret on GitHub. Without it, step 1 still runs and the
report warns that the full clean-up was skipped. Run it by hand with:

```bash
cd backend
python cleanup_e2e_data.py          # shows what it would delete
python cleanup_e2e_data.py --yes    # deletes it
```

## GitHub Actions

Workflow: `.github/workflows/e2e-tests.yml`. It runs on every push to `main`
(after waiting 8 minutes for Render to deploy), nightly at 02:00 IST, and on
demand from **Actions → E2E tests → Run workflow**.

Add these repository secrets under **Settings → Secrets and variables → Actions**:

| Secret | Value |
|---|---|
| `E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD` | admin login |
| `E2E_RECRUITER_EMAIL` / `E2E_RECRUITER_PASSWORD` | recruiter login |
| `E2E_INSTITUTE_EMAIL` / `E2E_INSTITUTE_PASSWORD` | institute login |
| `E2E_JOBSEEKER_EMAIL` / `E2E_JOBSEEKER_PASSWORD` | test job seeker (created automatically) |
| `E2E_DATABASE_URL` | same value as `DATABASE_URL` on Render — lets the run delete its test data |
| `E2E_BASE_URL`, `E2E_API_URL`, `E2E_MAILBOX` | optional; default to jobbay.in |

## Notes

- Runs as CommonJS on purpose: Playwright's ES-module mode hangs on Node 24.
  Files still use `import` syntax, which Playwright converts.
- Login emails are case-sensitive on the server: keep them lowercase.

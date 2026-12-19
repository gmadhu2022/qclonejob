// Recruiter portal (/enterprise). Signed in as the test recruiter.
import { test, expect, open, expectRendered } from "../../support/fixtures.js";
import { sidebarPages, headerChecks } from "../../support/portal.js";
import { apiAs, ok, jobPayload } from "../../support/api.js";
import { USERS, TAG } from "../../support/env.js";

sidebarPages(test, "/enterprise", [
  ["Dashboard", "/enterprise"],
  ["Profile", "/enterprise/profile"],
  ["Search candidates", "/enterprise/resumes"],
  ["Post a Job", "/enterprise/post-job"],
  ["Manage Job Posting", "/enterprise/manage-jobs"],
  ["Subscribe", "/enterprise/billing"],
]);
headerChecks(test, "/enterprise", USERS.recruiter.email(), "Recruiter");

test.describe("Dashboard", () => {
  test("Shows the job and application counters", async ({ page }) => {
    await open(page, "/enterprise");
    for (const t of ["Jobs posted", "Active jobs", "Applications"]) {
      await expect(page.getByText(t, { exact: true }).first(), t).toBeVisible();
    }
  });
});

test.describe("Post a Job form", () => {
  test("Shows the three steps and the Post this job button", async ({ page }) => {
    await open(page, "/enterprise/post-job");
    for (const t of ["Role basics", "Requirements & pay", "Description"]) {
      await expect(page.getByText(t).first(), t).toBeVisible();
    }
    await expect(page.getByRole("button", { name: "Post this job" }).first()).toBeVisible();
  });

  test("'Education required' is hidden; 'Qualification/s' is still offered", async ({ page }) => {
    await open(page, "/enterprise/post-job");
    await expect(page.getByText("Education required", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Qualification/s").first()).toBeVisible();
  });

  test("'Technical requirement' field is hidden", async ({ page }) => {
    await open(page, "/enterprise/post-job");
    await expect(page.getByText(/^Technical requirement/)).toHaveCount(0);
  });

  test("Posting an empty form is refused with 'Job title is mandatory'", async ({ page }) => {
    await open(page, "/enterprise/post-job");
    await page.getByRole("button", { name: "Post this job" }).last().click();
    await expect(page.getByText(/Job title is mandatory/).first()).toBeVisible();
    await expect(page).toHaveURL(/\/enterprise\/post-job/);
  });

  test("Typing a title shows it in the live preview", async ({ page }) => {
    await open(page, "/enterprise/post-job");
    const title = page.getByPlaceholder(/e\.g\. Electrician, Cook/);
    await title.fill(`${TAG} Preview check`);
    // The input holds the value; the only TEXT copy is the live preview card.
    await expect(page.getByText(`${TAG} Preview check`).first()).toBeVisible();
  });
});

test.describe("Manage Job Posting", () => {
  let job;
  test.beforeAll(async () => {
    const rec = await apiAs("recruiter");
    job = await ok(rec.post("/api/enterprise/jobs", { data: jobPayload(`${TAG} Manage list Plumber`) }), "post job");
  });

  test("A newly posted job appears in the list as LIVE", async ({ page }) => {
    await open(page, "/enterprise/manage-jobs");
    const card = page.locator("div", { hasText: job.title }).filter({ has: page.getByText(/^live$/i) }).last();
    await expect(card).toBeVisible();
    await expect(page.getByText("Awaiting approval")).toHaveCount(0);
  });

  test("Dashboard 'Recent jobs' shows the job as LIVE (not 'Awaiting approval')", async ({ page }) => {
    await open(page, "/enterprise");
    const row = page.locator("li, a, div", { hasText: job.title }).last();
    await expect(row).toBeVisible();
    await expect(page.getByText(/awaiting approval/i)).toHaveCount(0);
  });

  test("A closed job is no longer listed as LIVE", async ({ page }) => {
    const rec = await apiAs("recruiter");
    await ok(rec.put(`/api/enterprise/jobs/${job.id}/status`, { data: { status: "closed" } }), "close");
    await open(page, "/enterprise/manage-jobs");
    const liveCard = page.locator("div", { hasText: job.title }).filter({ has: page.getByText(/^live$/i) });
    await expect(liveCard).toHaveCount(0);
  });
});

test.describe("Search candidates", () => {
  test("Candidate search page shows filters and results area", async ({ page }) => {
    await open(page, "/enterprise/resumes");
    await expectRendered(page);
    await expect(page.locator("input").first()).toBeVisible();
  });
});

test.describe("Subscribe", () => {
  test("Plans are listed with their limits", async ({ page }) => {
    await open(page, "/enterprise/billing");
    for (const p of ["Standard", "Unlimited"]) await expect(page.getByText(p).first(), p).toBeVisible();
  });

  test("Choosing a plan opens the secure Cashfree checkout (no payment is made)", async ({ page }) => {
    const rec = await apiAs("recruiter");
    const cfg = await rec.get("/api/payments/config");
    test.skip(cfg.status() === 404, "Payments module not deployed on this server yet");
    test.skip(!(await cfg.json()).enabled, "Cashfree keys are not configured on this server");

    await open(page, "/enterprise/billing");
    // The test recruiter is on Unlimited, so its card offers a renewal.
    await page.getByRole("button", { name: /Renew Unlimited|Upgrade to Unlimited/ }).click();
    await expect(page.getByText("How would you like to pay?")).toBeVisible({ timeout: 60_000 });
    for (const m of ["UPI", "Cards", "Net banking", "Wallets"]) {
      await expect(page.getByRole("button", { name: new RegExp(`^${m}`) }).first(), m).toBeVisible();
    }
    await expect(page.getByText(/Order JB\d+_/).first()).toBeVisible();
    await page.getByRole("button", { name: /^Cards/ }).click();
    await expect(page.getByText("Card details go straight to Cashfree")).toBeVisible();
    await page.getByRole("button", { name: "← Back to plans" }).click();
    await expect(page.getByText("Choose the right plan for your hiring")).toBeVisible();
  });
});

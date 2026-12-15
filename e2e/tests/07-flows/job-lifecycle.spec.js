// A real hiring journey across three portals, in two browsers at once:
// recruiter posts → job seeker finds and applies → recruiter sees the
// applicant → recruiter closes the job → it disappears for job seekers.
import path from "node:path";
import { test, expect, open } from "../../support/fixtures.js";
import { apiAs, ok, jobPayload } from "../../support/api.js";
import { AUTH_DIR, TAG } from "../../support/env.js";

const state = (role) => path.join(AUTH_DIR, `${role}.json`);

test.describe.serial("Hiring journey: post → find → apply → review → close", () => {
  let job;

  test("1. Recruiter posts a job and it is LIVE straight away", async () => {
    const rec = await apiAs("recruiter");
    job = await ok(rec.post("/api/enterprise/jobs",
      { data: jobPayload(`${TAG} Journey Wireman`, { location: "Visakhapatnam" }) }), "post job");
    expect(job.status).toBe("active");
    expect(job.approval_status).toBe("approved");
  });

  test("2. Job seeker finds it in Find Jobs and applies", async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: state("jobseeker") });
    const page = await ctx.newPage();
    await open(page, "/jobseeker/jobs");
    await page.getByRole("button", { name: "Search", exact: true }).first().click();
    await page.getByPlaceholder("Enter skills, designation or company").fill(job.title);
    await page.getByRole("button", { name: /^search$/i }).last().click();
    const card = page.locator("article, li, div").filter({ hasText: job.title })
      .filter({ has: page.getByRole("button", { name: /^apply$/i }) }).last();
    await expect(card).toBeVisible({ timeout: 30_000 });
    await card.getByRole("button", { name: /^apply$/i }).click();
    const done = page.getByRole("dialog", { name: /application submitted successfully/i });
    await expect(done).toBeVisible({ timeout: 30_000 });
    await expect(done).toContainText(job.title);
    await done.getByRole("button", { name: "Done" }).click();
    await ctx.close();
  });

  test("3. The application shows in the job seeker's My Applications", async () => {
    const seeker = await apiAs("jobseeker");
    const apps = await ok(seeker.get("/api/jobseeker/applications"), "applications");
    const list = Array.isArray(apps) ? apps : apps.items || [];
    expect(list.some((a) => (a.job?.id ?? a.job_id) === job.id)).toBeTruthy();
  });

  test("4. Recruiter sees the applicant on that job", async () => {
    const rec = await apiAs("recruiter");
    const res = await ok(rec.get(`/api/enterprise/jobs/${job.id}/applicants`), "applicants");
    const applicants = res.applicants || res;
    expect(applicants.length).toBeGreaterThan(0);
  });

  test("5. Recruiter closes the job and job seekers can no longer find it", async () => {
    const rec = await apiAs("recruiter");
    await ok(rec.put(`/api/enterprise/jobs/${job.id}/status`, { data: { status: "closed" } }), "close");
    const seeker = await apiAs("jobseeker");
    const found = await ok(seeker.get(`/api/jobseeker/jobs?q=${encodeURIComponent(job.title)}`), "search");
    const list = Array.isArray(found) ? found : found.items || found.jobs || [];
    expect(list.map((j) => j.id)).not.toContain(job.id);
  });

  test("6. Job card updates right after applying and shows clean labels", async ({ browser }) => {
    const rec = await apiAs("recruiter");
    const j2 = await ok(rec.post("/api/enterprise/jobs",
      { data: jobPayload(`${TAG} Card labels Fitter`, { location: "Chennai" }) }), "post job");
    const ctx = await browser.newContext({ storageState: state("jobseeker") });
    const page = await ctx.newPage();
    try {
      await open(page, "/jobseeker/jobs");
      await page.getByRole("button", { name: "Search", exact: true }).first().click();
      await page.getByPlaceholder("Enter skills, designation or company").fill(j2.title);
      await page.getByRole("button", { name: /^search$/i }).last().click();
      const card = page.locator("article, li, div").filter({ hasText: j2.title })
        .filter({ has: page.getByRole("button", { name: /^apply$/i }) }).last();
      await expect(card).toBeVisible({ timeout: 30_000 });
      await expect.soft(card.getByText(/_time/i), "job card shows the raw value 'Full_time' instead of 'Full time'").toHaveCount(0);
      await expect.soft(card.getByText(/Shift\s+Shift/i), "job card repeats the word 'Shift' ('Day Shift Shift')").toHaveCount(0);
      await card.getByRole("button", { name: /^apply$/i }).click();
      await page.getByRole("dialog", { name: /application submitted successfully/i })
        .getByRole("button", { name: "Done" }).click();
      // Re-find the card by title only: the old locator required an "Apply" button.
      const after = page.locator("article, li, div").filter({ hasText: j2.title })
        .filter({ has: page.getByRole("button", { name: /^appl(y|ied)$/i }) }).last();
      await expect(after.getByRole("button", { name: /^applied$/i }),
        "after applying, the card should say 'Applied' — it still says 'Apply', so the seeker can apply twice").toBeVisible();
    } finally {
      await ctx.close();
      await rec.put(`/api/enterprise/jobs/${j2.id}/status`, { data: { status: "closed" } });
    }
  });
});

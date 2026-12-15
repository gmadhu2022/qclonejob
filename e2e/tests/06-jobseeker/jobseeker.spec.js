// Job seeker portal (/jobseeker). Signed in as the test job seeker.
import { test, expect, open, expectRendered, brokenImages } from "../../support/fixtures.js";
import { sidebarPages, headerChecks } from "../../support/portal.js";
import { apiAs, ok, jobPayload } from "../../support/api.js";
import { USERS, TAG } from "../../support/env.js";

sidebarPages(test, "/jobseeker", [
  ["Dashboard", "/jobseeker"],
  ["My Profile", "/jobseeker/profile"],
  ["Resume Design", "/jobseeker/templates"],
  ["Find Jobs", "/jobseeker/jobs"],
  ["My Applications", "/jobseeker/applied"],
  ["Who Viewed Me", "/jobseeker/views"],
  ["Messages", "/jobseeker/messages"],
]);
headerChecks(test, "/jobseeker", USERS.jobseeker.email(), "Job Seeker");

test.describe("Find jobs", () => {
  let job;
  test.beforeAll(async () => {
    const rec = await apiAs("recruiter");
    job = await ok(rec.post("/api/enterprise/jobs",
      { data: jobPayload(`${TAG} Seeker search Electrician`, { location: "Vijayawada" }) }), "post job");
  });
  test.afterAll(async () => {
    const rec = await apiAs("recruiter");
    await rec.put(`/api/enterprise/jobs/${job.id}/status`, { data: { status: "closed" } });
  });

  test("Tabs Recommended / Browse by sector / Search / Saved are shown", async ({ page }) => {
    await open(page, "/jobseeker/jobs");
    for (const t of ["Recommended", "Browse by sector", "Search", "Saved"]) {
      await expect(page.getByRole("button", { name: t, exact: true }).or(page.getByRole("tab", { name: t })).first(), t).toBeVisible();
    }
  });

  test("Keyword search finds a job the recruiter just posted (no approval wait)", async ({ page }) => {
    await open(page, "/jobseeker/jobs");
    await page.getByRole("button", { name: "Search", exact: true }).first().click();
    await page.getByPlaceholder("Enter skills, designation or company").fill(job.title);
    await page.getByRole("button", { name: /^search$/i }).last().click();
    await expect(page.getByText(job.title).first()).toBeVisible({ timeout: 30_000 });
  });

  test("A search with no matches says 'No jobs found'", async ({ page }) => {
    await open(page, "/jobseeker/jobs");
    await page.getByRole("button", { name: "Search", exact: true }).first().click();
    await page.getByPlaceholder("Enter skills, designation or company").fill("zzqxqzvw");
    await page.getByRole("button", { name: /^search$/i }).last().click();
    await expect(page.getByText(/no jobs found/i).first()).toBeVisible({ timeout: 30_000 });
  });
});

test.describe("My Profile — one-page resume limits", () => {
  test("Career objective stops at its word limit and shows the counter", async ({ page }) => {
    await open(page, "/jobseeker/profile");
    await page.getByRole("button", { name: /career objective/i }).first().click();
    const box = page.locator("textarea").first();
    await box.fill(Array.from({ length: 80 }, (_, i) => `word${i}`).join(" "));
    await expect(page.getByText(/^45 \/ 45 words/)).toBeVisible();
    const words = (await box.inputValue()).trim().split(/\s+/).length;
    expect(words, "career objective must be cut at 45 words").toBe(45);
  });

  test("Resume preview is exactly one A4 page", async ({ page }) => {
    await open(page, "/jobseeker/profile");
    const sheet = page.locator(".rs-wrap").first();
    await expect(sheet).toBeVisible();
    const box = await sheet.boundingBox();
    expect(Math.abs(box.height / box.width - 297 / 210), "A4 ratio").toBeLessThan(0.02);
  });
});

test.describe("Resume Design", () => {
  test("Template gallery lists designs and one is marked In use", async ({ page }) => {
    await open(page, "/jobseeker/templates");
    await expect(page.getByText(/resume designs/i).first()).toBeVisible();
    await expect(page.getByText(/in use/i).first()).toBeVisible();
  });
});

test.describe("Dashboard", () => {
  test("Dashboard opens with the job seeker's name or email", async ({ page }) => {
    await open(page, "/jobseeker");
    await expectRendered(page);
  });
});

test.describe("Images", () => {
  for (const p of ["/jobseeker", "/jobseeker/jobs"]) {
    test(`No broken images on ${p} (e.g. the Sponsored ad banner)`, async ({ page }) => {
      await open(page, p);
      expect(await brokenImages(page), "images that failed to load").toEqual([]);
    });
  }
});

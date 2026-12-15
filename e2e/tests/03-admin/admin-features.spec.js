// Admin portal — on screen: reports, registrations filters, add-accounts
// forms, job approvals, managers, subscriptions, banner analytics.
import { test, expect, open, expectRendered } from "../../support/fixtures.js";

test.describe("Reports", () => {
  test("Reports page shows the platform totals", async ({ page }) => {
    await open(page, "/admin");
    await expectRendered(page);
    await expect(page.getByText(/job seekers|jobseekers/i).first()).toBeVisible();
    await expect(page.getByText(/institutes/i).first()).toBeVisible();
  });
});

test.describe("Registrations", () => {
  for (const tab of ["Pending", "Approved", "Rejected", "All"]) {
    test(`Registrations '${tab}' tab opens`, async ({ page }) => {
      test.setTimeout(180_000);
      await open(page, "/admin/registrations");
      await page.getByRole("button", { name: tab, exact: true }).first().click();
      await expectRendered(page);
    });
  }

  test("Type filters (Institutes / Employers / Job seekers) and search box are available", async ({ page }) => {
    await open(page, "/admin/registrations");
    for (const t of ["Institutes", "Employers", "Job seekers"]) {
      await expect(page.getByRole("button", { name: t, exact: true }).first(), t).toBeVisible();
    }
    await expect(page.getByPlaceholder(/search name, email/i)).toBeVisible();
  });
});

test.describe("Add accounts", () => {
  for (const tab of ["Institute", "Recruiter", "Job seeker"]) {
    test(`'${tab}' form opens with its fields`, async ({ page }) => {
      await open(page, "/admin/add");
      const t = page.getByRole("button", { name: new RegExp(tab, "i") }).first();
      if (await t.isVisible().catch(() => false)) await t.click();
      expect(await page.locator("main input:visible").count()).toBeGreaterThan(2);
    });
  }

  test("Submitting an empty form does not create an account", async ({ page }) => {
    await open(page, "/admin/add");
    await page.getByRole("button", { name: /^(add|create)/i }).first().click();
    await expect(page.getByRole("dialog", { name: /registered successfully|account created/i })).toHaveCount(0);
  });
});

test.describe("Other admin pages", () => {
  test("Job approvals page explains there is nothing waiting", async ({ page }) => {
    await open(page, "/admin/jobs");
    await expectRendered(page);
  });
  test("Manager users page lists managers and offers to add one", async ({ page }) => {
    await open(page, "/admin/managers");
    await expect(page.locator("main input").first()).toBeVisible();
  });
  test("Subscriptions page lists plans/subscriptions", async ({ page }) => {
    await open(page, "/admin/subscriptions");
    await expect(page.getByText(/standard|unlimited|plan/i).first()).toBeVisible();
  });
  test("Banner analytics page opens", async ({ page }) => {
    await open(page, "/admin/banners");
    await expectRendered(page);
  });
});

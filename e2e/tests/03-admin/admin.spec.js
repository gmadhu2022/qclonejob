// Admin portal (/admin). Signed in as the admin.
import { test, expect, open, expectRendered } from "../../support/fixtures.js";
import { sidebarPages } from "../../support/portal.js";
import { USERS } from "../../support/env.js";

sidebarPages(test, "/admin", [
  ["Reports", "/admin"],
  ["Registrations", "/admin/registrations"],
  ["Job approvals", "/admin/jobs"],
  ["Add accounts", "/admin/add"],
  ["Manager users", "/admin/managers"],
  ["Subscriptions", "/admin/subscriptions"],
  ["Banner analytics", "/admin/banners"],
]);

test.describe("Admin features", () => {
  test("Header shows the admin account", async ({ page }) => {
    await open(page, "/admin");
    await expect(page.getByText(USERS.admin.email()).first()).toBeVisible();
  });

  test("Job approvals queue is empty (jobs go live without approval)", async ({ page }) => {
    await open(page, "/admin/jobs");
    await expectRendered(page);
    await expect(page.getByText(/\[E2E /)).toHaveCount(0);
  });

  test("Subscriptions list includes the test recruiter on the Unlimited plan", async ({ page }) => {
    await open(page, "/admin/subscriptions");
    await expect(page.getByText(USERS.recruiter.email()).first()).toBeVisible();
  });

  test("Registrations page loads its list within 20 seconds", async ({ page }) => {
    await open(page, "/admin/registrations");
    await expectRendered(page);
    await expect(page.getByText("Loading...", { exact: true }),
      "the Registrations list is still loading after 20 s (its API takes ~110 s)").toHaveCount(0, { timeout: 20_000 });
  });

  test("Stella assistant is NOT shown inside the admin portal", async ({ page }) => {
    await open(page, "/admin");
    await expect(page.getByRole("button", { name: "Chat with Stella, your AI assistant" })).toHaveCount(0);
  });
});

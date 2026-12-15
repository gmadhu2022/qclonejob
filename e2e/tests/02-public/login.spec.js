// The login page, used exactly as a person would: type, click, land.
import { test, expect, open } from "../../support/fixtures.js";
import { USERS } from "../../support/env.js";

async function signIn(page, tab, email, password) {
  await open(page, `/login?as=${tab}`);
  await page.getByRole("radio", { name: new RegExp(tab === "enterprise" ? "recruiter" : tab === "jobseeker" ? "job seeker" : tab, "i") }).click();
  await page.getByPlaceholder("name@company.com").fill(email);
  await page.getByPlaceholder("Enter your password").fill(password);
  await page.getByRole("button", { name: /^sign in/i }).click();
}

test.describe("Sign in through the login page", () => {
  for (const [role, tab, home] of [
    ["recruiter", "enterprise", /\/enterprise/],
    ["institute", "institute", /\/institute/],
    ["jobseeker", "jobseeker", /\/jobseeker/],
  ]) {
    test(`${role} signs in on the ${tab === "enterprise" ? "Recruiter" : tab} tab and lands on their dashboard`, async ({ page }) => {
      await signIn(page, tab, USERS[role].email(), USERS[role].password());
      await expect(page).toHaveURL(home, { timeout: 90_000 });
    });
  }

  test("Admin signs in and lands on the admin portal", async ({ page }) => {
    await signIn(page, "jobseeker", USERS.admin.email(), USERS.admin.password());
    await expect(page).toHaveURL(/\/admin/, { timeout: 90_000 });
  });

  test("Wrong password shows an error and stays on the login page", async ({ page }) => {
    await signIn(page, "enterprise", USERS.recruiter.email(), "wrong-password-123");
    await expect(page.getByText(/wrong|incorrect|invalid/i).first()).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test("Invalid email format is flagged before submitting", async ({ page }) => {
    await open(page, "/login");
    const email = page.getByPlaceholder("name@company.com");
    await email.fill("not-an-email");
    await email.blur();
    await expect(page.getByText("Invalid email format")).toBeVisible();
  });
});

test.describe("Login tab after registration links", () => {
  for (const [path, label] of [["/login/institute", "Institute"], ["/login/enterprise", "Recruiter"], ["/login/jobseeker", "Job Seeker"]]) {
    test(`${path} opens with the ${label} tab selected`, async ({ page }) => {
      await open(page, path);
      await expect(page.getByRole("radio", { name: new RegExp(label, "i") })).toHaveAttribute("aria-checked", "true");
    });
  }
});

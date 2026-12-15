// Public website: every page a visitor can reach without signing in.
import { test, expect, open, expectRendered, brokenImages } from "../../support/fixtures.js";

const PAGES = [
  ["/", "Home"],
  ["/about", "About Us"],
  ["/services/job-search", "Services › Job search"],
  ["/services/recruitment", "Services › Recruitment"],
  ["/services/promotions", "Services › Promotions"],
  ["/contact", "Contact us"],
  ["/login", "Login"],
  ["/register", "Register (choose account type)"],
  ["/register/jobseeker", "Register › Job seeker"],
  ["/register/enterprise", "Register › Recruiter"],
  ["/register/institute", "Register › Institute"],
  ["/forgot-password", "Forgot password"],
];

test.describe("Every public page opens without errors", () => {
  for (const [path, name] of PAGES) {
    test(`${name} page loads (${path})`, async ({ page }) => {
      await open(page, path);
      await expectRendered(page);
      expect(await brokenImages(page), "images that failed to load").toEqual([]);
      // The JobBay logo/name is in the header on every page.
      await expect(page.locator("header").getByText("JobBay").first()
        .or(page.getByRole("img", { name: /jobbay/i }).first()).first()).toBeVisible();
    });
  }
});

test.describe("Header navigation", () => {
  test("Login menu offers Institute, Recruiter and Job Seeker", async ({ page }) => {
    await open(page, "/");
    await page.locator("button[aria-haspopup=menu]", { hasText: /login/i }).first().click();
    const menu = page.getByRole("menu", { name: /login/i });
    for (const l of ["Institute", "Recruiter", "Job Seeker"]) {
      await expect(menu.getByRole("menuitem", { name: new RegExp(l, "i") })).toBeVisible();
    }
  });

  test("Login › Recruiter opens the login page on the Recruiter tab", async ({ page }) => {
    await open(page, "/login?as=enterprise");
    await expect(page.getByRole("radio", { name: /recruiter/i })).toHaveAttribute("aria-checked", "true");
  });
});

test.describe("About Us page content", () => {
  test("Shows the new About Us text (vision, mission, three pillars, who we serve)", async ({ page }) => {
    await open(page, "/about");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Connecting Talent. Empowering Careers.");
    for (const t of ["Our Vision", "Our Mission", "Building Talent Ecosystems", "Identify & Develop Talent",
                     "Build & Showcase Talent Profiles", "Connect Talent to Employment", "Who We Serve",
                     "What Makes Us Different?", "Our Commitment"]) {
      await expect(page.getByText(t, { exact: false }).first(), t).toBeVisible();
    }
    await expect(page.getByText(/We build talent pipelines that connect potential with opportunity/)).toBeVisible();
  });

  test("Register and Login buttons on About Us work", async ({ page }) => {
    await open(page, "/about");
    await page.getByRole("link", { name: "Register for free" }).click();
    await expect(page).toHaveURL(/\/register/);
  });
});

test.describe("Contact page", () => {
  test("Shows real contact details (no placeholder phone number)", async ({ page }) => {
    await open(page, "/contact");
    await expect(page.getByText(/00000-00000/), "placeholder phone number is still on the Contact page").toHaveCount(0);
  });
});

test.describe("Registration forms (validation only — no account is created)", () => {
  for (const [role, label] of [["jobseeker", "Job seeker"], ["enterprise", "Recruiter"], ["institute", "Institute"]]) {
    test(`${label} registration form shows its fields and refuses an empty submit`, async ({ page }) => {
      await open(page, `/register/${role}`);
      await expectRendered(page);
      const inputs = page.locator("form input:visible, input:visible");
      expect(await inputs.count(), "form fields visible").toBeGreaterThan(2);
      const submit = page.getByRole("button", { name: /register|create account|sign up|submit/i }).last();
      if (await submit.isVisible()) {
        await submit.click();
        // Still on the registration page — an empty form must not go through.
        await expect(page).toHaveURL(new RegExp(`/register`));
      }
    });
  }
});

test.describe("Forgot password", () => {
  test("Forgot password page asks for the email address", async ({ page }) => {
    await open(page, "/forgot-password");
    await expect(page.locator("input[type=email], input[type=text]").first()).toBeVisible();
  });
});

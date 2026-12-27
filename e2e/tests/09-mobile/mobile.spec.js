// The same site on a phone (Pixel 7 size): pages fit the screen with no
// sideways scrolling, menus work, and the main tasks can be done.
import path from "node:path";
import { test, expect, open, expectRendered, brokenImages } from "../../support/fixtures.js";
import { AUTH_DIR, USERS } from "../../support/env.js";

const fitsScreen = (page) => page.evaluate(() =>
  document.documentElement.scrollWidth <= window.innerWidth + 2);

test.describe("Public pages on a phone", () => {
  for (const p of ["/", "/about", "/contact", "/login", "/register", "/register/jobseeker",
                   "/services/job-search", "/services/recruitment", "/services/institute", "/services/promotions"]) {
    test(`${p} fits the phone screen (no sideways scrolling)`, async ({ page }) => {
      await open(page, p);
      await expectRendered(page);
      expect(await fitsScreen(page), "page is wider than the phone screen").toBeTruthy();
    });
  }

  test("Signing in works on a phone", async ({ page }) => {
    await open(page, "/login?as=jobseeker");
    await page.getByPlaceholder("name@company.com").fill(USERS.jobseeker.email());
    await page.getByPlaceholder("Enter your password").fill(USERS.jobseeker.password());
    await page.getByRole("button", { name: /^sign in/i }).click();
    await expect(page).toHaveURL(/\/jobseeker/, { timeout: 90_000 });
  });
});

for (const [role, pages] of [
  ["jobseeker", ["/jobseeker", "/jobseeker/profile", "/jobseeker/jobs", "/jobseeker/applied"]],
  ["recruiter", ["/enterprise", "/enterprise/post-job", "/enterprise/manage-jobs", "/enterprise/resumes"]],
  ["institute", ["/institute", "/institute/upload", "/institute/profile"]],
  ["admin", ["/admin", "/admin/subscriptions"]],
]) {
  test.describe(`${role} portal on a phone`, () => {
    test.use({ storageState: path.join(AUTH_DIR, `${role}.json`) });
    for (const p of pages) {
      test(`${p} opens and fits the screen`, async ({ page }) => {
        await open(page, p);
        await expectRendered(page);
        expect(await fitsScreen(page), "page is wider than the phone screen").toBeTruthy();
      });
    }
  });
}

test.describe("Images on a phone", () => {
  test("Home page has no broken images", async ({ page }) => {
    await open(page, "/");
    expect(await brokenImages(page)).toEqual([]);
  });
});

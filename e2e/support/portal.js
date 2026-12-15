// Shared checks for the four portals.
import { expect, open, expectRendered, brokenImages } from "./fixtures.js";

/** Every sidebar page opens from the menu, renders, and highlights its link. */
export function sidebarPages(test, home, items) {
  test.describe("Every page in the menu opens without errors", () => {
    for (const [label, path] of items) {
      test(`${label} (${path})`, async ({ page }) => {
        await open(page, home);
        await page.locator("aside, nav").getByRole("link", { name: label, exact: true }).first().click();
        await expect(page).toHaveURL(new RegExp(`${path.replace(/[/]/g, "\\/")}($|[?#])`));
        await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => {});
        await expectRendered(page);
      });
    }
  });
}

/** The portal header shows who is signed in and a working Log out. */
export function headerChecks(test, home, email, loginTab) {
  test.describe("Header", () => {
    test("Shows the signed-in account", async ({ page }) => {
      await open(page, home);
      await expect(page.getByText(email, { exact: false }).first()).toBeVisible();
    });

    test("Notifications bell opens", async ({ page }) => {
      await open(page, home);
      const bell = page.getByRole("button", { name: /notification/i }).first();
      await expect(bell).toBeVisible();
      await bell.click();
    });

    test("No broken images in the portal (logo, photos, ads)", async ({ page }) => {
      await open(page, home);
      expect(await brokenImages(page), "images that failed to load").toEqual([]);
    });

    test("Stella assistant is NOT shown inside the portal", async ({ page }) => {
      await open(page, home);
      await expect(page.getByRole("button", { name: "Chat with Stella, your AI assistant" })).toHaveCount(0);
    });

    test(`Log out returns to the ${loginTab} login`, async ({ page, context }) => {
      await open(page, home);
      await page.getByRole("button", { name: /log out/i }).click();
      await expect(page).toHaveURL(/\/login/);
      // Log out only this throwaway browser context — saved sessions are untouched.
      await context.clearCookies();
    });
  });
}

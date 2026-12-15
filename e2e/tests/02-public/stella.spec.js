// Stella, the assistant on public pages.
import { test, expect, open } from "../../support/fixtures.js";

const launcher = (page) => page.getByRole("button", { name: "Chat with Stella, your AI assistant" });

test.describe("Stella assistant", () => {
  for (const path of ["/", "/about", "/contact", "/login", "/register", "/services/job-search"]) {
    test(`Stella is available on ${path}`, async ({ page }) => {
      await open(page, path);
      await expect(launcher(page)).toBeVisible();
    });
  }

  test("Opening Stella shows the greeting and popular questions", async ({ page }) => {
    await open(page, "/");
    await launcher(page).click();
    const panel = page.getByRole("dialog", { name: "Stella, JobBay AI assistant" });
    await expect(panel).toBeVisible();
    await expect(panel.getByText(/Hi, I'm Stella, AI assistant from JobBay/)).toBeVisible();
    for (const q of ["Find a job", "How do I register?", "Contact us"]) {
      await expect(panel.getByText(q).first()).toBeVisible();
    }
  });

  test("Asking 'how do I register' offers Job seeker / Recruiter / Institute", async ({ page }) => {
    await open(page, "/");
    await launcher(page).click();
    await page.getByLabel("Message Stella").fill("how do I register");
    await page.getByRole("button", { name: "Send" }).click();
    const choices = page.getByRole("group", { name: "Choose an account type" });
    await expect(choices).toBeVisible();
    for (const r of [/job seeker/i, /recruiter/i, /institute/i]) await expect(choices.getByText(r)).toBeVisible();
  });

  test("Choosing 'Recruiter' takes you to recruiter registration", async ({ page }) => {
    await open(page, "/about");
    await launcher(page).click();
    await page.getByLabel("Message Stella").fill("I want to register");
    await page.getByRole("button", { name: "Send" }).click();
    await page.getByRole("group", { name: "Choose an account type" }).getByText(/recruiter/i).click();
    await expect(page).toHaveURL(/\/register\/enterprise/, { timeout: 20_000 });
  });

  test("Clicking outside the chat closes it", async ({ page }) => {
    await open(page, "/");
    await launcher(page).click();
    await expect(page.getByRole("dialog", { name: "Stella, JobBay AI assistant" })).toBeVisible();
    await page.mouse.click(40, 400);
    await expect(page.getByRole("dialog", { name: "Stella, JobBay AI assistant" })).toBeHidden();
  });
});

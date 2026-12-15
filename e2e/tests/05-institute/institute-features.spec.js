// Institute portal — doing things on screen: profile edit, adding a
// location, publishing a scroller ad.
import { test, expect, open } from "../../support/fixtures.js";
import { apiAs, ok } from "../../support/api.js";
import { TAG } from "../../support/env.js";

const field = (page, label) => page.locator(`xpath=//label[normalize-space()='${label}' or normalize-space()='${label} *']/following::input[1]`);

test.describe("Institute profile — on screen", () => {
  test("Edit opens the details form; Save keeps the details unchanged", async ({ page }) => {
    const inst = await apiAs("institute");
    const before = await ok(inst.get("/api/institute/profile"), "profile");
    await open(page, "/institute/profile");
    await page.getByRole("button", { name: /^edit/i }).first().click();
    await expect(page.getByRole("button", { name: /^save$/i }).first()).toBeVisible();
    await page.getByRole("button", { name: /^save$/i }).first().click();
    await expect(page.getByText(/updated/i).first()).toBeVisible({ timeout: 30_000 });
    const after = await ok(inst.get("/api/institute/profile"), "after");
    expect(after.name).toBe(before.name);
    expect(after.email).toBe(before.email);
  });
});

test.describe("Locations — on screen", () => {
  test("Add a location with the required fields; it is saved (then removed)", async ({ page }) => {
    const name = `${TAG} UI Campus`;
    await open(page, "/institute/profile");
    await page.getByRole("button", { name: "Add new location" }).click();
    await field(page, "Campus name").fill(name);
    await field(page, "Pincode").fill("500003");
    await field(page, "Contact Person").fill("E2E Person");
    await page.locator("xpath=//label[starts-with(normalize-space(),'Mobile No')]/following::input[not(@placeholder='Search country or code…')][1]").last().fill("9876500000");
    await page.getByRole("button", { name: "Add location" }).click();
    await expect(page.getByText(/location added/i).first()).toBeVisible({ timeout: 30_000 });
    const inst = await apiAs("institute");
    const locs = await ok(inst.get("/api/institute/locations"), "locations");
    const loc = (Array.isArray(locs) ? locs : locs.locations || []).find((l) => l.name === name);
    expect(loc, "location saved").toBeTruthy();
    await ok(inst.delete(`/api/institute/locations/${loc.id}`), "remove");
  });

  test("Adding a location without the required fields shows an error", async ({ page }) => {
    await open(page, "/institute/profile");
    await page.getByRole("button", { name: "Add new location" }).click();
    await page.getByRole("button", { name: "Add location" }).click();
    await expect(page.getByText(/required/i).first()).toBeVisible();
  });
});

test.describe("Post a Ad — on screen", () => {
  test("Publish a scroller ad; it appears in 'Your ads' (then removed)", async ({ page }) => {
    const title = `${TAG} UI Scroller`;
    await open(page, "/institute/post-ad");
    await page.getByText("Scroller text", { exact: true }).first().click();
    await page.locator("textarea").first().fill("Admissions open for the 2027 batch — apply today");
    await field(page, "Ad title").fill(title);
    await page.getByRole("button", { name: /publish ad/i }).click();
    await expect(page.getByRole("dialog", { name: /your ad is live/i })).toBeVisible({ timeout: 30_000 });
    const inst = await apiAs("institute");
    const ads = await ok(inst.get("/api/institute/ads"), "ads");
    const ad = (Array.isArray(ads) ? ads : ads.ads || ads.items || []).find((a) => a.title === title);
    expect(ad, "ad saved").toBeTruthy();
    await ok(inst.delete(`/api/institute/ads/${ad.id}`), "remove");
  });

  test("Publish stays disabled until there is a title and scroller text", async ({ page }) => {
    await open(page, "/institute/post-ad");
    await page.getByText("Scroller text", { exact: true }).first().click();
    const publish = page.getByRole("button", { name: /publish ad/i });
    await expect(publish).toBeDisabled();
    await field(page, "Ad title").fill(`${TAG} only title`);
    await expect(publish, "text still missing").toBeDisabled();
    await page.locator("textarea").first().fill("Some text");
    await expect(publish).toBeEnabled();
  });
});

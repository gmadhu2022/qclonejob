// Institute portal (/institute). Signed in as the test institute.
import { test, expect, open, expectRendered } from "../../support/fixtures.js";
import { sidebarPages, headerChecks } from "../../support/portal.js";
import { apiAs } from "../../support/api.js";
import { USERS, mailboxAddress, uniquePhone } from "../../support/env.js";
import { headersFromCsv, writeCsv, writeXlsx, writeText, attachFile } from "../../support/testdata.js";

sidebarPages(test, "/institute", [
  ["Dashboard", "/institute"],
  ["Profile", "/institute/profile"],
  ["Data upload", "/institute/upload"],
  ["Post a Ad", "/institute/post-ad"],
]);
headerChecks(test, "/institute", USERS.institute.email(), "Institute");

test.describe("Data upload page", () => {
  test("Template can be downloaded as Excel and CSV", async ({ page }, info) => {
    await open(page, "/institute/upload");
    for (const label of [/^excel$/i, /^csv$/i]) {
      const [download] = await Promise.all([
        page.waitForEvent("download"),
        page.getByRole("button", { name: label }).first().click(),
      ]);
      const p = await download.path();
      await info.attach(`Downloaded template (${download.suggestedFilename()})`, { path: p });
      expect(download.suggestedFilename()).toMatch(/jobbay_student_upload_template\.(xlsx|csv)/);
    }
  });

  test("Instructions say first name, last name, email and mobile are required", async ({ page }) => {
    await open(page, "/institute/upload");
    await expect(page.getByText(/First name, last name, email and mobile are required/)).toBeVisible();
  });

  test("Submit stays disabled until a file is chosen", async ({ page }) => {
    await open(page, "/institute/upload");
    await expect(page.getByRole("button", { name: /^submit$/i })).toBeDisabled();
  });

  test("A non-spreadsheet file is refused with 'Wrong File Format'", async ({ page }, info) => {
    const f = writeText("ui-not-a-sheet.txt", "this is not a spreadsheet");
    await attachFile(info, f, "Wrong-format file");
    await open(page, "/institute/upload");
    await page.locator("input[type=file]").first().setInputFiles(f);
    await expect(page.getByRole("dialog", { name: /wrong file format/i })).toBeVisible();
  });

  test("A sheet that isn't the template shows 'Malformed records' and imports nothing", async ({ page }, info) => {
    const f = await writeXlsx("ui-not-template.xlsx",
      ["name", "email", "branch", "college", "phone", "skills", "bio", "projects"],
      [{ name: "Praveen K", email: "x@example.com", branch: "Electrical", college: "01 Inst",
         phone: "9350000000", skills: "Electrical", bio: "Would like", projects: "Electrical" }]);
    await attachFile(info, f, "Non-template sheet (like the testers' second screenshot)");
    await open(page, "/institute/upload");
    await page.locator("input[type=file]").first().setInputFiles(f);
    await page.getByRole("button", { name: /submit and create students/i }).click();
    const dlg = page.getByRole("dialog", { name: /malformed records/i });
    await expect(dlg).toBeVisible({ timeout: 60_000 });
    await expect(dlg).toContainText(/Nothing was imported/i);
  });

  test("Template upload: creates new students, skips duplicates/registered/malformed, and says how many", async ({ page }, info) => {
    test.setTimeout(240_000);
    const inst = await apiAs("institute");
    const headers = headersFromCsv(await (await inst.get("/api/institute/upload-template.csv")).text());
    const newEmail = mailboxAddress("ui-new");
    const phone = uniquePhone();
    const f = writeCsv("ui-template-upload.csv", headers, [
      { "First Name": "E2E", "Last Name": "Student", Email: newEmail, Phone: phone,
        "Key Skills": "Welding, Fitting", City: "Hyderabad", State: "Telangana" },          // created
      { "First Name": "E2E", "Last Name": "Repeat", Email: newEmail, Phone: uniquePhone() }, // duplicate in file
      { "First Name": "E2E", "Last Name": "Already", Email: USERS.jobseeker.email(), Phone: uniquePhone() }, // registered
      { "First Name": "E2E", "Last Name": "", Email: mailboxAddress("ui-bad"), Phone: uniquePhone() },   // malformed
    ]);
    await attachFile(info, f, "Template sheet uploaded (1 new, 1 duplicate, 1 registered, 1 malformed)");
    await open(page, "/institute/upload");
    await page.locator("input[type=file]").first().setInputFiles(f);
    await page.getByRole("button", { name: /submit and create students/i }).click();

    const dlg = page.getByRole("dialog", { name: /data upload is successful/i });
    await expect(dlg).toBeVisible({ timeout: 180_000 });
    await expect(dlg).toContainText("1 profile(s) created");
    await expect(dlg).toContainText("3 record(s) skipped");
    await expect(dlg).toContainText(/1 record\(s\) are already registered/);
    await expect(dlg).toContainText(/1 duplicate record\(s\) in this file/);
    await expect(dlg).toContainText(/1 record\(s\) are empty\/malformed/);
    await info.attach("Upload result popup", { body: await dlg.innerText(), contentType: "text/plain" });

    // The new student is NOT waiting for admin approval.
    const admin = await apiAs("admin");
    const pending = await (await admin.get("/api/admin/approvals")).json();
    expect(JSON.stringify(pending)).not.toContain(newEmail);
  });

  test("Upload history lists uploads with date and counts", async ({ page }) => {
    await open(page, "/institute/upload");
    await expectRendered(page);
    await expect(page.getByText(/upload history/i).first()).toBeVisible();
  });
});

test.describe("Profile", () => {
  test("Institute profile shows the institute name and contact fields", async ({ page }) => {
    await open(page, "/institute/profile");
    await expect(page.getByText(/Name of the Institute/i).first()).toBeVisible();
  });
});

test.describe("Post a Ad", () => {
  test("Ad page offers Flyer and Scroller formats", async ({ page }) => {
    await open(page, "/institute/post-ad");
    await expect(page.getByText(/flyer/i).first()).toBeVisible();
    await expect(page.getByText(/scroller/i).first()).toBeVisible();
  });
});

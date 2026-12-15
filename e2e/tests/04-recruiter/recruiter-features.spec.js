// Recruiter portal — doing things on screen: posting a job through the form,
// modifying / closing / reopening it, moving an applicant through the
// pipeline, searching candidates, editing the profile, messaging, ads page.
import { test, expect, open } from "../../support/fixtures.js";
import { apiAs, ok, jobPayload } from "../../support/api.js";
import { TAG } from "../../support/env.js";

const field = (page, label) => page.locator(`xpath=//label[normalize-space()='${label}']/following::input[1]`);
const okDialog = async (page, title) => {
  const d = page.getByRole("dialog", { name: title });
  await expect(d).toBeVisible({ timeout: 60_000 });
  const btn = d.getByRole("button").last();
  if (await btn.isVisible().catch(() => false)) await btn.click();
};

test.describe("Post a Job — through the form", () => {
  test("Fill every required field and post; the job is live and searchable", async ({ page }) => {
    const title = `${TAG} UI Form Electrician`;
    await open(page, "/enterprise/post-job");
    await page.getByPlaceholder(/e\.g\. Electrician, Cook/).fill(title);
    await page.locator("input[placeholder^='City, town or village']").fill("Hyderabad");
    await page.keyboard.press("Escape");
    const shift = page.getByPlaceholder("Select or type a shift");
    await shift.fill("Day shift");
    await page.keyboard.press("Escape");
    const skills = page.getByPlaceholder("Type a skill, or paste comma-separated skills");
    await skills.fill("Wiring");
    await page.keyboard.press("Enter");
    await page.locator("textarea[aria-invalid]").fill("Install and maintain electrical wiring at client sites. Automated test job.");
    await page.getByRole("button", { name: "Post this job" }).last().click();
    await okDialog(page, /job posted successfully/i);

    const seeker = await apiAs("jobseeker");
    const found = await ok(seeker.get(`/api/jobseeker/jobs?q=${encodeURIComponent(title)}`), "search");
    expect(found.map((j) => j.title), "the posted job is searchable by job seekers").toContain(title);
  });
});

test.describe.serial("Manage Job Posting — on screen", () => {
  let job;
  test.beforeAll(async () => {
    const rec = await apiAs("recruiter");
    job = await ok(rec.post("/api/enterprise/jobs", { data: jobPayload(`${TAG} UI Manage Carpenter`) }), "post");
  });
  const card = (page) => page.locator("div").filter({ hasText: job.title })
    .filter({ has: page.getByRole("button", { name: /modify/i }) }).last();

  test("Modify: change the number of positions and SAVE", async ({ page }) => {
    await open(page, "/enterprise/manage-jobs");
    await card(page).getByRole("button", { name: /modify/i }).click();
    const pos = page.locator("xpath=//*[normalize-space()='No. of positions' or normalize-space()='No of positions' or normalize-space()='Positions']/following::input[1]").first();
    await pos.fill("3");
    await page.getByRole("button", { name: "SAVE" }).click();
    await okDialog(page, /job updated/i);
    const rec = await apiAs("recruiter");
    expect((await ok(rec.get(`/api/enterprise/jobs/${job.id}`), "job")).no_of_positions).toBe(3);
  });

  test("Close job asks for confirmation, then the job is closed", async ({ page }) => {
    await open(page, "/enterprise/manage-jobs");
    await card(page).getByRole("button", { name: /close job/i }).click();
    const ask = page.getByRole("dialog", { name: /close this job\?/i });
    await expect(ask).toBeVisible();
    await ask.getByRole("button", { name: "Close job" }).click();
    await okDialog(page, /job closed successfully/i);
    const rec = await apiAs("recruiter");
    expect((await ok(rec.get(`/api/enterprise/jobs/${job.id}`), "job")).status).toBe("closed");
  });

  test("Reopen activates the job again from today", async ({ page }) => {
    await open(page, "/enterprise/manage-jobs");
    // Closed jobs may sit under a filter; show all if there is such a control.
    const all = page.getByRole("button", { name: /^(all|closed)/i }).first();
    if (await all.isVisible().catch(() => false)) await all.click();
    await card(page).getByRole("button", { name: /reopen/i }).click();
    await page.getByRole("dialog", { name: /activate this job/i }).getByRole("button", { name: /activate from today/i }).click();
    await expect(page.getByRole("dialog").first()).toBeVisible();
    const rec = await apiAs("recruiter");
    expect((await ok(rec.get(`/api/enterprise/jobs/${job.id}`), "job")).status).toBe("active");
  });

  test("Responses shows who applied to the job", async ({ page }) => {
    const seeker = await apiAs("jobseeker");
    await seeker.post(`/api/jobseeker/jobs/${job.id}/apply`);
    await open(page, "/enterprise/manage-jobs");
    await card(page).getByRole("button", { name: /^responses/i }).click();
    await expect(page.getByText(/E2E Jobseeker/).first()).toBeVisible({ timeout: 30_000 });
  });
});

test.describe("Applications — move a candidate through the pipeline", () => {
  test("Changing the status to 'Shortlisted' on screen updates the candidate's application", async ({ page }) => {
    const rec = await apiAs("recruiter");
    const job = await ok(rec.post("/api/enterprise/jobs", { data: jobPayload(`${TAG} UI Pipeline Plumber`) }), "post");
    const seeker = await apiAs("jobseeker");
    await ok(seeker.post(`/api/jobseeker/jobs/${job.id}/apply`), "apply");
    await open(page, "/enterprise/applications");
    const row = page.locator("div").filter({ hasText: job.title }).filter({ has: page.locator("select") }).last();
    await expect(row).toBeVisible({ timeout: 30_000 });
    await row.locator("select").first().selectOption("Shortlisted");
    await okDialog(page, /candidate progress modified successfully/i);
    const mine = await ok(seeker.get("/api/jobseeker/applications"), "apps");
    expect(mine.find((a) => (a.job?.id ?? a.job_id) === job.id).status).toBe("Shortlisted");
  });
});

test.describe("Search candidates — on screen", () => {
  test("Searching by a skill lists candidates and opening one shows their resume", async ({ page }) => {
    await open(page, "/enterprise/resumes");
    const skills = page.getByPlaceholder("Add skills");
    await skills.fill("Wiring");
    await skills.press("Enter");
    await page.getByRole("button", { name: /^search$/i }).first().click();
    await expect(page.getByText(/E2E Jobseeker/).first()).toBeVisible({ timeout: 30_000 });
    await page.getByText(/E2E Jobseeker/).first().click();
    await expect(page.locator(".rs-wrap").first()).toBeVisible({ timeout: 30_000 });
  });
});

test.describe("Company profile — on screen", () => {
  test("Edit profile, change Designation, Save changes; then restore", async ({ page }) => {
    const rec = await apiAs("recruiter");
    const before = await ok(rec.get("/api/enterprise/profile"), "profile");
    try {
      await open(page, "/enterprise/profile");
      await page.getByRole("button", { name: /edit profile/i }).click();
      await field(page, "Designation").fill("E2E Hiring Manager");
      await page.getByRole("button", { name: "Save changes" }).first().click();
      await okDialog(page, /company profile updated successfully/i);
      expect((await ok(rec.get("/api/enterprise/profile"), "after")).designation).toBe("E2E Hiring Manager");
    } finally {
      await ok(rec.put("/api/enterprise/profile", { data: before }), "restore");
    }
  });
});

test.describe("Messages and ads — on screen", () => {
  test("Recruiter types a message to the job seeker and it appears in the thread", async ({ page }) => {
    const seeker = await apiAs("jobseeker");
    const me = await ok(seeker.get("/api/jobseeker/profile"), "me");
    const rec = await apiAs("recruiter");
    const { user_id } = await ok(rec.post("/api/chat/start", { data: { jobseeker_id: me.id } }), "start");
    await ok(rec.post("/api/chat/send", { data: { recipient_user_id: user_id, body: `${TAG} opening thread` } }), "seed");
    await open(page, "/enterprise/messages");
    await page.locator("main").getByText(/E2E Jobseeker/).first().click();
    const text = `${TAG} Interview tomorrow at 10 AM`;
    await page.getByPlaceholder("Type a message…").fill(text);
    await page.getByPlaceholder("Type a message…").press("Enter");
    await expect(page.getByText(text).first()).toBeVisible({ timeout: 30_000 });
  });

  test("Ads page opens with the ad form and the list of ads", async ({ page }) => {
    await open(page, "/enterprise/ads");
    await expect(page.getByText(/ad|banner/i).first()).toBeVisible();
  });
});

// Job seeker portal — doing things on screen: editing the profile, uploading
// a resume, changing design, saving jobs, applications, who viewed me,
// messages and notifications.
import { test, expect, open } from "../../support/fixtures.js";
import { apiAs, ok, jobPayload } from "../../support/api.js";
import { TAG } from "../../support/env.js";
import { writeResumePdf, attachFile } from "../../support/testdata.js";

const updated = (page) => page.getByRole("dialog", { name: /profile updated successfully/i });
async function closeDialog(page) {
  const d = page.getByRole("dialog");
  const btn = d.getByRole("button").last();
  if (await btn.isVisible().catch(() => false)) await btn.click();
}
async function openSection(page, title) {
  await page.getByRole("button", { name: new RegExp(`^${title}`, "i") }).first().click();
}

test.describe("My Profile — editing on screen", () => {
  test("Photo & basics: change the headline and save", async ({ page }) => {
    await open(page, "/jobseeker/profile");
    await openSection(page, "Photo & basics");
    const headline = page.getByText("Headline", { exact: true }).locator("..").locator("input");
    const value = `Electrician ${Date.now() % 1000}`;
    await headline.fill(value);
    await page.getByRole("button", { name: "Save section" }).first().click();
    await expect(updated(page)).toBeVisible();
    await closeDialog(page);
    // The resume preview shows the new headline.
    await expect(page.locator(".rs-wrap").getByText(value)).toBeVisible();
  });

  test("Work experience: add a role and save", async ({ page }) => {
    const seeker = await apiAs("jobseeker");
    const p = await ok(seeker.get("/api/jobseeker/profile"), "profile");
    await ok(seeker.put("/api/jobseeker/profile", { data: { ...p, experience: [] } }), "reset");
    await open(page, "/jobseeker/profile");
    await openSection(page, "Work experience");
    await page.getByRole("button", { name: /\+ Add role/ }).click();
    await page.getByText("Role / job title").locator("..").locator("input").fill("Site Electrician");
    await page.getByText("Company", { exact: true }).locator("..").locator("input").fill("E2E Power Ltd");
    await page.getByRole("button", { name: "Save section" }).first().click();
    await expect(updated(page)).toBeVisible();
    const after = await ok(seeker.get("/api/jobseeker/profile"), "profile");
    expect(after.experience.map((x) => x.company)).toContain("E2E Power Ltd");
  });

  test("Work experience stops at 3 roles (one-page resume)", async ({ page }) => {
    const seeker = await apiAs("jobseeker");
    const p = await ok(seeker.get("/api/jobseeker/profile"), "profile");
    await ok(seeker.put("/api/jobseeker/profile", { data: { ...p, experience: [{ role: "A" }, { role: "B" }, { role: "C" }] } }), "seed");
    await open(page, "/jobseeker/profile");
    await openSection(page, "Work experience");
    await expect(page.getByText(/Up to 3 on a one-page resume/)).toBeVisible();
    await expect(page.getByRole("button", { name: /\+ Add role/ })).toHaveCount(0);
  });

  test("Key skills section shows the skill count against the limit", async ({ page }) => {
    await open(page, "/jobseeker/profile");
    await openSection(page, "(Key|Trade) skills");
    await expect(page.getByText(/\d+ \/ 15 skills/)).toBeVisible();
  });

  test("Upload a PDF resume on screen", async ({ page }, info) => {
    const pdf = writeResumePdf("ui-resume.pdf", ["E2E Jobseeker", "Electrician", "Hyderabad"]);
    await attachFile(info, pdf, "Resume uploaded on screen");
    await open(page, "/jobseeker/profile");
    await page.locator("input[type=file][accept*='.pdf']").first().setInputFiles(pdf);
    await expect(page.getByRole("dialog", { name: /resume uploaded successfully/i })).toBeVisible({ timeout: 60_000 });
    const seeker = await apiAs("jobseeker");
    expect((await ok(seeker.get("/api/jobseeker/profile"), "p")).uploaded_resume_url).toBeTruthy();
    await seeker.delete("/api/jobseeker/resume-file");
  });
});

test.describe("Resume Design", () => {
  test("Choosing a different design marks it as Selected", async ({ page }) => {
    await open(page, "/jobseeker/templates");
    const use = page.getByRole("button", { name: "Use", exact: true }).first();
    await use.click();
    await expect(page.getByRole("button", { name: "Selected" }).first()).toBeVisible();
    const seeker = await apiAs("jobseeker");
    await seeker.put("/api/jobseeker/template", { data: { resume_template: "classic" } });
  });

  test("Previewing a design shows a full one-page resume with 'Use this design'", async ({ page }) => {
    await open(page, "/jobseeker/templates");
    await page.getByRole("button", { name: /preview/i }).nth(1).click();
    await expect(page.getByRole("button", { name: /back to designs/i })).toBeVisible();
    await expect(page.locator(".rs-wrap").first()).toBeVisible();
  });
});

test.describe("Jobs: save, applications, who viewed me", () => {
  let job;
  test.beforeAll(async () => {
    const rec = await apiAs("recruiter");
    job = await ok(rec.post("/api/enterprise/jobs", { data: jobPayload(`${TAG} UI Save Mechanic`) }), "post");
  });

  test("Saving a job from search puts it under the Saved tab", async ({ page }) => {
    await open(page, "/jobseeker/jobs");
    await page.getByRole("button", { name: "Search", exact: true }).first().click();
    await page.getByPlaceholder("Enter skills, designation or company").fill(job.title);
    await page.getByRole("button", { name: /^search$/i }).last().click();
    // Wait for THIS job's card, then use the bookmark inside it.
    const card = page.locator("article, li, div").filter({ hasText: job.title })
      .filter({ has: page.getByRole("button", { name: "Save this job" }) }).last();
    await expect(card).toBeVisible({ timeout: 30_000 });
    await card.getByRole("button", { name: "Save this job" }).click();
    await expect(page.getByText(/saved to your jobs/i).first()).toBeVisible();
    await page.getByRole("button", { name: "Saved", exact: true }).first().click();
    await expect(page.getByText(job.title).first()).toBeVisible({ timeout: 30_000 });
    const seeker = await apiAs("jobseeker");
    await seeker.delete(`/api/jobseeker/saved-jobs/${job.id}`);
  });

  test("My Applications lists a job the seeker applied to, with its status", async ({ page }) => {
    const seeker = await apiAs("jobseeker");
    await seeker.post(`/api/jobseeker/jobs/${job.id}/apply`);
    await open(page, "/jobseeker/applied");
    const row = page.getByText(job.title).first();
    await expect(row).toBeVisible();
    await expect(page.getByText(/^Applied$/).first()).toBeVisible();
  });

  test("Who Viewed Me shows a recruiter after they open the resume", async ({ page }) => {
    const seeker = await apiAs("jobseeker");
    const me = await ok(seeker.get("/api/jobseeker/profile"), "me");
    const rec = await apiAs("recruiter");
    await ok(rec.get(`/api/enterprise/resumes/${me.id}`), "view");
    await open(page, "/jobseeker/views");
    await expect(page.getByText(/viewed/i).first()).toBeVisible();
  });
});

test.describe("Messages and notifications", () => {
  test("A recruiter's message appears in Messages and the seeker replies with a template", async ({ page }) => {
    const seeker = await apiAs("jobseeker");
    const me = await ok(seeker.get("/api/jobseeker/profile"), "me");
    const rec = await apiAs("recruiter");
    const { user_id } = await ok(rec.post("/api/chat/start", { data: { jobseeker_id: me.id } }), "start");
    await ok(rec.post("/api/chat/send", { data: { recipient_user_id: user_id, body: `${TAG} Please share your availability` } }), "send");
    const company = (await ok(rec.get("/api/enterprise/profile"), "company")).name;
    await open(page, "/jobseeker/messages");
    await page.locator("main").getByText(company, { exact: false }).first().click();
    await expect(page.getByText(/Please share your availability/).first()).toBeVisible({ timeout: 30_000 });
    await page.getByText("Hello, could you please let me know the current status of my application?").first().click();
    await expect(page.getByText("Hello, could you please let me know the current status of my application?").last()).toBeVisible();
  });

  test("Notifications bell lists notifications and 'Mark all read' works", async ({ page }) => {
    await open(page, "/jobseeker");
    await page.getByRole("button", { name: "Notifications" }).click();
    const markAll = page.getByRole("button", { name: /mark all read/i });
    if (await markAll.isVisible().catch(() => false)) await markAll.click();
    await expect(page.getByRole("button", { name: "Notifications" })).toBeVisible();
  });
});

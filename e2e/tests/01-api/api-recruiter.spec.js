// Recruiter features through the API — profile, jobs (edit/close/reopen),
// the hiring pipeline, candidate search & resume views, ads, plan.
import { test, expect } from "@playwright/test";
import { apiAs, ok, jobPayload } from "../../support/api.js";
import { TAG, BASE_URL } from "../../support/env.js";

const list = (x) => (Array.isArray(x) ? x : x?.items || x?.jobs || x?.applications || x?.applicants || []);

test.describe("Recruiter profile", () => {
  test("Profile saves a change and is restored afterwards", async () => {
    const rec = await apiAs("recruiter");
    const before = await ok(rec.get("/api/enterprise/profile"), "profile");
    const marker = `E2E check ${Date.now()}`;
    try {
      const saved = await ok(rec.put("/api/enterprise/profile", { data: { ...before, designation: marker } }), "save");
      expect(saved.designation).toBe(marker);
      expect((await ok(rec.get("/api/enterprise/profile"), "reload")).designation).toBe(marker);
    } finally {
      await ok(rec.put("/api/enterprise/profile", { data: before }), "restore");
    }
    expect((await ok(rec.get("/api/enterprise/profile"), "after")).designation).toBe(before.designation);
  });
});

test.describe.serial("Jobs and the hiring pipeline", () => {
  let job, app, seekerProfile;

  test("Post a job, then edit its title, location and salary", async () => {
    const rec = await apiAs("recruiter");
    job = await ok(rec.post("/api/enterprise/jobs", { data: jobPayload(`${TAG} API Pipeline Technician`) }), "post");
    const edited = await ok(rec.put(`/api/enterprise/jobs/${job.id}`, { data: jobPayload(`${TAG} API Pipeline Technician (edited)`,
      { location: "Pune", wage_min: "15000", wage_max: "22000" }) }), "edit");
    expect(edited.title).toContain("(edited)");
    expect(edited.location).toBe("Pune");
    const one = await ok(rec.get(`/api/enterprise/jobs/${job.id}`), "get one");
    expect(one.wage_min).toBe("15000");
    job = edited;
  });

  test("Posting without the required fields is refused with a clear message", async () => {
    const rec = await apiAs("recruiter");
    for (const [field, label] of [["location", "Location"], ["shift", "Job Shift"], ["description", "Job Description"]]) {
      const r = await rec.post("/api/enterprise/jobs", { data: jobPayload(`${TAG} invalid`, { [field]: "" }) });
      expect(r.status(), field).toBe(400);
      expect((await r.json()).detail).toContain(label);
    }
    const r = await rec.post("/api/enterprise/jobs", { data: jobPayload(`${TAG} invalid`, { key_skills: [] }) });
    expect((await r.json()).detail).toContain("Skills Required");
  });

  test("Close and reopen a job", async () => {
    const rec = await apiAs("recruiter");
    await ok(rec.put(`/api/enterprise/jobs/${job.id}/status`, { data: { status: "closed" } }), "close");
    let jobs = list(await ok(rec.get("/api/enterprise/jobs"), "jobs"));
    expect(jobs.find((j) => j.id === job.id).status).toBe("closed");
    const r = await ok(rec.put(`/api/enterprise/jobs/${job.id}/status`, { data: { status: "active" } }), "reopen");
    expect(JSON.stringify(r)).toMatch(/reopened|live/i);
    jobs = list(await ok(rec.get("/api/enterprise/jobs"), "jobs"));
    expect(jobs.find((j) => j.id === job.id).status).toBe("active");
  });

  test("Invalid job status is refused", async () => {
    const rec = await apiAs("recruiter");
    expect((await rec.put(`/api/enterprise/jobs/${job.id}/status`, { data: { status: "deleted" } })).status()).toBe(400);
  });

  test("Job seeker applies; recruiter sees the application with the candidate", async () => {
    const seeker = await apiAs("jobseeker");
    seekerProfile = await ok(seeker.get("/api/jobseeker/profile"), "seeker");
    await ok(seeker.post(`/api/jobseeker/jobs/${job.id}/apply`), "apply");
    const rec = await apiAs("recruiter");
    const apps = list(await ok(rec.get(`/api/enterprise/applications?job_id=${job.id}`), "applications"));
    const row = apps.find((a) => a.candidate_id === seekerProfile.id);
    expect(row, "application visible to recruiter").toBeTruthy();
    expect(row.job_title).toBe(job.title);
    app = { id: row.application_id };
    const applicants = await ok(rec.get(`/api/enterprise/jobs/${job.id}/applicants`), "applicants");
    expect(list(applicants).length).toBeGreaterThan(0);
  });

  test("Moving the candidate to Shortlisted updates the seeker's application and notifies them", async () => {
    const rec = await apiAs("recruiter");
    const { statuses } = await ok(rec.get("/api/enterprise/statuses"), "statuses");
    expect(statuses).toContain("Shortlisted");
    await ok(rec.put(`/api/enterprise/applications/${app.id}/status`, { data: { status: "Shortlisted" } }), "shortlist");
    const seeker = await apiAs("jobseeker");
    const mine = list(await ok(seeker.get("/api/jobseeker/applications"), "apps"));
    expect(mine.find((a) => a.id === app.id).status).toBe("Shortlisted");
    const notes = await ok(seeker.get("/api/notifications"), "notifications");
    expect(JSON.stringify(notes)).toMatch(/Shortlisted/);
  });

  test("A shortlisted application can no longer be withdrawn by the seeker", async () => {
    const seeker = await apiAs("jobseeker");
    expect((await seeker.delete(`/api/jobseeker/applications/${app.id}`)).status()).toBe(400);
  });

  test("An unknown pipeline status is refused", async () => {
    const rec = await apiAs("recruiter");
    expect((await rec.put(`/api/enterprise/applications/${app.id}/status`, { data: { status: "Teleported" } })).status()).toBe(400);
  });

  test("Pipeline, responses, job overview and dashboard reflect the application", async () => {
    const rec = await apiAs("recruiter");
    await ok(rec.get("/api/enterprise/pipeline"), "pipeline");
    await ok(rec.get("/api/enterprise/job-responses"), "responses");
    await ok(rec.get(`/api/enterprise/jobs/${job.id}/responses`), "job responses");
    const overview = await ok(rec.get("/api/enterprise/jobs/overview"), "overview");
    const row = list(overview).find((j) => j.id === job.id);
    expect(row?.applicants).toBeGreaterThan(0);
    await ok(rec.get("/api/enterprise/dashboard"), "dashboard");
  });

  test("Candidate search finds the job seeker and viewing the resume shows up in 'Who viewed me'", async () => {
    const rec = await apiAs("recruiter");
    // Keyword search matches skills / objective / additional info (not names).
    const skill = (seekerProfile.key_skills || [])[0] || "Wiring";
    const found = list(await ok(rec.get(`/api/enterprise/resumes?q=${encodeURIComponent(skill)}`), "search"));
    expect(found.map((s) => s.id)).toContain(seekerProfile.id);
    const full = await ok(rec.get(`/api/enterprise/resumes/${seekerProfile.id}`), "view resume");
    expect(full.id).toBe(seekerProfile.id);
    const viewed = await ok(rec.get("/api/enterprise/resumes/viewed-ids"), "viewed ids");
    expect(JSON.stringify(viewed)).toContain(String(seekerProfile.id));
    const seeker = await apiAs("jobseeker");
    const views = list(await ok(seeker.get("/api/jobseeker/profile-views"), "views"));
    expect(views.length, "the seeker sees that a recruiter viewed them").toBeGreaterThan(0);
  });

  test("Candidate search filters (location, education, year) work", async () => {
    const rec = await apiAs("recruiter");
    await ok(rec.get("/api/enterprise/resumes?location=Hyderabad&education=ITI&year_from=2000&year_to=2030"), "filtered");
    await ok(rec.get("/api/enterprise/institutes"), "institutes filter list");
  });
});

test.describe.serial("Ads / banners", () => {
  let banner;
  test("Recruiter posts an ad; it is listed and active", async () => {
    const rec = await apiAs("recruiter");
    const r = await ok(rec.post("/api/enterprise/banners", { data: {
      title: `${TAG} API Hiring ad`, text_content: "We are hiring electricians", media_type: "image",
      media_url: `${BASE_URL}/stella/stella-open.webp`, cta_label: "Apply", cta_link: BASE_URL, audience: "jobseekers",
    } }), "post ad");
    expect(r.message).toMatch(/live/i);
    banner = list(await ok(rec.get("/api/enterprise/banners"), "banners")).find((b) => b.title === `${TAG} API Hiring ad`);
    expect(banner).toBeTruthy();
    expect(banner.status).toBe("active");
  });

  test("The ad can be edited, paused, resumed and deleted", async () => {
    const rec = await apiAs("recruiter");
    await ok(rec.put(`/api/enterprise/banners/${banner.id}`, { data: { ...banner, text_content: "Edited text" } }), "edit");
    await ok(rec.put(`/api/enterprise/banners/${banner.id}/status`, { data: { status: "paused" } }), "pause");
    let b = list(await ok(rec.get("/api/enterprise/banners"), "banners")).find((x) => x.id === banner.id);
    expect(b.status).toBe("paused");
    await ok(rec.put(`/api/enterprise/banners/${banner.id}/status`, { data: { status: "active" } }), "resume");
    await ok(rec.get("/api/enterprise/banners/analytics"), "analytics");
    await ok(rec.delete(`/api/enterprise/banners/${banner.id}`), "delete");
    b = list(await ok(rec.get("/api/enterprise/banners"), "banners")).find((x) => x.id === banner.id);
    expect(b).toBeFalsy();
  });
});

test.describe("Plan", () => {
  test("Plan page data shows usage and all plans", async () => {
    const rec = await apiAs("recruiter");
    const p = await ok(rec.get("/api/enterprise/plan"), "plan");
    expect(p.plans.map((x) => x.key)).toEqual(expect.arrayContaining(["standard", "unlimited"]));
    expect(p.jobs).toHaveProperty("used");
  });
});

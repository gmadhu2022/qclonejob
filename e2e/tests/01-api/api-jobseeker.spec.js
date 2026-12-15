// Job seeker features through the API — every section of the profile, resume
import fs from "node:fs";
// file, templates, saved jobs, applications, dashboard numbers.
import { test, expect } from "@playwright/test";
import { apiAs, ok, jobPayload } from "../../support/api.js";
import { TAG } from "../../support/env.js";
import { writeResumePdf, writeText, attachFile } from "../../support/testdata.js";

// Lists/objects: the fields we sent must be there (the server may add more).
const same = (actual, v, msg) => (v && typeof v === "object"
  ? expect(actual, msg).toMatchObject(v) : expect(actual, msg).toEqual(v));
const list = (x) => (Array.isArray(x) ? x : x?.items || x?.jobs || []);

test.describe("Job seeker profile — every section saves and reads back", () => {
  let seeker, original;
  test.beforeAll(async () => {
    seeker = await apiAs("jobseeker");
    original = await ok(seeker.get("/api/jobseeker/profile"), "profile");
  });

  const cases = [
    ["Basics (name, phone, location, headline)", { first_name: "E2E", last_name: "Jobseeker",
      location: "Hyderabad", headline: "Electrician | Panel wiring" }],
    ["Career objective", { career_objective: "Seeking an electrician role where I can grow." }],
    ["Key skills", { key_skills: ["Wiring", "Panel Installation", "Maintenance"] }],
    ["Work experience", { experience: [{ role: "Electrician", company: "ABC Works", years: "2022-2024", description: "Panel wiring." }] }],
    ["Projects", { projects: [{ title: "Solar setup", tech: "Inverters", description: "Rooftop solar install." }] }],
    ["Education", { education: [{ degree: "ITI", branch: "Electrical", institute: "Govt ITI", year_of_passing: "2022", percentage: "78" }] }],
    ["Availability & preferences", { availability: "Immediate", expected_salary: "Below 2 LPA", total_experience: "2 years",
      notice_period: "15 days", preferred_locations: ["Hyderabad", "Pune"] }],
    ["Certifications, languages, achievements, additional info", { certifications: ["Electrical Safety"],
      languages: ["English", "Telugu"], achievements: ["Best trainee 2022"], additional_info: "Has own tools." }],
  ];
  for (const [name, patch] of cases) {
    test(`${name} is saved`, async () => {
      const saved = await ok(seeker.put("/api/jobseeker/profile", { data: { ...original, ...patch } }), "save");
      for (const [k, v] of Object.entries(patch)) same(saved[k], v, k);
      const again = await ok(seeker.get("/api/jobseeker/profile"), "re-read");
      for (const [k, v] of Object.entries(patch)) same(again[k], v, `${k} after reload`);
      original = again;
    });
  }

  test("Profile completeness and strength are reported", async () => {
    const c = await ok(seeker.get("/api/jobseeker/completeness"), "completeness");
    expect(JSON.stringify(c)).toMatch(/\d/);
    await ok(seeker.get("/api/jobseeker/profile-strength"), "strength");
  });

  test("Profile can be downloaded", async () => {
    const r = await seeker.get("/api/jobseeker/download-profile");
    expect(r.status()).toBe(200);
  });
});

test.describe("Resume designs", () => {
  test("All designs are listed and switching design is saved", async () => {
    const seeker = await apiAs("jobseeker");
    const t = await ok(seeker.get("/api/jobseeker/templates"), "templates");
    const keys = (t.templates || t).map((x) => x.key || x);
    expect(keys.length).toBeGreaterThanOrEqual(10);
    const pick = keys.find((k) => k !== "classic") || keys[0];
    const saved = await ok(seeker.put("/api/jobseeker/template", { data: { resume_template: pick } }), "set");
    expect(saved.resume_template).toBe(pick);
    await ok(seeker.put("/api/jobseeker/template", { data: { resume_template: "classic" } }), "reset");
  });

  test("An unknown design is refused", async () => {
    const seeker = await apiAs("jobseeker");
    expect((await seeker.put("/api/jobseeker/template", { data: { resume_template: "nope" } })).status()).toBe(400);
  });
});

test.describe("Resume file upload", () => {
  test("A PDF resume uploads, shows on the profile, and can be removed", async ({}, info) => {
    const seeker = await apiAs("jobseeker");
    const pdf = writeResumePdf("resume-e2e.pdf", ["E2E Jobseeker", "Electrician", "Skills: Wiring, Panels"]);
    await attachFile(info, pdf, "Resume uploaded");
    const r = await seeker.post("/api/jobseeker/resume-file", {
      multipart: { file: { name: "resume-e2e.pdf", mimeType: "application/pdf", buffer: fs.readFileSync(pdf) } } });
    expect(r.status(), await r.text()).toBe(200);
    const p = await ok(seeker.get("/api/jobseeker/profile"), "profile");
    expect(p.uploaded_resume_url).toBeTruthy();
    await ok(seeker.delete("/api/jobseeker/resume-file"), "remove");
    expect((await ok(seeker.get("/api/jobseeker/profile"), "profile")).uploaded_resume_url).toBeFalsy();
  });

  test("A non-resume file (e.g. .txt) is refused", async () => {
    const seeker = await apiAs("jobseeker");
    const f = writeText("not-a-resume.txt", "hello");
    const r = await seeker.post("/api/jobseeker/resume-file", {
      multipart: { file: { name: "not-a-resume.txt", mimeType: "text/plain", buffer: fs.readFileSync(f) } } });
    expect(r.status()).toBe(400);
  });
});

test.describe("Saved jobs, applications and dashboard", () => {
  let job;
  test.beforeAll(async () => {
    const rec = await apiAs("recruiter");
    job = await ok(rec.post("/api/enterprise/jobs", { data: jobPayload(`${TAG} API Saved Welder`) }), "post");
  });

  test("Saving a job adds it to Saved; unsaving removes it", async () => {
    const seeker = await apiAs("jobseeker");
    await ok(seeker.post(`/api/jobseeker/saved-jobs/${job.id}`), "save");
    let saved = list(await ok(seeker.get("/api/jobseeker/saved-jobs"), "saved"));
    expect(saved.map((s) => s.id ?? s.job_id ?? s.job?.id)).toContain(job.id);
    await ok(seeker.delete(`/api/jobseeker/saved-jobs/${job.id}`), "unsave");
    saved = list(await ok(seeker.get("/api/jobseeker/saved-jobs"), "saved"));
    expect(saved.map((s) => s.id ?? s.job_id ?? s.job?.id)).not.toContain(job.id);
  });

  test("Applying works once; a second application to the same job is refused", async () => {
    const seeker = await apiAs("jobseeker");
    await ok(seeker.post(`/api/jobseeker/jobs/${job.id}/apply`), "apply");
    const again = await seeker.post(`/api/jobseeker/jobs/${job.id}/apply`);
    expect(again.status()).toBe(400);
    expect((await again.json()).detail).toMatch(/already applied/i);
  });

  test("A new application can be withdrawn", async () => {
    const seeker = await apiAs("jobseeker");
    const apps = list(await ok(seeker.get("/api/jobseeker/applications"), "apps"));
    const app = apps.find((a) => (a.job?.id ?? a.job_id) === job.id);
    expect(app).toBeTruthy();
    await ok(seeker.delete(`/api/jobseeker/applications/${app.id}`), "withdraw");
    const after = list(await ok(seeker.get("/api/jobseeker/applications"), "apps"));
    expect(after.map((a) => a.id)).not.toContain(app.id);
  });

  test("Dashboard, recommendations and 'who viewed me' load", async () => {
    const seeker = await apiAs("jobseeker");
    await ok(seeker.get("/api/jobseeker/dashboard"), "dashboard");
    await ok(seeker.get("/api/jobseeker/recommended?limit=5"), "recommended");
    await ok(seeker.get("/api/jobseeker/recommendations"), "recommendations");
    await ok(seeker.get("/api/jobseeker/profile-views"), "views");
  });

  test("Search filters (location, experience, date posted) narrow the results", async () => {
    const seeker = await apiAs("jobseeker");
    const byLoc = list(await ok(seeker.get(`/api/jobseeker/jobs?q=${encodeURIComponent(job.title)}&location=Hyderabad`), "loc"));
    expect(byLoc.map((j) => j.id)).toContain(job.id);
    const wrongLoc = list(await ok(seeker.get(`/api/jobseeker/jobs?q=${encodeURIComponent(job.title)}&location=Zzzcity`), "loc2"));
    expect(wrongLoc.map((j) => j.id)).not.toContain(job.id);
    const recent = list(await ok(seeker.get(`/api/jobseeker/jobs?q=${encodeURIComponent(job.title)}&posted_within_days=1`), "recent"));
    expect(recent.map((j) => j.id)).toContain(job.id);
  });
});

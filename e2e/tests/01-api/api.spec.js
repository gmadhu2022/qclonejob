// Backend checks — fast, no browser. Each test name says what a person would
// notice if it broke.
import fs from "node:fs";
import { test, expect } from "@playwright/test";
import { apiAs, apiAnon, ok, login, jobPayload } from "../../support/api.js";
import { USERS, TAG, mailboxAddress, uniquePhone } from "../../support/env.js";
import { headersFromCsv, writeCsv, writeXlsx, attachFile } from "../../support/testdata.js";

const upload = (ctx, path, file, mime) => ctx.post(path, {
  multipart: { file: { name: file.split(/[\\/]/).pop(), mimeType: mime, buffer: fs.readFileSync(file) } },
});

test.describe("Health & public data", () => {
  test("Server health check reports OK and the database is Postgres", async () => {
    const api = await apiAnon();
    const h = await ok(api.get("/healthz"), "healthz");
    expect(h.status).toBe("ok");
    expect(h.database).toBe("postgres");
  });

  test("Home page statistics load", async () => {
    const api = await apiAnon();
    await ok(api.get("/api/public/stats"), "public stats");
  });

  test("Sectors / job types list (taxonomy) loads for forms", async () => {
    const api = await apiAnon();
    const t = await ok(api.get("/api/public/taxonomy"), "taxonomy");
    expect(Array.isArray(t.sectors)).toBeTruthy();
    expect(t.sectors.length).toBeGreaterThan(0);
  });

  test("Skills suggestions load", async () => {
    const api = await apiAnon();
    await ok(api.get("/api/public/skills?q=weld"), "skills");
  });

  test("Public job list loads", async () => {
    const api = await apiAnon();
    const jobs = await ok(api.get("/api/public/jobs"), "public jobs");
    expect(jobs).toBeTruthy();
  });

  test("Stella assistant is online", async () => {
    const api = await apiAnon();
    const s = await ok(api.get("/api/stella/status"), "stella status");
    expect(s.name).toBe("Stella");
  });
});

test.describe("Sign-in rules", () => {
  test("Wrong password is refused with a clear message", async () => {
    const api = await apiAnon();
    const r = await login(api, USERS.recruiter.email(), "definitely-wrong-password", "enterprise");
    expect(r.status).toBe(401);
    expect(r.body.detail).toMatch(/wrong/i);
  });

  test("Recruiter credentials on the Job Seeker tab are refused with 'switch tab' advice", async () => {
    const api = await apiAnon();
    const r = await login(api, USERS.recruiter.email(), USERS.recruiter.password(), "jobseeker");
    expect(r.status).toBe(403);
    expect(r.body.detail).toMatch(/Recruiter/);
  });

  for (const role of ["admin", "recruiter", "institute", "jobseeker"]) {
    test(`${role}: 'who am I' returns the signed-in account`, async () => {
      const api = await apiAs(role);
      const me = await ok(api.get("/api/auth/me"), "me");
      expect(String(me.email).toLowerCase()).toBe(USERS[role].email());
    });
  }
});

test.describe("Jobs go live immediately (no admin approval)", () => {
  test("A job posted by the recruiter is approved, live and found by job seeker search", async () => {
    const rec = await apiAs("recruiter");
    const title = `${TAG} API Electrician`;
    const job = await ok(rec.post("/api/enterprise/jobs", { data: jobPayload(title) }), "post job");
    try {
      expect(job.approval_status, "job should not wait for admin approval").toBe("approved");
      const seeker = await apiAs("jobseeker");
      const found = await ok(seeker.get(`/api/jobseeker/jobs?q=${encodeURIComponent(title)}`), "seeker search");
      const list = Array.isArray(found) ? found : found.items || found.jobs || [];
      expect(list.map((j) => j.id), "job seeker search should find the new job").toContain(job.id);
    } finally {
      await rec.put(`/api/enterprise/jobs/${job.id}/status`, { data: { status: "closed" } });
    }
  });

  test("A closed job disappears from job seeker search", async () => {
    const rec = await apiAs("recruiter");
    const title = `${TAG} API Closed Fitter`;
    const job = await ok(rec.post("/api/enterprise/jobs", { data: jobPayload(title, { location: "Chennai" }) }), "post job");
    await ok(rec.put(`/api/enterprise/jobs/${job.id}/status`, { data: { status: "closed" } }), "close job");
    const seeker = await apiAs("jobseeker");
    const found = await ok(seeker.get(`/api/jobseeker/jobs?q=${encodeURIComponent(title)}`), "seeker search");
    const list = Array.isArray(found) ? found : found.items || found.jobs || [];
    expect(list.map((j) => j.id)).not.toContain(job.id);
  });
});

test.describe("Institute upload rules (checked with the no-write preview)", () => {
  let headers;
  test.beforeAll(async () => {
    const inst = await apiAs("institute");
    const csv = await (await inst.get("/api/institute/upload-template.csv")).text();
    headers = headersFromCsv(csv);
  });

  test("Template has the four required columns", async () => {
    for (const h of ["First Name", "Last Name", "Email", "Phone"]) expect(headers).toContain(h);
  });

  test("A non-template sheet is rejected as 'Malformed records'", async ({}, info) => {
    const inst = await apiAs("institute");
    const file = await writeXlsx("api-not-template.xlsx",
      ["name", "email", "branch", "college", "year_of_passing", "phone", "skills", "bio"],
      [{ name: "Praveen K", email: "a@example.com", branch: "Electrical", college: "01 Inst",
         year_of_passing: 2023, phone: "9350000000", skills: "Electrical", bio: "x" }]);
    await attachFile(info, file, "Non-template sheet");
    const r = await upload(inst, "/api/institute/upload/preview", file,
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    expect(r.status()).toBe(400);
    expect((await r.json()).detail).toMatch(/Malformed records/);
  });

  test("A random (non-spreadsheet) file is rejected", async () => {
    const inst = await apiAs("institute");
    const r = await inst.post("/api/institute/upload/preview", {
      multipart: { file: { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") } } });
    expect(r.status()).toBe(400);
  });

  test("Edge cases: duplicates in file, already registered, empty fields, optional skills/location", async ({}, info) => {
    const inst = await apiAs("institute");
    const a = mailboxAddress("prev-a"), b = mailboxAddress("prev-b");
    const p1 = uniquePhone(), p2 = String(Number(p1) + 1);
    const file = writeCsv("api-edge-cases.csv", headers, [
      { "First Name": "E2E", "Last Name": "Valid", Email: a, Phone: p1, "Key Skills": "Welding", City: "Pune" }, // ok
      { "First Name": "E2E", "Last Name": "OnlyRequired", Email: b, Phone: p2 },                              // ok (only required)
      { "First Name": "E2E", "Last Name": "SameEmail", Email: a, Phone: uniquePhone() },                      // dup in file
      { "First Name": "E2E", "Last Name": "SamePhone", Email: mailboxAddress("prev-c"), Phone: p1 },          // dup in file
      { "First Name": "E2E", "Last Name": "Registered", Email: USERS.jobseeker.email(), Phone: uniquePhone() },// registered
      { "First Name": "E2E", "Last Name": "", Email: mailboxAddress("prev-d"), Phone: uniquePhone() },        // malformed
      { "First Name": "E2E", "Last Name": "BadEmail", Email: "not-an-email", Phone: uniquePhone() },          // malformed
    ]);
    await attachFile(info, file, "Edge-case sheet");
    const s = await ok(upload(inst, "/api/institute/upload/preview", file, "text/csv"), "preview");
    expect(s.will_create, "valid rows (incl. only-required + skills/location)").toBe(2);
    expect(s.in_file_count, "duplicates inside the file").toBe(2);
    expect(s.registered_count, "already registered").toBe(1);
    expect(s.malformed_count, "empty/malformed rows").toBe(2);
  });
});

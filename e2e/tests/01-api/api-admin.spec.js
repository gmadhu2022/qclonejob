// Admin features through the API — reports, registrations, adding accounts,
// approvals, managers, password resets, subscriptions, email log.
// Every account created here uses a support+e2e-… address and is removed by
// the clean-up at the end of the run.
import { test, expect, request } from "@playwright/test";
import { apiAs, ok, login } from "../../support/api.js";
import { mailboxAddress, uniquePhone } from "../../support/env.js";

const list = (x) => (Array.isArray(x) ? x : x?.items || x?.rows || x?.users || []);

test.describe("Reports and lists", () => {
  test("Report summary, detailed report and export load", async () => {
    const admin = await apiAs("admin");
    const s = await ok(admin.get("/api/admin/reports/summary"), "summary");
    expect(JSON.stringify(s)).toMatch(/\d/);
    await ok(admin.get("/api/admin/reports/detailed"), "detailed");
    const ex = await admin.get("/api/admin/reports/export");
    expect(ex.status()).toBe(200);
  });

  test("Institutes, recruiters, job seekers and all users are listed", async () => {
    const admin = await apiAs("admin");
    for (const p of ["/api/admin/institutes", "/api/admin/enterprises", "/api/admin/jobseekers?limit=5", "/api/admin/users"]) {
      await ok(admin.get(p), p);
    }
  });

  test("Registrations list answers within 30 seconds", async () => {
    test.setTimeout(150_000);
    const admin = await apiAs("admin");
    const t0 = Date.now();
    await ok(admin.get("/api/admin/registrations"), "registrations");
    const secs = (Date.now() - t0) / 1000;
    expect(secs, `registrations took ${secs.toFixed(0)} s`).toBeLessThan(30);
  });

  test("Approval queue, job approvals, email log, banner analytics and plans load", async () => {
    const admin = await apiAs("admin");
    for (const p of ["/api/admin/approvals", "/api/admin/jobs/pending", "/api/admin/email-log",
                     "/api/admin/banners/analytics", "/api/admin/plans", "/api/admin/subscriptions",
                     "/api/health/email-config"]) {
      await ok(admin.get(p), p);
    }
  });
});

test.describe("Adding an institute", () => {
  const instEmail = mailboxAddress("adm-inst");
  test("Admin adds an institute; it can sign in with the generated password", async () => {
    const admin = await apiAs("admin");
    const instCreds = await ok(admin.post("/api/admin/institutes", { data: {
      name: "E2E Admin Institute", email: instEmail, city: "Hyderabad", state: "Telangana",
      phone: uniquePhone(), authorised_person_name: "E2E Person", address1: "1 Test Road" } }), "add institute");
    expect(instCreds.password).toBeTruthy();
    const c = await request.newContext();
    expect((await login(c, instEmail, instCreds.password, "institute")).status).toBe(200);
  });

  test("Adding an institute with an email that already exists is refused", async () => {
    const admin = await apiAs("admin");
    const r = await admin.post("/api/admin/institutes", { data: { name: "E2E Dup", email: "institute@jobbay.com" } });
    expect(r.status()).toBe(400);
  });

});

test.describe("Adding a recruiter", () => {
  test("Admin adds a recruiter; it can sign in with the generated password", async () => {
    const admin = await apiAs("admin");
    const entEmail = mailboxAddress("adm-rec");
    const creds = await ok(admin.post("/api/admin/enterprises", { data: {
      name: "E2E Admin Recruiter", email: entEmail, city: "Pune", phone: uniquePhone(),
      authorised_person_name: "E2E Person", address1: "2 Test Road", pincode: "411001" } }), "add recruiter");
    const c = await request.newContext();
    expect((await login(c, entEmail, creds.password, "enterprise")).status).toBe(200);
  });
});

test.describe.serial("Admin-added job seeker: sign-in, approval, password reset, plan", () => {
  const seekEmail = mailboxAddress("adm-seek");
  let creds, seeker;

  test("Admin adds a job seeker; it can sign in with the generated password", async () => {
    const admin = await apiAs("admin");
    creds = await ok(admin.post("/api/admin/jobseekers", { data: {
      first_name: "E2E", last_name: "AdminSeeker", email: seekEmail, phone: uniquePhone(), location: "Chennai" } }), "add seeker");
    expect(creds.password).toBeTruthy();
    const c = await request.newContext();
    expect((await login(c, seekEmail, creds.password, "jobseeker")).status).toBe(200);
    seeker = list(await ok(admin.get(`/api/admin/jobseekers?limit=50`), "list")).find((x) => x.email === seekEmail);
    expect(seeker, "listed under job seekers").toBeTruthy();
  });

  test("Adding a user whose email already exists is refused", async () => {
    const admin = await apiAs("admin");
    const r = await admin.post("/api/admin/jobseekers", { data: { first_name: "E2E", email: seekEmail } });
    expect(r.status()).toBe(400);
  });

  test("Rejecting the account blocks its login with a clear reason; approving restores it", async () => {
    const admin = await apiAs("admin");
    await ok(admin.post(`/api/admin/approvals/jobseeker/${seeker.id}`, { data: { decision: "rejected", reason: "E2E test rejection" } }), "reject");
    const c = await request.newContext();
    const r = await login(c, seekEmail, creds.password, "jobseeker");
    expect(r.status).toBe(403);
    expect(r.body.detail).toMatch(/not approved/i);
    await ok(admin.post(`/api/admin/approvals/jobseeker/${seeker.id}`, { data: { decision: "approved" } }), "approve");
    expect((await login(c, seekEmail, creds.password, "jobseeker")).status).toBe(200);
  });

  test("An invalid approval decision is refused", async () => {
    const admin = await apiAs("admin");
    expect((await admin.post(`/api/admin/approvals/jobseeker/${seeker.id}`, { data: { decision: "maybe" } })).status()).toBe(400);
  });

  test("Admin resets the password; the new one works and the old one doesn't", async () => {
    const admin = await apiAs("admin");
    const newPw = "E2e-Reset-123";
    await ok(admin.post("/api/admin/users/reset-password", { data: { email: seekEmail, password: newPw } }), "reset");
    const c = await request.newContext();
    expect((await login(c, seekEmail, newPw, "jobseeker")).status).toBe(200);
    expect((await login(c, seekEmail, creds.password, "jobseeker")).status).toBe(401);
  });

  test("Admin starts a plan for an account and can cancel it; unknown plans are refused", async () => {
    const admin = await apiAs("admin");
    await ok(admin.post("/api/admin/subscriptions", { data: { email: seekEmail, plan: "standard" } }), "subscribe");
    const sub = list(await ok(admin.get("/api/admin/subscriptions"), "subs")).find((x) => x.email === seekEmail);
    expect(sub).toBeTruthy();
    await ok(admin.put(`/api/admin/subscriptions/${sub.id}/cancel`), "cancel");
    const after = list(await ok(admin.get("/api/admin/subscriptions"), "subs")).find((x) => x.id === sub.id);
    expect(after.status).toBe("cancelled");
    expect((await admin.post("/api/admin/subscriptions", { data: { email: seekEmail, plan: "platinum-x" } })).status()).toBe(400);
  });
});

test.describe.serial("Manager users", () => {
  const mEmail = mailboxAddress("manager");
  let manager;
  test("Admin adds a manager; it is listed", async () => {
    const admin = await apiAs("admin");
    await ok(admin.post("/api/admin/managers", { data: { email: mEmail, name: "E2E Manager", role: "manager" } }), "add");
    manager = list(await ok(admin.get("/api/admin/managers"), "managers")).find((m) => m.email === mEmail);
    expect(manager).toBeTruthy();
  });

  test("A manager can be disabled and enabled again", async () => {
    const admin = await apiAs("admin");
    await ok(admin.put(`/api/admin/managers/${manager.id}/status`, { data: { is_active: false } }), "disable");
    let m = list(await ok(admin.get("/api/admin/managers"), "managers")).find((x) => x.id === manager.id);
    expect(m.is_active).toBe(false);
    await ok(admin.put(`/api/admin/managers/${manager.id}/status`, { data: { is_active: true } }), "enable");
    m = list(await ok(admin.get("/api/admin/managers"), "managers")).find((x) => x.id === manager.id);
    expect(m.is_active).toBe(true);
  });

  test("Only 'manager' or 'admin' roles are accepted; an email is required", async () => {
    const admin = await apiAs("admin");
    expect((await admin.post("/api/admin/managers", { data: { email: mailboxAddress("bad-role"), role: "superuser" } })).status()).toBe(400);
    expect((await admin.post("/api/admin/managers", { data: { email: "" } })).status()).toBe(400);
  });
});

// Each role stays in its own portal — in the browser and at the API.
import path from "node:path";
import { test, expect, open } from "../../support/fixtures.js";
import { apiAs, apiAnon } from "../../support/api.js";
import { AUTH_DIR } from "../../support/env.js";

const state = (role) => path.join(AUTH_DIR, `${role}.json`);

test.describe("Signed-out visitors", () => {
  for (const p of ["/admin", "/enterprise", "/institute", "/jobseeker"]) {
    test(`Opening ${p} without signing in goes to the login page`, async ({ page }) => {
      await open(page, p);
      await expect(page).toHaveURL(/\/login/);
    });
  }

  for (const p of ["/api/admin/users", "/api/enterprise/jobs", "/api/institute/profile", "/api/jobseeker/profile"]) {
    test(`API ${p} refuses a request with no login`, async () => {
      const api = await apiAnon();
      expect((await api.get(p)).status()).toBe(401);
    });
  }
});

test.describe("Signed-in users can't use other portals", () => {
  const cases = [
    ["jobseeker", "/enterprise"], ["jobseeker", "/admin"], ["jobseeker", "/institute"],
    ["recruiter", "/admin"], ["recruiter", "/institute"], ["institute", "/admin"], ["institute", "/enterprise"],
  ];
  for (const [role, target] of cases) {
    test(`${role} opening ${target} is sent away`, async ({ browser }) => {
      const ctx = await browser.newContext({ storageState: state(role) });
      const page = await ctx.newPage();
      await open(page, target);
      await expect(page).not.toHaveURL(new RegExp(`${target}(/|$)`));
      await ctx.close();
    });
  }

  for (const [role, call] of [
    ["jobseeker", "/api/enterprise/jobs"], ["jobseeker", "/api/admin/users"], ["jobseeker", "/api/institute/profile"],
    ["recruiter", "/api/admin/users"], ["recruiter", "/api/institute/profile"], ["institute", "/api/admin/users"],
  ]) {
    test(`API: ${role} calling ${call} is refused`, async () => {
      const api = await apiAs(role);
      expect([401, 403]).toContain((await api.get(call)).status());
    });
  }
});

test.describe("Business rules that must not be bypassed", () => {
  test("A recruiter can't switch to a paid plan without paying", async () => {
    const rec = await apiAs("recruiter");
    const before = await (await rec.get("/api/enterprise/plan")).json();
    const r = await rec.post("/api/enterprise/plan/upgrade", { data: { plan: before.plan } });
    expect([400, 402, 403, 404, 405], "POST /api/enterprise/plan/upgrade activates a plan with no payment (mock checkout)").toContain(r.status());
  });

  test("A job seeker can't change another seeker's application", async () => {
    const seeker = await apiAs("jobseeker");
    expect([403, 404]).toContain((await seeker.delete("/api/jobseeker/applications/1")).status());
  });

  test("A recruiter can't edit another recruiter's job", async () => {
    const rec = await apiAs("recruiter");
    // Job id 1 belongs to some other account (or doesn't exist) — either way, not editable.
    const r = await rec.put("/api/enterprise/jobs/1/status", { data: { status: "closed" } });
    expect([403, 404]).toContain(r.status());
  });
});

// Runs first. Signs every test user in through the API (exactly as the login
// page does) and saves a browser session for each, so the UI tests start
// already logged in instead of typing a password hundreds of times.
//
// It also makes sure the test JOB SEEKER exists: if that login fails, the
// account is created through the institute's Data upload (the same path real
// students take) and given the configured password.
import fs from "node:fs";
import path from "node:path";
import { test as setup, expect, request } from "@playwright/test";
import { API_URL, BASE_URL, AUTH_DIR, USERS, uniquePhone } from "../../support/env.js";
import { login, apiAs } from "../../support/api.js";
import { headersFromCsv, writeCsv, attachFile } from "../../support/testdata.js";

fs.mkdirSync(AUTH_DIR, { recursive: true });

function saveSession(role, body) {
  const state = {
    cookies: [],
    origins: [{
      origin: BASE_URL,
      localStorage: [
        { name: "hire_token", value: body.access_token },
        { name: "hire_role", value: body.role },
        { name: "hire_email", value: body.email },
      ],
    }],
  };
  fs.writeFileSync(path.join(AUTH_DIR, `${role}.json`), JSON.stringify(state, null, 2));
}

setup("The API is awake and healthy", async () => {
  setup.setTimeout(180_000);
  const ctx = await request.newContext();
  // Free-tier servers sleep; the first call can take a minute.
  const res = await ctx.get(`${API_URL}/healthz`, { timeout: 150_000 });
  expect(res.status(), "GET /healthz").toBe(200);
  const h = await res.json();
  expect(h.status).toBe("ok");
  await ctx.dispose();
});

for (const role of ["admin", "recruiter", "institute"]) {
  setup(`${role[0].toUpperCase() + role.slice(1)} can sign in`, async () => {
    const ctx = await request.newContext();
    const u = USERS[role];
    const r = await login(ctx, u.email(), u.password(), u.portal);
    expect(r.status, `${u.email()} login → ${JSON.stringify(r.body)}`).toBe(200);
    expect(r.body.role).toBe(role === "recruiter" ? "enterprise" : role);
    saveSession(role, r.body);
    await ctx.dispose();
  });
}

setup("Job seeker test account exists and can sign in (created on first run)", async ({}, testInfo) => {
  setup.setTimeout(240_000);
  const ctx = await request.newContext();
  const u = USERS.jobseeker;
  let r = await login(ctx, u.email(), u.password(), "jobseeker");

  if (r.status !== 200) {
    // Create it through the institute's Data upload.
    const inst = await apiAs("institute");
    const csv = await (await inst.get("/api/institute/upload-template.csv")).text();
    const headers = headersFromCsv(csv);
    const file = writeCsv("setup-jobseeker.csv", headers, [{
      "First Name": "E2E", "Last Name": "Jobseeker", Email: u.email(), Phone: uniquePhone(),
      City: "Hyderabad", State: "Telangana", Degree: "ITI", Branch: "Electrical",
      "Key Skills": "Wiring, Panel Installation",
    }]);
    await attachFile(testInfo, file, "Sheet used to create the job seeker");
    const up = await inst.post("/api/institute/upload?skip_duplicates=true", {
      multipart: { file: { name: "setup-jobseeker.csv", mimeType: "text/csv", buffer: fs.readFileSync(file) } },
    });
    const body = await up.json();
    const row = (body.results || []).find((x) => x.outcome === "created");
    expect(row, `upload result: ${JSON.stringify(body).slice(0, 400)}`).toBeTruthy();

    // The password is hashed in the background after the upload responds.
    let tmp;
    for (let i = 0; i < 30; i++) {
      tmp = await login(ctx, u.email(), row.password, "jobseeker");
      if (tmp.status === 200) break;
      await new Promise((res) => setTimeout(res, 3000));
    }
    expect(tmp.status, "first login with the generated password").toBe(200);

    // Set the configured password (first-login change, no old password needed).
    const cp = await ctx.post(`${API_URL}/api/auth/change-password`, {
      headers: { Authorization: `Bearer ${tmp.body.access_token}` },
      data: { old_password: null, new_password: u.password() },
    });
    expect(cp.status(), await cp.text()).toBe(200);
    r = await login(ctx, u.email(), u.password(), "jobseeker");
  }

  expect(r.status, `job seeker login → ${JSON.stringify(r.body)}`).toBe(200);
  saveSession("jobseeker", r.body);
  await ctx.dispose();
});

setup("Test recruiter is on the Unlimited plan (so test job posts never hit the 5-post limit)", async () => {
  const rec = await apiAs("recruiter");
  const plan = await (await rec.get("/api/enterprise/plan")).json();
  if (plan.plan !== "unlimited" || (plan.expires_at && new Date(plan.expires_at) < new Date(Date.now() + 7 * 864e5))) {
    // Only when needed: each assignment is recorded as revenue in admin reports.
    const admin = await apiAs("admin");
    const r = await admin.post("/api/admin/subscriptions", { data: { email: USERS.recruiter.email(), plan: "unlimited" } });
    expect(r.status(), await r.text()).toBe(200);
  }
  const after = await (await rec.get("/api/enterprise/plan")).json();
  expect(after.plan).toBe("unlimited");
});

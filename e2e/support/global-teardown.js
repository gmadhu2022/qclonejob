// Runs after every test run and removes EVERYTHING the run created:
//   1. through the API: closes [E2E] jobs and deletes [E2E] ads (always works)
//   2. in the database: runs backend/cleanup_e2e_data.py --yes, which deletes
//      the test jobs, test accounts, their applications, the job alerts they
//      triggered, upload/download history and the test Unlimited plan.
//      Only data carrying the pipeline's markers is touched — anything
//      created by people stays.
// Step 2 needs database access: backend/.env locally, or the DATABASE_URL
// secret in GitHub Actions. Without it, step 1 still runs and a warning says
// the full clean-up was skipped.
import { request } from "@playwright/test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { API_URL, USERS, RUN_ID, ROOT, DATA_DIR } from "./env.js";
import { login } from "./api.js";

async function as(role) {
  const ctx = await request.newContext();
  const u = USERS[role];
  const r = await login(ctx, u.email(), u.password(), u.portal);
  await ctx.dispose();
  if (r.status !== 200) return null;
  return request.newContext({ baseURL: API_URL, timeout: 60_000,
                              extraHTTPHeaders: { Authorization: `Bearer ${r.body.access_token}` } });
}

export default async function globalTeardown() {
  const isE2E = (t) => /^\[E2E /.test(t || "");
  let closed = 0, removed = 0;
  try {
    const rec = await as("recruiter");
    if (rec) {
      const jobs = await (await rec.get("/api/enterprise/jobs")).json().catch(() => []);
      for (const j of Array.isArray(jobs) ? jobs : []) {
        if (isE2E(j.title) && j.status === "active") {
          const r = await rec.put(`/api/enterprise/jobs/${j.id}/status`, { data: { status: "closed" } });
          if (r.ok()) closed++;
        }
      }
      const banners = await (await rec.get("/api/enterprise/banners")).json().catch(() => []);
      for (const b of Array.isArray(banners) ? banners : []) {
        if (isE2E(b.title)) { if ((await rec.delete(`/api/enterprise/banners/${b.id}`)).ok()) removed++; }
      }
      await rec.dispose();
    }
    const inst = await as("institute");
    if (inst) {
      const ads = await (await inst.get("/api/institute/ads")).json().catch(() => []);
      for (const a of Array.isArray(ads) ? ads : (ads.ads || ads.items || [])) {
        if (isE2E(a.title)) { if ((await inst.delete(`/api/institute/ads/${a.id}`)).ok()) removed++; }
      }
      await inst.dispose();
    }
  } catch (e) {
    console.warn(`[teardown] clean-up incomplete: ${e.message}`);
  }
  // Keep every sample file the run used next to the report.
  try {
    const dest = path.join(ROOT, "reports", "sample-files");
    fs.mkdirSync(dest, { recursive: true });
    for (const f of fs.readdirSync(DATA_DIR)) fs.copyFileSync(path.join(DATA_DIR, f), path.join(dest, f));
  } catch { /* nothing generated */ }
  // Full clean-up in the database.
  const log = [];
  try {
    const backend = path.resolve(ROOT, "..", "backend");
    const hasDb = !!process.env.DATABASE_URL || fs.existsSync(path.join(backend, ".env"));
    if (process.env.E2E_SKIP_DB_CLEANUP === "1") {
      log.push("Database clean-up skipped (E2E_SKIP_DB_CLEANUP=1). Run: python backend/cleanup_e2e_data.py --yes");
    } else if (!hasDb) {
      log.push("Database clean-up SKIPPED: no DATABASE_URL and no backend/.env. Test data is still in the database — run: python backend/cleanup_e2e_data.py --yes");
    } else {
      const venv = path.resolve(ROOT, "..", "hire", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
      const py = process.env.E2E_PYTHON || (fs.existsSync(venv) ? venv : (process.platform === "win32" ? "python" : "python3"));
      const r = spawnSync(py, ["cleanup_e2e_data.py", "--yes"], { cwd: backend, encoding: "utf8", timeout: 300_000 });
      const out = `${r.stdout || ""}${r.stderr || ""}`.split(/\r?\n/).filter((l) => l.trim() && !/warn/i.test(l));
      log.push(r.status === 0 ? "Database clean-up done — only test-pipeline data was removed:" : `Database clean-up FAILED (exit ${r.status}):`);
      log.push(...out.filter((l) => /deleted|Stopped|Done|TOTAL|Error/i.test(l)));
    }
  } catch (e) {
    log.push(`Database clean-up FAILED: ${e.message}`);
  }
  fs.mkdirSync(path.join(ROOT, "reports"), { recursive: true });
  fs.writeFileSync(path.join(ROOT, "reports", "cleanup.txt"), log.join("\n") + "\n");
  console.log("[teardown] " + log.join("\n[teardown] "));

  console.log(`[teardown] run ${RUN_ID}: closed ${closed} test job(s), removed ${removed} test ad(s)`);
}

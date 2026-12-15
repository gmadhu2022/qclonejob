// JobBay end-to-end test pipeline.
//
// Projects run in this order:
//   setup       sign every test user in, create the test job seeker if needed
//   api         backend checks (no browser)
//   public      public pages: home, about, services, contact, login, register, Stella
//   admin / recruiter / institute / jobseeker   every page and feature of each portal
//   flows       journeys that cross portals (recruiter posts → seeker applies → …)
//   security    each role is kept out of the others' pages and APIs
//   mobile      the site and all four portals on a phone-sized screen
// After everything: support/global-teardown.js closes/deletes what the run created.
import { defineConfig, devices } from "@playwright/test";
import path from "node:path";
import { BASE_URL, AUTH_DIR } from "./support/env.js";

const session = (role) => ({ storageState: path.join(AUTH_DIR, `${role}.json`) });
const CI = !!process.env.CI;

export default defineConfig({
  testDir: "./tests",
  outputDir: "./test-results",
  timeout: 120_000,                 // the free-tier API can be slow to wake
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: CI ? 2 : 2,              // gentle on a small server
  retries: CI ? 1 : 0,
  forbidOnly: CI,
  globalTeardown: "./support/global-teardown.js",
  reporter: [
    ["list"],
    ["html", { outputFolder: "reports/html", open: "never" }],
    ["json", { outputFile: "reports/results.json" }],
    ["./support/summary-reporter.js", { outputFile: "reports/summary.md" }],
  ],
  use: {
    baseURL: BASE_URL,
    ...devices["Desktop Chrome"],
    viewport: { width: 1366, height: 800 },
    actionTimeout: 20_000,
    navigationTimeout: 90_000,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /00-setup\/.*\.setup\.js/ },
    { name: "api", testMatch: /01-api\/.*\.spec\.js/, dependencies: ["setup"] },
    { name: "public", testMatch: /02-public\/.*\.spec\.js/, dependencies: ["setup"] },
    { name: "admin", testMatch: /03-admin\/.*\.spec\.js/, dependencies: ["setup"], use: session("admin") },
    { name: "recruiter", testMatch: /04-recruiter\/.*\.spec\.js/, dependencies: ["setup"], use: session("recruiter") },
    { name: "institute", testMatch: /05-institute\/.*\.spec\.js/, dependencies: ["setup"], use: session("institute") },
    { name: "jobseeker", testMatch: /06-jobseeker\/.*\.spec\.js/, dependencies: ["setup"], use: session("jobseeker") },
    { name: "flows", testMatch: /07-flows\/.*\.spec\.js/, dependencies: ["setup"] },
    { name: "security", testMatch: /08-security\/.*\.spec\.js/, dependencies: ["setup"] },
    { name: "mobile", testMatch: /09-mobile\/.*\.spec\.js/, dependencies: ["setup"],
      use: { ...devices["Pixel 7"] } },
  ],
});

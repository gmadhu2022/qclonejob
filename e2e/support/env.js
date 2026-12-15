// Configuration for every test, read once from .env (locally) or the
// environment (CI). Nothing secret has a default.
import "dotenv/config";
import path from "node:path";

// Plain __dirname: the suite runs as CommonJS (Playwright's ES-module mode
// hangs on Node 24), and Playwright still accepts `import` syntax.
export const ROOT = path.resolve(__dirname, "..");
export const AUTH_DIR = path.join(ROOT, ".auth");
export const DATA_DIR = path.join(ROOT, "test-data", "generated");

const strip = (u) => (u || "").replace(/\/+$/, "");
export const BASE_URL = strip(process.env.BASE_URL || "https://www.jobbay.in");
export const API_URL = strip(process.env.API_URL || "https://api.jobbay.in");

function need(name) {
  const v = process.env[name];
  if (!v) throw new Error(`Missing ${name}. Copy e2e/.env.example to e2e/.env and fill it in (or set the GitHub Secret).`);
  return v;
}

/** Portal role key -> credentials. `portal` is the tab on the login page. */
export const USERS = {
  admin:     { email: () => need("ADMIN_EMAIL").toLowerCase(),     password: () => need("ADMIN_PASSWORD"),     portal: null,         home: "/admin" },
  recruiter: { email: () => need("RECRUITER_EMAIL").toLowerCase(), password: () => need("RECRUITER_PASSWORD"), portal: "enterprise", home: "/enterprise" },
  institute: { email: () => need("INSTITUTE_EMAIL").toLowerCase(), password: () => need("INSTITUTE_PASSWORD"), portal: "institute",  home: "/institute" },
  jobseeker: { email: () => need("JOBSEEKER_EMAIL").toLowerCase(), password: () => need("JOBSEEKER_PASSWORD"), portal: "jobseeker",  home: "/jobseeker" },
};

export const MAILBOX = (process.env.E2E_MAILBOX || "support@jobbay.in").toLowerCase();

/** One id per run, stamped on everything the tests create so it can be
 *  recognised (and cleaned up) — e.g. "[E2E 0612-1430] Electrician". */
const d = new Date();
const pad = (n) => String(n).padStart(2, "0");
export const RUN_ID = process.env.E2E_RUN_ID
  || `${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
process.env.E2E_RUN_ID = RUN_ID;            // same id in every worker
export const TAG = `[E2E ${RUN_ID}]`;

/** A plus-address in the test mailbox, e.g. support+e2e-0612-1430-a@jobbay.in */
export function mailboxAddress(suffix) {
  const [user, domain] = MAILBOX.split("@");
  return `${user}+e2e-${RUN_ID}-${suffix}@${domain}`.toLowerCase();
}

/** A 10-digit Indian mobile number that is very unlikely to exist. */
export function uniquePhone() {
  return "9" + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 1000)).padStart(3, "0");
}

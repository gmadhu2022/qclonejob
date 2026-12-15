// Small API client used for setup, assertions and clean-up. Talks to the same
// backend the site uses, with the same login the site does.
import { request as pwRequest } from "@playwright/test";
import { API_URL, USERS } from "./env.js";

const tokenCache = new Map();

/** POST /api/auth/login exactly as the login page does. Returns the token body. */
export async function login(ctx, email, password, portal) {
  const q = portal ? `?expected_role=${portal}` : "";
  const res = await ctx.post(`${API_URL}/api/auth/login${q}`, {
    form: { username: email, password },
    timeout: 120_000,               // a sleeping free-tier server takes ~60 s to wake
  });
  return { status: res.status(), body: await res.json().catch(() => ({})) };
}

/** A request context already signed in as one of the test users. */
export async function apiAs(role) {
  const u = USERS[role];
  let token = tokenCache.get(role);
  if (!token) {
    const anon = await pwRequest.newContext();
    const r = await login(anon, u.email(), u.password(), u.portal);
    await anon.dispose();
    if (r.status !== 200) throw new Error(`${role} login failed (${r.status}): ${JSON.stringify(r.body)}`);
    token = r.body.access_token;
    tokenCache.set(role, token);
  }
  return pwRequest.newContext({
    baseURL: API_URL,
    extraHTTPHeaders: { Authorization: `Bearer ${token}` },
    timeout: 120_000,
  });
}

/** An anonymous request context against the API. */
export function apiAnon() {
  return pwRequest.newContext({ baseURL: API_URL, timeout: 120_000 });
}

/** Throw with the server's message when a call fails — far more useful in a
 *  report than "expected 200, received 400". */
export async function ok(resPromise, what) {
  const res = await resPromise;
  if (!res.ok()) {
    throw new Error(`${what} failed: HTTP ${res.status()} ${await res.text().then((t) => t.slice(0, 300))}`);
  }
  const ct = res.headers()["content-type"] || "";
  return ct.includes("json") ? res.json() : res.body();
}

/** A job with every field the server requires. Titles always start with the
 *  run tag so teardown can find and close them. */
export function jobPayload(title, extra = {}) {
  return {
    title, location: "Hyderabad", shift: "Day shift", key_skills: ["Wiring", "Maintenance"],
    description: "Automated test posting created by the JobBay test pipeline. It is closed automatically after the run.",
    no_of_positions: 1, job_type: "full_time", experience: "0-1 years", ...extra,
  };
}

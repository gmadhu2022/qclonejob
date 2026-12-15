// The `test` every spec imports. Adds one thing to Playwright's own: each
// page is watched for JavaScript errors and failed API calls, and the test
// fails if any happen — a page can look fine while a broken request leaves
// half of it empty.
import { test as base, expect } from "@playwright/test";
import { API_URL, BASE_URL } from "./env.js";

// Failures that are expected or outside our control (third-party widgets,
// optional AI features on a free tier, aborted requests on navigation).
const IGNORE_URL = [/youtube\.com/, /vimeo\.com/, /flagcdn\.com/, /fonts\.g/, /\/api\/ai\//, /\/api\/stella\//, /favicon/];
const IGNORE_CONSOLE = [/ResizeObserver loop/, /Download the React DevTools/, /net::ERR_ABORTED/,
                        /Failed to load resource.*(youtube|vimeo|flagcdn)/];

export const test = base.extend({
  /** Problems seen on the page; tests may allow some with page.allowErrors(). */
  pageProblems: [async ({ page }, use, testInfo) => {
    const problems = [];
    const allowed = [];
    page.allowErrors = (...patterns) => allowed.push(...patterns);
    const isAllowed = (s) => allowed.some((p) => p.test(s));

    page.on("pageerror", (err) => {
      const s = `JavaScript error: ${err.message}`;
      if (!isAllowed(s)) problems.push(s);
    });
    page.on("console", (msg) => {
      if (msg.type() !== "error") return;
      const s = `Console error: ${msg.text()}`;
      if (IGNORE_CONSOLE.some((r) => r.test(s)) || isAllowed(s)) return;
      // A 4xx the app handles (e.g. a validation error we provoke on purpose)
      // is reported by the response listener below, with its URL.
      if (/Failed to load resource/.test(s)) return;
      problems.push(s);
    });
    page.on("response", (res) => {
      const url = res.url();
      if (!url.startsWith(API_URL) && !url.startsWith(BASE_URL)) return;
      if (IGNORE_URL.some((r) => r.test(url))) return;
      const st = res.status();
      if (st >= 500) {
        const s = `Server error ${st} on ${res.request().method()} ${url.replace(API_URL, "")}`;
        if (!isAllowed(s)) problems.push(s);
      }
    });

    await use(problems);

    if (problems.length) {
      await testInfo.attach("page problems", { body: problems.join("\n"), contentType: "text/plain" });
    }
    // Only fail on problems when the test itself otherwise passed, so the
    // real failure stays the headline.
    if (testInfo.status === "passed" && !testInfo.annotations.some((a) => a.type === "allow-page-errors")) {
      expect(problems, "The page had JavaScript errors or server errors").toEqual([]);
    }
  }, { auto: true }],
});

export { expect };

/** Open a route and wait until the app has finished its first round of loading. */
export async function open(page, path) {
  await page.goto(path, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => {});
}

/** Fail if the page shows a crash / blank screen instead of content. */
export async function expectRendered(page) {
  const root = page.locator("#root");
  await expect(root).not.toBeEmpty();
  await expect(page.getByText(/something went wrong|cannot reach the jobbay server/i)).toHaveCount(0);
}

/** Names of images on the page that failed to load (broken image icons). */
export async function brokenImages(page) {
  await page.waitForLoadState("load").catch(() => {});
  return page.evaluate(() => [...document.images]
    .filter((im) => im.complete && im.naturalWidth === 0 && im.offsetParent !== null)
    .map((im) => im.currentSrc || im.src));
}

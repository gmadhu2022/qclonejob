// Public website: every page a visitor can reach without signing in.
import { test, expect, open, expectRendered, brokenImages } from "../../support/fixtures.js";

const PAGES = [
  ["/", "Home"],
  ["/about", "About Us"],
  ["/services/job-search", "Services › Job Seekers"],
  ["/services/recruitment", "Services › Enterprise"],
  ["/services/institute", "Services › Institute"],
  ["/services/promotions", "Services › Promotions"],
  ["/contact", "Write to us (contact)"],
  ["/login", "Login"],
  ["/register", "Register (choose account type)"],
  ["/register/jobseeker", "Register › Job seeker"],
  ["/register/enterprise", "Register › Recruiter"],
  ["/register/institute", "Register › Institute"],
  ["/forgot-password", "Forgot password"],
];

test.describe("Every public page opens without errors", () => {
  for (const [path, name] of PAGES) {
    test(`${name} page loads (${path})`, async ({ page }) => {
      await open(page, path);
      await expectRendered(page);
      expect(await brokenImages(page), "images that failed to load").toEqual([]);
      // The JobBay logo/name is in the header on every page.
      await expect(page.locator("header").getByText("JobBay").first()
        .or(page.getByRole("img", { name: /jobbay/i }).first()).first()).toBeVisible();
    });
  }
});

test.describe("Services tabs", () => {
  test("Enterprise, Institute and Job Seekers tabs each show their own text and picture", async ({ page }) => {
    await open(page, "/services/recruitment");
    const tabs = page.getByRole("navigation", { name: "Switch service" });
    const cases = [
      ["Enterprise Services", /services\/recruitment$/, "Enterprise Services", /recruiter posting a new job/i],
      ["Institute Services", /services\/institute$/, "Institutional Services", /campus placement partnership/i],
      ["Job Seekers Services", /services\/job-search$/, "Job Seekers", /skilled professionals/i],
    ];
    for (const [tab, url, heading, alt] of cases) {
      await tabs.getByRole("link", { name: tab, exact: true }).click();
      await expect(page).toHaveURL(url);
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
      const img = page.getByRole("img", { name: alt });
      await expect(img).toBeVisible();
      expect(await img.evaluate((el) => el.complete && el.naturalWidth > 0), "picture loaded").toBe(true);
    }
  });

  test("Enterprise topics: Resume Search, Job Posting and Ads switch the text", async ({ page }) => {
    await open(page, "/services/recruitment");
    const topics = [
      ["Resume Search", /connect with the next generation of skilled professionals/],
      ["Job Posting", /enabling recruiters to reach the right talent with greater ease/],
      ["Ads", /align with their business needs/],
    ];
    for (const [tab, text] of topics) {
      await page.getByRole("tab", { name: tab, exact: true }).click();
      await expect(page.getByRole("tab", { name: tab, exact: true })).toHaveAttribute("aria-selected", "true");
      await expect(page.getByRole("tabpanel").filter({ hasText: text })).toBeVisible();
    }
    await expect(page.getByText("Our Recruitment Services")).toHaveCount(0);
  });

  test("Job Seekers topics switch; Institute shows its text", async ({ page }) => {
    await open(page, "/services/job-search");
    await expect(page.getByRole("tabpanel").filter({ hasText: /professional resume that showcases your capabilities/ })).toBeVisible();
    await page.getByRole("tab", { name: "Jobs & Apply" }).click();
    await expect(page.getByRole("tabpanel").filter({ hasText: /Jobbay helps you take the next step towards building your career/ })).toBeVisible();
    await open(page, "/services/institute");
    await expect(page.getByText(/bridge the gap between academic learning and industry employment opportunities/)).toBeVisible();
  });

  test("Dots and arrows switch services; no top tab bar; no Promotions in the menu", async ({ page }) => {
    await open(page, "/services/recruitment");
    await expect(page.getByRole("navigation", { name: "Services" })).toHaveCount(0);
    const pager = page.getByRole("navigation", { name: "Switch service" });
    await pager.getByRole("link", { name: /^Next:/ }).click();
    await expect(page).toHaveURL(/services\/institute$/);
    await pager.getByRole("link", { name: /^Previous:/ }).click();
    await expect(page).toHaveURL(/services\/recruitment$/);
    await page.locator("body").press("ArrowRight");
    await expect(page).toHaveURL(/services\/institute$/);
    await page.locator("button[aria-haspopup=menu]", { hasText: /services/i }).first().click();
    const menu = page.getByRole("menu", { name: /services/i });
    await expect(menu.getByRole("menuitem", { name: /Enterprise Services/ })).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: /Promotions/ })).toHaveCount(0);
  });

  test("Text box and picture box are the same height on desktop", async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 900 });
    for (const path of ["/services/recruitment", "/services/institute", "/services/job-search"]) {
      await open(page, path);
      const fig = page.locator("figure").first();
      const card = fig.locator("xpath=preceding-sibling::div[1]");
      const [a, b] = [await card.boundingBox(), await fig.boundingBox()];
      expect(Math.abs(a.height - b.height), `${path}: box heights`).toBeLessThan(3);
    }
  });
});

test.describe("Contact form", () => {
  // These never press Send with valid data, so running the pipeline does not
  // email the team inbox. Delivery itself is covered by the backend check.
  test("Shows the contact form with all fields", async ({ page }) => {
    await open(page, "/contact");
    await expect(page.getByRole("heading", { name: "Send us a message" })).toBeVisible();
    for (const l of ["Full name", "Email address", "Phone (optional)", "Topic", "Subject", "Your message"]) {
      await expect(page.getByLabel(l)).toBeVisible();
    }
    for (const r of ["Job seeker", "Recruiter", "Institute", "Other"]) {
      await expect(page.getByText(r, { exact: true })).toBeVisible();
    }
    await expect(page.getByRole("button", { name: "Send message" })).toBeEnabled();
    await expect(page.getByText("+91-00000-00000")).toHaveCount(0);
  });

  test("Empty or invalid input is caught before sending", async ({ page }) => {
    await open(page, "/contact");
    let posted = false;
    page.on("request", (r) => { if (r.url().includes("/api/public/contact")) posted = true; });
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByText("Please enter your name.")).toBeVisible();
    await expect(page.getByText("Please enter a valid email address.")).toBeVisible();
    await expect(page.getByText("Please write at least 10 characters.")).toBeVisible();
    await page.getByLabel("Email address").fill("not-an-email");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByText("Please enter a valid email address.")).toBeVisible();
    expect(posted, "nothing is sent while the form has errors").toBe(false);
  });
});

test.describe("Header navigation", () => {
  test("Login menu offers Institute, Recruiter and Job Seeker", async ({ page }) => {
    await open(page, "/");
    await page.locator("button[aria-haspopup=menu]", { hasText: /login/i }).first().click();
    const menu = page.getByRole("menu", { name: /login/i });
    for (const l of ["Institute", "Recruiter", "Job Seeker"]) {
      await expect(menu.getByRole("menuitem", { name: new RegExp(l, "i") })).toBeVisible();
    }
  });

  test("Login › Recruiter opens the login page on the Recruiter tab", async ({ page }) => {
    await open(page, "/login?as=enterprise");
    await expect(page.getByRole("radio", { name: /recruiter/i })).toHaveAttribute("aria-checked", "true");
  });
});

test.describe("About Us page content", () => {
  test("Shows the About Us box, the portal picture, and Vision / Mission", async ({ page }) => {
    await open(page, "/about");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Connecting Talent. Empowering Careers.");
    await expect(page.getByText(/passionate Human Resource and Technology professionals/)).toBeVisible();
    const pic = page.getByRole("img", { name: /Recruiters searching candidates/ });
    await expect(pic).toBeVisible();
    expect(await pic.evaluate((img) => img.complete && img.naturalWidth > 0), "About picture loads").toBe(true);
    for (const t of ["Our Vision", "Our Mission", "To build an inclusive employment ecosystem",
                     "To create a technology-driven platform"]) {
      await expect(page.getByText(t, { exact: false }).first(), t).toBeVisible();
    }
  });

  test("Sections from 'Building Talent Ecosystems' to the end are hidden", async ({ page }) => {
    await open(page, "/about");
    for (const t of ["Building Talent Ecosystems", "Who We Serve", "What Makes Us Different?", "Our Commitment",
                     "We build talent pipelines"]) {
      await expect(page.getByText(t, { exact: false }), t).toHaveCount(0);
    }
  });
});

test.describe("Contact page", () => {
  test("Shows real contact details (no placeholder phone number)", async ({ page }) => {
    await open(page, "/contact");
    await expect(page.getByText(/00000-00000/), "placeholder phone number is still on the Contact page").toHaveCount(0);
  });
});

test.describe("Registration forms (validation only — no account is created)", () => {
  for (const [role, label] of [["jobseeker", "Job seeker"], ["enterprise", "Recruiter"], ["institute", "Institute"]]) {
    test(`${label} registration form shows its fields and refuses an empty submit`, async ({ page }) => {
      await open(page, `/register/${role}`);
      await expectRendered(page);
      const inputs = page.locator("form input:visible, input:visible");
      expect(await inputs.count(), "form fields visible").toBeGreaterThan(2);
      const submit = page.getByRole("button", { name: /register|create account|sign up|submit/i }).last();
      if (await submit.isVisible()) {
        await submit.click();
        // Still on the registration page — an empty form must not go through.
        await expect(page).toHaveURL(new RegExp(`/register`));
      }
    });
  }
});

test.describe("Forgot password", () => {
  test("Forgot password page asks for the email address", async ({ page }) => {
    await open(page, "/forgot-password");
    await expect(page.locator("input[type=email], input[type=text]").first()).toBeVisible();
  });
});

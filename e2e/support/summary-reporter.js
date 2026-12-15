// Writes reports/summary.md: one line per test in plain English, grouped by
// area, with ✅ / ❌ / ⏭️. In GitHub Actions the same text is shown on the
// run's Summary page. The full HTML report (screenshots, videos, attached
// sample files) is in reports/html.
import fs from "node:fs";
import path from "node:path";

const AREA = {
  setup: "Sign-in & test accounts", api: "Backend (API)", public: "Public website",
  admin: "Admin portal", recruiter: "Recruiter portal", institute: "Institute portal",
  jobseeker: "Job seeker portal", flows: "End-to-end journeys", security: "Access control & business rules",
  mobile: "Phone screens",
};
const ICON = { passed: "✅", failed: "❌", timedOut: "❌", interrupted: "⚠️", skipped: "⏭️" };

export default class SummaryReporter {
  constructor(opts = {}) {
    this.outputFile = opts.outputFile || "reports/summary.md";
    this.rows = new Map();          // test id -> row (last retry wins)
    this.started = Date.now();
  }

  onBegin() {
    // A clean-up note from a previous run must never appear in this report.
    try { fs.unlinkSync(path.join(path.dirname(this.outputFile), "cleanup.txt")); } catch { /* none */ }
  }

  onTestEnd(test, result) {
    const project = test.parent?.project()?.name || "";
    const titles = test.titlePath().filter(Boolean);
    // titlePath: ["", project, file, ...describes, title] — keep describes + title
    const fileIdx = titles.findIndex((t) => /\.(spec|setup)\.js$/.test(t));
    const name = titles.slice(fileIdx + 1).join(" › ");
    const err = result.error?.message?.split("\n").find((l) => l.trim()) || "";
    this.rows.set(test.id, { project, name, status: result.status, ms: result.duration,
                             err: err.replace(/\u001b\[[0-9;]*m/g, "").slice(0, 220) });
  }

  onEnd(result) {
    const rows = [...this.rows.values()];
    const count = (s) => rows.filter((r) => (s === "failed" ? ["failed", "timedOut"].includes(r.status) : r.status === s)).length;
    const passed = count("passed"), failed = count("failed"), skipped = count("skipped");
    const mins = ((Date.now() - this.started) / 60000).toFixed(1);

    let md = `# JobBay automated test report\n\n`;
    md += `**${failed ? "❌ Some checks failed" : "✅ All checks passed"}** — `
        + `${passed} passed, ${failed} failed, ${skipped} skipped · ${mins} min · ${new Date().toLocaleString("en-IN")}\n\n`;
    md += `Site: ${process.env.BASE_URL || "https://www.jobbay.in"}\n\n`;

    for (const [key, label] of Object.entries(AREA)) {
      const group = rows.filter((r) => r.project === key);
      if (!group.length) continue;
      const bad = group.filter((r) => ["failed", "timedOut"].includes(r.status)).length;
      md += `## ${bad ? "❌" : "✅"} ${label} (${group.length - bad}/${group.length})\n\n`;
      for (const r of group) {
        md += `- ${ICON[r.status] || "•"} ${r.name}`;
        if (["failed", "timedOut"].includes(r.status) && r.err) md += `\n  - _Why:_ ${r.err}`;
        md += "\n";
      }
      md += "\n";
    }
    this.md = md;
    // Written in onExit, which runs AFTER the global teardown — so the
    // clean-up result can be included. Written here too in case the run is
    // interrupted before onExit.
    this.write(false);
  }

  onExit() {
    this.write(true);
  }

  write(final) {
    let md = this.md || "";
    if (final) {
      try {
        const c = fs.readFileSync(path.join(path.dirname(this.outputFile), "cleanup.txt"), "utf8").trim();
        if (c) md += `## 🧹 Test data clean-up\n\n\`\`\`\n${c}\n\`\`\`\n\n`;
      } catch { /* teardown did not run */ }
    }
    md += `---\nOpen **reports/html/index.html** for screenshots, videos and the sample files each test used.\n`;
    fs.mkdirSync(path.dirname(this.outputFile), { recursive: true });
    fs.writeFileSync(this.outputFile, md, "utf8");
    if (final && process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
  }
}

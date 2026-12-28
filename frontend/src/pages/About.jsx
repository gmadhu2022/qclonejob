import { Link } from "react-router-dom";
import SiteHeader from "../components/SiteHeader";
import { IconUser, IconBriefcase, IconBuilding, IconSearch, IconDoc } from "../components/icons";
import aboutPortal from "../assets/about/about-portal.webp";

/* Sections from "Building Talent Ecosystems" to the end of the page are kept
   in the code but not shown. Set to true to bring them back unchanged. */
const SHOW_EXTENDED_SECTIONS = false;

/**
 * About us.
 *
 * NOT built on StaticPage. That wrapper is an auth card — max-w-md, one
 * bordered box — which is right for a two-line privacy notice and wrong for
 * nine sections: the text would run at roughly forty characters a line for
 * three screens, which nobody reads.
 *
 * The richness here is typographic, not decorative: a wide display size for
 * the lede, a measured ~68-character column for body copy, and a clear step
 * between section headings and prose. No new colours and no new fonts — the
 * existing navy/brandgreen palette and Inter, used with more contrast.
 */
export default function About() {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <SiteHeader />

      {/* ---------------- Lede ----------------
          Same design as the Services pages: heading centred above two boxes
          of exactly the same height — text (left) and picture (right). */}
      {/* ---------------- Lede + Vision / Mission ----------------
          One screen on desktop, like the Services pages: the heading on one
          line, two boxes of the same size (text | picture), then Vision and
          Mission side by side. */}
      <section className="relative flex flex-1 flex-col overflow-hidden border-b border-slate-100">
        <div className="absolute inset-0 bg-gradient-to-b from-navy-50/80 via-white to-white" />
        <div aria-hidden="true" className="pointer-events-none absolute -left-32 top-0 h-96 w-96 rounded-full bg-navy-100/60 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 bottom-0 h-96 w-96 rounded-full bg-brandgreen-100/60 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.35] [background-image:radial-gradient(#c7d2fe_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_bottom,black,transparent_70%)]" />

        <div className="relative mx-auto flex w-full max-w-6xl flex-1 flex-col px-5 pb-3 pt-3 sm:px-6">
          <div className="pay-fade flex flex-col items-center text-center">
            <span className="inline-flex items-center gap-2 rounded-full bg-brandgreen-50 px-3 py-0.5 ring-1 ring-inset ring-brandgreen-100">
              <span className="h-1.5 w-1.5 rounded-full bg-brandgreen" />
              <Eyebrow>About Us</Eyebrow>
            </span>
            <h1 className="mt-2 text-[26px] font-extrabold leading-[1.15] tracking-tight text-slate-900 sm:text-[28px] lg:whitespace-nowrap">
              Connecting Talent.{" "}
              <span className="bg-gradient-to-r from-navy to-violet-600 bg-clip-text text-transparent">Empowering Careers.</span>{" "}
              Enabling Opportunities.
            </h1>
          </div>

          <div className="mt-3 grid flex-1 items-stretch gap-6 lg:grid-cols-2 lg:gap-7">
            {/* text box */}
            <div className="pay-fade relative flex flex-col justify-center overflow-hidden rounded-[28px] border border-white bg-white/90 p-5 shadow-[0_40px_80px_-40px_rgba(30,27,75,.45)] ring-1 ring-slate-200/70 backdrop-blur-sm sm:px-7 sm:py-4 lg:min-h-[240px]">
              <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-navy via-violet-500 to-brandgreen" />
              <span aria-hidden="true" className="pointer-events-none absolute -right-20 -top-20 h-60 w-60 rounded-full bg-gradient-to-br from-navy-100/60 to-transparent" />
              <span aria-hidden="true" className="pointer-events-none absolute -bottom-10 right-5 select-none font-serif text-[140px] leading-none text-navy/[0.06]">&rdquo;</span>
              <div className="relative space-y-3">
                <p className="border-l-2 border-navy-100 pl-4 text-[14px] leading-[1.65] text-slate-700">
                  We are a group of passionate Human Resource and Technology professionals united by a common vision – to make employment opportunities accessible to every potential resource and help organizations discover the right talent.
                </p>
                <p className="border-l-2 border-navy-100 pl-4 text-[14px] leading-[1.65] text-slate-700">
                  We believe that talent exists everywhere, but access to the right opportunities, industry exposure, and employment channels is not always equal. Our platform is designed to bridge this gap through technology, industry collaboration, and a structured talent discovery model.
                </p>
              </div>
            </div>

            {/* picture box — same frame as the Services pages */}
            <figure className="pay-fade group relative">
              <div aria-hidden="true" className="absolute -inset-4 rounded-[40px] bg-gradient-to-br from-navy/25 via-violet-400/15 to-brandgreen/25 blur-2xl" />
              <div aria-hidden="true" className="absolute -right-3 -top-3 h-24 w-24 rounded-[26px] bg-gradient-to-br from-brandgreen/45 to-transparent" />
              <div aria-hidden="true" className="absolute -bottom-3 -left-3 h-24 w-24 rounded-[26px] bg-gradient-to-tr from-navy/35 to-transparent" />
              <div className="relative h-full rounded-[28px] bg-white p-2 shadow-[0_40px_80px_-35px_rgba(30,27,75,.55)] ring-1 ring-slate-200/80">
                <div className="relative h-full overflow-hidden rounded-[22px]">
                  {/* Phones/tablets: whole picture. Desktop: fills the box,
                      anchored to the bottom so both photos and the banner show. */}
                  <img src={aboutPortal} width="864" height="1044" loading="eager" decoding="async"
                       alt="Recruiters searching candidates and job seekers searching jobs on one portal"
                       className="block h-auto w-full object-cover object-[50%_86%] transition-transform duration-[1200ms] ease-out group-hover:scale-105 lg:absolute lg:inset-0 lg:h-full" />
                  <div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[22px] ring-1 ring-inset ring-white/30" />
                </div>
              </div>
            </figure>
          </div>

          {/* Vision and Mission: plain text, side by side on one line */}
          <div className="pay-fade mt-5 grid gap-4 border-t border-slate-200 pt-4 md:grid-cols-2 md:gap-0 md:divide-x md:divide-slate-200">
            <Pillar title="Our Vision">
              To build an inclusive employment ecosystem that connects every potential resource to meaningful employment opportunities, irrespective of their educational background, location, or career stage.
            </Pillar>
            <Pillar title="Our Mission">
              To create a technology-driven platform that identifies, develops, profiles, and presents niche-skilled resources to potential employers, making talent discovery faster, smarter, and more accessible.
            </Pillar>
          </div>
        </div>
      </section>

      {SHOW_EXTENDED_SECTIONS && (<>
      {/* ---------------- Business model ---------------- */}
      <section className="mx-auto max-w-5xl px-6 py-16">
        <Eyebrow>Our Business Model</Eyebrow>
        <h2 className="mt-2 text-[28px] font-extrabold tracking-tight text-slate-900">
          Building Talent Ecosystems
        </h2>
        <p className="mt-4 max-w-3xl text-[16px] leading-[1.75] text-slate-700">
          Our approach goes beyond traditional job portals. We focus on building a continuous talent
          pipeline by collaborating with educational institutions, skill development centres, training
          academies, and other resource-generating organizations.
        </p>
        <p className="mt-6 text-[15px] font-semibold text-slate-800">
          Our model revolves around three key pillars:
        </p>
        <div className="mt-5 grid gap-5 md:grid-cols-3 stagger">
          {[
            [IconSearch, "Identify & Develop Talent",
             "Partner with educational institutions, training centres, and skill development organizations to identify potential candidates and nurture industry-relevant skills."],
            [IconDoc, "Build & Showcase Talent Profiles",
             "Create structured, verified, and skill-oriented candidate profiles that highlight qualifications, practical skills, certifications, experience, and employment readiness."],
            [IconBriefcase, "Connect Talent to Employment",
             "Leverage our technology platform to present relevant talent profiles to employers, enabling efficient talent discovery, recruitment, and employment opportunities."],
          ].map(([Icon, title, body], i) => (
            <div key={title}
                 className="relative rounded-2xl border border-slate-200 bg-white p-6 shadow-card zoom hover:border-navy-200">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-50 text-navy">
                  <Icon size={18} />
                </span>
                <span className="text-[13px] font-extrabold text-brandgreen-600">0{i + 1}</span>
              </div>
              <h3 className="mt-4 text-lg font-extrabold tracking-tight text-slate-900">{title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-slate-700">{body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ---------------- Who we serve ---------------- */}
      <section className="border-y border-slate-100 bg-slate-50/60 py-16">
        <div className="mx-auto max-w-5xl px-6">
          <Eyebrow>Who We Serve</Eyebrow>
          <h2 className="mt-2 text-[28px] font-extrabold tracking-tight text-slate-900">
            Opportunities across every skill category
          </h2>
          <p className="mt-4 max-w-3xl text-[16px] leading-[1.75] text-slate-700">
            Our platform aims to create opportunities across diverse skill categories and employment
            segments.
          </p>
          <div className="mt-8 grid gap-5 md:grid-cols-3 stagger">
            {[
              [IconUser, "Job Seekers",
               "Fresh graduates, ITI professionals, technical workers, nursing and paramedical professionals, BPO candidates, and experienced niche-skilled resources."],
              [IconBriefcase, "Employers",
               "Organizations looking for qualified, skilled, and employment-ready talent."],
              [IconBuilding, "Institutions",
               "Colleges, training institutes, vocational centres, and skill development organizations seeking better employment outcomes for their students."],
            ].map(([Icon, title, body]) => (
              <div key={title}
                   className="rounded-2xl border border-slate-200 bg-white p-6 zoom hover:border-navy-200">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brandgreen-50 text-brandgreen-600">
                  <Icon size={18} />
                </span>
                <h3 className="mt-4 text-lg font-extrabold tracking-tight text-slate-900">{title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-slate-700">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- What makes us different ---------------- */}
      <Section eyebrow="Why JobBay" title="What Makes Us Different?">
        <p>
          Unlike conventional job portals that primarily depend on candidates searching and applying
          for jobs, our approach emphasizes proactively building and presenting relevant talent pools.
        </p>
        <p>
          We bring together HR expertise, technology capabilities, and institutional partnerships to
          create a structured bridge between talent availability and industry demand.
        </p>
      </Section>

      {/* ---------------- Commitment ---------------- */}
      <section className="border-t border-slate-100 bg-slate-50/60">
        <Section eyebrow="Our Commitment" title="Making every skill count">
          <p>
            We are committed to making every skill count and every opportunity accessible.
          </p>
          <p>
            By connecting institutions, individuals, and employers through a unified technology
            platform, we aspire to create a sustainable employment ecosystem where talent gets
            visibility, employers find the right resources, and institutions become active
            contributors to workforce development.
          </p>
        </Section>
      </section>

      {/* ---------------- Close ---------------- */}
      <section className="mx-auto max-w-3xl px-6 py-16 text-center">
        <p className="text-[22px] font-extrabold italic leading-snug tracking-tight text-navy sm:text-[26px]">
          “We don't just connect job seekers with jobs. We build talent pipelines that connect
          potential with opportunity.”
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link to="/register" className="btn !px-8">Register for free</Link>
          <Link to="/login" className="btn-outline !px-8">Login</Link>
        </div>
      </section>
      </>)}

      <footer className="border-t border-slate-100 py-3 text-center text-xs text-slate-400">
        <Link to="/" className="font-medium text-navy hover:underline">← Back to home</Link>
      </footer>
    </div>
  );
}

/* ---------- Small building blocks, all at module scope ----------
   Declaring a component inside another creates a new type on every render,
   which makes React throw the subtree away instead of updating it. Cheap to
   avoid, expensive to debug. */

function Eyebrow({ children }) {
  return (
    <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-brandgreen-600">
      {children}
    </span>
  );
}

function Section({ eyebrow, title, children }) {
  return (
    <section className="mx-auto max-w-3xl px-6 py-16">
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 className="mt-2 text-[28px] font-extrabold tracking-tight text-slate-900">{title}</h2>
      {/* ~68 characters per line. Wider than this and the eye loses the start
          of the next line; narrower and long paragraphs turn into a column of
          fragments. */}
      <div className="mt-5 space-y-4 text-[16px] leading-[1.75] text-slate-700">{children}</div>
    </section>
  );
}

/* Plain statement: a small label above one paragraph. No card, no icon. */
function Pillar({ icon: Icon, title, children }) {
  // "Our Vision: …" — the title runs straight into its text, one paragraph.
  return (
    <div className="flex items-start gap-3 md:px-6 md:first:pl-0 md:last:pr-0">
      {Icon ? (
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-navy to-violet-600 text-white shadow-sm">
          <Icon size={14} />
        </span>
      ) : (
        <span aria-hidden="true" className="mt-[7px] h-2.5 w-2.5 shrink-0 rounded-full bg-gradient-to-br from-navy via-violet-500 to-brandgreen ring-4 ring-violet-100" />
      )}
      <p className="text-[14px] leading-[1.65] text-slate-700">
        <span className="font-extrabold text-navy">{title}:</span>{" "}{children}
      </p>
    </div>
  );
}

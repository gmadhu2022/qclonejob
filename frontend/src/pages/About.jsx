import { Link } from "react-router-dom";
import SiteHeader from "../components/SiteHeader";
import { IconUser, IconBriefcase, IconBuilding, IconSparkle, IconSearch,
         IconTrend, IconDoc } from "../components/icons";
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
    <div className="min-h-screen bg-white">
      <SiteHeader />

      {/* ---------------- Lede ----------------
          Same design as the Services pages: heading centred above two boxes
          of exactly the same height — text (left) and picture (right). */}
      <section className="relative overflow-hidden border-b border-slate-100">
        <div className="absolute inset-0 bg-gradient-to-b from-navy-50/80 via-white to-white" />
        <div aria-hidden="true" className="pointer-events-none absolute -left-32 top-0 h-96 w-96 rounded-full bg-navy-100/60 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 bottom-0 h-96 w-96 rounded-full bg-brandgreen-100/60 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.35] [background-image:radial-gradient(#c7d2fe_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_bottom,black,transparent_70%)]" />

        <div className="relative mx-auto max-w-6xl px-5 pb-14 pt-10 sm:px-6 lg:pb-16 lg:pt-12">
          <div className="pay-fade flex flex-col items-center text-center">
            <span className="inline-flex items-center gap-2 rounded-full bg-brandgreen-50 px-3 py-1 ring-1 ring-inset ring-brandgreen-100">
              <span className="h-1.5 w-1.5 rounded-full bg-brandgreen" />
              <Eyebrow>About Us</Eyebrow>
            </span>
            <h1 className="mt-4 max-w-4xl text-[32px] font-extrabold leading-[1.12] tracking-tight text-slate-900 sm:text-[42px]">
              Connecting Talent.{" "}
              <span className="bg-gradient-to-r from-navy to-violet-600 bg-clip-text text-transparent">Empowering Careers.</span>{" "}
              Enabling Opportunities.
            </h1>
            <span aria-hidden="true" className="mt-5 block h-1 w-16 rounded-full bg-gradient-to-r from-navy to-brandgreen" />
          </div>

          <div className="mt-9 grid items-stretch gap-8 lg:grid-cols-2 lg:gap-10">
            {/* text box */}
            <div className="pay-fade relative flex flex-col justify-center overflow-hidden rounded-[32px] border border-white bg-white/90 p-7 shadow-[0_40px_80px_-40px_rgba(30,27,75,.45)] ring-1 ring-slate-200/70 backdrop-blur-sm sm:p-10 lg:min-h-[560px]">
              <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-navy via-violet-500 to-brandgreen" />
              <span aria-hidden="true" className="pointer-events-none absolute -right-20 -top-20 h-60 w-60 rounded-full bg-gradient-to-br from-navy-100/60 to-transparent" />
              <span aria-hidden="true" className="pointer-events-none absolute -bottom-8 right-6 select-none font-serif text-[180px] leading-none text-navy/[0.06]">&rdquo;</span>
              <div className="relative">
                <p className="text-[17px] leading-[1.85] text-slate-700 first-letter:float-left first-letter:mr-2 first-letter:text-[56px] first-letter:font-extrabold first-letter:leading-[0.9] first-letter:text-navy">
                  We are a group of passionate Human Resource and Technology professionals united by a common vision – to make employment opportunities accessible to every potential resource and help organizations discover the right talent.
                </p>
                <p className="mt-5 border-l-2 border-navy-100 pl-4 text-[17px] leading-[1.85] text-slate-700">
                  We believe that talent exists everywhere, but access to the right opportunities, industry exposure, and employment channels is not always equal. Our platform is designed to bridge this gap through technology, industry collaboration, and a structured talent discovery model.
                </p>
              </div>
            </div>

            {/* picture box — same frame as the Services pages */}
            <figure className="pay-fade group relative">
              <div aria-hidden="true" className="absolute -inset-4 rounded-[40px] bg-gradient-to-br from-navy/25 via-violet-400/15 to-brandgreen/25 blur-2xl" />
              <div aria-hidden="true" className="absolute -right-3 -top-3 h-28 w-28 rounded-[28px] bg-gradient-to-br from-brandgreen/45 to-transparent" />
              <div aria-hidden="true" className="absolute -bottom-3 -left-3 h-28 w-28 rounded-[28px] bg-gradient-to-tr from-navy/35 to-transparent" />
              <div className="relative h-full rounded-[32px] bg-white p-2 shadow-[0_40px_80px_-35px_rgba(30,27,75,.55)] ring-1 ring-slate-200/80">
                <div className="relative h-full overflow-hidden rounded-[26px]">
                  {/* Phones/tablets: whole picture at its natural height.
                      Desktop: fills the box (anchored to the top) so both boxes match. */}
                  <img src={aboutPortal} width="864" height="1044" loading="eager" decoding="async"
                       alt="Recruiters searching candidates and job seekers searching jobs on one portal"
                       className="block h-auto w-full object-cover object-top transition-transform duration-[1200ms] ease-out group-hover:scale-105 lg:absolute lg:inset-0 lg:h-full" />
                  <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-t from-navy/20 via-transparent to-transparent" />
                  <div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[26px] ring-1 ring-inset ring-white/30" />
                </div>
              </div>
            </figure>
          </div>
        </div>
      </section>

      {/* ---------------- Vision / Mission ---------------- */}
      <section className="border-b border-slate-100 bg-slate-50/60 py-16">
        <div className="mx-auto grid max-w-6xl gap-4 px-6">
          <Pillar icon={IconSparkle} title="Our Vision">
            To build an inclusive employment ecosystem that connects every potential resource to
            meaningful employment opportunities, irrespective of their educational background,
            location, or career stage.
          </Pillar>
          <Pillar icon={IconTrend} title="Our Mission">
            To create a technology-driven platform that identifies, develops, profiles, and presents
            niche-skilled resources to potential employers, making talent discovery faster, smarter,
            and more accessible.
          </Pillar>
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

      <footer className="border-t border-slate-100 py-8 text-center text-xs text-slate-400">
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

/* One row: icon and title on the left, the statement on the same line to the right. */
function Pillar({ icon: Icon, title, children }) {
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-card zoom hover:border-navy-200 sm:flex-row sm:items-center sm:gap-6">
      <div className="flex shrink-0 items-center gap-3 sm:w-48">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brandgreen-50 text-brandgreen-600">
          <Icon size={20} />
        </span>
        <h3 className="text-xl font-extrabold tracking-tight text-slate-900">{title}</h3>
      </div>
      <p className="text-[15px] leading-relaxed text-slate-700 sm:border-l sm:border-slate-100 sm:pl-6">{children}</p>
    </div>
  );
}

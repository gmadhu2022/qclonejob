import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import SiteHeader from "../components/SiteHeader";
import { IconCheck, IconSparkle, IconBriefcase, IconSearch, IconBuilding, IconUser, IconDoc, IconTrend, IconSend } from "../components/icons";
import imgEnterprise from "../assets/services/enterprise.webp";
import imgInstitute from "../assets/services/institute.webp";
import imgJobseeker from "../assets/services/jobseeker.webp";

/**
 * The Services pages: Enterprise, Institute and Job Seekers services (shown as
 * three tabs), plus Promotions.
 *
 * One module, not several files, because they are the same page with different
 * copy — same shell, same section rhythm, same tabs. Split across files, the
 * shared layout would be copied and the copies would drift.
 *
 * Each tab opens with the text on the left and its picture on the right, the
 * two boxes always the same height. The picture is shown whole (never cropped);
 * the space under it holds jump links to the sections further down the page,
 * so it is useful rather than padding. Tabs are real links (/services/...), so
 * each one can be bookmarked and shared.
 */

const TABS = [
  { to: "/services/recruitment", label: "Enterprise Services",  short: "Enterprise",  icon: IconBriefcase },
  { to: "/services/institute",   label: "Institute Services",   short: "Institute",   icon: IconBuilding },
  { to: "/services/job-search",  label: "Job Seekers Services", short: "Job Seekers", icon: IconUser },
];

/* ---------------- shared shell ---------------- */

function ServiceTabs() {
  return (
    <nav aria-label="Services"
         className="mx-auto flex w-full max-w-2xl shrink-0 gap-1 overflow-x-auto rounded-2xl bg-white/90 p-1 shadow-[0_12px_30px_-18px_rgba(30,27,75,.45)] ring-1 ring-slate-200 backdrop-blur">
      {TABS.map(({ to, label, short, icon: Icon }) => (
        <NavLink key={to} to={to}
                 className={({ isActive }) =>
                   `flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-2 text-[12.5px] sm:gap-2 sm:px-3 sm:text-[13px] font-semibold transition-all duration-200
                    ${isActive ? "bg-gradient-to-r from-navy to-violet-600 text-white shadow-md"
                               : "text-slate-600 hover:bg-slate-50 hover:text-navy"}`}>
          <Icon size={16} />
          <span className="sm:hidden">{short}</span>
          <span className="hidden sm:inline">{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}

/* Dots + arrows under the boxes to move between the three services.
   The keyboard's left / right arrow keys do the same. */
function ServicePager() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const i = Math.max(0, TABS.findIndex((t) => t.to === pathname));
  const prev = TABS[(i + TABS.length - 1) % TABS.length];
  const next = TABS[(i + 1) % TABS.length];

  useEffect(() => {
    const onKey = (e) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const tag = (e.target?.tagName || "").toLowerCase();
      if (["input", "textarea", "select"].includes(tag) || e.target?.isContentEditable) return;
      if (e.key === "ArrowLeft") navigate(prev.to);
      if (e.key === "ArrowRight") navigate(next.to);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate, prev.to, next.to]);

  const arrow = "flex h-9 w-9 items-center justify-center rounded-full bg-white text-slate-500 shadow-sm ring-1 ring-slate-200 transition-all hover:-translate-y-0.5 hover:text-navy hover:shadow-md hover:ring-navy-200";
  return (
    <nav aria-label="Switch service" className="flex shrink-0 items-center justify-center gap-3">
      <Link to={prev.to} aria-label={`Previous: ${prev.label}`} title={prev.label} className={arrow}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
      </Link>
      <div className="flex items-center gap-2 rounded-full bg-white/90 px-3.5 py-2.5 shadow-sm ring-1 ring-slate-200">
        {TABS.map((t, k) => (
          <Link key={t.to} to={t.to} aria-label={t.label} title={t.label} aria-current={k === i ? "page" : undefined}
                className={`block h-2.5 rounded-full transition-all duration-300
                  ${k === i ? "w-8 bg-gradient-to-r from-navy to-violet-600" : "w-2.5 bg-slate-300 hover:bg-slate-400"}`} />
        ))}
      </div>
      <Link to={next.to} aria-label={`Next: ${next.label}`} title={next.label} className={arrow}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18l6-6-6-6" /></svg>
      </Link>
    </nav>
  );
}

/* "Join Us" sits right after the last words of the text, on the same line,
   so it adds no height and the box keeps its size. */
function JoinUs({ to }) {
  return (
    <Link to={to}
          className="group ml-2 inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-full bg-gradient-to-r from-navy to-violet-600 px-3 align-middle text-[12px] font-semibold leading-none text-white shadow-[0_6px_14px_-6px_rgba(79,70,229,.8)] transition-all hover:-translate-y-px hover:shadow-[0_8px_18px_-6px_rgba(79,70,229,.9)]">
      Join Us <span aria-hidden="true" className="transition-transform group-hover:translate-x-0.5">→</span>
    </Link>
  );
}

function HeroBackdrop() {
  return (
    <>
      <div className="absolute inset-0 bg-gradient-to-b from-navy-50/80 via-white to-white" />
      <div aria-hidden="true" className="pointer-events-none absolute -left-32 top-0 h-96 w-96 rounded-full bg-navy-100/60 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 bottom-0 h-96 w-96 rounded-full bg-brandgreen-100/60 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.35] [background-image:radial-gradient(#c7d2fe_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_bottom,black,transparent_70%)]" />
    </>
  );
}

function ServiceShell({ eyebrow, title, lede = [], blocks = [], image, imageAlt, imagePos = "center", joinTo, children, cta }) {
  // Which topic is open when a page has several (Enterprise: Resume Search /
  // Job Posting / Ads). All panels stay in the page; only one is shown.
  const [active, setActive] = useState(0);

  return (
    <div className="min-h-screen bg-white">
      <SiteHeader />

      <section className={`relative overflow-hidden border-b border-slate-100
        `}>
        <HeroBackdrop />
        <div className={`relative mx-auto w-full max-w-6xl px-5 sm:px-6
          ${image ? "pb-5 pt-3" : "pb-14 pt-8 lg:pb-16"}`}>
          {image ? <ServicePager /> : <ServiceTabs />}

          {image ? (
            <>
              {/* Two boxes, always the same height: text (left), picture (right). */}
              <div className="mt-3 grid items-stretch gap-6 [--svc-box:400px] lg:grid-cols-2 lg:gap-7">
                <div className="pay-fade relative flex flex-col overflow-hidden rounded-[28px] border border-white bg-white/90 p-5 shadow-[0_40px_80px_-40px_rgba(30,27,75,.45)] ring-1 ring-slate-200/70 backdrop-blur-sm sm:px-6 lg:min-h-[var(--svc-box)]">
                  <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-navy via-violet-500 to-brandgreen" />
                  <span aria-hidden="true" className="pointer-events-none absolute -right-20 -top-20 h-60 w-60 rounded-full bg-gradient-to-br from-navy-100/60 to-transparent" />
                  <h1 className="relative mb-2.5 flex shrink-0 items-center gap-2.5 text-[15px] font-bold tracking-tight text-slate-800">
                    <span aria-hidden="true" className="h-4 w-1 rounded-full bg-gradient-to-b from-navy to-brandgreen" />
                    {title}
                  </h1>

                  {blocks.length > 0 && (
                    <div role="tablist" aria-label={title}
                         className="relative flex shrink-0 gap-1 overflow-x-auto rounded-2xl bg-slate-100/90 p-1 ring-1 ring-inset ring-slate-200/70">
                      {blocks.map(({ icon: Icon, title: t }, i) => (
                        <button key={t} type="button" role="tab" id={`svc-tab-${i}`} aria-controls={`svc-panel-${i}`}
                                aria-selected={i === active} onClick={() => setActive(i)}
                                className={`flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-2 py-2 text-[12.5px] font-semibold transition-all duration-200 sm:px-3 sm:text-[13px]
                                  ${i === active ? "bg-white text-navy shadow-[0_6px_16px_-8px_rgba(30,27,75,.45)] ring-1 ring-slate-200"
                                                 : "text-slate-500 hover:text-navy"}`}>
                          <span className={`hidden h-6 w-6 items-center justify-center rounded-lg transition-colors sm:flex
                                            ${i === active ? "bg-gradient-to-br from-navy to-violet-600 text-white" : "bg-white text-slate-400 ring-1 ring-slate-200"}`}>
                            <Icon size={13} />
                          </span>
                          {t}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Every panel sits in the same grid cell, so the box is as tall
                      as the longest one and never jumps when switching. */}
                  <div className="relative grid flex-1 content-center">
                    {blocks.map(({ icon: Icon, title: t, body }, i) => (
                      <div key={t} role="tabpanel" id={`svc-panel-${i}`} aria-labelledby={`svc-tab-${i}`} aria-hidden={i !== active}
                           className={`self-center pt-2.5 [grid-area:1/1] transition-all duration-500
                             ${i === active ? "translate-y-0 opacity-100" : "pointer-events-none invisible translate-y-2 opacity-0"}`}>
                        <p className="border-l-2 border-navy-100 pl-4 text-[14px] leading-[1.65] text-slate-700">{body}{joinTo && <JoinUs to={joinTo} />}</p>
                      </div>
                    ))}
                    {lede.length > 0 && (
                      <div className="self-center pt-2.5 [grid-area:1/1]">
                        {lede.map((p, i) => (
                          <p key={i} className="border-l-2 border-navy-100 pl-4 text-[14px] leading-[1.65] text-slate-700">
                            {p}{joinTo && i === lede.length - 1 && <JoinUs to={joinTo} />}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Picture fills the whole box, matching the text box's height. */}
                <figure className="pay-fade group relative">
                  <div aria-hidden="true" className="absolute -inset-4 rounded-[40px] bg-gradient-to-br from-navy/25 via-violet-400/15 to-brandgreen/25 blur-2xl" />
                  <div aria-hidden="true" className="absolute -right-3 -top-3 h-28 w-28 rounded-[28px] bg-gradient-to-br from-brandgreen/45 to-transparent" />
                  <div aria-hidden="true" className="absolute -bottom-3 -left-3 h-28 w-28 rounded-[28px] bg-gradient-to-tr from-navy/35 to-transparent" />
                  <div className="relative h-full rounded-[28px] bg-white p-2 shadow-[0_40px_80px_-35px_rgba(30,27,75,.55)] ring-1 ring-slate-200/80">
                    <div className="relative aspect-[16/10] h-full overflow-hidden rounded-[26px] lg:aspect-auto">
                      <img src={image} width="1344" height="756" loading="eager" decoding="async" alt={imageAlt}
                           style={{ objectPosition: imagePos }}
                           className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1200ms] ease-out group-hover:scale-105" />
                      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-t from-navy/25 via-transparent to-transparent" />
                      <div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[26px] ring-1 ring-inset ring-white/30" />
                    </div>
                  </div>
                </figure>
              </div>
            </>
          ) : (
            <div className="mx-auto max-w-4xl pt-10 text-center">
              <h1 className="text-[34px] font-extrabold leading-[1.1] tracking-tight text-slate-900 sm:text-[44px]">
                {title}
              </h1>
              {lede.map((p, i) => (
                <p key={i} className="mx-auto mt-5 max-w-2xl text-[16px] leading-[1.75] text-slate-700">{p}</p>
              ))}
            </div>
          )}
        </div>
      </section>

      {children}

      {cta && (
        <section className="mx-auto max-w-3xl px-6 py-16 text-center">
          <h2 className="text-[26px] font-extrabold tracking-tight text-slate-900">{cta.title}</h2>
          {cta.body.map((p, i) => (
            <p key={i} className="mx-auto mt-3 max-w-xl text-[15px] leading-relaxed text-slate-700">{p}</p>
          ))}
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link to="/register" className="btn !px-8">{cta.primary}</Link>
            <Link to="/contact" className="btn-outline !px-8">Contact us</Link>
          </div>
        </section>
      )}

      <footer className="border-t border-slate-100 py-4 text-center text-xs text-slate-400">
        <Link to="/" className="font-medium text-navy hover:underline">← Back to home</Link>
      </footer>
    </div>
  );
}

function Eyebrow({ children }) {
  return (
    <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-brandgreen-600">
      {children}
    </span>
  );
}

function Band({ id, eyebrow, title, intro, tinted, children, narrow }) {
  return (
    <section id={id} className={`scroll-mt-24 ${tinted ? "border-y border-slate-100 bg-slate-50/60 py-16" : "py-16"}`}>
      <div className={`mx-auto px-6 ${narrow ? "max-w-3xl" : "max-w-5xl"}`}>
        <Eyebrow>{eyebrow}</Eyebrow>
        <h2 className="mt-2 text-[28px] font-extrabold tracking-tight text-slate-900">{title}</h2>
        {intro && (
          <p className="mt-4 max-w-2xl text-[16px] leading-[1.75] text-slate-700">{intro}</p>
        )}
        <div className="mt-8">{children}</div>
      </div>
    </section>
  );
}

/* Numbered, because the source copy numbers them and people refer to "service
   number 6" when they call. The number is the anchor, so it leads. */
function NumberedGrid({ items }) {
  return (
    <div className="grid gap-4 md:grid-cols-2 stagger">
      {items.map(([title, body], i) => (
        <div key={title}
             className="rounded-xl border border-slate-200 bg-white p-5 zoom hover:border-navy-200">
          <div className="flex items-start gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg
                             bg-navy text-[12px] font-bold text-white">
              {i + 1}
            </span>
            <div className="min-w-0">
              <h3 className="font-bold text-slate-900">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{body}</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function TickList({ items, columns = 2 }) {
  return (
    <ul className={`grid gap-x-8 gap-y-3 ${columns === 2 ? "sm:grid-cols-2" : ""}`}>
      {items.map((t) => (
        <li key={t} className="flex items-start gap-3 text-[15px] leading-relaxed text-slate-700">
          <span className="mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full
                           bg-brandgreen text-white">
            <IconCheck size={10} />
          </span>
          {t}
        </li>
      ))}
    </ul>
  );
}

function Tier({ icon: Icon, name, body }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card zoom hover:border-navy-200">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brandgreen-50 text-brandgreen-600">
        <Icon size={18} />
      </span>
      <h3 className="mt-4 text-lg font-extrabold tracking-tight text-slate-900">{name}</h3>
      <p className="mt-2 text-[15px] leading-relaxed text-slate-700">{body}</p>
    </div>
  );
}

/* =====================================================================
   1. PROMOTIONS
   ===================================================================== */
export function Promotions() {
  return (
    <ServiceShell
      title="Promote Your Business. Reach the Right Audience."
      lede={[
        "Welcome to our Commercial Promotion Services, designed to help businesses increase their visibility, promote their services, and connect with a relevant audience through our job portal.",
        "We provide promotional opportunities for companies, recruitment agencies, educational institutions, training providers, and service organizations looking to showcase their offerings to job seekers, employers, and working professionals.",
        "Our platform helps businesses strengthen their online presence, improve brand awareness, and generate potential business opportunities.",
      ]}
      cta={{
        title: "Partner With Us",
        body: [
          "Give your business greater visibility and connect with an audience that matters to your growth.",
          "Whether you want to promote your company, advertise professional services, showcase training programs, or build brand awareness, our Commercial Promotion Services can help you explore new marketing opportunities.",
        ],
        primary: "Get started",
      }}>

      <Band eyebrow="What we offer" title="Our Promotional Services">
        <NumberedGrid items={[
          ["Banner Advertising", "Promote your brand through advertising banners displayed in selected sections of our website. Increase brand visibility and attract the attention of relevant visitors."],
          ["Featured Company Promotion", "Highlight your company profile, services, and business offerings through featured placements on our platform."],
          ["Recruitment Agency Promotion", "Help recruitment agencies showcase their services, hiring expertise, industry specialization, and recruitment opportunities to a wider audience."],
          ["Training and Certification Promotion", "Promote professional training programs, technical courses, certification programs, skill development initiatives, and career-oriented learning opportunities."],
          ["Employer Branding", "Enable organizations to strengthen their employer brand by showcasing company information, workplace culture, career opportunities, and professional growth prospects."],
          ["Sponsored Content", "Promote business announcements, industry updates, educational resources, and career-related content through designated sponsored content sections."],
          ["Email and Newsletter Promotions", "Reach registered users through promotional email campaigns and newsletters, subject to user consent and applicable communication policies."],
          ["Special Promotional Campaigns", "Create customized promotional campaigns based on your business objectives, target audience, campaign duration, and budget."],
        ]} />
      </Band>

      <Band tinted eyebrow="Who it's for" title="Who Can Advertise With Us?"
            intro="Our commercial promotion services are suitable for:">
        <TickList items={[
          "Corporate companies and businesses",
          "Recruitment and staffing agencies",
          "IT companies and technology service providers",
          "Training institutes and certification providers",
          "Colleges and educational institutions",
          "Freelance and consulting service providers",
          "HR technology and recruitment solution companies",
          "Professional development and career coaching organizations",
        ]} />
      </Band>

      <Band eyebrow="The case for it" title="Why Promote Your Business With Us?">
        <TickList items={[
          "Reach an audience interested in employment and professional development.",
          "Improve brand visibility among job seekers and employers.",
          "Showcase your products, services, and business solutions.",
          "Generate relevant inquiries and potential business leads.",
          "Select promotional options according to your marketing objectives.",
          "Explore flexible advertising packages for different business requirements.",
        ]} />
      </Band>

      <Band tinted eyebrow="Packages" title="Advertising Packages"
            intro="We offer flexible promotional opportunities to suit different marketing needs.">
        <div className="grid gap-5 md:grid-cols-3 stagger">
          <Tier icon={IconSearch} name="Basic Promotion"
                body="Entry-level promotional options for businesses looking to establish their presence on our platform." />
          <Tier icon={IconBriefcase} name="Standard Promotion"
                body="Enhanced visibility through selected advertising placements and promotional features." />
          <Tier icon={IconSparkle} name="Premium Promotion"
                body="Expanded promotional opportunities through premium placements and customized campaigns." />
        </div>
        {/* Kept as prose, not a footnote in grey 11px: it is the answer to the
            first question every advertiser asks, and burying it reads evasive. */}
        <p className="mt-6 max-w-2xl text-[15px] leading-relaxed text-slate-700">
          Specific features, campaign duration, pricing, and availability will be provided based
          on the selected package.
        </p>
      </Band>
    </ServiceShell>
  );
}

/* =====================================================================
   2. ENTERPRISE SERVICES
   ===================================================================== */
export function RecruitmentServices() {
  return (
    <ServiceShell
      eyebrow="Enterprise Services"
      title="Enterprise Services"
      image={imgEnterprise}
      joinTo="/register/enterprise"
      imagePos="40% 50%"
      imageAlt="A recruiter posting a new job and reviewing candidate profiles on JobBay"
      blocks={[
        { icon: IconSearch, title: "Resume Search",
          body: "Jobbay.in is a technology-driven candidate search platform that connects enterprises with aspiring, certified and qualified fresher talent across multiple geographies. Through institute-supported resume creation and profile data management, Jobbay builds a structured online talent pool that enables recruiters to discover, search and shortlist suitable candidates based on their hiring requirements. By providing access to emerging talent beyond traditional campus recruitment channels, Jobbay helps organisations build an early-career talent pipeline efficiently. Recruiters can register or subscribe to access the candidate database and connect with the next generation of skilled professionals." },
        { icon: IconBriefcase, title: "Job Posting",
          body: "Jobbay.in provides recruiters with a convenient platform to publish job openings and connect with a wider pool of potential candidates, including passive job seekers. By increasing job visibility across its talent network, the platform helps organisations attract relevant applications quickly. Recruiters can review, screen and shortlist candidates based on their specific hiring requirements, improving the efficiency of the recruitment process. Jobbay simplifies job posting and candidate discovery, enabling recruiters to reach the right talent with greater ease." },
        { icon: IconTrend, title: "Ads",
          body: "Jobbay.in helps enterprises strengthen their employer brand and attract quality talent through targeted advertising solutions. By promoting your organisation's professional profile, workplace culture and career opportunities, the platform increases brand visibility among relevant job seekers. These promotional campaigns help organisations build awareness, establish trust and engage potential candidates, making it easier to attract skilled and motivated professionals who align with their business needs." },
      ]}
    />
  );
}

/* =====================================================================
   3. JOB SEEKERS SERVICES
   ===================================================================== */
export function JobSearchService() {
  return (
    <ServiceShell
      eyebrow="Job Seekers Services"
      title="Job Seekers"
      image={imgJobseeker}
      joinTo="/register/jobseeker"
      imageAlt="Skilled professionals in electrical, electronics, manufacturing, automotive and healthcare roles checking jobs on their devices"
      blocks={[
        { icon: IconDoc, title: "Build Resume",
          body: "Jobbay.in partners with educational and skill-development institutes to connect emerging talent with enterprise career opportunities. The platform transforms your academic achievements, course certifications and skills into a professional resume that showcases your capabilities." },
        { icon: IconSend, title: "Jobs & Apply",
          body: "Your profile becomes visible to enterprises seeking qualified and trained candidates across different industries and geographies. Discover relevant job opportunities shared by recruiters and receive greater exposure to potential employers. With easy profile access and a simplified application process, Jobbay helps you take the next step towards building your career." },
      ]}
    />
  );
}

/* =====================================================================
   4. INSTITUTIONAL SERVICES
   ===================================================================== */
export function InstituteServices() {
  return (
    <ServiceShell
      eyebrow="Institute Services"
      title="Institutional Services"
      image={imgInstitute}
      joinTo="/register/institute"
      imageAlt="An institute placement cell and JobBay signing a campus placement partnership"
      lede={[
        "Jobbay.in partners with educational and skill-development institutes to bridge the gap between academic learning and industry employment opportunities. The platform enables institutes to showcase their courses, skills training and achievements in alignment with evolving industry requirements. Through institute promotion and targeted advertising, Jobbay helps institutions increase their visibility and reach aspiring students across geographies. By transforming student achievements and certifications into professional resumes and showcasing them to enterprises, Jobbay supports placement opportunities and strengthens institutional credibility. Partnering with Jobbay provides institutes with an opportunity to enhance student employability, improve enrolment appeal and build stronger connections with the corporate hiring ecosystem.",
      ]}
    />
  );
}

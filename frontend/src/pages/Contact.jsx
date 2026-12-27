import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import SiteHeader from "../components/SiteHeader";
import { api, apiUrl } from "../lib/api";
import { IconMail, IconGlobe, IconUser, IconBriefcase, IconBuilding, IconSend,
         IconRefresh, IconCheck, IconChat, IconSparkle } from "../components/icons";

/**
 * Contact us.
 *
 * Every message is saved by the API and emailed to the team inbox
 * (CONTACT_INBOX_EMAIL) with Reply-To set to the visitor, so the team answers
 * straight from their mailbox. The visitor never sees the inbox address.
 *
 * Same visual language as About / Services: soft dotted backdrop, centred
 * heading, two boxes of equal height — a brand panel (left) and the form (right).
 */

const ROLES = [
  { id: "jobseeker", label: "Job seeker", icon: IconUser },
  { id: "recruiter", label: "Recruiter", icon: IconBriefcase },
  { id: "institute", label: "Institute", icon: IconBuilding },
  { id: "other", label: "Other", icon: IconChat },
];
const TOPICS = [
  ["feedback", "Feedback"],
  ["support", "Help & support"],
  ["partnership", "Partnership"],
  ["billing", "Plans & billing"],
  ["other", "Something else"],
];
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/;
const PHONE_RE = /^\+?[0-9][0-9 -]{6,18}$/;
const MAX_MSG = 2000;
const EMPTY = { role: "jobseeker", topic: "feedback", name: "", email: "", phone: "",
                subject: "", message: "", captcha_answer: "", website: "" };

function validate(f) {
  const e = {};
  const name = f.name.trim(), subject = f.subject.trim(), message = f.message.trim();
  if (name.length < 2 || name.length > 80) e.name = "Please enter your name.";
  if (!EMAIL_RE.test(f.email.trim())) e.email = "Please enter a valid email address.";
  if (f.phone.trim() && !PHONE_RE.test(f.phone.trim())) e.phone = "Please enter a valid phone number, or leave it empty.";
  if (subject.length < 3 || subject.length > 120) e.subject = "Please add a short subject.";
  if (message.length < 10) e.message = "Please write at least 10 characters.";
  if (message.length > MAX_MSG) e.message = `Please keep it under ${MAX_MSG} characters.`;
  if (!f.captcha_answer.trim()) e.captcha = "Please answer the quick check.";
  return e;
}

export default function Contact() {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState("idle");          // idle | sending | sent
  const [serverError, setServerError] = useState("");
  const [reference, setReference] = useState("");
  const [challenge, setChallenge] = useState(null);
  const [spin, setSpin] = useState(0);
  const formRef = useRef(null);

  const loadCaptcha = async () => {
    setSpin((n) => n + 1);
    try {
      const c = await api.get("/api/auth/captcha", { auth: false });
      setChallenge(c);
    } catch {
      setChallenge({ token: "", question: "" });
    }
    setForm((f) => ({ ...f, captcha_answer: "" }));
  };
  useEffect(() => { loadCaptcha(); }, []);

  const set = (k) => (e) => {
    const v = e?.target ? e.target.value : e;
    setForm((f) => ({ ...f, [k]: v }));
    if (errors[k]) setErrors((x) => ({ ...x, [k]: undefined }));
  };

  const submit = async (e) => {
    e.preventDefault();
    setServerError("");
    const errs = validate(form);
    setErrors(errs);
    if (Object.keys(errs).length) {
      const first = formRef.current?.querySelector(`[data-field="${Object.keys(errs)[0]}"]`);
      first?.focus?.();
      return;
    }
    setStatus("sending");
    try {
      const res = await fetch(apiUrl("/api/public/contact"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, phone: form.phone.trim() || null,
                               captcha_token: challenge?.token || "" }),
      });
      const ct = res.headers.get("content-type") || "";
      const data = ct.includes("application/json") ? await res.json() : null;
      if (!res.ok || !data) {
        const d = data?.detail;
        if (d && typeof d === "object" && d.fields) setErrors(d.fields);
        setServerError((d && (d.message || (typeof d === "string" ? d : ""))) ||
                       "We couldn't send your message. Please try again in a moment.");
        if (d?.fields?.captcha || res.status === 400) loadCaptcha();
        setStatus("idle");
        return;
      }
      setReference(data.reference || "");
      setStatus("sent");
    } catch {
      setServerError("We couldn't reach the server. Please check your connection and try again.");
      setStatus("idle");
    }
  };

  const reset = () => { setForm(EMPTY); setErrors({}); setStatus("idle"); setReference(""); loadCaptcha(); };
  const left = MAX_MSG - form.message.length;

  return (
    <div className="min-h-screen bg-white">
      <SiteHeader />

      {/* ---------- hero band ---------- */}
      <section className="relative isolate overflow-hidden bg-white">
        {/* faint grey grid that fades out — texture without colour */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 [background-image:linear-gradient(rgba(15,23,42,.045)_1px,transparent_1px),linear-gradient(90deg,rgba(15,23,42,.045)_1px,transparent_1px)] [background-size:44px_44px] [mask-image:radial-gradient(ellipse_at_top,black_20%,transparent_70%)]" />

        <div className="pay-fade relative mx-auto flex max-w-4xl flex-col items-center px-5 pb-12 pt-14 text-center sm:px-6 lg:pt-16">
          <span className="inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 shadow-sm ring-1 ring-inset ring-slate-200">
            <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brandgreen opacity-60" /><span className="relative inline-flex h-2 w-2 rounded-full bg-brandgreen" /></span>
            <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-600">Contact Us</span>
          </span>
          <h1 className="mt-5 text-[34px] font-extrabold leading-[1.08] tracking-tight text-slate-900 sm:text-[48px]">
            We&rsquo;d love to <span className="bg-gradient-to-r from-navy via-violet-600 to-brandgreen bg-clip-text text-transparent">hear from you</span>
          </h1>
          <p className="mt-4 max-w-xl text-[16.5px] leading-relaxed text-slate-600">
            Questions, feedback or partnership ideas — send us a message and our team will reply to your email.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-2.5">
            {ROLES.slice(0, 3).map(({ id, label, icon: Icon }) => (
              <span key={id} className="inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-[13px] font-semibold text-slate-700 shadow-sm ring-1 ring-inset ring-slate-200">
                <Icon size={14} /> {label === "Recruiter" ? "Recruiters" : label === "Institute" ? "Institutes" : "Job seekers"}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- cards ---------- */}
      <section className="relative bg-white pb-16">
        <div className="relative mx-auto max-w-6xl px-5 sm:px-6">
          <div className="grid items-stretch gap-6 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] lg:gap-8">
            {/* ---------- info card ---------- */}
            <aside className="pay-fade relative flex flex-col overflow-hidden rounded-[28px] bg-white p-7 shadow-[0_30px_70px_-30px_rgba(15,23,42,.35)] ring-1 ring-slate-200/80 sm:p-8 lg:order-first">
              <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-gradient-to-br from-violet-100 to-transparent" />
              <div className="relative">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-navy to-violet-600 text-white shadow-lg shadow-violet-500/30">
                  <IconChat size={22} />
                </span>
                <h2 className="mt-5 text-[23px] font-extrabold tracking-tight text-slate-900">Get in touch</h2>
                <p className="mt-2 text-[15px] leading-relaxed text-slate-600">
                  Whether you&rsquo;re hiring, looking for your next role or partnering as an institute, we&rsquo;re here to help.
                </p>

                <ul className="mt-6 space-y-3">
                  <li>
                    <a href="mailto:support@jobbay.com"
                       className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-gradient-to-r from-violet-50/80 to-white p-4 transition-all hover:-translate-y-0.5 hover:border-violet-200 hover:shadow-[0_14px_30px_-18px_rgba(124,58,237,.6)]">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-md shadow-violet-500/30"><IconMail size={18} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[11.5px] font-bold uppercase tracking-wider text-slate-400">Email us</span>
                        <span className="block truncate text-[15px] font-semibold text-slate-900">support@jobbay.com</span>
                      </span>
                      <span aria-hidden="true" className="text-slate-300 transition-transform group-hover:translate-x-1 group-hover:text-violet-500">→</span>
                    </a>
                  </li>
                  <li>
                    <a href="https://www.jobbay.in" target="_blank" rel="noreferrer"
                       className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-gradient-to-r from-emerald-50/80 to-white p-4 transition-all hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-[0_14px_30px_-18px_rgba(16,185,129,.6)]">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brandgreen to-emerald-600 text-white shadow-md shadow-emerald-500/30"><IconGlobe size={18} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[11.5px] font-bold uppercase tracking-wider text-slate-400">Website</span>
                        <span className="block truncate text-[15px] font-semibold text-slate-900">www.jobbay.in</span>
                      </span>
                      <span aria-hidden="true" className="text-slate-300 transition-transform group-hover:translate-x-1 group-hover:text-emerald-500">→</span>
                    </a>
                  </li>
                </ul>
              </div>

              <div className="relative mt-8 overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 to-white p-6 lg:mt-auto">
                <div aria-hidden="true" className="pointer-events-none absolute -bottom-12 -right-12 h-36 w-36 rounded-full bg-gradient-to-br from-emerald-100 to-transparent" />
                <span className="relative text-[11.5px] font-bold uppercase tracking-wider text-slate-400">What happens next</span>
                <ol className="relative mt-4 space-y-4 border-l-2 border-dashed border-slate-200 pl-6">
                  {["Your message reaches our team inbox", "We review it carefully", "We reply to the email you give us"].map((t, i) => (
                    <li key={t} className="relative text-[14.5px] font-medium leading-snug text-slate-700">
                      <span className="absolute -left-[37px] top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-gradient-to-br from-brandgreen to-emerald-400 text-[11px] font-bold text-white ring-4 ring-white">{i + 1}</span>
                      {t}
                    </li>
                  ))}
                </ol>
              </div>
            </aside>

            {/* ---------- form ---------- */}
            <div className="pay-fade relative order-first overflow-hidden rounded-[28px] bg-white p-6 shadow-[0_30px_70px_-30px_rgba(15,23,42,.35)] ring-1 ring-slate-200/80 sm:p-9">
              <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-navy via-violet-500 to-brandgreen" />

              {status === "sent" ? (
                <div className="pay-fade flex h-full min-h-[480px] flex-col items-center justify-center text-center" role="status">
                  <span className="relative flex h-20 w-20 items-center justify-center">
                    <span className="absolute inset-0 animate-ping rounded-full bg-brandgreen/25" />
                    <span className="relative flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-brandgreen to-emerald-500 text-white shadow-xl shadow-brandgreen/30">
                      <IconCheck size={36} />
                    </span>
                  </span>
                  <h2 className="mt-6 text-[26px] font-extrabold tracking-tight text-slate-900">Message sent!</h2>
                  <p className="mt-2 max-w-sm text-[15.5px] leading-relaxed text-slate-600">
                    Thank you, {form.name.trim().split(" ")[0] || "there"}. Our team will reply to <span className="font-semibold text-slate-800">{form.email.trim()}</span>.
                  </p>
                  {reference && (
                    <p className="mt-5 rounded-full bg-slate-100 px-4 py-1.5 text-[13px] font-medium text-slate-600 ring-1 ring-slate-200">
                      Reference: <span className="font-bold tracking-wide text-navy">{reference}</span>
                    </p>
                  )}
                  <div className="mt-8 flex flex-wrap justify-center gap-3">
                    <button type="button" onClick={reset} className="btn-outline !px-6">Send another message</button>
                    <Link to="/" className="btn !px-6">Back to home</Link>
                  </div>
                </div>
              ) : (
                <form ref={formRef} onSubmit={submit} noValidate className="relative space-y-5" aria-label="Contact form">
                  <div>
                    <h2 className="text-[20px] font-extrabold tracking-tight text-slate-900">Send us a message</h2>
                    <p className="mt-1 text-[14px] text-slate-500">Fields marked <span className="text-rose-500">*</span> are required.</p>
                  </div>

                  {/* I am a */}
                  <fieldset>
                    <legend className="mb-2 text-[13px] font-semibold text-slate-700">I am a</legend>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {ROLES.map(({ id, label, icon: Icon }) => {
                        const on = form.role === id;
                        return (
                          <label key={id}
                                 className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-[13.5px] font-semibold ring-1 transition-all
                                   ${on ? "bg-gradient-to-r from-navy to-violet-600 text-white shadow-md ring-transparent"
                                        : "bg-white text-slate-600 ring-slate-200 hover:text-navy hover:ring-navy-200"}`}>
                            <input type="radio" name="role" value={id} checked={on} onChange={() => set("role")(id)} className="sr-only" />
                            <Icon size={15} /> {label}
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>

                  <div className="grid gap-5 sm:grid-cols-2">
                    <Field id="name" label="Full name" required value={form.name} onChange={set("name")} error={errors.name}
                           autoComplete="name" maxLength={80} />
                    <Field id="email" label="Email address" type="email" required value={form.email} onChange={set("email")}
                           error={errors.email} autoComplete="email" maxLength={255} />
                    <Field id="phone" label="Phone (optional)" type="tel" value={form.phone} onChange={set("phone")}
                           error={errors.phone} autoComplete="tel" maxLength={20} inputMode="tel" />
                    <div className="relative">
                      <select id="topic" data-field="topic" value={form.topic} onChange={set("topic")}
                              className="peer h-[56px] w-full appearance-none rounded-xl border border-slate-200 bg-white px-4 pb-1.5 pt-5 text-[15px] text-slate-900 outline-none transition focus:border-navy focus:ring-4 focus:ring-navy/10">
                        {TOPICS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </select>
                      <label htmlFor="topic" className="pointer-events-none absolute left-4 top-2 text-[11.5px] font-semibold text-slate-500">Topic</label>
                      <svg aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 9l6 6 6-6" /></svg>
                    </div>
                  </div>

                  <Field id="subject" label="Subject" required value={form.subject} onChange={set("subject")} error={errors.subject} maxLength={120} />

                  <div>
                    <div className="relative">
                      <textarea id="message" data-field="message" rows={5} placeholder=" " value={form.message} onChange={set("message")}
                                maxLength={MAX_MSG} aria-invalid={!!errors.message} aria-describedby="message-help"
                                className={`peer block w-full resize-y rounded-xl border bg-white px-4 pb-3 pt-6 text-[15px] leading-relaxed text-slate-900 outline-none transition focus:ring-4
                                  ${errors.message ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/10" : "border-slate-200 focus:border-navy focus:ring-navy/10"}`} />
                      <FloatLabel htmlFor="message" required>Your message</FloatLabel>
                    </div>
                    <div id="message-help" className="mt-1.5 flex items-center justify-between text-[12.5px]">
                      <span className="text-rose-600">{errors.message || ""}</span>
                      <span className={left < 100 ? "font-semibold text-amber-600" : "text-slate-400"}>{form.message.length}/{MAX_MSG}</span>
                    </div>
                  </div>

                  {/* honeypot — hidden from people, tempting for bots */}
                  <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
                    <label htmlFor="website">Website</label>
                    <input id="website" name="website" tabIndex={-1} autoComplete="off" value={form.website} onChange={set("website")} />
                  </div>

                  {/* quick check */}
                  <div className={`flex flex-wrap items-center gap-3 rounded-2xl bg-slate-50 p-3 ring-1 sm:p-4 ${errors.captcha ? "ring-rose-300" : "ring-slate-200"}`}>
                    <span className="flex items-center gap-2 text-[13.5px] font-semibold text-slate-700">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-navy ring-1 ring-slate-200"><IconSparkle size={15} /></span>
                      Quick check
                    </span>
                    <span className="flex items-center gap-1.5 text-[18px] font-extrabold tabular-nums text-slate-900" aria-live="polite">
                      {challenge?.op ? (<>
                        <Tile>{challenge.a}</Tile><span className="text-slate-400">{challenge.op}</span><Tile>{challenge.b}</Tile><span className="text-slate-400">=</span>
                      </>) : <span className="text-[13px] font-medium text-slate-500">{challenge?.question || "Loading…"}</span>}
                    </span>
                    <input data-field="captcha" inputMode="numeric" aria-label="Answer to the quick check" value={form.captcha_answer}
                           onChange={(e) => set("captcha_answer")(e.target.value.replace(/\D/g, "").slice(0, 2))}
                           className="h-10 w-16 rounded-xl border border-slate-200 bg-white text-center text-[17px] font-bold text-slate-900 outline-none focus:border-navy focus:ring-4 focus:ring-navy/10" />
                    <button type="button" onClick={loadCaptcha} aria-label="Get a new question"
                            className="ml-auto flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 ring-1 ring-slate-200 transition hover:bg-white hover:text-navy">
                      <span key={spin} className="inline-flex animate-[spin_0.6s_ease-out_1]"><IconRefresh size={16} /></span>
                    </button>
                    {errors.captcha && <p className="w-full text-[12.5px] text-rose-600">{errors.captcha}</p>}
                  </div>

                  {serverError && (
                    <div role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-[14px] text-rose-700 ring-1 ring-rose-200">{serverError}</div>
                  )}

                  <button type="submit" disabled={status === "sending"}
                          className="group relative flex h-[54px] w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-navy via-violet-600 to-navy bg-[length:200%_100%] text-[15.5px] font-bold text-white shadow-[0_18px_36px_-16px_rgba(79,70,229,.8)] transition-all duration-500 hover:bg-[position:100%_0] hover:shadow-[0_22px_40px_-14px_rgba(79,70,229,.9)] disabled:cursor-wait disabled:opacity-80">
                    {status === "sending" ? (
                      <><span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" /> Sending…</>
                    ) : (
                      <>Send message <span className="transition-transform group-hover:translate-x-1"><IconSend size={17} /></span></>
                    )}
                  </button>
                  <p className="text-center text-[12.5px] text-slate-400">We only use your details to reply to this message.</p>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-100 bg-white py-8 text-center text-xs text-slate-400">
        <Link to="/" className="font-medium text-navy hover:underline">← Back to home</Link>
      </footer>
    </div>
  );
}

function Tile({ children }) {
  return (
    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-navy shadow-sm ring-1 ring-slate-200">{children}</span>
  );
}

function FloatLabel({ htmlFor, required, children }) {
  return (
    <label htmlFor={htmlFor}
           className="pointer-events-none absolute left-4 top-2 text-[11.5px] font-semibold text-slate-500 transition-all
                      peer-placeholder-shown:top-4 peer-placeholder-shown:text-[15px] peer-placeholder-shown:font-normal peer-placeholder-shown:text-slate-400
                      peer-focus:top-2 peer-focus:text-[11.5px] peer-focus:font-semibold peer-focus:text-navy">
      {children}{required && <span className="text-rose-500"> *</span>}
    </label>
  );
}

function Field({ id, label, required, error, type = "text", ...rest }) {
  return (
    <div>
      <div className="relative">
        <input id={id} data-field={id} type={type} placeholder=" " aria-invalid={!!error}
               aria-describedby={error ? `${id}-err` : undefined} {...rest}
               className={`peer h-[56px] w-full rounded-xl border bg-white px-4 pb-1.5 pt-5 text-[15px] text-slate-900 outline-none transition focus:ring-4
                 ${error ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/10" : "border-slate-200 focus:border-navy focus:ring-navy/10"}`} />
        <FloatLabel htmlFor={id} required={required}>{label}</FloatLabel>
      </div>
      {error && <p id={`${id}-err`} className="mt-1.5 text-[12.5px] text-rose-600">{error}</p>}
    </div>
  );
}

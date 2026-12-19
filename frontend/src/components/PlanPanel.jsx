import { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../lib/api";
import { useDialog } from "./Dialog";
import { IconCheck, IconSparkle } from "./icons";
import CashfreeCheckout from "./payments/CashfreeCheckout";
import PaymentResult from "./payments/PaymentResult";
import { useOrderPolling } from "./payments/hooks";
import { inr } from "./payments/catalog";

/* =====================================================================
   Plan, quota and checkout (recruiters only).

   The quota numbers shown here are a display hint only — the same limits are
   enforced on the write endpoints, so nothing here can be bypassed by editing
   the page.

   Paid plans are bought through Cashfree (components/payments). A plan is
   activated by the SERVER after Cashfree confirms the payment; this page only
   ever reads the result.
   ===================================================================== */

/* =====================================================================
   PlanGate — shown once, on a recruiter's first visit.

   Mounted at the portal shell so it appears whatever page they land on. It
   only fires when the account is on the free Standard plan AND has posted
   nothing yet, which is the closest reliable signal for "just registered"
   without adding a first_login column: an established free-tier user with
   jobs already up is not shown a welcome dialog.

   Dismissal is remembered per session so navigating between tabs doesn't
   re-open it.
   ===================================================================== */
let planGateShown = false;

export function PlanGate() {
  const dialog = useDialog();
  const navigate = useNavigate();

  useEffect(() => {
    if (planGateShown) return;
    api.get("/api/enterprise/plan").then((d) => {
      if (planGateShown) return;
      const brandNew = d.plan === "standard" && d.jobs.used === 0 && d.ads.used === 0;
      if (!brandNew) return;
      planGateShown = true;
      dialog({
        tone: "info",
        title: "Welcome — you're on the Standard plan",
        message: "Standard is free and includes 5 job posts, 1 advertisement with 5-minute "
               + "validity, and 25 resume views.\n\n"
               + "You can start posting straight away, or pick a larger plan now.",
        confirmLabel: "See plans",
        secondary: { label: "Start with Standard" },
        onConfirm: () => navigate("/enterprise/billing"),
      });
    }).catch(() => {});
    // eslint-disable-next-line
  }, []);

  return null;
}

/* Quota banner for the top of any page that creates something. Renders
   nothing while there is still room, so it can be dropped in without
   cluttering the common case. */
export function QuotaNotice({ kind = "jobs" }) {
  const navigate = useNavigate();
  const [d, setD] = useState(null);
  useEffect(() => { api.get("/api/enterprise/plan").then(setD).catch(() => {}); }, []);
  if (!d) return null;
  const q = d[kind];
  if (!q || !q.limit) return null;                 // 0 == unlimited
  const left = q.remaining;
  if (left > 1) return null;                       // plenty left: stay quiet

  const out = left <= 0;
  const noun = kind === "ads" ? "advertisement" : "job post";
  return (
    <div className={`mb-4 flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3
      ${out ? "border-red-200 bg-red-50" : "border-amber-200 bg-amber-50"}`}>
      <span className={`text-sm font-semibold ${out ? "text-red-700" : "text-amber-800"}`}>
        {out
          ? `You've used all ${q.limit} ${noun}${q.limit === 1 ? "" : "s"} on ${d.plan_name}.`
          : `Only 1 ${noun} left on ${d.plan_name}.`}
      </span>
      <div className="flex-1" />
      <button className="btn btn-sm" onClick={() => navigate("/enterprise/billing")}>
        Upgrade plan
      </button>
    </div>
  );
}

export default function PlanPanel() {
  const [data, setData] = useState(null);
  const [checkout, setCheckout] = useState(null);   // plan being paid for
  const [history, setHistory] = useState([]);
  const [params, setParams] = useSearchParams();
  const returnedOrder = params.get("payment_order");   // set when a bank page sends the user back

  const load = useCallback(() => {
    api.get("/api/enterprise/plan").then(setData).catch(() => {});
    api.get("/api/payments/my").then(setHistory).catch(() => {});
  }, []);
  useEffect(() => { load(); }, [load]);

  const closeReturn = () => { params.delete("payment_order"); setParams(params, { replace: true }); load(); };

  if (returnedOrder) return <PaymentReturn orderId={returnedOrder} onClose={closeReturn} />;

  if (!data) return <p className="text-slate-400">Loading…</p>;

  if (checkout) {
    return (
      <CashfreeCheckout
        plan={checkout}
        onBack={() => { setCheckout(null); load(); }}
        onFinished={() => { setCheckout(null); load(); window.scrollTo({ top: 0, behavior: "smooth" }); }}
      />
    );
  }

  const current = data.plans.find((p) => p.key === data.plan) || {};
  const popularKey = (data.plans.find((p) => /popular/i.test(p.tagline || "")) || {}).key || "growth";
  const curIdx = data.plans.findIndex((p) => p.key === data.plan);

  return (
    <div className="max-w-6xl space-y-8">
      {/* ---- header ---- */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-heading text-[24px] font-bold leading-tight text-slate-900">Plans &amp; billing</h2>
          <p className="mt-0.5 text-[13px] text-slate-500">Track what you've used and pick the plan that fits your hiring.</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-navy-50 px-3 py-1 text-[12px] font-semibold text-navy ring-1 ring-inset ring-navy-100">
          <span className="h-1.5 w-1.5 rounded-full bg-brandgreen" /> Current plan: {data.plan_name}
        </span>
      </div>

      {/* ---- current plan summary + usage ---- */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <div className="border-b border-slate-100 p-6 lg:border-b-0 lg:border-r">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">Your plan</p>
            <p className="mt-2 font-heading text-[26px] font-bold leading-none text-slate-900">{data.plan_name}</p>
            <p className="mt-2 text-[13px] text-slate-500">
              {current.price ? `₹${current.price.toLocaleString("en-IN")} for ${current.days} days` : "Free forever"}
            </p>
            <div className="mt-4 space-y-1.5 text-[12.5px] text-slate-600">
              <p className="flex items-center gap-2"><IconCalendarDot />
                {data.expires_at ? <>Renews on <b className="text-slate-800">{new Date(data.expires_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</b></> : "No renewal needed"}
              </p>
              <p className="flex items-center gap-2"><IconCalendarDot />
                Ads stay live for <b className="text-slate-800">{formatMinutes(data.ad_validity_minutes)}</b>
              </p>
            </div>
            {curIdx < data.plans.length - 1 && (
              <a href="#plans" className="btn btn-sm mt-5 !rounded-full !px-5">
                <IconSparkle size={14} /> Upgrade plan
              </a>
            )}
          </div>
          <div className="grid gap-4 p-6 sm:grid-cols-2">
            <QuotaBar label="Job posts" used={data.jobs.used} limit={data.jobs.limit} />
            <QuotaBar label="Advertisements" used={data.ads.used} limit={data.ads.limit} />
          </div>
        </div>
      </div>

      {/* ---- plans ---- */}
      <div id="plans" className="scroll-mt-6">
        <div className="mb-5 text-center">
          <h3 className="font-heading text-[20px] font-bold text-slate-900">Choose the right plan for your hiring</h3>
          <p className="mt-1 text-[13px] text-slate-500">Upgrade any time — your new limits apply as soon as the upgrade completes.</p>
        </div>

        <div className="grid items-stretch gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {data.plans.map((p, i) => {
            const isCurrent = p.key === data.plan;
            const popular = p.key === popularKey;
            const lower = i < curIdx;
            const perDay = p.price && p.days ? Math.round(p.price / p.days) : 0;
            const offer = p.price > 0 && p.pay_amount != null && p.pay_amount < p.price;
            return (
              <div key={p.key}
                   className={`relative flex flex-col rounded-2xl bg-white p-6 transition-all duration-300
                     ${popular ? "border-2 border-navy shadow-[0_20px_45px_-20px_rgba(79,70,229,.55)] xl:-translate-y-2"
                       : isCurrent ? "border-2 border-slate-300"
                       : "border border-slate-200 hover:-translate-y-1 hover:border-navy-200 hover:shadow-cardhover"}`}>
                {popular && (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-navy px-3 py-1 text-[10.5px] font-bold uppercase tracking-wider text-white shadow-md">
                    ★ Most popular
                  </span>
                )}
                {isCurrent && !popular && (
                  <span className="absolute -top-3 left-6 rounded-full bg-slate-800 px-3 py-1 text-[10.5px] font-bold uppercase tracking-wider text-white">
                    Current plan
                  </span>
                )}

                <h4 className="font-heading text-[17px] font-bold text-slate-900">{p.name}</h4>
                <p className="mt-0.5 min-h-[18px] text-[12.5px] text-slate-500">{p.tagline}</p>

                <div className="mt-5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <span className="font-heading text-[34px] font-bold leading-none tracking-tight text-slate-900">
                    {p.price === 0 ? "Free" : inr(offer ? p.pay_amount : p.price)}
                  </span>
                  {offer && <span className="text-[15px] font-semibold text-slate-400 line-through">{inr(p.price)}</span>}
                  {p.price > 0 && <span className="text-[13px] font-medium text-slate-400">/ {p.days} days</span>}
                </div>
                <p className="mt-1.5 h-4 text-[11.5px] font-medium text-brandgreen-600">
                  {offer ? "Introductory price" : perDay ? `≈ ₹${perDay} per day` : p.price === 0 ? "No card needed" : ""}
                </p>

                <button
                  className={`mt-5 w-full rounded-full py-2.5 text-[13.5px] font-semibold transition-all
                    ${isCurrent && p.price > 0 ? "border-[1.5px] border-slate-300 text-slate-700 hover:border-navy hover:text-navy"
                      : isCurrent ? "cursor-default bg-slate-100 text-slate-500"
                      : lower || p.price === 0 ? "cursor-not-allowed border border-slate-200 text-slate-400"
                      : popular ? "bg-navy text-white shadow-md hover:bg-indigo-700"
                      : "border-[1.5px] border-navy text-navy hover:bg-navy hover:text-white"}`}
                  disabled={(isCurrent && p.price === 0) || lower || p.price === 0}
                  onClick={() => setCheckout(p)}>
                  {isCurrent && p.price > 0 ? `Renew ${p.name}`
                    : isCurrent ? <span className="inline-flex items-center gap-1.5"><IconCheck size={14} /> Your current plan</span>
                    : lower || p.price === 0 ? "Included" : `Upgrade to ${p.name}`}
                </button>

                <div className="my-5 h-px bg-slate-100" />
                <p className="mb-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">What's included</p>
                <ul className="flex-1 space-y-2.5">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-start gap-2.5 text-[13px] text-slate-700">
                      <span className={`mt-px flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full
                                        ${popular ? "bg-navy text-white" : "bg-brandgreen-50 text-brandgreen-600"}`}>
                        <IconCheck size={11} strokeWidth={3} />
                      </span>
                      {f}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>

        <p className="mt-5 flex items-center justify-center gap-1.5 text-center text-[12px] text-slate-400">
          Pay securely with UPI, cards, net banking, wallets or pay later · Powered by Cashfree
        </p>
      </div>

      {history.length > 0 && <PaymentHistory rows={history} />}
    </div>
  );
}

/* Landing after a bank / card page sends the user back. The status shown is
   whatever the server confirms with Cashfree — never the URL itself. */
function PaymentReturn({ orderId, onClose }) {
  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");
  const [polls, setPolls] = useState(0);
  const settled = order && ["PAID", "FAILED", "CANCELLED", "EXPIRED"].includes(order.status);
  const giveUp = polls > 40;                      // ~2 minutes of checking

  useEffect(() => {
    api.get(`/api/payments/orders/${encodeURIComponent(orderId)}`)
      .then(setOrder).catch((e) => setError(e.message));
  }, [orderId]);
  useOrderPolling(orderId, !!order && !settled && !giveUp, (o) => { setOrder(o); setPolls((n) => n + 1); });

  return (
    <div className="mx-auto max-w-xl">
      <div className="overflow-hidden rounded-[28px] border border-slate-200 bg-white p-6 shadow-[0_40px_80px_-40px_rgba(15,23,42,.45)] sm:p-10">
        {error ? (
          <div className="py-10 text-center">
            <p className="font-heading text-[19px] font-bold text-slate-900">We couldn't find that payment</p>
            <p className="mt-1 text-[13.5px] text-slate-500">{error}</p>
            <button className="btn mt-6 !rounded-full !px-6" onClick={onClose}>Back to plans</button>
          </div>
        ) : !order || (!settled && !giveUp && order.status !== "PENDING") ? (
          <div className="flex flex-col items-center py-12 text-center">
            <svg className="h-12 w-12 animate-spin text-navy" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" opacity=".15" />
              <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            </svg>
            <p className="mt-5 font-heading text-[18px] font-bold text-slate-900">Confirming your payment…</p>
            <p className="mt-1 text-[13px] text-slate-500">Checking with Cashfree. Please don't close this page.</p>
          </div>
        ) : (
          <PaymentResult
            order={order.status === "ACTIVE" ? { ...order, status: "FAILED", failure_reason: order.failure_reason || "The payment was not completed." } : order}
            onRetry={onClose} onNewOrder={onClose} onClose={onClose} />
        )}
      </div>
    </div>
  );
}

const STATUS_STYLE = {
  PAID: "bg-brandgreen-50 text-brandgreen-700 ring-brandgreen-200",
  PENDING: "bg-amber-50 text-amber-700 ring-amber-200",
  FAILED: "bg-red-50 text-red-700 ring-red-200",
  CANCELLED: "bg-slate-100 text-slate-600 ring-slate-200",
};

function PaymentHistory({ rows }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <h3 className="font-heading text-[16px] font-bold text-slate-900">Payment history</h3>
        <span className="text-[12px] text-slate-400">{rows.length} payment{rows.length === 1 ? "" : "s"}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-[13px]">
          <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <tr><th className="px-5 py-2.5">Date</th><th className="px-3 py-2.5">Plan</th><th className="px-3 py-2.5">Amount</th>
              <th className="px-3 py-2.5">Method</th><th className="px-3 py-2.5">Status</th><th className="px-5 py-2.5">Order ID</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.order_id} className="border-t border-slate-100">
                <td className="whitespace-nowrap px-5 py-3 text-slate-600">{new Date(r.paid_at || r.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</td>
                <td className="px-3 py-3 font-semibold text-slate-800">{r.plan_name}</td>
                <td className="px-3 py-3 font-semibold text-slate-800">{inr(r.amount)}</td>
                <td className="px-3 py-3 text-slate-600">{r.payment_method_label || "—"}</td>
                <td className="px-3 py-3">
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ring-inset ${STATUS_STYLE[r.status] || STATUS_STYLE.CANCELLED}`}>
                    {r.refund_status ? `Refund ${r.refund_status.toLowerCase()}` : r.status === "PAID" ? "Paid" : r.status.charAt(0) + r.status.slice(1).toLowerCase()}
                  </span>
                </td>
                <td className="px-5 py-3 font-mono text-[11.5px] text-slate-500">{r.order_id}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function IconCalendarDot() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
         strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-navy">
      <rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" />
    </svg>
  );
}

function formatMinutes(m) {
  if (!m) return "—";
  if (m < 60) return `${m} minute${m === 1 ? "" : "s"}`;
  if (m < 60 * 24) return `${Math.round(m / 60)} hour(s)`;
  return `${Math.round(m / (60 * 24))} day(s)`;
}

export function QuotaBar({ label, used, limit }) {
  const unlimited = !limit;
  const pct = unlimited ? 0 : Math.min(100, Math.round((used / limit) * 100));
  const full = !unlimited && used >= limit;
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-baseline justify-between">
        <span className="text-[13px] font-semibold text-slate-700">{label}</span>
        <span className="text-[12px] font-semibold text-slate-400">{unlimited ? "Unlimited" : `${pct}% used`}</span>
      </div>
      <p className={`mt-2 font-heading text-[26px] font-bold leading-none tabular-nums ${full ? "text-red-500" : "text-slate-900"}`}>
        {used}<span className="text-[15px] font-semibold text-slate-400"> / {unlimited ? "∞" : limit}</span>
      </p>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full rounded-full transition-all duration-500
            ${full ? "bg-red-400" : pct > 75 ? "bg-amber-400" : "bg-brandgreen"}`}
             style={{ width: unlimited ? "100%" : `${Math.max(3, pct)}%` }} />
      </div>
      <p className="mt-1.5 text-xs text-slate-400">
        {unlimited ? "Unlimited on this plan."
          : full ? "Limit reached — upgrade to add more."
          : `${limit - used} remaining.`}
      </p>
    </div>
  );
}

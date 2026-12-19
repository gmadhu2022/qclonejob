import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../../lib/api";
import { loadCashfree, isMobileDevice } from "../../lib/cashfree";
import { IconCheck, IconLock, IconSearch, IconShield, IconPhone } from "../icons";
import jobbayMark from "../../assets/brand/jobbay-mark.svg";
import { useCashfreeElement, useCountdown, useOrderPolling } from "./hooks";
import PaymentResult from "./PaymentResult";
import {
  BANKS, SANDBOX_BANKS, WALLETS, PAY_LATER, UPI_APPS, SANDBOX_HINTS, inr, initials,
} from "./catalog";

/* =====================================================================
   Cashfree checkout for recruiter plans.

   HOW MONEY FLOWS
   1. POST /api/payments/orders  -> the server creates a Cashfree order and
      returns its payment_session_id (never the secret key).
   2. The recruiter picks a method; Cashfree's official Elements render the
      sensitive fields (card number, CVV, UPI ID) in their own secure frames.
   3. cashfree.pay() sends the payment to Cashfree. Cards and net banking go
      through the bank's page and come back to /enterprise/billing.
   4. The plan is activated ONLY by the server, after Cashfree's API (or a
      signature-verified webhook re-checked against the API) confirms it.
      This component just polls GET /api/payments/orders/:id to show it.
   ===================================================================== */

const METHODS = [
  { key: "upi", label: "UPI", hint: "QR, UPI ID or app", Icon: UpiIcon },
  { key: "card", label: "Cards", hint: "Debit & credit", Icon: CardIcon },
  { key: "netbanking", label: "Net banking", hint: "All major banks", Icon: BankIcon },
  { key: "wallet", label: "Wallets", hint: "PhonePe, Paytm…", Icon: WalletIcon },
  { key: "paylater", label: "Pay later", hint: "Simpl, LazyPay…", Icon: ClockIcon },
  { key: "more", label: "More options", hint: "Every enabled method", Icon: GridIcon },
];

const FINAL = new Set(["PAID", "FAILED", "CANCELLED", "EXPIRED"]);

export default function CashfreeCheckout({ plan, onBack, onFinished }) {
  const [phase, setPhase] = useState("creating");   // creating | needPhone | ready | waiting | result | fatal
  const [order, setOrder] = useState(null);
  const [cashfree, setCashfree] = useState(null);
  const [method, setMethod] = useState("upi");
  const [fatal, setFatal] = useState("");
  const [phone, setPhone] = useState("");
  const [phoneErr, setPhoneErr] = useState("");
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState("");
  const [polling, setPolling] = useState(false);
  const [waitKind, setWaitKind] = useState("");
  const baseline = useRef(null);          // cf_payment_id before the current attempt
  const mobile = useMemo(() => isMobileDevice(), []);
  const sandbox = order?.mode === "sandbox";

  const start = useCallback(async (ph) => {
    setPhase("creating"); setFatal(""); setPayError("");
    try {
      const o = await api.post("/api/payments/orders", { plan: plan.key, ...(ph ? { phone: ph } : {}) });
      setOrder(o);
      setCashfree(await loadCashfree(o.mode));
      setPhase("ready");
    } catch (e) {
      if (/mobile number/i.test(e.message)) { setPhase("needPhone"); setPhoneErr(ph ? e.message : ""); return; }
      setFatal(e.message || "Could not start the payment.");
      setPhase("fatal");
    }
  }, [plan.key]);

  useEffect(() => { start(); }, [start]);

  const returnUrl = order ? `${window.location.origin}/enterprise/billing?payment_order=${encodeURIComponent(order.order_id)}` : "";

  // Trusted status updates from the server.
  const onUpdate = useCallback((o) => {
    setOrder((prev) => ({ ...prev, ...o }));
    if (o.status === "PAID") { setPolling(false); setPhase("result"); return; }
    if (o.status === "EXPIRED") { setPolling(false); setPhase("result"); return; }
    const newAttempt = o.cf_payment_id && o.cf_payment_id !== baseline.current;
    if ((o.status === "FAILED" || o.status === "CANCELLED") && newAttempt) {
      setPolling(false); setPhase("result");
    }
  }, []);
  useOrderPolling(order?.order_id, polling, onUpdate);

  /** Hand a mounted Cashfree component to cashfree.pay(). */
  const payWith = useCallback(async (component, { stay = false, kind = "upi" } = {}) => {
    if (!cashfree || !order?.payment_session_id || !component) return;
    // A QR payment waits for the scan without locking the page.
    if (!stay) setPaying(true);
    setPayError("");
    baseline.current = order.cf_payment_id || null;
    try {
      const res = await cashfree.pay({
        paymentMethod: component,
        paymentSessionId: order.payment_session_id,
        redirect: "if_required",
        redirectTarget: "_self",
        returnUrl,
      });
      if (res?.error) {
        setPayError(res.error.message || "The payment could not be started.");
        setPaying(false);
        return;
      }
      if (res?.redirect) return;            // leaving for the bank / card page
      setPolling(true);
      if (!stay) { setWaitKind(kind); setPhase("waiting"); }
      setPaying(false);
    } catch (e) {
      setPayError(e?.message || "The payment could not be started.");
      setPaying(false);
    }
  }, [cashfree, order, returnUrl]);

  const openHosted = useCallback(async () => {
    if (!cashfree || !order?.payment_session_id) return;
    setPaying(true); setPayError("");
    try {
      const res = await cashfree.checkout({ paymentSessionId: order.payment_session_id, redirectTarget: "_self", returnUrl });
      if (res?.error) { setPayError(res.error.message); setPaying(false); }
    } catch (e) { setPayError(e?.message || "Could not open the checkout."); setPaying(false); }
  }, [cashfree, order, returnUrl]);

  const backToMethods = () => { setPolling(false); setPhase("ready"); setPayError(""); setPaying(false); };

  return (
    <div className="mx-auto max-w-5xl">
      <button onClick={onBack} disabled={paying} className="btn-outline btn-sm mb-4 !rounded-full">← Back to plans</button>

      <div className="overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-[0_40px_80px_-40px_rgba(15,23,42,.45)]">
        {sandbox && (
          <div className="flex items-center justify-center gap-2 bg-amber-400 px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-amber-950">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-950" /> Cashfree sandbox — test payments only, no real money moves
          </div>
        )}

        <div className="grid md:grid-cols-[290px_minmax(0,1fr)]">
          <OrderSummary plan={plan} order={order} />

          <div className="min-h-[560px] p-5 sm:p-8">
            {phase === "creating" && <Centered spinner title="Preparing secure checkout…" sub="Creating your order with Cashfree." />}

            {phase === "fatal" && (
              <Centered title="Checkout unavailable" sub={fatal} tone="error">
                <div className="mt-6 flex gap-2">
                  <button className="btn !rounded-full !px-6" onClick={() => start()}>Try again</button>
                  <button className="btn-outline !rounded-full !px-6" onClick={onBack}>Back to plans</button>
                </div>
              </Centered>
            )}

            {phase === "needPhone" && (
              <form className="pay-fade mx-auto flex max-w-sm flex-col items-center py-10 text-center"
                    onSubmit={(e) => { e.preventDefault(); const d = phone.replace(/\D/g, ""); if (!/^[6-9]\d{9}$/.test(d)) { setPhoneErr("Enter a valid 10-digit mobile number."); return; } start(d); }}>
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-navy-50 text-navy"><IconPhone size={24} /></span>
                <p className="mt-4 font-heading text-[19px] font-bold text-slate-900">Your mobile number</p>
                <p className="mt-1 text-[13px] text-slate-500">Banks and UPI apps need a mobile number to confirm the payment.</p>
                <div className="mt-5 flex w-full items-center rounded-xl border-[1.5px] border-slate-200 bg-white px-3 focus-within:border-navy focus-within:ring-4 focus-within:ring-navy/10">
                  <span className="pr-2 text-[14px] font-semibold text-slate-400">+91</span>
                  <input autoFocus inputMode="numeric" value={phone} maxLength={10} placeholder="98765 43210"
                         onChange={(e) => { setPhone(e.target.value.replace(/\D/g, "")); setPhoneErr(""); }}
                         className="min-w-0 flex-1 bg-transparent py-3 text-[15px] tracking-wide outline-none" />
                </div>
                {phoneErr && <p className="mt-1.5 self-start text-[12px] font-medium text-red-500">{phoneErr}</p>}
                <button className="btn mt-5 w-full !rounded-xl !py-3">Continue to payment</button>
              </form>
            )}

            {phase === "ready" && order && (
              <div className="pay-fade">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="font-heading text-[19px] font-bold text-slate-900">How would you like to pay?</p>
                  <span className="hidden items-center gap-1 text-[11.5px] font-semibold text-slate-400 sm:inline-flex"><IconLock size={12} /> Secured by Cashfree</span>
                </div>

                <div className="mt-5 grid gap-5 lg:grid-cols-[190px_minmax(0,1fr)]">
                  {/* method rail */}
                  <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0">
                    {METHODS.map(({ key, label, hint, Icon }) => {
                      const on = method === key;
                      return (
                        <button key={key} type="button" onClick={() => { setMethod(key); setPayError(""); }}
                                className={`group flex min-w-[150px] items-center gap-3 rounded-2xl border-2 px-3 py-2.5 text-left transition-all duration-200 lg:min-w-0
                                  ${on ? "border-navy bg-gradient-to-r from-navy-50 to-white shadow-[0_8px_20px_-12px_rgba(79,70,229,.6)]" : "border-slate-100 hover:-translate-y-0.5 hover:border-navy-200 hover:bg-slate-50"}`}>
                          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${on ? "bg-navy text-white" : "bg-slate-100 text-slate-500 group-hover:text-navy"}`}>
                            <Icon />
                          </span>
                          <span className="min-w-0">
                            <span className={`block text-[13.5px] font-bold ${on ? "text-navy" : "text-slate-800"}`}>{label}</span>
                            <span className="block truncate text-[11px] text-slate-400">{hint}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* method body */}
                  <div className="relative min-w-0 rounded-2xl border border-slate-100 bg-slate-50/40 p-4 sm:p-5">
                    {method === "upi" && (
                      <UpiPanel cashfree={cashfree} order={order} mobile={mobile} sandbox={sandbox}
                                paying={paying} onPay={payWith} onPoll={setPolling} />
                    )}
                    {method === "card" && <CardPanel cashfree={cashfree} order={order} sandbox={sandbox} paying={paying} onPay={payWith} />}
                    {method === "netbanking" && <NetbankingPanel cashfree={cashfree} order={order} sandbox={sandbox} paying={paying} onPay={payWith} />}
                    {method === "wallet" && (
                      <ProviderPanel key="wallet" type="wallet" title="Choose your wallet" providers={WALLETS} hint={sandbox && SANDBOX_HINTS.wallet}
                                     cashfree={cashfree} order={order} paying={paying} onPay={payWith} />
                    )}
                    {method === "paylater" && (
                      <ProviderPanel key="paylater" type="paylater" title="Buy now, pay later" providers={PAY_LATER} hint={sandbox && SANDBOX_HINTS.paylater}
                                     note="Shown only if you're eligible with the provider."
                                     cashfree={cashfree} order={order} paying={paying} onPay={payWith} />
                    )}
                    {method === "more" && <MorePanel order={order} paying={paying} onOpen={openHosted} />}

                    {payError && (
                      <div className="pay-fade mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[12.5px] font-medium text-red-700">
                        <span className="mt-px">⚠</span> {payError}
                      </div>
                    )}
                  </div>
                </div>

                <TrustStrip />
              </div>
            )}

            {phase === "waiting" && order && (
              <WaitingScreen order={order} kind={waitKind} onCancel={backToMethods} />
            )}

            {phase === "result" && order && (
              <PaymentResult order={order}
                             onRetry={() => { setPhase("ready"); setPayError(""); }}
                             onNewOrder={() => start(order.customer_phone)}
                             onClose={() => onFinished?.(order)} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- summary */
function OrderSummary({ plan, order }) {
  const amount = order?.amount ?? plan.pay_amount ?? plan.price;
  const list = order?.list_price ?? plan.price;
  const discounted = list > amount;
  return (
    <aside className="relative overflow-hidden bg-gradient-to-br from-[#1e1b4b] via-navy to-violet-600 p-6 text-white sm:p-7">
      <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-52 w-52 rounded-full bg-violet-400/30 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 -left-10 h-60 w-60 rounded-full bg-white/10 blur-2xl" />
      <div className="relative">
        <div className="flex items-center gap-2.5">
          <img src={jobbayMark} alt="" className="h-10 w-10 rounded-xl ring-1 ring-white/30" />
          <div>
            <p className="font-heading text-[15px] font-bold leading-tight">JobBay</p>
            <p className="text-[11px] text-white/60">Secure checkout</p>
          </div>
        </div>

        <p className="mt-8 text-[11px] font-bold uppercase tracking-[0.14em] text-white/50">Paying for</p>
        <p className="mt-1 font-heading text-[19px] font-bold">{plan.name} plan</p>
        <p className="text-[12.5px] text-white/70">{plan.days} days · {plan.tagline}</p>

        <div className="mt-6 rounded-2xl bg-white/10 p-4 ring-1 ring-white/15 backdrop-blur">
          <div className="flex justify-between text-[12.5px] text-white/70"><span>Plan price</span><span className={discounted ? "line-through" : ""}>{inr(list)}</span></div>
          {discounted && (
            <div className="mt-1.5 flex justify-between text-[12.5px] text-emerald-300"><span>Introductory offer</span><span>−{inr(list - amount)}</span></div>
          )}
          <div className="mt-3 flex items-end justify-between border-t border-white/15 pt-3">
            <span className="text-[12.5px] font-semibold">Total payable</span>
            <span className="font-heading text-[30px] font-bold leading-none">{inr(amount)}</span>
          </div>
          <p className="mt-2 text-[10.5px] text-white/50">Inclusive of all charges. No convenience fee.</p>
        </div>

        <ul className="mt-6 space-y-2 text-[12px] text-white/80">
          {(plan.features || []).slice(0, 4).map((f) => (
            <li key={f} className="flex items-start gap-2"><IconCheck size={13} className="mt-0.5 shrink-0 text-emerald-300" /> {f}</li>
          ))}
        </ul>

        {order && (
          <p className="mt-7 break-all font-mono text-[10.5px] text-white/45">Order {order.order_id}</p>
        )}
        <p className="mt-2 flex items-center gap-1.5 text-[11px] text-white/55"><IconLock size={11} /> 256-bit encrypted · PCI DSS compliant</p>
      </div>
    </aside>
  );
}

/* ------------------------------------------------------------------- UPI */
function UpiPanel({ cashfree, order, mobile, sandbox, paying, onPay, onPoll }) {
  const modes = mobile ? [["apps", "UPI apps"], ["qr", "Scan QR"], ["id", "UPI ID"]] : [["qr", "Scan QR"], ["id", "UPI ID"]];
  const [mode, setMode] = useState(modes[0][0]);
  useEffect(() => () => onPoll(false), [onPoll]);
  return (
    <div>
      <div className="inline-flex rounded-full bg-slate-100 p-1">
        {modes.map(([k, l]) => (
          <button key={k} type="button" onClick={() => { onPoll(false); setMode(k); }}
                  className={`rounded-full px-4 py-1.5 text-[12.5px] font-semibold transition-all ${mode === k ? "bg-white text-navy shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>
            {l}
          </button>
        ))}
      </div>
      <div className="mt-4">
        {mode === "qr" && <UpiQr cashfree={cashfree} order={order} onPay={onPay} onPoll={onPoll} />}
        {mode === "id" && <UpiId cashfree={cashfree} order={order} sandbox={sandbox} paying={paying} onPay={onPay} />}
        {mode === "apps" && <UpiApps cashfree={cashfree} order={order} paying={paying} onPay={onPay} />}
      </div>
    </div>
  );
}

const QR_SECONDS = 300;

function UpiQr({ cashfree, order, onPay, onPoll }) {
  const [nonce, setNonce] = useState(0);
  const [startedNonce, setStartedNonce] = useState(-1);
  const qr = useCashfreeElement(cashfree, "upiQr", { size: "220px" }, true, nonce);
  const running = startedNonce === nonce && qr.ready;
  const { left, label } = useCountdown(QR_SECONDS, running, nonce);
  const expired = running && left === 0;

  // Generate the dynamic QR as soon as the component is ready, then poll.
  useEffect(() => {
    if (!qr.ready || startedNonce === nonce || !qr.component.current) return;
    setStartedNonce(nonce);
    onPay(qr.component.current, { stay: true, kind: "qr" });
    onPoll(true);
  }, [qr.ready, nonce, startedNonce, onPay, onPoll, qr.component]);

  useEffect(() => { if (expired) onPoll(false); }, [expired, onPoll]);

  return (
    <div className="grid items-center gap-6 sm:grid-cols-[auto_minmax(0,1fr)]">
      <div className="relative mx-auto">
        <div className="relative rounded-3xl bg-white p-4 shadow-[0_20px_45px_-25px_rgba(15,23,42,.5)] ring-1 ring-slate-200">
          {["left-2 top-2 border-l-4 border-t-4 rounded-tl-xl", "right-2 top-2 border-r-4 border-t-4 rounded-tr-xl",
            "left-2 bottom-2 border-l-4 border-b-4 rounded-bl-xl", "right-2 bottom-2 border-r-4 border-b-4 rounded-br-xl"].map((c) => (
            <span key={c} className={`pointer-events-none absolute h-6 w-6 border-navy ${c}`} />
          ))}
          <div className="flex h-[228px] w-[228px] items-center justify-center">
            <div id={qr.id} className={`transition-opacity duration-300 ${qr.ready && !expired ? "opacity-100" : "opacity-0"}`} />
            {!qr.ready && !qr.error && <Spinner className="absolute h-9 w-9 text-navy" />}
          </div>
          {expired && (
            <div className="pay-fade absolute inset-0 flex flex-col items-center justify-center rounded-3xl bg-white/95 text-center">
              <p className="font-heading text-[15px] font-bold text-slate-900">QR code expired</p>
              <p className="mt-1 px-6 text-[12px] text-slate-500">For your security each QR is valid for 5 minutes.</p>
              <button type="button" className="btn btn-sm mt-3 !rounded-full !px-4" onClick={() => setNonce((n) => n + 1)}>Generate new QR</button>
            </div>
          )}
        </div>
        {qr.error && <p className="mt-2 max-w-[240px] text-center text-[12px] font-medium text-red-500">{qr.error}</p>}
      </div>

      <div>
        <p className="text-[12px] font-semibold uppercase tracking-wider text-slate-400">Scan & pay</p>
        <p className="mt-1 font-heading text-[30px] font-bold leading-none text-slate-900">{inr(order.amount)}</p>
        <ol className="mt-4 space-y-2 text-[13px] text-slate-600">
          {["Open any UPI app on your phone", "Tap Scan and point at this QR", "Check the amount and approve with your UPI PIN"].map((t, i) => (
            <li key={t} className="flex items-start gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-navy-50 text-[11px] font-bold text-navy">{i + 1}</span>{t}
            </li>
          ))}
        </ol>
        <div className="mt-4 flex flex-wrap gap-1.5">
          {UPI_APPS.slice(0, 3).concat([{ code: "bhim", name: "BHIM", color: "#f47920" }]).map((a) => (
            <span key={a.code} className="rounded-lg px-2 py-1 text-[10.5px] font-bold text-white" style={{ background: a.color }}>{a.name}</span>
          ))}
        </div>
        <div className="mt-5 flex items-center gap-3 rounded-xl bg-white px-3 py-2.5 ring-1 ring-slate-200">
          <span className="relative flex h-2.5 w-2.5">
            <span className={`absolute inline-flex h-full w-full rounded-full ${expired ? "" : "animate-ping"} bg-brandgreen/60`} />
            <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${expired ? "bg-slate-300" : "bg-brandgreen"}`} />
          </span>
          <span className="flex-1 text-[12.5px] font-semibold text-slate-700">{expired ? "QR expired" : qr.ready ? "Waiting for your payment…" : "Generating QR…"}</span>
          {qr.ready && <span className={`font-mono text-[13px] font-bold tabular-nums ${left < 60 ? "text-red-500" : "text-navy"}`}>{label}</span>}
        </div>
        <p className="mt-2 text-[11px] text-slate-400">This page updates automatically once your bank confirms.</p>
      </div>
    </div>
  );
}

function UpiId({ cashfree, order, sandbox, paying, onPay }) {
  const el = useCashfreeElement(cashfree, "upiCollect", { placeholder: "yourname@okbank" }, true);
  return (
    <div className="max-w-md">
      <label className="mb-1.5 block text-[12.5px] font-semibold text-slate-700">Your UPI ID</label>
      <ElementFrame error={el.error} ready={el.ready}><div id={el.id} className="min-h-[24px]" /></ElementFrame>
      <p className="mt-1.5 text-[11.5px] text-slate-400">We'll send a payment request to this UPI ID. Approve it in your UPI app.</p>
      {sandbox && <SandboxHint text={SANDBOX_HINTS.upi} />}
      <PayButton amount={order.amount} disabled={!el.ready || paying} busy={paying}
                 onClick={() => onPay(el.component.current, { kind: "collect" })}>Send payment request</PayButton>
    </div>
  );
}

function UpiApps({ cashfree, order, paying, onPay }) {
  const [app, setApp] = useState(null);
  const el = useCashfreeElement(cashfree, "upiApp", app ? { upiApp: app.code, buttonText: app.name, buttonIcon: true } : {}, !!app);
  return (
    <div>
      <p className="text-[12.5px] font-semibold text-slate-700">Pay directly with an app on this phone</p>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {UPI_APPS.map((a) => (
          <Tile key={a.code} selected={app?.code === a.code} onClick={() => setApp(a)} color={a.color} label={a.name} short={initials(a.name)} />
        ))}
      </div>
      <HiddenSlot id={el.id} />
      {el.error && <p className="mt-2 text-[12px] font-medium text-red-500">{el.error}</p>}
      <PayButton amount={order.amount} disabled={!app || !el.ready || paying} busy={paying}
                 onClick={() => onPay(el.component.current, { kind: "app" })}>
        {app ? `Open ${app.name}` : "Choose an app"}
      </PayButton>
    </div>
  );
}

/* ----------------------------------------------------------------- cards */
function CardPanel({ cashfree, order, sandbox, paying, onPay }) {
  const number = useCashfreeElement(cashfree, "cardNumber", { placeholder: "1234 5678 9012 3456" }, true);
  const holder = useCashfreeElement(cashfree, "cardHolder", { placeholder: "Name as printed on the card" }, true);
  const expiry = useCashfreeElement(cashfree, "cardExpiry", { placeholder: "MM / YY" }, true);
  const cvv = useCashfreeElement(cashfree, "cardCvv", {}, true);
  const network = (number.value?.cardNetwork || number.value?.cardBrand || number.value?.network || "").toString();

  useEffect(() => {
    const len = number.value?.cvvLength;
    if (len && cvv.component.current?.update) {
      try { cvv.component.current.update({ cvvLength: len }); } catch { /* optional */ }
    }
  }, [number.value, cvv.component]);

  const ready = number.ready && holder.ready && expiry.ready && cvv.ready;
  return (
    <div className="max-w-md">
      {/* card face preview */}
      <div className="relative mb-5 h-[150px] overflow-hidden rounded-2xl bg-gradient-to-br from-slate-800 via-slate-900 to-navy p-5 text-white shadow-[0_20px_40px_-20px_rgba(15,23,42,.8)]">
        <div aria-hidden="true" className="absolute -right-10 -top-12 h-40 w-40 rounded-full bg-white/10" />
        <div className="flex items-start justify-between">
          <span className="h-7 w-10 rounded-md bg-gradient-to-br from-amber-200 to-amber-400" />
          <span className="text-[13px] font-extrabold uppercase tracking-widest text-white/90">{network || "CARD"}</span>
        </div>
        <p className="mt-6 font-mono text-[17px] tracking-[0.2em] text-white/80">•••• •••• •••• ••••</p>
        <p className="mt-2 text-[10.5px] uppercase tracking-widest text-white/50">Details are entered securely below</p>
      </div>

      <Field label="Card number" el={number} suffix={network && <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-600">{network}</span>} />
      <Field label="Cardholder name" el={holder} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Expiry" el={expiry} />
        <Field label="CVV" el={cvv} />
      </div>
      <p className="mt-1 flex items-center gap-1.5 text-[11.5px] text-slate-400">
        <IconShield size={12} /> Card details go straight to Cashfree. JobBay never sees or stores them.
      </p>
      {sandbox && <SandboxHint text={SANDBOX_HINTS.card} />}
      <PayButton amount={order.amount} disabled={!ready || paying} busy={paying}
                 onClick={() => onPay(number.component.current, { kind: "card" })} />
    </div>
  );
}

/* ------------------------------------------------------------ net banking */
function NetbankingPanel({ cashfree, order, sandbox, paying, onPay }) {
  const banks = sandbox ? SANDBOX_BANKS.concat(BANKS) : BANKS;
  const [q, setQ] = useState("");
  const [bank, setBank] = useState(null);
  const el = useCashfreeElement(cashfree, "netbanking",
    bank ? { netbankingBankName: bank.code, buttonText: bank.name, buttonIcon: true } : {}, !!bank);
  const filtered = banks.filter((b) => b.name.toLowerCase().includes(q.trim().toLowerCase()));
  const popular = banks.filter((b) => b.popular);
  return (
    <div>
      <p className="text-[12.5px] font-semibold text-slate-700">Popular banks</p>
      <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-3 xl:grid-cols-6">
        {popular.map((b) => (
          <Tile key={b.code} compact selected={bank?.code === b.code} onClick={() => setBank(b)} color={b.color} label={b.short} short={b.short.slice(0, 4)} />
        ))}
      </div>
      <div className="mt-4 flex items-center rounded-xl border-[1.5px] border-slate-200 bg-white px-3 focus-within:border-navy focus-within:ring-4 focus-within:ring-navy/10">
        <IconSearch size={15} className="text-slate-400" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search for your bank"
               className="min-w-0 flex-1 bg-transparent px-2 py-2.5 text-[13.5px] outline-none" />
      </div>
      <div className="mt-2 max-h-52 overflow-y-auto rounded-xl border border-slate-100 bg-white">
        {filtered.length === 0 && <p className="px-3 py-4 text-center text-[12.5px] text-slate-400">No bank matches "{q}". Try "More options".</p>}
        {filtered.map((b) => (
          <button key={b.code} type="button" onClick={() => setBank(b)}
                  className={`flex w-full items-center gap-3 border-b border-slate-50 px-3 py-2 text-left text-[13px] transition-colors last:border-0
                    ${bank?.code === b.code ? "bg-navy-50 font-semibold text-navy" : "text-slate-700 hover:bg-slate-50"}`}>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[8.5px] font-extrabold text-white" style={{ background: b.color }}>{b.short.slice(0, 4)}</span>
            <span className="flex-1">{b.name}</span>
            {bank?.code === b.code && <IconCheck size={15} />}
          </button>
        ))}
      </div>
      <HiddenSlot id={el.id} />
      {el.error && <p className="mt-2 text-[12px] font-medium text-red-500">{el.error}</p>}
      {sandbox && <SandboxHint text={SANDBOX_HINTS.netbanking} />}
      <PayButton amount={order.amount} disabled={!bank || !el.ready || paying} busy={paying}
                 onClick={() => onPay(el.component.current, { kind: "netbanking" })}>
        {bank ? null : "Select your bank"}
      </PayButton>
      <p className="mt-2 text-center text-[11px] text-slate-400">You'll be taken to your bank's secure login page and brought back here.</p>
    </div>
  );
}

/* --------------------------------------------------- wallets / pay later */
function ProviderPanel({ type, title, providers, hint, note, cashfree, order, paying, onPay }) {
  const [prov, setProv] = useState(null);
  const [phone, setPhone] = useState(order.customer_phone || "");
  const phoneOk = /^[6-9]\d{9}$/.test(phone);
  const el = useCashfreeElement(cashfree, type,
    prov && phoneOk ? { provider: prov.code, phone, buttonText: prov.name, buttonIcon: true } : {}, !!prov && phoneOk);
  return (
    <div>
      <p className="text-[12.5px] font-semibold text-slate-700">{title}</p>
      {note && <p className="text-[11.5px] text-slate-400">{note}</p>}
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {providers.map((p) => (
          <Tile key={p.code} selected={prov?.code === p.code} onClick={() => setProv(p)} color={p.color} label={p.name} short={initials(p.name)} />
        ))}
      </div>
      <label className="mb-1.5 mt-4 block text-[12.5px] font-semibold text-slate-700">Mobile number linked to {prov?.name || "the account"}</label>
      <div className="flex max-w-xs items-center rounded-xl border-[1.5px] border-slate-200 bg-white px-3 focus-within:border-navy focus-within:ring-4 focus-within:ring-navy/10">
        <span className="pr-2 text-[13.5px] font-semibold text-slate-400">+91</span>
        <input inputMode="numeric" maxLength={10} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
               className="min-w-0 flex-1 bg-transparent py-2.5 text-[14px] outline-none" />
      </div>
      {phone && !phoneOk && <p className="mt-1 text-[11.5px] font-medium text-red-500">Enter a valid 10-digit mobile number.</p>}
      <HiddenSlot id={el.id} />
      {el.error && <p className="mt-2 text-[12px] font-medium text-red-500">{el.error}</p>}
      {hint && <SandboxHint text={hint} />}
      <PayButton amount={order.amount} disabled={!prov || !phoneOk || !el.ready || paying} busy={paying}
                 onClick={() => onPay(el.component.current, { kind: type })}>
        {prov ? null : "Choose a provider"}
      </PayButton>
    </div>
  );
}

function MorePanel({ order, paying, onOpen }) {
  return (
    <div className="flex flex-col items-center py-6 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-navy-50 text-navy"><GridIcon size={26} /></span>
      <p className="mt-4 font-heading text-[17px] font-bold text-slate-900">Every payment option, in one place</p>
      <p className="mt-1 max-w-sm text-[13px] text-slate-500">
        Opens Cashfree's secure checkout with every method enabled on our account — including EMI and any bank or wallet not listed here.
      </p>
      <PayButton amount={order.amount} disabled={paying} busy={paying} onClick={onOpen}>Open secure checkout</PayButton>
    </div>
  );
}

/* --------------------------------------------------------------- waiting */
function WaitingScreen({ order, kind, onCancel }) {
  const { left, label } = useCountdown(300, true, order.order_id);
  const msg = kind === "collect" ? "Open your UPI app and approve the request"
    : kind === "app" ? "Complete the payment in your UPI app"
    : "Complete the payment with your provider";
  return (
    <div className="pay-fade flex min-h-[460px] flex-col items-center justify-center text-center">
      <div className="relative flex h-28 w-28 items-center justify-center">
        <span className="absolute inset-0 animate-ping rounded-full bg-navy/15" />
        <span className="absolute inset-3 animate-pulse rounded-full bg-navy/10" />
        <span className="relative flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-navy to-violet-600 text-white shadow-lg">
          <UpiIcon size={30} />
        </span>
      </div>
      <p className="mt-6 font-heading text-[20px] font-bold text-slate-900">{msg}</p>
      <p className="mt-1 text-[13.5px] text-slate-500">Amount: <b className="text-slate-800">{inr(order.amount)}</b> to JobBay</p>
      <p className={`mt-4 font-mono text-[26px] font-bold tabular-nums ${left < 60 ? "text-red-500" : "text-navy"}`}>{label}</p>
      <p className="mt-1 text-[12px] text-slate-400">
        {left > 0 ? "Waiting for confirmation from your bank — this updates automatically." : "Taking longer than usual. We'll keep checking."}
      </p>
      <button className="btn-outline mt-6 !rounded-full !px-6" onClick={onCancel}>Use a different method</button>
    </div>
  );
}

/* ------------------------------------------------------------ primitives */
function Field({ label, el, suffix }) {
  return (
    <div className="mb-3">
      <label className="mb-1.5 block text-[12.5px] font-semibold text-slate-700">{label}</label>
      <ElementFrame error={el.error} ready={el.ready} suffix={suffix}><div id={el.id} className="min-h-[24px]" /></ElementFrame>
    </div>
  );
}

function ElementFrame({ children, error, ready, suffix }) {
  return (
    <>
      <div className={`relative flex items-center gap-2 rounded-xl border-[1.5px] bg-white px-3 py-2.5 transition-all focus-within:border-navy focus-within:ring-4 focus-within:ring-navy/10
        ${error ? "border-red-400" : "border-slate-200"}`}>
        <div className="min-w-0 flex-1">{children}</div>
        {!ready && !error && <Spinner className="h-4 w-4 text-slate-300" />}
        {suffix}
      </div>
      {error && <p className="mt-1 text-[11.5px] font-medium text-red-500">{error}</p>}
    </>
  );
}

// Renders a Cashfree component that has no visible input of its own
// (net banking, wallet, pay later, UPI app) without showing its button.
function HiddenSlot({ id }) {
  return <div aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 h-px w-px overflow-hidden opacity-0"><div id={id} /></div>;
}

function Tile({ selected, onClick, color, label, short, compact }) {
  return (
    <button type="button" onClick={onClick}
            className={`flex items-center gap-2.5 rounded-xl border-2 bg-white text-left transition-all duration-200
              ${compact ? "flex-col justify-center px-2 py-2.5 text-center" : "px-3 py-2.5"}
              ${selected ? "border-navy shadow-[0_8px_18px_-12px_rgba(79,70,229,.7)]" : "border-slate-100 hover:-translate-y-0.5 hover:border-navy-200"}`}>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[9px] font-extrabold text-white" style={{ background: color }}>{short}</span>
      <span className={`min-w-0 truncate text-[12.5px] font-semibold ${selected ? "text-navy" : "text-slate-700"}`}>{label}</span>
      {selected && !compact && <IconCheck size={14} className="ml-auto shrink-0 text-navy" />}
    </button>
  );
}

function PayButton({ amount, disabled, busy, onClick, children }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick}
            className="btn mt-5 w-full !rounded-xl !py-3.5 text-[15px] shadow-[0_14px_28px_-14px_rgba(79,70,229,.95)] disabled:shadow-none">
      {busy ? <><Spinner className="h-4 w-4" /> Processing…</> : children || <><IconLock size={15} /> Pay {inr(amount)}</>}
    </button>
  );
}

function SandboxHint({ text }) {
  return (
    <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11.5px] text-amber-800 ring-1 ring-inset ring-amber-200">
      <b>Sandbox test data:</b> {text}
    </p>
  );
}

function TrustStrip() {
  return (
    <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 border-t border-slate-100 pt-4 text-[11px] font-semibold text-slate-400">
      <span className="inline-flex items-center gap-1.5"><IconLock size={12} /> SSL secured</span>
      <span className="inline-flex items-center gap-1.5"><IconShield size={12} /> PCI DSS compliant</span>
      <span>Powered by Cashfree Payments</span>
      <span>RBI-authorised payment aggregator</span>
    </div>
  );
}

function Centered({ spinner, title, sub, tone, children }) {
  return (
    <div className="pay-fade flex min-h-[460px] flex-col items-center justify-center text-center">
      {spinner ? <Spinner className="h-12 w-12 text-navy" />
        : <span className={`flex h-16 w-16 items-center justify-center rounded-full text-white ${tone === "error" ? "bg-red-500" : "bg-navy"}`}>!</span>}
      <p className="mt-5 font-heading text-[18px] font-bold text-slate-900">{title}</p>
      {sub && <p className="mt-1 max-w-sm text-[13.5px] text-slate-500">{sub}</p>}
      {children}
    </div>
  );
}

function Spinner({ className = "" }) {
  return (
    <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" opacity=".15" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/* ------------------------------------------------------------------ icons */
function Svg({ size = 18, children }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{children}</svg>;
}
function UpiIcon({ size }) { return <Svg size={size}><path d="M7 4l-3 16M13 4l-3 16" /><path d="M14 8l6 4-6 4" /></Svg>; }
function CardIcon({ size }) { return <Svg size={size}><rect x="2.5" y="5" width="19" height="14" rx="2.5" /><path d="M2.5 10h19M6.5 15h4" /></Svg>; }
function BankIcon({ size }) { return <Svg size={size}><path d="M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18" /></Svg>; }
function WalletIcon({ size }) { return <Svg size={size}><path d="M19 7V5a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2V6" /><path d="M17 13.5h.01" /></Svg>; }
function ClockIcon({ size }) { return <Svg size={size}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></Svg>; }
function GridIcon({ size }) { return <Svg size={size}><rect x="4" y="4" width="6" height="6" rx="1.5" /><rect x="14" y="4" width="6" height="6" rx="1.5" /><rect x="4" y="14" width="6" height="6" rx="1.5" /><rect x="14" y="14" width="6" height="6" rx="1.5" /></Svg>; }

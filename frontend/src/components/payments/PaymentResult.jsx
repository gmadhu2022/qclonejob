import { IconCheck, IconRefresh } from "../icons";
import { inr } from "./catalog";

const fmtDate = (iso) =>
  iso ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

function Row({ k, v, mono }) {
  if (!v) return null;
  return (
    <div className="flex items-start justify-between gap-4 py-1.5">
      <span className="text-slate-500">{k}</span>
      <span className={`text-right font-semibold text-slate-800 ${mono ? "break-all font-mono text-[12px]" : ""}`}>{v}</span>
    </div>
  );
}

/** Final (or still-pending) outcome, driven entirely by the server's status. */
export default function PaymentResult({ order, onRetry, onClose, onNewOrder }) {
  const s = order?.status;

  if (s === "PAID") {
    return (
      <div className="pay-fade flex flex-col items-center py-6 text-center">
        <div className="relative">
          <span className="absolute inset-0 animate-ping rounded-full bg-brandgreen/25" />
          <span className="chart-pop relative flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-brandgreen to-emerald-500 text-white shadow-[0_18px_40px_-14px_rgba(34,160,90,.85)]">
            <IconCheck size={44} strokeWidth={3} />
          </span>
        </div>
        <p className="mt-6 font-heading text-[24px] font-bold text-slate-900">Payment successful</p>
        <p className="mt-1 text-[14px] text-slate-500">
          {inr(order.amount)} received. Your <b className="text-slate-800">{order.plan_name}</b> plan is now active.
        </p>
        <div className="mt-6 w-full max-w-sm rounded-2xl border border-slate-100 bg-slate-50/80 p-4 text-left text-[13px]">
          <Row k="Order ID" v={order.order_id} mono />
          <Row k="Payment ID" v={order.cf_payment_id} mono />
          <Row k="Paid with" v={order.payment_method_label} />
          <Row k="Bank reference" v={order.bank_reference} mono />
          <Row k="Paid on" v={fmtDate(order.paid_at)} />
          <Row k="Plan valid until" v={order.plan_expires_at ? fmtDate(order.plan_expires_at).split(",")[0] : null} />
        </div>
        <button className="btn mt-7 !rounded-full !px-8" onClick={onClose}>Go to my plan</button>
      </div>
    );
  }

  if (s === "PENDING") {
    return (
      <div className="pay-fade flex flex-col items-center py-8 text-center">
        <span className="relative flex h-20 w-20 items-center justify-center">
          <span className="absolute inset-0 animate-ping rounded-full bg-amber-300/40" />
          <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-amber-400 text-white">
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
          </span>
        </span>
        <p className="mt-5 font-heading text-[21px] font-bold text-slate-900">Payment is being confirmed</p>
        <p className="mt-1 max-w-sm text-[13.5px] text-slate-500">
          Your bank hasn't confirmed this payment yet. This page updates automatically — you can also close it;
          your plan activates the moment the bank confirms, and you'll get a notification.
        </p>
        <p className="mt-4 font-mono text-[12px] text-slate-400">Order {order.order_id}</p>
        <button className="btn-outline mt-6 !rounded-full !px-6" onClick={onClose}>Close</button>
      </div>
    );
  }

  const expired = s === "EXPIRED";
  return (
    <div className="pay-fade flex flex-col items-center py-6 text-center">
      <span className="chart-pop flex h-20 w-20 items-center justify-center rounded-full bg-red-500 text-white shadow-[0_14px_30px_-12px_rgba(239,68,68,.8)]">
        <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </span>
      <p className="mt-5 font-heading text-[22px] font-bold text-slate-900">
        {expired ? "This checkout expired" : s === "CANCELLED" ? "Payment cancelled" : "Payment failed"}
      </p>
      <p className="mt-1 max-w-sm text-[13.5px] text-slate-500">
        {expired ? "The payment window closed before a payment was completed."
          : order?.failure_reason || "The payment did not go through."}{" "}
        If any money was debited, it is refunded automatically by your bank.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        {!expired && order?.payment_session_id && onRetry && (
          <button className="btn !rounded-full !px-6" onClick={onRetry}><IconRefresh size={15} /> Try again</button>
        )}
        {(expired || !order?.payment_session_id) && onNewOrder && (
          <button className="btn !rounded-full !px-6" onClick={onNewOrder}><IconRefresh size={15} /> Start a new payment</button>
        )}
        <button className="btn-outline !rounded-full !px-6" onClick={onClose}>Back to plans</button>
      </div>
    </div>
  );
}

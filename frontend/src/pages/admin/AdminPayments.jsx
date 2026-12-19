import { useCallback, useEffect, useState } from "react";
import { api } from "../../lib/api";
import { useToast } from "../../components/ui";
import { IconDownload, IconRefresh, IconSearch } from "../../components/icons";
import { inr } from "../../components/payments/catalog";

/* =====================================================================
   Admin — recruiter plan payments (Cashfree).

   Totals, filters, transaction history, a per-order "sync with Cashfree"
   and refunds. Every figure comes from /api/payments/admin/*, which reads
   the payment_orders table the server keeps in step with Cashfree.
   ===================================================================== */

const STATUSES = [
  ["", "All statuses"], ["PAID", "Successful"], ["FAILED", "Failed"], ["PENDING", "Pending"],
  ["CANCELLED", "Cancelled by user"], ["ACTIVE", "Awaiting payment"], ["EXPIRED", "Expired"], ["REFUNDED", "Refunded"],
];
const METHODS = [
  ["", "All methods"], ["upi", "UPI"], ["card", "Cards (all)"], ["credit_card", "Credit card"], ["debit_card", "Debit card"],
  ["net_banking", "Net banking"], ["wallet", "Wallet"], ["pay_later", "Pay later"],
];
const BADGE = {
  PAID: ["Successful", "bg-brandgreen-50 text-brandgreen-700 ring-brandgreen-200"],
  FAILED: ["Failed", "bg-red-50 text-red-700 ring-red-200"],
  PENDING: ["Pending", "bg-amber-50 text-amber-700 ring-amber-200"],
  CANCELLED: ["Cancelled", "bg-slate-100 text-slate-600 ring-slate-200"],
  ACTIVE: ["Awaiting", "bg-sky-50 text-sky-700 ring-sky-200"],
  EXPIRED: ["Expired", "bg-slate-100 text-slate-500 ring-slate-200"],
};
const fmt = (iso) => (iso ? new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");

export default function AdminPayments() {
  const toast = useToast();
  const [filters, setFilters] = useState({ status: "", method: "", date_from: "", date_to: "", q: "", environment: "" });
  const [page, setPage] = useState(1);
  const [summary, setSummary] = useState(null);
  const [list, setList] = useState(null);
  const [busy, setBusy] = useState("");
  const [refunding, setRefunding] = useState(null);

  const qs = useCallback((extra = {}) => {
    const p = new URLSearchParams();
    Object.entries({ ...filters, ...extra }).forEach(([k, v]) => { if (v !== "" && v != null) p.set(k, v); });
    return p.toString();
  }, [filters]);

  const load = useCallback(() => {
    const { date_from, date_to, environment } = filters;
    const sp = new URLSearchParams(Object.entries({ date_from, date_to, environment }).filter(([, v]) => v));
    api.get(`/api/payments/admin/summary?${sp}`).then(setSummary).catch((e) => toast(e.message, "error"));
    api.get(`/api/payments/admin/transactions?${qs({ page, page_size: 20 })}`).then(setList).catch((e) => toast(e.message, "error"));
  }, [filters, page, qs, toast]);
  useEffect(() => { load(); }, [load]);

  const set = (k) => (e) => { setPage(1); setFilters((f) => ({ ...f, [k]: e.target.value })); };

  const sync = async (orderId) => {
    setBusy(orderId);
    try { await api.post(`/api/payments/admin/orders/${encodeURIComponent(orderId)}/sync`); toast("Synced with Cashfree"); load(); }
    catch (e) { toast(e.message, "error"); }
    finally { setBusy(""); }
  };

  const pages = list ? Math.max(1, Math.ceil(list.total / list.page_size)) : 1;

  return (
    <div className="max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-heading text-[24px] font-bold leading-tight text-slate-900">Payments</h2>
          <p className="mt-0.5 text-[13px] text-slate-500">Recruiter plan payments through Cashfree.</p>
        </div>
        {summary && (
          <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold ring-1 ring-inset
            ${!summary.gateway.configured ? "bg-red-50 text-red-700 ring-red-200"
              : summary.gateway.mode === "production" ? "bg-brandgreen-50 text-brandgreen-700 ring-brandgreen-200"
              : "bg-amber-50 text-amber-800 ring-amber-200"}`}>
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            {!summary.gateway.configured ? "Cashfree not configured" : summary.gateway.mode === "production" ? "Live (production)" : "Sandbox (test mode)"}
          </span>
        )}
      </div>

      {/* ---- totals ---- */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Total transactions" value={summary?.total} />
        <Stat label="Successful" value={summary?.successful} tone="green" sub={summary ? `${summary.success_rate}% success rate` : ""} />
        <Stat label="Failed" value={summary?.failed} tone="red" sub={summary ? `${summary.cancelled} cancelled by user` : ""} />
        <Stat label="Pending" value={summary?.pending} tone="amber" sub={summary ? `${summary.awaiting} awaiting payment` : ""} />
        <Stat label="Collected" value={summary ? inr(summary.collected) : null} tone="navy" />
        <Stat label="Net of refunds" value={summary ? inr(summary.net) : null} sub={summary ? `${inr(summary.refunded)} refunded` : ""} />
      </div>

      {summary?.by_method?.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-[12px] font-bold uppercase tracking-wider text-slate-400">Successful payments by method</p>
          <div className="mt-3 space-y-2.5">
            {summary.by_method.map((m) => {
              const pct = summary.successful ? Math.round((m.count / summary.successful) * 100) : 0;
              return (
                <div key={m.method} className="grid grid-cols-[130px_minmax(0,1fr)_110px] items-center gap-3 text-[13px]">
                  <span className="font-semibold text-slate-700">{m.method}</span>
                  <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-navy transition-all duration-500" style={{ width: `${Math.max(3, pct)}%` }} />
                  </div>
                  <span className="text-right text-slate-500">{m.count} · {inr(m.amount)}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ---- filters ---- */}
      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="lg:col-span-2">
          <label className="label">Search</label>
          <div className="flex items-center rounded-xl border border-slate-200 px-3 focus-within:border-navy">
            <IconSearch size={14} className="text-slate-400" />
            <input className="min-w-0 flex-1 bg-transparent px-2 py-2 text-[13px] outline-none" placeholder="Order ID, payment ID, email, phone…"
                   value={filters.q} onChange={set("q")} />
          </div>
        </div>
        <Select label="Status" value={filters.status} onChange={set("status")} options={STATUSES} />
        <Select label="Payment method" value={filters.method} onChange={set("method")} options={METHODS} />
        <div>
          <label className="label">From</label>
          <input type="date" className="input" value={filters.date_from} onChange={set("date_from")} />
        </div>
        <div>
          <label className="label">To</label>
          <input type="date" className="input" value={filters.date_to} onChange={set("date_to")} />
        </div>
        <div className="flex flex-wrap items-end gap-2 sm:col-span-2 lg:col-span-6">
          <Select label="Environment" value={filters.environment} onChange={set("environment")}
                  options={[["", "Sandbox + live"], ["production", "Live only"], ["sandbox", "Sandbox only"]]} />
          <div className="flex-1" />
          <button className="btn-outline btn-sm !rounded-full" onClick={() => { setPage(1); setFilters({ status: "", method: "", date_from: "", date_to: "", q: "", environment: "" }); }}>Clear filters</button>
          <button className="btn-outline btn-sm !rounded-full" onClick={load}><IconRefresh size={13} /> Refresh</button>
          <button className="btn btn-sm !rounded-full"
                  onClick={() => api.download(`/api/payments/admin/export.csv?${qs()}`, "jobbay-payments.csv").catch((e) => toast(e.message, "error"))}>
            <IconDownload size={13} /> Export CSV
          </button>
        </div>
      </div>

      {/* ---- transactions ---- */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1080px] text-left text-[12.5px]">
            <thead className="bg-slate-50 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3">Date & time</th><th className="px-3 py-3">Order / payment</th><th className="px-3 py-3">Customer</th>
                <th className="px-3 py-3">Plan</th><th className="px-3 py-3">Amount</th><th className="px-3 py-3">Method</th>
                <th className="px-3 py-3">Status</th><th className="px-3 py-3">Refund</th><th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {!list && <tr><td colSpan={9} className="px-4 py-10 text-center text-slate-400">Loading…</td></tr>}
              {list?.items.length === 0 && <tr><td colSpan={9} className="px-4 py-10 text-center text-slate-400">No payments match these filters.</td></tr>}
              {list?.items.map((r) => {
                const [label, cls] = BADGE[r.status] || [r.status, BADGE.CANCELLED[1]];
                return (
                  <tr key={r.order_id} className="border-t border-slate-100 align-top hover:bg-slate-50/60">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      {fmt(r.created_at)}
                      {r.environment === "sandbox" && <span className="ml-1.5 rounded bg-amber-100 px-1 py-px text-[9.5px] font-bold text-amber-800">TEST</span>}
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-mono text-[11.5px] text-slate-800">{r.order_id}</p>
                      {r.cf_payment_id && <p className="font-mono text-[11px] text-slate-400">pay {r.cf_payment_id}</p>}
                      {r.bank_reference && <p className="font-mono text-[11px] text-slate-400">ref {r.bank_reference}</p>}
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-semibold text-slate-800">{r.company || r.customer_name}</p>
                      <p className="text-slate-500">{r.customer_email}</p>
                      <p className="text-slate-400">{r.customer_phone}</p>
                    </td>
                    <td className="px-3 py-3 font-semibold text-slate-700">{r.plan_name}</td>
                    <td className="px-3 py-3 font-semibold text-slate-900">{inr(r.amount)}</td>
                    <td className="px-3 py-3 text-slate-600">{r.payment_method_label || r.payment_method || "—"}</td>
                    <td className="px-3 py-3">
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ring-inset ${cls}`}>{label}</span>
                      {r.failure_reason && r.status !== "PAID" && <p className="mt-1 max-w-[180px] text-[11px] text-slate-400">{r.failure_reason}</p>}
                    </td>
                    <td className="px-3 py-3 text-slate-600">
                      {r.refund_status ? <><b>{r.refund_status}</b><br />{inr(r.refund_amount)}</> : "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <button className="btn-outline btn-sm !rounded-full" disabled={busy === r.order_id} onClick={() => sync(r.order_id)}>
                        {busy === r.order_id ? "Syncing…" : "Sync"}
                      </button>
                      {r.status === "PAID" && (!r.refund_status || ["CANCELLED", "REJECTED"].includes(r.refund_status)) && (
                        <button className="btn-outline btn-sm ml-1.5 !rounded-full !border-red-200 !text-red-600 hover:!bg-red-50" onClick={() => setRefunding(r)}>Refund</button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {list && list.total > list.page_size && (
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-[12.5px] text-slate-500">
            <span>{list.total} payments · page {page} of {pages}</span>
            <div className="flex gap-2">
              <button className="btn-outline btn-sm !rounded-full" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</button>
              <button className="btn-outline btn-sm !rounded-full" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next</button>
            </div>
          </div>
        )}
      </div>

      {refunding && <RefundDialog order={refunding} onClose={() => setRefunding(null)} onDone={() => { setRefunding(null); load(); }} />}
    </div>
  );
}

function RefundDialog({ order, onClose, onDone }) {
  const toast = useToast();
  const [amount, setAmount] = useState(String(order.amount));
  const [note, setNote] = useState("");
  const [cancelPlan, setCancelPlan] = useState(true);
  const [busy, setBusy] = useState(false);
  const value = Number(amount);
  const valid = value > 0 && value <= order.amount;

  const submit = async () => {
    setBusy(true);
    try {
      const r = await api.post(`/api/payments/admin/orders/${encodeURIComponent(order.order_id)}/refund`,
        { amount: value, note: note.trim() || undefined, cancel_plan: cancelPlan });
      toast(`Refund ${r.refund_status?.toLowerCase() || "requested"} for ${inr(value)}`);
      onDone();
    } catch (e) { toast(e.message, "error"); setBusy(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" onClick={onClose}>
      <div className="pay-fade w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h3 className="font-heading text-[18px] font-bold text-slate-900">Refund payment</h3>
        <p className="mt-1 text-[13px] text-slate-500">{order.company || order.customer_email} · {order.plan_name} · paid {inr(order.amount)}</p>
        <label className="label mt-5">Refund amount (₹)</label>
        <input className={`input ${valid ? "" : "input-error"}`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        {!valid && <p className="mt-1 text-[11.5px] text-red-500">Between ₹0.01 and {inr(order.amount)}.</p>}
        <label className="label mt-4">Note (optional)</label>
        <input className="input" maxLength={100} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Reason for the refund" />
        <label className="mt-4 flex items-center gap-2 text-[13px] text-slate-700">
          <input type="checkbox" checked={cancelPlan} onChange={(e) => setCancelPlan(e.target.checked)} />
          Also cancel the plan this payment bought
        </label>
        <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-[11.5px] text-slate-500">
          Refunds go back to the original payment method, usually within 5–7 working days. Cashfree may require this server's IP to be whitelisted for refunds in production.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn-outline !rounded-full !px-5" onClick={onClose} disabled={busy}>Cancel</button>
          <button className="btn !rounded-full !bg-red-600 !px-5 hover:!bg-red-700" disabled={!valid || busy} onClick={submit}>
            {busy ? "Refunding…" : `Refund ${valid ? inr(value) : ""}`}
          </button>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, sub, tone }) {
  const color = { green: "text-brandgreen-600", red: "text-red-500", amber: "text-amber-600", navy: "text-navy" }[tone] || "text-slate-900";
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <p className="text-[11.5px] font-semibold text-slate-500">{label}</p>
      <p className={`mt-1.5 font-heading text-[24px] font-bold leading-none tabular-nums ${color}`}>{value ?? "—"}</p>
      {sub && <p className="mt-1.5 text-[11px] text-slate-400">{sub}</p>}
    </div>
  );
}

function Select({ label, value, onChange, options }) {
  return (
    <div>
      <label className="label">{label}</label>
      <select className="input" value={value} onChange={onChange}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </div>
  );
}

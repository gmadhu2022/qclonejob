import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../../lib/api";

let seq = 0;

const isComplete = (c) => {
  try { return typeof c?.isComplete === "function" ? !!c.isComplete() : false; } catch { return false; }
};

/**
 * Mounts one Cashfree Element (cardNumber, upiQr, netbanking, ...) into a div
 * and tracks whether it is ready and complete.
 *
 * Cashfree renders sensitive fields (card number, CVV, UPI ID) inside its own
 * secure iframes, so their values never exist in this page's JavaScript or in
 * our backend — only Cashfree sees them.
 *
 *   const qr = useCashfreeElement(cashfree, "upiQr", { size: "220px" }, active);
 *   <div id={qr.id} />
 *   qr.component.current   // pass to cashfree.pay({ paymentMethod })
 */
export function useCashfreeElement(cashfree, type, values, active, nonce = 0) {
  const id = useMemo(() => `cf-${type}-${++seq}`, [type]);
  const component = useRef(null);
  const [state, setState] = useState({ ready: false, complete: false, error: "", value: null });
  const valuesKey = JSON.stringify(values || {});

  useEffect(() => {
    if (!cashfree || !active) return undefined;
    const el = document.getElementById(id);
    if (!el) return undefined;
    let comp;
    setState({ ready: false, complete: false, error: "", value: null });
    try {
      comp = cashfree.create(type, { values: JSON.parse(valuesKey) });
    } catch (e) {
      setState((s) => ({ ...s, error: e?.message || "This payment option is unavailable." }));
      return undefined;
    }
    component.current = comp;
    const sync = (patch = {}) => setState((s) => ({ ...s, complete: isComplete(comp), ...patch }));
    comp.on("ready", () => sync({ ready: true }));
    comp.on("change", (d) => sync({ value: d?.value ?? null, error: "" }));
    comp.on("complete", () => sync({ complete: true, error: "" }));
    comp.on("empty", () => sync({ complete: false }));
    comp.on("invalid", (d) => sync({ complete: false, error: d?.error?.message || "" }));
    comp.on("loaderror", (d) => setState((s) => ({ ...s, error: d?.error?.message || "Could not load this payment option." })));
    let fallback;
    try {
      comp.mount(`#${id}`);
      // Button-type components (net banking, wallets, UPI apps) mounted out of
      // sight may never announce "ready"; once mounted they are usable.
      fallback = setTimeout(() => setState((s) => (s.ready || s.error ? s : { ...s, ready: true })), 2500);
    } catch (e) {
      setState((s) => ({ ...s, error: e?.message || "Could not load this payment option." }));
    }
    return () => {
      clearTimeout(fallback);
      try { comp.unmount?.(); } catch { /* already gone */ }
      try { comp.destroy?.(); } catch { /* already gone */ }
      if (component.current === comp) component.current = null;
    };
  }, [cashfree, type, valuesKey, active, id, nonce]);

  return { id, component, ...state };
}

/**
 * Polls GET /api/payments/orders/:id while `active`. The server re-checks
 * the order with Cashfree on every call, so this is the trusted status — the
 * browser never decides that a payment succeeded.
 */
export function useOrderPolling(orderId, active, onUpdate, intervalMs = 3000) {
  const cb = useRef(onUpdate);
  cb.current = onUpdate;
  useEffect(() => {
    if (!orderId || !active) return undefined;
    let stop = false;
    let timer;
    const tick = async () => {
      try {
        const o = await api.get(`/api/payments/orders/${encodeURIComponent(orderId)}`);
        if (!stop) cb.current?.(o);
      } catch { /* transient: keep polling */ }
      if (!stop) timer = setTimeout(tick, intervalMs);
    };
    timer = setTimeout(tick, 1200);
    return () => { stop = true; clearTimeout(timer); };
  }, [orderId, active, intervalMs]);
}

/** mm:ss countdown from `seconds`, restarting whenever `resetKey` changes. */
export function useCountdown(seconds, running, resetKey) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => { setLeft(seconds); }, [seconds, resetKey]);
  useEffect(() => {
    if (!running) return undefined;
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [running, resetKey]);
  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");
  return { left, label: `${mm}:${ss}` };
}

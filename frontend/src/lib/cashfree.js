// Loads Cashfree's official JS SDK (v3) once and returns an instance for the
// given mode ("sandbox" | "production"). The mode comes from the backend, so
// the frontend never decides — or knows — which credentials are in use.
//
// Docs: https://www.cashfree.com/docs/payments/online/element/introduction
const SDK_URL = "https://sdk.cashfree.com/js/v3/cashfree.js";

let scriptPromise = null;
const instances = {};

function loadScript() {
  if (window.Cashfree) return Promise.resolve();
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SDK_URL;
    s.async = true;
    s.onload = () => (window.Cashfree ? resolve() : reject(new Error("Cashfree SDK did not initialise.")));
    s.onerror = () => {
      scriptPromise = null;
      reject(new Error("Could not load the secure payment form. Check your connection and try again."));
    };
    document.head.appendChild(s);
  });
  return scriptPromise;
}

export async function loadCashfree(mode = "sandbox") {
  const m = mode === "production" ? "production" : "sandbox";
  if (instances[m]) return instances[m];
  await loadScript();
  instances[m] = window.Cashfree({ mode: m });
  return instances[m];
}

export const isMobileDevice = () =>
  typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

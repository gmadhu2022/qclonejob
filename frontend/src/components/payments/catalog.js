// Payment option catalogue for the Cashfree checkout.
//
// Bank codes are Cashfree's `netbankingBankName` values (Element SDK appendix:
// https://www.cashfree.com/docs/payments/online/element/appendix). Bank
// trademarks are not bundled; each bank gets a brand-coloured monogram tile.
// Which banks/wallets actually work depends on what is enabled on your
// Cashfree merchant account — anything not listed here is still reachable via
// "More options" (Cashfree's hosted checkout).

export const BANKS = [
  { code: "SBINR", name: "State Bank of India", short: "SBI", color: "#1a4c9c", popular: true },
  { code: "HDFCR", name: "HDFC Bank", short: "HDFC", color: "#004c8f", popular: true },
  { code: "ICICR", name: "ICICI Bank", short: "ICICI", color: "#ae282e", popular: true },
  { code: "UTIBR", name: "Axis Bank", short: "AXIS", color: "#97144d", popular: true },
  { code: "KKBKR", name: "Kotak Mahindra Bank", short: "KOTAK", color: "#ed1c24", popular: true },
  { code: "PUNBR", name: "Punjab National Bank", short: "PNB", color: "#a6192e", popular: true },
  { code: "BARBR", name: "Bank of Baroda", short: "BOB", color: "#f15a22" },
  { code: "CNRBR", name: "Canara Bank", short: "CAN", color: "#0072bc" },
  { code: "UBINR", name: "Union Bank of India", short: "UBI", color: "#d7262c" },
  { code: "YESBR", name: "Yes Bank", short: "YES", color: "#0060aa" },
  { code: "INDBR", name: "IndusInd Bank", short: "IIB", color: "#8b1a1a" },
  { code: "IDFBR", name: "IDFC FIRST Bank", short: "IDFC", color: "#9c1d26" },
  { code: "FDRLR", name: "Federal Bank", short: "FED", color: "#0b3b8c" },
  { code: "BKIDR", name: "Bank of India", short: "BOI", color: "#f37021" },
  { code: "IDIBR", name: "Indian Bank", short: "IND", color: "#1d3f8e" },
  { code: "SBINC", name: "State Bank of India — Corporate", short: "SBI", color: "#1a4c9c" },
  { code: "HDFCC", name: "HDFC Bank — Corporate", short: "HDFC", color: "#004c8f" },
  { code: "ICICC", name: "ICICI Bank — Corporate", short: "ICICI", color: "#ae282e" },
  { code: "UTIBC", name: "Axis Bank — Corporate", short: "AXIS", color: "#97144d" },
];

// Cashfree sandbox exposes a single test bank.
export const SANDBOX_BANKS = [{ code: "TESTR", name: "TEST Bank (sandbox)", short: "TEST", color: "#475569", popular: true }];

export const WALLETS = [
  { code: "phonepe", name: "PhonePe", color: "#5f259f" },
  { code: "paytm", name: "Paytm", color: "#00b9f1" },
  { code: "amazon", name: "Amazon Pay", color: "#ff9900" },
  { code: "mobikwik", name: "MobiKwik", color: "#0a4b9e" },
  { code: "airtel", name: "Airtel Payments Bank", color: "#e40000" },
  { code: "freecharge", name: "Freecharge", color: "#f26d21" },
  { code: "jio", name: "JioMoney", color: "#0f3cc9" },
  { code: "ola", name: "Ola Money", color: "#1c1c1c" },
  { code: "payzapp", name: "PayZapp", color: "#004c8f" },
];

export const PAY_LATER = [
  { code: "simpl", name: "Simpl", color: "#00c7b1" },
  { code: "lazypay", name: "LazyPay", color: "#ea1f2e" },
  { code: "kotak", name: "Kotak PayLater", color: "#ed1c24" },
  { code: "flexipay", name: "HDFC FlexiPay", color: "#004c8f" },
  { code: "zestmoney", name: "ZestMoney", color: "#6d3df5" },
  { code: "olapostpaid", name: "Ola Postpaid", color: "#1c1c1c" },
];

export const UPI_APPS = [
  { code: "gpay", name: "Google Pay", color: "#1a73e8" },
  { code: "phonepe", name: "PhonePe", color: "#5f259f" },
  { code: "paytm", name: "Paytm", color: "#00b9f1" },
  { code: "default", name: "Other UPI apps", color: "#0f766e" },
];

// Sandbox test data, shown only in sandbox mode.
// https://www.cashfree.com/docs/payments/online/resources/sandbox-environment
export const SANDBOX_HINTS = {
  upi: "testsuccess@gocash (success) · testfailure@gocash (fails)",
  card: "4706 1312 1121 2123 · 03/28 · CVV 123 · OTP 111000",
  netbanking: "TEST Bank — follow the simulator page",
  wallet: "Any mobile number; the sandbox shows a test wallet",
  paylater: "Mobile 9999999999 · OTP 111000",
};

export const inr = (n) =>
  `₹${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

export function initials(name) {
  return name.split(/\s+/).map((w) => w[0]).join("").slice(0, 3).toUpperCase();
}

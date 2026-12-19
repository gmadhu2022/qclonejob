// Cashfree payments for recruiter plans.
//
// These tests never complete a payment, so no money moves even against a live
// (production) Cashfree account: they create an order, read its status and
// check every refusal path. Test orders are removed by the clean-up step.
// If the site doesn't have the payments module deployed yet, they are skipped.
import { test, expect } from "@playwright/test";
import { apiAs, apiAnon, ok } from "../../support/api.js";

let deployed = true;
let enabled = false;

test.describe("Recruiter payments (Cashfree)", () => {
  test.describe.configure({ mode: "serial" });

  test.beforeAll(async () => {
    const rec = await apiAs("recruiter");
    const r = await rec.get("/api/payments/config");
    deployed = r.status() !== 404;
    if (deployed) enabled = (await r.json()).enabled;
  });

  test("Plan list shows what checkout will charge for every plan", async () => {
    test.skip(!deployed, "Payments module not deployed on this server yet");
    const rec = await apiAs("recruiter");
    const plan = await ok(rec.get("/api/enterprise/plan"), "GET plan");
    for (const p of plan.plans) {
      expect(p, `plan ${p.key} has pay_amount`).toHaveProperty("pay_amount");
      if (p.price === 0) expect(p.pay_amount).toBe(0);
      else expect(p.pay_amount).toBeGreaterThan(0);
    }
  });

  test("Only recruiters can start a payment", async () => {
    test.skip(!deployed, "Payments module not deployed on this server yet");
    const seeker = await apiAs("jobseeker");
    expect((await seeker.post("/api/payments/orders", { data: { plan: "growth" } })).status()).toBe(403);
    const inst = await apiAs("institute");
    expect((await inst.post("/api/payments/orders", { data: { plan: "growth" } })).status()).toBe(403);
    const anon = await apiAnon();
    expect((await anon.post("/api/payments/orders", { data: { plan: "growth" } })).status()).toBe(401);
  });

  test("Free and unknown plans can't be bought", async () => {
    test.skip(!deployed, "Payments module not deployed on this server yet");
    const rec = await apiAs("recruiter");
    expect((await rec.post("/api/payments/orders", { data: { plan: "standard" } })).status()).toBeGreaterThanOrEqual(400);
    expect((await rec.post("/api/payments/orders", { data: { plan: "made-up-plan" } })).status()).toBeGreaterThanOrEqual(400);
  });

  test("A webhook without Cashfree's signature is rejected", async () => {
    test.skip(!deployed, "Payments module not deployed on this server yet");
    const anon = await apiAnon();
    const r = await anon.post("/api/payments/webhooks/cashfree", {
      headers: { "x-webhook-timestamp": String(Date.now()), "x-webhook-signature": "forged-signature" },
      data: { type: "PAYMENT_SUCCESS_WEBHOOK", data: { order: { order_id: "E2E_FORGED_ORDER" }, payment: { payment_status: "SUCCESS" } } },
    });
    expect(r.status(), "forged webhook must be refused").toBe(401);
  });

  test("A recruiter can't read someone else's payment", async () => {
    test.skip(!deployed, "Payments module not deployed on this server yet");
    const rec = await apiAs("recruiter");
    expect((await rec.get("/api/payments/orders/JB999999_000000000000_FFFFFF")).status()).toBe(404);
  });

  test("Recruiter can't see the admin payments dashboard; admin can", async () => {
    test.skip(!deployed, "Payments module not deployed on this server yet");
    const rec = await apiAs("recruiter");
    expect((await rec.get("/api/payments/admin/summary")).status()).toBe(403);
    const admin = await apiAs("admin");
    const s = await ok(admin.get("/api/payments/admin/summary"), "admin summary");
    expect(s).toHaveProperty("collected");
    expect(s).toHaveProperty("gateway");
  });

  test("Checkout creates a Cashfree order and does NOT activate the plan before payment", async () => {
    test.skip(!deployed, "Payments module not deployed on this server yet");
    test.skip(!enabled, "Cashfree keys are not configured on this server");
    const rec = await apiAs("recruiter");
    const before = await ok(rec.get("/api/enterprise/plan"), "GET plan");
    const order = await ok(rec.post("/api/payments/orders", { data: { plan: "unlimited", phone: "9999999999" } }), "create order");
    expect(order.order_id).toMatch(/^JB\d+_/);
    expect(order.payment_session_id, "browser receives a payment session id").toBeTruthy();
    expect(order.amount).toBeGreaterThan(0);
    expect(JSON.stringify(order)).not.toMatch(/secret/i);

    const status = await ok(rec.get(`/api/payments/orders/${order.order_id}`), "order status");
    expect(["ACTIVE", "EXPIRED"]).toContain(status.status);
    const after = await ok(rec.get("/api/enterprise/plan"), "GET plan");
    expect(after.plan, "plan unchanged without payment").toBe(before.plan);
    expect(after.expires_at).toBe(before.expires_at);
  });
});

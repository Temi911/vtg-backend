import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

// Paystack checkout for trade orders and VTG service fees.
// Routes: POST /initialize {orderId | paymentId}, POST /verify {reference}, GET /mine, POST /webhook (Paystack).
// One Paystack webhook URL serves everything: inspection payments are forwarded to vtg-inspection-payments.
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-paystack-signature",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Content-Type": "application/json",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
const env = (k: string) => Deno.env.get(k) || "";

const paystack = async (path: string, secret: string, body?: unknown) => {
  const r = await fetch("https://api.paystack.co" + path, {
    method: body ? "POST" : "GET",
    headers: { Authorization: "Bearer " + secret, "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(15000),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.status !== true) throw new Error("Payment provider request failed");
  return d.data;
};
const safeEqual = (a: Uint8Array, b: Uint8Array) => {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
};
async function validSignature(raw: string, signature: string, secret: string) {
  if (!secret || !/^[a-f0-9]{128}$/i.test(signature || "")) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-512" }, false, ["sign"]);
  const expected = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw)));
  return safeEqual(expected, new Uint8Array(signature.match(/.{2}/g)!.map((x) => parseInt(x, 16))));
}
const koboToNgn = (v: unknown) => {
  const n = Number(v);
  if (!Number.isSafeInteger(n) || n <= 0) throw new Error("Invalid provider amount");
  return n / 100;
};
const confirm = async (admin: any, p: any, reference: string, paidAt?: string) => {
  const { data, error } = await admin.rpc("vtg_confirm_payment", {
    p_payment_id: p.id, p_reference: reference, p_amount_ngn: Number(p.amount_ngn), p_paid_at: paidAt || new Date().toISOString(),
  });
  if (error || data !== true) throw new Error("Verified payment could not be reconciled to the VTG ledger");
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  const url = env("SUPABASE_URL"), service = env("SUPABASE_SERVICE_ROLE_KEY");
  const anon = env("SUPABASE_ANON_KEY") || env("SUPABASE_PUBLISHABLE_KEY");
  const secret = env("PAYSTACK_SECRET_KEY");
  if (!url || !service) return json({ error: "Payment service is not configured" }, 503);
  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const parsed = new URL(req.url);
  const path = "/" + (parsed.pathname.split("/vtg-payments").pop() || "").replace(/^\/+/, "");

  if (path === "/webhook") {
    if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
    if (!secret) return json({ error: "Payment provider is not configured" }, 503);
    const raw = await req.text();
    const signature = req.headers.get("x-paystack-signature") || "";
    if (!(await validSignature(raw, signature, secret))) return json({ error: "Invalid webhook signature" }, 401);
    let event: any;
    try { event = JSON.parse(raw); } catch { return json({ error: "Invalid webhook payload" }, 400); }
    if (event.event !== "charge.success") return json({ received: true, ignored: true });
    const reference = String(event.data?.reference || "").trim();
    if (!reference) return json({ error: "Payment reference is missing" }, 400);
    if (reference.startsWith("VTG-INS-")) {
      const r = await fetch(url + "/functions/v1/vtg-inspection-payments/webhook", {
        method: "POST", headers: { "Content-Type": "application/json", "x-paystack-signature": signature, apikey: anon, Authorization: "Bearer " + anon }, body: raw,
      });
      return new Response(await r.text(), { status: r.status, headers });
    }
    const { data: p } = await admin.from("vtg_payments").select("id,amount_ngn,status,provider_reference").eq("provider", "paystack").eq("provider_reference", reference).maybeSingle();
    if (!p) return json({ error: "VTG payment record not found" }, 404);
    if (event.data?.currency !== "NGN" || koboToNgn(event.data?.amount) !== Number(p.amount_ngn)) {
      return json({ error: "Provider amount or currency does not match the VTG invoice" }, 409);
    }
    try { await confirm(admin, p, reference, event.data?.paid_at); } catch { return json({ error: "Ledger reconciliation failed" }, 500); }
    return json({ received: true, paid: true, reference });
  }

  if (!["GET", "POST"].includes(req.method)) return json({ error: "Method not allowed" }, 405);
  if (!anon) return json({ error: "Authentication service is not configured" }, 503);
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer /, "");
  if (!token) return json({ error: "Authentication required" }, 401);
  const who = await createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } }).auth.getUser(token);
  if (who.error || !who.data.user) return json({ error: "Invalid session" }, 401);
  const user = who.data.user;
  const { data: profile } = await admin.from("profiles").select("role,is_active,email,account_environment").eq("id", user.id).maybeSingle();
  const planRequest = String((await req.clone().json().catch(() => ({}))).plan || "") === "pro";
  if (!["buyer", "supplier"].includes(String(profile?.role)) || profile?.is_active !== true || profile?.account_environment !== "trade"
      || (profile?.role === "supplier" && !planRequest && path === "/initialize")) {
    return json({ error: "An active buyer trade account is required" }, 403);
  }
  if (path === "/mine") {
    const { data } = await admin.from("vtg_payments").select("id,purpose,order_id,description,amount_ngn,status,provider_reference,paid_at,created_at").eq("buyer_id", user.id).order("created_at", { ascending: false }).limit(100);
    return json({ payments: data || [] });
  }
  if (!secret) return json({ error: "Paystack is not configured. No payment has been initiated." }, 503);
  const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};

  if (path === "/verify") {
    const reference = String(body.reference || parsed.searchParams.get("reference") || "").trim();
    if (!reference) return json({ error: "Payment reference is required" }, 400);
    const { data: p } = await admin.from("vtg_payments").select("*").eq("buyer_id", user.id).eq("provider", "paystack").eq("provider_reference", reference).maybeSingle();
    if (!p) return json({ error: "Payment reference not found for this buyer" }, 404);
    if (p.status === "paid") return json({ paid: true, status: "paid", reference });
    let r: any;
    try { r = await paystack("/transaction/verify/" + encodeURIComponent(reference), secret); }
    catch { return json({ error: "Payment verification is temporarily unavailable" }, 502); }
    if (r.status !== "success" || r.currency !== "NGN" || Number(r.amount) !== Math.round(Number(p.amount_ngn) * 100) || String(r.reference) !== reference) {
      return json({ paid: false, status: r.status || "pending" });
    }
    const email = String(r.customer?.email || "").toLowerCase();
    if (profile.email && email && email !== String(profile.email).toLowerCase()) return json({ error: "Payment customer does not match the buyer account" }, 409);
    try { await confirm(admin, p, reference, r.paid_at); } catch { return json({ error: "Payment was verified but needs support review", reference }, 500); }
    return json({ paid: true, status: "paid", reference, amountNgn: p.amount_ngn, currency: "NGN" });
  }

  if (path !== "/initialize") return json({ error: "Not found" }, 404);
  const orderId = String(body.orderId || "").trim();
  const paymentId = String(body.paymentId || "").trim();
  let payment: any = null;

  if (String(body.plan || "") === "pro") {
    // Seller Pro subscription: price comes from vtg_seller_plans, never from the browser.
    if (profile.role !== "supplier") return json({ error: "Seller Pro is for supplier accounts" }, 403);
    const { data: plan } = await admin.from("vtg_seller_plans").select("monthly_price_usd").eq("plan_key", "pro").maybeSingle();
    const rate = Number(env("VTG_ORDER_NGN_PER_USD"));
    if (!plan || !(Number(plan.monthly_price_usd) > 0) || !Number.isFinite(rate) || rate <= 0) return json({ error: "Seller Pro pricing is not configured yet" }, 503);
    const months = Math.min(12, Math.max(1, Math.floor(Number(body.months) || 1)));
    const { data: pend } = await admin.from("vtg_payments").select("*").eq("buyer_id", user.id).eq("purpose", "subscription").eq("status", "pending").eq("months", months).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (pend?.checkout_url) return json({ paid: false, authorizationUrl: pend.checkout_url, reference: pend.provider_reference, amountNgn: pend.amount_ngn, currency: "NGN", reused: true });
    const usd = Number(plan.monthly_price_usd) * months;
    const ins = await admin.from("vtg_payments").insert({
      buyer_id: user.id, purpose: "subscription", plan_key: "pro", months, description: "VTG Seller Pro, " + months + (months === 1 ? " month" : " months"),
      amount_ngn: Number((usd * rate).toFixed(2)), currency: "NGN", source_currency: "USD", source_amount: Number(usd.toFixed(2)), exchange_rate: rate, status: "pending", created_by: user.id,
    }).select("*").single();
    if (ins.error || !ins.data) return json({ error: "Could not create the subscription invoice" }, 409);
    payment = ins.data;
  } else if (paymentId) {
    const { data } = await admin.from("vtg_payments").select("*").eq("id", paymentId).eq("buyer_id", user.id).maybeSingle();
    if (!data) return json({ error: "Invoice not found for this buyer" }, 404);
    payment = data;
  } else if (orderId) {
    const { data: order } = await admin.from("trade_orders").select("id,reference,buyer_id,status,quantity,unit_price,currency").eq("id", orderId).eq("buyer_id", user.id).maybeSingle();
    if (!order) return json({ error: "Order not found for this buyer" }, 404);
    if (["draft", "pending", "cancelled"].includes(String(order.status))) return json({ error: "This order cannot be paid yet. Payment opens once the supplier quotation is accepted and the order is confirmed." }, 409);
    const { data: paid } = await admin.from("vtg_payments").select("id,provider_reference").eq("order_id", order.id).eq("purpose", "order").eq("status", "paid").maybeSingle();
    if (paid) return json({ paid: true, status: "paid", reference: paid.provider_reference });
    const { data: existing } = await admin.from("vtg_payments").select("*").eq("order_id", order.id).eq("purpose", "order").eq("buyer_id", user.id).eq("status", "pending").maybeSingle();
    if (existing?.checkout_url) return json({ paid: false, authorizationUrl: existing.checkout_url, reference: existing.provider_reference, amountNgn: existing.amount_ngn, currency: "NGN", reused: true });
    const value = Number(order.quantity) * Number(order.unit_price);
    if (!Number.isFinite(value) || value <= 0) return json({ error: "Order value is not set" }, 422);
    let ngn = value, rate: number | null = null;
    if (order.currency !== "NGN") {
      rate = Number(env("VTG_ORDER_NGN_PER_USD"));
      if (order.currency !== "USD" || !Number.isFinite(rate) || rate <= 0) return json({ error: "Settlement rate for this order currency is not configured" }, 503);
      ngn = value * rate;
    }
    ngn = Number(ngn.toFixed(2));
    const row = {
      buyer_id: user.id, purpose: "order", order_id: order.id, description: "Order " + order.reference, amount_ngn: ngn, currency: "NGN",
      source_currency: order.currency, source_amount: Number(value.toFixed(2)), exchange_rate: rate, status: "pending", created_by: user.id,
    };
    if (existing) { payment = existing; } else {
      const ins = await admin.from("vtg_payments").insert(row).select("*").single();
      if (ins.error || !ins.data) return json({ error: "Could not create the payment record" }, 409);
      payment = ins.data;
    }
  } else return json({ error: "orderId or paymentId is required" }, 400);

  if (payment.status === "paid") return json({ paid: true, status: "paid", reference: payment.provider_reference });
  if (!["invoiced", "pending"].includes(payment.status)) return json({ error: "This invoice cannot be paid" }, 409);
  if (payment.checkout_url && payment.status === "pending") return json({ paid: false, authorizationUrl: payment.checkout_url, reference: payment.provider_reference, amountNgn: payment.amount_ngn, currency: "NGN", reused: true });
  const kobo = Math.round(Number(payment.amount_ngn) * 100);
  const reference = "VTG-PAY-" + payment.id.replaceAll("-", "").slice(0, 12) + "-" + crypto.randomUUID().replaceAll("-", "").slice(0, 10);
  const base = env("VTG_PAYMENT_CALLBACK_URL") || "https://vtg-backended.vercel.app/payment-callback.html";
  let checkout: any;
  try {
    checkout = await paystack("/transaction/initialize", secret, {
      email: profile.email || user.email, amount: kobo, currency: "NGN", reference,
      callback_url: base + (base.includes("?") ? "&" : "?") + "paymentId=" + encodeURIComponent(payment.id),
      metadata: { paymentId: payment.id, purpose: payment.purpose, orderId: payment.order_id, buyerId: user.id },
    });
  } catch { return json({ error: "Could not start Paystack checkout. No payment was taken." }, 502); }
  const up = await admin.from("vtg_payments").update({
    provider_reference: checkout.reference || reference, status: "pending", provider_status: "initialized", checkout_url: checkout.authorization_url, updated_at: new Date().toISOString(),
  }).eq("id", payment.id).eq("buyer_id", user.id).neq("status", "paid");
  if (up.error) return json({ error: "Checkout was created but the VTG ledger did not update. Contact support before paying again." }, 409);
  return json({ paid: false, authorizationUrl: checkout.authorization_url, reference: checkout.reference || reference, amountNgn: payment.amount_ngn, currency: "NGN" });
});

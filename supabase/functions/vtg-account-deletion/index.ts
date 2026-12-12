import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { deliverTrackedEmail } from "../_shared/vtg-email.ts";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!url || !anon || !service || !token) return reply({ error: "A valid signed-in session is required." }, 401);

  const userClient = createClient(url, anon, {
    global: { headers: { Authorization: "Bearer " + token } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: identity, error: authError } = await userClient.auth.getUser(token);
  if (authError || !identity.user) return reply({ error: "Your session could not be verified. Please sign in again." }, 401);

  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: profile, error: profileError } = await admin.from("profiles")
    .select("id,email,full_name,role,is_active").eq("id", identity.user.id).maybeSingle();
  if (profileError || !profile || profile.is_active !== true) return reply({ error: "An active VTG account is required." }, 403);
  if (profile.role === "admin") return reply({ error: "Administrator accounts require an ownership and access handover before closure. Please contact VTG management." }, 403);

  const body = await req.json().catch(() => ({}));
  if (body.confirmation !== "DELETE") return reply({ error: "Type DELETE to confirm your account deletion request." }, 400);
  const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 1000) : null;
  const email = profile.email || identity.user.email;
  if (!email) return reply({ error: "Your account email address could not be verified." }, 400);

  const existing = await admin.from("vtg_account_deletion_requests")
    .select("id,status,requested_at").eq("user_id", identity.user.id).eq("status", "pending").maybeSingle();
  if (existing.error) return reply({ error: "Could not check your existing deletion request." }, 500);
  if (existing.data) return reply({ ok: true, alreadyPending: true, requestId: existing.data.id, message: "Your account deletion request is already awaiting review." });

  const { data: request, error: insertError } = await admin.from("vtg_account_deletion_requests")
    .insert({
      user_id: identity.user.id,
      user_email: email,
      full_name: profile.full_name || null,
      account_role: profile.role || "member",
      reason,
    }).select("id,requested_at").single();
  if (insertError || !request) {
    console.error("VTG account deletion request insert failed:", insertError);
    return reply({ error: "Your request could not be submitted. Please try again or contact VTG support." }, 500);
  }

  const appUrl = Deno.env.get("VTG_APP_URL") || "https://vtg-backended.vercel.app";
  const userEmail = await deliverTrackedEmail(admin, {
    userId: identity.user.id,
    to: email,
    eventType: "account_deletion_requested",
    eventKey: "account-deletion-request:" + request.id,
    idempotencyKey: "vtg-account-deletion-user-" + request.id,
    subject: "VTG has received your account deletion request",
    heading: "Your account deletion request has been received",
    body: "We have recorded your request to close your VTG account. Our team will review any outstanding orders, payments, shipments, verification obligations and records that must be retained. Your account is not deleted yet. We will email you when the review is complete.",
    highlight: { label: "Request reference", value: request.id },
    ctaLabel: "Contact VTG Support",
    ctaUrl: appUrl + "/contact.html",
  }).catch((error) => ({ sent: false, error: String(error).slice(0, 250) }));

  const { data: admins } = await admin.from("profiles").select("id,email")
    .eq("role", "admin").eq("is_active", true).not("email", "is", null).limit(10);
  const adminEmails = await Promise.all((admins || []).filter(a => a.email).map(async (a) => {
    try {
      return await deliverTrackedEmail(admin, {
        userId: a.id,
        to: a.email,
        eventType: "account_deletion_review_required",
        eventKey: "account-deletion-admin:" + request.id + ":" + a.id,
        idempotencyKey: "vtg-account-deletion-admin-" + request.id + "-" + a.id,
        subject: "VTG account deletion request requires review",
        heading: "A member requested account deletion",
        body: "A VTG member has submitted an account deletion request. Review outstanding trade orders, quotations, payment records, shipments, compliance documents and legal retention requirements before processing the closure.",
        highlight: { label: "Request reference", value: request.id },
        ctaLabel: "Open VTG Admin",
        ctaUrl: appUrl + "/admin-dashboard.html",
      });
    } catch (error) {
      return { sent: false, error: String(error).slice(0, 250) };
    }
  }));

  return reply({
    ok: true,
    requestId: request.id,
    message: "Your account deletion request has been submitted. It is pending VTG review; your account has not been deleted yet.",
    emailSent: Boolean((userEmail as any)?.sent),
    adminNotificationsSent: adminEmails.filter((x: any) => x?.sent).length,
  }, 201);
});

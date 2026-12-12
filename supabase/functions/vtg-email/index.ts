import { renderVtgEmail, type RichContent } from "./vtg-email-template.ts";
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { buildWelcomeEmail, userIdSentence } from "./vtg-welcome.ts";

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[char] ?? char));

type VtgEmailInput = {
  to: string;
  subject: string;
  heading: string;
  body: string;
  ctaLabel?: string;
  ctaUrl?: string;
  idempotencyKey?: string;
  highlight?: { label: string; value: string };
  rich?: RichContent;
  preferenceUrl?: string;
};

function parseBrevoSender(value: string) {
  const match = value.match(/^\s*(.*?)\s*<([^<>]+)>\s*$/);
  if (match) return { name: match[1].replace(/^['"]|['"]$/g, '').trim() || 'VTG — The Private Trade House', email: match[2].trim() };
  return { name: 'VTG — The Private Trade House', email: value.trim() };
}

async function sendVtgEmail(input: VtgEmailInput) {
  const apiKey = Deno.env.get("BREVO_API_KEY");
  const from = Deno.env.get("VTG_EMAIL_FROM");
  const appUrl = (Deno.env.get("VTG_APP_URL") || "https://vtg-backended.vercel.app").replace(/\/$/, "");
  if (!apiKey || !from) throw new Error("VTG email service is not configured. Set BREVO_API_KEY and VTG_EMAIL_FROM.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.to)) throw new Error("A valid recipient email is required.");

  const baseHtml = renderVtgEmail({ heading: input.heading, body: input.body, rich: input.rich, highlight: input.highlight, ctaLabel: input.ctaLabel, ctaUrl: input.ctaUrl, appUrl });
  const preferenceFooter = input.preferenceUrl
    ? `<div style="max-width:600px;margin:0 auto;padding:14px 24px 24px;text-align:center;font:12px/1.6 Arial,sans-serif;color:#68717d">You can <a href="${escapeHtml(input.preferenceUrl)}" style="color:#702a30;text-decoration:underline">manage your VTG email preferences</a> at any time. Essential account, security and transaction emails are unaffected.</div>`
    : "";
  const html = baseHtml.replace("</body>", preferenceFooter + "</body>");
  const richText = input.rich ? [
    input.rich.greeting,
    input.rich.intro,
    ...(input.rich.details?.length ? [input.rich.detailsTitle || "Details", ...input.rich.details.map(([label, value]) => label + ": " + value)] : []),
    ...(input.rich.steps?.length ? [input.rich.stepsTitle || "Next steps", ...input.rich.steps.map((step, index) => (index + 1) + ". " + step)] : []),
    input.rich.note,
  ].filter(Boolean).join("\n\n") : "";
  const textContent = [input.heading, input.body, richText, input.highlight?.value ? input.highlight.label + ": " + input.highlight.value : "", "Sign in to your VTG workspace: " + appUrl, input.preferenceUrl ? "Manage your VTG email preferences: " + input.preferenceUrl : ""].filter(Boolean).join("\n\n");
  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": apiKey,
      "Content-Type": "application/json",
      ...(input.idempotencyKey ? { "Idempotency-Key": input.idempotencyKey } : {}),
    },
    body: JSON.stringify({
      sender: parseBrevoSender(from),
      to: [{ email: input.to }],
      subject: input.subject,
      htmlContent: html,
            textContent,
    }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof result?.message === "string" ? result.message : `Brevo returned HTTP ${response.status}`);
  return { id: typeof result?.messageId === "string" ? result.messageId : null };
}

async function deliverTrackedEmail(
  db: any,
  input: VtgEmailInput & { userId?: string | null; eventType: string; eventKey: string },
 ) {
  // Marketing broadcasts are opt-in only. Onboarding, security, account and trade-transaction mail remain transactional.
  const marketingEvents = new Set(["marketing", "marketing_campaign", "newsletter", "trade_update", "market_intelligence_digest"]);
  if (marketingEvents.has(input.eventType) && !input.preferenceUrl) {
    throw new Error("A working unsubscribe link is required before sending marketing email.");
  }
  if (input.userId && marketingEvents.has(input.eventType)) {
    const preference = await db.from("vtg_email_preferences").select("marketing_subscribed")
      .eq("user_id", input.userId).maybeSingle();
    if (preference.error) throw new Error("Could not verify the recipient's email preference.");
    if (preference.data?.marketing_subscribed !== true) {
      return { sent: false, duplicate: false, suppressed: true, reason: "MARKETING_OPT_IN_REQUIRED" };
    }
  }
  const existing = await db.from("vtg_email_deliveries").select("status,provider_message_id")
    .eq("event_key", input.eventKey).maybeSingle();
  if (existing.data?.status === "sent") return { sent: true, duplicate: true, id: existing.data.provider_message_id };

  const claim = await db.from("vtg_email_deliveries").upsert({
    user_id: input.userId || null,
    event_key: input.eventKey,
    event_type: input.eventType,
    recipient_email: input.to,
    status: "pending",
    error_message: null,
  }, { onConflict: "event_key" }).select("id").single();
  if (claim.error) throw new Error("Could not record email delivery attempt.");

  try {
    const sent = await sendVtgEmail(input);
    await db.from("vtg_email_deliveries").update({
      status: "sent", provider_message_id: sent.id, sent_at: new Date().toISOString(), error_message: null,
    }).eq("event_key", input.eventKey);
    return { sent: true, duplicate: false, id: sent.id };
  } catch (error) {
    await db.from("vtg_email_deliveries").update({
      status: "failed", error_message: String((error as Error)?.message || error).slice(0, 500),
    }).eq("event_key", input.eventKey);
    throw error;
  }
}


const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
};
const out = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return out({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!url || !anon || !service || !token) return out({ error: "Authentication required" }, 401);

  const dispatchAdmin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  // Private server-to-server queue drain. The rotating token is stored hashed in the database;
  // the plaintext is held only in Supabase Vault for the scheduled database job.
  const internalBody = await req.clone().json().catch(() => ({}));
  if (internalBody.event === "dispatch_pending") {
    const authRow = await dispatchAdmin.from("vtg_email_dispatch_auth").select("token_hash").eq("id", true).maybeSingle();
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
    const tokenHash = [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, "0")).join("");
    if (!authRow.data?.token_hash || authRow.data.token_hash !== tokenHash) return out({ error: "Internal dispatch authentication failed." }, 401);
    const body = internalBody;
    const batch = await dispatchAdmin.from("vtg_notifications")
      .select("id,user_id,title,body,created_at")
      .is("email_sent_at", null)
      .order("created_at", { ascending: true })
      .limit(Math.min(Math.max(Number(body.limit) || 50, 1), 100));
    if (batch.error) return out({ error: "Could not read pending notification queue." }, 500);
    let sent = 0, failed = 0, skipped = 0;
    for (const item of batch.data || []) {
      try {
        const account = await dispatchAdmin.auth.dispatchAdmin.getUserById(item.user_id);
        const recipient = account.data?.user?.email;
        if (account.error || !recipient || !account.data?.user?.email_confirmed_at) {
          skipped++;
          continue;
        }
        const result = await deliverTrackedEmail(dispatchAdmin, {
          userId: item.user_id, to: recipient, eventType: "dashboard_notification",
          eventKey: "notification:" + item.id, idempotencyKey: "vtg-notification-" + item.id,
          subject: item.title || "A new VTG account update",
          heading: item.title || "A new VTG account update",
          body: item.body || "There is a new update in your VTG workspace.",
          ctaLabel: "View your workspace",
          ctaUrl: (Deno.env.get("VTG_APP_URL") || "https://vtg-backended.vercel.app") + "/",
        });
        if (result.sent) {
          await dispatchAdmin.from("vtg_notifications").update({ email_sent_at: new Date().toISOString() })
            .eq("id", item.id).is("email_sent_at", null);
          sent++;
        } else skipped++;
      } catch (error) {
        failed++;
        console.error("VTG notification email failed", item.id, String((error as Error)?.message || error));
      }
    }
    return out({ ok: true, scanned: (batch.data || []).length, sent, failed, skipped });
  }
  if (!anon) return out({ error: "Email service configuration is incomplete." }, 500);

  const userDb = createClient(url, anon, { global: { headers: { Authorization: "Bearer " + token } }, auth: { persistSession: false } });
  const identity = await userDb.auth.getUser(token);
  if (identity.error || !identity.data.user || !identity.data.user.email_confirmed_at) return out({ error: "A verified account is required." }, 401);

  const user = identity.data.user;
  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const profile = await admin.from("profiles").select("role,is_active,full_name").eq("id", user.id).maybeSingle();
  if (profile.error || !profile.data) return out({ error: "Account profile not found." }, 403);

  const body = await req.json().catch(() => ({}));
  // Pending supplier/bank applicants may receive only their application receipt.
  // This does not activate the account or grant dashboard permissions.
  const pendingApplication = await admin.from("role_requests").select("id,requested_role,status,organization_name")
    .eq("user_id", user.id).in("requested_role", ["supplier", "bank"])
    .eq("status", "pending")
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  const isPendingApplicant = Boolean(pendingApplication.data);
  if (!profile.data.is_active && !(body.event === "onboarding" && isPendingApplicant)) {
    return out({ error: "Active account required." }, 403);
  }

  if (body.event === "onboarding") {
    // Permanent VTG user ID (column may not exist on older databases, so this read is optional).
    let vtgUserId: string | null = null;
    try {
      const idRow = await admin.from("profiles").select("vtg_user_id").eq("id", user.id).maybeSingle();
      if (!idRow.error && typeof idRow.data?.vtg_user_id === "string") vtgUserId = idRow.data.vtg_user_id;
    } catch (_) { /* optional */ }
    let role = profile.data.role;
    let eventType = "account_welcome";
    let subject = "Welcome to VTG";
    let heading = "Welcome to VTG";
    let message = "Your VTG account is ready. Sign in to explore your workspace and continue your trade activities.";
    let highlight: { label: string; value: string } | undefined;
    let rich: RichContent | undefined;
    const welcome = buildWelcomeEmail({ role: String(role || "buyer"), fullName: profile.data.full_name, email: user.email, userId: vtgUserId, openedAt: user.created_at });
    subject = welcome.subject; heading = welcome.heading; message = welcome.body; highlight = welcome.highlight; rich = welcome.rich;
    let eventKey = "onboarding:" + user.id;
    if (isPendingApplicant) {
        role = pendingApplication.data.requested_role;
        eventType = "business_application_received";
        const roleLabel = role === "supplier" ? "Supplier" : "Bank / financial institution";
        subject = "VTG " + roleLabel + " Account Application Received — Awaiting Review";
        heading = "Your application has been received";
        message = "Dear " + (profile.data.full_name || "Applicant") + ",\n\nThank you for choosing VTG — The Private Trade House. We have successfully received the " + roleLabel.toLowerCase() + " account application for " + (pendingApplication.data.organization_name || "your organisation") + ".\n\nAPPLICATION STATUS: PENDING ADMINISTRATIVE REVIEW\n\nOur team will review the organisation information and supporting details submitted with your application. This review helps us assess the account request and determine whether further information is required.\n\nWHAT HAPPENS NEXT\n1. The VTG team reviews the application and submitted information.\n2. If clarification or corrected information is needed, we will contact you using this email address.\n3. We will send a separate email when a decision has been made. If approved, the relevant account features will be enabled for your workspace.\n\nWHAT YOU NEED TO DO NOW\nNo further action is required unless the VTG team contacts you. Please monitor your inbox and check your spam or junk folder for future VTG messages. Keep your registered contact details accessible, and please do not submit another application while this one is pending.\n\nYour application remains received and pending review. Thank you for your interest in trading with VTG.\n\nVTG Account Administration\nVTG — The Private Trade House\nAfrica · China · The World";
        eventKey = "application-received:" + pendingApplication.data.id;
        rich = undefined;
        highlight = vtgUserId ? { label: "Your VTG User ID", value: vtgUserId } : undefined;
        if (vtgUserId) message += "\n\n" + userIdSentence(vtgUserId);
    }
    // Avoid minting extra preference tokens when this idempotent onboarding email was already delivered.
    const priorDelivery = await admin.from("vtg_email_deliveries").select("status,provider_message_id")
      .eq("event_key", eventKey).maybeSingle();
    if (priorDelivery.data?.status === "sent") {
      return out({ ok: true, email: { sent: true, duplicate: true, id: priorDelivery.data.provider_message_id } });
    }

    // Issue a fresh Supabase token for the welcome email. The database stores only its SHA-256 hash.
    let preferenceUrl: string | undefined;
    const supabaseUrl = Deno.env.get("SUPABASE_URL")?.replace(/\/$/, "");
    if (supabaseUrl) {
      const rawToken = [...crypto.getRandomValues(new Uint8Array(32))]
        .map((value) => value.toString(16).padStart(2, "0")).join("");
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rawToken));
      const tokenHash = [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, "0")).join("");
      const { error: tokenError } = await admin.from("vtg_email_preference_tokens").insert({
        token_hash: tokenHash, user_id: user.id,
        expires_at: new Date(Date.now() + 7 * 86400_000).toISOString(),
      });
      if (tokenError) return out({ error: "Could not prepare the email preference link." }, 500);
      preferenceUrl = supabaseUrl + "/functions/v1/vtg-email-preferences/confirm?token=" + rawToken;
    }

    const result = await deliverTrackedEmail(admin, {
      userId: user.id, to: user.email, eventType, eventKey,
      idempotencyKey: "vtg-" + eventKey,
      subject, heading, body: message, highlight, rich, preferenceUrl,
      ctaLabel: isPendingApplicant ? "Open VTG" : "Open my VTG dashboard", ctaUrl: (Deno.env.get("VTG_APP_URL") || "https://vtg-backended.vercel.app") + "/",
    });
    return out({ ok: true, email: result });
  }

  if (body.event === "notification" && typeof body.notification_id === "string") {
    const notification = await admin.from("vtg_notifications")
      .select("id,title,body,created_at,email_sent_at").eq("id", body.notification_id).eq("user_id", user.id).maybeSingle();
    if (notification.error || !notification.data) return out({ error: "Notification not found." }, 404);
    const item = notification.data;
    const result = await deliverTrackedEmail(admin, {
      userId: user.id, to: user.email, eventType: "dashboard_notification",
      eventKey: "notification:" + item.id, idempotencyKey: "vtg-notification-" + item.id,
      subject: item.title || "A new VTG account update",
      heading: item.title || "A new VTG account update",
      body: item.body || "There is a new update in your VTG workspace.",
      ctaLabel: "View your workspace",
      ctaUrl: (Deno.env.get("VTG_APP_URL") || "https://vtg-backended.vercel.app") + "/",
    });
    if (result.sent) {
      await admin.from("vtg_notifications").update({ email_sent_at: new Date().toISOString() })
        .eq("id", item.id).eq("user_id", user.id).is("email_sent_at", null);
    }
    return out({ ok: true, email: result });
  }

  return out({ error: "Unsupported email event." }, 400);
});

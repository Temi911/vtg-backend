import { renderVtgEmail, type RichContent } from "./vtg-email-template.ts";
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[char] ?? char));

export type VtgEmailInput = {
  to: string;
  subject: string;
  heading: string;
  body: string;
  ctaLabel?: string;
  ctaUrl?: string;
  idempotencyKey?: string;
  highlight?: { label: string; value: string };
  rich?: RichContent;
  replyTo?: string;
  tags?: string[];
  preheader?: string;
  preferenceUrl?: string;
};

export function parseBrevoSender(value: string) {
  const match = value.match(/^\s*(.*?)\s*<([^<>]+)>\s*$/);
  if (match) return { name: match[1].replace(/^['"]|['"]$/g, '').trim() || 'VTG — The Private Trade House', email: match[2].trim() };
  return { name: 'VTG — The Private Trade House', email: value.trim() };
}

export async function sendVtgEmail(input: VtgEmailInput) {
  const apiKey = Deno.env.get("BREVO_API_KEY");
  const from = Deno.env.get("VTG_EMAIL_FROM");
  const appUrl = (Deno.env.get("VTG_APP_URL") || "https://vtg-backended.vercel.app").replace(/\/$/, "");
  if (!apiKey || !from) throw new Error("VTG email service is not configured. Set BREVO_API_KEY and VTG_EMAIL_FROM.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.to)) throw new Error("A valid recipient email is required.");

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const allowedCtaOrigins = [supabaseUrl].filter(Boolean).map((value) => { try { return new URL(value).origin; } catch { return ""; } }).filter(Boolean);
  const html = renderVtgEmail({ heading: input.heading, body: input.body, rich: input.rich, highlight: input.highlight, ctaLabel: input.ctaLabel, ctaUrl: input.ctaUrl, preheader: input.preheader, appUrl, allowedCtaOrigins });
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
      ...(input.replyTo && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.replyTo) ? { replyTo: { email: input.replyTo } } : {}),
      subject: input.subject,
      ...(input.tags?.length ? { tags: input.tags } : {}),
      htmlContent: html,
      textContent,
    }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof result?.message === "string" ? result.message : `Brevo returned HTTP ${response.status}`);
  return { id: typeof result?.messageId === "string" ? result.messageId : null };
}

export async function deliverTrackedEmail(
  db: any,
  input: VtgEmailInput & { userId?: string | null; eventType: string; eventKey: string },
) {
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

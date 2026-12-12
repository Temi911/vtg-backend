import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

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
    .select("id,role,is_active").eq("id", identity.user.id).maybeSingle();
  if (profileError || !profile || profile.is_active !== true) return reply({ error: "An active VTG account is required." }, 403);
  if (profile.role === "admin") return reply({ error: "Administrator accounts cannot be self-deactivated. Contact VTG management for an ownership handover." }, 403);

  const body = await req.json().catch(() => ({}));
  if (body.confirmation !== "DEACTIVATE") return reply({ error: "Type DEACTIVATE to confirm." }, 400);

  const { error: profileUpdateError } = await admin.from("profiles")
    .update({ is_active: false }).eq("id", identity.user.id);
  if (profileUpdateError) {
    console.error("VTG account deactivation profile update failed:", profileUpdateError);
    return reply({ error: "Your account could not be deactivated. Please contact VTG support." }, 500);
  }

  const { error: banError } = await admin.auth.admin.updateUserById(identity.user.id, {
    ban_duration: "876000h",
  });
  if (banError) {
    await admin.from("profiles").update({ is_active: true }).eq("id", identity.user.id);
    console.error("VTG account deactivation auth ban failed:", banError);
    return reply({ error: "Your sign-in could not be suspended. No account changes were kept; please try again." }, 500);
  }

  return reply({
    ok: true,
    message: "Your VTG account has been deactivated. Your account data and trade records have been retained. Contact VTG support if you need access restored.",
  });
});

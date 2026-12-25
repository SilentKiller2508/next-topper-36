
// Scheduled reminder edge function starter.
// Deploy with: supabase functions deploy send-reminders
// Configure a trusted scheduler (Supabase Cron) and authenticated push provider.
// This function intentionally does not send pushes until VAPID/FCM credentials
// and a push_subscriptions table have been configured.
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const auth = req.headers.get("Authorization");
  const expected = Deno.env.get("REMINDER_FUNCTION_SECRET");
  if (!expected || auth !== `Bearer ${expected}`) return new Response("Unauthorized", { status: 401 });
  return Response.json({
    ok: true,
    configured: false,
    message: "Reminder scheduler endpoint deployed. Configure push subscriptions and a provider (Web Push VAPID or FCM) before enabling scheduled delivery."
  });
});

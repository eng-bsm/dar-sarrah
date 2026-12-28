// Supabase Edge Function: send-push
// 1) ولّد مفاتيح VAPID: npx web-push generate-vapid-keys
// 2) أضفها في Supabase Secrets:
//    supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:admin@dar-sarrah.app
// 3) انشر الدالة: supabase functions deploy send-push --no-verify-jwt
// 4) ضع VAPID_PUBLIC_KEY في frontend/js/config.js (أو في app_settings)

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const pub = Deno.env.get("VAPID_PUBLIC_KEY");
    const priv = Deno.env.get("VAPID_PRIVATE_KEY");
    const subj = Deno.env.get("VAPID_SUBJECT") || "mailto:admin@dar-sarrah.app";
    if (!pub || !priv) {
      return new Response(JSON.stringify({ ok: false, error: "VAPID keys not configured" }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    webpush.setVapidDetails(subj, pub, priv);

    const { title, body, tab = "home", excludeMember = "", targetMembers = [] } = await req.json();
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    let q = sb.from("push_subscriptions").select("*");
    if (Array.isArray(targetMembers) && targetMembers.length > 0) {
      q = q.in("member_name", targetMembers);
    }
    const { data: subs } = await q;
    const payload = JSON.stringify({
      title: String(title || "دار سَرَّة 🌿"),
      body: String(body || "لديك مستجد جديد في دار سَرَّة"),
      data: { tab, url: "./index.html", key: `push_${Date.now()}` },
    });

    let sent = 0;
    const staleEndpoints: string[] = [];
    for (const s of subs || []) {
      if (excludeMember && s.member_name === excludeMember) continue;
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          payload
        );
        sent++;
      } catch (err: any) {
        if (err && (err.statusCode === 404 || err.statusCode === 410)) {
          staleEndpoints.push(s.endpoint);
        }
      }
    }
    if (staleEndpoints.length) {
      await sb.from("push_subscriptions").delete().in("endpoint", staleEndpoints);
    }
    return new Response(JSON.stringify({ ok: true, sent, pruned: staleEndpoints.length }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    return new Response(JSON.stringify({ ok: false, error: String(e?.message || e) }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

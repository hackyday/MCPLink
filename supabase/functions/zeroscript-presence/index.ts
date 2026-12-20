import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, value: unknown) => new Response(JSON.stringify(value), {
  status, headers: { ...cors, "Content-Type": "application/json" },
});

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (request.method !== "POST") return json(405, { error: "POST required" });

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authorization = request.headers.get("Authorization") || "";
  const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!url || !anonKey || !serviceKey || !token) return json(401, { error: "Sign-in required" });

  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  // Pass the bearer token explicitly so identity validation never depends on
  // implicit client session state inside the Edge Function.
  const { data: userData, error: userError } = await userClient.auth.getUser(token);
  const user = userData?.user;
  if (userError || !user) return json(401, { error: "Invalid or expired session" });

  let payload: { action?: string; sessionId?: string };
  try { payload = await request.json(); }
  catch { return json(400, { error: "Invalid JSON" }); }
  const action = payload.action;
  const sessionId = payload.sessionId || "";
  if (!["heartbeat", "leave"].includes(String(action)) || !/^[0-9a-f-]{36}$/i.test(sessionId)) {
    return json(400, { error: "Invalid action or session id" });
  }

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  if (action === "heartbeat") {
    const { error } = await admin.from("zeroscript_presence_sessions").upsert({
      user_id: user.id, session_id: sessionId, last_seen: new Date().toISOString(),
    }, { onConflict: "user_id,session_id" });
    if (error) return json(500, { error: "Presence update failed" });
  } else {
    const { error } = await admin.from("zeroscript_presence_sessions")
      .delete().eq("user_id", user.id).eq("session_id", sessionId);
    if (error) return json(500, { error: "Presence cleanup failed" });
  }

  const { data: founder, error: founderError } = await admin.from("zeroscript_founders")
    .select("user_id").eq("user_id", user.id).maybeSingle();
  if (founderError) return json(500, { error: "Founder authorization lookup failed" });
  if (!founder) return json(200, { ok: true, founder: false });

  const since = new Date(Date.now() - 90_000).toISOString();
  const { data: count, error: countError } = await admin.rpc("zeroscript_count_online_accounts", { p_since: since });
  if (countError) return json(500, { error: "Online count unavailable" });
  return json(200, { ok: true, founder: true, onlineCount: Number(count || 0), activeWithinSeconds: 90 });
});

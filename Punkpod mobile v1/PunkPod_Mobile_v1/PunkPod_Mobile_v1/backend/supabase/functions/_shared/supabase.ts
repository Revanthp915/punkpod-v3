import { createClient, type SupabaseClient, type User } from "npm:@supabase/supabase-js@2";

function readPublicKey(): string | undefined {
  const singularPublishableKey = Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (singularPublishableKey) return singularPublishableKey;

  const legacyAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (legacyAnonKey) return legacyAnonKey;

  const publishableKeys = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS");
  if (!publishableKeys) return undefined;

  try {
    const parsed = JSON.parse(publishableKeys) as Record<string, unknown>;
    const defaultKey = parsed.default;
    if (typeof defaultKey === "string") return defaultKey;
    const firstKey = Object.values(parsed).find((value) => typeof value === "string");
    return typeof firstKey === "string" ? firstKey : undefined;
  } catch {
    return undefined;
  }
}

export function createUserClient(request: Request): SupabaseClient {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const publicKey = readPublicKey();
  const authorization = request.headers.get("Authorization");

  if (!supabaseUrl || !publicKey || !authorization) {
    throw new Error("Missing Supabase runtime configuration or bearer token");
  }

  return createClient(supabaseUrl, publicKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: { Authorization: authorization },
    },
  });
}

export async function requireUser(
  request: Request,
): Promise<{ supabase: SupabaseClient; user: User }> {
  const supabase = createUserClient(request);
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    throw new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }
  return { supabase, user: data.user };
}

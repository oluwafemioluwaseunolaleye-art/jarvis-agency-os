import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Server-side client using the service-role key. This bypasses Row Level
// Security and must NEVER be exposed to a browser/client context — it is
// only ever instantiated inside the JARVIS process (CLI or API server).
export function createSupabaseClient(url: string, serviceRoleKey: string): SupabaseClient {
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

import "dotenv/config";
import { z } from "zod";
import type { Config } from "./types.js";

// Only variables JARVIS cannot function at all without are required here.
// Everything else is optional — its absence just means the corresponding
// tool/integration stays disabled and explains itself clearly (see
// tools/registry/errors.ts NotConfiguredError). We never silently invent a
// default for a credential.
const envSchema = z.object({
  ANTHROPIC_API_KEY: z.string().min(1, "ANTHROPIC_API_KEY is required — JARVIS cannot understand requests without it."),
  ANTHROPIC_MODEL: z.string().min(1).default("claude-sonnet-5"),

  SUPABASE_URL: z.string().min(1, "SUPABASE_URL is required — JARVIS cannot persist leads/clients/logs without it."),
  SUPABASE_ANON_KEY: z.string().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1, "SUPABASE_SERVICE_ROLE_KEY is required for server-side database access."),

  JARVIS_API_KEY: z.string().optional(),
  PORT: z.coerce.number().int().positive().default(3000),

  PENDING_CONFIRMATION_TTL_MINUTES: z.coerce.number().int().positive().default(15),

  GOOGLE_PLACES_API_KEY: z.string().optional(),

  GMAIL_CLIENT_ID: z.string().optional(),
  GMAIL_CLIENT_SECRET: z.string().optional(),
  GMAIL_REFRESH_TOKEN: z.string().optional(),

  GOOGLE_CALENDAR_CLIENT_ID: z.string().optional(),
  GOOGLE_CALENDAR_CLIENT_SECRET: z.string().optional(),
  GOOGLE_CALENDAR_REFRESH_TOKEN: z.string().optional(),

  MANYCHAT_API_KEY: z.string().optional(),
  VAPI_API_KEY: z.string().optional(),

  MAKE_API_URL: z.string().optional(),
  MAKE_API_KEY: z.string().optional(),

  MCP_SERVER_URL: z.string().optional(),
});

let cached: Config | null = null;

// Loads and validates process.env. Throws a single, clear error listing every
// missing/invalid required variable if validation fails — never proceeds
// with a guessed or fabricated value. Safe to call multiple times (cached
// after the first successful load).
export function loadConfig(): Config {
  if (cached) return cached;

  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(
      `JARVIS configuration is invalid. Fix the following and try again (see .env.example):\n${issues}`,
    );
  }

  const env = result.data;

  const gmailConfigured = Boolean(env.GMAIL_CLIENT_ID && env.GMAIL_CLIENT_SECRET && env.GMAIL_REFRESH_TOKEN);
  const googleCalendarConfigured = Boolean(
    env.GOOGLE_CALENDAR_CLIENT_ID && env.GOOGLE_CALENDAR_CLIENT_SECRET && env.GOOGLE_CALENDAR_REFRESH_TOKEN,
  );
  const makeConfigured = Boolean(env.MAKE_API_URL && env.MAKE_API_KEY);

  cached = {
    anthropic: { apiKey: env.ANTHROPIC_API_KEY, model: env.ANTHROPIC_MODEL },
    supabase: {
      url: env.SUPABASE_URL,
      anonKey: env.SUPABASE_ANON_KEY ?? null,
      serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY,
    },
    api: { jarvisApiKey: env.JARVIS_API_KEY ?? null, port: env.PORT },
    confirmation: { ttlMinutes: env.PENDING_CONFIRMATION_TTL_MINUTES },
    integrations: {
      googlePlacesApiKey: env.GOOGLE_PLACES_API_KEY ?? null,
      gmail: {
        clientId: env.GMAIL_CLIENT_ID ?? null,
        clientSecret: env.GMAIL_CLIENT_SECRET ?? null,
        refreshToken: env.GMAIL_REFRESH_TOKEN ?? null,
      },
      googleCalendar: {
        clientId: env.GOOGLE_CALENDAR_CLIENT_ID ?? null,
        clientSecret: env.GOOGLE_CALENDAR_CLIENT_SECRET ?? null,
        refreshToken: env.GOOGLE_CALENDAR_REFRESH_TOKEN ?? null,
      },
      manychatApiKey: env.MANYCHAT_API_KEY ?? null,
      vapiApiKey: env.VAPI_API_KEY ?? null,
      make: { apiUrl: env.MAKE_API_URL ?? null, apiKey: env.MAKE_API_KEY ?? null },
      mcpServerUrl: env.MCP_SERVER_URL ?? null,
    },
    integrationStatus: {
      supabase: true,
      anthropic: true,
      jarvisApi: Boolean(env.JARVIS_API_KEY),
      googlePlaces: Boolean(env.GOOGLE_PLACES_API_KEY),
      gmail: gmailConfigured,
      googleCalendar: googleCalendarConfigured,
      manychat: Boolean(env.MANYCHAT_API_KEY),
      vapi: Boolean(env.VAPI_API_KEY),
      make: makeConfigured,
      mcp: Boolean(env.MCP_SERVER_URL),
    },
  };

  return cached;
}

// Test-only escape hatch: forces the next loadConfig() call to re-read env.
export function resetConfigCache(): void {
  cached = null;
}

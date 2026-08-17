export interface IntegrationStatus {
  supabase: boolean;
  anthropic: boolean;
  jarvisApi: boolean;
  googlePlaces: boolean;
  gmail: boolean;
  googleCalendar: boolean;
  manychat: boolean;
  vapi: boolean;
  make: boolean;
  mcp: boolean;
}

export interface Config {
  anthropic: {
    apiKey: string;
    model: string;
  };
  supabase: {
    url: string;
    anonKey: string | null;
    serviceRoleKey: string;
  };
  api: {
    jarvisApiKey: string | null;
    port: number;
  };
  confirmation: {
    ttlMinutes: number;
  };
  integrations: {
    googlePlacesApiKey: string | null;
    gmail: { clientId: string | null; clientSecret: string | null; refreshToken: string | null };
    googleCalendar: { clientId: string | null; clientSecret: string | null; refreshToken: string | null };
    manychatApiKey: string | null;
    vapiApiKey: string | null;
    make: { apiUrl: string | null; apiKey: string | null };
    mcpServerUrl: string | null;
  };
  integrationStatus: IntegrationStatus;
}

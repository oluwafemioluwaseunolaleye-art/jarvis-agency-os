// Thin REST wrapper for Make.com's API. Not connected — no scenarios have
// been implemented or tested against a real Make account. This exists so
// check_automation (and later, other automation-monitoring tools) has a
// single place to add real HTTP calls once MAKE_API_URL/MAKE_API_KEY are
// set, without inventing scenario IDs or response shapes today.
export class MakeClient {
  constructor(
    private readonly apiUrl: string | null,
    private readonly apiKey: string | null,
  ) {}

  isConfigured(): boolean {
    return Boolean(this.apiUrl && this.apiKey);
  }

  configurationHint(): string {
    return "Set MAKE_API_URL and MAKE_API_KEY in .env, then restart JARVIS. See SETUP.md.";
  }

  // Intentionally unimplemented beyond the configuration check — see
  // TOOLS.md for what check_automation will need once this is connected.
}

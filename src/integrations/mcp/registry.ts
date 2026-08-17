import type { Config } from "../../config/types.js";
import type { McpAdapter } from "./types.js";
import { NotConfiguredMcpAdapter } from "./notConfiguredAdapter.js";

// Maps a logical integration name to its adapter. Every entry is a
// NotConfiguredMcpAdapter today. When a real adapter is built for, say,
// Gmail, replace only that one entry — tools that called
// registry.get("gmail") never change.
export class McpAdapterRegistry {
  private adapters = new Map<string, McpAdapter>();

  register(adapter: McpAdapter): void {
    this.adapters.set(adapter.name, adapter);
  }

  get(name: string): McpAdapter {
    const adapter = this.adapters.get(name);
    if (!adapter) throw new Error(`No MCP adapter registered for "${name}".`);
    return adapter;
  }
}

export function createDefaultMcpAdapterRegistry(config: Config): McpAdapterRegistry {
  const registry = new McpAdapterRegistry();

  registry.register(
    new NotConfiguredMcpAdapter(
      "gmail",
      "Set GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, and GMAIL_REFRESH_TOKEN in .env (or connect a Gmail MCP server via MCP_SERVER_URL), then restart JARVIS. See SETUP.md.",
    ),
  );
  registry.register(
    new NotConfiguredMcpAdapter(
      "googleCalendar",
      "Set GOOGLE_CALENDAR_CLIENT_ID, GOOGLE_CALENDAR_CLIENT_SECRET, and GOOGLE_CALENDAR_REFRESH_TOKEN in .env, then restart JARVIS. See SETUP.md.",
    ),
  );
  registry.register(
    new NotConfiguredMcpAdapter("manychat", "Set MANYCHAT_API_KEY in .env, then restart JARVIS. See SETUP.md."),
  );
  registry.register(new NotConfiguredMcpAdapter("vapi", "Set VAPI_API_KEY in .env, then restart JARVIS. See SETUP.md."));
  registry.register(
    new NotConfiguredMcpAdapter("make", "Set MAKE_API_URL and MAKE_API_KEY in .env, then restart JARVIS. See SETUP.md."),
  );

  void config; // reserved: once a real adapter exists, it will read config here to decide which implementation to construct.
  return registry;
}

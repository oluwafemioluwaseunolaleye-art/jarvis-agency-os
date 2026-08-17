import type { Tool, ToolResult } from "../registry/types.js";
import { NotConfiguredError } from "../registry/errors.js";

// PLACEHOLDER — finding businesses by city/industry requires a business
// directory API (e.g. Google Places API or Yelp Fusion API). Set
// GOOGLE_PLACES_API_KEY in .env to connect one; see SETUP.md. Until then
// this tool always fails honestly rather than inventing results.

export interface SearchBusinessesInput {
  city: string;
  industry: string;
  limit?: number;
}

// Factory takes the API key directly (rather than reading process.env
// itself) so it can be unit-tested with zero live credentials, matching
// every other placeholder tool's dependency-injection pattern.
export function createSearchBusinessesTool(googlePlacesApiKey: string | null): Tool<SearchBusinessesInput, never> {
  return {
    name: "search_businesses",
    description:
      "Find businesses of a given industry in a given city (e.g. \"barbershops in Winnipeg\"). NOT YET CONNECTED — " +
      "requires a business directory API (Google Places or Yelp). Calling this will fail with a clear configuration error.",
    riskLevel: "LOW",
    ownerAgent: "lead-research",
    inputSchema: {
      type: "object",
      properties: {
        city: { type: "string", description: "City to search in, e.g. Winnipeg" },
        industry: { type: "string", description: "Industry/category to search for, e.g. barbershop" },
        limit: { type: "number", description: "Maximum number of businesses to return" },
      },
      required: ["city", "industry"],
      additionalProperties: false,
    },

    async execute(_input: SearchBusinessesInput): Promise<ToolResult<never>> {
      if (!googlePlacesApiKey) {
        const err = new NotConfiguredError(
          "search_businesses",
          "Set GOOGLE_PLACES_API_KEY (or connect an equivalent business-directory MCP server) in .env, then restart JARVIS. See SETUP.md.",
        );
        return { success: false, error: err.message };
      }

      // A real API key is present but no provider integration has been
      // wired up yet in this foundation release — still refuse rather than
      // fake it.
      return {
        success: false,
        error: "search_businesses has a configured API key but no provider integration is implemented yet in this foundation release.",
      };
    },
  };
}

import * as cheerio from "cheerio";
import type { Tool, ToolResult } from "../registry/types.js";
import { parseWebsiteSignals, type WebsiteResearchResult } from "../../agents/lead-research/websiteSignalParser.js";

// REAL implementation — no paid API required. Fetches the page over plain
// HTTP(S) and parses static HTML for booking/chat widgets, social links,
// contact info, and a handful of evidence-based "problems found" signals.
// Cannot execute client-side JavaScript, so sites that render everything
// client-side (rare for small local-business sites) may under-report.

const FETCH_TIMEOUT_MS = 10_000;

export interface ResearchWebsiteInput {
  url: string;
}

export interface ResearchWebsiteOutput extends WebsiteResearchResult {
  bodyTextExcerpt: string;
}

export const researchWebsiteTool: Tool<ResearchWebsiteInput, ResearchWebsiteOutput> = {
  name: "research_website",
  description:
    "Fetch a business's website and analyze it for booking system, website chat, social links, contact info, and " +
    "concrete problems (e.g. no HTTPS, stale copyright, no mobile viewport). Real HTTP fetch — no API key required. " +
    "Use the returned signals to decide business_name, industry, and other fields when calling create_lead.",
  riskLevel: "LOW",
  ownerAgent: "lead-research",
  inputSchema: {
    type: "object",
    properties: {
      url: { type: "string", description: "The business website URL to research, e.g. https://example.com" },
    },
    required: ["url"],
    additionalProperties: false,
  },

  async execute(input: ResearchWebsiteInput): Promise<ToolResult<ResearchWebsiteOutput>> {
    let normalizedUrl: string;
    try {
      normalizedUrl = /^https?:\/\//i.test(input.url) ? input.url : `https://${input.url}`;
      new URL(normalizedUrl);
    } catch {
      return { success: false, error: `"${input.url}" is not a valid URL.` };
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    try {
      const response = await fetch(normalizedUrl, {
        signal: controller.signal,
        redirect: "follow",
        headers: { "User-Agent": "JarvisLeadResearchBot/0.1 (+https://github.com/)" },
      });

      if (!response.ok) {
        return { success: false, error: `Fetching ${normalizedUrl} returned HTTP ${response.status}.` };
      }

      const html = await response.text();
      const signals = parseWebsiteSignals(response.url || normalizedUrl, html);
      const bodyTextExcerpt = cheerio.load(html)("body").text().replace(/\s+/g, " ").trim().slice(0, 800);

      return { success: true, data: { ...signals, bodyTextExcerpt } };
    } catch (err) {
      const isAbort = err instanceof Error && err.name === "AbortError";
      const message = isAbort ? `Timed out after ${FETCH_TIMEOUT_MS}ms fetching ${normalizedUrl}.` : err instanceof Error ? err.message : String(err);
      return { success: false, error: `Could not research ${normalizedUrl}: ${message}` };
    } finally {
      clearTimeout(timeout);
    }
  },
};

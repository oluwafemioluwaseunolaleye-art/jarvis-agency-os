import type { Tool, ToolResult } from "../registry/types.js";
import { scoreLead, type BookingSystemType } from "./scoring.js";
import { computeDedupeKey } from "./duplicate.js";
import { DuplicateLeadError } from "../../database/errors.js";
import type { Lead, NewLead } from "../../database/types.js";

export interface CreateLeadInput {
  business_name: string;
  website?: string | null;
  instagram?: string | null;
  facebook?: string | null;
  phone?: string | null;
  email?: string | null;
  city?: string | null;
  industry?: string | null;
  booking_system?: string | null;
  booking_system_type?: BookingSystemType;
  has_online_booking?: boolean;
  has_website_chat?: boolean;
  chat_is_ai_enabled?: boolean;
  has_instagram_dm_automation?: boolean;
  problems_found?: string[];
  ai_opportunity?: string | null;
  research_notes?: string | null;
  source?: string;
}

function inferBookingSystemType(input: CreateLeadInput): BookingSystemType {
  if (input.booking_system_type) return input.booking_system_type;
  if (input.has_online_booking) return "THIRD_PARTY_WIDGET";
  if (input.phone) return "PHONE_ONLY";
  return "NONE";
}

export const createLeadTool: Tool<CreateLeadInput, Lead> = {
  name: "create_lead",
  description:
    "Save a researched business as a lead (typically after calling research_website). Computes lead_score (0-100) " +
    "and lead_temperature (HOT/WARM/COLD) server-side from the signals you provide — you must never invent these " +
    "yourself. Automatically detects and merges duplicates, matched first by website domain, then phone, then " +
    "business name + city.",
  riskLevel: "LOW",
  ownerAgent: "lead-research",
  inputSchema: {
    type: "object",
    properties: {
      business_name: { type: "string", description: "Required." },
      website: { type: "string" },
      instagram: { type: "string", description: "Instagram profile URL or handle" },
      facebook: { type: "string", description: "Facebook page URL" },
      phone: { type: "string" },
      email: { type: "string" },
      city: { type: "string" },
      industry: { type: "string", description: "e.g. barbershop, dental clinic, yoga studio" },
      booking_system: { type: "string", description: "Free-text label, e.g. 'Calendly' or 'phone only' — from research_website's bookingSystem field" },
      booking_system_type: {
        type: "string",
        enum: ["NONE", "PHONE_ONLY", "BASIC_FORM", "THIRD_PARTY_WIDGET", "MODERN"],
        description: "From research_website's bookingSystemType field. Drives scoring — pass it through exactly.",
      },
      has_online_booking: { type: "boolean" },
      has_website_chat: { type: "boolean" },
      chat_is_ai_enabled: { type: "boolean", description: "Whether the detected chat widget appears AI-powered vs. plain human live chat" },
      has_instagram_dm_automation: { type: "boolean" },
      problems_found: { type: "array", items: { type: "string" }, description: "Concrete, evidence-backed issues found during research" },
      ai_opportunity: { type: "string", description: "Free-text summary of the AI automation pitch angle for this business" },
      research_notes: { type: "string" },
      source: { type: "string", description: "Defaults to 'jarvis'" },
    },
    required: ["business_name"],
    additionalProperties: false,
  },

  async execute(input: CreateLeadInput, ctx): Promise<ToolResult<Lead>> {
    if (!input.business_name || !input.business_name.trim()) {
      return { success: false, error: "business_name is required." };
    }

    const dedupeKey = computeDedupeKey({
      website: input.website,
      phone: input.phone,
      businessName: input.business_name,
      city: input.city,
    });

    const problemsFound = input.problems_found ?? [];
    const signals = {
      hasWebsite: Boolean(input.website),
      hasInstagram: Boolean(input.instagram),
      hasPhone: Boolean(input.phone),
      hasEmail: Boolean(input.email),
      bookingSystem: inferBookingSystemType(input),
      hasWebsiteChat: Boolean(input.has_website_chat),
      chatIsAiEnabled: Boolean(input.chat_is_ai_enabled),
      hasInstagramDmAutomation: Boolean(input.has_instagram_dm_automation),
      industry: input.industry ?? null,
      problemsFound,
    };
    const { score, temperature, breakdown } = scoreLead(signals);
    const researchNotes = [input.research_notes, `Score breakdown: ${JSON.stringify(breakdown)}`].filter(Boolean).join("\n\n");

    const existing = await ctx.repos.leads.findByDedupeKey(dedupeKey);
    if (existing) {
      const merged = await ctx.repos.leads.update(existing.id, {
        website: input.website ?? existing.website,
        instagram: input.instagram ?? existing.instagram,
        facebook: input.facebook ?? existing.facebook,
        phone: input.phone ?? existing.phone,
        email: input.email ?? existing.email,
        city: input.city ?? existing.city,
        industry: input.industry ?? existing.industry,
        booking_system: input.booking_system ?? existing.booking_system,
        has_online_booking: input.has_online_booking ?? existing.has_online_booking,
        has_website_chat: input.has_website_chat ?? existing.has_website_chat,
        has_instagram_dm_automation: input.has_instagram_dm_automation ?? existing.has_instagram_dm_automation,
        problems_found: problemsFound.length ? problemsFound : existing.problems_found,
        ai_opportunity: input.ai_opportunity ?? existing.ai_opportunity,
        research_notes: researchNotes || existing.research_notes,
        lead_score: score,
        lead_temperature: temperature,
      });
      return { success: true, data: merged, meta: { duplicate: true } };
    }

    const newLead: NewLead = {
      business_name: input.business_name.trim(),
      website: input.website ?? null,
      instagram: input.instagram ?? null,
      facebook: input.facebook ?? null,
      phone: input.phone ?? null,
      email: input.email ?? null,
      city: input.city ?? null,
      industry: input.industry ?? null,
      booking_system: input.booking_system ?? null,
      has_online_booking: Boolean(input.has_online_booking),
      has_website_chat: Boolean(input.has_website_chat),
      has_instagram_dm_automation: Boolean(input.has_instagram_dm_automation),
      problems_found: problemsFound,
      ai_opportunity: input.ai_opportunity ?? null,
      lead_score: score,
      lead_temperature: temperature,
      research_notes: researchNotes || null,
      status: "RESEARCHED",
      dedupe_key: dedupeKey,
      source: input.source ?? "jarvis",
    };

    try {
      const created = await ctx.repos.leads.create(newLead);
      return { success: true, data: created };
    } catch (err) {
      if (err instanceof DuplicateLeadError) {
        // Race between our findByDedupeKey and create — someone else won it.
        const race = await ctx.repos.leads.findByDedupeKey(dedupeKey);
        if (race) return { success: true, data: race, meta: { duplicate: true } };
      }
      throw err;
    }
  },
};

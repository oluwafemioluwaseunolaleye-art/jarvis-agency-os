import { Router } from "express";
import { z } from "zod";
import type { LeadRepository } from "../../database/repositories.js";
import { computeDedupeKey } from "../../tools/leads/duplicate.js";
import { scoreLead } from "../../tools/leads/scoring.js";
import { DuplicateLeadError } from "../../database/errors.js";

const createLeadBodySchema = z.object({
  business_name: z.string().min(1),
  website: z.string().optional(),
  instagram: z.string().optional(),
  facebook: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().optional(),
  city: z.string().optional(),
  industry: z.string().optional(),
  booking_system: z.string().optional(),
  has_online_booking: z.boolean().optional(),
  has_website_chat: z.boolean().optional(),
  has_instagram_dm_automation: z.boolean().optional(),
  problems_found: z.array(z.string()).optional(),
  ai_opportunity: z.string().optional(),
  research_notes: z.string().optional(),
  source: z.string().optional(),
});

const searchQuerySchema = z.object({
  city: z.string().optional(),
  industry: z.string().optional(),
  temperature: z.enum(["HOT", "WARM", "COLD"]).optional(),
  status: z.enum(["NEW", "RESEARCHED", "QUALIFIED", "CONTACTED", "CONVERTED", "DISQUALIFIED"]).optional(),
  limit: z.coerce.number().int().positive().optional(),
});

// Deliberately the same scoring/dedupe logic as the create_lead tool (see
// tools/leads/createLead.ts) — this route exists so another system can
// write leads directly via REST without going through the orchestrator.
export function createLeadsRouter(leads: LeadRepository): Router {
  const router = Router();

  router.get("/", async (req, res, next) => {
    const parsed = searchQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid query parameters.", details: parsed.error.issues });
      return;
    }
    try {
      const results = await leads.search(parsed.data);
      res.status(200).json({ leads: results });
    } catch (err) {
      next(err);
    }
  });

  router.get("/:id", async (req, res, next) => {
    try {
      const lead = await leads.findById(req.params.id as string);
      if (!lead) {
        res.status(404).json({ error: `No lead found with id "${req.params.id}".` });
        return;
      }
      res.status(200).json({ lead });
    } catch (err) {
      next(err);
    }
  });

  router.post("/", async (req, res, next) => {
    const parsed = createLeadBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid request body.", details: parsed.error.issues });
      return;
    }
    const input = parsed.data;

    try {
      const dedupeKey = computeDedupeKey({ website: input.website, phone: input.phone, businessName: input.business_name, city: input.city });
      const problemsFound = input.problems_found ?? [];
      const { score, temperature } = scoreLead({
        hasWebsite: Boolean(input.website),
        hasInstagram: Boolean(input.instagram),
        hasPhone: Boolean(input.phone),
        hasEmail: Boolean(input.email),
        bookingSystem: input.has_online_booking ? "THIRD_PARTY_WIDGET" : input.phone ? "PHONE_ONLY" : "NONE",
        hasWebsiteChat: Boolean(input.has_website_chat),
        chatIsAiEnabled: false,
        hasInstagramDmAutomation: Boolean(input.has_instagram_dm_automation),
        industry: input.industry ?? null,
        problemsFound,
      });

      const existing = await leads.findByDedupeKey(dedupeKey);
      if (existing) {
        const merged = await leads.update(existing.id, { ...input, problems_found: problemsFound, lead_score: score, lead_temperature: temperature });
        res.status(200).json({ lead: merged, duplicate: true });
        return;
      }

      const created = await leads.create({
        business_name: input.business_name,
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
        research_notes: input.research_notes ?? null,
        status: "RESEARCHED",
        dedupe_key: dedupeKey,
        source: input.source ?? "api",
      });
      res.status(201).json({ lead: created });
    } catch (err) {
      if (err instanceof DuplicateLeadError) {
        const race = await leads.findByDedupeKey(err.dedupeKey);
        if (race) {
          res.status(200).json({ lead: race, duplicate: true });
          return;
        }
      }
      next(err);
    }
  });

  return router;
}

// Deterministic, server-side lead scoring. Claude never computes this value —
// research_website returns raw signals, and create_lead calls scoreLead()
// itself so the number the whole pipeline depends on can never be
// fabricated or drift between runs. See ARCHITECTURE.md.

export type BookingSystemType = "NONE" | "PHONE_ONLY" | "BASIC_FORM" | "THIRD_PARTY_WIDGET" | "MODERN";
// MODERN = Calendly, Acuity, Square Appointments, Booksy, Vagaro, etc.

export interface LeadSignals {
  hasWebsite: boolean;
  hasInstagram: boolean;
  hasPhone: boolean;
  hasEmail: boolean;
  bookingSystem: BookingSystemType;
  hasWebsiteChat: boolean;
  chatIsAiEnabled: boolean;
  hasInstagramDmAutomation: boolean;
  industry: string | null;
  problemsFound: string[];
}

const SERVICE_INDUSTRIES = [
  "barbershop",
  "hair salon",
  "nail salon",
  "spa",
  "med spa",
  "dental",
  "chiropractic",
  "massage therapy",
  "fitness studio",
  "yoga studio",
  "tattoo studio",
  "auto detailing",
  "pet grooming",
  "photography studio",
  "restaurant",
  "salon",
  "gym",
];

export const LEAD_SCORE_HOT_THRESHOLD = 70;
export const LEAD_SCORE_WARM_THRESHOLD = 40; // [40,70) = WARM, <40 = COLD

export interface LeadScoreResult {
  score: number;
  temperature: "HOT" | "WARM" | "COLD";
  breakdown: Record<string, number>;
}

export function scoreLead(signals: LeadSignals): LeadScoreResult {
  const breakdown: Record<string, number> = {};

  // Reachability (max 15): can we actually contact this business?
  breakdown.reachability =
    (signals.hasWebsite ? 5 : 0) + (signals.hasInstagram ? 5 : 0) + (signals.hasPhone || signals.hasEmail ? 5 : 0);

  // Booking opportunity (max 30): the core AI-booking pitch angle — the less
  // modern their current booking flow, the stronger the opportunity.
  breakdown.bookingOpportunity =
    signals.bookingSystem === "NONE"
      ? 30
      : signals.bookingSystem === "PHONE_ONLY"
        ? 20
        : signals.bookingSystem === "BASIC_FORM"
          ? 15
          : signals.bookingSystem === "THIRD_PARTY_WIDGET"
            ? 10
            : 0; // MODERN

  // Chat automation opportunity (max 20).
  breakdown.chatOpportunity = !signals.hasWebsiteChat ? 20 : signals.hasWebsiteChat && !signals.chatIsAiEnabled ? 10 : 0;

  // Instagram DM automation opportunity (max 15) — only scoreable if IG exists.
  breakdown.instagramOpportunity = signals.hasInstagram ? (signals.hasInstagramDmAutomation ? 0 : 15) : 0;

  // Industry fit (max 10): appointment-based service businesses are the ICP.
  const industryLc = (signals.industry ?? "").toLowerCase();
  breakdown.industryFit = SERVICE_INDUSTRIES.some((i) => industryLc.includes(i)) ? 10 : 0;

  // Concrete, evidence-backed problems found on the site (max 10, +2 each).
  breakdown.problemsBonus = Math.min(signals.problemsFound.length * 2, 10);

  const score = Math.max(
    0,
    Math.min(
      100,
      breakdown.reachability +
        breakdown.bookingOpportunity +
        breakdown.chatOpportunity +
        breakdown.instagramOpportunity +
        breakdown.industryFit +
        breakdown.problemsBonus,
    ),
  );

  const temperature = score >= LEAD_SCORE_HOT_THRESHOLD ? "HOT" : score >= LEAD_SCORE_WARM_THRESHOLD ? "WARM" : "COLD";

  return { score, temperature, breakdown };
}

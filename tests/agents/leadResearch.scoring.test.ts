import { describe, expect, it } from "vitest";
import { scoreLead, LEAD_SCORE_HOT_THRESHOLD, LEAD_SCORE_WARM_THRESHOLD, type LeadSignals } from "../../src/tools/leads/scoring.js";

const baseSignals: LeadSignals = {
  hasWebsite: false,
  hasInstagram: false,
  hasPhone: false,
  hasEmail: false,
  bookingSystem: "NONE",
  hasWebsiteChat: false,
  chatIsAiEnabled: false,
  hasInstagramDmAutomation: false,
  industry: null,
  problemsFound: [],
};

describe("scoreLead", () => {
  it("scores a business with entirely unknown signals as WARM (booking/chat opportunity assumes the worst by default)", () => {
    // reachability 0 + booking 30 (bookingSystem defaults to NONE) + chat 20 (hasWebsiteChat defaults false) = 50
    const result = scoreLead(baseSignals);
    expect(result.score).toBe(50);
    expect(result.temperature).toBe("WARM");
  });

  it("scores a fully-optimized modern business as low opportunity (COLD)", () => {
    const result = scoreLead({
      ...baseSignals,
      hasWebsite: true,
      hasInstagram: true,
      hasPhone: true,
      bookingSystem: "MODERN",
      hasWebsiteChat: true,
      chatIsAiEnabled: true,
      hasInstagramDmAutomation: true,
      industry: "barbershop",
    });
    // reachability 15 + booking 0 + chat 0 + instagram 0 + industryFit 10 + problems 0 = 25
    expect(result.score).toBe(25);
    expect(result.temperature).toBe("COLD");
  });

  it("scores a reachable business with no booking system and no chat as HOT", () => {
    const result = scoreLead({
      ...baseSignals,
      hasWebsite: true,
      hasInstagram: true,
      hasPhone: true,
      bookingSystem: "NONE",
      hasWebsiteChat: false,
      hasInstagramDmAutomation: false,
      industry: "barbershop",
      problemsFound: ["no ssl", "no viewport"],
    });
    // reachability 15 + booking 30 + chat 20 + instagram 15 + industryFit 10 + problems 4 = 94
    expect(result.score).toBe(94);
    expect(result.temperature).toBe("HOT");
    expect(result.score).toBeGreaterThanOrEqual(LEAD_SCORE_HOT_THRESHOLD);
  });

  it("never exceeds 100 even with the maximum possible problems bonus", () => {
    const result = scoreLead({
      ...baseSignals,
      hasWebsite: true,
      hasInstagram: true,
      hasPhone: true,
      bookingSystem: "NONE",
      hasWebsiteChat: false,
      industry: "barbershop",
      problemsFound: Array(20).fill("problem"),
    });
    expect(result.score).toBeLessThanOrEqual(100);
    expect(result.breakdown.problemsBonus).toBe(10);
  });

  it("is deterministic for identical input", () => {
    const a = scoreLead(baseSignals);
    const b = scoreLead(baseSignals);
    expect(a).toEqual(b);
  });

  it("classifies the WARM boundary (score exactly 40) correctly", () => {
    // reachability 15 (website+instagram+phone) + booking 15 (BASIC_FORM) + chat 0 (AI-enabled chat
    // already present) + instagram 0 (DM automation already present) + industryFit 10 = 40
    const result = scoreLead({
      ...baseSignals,
      hasWebsite: true,
      hasInstagram: true,
      hasPhone: true,
      bookingSystem: "BASIC_FORM",
      hasWebsiteChat: true,
      chatIsAiEnabled: true,
      hasInstagramDmAutomation: true,
      industry: "barbershop",
    });
    expect(result.score).toBe(40);
    expect(result.temperature).toBe("WARM");
  });
});

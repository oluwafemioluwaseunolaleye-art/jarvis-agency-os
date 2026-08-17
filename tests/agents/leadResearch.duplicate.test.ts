import { describe, expect, it } from "vitest";
import { computeDedupeKey, normalizeNameCity, normalizePhone, normalizeWebsite } from "../../src/tools/leads/duplicate.js";

describe("normalizeWebsite", () => {
  it("strips protocol, www, trailing slash, and path", () => {
    expect(normalizeWebsite("https://www.Example.com/booking/")).toBe("example.com");
    expect(normalizeWebsite("http://example.com")).toBe("example.com");
    expect(normalizeWebsite("example.com/some/path")).toBe("example.com");
  });
});

describe("normalizePhone", () => {
  it("keeps the last 10 digits regardless of formatting", () => {
    expect(normalizePhone("+1 (204) 555-0134")).toBe("2045550134");
    expect(normalizePhone("204.555.0134")).toBe("2045550134");
  });
});

describe("normalizeNameCity", () => {
  it("strips legal suffixes and punctuation, lowercases", () => {
    expect(normalizeNameCity("Joe's Barbershop LLC", "Winnipeg")).toBe(normalizeNameCity("joe's barbershop", "winnipeg"));
  });
});

describe("computeDedupeKey", () => {
  it("prefers website over phone and name+city", () => {
    const key = computeDedupeKey({ website: "https://example.com", phone: "2045550134", businessName: "Joe's", city: "Winnipeg" });
    expect(key).toBe("web:example.com");
  });

  it("falls back to phone when no website is given", () => {
    const key = computeDedupeKey({ phone: "204-555-0134", businessName: "Joe's", city: "Winnipeg" });
    expect(key).toBe("phone:2045550134");
  });

  it("falls back to normalized name+city when neither website nor phone is given", () => {
    const key = computeDedupeKey({ businessName: "Joe's Barbershop", city: "Winnipeg" });
    expect(key).toMatch(/^namecity:/);
  });

  it("treats equivalent websites as the same key regardless of formatting", () => {
    const a = computeDedupeKey({ website: "https://www.example.com/", businessName: "Joe's" });
    const b = computeDedupeKey({ website: "example.com", businessName: "Joe's Barbershop (different name)" });
    expect(a).toBe(b);
  });
});

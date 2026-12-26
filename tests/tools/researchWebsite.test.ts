import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parseWebsiteSignals } from "../../src/agents/lead-research/websiteSignalParser.js";

const fetchMock = vi.hoisted(() => vi.fn());
vi.mock("../../src/tools/search/publicFetch.js", () => ({ fetchPublicPage: fetchMock }));

import { researchWebsiteTool } from "../../src/tools/search/researchWebsite.js";

const fixturesDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "fixtures", "html");
const readFixture = (name: string) => readFileSync(path.join(fixturesDir, name), "utf-8");

describe("parseWebsiteSignals", () => {
  it("detects a Calendly widget as a MODERN booking system, plus phone/instagram/title", () => {
    const html = readFixture("calendly-embed.html");
    const signals = parseWebsiteSignals("https://joesbarbershop.example", html);

    expect(signals.bookingSystemType).toBe("MODERN");
    expect(signals.bookingSystem).toBe("Calendly");
    expect(signals.hasOnlineBooking).toBe(true);
    expect(signals.titleGuess).toBe("Joe's Barbershop - Book Online");
    expect(signals.phone).toContain("204");
    expect(signals.instagram).toContain("instagram.com/joesbarbershop");
    expect(signals.isSecure).toBe(true);
    expect(signals.problemsFound.some((p) => /stale/i.test(p))).toBe(true);
  });

  it("detects an Intercom chat widget and email contact", () => {
    const html = readFixture("intercom-chat.html");
    const signals = parseWebsiteSignals("https://sunsetyoga.example", html);

    expect(signals.hasWebsiteChat).toBe(true);
    expect(signals.email).toBe("hello@sunsetyoga.example");
    expect(signals.facebook).toContain("facebook.com/sunsetyoga");
    expect(signals.problemsFound.some((p) => /stale/i.test(p))).toBe(false);
  });

  it("flags a bare page with no booking/chat/social/viewport/title as having several problems", () => {
    const html = readFixture("no-widgets.html");
    const signals = parseWebsiteSignals("http://plainsite.example", html);

    expect(signals.bookingSystemType).toBe("NONE");
    expect(signals.hasWebsiteChat).toBe(false);
    expect(signals.isSecure).toBe(false);
    expect(signals.problemsFound).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/HTTP, not HTTPS/),
        expect.stringMatching(/viewport/),
        expect.stringMatching(/title/i),
        expect.stringMatching(/No booking method/),
        expect.stringMatching(/No social media links/),
      ]),
    );
  });
});

describe("researchWebsiteTool", () => {
  afterEach(() => {
    fetchMock.mockReset();
  });

  it("fetches a URL and returns parsed signals on success", async () => {
    const html = readFixture("calendly-embed.html");
    fetchMock.mockResolvedValue({ ok: true, status: 200, url: "https://joesbarbershop.example/", text: html });

    const result = await researchWebsiteTool.execute({ url: "joesbarbershop.example" }, {} as never);

    expect(result.success).toBe(true);
    expect(result.data?.bookingSystemType).toBe("MODERN");
    expect(fetchMock).toHaveBeenCalledWith("https://joesbarbershop.example", expect.any(Object));
  });

  it("reports failure honestly on a non-2xx HTTP response instead of fabricating success", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 404, url: "https://doesnotexist.example/", text: "" });

    const result = await researchWebsiteTool.execute({ url: "https://doesnotexist.example" }, {} as never);

    expect(result.success).toBe(false);
    expect(result.error).toMatch(/404/);
  });

  it("reports failure honestly on a network error", async () => {
    fetchMock.mockRejectedValue(new Error("getaddrinfo ENOTFOUND"));

    const result = await researchWebsiteTool.execute({ url: "https://unreachable.example" }, {} as never);

    expect(result.success).toBe(false);
    expect(result.error).toMatch(/ENOTFOUND/);
  });

  it("rejects an invalid URL without attempting to fetch it", async () => {

    const result = await researchWebsiteTool.execute({ url: "http://" }, {} as never);

    expect(result.success).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

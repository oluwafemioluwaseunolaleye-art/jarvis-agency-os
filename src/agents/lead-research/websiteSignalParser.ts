import * as cheerio from "cheerio";
import type { BookingSystemType } from "../../tools/leads/scoring.js";

export interface WebsiteResearchResult {
  finalUrl: string;
  isSecure: boolean;
  titleGuess: string | null;
  bookingSystem: string | null; // free-text label for the leads.booking_system column, e.g. "Calendly"
  bookingSystemType: BookingSystemType;
  hasOnlineBooking: boolean;
  hasWebsiteChat: boolean;
  chatIsAiEnabled: boolean;
  instagram: string | null;
  facebook: string | null;
  phone: string | null;
  email: string | null;
  problemsFound: string[];
}

const BOOKING_WIDGETS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /calendly\.com/i, label: "Calendly" },
  { pattern: /acuityscheduling\.com/i, label: "Acuity Scheduling" },
  { pattern: /squareup\.com\/appointments|square\.site/i, label: "Square Appointments" },
  { pattern: /booksy\.com/i, label: "Booksy" },
  { pattern: /vagaro\.com/i, label: "Vagaro" },
  { pattern: /setmore\.com/i, label: "Setmore" },
  { pattern: /schedulicity\.com/i, label: "Schedulicity" },
  { pattern: /fresha\.com/i, label: "Fresha" },
  { pattern: /mindbodyonline\.com/i, label: "Mindbody" },
];

const CHAT_WIDGETS: RegExp[] = [
  /widget\.intercom\.io|intercomcdn\.com/i,
  /js\.driftt\.com/i,
  /embed\.tawk\.to/i,
  /widget\.tidio\.co/i,
  /client\.crisp\.chat/i,
  /widget\.livechatinc\.com|cdn\.livechatinc\.com/i,
  /static\.zdassets\.com/i,
];

const PHONE_REGEX = /(\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/;
const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;

function classifyBooking(html: string, hasPhone: boolean): { label: string | null; type: BookingSystemType; hasOnlineBooking: boolean } {
  for (const widget of BOOKING_WIDGETS) {
    if (widget.pattern.test(html)) return { label: widget.label, type: "MODERN", hasOnlineBooking: true };
  }
  const mentionsBooking = /book\s*(an?\s*)?(appointment|now|online)|schedule\s*(an?\s*)?(appointment|visit)/i.test(html);
  if (mentionsBooking) return { label: "Contact/booking form", type: "BASIC_FORM", hasOnlineBooking: true };
  if (hasPhone) return { label: null, type: "PHONE_ONLY", hasOnlineBooking: false };
  return { label: null, type: "NONE", hasOnlineBooking: false };
}

export function parseWebsiteSignals(finalUrl: string, html: string): WebsiteResearchResult {
  const $ = cheerio.load(html);
  const isSecure = finalUrl.startsWith("https://");

  const rawTitle = $("title").first().text().trim();
  const titleGuess = rawTitle.length > 0 ? rawTitle : null;

  const bodyText = $("body").text();
  const phoneMatch = bodyText.match(PHONE_REGEX);
  const emailMatch = bodyText.match(EMAIL_REGEX) ?? html.match(EMAIL_REGEX);

  const instagramHref = $('a[href*="instagram.com"]').first().attr("href") ?? null;
  const facebookHref = $('a[href*="facebook.com"]').first().attr("href") ?? null;

  const booking = classifyBooking(html, Boolean(phoneMatch));
  const hasWebsiteChat = CHAT_WIDGETS.some((pattern) => pattern.test(html));

  const problemsFound: string[] = [];
  if (!isSecure) problemsFound.push("Site is served over plain HTTP, not HTTPS");
  if (!$('meta[name="viewport"]').length) problemsFound.push("No mobile viewport meta tag — likely not mobile-friendly");
  if (!titleGuess) problemsFound.push("Missing or empty <title> tag");
  if (booking.type === "NONE") problemsFound.push("No booking method (online or phone) detected on the page");
  if (!instagramHref && !facebookHref) problemsFound.push("No social media links found on the homepage");

  const copyrightMatch = bodyText.match(/(?:©|copyright)\s*(\d{4})/i);
  if (copyrightMatch && copyrightMatch[1]) {
    const year = Number(copyrightMatch[1]);
    const currentYear = new Date().getFullYear();
    if (currentYear - year >= 3) problemsFound.push(`Copyright year in footer is stale (${year})`);
  }

  return {
    finalUrl,
    isSecure,
    titleGuess,
    bookingSystem: booking.label,
    bookingSystemType: booking.type,
    hasOnlineBooking: booking.hasOnlineBooking,
    hasWebsiteChat,
    // Static HTML alone can't reliably confirm a chat widget is AI-powered
    // (vs. a plain human-staffed live chat) — deliberately left false rather
    // than guessed. A future integration (e.g. querying the widget's own
    // API) could upgrade this.
    chatIsAiEnabled: false,
    instagram: instagramHref,
    facebook: facebookHref,
    phone: phoneMatch ? phoneMatch[0] : null,
    email: emailMatch ? emailMatch[0] : null,
    problemsFound,
  };
}

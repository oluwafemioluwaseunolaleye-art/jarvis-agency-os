// Duplicate-lead detection. Priority: website domain (strongest signal) >
// phone (strong) > normalized name+city (weakest — used only when neither of
// the above is available; a known false-negative risk for name-only leads,
// documented here rather than silently accepted).

export function normalizeWebsite(url: string): string {
  return url
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/+$/, "")
    .split("/")[0]!;
}

export function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export function normalizeNameCity(name: string, city: string | null): string {
  const clean = (s: string) =>
    s
      .toLowerCase()
      .replace(/\b(llc|inc|ltd|co)\b\.?/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  return `${clean(name)}|${clean(city ?? "")}`;
}

export function computeDedupeKey(input: { website?: string | null; phone?: string | null; businessName: string; city?: string | null }): string {
  if (input.website) return `web:${normalizeWebsite(input.website)}`;
  if (input.phone) return `phone:${normalizePhone(input.phone)}`;
  return `namecity:${normalizeNameCity(input.businessName, input.city ?? null)}`;
}

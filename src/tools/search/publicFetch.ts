import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import type { Readable } from "node:stream";
import zlib from "node:zlib";

// Fetches public web pages only. The URL can come from a user or from the
// model, so it must never reach this machine, the local network or a cloud
// metadata service. Addresses are checked inside the connection's own DNS
// lookup, so a hostname can't pass the check and then resolve differently.

const MAX_REDIRECTS = 5;
const MAX_BODY_BYTES = 3 * 1024 * 1024;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

const nonPublicV4 = new net.BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10], // carrier-grade NAT
  ["127.0.0.0", 8],
  ["168.63.129.16", 32], // Azure platform endpoint
  ["169.254.0.0", 16], // link-local, including cloud metadata
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4],
] as const) {
  nonPublicV4.addSubnet(address, prefix, "ipv4");
}

// Public IPv6 is 2000::/3, minus ranges that are reserved or can wrap an IPv4 address.
const globalV6 = new net.BlockList();
globalV6.addSubnet("2000::", 3, "ipv6");
const nonPublicV6 = new net.BlockList();
nonPublicV6.addSubnet("2001::", 23, "ipv6");
nonPublicV6.addSubnet("2001:db8::", 32, "ipv6");
nonPublicV6.addSubnet("2002::", 16, "ipv6");
nonPublicV6.addSubnet("3fff::", 20, "ipv6");

export function isPublicAddress(address: string): boolean {
  const family = net.isIP(address);
  if (family === 4) return !nonPublicV4.check(address, "ipv4");
  if (family === 6) return globalV6.check(address, "ipv6") && !nonPublicV6.check(address, "ipv6");
  return false;
}

export class BlockedAddressError extends Error {
  constructor() {
    super("only public websites can be researched.");
    this.name = "BlockedAddressError";
  }
}

export interface PublicFetchResult {
  ok: boolean;
  status: number;
  /** The final URL, after redirects. */
  url: string;
  /** Body text of a 2xx response, cut off at 3 MB. */
  text: string;
}

export interface PublicFetchOptions {
  signal: AbortSignal;
  headers?: Record<string, string>;
}

type Resolve = (hostname: string, options: dns.LookupOptions) => Promise<dns.LookupAddress[]>;

const systemResolve: Resolve = (hostname, options) => dns.promises.lookup(hostname, { ...options, all: true });

/** The parameters exist so tests can use a local server; the app uses `fetchPublicPage`. */
export function createPublicFetch(resolve: Resolve = systemResolve, isAllowed = isPublicAddress) {
  const lookup: net.LookupFunction = (hostname, options, callback) => {
    resolve(hostname, options).then(
      (addresses) => {
        const first = addresses[0];
        if (!first || !addresses.every(({ address }) => isAllowed(address))) callback(new BlockedAddressError(), "");
        else if (options.all) callback(null, addresses);
        else callback(null, first.address, first.family);
      },
      (error: NodeJS.ErrnoException) => callback(error, ""),
    );
  };

  function open(url: URL, { signal, headers }: PublicFetchOptions): Promise<http.IncomingMessage> {
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new BlockedAddressError();
    // Node skips the DNS lookup when the host is already an IP address.
    const host = url.hostname.replace(/^\[|\]$/g, "");
    if (net.isIP(host) && !isAllowed(host)) throw new BlockedAddressError();

    return new Promise((resolveResponse, reject) => {
      const client = url.protocol === "https:" ? https : http;
      client
        .get(url, { agent: false, lookup, signal, headers: { ...headers, "Accept-Encoding": "gzip, deflate, br" } }, resolveResponse)
        .on("error", reject);
    });
  }

  return async function fetchPublicPage(startUrl: string, options: PublicFetchOptions): Promise<PublicFetchResult> {
    let url = new URL(startUrl);
    for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
      const response = await open(url, options);
      const status = response.statusCode ?? 0;
      const location = response.headers.location;

      if (REDIRECT_STATUSES.has(status) && location) {
        response.destroy();
        url = new URL(location, url);
        continue;
      }

      const ok = status >= 200 && status < 300;
      if (!ok) response.destroy();
      return { ok, status, url: url.href, text: ok ? await readText(response) : "" };
    }
    throw new Error("too many redirects.");
  };
}

export const fetchPublicPage = createPublicFetch();

async function readText(response: http.IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of decode(response)) {
    chunks.push(chunk as Buffer);
    size += (chunk as Buffer).length;
    if (size >= MAX_BODY_BYTES) break; // leaving the loop also closes the connection
  }
  response.destroy();
  return Buffer.concat(chunks).subarray(0, MAX_BODY_BYTES).toString("utf-8");
}

function decode(response: http.IncomingMessage): Readable {
  const encoding = response.headers["content-encoding"]?.trim().toLowerCase();
  const decoder =
    encoding === "gzip" || encoding === "x-gzip"
      ? zlib.createGunzip()
      : encoding === "br"
        ? zlib.createBrotliDecompress()
        : encoding === "deflate"
          ? zlib.createInflate()
          : null;
  if (!decoder) return response;
  response.on("error", (error) => decoder.destroy(error));
  return response.pipe(decoder);
}

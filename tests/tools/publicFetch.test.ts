import http from "node:http";
import type { AddressInfo } from "node:net";
import zlib from "node:zlib";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { BlockedAddressError, createPublicFetch, fetchPublicPage, isPublicAddress } from "../../src/tools/search/publicFetch.js";

describe("isPublicAddress", () => {
  it.each(["8.8.8.8", "1.1.1.1", "172.15.0.1", "172.32.0.1", "2606:4700:4700::1111", "2001:4860:4860::8888"])("allows %s", (ip) => {
    expect(isPublicAddress(ip)).toBe(true);
  });

  it.each([
    "127.0.0.1", "0.0.0.0", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1",
    "168.63.129.16", "224.0.0.1", "255.255.255.255", "::", "::1", "fe80::1", "fd00:ec2::254", "ff02::1", "::ffff:127.0.0.1",
    "::ffff:8.8.8.8", "64:ff9b::7f00:1", "2002:7f00:1::", "2001:db8::1", "not-an-ip",
  ])("blocks %s", (ip) => {
    expect(isPublicAddress(ip)).toBe(false);
  });
});

describe("fetching", () => {
  let server: http.Server;
  let port: number;
  let hits: string[] = [];

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      hits.push(req.url ?? "");
      const redirect = new URL(req.url ?? "/", "http://x").searchParams.get("to");
      if (redirect) res.writeHead(302, { Location: redirect }).end();
      else if (req.url === "/gzip") res.writeHead(200, { "Content-Encoding": "gzip" }).end(zlib.gzipSync("<p>zipped</p>"));
      else if (req.url === "/bomb") res.writeHead(200, { "Content-Encoding": "gzip" }).end(zlib.gzipSync(Buffer.alloc(20 * 1024 * 1024, "a")));
      else if (req.url === "/loop") res.writeHead(302, { Location: "/loop" }).end();
      else if (req.url === "/missing") res.writeHead(404).end("nope");
      else if (req.url === "/hang") res.writeHead(200).write("partial");
      else res.end("<p>hello</p>");
    });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    port = (server.address() as AddressInfo).port;
  });
  afterAll(() => {
    server.closeAllConnections();
    server.close();
  });
  beforeEach(() => {
    hits = [];
  });

  const signal = () => AbortSignal.timeout(5000);

  // Stands in for the internet: "public.test" is the local server, and only 127.0.0.1 counts as public.
  const dnsTable: Record<string, string[]> = {
    "public.test": ["127.0.0.1"],
    "internal.test": ["10.0.0.5"],
    "mixed.test": ["127.0.0.1", "169.254.169.254"],
  };
  const fakeInternet = createPublicFetch(
    async (hostname) => (dnsTable[hostname] ?? []).map((address) => ({ address, family: 4 })),
    (address) => address === "127.0.0.1",
  );
  const at = (path: string, host = "public.test") => `http://${host}:${port}${path}`;

  it("really refuses this machine, however the address is written", async () => {
    for (const host of ["127.0.0.1", "localhost", "2130706433", "0x7f.1", "[::1]", "[::ffff:127.0.0.1]", "0.0.0.0"]) {
      await expect(fetchPublicPage(at("/", host), { signal: signal() }), host).rejects.toBeInstanceOf(BlockedAddressError);
    }
    expect(hits).toEqual([]);
  });

  it("fetches a page and follows a relative redirect", async () => {
    const result = await fakeInternet(at("/start?to=/final"), { signal: signal() });
    expect(result).toEqual({ ok: true, status: 200, url: at("/final"), text: "<p>hello</p>" });
  });

  it.each(["http://169.254.169.254/latest/meta-data/", "http://internal.test/", "http://mixed.test/", "file:///etc/passwd"])(
    "refuses a redirect to %s",
    async (target) => {
      await expect(fakeInternet(at(`/start?to=${encodeURIComponent(target)}`), { signal: signal() })).rejects.toBeInstanceOf(BlockedAddressError);
      expect(hits).toHaveLength(1);
    },
  );

  it("checks the address actually used, so changing DNS answers don't help", async () => {
    let calls = 0;
    const rebinding = createPublicFetch(
      async () => [{ address: ++calls === 1 ? "127.0.0.1" : "10.0.0.5", family: 4 }],
      (address) => address === "127.0.0.1",
    );
    await expect(rebinding(at("/start?to=/again"), { signal: signal() })).rejects.toBeInstanceOf(BlockedAddressError);
    expect(calls).toBe(2);
    expect(hits).toHaveLength(1);
  });

  it("reads compressed pages, caps huge ones, and reports errors and loops", async () => {
    expect((await fakeInternet(at("/gzip"), { signal: signal() })).text).toBe("<p>zipped</p>");
    expect((await fakeInternet(at("/bomb"), { signal: signal() })).text).toHaveLength(3 * 1024 * 1024);
    expect(await fakeInternet(at("/missing"), { signal: signal() })).toMatchObject({ ok: false, status: 404 });
    await expect(fakeInternet(at("/loop"), { signal: signal() })).rejects.toThrow(/too many redirects/);
  });

  it("stops when the time limit passes mid-page", async () => {
    await expect(fakeInternet(at("/hang"), { signal: AbortSignal.timeout(200) })).rejects.toBeTruthy();
  });
});

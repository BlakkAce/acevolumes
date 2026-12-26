import { lookup } from "dns/promises";
import { BlockList, isIP } from "net";

export const AGENT = "LeadFinder/1.0 (website check)";
const MAX_BYTES = 1_500_000;

// Addresses come from public listings anyone can edit, so never follow one into a private network.
const inside = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.168.0.0", 16], ["224.0.0.0", 3]] as const) inside.addSubnet(net, bits);
for (const [net, bits] of [["::", 127], ["fc00::", 7], ["fe80::", 10]] as const) inside.addSubnet(net, bits, "ipv6");

async function assertPublic(u: URL) {
  if (!/^https?:$/.test(u.protocol) || u.port || u.username) throw new Error("Address not allowed");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  const found = isIP(host) ? [{ address: host, family: isIP(host) }] : await lookup(host, { all: true });
  if (found.some((a) => inside.check(a.address, a.family === 6 ? "ipv6" : "ipv4"))) throw new Error("Address not allowed");
}

export type Page = { ok: true; status: number; html: string; url: string } | { ok: false; code: string };

export async function fetchPage(raw: string): Promise<Page> {
  try {
    let url = new URL(raw);
    for (let hop = 0; hop < 6; hop++) {
      await assertPublic(url);
      const res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(12_000), headers: { "User-Agent": AGENT, Accept: "text/html" } });
      const to = res.status >= 300 && res.status < 400 && res.headers.get("location");
      if (to) {
        await res.body?.cancel();
        url = new URL(to, url);
        continue;
      }
      const chunks: Uint8Array[] = [];
      let size = 0;
      for await (const c of (res.body ?? []) as unknown as AsyncIterable<Uint8Array>) {
        chunks.push(c);
        if ((size += c.length) > MAX_BYTES) break;
      }
      return { ok: true, status: res.status, html: Buffer.concat(chunks).toString("utf8"), url: url.href };
    }
    return { ok: false, code: "REDIRECTS" };
  } catch (e) {
    const err = e as { code?: string; cause?: { code?: string }; name?: string };
    return { ok: false, code: err.cause?.code ?? err.code ?? err.name ?? "ERROR" };
  }
}

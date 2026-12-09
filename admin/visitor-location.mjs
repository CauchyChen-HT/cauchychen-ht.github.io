import { BlockList, isIP } from "node:net";
import { createRequire } from "node:module";
import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";

const excluded = new BlockList();
for (const [address, bits] of [
  ["0.0.0.0",8], ["10.0.0.0",8], ["100.64.0.0",10], ["127.0.0.0",8],
  ["169.254.0.0",16], ["172.16.0.0",12], ["192.0.0.0",24], ["192.0.2.0",24],
  ["192.168.0.0",16], ["198.18.0.0",15], ["198.51.100.0",24],
  ["203.0.113.0",24], ["224.0.0.0",3]
]) excluded.addSubnet(address,bits,"ipv4");
excluded.addSubnet("2001:db8::",32,"ipv6");
const unicast6 = new BlockList();
unicast6.addSubnet("2000::",3,"ipv6");

export function visitorAddress(request, behindTunnel) {
  const peer = request.socket.remoteAddress;
  let value = peer;
  if (behindTunnel) {
    if (!["127.0.0.1","::1","::ffff:127.0.0.1"].includes(peer)) return null;
    const forwarded = request.headers["x-forwarded-for"];
    if (typeof forwarded !== "string") return null;
    // The tunnel supplies its peer at the right edge of the forwarding chain.
    value = forwarded.split(",").at(-1).trim();
  }
  if (typeof value !== "string") return null;
  value = value.replace(/^\[([^\]]+)\](?::\d+)?$/, "$1")
    .replace(/^(\d+\.\d+\.\d+\.\d+):\d+$/, "$1")
    .replace(/^::ffff:(?=\d+\.)/i, "");
  const family = isIP(value);
  if (family === 4 && !excluded.check(value, "ipv4")) return value;
  if (family === 6 && unicast6.check(value,"ipv6") && !excluded.check(value,"ipv6")) return value.toLowerCase();
  return null;
}

export function locationDatabase(directory) {
  const path = join(directory,"city.mmdb");
  const localRequire = createRequire(join(directory,"package.json"));
  let reader, version, pending;
  async function refresh() {
    try {
      const stamp = (await stat(path)).mtimeMs;
      if (version === stamp) return;
      const { Reader } = localRequire("mmdb-lib");
      const next = new Reader(await readFile(path));
      reader = next;
      version = stamp;
    } catch { /* A failed refresh leaves any previously opened database available. */ }
  }
  return async () => {
    pending ??= refresh().finally(() => { pending = null; });
    await pending;
    return {
      ready: Boolean(reader),
      lookup(ip) {
        const place = ip && reader ? reader.get(ip) : null;
        const sub = place?.subdivisions?.[0];
        return {country: place?.country?.iso_code || null,
          region: sub?.names?.["zh-CN"] || sub?.names?.en || sub?.iso_code || null};
      }
    };
  };
}

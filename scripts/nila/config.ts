import { homedir } from "node:os";
import { join } from "node:path";
export const dir = join(homedir(), ".local/lib/nila");
export const host = process.env.NILA_HOST ?? "";
if (!/^[a-z0-9-]+\.[a-z0-9-]+\.ts\.net$/.test(host))
  throw Error("Set NILA_HOST to this machine's MagicDNS hostname");
if (!/^\/[A-Za-z0-9_./-]+$/.test(dir)) throw Error("Unsupported proxy path");
export const origin = "https://" + host;

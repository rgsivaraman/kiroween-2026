import { getConnInfo } from "@hono/node-server/conninfo";
import type { Context } from "hono";

/**
 * With trustProxy, uses the last X-Forwarded-For entry: the address the proxy saw.
 * Earlier entries are supplied by the client and can be forged.
 * Use trustProxy only when exactly one proxy sits in front of the server.
 */
export function createClientIpResolver({ trustProxy }: { trustProxy: boolean }): (c: Context) => string {
  return (c) => {
    if (trustProxy) {
      const forwarded = c.req.header("x-forwarded-for");
      const last = forwarded?.split(",").map((s) => s.trim()).filter(Boolean).pop();
      if (last) return last;
    }
    try {
      return getConnInfo(c).remote.address ?? "unknown";
    } catch {
      return "unknown";
    }
  };
}

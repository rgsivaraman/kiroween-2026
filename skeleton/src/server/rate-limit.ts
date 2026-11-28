export interface RateLimitOptions {
  /** Extractions allowed per client IP per clock hour. */
  perHour: number;
  /** Extractions allowed across all clients per UTC day. */
  dailyCap: number;
  now?: () => number;
}

export type RateLimitDecision =
  | { allowed: true }
  | { allowed: false; reason: "ip" | "daily"; retryAfterSeconds: number };

export interface RateLimiter {
  /** Counts one extraction if allowed. Rejected attempts are not counted. */
  tryConsume(clientIp: string): RateLimitDecision;
}

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const MAX_TRACKED_IPS = 10_000;

/**
 * In-memory fixed-window limiter. Good enough for a single-instance deploy;
 * move the counters to Redis if the server ever runs on more than one instance.
 */
export function createRateLimiter({ perHour, dailyCap, now = Date.now }: RateLimitOptions): RateLimiter {
  const perIp = new Map<string, { window: number; count: number }>();
  let day = { window: -1, count: 0 };

  return {
    tryConsume(clientIp) {
      const t = now();
      const hourWindow = Math.floor(t / HOUR);
      const dayWindow = Math.floor(t / DAY);

      if (day.window !== dayWindow) day = { window: dayWindow, count: 0 };
      if (day.count >= dailyCap) {
        return { allowed: false, reason: "daily", retryAfterSeconds: Math.ceil(((dayWindow + 1) * DAY - t) / 1000) };
      }

      let entry = perIp.get(clientIp);
      if (!entry || entry.window !== hourWindow) {
        if (perIp.size >= MAX_TRACKED_IPS) {
          for (const [ip, e] of perIp) if (e.window !== hourWindow) perIp.delete(ip);
        }
        entry = { window: hourWindow, count: 0 };
        perIp.set(clientIp, entry);
      }
      if (entry.count >= perHour) {
        return { allowed: false, reason: "ip", retryAfterSeconds: Math.ceil(((hourWindow + 1) * HOUR - t) / 1000) };
      }

      entry.count += 1;
      day.count += 1;
      return { allowed: true };
    },
  };
}

import { describe, expect, it } from "vitest";
import { createRateLimiter } from "./rate-limit.ts";

const HOUR = 3_600_000;

describe("createRateLimiter", () => {
  it("allows perHour requests per IP, then refuses until the next hour", () => {
    let t = 10 * HOUR + 1000;
    const limiter = createRateLimiter({ perHour: 2, dailyCap: 100, now: () => t });
    expect(limiter.tryConsume("a").allowed).toBe(true);
    expect(limiter.tryConsume("a").allowed).toBe(true);
    expect(limiter.tryConsume("a")).toEqual({ allowed: false, reason: "ip", retryAfterSeconds: 3599 });
    expect(limiter.tryConsume("b").allowed).toBe(true);
    t = 11 * HOUR;
    expect(limiter.tryConsume("a").allowed).toBe(true);
  });

  it("enforces the daily cap across IPs and resets at UTC midnight", () => {
    let t = 0;
    const limiter = createRateLimiter({ perHour: 100, dailyCap: 2, now: () => t });
    limiter.tryConsume("a");
    limiter.tryConsume("b");
    expect(limiter.tryConsume("c")).toMatchObject({ allowed: false, reason: "daily" });
    t = 24 * HOUR;
    expect(limiter.tryConsume("c").allowed).toBe(true);
  });

  it("doesn't count refused requests", () => {
    const limiter = createRateLimiter({ perHour: 1, dailyCap: 2, now: () => 0 });
    limiter.tryConsume("a");
    limiter.tryConsume("a");
    limiter.tryConsume("a");
    expect(limiter.tryConsume("b").allowed).toBe(true);
  });
});

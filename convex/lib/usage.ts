import { HOUR, RateLimiter } from "@convex-dev/rate-limiter";
import { components } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

const DAY = 24 * HOUR;
const MB = 1024 * 1024;
const limiter = new RateLimiter(components.rateLimiter, {
  /** Per visitor. */
  visitorReviews: { kind: "fixed window", rate: 30, period: HOUR },
  visitorUploads: { kind: "fixed window", rate: 40, period: DAY },
  /** Per private check. */
  uploads: { kind: "fixed window", rate: 10, period: HOUR },
  checks: { kind: "fixed window", rate: 60, period: HOUR },
  transcriptions: { kind: "fixed window", rate: 5, period: DAY },
  /** Everyone together. The daily totals below can be changed without new code. */
  reviews: { kind: "fixed window", rate: 300, period: HOUR },
});

/** 31-day windows from 1 December 2026, so the first two match the calendar months. */
const MONTH = { period: 31 * DAY, start: Date.UTC(2026, 11, 1) };
/** A daily total from the server's settings. Zero, or anything that isn't a whole number, turns the work off. */
function daily(name: string, fallback: number) {
  const rate = Number(process.env[name] ?? fallback);
  return Number.isInteger(rate) && rate > 0 ? { kind: "fixed window" as const, rate, period: DAY } : null;
}

/**
 * A stand-in for the visitor's network address. It is mixed with a random value that is thrown away
 * after a day, so it can't be turned back into the address or followed from one day to the next.
 */
async function visitor(ctx: MutationCtx): Promise<string> {
  const { ip } = await ctx.meta.getRequestMetadata();
  // One home or phone holds a whole block of IPv6 addresses, so only the first half counts.
  const network = ip?.includes(":") ? ip.split(":").slice(0, 4).join(":") : ip ?? "unknown";
  let row = await ctx.db.query("dailySalt").first();
  if (!row || row.until <= Date.now()) {
    if (row) await ctx.db.delete("dailySalt", row._id);
    const id = await ctx.db.insert("dailySalt", { salt: crypto.randomUUID(), until: Date.now() + DAY });
    row = (await ctx.db.get("dailySalt", id))!;
  }
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(row.salt + network));
  return Array.from(new Uint8Array(digest).slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function mayCreateReview(ctx: MutationCtx): Promise<boolean> {
  return (await limiter.limit(ctx, "visitorReviews", { key: await visitor(ctx) })).ok && (await limiter.limit(ctx, "reviews")).ok;
}
export async function mayUpload(ctx: MutationCtx, key: Id<"reviews">): Promise<boolean> {
  return (await limiter.limit(ctx, "visitorUploads", { key: await visitor(ctx) })).ok && (await limiter.limit(ctx, "uploads", { key })).ok;
}
export const mayCheck = async (ctx: MutationCtx, key: Id<"reviews">) => (await limiter.limit(ctx, "checks", { key })).ok;

/** Paid work: bounded per visitor, per check, and per day for everyone together. */
export async function mayTranscribe(ctx: MutationCtx, key: Id<"reviews">, bytes: number): Promise<boolean> {
  const jobs = daily("SCORPIO_DAILY_TRANSCRIPTIONS", 40);
  const megabytes = daily("SCORPIO_DAILY_MEGABYTES", 400);
  const each = daily("SCORPIO_VISITOR_TRANSCRIPTIONS", 8);
  const month = daily("SCORPIO_MONTHLY_MEGABYTES", 300);
  if (!jobs || !megabytes || !each || !month) return false;
  if (!(await limiter.limit(ctx, "visitorTranscriptions", { key: await visitor(ctx), config: each })).ok) return false;
  if (!(await limiter.limit(ctx, "transcriptions", { key })).ok) return false;
  const size = Math.max(1, Math.ceil(bytes / MB));
  if (size > megabytes.rate || size > month.rate) return false;
  if (!(await limiter.limit(ctx, "allMegabytes", { count: size, config: megabytes })).ok) return false;
  // Each video leaves Convex at least twice: once for AssemblyAI, once to play. The free plan allows 1 GB a month.
  if (!(await limiter.limit(ctx, "monthMegabytes", { count: size, config: { ...month, ...MONTH } })).ok) return false;
  return (await limiter.limit(ctx, "allTranscriptions", { config: jobs })).ok;
}

export async function forgetUsage(ctx: MutationCtx, key: Id<"reviews">) {
  for (const name of ["uploads", "checks", "transcriptions"] as const) await limiter.reset(ctx, name, { key });
}

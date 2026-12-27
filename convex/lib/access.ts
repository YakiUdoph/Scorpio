import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

/** The browser makes a 256-bit secret; the server only ever stores its hash. */
export const SECRET = /^[A-Za-z0-9_-]{43}$/;

export async function hashSecret(secret: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** The only way into a review. Every public function goes through here. */
export async function openReview(ctx: QueryCtx | MutationCtx, secret: string): Promise<Doc<"reviews"> | null> {
  if (!SECRET.test(secret)) return null;
  const secretHash = await hashSecret(secret);
  return await ctx.db.query("reviews").withIndex("by_secretHash", (q) => q.eq("secretHash", secretHash)).unique();
}

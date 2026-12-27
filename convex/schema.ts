import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const cue = v.object({ id: v.number(), start: v.number(), end: v.number(), text: v.string() });
export const word = v.object({ t: v.string(), s: v.number(), e: v.number(), c: v.number() });
export const comparison = v.object({
  verdict: v.union(v.literal("mismatch"), v.literal("listen"), v.literal("clear")),
  findings: v.array(
    v.object({
      cause: v.union(
        v.literal("added"), v.literal("removed"), v.literal("replaced"),
        v.literal("timing"), v.literal("different"), v.literal("listen"),
      ),
      start: v.number(),
      end: v.number(),
      resumes: v.optional(v.number()),
      offset: v.optional(v.number()),
      offsetEnd: v.optional(v.number()),
      cueIds: v.array(v.number()),
      caption: v.string(),
      heard: v.string(),
    }),
  ),
  coverage: v.object({
    captions: v.number(), matched: v.number(), unsure: v.number(), wordsHeard: v.number(),
  }),
});

export default defineSchema({
  /** One private check. Whoever holds the secret in its link can use it; only a hash is stored. */
  reviews: defineTable({
    secretHash: v.string(),
    activeRevisionId: v.optional(v.id("revisions")),
    revisionCount: v.number(),
    expiresAt: v.number(),
  }).index("by_secretHash", ["secretHash"]),

  /** One uploaded video and its single transcription job. */
  media: defineTable({
    reviewId: v.id("reviews"),
    /** Missing only for the sample when its saved words are used: the page has that video already. */
    storageId: v.optional(v.id("_storage")),
    sha256: v.string(),
    fileName: v.string(),
    durationMs: v.optional(v.number()),
    state: v.union(
      v.literal("queued"), v.literal("submitting"), v.literal("processing"),
      v.literal("completed"), v.literal("failed"),
      /** A submission got no clear answer, so it may have been billed. */
      v.literal("unknown"),
    ),
    error: v.optional(v.object({ message: v.string(), canRetry: v.boolean() })),
    attempt: v.number(),
    /** How many times a possibly billable request was sent. */
    submissions: v.number(),
    /** True from just before a billable request until the service gives a clear answer. */
    awaitingAnswer: v.optional(v.boolean()),
    providerJobId: v.optional(v.string()),
    pollUntil: v.optional(v.number()),
    model: v.optional(v.string()),
  })
    .index("by_review", ["reviewId"])
    .index("by_storage", ["storageId"]),

  transcripts: defineTable({ mediaId: v.id("media"), words: v.array(word) }).index("by_media", ["mediaId"]),

  /** One pairing of subtitles with a video. A result is only ever written to its own revision. */
  revisions: defineTable({
    reviewId: v.id("reviews"),
    mediaId: v.id("media"),
    requestId: v.string(),
    number: v.number(),
    fileName: v.string(),
    cues: v.array(cue),
    state: v.union(v.literal("waiting"), v.literal("checking"), v.literal("done"), v.literal("failed")),
    result: v.optional(comparison),
    finishedAt: v.optional(v.number()),
  })
    .index("by_review", ["reviewId"])
    .index("by_review_request", ["reviewId", "requestId"]),

  /** The words of our own sample video, kept so the sample still works when the daily limit is reached. */
  samples: defineTable({
    /** Which film the words belong to. Missing on words saved before the film was replaced. */
    sha256: v.optional(v.string()),
    words: v.array(word), durationMs: v.number(), model: v.string(),
  }).index("by_sha256", ["sha256"]),

  /** Mixed into visitor addresses before they are counted. Replaced every day. */
  dailySalt: defineTable({ salt: v.string(), until: v.number() }),

  /** Provider copies still waiting to be deleted. */
  erasures: defineTable({ providerJobId: v.string(), attempts: v.number() }),
});

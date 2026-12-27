import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, internalMutation, internalQuery, type MutationCtx } from "./_generated/server";
import { openReview } from "./lib/access";
import { compare } from "./lib/compare";
import { forgetUsage } from "./lib/usage";
import { SAMPLE_SHA256, savedSample } from "./lib/sample";
import { comparison, word } from "./schema";

const POLL_FOR_MS = 15 * 60 * 1000;
const SUBMIT_FOR_MS = 6 * 60 * 1000;
const CHECK_FOR_MS = 90 * 1000;
const SLOW = "The speech service is taking too long. Your video is still queued there, so trying again costs nothing extra.";
const UNSURE = "The connection dropped while sending your video to the speech service. Try again and Scorpio will look for the first request before sending another.";

// ---- Transcription. Each step moves one media record forward, or does nothing if it already moved.

export const claim = internalMutation({
  args: { mediaId: v.id("media") },
  handler: async (ctx, { mediaId }) => {
    const media = await ctx.db.get("media", mediaId);
    if (!media?.storageId || media.state !== "queued") return null;
    const attempt = media.attempt + 1;
    await ctx.db.patch("media", mediaId, { state: "submitting", attempt });
    await ctx.scheduler.runAfter(SUBMIT_FOR_MS, internal.jobs.submitStalled, { mediaId, attempt });
    return { storageId: media.storageId, attempt, sentBefore: media.awaitingAnswer ?? false };
  },
});

/** Recorded before the billable request, so an interrupted one can be traced. */
export const beforeSubmit = internalMutation({
  args: { mediaId: v.id("media"), durationMs: v.number() },
  handler: async (ctx, { mediaId, durationMs }) => {
    const media = await ctx.db.get("media", mediaId);
    if (!media || media.state !== "submitting") return false;
    await ctx.db.patch("media", mediaId, {
      awaitingAnswer: true, durationMs, submissions: media.submissions + 1,
    });
    return true;
  },
});

export const submitted = internalMutation({
  args: { mediaId: v.id("media"), providerJobId: v.string(), durationMs: v.number() },
  handler: async (ctx, { mediaId, providerJobId, durationMs }) => {
    const media = await ctx.db.get("media", mediaId);
    if (!media) return await eraseLater(ctx, providerJobId); // Deleted while sending.
    if (media.providerJobId) return;
    await ctx.db.patch("media", mediaId, { providerJobId, durationMs, awaitingAnswer: false });
    await poll(ctx, mediaId);
  },
});

async function poll(ctx: MutationCtx, mediaId: Id<"media">) {
  const pollUntil = Date.now() + POLL_FOR_MS;
  await ctx.db.patch("media", mediaId, { state: "processing", error: undefined, pollUntil });
  await ctx.scheduler.runAfter(1500, internal.assemblyai.poll, { mediaId, tries: 0 });
  await ctx.scheduler.runAfter(POLL_FOR_MS + 60_000, internal.jobs.pollStalled, { mediaId, pollUntil });
}

export const resume = internalMutation({
  args: { mediaId: v.id("media") },
  handler: async (ctx, { mediaId }) => {
    const media = await ctx.db.get("media", mediaId);
    if (media?.providerJobId && media.state === "failed") await poll(ctx, mediaId);
  },
});

export const pollTarget = internalQuery({
  args: { mediaId: v.id("media") },
  handler: async (ctx, { mediaId }) => {
    const media = await ctx.db.get("media", mediaId);
    return media?.state === "processing" && media.providerJobId ? { providerJobId: media.providerJobId } : null;
  },
});

export const pollAgain = internalMutation({
  args: { mediaId: v.id("media"), tries: v.number(), delayMs: v.number() },
  handler: async (ctx, { mediaId, tries, delayMs }) => {
    const media = await ctx.db.get("media", mediaId);
    if (media?.state !== "processing") return;
    if (Date.now() + delayMs > (media.pollUntil ?? 0)) {
      await ctx.db.patch("media", mediaId, { state: "failed", error: { message: SLOW, canRetry: true } });
      return;
    }
    await ctx.scheduler.runAfter(delayMs, internal.assemblyai.poll, { mediaId, tries });
  },
});

export const transcribed = internalMutation({
  args: { mediaId: v.id("media"), providerJobId: v.string(), words: v.array(word), model: v.string() },
  handler: async (ctx, { mediaId, providerJobId, words, model }) => {
    const media = await ctx.db.get("media", mediaId);
    if (!media) return await eraseLater(ctx, providerJobId);
    if (media.state === "completed" || media.providerJobId !== providerJobId) return;
    await ctx.db.insert("transcripts", { mediaId, words });
    await ctx.db.patch("media", mediaId, { state: "completed", error: undefined, model });
    await eraseLater(ctx, providerJobId); // Scorpio has its own copy now.
    if (SAMPLE_SHA256.includes(media.sha256) && words.length && !(await savedSample(ctx.db))) {
      for (const old of await ctx.db.query("samples").take(10)) await ctx.db.delete("samples", old._id); // Words of an earlier film.
      await ctx.db.insert("samples", { sha256: SAMPLE_SHA256[0], words, durationMs: media.durationMs ?? 0, model });
    }

    const review = await ctx.db.get("reviews", media.reviewId);
    const active = review?.activeRevisionId && (await ctx.db.get("revisions", review.activeRevisionId));
    if (active && active.mediaId === mediaId && active.state === "waiting") {
      await ctx.db.patch("revisions", active._id, { state: "checking" });
      await ctx.scheduler.runAfter(0, internal.jobs.startCheck, { revisionId: active._id });
    }
  },
});

export const failed = internalMutation({
  args: {
    mediaId: v.id("media"), attempt: v.optional(v.number()),
    message: v.string(), canRetry: v.boolean(), forgetJob: v.optional(v.boolean()),
    /** The service clearly turned the billable request away. */
    answered: v.optional(v.boolean()),
  },
  handler: async (ctx, { mediaId, attempt, message, canRetry, forgetJob, answered }) => {
    const media = await ctx.db.get("media", mediaId);
    if (!media || media.state === "completed") return;
    if (attempt !== undefined && media.attempt !== attempt) return;
    await ctx.db.patch("media", mediaId, {
      state: "failed", error: { message, canRetry },
      ...(answered || forgetJob ? { awaitingAnswer: false } : {}),
      ...(forgetJob ? { providerJobId: undefined } : {}),
    });
  },
});

export const uncertain = internalMutation({
  args: { mediaId: v.id("media") },
  handler: async (ctx, { mediaId }) => {
    const media = await ctx.db.get("media", mediaId);
    if (media?.state !== "submitting") return;
    await ctx.db.patch("media", mediaId, { state: "unknown", error: { message: UNSURE, canRetry: true } });
  },
});

export const submitStalled = internalMutation({
  args: { mediaId: v.id("media"), attempt: v.number() },
  handler: async (ctx, { mediaId, attempt }) => {
    const media = await ctx.db.get("media", mediaId);
    if (media?.state !== "submitting" || media.attempt !== attempt) return;
    await ctx.db.patch("media", mediaId, {
      state: media.awaitingAnswer ? "unknown" : "failed",
      error: { message: media.awaitingAnswer ? UNSURE : "Sending the video took too long.", canRetry: true },
    });
  },
});

export const pollStalled = internalMutation({
  args: { mediaId: v.id("media"), pollUntil: v.number() },
  handler: async (ctx, { mediaId, pollUntil }) => {
    const media = await ctx.db.get("media", mediaId);
    if (media?.state !== "processing" || media.pollUntil !== pollUntil) return;
    await ctx.db.patch("media", mediaId, { state: "failed", error: { message: SLOW, canRetry: true } });
  },
});

// ---- Comparison. A result is written to the revision it was computed for and nowhere else.

export const startCheck = internalMutation({
  args: { revisionId: v.id("revisions") },
  handler: async (ctx, { revisionId }) => {
    await ctx.scheduler.runAfter(0, internal.jobs.runCheck, { revisionId });
    await ctx.scheduler.runAfter(CHECK_FOR_MS, internal.jobs.checkStalled, { revisionId });
  },
});

export const checkInput = internalQuery({
  args: { revisionId: v.id("revisions") },
  handler: async (ctx, { revisionId }) => {
    const revision = await ctx.db.get("revisions", revisionId);
    const media = revision && (await ctx.db.get("media", revision.mediaId));
    const transcript = media && (await ctx.db
      .query("transcripts").withIndex("by_media", (q) => q.eq("mediaId", media._id)).unique());
    if (!revision || !media || !transcript) return null;
    return { cues: revision.cues, words: transcript.words, durationMs: media.durationMs ?? 0 };
  },
});

export const runCheck = internalAction({
  args: { revisionId: v.id("revisions") },
  handler: async (ctx, { revisionId }) => {
    const input = await ctx.runQuery(internal.jobs.checkInput, { revisionId });
    if (!input) return;
    const result = compare(input.cues, input.words, input.durationMs);
    await ctx.runMutation(internal.jobs.finishCheck, { revisionId, result });
  },
});

export const finishCheck = internalMutation({
  args: { revisionId: v.id("revisions"), result: comparison },
  handler: async (ctx, { revisionId, result }) => {
    if (!(await ctx.db.get("revisions", revisionId))) return;
    // Deliberately never touches the review: only a new check can change which revision is active.
    await ctx.db.patch("revisions", revisionId, { state: "done", result, finishedAt: Date.now() });
  },
});

export const checkStalled = internalMutation({
  args: { revisionId: v.id("revisions") },
  handler: async (ctx, { revisionId }) => {
    const revision = await ctx.db.get("revisions", revisionId);
    if (revision?.state === "checking") await ctx.db.patch("revisions", revisionId, { state: "failed" });
  },
});

// ---- Deletion.

/** Close access at once, then clear the contents in small batches. */
export const expire = internalMutation({
  args: { reviewId: v.id("reviews") },
  handler: async (ctx, { reviewId }) => {
    if (await ctx.db.get("reviews", reviewId)) await ctx.db.delete("reviews", reviewId);
    await ctx.scheduler.runAfter(0, internal.jobs.purge, { reviewId });
  },
});

export const purge = internalMutation({
  args: { reviewId: v.id("reviews") },
  handler: async (ctx, { reviewId }) => {
    const media = await ctx.db.query("media").withIndex("by_review", (q) => q.eq("reviewId", reviewId)).take(5);
    for (const m of media) {
      const transcript = await ctx.db
        .query("transcripts").withIndex("by_media", (q) => q.eq("mediaId", m._id)).unique();
      if (transcript) await ctx.db.delete("transcripts", transcript._id);
      else if (m.providerJobId) await eraseLater(ctx, m.providerJobId);
      if (m.storageId && (await ctx.db.system.get("_storage", m.storageId))) await ctx.storage.delete(m.storageId);
      await ctx.db.delete("media", m._id);
    }
    const revisions = await ctx.db.query("revisions").withIndex("by_review", (q) => q.eq("reviewId", reviewId)).take(10);
    for (const r of revisions) await ctx.db.delete("revisions", r._id);
    if (media.length === 5 || revisions.length === 10) {
      await ctx.scheduler.runAfter(0, internal.jobs.purge, { reviewId });
      return;
    }
    await forgetUsage(ctx, reviewId);
  },
});

async function eraseLater(ctx: MutationCtx, providerJobId: string) {
  const erasureId = await ctx.db.insert("erasures", { providerJobId, attempts: 0 });
  await ctx.scheduler.runAfter(0, internal.assemblyai.erase, { erasureId, providerJobId });
}

const ERASE_TRIES = 8;
export const erased = internalMutation({
  args: { erasureId: v.id("erasures"), ok: v.boolean() },
  handler: async (ctx, { erasureId, ok }) => {
    const row = await ctx.db.get("erasures", erasureId);
    if (!row) return;
    if (ok) return await ctx.db.delete("erasures", erasureId);
    const attempts = row.attempts + 1;
    await ctx.db.patch("erasures", erasureId, { attempts });
    if (attempts < ERASE_TRIES) {
      await ctx.scheduler.runAfter(15_000 * 3 ** (attempts - 1), internal.assemblyai.erase, {
        erasureId, providerJobId: row.providerJobId,
      });
    } else {
      console.error("provider_erase_gave_up");
    }
  },
});

/** Uploads that were never attached to a check, and yesterday's visitor salt. */
export const sweepUploads = internalMutation({
  args: {},
  handler: async (ctx) => {
    const salt = await ctx.db.query("dailySalt").first();
    if (salt && salt.until <= Date.now()) await ctx.db.delete("dailySalt", salt._id);
    const cutoff = Date.now() - 2 * 60 * 60 * 1000;
    for (const file of await ctx.db.system.query("_storage").order("asc").take(500)) {
      if (file._creationTime > cutoff) break;
      const used = await ctx.db.query("media").withIndex("by_storage", (q) => q.eq("storageId", file._id)).first();
      if (!used) await ctx.storage.delete(file._id);
    }
  },
});

/** Operator-only counts for checking reuse and ordering. Contains no names, captions or speech. */
export const audit = internalQuery({
  args: { secret: v.string() },
  handler: async (ctx, { secret }) => {
    const review = await openReview(ctx, secret);
    if (!review) return null;
    const media = await ctx.db.query("media").withIndex("by_review", (q) => q.eq("reviewId", review._id)).take(100);
    const revisions = await ctx.db.query("revisions").withIndex("by_review", (q) => q.eq("reviewId", review._id)).take(100);
    return {
      videos: media.map((m) => ({ state: m.state, transcriptionRequests: m.submissions, model: m.model ?? null })),
      checks: revisions.map((r) => ({
        id: r._id, number: r.number, active: r._id === review.activeRevisionId, state: r.state,
        verdict: r.result?.verdict ?? null, finishedAt: r.finishedAt ?? null,
      })),
      pendingProviderDeletions: (await ctx.db.query("erasures").take(100)).length,
    };
  },
});

/** Operator-only: the words heard in one check, for the labelled test. Needs that check's private secret. */
export const heard = internalQuery({
  args: { secret: v.string() },
  handler: async (ctx, { secret }) => {
    const review = await openReview(ctx, secret);
    const active = review?.activeRevisionId && (await ctx.db.get("revisions", review.activeRevisionId));
    const media = active && (await ctx.db.get("media", active.mediaId));
    if (!media) return null;
    const transcript = await ctx.db
      .query("transcripts").withIndex("by_media", (q) => q.eq("mediaId", media._id)).unique();
    return { model: media.model ?? null, requests: media.submissions, words: transcript?.words ?? null };
  },
});

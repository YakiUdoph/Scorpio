import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { hashSecret, openReview, SECRET } from "./lib/access";
import { MAX_FILENAME, MAX_VIDEO_BYTES, REVIEW_TTL_MS } from "./lib/limits";
import { SAMPLE_FILE, SAMPLE_SHA256, savedSample } from "./lib/sample";
import { parseSrt } from "./lib/srt";
import { mayCheck, mayCreateReview, mayTranscribe, mayUpload } from "./lib/usage";

const GONE = "This check has been deleted or has expired. Start a new one.";
const BUSY = "Scorpio has reached its limit for now. Try again later.";
const FULL = "Scorpio has reached its limit for new videos. Try again later, or use our sample.";
type Outcome = { ok: true } | { ok: false; error: string };
const no = (error: string): { ok: false; error: string } => ({ ok: false, error });

export const create = mutation({
  args: { secret: v.string() },
  handler: async (ctx, { secret }): Promise<Outcome> => {
    if (!SECRET.test(secret)) return no("Reload the page and try again.");
    if (await openReview(ctx, secret)) return { ok: true };
    if (!(await mayCreateReview(ctx))) return no(BUSY);
    const expiresAt = Date.now() + REVIEW_TTL_MS;
    const reviewId = await ctx.db.insert("reviews", {
      secretHash: await hashSecret(secret), revisionCount: 0, expiresAt,
    });
    await ctx.scheduler.runAt(expiresAt, internal.jobs.expire, { reviewId });
    return { ok: true };
  },
});

export const createUploadUrl = mutation({
  args: { secret: v.string() },
  handler: async (ctx, { secret }): Promise<{ ok: true; url: string } | { ok: false; error: string }> => {
    const review = await openReview(ctx, secret);
    if (!review) return no(GONE);
    if (!(await mayUpload(ctx, review._id))) return no(BUSY);
    return { ok: true, url: await ctx.storage.generateUploadUrl() };
  },
});

/** Whether the sample can be checked from saved words, without an upload. */
export const sampleReady = query({ args: {}, handler: async (ctx) => (await savedSample(ctx.db)) !== null });

function cleanName(name: string): string {
  return name.replace(/[\p{Cc}\p{Cf}]/gu, "").trim().slice(0, MAX_FILENAME) || "Untitled";
}

/** Pair subtitles with a new video, or with the video already in this check. */
export const check = mutation({
  args: {
    secret: v.string(),
    requestId: v.string(),
    subtitles: v.object({ name: v.string(), text: v.string() }),
    video: v.optional(v.object({ storageId: v.id("_storage"), name: v.string() })),
    /** Use our own sample video and the words saved for it. Costs nothing. */
    sample: v.optional(v.boolean()),
  },
  handler: async (ctx, args): Promise<Outcome> => {
    const review = await openReview(ctx, args.secret);
    if (!review) return no(GONE);
    if (args.requestId.length < 8 || args.requestId.length > 64) return no("Reload the page and try again.");
    const repeat = await ctx.db
      .query("revisions")
      .withIndex("by_review_request", (q) => q.eq("reviewId", review._id).eq("requestId", args.requestId))
      .unique();
    if (repeat) return { ok: true }; // A double click or a network retry.

    const parsed = parseSrt(args.subtitles.text);
    if (!parsed.ok) return no(parsed.error);
    if (!(await mayCheck(ctx, review._id))) return no(BUSY);

    let media: Doc<"media"> | null = null;
    if (args.sample) {
      const saved = await savedSample(ctx.db);
      if (!saved) return no("The sample isn’t ready. Choose your own files.");
      const mediaId = await ctx.db.insert("media", {
        reviewId: review._id, sha256: SAMPLE_SHA256[0], fileName: SAMPLE_FILE, durationMs: saved.durationMs,
        state: "completed", model: saved.model, attempt: 0, submissions: 0,
      });
      await ctx.db.insert("transcripts", { mediaId, words: saved.words });
      media = await ctx.db.get("media", mediaId);
    } else if (args.video) {
      const { storageId } = args.video;
      const file = await ctx.db.system.get("_storage", storageId);
      const used = await ctx.db.query("media").withIndex("by_storage", (q) => q.eq("storageId", storageId)).first();
      if (!file || used) return no("The video upload didn’t finish. Choose the video again.");
      if (file.size > MAX_VIDEO_BYTES) {
        await ctx.storage.delete(storageId);
        return no("This video is larger than 50 MB. Export a smaller copy and try again.");
      }
      // The same video chosen again keeps its transcript, whatever it is called.
      const known = await ctx.db.query("media").withIndex("by_review", (q) => q.eq("reviewId", review._id)).take(100);
      const same = known.find((m) => m.sha256 === file.sha256 && m.state !== "failed" && m.state !== "unknown");
      if (same) {
        await ctx.storage.delete(storageId);
        await ctx.db.patch("media", same._id, { fileName: cleanName(args.video.name) });
        media = same;
      } else {
        if (!(await mayTranscribe(ctx, review._id, file.size))) {
          await ctx.storage.delete(storageId);
          return no(FULL);
        }
        const mediaId = await ctx.db.insert("media", {
          reviewId: review._id, storageId, sha256: file.sha256, fileName: cleanName(args.video.name),
          state: "queued", attempt: 0, submissions: 0,
        });
        await ctx.scheduler.runAfter(0, internal.assemblyai.transcribe, { mediaId });
        media = await ctx.db.get("media", mediaId);
      }
    } else if (review.activeRevisionId) {
      const active = await ctx.db.get("revisions", review.activeRevisionId);
      media = active && (await ctx.db.get("media", active.mediaId));
    }
    if (!media) return no("Choose a video first.");

    const ready = media.state === "completed";
    const revisionId = await ctx.db.insert("revisions", {
      reviewId: review._id, mediaId: media._id, requestId: args.requestId, number: review.revisionCount + 1,
      fileName: cleanName(args.subtitles.name), cues: parsed.cues, state: ready ? "checking" : "waiting",
    });
    await ctx.db.patch("reviews", review._id, { activeRevisionId: revisionId, revisionCount: review.revisionCount + 1 });
    if (ready) await ctx.scheduler.runAfter(0, internal.jobs.startCheck, { revisionId });
    return { ok: true };
  },
});

/** Everything one screen needs, read only from the active revision. */
export const get = query({
  args: { secret: v.string() },
  handler: async (ctx, { secret }) => {
    const review = await openReview(ctx, secret);
    if (!review) return null;
    const revision = review.activeRevisionId && (await ctx.db.get("revisions", review.activeRevisionId));
    const media = revision && (await ctx.db.get("media", revision.mediaId));
    if (!revision || !media) return { expiresAt: review.expiresAt, pair: null };

    const problem = media.state === "failed" || media.state === "unknown"
      ? media.error ?? { message: "Scorpio couldn’t listen to this video.", canRetry: true }
      : revision.state === "failed"
        ? { message: "The check didn’t finish.", canRetry: true }
        : null;
    return {
      expiresAt: review.expiresAt,
      pair: {
        number: revision.number,
        video: { name: media.fileName, url: media.storageId ? await ctx.storage.getUrl(media.storageId) : null },
        /** Our own sample, checked against saved words. */
        savedSample: !media.storageId,
        subtitles: { name: revision.fileName, cues: revision.cues },
        step: problem ? ("failed" as const)
          : revision.state === "done" ? ("done" as const)
          : media.state === "completed" ? ("comparing" as const) : ("listening" as const),
        problem,
        result: !problem && revision.state === "done" ? revision.result ?? null : null,
      },
    };
  },
});

export const retry = mutation({
  args: { secret: v.string() },
  handler: async (ctx, { secret }): Promise<Outcome> => {
    const review = await openReview(ctx, secret);
    const revision = review?.activeRevisionId && (await ctx.db.get("revisions", review.activeRevisionId));
    const media = revision && (await ctx.db.get("media", revision.mediaId));
    if (!review || !revision || !media) return no(GONE);
    if (media.state === "failed" || media.state === "unknown") {
      if (media.error && !media.error.canRetry) return no(media.error.message);
      if (media.providerJobId) {
        // The job already exists. Ask about it again instead of paying for another.
        await ctx.runMutation(internal.jobs.resume, { mediaId: media._id });
        return { ok: true };
      }
      const file = media.storageId && (await ctx.db.system.get("_storage", media.storageId));
      if (!(await mayTranscribe(ctx, review._id, file ? file.size : 0))) return no(FULL);
      await ctx.db.patch("media", media._id, { state: "queued", error: undefined });
      await ctx.scheduler.runAfter(0, internal.assemblyai.transcribe, { mediaId: media._id });
    } else if (media.state === "completed" && revision.state === "failed") {
      await ctx.db.patch("revisions", revision._id, { state: "checking" });
      await ctx.scheduler.runAfter(0, internal.jobs.startCheck, { revisionId: revision._id });
    }
    return { ok: true };
  },
});

export const remove = mutation({
  args: { secret: v.string() },
  handler: async (ctx, { secret }): Promise<Outcome> => {
    const review = await openReview(ctx, secret);
    if (review) await ctx.runMutation(internal.jobs.expire, { reviewId: review._id });
    return { ok: true };
  },
});

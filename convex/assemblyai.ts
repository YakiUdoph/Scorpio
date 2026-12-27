"use node";

import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import { isLocalAddress } from "./lib/address";
import { MAX_VIDEO_MS, MAX_WORDS } from "./lib/limits";
import { mp4Problem, readRemoteMp4 } from "./lib/mp4";

// AssemblyAI turns a video's speech into timed words. Everything Scorpio asks of it is in this file:
//   transcribe  look for an earlier job (free), then send the video's address once (billable)
//   poll        fetch the timed words when the job is done
//   erase       delete AssemblyAI's copy once Scorpio has the words
// Pre-recorded API: https://www.assemblyai.com/docs/api-reference/transcripts/submit
// It opens the video from its Convex file address, so the video never passes through this action.
// Every request goes to the EU server. AssemblyAI doesn't train its models on files sent there.
const EU_SERVER = "https://api.eu.assemblyai.com";
const MODEL = "assemblyai-stt-3-7";
const NO_KEY = "Speech checking isn’t set up on this server yet. Nothing was sent.";
const BAD_KEY = "The speech service refused Scorpio’s sign-in. The site owner needs to fix this.";
const OFFLINE = "The speech service can’t be reached right now. Nothing was charged. Try again in a minute.";
const LOCAL_ONLY =
  "This copy of Scorpio runs on one computer, so the speech service can’t open the video. Nothing was sent or charged.";
const UNOPENED = "The speech service couldn’t open the video. Nothing was charged. Try again.";
const REFUSED = "The speech service couldn’t read this video. Export it again as a standard MP4.";

const pause = async (ms: number) => { if (ms > 0) await new Promise((r) => setTimeout(r, ms)); };
/** Tests set this to 0 so retries do not wait. */
const scale = () => Number(process.env.SCORPIO_DELAY_SCALE ?? 1);

async function call(path: string, init: RequestInit = {}, timeoutMs = 30_000): Promise<Response | null> {
  const base = process.env.ASSEMBLYAI_BASE_URL ?? EU_SERVER;
  try {
    return await fetch(base + path, {
      ...init,
      headers: { authorization: process.env.ASSEMBLYAI_API_KEY ?? "", ...init.headers },
      signal: AbortSignal.timeout(timeoutMs),
      redirect: "error",
    });
  } catch {
    return null; // No answer: offline, timed out or cut off.
  }
}

function retryAfterMs(res: Response | null, fallback: number): number {
  const seconds = Number(res?.headers.get("retry-after"));
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, 60) * 1000 : fallback;
}

type Lookup = { id: string | null } | { trouble: "refused" | "no answer"; res: Response | null };

/** Free request: is there already a job for this file? Failed jobs don't count, because a file keeps its address. */
async function findJob(audioUrl: string): Promise<Lookup> {
  const res = await call("/v2/transcript?limit=200");
  if (res?.status === 401 || res?.status === 403) return { trouble: "refused", res };
  const body = res?.ok
    ? ((await res.json().catch(() => null)) as { transcripts?: { id: string; audio_url: string; status: string }[] } | null)
    : null;
  if (!body?.transcripts) return { trouble: "no answer", res };
  return { id: body.transcripts.find((t) => t.audio_url === audioUrl && t.status !== "error")?.id ?? null };
}

/** The one billable request. The Authorization header, added in call(), is the raw key. */
const submit = (audioUrl: string) =>
  call("/v2/transcript", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ audio_url: audioUrl, speech_models: [MODEL], language_code: "en", disfluencies: false }),
  });

export const transcribe = internalAction({
  args: { mediaId: v.id("media") },
  handler: async (ctx, { mediaId }): Promise<void> => {
    const job = await ctx.runMutation(internal.jobs.claim, { mediaId });
    if (!job) return;
    const { attempt } = job;
    const fail = async (message: string, canRetry: boolean, answered = false): Promise<void> => {
      await ctx.runMutation(internal.jobs.failed, { mediaId, attempt, message, canRetry, answered });
    };

    if (!process.env.ASSEMBLYAI_API_KEY) return await fail(NO_KEY, true);
    const audioUrl = await ctx.storage.getUrl(job.storageId);
    if (!audioUrl) return await fail("The uploaded video is missing. Choose it again.", false);
    const mp4 = await readRemoteMp4(audioUrl);
    if (!mp4) return await fail("Scorpio couldn’t read the uploaded video just now. Try again.", true);
    const problem = mp4.ok ? mp4Problem(mp4.info, MAX_VIDEO_MS) : mp4.error;
    if (!mp4.ok || problem) return await fail(problem ?? REFUSED, false);
    if (isLocalAddress(audioUrl) && !process.env.ASSEMBLYAI_BASE_URL) return await fail(LOCAL_ONLY, false);
    const { durationMs } = mp4.info;
    const adopt = async (providerJobId: string): Promise<void> => {
      await ctx.runMutation(internal.jobs.submitted, { mediaId, providerJobId, durationMs });
    };

    // Before paying: is the service up, is the key good, and was this file already sent?
    for (let i = 0; ; i++) {
      const found = await findJob(audioUrl);
      if ("id" in found) {
        if (found.id) return await adopt(found.id);
        break;
      }
      if (found.trouble === "refused") return await fail(BAD_KEY, true);
      if (i === 2) {
        if (!job.sentBefore) return await fail(OFFLINE, true);
        await ctx.runMutation(internal.jobs.uncertain, { mediaId });
        return;
      }
      await pause(retryAfterMs(found.res, 1500 * 2 ** i) * scale());
    }

    for (let i = 0; ; i++) {
      const current = await ctx.runMutation(internal.jobs.beforeSubmit, { mediaId, durationMs });
      if (!current) return;
      const res = await submit(audioUrl);
      if (res?.ok) {
        const body = (await res.json().catch(() => null)) as { id?: unknown } | null;
        if (typeof body?.id === "string") return await adopt(body.id);
      }
      if (res?.status === 401 || res?.status === 403) return await fail(BAD_KEY, true, true);
      if (res?.status === 429) {
        // Turned away, so nothing was created and repeating is safe.
        if (i === 2) return await fail("The speech service is busy. Try again in a minute.", true, true);
        await pause(retryAfterMs(res, 2000 * 2 ** i) * scale());
        continue;
      }
      if (res && res.status >= 400 && res.status < 500 && res.status !== 408) return await fail(REFUSED, false, true);

      // No clear answer. The job may exist and may be billed, so look for it instead of sending another.
      for (let look = 0; look < 3; look++) {
        await pause(2000 * scale());
        const found = await findJob(audioUrl);
        if ("id" in found && found.id) return await adopt(found.id);
      }
      await ctx.runMutation(internal.jobs.uncertain, { mediaId });
      return;
    }
  },
});

type ProviderWord = { text: string; start: number; end: number; confidence: number };

export const poll = internalAction({
  args: { mediaId: v.id("media"), tries: v.number() },
  handler: async (ctx, { mediaId, tries }): Promise<void> => {
    const target = await ctx.runQuery(internal.jobs.pollTarget, { mediaId });
    if (!target) return;
    const { providerJobId } = target;
    const res = await call(`/v2/transcript/${encodeURIComponent(providerJobId)}`);
    const fail = async (message: string, canRetry: boolean, forgetJob = false): Promise<void> => {
      await ctx.runMutation(internal.jobs.failed, { mediaId, message, canRetry, forgetJob });
    };

    if (res?.status === 401 || res?.status === 403) return await fail(BAD_KEY, true);
    if (res?.status === 404) return await fail("The speech service lost this video. Try again.", true, true);
    const body = res?.ok
      ? ((await res.json().catch(() => null)) as
          { status?: string; error?: string | null; words?: ProviderWord[] | null; speech_model_used?: string | null } | null)
      : null;
    if (body?.status === "completed") {
      const words = (body.words ?? [])
        .filter((w) => typeof w.text === "string" && Number.isFinite(w.start) && Number.isFinite(w.end))
        .map((w) => ({ t: w.text, s: w.start, e: w.end, c: Number.isFinite(w.confidence) ? w.confidence : 0 }))
        .sort((a, b) => a.s - b.s);
      if (words.length > MAX_WORDS) return await fail("This video has more speech than Scorpio can check.", false);
      await ctx.runMutation(internal.jobs.transcribed, {
        mediaId, providerJobId, words, model: body.speech_model_used ?? MODEL,
      });
      return;
    }
    if (body?.status === "error") {
      return await fail(/^download error/i.test(body.error ?? "") ? UNOPENED : REFUSED, true, true);
    }
    await ctx.runMutation(internal.jobs.pollAgain, {
      mediaId, tries: tries + 1, delayMs: retryAfterMs(res, Math.min(2000 + tries * 1000, 10_000)) * scale(),
    });
  },
});

export const erase = internalAction({
  args: { erasureId: v.id("erasures"), providerJobId: v.string() },
  handler: async (ctx, { erasureId, providerJobId }) => {
    const res = await call(`/v2/transcript/${encodeURIComponent(providerJobId)}`, { method: "DELETE" });
    await ctx.runMutation(internal.jobs.erased, { erasureId, ok: Boolean(res?.ok) || res?.status === 404 });
  },
});

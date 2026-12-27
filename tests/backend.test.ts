/// <reference types="vite/client" />
// Backend behaviour with a SIMULATED speech service (see fake-provider.mjs).
import { readFileSync } from "node:fs";
import rateLimiter from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import schema from "../convex/schema";
import { FakeProvider, LINES, wordsFrom } from "./fake-provider.mjs";

const modules = import.meta.glob("../convex/**/*.ts");
const VIDEO = readFileSync("fixtures/Station.mp4");
const MATCHING = { name: "Matching.srt", text: readFileSync("fixtures/Matching.srt", "utf8") };
const OTHER = { name: "Other-cut.srt", text: readFileSync("fixtures/Other-cut.srt", "utf8") };
/** Our sample film, its subtitles, and its words as heard by a local speech model. */
const FILM = new Uint8Array(readFileSync("public/sample/Short-film.mp4"));
const FILM_RIGHT = { name: "Matching.srt", text: readFileSync("public/sample/Matching.srt", "utf8") };
const FILM_WRONG = { name: "Earlier-cut.srt", text: readFileSync("public/sample/Earlier-cut.srt", "utf8") };
const FILM_WORDS = (JSON.parse(readFileSync("tests/recorded/short-film.json", "utf8")) as { words: { t: string; s: number; e: number; c: number }[] })
  .words.map((w) => ({ text: w.t, start: w.s, end: w.e, confidence: w.c, speaker: null }));
const fake = new FakeProvider();
/** Files behind their Convex addresses, and how much of each was read. */
const files = new Map<string, Uint8Array>();
let bytesRead = 0;
let storage: "up" | "down" | "ignores ranges" = "up";
let requests = 0;
const secretFor = (c: string) => c.repeat(43);
const A = secretFor("a");
const B = secretFor("b");

function setup() {
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  return t;
}
type T = ReturnType<typeof setup>;
const store = (t: T, bytes: Uint8Array = VIDEO) =>
  t.run(async (ctx) => {
    const id = await ctx.storage.store(new Blob([new Uint8Array(bytes)], { type: "video/mp4" }));
    files.set((await ctx.storage.getUrl(id))!, bytes);
    return id;
  });
function serveFile(bytes: Uint8Array, headers: Headers): Response {
  if (storage === "down") throw new TypeError("fetch failed");
  if (storage === "ignores ranges") return new Response(new Uint8Array(bytes), { status: 200 });
  expect(headers.get("authorization")).toBeNull();
  const [, from, to] = /^bytes=(\d+)-(\d+)$/.exec(headers.get("range") ?? "")!.map(Number);
  const part = bytes.slice(from, to + 1);
  bytesRead += part.length;
  return new Response(part, { status: 206, headers: { "content-range": `bytes ${from}-${from + part.length - 1}/${bytes.length}` } });
}
async function start(t: T, secret = A, subtitles = OTHER, bytes?: Uint8Array) {
  expect(await t.mutation(api.reviews.create, { secret })).toEqual({ ok: true });
  const video = { storageId: await store(t, bytes), name: "Station.mp4" };
  return await t.mutation(api.reviews.check, { secret, requestId: `request-${++requests}`, subtitles, video });
}
const swap = (t: T, subtitles: typeof OTHER, secret = A) =>
  t.mutation(api.reviews.check, { secret, requestId: `request-${++requests}`, subtitles });
const view = async (t: T, secret = A) => (await t.query(api.reviews.get, { secret }))?.pair ?? null;
/** Let scheduled work run for some simulated time. */
async function settle(t: T, ms = 30_000) {
  for (let i = 0; i < 40; i++) {
    vi.advanceTimersByTime(ms / 40);
    await t.finishInProgressScheduledFunctions();
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  fake.reset();
  bytesRead = 0;
  storage = "up";
  delete process.env.ASSEMBLYAI_BASE_URL;
  process.env.ASSEMBLYAI_API_KEY = "test-key-not-real";
  process.env.SCORPIO_DELAY_SCALE = "0";
  delete process.env.SCORPIO_DAILY_TRANSCRIPTIONS;
  delete process.env.SCORPIO_DAILY_MEGABYTES;
  delete process.env.SCORPIO_VISITOR_TRANSCRIPTIONS;
  delete process.env.SCORPIO_MONTHLY_MEGABYTES;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const file = files.get(url);
    if (file) return serveFile(file, new Headers(init.headers));
    expect(new Headers(init.headers).get("authorization")).toBe("test-key-not-real");
    if (typeof init.body === "string") fake.lastBody = JSON.parse(init.body);
    // Asking, sending, polling and deleting all have to use the EU server.
    expect(new URL(url).origin).toBe("https://api.eu.assemblyai.com");
    const answer = fake.handle(init.method ?? "GET", url.replace("https://api.eu.assemblyai.com", ""));
    if (!answer) throw new TypeError("fetch failed");
    return new Response(JSON.stringify(answer.body), { status: answer.status, headers: answer.headers });
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("golden path", () => {
  test("wrong, then matching: one transcription, two checks", async () => {
    const t = setup();
    expect(await start(t)).toEqual({ ok: true });
    expect(await view(t)).toMatchObject({ step: "listening", result: null });
    await settle(t);
    const wrong = await view(t);
    expect(wrong).toMatchObject({ number: 1, step: "done", result: { verdict: "mismatch" } });
    expect(wrong?.result?.findings[0]).toMatchObject({ start: 7530, cueIds: [3, 4] });

    expect(await swap(t, MATCHING)).toEqual({ ok: true });
    expect(await view(t)).toMatchObject({ number: 2, step: "comparing", result: null }); // Old verdict is gone.
    await settle(t);
    expect(await view(t)).toMatchObject({ number: 2, step: "done", result: { verdict: "clear", findings: [] } });
    expect(fake.submits).toBe(1);
    const url = await t.run(async (ctx) => ctx.storage.getUrl((await ctx.db.query("media").first())!.storageId!));
    expect([...fake.jobs.values()][0].request).toEqual({
      audio_url: url, speech_models: ["assemblyai-stt-3-7"], language_code: "en", disfluencies: false,
    });
    expect(fake.deleted).toEqual(["job-1"]); // Provider copy removed once stored.
  });
  test("a late result for the previous subtitles never becomes the current verdict", async () => {
    const t = setup();
    await start(t);
    await settle(t);
    const old = await t.run((ctx) => ctx.db.query("revisions").first());
    await swap(t, MATCHING);
    const late = { revisionId: old!._id, result: old!.result! };
    await t.mutation(internal.jobs.finishCheck, late); // While the new check is running.
    expect(await view(t)).toMatchObject({ number: 2, step: "comparing", result: null });
    await settle(t);
    await t.mutation(internal.jobs.finishCheck, late); // After the new check has finished, twice.
    await t.action(internal.jobs.runCheck, { revisionId: old!._id });
    expect(await view(t)).toMatchObject({ number: 2, step: "done", result: { verdict: "clear" } });
  });
  test("subtitles replaced while the video is still being transcribed", async () => {
    const t = setup();
    fake.hold = true;
    await start(t);
    await settle(t);
    await swap(t, MATCHING);
    fake.hold = false;
    await settle(t);
    expect(await view(t)).toMatchObject({ number: 2, step: "done", result: { verdict: "clear" } });
    expect(fake.submits).toBe(1);
  });
  test("a transcript for a replaced video cannot reach the new video's check", async () => {
    const t = setup();
    fake.hold = true;
    await start(t);
    await settle(t, 5000);
    const old = await t.run((ctx) => ctx.db.query("media").first());
    const other = new Uint8Array(VIDEO);
    other[other.length - 1] ^= 1; // A different file.
    await start(t, A, MATCHING, other);
    await settle(t, 5000);
    await t.mutation(internal.jobs.transcribed, { mediaId: old!._id, providerJobId: old!.providerJobId!, words: [], model: "x" });
    await settle(t, 5000);
    expect(await view(t)).toMatchObject({ number: 2, step: "listening", result: null });
  });
  test("duplicate requests and the same video under a new name do no extra work", async () => {
    const t = setup();
    await start(t);
    await settle(t);
    const args = { secret: A, requestId: "same-click", subtitles: MATCHING };
    await Promise.all([t.mutation(api.reviews.check, args), t.mutation(api.reviews.check, args)]);
    await settle(t);
    expect(await view(t)).toMatchObject({ number: 2 });
    await t.mutation(api.reviews.check, {
      secret: A, requestId: "renamed-video", subtitles: { ...OTHER, name: "final_v7.srt" },
      video: { storageId: await store(t), name: "renamed.mp4" },
    });
    await settle(t);
    expect(await view(t)).toMatchObject({ number: 3, video: { name: "renamed.mp4" }, result: { verdict: "mismatch" } });
    expect(fake.submits).toBe(1);
    expect(await t.run(async (ctx) => (await ctx.db.system.query("_storage").collect()).length)).toBe(1);
  });
});

describe("speech service trouble", () => {
  test("rate limits, server errors and dropped answers are retried within bounds", async () => {
    const t = setup();
    fake.next.list.push("drop", 503);
    fake.next.submit.push(429, 429);
    fake.next.poll.push("drop", 500, 429);
    await start(t);
    await settle(t, 120_000);
    expect(await view(t)).toMatchObject({ step: "done", result: { verdict: "mismatch" } });
    expect(fake.submits).toBe(1);
  });
  test("offline: says so, claims nothing, and recovers when asked again", async () => {
    const t = setup();
    fake.next.list.push("drop", "drop", "drop");
    await start(t);
    await settle(t);
    expect(await view(t)).toMatchObject({ step: "failed", result: null, problem: { canRetry: true } });
    expect(fake.submits).toBe(0);
    await t.mutation(api.reviews.retry, { secret: A });
    await settle(t);
    expect(await view(t)).toMatchObject({ step: "done" });
  });
  test("a submission with no answer is traced, not repeated", async () => {
    const t = setup();
    fake.next.submit.push("accept-then-drop");
    await start(t);
    await settle(t);
    expect(await view(t)).toMatchObject({ step: "done" });
    expect(fake.submits).toBe(1);
  });
  test("if it cannot be traced, it stays unknown until the person retries, then is adopted", async () => {
    const t = setup();
    fake.next.submit.push("accept-then-drop");
    fake.next.list.push("ok", "drop", "drop", "drop");
    await start(t);
    await settle(t);
    expect((await view(t))?.problem?.message).toMatch(/look for the first request/);
    expect(await t.run((ctx) => ctx.db.query("media").first())).toMatchObject({ state: "unknown", submissions: 1 });
    await t.mutation(api.reviews.retry, { secret: A });
    await settle(t);
    expect(await view(t)).toMatchObject({ step: "done" });
    expect(fake.submits).toBe(1);
  });
  test("while an earlier request is unaccounted for, nothing more is paid for", async () => {
    const t = setup();
    fake.next.submit.push("accept-then-drop");
    fake.next.list.push("ok", "drop", "drop", "drop", "drop", "drop", "drop");
    await start(t);
    await settle(t);
    await t.mutation(api.reviews.retry, { secret: A });
    await settle(t);
    expect((await view(t))?.problem?.message).toMatch(/look for the first request/);
    expect(fake.submits).toBe(1);
  });
  test("a job that failed is not mistaken for the new one, though the file's address is the same", async () => {
    const t = setup();
    fake.jobError = "Download error, unable to access file at https://example.test/x";
    await start(t);
    await settle(t);
    expect((await view(t))?.problem).toEqual({ message: expect.stringMatching(/couldn’t open the video/), canRetry: true });
    fake.jobError = null;
    await t.mutation(api.reviews.retry, { secret: A });
    await settle(t);
    expect(await view(t)).toMatchObject({ step: "done" });
    expect(fake.submits).toBe(2);
  });
  test("a slow job is resumed, not resubmitted", async () => {
    const t = setup();
    fake.hold = true;
    await start(t);
    await settle(t, 20 * 60_000);
    expect((await view(t))?.problem?.message).toMatch(/taking too long/);
    fake.hold = false;
    await t.mutation(api.reviews.retry, { secret: A });
    await settle(t);
    expect(await view(t)).toMatchObject({ step: "done" });
    expect(fake.submits).toBe(1);
  });
  test("missing key, refused key and provider error are plain and never a result", async () => {
    const t = setup();
    delete process.env.ASSEMBLYAI_API_KEY;
    await start(t);
    await settle(t);
    expect((await view(t))?.problem?.message).toMatch(/isn’t set up/);
    process.env.ASSEMBLYAI_API_KEY = "test-key-not-real";
    fake.next.list.push(401);
    await t.mutation(api.reviews.retry, { secret: A });
    await settle(t);
    expect((await view(t))?.problem?.message).toMatch(/refused/);
    fake.jobError = "File does not appear to contain audio";
    await t.mutation(api.reviews.retry, { secret: A });
    await settle(t);
    expect(await view(t)).toMatchObject({ step: "failed", result: null });
  });
  test("no speech found asks for a listen", async () => {
    const t = setup();
    fake.words = [];
    await start(t, A, MATCHING);
    await settle(t);
    expect(await view(t)).toMatchObject({ step: "done", result: { verdict: "listen", coverage: { wordsHeard: 0 } } });
  });
  test("a partial transcript asks for a listen", async () => {
    const t = setup();
    fake.words = wordsFrom(LINES.slice(0, 2));
    await start(t, A, MATCHING);
    await settle(t);
    expect((await view(t))?.result?.verdict).toBe("listen");
  });
});

describe("bad input and limits", () => {
  test("unreadable subtitles and videos never reach the speech service", async () => {
    const t = setup();
    expect(await start(t, A, { name: "bad.srt", text: "nope" })).toMatchObject({ ok: false });
    expect(await start(t, A, MATCHING, new TextEncoder().encode("not a video"))).toEqual({ ok: true });
    await settle(t);
    expect(await view(t)).toMatchObject({ step: "failed", problem: { canRetry: false } });
    expect(await start(t, B, MATCHING, new Uint8Array(51 * 1024 * 1024))).toMatchObject({ ok: false, error: expect.stringMatching(/50 MB/) });
    expect(fake.requests).toBe(0);
  });
  test("only the header of a large video is read", async () => {
    const t = setup();
    const padding = new Uint8Array(20 * 1024 * 1024);
    new DataView(padding.buffer).setUint32(0, padding.length);
    padding.set(new TextEncoder().encode("free"), 4);
    const large = new Uint8Array(VIDEO.length + padding.length);
    large.set(VIDEO);
    large.set(padding, VIDEO.length);
    await start(t, A, OTHER, large);
    await settle(t);
    expect(await view(t)).toMatchObject({ step: "done", result: { verdict: "mismatch" } });
    expect(bytesRead).toBeLessThan(64 * 1024);
  });
  test("a video cut short is refused before anything is sent", async () => {
    const t = setup();
    await start(t, A, OTHER, VIDEO.subarray(0, VIDEO.length - 500));
    await settle(t);
    expect((await view(t))?.problem).toEqual({ message: expect.stringMatching(/complete MP4/), canRetry: false });
    expect(fake.requests).toBe(0);
  });
  test("if storage can't be read, nothing is sent and trying again works", async () => {
    const t = setup();
    storage = "down";
    await start(t);
    await settle(t);
    expect(await view(t)).toMatchObject({ step: "failed", result: null, problem: { canRetry: true } });
    storage = "ignores ranges";
    await t.mutation(api.reviews.retry, { secret: A });
    await settle(t);
    expect(await view(t)).toMatchObject({ step: "failed", problem: { canRetry: true } });
    expect(fake.requests).toBe(0);
    storage = "up";
    await t.mutation(api.reviews.retry, { secret: A });
    await settle(t);
    expect(await view(t)).toMatchObject({ step: "done" });
  });
  test("daily allowance stops paid work", async () => {
    process.env.SCORPIO_DAILY_TRANSCRIPTIONS = "1";
    const t = setup();
    expect(await start(t, A)).toEqual({ ok: true });
    expect(await start(t, B)).toMatchObject({ ok: false, error: expect.stringMatching(/limit/) });
    await settle(t);
    expect(fake.submits).toBe(1);
  });
});

describe("visitor limits", () => {
  const from = (t: T, ip: string) => t.withRequestMetadata({ ip, userAgent: "test" }) as unknown as T;
  const other = (n: number) => { const b = new Uint8Array(VIDEO); b[b.length - 1] = n; return b; };
  test("one visitor reaches a limit; another can still check", async () => {
    const t = setup();
    const outcomes = [];
    for (let i = 0; i < 10; i++) {
      const secret = `${i}`.repeat(43);
      const a = from(t, "203.0.113.7");
      await a.mutation(api.reviews.create, { secret });
      outcomes.push((await a.mutation(api.reviews.check, {
        secret, requestId: `visitor-${i}`, subtitles: MATCHING, video: { storageId: await store(t, other(i)), name: "a.mp4" },
      })).ok);
    }
    expect(outcomes).toEqual([...Array(8).fill(true), false, false]);
    const b = from(t, "198.51.100.4");
    await b.mutation(api.reviews.create, { secret: B });
    expect(await b.mutation(api.reviews.check, {
      secret: B, requestId: "visitor-b", subtitles: MATCHING, video: { storageId: await store(t, other(99)), name: "b.mp4" },
    })).toEqual({ ok: true });
    // Refused videos are not kept.
    expect(await t.run(async (ctx) => (await ctx.db.system.query("_storage").collect()).length)).toBe(9);
  });
  test("changing address inside one IPv6 network doesn't help, and no address is stored", async () => {
    const t = setup();
    const outcomes = [];
    for (let i = 0; i < 32; i++) {
      const visitor = from(t, `2001:db8:1:2:${i}::1`);
      outcomes.push((await visitor.mutation(api.reviews.create, { secret: String(100 + i).repeat(15).slice(0, 43) })).ok);
    }
    expect(outcomes.filter(Boolean)).toHaveLength(30);
    expect(JSON.stringify(await t.run(async (ctx) => [await ctx.db.query("dailySalt").collect(), await ctx.db.query("reviews").collect()]))).not.toContain("2001");
  });
  test("the daily size allowance is shared by everyone", async () => {
    process.env.SCORPIO_DAILY_MEGABYTES = "3";
    const t = setup();
    const big = new Uint8Array(2 * 1024 * 1024);
    big.set(VIDEO);
    expect(await start(t, A, MATCHING, big)).toEqual({ ok: true });
    expect(await start(t, B, MATCHING, big)).toMatchObject({ ok: false, error: expect.stringMatching(/limit/) });
  });
});

describe("limits that keep the public site up", () => {
  test("the monthly size allowance outlasts a day and returns next month", async () => {
    vi.setSystemTime(Date.UTC(2026, 11, 28));
    process.env.SCORPIO_MONTHLY_MEGABYTES = "3";
    const t = setup();
    const big = new Uint8Array(2 * 1024 * 1024);
    big.set(VIDEO);
    expect(await start(t, A, MATCHING, big)).toEqual({ ok: true });
    vi.setSystemTime(Date.UTC(2026, 11, 31));
    expect(await start(t, B, MATCHING, big)).toMatchObject({ ok: false, error: expect.stringMatching(/use our sample/) });
    vi.setSystemTime(Date.UTC(2027, 0, 1, 1));
    expect(await start(t, B, MATCHING, big)).toEqual({ ok: true });
  });
  test("the sample is heard once, then checked from saved words even with no allowance left", async () => {
    const t = setup();
    const sample = async (secret: string, subtitles = FILM_WRONG) => {
      await t.mutation(api.reviews.create, { secret });
      return await t.mutation(api.reviews.check, { secret, requestId: `request-${++requests}`, subtitles, sample: true });
    };
    expect(await t.query(api.reviews.sampleReady, {})).toBe(false);
    expect(await sample(B)).toMatchObject({ ok: false });
    // Another video is never saved.
    const other = new Uint8Array(VIDEO);
    other[other.length - 1] ^= 1;
    await start(t, secretFor("d"), OTHER, other);
    await settle(t);
    expect(await t.query(api.reviews.sampleReady, {})).toBe(false);

    // Words saved for an earlier film don't count, and are cleared once the new film has been heard.
    await t.run(async (ctx) => { await ctx.db.insert("samples", { words: [{ t: "old", s: 0, e: 100, c: 1 }], durationMs: 1000, model: "old" }); });
    expect(await t.query(api.reviews.sampleReady, {})).toBe(false);
    fake.words = FILM_WORDS;
    await start(t, A, FILM_WRONG, FILM);
    await settle(t);
    expect(await t.run(async (ctx) => (await ctx.db.query("samples").collect()).map((x) => x.model))).toEqual(["simulated"]);
    expect(await view(t)).toMatchObject({ savedSample: false });
    expect(await t.query(api.reviews.sampleReady, {})).toBe(true);
    await t.mutation(api.reviews.remove, { secret: A });
    await settle(t);

    process.env.SCORPIO_DAILY_TRANSCRIPTIONS = "0";
    const [submits, before] = [fake.submits, bytesRead];
    expect(await start(t, secretFor("e"))).toMatchObject({ ok: false });
    expect(await sample(B)).toEqual({ ok: true });
    await settle(t);
    expect(await view(t, B)).toMatchObject({ savedSample: true, video: { name: "Short-film.mp4", url: null }, result: { verdict: "mismatch", findings: [{ cause: "removed" }] } });
    expect(await swap(t, FILM_RIGHT, B)).toEqual({ ok: true });
    await settle(t);
    expect(await view(t, B)).toMatchObject({ number: 2, result: { verdict: "clear" } });
    expect([fake.submits, bytesRead]).toEqual([submits, before]);
    // Deleting the check keeps the saved words.
    await t.mutation(api.reviews.remove, { secret: B });
    await settle(t);
    expect(await view(t, B)).toBeNull();
    expect(await t.run(async (ctx) => (await ctx.db.query("transcripts").collect()).length)).toBe(1);
    expect(await t.query(api.reviews.sampleReady, {})).toBe(true);
  });
});

describe("privacy", () => {
  test("another check cannot read, replace, retry or delete this one, or claim its file", async () => {
    const t = setup();
    await start(t, A);
    await settle(t);
    await t.mutation(api.reviews.create, { secret: B });
    expect(await view(t, B)).toBeNull();
    expect(await t.query(api.reviews.get, { secret: secretFor("c") })).toBeNull();
    expect(await t.query(api.reviews.get, { secret: "" })).toBeNull();
    expect(await swap(t, MATCHING, B)).toMatchObject({ ok: false });
    expect(await t.mutation(api.reviews.retry, { secret: B })).toMatchObject({ ok: false });
    expect(await t.mutation(api.reviews.createUploadUrl, { secret: secretFor("c") })).toMatchObject({ ok: false });
    await t.mutation(api.reviews.remove, { secret: B });
    const file = await t.run((ctx) => ctx.db.query("media").first());
    await t.mutation(api.reviews.create, { secret: B });
    expect(await t.mutation(api.reviews.check, {
      secret: B, requestId: "steal-the-file", subtitles: MATCHING, video: { storageId: file!.storageId as Id<"_storage">, name: "x" },
    })).toMatchObject({ ok: false });
    expect(await view(t, A)).toMatchObject({ step: "done" });
    expect(JSON.stringify(await t.run((ctx) => ctx.db.query("reviews").collect()))).not.toContain(A);
  });
  const leftovers = (t: T) => t.run(async (ctx) => ({
    reviews: (await ctx.db.query("reviews").collect()).length,
    media: (await ctx.db.query("media").collect()).length,
    transcripts: (await ctx.db.query("transcripts").collect()).length,
    revisions: (await ctx.db.query("revisions").collect()).length,
    erasures: (await ctx.db.query("erasures").collect()).length,
    files: (await ctx.db.system.query("_storage").collect()).length,
  }));
  const NOTHING = { reviews: 0, media: 0, transcripts: 0, revisions: 0, erasures: 0, files: 0 };
  test("delete removes everything, including work that finishes afterwards", async () => {
    const t = setup();
    fake.hold = true;
    fake.next.delete.push(500);
    await start(t);
    for (let i = 0; i < 12; i++) await swap(t, MATCHING);
    await settle(t, 5000);
    await t.mutation(api.reviews.remove, { secret: A });
    expect(await t.query(api.reviews.get, { secret: A })).toBeNull();
    fake.hold = false;
    await settle(t, 120_000);
    expect(await leftovers(t)).toEqual(NOTHING);
    expect(fake.deleted).toContain("job-1");
  });
  test("everything expires after 24 hours", async () => {
    const t = setup();
    await start(t);
    await settle(t);
    await settle(t, 25 * 60 * 60_000);
    expect(await leftovers(t)).toEqual(NOTHING);
  });
});

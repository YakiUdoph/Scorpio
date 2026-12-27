import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, type Page } from "@playwright/test";

export const live = process.env.MODE === "live";
export const WAIT = live ? 180_000 : 45_000;
export const STATION = "fixtures/Station.mp4";
export const OTHER = "fixtures/Other-cut.srt";
export const MATCHING = "fixtures/Matching.srt";
/** What the simulated service hears in our sample film. The words come from a local speech model. */
export const SAMPLE_WORDS = (JSON.parse(readFileSync("tests/recorded/short-film.json", "utf8")) as { words: { t: string; s: number; e: number; c: number }[] })
  .words.map((w) => ({ text: w.t, start: w.s, end: w.e, confidence: w.c, speaker: null }));

type Audit = {
  videos: { state: string; transcriptionRequests: number; model: string | null }[];
  checks: { id: string; number: number; active: boolean; state: string; verdict: string | null; finishedAt: number | null }[];
  pendingProviderDeletions: number;
} | null;
export function convexRun<T>(fn: string, args: object): T {
  const out = execFileSync(process.execPath, [process.env.CONVEX_BIN!, "run", fn, JSON.stringify(args)], {
    cwd: process.env.CONVEX_DIR, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
  });
  return (out.trim() ? JSON.parse(out) : null) as T;
}
/** Simulated runs only: change a setting on the local backend. */
export function setting(name: string, value: string) {
  execFileSync(process.execPath, [process.env.CONVEX_BIN!, "env", "set", "--force", name, value], { cwd: process.env.CONVEX_DIR, stdio: "ignore" });
}
export const secretOf = (page: Page) => new URL(page.url()).hash.replace("#check=", "");
export const audit = (secret: string) => convexRun<Audit>("jobs:audit", { secret });

export async function fakeState(method: "GET" | "POST" | "PATCH" = "GET", body?: object) {
  const res = await fetch("http://127.0.0.1:4599/__state", { method, ...(body ? { body: JSON.stringify(body) } : {}) });
  return (await res.json()) as { requests: number; submits: number; deleted: string[]; fetchedBytes: number };
}
export async function choose(page: Page, video: string, subtitles: string) {
  await page.goto("/");
  await page.getByLabel("Choose video").setInputFiles(video);
  await page.getByLabel("Choose subtitles").setInputFiles(subtitles);
  await expect(page.getByRole("button", { name: "Check subtitles" })).toBeEnabled();
}
export const heading = (page: Page) => page.getByRole("heading", { level: 2 });

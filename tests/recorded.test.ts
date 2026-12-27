// Real recognition mistakes from a LOCAL Whisper model on synthetic speech (scripts/calibrate/make.py).
// Not AssemblyAI output. The comparer was tuned with these clips, so this guards against regressions;
// it is not a measure of accuracy.
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { compare, type Word } from "../convex/lib/compare";
import { parseSrt, type Cue } from "../convex/lib/srt";

type Clip = { durationMs: number; cues: Cue[]; words: Word[] };
const load = (n: string): Clip => JSON.parse(readFileSync(`tests/recorded/${n}.json`, "utf8"));
const fixture = (n: string) => {
  const r = parseSrt(readFileSync(`fixtures/${n}.srt`, "utf8"));
  if (!r.ok) throw new Error(r.error);
  return r.cues;
};
const run = (cues: Cue[], clip: Clip) => compare(cues, clip.words, clip.durationMs);
const move = (cues: Cue[], ms: number) => cues.map((c) => ({ ...c, start: c.start + ms, end: c.end + ms }));
const station = load("station");
const full = load("full-cut");
const short = load("short-cut");

describe("replayed local recognition", () => {
  test("Station fixture: matching is clear, the other cut starts at 00:07", () => {
    expect(run(fixture("Matching"), station).verdict).toBe("clear");
    expect(run(fixture("Other-cut"), station).findings[0]).toMatchObject({ cause: "replaced", start: 7530 });
  });
  test.each(["full-cut", "short-cut", "full-cut-noisy", "full-cut-with-silence"])("%s with its own captions is clear", (n) => {
    expect(run(load(n).cues, load(n)).verdict).toBe("clear");
  });
  test("very noisy speech needs a listen and is never called a mismatch", () => {
    const clip = load("full-cut-very-noisy");
    expect(run(clip.cues, clip).verdict).toBe("listen");
  });
  test("two edits of one story part at 00:18, in both directions", () => {
    const a = run(short.cues, full);
    const b = run(full.cues, short);
    expect(a.findings[0]).toMatchObject({ cause: "added", start: 18_800 });
    expect(b.findings[0]).toMatchObject({ cause: "removed", start: 18_800 });
  });
  test("unrelated recordings are flagged from the start", () => {
    expect(run(full.cues, station).findings[0].start).toBe(0);
    expect(run(fixture("Other-cut"), full).findings[0].start).toBe(0);
  });
  test.each([-1500, 1000, 1500])("%i ms of drift is tolerated", (ms) => {
    expect(run(move(full.cues, ms), full).verdict).toBe("clear");
  });
  test.each([2500, 3000, 6000, 20_000])("a %i ms shift is caught at the first caption", (ms) => {
    expect(run(move(full.cues, ms), full).findings[0]).toMatchObject({ cause: "timing", start: ms });
  });
});

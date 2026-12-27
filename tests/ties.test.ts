import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { ties } from "../app/ties";
import { compare, type Word } from "../convex/lib/compare";
import { parseSrt, type Cue } from "../convex/lib/srt";

// Our sample film, heard by a local speech model. Not AssemblyAI.
const film = JSON.parse(readFileSync("tests/recorded/short-film.json", "utf8")) as { words: Word[]; durationMs: number };
const cuesOf = (text: string): Cue[] => {
  const p = parseSrt(text);
  if (!p.ok) throw new Error(p.error);
  return p.cues;
};
const draw = (cues: Cue[]) => ties(cues, compare(cues, film.words, film.durationMs));
const read = (name: string) => readFileSync(`public/sample/${name}`, "utf8");

test("matching captions are tied straight down", () => {
  expect(draw(cuesOf(read("Matching.srt"))).map((t) => t.kind)).toEqual(["tied", "tied", "tied", "tied"]);
});
test("a removed section has no ties, and later captions lead back to where they are spoken", () => {
  const all = draw(cuesOf(read("Earlier-cut.srt")));
  expect(all.map((t) => t.kind)).toEqual(["tied", "tied", "never", "never", "moved", "moved"]);
  expect(all[4].heardAt! / 1000).toBeCloseTo(7.4, 0);
  expect(all[2].heardAt).toBeUndefined();
});
test("captions that are all late are drawn as moved, and nothing is claimed before a check", () => {
  const late = cuesOf(read("Matching.srt")).map((c) => ({ ...c, start: c.start + 4000, end: c.end + 4000 }));
  const all = draw(late);
  expect(all.map((t) => t.kind)).toEqual(["moved", "moved", "moved", "moved"]);
  expect(Math.abs(all[0].heardAt! - (late[0].start - 4000))).toBeLessThan(700);
  expect(ties(late, null).every((t) => t.kind === "plain" && t.heardAt === undefined)).toBe(true);
});

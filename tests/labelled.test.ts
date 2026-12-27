// The published accuracy table, recomputed from the words AssemblyAI heard on 27 December 2026.
// Fails if any of the 34 answers, or the matching code that gave them, is no longer the published one.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { compare } from "../convex/lib/compare";
import { details, outcome, type Pair, type Recording, type Words } from "../scripts/labelled/score";

const read = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const { pairs, recordings } = read("tests/labelled/pairs.json") as { pairs: Pair[]; recordings: Record<string, Recording> };
const { words } = read("tests/labelled/words-assemblyai.json") as { words: Words };
const published = read("evidence/labelled-assemblyai-all.json") as {
  comparerSha256: string; summary: { all: Record<string, number> }; pairs: { pair: string; outcome: string }[];
};

test("the published labelled results come from this code", () => {
  const code = createHash("sha256");
  for (const dir of ["convex/lib", "convex/lib/match"]) {
    for (const f of readdirSync(dir).sort()) {
      if (/^(compare|text|align|causes|evidence|stretches|types|words)\.ts$/.test(f)) {
        code.update(readFileSync(`${dir}/${f}`, "utf8").replace(/\r\n/g, "\n"));
      }
    }
  }
  expect(code.digest("hex")).toBe(published.comparerSha256);

  const now = pairs.map((p) => ({ p, r: compare(p.cues, words[p.recording], recordings[p.recording].durationMs) }));
  expect(now.map(({ p, r }) => ({ pair: p.id, outcome: outcome(p.truth, r.verdict) })))
    .toEqual(published.pairs.map(({ pair, outcome: o }) => ({ pair, outcome: o })));
  expect(published.summary.all).toEqual({ caught: 18, passed: 13, unsure: 1, "asked to listen": 2 });

  // Every caught pair also has the right cause, place and size, with no extra findings.
  for (const { p, r } of now) {
    if (outcome(p.truth, r.verdict) === "caught") {
      expect(details(p, r), p.id).toEqual({ cause: true, extraFindings: 0, stops: true, resumes: true, offset: true });
    }
  }
});

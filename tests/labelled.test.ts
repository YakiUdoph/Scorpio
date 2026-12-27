// The published accuracy table, recomputed from the words AssemblyAI heard on 27 December 2026.
// Fails if any of the 34 answers differs, or if the matching code changed without the pairs being compared again.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { compare } from "../convex/lib/compare";
import { details, outcome, type Pair, type Recording, type Words } from "../scripts/labelled/score";

const read = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const { pairs, recordings } = read("tests/labelled/pairs.json") as { pairs: Pair[]; recordings: Record<string, Recording> };
const { words } = read("tests/labelled/words-assemblyai.json") as { words: Words };
const published = read("evidence/labelled-assemblyai-all.json") as {
  comparerSha256: string; summary: { all: Record<string, number> }; pairs: { pair: string; outcome: string; found: { cause: string; start: number }[] }[];
};

/** The code that was frozen before the half kept aside was scored. The result files carry its hash. */
const FROZEN = "dabfad831092fd6424579de92077135acf5379e1e21a7b32a1eb730dcb95dc02";
/** Today's code: one rule was added after the scoring, see docs/EVIDENCE.md. Same words, same 34 answers. */
const TODAY = "b7eb49986e1bcd5e0921200d1cc4cf29657215ce7cc9deaed54dca899a102aba";

test("this code still gives the published labelled results", () => {
  const code = createHash("sha256");
  for (const dir of ["convex/lib", "convex/lib/match"]) {
    for (const f of readdirSync(dir).sort()) {
      if (/^(compare|text|align|causes|evidence|stretches|types|words)\.ts$/.test(f)) {
        code.update(readFileSync(`${dir}/${f}`, "utf8").replace(/\r\n/g, "\n"));
      }
    }
  }
  expect(published.comparerSha256).toBe(FROZEN);
  expect(code.digest("hex")).toBe(TODAY);

  const now = pairs.map((p) => ({ p, r: compare(p.cues, words[p.recording], recordings[p.recording].durationMs) }));
  expect(now.map(({ p, r }) => ({ pair: p.id, outcome: outcome(p.truth, r.verdict) })))
    .toEqual(published.pairs.map(({ pair, outcome: o }) => ({ pair, outcome: o })));
  const found = (list: { cause: string; start: number }[]) => list.slice(0, 4).map(({ cause, start }) => ({ cause, start }));
  expect(now.map(({ r }) => found(r.findings))).toEqual(published.pairs.map((p) => found(p.found)));
  expect(published.summary.all).toEqual({ caught: 18, passed: 13, unsure: 1, "asked to listen": 2 });

  // Every caught pair also has the right cause, place and size, with no extra findings.
  for (const { p, r } of now) {
    if (outcome(p.truth, r.verdict) === "caught") {
      expect(details(p, r), p.id).toEqual({ cause: true, extraFindings: 0, stops: true, resumes: true, offset: true });
    }
  }
});

// Prints and saves the labelled test. Run with: npm run labelled -- <recogniser> <tuning|unseen|all>
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { test } from "vitest";
import { compare } from "../../convex/lib/compare";
import { details, outcome, type Outcome, type Pair, type Recording, type Words } from "./score";

const by = process.env.LABELLED_BY ?? "local-whisper";
const which = process.env.LABELLED_GROUP ?? "tuning";
test("labelled test", () => {
  const { pairs, recordings } = JSON.parse(readFileSync("tests/labelled/pairs.json", "utf8")) as { pairs: Pair[]; recordings: Record<string, Recording> };
  const { source, words } = JSON.parse(readFileSync(`tests/labelled/words-${by}.json`, "utf8")) as { source: string; words: Words };
  const code = createHash("sha256");
  for (const dir of ["convex/lib", "convex/lib/match"]) for (const f of readdirSync(dir).sort()) if (/^(compare|text|align|causes|evidence|stretches|types|words)\.ts$/.test(f)) code.update(readFileSync(`${dir}/${f}`, "utf8").replace(/\r\n/g, "\n"));
  const rows = pairs.filter((p) => which === "all" || p.group === which).map((p) => {
    const r = compare(p.cues, words[p.recording], recordings[p.recording].durationMs);
    const got = outcome(p.truth, r.verdict);
    const f = r.findings[0];
    return {
      pair: p.id, speech: recordings[p.recording].speech, group: p.group, truth: p.truth, outcome: got,
      ...(got === "caught" ? details(p, r) : {}),
      found: r.findings.map((x) => ({ cause: x.cause, start: x.start, resumes: x.resumes, offset: x.offsetEnd ?? x.offset })).slice(0, 4),
      expected: { stops: p.stops, resumes: p.resumes, offset: p.offset },
      _: f,
    };
  });
  const count = (list: typeof rows) => list.reduce<Partial<Record<Outcome, number>>>((n, r) => ({ ...n, [r.outcome]: (n[r.outcome] ?? 0) + 1 }), {});
  const summary = {
    all: count(rows), human: count(rows.filter((r) => r.speech === "human")), synthetic: count(rows.filter((r) => r.speech === "synthetic")),
    tuning: count(rows.filter((r) => r.group === "tuning")), unseen: count(rows.filter((r) => r.group === "unseen")),
  };
  for (const r of rows) {
    const flags = "cause" in r ? ["cause", "stops", "resumes", "offset"].filter((k) => !r[k as "cause"]).map((k) => `wrong ${k}`).concat(r.extraFindings ? [`${r.extraFindings} extra`] : []) : [];
    const bad = ["missed", "false alarm", "unsure", "claimed too much"].includes(r.outcome) || flags.length;
    console.log(`${bad ? "✗" : "✓"} ${r.pair.padEnd(52)} ${r.truth.padEnd(10)} ${r.outcome} ${flags.join(", ")}${bad ? `\n    found ${JSON.stringify(r.found)}\n    want  ${JSON.stringify(r.expected)}${r._ ? `\n    "${r._.caption}" / "${r._.heard}"` : ""}` : ""}`);
  }
  console.log(JSON.stringify(summary, null, 1));
  if (process.env.LABELLED_SAVE) {
    const path = `evidence/labelled-${by}-${which}.json`;
    if (existsSync(path) && process.env.LABELLED_SAVE !== "again") throw new Error(`${path} already exists.`);
    writeFileSync(path, JSON.stringify({ recogniser: source, at: new Date().toISOString(), comparerSha256: code.digest("hex"), summary, pairs: rows.map(({ _, ...r }) => r) }, null, 1) + "\n");
  }
});

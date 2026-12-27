// Scoring rules for the labelled test. Fixed before any result was seen.
import type { Comparison, Word } from "../../convex/lib/compare";
import type { Cue } from "../../convex/lib/srt";

export type Pair = {
  id: string; group: "tuning" | "unseen"; recording: string; what: string;
  truth: "match" | "added" | "removed" | "replaced" | "timing" | "different" | "unknowable";
  stops?: number; resumes?: number; offset?: number; cues: Cue[];
};
export type Recording = { speech: "human" | "synthetic" | "none"; group: string; about: string; durationMs: number };
export type Words = Record<string, Word[]>;

/**
 * Wrong subtitles: caught (a named cause), unsure ("Needs a listen") or missed (no mismatch found).
 * Right subtitles: passed, unsure or false alarm. No speech: right only if Scorpio asks for a listen.
 */
export type Outcome = "caught" | "missed" | "passed" | "false alarm" | "unsure" | "asked to listen" | "claimed too much";
export function outcome(truth: Pair["truth"], verdict: Comparison["verdict"]): Outcome {
  if (truth === "unknowable") return verdict === "listen" ? "asked to listen" : "claimed too much";
  if (verdict === "listen") return "unsure";
  if (truth === "match") return verdict === "clear" ? "passed" : "false alarm";
  return verdict === "mismatch" ? "caught" : "missed";
}

/** For a caught pair: is the first finding the right cause, place and size? */
export function details(p: Pair, r: Comparison) {
  const f = r.findings[0];
  const near = (a: number | undefined, b: number | undefined, by: number) => b === undefined || (a !== undefined && Math.abs(a - b) <= by);
  const index = (ms: number) => p.cues.reduce((best, c, i) => (Math.abs(c.start - ms) < Math.abs(p.cues[best].start - ms) ? i : best), 0);
  return {
    cause: f.cause === p.truth,
    extraFindings: r.findings.filter((x) => x.cause !== "listen").length - 1,
    // A slow slip has no single place where it starts.
    stops: p.stops === undefined || Math.abs(index(f.start) - index(p.stops)) <= 1,
    resumes: near(f.resumes, p.resumes, 5000),
    offset: near(f.offsetEnd ?? f.offset, p.offset, 1000),
  };
}

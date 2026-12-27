import type { Comparison, Finding } from "../convex/lib/compare";
import type { Cue } from "../convex/lib/srt";

export type Tie = { cue: Cue; kind: "tied" | "moved" | "never" | "plain"; heardAt?: number };

/** Where each caption's words are in the video, using only what the comparison found. */
export function ties(cues: Cue[], result: Comparison | null): Tie[] {
  if (!result) return cues.map((cue) => ({ cue, kind: "plain" }));
  const edits = result.findings.filter((f) => f.cause !== "listen").sort((a, b) => a.start - b.start);
  return cues.map((cue): Tie => {
    const own = result.findings.find((f) => f.cueIds.includes(cue.id));
    if (own?.cause === "listen" || /^\s*[[(♪].*[\])♪]?\s*$/.test(cue.text)) return { cue, kind: "plain" };
    if (own?.cause === "timing") return { cue, kind: "moved", heardAt: cue.start + slip(own, cue, cues) };
    if (own) return { cue, kind: "never" };
    let last: Finding | undefined;
    for (const f of edits) if (f.start <= cue.start) last = f;
    if (last?.offset) return { cue, kind: "moved", heardAt: cue.start + last.offset };
    return { cue, kind: "tied", heardAt: cue.start };
  });
}
function slip(f: Finding, cue: Cue, cues: Cue[]): number {
  const from = f.offset ?? 0;
  if (f.offsetEnd === undefined) return from;
  const moved = cues.filter((c) => f.cueIds.includes(c.id));
  const first = moved[0].start;
  const span = moved[moved.length - 1].start - first || 1;
  return from + ((f.offsetEnd - from) * (cue.start - first)) / span;
}

import { align } from "./match/align";
import { nameCauses, outOfTime } from "./match/causes";
import { firstAt } from "./match/evidence";
import { inTime, stretches } from "./match/stretches";
import { MIN_CONFIDENCE, type Comparison, type Finding, type Line, type Word } from "./match/types";
import { heardWords, toLine } from "./match/words";
import type { Cue } from "./srt";
import { sameWord, splitWords, toTokens } from "./text";

export type { Cause, Comparison, Coverage, Finding, Word } from "./match/types";

const MARGIN_MS = 300;
const MAX_FINDINGS = 50;
const clip = (s: string) => (s.length > 300 ? s.slice(0, 299) + "…" : s);
const middle = (w: Word) => (w.s + w.e) / 2;

/** Stretches of clear speech that no caption covers. */
function uncaptioned(cues: Cue[], words: Word[]): Finding[] {
  const out: Finding[] = [];
  let run: Word[] = [];
  const close = () => {
    if (run.length >= 12 && run[run.length - 1].e - run[0].s >= 8000) {
      out.push({
        cause: "listen", start: run[0].s, end: run[run.length - 1].e,
        cueIds: [], caption: "", heard: clip(run.map((w) => w.t).join(" ")),
      });
    }
    run = [];
  };
  let i = 0;
  let coveredTo = -Infinity;
  for (const w of words) {
    while (i < cues.length && cues[i].start - 1500 <= middle(w)) coveredTo = Math.max(coveredTo, cues[i++].end + 1500);
    if (middle(w) <= coveredTo) close();
    else if (w.c >= MIN_CONFIDENCE) run.push(w);
  }
  close();
  return out;
}

/** Compare captions with all the words heard in the video. Pure and deterministic. */
export function compare(cues: Cue[], words: Word[], durationMs: number): Comparison {
  const heard = heardWords(words);
  const lines = cues.flatMap((c) => toLine(c) ?? []);
  const between = (from: number, to: number) => words.slice(firstAt(words, middle, from), firstAt(words, middle, to + 1));

  const places = align(lines, heard);
  let { found, timings } = stretches(lines, places);
  const placed = places.filter(Boolean).length;
  if (lines.length >= 20 && placed < 0.1 * lines.length) {
    places.fill(null); // A few chance matches in a long file explain nothing.
    found = [];
    timings = [];
  }

  const named = nameCauses(lines, places, found, timings, heard, durationMs);
  const late = named.some((n) => n.cause !== "listen") ? null : outOfTime(places);
  if (late) named.push(late);
  const findings: Finding[] = named.map((n) => {
    const { cue } = lines[n.at];
    const { cause, resumes, offset, offsetEnd } = n;
    return {
      cause, start: cue.start, end: cue.end, cueIds: n.lines.map((i) => lines[i].cue.id), caption: clip(cue.text),
      heard: clip(between(cue.start - MARGIN_MS, cue.end + MARGIN_MS).map((w) => w.t).join(" ")),
      ...(resumes === undefined ? {} : { resumes: Math.round(resumes) }),
      ...(offset === undefined ? {} : { offset: Math.round(offset) }),
      ...(offsetEnd === undefined ? {} : { offsetEnd: Math.round(offsetEnd) }),
    };
  });
  const isProof = (f: Finding) => f.cause !== "listen";
  // Beside a proven mismatch, uncaptioned speech is a consequence rather than news.
  if (!findings.some(isProof)) findings.push(...uncaptioned(cues, words));
  findings.sort((a, b) => Number(isProof(b)) - Number(isProof(a)) || a.start - b.start);

  const heardAsWritten = ({ cue }: Line) => {
    const own = toTokens(splitWords(cue.text));
    const near = between(cue.start - 2000, cue.end + 2000).flatMap((w) => toTokens(splitWords(w.t)));
    return own.filter((t) => near.some((h) => sameWord(t.key, h.key))).length >= own.length / 2;
  };
  const matched = lines.filter((l, i) => {
    const place = places[i];
    return place ? inTime(place.offset) : l.keys.length === 0 && heardAsWritten(l);
  }).length;
  const unsure = findings.filter((f) => f.cause === "listen").reduce((n, f) => n + f.cueIds.length, 0);
  return {
    verdict: findings.some(isProof) ? "mismatch" : findings.length || matched === 0 ? "listen" : "clear",
    findings: findings.slice(0, MAX_FINDINGS),
    coverage: { captions: lines.length, matched, unsure, wordsHeard: words.length },
  };
}

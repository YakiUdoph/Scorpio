import { sameWord } from "../text";
import { DRIFT_MS, MIN_CONFIDENCE, type Heard, type Line } from "./types";

const CORE_MS = 300;

/** Index of the first item at or after t. Items are in time order. */
export function firstAt<T>(items: T[], time: (item: T) => number, t: number): number {
  let lo = 0;
  let hi = items.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (time(items[mid]) < t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * What is spoken where an unmatched caption should be.
 * silent: nothing. unclear: speech too uncertain to use. disagree: other words. partial: some of its words.
 * agree: most of its words after all.
 */
export type Local = { state: "silent" | "unclear" | "disagree" | "partial" | "agree"; matched: number; spoken: number };

export function listenAt(line: Line, offset: number, heard: Heard[]): Local {
  const slice = (margin: number) =>
    heard.slice(
      firstAt(heard, (h) => h.at, line.cue.start + offset - margin),
      firstAt(heard, (h) => h.at, line.cue.end + offset + margin),
    );
  const core = slice(CORE_MS);
  const near = slice(DRIFT_MS);
  const matched = line.keys.filter((k) => near.some((h) => sameWord(k, h.key))).length;
  const confidence = core.reduce((sum, h) => sum + h.c, 0) / (core.length || 1);
  const state =
    line.keys.length > 0 && matched / line.keys.length >= 0.5 ? "agree"
    : core.length === 0 ? "silent"
    : confidence < MIN_CONFIDENCE ? "unclear"
    : line.keys.length === 0 || matched / line.keys.length <= 0.2 ? "disagree" : "partial";
  return { state, matched, spoken: core.length };
}

/** How much it takes to say that different words are spoken. */
export type Bar = { captionWords: number; spokenWords: number; inCommon: number };
export const OPEN: Bar = { captionWords: 6, spokenWords: 5, inCommon: 0.25 };
/** With matching captions on both sides, a loose paraphrase is likelier than another edit, so more is needed. */
export const ENCLOSED: Bar = { captionWords: 9, spokenWords: 7, inCommon: 0.15 };
export const WHOLE_FILE: Bar = { captionWords: 12, spokenWords: 10, inCommon: 0.25 };

/** Enough meaningful words on both sides, nearly all different. */
export function contradicts(lines: Line[], local: Local[], bar: Bar): boolean {
  const keys = lines.reduce((n, l) => n + l.keys.length, 0);
  const matched = local.reduce((n, l) => n + l.matched, 0);
  const spoken = local.reduce((n, l) => n + l.spoken, 0);
  return keys >= bar.captionWords && spoken >= bar.spokenWords && matched / keys <= bar.inCommon;
}

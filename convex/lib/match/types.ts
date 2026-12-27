import type { Cue } from "../srt";

/** One recognised word: text, start and end in milliseconds, confidence 0–1. */
export type Word = { t: string; s: number; e: number; c: number };

/**
 * added: the video has a part the subtitles don't.
 * removed: the subtitles have a part the video doesn't.
 * replaced: both have a part here, with different words.
 * timing: the words match, but earlier or later than the captions.
 * different: the words match nowhere.
 * listen: not enough evidence to say.
 */
export type Cause = "added" | "removed" | "replaced" | "timing" | "different" | "listen";

/** All times are positions in the video, in milliseconds. */
export type Finding = {
  cause: Cause;
  /** Where the subtitles stop matching: the start of the first caption affected. */
  start: number;
  /** End of that caption, for playback. */
  end: number;
  /** Where the words match again. Missing if they never do. */
  resumes?: number;
  /** How far the captions are out once they match again. Positive: they appear too early. */
  offset?: number;
  /** For timing that keeps slipping: how far out the last caption is. */
  offsetEnd?: number;
  /** Captions that are never spoken, moved, or unclear. */
  cueIds: number[];
  caption: string;
  heard: string;
};

export type Coverage = {
  /** Captions that quote speech. */
  captions: number;
  /** Captions whose words were heard at the right time. */
  matched: number;
  /** Captions Scorpio could not judge. */
  unsure: number;
  /** Words recognised in the video. */
  wordsHeard: number;
};

export type Comparison = { verdict: "mismatch" | "listen" | "clear"; findings: Finding[]; coverage: Coverage };

/** Captions may lead or trail speech by this much before timing counts as wrong. */
export const DRIFT_MS = 2000;
/** Speech recognised with less confidence than this proves nothing. */
export const MIN_CONFIDENCE = 0.5;

/** A meaningful spoken word and when it starts. */
export type Heard = { key: string; at: number; c: number };

/** A caption that quotes speech. */
export type Line = {
  cue: Cue;
  /** Its meaningful words, and when each should be heard if the caption is in the right place. */
  keys: string[];
  times: number[];
};

/** Where a caption's words are spoken. */
export type Place = { offset: number; matched: number; from: number; to: number };

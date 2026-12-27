import type { Cue } from "../srt";
import { isNumberWord, spokenText, splitWords, tokenize, toTokens } from "../text";
import type { Heard, Line, Word } from "./types";

/** Meaningful words from the recording. Numbers spoken as several words become one. */
export function heardWords(transcript: Word[]): Heard[] {
  const out: Heard[] = [];
  let number: { parts: string[]; at: number; c: number } | null = null;
  const flush = () => {
    if (number) for (const t of toTokens(number.parts)) if (t.content) out.push({ key: t.key, at: number.at, c: number.c });
    number = null;
  };
  for (const w of transcript) {
    const parts = splitWords(w.t);
    if (parts.length && parts.every(isNumberWord)) {
      number ??= { parts: [], at: w.s, c: w.c };
      number.parts.push(...parts);
      continue;
    }
    flush();
    for (const t of toTokens(parts)) if (t.content) out.push({ key: t.key, at: w.s, c: w.c });
  }
  flush();
  return out;
}

/** Null for a sound description, which quotes no speech. */
export function toLine(cue: Cue): Line | null {
  const tokens = tokenize(spokenText(cue.text));
  if (tokens.length === 0) return null;
  const step = (cue.end - cue.start) / tokens.length;
  const kept = tokens.map((t, i) => ({ ...t, at: cue.start + i * step })).filter((t) => t.content);
  return { cue, keys: kept.map((t) => t.key), times: kept.map((t) => t.at) };
}

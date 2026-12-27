import { sameWord } from "../text";
import { firstAt } from "./evidence";
import type { Heard, Line, Place } from "./types";

/** Words of one caption may be this far from an even pace and still belong together. */
const SPREAD_MS = 1500;
const MAX_PLACES = 6;
/** A word spoken more often than this is only looked for near the caption. */
const MAX_USES = 60;
/** Moving from one timing to another costs as much as this many matching words. */
const JUMP = 4;
const JUMP_PER_SECOND = 0.75;

type Option = Place & { line: number; score: number };

/** Where each different caption word is spoken, allowing small mishearings and split or joined words. */
function indexWords(lines: Line[], heard: Heard[]): Map<string, number[]> {
  const spoken = new Map<string, number[]>();
  const add = (key: string, i: number) => {
    const list = spoken.get(key);
    if (list) list.push(i);
    else spoken.set(key, [i]);
  };
  heard.forEach((h, i) => add(h.key, i));
  const joined = new Map<string, number[]>();
  for (let i = 0; i + 1 < heard.length; i++) {
    const key = heard[i].key + heard[i + 1].key;
    joined.set(key, [...(joined.get(key) ?? []), i]);
  }
  const byLength = new Map<number, string[]>();
  for (const key of spoken.keys()) byLength.set(key.length, [...(byLength.get(key.length) ?? []), key]);

  const found = new Map<string, number[]>();
  for (const key of new Set(lines.flatMap((l) => l.keys))) {
    const at = [...(spoken.get(key) ?? []), ...(joined.get(key) ?? [])];
    for (let n = key.length - 2; n <= key.length + 2; n++) {
      for (const other of byLength.get(n) ?? []) if (other !== key && sameWord(key, other)) at.push(...spoken.get(other)!);
    }
    found.set(key, at);
  }
  for (const { keys } of lines) {
    for (let j = 0; j + 1 < keys.length; j++) {
      const both = spoken.get(keys[j] + keys[j + 1]);
      if (!both) continue;
      for (const k of [keys[j], keys[j + 1]]) found.set(k, [...new Set([...found.get(k)!, ...both])]);
    }
  }
  return found;
}

function nearest(uses: number[], time: number, heard: Heard[]): number[] {
  if (uses.length <= MAX_USES) return uses;
  const sorted = [...uses].sort((a, b) => a - b);
  const middle = firstAt(sorted, (p) => heard[p].at, time);
  const from = Math.min(Math.max(0, middle - MAX_USES / 2), sorted.length - MAX_USES);
  return sorted.slice(from, from + MAX_USES);
}

/** The places in the recording where most of one caption's words are spoken together. */
function placesFor(line: Line, index: number, heard: Heard[], spoken: Map<string, number[]>): Option[] {
  const n = line.keys.length;
  const need = n <= 2 ? n : Math.ceil(n * (n >= 5 ? 0.4 : 0.5));
  const votes = line.keys
    .flatMap((key, j) => nearest(spoken.get(key)!, line.times[j], heard).map((p) => ({ j, at: heard[p].at, offset: heard[p].at - line.times[j] })))
    .sort((a, b) => a.offset - b.offset);
  const width = SPREAD_MS + 0.25 * (line.cue.end - line.cue.start);

  const seen = new Array<number>(n).fill(0);
  let distinct = 0;
  let from = 0;
  const windows: { from: number; to: number; matched: number }[] = [];
  for (let to = 0; to < votes.length; to++) {
    if (seen[votes[to].j]++ === 0) distinct++;
    while (votes[to].offset - votes[from].offset > width) if (--seen[votes[from++].j] === 0) distinct--;
    while (from < to && seen[votes[from].j] > 1) seen[votes[from++].j]--; // A tighter fit with the same words.
    if (distinct >= need) windows.push({ from, to, matched: distinct });
  }
  const size = (w: { from: number; to: number }) => {
    const mid = votes[(w.from + w.to) >> 1].offset;
    return votes[w.to].offset - votes[w.from].offset + 0.02 * Math.abs(mid);
  };
  windows.sort((a, b) => b.matched - a.matched || size(a) - size(b));

  const out: Option[] = [];
  for (const w of windows) {
    if (out.length === MAX_PLACES) break;
    const own = votes.slice(w.from, w.to + 1);
    const offset = own[own.length >> 1].offset;
    if (out.some((o) => Math.abs(o.offset - offset) < width)) continue;
    const times = own.map((v) => v.at);
    out.push({
      line: index, offset, matched: w.matched, from: Math.min(...times), to: Math.max(...times),
      score: w.matched - 0.5 * (n - w.matched),
    });
  }
  return out;
}

/**
 * Choose where each caption is spoken, so that captions stay in order and the timing changes
 * as rarely as the words allow. Null where a caption's words were not found.
 */
export function align(lines: Line[], heard: Heard[]): (Place | null)[] {
  const spoken = indexWords(lines, heard);
  const options = lines.flatMap((line, i) => (line.keys.length ? placesFor(line, i, heard, spoken) : []));
  const move = (a: number, b: number) => Math.min(JUMP, (Math.abs(a - b) / 1000) * JUMP_PER_SECOND);
  const best = new Float64Array(options.length);
  const previous = new Int32Array(options.length).fill(-1);
  let last = -1;
  for (let i = 0; i < options.length; i++) {
    const o = options[i];
    let top = -move(o.offset, 0) / 2; // Captions in the right place are the likeliest start.
    for (let j = i - 1; j >= 0; j--) {
      const p = options[j];
      if (best[j] <= top || p.line === o.line || p.from > o.from) continue;
      const total = best[j] - move(p.offset, o.offset);
      if (total > top) {
        top = total;
        previous[i] = j;
      }
    }
    best[i] = top + o.score;
    if (last < 0 || best[i] > best[last]) last = i;
  }
  const out: (Place | null)[] = lines.map(() => null);
  if (last >= 0 && best[last] <= 0) return out;
  for (let i = last; i >= 0; i = previous[i]) {
    const { line, offset, matched, from, to } = options[i];
    out[line] = { offset, matched, from, to };
  }
  return out;
}

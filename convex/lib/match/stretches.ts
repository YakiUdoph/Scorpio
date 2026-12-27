import { DRIFT_MS, type Line, type Place } from "./types";

/** Captions in a row that are found and spoken with the same gap between caption and speech. */
export type Stretch = { first: number; last: number; from: number; to: number; begin: number; end: number };
/** Captions that share one timing, perhaps slipping slowly, whether or not some in between were not found. */
export type Timing = { first: number; last: number; begin: number; end: number };

const STEP_MS = 1500;
const MIN_LINES = 2;
const MIN_WORDS = 5;

const median = (list: number[]) => [...list].sort((a, b) => a - b)[list.length >> 1];
export const inTime = (offset: number) => Math.abs(offset) <= DRIFT_MS;

/**
 * Group captions by timing. A timing shared by too few words to trust is dropped, and its captions
 * go back to being unexplained.
 */
export function stretches(lines: Line[], places: (Place | null)[]): { found: Stretch[]; timings: Timing[] } {
  const group = () => {
    const out: number[][] = [];
    let recent: number[] = [];
    places.forEach((p, i) => {
      if (!p) return;
      if (recent.length && Math.abs(p.offset - median(recent)) <= STEP_MS) out[out.length - 1].push(i);
      else {
        out.push([i]);
        recent = [];
      }
      recent = [...recent, p.offset].slice(-3);
    });
    return out;
  };
  for (const g of group()) {
    const words = g.reduce((n, i) => n + places[i]!.matched, 0);
    const trusted = g.length >= MIN_LINES && words >= MIN_WORDS;
    if (!trusted && !inTime(median(g.map((i) => places[i]!.offset)))) for (const i of g) places[i] = null;
  }
  // Captions that were not found end a stretch even when the timing is the same on both sides.
  const unbroken = (g: number[]) =>
    g.reduce<number[][]>((parts, i) => {
      const part = parts[parts.length - 1];
      const missing = part && lines.slice(part[part.length - 1] + 1, i).some((l) => l.keys.length > 0);
      if (!part || missing) parts.push([i]);
      else part.push(i);
      return parts;
    }, []);
  const timing = (g: number[]): Timing => {
    const offsets = g.map((i) => places[i]!.offset);
    return { first: g[0], last: g[g.length - 1], begin: median(offsets.slice(0, 3)), end: median(offsets.slice(-3)) };
  };
  const groups = group();
  return {
    timings: groups.map(timing),
    found: groups.flatMap(unbroken).map((g) => ({ ...timing(g), from: places[g[0]]!.from, to: places[g[g.length - 1]]!.to })),
  };
}

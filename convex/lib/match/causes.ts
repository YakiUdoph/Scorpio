import { contradicts, ENCLOSED, firstAt, listenAt, OPEN, WHOLE_FILE, type Local } from "./evidence";
import { inTime, type Stretch, type Timing } from "./stretches";
import { DRIFT_MS, MIN_CONFIDENCE, type Cause, type Heard, type Line, type Place } from "./types";

export type Named = {
  cause: Cause;
  /** Index of the first caption affected. */
  at: number;
  /** Indexes of the captions never spoken, moved or unclear. */
  lines: number[];
  resumes?: number;
  offset?: number;
  offsetEnd?: number;
};

/** Captions this many in a row, and this far out, are wrong however the file got there. */
const FAR_ROW = 3;
const FAR_MS = 2500;
const UNSPOKEN_WORDS = 6;
const EXTRA_WORDS = 5;
/** Between a section added and one removed, the smaller side must be at least this share to count. */
const BOTH_SIDES = 0.3;

const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);

/** Explain every place where captions and speech part, in order. */
export function nameCauses(lines: Line[], places: (Place | null)[], found: Stretch[], timings: Timing[], heard: Heard[], durationMs: number): Named[] {
  const out: Named[] = [];
  const outside = (i: number) => lines[i].cue.start >= durationMs - 250;

  if (found.length === 0) {
    const all = range(0, lines.length - 1).filter((i) => !outside(i));
    const local = all.map((i) => listenAt(lines[i], 0, heard));
    const against = all.filter((_, k) => local[k].state === "disagree").reduce((n, i) => n + lines[i].keys.length, 0);
    const total = all.reduce((n, i) => n + lines[i].keys.length, 0);
    if (against >= 0.6 * total && contradicts(all.map((i) => lines[i]), local, WHOLE_FILE)) {
      return [{ cause: "different", at: 0, lines: range(0, lines.length - 1) }];
    }
  }

  for (let s = 0; s <= found.length; s++) {
    const before: Stretch | undefined = found[s - 1];
    const after: Stretch | undefined = found[s];
    const loose = range(before ? before.last + 1 : 0, after ? after.first - 1 : lines.length - 1);
    const was = before?.end ?? 0;
    const now = after?.begin ?? was;

    if (after && Math.abs(now - was) > DRIFT_MS && !(inTime(was) && inTime(now))) {
      out.push(timingChanged(loose, before, after, now - was));
    } else {
      const inside = loose.filter((i) => !outside(i));
      const past = loose.filter(outside);
      const judged = judge(inside, was, before, after);
      const lastOne = judged[judged.length - 1];
      if (past.length && lastOne?.cause === "replaced" && lastOne.lines.includes(past[0] - 1)) lastOne.lines.push(...past);
      else if (past.length) judged.push({ cause: "removed", at: past[0], lines: past });
      out.push(...judged);
    }
    const timing = timings.find((t) => t.first === after?.first);
    if (timing) slipping(timing);
  }
  return out;

  /** The words are found again, but the gap between caption and speech has changed. */
  function timingChanged(loose: number[], before: Stretch | undefined, after: Stretch, change: number): Named {
    const unspoken = loose.reduce((n, i) => n + lines[i].keys.length, 0);
    const extra = heard
      .slice(firstAt(heard, (h) => h.at, before ? before.to + 1 : 0), firstAt(heard, (h) => h.at, after.from))
      .filter((h) => h.c >= MIN_CONFIDENCE).length;
    const captionsUnspoken = unspoken >= Math.max(UNSPOKEN_WORDS, BOTH_SIDES * extra);
    const speechExtra = extra >= Math.max(EXTRA_WORDS, BOTH_SIDES * unspoken);
    const offset = inTime(after.begin) ? {} : { offset: after.begin };
    if (!before && !captionsUnspoken && !(speechExtra && change > 0)) {
      return { cause: "timing", at: after.first, lines: range(after.first, timings.find((t) => t.first === after.first)?.last ?? after.last), ...offset };
    }
    const cause = captionsUnspoken && speechExtra ? "replaced" : change > 0 ? "added" : "removed";
    return { cause, at: loose[0] ?? after.first, lines: loose, resumes: after.from, ...offset };
  }

  /** The gap grows or shrinks a little with every caption, as when the frame rate is wrong. */
  function slipping(s: Timing) {
    if (Math.abs(s.end - s.begin) <= DRIFT_MS || inTime(s.end)) return;
    const known = out[out.length - 1];
    if (known?.cause === "timing" && known.at === s.first) {
      known.offsetEnd = s.end;
      return;
    }
    const at = range(s.first, s.last).find((i) => places[i] && !inTime(places[i].offset));
    if (at === undefined || !inTime(s.begin)) return;
    out.push({ cause: "timing", at, lines: range(at, s.last), offset: places[at]!.offset, offsetEnd: s.end });
  }

  /** Captions whose words were not found, with the timing the same on both sides. */
  function judge(loose: number[], offset: number, before: Stretch | undefined, after: Stretch | undefined): Named[] {
    const enclosed = before !== undefined && after !== undefined;
    const items = loose.filter((i) => lines[i].keys.length > 0).map((i) => ({ i, local: listenAt(lines[i], offset, heard) })).filter(({ local }) => local.state !== "agree");
    const wrong = (l: Local) => l.state === "disagree" || l.state === "partial";
    const named: Named[] = [];
    const add = (cause: Cause, run: typeof items) =>
      named.push({ cause, at: run[0].i, lines: run.map((r) => r.i), ...(cause === "replaced" && after ? { resumes: after.from } : {}) });
    for (let a = 0; a < items.length; ) {
      let b = a + 1;
      while (b < items.length && (items[b].local.state === items[a].local.state || (wrong(items[b].local) && wrong(items[a].local)))) b++;
      const run = items.slice(a, b);
      // A caption that half matches is not where different words begin.
      const start = run.findIndex((r) => r.local.state === "disagree");
      const rest = start < 0 ? [] : run.slice(start);
      if (contradicts(rest.map((r) => lines[r.i]), rest.map((r) => r.local), enclosed ? ENCLOSED : OPEN)) {
        if (start > 0) add("listen", run.slice(0, start));
        add("replaced", rest);
      } else {
        // Between captions that match, a few odd words are normal: names, asides, a loose paraphrase.
        const odd = run.filter((r) => r.local.state !== "partial").reduce((n, r) => n + lines[r.i].keys.length, 0);
        if (!enclosed || odd >= UNSPOKEN_WORDS) add("listen", run);
      }
      a = b;
    }
    return named;
  }
}

/**
 * The last look before calling a file fine. Timing can go wrong in steps too small to name one by one, or while the
 * first caption still fits, so this counts captions instead: a third of them out of time, or a few in a row far out.
 */
export function outOfTime(places: (Place | null)[]): Named | null {
  const placed = places.flatMap((p, i) => (p ? [{ i, offset: p.offset }] : []));
  const middle = (list: typeof placed) => list.map((p) => p.offset).sort((a, b) => a - b)[list.length >> 1];
  const name = (list: typeof placed): Named => ({ cause: "timing", at: list[0].i, lines: list.map((p) => p.i), offset: middle(list) });

  let row: typeof placed = [];
  let longest = row;
  for (const p of placed) {
    if (inTime(p.offset)) row = [];
    else row = row.length && Math.sign(row[0].offset) === Math.sign(p.offset) ? [...row, p] : [p];
    if (row.length > longest.length) longest = row;
  }
  for (const list of [placed.filter((p) => p.offset > 0 && !inTime(p.offset)), placed.filter((p) => p.offset < 0 && !inTime(p.offset))]) {
    if (list.length >= FAR_ROW && list.length * 3 >= placed.length) return name(list);
  }
  return longest.length >= FAR_ROW && Math.abs(middle(longest)) >= FAR_MS ? name(longest) : null;
}

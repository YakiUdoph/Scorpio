import { MAX_CUES, MAX_SRT_CHARS } from "./limits";

export type Cue = { id: number; start: number; end: number; text: string };
export type SrtResult =
  | { ok: true; cues: Cue[] }
  | { ok: false; error: string };

const STAMP = String.raw`(\d{1,3}):(\d{1,2}):(\d{1,2})(?:[,.](\d{1,3}))?`;
const TIMING = new RegExp(`^\\s*${STAMP}\\s*-->\\s*${STAMP}(?:\\s+.*)?$`);

function toMs(h: string, m: string, s: string, frac = "0"): number | null {
  if (Number(m) > 59 || Number(s) > 59) return null;
  return (
    Number(h) * 3_600_000 +
    Number(m) * 60_000 +
    Number(s) * 1000 +
    Number(frac.padEnd(3, "0"))
  );
}

/** Parse SRT text. Any unreadable timing line fails the whole file, by line. */
export function parseSrt(input: string): SrtResult {
  if (input.length > MAX_SRT_CHARS) {
    return { ok: false, error: "This subtitle file is too large. The limit is 200,000 characters." };
  }
  const lines = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n");
  if (lines.every((l) => l.trim() === "")) {
    return { ok: false, error: "This subtitle file is empty." };
  }
  if (/^WEBVTT/.test(lines[0])) {
    return { ok: false, error: "This is a WebVTT file. Export your subtitles as SRT and try again." };
  }

  const timings: { line: number; start: number; end: number }[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].includes("-->")) continue;
    const m = TIMING.exec(lines[i]);
    const start = m && toMs(m[1], m[2], m[3], m[4]);
    const end = m && toMs(m[5], m[6], m[7], m[8]);
    if (start === null || end === null) {
      return {
        ok: false,
        error: `Line ${i + 1} has a time Scorpio can’t read. Use the form 00:00:07,530 --> 00:00:09,980.`,
      };
    }
    if (end <= start) {
      return { ok: false, error: `The caption timed on line ${i + 1} ends before it starts.` };
    }
    timings.push({ line: i, start, end });
  }
  if (timings.length === 0) {
    return { ok: false, error: "No caption times found. Choose an SRT subtitle file." };
  }
  if (timings.length > MAX_CUES) {
    return { ok: false, error: `This file has more than ${MAX_CUES} captions, which is the limit.` };
  }

  const cues: Cue[] = [];
  timings.forEach((t, n) => {
    const next = timings[n + 1];
    let stop = next ? next.line : lines.length;
    // The line directly above a timing is its index number, not caption text.
    if (next && stop - 1 > t.line && /^\s*\d+\s*$/.test(lines[stop - 1])) stop--;
    const text = lines
      .slice(t.line + 1, stop)
      .map((l) => l.trim())
      .filter(Boolean)
      .join("\n");
    if (text) cues.push({ id: n + 1, start: t.start, end: t.end, text });
  });
  if (cues.length === 0) {
    return { ok: false, error: "The captions in this file have no text." };
  }
  cues.sort((a, b) => a.start - b.start || a.id - b.id);
  return { ok: true, cues };
}

import type { Word } from "../convex/lib/compare";
/** Hand-written timed words for tests. Not provider output. */
export function speak(lines: [number, number, string, number?][]): Word[] {
  return lines.flatMap(([start, end, text, confidence = 0.95]) => {
    const parts = text.split(/\s+/);
    const step = (end - start) / parts.length;
    return parts.map((t, i) => ({
      t, s: Math.round(start + i * step), e: Math.round(start + (i + 1) * step), c: confidence,
    }));
  });
}

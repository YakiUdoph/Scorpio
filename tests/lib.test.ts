import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { isLocalAddress } from "../convex/lib/address";
import { compare, type Word } from "../convex/lib/compare";
import { mp4Problem, readMp4 } from "../convex/lib/mp4";
import { parseSrt, type Cue } from "../convex/lib/srt";
import { spokenText, tokenize } from "../convex/lib/text";
import { speak } from "./words";

const srt = (name: string) => {
  const r = parseSrt(readFileSync(`fixtures/${name}`, "utf8"));
  if (!r.ok) throw new Error(r.error);
  return r.cues;
};
const cue = (id: number, start: number, end: number, text: string): Cue => ({ id, start, end, text });
const keys = (s: string) => tokenize(s).map((t) => t.key);
const STATION: Word[] = speak([
  [80, 2600, "The crew met at the station before sunrise."],
  [3850, 6400, "They counted the boxes on the platform."],
  [7600, 9850, "The green truck arrived at the north gate."],
  [11050, 13500, "Inside were six crates of yellow paint."],
]);

describe("SRT parsing", () => {
  test("reads BOM, CRLF, multi-line, unicode, missing index and blank lines inside a caption", () => {
    const r = parseSrt("\uFEFF1\r\n00:00:01,000 --> 00:00:02,500\r\nCafé\r\n– déjà vu\r\n\r\nthird line\r\n\r\n2\r\n00:01:00.5 --> 00:01:02.000 X1:10\r\n1984\r\n\r\n00:02:00,000 --> 00:02:01,000\r\nNo index");
    expect(r).toEqual({ ok: true, cues: [
      cue(1, 1000, 2500, "Café\n– déjà vu\nthird line"),
      cue(2, 60_500, 62_000, "1984"),
      cue(3, 120_000, 121_000, "No index"),
    ] });
  });
  test.each([
    ["", /empty/],
    ["hello there", /No caption times/],
    ["WEBVTT\n\n00:01.000 --> 00:02.000\nhi", /WebVTT/],
    ["1\n00:00:01,000 --> 00:00:xx,000\nhi", /Line 2/],
    ["1\n00:00:05,000 --> 00:00:04,000\nhi", /ends before it starts/],
    ["1\n00:75:05,000 --> 00:76:04,000\nhi", /Line 2/],
    ["1\n00:00:01,000 --> 00:00:02,000\n\n", /no text/],
    ["x".repeat(200_001), /too large/],
  ])("explains a bad file %#", (text, message) => {
    const r = parseSrt(text);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(message);
  });
});

describe("MP4 inspection", () => {
  const bytes = readFileSync("fixtures/Station.mp4");
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  test("reads the fixture", () => {
    const r = readMp4(buf);
    expect(r).toMatchObject({ ok: true, info: { videoCodec: "avc1", hasAudio: true } });
    if (r.ok) expect(Math.abs(r.info.durationMs - 15_917)).toBeLessThan(60);
  });
  test("rejects truncated, renamed and unsupported files", () => {
    expect(readMp4(buf.slice(0, 3000)).ok).toBe(false);
    expect(readMp4(new TextEncoder().encode("not a video at all").buffer as ArrayBuffer).ok).toBe(false);
    expect(readMp4(new ArrayBuffer(0)).ok).toBe(false);
    const info = { durationMs: 1000, videoCodec: "avc1", hasAudio: true };
    expect(mp4Problem(info, 5000)).toBeNull();
    expect(mp4Problem({ ...info, videoCodec: "hvc1" }, 5000)).toMatch(/H\.264/);
    expect(mp4Problem({ ...info, hasAudio: false }, 5000)).toMatch(/no audio/);
    expect(mp4Problem({ ...info, durationMs: 700_000 }, 600_000)).toMatch(/longer than 10/);
  });
});

describe("text", () => {
  test.each([
    ["twenty twenty-five", "2025"], ["nineteen eighty-four", "1984"], ["two thousand and six", "2006"],
    ["1,200 people", "twelve hundred people"], ["25th", "twenty fifth"], ["50%", "fifty percent"],
    ["$5", "five dollars"], ["We're", "we are"], ["can't", "cannot"], ["Don’t STOP!", "do not stop"],
    ["one hundred and five", "105"], ["3.5 miles", "3.5 mile"],
  ])("%s equals %s", (a, b) => expect(keys(a)).toEqual(keys(b)));
  test("drops sound cues, styling and speaker names", () => {
    expect(spokenText("<i>[door slams]</i> (sighs)")).toBe("");
    expect(spokenText("♪ la la la ♪")).toBe("");
    expect(spokenText("DR. LEE: Come {\\an8}in")).toBe("Come in");
    expect(spokenText("He said: wait")).toBe("He said: wait");
  });
});

describe("comparison", () => {
  test("matching pair is clear", () => {
    const r = compare(srt("Matching.srt"), STATION, 15_917);
    expect(r).toMatchObject({ verdict: "clear", findings: [], coverage: { captions: 4, matched: 4, unsure: 0 } });
  });
  test("other cut is flagged at the third caption, not in the shared opening", () => {
    const r = compare(srt("Other-cut.srt"), STATION, 15_917);
    expect(r.verdict).toBe("mismatch");
    expect(r.findings).toHaveLength(1);
    expect(r.findings[0]).toMatchObject({ cause: "replaced", start: 7530, cueIds: [3, 4] });
    expect(r.findings[0].resumes).toBeUndefined();
    expect(r.findings[0].heard).toContain("green truck");
  });
  test("a misheard name, punctuation or a number written differently is not a warning", () => {
    const words = speak([
      [0, 3000, "In twenty twenty five Shivon Murphy moved to Galway,"],
      [4000, 7000, "and she paid twelve hundred dollars for the boat"],
    ]);
    const r = compare([
      cue(1, 0, 3000, "In 2025, Siobhán Murphy moved to Galway"),
      cue(2, 4000, 7000, "and she paid $1,200 for the boat!"),
    ], words, 8000);
    expect(r.verdict).toBe("clear");
    const lone = compare([cue(1, 0, 3000, "Siobhán Ó Conaill")], speak([[0, 3000, "Shevawn O'Connell"]]), 4000);
    expect(lone.verdict).toBe("listen");
  });
  test("a condensed caption still matches", () => {
    const words = speak([[0, 6000, "So, um, what we basically ended up doing was we rebuilt the whole engine from scratch that winter"]]);
    expect(compare([cue(1, 0, 6000, "We rebuilt the engine that winter.")], words, 6500).verdict).toBe("clear");
  });
  test("silence, no recognised words and unclear speech never pass", () => {
    expect(compare(srt("Matching.srt"), [], 15_917)).toMatchObject({ verdict: "listen", coverage: { matched: 0 } });
    const onlyOpening = STATION.filter((w) => w.s < 7000);
    const partial = compare(srt("Matching.srt"), onlyOpening, 15_917);
    expect(partial.verdict).toBe("listen");
    expect(partial.findings[0]).toMatchObject({ cause: "listen", start: 7530 });
    const mumbled = compare(srt("Other-cut.srt"), STATION.map((w) => ({ ...w, c: w.s > 7000 ? 0.3 : 0.9 })), 15_917);
    expect(mumbled.verdict).toBe("listen");
  });
  test("one short contradicting caption asks for a listen instead of claiming proof", () => {
    const cues = srt("Matching.srt").slice(0, 3).concat(cue(4, 10_980, 13_655, "Maps of the harbor."));
    expect(compare(cues, STATION, 15_917).verdict).toBe("listen");
  });
  test("sound-only captions do not count as checked speech", () => {
    expect(compare([cue(1, 0, 2000, "[wind]")], [], 5000)).toMatchObject({ verdict: "listen", coverage: { captions: 0 } });
  });
  test("small drift is fine; a real shift says which way and how far", () => {
    const moved = (ms: number) => srt("Matching.srt").map((c) => ({ ...c, start: c.start + ms, end: c.end + ms }));
    expect(compare(moved(1200), STATION, 20_000).verdict).toBe("clear");
    const words = STATION.map((w) => ({ ...w, s: w.s + 9000, e: w.e + 9000 }));
    const r = compare(srt("Matching.srt"), words, 30_000);
    expect(r.verdict).toBe("mismatch");
    expect(r.findings[0]).toMatchObject({ cause: "timing", start: 0 });
    expect(Math.abs((r.findings[0].offset ?? 0) - 9000)).toBeLessThan(1000);
  });
  test.each([-4000, 3000, 4000, 5000, 7000])("a shift of %i ms is reported once, from the first caption it affects", (ms) => {
    const moved = srt("Matching.srt").map((c) => ({ ...c, start: c.start + 10_000 + ms, end: c.end + 10_000 + ms }));
    const words = STATION.map((w) => ({ ...w, s: w.s + 10_000, e: w.e + 10_000 }));
    const r = compare(moved, words, 60_000);
    expect(r.verdict).toBe("mismatch");
    expect(r.findings[0]).toMatchObject({ cause: "timing", start: 10_000 + ms, cueIds: [1, 2, 3, 4] });
    expect(r.findings).toHaveLength(1);
    expect(Math.abs(r.findings[0].offset! + ms)).toBeLessThan(800);
  });
  test("captions after the end and long uncaptioned speech are reported", () => {
    const late = [...srt("Matching.srt"), cue(5, 20_000, 22_000, "Thanks for watching the show")];
    expect(compare(late, STATION, 15_917).findings[0]).toMatchObject({ cause: "removed", start: 20_000 });
    const extra = [...STATION, ...speak([[20_000, 32_000, "and then nobody spoke for a while until the driver finally opened the heavy door again"]])];
    expect(compare(srt("Matching.srt"), extra, 33_000)).toMatchObject({
      verdict: "listen", findings: [{ cause: "listen", caption: "" }],
    });
  });
  test("unrelated recordings are flagged and the largest allowed input stays fast", { timeout: 30_000 }, () => {
    const vocab = "river engine window market teacher winter bridge orange signal garden captain ladder pocket silver thunder village".split(" ");
    const other = "guitar planet kitchen doctor forest budget camera island museum pepper rocket saddle tunnel violin walnut zebra".split(" ");
    const pick = (list: string[], n: number) => Array.from({ length: 6 }, (_, i) => list[(n * 7 + i * 5) % list.length]).join(" ");
    const words = speak(Array.from({ length: 1300 }, (_, i) => [i * 450, i * 450 + 440, pick(vocab, i)] as [number, number, string]));
    const cues = Array.from({ length: 1500 }, (_, i) => cue(i + 1, i * 390, i * 390 + 380, pick(other, i)));
    // The same few words over and over, as in a chant: slower, because every caption fits in many places.
    const chant = cues.map((c, i) => ({ ...c, text: pick(vocab, i) }));
    const began = performance.now();
    compare(chant, words, 600_000);
    const chantMs = performance.now() - began;
    // Best of three, so a busy computer doesn't fail the test but a slower comparison still does.
    let ms = Infinity;
    let r = compare(cues, words, 600_000);
    for (let i = 0; i < 3; i++) {
      const t = performance.now();
      r = compare(cues, words, 600_000);
      ms = Math.min(ms, performance.now() - t);
    }
    expect(r.findings).toMatchObject([{ cause: "different", start: 0 }]);
    console.log(`worst-case compare: ${ms.toFixed(0)} ms`);
    console.log(`repetitive compare: ${chantMs.toFixed(0)} ms`);
    expect(chantMs).toBeLessThan(6000);
    expect(ms).toBeLessThan(2000); // A check is given 90 seconds before it counts as stuck.
  });
});

describe("naming the cause", () => {
  // Original text, written for these tests. Each line lasts 3 seconds with a 1-second pause.
  const STORY = [
    "The lighthouse keeper polished every lamp before dusk", "A storm rolled over the northern cliffs that evening",
    "Fishing boats hurried back toward the narrow harbour", "Only the smallest one, Marigold, was still missing",
    "Children gathered blankets and carried soup downstairs", "Someone rang the chapel bell eleven times",
    "At midnight a faint green lantern appeared offshore", "Two brothers rowed out with ropes and whistles",
    "They found the skipper asleep beneath a broken mast", "By breakfast everybody was laughing about the soup",
    "The harbour committee later bought a stronger radio", "Marigold still carries that lantern every winter",
  ];
  const EXTRA = [
    "Meanwhile the bakery accountant argued about parking permits", "His spreadsheet contained seventeen impossible columns",
    "Nobody could explain the purple invoice from Denmark", "Eventually they ordered pizza and postponed the meeting",
  ];
  const at = (i: number) => i * 4000;
  const say = (texts: string[]): Word[] => speak(texts.map((t, i) => [at(i), at(i) + 3000, t]));
  const caps = (texts: string[]): Cue[] => texts.map((t, i) => cue(i + 1, at(i), at(i) + 3000, t));
  const longer = [...STORY.slice(0, 5), ...EXTRA, ...STORY.slice(5)];
  const near = (n: number | undefined, want: number, by = 1000) => expect(Math.abs((n ?? NaN) - want)).toBeLessThan(by);

  test("section added: stops, resumes, and says how early the rest is", () => {
    const r = compare(caps(STORY), say(longer), at(16));
    expect(r.findings).toMatchObject([{ cause: "added", start: at(5), cueIds: [] }]);
    near(r.findings[0].resumes, at(9));
    near(r.findings[0].offset, 16_000);
    expect(r.coverage.matched).toBe(5);
  });
  test("section removed: names the captions never spoken", () => {
    const r = compare(caps(longer), say(STORY), at(12));
    expect(r.findings).toMatchObject([{ cause: "removed", start: at(5), cueIds: [6, 7, 8, 9] }]);
    near(r.findings[0].resumes, at(5));
    near(r.findings[0].offset, -16_000);
  });
  test("section added or removed at the very start or end", () => {
    const intro = compare(caps(STORY), say([...EXTRA, ...STORY]), at(16));
    expect(intro.findings).toMatchObject([{ cause: "added", start: 0 }]);
    near(intro.findings[0].resumes, at(4));
    expect(compare(caps([...EXTRA, ...STORY]), say(STORY), at(12)).findings).toMatchObject([{ cause: "removed", start: 0, cueIds: [1, 2, 3, 4] }]);
    expect(compare(caps([...STORY, ...EXTRA]), say(STORY), at(12)).findings).toMatchObject([{ cause: "removed", start: at(12), cueIds: [13, 14, 15, 16] }]);
    // Extra speech after the last caption may only be missing captions.
    expect(compare(caps(STORY), say([...STORY, ...EXTRA]), at(16)).verdict).toBe("listen");
  });
  test("a silent section added is still an added section", () => {
    const words = say(STORY).map((w) => (w.s >= at(6) ? { ...w, s: w.s + 12_000, e: w.e + 12_000 } : w));
    const r = compare(caps(STORY), words, at(15));
    expect(r.findings).toMatchObject([{ cause: "added", start: at(6) }]);
    near(r.findings[0].offset, 12_000);
  });
  test("same length, different words, then matching again", () => {
    const swapped = [...STORY.slice(0, 4), ...EXTRA.slice(0, 3), ...STORY.slice(7)];
    const r = compare(caps(swapped), say(STORY), at(12));
    expect(r.findings).toMatchObject([{ cause: "replaced", start: at(4), cueIds: [5, 6, 7] }]);
    near(r.findings[0].resumes, at(7));
    expect(r.findings[0].offset).toBeUndefined();
  });
  test("two edits are two findings", () => {
    const both = [...STORY.slice(0, 3), ...EXTRA, ...STORY.slice(3, 7), ...STORY.slice(9)];
    const r = compare(caps(STORY), say(both), at(14));
    expect(r.findings).toMatchObject([{ cause: "added", start: at(3) }, { cause: "removed", start: at(7), cueIds: [8, 9] }]);
    near(r.findings[1].offset, 8000);
  });
  test.each([-8000, -2600, 2600, 30_000])("everything out by %i ms is one timing finding", (ms) => {
    const words = say(STORY).map((w) => ({ ...w, s: w.s + 40_000 + ms, e: w.e + 40_000 + ms }));
    const captions = caps(STORY).map((c) => ({ ...c, start: c.start + 40_000, end: c.end + 40_000 }));
    const r = compare(captions, words, 200_000);
    expect(r.findings).toMatchObject([{ cause: "timing", start: 40_000 }]);
    near(r.findings[0].offset, ms, 500);
    expect(r.findings[0].offsetEnd).toBeUndefined();
  });
  test("the wrong frame rate is timing that grows, not a pile of edits", () => {
    const long = Array.from({ length: 5 }, (_, k) => STORY.map((t, i) => `${t} ${EXTRA[(k + i) % 4].split(" ").slice(0, k + 1).join(" ")}`)).flat();
    const words = say(long).map((w) => ({ ...w, s: w.s * 1.0427, e: w.e * 1.0427 }));
    const r = compare(caps(long), words, at(64));
    expect(r.findings).toHaveLength(1);
    expect(r.findings[0].cause).toBe("timing");
    near(r.findings[0].offsetEnd, at(59) * 0.0427, 1500);
  });
  test("captions out of time are caught when the first one still fits, or the timing went wrong in small steps", () => {
    const words = say(STORY).map((w) => ({ ...w, s: w.s + 2000, e: w.e + 2000 }));
    const early = (by: (i: number) => number) =>
      STORY.map((t, i) => cue(i + 1, Math.max(0, at(i) + 2000 - by(i)), at(i) + 5000 - by(i), t));
    // Moving a whole file earlier leaves its first caption held at 00:00, where it can still pass for being in time.
    const held = compare(early(() => 3500), words, 60_000);
    expect(held).toMatchObject({ verdict: "mismatch", findings: [{ cause: "timing" }] });
    near(held.findings[0].offset, 3500);
    expect(held.findings).toHaveLength(1);
    // Each step is under two seconds, but together they aren't.
    const steps = compare(early((i) => (i < 6 ? 1500 : 3100)), words, 60_000);
    expect(steps).toMatchObject({ verdict: "mismatch", findings: [{ cause: "timing", cueIds: [7, 8, 9, 10, 11, 12] }] });
    // Hand-timed captions wander. That stays fine.
    expect(compare(early((i) => 900 + (i % 3) * 400 - 400), words, 60_000).verdict).toBe("clear");
  });
  test("a different video is named once", () => {
    expect(compare(caps([...EXTRA, ...EXTRA]), say(STORY), at(12)).findings).toMatchObject([{ cause: "different", start: 0 }]);
  });
  test("an edit seen through unclear or silent audio is not named", () => {
    const quiet = say(STORY).filter((w) => w.s < at(5));
    expect(compare(caps(STORY), quiet, at(12)).verdict).toBe("listen");
    const vague = say([...STORY.slice(0, 5), ...EXTRA]).map((w) => (w.s >= at(5) ? { ...w, c: 0.3 } : w));
    expect(compare(caps(STORY.slice(0, 9)), vague, at(9)).verdict).toBe("listen");
  });
});

test("knows which file addresses only work on this computer", () => {
  for (const url of ["http://127.0.0.1:3210/api/storage/x", "http://localhost:3210/x", "http://[::1]:3210/x"]) expect(isLocalAddress(url)).toBe(true);
  for (const url of ["https://happy-otter-123.convex.cloud/api/storage/x", "https://127.0.0.1.example.com/x"]) expect(isLocalAddress(url)).toBe(false);
});

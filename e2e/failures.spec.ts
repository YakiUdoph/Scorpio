// Everything here uses the SIMULATED speech service.
import { copyFileSync, readFileSync, statSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { LINES, wordsFrom } from "../tests/fake-provider.mjs";
import { audit, choose, fakeState, heading, live, MATCHING, OTHER, SAMPLE_WORDS, secretOf, setting, STATION } from "./helpers";

test.skip(live, "Failures are only forced on the simulated service.");
test.beforeEach(async () => { await fakeState("POST", {}); });
const media = (name: string) => `.e2e/media/${name}`;
const srt = (name: string, text: string | Buffer) => ({ name, mimeType: "application/x-subrip", buffer: Buffer.from(text as string) });

test("files that can't be checked are explained before anything is sent", async ({ page }) => {
  await page.goto("/");
  const alert = page.getByRole("alert").filter({ hasText: /\S/ });
  for (const [file, message] of [["hevc.mp4", /H\.264/], ["no-audio.mp4", /no audio track/], ["long.mp4", /longer than 10 minutes/], ["too-big.mp4", /larger than 50 MB/]] as const) {
    await page.getByLabel("Choose video").setInputFiles(media(file));
    await expect(alert).toHaveText(message);
  }
  await page.getByLabel("Choose video").setInputFiles({ name: "notes.mp4", mimeType: "video/mp4", buffer: Buffer.from("hello") });
  await expect(alert).toHaveText(/complete MP4/);
  for (const [file, message] of [
    [srt("a.srt", "1\n00:00:01,000 -> 00:00:02,000\nhi"), /No caption times/],
    [srt("b.srt", "1\n00:00:0x,000 --> 00:00:02,000\nhi"), /Line 2/],
    [srt("c.srt", "WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nhi"), /WebVTT/],
    [srt("d.srt", Buffer.from([0x31, 0x0a, 0xe9, 0x20, 0xff])), /UTF-8/],
  ] as const) {
    await page.getByLabel("Choose subtitles").setInputFiles(file);
    await expect(alert).toHaveText(message);
  }
  await expect(page.getByRole("button", { name: "Check subtitles" })).toBeDisabled();
  expect(await fakeState()).toMatchObject({ requests: 0, submits: 0 });
});

test("outage: honest message, no verdict, then recovers with one paid request", async ({ page }) => {
  await fakeState("POST", { next: { submit: [], poll: [], list: ["drop", 503, "drop"], delete: [] } });
  await choose(page, STATION, OTHER);
  await page.getByRole("button", { name: "Check subtitles" }).click();
  await expect(page.getByText(/can’t be reached right now/)).toBeVisible({ timeout: 45_000 });
  await expect(heading(page)).toHaveText("These subtitles haven’t been checked");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(heading(page)).toHaveText("Check 00:07", { timeout: 45_000 });
  expect((await fakeState()).submits).toBe(1);
});

test("refresh and replacement while listening; the old pairing never shows", async ({ page }) => {
  await fakeState("POST", { hold: true });
  await choose(page, STATION, OTHER);
  await page.getByRole("button", { name: "Check subtitles" }).click();
  await expect(heading(page)).toHaveText("Checking subtitles…");
  await page.reload();
  await expect(heading(page)).toHaveText("Checking subtitles…");
  await page.getByLabel("Replace subtitles").setInputFiles(MATCHING);
  await expect(page.getByTestId("subtitle-name")).toHaveText("Matching.srt");
  await fakeState("PATCH", { hold: false });
  await expect(heading(page)).toHaveText("No mismatch found in the speech checked", { timeout: 45_000 });
  expect((await fakeState()).submits).toBe(1);
  expect(audit(secretOf(page))!.checks.map((c) => c.state)).toEqual(["waiting", "done"]);
});

test("no recognised speech needs a listen", async ({ page }) => {
  await fakeState("POST", { words: [] });
  await choose(page, STATION, MATCHING);
  await page.getByRole("button", { name: "Check subtitles" }).click();
  await expect(heading(page)).toHaveText("Needs a listen", { timeout: 45_000 });
  await expect(page.getByText(/heard no clear speech in this video/)).toBeVisible();
  await page.screenshot({ path: "test-results/listen.png" });
});

test("a section added or removed is named, with where it stops and starts matching", async ({ page }) => {
  // The words are simulated; the video itself has no such edit.
  const say = (lines: [number, number, string][]) => fakeState("POST", { words: wordsFrom(lines) });
  await say([...LINES.slice(0, 2), [7000, 10_000, "Suddenly seven noisy geese crossed the frozen airfield."], [10_300, 12_550, LINES[2][2]], [13_750, 15_800, LINES[3][2]]]);
  await choose(page, STATION, MATCHING);
  await page.getByRole("button", { name: "Check subtitles" }).click();
  await expect(page.getByText("A section was added to the video")).toBeVisible({ timeout: 45_000 });
  await expect(page.locator(".when")).toHaveText(/Stops matching\s*00:07\s*Matches again\s*00:10, with captions 3 seconds early from there on/);
  await page.screenshot({ path: "test-results/added.png" });

  await say(LINES);
  await page.getByRole("button", { name: "Check another video" }).click();
  const [one, two, three, four] = readFileSync(MATCHING, "utf8").trim().split(/\r?\n\r?\n/);
  const later = (c: string) => c.replace(/00:00:(\d\d),/g, (_, s) => `00:00:${String(Number(s) + 5).padStart(2, "0")},`);
  const cut = "9\n00:00:07,000 --> 00:00:11,500\nSuddenly seven noisy geese crossed the frozen airfield";
  await page.getByLabel("Choose video").setInputFiles(STATION);
  await page.getByLabel("Choose subtitles").setInputFiles(srt("longer.srt", [one, two, cut, later(three), later(four)].join("\n\n")));
  await page.getByRole("button", { name: "Check subtitles" }).click();
  await expect(page.getByText("A section was removed from the video")).toBeVisible({ timeout: 45_000 });
  await expect(page.locator(".when")).toHaveText(/Matches again\s*00:07, with captions 5 seconds late from there on/);
});

test("the sample needs no files, names the removed section, and clears in one click", async ({ page }) => {
  await fakeState("PATCH", { words: SAMPLE_WORDS });
  await page.goto("/");
  await page.getByRole("button", { name: "Use our sample" }).click();
  await page.getByRole("button", { name: "Check subtitles" }).click();
  await expect(heading(page)).toHaveText("Check 00:07", { timeout: 45_000 });
  await expect(page.getByText("A section was removed from the video")).toBeVisible();
  await expect(page.locator(".when")).toHaveText(/Stops matching\s*00:07\s*Matches again\s*00:07, with captions 7 seconds late from there on/);
  await expect(page.getByRole("img", { name: /captions stop matching at 00:07/ })).toBeVisible();
  // Someone has checked it before, so with no allowance left it still works, and says why.
  setting("SCORPIO_DAILY_TRANSCRIPTIONS", "0");
  try {
    const { submits } = await fakeState();
    await page.getByRole("button", { name: "Check another video" }).click();
    await page.getByLabel("Choose video").setInputFiles(STATION);
    await page.getByLabel("Choose subtitles").setInputFiles(MATCHING);
    await page.getByRole("button", { name: "Check subtitles" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "reached its limit for new videos" })).toBeVisible({ timeout: 45_000 });
    // A slow connection: a quick click must wait for the sample, not send the earlier files again.
    await page.route("**/sample/*", async (route) => { await new Promise((r) => setTimeout(r, 1500)); await route.continue(); });
    await page.getByRole("button", { name: "Use our sample" }).click();
    await page.getByRole("button", { name: "Check subtitles" }).click();
    await expect(heading(page)).toHaveText("Check 00:07", { timeout: 45_000 });
    await expect(page.getByText("so nothing was sent this time")).toBeVisible();
    await page.getByRole("button", { name: "Play this part" }).click();
    await expect.poll(() => page.locator("video").evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(7);
    expect(await page.locator("video").evaluate((v: HTMLVideoElement) => new URL(v.currentSrc).pathname)).toBe("/sample/Short-film.mp4");
    await page.getByRole("button", { name: "Try the matching subtitles" }).click();
    await expect(heading(page)).toHaveText("No mismatch found in the speech checked", { timeout: 45_000 });
    await expect(page.getByRole("button", { name: "Try the matching subtitles" })).toHaveCount(0);
    await page.reload();
    await expect(heading(page)).toHaveText("No mismatch found in the speech checked");
    expect((await fakeState()).submits).toBe(submits);
  } finally {
    setting("SCORPIO_DAILY_TRANSCRIPTIONS", "1000");
  }
  for (const f of ["Short-film.mp4", "Earlier-cut.srt", "Matching.srt"]) {
    const served = await page.request.get(`/sample/${f}`);
    expect((await served.body()).equals(readFileSync(`public/sample/${f}`)), f).toBe(true);
  }
});

test("one click on the front page shows a caught mistake; its animation can be paused", async ({ page }) => {
  await fakeState("PATCH", { words: SAMPLE_WORDS });
  await page.goto("/");
  await page.getByRole("button", { name: "Pause" }).click();
  expect(await page.locator(".truck").evaluate((el) => getComputedStyle(el).animationPlayState)).toBe("paused");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "See it catch a mistake" }).click();
  await expect(heading(page)).toHaveText("Check 00:07", { timeout: 45_000 });
  await expect(page.getByText("A section was removed from the video")).toBeVisible();
});

test("double click, renamed files and shifted subtitles", async ({ page }) => {
  copyFileSync(STATION, media("holiday final v3.mp4"));
  await page.goto("/");
  await page.getByLabel("Choose video").setInputFiles(media("holiday final v3.mp4"));
  await page.getByLabel("Choose subtitles").setInputFiles(srt("whatever.srt", readFileSync(OTHER)));
  await page.getByRole("button", { name: "Check subtitles" }).dblclick();
  await expect(heading(page)).toHaveText("Check 00:07", { timeout: 45_000 });
  expect(audit(secretOf(page))!.checks).toHaveLength(1);
  const shifted = readFileSync(MATCHING, "utf8").replace(/00:00:(\d\d),/g, (_, s) => `00:00:${String(Number(s) + 4).padStart(2, "0")},`);
  await page.getByLabel("Replace subtitles").setInputFiles(srt("late.srt", shifted));
  await expect(page.getByText("The captions are 4 seconds late")).toBeVisible({ timeout: 45_000 });
  await page.getByLabel("Replace subtitles").setInputFiles(srt("broken.srt", "oops"));
  await expect(page.getByText(/No caption times found/)).toBeVisible();
  await expect(heading(page)).toHaveText("Check 00:04"); // The result still describes the pair on screen.
  expect((await fakeState()).submits).toBe(1);
});

test("a video close to the size limit can be opened whole from its address", async ({ page }) => {
  const size = statSync(media("large.mp4")).size;
  expect(size).toBeGreaterThan(35 * 1024 * 1024);
  expect(size).toBeLessThan(50 * 1024 * 1024);
  await choose(page, media("large.mp4"), OTHER);
  await page.getByRole("button", { name: "Check subtitles" }).click();
  await expect(heading(page)).toHaveText("Check 00:07", { timeout: 90_000 });
  expect((await fakeState()).fetchedBytes).toBe(size);
  await page.getByRole("button", { name: "Play this part" }).click();
  await expect.poll(() => page.locator("video").evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(6.4);
});

for (const [name, width, height] of [["phone", 360, 740], ["tablet", 768, 1024]] as const) {
  test(`${name}: nothing overflows and controls are large enough`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: true });
    const page = await context.newPage();
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    await choose(page, STATION, OTHER);
    expect(await fits()).toBe(true);
    await page.screenshot({ path: `test-results/${name}-start.png` });
    await page.getByRole("button", { name: "Check subtitles" }).click();
    await expect(heading(page)).toHaveText("Check 00:07", { timeout: 45_000 });
    expect(await fits()).toBe(true);
    for (const b of await page.getByRole("button").all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(43);
    await page.screenshot({ path: `test-results/${name}-result.png`, fullPage: true });
    await context.close();
  });
}

test("keyboard only", async ({ page }) => {
  const files = [STATION, OTHER];
  page.on("filechooser", (c) => c.setFiles(files.shift()!)); // Hooked before any key is pressed.
  await page.goto("/");
  const focused = () => page.evaluate(() => {
    const el = document.activeElement as HTMLElement;
    return el.closest("label")?.innerText || el.innerText || el.getAttribute("aria-label") || el.tagName;
  });
  for (const name of ["See it catch a mistake", "Check my own files", "Pause", "Choose video"]) {
    await page.keyboard.press("Tab");
    expect(await focused()).toBe(name);
  }
  await page.keyboard.press("Enter");
  await expect(page.getByText("Station.mp4")).toBeVisible();
  await page.keyboard.press("Tab");
  expect(await focused()).toBe("Choose subtitles");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Check subtitles" })).toBeEnabled();
  await page.keyboard.press("Tab");
  expect(await focused()).toBe("Check subtitles");
  await page.screenshot({ path: "test-results/keyboard.png" });
  await page.keyboard.press("Enter");
  await expect(heading(page)).toHaveText("Check 00:07", { timeout: 45_000 });
  expect(await focused()).toContain("Check 00:07"); // Focus moved to the result.
  await page.keyboard.press("Tab");
  expect(await focused()).toBe("Play this part");
  await page.keyboard.press("Enter");
  await expect.poll(() => page.locator("video").evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(6.4);
});

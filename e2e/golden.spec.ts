import { mkdirSync, writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { audit, choose, convexRun, fakeState, heading, live, MATCHING, OTHER, secretOf, STATION, WAIT } from "./helpers";

const CLEAR = "No mismatch found in the speech checked";

test(`wrong cut, replacement, two views, late result, deletion [${live ? "REAL AssemblyAI" : "SIMULATED speech service"}]`, async ({ page, browser }) => {
  if (!live) await fakeState("POST", {});
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

  await choose(page, STATION, OTHER);
  const t0 = Date.now();
  await page.getByRole("button", { name: "Check subtitles" }).click();
  await expect(heading(page)).toHaveText("Check 00:07", { timeout: WAIT });
  const firstCheckMs = Date.now() - t0;
  await expect(page.getByText("The video says something else here")).toBeVisible();
  await expect(page.locator(".when")).toHaveText(/Stops matching\s*00:07\s*Matches again\s*Not again in this video/);
  await expect(page.locator(".evidence dd").first()).toHaveText("The ferry left the island before noon.");
  const heard = await page.locator(".evidence dd").nth(1).innerText();
  expect(heard.toLowerCase()).toContain("truck");

  // A second view of the same private check.
  const second = await page.context().newPage();
  await second.goto(page.url());
  await expect(heading(second)).toHaveText("Check 00:07");

  // The button really moves and plays the video, starting just before the caption.
  const state = () => page.locator("video").evaluate((v: HTMLVideoElement) => ({
    at: v.currentTime, paused: v.paused, showing: Array.from(v.textTracks[0].activeCues ?? [], (c) => (c as VTTCue).text),
  }));
  expect((await state()).at).toBe(0);
  await page.getByRole("button", { name: "Play this part" }).click();
  await expect.poll(async () => (await state()).at).toBeGreaterThan(6.4);
  const began = await state();
  expect(began.at).toBeLessThan(7.6);
  expect(began.paused).toBe(false);
  await expect.poll(async () => (await state()).showing.join()).toContain("ferry");
  await page.screenshot({ path: `test-results/mismatch-${live ? "live" : "simulated"}.png` });
  await expect.poll(async () => (await state()).paused, { timeout: 15_000 }).toBe(true);
  const ended = (await state()).at;
  expect(ended).toBeGreaterThan(9.9);
  expect(ended).toBeLessThan(11.5);

  // Replace the subtitles in one view. Both views change.
  const t1 = Date.now();
  await page.getByLabel("Replace subtitles").setInputFiles(MATCHING);
  await expect(heading(page)).toHaveText(CLEAR, { timeout: WAIT });
  const secondCheckMs = Date.now() - t1;
  await expect(heading(second)).toHaveText(CLEAR);
  for (const p of [page, second]) await expect(p.getByTestId("subtitle-name")).toHaveText("Matching.srt");
  await second.screenshot({ path: `test-results/second-view-${live ? "live" : "simulated"}.png` });

  const secret = secretOf(page);
  const before = audit(secret)!;
  expect(before.videos).toHaveLength(1);
  expect(before.videos[0].transcriptionRequests).toBe(1);
  expect(before.checks.map((c) => c.verdict)).toEqual(["mismatch", "clear"]);

  // Run the first check again so its result is written after the second one.
  convexRun("jobs:runCheck", { revisionId: before.checks[0].id });
  const after = audit(secret)!;
  expect(after.checks[0].finishedAt!).toBeGreaterThan(after.checks[1].finishedAt!);
  expect(after.checks[1].active).toBe(true);
  for (const p of [page, second]) {
    await expect(heading(p)).toHaveText(CLEAR);
    await p.reload();
    await expect(heading(p)).toHaveText(CLEAR);
  }

  // Someone without the link sees nothing.
  const stranger = await browser.newPage();
  await stranger.goto(`${process.env.BASE_URL}/#check=${"z".repeat(43)}`);
  await expect(heading(stranger)).toHaveText("This check has been deleted or has expired");
  await stranger.close();

  // Delete in one view. Both views lose it and the video address stops working.
  const src = (await page.locator("video").getAttribute("src"))!;
  expect((await fetch(src)).status).toBe(200);
  await expect.poll(() => audit(secret)?.pendingProviderDeletions, { timeout: 60_000 }).toBe(0);
  await page.getByRole("button", { name: "Delete this check" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  for (const p of [page, second]) await expect(heading(p)).toHaveText("This check has been deleted or has expired");
  await expect.poll(async () => (await fetch(src)).status).toBe(404);
  expect(errors).toEqual([]);

  mkdirSync("evidence", { recursive: true });
  writeFileSync(`evidence/golden-${live ? "live" : "simulated"}.json`, JSON.stringify({
    speechService: live ? "real AssemblyAI" : "SIMULATED, proves nothing about AssemblyAI",
    at: new Date().toISOString(), inputs: [STATION, OTHER, MATCHING],
    firstCheckMs, secondCheckMs, heardAtFirstMismatch: heard, playback: { began: began.at, ended },
    videos: after.videos, checks: after.checks.map(({ id: _id, ...c }) => c), providerCopyDeleted: true,
  }, null, 2) + "\n");
});

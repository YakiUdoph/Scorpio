# Foundation report, 27 December 2026

**FOUNDATION STATUS: PASS.** The owner's live run passed on the Convex cloud development deployment with real AssemblyAI on 24 December 2026. Scorpio is **not finished**: it scores 75 out of 100, and the bar is 90.

## What the live test really shows

Evidence: `evidence/golden-live-us.json`, run on 24 December against AssemblyAI's US server. The checks are in `e2e/golden.spec.ts`.

| Claim | What was observed | Limit |
|---|---|---|
| Real speech service | Model `assemblyai-stt-3-7` heard "The green truck arrived at the north gate" where the caption mentions a ferry | One 16-second clip with a synthetic voice |
| One transcription for two checks | One video, one request, two checks (mismatch, then clear). The first took 9.5 s, the second 0.5 s | This is Scorpio's own count. AssemblyAI's usage page was not compared |
| Late result ignored | An older result was saved 7.4 s after the newer one, and neither tab changed | **Forced.** The test ran the first comparison again after the second had finished. It was not a natural race, and AssemblyAI itself did not answer late |
| Playback | Started at 6.5 s, stopped at 10.8 s | Desktop Chrome |
| Deletion | The video's address stopped working, and AssemblyAI accepted the request to delete its copy | We can't look inside AssemblyAI to confirm |

## What was tested

| What | Speech service | Result | Evidence |
|---|---|---|---|
| Real Convex backend (local deployment 2026-12-21): schema, file storage, scheduling, live queries, rate limiter | none | PASS | every row below ran on it |
| Fixture sent to the real AssemblyAI endpoint with a deliberately invalid key | **real** | PASS: refused in 4.1 s, plain message, no verdict, 0 transcription requests | `evidence/refused-key-live.json`, recorded before the switch to file addresses. The new first request, a job lookup, also gets a 401 from the real service with an invalid key |
| Wrong captions → play 00:07 → matching captions, two views, late result, refresh, stranger, delete | simulated | PASS in Chrome | `evidence/golden-simulated.json`, `e2e/golden.spec.ts` |
| The same path with real transcription, US server | **real** | PASS, 43.3 s | `evidence/golden-live-us.json` |
| The same path after moving to the EU server, 27 December | **real** | PASS, first and only run. One request, first check 11.9 s, second 1.8 s | `evidence/golden-live.json` |
| Naming the cause, visitor limits, one-click sample | simulated | PASS | `tests/lib.test.ts`, `tests/backend.test.ts`, `e2e/failures.spec.ts` |
| 34 labelled pairs, US server | **real** | 18 of 18 wrong files caught, 0 false alarms on 14 right files, 1 unsure | `evidence/labelled-assemblyai-all.json` |
| The same 34 pairs | local Whisper | 18 of 18 caught, 0 false alarms, 2 unsure | `evidence/labelled-local-whisper-*.json` |
| Sample with no allowance left | simulated | PASS: uses saved words, sends nothing, says so on screen | `tests/backend.test.ts`, `e2e/failures.spec.ts` |
| Outage, 401, 429, 5xx, dropped answer, slow job, job error, no speech, partial speech | simulated | PASS | `tests/backend.test.ts`, `e2e/failures.spec.ts` |
| Comparer on real recognition mistakes | local Whisper, not AssemblyAI | PASS on 6 synthetic clips | `tests/recorded.test.ts` |

Playback in the golden path started at 6.6 s for a caption at 7.53 s and stopped at 10.7 s. In the late-result test, the first check's result was written 5.9 s after the second's, and neither view changed, including after a refresh.

## What failed, and what changed

- Captions running 3 s late were reported as matching. The comparer now measures when each caption's words are spoken. Shifts of 2.5 s or more are caught; 1.5 s or less is tolerated on purpose.
- A caption opening with small words was wrongly called shifted when all captions were 1.5 s early. It now allows for those words.
- Two test assertions passed no matter what, because this Vitest version accepts a bare regex in `toMatchObject`. They now use `stringMatching`.
- A video's Convex address stays the same between tries, so after a failed job a new request could have been matched to the old one. Failed jobs are now ignored.
- If AssemblyAI couldn't be asked about an earlier lost request, trying again could have paid twice. Scorpio now stops and says it isn't sure.
- The speed test failed now and then on a busy computer. It now takes the best of three runs, with a 2-second limit.
- `convex dev --start "next dev"` never showed the page here. `scripts/dev.mjs` starts the two separately.
- After causes were added: a section replaced in the middle was reported as fine, and very repetitive speech took 7 s to compare. Both are fixed and tested.
- In the first run on the tuning pairs, a paraphrase raised a false alarm and a slow frame-rate slip was missed. Both rules were changed before the unseen pairs were opened.

## Matching: what is known

14 recordings, 34 pairs, 12.84 minutes. The rules for scoring were written before any result was seen. The matching code was frozen before the unseen half was first scored, on 24 December, and has not changed since. Its fingerprint is in every result file.

| Speech heard by | Group | Wrong files caught | Missed | Right files passed | False alarms | Unsure |
|---|---|---|---|---|---|---|
| **AssemblyAI** (US server), 27 Dec, first and only run | Tuning | 9 of 9 | 0 | 6 of 7 | 0 | 1 |
| | Unseen | 9 of 9 | 0 | 7 of 7 | 0 | 0 |
| Local Whisper, 24 Dec | Tuning | 9 of 9 | 0 | 6 of 7 | 0 | 1 |
| | Unseen | 9 of 9 | 0 | 6 of 7 | 0 | 1 |

Each group also has one pair with no speech. All of those correctly got "Needs a listen".

With AssemblyAI, by kind of speech: real people 12 of 12 caught and 6 of 6 passed; synthetic voices 6 of 6 caught, 7 of 8 passed, 1 unsure. The unsure pair is a paraphrase. Every caught pair had the right cause, stop, resume and size, within the tolerances in `scripts/labelled/score.ts`.

**These counts don't predict how it does on real files.** We made the edits, both halves have the same kinds of edit, and the people are reading books aloud with no music or overlap. 9 of 9 on the unseen half still leaves room for a real miss rate of up to about 28% (95% confidence). The tuning was done with Whisper's words, so AssemblyAI's words were new to the code, but the pairs were not.

Known misses: one wrong word inside an otherwise matching caption; drift under about 2 s; speech under 8 s with no captions.

## Cost and limits

| Run | Requests | Audio | Listed price |
|---|---|---|---|
| Live browser test, 24 December | 1 | 16 seconds | about $0.001 |
| Labelled test, 27 December | 14 | 12.84 minutes (770 seconds) | about $0.045 |
| Live browser test on the EU server, 27 December | 1 | 16 seconds | about $0.001 |
| Checks on the public site, 27 December | 2 | 78 seconds | about $0.005 |

These are Scorpio's own counts, not AssemblyAI's. Default limits: 8 new videos a day per visitor, 5 a day per check, 40 videos or 400 MB a day and 300 MB in 31 days for everyone.

## Score: 75 out of 100. The bar for "finished" is 90

Scored on the owner's own checklist, not the event's. Up from 72: one point for the labelled run on AssemblyAI and two for a working public site. The weakest parts are no outside testers and no proof of demand.

**Against tools outside the event**, from their own documentation; none was run against Scorpio:

- **m314ss** asks the same question. It already finds where another cut parts, and repairs it. Its published test covers [893 titles](https://github.com/m314dev/m314ss/blob/818601ff4956cf8b34e52ef8b291a0bc125524ce/README.md?plain=1#L216); ours covers 34 short pairs. It works from timing alone, so it can't show what was said or notice replaced words with the same timing.
- **submatch** compares words, reports pass, drift, fail or unsure, and ranks many files. It samples parts of the video and doesn't say what changed or where.
- **alass** repairs timing across cuts and assumes the file is the right one.
- **Nexidia QC** checked caption words for broadcasters and showed errors in a player. It is the closest commercial precedent. We couldn't tell whether it is still sold.

What is left for Scorpio: plain named causes, stop and resume times, and hearing the exact place, on a web page with nothing to install. That is useful, but it is packaging more than invention, so it earns little for being different.

**Against the gallery:** on 27 December 2026 it listed 146 entries, 84 of them in Week 2. None describes checking subtitles against a video.

**Decision: worth entering, not finished.**

Reaching 90 needs evidence from real users, not more features. That is also why several subtitle files against one video was not built.

## Production readiness

| Check | Status |
|---|---|
| Secrets out of Git and the browser bundle | PASS: key read only in `convex/provider.ts`; `.env*`, `private/` and `.convex/` ignored |
| Access enforced on the server, tested across checks | PASS (automated) |
| Input limits, rate limits, timeouts, bounded retries | PASS (automated) |
| Hard spending limit at AssemblyAI | NOT VERIFIED: owner to check the dashboard |
| Real end-to-end flow | PASS on the cloud development deployment |
| Deletion and 24-hour expiry in Scorpio | PASS (automated, simulated clock for expiry) |
| Deletion at AssemblyAI | PASS: the real service accepted the request |
| Limits per visitor | PASS, automated and on the public site, where the limit was set to 2 for the check and then back to 4 |
| Phone and tablet width, keyboard | PASS in desktop Chrome. Real Android device, Safari and Firefox: NOT VERIFIED |
| Screen reader, measured contrast, throttled load time | NOT VERIFIED |
| Error monitoring | NOT VERIFIED: only Convex logs exist |
| Backup and restore | NOT APPLICABLE: checks are temporary and deleted after 24 hours |
| Public release | PASS: https://scorpio-subtitles.vercel.app, checked in a fresh browser on 27 December. First check of the sample 10.8 s, a 62-second upload 11.6 s. The redesign was checked there the same day with the sample's saved words, 2 to 3 s |
| Rollback, social preview, support contact | NOT VERIFIED |
| Sign-in, payments, email, analytics | NOT APPLICABLE: not in the product |

Released as a public test site. The items marked NOT VERIFIED are still open.

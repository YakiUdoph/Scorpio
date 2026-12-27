# Status at transfer — 23 December 2026
This is a planning and validation handoff, created before Scorpio application development. No Scorpio app, public repository, deployment, sponsor API call or automated end-to-end pass is claimed.

Before development, one video was compared by hand with two subtitle files, using local speech recognition. It was not an accuracy test, and no private material is in this repository.

During handoff preparation a separate original short synthetic-voice test clip and two authored SRTs were generated. Their cue times and media decoding were checked. These are controlled inputs; they have not passed a live Scorpio run. Provider access, deployment, real job reuse, synchronization, auth, matching performance, independent user validation and prize outcome remain unverified.

Append entries with date, task, exact command or action, inputs, observed output, failures, evidence location and next step. Do not move unfinished items to done on the strength of this handoff.

## 24 December 2026: foundation
Task: Foundation A, B and C. All work was local. Nothing was committed, pushed, published, submitted or paid for.

- The project folder was empty. The handoff was copied in from the extracted ZIP in Downloads; the ten files also attached to the chat were identical to it. `private/` was ignored from the start.
- Read all governance files, `references/ACCEPTANCE.md` and the full playbook, including its production-readiness appendix. Installed the organizer's three Markdown files in `.claude/skills/buildbreak`. Rechecked rules, gallery and prize list on the official site.
- `npx convex dev`: a real Convex backend runs locally without an account. Convex and Next.js added their own marked blocks to `AGENTS.md`; the original text above them is unchanged.
- `npm test`: 72 passed. The speech service is simulated in the backend tests.
- `npm run test:e2e`: 10 passed in desktop Chrome, simulated speech service. Includes a file over 35 MB, phone and tablet widths and keyboard only.
- Real AssemblyAI endpoint with an invalid key: refused, handled, 0 transcription requests (`evidence/refused-key-live.json`).
- Local Whisper calibration on original synthetic narration (`scripts/calibrate/make.py`). Not AssemblyAI. The comparer was tuned on it.
- Clean copy of the publishable files: `npm ci`, type check, 72 tests and production build all passed.
- Failures found and fixed are listed in FOUNDATION.md.

Blocked: `ASSEMBLYAI_API_KEY` is not set, so no real transcription has run. Next step: the owner sets the key, then `npm run test:live`, then rescore.

## 24 December 2026, later: the video goes to AssemblyAI by address
Request: finish the live test, sending AssemblyAI a file URL instead of loading the video into Convex memory.

- `convex/provider.ts` now sends the Convex file address. The server reads only the MP4 header, by ranged requests. A test with a 20 MB file read less than 64 KB.
- `npm test`: 78 passed. `npm run typecheck`: pass. `npm run test:e2e`: 10 passed on a new database. The speech service is simulated; in the browser tests it opened the video from its address without signing in, including a file over 35 MB.
- Real local Convex backend with a dummy key: "This copy of Scorpio runs on one computer, so the speech service can't open the video. Nothing was sent or charged." 0 transcription requests. The dummy key was removed.
- Real AssemblyAI job lookup with an invalid key: 401, as expected.
- `npm run test:live`: did not run. It stopped because the deployment is local. No key is set either.
- Compared Scorpio with m314ss, submatch, alass, Nexidia QC, Verifyarr and subtitle-checker from their own documentation. Differentiation lowered from 7 to 5, total 65.

Not started, because the live test has not passed: cause naming, several SRT files, the labelled test, and the PRD and ACCEPTANCE updates.

Blocked on the owner: `npx convex login`, a cloud development deployment, then the key. Commands are in README.md.

## 24 December 2026, evening: the live test passed
The owner linked a Convex cloud development deployment, set the key and ran `npm run test:live`: 1 passed, 43.3 s. Evidence: `evidence/golden-live-us.json`.

What the test checks, read from `e2e/golden.spec.ts`:
- The real model was used (`assemblyai-stt-3-7`), and it heard "The green truck arrived at the north gate" where the caption mentions a ferry.
- Scorpio's own record shows one video, one transcription request and two checks, a mismatch then clear. This is Scorpio's counter. AssemblyAI's own usage page was not checked.
- "Play this part" moved the video to 6.5 s and stopped it at 10.8 s.
- Both tabs changed after one of them replaced the subtitles, and both kept the new result after a refresh.
- **The late result was forced, not natural.** After the second check finished, the test ran the first comparison again through an operator command. Its result was saved 7.4 s after the second one and neither tab changed.
- An address with the wrong secret showed nothing. Deleting removed the video: its address returned 404. AssemblyAI accepted the request to delete its copy.

What it does not show: accuracy (one 16-second clip with a synthetic voice), a late answer from AssemblyAI itself, a real phone, or any outside user.

## 24 December 2026, night: causes, labelled rehearsal, limits, test site plan
All local. Nothing was committed, pushed, deployed to production, submitted or paid for. No audio was sent to AssemblyAI.

- **2a.** Causes, and stop and resume times. `npm test`: 94 passed. `npm run test:e2e`: 12 passed, simulated speech service.
- **2b, rehearsal.** `npm run labelled -- local-whisper tuning save`, then `unseen save`, once. Both used the same frozen comparer (SHA-256 starts `dabfad83`). Tuning: 9 of 9 caught, 6 passed, 1 unsure, 1 without speech. Unseen: the same counts. No misses and no false alarms. Unsure: a paraphrase and a very noisy recording.
- The first tuning run was worse: 8 of 9 caught, one with the wrong cause, 1 false alarm and 2 unsure. One of its pairs was built badly: moving captions 6 s earlier dropped the first ones. That recording was given a 7 s lead-in, and its twin in the unseen half was too, before the unseen half was scored.
- `scripts/labelled/listen_assemblyai.mjs` can run the same recordings through the real service. Dry run: 14 recordings, 12.84 minutes, about $0.045. It sends nothing without `--yes`, and has not been run with it.
- **3.** Limits per visitor, 50 MB per video, video deleted with its check and after 24 hours (automated tests).
- **4.** Files that could be published were checked for private details.
- **6.** Test site plan written, kept outside the repository. The files `.vercelignore` allows were copied to an empty folder and built there without anything else.
- **2c** not built.
- Score 72 out of 100. Bar 90.

## 27 December 2026: labelled test on AssemblyAI, and the sample made to last
The owner approved sending the 14 labelled recordings to AssemblyAI. Nothing was deployed to production, committed, pushed or submitted.

- **Sources checked first.** 6 recordings from LibriSpeech dev-clean-2, labelled CC BY 4.0 at openslr.org/31. 6 are our own scripts read by Flite voices, whose licence allows any use. 2 are tones made for the test. All 14 were used.
- **Frozen before the run.** Comparer SHA-256 `dabfad83…`, the same as on 24 December, and the same after the run.
- **Run.** 11:33 to 11:36 UTC, model `assemblyai-stt-3-7`, 14 requests, 12.84 minutes (770.45 seconds). The visitor limit on the development deployment was raised to 20 for this and then returned to its default of 8. All checks, videos and transcripts were deleted afterwards; the tables are empty.
- **Result, scored once.** 18 of 18 wrong files caught, 0 missed, 0 false alarms on 14 right files, 1 unsure (a paraphrase, tuning half), 2 pairs without speech correctly sent to "Needs a listen". Unseen half: 9 of 9 caught, 7 of 7 passed. `evidence/labelled-assemblyai-all.json`.
- **Sample.** Works from saved words when the limits are reached, and says so. Its video (126 KB) is served by the page, not by Convex.
- **Limits.** New limit of 300 MB in 31 days for everyone.
- `npm test`: 96 passed. `npm run test:e2e`: 12 passed, simulated speech service.
- Score 73 out of 100. Bar 90.

## 27 December 2026, later: AssemblyAI's EU server
AssemblyAI says it doesn't train its models on files sent to its EU servers, and that free accounts can't opt out any other way. The owner asked for the change.

- Every request (look up, send, ask, delete) goes to `https://api.eu.assemblyai.com`. The backend tests fail if any request goes elsewhere. The matching code did not change: comparer SHA-256 `dabfad83…`.
- `npm test`: 96 passed. `npm run test:e2e`: 12 passed, simulated speech service.
- `npm run test:live`, once, 12:15 to 12:19 UTC: 1 passed. The EU server accepted the key and `assemblyai-stt-3-7`. One request for two checks. `evidence/golden-live.json`. The 24 December result is kept as `evidence/golden-live-us.json`.
- The 14-recording labelled test used the US server and was not repeated.

## 27 December 2026: public release
The owner approved the deployment, the first commit and the push. Submitting the entry is left to the owner.

- Convex production and Vercel deployed. Address: https://scorpio-subtitles.vercel.app
- The first page deployment answered 404: the Vercel project had no framework set, so only `public/` was served. Set to Next.js and deployed again.
- **Fresh browser, public site:** sample heard by AssemblyAI in 10.8 s, "Check 00:07". Sample again from saved words, with the note on screen and the video from the page's own address. "Play this part" played. A 62-second recording with a section removed: "Check 00:32", right cause, 11.6 s. Replacement subtitles: no mismatch found. Delete: the video's address went from 200 to 404.
- **Visitor limit:** set to 2 for the check. The third new video was refused with a plain message. Then set back to 4.
- **Bug found there:** pressing "Check subtitles" while the sample was loading sent the earlier files again. Fixed with a browser test, deployed, and the check passed at phone size (desktop Chrome, not a real phone).
- After the fix: `npm test` 96 passed, `npm run test:e2e` 12 passed, simulated speech service.
- Score 75 out of 100. Bar 90.

## 27 December 2026, after the entry was sent: a first sample that was dropped
The owner asked for a sample that shows a removed section, and a button that swaps in the matching subtitles. The first version used a new 32-second LibriSpeech clip.

- **Tried on the public site, 13:37 UTC: failed.** The limit for one visitor refused the new video, because earlier checks from the same network had used that day's 4. Nothing reached AssemblyAI. The page was put back to the previous version by 13:41 UTC. The limits and their counts were not changed.
- The owner dropped that clip and supplied a redesign. The clip was never committed.

## 27 December 2026: redesign released
The owner supplied new page files, a redrawn `Station.mp4` and subtitles from an earlier cut. The matching code did not change: comparer SHA-256 `dabfad83…`.

- The redrawn film has the same audio track as the old one (MD5 `86eecc54…`), so the words AssemblyAI heard in the old film still apply. Nothing was sent to AssemblyAI.
- Before deploying, on the public site: the old sample, then "Replace subtitles" with `Earlier-cut.srt`. "Check 00:07", "A section was removed from the video", captions 7 seconds late from there on.
- `npm run typecheck` and `npm run build`: passed. `npm test`: 99 passed. `npm run test:e2e`: 13 passed, simulated speech service. No sideways scrolling at 1280, 412 and 360 pixels wide.
- **Fresh browser, public site, desktop and phone size, 14:23 UTC:** "See it catch a mistake" gave "Check 00:07" in 2.8 s and 2.0 s, from saved words. "Play this part", "Try the matching subtitles" and deletion passed. No uploads and no browser errors. Desktop Chrome, not a real phone.
- After the earlier rollback, Vercel kept the public address on the old page until the new build was promoted.
- Not rescored. Last score 75 out of 100. Bar 90.

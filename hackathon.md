# Hackathon log

- **Project:** Scorpio
- **Event:** Build Break
- **What it does:** Checks whether a subtitle file belongs to a video by comparing its captions with the words spoken, says what changed, and plays the first place they part.
- **Live app:** https://scorpio-subtitles.vercel.app
- **Repo:** https://github.com/YakiUdoph/Scorpio
- **Frontend:** Vercel
- **Convex deployment:** https://kindhearted-sandpiper-391.convex.cloud
- **Components:** @convex-dev/rate-limiter
- **Partner stack:** convex, assemblyai
- **Convex features:** schema, tables, indexes, queries, mutations, actions, crons, scheduled functions, file storage, realtime queries, registered component
- **Auth:** none (no accounts: each check opens only with the 256-bit secret in its private link)
- **AI models:** assemblyai-stt-3-7
- **Started:** 2026-12-24T13:48:30Z
- **Last updated:** 2026-12-27T15:48:00Z

## Partner evidence

- **Convex:** the whole backend. File storage holds the private videos, scheduled functions run each job with its timeouts and retries, mutations keep one active check, and live queries update every open view. The rate limiter component protects the public site, and every check deletes itself after 24 hours (`convex/schema.ts`, `convex/reviews.ts`, `convex/jobs.ts`, `convex/crons.ts`, `convex/convex.config.ts`, `convex/lib/usage.ts`, `app/checker.tsx`)
- **AssemblyAI:** turns the video's speech into timed words with a confidence for each. The times place every caption, and the confidence decides when to say "Needs a listen". Scorpio looks for an earlier job before paying for one, and deletes AssemblyAI's copy afterwards (`convex/assemblyai.ts`). Real results: `evidence/golden-live.json` and `evidence/labelled-assemblyai-all.json`

## For judges

- **Try it:** open the live app and press "See it catch a mistake". It needs no files and no account.
- **What it measured:** on 34 labelled pairs heard by AssemblyAI, it caught 18 of 18 wrong subtitle files, with no false alarms on 14 right ones and 1 marked unsure. We made the edits ourselves, so this doesn't show how often it is wrong on real files.
- **Recompute that:** `npm ci`, then `npm run verify`. No keys needed.
- **More:** `docs/ARCHITECTURE.md` (how it works), `docs/EVIDENCE.md` (what was real, what was simulated, what failed), `docs/SIMILAR-TOOLS.md` (who did this before).
- **Not done yet:** a test by an independent editor, a real phone, Safari, Firefox and a screen reader.

## Log

### 2026-12-24 - working tree
Built the one-screen foundation from an empty folder. A video and an SRT file go
in; the first caption that doesn't fit the speech comes out with a button to play
it. Replacing the subtitles reuses the stored words, both open views change, and
a late result for the old file stays with the old file (`convex/reviews.ts`,
`convex/jobs.ts`, `convex/lib/compare.ts`, `app/checker.tsx`). 72 automated tests
and 10 Chrome tests pass with a simulated speech service. Not yet done: a real
AssemblyAI transcription, a deployment and a test by an independent editor.

### 2026-12-24 - working tree, later
AssemblyAI now gets the address of the video in Convex storage, and the server
reads only the file's header (`convex/assemblyai.ts`, `convex/lib/mp4.ts`). Every
paid request is preceded by a free check for an existing job. 78 automated tests
and 10 Chrome tests pass with a simulated speech service. The README now compares
Scorpio with earlier tools that answer the same question. The real transcription
still hasn't run: it needs a Convex cloud deployment and an AssemblyAI key.

### 2026-12-24 - working tree, evening
The main path passed in Chrome with real AssemblyAI (`assemblyai-stt-3-7`) on a
Convex cloud development deployment: one 16-second clip with a synthetic voice,
one transcription request for two checks (`evidence/golden-live-us.json`). The late
result in that test was forced by running the first comparison again; it was not
a natural race.

Scorpio now says what changed: a section added, removed or replaced, captions
early or late, a different video, or "Needs a listen". It also shows where the
subtitles stop matching and match again (`convex/lib/match/`, `app/result.tsx`).
Limits per visitor and a one-click sample were added (`convex/lib/usage.ts`,
`app/checker.tsx`).

A labelled test of 34 pairs caught 18 of 18 wrong subtitle files, with no false
alarms on 14 right ones, 2 of which got "Needs a listen". The other 2 pairs had no
speech, and also got "Needs a listen". 17 pairs were kept aside until tuning had
stopped. The speech was recognised by a local Whisper model, not AssemblyAI, and we
made the edits ourselves (`evidence/labelled-local-whisper-unseen.json`). 94
automated tests and 12 Chrome tests pass with a simulated speech service. Not yet
done: the labelled test on AssemblyAI, a public site and a test by an independent
editor.

### 2026-12-27 - working tree
The labelled test ran on real AssemblyAI, once, with the matching code frozen since
24 December: 14 recordings, 12.84 minutes. It caught 18 of 18 wrong subtitle files,
with no false alarms on 14 right ones, 1 of which got "Needs a listen". Both pairs
without speech got "Needs a listen" too (`evidence/labelled-assemblyai-all.json`).
The test is small and we made the edits ourselves, so it doesn't show how often
Scorpio is wrong on real files.

The one-click sample now keeps working when the daily limit is reached. It reuses
the words AssemblyAI heard the first time, and says so on screen
(`convex/lib/sample.ts`). A limit on total video size over 31 days was added
(`convex/lib/usage.ts`). 96 automated tests and 12 Chrome tests pass with a
simulated speech service. Not yet done: a public site and a test by an independent
editor.

### 2026-12-27 - 77d78de
Every AssemblyAI request now goes to its EU server (`convex/assemblyai.ts`). The live
browser test passed there on its first run (`evidence/golden-live.json`). The
labelled test above used the US server and was not repeated.

First release. Scorpio is online at https://scorpio-subtitles.vercel.app, with a Convex production
deployment behind it. Checked in a fresh browser on the public site: the sample, one
62-second upload with a section removed (named correctly, at 00:32), replacing the
subtitles, deleting the check and its video, and the limit for one visitor. The
check found one bug: a quick click could send the earlier files again while the
sample was loading. It is fixed, with a test (`app/checker.tsx`,
`e2e/failures.spec.ts`). Not yet done: a test by an independent editor.

### 2026-12-27 - 18c8df9
Redesign. The front page now acts out the mistake Scorpio finds, and "See it catch a mistake"
runs the sample in one click. The sample says "A section was removed from the video",
with where the captions stop matching and match again. "Try the matching subtitles"
swaps in the right file without a download. After a check, the video and subtitles sit
on one time line (`app/scene.tsx`, `app/lanes.tsx`, `app/ties.ts`, `app/checker.tsx`).

The sample film was redrawn by `scripts/sample/`. Its sound is unchanged, so the words
AssemblyAI heard earlier still apply and nothing was sent again. The matching code
didn't change. 99 automated tests and 13 Chrome tests pass with a simulated speech
service. The sample, playback, the matching subtitles and deletion were checked on the
public site, on desktop and at phone size. An earlier version with another sample
clip failed its check on the public site the same day and was taken back.

This log's "Last updated" time was wrong in the first release and is now corrected.
Not yet done: a test by an independent editor.

### 2026-12-27 - working tree, documents
The documents were rewritten for people who are new to the project: a shorter
README, and separate pages for the architecture, the evidence and similar tools
(`README.md`, `docs/`). Internal planning notes were taken out of the public folder.

The AssemblyAI code moved from `convex/provider.ts` to `convex/assemblyai.ts`, so its
name says what it is. Older entries in this log use the new name. It does the same
as before, and so does the matching code. A new test recomputes the published
accuracy table and fails if the results or that code change (`tests/labelled.test.ts`).
100 automated tests pass, with a simulated speech service. `npm run verify` runs them
with the 34 labelled pairs, and GitHub runs the same on every push
(`.github/workflows/checks.yml`).

### 2026-12-27 - working tree, front page fit
On common laptop window sizes the "North gate" sign and the truck ran into the
headline. The scene is now sized by the height of the window, short windows get a
slightly smaller scene, and the gate fades out before it reaches the words
(`app/globals.css`, `app/scene.tsx`). Measured through the whole loop at eight window
sizes from 1280 x 593 to 2560 x 1300: the sign no longer touches any text.

### 2026-12-27 - working tree, a sample film with people
The drawn sample film was replaced by a 15-second film with real footage and a
generated voice: a crew, an editor, a man on a train, a viewer. The subtitles come
from an earlier cut with a section about a different ending, so the caption talks about
a director while the film shows a train (`public/sample/`, `app/checker.tsx`).

Saved words now belong to one film by its SHA-256, so the old film's words can't be
used for the new one (`convex/lib/sample.ts`, `convex/schema.ts`, `convex/jobs.ts`).
AssemblyAI hears the new film the first time someone runs the sample after release.
Before that, two local speech models heard every word of it. 100 automated tests pass,
with a simulated speech service.

### 2026-12-27 - working tree, the sample on the public site, and an audit
The film with people is live. AssemblyAI heard it once, on the public site, and the
sample then answered "Check 00:07" and "A section was removed from the video" from the
saved words. Playing the part and swapping in the matching subtitles worked too. This was
checked by hand in Chrome from a second network.

An audit moved every caption of the right files in small steps and found one real mistake:
a whole file about 3 seconds early could be called fine, because its first caption is held
at 00:00 and still fits. Four of those files came from the half kept aside. Scorpio now
also counts how many captions are out of time (`outOfTime` in
`convex/lib/match/causes.ts`). A new test fails on the old code. The 34 labelled pairs keep
the same answers, causes and places. 101 automated tests pass.

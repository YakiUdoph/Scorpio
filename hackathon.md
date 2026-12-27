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
- **Convex features:** schema, tables, indexes, queries, mutations, actions, crons, scheduled functions, file storage, realtime queries
- **Auth:** none
- **AI models:** assemblyai-stt-3-7
- **Started:** 2026-12-24T13:48:30Z
- **Last updated:** 2026-12-27T14:23:00Z

## Partner evidence

- **Convex:** stores videos, timed words and checks, runs the work in order and updates every open view (`convex/schema.ts`, `convex/reviews.ts`, `convex/jobs.ts`, `app/checker.tsx`)
- **AssemblyAI:** turns the video's speech into timed words through its pre-recorded API. It has run for real on a cloud development deployment: once in the live browser test, and on 14 recordings in the labelled test (`convex/provider.ts`)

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
reads only the file's header (`convex/provider.ts`, `convex/lib/mp4.ts`). Every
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

### 2026-12-27 - first release
Every AssemblyAI request now goes to its EU server (`convex/provider.ts`). The live
browser test passed there on its first run (`evidence/golden-live.json`). The
labelled test above used the US server and was not repeated.

Scorpio is online at https://scorpio-subtitles.vercel.app, with a Convex production
deployment behind it. Checked in a fresh browser on the public site: the sample, one
62-second upload with a section removed (named correctly, at 00:32), replacing the
subtitles, deleting the check and its video, and the limit for one visitor. The
check found one bug: a quick click could send the earlier files again while the
sample was loading. It is fixed, with a test (`app/checker.tsx`,
`e2e/failures.spec.ts`). Not yet done: a test by an independent editor.

### 2026-12-27 - redesign, after the entry was sent
The front page now acts out the mistake Scorpio finds, and "See it catch a mistake"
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
README and FOUNDATION link the source of m314ss's 893 titles. Not yet done: a test by
an independent editor.

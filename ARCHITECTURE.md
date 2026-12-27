# Implementation brief
Prefer TypeScript, React/Next.js, Convex and AssemblyAI prerecorded transcription. Vitest for deterministic tests and Playwright for browser checks. Use Convex for durable state and reactive results. Keep one datastore. Choose supported dependency versions at setup and pin the lockfile. Keep initial uploads short and small; validate media limits against the chosen upload path.

## Data and processing
Use an authenticated or scoped, high-entropy private review session with server-enforced ownership. Suggested records: review (owner, active revision), media (owner, private storage reference, transcript state and provider job ID), revision (review, media, parsed SRT, state), findings (revision, start/end, cue ids, evidence and coverage). Never trust browser-supplied owner or provider status. Reloads must restore the authorized video for playback.

1. Validate file size, duration, supported media type and captions. Parse SRT timestamps, multiline cues, Unicode/BOM and CRLF. Report malformed and unsupported files honestly. Keep captions as text.
2. In a Convex mutation attach a revision and atomically make it active. A change of video starts a new media record. Schedule provider work with an internal action. Confer no upload or transcript access across unrelated reviews.
3. From server code submit permitted media to AssemblyAI using its documented upload/transcription path. Fetch word timings, confidence if available and terminal status. Store seconds or milliseconds consistently. Poll with bounded backoff and a deadline, using scheduled jobs. Persist job ID so reload/retry resumes existing work. Handle 401, 429, timeouts, no speech and unsupported media. Treat an ambiguous provider submission as unknown before retrying a possibly billable request.
4. Compare caption cues with words spoken around the same time. Normalize case, punctuation, common contractions and spoken/written numbers. Allow modest timing drift, join adjacent cues, tolerate caption condensation. Use sustained disagreement over meaningful words; a single name or low-quality speech gets human review. Detect captions outside runtime separately. Track checked and uncertain windows. Start with deterministic matching and tune against recorded errors. Include unrelated recordings, silent spans and time-shifted copies before reporting accuracy.
5. Subtitle swaps re-run comparison against the same stored transcript for this media/owner. Key writes to the revision; reactive queries only expose findings belonging to the active revision. Clear the prior verdict while checking. An earlier job completing late may update its own history but must never publish a current verdict. Old pending jobs and duplicate callbacks/retries must be harmless.

## Privacy and operations
Use server-side provider keys in the Convex environment, private media access, restrictive upload limits and bounded anonymous trial usage. Explain that audio is sent to AssemblyAI before upload. Set and verify deletion/expiry of media, transcripts and findings; distinguish local retention from provider retention. Provide an accessible route for playback without publicly indexed uploads. No secrets, private links, raw customer speech or captions in logs. If a deployment path cannot satisfy file size or privacy requirements, reduce and disclose limits before accepting uploads.

## As built, 24 December 2026
- Next.js 16.5.3, React 19.3.1, Convex 1.52.0, @convex-dev/rate-limiter, TypeScript 7.1.2. Exact versions are in the lockfile.
- AssemblyAI is called over its HTTP API, not its SDK, because Scorpio needs status codes, Retry-After and "no answer" kept apart to avoid paying twice. Model `assemblyai-stt-3-7`, `language_code: en`, `disfluencies: false`. All requests go to the EU server, `api.eu.assemblyai.com`.
- Access: the browser makes a 256-bit secret and keeps it after `#` in the address. The server stores only its SHA-256 hash. Every public function goes through `openReview`.
- Findings are stored inside their revision, not in a separate table, so a result and its evidence are always written together.
- Comparison runs in an action and is saved by `finishCheck`, which cannot change the active revision.
- The video is not uploaded to AssemblyAI. `provider.ts` sends the Convex file address as `audio_url`, after reading only the MP4 header through ranged requests (`readRemoteMp4`). This needs a cloud deployment; a local address is refused before any request.
- A file's address never changes, so a lost request is traced by address, ignoring jobs that ended in error. This free lookup runs before every paid request.
- `ASSEMBLYAI_BASE_URL` and `SCORPIO_DELAY_SCALE` exist for tests. The live test refuses to run if the first is set.
- Comparison lives in `convex/lib/match/`: `words.ts` prepares both sides, `align.ts` places captions among the spoken words, `stretches.ts` finds runs with the same timing, `evidence.ts` decides whether speech contradicts a caption, `causes.ts` names the cause. `convex/lib/compare.ts` is the entry.
- Visitor limits (`convex/lib/usage.ts`) use the network address Convex reports, mixed with a random value that is replaced each day. Only the scrambled form is stored.
- `jobs:audit` and `jobs:heard` are internal. They can be run only by the deployment's owner, and only with a check's secret.
- The sample: when AssemblyAI has heard `public/sample/Station.mp4` once, its words are kept in `samples`. Later sample checks copy those words, need no upload or stored video, and the page plays the video from its own site (`convex/lib/sample.ts`). The comparison still runs each time.
- Video size is limited per day and per 31 days, because each video leaves Convex at least twice: once to AssemblyAI and once to play.
- Upload size is checked after the file reaches Convex storage, because Convex upload addresses have no size limit. Oversize and unattached files are deleted.

# Architecture

How Scorpio works, for someone reading the code. The [README](../README.md) says what it does, and [EVIDENCE.md](EVIDENCE.md) says what has been proven.

Contents: [parts](#parts) · [data](#data) · [one check, step by step](#one-check-step-by-step) · [paying once](#paying-once) · [late results](#late-results) · [matching](#how-the-matching-works) · [access and limits](#access-privacy-and-limits) · [failures](#when-something-fails) · [choices](#choices-and-what-they-cost) · [code map](#code-map)

## Parts

- **Page:** Next.js 16.5.3 and React 19.3.1, one static page on Vercel. It has no server code of its own.
- **Backend:** Convex 1.52.0 holds the videos, the data and all the work. The page talks only to Convex.
- **Speech:** AssemblyAI's pre-recorded API, model `assemblyai-stt-3-7`, on its EU server, called from one file, [`convex/assemblyai.ts`](../convex/assemblyai.ts).

Exact versions are in `package-lock.json`.

## Data

Seven tables, defined in [`convex/schema.ts`](../convex/schema.ts). The code says "review" for what the page calls a check, and "revision" for one pairing of subtitles with a video.

```mermaid
erDiagram
  reviews ||--o{ media : "has videos"
  reviews ||--o{ revisions : "has pairings"
  media ||--o| transcripts : "has timed words"
  media ||--o{ revisions : "is compared in"
  reviews {
    string secretHash
    id activeRevisionId
    number expiresAt
  }
  media {
    id storageId
    string sha256
    string state
    number submissions
    string providerJobId
  }
  transcripts {
    array words "text, start, end, confidence"
  }
  revisions {
    string requestId
    array cues
    string state
    object result
  }
```

The other three are small: `samples` keeps the words of our own sample film, tied to that file's SHA-256 so a new film is never checked against old words, `dailySalt` helps count visitors without storing addresses, and `erasures` lists AssemblyAI copies still waiting to be deleted.

A result lives inside its own revision rather than in a separate table, so a verdict and its evidence are always written together.

## One check, step by step

```mermaid
sequenceDiagram
  participant P as Page
  participant C as Convex
  participant A as AssemblyAI
  P->>C: create(secret), createUploadUrl
  P->>C: upload the video straight to file storage
  P->>C: check(subtitles, storageId)
  C->>C: parse the SRT, check size and limits, save the pairing, schedule the work
  C->>C: read only the MP4 header with ranged requests
  C->>A: GET /v2/transcript: is there already a job for this file?
  C->>A: POST /v2/transcript with the file's address
  A->>C: opens the video from storage
  loop until done, for 15 minutes at most
    C->>A: GET /v2/transcript/{id}
  end
  C->>C: save the words, compare, save the result
  C-->>P: the live query updates every open view
  C->>A: DELETE /v2/transcript/{id}
```

- The browser checks the files before uploading, and the server checks them again. Unreadable subtitles, a wrong codec, a missing audio track or a video that is too long never reach AssemblyAI.
- The server reads only the header of the MP4 ([`convex/lib/mp4.ts`](../convex/lib/mp4.ts)). In a test with a 20 MB file it read less than 64 KB.
- The video never passes through a Convex action. AssemblyAI opens it from its storage address, so memory use doesn't grow with the size of the video.
- **Replacing subtitles** skips everything up to "compare". The same video chosen again is recognised by its SHA-256, even under another name, and keeps its words.

## Paying once

A transcription is the only step that costs money, and a dropped connection can hide whether a request arrived. Each video therefore moves through explicit states, and Scorpio writes down that it is about to pay **before** it does.

```mermaid
stateDiagram-v2
  [*] --> queued
  queued --> submitting: claim
  submitting --> processing: job number received, or an earlier job found
  submitting --> failed: clear refusal
  submitting --> unknown: no clear answer
  processing --> completed: words saved
  processing --> failed: job error, or 15 minutes passed
  unknown --> queued: person presses Try again
  failed --> queued: person presses Try again
  failed --> processing: the job still exists, so ask about it again
  completed --> [*]
```

1. **Look first.** A free request lists recent jobs. If one already has this file's address, Scorpio uses it. Jobs that ended in an error don't count, because a file keeps the same address between tries.
2. **Record, then send.** `beforeSubmit` sets `awaitingAnswer` and counts the request, then the POST goes out.
3. **If the answer is lost,** Scorpio looks for the job three times. If it still can't tell, the state becomes `unknown`, not `failed`, and the page says so.
4. **On "Try again" after that,** it looks again first. If AssemblyAI can't be asked, it stops instead of paying a second time.
5. **A refusal is safe to repeat.** After a 429, nothing was created, so Scorpio waits as long as `Retry-After` asks (60 seconds at most) and sends again, three times in all.

Scorpio calls the HTTP API directly instead of using the SDK, because it has to tell a refusal, a rate limit and silence apart. Timeouts are scheduled functions, so a crashed action can't leave a video stuck.

## Late results

Two comparisons can overlap: someone replaces the subtitles while the first check is still running. The rule is that **a result belongs to the pairing it was computed from**.

- `finishCheck` writes only to its own revision and never touches the review.
- Only a new check changes `activeRevisionId`, in the same transaction that creates the revision.
- The page's query reads only the active revision.

So an old answer that arrives late updates its own history, and nobody sees it. A repeated click or a network retry carries the same `requestId` and does nothing. When a transcription finishes, it starts a comparison only if its video is still the active one.

## How the matching works

Input: captions with times, and recognised words with times and a confidence. Output: a verdict, one or more causes with times, and how much was checked. It is a pure function with no language model and no randomness: [`convex/lib/compare.ts`](../convex/lib/compare.ts).

**1. Make the two sides comparable** ([`text.ts`](../convex/lib/text.ts), [`words.ts`](../convex/lib/match/words.ts)). Sound cues, speaker names and styling are dropped, because nobody says them. Case, punctuation, contractions and simple endings are evened out, and "twenty twenty-five" becomes the same as "2025". Very common words are ignored. Words of five letters or more may differ by one letter, and by two from eight letters, to allow for mishearing. Numbers must be equal.

**2. Find where each caption is spoken** ([`align.ts`](../convex/lib/match/align.ts)). Each word of a caption votes for a time gap between where it is written and where it is heard. Votes that agree make a candidate place, if enough of the caption's words take part: 40% of them for captions of five words or more. Each caption keeps up to six places.

**3. Choose places that make sense together.** Dynamic programming picks the best path through the candidates. Matching words add to the score, missing words take away half as much, captions must stay in order, and changing the time gap costs as much as up to four matching words. That is what separates a real edit from a phrase that happens to occur twice.

**4. Group captions that share a time gap** ([`stretches.ts`](../convex/lib/match/stretches.ts)). A new gap is believed only when at least two captions and five words support it.

**5. Name what happened between the groups** ([`causes.ts`](../convex/lib/match/causes.ts), [`evidence.ts`](../convex/lib/match/evidence.ts)).

| Cause | Evidence it needs |
|---|---|
| Section added | Captions match again later, and by then they are early |
| Section removed | Captions are never spoken, then match again late, or run past the end of the video |
| Different words | Clear speech over the captions, with almost no words in common |
| Early or late | The same words at another time, by more than 2 seconds, fixed or slowly growing. Or, when nothing else was found, a third of the captions out of time, or three in a row by 2.5 seconds |
| Different video | No group anywhere, at least 12 caption words against 10 spoken ones with at most a quarter in common, and most of the captions contradicted |
| Needs a listen | Silence, speech recognised with under 50% confidence, a half match, or too few words for any of the above |

**How much proof "different words" needs depends on where it is.** At an open end: 6 caption words, 5 spoken words and at most 25% in common. Between captions that match on both sides, a loose paraphrase is likelier than another edit, so it takes 9, 7 and 15%.

**Known blind spots, on purpose:** one wrong word inside a caption that otherwise matches; drift under about two seconds, which is normal in hand-timed captions; two neighbouring captions in the wrong order; and speech under eight seconds with no caption, so one or two missing captions aren't reported. The page always says how many captions matched.

**Speed.** The largest input allowed (1,500 captions against 10 minutes of dense speech) has to finish within 2 seconds, or 6 if the speech is very repetitive, and an automated test fails if it doesn't. A check is given 90 seconds before it counts as stuck.

## Access, privacy and limits

| Concern | What Scorpio does | Where |
|---|---|---|
| No accounts | The browser makes a 256-bit secret and keeps it after `#` in the address, which browsers don't send to web servers. Convex stores only its SHA-256 hash | `app/files.ts`, `convex/lib/access.ts` |
| Reading someone else's check | Every public function that touches a check goes through `openReview`. A video can be attached to one check only | `convex/reviews.ts` |
| The API key | Read only in `convex/assemblyai.ts`, on the server. It is never sent to the browser | `convex/assemblyai.ts` |
| Deletion | Access closes at once, then videos, words and pairings are cleared in small batches. AssemblyAI deletions are tried up to 8 times | `expire`, `purge` and `erased` in `convex/jobs.ts` |
| Expiry | Every check schedules its own deletion 24 hours ahead when it is created | `create` in `convex/reviews.ts` |
| Overuse | Limits for each visitor, each check and everyone together, by count and by size | `convex/lib/usage.ts` |
| Counting visitors privately | The network address is mixed with a random value that is replaced every day. Only the scrambled form is stored | `visitor` in `convex/lib/usage.ts` |
| The page | A content security policy limits it to its own site and one Convex address | `next.config.ts` |

Default limits, which the owner of a copy can change with environment variables (the public site is set lower, see the README):

| Setting | Default |
|---|---|
| `SCORPIO_VISITOR_TRANSCRIPTIONS` | 8 new videos a day for each visitor |
| `SCORPIO_DAILY_TRANSCRIPTIONS` | 40 new videos a day for everyone |
| `SCORPIO_DAILY_MEGABYTES` | 400 MB a day for everyone |
| `SCORPIO_MONTHLY_MEGABYTES` | 300 MB in 31 days for everyone |

Convex upload addresses have no size limit of their own, so size is enforced after the file arrives. Files that are too big, or never used, are deleted.

## When something fails

Scorpio never shows a verdict it didn't compute.

| What happens | What the person gets | Charged? |
|---|---|---|
| AssemblyAI can't be reached | "Nothing was charged. Try again in a minute." | No |
| The key is missing or refused | A plain message that the site owner has to fix it | No |
| Rate limit | Three tries that respect `Retry-After`, then a message | No |
| The answer to a paid request is lost | "The connection dropped", and an offer to try again | Perhaps once. Scorpio looks for that request before sending another |
| The job takes too long | A message that the video is still queued. "Try again" resumes the same job | No extra |
| The video has no recognisable speech | "Needs a listen" | Yes |
| The daily limit is reached | A plain message. The sample still works, from saved words, and says so | No |

`tests/backend.test.ts` covers each row with a simulated speech service, and `e2e/failures.spec.ts` covers the ones people see most.

## Choices and what they cost

- **A file address instead of uploading to AssemblyAI.** Memory stays flat, but Convex has to run in the cloud, because AssemblyAI can't open a file on your computer.
- **Fixed rules instead of a language model.** Results repeat and can be explained. The price is that a heavy paraphrase becomes "Needs a listen" instead of a pass.
- **A private link instead of accounts.** Nothing to sign up for. Whoever has the link has the check.
- **Naming the cause but fixing nothing.** Re-timing tools exist ([similar tools](SIMILAR-TOOLS.md)). Scorpio answers whether to use the file at all.

## Code map

| Path | What is in it |
|---|---|
| `app/checker.tsx` | The whole flow: choosing, uploading, waiting, showing |
| `app/result.tsx`, `app/player.tsx` | The answer and "Play this part" |
| `app/lanes.tsx`, `app/ties.ts`, `app/thumbs.ts` | The time line that joins captions to speech |
| `app/scene.tsx` | The animated front page, in CSS only |
| `convex/reviews.ts` | The seven functions the page can call |
| `convex/jobs.ts` | State changes, results and deletion |
| `convex/assemblyai.ts` | Every request to AssemblyAI |
| `convex/lib/match/` | The matching rules |
| `tests/`, `e2e/` | Automated tests, and tests in Chrome |
| `scripts/labelled/` | Builds, runs and scores the labelled test |
| `scripts/sample/` | Draws the test film in `fixtures/` and the share picture |
| `evidence/` | Results as they were recorded |

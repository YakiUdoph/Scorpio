# Scorpio

**Do these subtitles belong to this cut?** Scorpio compares a subtitle file with the words spoken in a video, says what changed, and plays the first place they part.

**[Try it: scorpio-subtitles.vercel.app](https://scorpio-subtitles.vercel.app)** (no account, nothing to install)

![The front page: a green truck drives to a gate under a caption about a ferry. The caption is caught, cut in half and replaced by the right one.](docs/images/front-page.webp)

Built for [Build Break](https://buildbreak.sh) with **[Convex](https://www.convex.dev/)** and **[AssemblyAI](https://www.assemblyai.com/)**.

## Try it in one minute

1. Open the [live site](https://scorpio-subtitles.vercel.app) and press **See it catch a mistake**. It loads a 15-second film with subtitles from an earlier cut.
2. The answer is **Check 00:07**, "A section was removed from the video". Press **Play this part** and you hear about people watching on a train, while the caption talks about a director.
3. Press **Try the matching subtitles**. The warning clears, and the video is not transcribed again.
4. To see Convex keep two views in step, copy the private link into a second tab before step 3. Both change.

Have your own files? Use an English MP4 (H.264, up to 50 MB and 10 minutes) and its SRT.

![The result for the sample: Check 00:07, a section was removed from the video. Lines join each caption to the moment it is spoken, and two captions that are never spoken are knocked out of place.](docs/images/result.jpg)

## Why it exists

Editors export many cuts of one video. The wrong subtitle file often fits perfectly for the first few lines, so a quick look at the start says everything is fine, and the length can match too. Today the check is to scrub through and listen. Scorpio does that listening and takes you to the exact place.

## Where to look

| You want to check | Look at |
|---|---|
| How Convex is used | [`convex/schema.ts`](convex/schema.ts), [`convex/reviews.ts`](convex/reviews.ts), [`convex/jobs.ts`](convex/jobs.ts) and [the list below](#how-the-stack-is-used) |
| How AssemblyAI is used | [`convex/assemblyai.ts`](convex/assemblyai.ts), the only file that calls it |
| How the matching works | [`convex/lib/compare.ts`](convex/lib/compare.ts), [`convex/lib/match/`](convex/lib/match) and the [architecture notes](docs/ARCHITECTURE.md#how-the-matching-works) |
| Whether it works | [Results](#how-well-it-works), then `npm run verify` to recompute them yourself |
| What was real and what was simulated | [Evidence](docs/EVIDENCE.md) |
| What it can't do | [Limits](#limits) |
| How it was built | [`hackathon.md`](hackathon.md) |

## What it tells you

One cause, the time the subtitles stop matching, and the time they match again.

| Answer | What it means |
|---|---|
| A section was added to the video | The video has a part the subtitles don't |
| A section was removed from the video | The subtitles have a part the video doesn't |
| The video says something else here | Both have a part here, with different words |
| The captions are early or late | The words match at another time, by a fixed or growing amount |
| This looks like a different video | The words match nowhere |
| Needs a listen | There isn't enough evidence to say, and Scorpio doesn't guess |
| No mismatch found in the speech checked | The captions fit the speech that was recognised |

## How well it works

We made 34 pairs with a known answer from 14 short recordings (12.8 minutes). AssemblyAI heard every recording. Half the pairs were kept aside while the matching was tuned. Then the code was frozen, and AssemblyAI's words were scored once. One rule was added after that, and all 34 answers stayed the same ([why](docs/EVIDENCE.md#what-failed-and-what-changed)).

| Pairs | Wrong subtitles caught | Missed | Right subtitles passed | False alarms | Unsure |
|---|---|---|---|---|---|
| Used for tuning (17) | 9 of 9 | 0 | 6 of 7 | 0 | 1 |
| Kept aside (17) | 9 of 9 | 0 | 7 of 7 | 0 | 0 |
| **All (34)** | **18 of 18** | **0** | **13 of 14** | **0** | **1** |

All 18 caught files also got the right cause and place. "Unsure" is a right file that got "Needs a listen". The other two pairs have no speech, so "Needs a listen" is the right answer, and both got it.

**This test is small, and we made the edits ourselves.** Six recordings are real people reading aloud, six are synthetic voices and two have no speech. Nobody talks over anybody, and there is no music under speech. Real files will be messier, and no independent editor has tested Scorpio yet. [Evidence](docs/EVIDENCE.md) has the method, what failed along the way and what is untested.

### Recompute it yourself

This needs Node 22 or later and no keys or accounts. It sends nothing.

```
git clone https://github.com/YakiUdoph/Scorpio
cd Scorpio
npm ci
npm run verify
```

It checks the types, runs 101 automated tests, and compares all 34 pairs again using the words AssemblyAI heard. One of the tests fails if this code no longer gives the table above.

## How it works

```mermaid
flowchart TB
  B["<b>Browser</b><br/>Next.js page"]
  subgraph CX["Convex"]
    M["reviews.check<br/>pairs the two files"]
    A["assemblyai.transcribe<br/>looks for an earlier job first"]
    S[("File storage<br/>the video")]
    D[("Database<br/>timed words and results")]
    C["jobs.runCheck<br/>compares captions with words"]
  end
  AAI["<b>AssemblyAI</b><br/>assemblyai-stt-3-7, EU server"]
  B -- "1. video" --> S
  B -- "2. subtitles" --> M
  M -- "3. schedules" --> A
  A -- "4. the video's address, once" --> AAI
  S -. "opened by" .-> AAI
  AAI -- "5. timed words" --> D
  D --> C
  C -- "6. cause and times" --> D
  D -- "7. live query, every open view" --> B
```

- **One transcription, many checks.** The timed words are stored once. Every new subtitle file is compared with those words, so swapping files is quick and costs nothing at AssemblyAI.
- **A late answer can't replace a newer one.** Each subtitle file is its own numbered check. A result is written only to the check it was computed for, and the page shows only the active one (`finishCheck` in [`convex/jobs.ts`](convex/jobs.ts)).
- **A dropped connection shouldn't mean paying twice.** Before each paid request Scorpio asks AssemblyAI whether it already has a job for that video. If it can't find out, it stops and says so.
- **Every warning comes from your two files.** The comparison is plain, deterministic code with no language model, so the same files and the same words always get the same answer.

The [architecture notes](docs/ARCHITECTURE.md) cover the data model, the states of a job, the matching rules and their thresholds, and what happens in each kind of failure.

### How the stack is used

| Convex | For |
|---|---|
| Live queries | The result, and every open view of the same check |
| Mutations | Pairing files, retrying, deleting. Repeated clicks do no extra work |
| Actions | Calling AssemblyAI and running the comparison |
| Scheduled functions | Polling, timeouts, retries, and deletion after 24 hours |
| Cron job | Removing uploads that were never used |
| File storage | Private videos. AssemblyAI opens them by address |
| `@convex-dev/rate-limiter` | Limits for each visitor, each check and everyone together |

| AssemblyAI | For |
|---|---|
| `POST /v2/transcript` | Timed words with a confidence for each, from `assemblyai-stt-3-7` |
| `GET /v2/transcript` | Finding an earlier job before paying for another |
| `GET /v2/transcript/{id}` | Progress and the finished words |
| `DELETE /v2/transcript/{id}` | Removing AssemblyAI's copy once Scorpio has the words |

The times place each caption. The confidence decides when Scorpio should say "Needs a listen" instead of naming a cause.

## Run your own copy

You need Node 22 or later, Google Chrome, a free [Convex](https://www.convex.dev/) account and an [AssemblyAI](https://www.assemblyai.com/) API key.

```
npm ci
npx convex login
npx convex dev --once --configure new --dev-deployment cloud
npx convex env set ASSEMBLYAI_API_KEY
npm run dev
```

Paste the key at the prompt, so it stays out of your shell history. Then open http://localhost:3000, choose `fixtures/Station.mp4` and `fixtures/Other-cut.srt`, and press **Check subtitles**. Scorpio should point to 00:07.

Convex has to run in the cloud, because AssemblyAI opens the video from its Convex address. With a Convex deployment on your own computer, Scorpio says so and sends nothing.

| Command | What it does |
|---|---|
| `npm run verify` | Types, 101 automated tests and the 34 labelled pairs. No keys needed |
| `npm run test:e2e` | 13 tests of the whole screen in Chrome, with a simulated speech service (needs `ffmpeg`) |
| `npm run test:live` | The main path in Chrome with **real AssemblyAI**. Uses one 16-second transcription |

## Limits

- English speech, MP4 with H.264 video, up to 50 MB and 10 minutes. SRT saved as UTF-8.
- Not reported: one wrong word in a caption that otherwise matches, drift under about two seconds, two neighbouring captions in the wrong order, and one or two missing captions.
- "No mismatch found" covers only the speech that was recognised.
- The public site allows 4 new videos a day for each visitor, and 20 videos or 100 MB a day for everyone. The sample keeps working after that, and new subtitles for the same video don't count.
- Not tested yet: independent editors, a real phone, Safari, Firefox and a screen reader.

## Privacy

- **Your files are deleted** after 24 hours, or when you press **Delete this check**. Scorpio asks AssemblyAI to delete its copy as soon as the words are stored.
- **AssemblyAI downloads the whole video** from a private address. The address can't be guessed, but it works for anyone who has it until the file is deleted.
- **Requests go to AssemblyAI's [EU server](https://www.assemblyai.com/docs/deployment/data-residency).** AssemblyAI says it doesn't [train its models](https://www.assemblyai.com/docs/data-retention-and-model-training) on files sent there. It keeps account and usage records in the United States.
- **Anyone with a check's private link** can see, change or delete it. Scorpio stores only a hash of the secret in that link.
- **Your network address is never stored.** Scorpio counts uploads with a scrambled form of it that can't be linked from one day to the next.

## Similar tools

Checking whether subtitles fit a video is not a new idea. [m314ss](https://github.com/m314dev/m314ss) and [submatch](https://github.com/vitormf/submatch) come closest, and each does things Scorpio doesn't. What Scorpio adds is a named cause, the times where subtitles stop and start matching, and the exact place to listen, on a page with nothing to install. [The full comparison](docs/SIMILAR-TOOLS.md) says who does what better.

## Credits

Sample film: footage from [Pexels](https://www.pexels.com/license/) by [Ron Lach](https://www.pexels.com/video/a-cameraman-preparing-for-the-shooting-production-8089126/), [rohit managre](https://www.pexels.com/video/professional-video-editing-at-workstation-35820856/), [MART PRODUCTION](https://www.pexels.com/video/man-using-mobile-phone-inside-a-train-7251019/) and [SHVETS production](https://www.pexels.com/video/woman-with-curly-hair-using-a-laptop-7196107/), cut together by us. The voice is generated with [elevenlabs.io](https://elevenlabs.io).

The test film in `fixtures/` is original, with a synthetic voice. `scripts/sample/` draws its pictures.

Type: [Archivo](https://github.com/Omnibus-Type/Archivo) by Omnibus-Type and [Atkinson Hyperlegible Next](https://github.com/googlefonts/atkinson-hyperlegible-next) by the Braille Institute (both [SIL Open Font License 1.1](https://openfontlicense.org/)).

The labelled test uses the words of [LibriSpeech](https://www.openslr.org/31/) recordings (dev-clean-2, by Vassil Panayotov and others, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). We joined the recordings end to end and spread the caption times evenly. The audio isn't in this repository; `scripts/labelled/make.py` rebuilds it.

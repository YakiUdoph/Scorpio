# Tests and judge walkthrough
Use fixtures/Station.mp4 with Other-cut.srt. Both files agree through two opening lines. The third caption at 00:07.530 talks about a ferry while the recording describes a green truck. Both SRTs have identical cue times and end together. An implementation relying on length or filenames fails this test. Use “Play this part” to hear the difference. Replace with Matching.srt. The same two browser tabs should clear the warning when the new revision completes. Record provider job counts and result ownership. Repeat with renamed inputs. Record latency from observed events only. This is a synthetic-voice check, not creator validation.

| Case | Required evidence |
|---|---|
| Matching / wrong / matching | Shared opening has no mismatch; third cue flagged for wrong cut; clean pair has no incorrect mismatch. Observe actual seek. |
| Late completion / refresh / duplicate click | Latest revision remains active even when prior result arrives after it. Refresh restores the same review. |
| Isolated name, punctuation or equivalent number | No confident wrong-cut warning on these differences alone. |
| Silence, offscreen music, noisy speech or partial transcript | Display coverage/uncertainty; no silent success. |
| Malformed SRT, oversize upload, unsupported codec | Plain recovery instructions. No useless paid request. |
| Provider offline or rate limited | Bounded retry, visible status, recover on legitimate retry; no fake analysis. |
| Privacy | Unrelated session cannot fetch, replace or delete private review/media. Delete and verify removal. |
| Independent clip | Use an original spoken recording with a distinct edit; time-shift its SRT and inspect results. Report false positives/negatives individually. |

Keep the first browser experience under one screen of decisions. Suggested recording: show matching opening; jump to discrepancy; swap the SRT; show a second view update. Record only verified behavior. Report any unsupported use cases in the README.

## Second release
| Case | Required evidence |
|---|---|
| Section added, removed, or replaced | Right cause; stop and resume times within one caption of the real edit |
| Everything early or late, fixed or growing | Right direction and size, to about a second; under 2 seconds is not reported |
| Different video | Named as such, not as a string of small changes |
| Silence, partial transcript, paraphrase, heavy noise | "Needs a listen" or clear. Never a named cause |
| Labelled test, about 30 pairs | Caught, missed, unsure and false-alarm counts, split into tuning and unseen pairs and into real and synthetic speech. Failures listed one by one |
| Labelled test on AssemblyAI | Owner agrees to the audio minutes and cost first |
| Visitor limits | One visitor cannot use up everyone's allowance; oversize files are refused in plain words and deleted |
| Deletion | Stored video gone after delete and after 24 hours |

The late-result check in the browser test forces the order: it runs the first comparison again after the second has finished. It does not wait for a natural race.

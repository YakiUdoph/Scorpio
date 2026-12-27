# Scorpio
An English-language video editor wants to answer one question before publishing: “Do these subtitles belong to this cut?” The costly mistake is choosing a caption file from a nearby edit that begins identically. Editors currently scrub the timeline and listen. A duration check alone misses two different versions of the same length.

## First release
Choose one short English MP4 with speech and one UTF-8 SRT. Check the pair. Show the earliest well-supported mismatch with a cue time, subtitle text and a playback control. Distinguish an uncertain section from positive evidence of divergence. Replacing subtitles on the same video uses its existing timed transcript. The review survives refresh. An authorized reviewer watching the same review sees the active pair change. Use a second tab of the same session to prove this; multi-user accounts are unnecessary for the foundation.

Success is observable: the shared opening remains unflagged, wrong-file playback seeks to a real divergence, and replacing that file with matching subtitles clears the finding after verification. A late old result cannot change the current verdict. Support arbitrary inputs within published language, codec, duration and size limits. Results describe checked speech and coverage. An absent, partial or failed transcript cannot imply a pass.

Out of scope: caption generation, editing, translation, chapter checks, release dashboards, fact checking, team roles, automatic publishing. Potential later buyer: editors repeatedly reviewing alternate cuts. Paid demand and willingness to pay remain untested. Validate with an independent editor pairing their own files and observing where they would act.

## Second release, approved by the owner on 24 December 2026
The foundation passed on the real service the same day. The owner approved this work while the score is under 90. 90 stays the bar for calling Scorpio finished.

**Say what changed.** Every caption is compared with all the recognised speech. When they part, Scorpio names one cause:

| Cause | Meaning | Evidence it needs |
|---|---|---|
| Section added | The video has a part the subtitles don't | Captions match again later, and by then they are early |
| Section removed | The subtitles have a part the video doesn't | Captions are never spoken, then match again late, or run past the end of the video |
| Different words | Both have a part here, with different words | Clear speech over the captions, almost no words in common |
| Everything early or late | The words match at another time | The same gap, or a steadily growing one, across the captions |
| Different video | The words match nowhere | Enough clear speech and captions, almost no words in common |
| Needs a listen | Not enough evidence to say | Silence, unclear speech, paraphrase, or too few words |

"Different words" was not in the owner's list. It is needed because the supplied Other-cut fixture is exactly that case: the same timings with other words.

For each cause show where subtitles stop matching and where they match again, or that they don't.

**Measure it.** A labelled test of about 30 pairs, with caught, missed and false-alarm counts, including every failure. Some pairs stay unseen until tuning has stopped. Real and synthetic speech are counted separately.

**Several subtitle files against one video** is optional. submatch already does it. Build it only once the two items above and the public test site are solid.

Still out of scope: editing, repairing or re-timing subtitles.

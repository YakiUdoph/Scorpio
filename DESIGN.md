# One-screen product
Lead with “Do these subtitles match your video?” Put “Choose video”, “Choose subtitles” and “Check subtitles” together. Show accepted file types, actual limits and the audio-processing disclosure beside the inputs. After checking, keep the video and current filename visible. Put the first actionable result beside the player on desktop and below it on mobile. A strong result reads “Check 00:07”, shows the caption and offers “Play this part”. Use the actual timestamp. Start playback just before the cue. Always offer “Replace subtitles”.

Useful states: “Checking subtitles…”, the cause (“A section was added to the video”, “A section was removed from the video”, “The video says something else here”, “The captions are 4 seconds early”, “This looks like a different video”), “Needs a listen”, “No mismatch found in the speech checked”, and a plain explanation of unchecked audio or failed processing. Distinguish processing from completion without fake percentages. Show short text, legible timecodes, accessible focus and keyboard controls; use text in addition to color. See “How it looks” below for color and type. Test on mobile and at keyboard-only desktop. No decorative dashboards, analytics counters, confidence theater, sponsor jargon or AI badges. Show provider attribution and technical evidence in the README.

Under the cause, show two times: “Stops matching” and “Matches again”. If the subtitles never match again, say so. If they match again early or late, say by how much.

## How it looks
The front page acts out the mistake Scorpio finds, on a 13-second loop. A green truck drives to a gate while the caption says “The ferry left the island before noon.” A beam reads the caption, it turns coral, it is cut in half, and the right caption snaps into place as the truck arrives. People understand Scorpio before they read the headline. The headline's two lines start out of step and lock to the same length, for the same reason.

The video and the subtitles then run as two lanes on one time scale. After a check a beam runs along them. Ties join each caption to the moment its words are spoken: straight ones fit, slanted ones are early or late. Captions that are never spoken have no tie and are knocked out of line. Ties come only from what the comparison found (`app/ties.ts`).

- **Color with one meaning each:** purple is the room and lilac is the light. Yellow is a caption, coral is a caption that doesn't belong, dark red marks the time to check. Text always says the same thing as the color. The truck is green because the voice says so.
- **Type:** Archivo at its widest and heaviest for headlines, Atkinson Hyperlegible Next for everything people read, because captions exist to be read.
- **Shape:** captions are boxes, like burned-in subtitles. Buttons are pills.
- **Motion:** every movement explains something: syncing, listening, cutting, matching. The front page can be paused, and nothing moves for people who ask for reduced motion. It is all CSS, with no animation library.

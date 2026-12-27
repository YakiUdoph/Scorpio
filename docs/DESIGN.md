# Design

One screen, one question: **Do these subtitles match your video?**

## The flow

**Before a check,** "Choose video", "Choose subtitles" and "Check subtitles" sit together, with the accepted files, the real limits and what happens to the video beside them.

**After a check,** the video stays on screen and the first problem sits next to it, or below it on a phone. A strong result reads "Check 00:07", names the cause, shows the caption beside the words heard, and offers "Play this part", which starts just before the caption. "Replace subtitles" is always there.

**When Scorpio isn't sure,** it says "Needs a listen". There are no confidence scores and no invented progress percentages. If something fails, the page says what happened, whether anything was charged and what to do next.

Under the cause are two times, "Stops matching" and "Matches again". If the subtitles match again early or late, it says by how much. If they never do, it says that.

## The front page

It acts out the mistake Scorpio finds, on a 13-second loop. A green truck drives to a gate while the caption says "The ferry left the island before noon." A beam reads the caption, it turns coral, it is cut in half, and the right caption snaps into place as the truck arrives. People understand Scorpio before they read the headline. The headline's two lines start out of step and lock to the same length, for the same reason.

## The time line

The video and the subtitles run as two lanes on one time scale. Ties join each caption to the moment its words are spoken: straight ones fit, slanted ones are early or late. Captions that are never spoken have no tie and are knocked out of line. Ties come only from what the comparison found (`app/ties.ts`).

## Rules

- **Each color has one meaning.** Purple is the room and lilac is the light. Yellow is a caption, coral is a caption that doesn't belong, and dark red marks the time to check. Text always says the same thing as the color. The truck is green because the voice says so.
- **Type.** Archivo at its widest and heaviest for headlines. Atkinson Hyperlegible Next for everything people read, because captions exist to be read.
- **Shape.** Captions are boxes, like burned-in subtitles. Buttons are pills.
- **Motion explains something,** or it isn't there: syncing, listening, cutting, matching. The front page can be paused, and nothing moves for people who ask for reduced motion. It is all CSS, with no animation library.
- **Everything works from the keyboard,** with visible focus.

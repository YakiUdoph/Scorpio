import type { Comparison, Finding } from "../convex/lib/compare";
import { timecode } from "./files";

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many.replace("#", String(n)));
const seconds = (ms: number) => plural(Math.max(1, Math.round(Math.abs(ms) / 1000)), "1 second", "# seconds");
const side = (offset: number) => (offset > 0 ? "early" : "late");

function lead(f: Finding): string {
  switch (f.cause) {
    case "added": return "A section was added to the video";
    case "removed": return "A section was removed from the video";
    case "replaced": return "The video says something else here";
    case "different": return "This looks like a different video";
    case "timing":
      return f.offsetEnd === undefined
        ? `The captions are ${seconds(f.offset ?? 0)} ${side(f.offset ?? 0)}`
        : `The captions slip out of time, and end up ${seconds(f.offsetEnd)} ${side(f.offsetEnd)}`;
    case "listen":
      if (!f.caption) return "There is speech here with no captions";
      return f.heard ? "The speech here isn’t close enough to this caption to be sure" : "Scorpio heard no clear speech under this caption";
  }
}

const isEdit = (f: Finding) => f.cause === "added" || f.cause === "removed" || f.cause === "replaced";
/** Captions that start after the video ends have nothing to play. */
const pastEnd = (f: Finding) => f.cause === "removed" && f.resumes === undefined;

function resumes(f: Finding): string {
  if (f.resumes === undefined) return "Not again in this video";
  return timecode(f.resumes) + (f.offset === undefined ? "" : `, with captions ${seconds(f.offset)} ${side(f.offset)} from there on`);
}

function covered({ captions, matched, wordsHeard }: Comparison["coverage"]): string {
  if (wordsHeard === 0) return "Scorpio heard no clear speech in this video, so nothing could be checked.";
  if (captions === 0) return "These subtitles describe sounds but quote no speech, so nothing could be checked.";
  return matched === captions
    ? plural(captions, "The caption matched the speech at its time.", "All # captions matched the speech at their times.")
    : `${matched} of ${captions} captions matched the speech at their times.`;
}

export function Result({ result, onPlay }: { result: Comparison; onPlay: (f: Finding) => void }) {
  const [first, ...rest] = result.findings;
  const heading =
    result.verdict === "clear" ? "No mismatch found in the speech checked"
    : result.verdict === "listen" ? "Needs a listen"
    : `Check ${timecode(first.start)}`;
  return (
    <>
      <h2 tabIndex={-1} data-verdict={result.verdict}>{heading}</h2>
      {first && (
        <>
          <p className="lead" data-cause={first.cause}>
            {result.verdict === "listen" && <span className="time">{timecode(first.start)} </span>}
            {lead(first)}
          </p>
          <dl className="evidence">
            {first.caption && <div className="burned"><dt>Caption</dt><dd>{first.caption}</dd></div>}
            {first.heard && <div><dt>Heard in the video</dt><dd>{first.heard}</dd></div>}
          </dl>
          {isEdit(first) && (
            <dl className="when">
              <div><dt>Stops matching</dt><dd>{timecode(first.start)}</dd></div>
              <div><dt>Matches again</dt><dd>{resumes(first)}</dd></div>
            </dl>
          )}
          {(first.cause === "removed" || first.cause === "replaced") && first.cueIds.length > 1 && (
            <p>{first.cueIds.length} captions here are never spoken.</p>
          )}
          {!pastEnd(first) && <button className="primary" onClick={() => onPlay(first)}>Play this part</button>}
        </>
      )}
      <p className="coverage">{covered(result.coverage)}</p>
      {rest.length > 0 && (
        <details>
          <summary>{plural(rest.length, "1 more place to check", "# more places to check")}</summary>
          <ul className="more">
            {rest.map((f) => (
              <li key={`${f.cause}-${f.start}`}>
                {pastEnd(f) ? <span className="time">{timecode(f.start)}</span> : (
                  <button className="link time" onClick={() => onPlay(f)} aria-label={`Play ${timecode(f.start)}`}>{timecode(f.start)}</button>
                )}{" "}
                {lead(f)}{isEdit(f) && f.resumes !== undefined && `. Matches again at ${resumes(f)}`}
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

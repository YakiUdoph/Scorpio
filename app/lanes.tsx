import type { CSSProperties, ReactNode, Ref } from "react";
import type { Comparison } from "../convex/lib/compare";
import type { Cue } from "../convex/lib/srt";
import { timecode } from "./files";
import { ties } from "./ties";

/** Where something sits along the lanes, so motion can travel in time order. */
const place = (p: number) => ({ ["--p" as string]: Math.min(1, p).toFixed(3) });

function summary(result: Comparison | null): string {
  if (!result) return "The video and its subtitles on one time line.";
  if (result.verdict === "clear") return "Time line: the captions line up with the speech from start to end.";
  const f = result.findings[0];
  if (!f || f.cause === "listen") return "Time line of the video and its subtitles.";
  return `Time line: the captions stop matching at ${timecode(f.start)}${f.resumes === undefined ? "" : ` and match again at ${timecode(f.resumes)}`}.`;
}

/** The video and the subtitles, one above the other on the same time scale. Ties join each caption to its words. */
export function Lanes(props: {
  duration: number | null; cues: Cue[]; pictures: string[]; result?: Comparison | null; listening?: boolean;
  playhead?: Ref<HTMLDivElement>; videoHead?: ReactNode; subtitleHead?: ReactNode; videoHint?: string; subtitleHint?: string;
}) {
  const { duration, cues, pictures, result = null } = props;
  const lastCue = cues.reduce((end, c) => Math.max(end, c.end), 0);
  const total = Math.max(duration ?? 0, lastCue, 1);
  const at = (ms: number) => `${(Math.min(Math.max(ms, 0), total) / total) * 100}%`;
  const x = (ms: number) => (Math.min(Math.max(ms, 0), total) / total) * 1000;
  const all = ties(cues, result);
  const first = result?.findings[0];
  const parts = first && first.cause !== "listen" ? first : null;
  const videoWidth: CSSProperties = { width: duration ? at(duration) : "100%" };
  return (
    <div className="lanes" data-listening={props.listening || undefined} data-verdict={result?.verdict}>
      <div className="lane-head">{props.videoHead}</div>
      <div className="lane film" aria-hidden="true">
        {(duration || pictures.length > 0) && (
          <div className="reel" style={videoWidth}>
            {pictures.map((src, i) => <img key={src.slice(-40) + i} src={src} alt="" style={place(i / pictures.length)} />)}
          </div>
        )}
        {props.videoHint && <p>{props.videoHint}</p>}
      </div>
      {result && (
        <svg className="ties" viewBox="0 0 1000 60" preserveAspectRatio="none" role="img" aria-label={summary(result)}>
          {all.map(({ cue, kind, heardAt }) => {
            if (heardAt === undefined) return null;
            const [a, b, c, d] = [x(heardAt), x(heardAt + cue.end - cue.start), x(cue.end), x(cue.start)];
            return <path key={cue.id} className={kind} d={`M${a} 0H${b}C${b} 30 ${c} 30 ${c} 60H${d}C${d} 30 ${a} 30 ${a} 0Z`} />;
          })}
        </svg>
      )}
      <div className="lane-head">{props.subtitleHead}</div>
      <div className="lane words" aria-hidden="true">
        {all.map(({ cue, kind }) => {
          const width = ((cue.end - cue.start) / total) * 100;
          return (
            <span key={cue.id} className={`cue ${kind}`} style={{ left: at(cue.start), width: `${width}%`, ...place(cue.start / total) }}>
              {width > 6 && <i>{cue.text}</i>}
            </span>
          );
        })}
        {props.subtitleHint && <p>{props.subtitleHint}</p>}
      </div>
      {(result || props.listening) && (
        <div className="over" aria-hidden="true">
          {result && <div className="sweep" />}
          <div className="playhead" ref={props.playhead} data-total={total} />
          {parts && <span className="parts" style={{ left: at(parts.start), ...place(parts.start / total) }}><b>{timecode(parts.start)}</b></span>}
        </div>
      )}
    </div>
  );
}

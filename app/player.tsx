"use client";
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import type { Cue } from "../convex/lib/srt";

export type PlayerHandle = { playPart: (start: number, end: number) => void };
const LEAD_MS = 1000;
const TAIL_MS = 600;

/** The uploaded video with the uploaded subtitles drawn over it. */
export function Player({ url, cues, ref, onTime, onLength }: {
  url: string; cues: Cue[]; ref: Ref<PlayerHandle>; onTime: (ms: number) => void; onLength: (ms: number) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const track = useRef<TextTrack | null>(null);
  const stopAt = useRef<number | null>(null);
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    track.current ??= video.current!.addTextTrack("captions", "Your subtitles", "en");
    const t = track.current;
    t.mode = "showing";
    for (const c of Array.from(t.cues ?? [])) t.removeCue(c);
    for (const c of cues) {
      const text = c.text.replace(/&/g, "&amp;").replace(/</g, "&lt;");
      t.addCue(new VTTCue(c.start / 1000, c.end / 1000, text));
    }
  }, [cues]);

  useImperativeHandle(ref, () => ({
    playPart(start, end) {
      const el = video.current;
      if (!el) return;
      el.currentTime = Math.max(0, start - LEAD_MS) / 1000;
      stopAt.current = (end + TAIL_MS) / 1000;
      el.scrollIntoView({ block: "nearest" });
      el.focus({ preventScroll: true });
      void el.play().catch(() => { stopAt.current = null; });
    },
  }), []);

  return (
    <>
      <video
        ref={video} src={url} controls playsInline preload="metadata" aria-label="Your video"
        onError={() => setBroken(true)}
        onLoadedMetadata={(e) => onLength(e.currentTarget.duration * 1000)}
        onSeeked={(e) => onTime(e.currentTarget.currentTime * 1000)}
        onTimeUpdate={(e) => {
          onTime(e.currentTarget.currentTime * 1000);
          if (stopAt.current !== null && e.currentTarget.currentTime >= stopAt.current) {
            e.currentTarget.pause();
            stopAt.current = null;
          }
        }}
      />
      {broken && <p className="problem">This browser can’t play the video. The check still works.</p>}
    </>
  );
}

"use client";
import { useState } from "react";

const WRONG = "The ferry left the island before noon.";
const RIGHT = "The green truck arrived at the north gate.";
const RINGS = [2300, 1840, 1420, 1040, 700, 400, 170];

const Wheel = ({ x }: { x: number }) => (
  <g transform={`translate(${x} 0)`}>
    <circle r="48" fill="#0f0624" /><circle r="22" fill="#d9ccf7" />
    <g className="spin"><path d="M0 -17V17M-17 0H17" stroke="#4a1fa8" strokeWidth="6" /></g>
  </g>
);
const Truck = () => (
  <svg className="truck-art" viewBox="-330 -300 680 312" aria-hidden="true">
    <g className="puffs" fill="#e6d9ff"><circle cx="-316" cy="-62" r="15" /><circle cx="-316" cy="-62" r="15" /><circle cx="-316" cy="-62" r="15" /></g>
    <g transform="translate(0 -48)">
      <g className="load">
        <rect x="-300" y="-238" width="400" height="222" fill="#19b36b" /><rect x="-300" y="-238" width="400" height="22" fill="#6fe3a8" />
        <path d="M-262 -190V-44M-212 -190V-44M-162 -190V-44M-112 -190V-44M-62 -190V-44M-12 -190V-44M38 -190V-44M76 -190V-44" stroke="#0c7a48" strokeWidth="7" />
        <path d="M112 -16V-184Q112 -196 124 -196H214Q226 -196 232 -184L266 -104 300 -92Q310 -88 310 -76V-16Z" fill="#19b36b" />
        <path d="M150 -170H208L236 -104H150Z" fill="#e6d9ff" /><path d="M150 -170H176L150 -128Z" fill="#fffdf7" />
        <rect x="152" y="-84" width="30" height="8" fill="#0c7a48" /><circle cx="298" cy="-58" r="12" fill="#ffe14a" />
        <path d="M-312 -20H322V0H-312Z" fill="#0c7a48" />
      </g>
      <Wheel x={-206} /><Wheel x={-98} /><Wheel x={222} />
    </g>
  </svg>
);

/** The front page acts out the mistake Scorpio finds: a caption from another cut, caught, cut and replaced. */
export function Scene({ busy, onDemo, onOwn }: { busy: string | null; onDemo: () => void; onOwn: () => void }) {
  const [paused, setPaused] = useState(false);
  return (
    <header className="hero" data-paused={paused || undefined}>
      <div className="stage" aria-hidden="true">
        <div className="rings">{RINGS.map((d, i) => <i key={d} style={{ ["--size" as string]: d, ["--i" as string]: RINGS.length - i }} />)}</div>
        <svg className="hills far" viewBox="0 0 7680 300" preserveAspectRatio="none" fill="#8f5ef2">{[0, 3840].map((x) => <path key={x} transform={`translate(${x} 0)`} d="M0 300V190L220 90 430 180 700 40 960 190 1180 90 1390 180 1660 40 1920 190 2140 90 2350 180 2620 40 2880 190 3100 90 3310 180 3580 40 3840 190V300Z" />)}</svg>
        <svg className="hills near" viewBox="0 0 7680 200" preserveAspectRatio="none" fill="#6a34dd">{[0, 3840].map((x) => <path key={x} transform={`translate(${x} 0)`} d="M0 200V120L340 30 640 130 1010 20 1420 140 1700 60 1920 120 2260 30 2560 130 2930 20 3340 140 3620 60 3840 120V200Z" />)}</svg>
        <div className="road" />
        <svg className="dashes" viewBox="0 0 7680 12" preserveAspectRatio="none"><path d="M0 6H7680" stroke="#7441e8" strokeWidth="12" strokeDasharray="140 100" /></svg>
        <div className="gate">
          <svg viewBox="0 0 440 400">
            <path fill="#0f0624" d="M60 60H100V400H60ZM340 60H380V400H340ZM20 0H420V96H20Z" /><path fill="#fffdf7" d="M34 14H406V82H34Z" />
            <g className="barrier"><path fill="#fffdf7" d="M66 320H360V340H66Z" /><path fill="#7441e8" d="M96 320H140V340H96ZM184 320H228V340H184ZM272 320H316V340H272Z" /></g>
          </svg>
          <b>North gate</b>
        </div>
        <div className="truck"><Truck /></div>
      </div>

      <div className="title">
        <p className="brand">Scorpio</p>
        <h1><span>Do these subtitles </span><span>match your video?</span></h1>
        <div className="pitch">
          <p>Scorpio listens to the video, reads the captions and shows you the moment they part.</p>
          <div>
            <button className="primary big" disabled={!!busy} onClick={onDemo}>{busy ?? "See it catch a mistake"}</button>
            <button className="big" onClick={onOwn}>Check my own files</button>
          </div>
        </div>
      </div>

      <div className="burn" aria-hidden="true">
        <span className="wrong"><i>{WRONG}</i><i>{WRONG}</i><em /></span>
        <span className="right">{RIGHT}</span>
      </div>
      <p className="sr">Animation: a green truck reaches the north gate. The caption about a ferry is caught, cut away, and replaced by the right one.</p>
      <div className="controls">
        <button onClick={() => setPaused(!paused)}>{paused ? "Play" : "Pause"}</button>
        <div className="scrub" aria-hidden="true"><i /></div>
      </div>
    </header>
  );
}

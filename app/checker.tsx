"use client";
import { useConvex, useConvexConnectionState, useQuery } from "convex/react";
import { useEffect, useRef, useState, useSyncExternalStore, type DragEvent } from "react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { SAMPLE_FILE } from "../convex/lib/sample";
import { parseSrt, type Cue } from "../convex/lib/srt";
import { newSecret, readSubtitles, upload, videoProblem, type Subtitles } from "./files";
import { Lanes } from "./lanes";
import { Player, type PlayerHandle } from "./player";
import { Result } from "./result";
import { Scene } from "./scene";
import { stills } from "./thumbs";

// The secret stays in the part of the address that browsers never send to a server.
const PREFIX = "#check=";
const readSecret = () => (location.hash.startsWith(PREFIX) ? location.hash.slice(PREFIX.length) : null);
const watchHash = (fn: () => void) => {
  addEventListener("hashchange", fn);
  return () => removeEventListener("hashchange", fn);
};
function setSecret(secret: string | null) {
  history.replaceState(null, "", secret ? PREFIX + secret : location.pathname);
  dispatchEvent(new HashChangeEvent("hashchange"));
}
const SAMPLE_URL = `/sample/${SAMPLE_FILE}`;
const STILLS = 10;
const noCues: Cue[] = [];
const FAILED = "That didn’t go through. Check your connection and try again.";

function FileButton(props: { label: string; accept: string; disabled?: boolean; describedBy?: string; onPick: (file: File) => void }) {
  return (
    <label className="file">
      <input
        type="file" accept={props.accept} disabled={props.disabled} aria-describedby={props.describedBy}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ""; // So choosing the same file again still counts.
          if (file) props.onPick(file);
        }}
      />
      <span>{props.label}</span>
    </label>
  );
}

async function sampleFile(name: string): Promise<File> {
  const res = await fetch(`/sample/${name}`);
  if (!res.ok) throw new Error("sample");
  return new File([await res.blob()], name);
}

function useConnectionNote(): string | null {
  const { isWebSocketConnected, hasEverConnected } = useConvexConnectionState();
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (isWebSocketConnected) return;
    const timer = setTimeout(() => setLate(true), 4000);
    return () => { clearTimeout(timer); setLate(false); };
  }, [isWebSocketConnected]);
  if (isWebSocketConnected || !late) return null;
  return hasEverConnected ? "Connection lost. Reconnecting…" : "Can’t reach Scorpio yet. Still trying…";
}

export function Checker() {
  const convex = useConvex();
  const secret = useSyncExternalStore(watchHash, readSecret, () => null);
  const review = useQuery(api.reviews.get, secret ? { secret } : "skip");
  const pair = review?.pair ?? null;
  const connection = useConnectionNote();
  // The sample plays from this site, so it never uses the storage service.
  const videoUrl = pair?.savedSample ? SAMPLE_URL : pair?.video.url;

  const [video, setVideo] = useState<File | null>(null);
  const [sampleVideo, setSampleVideo] = useState<File | null>(null);
  const [subtitles, setSubtitles] = useState<Subtitles | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [length, setLength] = useState<number | null>(null);
  const [pictures, setPictures] = useState<string[]>([]);
  const playhead = useRef<HTMLDivElement>(null);
  const desk = useRef<HTMLElement>(null);
  const working = useRef(false);
  const player = useRef<PlayerHandle>(null);
  const panel = useRef<HTMLElement>(null);

  // The time line shows small stills of the video: from the file chosen here, or from our own sample.
  const savedSample = pair?.savedSample ?? false;
  useEffect(() => {
    if (!video && !savedSample) return;
    let stale = false;
    const url = video ? URL.createObjectURL(video) : SAMPLE_URL;
    void stills(url, STILLS).then((made) => {
      if (video) URL.revokeObjectURL(url);
      if (stale) return;
      setPictures(made.pictures);
      if (made.length) setLength(made.length);
    });
    return () => { stale = true; };
  }, [video, savedSample]);
  const chosen = subtitles ? parseSrt(subtitles.text) : null;
  function moveHead(ms: number) {
    const el = playhead.current;
    if (el) el.style.left = `${Math.min(100, (ms / Number(el.dataset.total)) * 100)}%`;
  }

  // The form is replaced by the result, so keyboard focus moves with it.
  const shown = pair !== null;
  const submitted = useRef(false);
  useEffect(() => {
    if (shown && submitted.current) panel.current?.focus();
    submitted.current = false;
  }, [shown]);

  async function run(label: string, work: () => Promise<{ ok: true } | { ok: false; error: string }>) {
    if (working.current) return;
    working.current = true;
    setBusy(label);
    setProblem(null);
    try {
      const outcome = await work();
      if (!outcome.ok) setProblem(outcome.error);
      return outcome.ok;
    } catch {
      setProblem(FAILED);
    } finally {
      working.current = false;
      setBusy(null);
    }
  }

  const send = (nextSubtitles: Subtitles, nextVideo: File | null, ours: File | null = sampleVideo) =>
    run("Checking subtitles…", async () => {
      const key = secret ?? newSecret();
      if (!secret) {
        const made = await convex.mutation(api.reviews.create, { secret: key });
        if (!made.ok) return made;
      }
      let sent: { storageId: Id<"_storage">; name: string } | undefined;
      const sample = nextVideo !== null && nextVideo === ours && (await convex.query(api.reviews.sampleReady, {}));
      if (nextVideo && !sample) {
        const target = await convex.mutation(api.reviews.createUploadUrl, { secret: key });
        if (!target.ok) return target;
        setBusy("Uploading video…");
        const id = await upload(target.url, nextVideo, (p) => setBusy(p < 100 ? `Uploading video… ${p}%` : "Uploading video…"));
        sent = { storageId: id as Id<"_storage">, name: nextVideo.name };
        setBusy("Checking subtitles…");
      }
      const outcome = await convex.mutation(api.reviews.check, {
        secret: key, requestId: crypto.randomUUID(), subtitles: nextSubtitles,
        ...(sent ? { video: sent } : {}), ...(sample ? { sample } : {}),
      });
      if (outcome.ok && !secret) {
        submitted.current = true;
        setSecret(key);
      }
      return outcome;
    });

  async function pickVideo(file: File) {
    setProblem(null);
    const bad = await videoProblem(file).catch(() => "Scorpio couldn’t read this file. Choose it again.");
    if (bad) return setProblem(bad);
    setPictures([]);
    setLength(null);
    setVideo(file);
  }
  async function pickSubtitles(file: File, sendNow: boolean) {
    setProblem(null);
    const read = await readSubtitles(file).catch(() => ({ ok: false as const, error: "Scorpio couldn’t read this file. Choose it again." }));
    if (!read.ok) return setProblem(read.error);
    if (sendNow) await send(read.subtitles, null);
    else setSubtitles(read.subtitles);
  }
  // Runs like a check, so files chosen earlier can't be sent while the sample is still loading.
  async function pickSample(thenCheck: boolean) {
    let ready: { film: File; words: Subtitles } | undefined;
    await run("Loading our sample…", async () => {
      try {
        const [film, file] = await Promise.all([SAMPLE_FILE, "Earlier-cut.srt"].map(sampleFile));
        const read = await readSubtitles(file);
        if (!read.ok) return read;
        await pickVideo(film);
        setSampleVideo(film);
        setSubtitles(read.subtitles);
        ready = { film, words: read.subtitles };
        return { ok: true };
      } catch {
        return { ok: false, error: "The sample didn’t load. Try again, or choose your own files." };
      }
    });
    if (thenCheck && ready) await send(ready.words, ready.film, ready.film);
  }
  async function drop(e: DragEvent) {
    e.preventDefault();
    if (working.current) return;
    for (const file of Array.from(e.dataTransfer.files).slice(0, 2)) {
      if (/\.srt$/i.test(file.name)) await pickSubtitles(file, false);
      else await pickVideo(file);
    }
  }
  const tryMatching = async () => {
    const file = await sampleFile("Matching.srt").catch(() => null);
    if (file) await pickSubtitles(file, true);
    else setProblem("The sample didn’t load. Try again, or choose your own files.");
  };
  function startOver() {
    setSecret(null);
    setVideo(null);
    setSubtitles(null);
    setPictures([]);
    setLength(null);
    setProblem(null);
    setAsking(false);
  }

  const notes = (
    <>
      {connection && <p className="problem" role="status">{connection}</p>}
      {problem && <p className="problem" role="alert">{problem}</p>}
    </>
  );

  const title = <h1>Do these subtitles match your video?</h1>;
  const small = <header className="bar"><p className="brand">Scorpio</p>{title}</header>;

  if (secret && review === undefined) {
    return <main>{small}<p className="notice" role="status">Opening this check…</p></main>;
  }
  if (secret && review === null) {
    return (
      <main>
        {small}
        <section className="notice">
          <h2>This check has been deleted or has expired</h2>
          <button className="primary" onClick={startOver}>Start a new check</button>
        </section>
      </main>
    );
  }
  if (!pair) {
    return (
      <main>
        <Scene busy={busy} onDemo={() => pickSample(true)} onOwn={() => {
          const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
          desk.current?.scrollIntoView({ behavior: still ? "auto" : "smooth" });
          desk.current?.querySelector("input")?.focus({ preventScroll: true });
        }} />
        <section className="desk" ref={desk} aria-label="Choose files" onDragOver={(e) => e.preventDefault()} onDrop={drop}>
          <Lanes
            videoHint={video ? undefined : "or drop your video here"} subtitleHint={subtitles ? undefined : "or drop your subtitles here"}
            duration={length} pictures={pictures} cues={chosen?.ok ? chosen.cues : noCues}
            videoHead={<>
              <FileButton label={video ? "Change video" : "Choose video"} accept="video/mp4,.mp4" disabled={!!busy} describedBy="limits" onPick={pickVideo} />
              <p className="name">{video?.name ?? "MP4, up to 50 MB"}</p>
            </>}
            subtitleHead={<>
              <FileButton label={subtitles ? "Change subtitles" : "Choose subtitles"} accept=".srt" disabled={!!busy} describedBy="limits" onPick={(f) => pickSubtitles(f, false)} />
              <p className="name">{subtitles?.name ?? "SRT, saved as UTF-8"}</p>
            </>}
          />
          {notes}
          <div className="go">
            <button className="primary" disabled={!video || !subtitles || !!busy} onClick={() => video && subtitles && send(subtitles, video)}>
              {busy ?? "Check subtitles"}
            </button>
            <button disabled={!!busy} onClick={() => pickSample(false)}>Use our sample</button>
            <p>No files to hand? The sample is a 15-second film with subtitles from an earlier cut.</p>
          </div>
          <p id="limits" className="fine">
            English speech, H.264 video, up to 10 minutes. Your video is processed by AssemblyAI in the EU, which turns its speech into text.
            Scorpio asks AssemblyAI to delete its copy after that, and deletes your files after 24 hours, or sooner if you
            delete the check.
          </p>
        </section>
      </main>
    );
  }

  const isSample = savedSample || (video !== null && video === sampleVideo);
  return (
    <main>
      <div className="screening" data-listening={(!pair.result && !pair.problem) || undefined}>
        <div className="glow" aria-hidden="true"><i /><i /><i /><i /></div>
        {small}
        <div className="workspace">
          <section className="media" aria-label="Your files">
            {videoUrl && <Player key={videoUrl} ref={player} url={videoUrl} cues={pair.subtitles.cues} onTime={moveHead} onLength={setLength} />}
          </section>
          <section className="panel" ref={panel} tabIndex={-1} aria-label="Result">
            <div role="status">
              {pair.result ? (
                <Result result={pair.result} onPlay={(f) => player.current?.playPart(f.start, Math.min(f.end, f.start + 10_000))} />
              ) : pair.problem ? (
                <>
                  <h2>These subtitles haven’t been checked</h2>
                  <p className="lead">{pair.problem.message}</p>
                </>
              ) : (
                <>
                  <h2>Checking subtitles…</h2>
                  <p className="lead">{pair.step === "listening" ? "Listening to the speech in your video." : "Comparing the captions with the speech."}</p>
                </>
              )}
            </div>
            {pair.problem?.canRetry && (
              <button className="primary" disabled={!!busy} onClick={() => run("Trying again…", () => convex.mutation(api.reviews.retry, { secret: secret! }))}>
                Try again
              </button>
            )}
          </section>
        </div>
      </div>
      <section className="desk" aria-label="Time line and subtitles">
        <Lanes
          key={`${pair.number}-${pair.result ? "done" : "working"}`}
          duration={length} pictures={pictures} cues={pair.subtitles.cues} result={pair.result} listening={!pair.result && !pair.problem} playhead={playhead}
          videoHead={<><b>Video</b><p className="name">{pair.video.name}</p></>}
          subtitleHead={<><b>Subtitles</b><p className="name" data-testid="subtitle-name">{pair.subtitles.name}</p></>}
        />
        {notes}
        <div className="go">
          <FileButton label={busy ?? "Replace subtitles"} accept=".srt" disabled={!!busy} onPick={(f) => pickSubtitles(f, true)} />
          {isSample && pair.result && pair.result.verdict !== "clear" && (
            <button disabled={!!busy} onClick={tryMatching}>Try the matching subtitles</button>
          )}
          <span className="quiet">
            <button className="link" onClick={async () => {
              try {
                await navigator.clipboard.writeText(location.href);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              } catch {
                setProblem("Copy the address from your browser’s address bar.");
              }
            }}>{copied ? "Link copied" : "Copy private link"}</button>
            <button className="link" onClick={startOver}>Check another video</button>
            {asking ? (
              <span role="group" aria-label="Delete this check?">
                Delete the video, subtitles and result?{" "}
                <button className="link" autoFocus onClick={() => run("Deleting…", () => convex.mutation(api.reviews.remove, { secret: secret! }))}>Delete</button>{" "}
                <button className="link" onClick={() => setAsking(false)}>Keep</button>
              </span>
            ) : (
              <button className="link" onClick={() => setAsking(true)}>Delete this check</button>
            )}
          </span>
        </div>
        <p className="fine">
          {savedSample && "This is our sample. AssemblyAI listened to it earlier and Scorpio saved the words, so nothing was sent this time. Your subtitles are still compared now. "}
          Anyone with the private link can see, change or delete this check.
          {isSample && " The sample film uses footage from Pexels and a voice from elevenlabs.io."}
        </p>
      </section>
    </main>
  );
}

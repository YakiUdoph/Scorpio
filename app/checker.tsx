"use client";
import { useConvex, useConvexConnectionState, useQuery } from "convex/react";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { newSecret, readSubtitles, upload, videoProblem, type Subtitles } from "./files";
import { Player, type PlayerHandle } from "./player";
import { Result } from "./result";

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
  const videoUrl = pair?.savedSample ? "/sample/Station.mp4" : pair?.video.url;

  const [video, setVideo] = useState<File | null>(null);
  const [sampleVideo, setSampleVideo] = useState<File | null>(null);
  const [subtitles, setSubtitles] = useState<Subtitles | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [copied, setCopied] = useState(false);
  const working = useRef(false);
  const player = useRef<PlayerHandle>(null);
  const panel = useRef<HTMLElement>(null);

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

  const send = (nextSubtitles: Subtitles, nextVideo: File | null) =>
    run("Checking subtitles…", async () => {
      const key = secret ?? newSecret();
      if (!secret) {
        const made = await convex.mutation(api.reviews.create, { secret: key });
        if (!made.ok) return made;
      }
      let sent: { storageId: Id<"_storage">; name: string } | undefined;
      const sample = nextVideo !== null && nextVideo === sampleVideo && (await convex.query(api.reviews.sampleReady, {}));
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
  const pickSample = () =>
    run("Loading our sample…", async () => {
      try {
        const [film, words] = await Promise.all(["Station.mp4", "Other-cut.srt"].map(async (name) => {
          const res = await fetch(`/sample/${name}`);
          if (!res.ok) throw new Error("sample");
          return new File([await res.blob()], name);
        }));
        await pickVideo(film);
        setSampleVideo(film);
        await pickSubtitles(words, false);
        return { ok: true };
      } catch {
        return { ok: false, error: "The sample didn’t load. Try again, or choose your own files." };
      }
    });
  function startOver() {
    setSecret(null);
    setVideo(null);
    setSubtitles(null);
    setProblem(null);
    setAsking(false);
  }

  const notes = (
    <>
      {connection && <p className="problem" role="status">{connection}</p>}
      {problem && <p className="problem" role="alert">{problem}</p>}
    </>
  );

  let body: ReactNode;
  if (secret && review === undefined) {
    body = <p role="status">Opening this check…</p>;
  } else if (secret && review === null) {
    body = (
      <section className="card">
        <h2>This check has been deleted or has expired</h2>
        <button className="primary" onClick={startOver}>Start a new check</button>
      </section>
    );
  } else if (!pair) {
    body = (
      <section className="card" aria-label="Choose files">
        <div className="picks">
          <div>
            <FileButton label={video ? "Change video" : "Choose video"} accept="video/mp4,.mp4" disabled={!!busy} describedBy="limits" onPick={pickVideo} />
            <p className="name">{video?.name ?? "No video chosen"}</p>
          </div>
          <div>
            <FileButton label={subtitles ? "Change subtitles" : "Choose subtitles"} accept=".srt" disabled={!!busy} describedBy="limits" onPick={(f) => pickSubtitles(f, false)} />
            <p className="name">{subtitles?.name ?? "No subtitles chosen"}</p>
          </div>
        </div>
        {notes}
        <button className="primary" disabled={!video || !subtitles || !!busy} onClick={() => video && subtitles && send(subtitles, video)}>
          {busy ?? "Check subtitles"}
        </button>
        <p className="small">
          No files to hand? <button className="link" disabled={!!busy} onClick={pickSample}>Use our sample</button> It’s a short
          video with subtitles from another cut. Then try the <a className="link" href="/sample/Matching.srt" download>subtitles that match</a>.
        </p>
        <p id="limits" className="small">
          Video: MP4 (H.264) with English speech, up to 50 MB and 10 minutes. Subtitles: SRT, saved as UTF-8.<br />
          Your video is processed by AssemblyAI in the EU, which turns its speech into text. Scorpio asks AssemblyAI to
          delete its copy after that, and deletes your files after 24 hours, or sooner if you delete the check.
        </p>
      </section>
    );
  } else {
    body = (
      <div className="workspace">
        <section className="media" aria-label="Your files">
          {videoUrl && <Player key={videoUrl} ref={player} url={videoUrl} cues={pair.subtitles.cues} />}
          <p className="name"><b>Video</b> {pair.video.name}</p>
          <p className="name"><b>Subtitles</b> <span data-testid="subtitle-name">{pair.subtitles.name}</span></p>
          {pair.savedSample && (
            <p className="small">
              This is our sample. AssemblyAI listened to it earlier and Scorpio saved the words, so nothing was sent this time.
              Your subtitles are still compared now.
            </p>
          )}
        </section>
        <section className="card panel" ref={panel} tabIndex={-1} aria-label="Result">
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
          {notes}
          <div className="actions">
            {pair.problem?.canRetry && (
              <button className="primary" disabled={!!busy} onClick={() => run("Trying again…", () => convex.mutation(api.reviews.retry, { secret: secret! }))}>
                Try again
              </button>
            )}
            <FileButton label={busy ?? "Replace subtitles"} accept=".srt" disabled={!!busy} onPick={(f) => pickSubtitles(f, true)} />
          </div>
          <div className="quiet">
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
          </div>
          <p className="small">Anyone with the private link can see, change or delete this check.</p>
        </section>
      </div>
    );
  }

  return (
    <main className="page">
      <header>
        <p className="brand">Scorpio</p>
        <h1>Do these subtitles match your video?</h1>
      </header>
      {body}
    </main>
  );
}

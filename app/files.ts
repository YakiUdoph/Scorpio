import { MAX_VIDEO_BYTES, MAX_VIDEO_MS } from "../convex/lib/limits";
import { mp4Problem, readMp4 } from "../convex/lib/mp4";
import { parseSrt } from "../convex/lib/srt";

/** Returns a plain problem, or null when the video can be checked. The server checks again. */
export async function videoProblem(file: File): Promise<string | null> {
  if (file.size > MAX_VIDEO_BYTES) return "This video is larger than 50 MB. Export a smaller copy and try again.";
  const mp4 = readMp4(await file.arrayBuffer());
  return mp4.ok ? mp4Problem(mp4.info, MAX_VIDEO_MS) : mp4.error;
}

export type Subtitles = { name: string; text: string };

export async function readSubtitles(file: File): Promise<{ ok: true; subtitles: Subtitles } | { ok: false; error: string }> {
  if (file.size > 1_000_000) return { ok: false, error: "This subtitle file is too large. The limit is 200,000 characters." };
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
  } catch {
    return { ok: false, error: "This subtitle file isn’t saved as UTF-8. Save it again as UTF-8 and try again." };
  }
  const parsed = parseSrt(text);
  return parsed.ok ? { ok: true, subtitles: { name: file.name, text } } : parsed;
}

/** Upload with real progress from the browser. */
export function upload(url: string, file: File, onProgress: (percent: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.setRequestHeader("Content-Type", "video/mp4");
    xhr.responseType = "json";
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.floor((e.loaded / e.total) * 100));
    xhr.onload = () => (xhr.status === 200 && xhr.response?.storageId ? resolve(xhr.response.storageId) : reject(new Error("upload")));
    xhr.onerror = () => reject(new Error("upload"));
    xhr.send(file);
  });
}

export function newSecret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}

export function timecode(ms: number): string {
  const s = Math.floor(ms / 1000);
  const mmss = `${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  return s >= 3600 ? `${Math.floor(s / 3600)}:${mmss}` : mmss;
}

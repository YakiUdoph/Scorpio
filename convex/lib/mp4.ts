/** Read just enough of an MP4 to reject files before paying to transcribe them. */
export type Mp4Info = { durationMs: number; videoCodec: string | null; hasAudio: boolean };
export type Mp4Result = { ok: true; info: Mp4Info } | { ok: false; error: string };

type Box = { type: string; start: number; end: number };
const MAX_BOXES = 5000;

function boxes(view: DataView, from: number, to: number): Box[] | null {
  const out: Box[] = [];
  let at = from;
  while (at + 8 <= to) {
    let size = view.getUint32(at);
    const type = String.fromCharCode(
      view.getUint8(at + 4), view.getUint8(at + 5), view.getUint8(at + 6), view.getUint8(at + 7),
    );
    let header = 8;
    if (size === 1) {
      if (at + 16 > to) return null;
      size = Number(view.getBigUint64(at + 8));
      header = 16;
    } else if (size === 0) {
      size = to - at;
    }
    if (size < header || at + size > to || out.length >= MAX_BOXES) return null;
    out.push({ type, start: at + header, end: at + size });
    at += size;
  }
  return out;
}

const NOT_MP4 = "This doesn’t look like a complete MP4 file. Export the video as MP4 and try again.";

export function readMp4(buffer: ArrayBuffer): Mp4Result {
  try {
    const view = new DataView(buffer);
    const top = boxes(view, 0, view.byteLength);
    const moov = top?.find((b) => b.type === "moov");
    if (!top || !moov || !top.some((b) => b.type === "ftyp")) return { ok: false, error: NOT_MP4 };
    const inner = boxes(view, moov.start, moov.end);
    const mvhd = inner?.find((b) => b.type === "mvhd");
    if (!inner || !mvhd) return { ok: false, error: NOT_MP4 };

    const v1 = view.getUint8(mvhd.start) === 1;
    const scale = view.getUint32(mvhd.start + (v1 ? 20 : 12));
    const units = v1 ? Number(view.getBigUint64(mvhd.start + 24)) : view.getUint32(mvhd.start + 16);
    if (!scale || !units) {
      return { ok: false, error: "This MP4 has no fixed length. Export it again as a standard MP4." };
    }

    let videoCodec: string | null = null;
    let hasAudio = false;
    for (const trak of inner.filter((b) => b.type === "trak")) {
      const find = (box: Box | undefined, type: string) =>
        box && boxes(view, box.start, box.end)?.find((b) => b.type === type);
      const mdia = find(trak, "mdia");
      const hdlr = find(mdia, "hdlr");
      if (!hdlr) continue;
      const kind = String.fromCharCode(...new Uint8Array(buffer, hdlr.start + 8, 4));
      if (kind === "soun") hasAudio = true;
      if (kind === "vide") {
        const stsd = find(find(find(mdia, "minf"), "stbl"), "stsd");
        // stsd: version/flags (4), entry count (4), then size (4) + codec (4).
        if (stsd) videoCodec ??= String.fromCharCode(...new Uint8Array(buffer, stsd.start + 12, 4));
      }
    }
    return { ok: true, info: { durationMs: Math.round((units / scale) * 1000), videoCodec, hasAudio } };
  } catch {
    return { ok: false, error: NOT_MP4 };
  }
}

const MAX_HEADER_BYTES = 8 * 1024 * 1024;

/**
 * Read a stored MP4's header with small ranged requests, so the video itself is never loaded.
 * Returns null when the file can't be fetched right now, which says nothing about the file.
 */
export async function readRemoteMp4(url: string): Promise<Mp4Result | null> {
  const parts: ArrayBuffer[] = [];
  let at = 0;
  let total = Infinity;
  const read = async (from: number, length: number): Promise<ArrayBuffer | null> => {
    const res = await fetch(url, {
      headers: { range: `bytes=${from}-${from + length - 1}` }, signal: AbortSignal.timeout(20_000),
    });
    const size = /\/(\d+)$/.exec(res.headers.get("content-range") ?? "");
    if (res.status !== 206 || !size) {
      await res.body?.cancel(); // A whole-file answer is refused, not read.
      return null;
    }
    total = Number(size[1]);
    return await res.arrayBuffer();
  };
  try {
    for (let i = 0; at < total; i++) {
      if (i === 100) break;
      const head = await read(at, 16);
      if (!head) return null;
      if (head.byteLength < 8) return { ok: false, error: NOT_MP4 };
      const view = new DataView(head);
      const type = String.fromCharCode(...new Uint8Array(head, 4, 4));
      let size = view.getUint32(0);
      if (size === 1 && head.byteLength === 16) size = Number(view.getBigUint64(8));
      else if (size === 0) size = total - at;
      if (size < 8 || at + size > total) return { ok: false, error: NOT_MP4 };
      if (type === "ftyp" || type === "moov") {
        if (size > MAX_HEADER_BYTES) return { ok: false, error: NOT_MP4 };
        const box = await read(at, size);
        if (!box) return null;
        parts.push(box);
      }
      at += size;
    }
  } catch {
    return null;
  }
  return readMp4(await new Blob(parts).arrayBuffer());
}

/** Apply Scorpio's published limits. Returns a plain message, or null if fine. */
export function mp4Problem(info: Mp4Info, maxMs: number): string | null {
  if (info.videoCodec !== "avc1" && info.videoCodec !== "avc3") {
    return "Scorpio plays H.264 video only. Export the video as an H.264 MP4 and try again.";
  }
  if (!info.hasAudio) return "This video has no audio track, so there is no speech to check.";
  if (info.durationMs > maxMs) {
    return `This video is longer than ${Math.round(maxMs / 60_000)} minutes. Check a shorter export.`;
  }
  return null;
}

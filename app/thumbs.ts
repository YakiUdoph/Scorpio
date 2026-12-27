/** Small stills from a video on this computer or this site. Nothing is uploaded. Gives up quietly if the browser can't. */
export async function stills(source: string, count: number): Promise<{ pictures: string[]; length: number | null }> {
  const video = document.createElement("video");
  video.muted = true;
  video.preload = "auto";
  video.src = source;
  const until = (event: string) =>
    new Promise<void>((ok, fail) => {
      const timer = setTimeout(() => fail(new Error(event)), 5000);
      video.addEventListener(event, () => { clearTimeout(timer); ok(); }, { once: true });
      video.addEventListener("error", () => { clearTimeout(timer); fail(new Error("video")); }, { once: true });
    });
  try {
    await until("loadeddata");
    const canvas = document.createElement("canvas");
    canvas.height = 108;
    canvas.width = Math.min(260, Math.max(40, Math.round((108 * video.videoWidth) / video.videoHeight)));
    const out: string[] = [];
    for (let i = 0; i < count; i++) {
      const seeked = until("seeked");
      video.currentTime = ((i + 0.5) / count) * video.duration;
      await seeked;
      canvas.getContext("2d")!.drawImage(video, 0, 0, canvas.width, canvas.height);
      out.push(canvas.toDataURL("image/jpeg", 0.72));
    }
    return { pictures: out, length: video.duration * 1000 };
  } catch {
    return { pictures: [], length: null };
  } finally {
    video.removeAttribute("src");
    video.load();
  }
}

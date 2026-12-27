// A SIMULATED AssemblyAI used only by automated tests. It proves how Scorpio behaves when the
// service misbehaves. It proves nothing about the real service; see scripts/e2e.mjs --live for that.
export const LINES = [
  [80, 2600, "The crew met at the station before sunrise."],
  [3850, 6400, "They counted the boxes on the platform."],
  [7600, 9850, "The green truck arrived at the north gate."],
  [11050, 13500, "Inside were six crates of yellow paint."],
];

export function wordsFrom(lines, confidence = 0.95) {
  return lines.flatMap(([start, end, text]) => {
    const parts = text.split(" ");
    const step = (end - start) / parts.length;
    return parts.map((t, i) => ({
      text: t, start: Math.round(start + i * step), end: Math.round(start + (i + 1) * step), confidence, speaker: null,
    }));
  });
}

export class FakeProvider {
  constructor() {
    this.reset();
  }
  reset() {
    this.requests = 0;
    this.submits = 0; // Billable requests that reached the service.
    this.deleted = [];
    this.jobs = new Map();
    this.words = wordsFrom(LINES);
    /** Queues of forced answers: "ok" (answer normally), a status number, "drop" (no answer), or "accept-then-drop". */
    this.next = { submit: [], poll: [], list: [], delete: [] };
    this.hold = false; // While true, jobs stay "processing".
    this.jobError = null; // An error message makes jobs fail.
    this.fetchedBytes = 0; // What arrived when the browser tests opened audio_url.
  }
  /** Returns { status, body, headers } or null for a dropped connection. */
  handle(method, url) {
    const path = url.split("?")[0];
    const id = path.split("/")[3];
    this.requests++;
    const kind = method === "POST" ? "submit" : method === "DELETE" ? "delete" : id ? "poll" : "list";
    const forced = this.next[kind].shift();
    if (forced === "drop") return null;
    if (typeof forced === "number") {
      return { status: forced, body: { error: "forced by test" }, headers: forced === 429 ? { "retry-after": "1" } : {} };
    }
    if (kind === "submit") {
      const job = { id: `job-${++this.submits}`, audio_url: this.lastBody?.audio_url, request: this.lastBody, status: "queued" };
      this.jobs.set(job.id, job);
      return forced === "accept-then-drop" ? null : { status: 200, body: { id: job.id, status: "queued" } };
    }
    if (kind === "list") {
      return { status: 200, body: { transcripts: [...this.jobs.values()].reverse().map(({ id, audio_url, status }) => ({ id, audio_url, status })) } };
    }
    if (kind === "delete") {
      this.deleted.push(id);
      return { status: 200, body: { id } };
    }
    if (!this.jobs.has(id)) return { status: 404, body: {} };
    if (this.jobError) {
      this.jobs.get(id).status = "error";
      return { status: 200, body: { id, status: "error", error: this.jobError } };
    }
    if (this.hold) return { status: 200, body: { id, status: "processing" } };
    return { status: 200, body: { id, status: "completed", words: this.words, speech_model_used: "simulated" } };
  }
}

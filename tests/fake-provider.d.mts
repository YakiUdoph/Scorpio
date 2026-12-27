type Forced = number | "ok" | "drop" | "accept-then-drop";
type Kind = "submit" | "poll" | "list" | "delete";
type FakeWord = { text: string; start: number; end: number; confidence: number; speaker: null };
export const LINES: [number, number, string][];
export function wordsFrom(lines: [number, number, string][], confidence?: number): FakeWord[];
export class FakeProvider {
  requests: number;
  fetchedBytes: number;
  submits: number;
  deleted: string[];
  jobs: Map<string, { id: string; audio_url: string; status: string; request: Record<string, unknown> }>;
  words: FakeWord[];
  next: Record<Kind, Forced[]>;
  hold: boolean;
  jobError: string | null;
  lastBody?: Record<string, unknown> & { audio_url?: string };
  reset(): void;
  handle(method: string, url: string): { status: number; body: unknown; headers?: Record<string, string> } | null;
}

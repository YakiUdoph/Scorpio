// Limits shared by the browser and the server. The server enforces them.
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
export const MAX_VIDEO_MS = 10 * 60 * 1000;
export const MAX_SRT_CHARS = 200_000;
export const MAX_CUES = 1500;
export const MAX_FILENAME = 200;
export const MAX_WORDS = 8000;

export const REVIEW_TTL_MS = 24 * 60 * 60 * 1000;

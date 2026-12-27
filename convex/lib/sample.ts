import type { DatabaseReader } from "../_generated/server";

/** Our own sample film, in public/sample/. */
export const SAMPLE_FILE = "Short-film.mp4";
/** That file's SHA-256, in both of the ways it can be written. */
export const SAMPLE_SHA256 = ["c694c1b40250cbfd6c05e5dad0b97cb17d8bc849535c9ff503d2c945aaa568f5", "xpTBtAJQy/1sBeXa0Ll8sX2LyElTXJ/1A9LJRaqlaPU="];

/** What AssemblyAI heard the first time someone checked this film, if that has happened. Words saved for an earlier film don't count. */
export const savedSample = (db: DatabaseReader) =>
  db.query("samples").withIndex("by_sha256", (q) => q.eq("sha256", SAMPLE_SHA256[0])).first();

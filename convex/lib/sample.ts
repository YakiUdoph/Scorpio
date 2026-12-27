import type { DatabaseReader } from "../_generated/server";

/** public/sample/Station.mp4, as SHA-256 in both of the ways it can be written. */
export const SAMPLE_SHA256 = ["3cccc1aa66494ce7d64c667a93c3635e79625ce8805edec6cb3b48d47a4ffc43", "PMzBqmZJTOfWTGZ6k8NjXnliXOiAXt7GyztI1HpP/EM="];

/** What AssemblyAI heard the first time someone checked the sample video, if that has happened. */
export const savedSample = (db: DatabaseReader) => db.query("samples").first();

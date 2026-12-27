import type { DatabaseReader } from "../_generated/server";

/** public/sample/Station.mp4, as SHA-256 in both of the ways it can be written. */
export const SAMPLE_SHA256 = ["9dfd17e65fb9eefc00070ec1125e537b4bb4527527a5a4939bf87cada959091f", "nf0X5l+57vwABw7BEl5Te0u0UnUnpaSTm/h8ralZCR8="];

/** What AssemblyAI heard the first time someone checked the sample video, if that has happened. */
export const savedSample = (db: DatabaseReader) => db.query("samples").first();

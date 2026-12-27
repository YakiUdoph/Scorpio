/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as assemblyai from "../assemblyai.js";
import type * as crons from "../crons.js";
import type * as jobs from "../jobs.js";
import type * as lib_access from "../lib/access.js";
import type * as lib_address from "../lib/address.js";
import type * as lib_compare from "../lib/compare.js";
import type * as lib_limits from "../lib/limits.js";
import type * as lib_match_align from "../lib/match/align.js";
import type * as lib_match_causes from "../lib/match/causes.js";
import type * as lib_match_evidence from "../lib/match/evidence.js";
import type * as lib_match_stretches from "../lib/match/stretches.js";
import type * as lib_match_types from "../lib/match/types.js";
import type * as lib_match_words from "../lib/match/words.js";
import type * as lib_mp4 from "../lib/mp4.js";
import type * as lib_sample from "../lib/sample.js";
import type * as lib_srt from "../lib/srt.js";
import type * as lib_text from "../lib/text.js";
import type * as lib_usage from "../lib/usage.js";
import type * as reviews from "../reviews.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  assemblyai: typeof assemblyai;
  crons: typeof crons;
  jobs: typeof jobs;
  "lib/access": typeof lib_access;
  "lib/address": typeof lib_address;
  "lib/compare": typeof lib_compare;
  "lib/limits": typeof lib_limits;
  "lib/match/align": typeof lib_match_align;
  "lib/match/causes": typeof lib_match_causes;
  "lib/match/evidence": typeof lib_match_evidence;
  "lib/match/stretches": typeof lib_match_stretches;
  "lib/match/types": typeof lib_match_types;
  "lib/match/words": typeof lib_match_words;
  "lib/mp4": typeof lib_mp4;
  "lib/sample": typeof lib_sample;
  "lib/srt": typeof lib_srt;
  "lib/text": typeof lib_text;
  "lib/usage": typeof lib_usage;
  reviews: typeof reviews;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
};
